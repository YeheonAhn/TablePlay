import { GameEngine } from '@tableplay/shared-types';
import {
  OMOK_BOARD_SIZE,
  OmokAction,
  OmokPlayer,
  OmokState,
  OmokStone,
} from './omok.types';

const DIRECTIONS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
] as const;

export class OmokEngine implements GameEngine<OmokState, OmokAction> {
  private readonly board: OmokStone[][];
  private state: OmokState;

  constructor(board?: OmokStone[][]) {
    this.board = board ? cloneBoard(board) : createEmptyBoard();
    if (this.board.length !== OMOK_BOARD_SIZE || this.board.some((row) => row.length !== OMOK_BOARD_SIZE)) {
      throw new Error(`The board must be ${OMOK_BOARD_SIZE}x${OMOK_BOARD_SIZE}.`);
    }
    this.state = {
      board: this.board,
      currentPlayer: 'BLACK',
      phase: 'PLAYING',
    };
  }

  static fromState(state: OmokState): OmokEngine {
    const engine = new OmokEngine(state.board);
    engine.state = {
      ...state,
      board: cloneBoard(state.board),
      lastMove: state.lastMove ? { ...state.lastMove } : undefined,
    };
    return engine;
  }

  getState(): OmokState {
    return {
      ...this.state,
      board: cloneBoard(this.state.board),
      lastMove: this.state.lastMove ? { ...this.state.lastMove } : undefined,
    };
  }

  applyAction(action: OmokAction): OmokState {
    if (this.state.phase !== 'PLAYING') throw new Error('The game is already finished.');
    if (!isValidCoordinate(action.row) || !isValidCoordinate(action.column)) {
      throw new Error('The move is outside the board.');
    }
    if (this.state.board[action.row][action.column] !== 'EMPTY') {
      throw new Error('The intersection is already occupied.');
    }

    const player = this.state.currentPlayer;
    if (player === 'BLACK') {
      const forbiddenMove = getBlackForbiddenMove(this.state.board, action);
      if (forbiddenMove) throw new Error(`This move is forbidden: ${forbiddenMove}.`);
    }

    this.state.board[action.row][action.column] = player;
    this.state.lastMove = { ...action };

    if (player === 'BLACK') {
      const lineLengths = DIRECTIONS.map(([rowStep, columnStep]) =>
        countLine(this.state.board, action.row, action.column, rowStep, columnStep, player),
      );
      if (lineLengths.some((length) => length === 5)) return this.finish('BLACK_WIN');
    } else if (DIRECTIONS.some(([rowStep, columnStep]) =>
      countLine(this.state.board, action.row, action.column, rowStep, columnStep, player) >= 5,
    )) {
      return this.finish('WHITE_WIN');
    }

    if (this.state.board.every((row) => row.every((stone) => stone !== 'EMPTY'))) {
      return this.finish('DRAW');
    }

    this.state.currentPlayer = player === 'BLACK' ? 'WHITE' : 'BLACK';
    return this.getState();
  }

  private finish(result: OmokState['result']) {
    this.state.phase = 'FINISHED';
    this.state.result = result;
    return this.getState();
  }

}

export function createEmptyBoard(): OmokStone[][] {
  return Array.from({ length: OMOK_BOARD_SIZE }, () =>
    Array<OmokStone>(OMOK_BOARD_SIZE).fill('EMPTY'),
  );
}

function cloneBoard(board: OmokStone[][]) {
  return board.map((row) => [...row]);
}

function getBlackForbiddenMove(board: OmokStone[][], action: OmokAction): OmokState['forbiddenMove'] {
  board[action.row][action.column] = 'BLACK';
  const lineLengths = DIRECTIONS.map(([rowStep, columnStep]) =>
    countLine(board, action.row, action.column, rowStep, columnStep, 'BLACK'),
  );
  const forbiddenMove = lineLengths.some((length) => length > 5)
    ? 'OVERLINE'
    : lineLengths.some((length) => length === 5)
      ? undefined
      : countFourThreats(board, action.row, action.column, 'BLACK') >= 2
        ? 'DOUBLE_FOUR'
        : countOpenThrees(board, action.row, action.column, 'BLACK') >= 2
          ? 'DOUBLE_THREE'
          : undefined;
  board[action.row][action.column] = 'EMPTY';
  return forbiddenMove;
}

function isValidCoordinate(value: number) {
  return Number.isInteger(value) && value >= 0 && value < OMOK_BOARD_SIZE;
}

function countLine(board: OmokStone[][], row: number, column: number, rowStep: number, columnStep: number, player: OmokPlayer) {
  return 1
    + countDirection(board, row, column, rowStep, columnStep, player)
    + countDirection(board, row, column, -rowStep, -columnStep, player);
}

function countDirection(board: OmokStone[][], row: number, column: number, rowStep: number, columnStep: number, player: OmokPlayer) {
  let count = 0;
  let nextRow = row + rowStep;
  let nextColumn = column + columnStep;
  while (isValidCoordinate(nextRow) && isValidCoordinate(nextColumn) && board[nextRow][nextColumn] === player) {
    count += 1;
    nextRow += rowStep;
    nextColumn += columnStep;
  }
  return count;
}

function countFourThreats(board: OmokStone[][], row: number, column: number, player: OmokPlayer) {
  let threats = 0;
  for (const [rowStep, columnStep] of DIRECTIONS) {
    const hasThreat = getLineCoordinates(row, column, rowStep, columnStep).some(([targetRow, targetColumn]) => {
      if (board[targetRow][targetColumn] !== 'EMPTY') return false;
      board[targetRow][targetColumn] = player;
      const createsFive = countLine(board, targetRow, targetColumn, rowStep, columnStep, player) >= 5;
      board[targetRow][targetColumn] = 'EMPTY';
      return createsFive;
    });
    if (hasThreat) threats += 1;
  }
  return threats;
}

function countOpenThrees(board: OmokStone[][], row: number, column: number, player: OmokPlayer) {
  let openThrees = 0;
  for (const [rowStep, columnStep] of DIRECTIONS) {
    const hasOpenThree = getLineCoordinates(row, column, rowStep, columnStep).some(([targetRow, targetColumn]) => {
      if (board[targetRow][targetColumn] !== 'EMPTY') return false;
      board[targetRow][targetColumn] = player;
      const createsOpenFour = hasOpenFour(board, row, column, rowStep, columnStep, player);
      board[targetRow][targetColumn] = 'EMPTY';
      return createsOpenFour;
    });
    if (hasOpenThree) openThrees += 1;
  }
  return openThrees;
}

function hasOpenFour(board: OmokStone[][], row: number, column: number, rowStep: number, columnStep: number, player: OmokPlayer) {
  const coordinates = getLineCoordinates(row, column, rowStep, columnStep);
  for (let start = 0; start <= coordinates.length - 6; start += 1) {
    const window = coordinates.slice(start, start + 6).map(([windowRow, windowColumn]) => board[windowRow][windowColumn]);
    if (window[0] === 'EMPTY' && window[5] === 'EMPTY' && window.slice(1, 5).every((stone) => stone === player)) return true;
  }
  return false;
}

function getLineCoordinates(row: number, column: number, rowStep: number, columnStep: number) {
  const coordinates: [number, number][] = [];
  for (let offset = -OMOK_BOARD_SIZE + 1; offset < OMOK_BOARD_SIZE; offset += 1) {
    const targetRow = row + offset * rowStep;
    const targetColumn = column + offset * columnStep;
    if (isValidCoordinate(targetRow) && isValidCoordinate(targetColumn)) coordinates.push([targetRow, targetColumn]);
  }
  return coordinates;
}
