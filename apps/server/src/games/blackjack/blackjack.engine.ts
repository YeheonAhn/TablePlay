import { GameEngine } from '@tableplay/shared-types';
import {
  BlackjackAction,
  BlackjackCard,
  BlackjackHandValue,
  BlackjackResult,
  BlackjackSnapshot,
  BlackjackState,
  CardRank,
  CardSuit,
} from './blackjack.types';

const SUITS: CardSuit[] = ['CLUBS', 'DIAMONDS', 'HEARTS', 'SPADES'];
const RANKS: CardRank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export class BlackjackEngine implements GameEngine<BlackjackState, BlackjackAction> {
  private deck: BlackjackCard[];
  private state: BlackjackState;

  constructor(deck: BlackjackCard[] = shuffleDeck(createDeck())) {
    if (deck.length < 4) throw new Error('A blackjack deck must contain at least four cards.');
    this.deck = [...deck];
    this.state = {
      playerHand: [this.draw(), this.draw()],
      dealerHand: [this.draw(), this.draw()],
      phase: 'PLAYER_TURN',
    };
    this.resolveInitialBlackjack();
  }

  static fromSnapshot(snapshot: BlackjackSnapshot): BlackjackEngine {
    const engine = Object.create(BlackjackEngine.prototype) as BlackjackEngine;
    engine.deck = [...snapshot.deck];
    engine.state = {
      playerHand: [...snapshot.state.playerHand],
      dealerHand: [...snapshot.state.dealerHand],
      phase: snapshot.state.phase,
      result: snapshot.state.result,
    };
    return engine;
  }

  getSnapshot(): BlackjackSnapshot {
    return { state: this.getState(), deck: [...this.deck] };
  }

  getState(): BlackjackState {
    return {
      playerHand: [...this.state.playerHand],
      dealerHand: [...this.state.dealerHand],
      phase: this.state.phase,
      result: this.state.result,
    };
  }

  applyAction(action: BlackjackAction): BlackjackState {
    if (this.state.phase !== 'PLAYER_TURN') {
      throw new Error('The game is not waiting for a player action.');
    }

    if (action === 'HIT') {
      this.state.playerHand.push(this.draw());
      const playerValue = calculateHandValue(this.state.playerHand);
      if (playerValue.isBust) {
        this.finish('DEALER_WIN');
      } else {
        this.dealerTurn();
      }
    } else if (action === 'STAND') {
      this.dealerTurn();
    } else {
      throw new Error(`Unsupported blackjack action: ${action}`);
    }

    return this.getState();
  }

  getPlayerValue(): BlackjackHandValue {
    return calculateHandValue(this.state.playerHand);
  }

  getDealerValue(): BlackjackHandValue {
    return calculateHandValue(this.state.dealerHand);
  }

  private draw(): BlackjackCard {
    const card = this.deck.shift();
    if (!card) throw new Error('The blackjack deck is empty.');
    return card;
  }

  private resolveInitialBlackjack() {
    const playerBlackjack = isBlackjack(this.state.playerHand);
    const dealerBlackjack = isBlackjack(this.state.dealerHand);
    if (playerBlackjack && dealerBlackjack) this.finish('DRAW');
    else if (playerBlackjack) this.finish('PLAYER_WIN');
    else if (dealerBlackjack) this.finish('DEALER_WIN');
  }

  private dealerTurn() {
    this.state.phase = 'DEALER_TURN';
    while (shouldDealerDraw(this.state.dealerHand)) {
      this.state.dealerHand.push(this.draw());
    }

    const playerValue = calculateHandValue(this.state.playerHand);
    const dealerValue = calculateHandValue(this.state.dealerHand);
    if (dealerValue.isBust || playerValue.score > dealerValue.score) this.finish('PLAYER_WIN');
    else if (playerValue.score < dealerValue.score) this.finish('DEALER_WIN');
    else this.finish('DRAW');
  }

  private finish(result: BlackjackResult) {
    this.state.phase = 'FINISHED';
    this.state.result = result;
  }
}

export function createDeck(): BlackjackCard[] {
  return SUITS.flatMap((suit) => RANKS.map((rank) => ({ suit, rank })));
}

export function calculateHandValue(hand: BlackjackCard[]): BlackjackHandValue {
  let score = hand.reduce((total, card) => total + cardValue(card.rank), 0);
  let aceCount = hand.filter((card) => card.rank === 'A').length;

  while (score > 21 && aceCount > 0) {
    score -= 10;
    aceCount -= 1;
  }

  return { score, isSoft: aceCount > 0, isBust: score > 21 };
}

function cardValue(rank: CardRank): number {
  if (rank === 'A') return 11;
  if (['J', 'Q', 'K'].includes(rank)) return 10;
  return Number(rank);
}

function isBlackjack(hand: BlackjackCard[]): boolean {
  return hand.length === 2 && calculateHandValue(hand).score === 21;
}

function shouldDealerDraw(hand: BlackjackCard[]): boolean {
  const value = calculateHandValue(hand);
  return !value.isBust && value.score < 17;
}

function shuffleDeck(deck: BlackjackCard[]): BlackjackCard[] {
  for (let index = deck.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [deck[index], deck[randomIndex]] = [deck[randomIndex], deck[index]];
  }
  return deck;
}
