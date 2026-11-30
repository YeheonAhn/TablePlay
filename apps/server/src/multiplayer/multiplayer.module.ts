import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { GameSessionsModule } from '../game-sessions/game-sessions.module';
import { RoomsModule } from '../rooms/rooms.module';
import { MultiplayerGateway } from './multiplayer.gateway';

@Module({
  imports: [AuthModule, RoomsModule, GameSessionsModule],
  providers: [MultiplayerGateway],
})
export class MultiplayerModule {}
