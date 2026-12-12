import { evaluateBestHand } from './seotda.engine';
import { SeotdaBetAction, SeotdaState } from './seotda.types';

export class SutdaAi {
  static chooseAction(state: SeotdaState): SeotdaBetAction {
    const ai = state.players.find((player) => player.playerType === 'COMPUTER');
    if (!ai) return 'DIE';
    const hand = evaluateBestHand(ai.cards);
    const strength = hand.rank / 1000;
    if (state.bettingRound === 1) return strength < 0.45 && Math.random() < 0.7 ? 'DIE' : 'HALF';
    if (strength < 0.35) return 'DIE';
    if (strength > 0.8 || Math.random() < strength) return 'HALF';
    return 'CALL';
  }
}
