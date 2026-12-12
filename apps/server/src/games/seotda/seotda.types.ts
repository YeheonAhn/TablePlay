export type SeotdaSuit = 'SPADE' | 'DIAMOND';
export type SeotdaCard = { month: number; suit: SeotdaSuit; gwang: boolean };
export type SeotdaBetAction = 'HALF' | 'CALL' | 'DIE' | 'SELECT_CARD';
export type SeotdaPhase = 'OPEN_CARD_SELECTION' | 'INITIAL_BETTING' | 'FINAL_BETTING' | 'FINISHED';
export type SeotdaResult = 'PLAYER_WIN' | 'AI_WIN' | 'DRAW';
export type SeotdaSpecial = 'AMHAENG_EOSA' | 'DDAENGJABI' | 'GUSA';

export type SeotdaPlayerState = {
  userId: string | null;
  playerType: 'USER' | 'COMPUTER';
  cards: SeotdaCard[];
  openCardIndex: number;
  contribution: number;
  folded: boolean;
  lastAction?: SeotdaBetAction;
  hand?: SeotdaHand;
};

export type SeotdaHand = {
  name: string;
  rank: number;
  strength: string;
  selectedCardIndexes: [number, number];
  special?: SeotdaSpecial;
  specialDescription?: string;
};

export type SeotdaState = {
  phase: SeotdaPhase;
  bettingRound: 1 | 2;
  activePlayerIndex: number;
  pot: number;
  currentBet: number;
  players: SeotdaPlayerState[];
  result?: SeotdaResult;
  winnerIndex?: number;
  finishReason?: 'FOLD' | 'SHOWDOWN';
};

export type SeotdaSnapshot = { state: SeotdaState; deck: SeotdaCard[] };
