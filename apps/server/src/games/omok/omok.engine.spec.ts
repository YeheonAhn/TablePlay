import { createEmptyBoard, OmokEngine } from './omok.engine';

function play(engine: OmokEngine, moves: [number, number][]) {
  for (const [row, column] of moves) engine.applyAction({ row, column });
  return engine.getState();
}

describe('OmokEngine with Renju rules and no opening rules', () => {
  it('uses a 15x15 board and starts with black', () => {
    const state = new OmokEngine().getState();
    expect(state.board).toHaveLength(15);
    expect(state.board[0]).toHaveLength(15);
    expect(state.currentPlayer).toBe('BLACK');
  });

  it('lets black win with exactly five', () => {
    const state = play(new OmokEngine(), [
      [7, 0], [0, 0], [7, 1], [0, 1], [7, 2], [0, 2], [7, 3], [0, 3], [7, 4],
    ]);
    expect(state.result).toBe('BLACK_WIN');
  });

  it('lets white win with five or more stones', () => {
    const state = play(new OmokEngine(), [
      [0, 1], [7, 0], [1, 2], [7, 1], [2, 4], [7, 2], [3, 6], [7, 3], [4, 8], [7, 4],
    ]);
    expect(state.result).toBe('WHITE_WIN');
  });

  it('rejects a black overline without placing the stone', () => {
    const board = createEmptyBoard();
    for (let column = 0; column < 5; column += 1) board[7][column] = 'BLACK';
    const engine = new OmokEngine(board);
    expect(() => engine.applyAction({ row: 7, column: 5 })).toThrow('OVERLINE');
    expect(engine.getState().board[7][5]).toBe('EMPTY');
    expect(engine.getState().phase).toBe('PLAYING');
  });

  it('does not apply opening restrictions to the second move', () => {
    const engine = new OmokEngine();
    engine.applyAction({ row: 7, column: 7 });
    const state = engine.applyAction({ row: 0, column: 0 });
    expect(state.phase).toBe('PLAYING');
    expect(state.currentPlayer).toBe('BLACK');
  });
});
