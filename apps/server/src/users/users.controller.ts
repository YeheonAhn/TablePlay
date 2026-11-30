import { Body, Controller, Delete, Get, Patch, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { AuthenticatedRequest } from '../auth/auth.types';
import { UsersService } from './users.service';

@Controller('users')
@UseGuards(AuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  getCurrentUser(@Req() request: AuthenticatedRequest) {
    return request.user;
  }

  @Get('me/records')
  getMyRecords(@Req() request: AuthenticatedRequest) {
    return this.usersService.getGameRecords(request.user!.id);
  }

  @Patch('me')
  updateProfile(@Req() request: AuthenticatedRequest, @Body() body: { nickname?: string }) {
    return this.usersService.updateProfile(request.user!.id, body.nickname ?? '');
  }

  @Delete('me')
  deleteAccount(@Req() request: AuthenticatedRequest) {
    return this.usersService.deleteAccount(request.user!.id);
  }
}
