export type TicTacToeMark = 'EMPTY' | 'X' | 'O';
export type TicTacToePlayer = Exclude<TicTacToeMark, 'EMPTY'>;
export type TicTacToePhase = 'PLAYING' | 'FINISHED';
export type TicTacToeResult = 'X_WIN' | 'O_WIN' | 'DRAW';
export type TicTacToeState = {
  board: TicTacToeMark[];
  currentPlayer: TicTacToePlayer;
  phase: TicTacToePhase;
  result?: TicTacToeResult;
  lastMove?: number;
  turnDeadlineAt?: string;
};
