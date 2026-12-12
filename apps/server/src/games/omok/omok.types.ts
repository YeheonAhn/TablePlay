export const OMOK_BOARD_SIZE = 15;
export const OMOK_TURN_LIMIT_MS = 60_000;

export type OmokStone = 'EMPTY' | 'BLACK' | 'WHITE';
export type OmokPlayer = Exclude<OmokStone, 'EMPTY'>;
export type OmokPhase = 'PLAYING' | 'FINISHED';
export type OmokResult = 'BLACK_WIN' | 'WHITE_WIN' | 'DRAW';
export type OmokAction = { row: number; column: number };

export type OmokState = {
  board: OmokStone[][];
  currentPlayer: OmokPlayer;
  phase: OmokPhase;
  result?: OmokResult;
  lastMove?: OmokAction;
  forbiddenMove?: 'OVERLINE' | 'DOUBLE_THREE' | 'DOUBLE_FOUR';
  turnDeadlineAt?: string;
};
