export type CardSuit = 'CLUBS' | 'DIAMONDS' | 'HEARTS' | 'SPADES';
export type CardRank =
  | 'A'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | 'J'
  | 'Q'
  | 'K';

export type BlackjackCard = { suit: CardSuit; rank: CardRank };
export type BlackjackAction = 'HIT' | 'STAND';
export type BlackjackPhase = 'PLAYER_TURN' | 'DEALER_TURN' | 'FINISHED';
export type BlackjackResult = 'PLAYER_WIN' | 'DEALER_WIN' | 'DRAW';

export type BlackjackHandValue = {
  score: number;
  isSoft: boolean;
  isBust: boolean;
};

export type BlackjackState = {
  playerHand: BlackjackCard[];
  dealerHand: BlackjackCard[];
  phase: BlackjackPhase;
  result?: BlackjackResult;
};

export type BlackjackSnapshot = {
  state: BlackjackState;
  deck: BlackjackCard[];
};
