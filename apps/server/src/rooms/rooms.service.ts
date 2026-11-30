import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { GameType, RoomStatus } from '@prisma/client';
import { AuthService } from '../auth/auth.service';
import { PrismaService } from '../database/prisma.service';

type CreateRoomInput = {
  roomName?: string;
  gameType?: GameType;
  maxCapacity?: number;
  password?: string;
};

@Injectable()
export class RoomsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
  ) {}

  async listRooms() {
    const rooms = await this.prisma.gameRoom.findMany({
      where: { roomStatus: RoomStatus.WAITING },
      orderBy: { createdAt: 'desc' },
      include: {
        host: { select: { id: true, nickname: true } },
        _count: { select: { participants: true } },
      },
    });
    return rooms.map(({ passwordHash, _count, ...room }) => ({
      ...room,
      participantCount: _count.participants,
    }));
  }

  async getRoom(roomId: string) {
    const room = await this.prisma.gameRoom.findUnique({
      where: { id: roomId },
      include: {
        host: { select: { id: true, nickname: true } },
        participants: { include: { user: { select: { id: true, nickname: true } } } },
      },
    });
    if (!room) throw new NotFoundException('Room not found.');
    const { passwordHash, ...publicRoom } = room;
    return publicRoom;
  }

  async createRoom(userId: string, input: CreateRoomInput) {
    if (!input.roomName?.trim() || input.roomName.length > 100) {
      throw new BadRequestException('Room name must contain 1 to 100 characters.');
    }
    if (!input.gameType || !Object.values(GameType).includes(input.gameType)) {
      throw new BadRequestException('A valid game type is required.');
    }
    const maxCapacity = input.maxCapacity ?? 2;
    if (!Number.isInteger(maxCapacity) || maxCapacity < 2 || maxCapacity > 8) {
      throw new BadRequestException('Room capacity must be between 2 and 8.');
    }

    const room = await this.prisma.$transaction(async (transaction) => {
      const room = await transaction.gameRoom.create({
        data: {
          roomName: input.roomName!.trim(),
          gameType: input.gameType!,
          maxCapacity,
          passwordHash: input.password ? this.authService.hashPassword(input.password) : null,
          hostId: userId,
        },
      });
      await transaction.roomParticipant.create({ data: { roomId: room.id, userId } });
      return room;
    });

    return this.getRoom(room.id);
  }

  async joinRoom(roomId: string, userId: string, password?: string) {
    const room = await this.prisma.gameRoom.findUnique({
      where: { id: roomId },
      include: { participants: true },
    });
    if (!room) throw new NotFoundException('Room not found.');
    if (room.roomStatus !== RoomStatus.WAITING) throw new ConflictException('Room is not waiting.');
    const alreadyParticipating = room.participants.some((participant) => participant.userId === userId);
    if (!alreadyParticipating && room.participants.length >= room.maxCapacity) throw new ConflictException('Room is full.');
    if (room.passwordHash && !this.authService.verifyPassword(password ?? '', room.passwordHash)) {
      throw new ConflictException('Room password is incorrect.');
    }

    await this.prisma.roomParticipant.upsert({
      where: { roomId_userId: { roomId, userId } },
      update: {},
      create: { roomId, userId },
    });
    return this.getRoom(roomId);
  }

  async leaveRoom(roomId: string, userId: string) {
    const result = await this.prisma.$transaction(async (transaction) => {
      const room = await transaction.gameRoom.findUnique({ where: { id: roomId } });
      if (!room) throw new NotFoundException('Room not found.');

      await transaction.roomParticipant.deleteMany({ where: { roomId, userId } });
      const remainingParticipants = await transaction.roomParticipant.findMany({
        where: { roomId },
        orderBy: { joinedAt: 'asc' },
        take: 1,
      });

      if (remainingParticipants.length === 0) {
        await transaction.gameSession.updateMany({ where: { roomId }, data: { roomId: null } });
        await transaction.gameRoom.delete({ where: { id: roomId } });
        return { deleted: true };
      }

      if (room.hostId === userId) {
        await transaction.gameRoom.update({
          where: { id: roomId },
          data: { hostId: remainingParticipants[0].userId },
        });
      }
      return { deleted: false };
    });

    return result;
  }

  async setReady(roomId: string, userId: string, isReady: boolean) {
    try {
      await this.prisma.roomParticipant.update({
        where: { roomId_userId: { roomId, userId } },
        data: { isReady },
      });
    } catch {
      throw new NotFoundException('Room participation not found.');
    }
    return this.getRoom(roomId);
  }
}
