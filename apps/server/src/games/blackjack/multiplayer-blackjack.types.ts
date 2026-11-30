import { BlackjackCard, BlackjackResult } from './blackjack.types';

export type MultiplayerBlackjackPlayer = {
  userId: string;
  hand: BlackjackCard[];
  stood: boolean;
  result?: BlackjackResult;
};

export type MultiplayerBlackjackState = {
  players: MultiplayerBlackjackPlayer[];
  dealerHand: BlackjackCard[];
  phase: 'PLAYER_TURN' | 'DEALER_TURN' | 'FINISHED';
  activePlayerIndex: number;
};

export type MultiplayerBlackjackSnapshot = {
  state: MultiplayerBlackjackState;
  deck: BlackjackCard[];
};
