import { OmokEngine } from './omok.engine';
import { OMOK_BOARD_SIZE, OmokAction, OmokPlayer, OmokState, OmokStone } from './omok.types';

const SEARCH_DEPTH = 3;
const MAX_CANDIDATES = 12;
const WEIGHT = {
  FIVE: 100_000,
  OPEN_FOUR: 5_000,
  CLOSED_FOUR: 1_000,
  OPEN_THREE: 500,
  CLOSED_THREE: 57,
  OPEN_TWO: 50,
};

type Candidate = { move: OmokAction; score: number };

/** Weight-board/minimax AI based on the referenced AI-Gomoku approach. */
export class OmokAi {
  static chooseMove(state: OmokState, color: OmokPlayer): OmokAction {
    const winningMove = this.findImmediateMove(state, color);
    if (winningMove) return winningMove;
    const blockingMove = this.findImmediateMove(state, opposite(color));
    if (blockingMove && this.isLegalMove(state, blockingMove, color)) return blockingMove;

    const candidates = this.findPossible(state, color);
    if (candidates.length === 0) return { row: 7, column: 7 };
    let bestMove = candidates[0].move;
    let bestValue = Number.NEGATIVE_INFINITY;
    let alpha = Number.NEGATIVE_INFINITY;
    for (const candidate of candidates) {
      const nextState = this.simulate(state, candidate.move, color);
      if (!nextState) continue;
      const value = this.minimax(nextState, color, SEARCH_DEPTH - 1, alpha, Number.POSITIVE_INFINITY);
      if (value > bestValue) {
        bestValue = value;
        bestMove = candidate.move;
      }
      alpha = Math.max(alpha, bestValue);
    }
    return bestMove;
  }

  private static minimax(state: OmokState, aiColor: OmokPlayer, depth: number, alpha: number, beta: number): number {
    const terminal = this.terminalScore(state, aiColor);
    if (terminal !== null || depth === 0) return terminal ?? this.evaluate(state, aiColor);
    const maximizing = state.currentPlayer === aiColor;
    const candidates = this.findPossible(state, state.currentPlayer);
    if (maximizing) {
      let value = Number.NEGATIVE_INFINITY;
      for (const candidate of candidates) {
        const nextState = this.simulate(state, candidate.move, state.currentPlayer);
        if (!nextState) continue;
        value = Math.max(value, this.minimax(nextState, aiColor, depth - 1, alpha, beta));
        alpha = Math.max(alpha, value);
        if (alpha >= beta) break;
      }
      return value === Number.NEGATIVE_INFINITY ? this.evaluate(state, aiColor) : value;
    }
    let value = Number.POSITIVE_INFINITY;
    for (const candidate of candidates) {
      const nextState = this.simulate(state, candidate.move, state.currentPlayer);
      if (!nextState) continue;
      value = Math.min(value, this.minimax(nextState, aiColor, depth - 1, alpha, beta));
      beta = Math.min(beta, value);
      if (alpha >= beta) break;
    }
    return value === Number.POSITIVE_INFINITY ? this.evaluate(state, aiColor) : value;
  }

  private static findImmediateMove(state: OmokState, color: OmokPlayer) {
    for (const move of emptyCells(state.board)) {
      const nextState = this.simulate(state, move, color);
      if (nextState?.result === winResult(color)) return move;
    }
    return undefined;
  }

  private static findPossible(state: OmokState, color: OmokPlayer): Candidate[] {
    return nearbyEmptyCells(state.board)
      .filter((move) => this.isLegalMove(state, move, color))
      .map((move) => {
        const nextState = this.simulate(state, move, color);
        return { move, score: nextState ? this.evaluate(nextState, color) : Number.NEGATIVE_INFINITY };
      })
      .sort((left, right) => right.score - left.score)
      .slice(0, MAX_CANDIDATES);
  }

  private static simulate(state: OmokState, move: OmokAction, color: OmokPlayer) {
    try {
      return OmokEngine.fromState({ ...state, currentPlayer: color, phase: 'PLAYING', result: undefined, forbiddenMove: undefined }).applyAction(move);
    } catch {
      return undefined;
    }
  }

  private static isLegalMove(state: OmokState, move: OmokAction, color: OmokPlayer) {
    return Boolean(this.simulate(state, move, color));
  }

  private static terminalScore(state: OmokState, aiColor: OmokPlayer) {
    if (state.phase !== 'FINISHED') return null;
    if (state.result === 'DRAW') return 0;
    return state.result === winResult(aiColor) ? WEIGHT.FIVE : -WEIGHT.FIVE;
  }

  private static evaluate(state: OmokState, color: OmokPlayer) {
    return patternScore(state.board, color) - patternScore(state.board, opposite(color));
  }
}

function opposite(color: OmokPlayer): OmokPlayer { return color === 'BLACK' ? 'WHITE' : 'BLACK'; }
function winResult(color: OmokPlayer) { return color === 'BLACK' ? 'BLACK_WIN' : 'WHITE_WIN'; }

function emptyCells(board: OmokStone[][]) {
  const cells: OmokAction[] = [];
  for (let row = 0; row < OMOK_BOARD_SIZE; row += 1) {
    for (let column = 0; column < OMOK_BOARD_SIZE; column += 1) {
      if (board[row][column] === 'EMPTY') cells.push({ row, column });
    }
  }
  return cells;
}

function nearbyEmptyCells(board: OmokStone[][]) {
  if (board.every((row) => row.every((stone) => stone === 'EMPTY'))) return [{ row: 7, column: 7 }];
  const cells = new Map<string, OmokAction>();
  for (let row = 0; row < OMOK_BOARD_SIZE; row += 1) {
    for (let column = 0; column < OMOK_BOARD_SIZE; column += 1) {
      if (board[row][column] === 'EMPTY') continue;
      for (let targetRow = Math.max(0, row - 2); targetRow <= Math.min(OMOK_BOARD_SIZE - 1, row + 2); targetRow += 1) {
        for (let targetColumn = Math.max(0, column - 2); targetColumn <= Math.min(OMOK_BOARD_SIZE - 1, column + 2); targetColumn += 1) {
          if (board[targetRow][targetColumn] === 'EMPTY') cells.set(`${targetRow}:${targetColumn}`, { row: targetRow, column: targetColumn });
        }
      }
    }
  }
  return [...cells.values()];
}

function patternScore(board: OmokStone[][], color: OmokPlayer) {
  const opponent = opposite(color);
  let total = 0;
  for (const line of getLines(board)) {
    const text = line.map((stone) => stone === color ? 'X' : stone === opponent ? 'O' : '.').join('');
    total += count(text, 'XXXXX') * WEIGHT.FIVE;
    total += count(text, '.XXXX.') * WEIGHT.OPEN_FOUR;
    total += (count(text, 'OXXXX.') + count(text, '.XXXXO')) * WEIGHT.CLOSED_FOUR;
    total += (count(text, '.XXX..') + count(text, '..XXX.')) * WEIGHT.OPEN_THREE;
    total += (count(text, 'OXXX..') + count(text, '..XXXO')) * WEIGHT.CLOSED_THREE;
    total += count(text, '.XX.') * WEIGHT.OPEN_TWO;
  }
  return total;
}

function count(text: string, pattern: string) {
  let total = 0;
  for (let index = text.indexOf(pattern); index >= 0; index = text.indexOf(pattern, index + 1)) total += 1;
  return total;
}

function getLines(board: OmokStone[][]) {
  const lines: OmokStone[][] = [];
  for (let index = 0; index < OMOK_BOARD_SIZE; index += 1) lines.push(board[index], board.map((row) => row[index]));
  for (let start = 0; start < OMOK_BOARD_SIZE; start += 1) {
    lines.push(diagonal(board, start, 0, 1, 1), diagonal(board, start, OMOK_BOARD_SIZE - 1, 1, -1));
    if (start > 0) lines.push(diagonal(board, 0, start, 1, 1), diagonal(board, 0, OMOK_BOARD_SIZE - 1 - start, 1, -1));
  }
  return lines;
}

function diagonal(board: OmokStone[][], row: number, column: number, rowStep: number, columnStep: number) {
  const line: OmokStone[] = [];
  while (row >= 0 && row < OMOK_BOARD_SIZE && column >= 0 && column < OMOK_BOARD_SIZE) {
    line.push(board[row][column]);
    row += rowStep;
    column += columnStep;
  }
  return line;
}
