import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { AuthenticatedRequest } from '../auth/auth.types';
import { RoomsService } from './rooms.service';

@Controller('rooms')
export class RoomsController {
  constructor(private readonly roomsService: RoomsService) {}

  @Get()
  listRooms() { return this.roomsService.listRooms(); }

  @Get(':roomId')
  getRoom(@Param('roomId') roomId: string) { return this.roomsService.getRoom(roomId); }

  @Post()
  @UseGuards(AuthGuard)
  createRoom(@Req() request: AuthenticatedRequest, @Body() body: Record<string, unknown>) {
    return this.roomsService.createRoom(request.user!.id, {
      roomName: typeof body.roomName === 'string' ? body.roomName : undefined,
      gameType: typeof body.gameType === 'string' ? body.gameType as never : undefined,
      maxCapacity: typeof body.maxCapacity === 'number' ? body.maxCapacity : undefined,
      password: typeof body.password === 'string' ? body.password : undefined,
    });
  }

  @Post(':roomId/join')
  @UseGuards(AuthGuard)
  joinRoom(@Param('roomId') roomId: string, @Req() request: AuthenticatedRequest, @Body() body: { password?: string }) {
    return this.roomsService.joinRoom(roomId, request.user!.id, body.password);
  }

  @Post(':roomId/leave')
  @UseGuards(AuthGuard)
  leaveRoom(@Param('roomId') roomId: string, @Req() request: AuthenticatedRequest) {
    return this.roomsService.leaveRoom(roomId, request.user!.id);
  }

  @Patch(':roomId/ready')
  @UseGuards(AuthGuard)
  setReady(@Param('roomId') roomId: string, @Req() request: AuthenticatedRequest, @Body() body: { isReady?: boolean }) {
    return this.roomsService.setReady(roomId, request.user!.id, body.isReady === true);
  }
}
