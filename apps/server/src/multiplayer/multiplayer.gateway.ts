import { IncomingMessage } from 'node:http';
import { Injectable } from '@nestjs/common';
import { ConnectedSocket, MessageBody, SubscribeMessage, WebSocketGateway } from '@nestjs/websockets';
import { WebSocket } from 'ws';
import { AuthService } from '../auth/auth.service';
import { AuthenticatedUser } from '../auth/auth.types';
import { RoomsService } from '../rooms/rooms.service';
import { GameSessionsService } from '../game-sessions/game-sessions.service';

type ConnectedClient = { user: AuthenticatedUser; rooms: Set<string> };
type RoomMessage = { roomId: string; password?: string };
type ReadyMessage = { roomId: string; isReady: boolean };
type SessionActionMessage = { sessionId: string; action: 'HIT' | 'STAND' };

@Injectable()
@WebSocketGateway({ path: '/multiplayer' })
export class MultiplayerGateway {
  private readonly clients = new Map<WebSocket, ConnectedClient>();
  private readonly roomClients = new Map<string, Set<WebSocket>>();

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
    if (room.gameType === 'BLACKJACK' && room.participants.length >= 2 && room.participants.every((participant) => participant.isReady)) {
      const session = await this.gameSessionsService.startMultiplayerBlackjack(message.roomId);
      this.broadcast(message.roomId, 'session.started', session);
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
    const session = await this.gameSessionsService.applyBlackjackAction(message.sessionId, connection.user.id, message.action);
    if (session.roomId) this.broadcast(session.roomId, 'session.updated', session);
    else this.send(client, 'session.updated', session);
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
