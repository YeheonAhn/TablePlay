import { BlackjackEngine, calculateHandValue, createDeck } from './blackjack.engine';
import { BlackjackCard } from './blackjack.types';

const card = (rank: BlackjackCard['rank'], suit: BlackjackCard['suit'] = 'SPADES'): BlackjackCard => ({ rank, suit });

describe('BlackjackEngine', () => {
  it('creates a standard 52-card deck', () => {
    expect(createDeck()).toHaveLength(52);
  });

  it('counts aces as 11 when possible and 1 when needed', () => {
    expect(calculateHandValue([card('A'), card('K')])).toMatchObject({ score: 21, isSoft: true, isBust: false });
    expect(calculateHandValue([card('A'), card('K'), card('Q')])).toMatchObject({ score: 21, isSoft: false, isBust: false });
  });

  it('declares a natural blackjack immediately', () => {
    const game = new BlackjackEngine([card('A'), card('K'), card('9'), card('7')]);
    expect(game.getState()).toMatchObject({ phase: 'FINISHED', result: 'PLAYER_WIN' });
  });

  it('ends the hand when the player busts', () => {
    const game = new BlackjackEngine([card('10'), card('5'), card('6'), card('6'), card('10')]);
    const state = game.applyAction('HIT');
    expect(state).toMatchObject({ phase: 'FINISHED', result: 'DEALER_WIN' });
  });

  it('makes the dealer draw until at least 17 after stand', () => {
    const game = new BlackjackEngine([card('10'), card('K'), card('6'), card('5'), card('7')]);
    const state = game.applyAction('STAND');
    expect(state.dealerHand).toHaveLength(3);
    expect(state).toMatchObject({ phase: 'FINISHED', result: 'PLAYER_WIN' });
  });
});
