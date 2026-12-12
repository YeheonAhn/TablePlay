import { TicTacToeMark, TicTacToePlayer, TicTacToeState } from './tic-tac-toe.types';

const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export class TicTacToeEngine {
  private state: TicTacToeState;

  constructor(board: TicTacToeMark[] = emptyBoard()) {
    if (board.length !== 9) throw new Error('A tic-tac-toe board must contain nine cells.');
    this.state = { board: [...board], currentPlayer: 'X', phase: 'PLAYING' };
  }

  static fromState(state: TicTacToeState) {
    const engine = new TicTacToeEngine(state.board);
    engine.state = { ...state, board: [...state.board] };
    return engine;
  }

  getState() { return { ...this.state, board: [...this.state.board] }; }

  applyMove(cell: number) {
    if (this.state.phase !== 'PLAYING') throw new Error('The game is already finished.');
    if (!Number.isInteger(cell) || cell < 0 || cell > 8) throw new Error('The cell is outside the board.');
    if (this.state.board[cell] !== 'EMPTY') throw new Error('The cell is already occupied.');
    const player = this.state.currentPlayer;
    this.state.board[cell] = player;
    this.state.lastMove = cell;
    if (hasWon(this.state.board, player)) {
      this.state.phase = 'FINISHED';
      this.state.result = player === 'X' ? 'X_WIN' : 'O_WIN';
    } else if (!this.state.board.includes('EMPTY')) {
      this.state.phase = 'FINISHED';
      this.state.result = 'DRAW';
    } else {
      this.state.currentPlayer = player === 'X' ? 'O' : 'X';
    }
    return this.getState();
  }
}

export function emptyBoard(): TicTacToeMark[] { return Array<TicTacToeMark>(9).fill('EMPTY'); }
export function hasWon(board: TicTacToeMark[], player: TicTacToePlayer) { return WIN_LINES.some((line) => line.every((cell) => board[cell] === player)); }
export function getWinLines() { return WIN_LINES.map((line) => [...line]); }
