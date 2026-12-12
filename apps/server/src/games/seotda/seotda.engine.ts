import { SeotdaBetAction, SeotdaCard, SeotdaHand, SeotdaPlayerState, SeotdaResult, SeotdaSnapshot, SeotdaState } from './seotda.types';

export const SEOTDA_STARTING_POINTS = 10_000;
const INITIAL_BET = 50;

export class SeotdaEngine {
  private deck: SeotdaCard[];
  private state: SeotdaState;

  constructor(players: { userId: string | null; playerType: 'USER' | 'COMPUTER' }[], deck = shuffle(createDeck())) {
    if (players.length !== 2) throw new Error('Seotda requires exactly two players.');
    this.deck = [...deck];
    this.state = {
      phase: 'OPEN_CARD_SELECTION', bettingRound: 1, activePlayerIndex: 0, pot: 0, currentBet: 0,
      players: players.map((player) => ({ ...player, cards: [this.draw(), this.draw()], openCardIndex: -1, contribution: 0, folded: false })),
    };
  }

  static fromSnapshot(snapshot: SeotdaSnapshot) {
    const engine = Object.create(SeotdaEngine.prototype) as SeotdaEngine;
    engine.deck = [...snapshot.deck];
    engine.state = JSON.parse(JSON.stringify(snapshot.state)) as SeotdaState;
    return engine;
  }

  getSnapshot(): SeotdaSnapshot { return { state: this.getState(), deck: [...this.deck] }; }
  getState(): SeotdaState {
    return { ...this.state, players: this.state.players.map((player) => ({ ...player, cards: [...player.cards], hand: evaluateBestHand(player.cards) })) };
  }

  applyAction(action: SeotdaBetAction): SeotdaState {
    if (this.state.phase === 'FINISHED') throw new Error('The Seotda game is already finished.');
    const player = this.state.players[this.state.activePlayerIndex];
    if (player.folded) throw new Error('This player has folded.');
    if (action === 'SELECT_CARD') {
      throw new Error('A card index is required to select the open card.');
    }
    if (this.state.phase === 'OPEN_CARD_SELECTION') throw new Error('Select an open card before betting.');
    if (this.state.bettingRound === 1 && action === 'CALL') throw new Error('The first betting requires half or die.');

    if (action === 'DIE') {
      player.folded = true;
      player.lastAction = action;
      this.finish(this.state.players.findIndex((candidate) => !candidate.folded), 'FOLD');
      return this.getState();
    }

    const target = action === 'CALL' ? this.state.currentBet : this.state.bettingRound === 1 ? INITIAL_BET : Math.max(this.state.currentBet * 2, Math.ceil(this.state.pot / 2));
    if (target < this.state.currentBet && action !== 'CALL') throw new Error('The bet must not be lower than the current bet.');
    const amount = Math.max(0, target - player.contribution);
    if (amount <= 0 && action === 'HALF') throw new Error('A higher bet is required.');
    player.contribution += amount;
    player.lastAction = action;
    this.state.pot += amount;
    this.state.currentBet = Math.max(this.state.currentBet, player.contribution);
    if (this.isRoundComplete()) {
      if (this.state.bettingRound === 1) this.startFinalBetting();
      else this.finishByHands();
    } else {
      this.advanceTurn();
    }
    return this.getState();
  }

  selectOpenCard(cardIndex: number): SeotdaState {
    if (this.state.phase !== 'OPEN_CARD_SELECTION') throw new Error('The open-card selection phase is over.');
    if (!Number.isInteger(cardIndex) || cardIndex < 0 || cardIndex > 1) throw new Error('The open card must be one of the first two cards.');
    const player = this.state.players[this.state.activePlayerIndex];
    player.openCardIndex = cardIndex;
    if (this.state.players.every((candidate) => candidate.openCardIndex >= 0)) {
      this.state.phase = 'INITIAL_BETTING';
      this.state.activePlayerIndex = 0;
    } else {
      this.advanceTurn();
    }
    return this.getState();
  }

  private startFinalBetting() {
    this.state.bettingRound = 2;
    this.state.phase = 'FINAL_BETTING';
    this.state.activePlayerIndex = 0;
    for (const player of this.state.players) { player.cards.push(this.draw()); player.lastAction = undefined; }
  }

  private isRoundComplete() {
    return this.state.players.every((player) => player.folded || player.lastAction !== undefined);
  }

  private advanceTurn() {
    this.state.activePlayerIndex = this.state.activePlayerIndex === 0 ? 1 : 0;
    while (this.state.players[this.state.activePlayerIndex].folded) this.state.activePlayerIndex = this.state.activePlayerIndex === 0 ? 1 : 0;
  }

  private finishByHands() {
    const [first, second] = this.state.players;
    const firstHand = evaluateBestHand(first.cards);
    const secondHand = evaluateBestHand(second.cards);
    first.hand = firstHand; second.hand = secondHand;
    const comparison = compareHands(firstHand, secondHand);
    this.finish(comparison > 0 ? 0 : comparison < 0 ? 1 : undefined, 'SHOWDOWN');
  }

  private finish(winnerIndex: number | undefined, finishReason: 'FOLD' | 'SHOWDOWN') {
    this.state.phase = 'FINISHED';
    this.state.winnerIndex = winnerIndex;
    this.state.finishReason = finishReason;
    this.state.result = winnerIndex === undefined ? 'DRAW' : this.state.players[winnerIndex].playerType === 'COMPUTER' ? 'AI_WIN' : 'PLAYER_WIN';
    for (const player of this.state.players) if (!player.hand) player.hand = evaluateBestHand(player.cards);
  }

  private draw() { const card = this.deck.shift(); if (!card) throw new Error('The Seotda deck is empty.'); return card; }
}

export function createDeck(): SeotdaCard[] {
  return (['SPADE', 'DIAMOND'] as const).flatMap((suit) => Array.from({ length: 10 }, (_, index) => ({ month: index + 1, suit, gwang: suit === 'SPADE' && [1, 3, 8].includes(index + 1) })));
}

export function evaluateBestHand(cards: SeotdaCard[]): SeotdaHand {
  if (cards.length < 2) throw new Error('At least two Seotda cards are required.');
  let best = evaluatePair(cards[0], cards[1], [0, 1]);
  for (let first = 0; first < cards.length; first += 1) for (let second = first + 1; second < cards.length; second += 1) {
    const candidate = evaluatePair(cards[first], cards[second], [first, second]);
    if (compareHands(candidate, best) > 0) best = candidate;
  }
  return best;
}

function evaluatePair(first: SeotdaCard, second: SeotdaCard, selectedCardIndexes: [number, number]): SeotdaHand {
  const months = [first.month, second.month].sort((a, b) => a - b);
  if (first.gwang && second.gwang && months.includes(3) && months.includes(8)) return hand('38광땡', 1000, selectedCardIndexes);
  if (first.gwang && second.gwang && months.includes(1) && months.includes(8)) return hand('18광땡', 990, selectedCardIndexes);
  if (first.gwang && second.gwang && months.includes(1) && months.includes(3)) return hand('13광땡', 980, selectedCardIndexes);
  if (first.month === second.month) return hand(`${first.month}땡`, 900 + first.month, selectedCardIndexes);
  const special = specialHand(first, second);
  if (special) return special;
  const named: Record<string, [string, number]> = { '1-2': ['알리', 800], '1-4': ['독사', 790], '1-9': ['구삥', 780], '1-10': ['장삥', 770], '4-10': ['장사', 760], '4-6': ['세륙', 750] };
  const namedHand = named[months.join('-')];
  if (namedHand) return hand(namedHand[0], namedHand[1], selectedCardIndexes);
  return hand(`${(first.month + second.month) % 10}끗`, 100 + ((first.month + second.month) % 10), selectedCardIndexes);
}

function specialHand(first: SeotdaCard, second: SeotdaCard): SeotdaHand | undefined {
  const months = [first.month, second.month].sort((a, b) => a - b);
  if (months[0] === 4 && months[1] === 7) return hand('암행어사', 50, [0, 1], 'AMHAENG_EOSA', '13광땡과 18광땡을 이깁니다.');
  if (months[0] === 3 && months[1] === 7) return hand('땡잡이', 40, [0, 1], 'DDAENGJABI', '1땡부터 10땡까지의 땡을 이깁니다.');
  if (months[0] === 4 && months[1] === 9) return hand('구사', 30, [0, 1], 'GUSA', '판을 무효로 하고 재경기합니다.');
  return undefined;
}

function hand(name: string, rank: number, selectedCardIndexes: [number, number], special?: SeotdaHand['special'], specialDescription?: string): SeotdaHand { return { name, rank, strength: `${rank}/1000`, selectedCardIndexes, special, specialDescription }; }
export function compareHands(first: SeotdaHand, second: SeotdaHand) {
  if (first.special === 'GUSA' || second.special === 'GUSA') return 0;
  if (first.special === 'AMHAENG_EOSA' && [980, 990].includes(second.rank)) return 1;
  if (second.special === 'AMHAENG_EOSA' && [980, 990].includes(first.rank)) return -1;
  if (first.special === 'DDAENGJABI' && second.rank >= 901 && second.rank <= 910) return 1;
  if (second.special === 'DDAENGJABI' && first.rank >= 901 && first.rank <= 910) return -1;
  return first.rank - second.rank;
}
function shuffle(cards: SeotdaCard[]) { for (let index = cards.length - 1; index > 0; index -= 1) { const random = Math.floor(Math.random() * (index + 1)); [cards[index], cards[random]] = [cards[random], cards[index]]; } return cards; }
