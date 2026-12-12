import { SeotdaEngine, createDeck, evaluateBestHand } from './seotda.engine';
import { SeotdaCard } from './seotda.types';

describe('SeotdaEngine', () => {
  it('selects the strongest two-card combination from three cards', () => {
    const cards = createDeck();
    expect(evaluateBestHand([cards.find((card) => card.month === 1 && card.suit === 'SPADE')!, cards.find((card) => card.month === 8 && card.suit === 'SPADE')!, cards.find((card) => card.month === 2 && card.suit === 'DIAMOND')!]).name).toBe('18광땡');
  });

  it('runs half-call betting through the final showdown', () => {
    const deck: SeotdaCard[] = [
      { month: 1, suit: 'SPADE', gwang: true }, { month: 4, suit: 'DIAMOND', gwang: false },
      { month: 2, suit: 'SPADE', gwang: false }, { month: 6, suit: 'DIAMOND', gwang: false },
      { month: 1, suit: 'DIAMOND', gwang: false }, { month: 8, suit: 'SPADE', gwang: true },
    ];
    const engine = new SeotdaEngine([{ userId: 'player', playerType: 'USER' }, { userId: null, playerType: 'COMPUTER' }], deck);
    engine.selectOpenCard(0);
    engine.selectOpenCard(0);
    engine.applyAction('HALF');
    engine.applyAction('HALF');
    expect(engine.getState().phase).toBe('FINAL_BETTING');
    expect(engine.getState().players[0].hand?.name).toBe('1땡');
    engine.applyAction('CALL');
    engine.applyAction('CALL');
    expect(engine.getState().phase).toBe('FINISHED');
  });
});
