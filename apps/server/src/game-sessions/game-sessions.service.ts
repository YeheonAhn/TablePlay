import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { GameOutcome, GameStatus, GameType, PlayMode, Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { BlackjackAction, BlackjackSnapshot } from '../games/blackjack/blackjack.types';
import { BlackjackEngine } from '../games/blackjack/blackjack.engine';
import { MultiplayerBlackjackEngine } from '../games/blackjack/multiplayer-blackjack.engine';
import { MultiplayerBlackjackSnapshot } from '../games/blackjack/multiplayer-blackjack.types';

type CreateSessionInput = { gameType?: GameType; playMode?: PlayMode; roomId?: string };

@Injectable()
export class GameSessionsService {
  constructor(private readonly prisma: PrismaService) {}

  async createSession(userId: string, input: CreateSessionInput) {
    if (!input.gameType || !Object.values(GameType).includes(input.gameType)) {
      throw new BadRequestException('A valid game type is required.');
    }
    if (!input.playMode || !Object.values(PlayMode).includes(input.playMode)) {
      throw new BadRequestException('A valid play mode is required.');
    }
    if (input.playMode === PlayMode.MULTI && !input.roomId) {
      throw new BadRequestException('A room is required for multiplayer sessions.');
    }
    if (input.playMode === PlayMode.MULTI) return this.startMultiplayerBlackjack(input.roomId!);

    let initialFinished = false;
    const sessionId = await this.prisma.$transaction(async (transaction) => {
      if (input.roomId) {
        const participation = await transaction.roomParticipant.findUnique({
          where: { roomId_userId: { roomId: input.roomId, userId } },
        });
        if (!participation) throw new BadRequestException('User has not joined this room.');
      }

      const blackjack = input.gameType === GameType.BLACKJACK && input.playMode === PlayMode.SINGLE;
      const engine = blackjack ? new BlackjackEngine() : undefined;
      initialFinished = engine?.getState().phase === 'FINISHED';

      const session = await transaction.gameSession.create({
        data: {
          gameType: input.gameType!,
          playMode: input.playMode!,
          roomId: input.roomId,
          gameStatus: initialFinished ? GameStatus.FINISHED : engine ? GameStatus.PLAYING : GameStatus.WAITING,
          state: engine ? (engine.getSnapshot() as unknown as Prisma.InputJsonValue) : {},
          players: {
            create: [
              { userId, playerType: 'USER', turnOrder: 1 },
              ...(input.playMode === PlayMode.SINGLE
                ? [{ playerType: 'COMPUTER' as const, turnOrder: 2 }]
                : []),
            ],
          },
        },
        include: { players: true },
      });

      return session.id;
    });

    if (initialFinished) await this.recordFinishedSession(sessionId);
    return this.getSession(sessionId);
  }

  async startMultiplayerBlackjack(roomId: string) {
    const room = await this.prisma.gameRoom.findUnique({
      where: { id: roomId },
      include: { participants: { orderBy: { joinedAt: 'asc' } } },
    });
    if (!room) throw new NotFoundException('Room not found.');
    if (room.gameType !== GameType.BLACKJACK) throw new BadRequestException('This room is not a blackjack room.');
    if (room.participants.length < 2 || room.participants.some((participant) => !participant.isReady)) {
      throw new ConflictException('All players must be ready.');
    }

    const existing = await this.prisma.gameSession.findFirst({
      where: { roomId, gameStatus: { in: [GameStatus.WAITING, GameStatus.PLAYING] } },
      orderBy: { updatedAt: 'desc' },
    });
    if (existing) return this.getSession(existing.id);

    const engine = new MultiplayerBlackjackEngine(room.participants.map((participant) => participant.userId));
    const session = await this.prisma.gameSession.create({
      data: {
        gameType: GameType.BLACKJACK,
        playMode: PlayMode.MULTI,
        roomId,
        gameStatus: GameStatus.PLAYING,
        currentTurn: 1,
        state: engine.getSnapshot() as unknown as Prisma.InputJsonValue,
        players: {
          create: room.participants.map((participant, index) => ({
            userId: participant.userId,
            playerType: 'USER' as const,
            turnOrder: index + 1,
          })),
        },
      },
    });
    return this.getSession(session.id);
  }

  async applyBlackjackAction(sessionId: string, userId: string, action: BlackjackAction) {
    if (!['HIT', 'STAND'].includes(action)) {
      throw new BadRequestException('Unsupported blackjack action.');
    }

    const session = await this.prisma.gameSession.findUnique({
      where: { id: sessionId },
      include: { players: true, actions: { orderBy: { actionOrder: 'desc' }, take: 1 } },
    });
    if (!session) throw new NotFoundException('Game session not found.');
    if (session.gameType !== GameType.BLACKJACK) throw new BadRequestException('Session is not blackjack.');

    const player = session.players.find((candidate) => candidate.userId === userId);
    if (!player) throw new ConflictException('User is not a player in this session.');

    if (session.playMode === PlayMode.MULTI) return this.applyMultiplayerBlackjackAction(session, userId, action, player.id);

    const snapshot = session.state as unknown as BlackjackSnapshot;
    const engine = BlackjackEngine.fromSnapshot(snapshot);
    const nextSnapshot = engine.getSnapshot();
    try {
      engine.applyAction(action);
    } catch (error) {
      throw new ConflictException(error instanceof Error ? error.message : 'Invalid game action.');
    }
    const updatedSnapshot = engine.getSnapshot();
    const nextStatus = updatedSnapshot.state.phase === 'FINISHED' ? GameStatus.FINISHED : GameStatus.PLAYING;
    const actionOrder = (session.actions[0]?.actionOrder ?? 0) + 1;

    const updatedSession = await this.prisma.$transaction(async (transaction) => {
      await transaction.gameAction.create({
        data: {
          sessionId,
          playerId: player.id,
          actionType: action,
          payload: { before: nextSnapshot.state, after: updatedSnapshot.state },
          actionOrder,
          isValid: true,
        },
      });
      return transaction.gameSession.update({
        where: { id: sessionId },
        data: { state: updatedSnapshot as unknown as Prisma.InputJsonValue, gameStatus: nextStatus },
        include: { players: true, actions: { orderBy: { actionOrder: 'asc' } } },
      });
    });

    if (nextStatus === GameStatus.FINISHED) await this.recordFinishedSession(sessionId);
    return this.toPublicSession(updatedSession);
  }

  private async applyMultiplayerBlackjackAction(
    session: { id: string; roomId: string | null; state: Prisma.JsonValue; players: { id: string; userId: string | null }[]; actions: { actionOrder: number }[] },
    userId: string,
    action: BlackjackAction,
    playerId: string,
  ) {
    const engine = MultiplayerBlackjackEngine.fromSnapshot(session.state as unknown as MultiplayerBlackjackSnapshot);
    const before = engine.getSnapshot().state;
    try {
      engine.applyAction(userId, action);
    } catch (error) {
      throw new ConflictException(error instanceof Error ? error.message : 'Invalid game action.');
    }
    const snapshot = engine.getSnapshot();
    const nextStatus = snapshot.state.phase === 'FINISHED' ? GameStatus.FINISHED : GameStatus.PLAYING;
    const actionOrder = (session.actions[0]?.actionOrder ?? 0) + 1;
    const currentTurn = snapshot.state.phase === 'FINISHED' ? null : snapshot.state.activePlayerIndex + 1;
    const updatedSession = await this.prisma.$transaction(async (transaction) => {
      await transaction.gameAction.create({
        data: {
          sessionId: session.id,
          playerId,
          actionType: action,
          payload: { before, after: snapshot.state },
          actionOrder,
          isValid: true,
        },
      });
      return transaction.gameSession.update({
        where: { id: session.id },
        data: { state: snapshot as unknown as Prisma.InputJsonValue, gameStatus: nextStatus, currentTurn },
        include: { players: true, actions: { orderBy: { actionOrder: 'asc' } } },
      });
    });
    if (nextStatus === GameStatus.FINISHED) await this.recordFinishedSession(session.id);
    return this.toPublicSession(updatedSession);
  }

  private async recordFinishedSession(sessionId: string) {
    const session = await this.prisma.gameSession.findUnique({
      where: { id: sessionId },
      include: { players: true, result: true },
    });
    if (!session || session.playMode !== PlayMode.MULTI || session.gameStatus !== GameStatus.FINISHED || session.result) return;

    const outcomes = new Map<string, GameOutcome>();
    if (session.playMode === PlayMode.MULTI) {
      const snapshot = session.state as unknown as MultiplayerBlackjackSnapshot;
      for (const player of snapshot.state.players) {
        if (player.result) outcomes.set(player.userId, this.toGameOutcome(player.result));
      }
    } else {
      const snapshot = session.state as unknown as BlackjackSnapshot;
      const player = session.players.find((candidate) => candidate.playerType === 'USER' && candidate.userId);
      if (player && snapshot.state.result) outcomes.set(player.userId!, this.toGameOutcome(snapshot.state.result));
    }

    const winner = session.players.find((player) => player.userId && outcomes.get(player.userId) === GameOutcome.WIN);
    const isDraw = outcomes.size > 0 && [...outcomes.values()].every((outcome) => outcome === GameOutcome.DRAW);
    await this.prisma.$transaction(async (transaction) => {
      await transaction.gameResult.create({
        data: {
          sessionId,
          winnerPlayerId: winner?.id,
          isDraw,
        },
      });
      await transaction.gameRecord.createMany({
        data: [...outcomes.entries()].map(([userId, outcome]) => ({
          userId,
          sessionId,
          gameType: session.gameType,
          playMode: session.playMode,
          outcome,
        })),
      });
    });
  }

  private toGameOutcome(result: 'PLAYER_WIN' | 'DEALER_WIN' | 'DRAW') {
    return result === 'PLAYER_WIN' ? GameOutcome.WIN : result === 'DEALER_WIN' ? GameOutcome.LOSS : GameOutcome.DRAW;
  }

  private toPublicSession<T extends { gameType: GameType; state: Prisma.JsonValue }>(session: T) {
    if (session.gameType !== GameType.BLACKJACK) return session;

    if ('playMode' in session && session.playMode === PlayMode.MULTI) {
      const snapshot = session.state as unknown as MultiplayerBlackjackSnapshot;
      return { ...session, state: this.toPublicBlackjackState(snapshot.state) };
    }
    const snapshot = session.state as unknown as BlackjackSnapshot;
    return { ...session, state: this.toPublicBlackjackState(snapshot.state) };
  }

  private toPublicBlackjackState<T extends { phase: string; dealerHand: { suit: string; rank: string }[] }>(state: T) {
    if (state.phase !== 'PLAYER_TURN') return state;
    return {
      ...state,
      dealerHand: state.dealerHand.map((card, index) =>
        index === 0 ? card : { suit: 'HIDDEN', rank: '?' },
      ),
    };
  }

  async getSession(sessionId: string) {
    const session = await this.prisma.gameSession.findUnique({
      where: { id: sessionId },
      include: {
        players: { include: { user: { select: { id: true, nickname: true } } } },
        result: true,
      },
    });
    if (!session) throw new NotFoundException('Game session not found.');
    return this.toPublicSession(session);
  }
}
