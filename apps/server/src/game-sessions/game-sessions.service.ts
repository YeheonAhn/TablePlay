import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Worker } from 'node:worker_threads';
import { resolve } from 'node:path';
import { GameOutcome, GameStatus, GameType, OmokColor, PlayMode, Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { BlackjackAction, BlackjackSnapshot } from '../games/blackjack/blackjack.types';
import { BlackjackEngine } from '../games/blackjack/blackjack.engine';
import { MultiplayerBlackjackEngine } from '../games/blackjack/multiplayer-blackjack.engine';
import { MultiplayerBlackjackSnapshot } from '../games/blackjack/multiplayer-blackjack.types';
import { OmokEngine } from '../games/omok/omok.engine';
import { assignMultiplayerColors, assignSinglePlayerColors } from '../games/omok/omok-color-assignment';
import { OMOK_TURN_LIMIT_MS, OmokAction, OmokState } from '../games/omok/omok.types';
import { TicTacToeAi } from '../games/tic-tac-toe/tic-tac-toe.ai';
import { TicTacToeEngine } from '../games/tic-tac-toe/tic-tac-toe.engine';
import { TicTacToeState } from '../games/tic-tac-toe/tic-tac-toe.types';
import { SeotdaBetAction, SeotdaSnapshot, SeotdaState } from '../games/seotda/seotda.types';
import { SeotdaEngine } from '../games/seotda/seotda.engine';
import { SutdaAi } from '../games/seotda/seotda.ai';

const TIC_TAC_TOE_TURN_LIMIT_MS = 10_000;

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
    if (input.gameType === GameType.SEOTDA && input.playMode === PlayMode.SINGLE) return this.startSingleSeotda(userId);
    if (input.playMode === PlayMode.MULTI) {
      if (input.gameType === GameType.OMOK) return this.startMultiplayerOmok(input.roomId!);
      if (input.gameType === GameType.TIC_TAC_TOE) return this.startMultiplayerTicTacToe(input.roomId!);
      if (input.gameType === GameType.SEOTDA) return this.startMultiplayerSeotda(input.roomId!);
      return this.startMultiplayerBlackjack(input.roomId!);
    }

    let initialFinished = false;
    const previousOmokSession = input.gameType === GameType.OMOK && input.playMode === PlayMode.SINGLE
      ? await this.prisma.gameSession.findFirst({
          where: {
            gameType: GameType.OMOK,
            playMode: PlayMode.SINGLE,
            players: { some: { userId } },
          },
          orderBy: { updatedAt: 'desc' },
          include: { players: { where: { userId } } },
        })
      : null;
    const sessionId = await this.prisma.$transaction(async (transaction) => {
      if (input.roomId) {
        const participation = await transaction.roomParticipant.findUnique({
          where: { roomId_userId: { roomId: input.roomId, userId } },
        });
        if (!participation) throw new BadRequestException('User has not joined this room.');
      }

      const blackjack = input.gameType === GameType.BLACKJACK && input.playMode === PlayMode.SINGLE;
      const omok = input.gameType === GameType.OMOK && input.playMode === PlayMode.SINGLE;
      const ticTacToe = input.gameType === GameType.TIC_TAC_TOE && input.playMode === PlayMode.SINGLE;
      const engine = blackjack ? new BlackjackEngine() : omok ? new OmokEngine() : ticTacToe ? new TicTacToeEngine() : undefined;
      initialFinished = engine?.getState().phase === 'FINISHED';
      const previousColor = previousOmokSession?.players[0]?.stoneColor as OmokColor | null | undefined;
      const singlePlayerColors = omok
        ? assignSinglePlayerColors(Math.random(), previousColor ?? undefined)
        : undefined;

      const session = await transaction.gameSession.create({
        data: {
          gameType: input.gameType!,
          playMode: input.playMode!,
          roomId: input.roomId,
          gameStatus: initialFinished ? GameStatus.FINISHED : engine ? GameStatus.PLAYING : GameStatus.WAITING,
          state: engine
            ? ((blackjack ? (engine as BlackjackEngine).getSnapshot() : engine.getState()) as unknown as Prisma.InputJsonValue)
            : {},
          players: {
            create: [
              {
                userId,
                playerType: 'USER',
                turnOrder: omok ? (singlePlayerColors?.player === 'BLACK' ? 1 : 2) : 1,
                stoneColor: singlePlayerColors?.player,
              },
              ...(input.playMode === PlayMode.SINGLE
                ? [{
                    playerType: 'COMPUTER' as const,
                    turnOrder: omok ? (singlePlayerColors?.opponent === 'BLACK' ? 1 : 2) : 2,
                    stoneColor: singlePlayerColors?.opponent,
                  }]
                : []),
            ],
          },
        },
        include: { players: true },
      });

      if (omok && singlePlayerColors?.player === 'WHITE') {
        const computerMove = await this.calculateOmokMove((engine as OmokEngine).getState(), 'BLACK');
        (engine as OmokEngine).applyAction(computerMove);
        await transaction.gameSession.update({
          where: { id: session.id },
          data: {
            state: (engine as OmokEngine).getState() as unknown as Prisma.InputJsonValue,
            currentTurn: 2,
          },
        });
      }

      return session.id;
    });

    if (initialFinished) await this.recordFinishedSession(sessionId);
    return this.getSession(sessionId);
  }

  private async startSingleSeotda(userId: string) {
    await this.prisma.seotdaBankroll.upsert({ where: { id: 1 }, update: {}, create: { id: 1, singleAiPoints: 10_000 } });
    const engine = new SeotdaEngine([{ userId, playerType: 'USER' }, { userId: null, playerType: 'COMPUTER' }]);
    const session = await this.prisma.gameSession.create({
      data: {
        gameType: GameType.SEOTDA, playMode: PlayMode.SINGLE, gameStatus: GameStatus.PLAYING, currentTurn: 1,
        state: engine.getSnapshot() as unknown as Prisma.InputJsonValue,
        players: { create: [{ userId, playerType: 'USER', turnOrder: 1 }, { playerType: 'COMPUTER', turnOrder: 2 }] },
      },
    });
    return this.getSession(session.id);
  }

  async startMultiplayerSeotda(roomId: string) {
    const room = await this.prisma.gameRoom.findUnique({ where: { id: roomId }, include: { participants: { orderBy: { joinedAt: 'asc' } } } });
    if (!room) throw new NotFoundException('Room not found.');
    if (room.gameType !== GameType.SEOTDA) throw new BadRequestException('This room is not a Seotda room.');
    if (room.participants.length !== 2 || room.participants.some((participant) => !participant.isReady)) throw new ConflictException('Two ready players are required.');
    const existing = await this.prisma.gameSession.findFirst({ where: { roomId, gameStatus: { in: [GameStatus.WAITING, GameStatus.PLAYING] } }, orderBy: { updatedAt: 'desc' } });
    if (existing) return this.getSession(existing.id);
    const engine = new SeotdaEngine(room.participants.map((participant) => ({ userId: participant.userId, playerType: 'USER' as const })));
    const session = await this.prisma.gameSession.create({
      data: {
        gameType: GameType.SEOTDA, playMode: PlayMode.MULTI, roomId, gameStatus: GameStatus.PLAYING, currentTurn: 1,
        state: engine.getSnapshot() as unknown as Prisma.InputJsonValue,
        players: { create: room.participants.map((participant, index) => ({ userId: participant.userId, playerType: 'USER' as const, turnOrder: index + 1 })) },
      },
    });
    return this.getSession(session.id);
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

  async startMultiplayerOmok(roomId: string) {
    const room = await this.prisma.gameRoom.findUnique({
      where: { id: roomId },
      include: { participants: { orderBy: { joinedAt: 'asc' } } },
    });
    if (!room) throw new NotFoundException('Room not found.');
    if (room.gameType !== GameType.OMOK) throw new BadRequestException('This room is not an omok room.');
    if (room.participants.length !== 2 || room.participants.some((participant) => !participant.isReady)) {
      throw new ConflictException('Two ready players are required.');
    }

    const existing = await this.prisma.gameSession.findFirst({
      where: { roomId, gameStatus: { in: [GameStatus.WAITING, GameStatus.PLAYING] } },
      orderBy: { updatedAt: 'desc' },
    });
    if (existing) return this.getSession(existing.id);

    const completedMatchCount = await this.prisma.gameSession.count({
      where: { roomId, gameType: GameType.OMOK, gameStatus: GameStatus.FINISHED },
    });
    const colors = assignMultiplayerColors(
      room.participants.map((participant) => participant.userId),
      completedMatchCount,
    );
    const engine = new OmokEngine();
    const initialState: OmokState = {
      ...engine.getState(),
      turnDeadlineAt: new Date(Date.now() + OMOK_TURN_LIMIT_MS).toISOString(),
    };
    const session = await this.prisma.gameSession.create({
      data: {
        gameType: GameType.OMOK,
        playMode: PlayMode.MULTI,
        roomId,
        gameStatus: GameStatus.PLAYING,
        currentTurn: 1,
        state: initialState as unknown as Prisma.InputJsonValue,
        players: {
          create: colors.map((assignment, index) => ({
            userId: assignment.userId,
            playerType: 'USER' as const,
            turnOrder: index + 1,
            stoneColor: assignment.color,
          })),
        },
      },
    });
    return this.getSession(session.id);
  }

  async startMultiplayerTicTacToe(roomId: string) {
    const room = await this.prisma.gameRoom.findUnique({
      where: { id: roomId },
      include: { participants: { orderBy: { joinedAt: 'asc' } } },
    });
    if (!room) throw new NotFoundException('Room not found.');
    if (room.gameType !== GameType.TIC_TAC_TOE) throw new BadRequestException('This room is not a tic-tac-toe room.');
    if (room.participants.length !== 2 || room.participants.some((participant) => !participant.isReady)) {
      throw new ConflictException('Two ready players are required.');
    }
    const existing = await this.prisma.gameSession.findFirst({
      where: { roomId, gameStatus: { in: [GameStatus.WAITING, GameStatus.PLAYING] } },
      orderBy: { updatedAt: 'desc' },
    });
    if (existing) return this.getSession(existing.id);

    const engine = new TicTacToeEngine();
    const state: TicTacToeState = {
      ...engine.getState(),
      turnDeadlineAt: new Date(Date.now() + TIC_TAC_TOE_TURN_LIMIT_MS).toISOString(),
    };
    const session = await this.prisma.gameSession.create({
      data: {
        gameType: GameType.TIC_TAC_TOE,
        playMode: PlayMode.MULTI,
        roomId,
        gameStatus: GameStatus.PLAYING,
        currentTurn: 1,
        state: state as unknown as Prisma.InputJsonValue,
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

  async applySeotdaAction(sessionId: string, userId: string, action: SeotdaBetAction, cardIndex?: number) {
    if (!['HALF', 'CALL', 'DIE', 'SELECT_CARD'].includes(action)) throw new BadRequestException('Unsupported Seotda action.');
    const session = await this.prisma.gameSession.findUnique({ where: { id: sessionId }, include: { players: true } });
    if (!session) throw new NotFoundException('Game session not found.');
    if (session.gameType !== GameType.SEOTDA) throw new BadRequestException('Session is not Seotda.');
    const player = session.players.find((candidate) => candidate.userId === userId);
    if (!player) throw new ConflictException('User is not a Seotda player.');
    const snapshot = session.state as unknown as SeotdaSnapshot;
    const currentPlayer = snapshot.state.players[snapshot.state.activePlayerIndex];
    if (currentPlayer.userId !== userId) throw new ConflictException('It is not your turn.');
    if (action === 'SELECT_CARD') {
      if (typeof cardIndex !== 'number') throw new BadRequestException('An open card must be selected.');
      const engine = SeotdaEngine.fromSnapshot(snapshot);
      try { engine.selectOpenCard(cardIndex); } catch (error) { throw new ConflictException(error instanceof Error ? error.message : 'Invalid open card.'); }
      let nextSnapshot = engine.getSnapshot();
      if (session.playMode === PlayMode.SINGLE && nextSnapshot.state.phase === 'OPEN_CARD_SELECTION' && nextSnapshot.state.activePlayerIndex === 1) {
        engine.selectOpenCard(this.chooseAiOpenCard(nextSnapshot.state));
        nextSnapshot = engine.getSnapshot();
      }
      const updated = await this.prisma.gameSession.update({ where: { id: sessionId }, data: { state: nextSnapshot as unknown as Prisma.InputJsonValue, currentTurn: nextSnapshot.state.activePlayerIndex + 1 }, include: { players: true } });
      return this.getSession(updated.id);
    }
    const amount = this.seotdaBetAmount(snapshot.state, action);
    if (amount > 0) await this.assertSeotdaPointsAvailable(userId, session.playMode, currentPlayer.contribution, amount);
    const engine = SeotdaEngine.fromSnapshot(snapshot);
    try { engine.applyAction(action); } catch (error) { throw new ConflictException(error instanceof Error ? error.message : 'Invalid Seotda action.'); }
    const nextSnapshot = engine.getSnapshot();
    const nextStatus = nextSnapshot.state.phase === 'FINISHED' ? GameStatus.FINISHED : GameStatus.PLAYING;
    const updatedSession = await this.prisma.gameSession.update({ where: { id: sessionId }, data: { state: nextSnapshot as unknown as Prisma.InputJsonValue, gameStatus: nextStatus, currentTurn: nextStatus === GameStatus.FINISHED ? null : nextSnapshot.state.activePlayerIndex + 1, endTime: nextStatus === GameStatus.FINISHED ? new Date() : undefined }, include: { players: true } });
    if (nextStatus === GameStatus.FINISHED) {
      await this.settleSeotda(session.playMode, updatedSession.state as unknown as SeotdaSnapshot, session.players);
      if (session.roomId) await this.resetRoomReadyState(session.roomId);
    }
    if (session.playMode === PlayMode.SINGLE && nextSnapshot.state.phase !== 'FINISHED') {
      const ai = nextSnapshot.state.players.find((candidate) => candidate.playerType === 'COMPUTER');
      if (ai && nextSnapshot.state.players[nextSnapshot.state.activePlayerIndex].playerType === 'COMPUTER') {
        const aiAction = SutdaAi.chooseAction(nextSnapshot.state);
        return this.applySeotdaAiAction(updatedSession.id, aiAction);
      }
    }
    return this.getSession(sessionId);
  }

  private chooseAiOpenCard(state: SeotdaState) {
    const ai = state.players[state.activePlayerIndex];
    return ai.cards[1].month > ai.cards[0].month ? 1 : 0;
  }

  private async applySeotdaAiAction(sessionId: string, action: SeotdaBetAction) {
    const session = await this.prisma.gameSession.findUnique({ where: { id: sessionId }, include: { players: true } });
    if (!session) throw new NotFoundException('Game session not found.');
    const snapshot = session.state as unknown as SeotdaSnapshot;
    const ai = snapshot.state.players.find((candidate) => candidate.playerType === 'COMPUTER');
    if (!ai) return this.getSession(sessionId);
    const amount = this.seotdaBetAmount(snapshot.state, action);
    const bankroll = await this.prisma.seotdaBankroll.findUnique({ where: { id: 1 } });
    if (bankroll && bankroll.singleAiPoints - ai.contribution < amount) action = 'DIE';
    const engine = SeotdaEngine.fromSnapshot(snapshot);
    engine.applyAction(action);
    const nextSnapshot = engine.getSnapshot();
    const nextStatus = nextSnapshot.state.phase === 'FINISHED' ? GameStatus.FINISHED : GameStatus.PLAYING;
    const updatedSession = await this.prisma.gameSession.update({ where: { id: sessionId }, data: { state: nextSnapshot as unknown as Prisma.InputJsonValue, gameStatus: nextStatus, currentTurn: nextStatus === GameStatus.FINISHED ? null : nextSnapshot.state.activePlayerIndex + 1, endTime: nextStatus === GameStatus.FINISHED ? new Date() : undefined }, include: { players: true } });
    if (nextStatus === GameStatus.FINISHED) await this.settleSeotda(session.playMode, updatedSession.state as unknown as SeotdaSnapshot, session.players);
    return this.getSession(sessionId);
  }

  private seotdaBetAmount(state: SeotdaState, action: SeotdaBetAction) {
    if (action === 'DIE') return 0;
    const player = state.players[state.activePlayerIndex];
    const target = action === 'CALL' ? state.currentBet : state.bettingRound === 1 ? 50 : Math.max(state.currentBet * 2, Math.ceil(state.pot / 2));
    return Math.max(0, target - player.contribution);
  }

  private async assertSeotdaPointsAvailable(userId: string, mode: PlayMode, contribution: number, amount: number) {
    if (mode === PlayMode.SINGLE) {
      const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { singleSeotdaPoints: true } });
      if (!user || user.singleSeotdaPoints - contribution < amount) throw new ConflictException('Not enough Seotda points.');
      return;
    }
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { multiSeotdaPoints: true } });
    if (!user || user.multiSeotdaPoints - contribution < amount) throw new ConflictException('Not enough Seotda points.');
  }

  private async settleSeotda(mode: PlayMode, snapshot: SeotdaSnapshot, players: { userId: string | null }[]) {
    const winner = snapshot.state.winnerIndex;
    await this.prisma.$transaction(async (transaction) => {
      for (const [index, player] of snapshot.state.players.entries()) {
        if (!player.userId) {
          const aiDelta = winner === undefined ? 0 : winner === index ? snapshot.state.pot - player.contribution : -player.contribution;
          const bank = await transaction.seotdaBankroll.upsert({ where: { id: 1 }, update: {}, create: { id: 1, singleAiPoints: 10_000 } });
          const nextAiPoints = bank.singleAiPoints + aiDelta;
          await transaction.seotdaBankroll.update({ where: { id: 1 }, data: { singleAiPoints: nextAiPoints <= 0 ? 10_000 : nextAiPoints } });
          continue;
        }
        const delta = winner === undefined ? 0 : winner === index ? snapshot.state.pot - player.contribution : -player.contribution;
        if (mode === PlayMode.SINGLE) {
          const user = await transaction.user.findUnique({ where: { id: player.userId }, select: { singleSeotdaPoints: true } });
          const next = (user?.singleSeotdaPoints ?? 0) + delta;
          await transaction.user.update({ where: { id: player.userId }, data: { singleSeotdaPoints: next <= 0 ? 10_000 : next } });
        } else {
          const user = await transaction.user.findUnique({ where: { id: player.userId }, select: { multiSeotdaPoints: true } });
          const next = (user?.multiSeotdaPoints ?? 0) + delta;
          await transaction.user.update({ where: { id: player.userId }, data: { multiSeotdaPoints: next <= 0 ? 10_000 : next } });
        }
      }
    });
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
    if (nextStatus === GameStatus.FINISHED && session.roomId) await this.resetRoomReadyState(session.roomId);
    return this.toPublicSession(updatedSession);
  }

  async applyOmokAction(sessionId: string, userId: string, action: OmokAction) {
    const session = await this.prisma.gameSession.findUnique({
      where: { id: sessionId },
      include: { players: true, actions: { orderBy: { actionOrder: 'desc' }, take: 1 } },
    });
    if (!session) throw new NotFoundException('Game session not found.');
    if (session.gameType !== GameType.OMOK) throw new BadRequestException('Session is not omok.');

    const currentState = session.state as unknown as OmokState;
    if (session.playMode === PlayMode.MULTI && this.isOmokTurnExpired(currentState)) {
      await this.expireOmokTurn(sessionId);
      throw new ConflictException('The Omok turn has expired.');
    }

    const player = session.players.find((candidate) => candidate.userId === userId);
    if (!player || !player.stoneColor) throw new ConflictException('User is not an Omok player.');

    const engine = OmokEngine.fromState(session.state as unknown as OmokState);
    if (engine.getState().currentPlayer !== player.stoneColor) {
      throw new ConflictException('It is not your turn.');
    }
    const before = engine.getState();
    try {
      engine.applyAction(action);
    } catch (error) {
      throw new ConflictException(error instanceof Error ? error.message : 'Invalid Omok move.');
    }

    const actions = [{ playerId: player.id, before, after: engine.getState() }];
    if (session.playMode === PlayMode.SINGLE && engine.getState().phase === 'PLAYING') {
      const computer = session.players.find((candidate) => candidate.playerType === 'COMPUTER');
      if (computer?.stoneColor === engine.getState().currentPlayer) {
        const computerBefore = engine.getState();
        const computerMove = await this.calculateOmokMove(computerBefore, computer.stoneColor);
        engine.applyAction(computerMove);
        actions.push({ playerId: computer.id, before: computerBefore, after: engine.getState() });
      }
    }

    const nextState = engine.getState();
    const stateToSave: OmokState = session.playMode === PlayMode.MULTI && nextState.phase === 'PLAYING'
      ? { ...nextState, turnDeadlineAt: new Date(Date.now() + OMOK_TURN_LIMIT_MS).toISOString() }
      : nextState;
    const nextStatus = stateToSave.phase === 'FINISHED' ? GameStatus.FINISHED : GameStatus.PLAYING;
    const actionOrder = session.actions[0]?.actionOrder ?? 0;
    const updatedSession = await this.prisma.$transaction(async (transaction) => {
      for (const [index, gameAction] of actions.entries()) {
        await transaction.gameAction.create({
          data: {
            sessionId,
            playerId: gameAction.playerId,
            actionType: 'OMOK_MOVE',
            payload: { before: gameAction.before, after: gameAction.after },
            actionOrder: actionOrder + index + 1,
            isValid: true,
          },
        });
      }
      return transaction.gameSession.update({
        where: { id: sessionId },
        data: {
          state: stateToSave as unknown as Prisma.InputJsonValue,
          gameStatus: nextStatus,
          currentTurn: nextStatus === GameStatus.FINISHED ? null : stateToSave.currentPlayer === 'BLACK' ? 1 : 2,
          endTime: nextStatus === GameStatus.FINISHED ? new Date() : undefined,
        },
        include: { players: true, actions: { orderBy: { actionOrder: 'asc' } } },
      });
    });
    if (nextStatus === GameStatus.FINISHED && session.roomId) await this.resetRoomReadyState(session.roomId);
    return this.getSession(updatedSession.id);
  }

  async applyTicTacToeAction(sessionId: string, userId: string, cell: number) {
    const session = await this.prisma.gameSession.findUnique({
      where: { id: sessionId },
      include: { players: true, actions: { orderBy: { actionOrder: 'desc' }, take: 1 } },
    });
    if (!session) throw new NotFoundException('Game session not found.');
    if (session.gameType !== GameType.TIC_TAC_TOE) {
      throw new BadRequestException('Session is not tic-tac-toe.');
    }

    const player = session.players.find((candidate) => candidate.userId === userId && candidate.playerType === 'USER');
    if (!player) throw new ConflictException('User is not a tic-tac-toe player.');
    const engine = TicTacToeEngine.fromState(session.state as unknown as TicTacToeState);
    const currentState = engine.getState();
    if (session.playMode === PlayMode.MULTI && currentState.turnDeadlineAt && Date.parse(currentState.turnDeadlineAt) <= Date.now()) {
      await this.expireTicTacToeTurn(sessionId);
      throw new ConflictException('The turn has expired.');
    }
    const playerMark = session.playMode === PlayMode.SINGLE ? 'X' : player.turnOrder === 1 ? 'X' : 'O';
    if (currentState.currentPlayer !== playerMark) throw new ConflictException('It is not your turn.');

    const actions: { playerId: string; before: TicTacToeState; after: TicTacToeState }[] = [];
    const before = engine.getState();
    try {
      engine.applyMove(cell);
    } catch (error) {
      throw new ConflictException(error instanceof Error ? error.message : 'Invalid tic-tac-toe move.');
    }
    actions.push({ playerId: player.id, before, after: engine.getState() });

    const computer = session.players.find((candidate) => candidate.playerType === 'COMPUTER');
    if (session.playMode === PlayMode.SINGLE && computer && engine.getState().phase === 'PLAYING') {
      const computerBefore = engine.getState();
      const computerMove = TicTacToeAi.chooseMove(computerBefore, 'O');
      engine.applyMove(computerMove);
      actions.push({ playerId: computer.id, before: computerBefore, after: engine.getState() });
    }

    const nextState = engine.getState();
    const stateToSave: TicTacToeState = session.playMode === PlayMode.MULTI && nextState.phase === 'PLAYING'
      ? { ...nextState, turnDeadlineAt: new Date(Date.now() + TIC_TAC_TOE_TURN_LIMIT_MS).toISOString() }
      : nextState;
    const nextStatus = stateToSave.phase === 'FINISHED' ? GameStatus.FINISHED : GameStatus.PLAYING;
    const actionOrder = session.actions[0]?.actionOrder ?? 0;
    const updatedSession = await this.prisma.$transaction(async (transaction) => {
      for (const [index, gameAction] of actions.entries()) {
        await transaction.gameAction.create({
          data: {
            sessionId,
            playerId: gameAction.playerId,
            actionType: 'TIC_TAC_TOE_MOVE',
            payload: { before: gameAction.before, after: gameAction.after },
            actionOrder: actionOrder + index + 1,
            isValid: true,
          },
        });
      }
      return transaction.gameSession.update({
        where: { id: sessionId },
        data: {
          state: stateToSave as unknown as Prisma.InputJsonValue,
          gameStatus: nextStatus,
          currentTurn: nextStatus === GameStatus.FINISHED ? null : stateToSave.currentPlayer === 'X' ? 1 : 2,
          endTime: nextStatus === GameStatus.FINISHED ? new Date() : undefined,
        },
        include: { players: true, actions: { orderBy: { actionOrder: 'asc' } } },
      });
    });
    if (nextStatus === GameStatus.FINISHED && session.roomId) await this.resetRoomReadyState(session.roomId);
    return this.getSession(updatedSession.id);
  }

  async expireOmokTurn(sessionId: string) {
    const session = await this.prisma.gameSession.findUnique({ where: { id: sessionId } });
    if (!session || session.gameType !== GameType.OMOK || session.playMode !== PlayMode.MULTI) return session ? this.getSession(sessionId) : null;
    const state = session.state as unknown as OmokState;
    if (state.phase === 'FINISHED' || !this.isOmokTurnExpired(state)) return this.getSession(sessionId);

    const nextPlayer = state.currentPlayer === 'BLACK' ? 'WHITE' : 'BLACK';
    const nextState: OmokState = {
      ...state,
      currentPlayer: nextPlayer,
      turnDeadlineAt: new Date(Date.now() + OMOK_TURN_LIMIT_MS).toISOString(),
    };
    await this.prisma.gameSession.update({
      where: { id: sessionId },
      data: {
        state: nextState as unknown as Prisma.InputJsonValue,
        gameStatus: GameStatus.PLAYING,
        currentTurn: nextPlayer === 'BLACK' ? 1 : 2,
      },
    });
    return this.getSession(sessionId);
  }

  private isOmokTurnExpired(state: OmokState) {
    return Boolean(state.turnDeadlineAt && Date.parse(state.turnDeadlineAt) <= Date.now());
  }

  async expireTicTacToeTurn(sessionId: string) {
    const session = await this.prisma.gameSession.findUnique({
      where: { id: sessionId },
      include: { players: true, actions: { orderBy: { actionOrder: 'desc' }, take: 1 } },
    });
    if (!session || session.gameType !== GameType.TIC_TAC_TOE || session.playMode !== PlayMode.MULTI) return session ? this.getSession(sessionId) : null;
    const state = session.state as unknown as TicTacToeState;
    if (state.phase === 'FINISHED' || !state.turnDeadlineAt || Date.parse(state.turnDeadlineAt) > Date.now()) return this.getSession(sessionId);

    const engine = TicTacToeEngine.fromState(state);
    const timedOutPlayer = state.currentPlayer === 'X' ? 1 : 2;
    const player = session.players.find((candidate) => candidate.turnOrder === timedOutPlayer);
    const emptyCells = state.board.map((mark, cell) => mark === 'EMPTY' ? cell : -1).filter((cell) => cell >= 0);
    if (!player || emptyCells.length === 0) return this.getSession(sessionId);
    const before = engine.getState();
    const randomCell = emptyCells[Math.floor(Math.random() * emptyCells.length)];
    engine.applyMove(randomCell);
    const next = engine.getState();
    const nextState: TicTacToeState = next.phase === 'PLAYING'
      ? { ...next, turnDeadlineAt: new Date(Date.now() + TIC_TAC_TOE_TURN_LIMIT_MS).toISOString() }
      : next;
    const nextStatus = nextState.phase === 'FINISHED' ? GameStatus.FINISHED : GameStatus.PLAYING;
    const actionOrder = session.actions[0]?.actionOrder ?? 0;
    await this.prisma.$transaction(async (transaction) => {
      await transaction.gameAction.create({
        data: {
          sessionId,
          playerId: player.id,
          actionType: 'TIC_TAC_TOE_TIMEOUT_MOVE',
          payload: { before, after: nextState, automatic: true },
          actionOrder: actionOrder + 1,
          isValid: true,
        },
      });
      await transaction.gameSession.update({
        where: { id: sessionId },
        data: {
          state: nextState as unknown as Prisma.InputJsonValue,
          gameStatus: nextStatus,
          currentTurn: nextStatus === GameStatus.FINISHED ? null : nextState.currentPlayer === 'X' ? 1 : 2,
          endTime: nextStatus === GameStatus.FINISHED ? new Date() : undefined,
        },
      });
    });
    if (nextStatus === GameStatus.FINISHED && session.roomId) await this.resetRoomReadyState(session.roomId);
    return this.getSession(sessionId);
  }

  private calculateOmokMove(state: OmokState, color: OmokColor) {
    return new Promise<OmokAction>((resolveMove, reject) => {
      const worker = new Worker(resolve(__dirname, '../games/omok/omok-ai.worker.js'));
      const finish = () => worker.terminate().catch(() => undefined);
      worker.once('message', (message: { move?: OmokAction; error?: string }) => {
        finish();
        if (message.move) resolveMove(message.move);
        else reject(new ConflictException(message.error ?? 'Failed to calculate an Omok move.'));
      });
      worker.once('error', (error) => {
        finish();
        reject(new ConflictException(error.message));
      });
      worker.postMessage({ state, color });
    });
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
    if (nextStatus === GameStatus.FINISHED && session.roomId) await this.resetRoomReadyState(session.roomId);
    return this.toPublicSession(updatedSession);
  }

  private async resetRoomReadyState(roomId: string) {
    await this.prisma.roomParticipant.updateMany({
      where: { roomId },
      data: { isReady: false },
    });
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
    if (session.gameType === GameType.SEOTDA) {
      const snapshot = session.state as unknown as SeotdaSnapshot;
      return { ...session, state: snapshot.state };
    }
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
