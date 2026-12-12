import { IncomingMessage } from 'node:http';
import { Injectable } from '@nestjs/common';
import { ConnectedSocket, MessageBody, SubscribeMessage, WebSocketGateway } from '@nestjs/websockets';
import { WebSocket } from 'ws';
import { AuthService } from '../auth/auth.service';
import { AuthenticatedUser } from '../auth/auth.types';
import { RoomsService } from '../rooms/rooms.service';
import { GameSessionsService } from '../game-sessions/game-sessions.service';
import { SeotdaBetAction } from '../games/seotda/seotda.types';

type ConnectedClient = { user: AuthenticatedUser; rooms: Set<string> };
type RoomMessage = { roomId: string; password?: string };
type ReadyMessage = { roomId: string; isReady: boolean };
type SessionActionMessage = { sessionId: string; action: 'HIT' | 'STAND' | 'HALF' | 'CALL' | 'DIE' | 'SELECT_CARD'; cardIndex?: number; row?: number; column?: number; cell?: number };

@Injectable()
@WebSocketGateway({ path: '/multiplayer' })
export class MultiplayerGateway {
  private readonly clients = new Map<WebSocket, ConnectedClient>();
  private readonly roomClients = new Map<string, Set<WebSocket>>();
  private readonly omokTimers = new Map<string, NodeJS.Timeout>();
  private readonly ticTacToeTimers = new Map<string, NodeJS.Timeout>();

  constructor(
    private readonly authService: AuthService,
    private readonly roomsService: RoomsService,
    private readonly gameSessionsService: GameSessionsService,
  ) {}

  async handleConnection(client: WebSocket, request: IncomingMessage) {
    const token = this.getToken(request);
    if (!token) return this.close(client, 'Bearer token is required.');

    try {
      const user = await this.authService.authenticate(token);
      this.clients.set(client, { user, rooms: new Set() });
      this.send(client, 'connected', { user });
    } catch {
      this.close(client, 'Invalid access token.');
    }
  }

  async handleDisconnect(client: WebSocket) {
    const connection = this.clients.get(client);
    if (!connection) return;

    const roomIds = [...connection.rooms];
    for (const roomId of roomIds) {
      this.removeFromRoom(client, roomId);
      this.broadcast(roomId, 'room.user_left', { roomId, userId: connection.user.id });
    }
    this.clients.delete(client);

    await new Promise((resolve) => setTimeout(resolve, 1000));
    for (const roomId of roomIds) {
      const hasAnotherConnection = [...this.clients.values()].some(
        (candidate) => candidate.user.id === connection.user.id && candidate.rooms.has(roomId),
      );
      if (hasAnotherConnection) continue;

      try {
        const result = await this.roomsService.leaveRoom(roomId, connection.user.id);
        if (!result.deleted) await this.broadcastRoomState(roomId);
      } catch {
        // The room may already have been deleted by an explicit leave event.
      }
    }
  }

  @SubscribeMessage('room.join')
  async joinRoom(@ConnectedSocket() client: WebSocket, @MessageBody() message: RoomMessage) {
    const connection = this.requireConnection(client);
    const room = await this.roomsService.joinRoom(message.roomId, connection.user.id, message.password);
    this.addToRoom(client, message.roomId);
    await this.broadcastRoomState(message.roomId);
    return { event: 'room.updated', data: room };
  }

  @SubscribeMessage('room.ready')
  async setReady(@ConnectedSocket() client: WebSocket, @MessageBody() message: ReadyMessage) {
    const connection = this.requireConnection(client);
    const room = await this.roomsService.setReady(message.roomId, connection.user.id, message.isReady);
    await this.broadcastRoomState(message.roomId);
    if ((room.gameType === 'BLACKJACK' || room.gameType === 'OMOK' || room.gameType === 'TIC_TAC_TOE' || room.gameType === 'SEOTDA') && room.participants.length === 2 && room.participants.every((participant) => participant.isReady)) {
      const session = room.gameType === 'OMOK'
        ? await this.gameSessionsService.startMultiplayerOmok(message.roomId)
        : room.gameType === 'TIC_TAC_TOE'
          ? await this.gameSessionsService.startMultiplayerTicTacToe(message.roomId)
          : room.gameType === 'SEOTDA'
            ? await this.gameSessionsService.startMultiplayerSeotda(message.roomId)
            : await this.gameSessionsService.startMultiplayerBlackjack(message.roomId);
      this.broadcast(message.roomId, 'session.started', session);
      if (room.gameType === 'OMOK') this.scheduleOmokTimeout(session);
      if (room.gameType === 'TIC_TAC_TOE') this.scheduleTicTacToeTimeout(session);
    }
    return { event: 'room.updated', data: room };
  }

  @SubscribeMessage('room.leave')
  async leaveRoom(@ConnectedSocket() client: WebSocket, @MessageBody() message: RoomMessage) {
    const connection = this.requireConnection(client);
    const result = await this.roomsService.leaveRoom(message.roomId, connection.user.id);
    this.removeFromRoom(client, message.roomId);
    if (!result.deleted) await this.broadcastRoomState(message.roomId);
    return { event: 'room.left', data: { roomId: message.roomId } };
  }

  @SubscribeMessage('session.action')
  async applySessionAction(@ConnectedSocket() client: WebSocket, @MessageBody() message: SessionActionMessage) {
    const connection = this.requireConnection(client);
    const session = typeof message.row === 'number' && typeof message.column === 'number'
      ? await this.gameSessionsService.applyOmokAction(message.sessionId, connection.user.id, { row: message.row, column: message.column })
      : typeof message.cell === 'number'
        ? await this.gameSessionsService.applyTicTacToeAction(message.sessionId, connection.user.id, message.cell)
      : ['HALF', 'CALL', 'DIE', 'SELECT_CARD'].includes(message.action)
        ? await this.gameSessionsService.applySeotdaAction(message.sessionId, connection.user.id, message.action as SeotdaBetAction, message.cardIndex)
        : await this.gameSessionsService.applyBlackjackAction(message.sessionId, connection.user.id, message.action as 'HIT' | 'STAND');
    if (session.roomId) this.broadcast(session.roomId, 'session.updated', session);
    else this.send(client, 'session.updated', session);
    if (session.gameType === 'OMOK') this.scheduleOmokTimeout(session);
    if (session.gameType === 'TIC_TAC_TOE') this.scheduleTicTacToeTimeout(session);
  }

  private scheduleTicTacToeTimeout(session: { id: string; roomId: string | null; gameType: string; state: unknown }) {
    const state = session.state as { phase: string; turnDeadlineAt?: string };
    const existingTimer = this.ticTacToeTimers.get(session.id);
    if (existingTimer) clearTimeout(existingTimer);
    if (session.gameType !== 'TIC_TAC_TOE' || state.phase === 'FINISHED' || !state.turnDeadlineAt) {
      this.ticTacToeTimers.delete(session.id);
      return;
    }
    const delay = Math.max(0, Date.parse(state.turnDeadlineAt) - Date.now());
    const timer = setTimeout(async () => {
      this.ticTacToeTimers.delete(session.id);
      const updatedSession = await this.gameSessionsService.expireTicTacToeTurn(session.id);
      if (updatedSession?.roomId) {
        this.broadcast(updatedSession.roomId, 'session.updated', updatedSession);
        this.scheduleTicTacToeTimeout(updatedSession as { id: string; roomId: string | null; gameType: string; state: unknown });
      }
    }, delay);
    this.ticTacToeTimers.set(session.id, timer);
  }

  private scheduleOmokTimeout(session: { id: string; roomId: string | null; gameType: string; state: unknown }) {
    const state = session.state as { phase: string; turnDeadlineAt?: string };
    const existingTimer = this.omokTimers.get(session.id);
    if (existingTimer) clearTimeout(existingTimer);
    if (session.gameType !== 'OMOK' || state.phase === 'FINISHED' || !state.turnDeadlineAt) {
      this.omokTimers.delete(session.id);
      return;
    }

    const delay = Math.max(0, Date.parse(state.turnDeadlineAt) - Date.now());
    const timer = setTimeout(async () => {
      this.omokTimers.delete(session.id);
      const expiredSession = await this.gameSessionsService.expireOmokTurn(session.id);
      if (expiredSession?.roomId) {
        this.broadcast(expiredSession.roomId, 'session.updated', expiredSession);
        this.scheduleOmokTimeout(expiredSession as { id: string; roomId: string | null; gameType: string; state: unknown });
      }
    }, delay);
    this.omokTimers.set(session.id, timer);
  }

  private async broadcastRoomState(roomId: string) {
    const room = await this.roomsService.getRoom(roomId);
    this.broadcast(roomId, 'room.updated', room);
  }

  private addToRoom(client: WebSocket, roomId: string) {
    const connection = this.requireConnection(client);
    connection.rooms.add(roomId);
    const clients = this.roomClients.get(roomId) ?? new Set<WebSocket>();
    clients.add(client);
    this.roomClients.set(roomId, clients);
  }

  private removeFromRoom(client: WebSocket, roomId: string) {
    const connection = this.clients.get(client);
    connection?.rooms.delete(roomId);
    const clients = this.roomClients.get(roomId);
    clients?.delete(client);
    if (clients?.size === 0) this.roomClients.delete(roomId);
  }

  private broadcast(roomId: string, event: string, data: unknown) {
    for (const client of this.roomClients.get(roomId) ?? []) this.send(client, event, data);
  }

  private send(client: WebSocket, event: string, data: unknown) {
    if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({ event, data }));
  }

  private requireConnection(client: WebSocket) {
    const connection = this.clients.get(client);
    if (!connection) throw new Error('WebSocket connection is not authenticated.');
    return connection;
  }

  private getToken(request: IncomingMessage) {
    const url = new URL(request.url ?? '/', 'http://localhost');
    const queryToken = url.searchParams.get('token');
    const authorization = request.headers.authorization;
    return queryToken ?? (authorization?.startsWith('Bearer ') ? authorization.slice(7) : undefined);
  }

  private close(client: WebSocket, reason: string) {
    client.close(1008, reason);
  }
}
