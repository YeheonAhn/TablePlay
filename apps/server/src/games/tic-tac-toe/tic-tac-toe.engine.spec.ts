import { TicTacToeEngine } from './tic-tac-toe.engine';
import { TicTacToeAi } from './tic-tac-toe.ai';

describe('Tic-tac-toe', () => {
  it('wins with three marks in a line', () => {
    const engine = new TicTacToeEngine();
    engine.applyMove(0); engine.applyMove(3); engine.applyMove(1); engine.applyMove(4);
    const state = engine.applyMove(2);
    expect(state.result).toBe('X_WIN');
  });

  it('blocks an immediate human win', () => {
    expect(TicTacToeAi.chooseMove({ board: ['X', 'X', 'EMPTY', 'O', 'EMPTY', 'EMPTY', 'EMPTY', 'EMPTY', 'EMPTY'], currentPlayer: 'O', phase: 'PLAYING' })).toBe(2);
  });

  it('chooses the center first', () => {
    expect(TicTacToeAi.chooseMove({ board: Array(9).fill('EMPTY'), currentPlayer: 'O', phase: 'PLAYING' })).toBe(4);
  });
});
