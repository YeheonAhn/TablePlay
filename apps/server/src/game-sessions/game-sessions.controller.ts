import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { AuthenticatedRequest } from '../auth/auth.types';
import { GameSessionsService } from './game-sessions.service';
import { BlackjackAction } from '../games/blackjack/blackjack.types';
import { OmokAction } from '../games/omok/omok.types';
import { SeotdaBetAction } from '../games/seotda/seotda.types';

@Controller('game-sessions')
@UseGuards(AuthGuard)
export class GameSessionsController {
  constructor(private readonly gameSessionsService: GameSessionsService) {}

  @Post()
  createSession(@Req() request: AuthenticatedRequest, @Body() body: Record<string, unknown>) {
    return this.gameSessionsService.createSession(request.user!.id, {
      gameType: typeof body.gameType === 'string' ? body.gameType as never : undefined,
      playMode: typeof body.playMode === 'string' ? body.playMode as never : undefined,
      roomId: typeof body.roomId === 'string' ? body.roomId : undefined,
    });
  }

  @Post(':sessionId/actions')
  applyAction(
    @Param('sessionId') sessionId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: { action?: BlackjackAction | SeotdaBetAction; row?: number; column?: number; cell?: number; cardIndex?: number },
  ) {
    if (typeof body.row === 'number' && typeof body.column === 'number') {
      return this.gameSessionsService.applyOmokAction(
        sessionId,
        request.user!.id,
        { row: body.row, column: body.column } satisfies OmokAction,
      );
    }
    if (typeof body.cell === 'number') {
      return this.gameSessionsService.applyTicTacToeAction(sessionId, request.user!.id, body.cell);
    }
    if (['HALF', 'CALL', 'DIE', 'SELECT_CARD'].includes(body.action ?? '')) {
      return this.gameSessionsService.applySeotdaAction(sessionId, request.user!.id, body.action as SeotdaBetAction, body.cardIndex);
    }
    return this.gameSessionsService.applyBlackjackAction(sessionId, request.user!.id, body.action as BlackjackAction);
  }

  @Get(':sessionId')
  getSession(@Param('sessionId') sessionId: string) {
    return this.gameSessionsService.getSession(sessionId);
  }
}
