export type PlayMode = 'single' | 'multi';

export type GameType = 'omok' | 'tic-tac-toe' | 'blackjack' | 'seotda';

export interface GameEngine<State, Action> {
  getState(): State;
  applyAction(action: Action): State;
}
