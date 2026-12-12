import { createEmptyBoard } from './omok.engine';
import { OmokAi } from './omok-ai';

describe('OmokAi', () => {
  it('takes an immediate winning move', () => {
    const board = createEmptyBoard();
    for (let column = 3; column <= 6; column += 1) board[7][column] = 'BLACK';
    const move = OmokAi.chooseMove({ board, currentPlayer: 'BLACK', phase: 'PLAYING' }, 'BLACK');
    expect([[7, 2], [7, 7]]).toContainEqual([move.row, move.column]);
  });

  it('blocks an opponent immediate win', () => {
    const board = createEmptyBoard();
    for (let column = 3; column <= 6; column += 1) board[7][column] = 'WHITE';
    const move = OmokAi.chooseMove({ board, currentPlayer: 'BLACK', phase: 'PLAYING' }, 'BLACK');
    expect([[7, 2], [7, 7]]).toContainEqual([move.row, move.column]);
  });
});
