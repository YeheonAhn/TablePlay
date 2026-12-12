import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getGameRecords(userId: string) {
    return this.prisma.gameRecord.findMany({
      where: { userId },
      orderBy: { playedAt: 'desc' },
      select: {
        id: true,
        gameType: true,
        playMode: true,
        outcome: true,
        playedAt: true,
      },
    });
  }

  async updateProfile(userId: string, nickname: string) {
    const normalizedNickname = nickname.trim();
    if (normalizedNickname.length < 2 || normalizedNickname.length > 50) {
      throw new BadRequestException('Nickname must contain 2 to 50 characters.');
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: { nickname: normalizedNickname },
      select: {
        id: true,
        email: true,
        nickname: true,
        singleSeotdaPoints: true,
        multiSeotdaPoints: true,
      },
    });
  }

  async deleteAccount(userId: string) {
    await this.prisma.user.delete({ where: { id: userId } });
    return { status: 'withdrawn' };
  }
}
