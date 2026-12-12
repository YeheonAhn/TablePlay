import { hasWon } from './tic-tac-toe.engine';
import { TicTacToeMark, TicTacToePlayer, TicTacToeState } from './tic-tac-toe.types';

const PRIORITY = [4, 0, 2, 6, 8, 1, 3, 5, 7];

/** Newell-Simon priority strategy: win, block, fork, block fork, center, corners, sides. */
export class TicTacToeAi {
  static chooseMove(state: TicTacToeState, aiMark: TicTacToePlayer = 'O') {
    const humanMark = aiMark === 'X' ? 'O' : 'X';
    const winningMove = findOneMove(state.board, aiMark);
    if (winningMove !== undefined) return winningMove;
    const blockingMove = findOneMove(state.board, humanMark);
    if (blockingMove !== undefined) return blockingMove;

    const fork = findFork(state.board, aiMark);
    if (fork !== undefined) return fork;
    const blockFork = findFork(state.board, humanMark);
    if (blockFork !== undefined) return blockFork;
    if (state.board[4] === 'EMPTY') return 4;

    const oppositeCorner = findOppositeCorner(state.board, humanMark);
    if (oppositeCorner !== undefined) return oppositeCorner;
    const corner = PRIORITY.slice(2, 9).find((cell) => cell % 2 === 0 && state.board[cell] === 'EMPTY');
    if (corner !== undefined) return corner;
    return PRIORITY.find((cell) => state.board[cell] === 'EMPTY') ?? 0;
  }

}

function findOneMove(board: TicTacToeMark[], mark: TicTacToePlayer) {
  return PRIORITY.find((cell) => board[cell] === 'EMPTY' && hasWon([...board.slice(0, cell), mark, ...board.slice(cell + 1)], mark));
}

function findFork(board: TicTacToeMark[], mark: TicTacToePlayer) {
  return PRIORITY.find((cell) => {
    if (board[cell] !== 'EMPTY') return false;
    const next = [...board];
    next[cell] = mark;
    return PRIORITY.filter((target) => next[target] === 'EMPTY' && hasWon([...next.slice(0, target), mark, ...next.slice(target + 1)], mark)).length >= 2;
  });
}

function findOppositeCorner(board: TicTacToeMark[], humanMark: TicTacToePlayer) {
  const pairs = [[0, 8], [2, 6]];
  for (const [humanCorner, aiCorner] of pairs) {
    if (board[humanCorner] === humanMark && board[aiCorner] === 'EMPTY') return aiCorner;
    if (board[aiCorner] === humanMark && board[humanCorner] === 'EMPTY') return humanCorner;
  }
  return undefined;
}

