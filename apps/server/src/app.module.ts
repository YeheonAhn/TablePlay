import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AuthModule } from './auth/auth.module';
import { DatabaseModule } from './database/database.module';
import { UsersModule } from './users/users.module';
import { RoomsModule } from './rooms/rooms.module';
import { GameSessionsModule } from './game-sessions/game-sessions.module';
import { MultiplayerModule } from './multiplayer/multiplayer.module';

@Module({
  imports: [DatabaseModule, AuthModule, UsersModule, RoomsModule, GameSessionsModule, MultiplayerModule],
  controllers: [AppController],
})
export class AppModule {}
