import { BlackjackAction, BlackjackCard, BlackjackResult } from './blackjack.types';
import { calculateHandValue, createDeck } from './blackjack.engine';
import { MultiplayerBlackjackSnapshot, MultiplayerBlackjackState } from './multiplayer-blackjack.types';

export class MultiplayerBlackjackEngine {
  private deck: BlackjackCard[];
  private state: MultiplayerBlackjackState;

  constructor(userIds: string[], deck: BlackjackCard[] = shuffleDeck(createDeck())) {
    if (userIds.length < 2) throw new Error('At least two players are required.');
    this.deck = [...deck];
    this.state = {
      players: userIds.map((userId) => ({ userId, hand: [this.draw(), this.draw()], stood: false })),
      dealerHand: [this.draw(), this.draw()],
      phase: 'PLAYER_TURN',
      activePlayerIndex: 0,
    };
    this.skipFinishedPlayers();
  }

  static fromSnapshot(snapshot: MultiplayerBlackjackSnapshot) {
    const engine = Object.create(MultiplayerBlackjackEngine.prototype) as MultiplayerBlackjackEngine;
    engine.deck = [...snapshot.deck];
    engine.state = {
      players: snapshot.state.players.map((player) => ({ ...player, hand: [...player.hand] })),
      dealerHand: [...snapshot.state.dealerHand],
      phase: snapshot.state.phase,
      activePlayerIndex: snapshot.state.activePlayerIndex,
    };
    return engine;
  }

  getSnapshot(): MultiplayerBlackjackSnapshot {
    return { state: this.getState(), deck: [...this.deck] };
  }

  getState(): MultiplayerBlackjackState {
    return {
      players: this.state.players.map((player) => ({ ...player, hand: [...player.hand] })),
      dealerHand: [...this.state.dealerHand],
      phase: this.state.phase,
      activePlayerIndex: this.state.activePlayerIndex,
    };
  }

  applyAction(userId: string, action: BlackjackAction) {
    if (this.state.phase !== 'PLAYER_TURN') throw new Error('The game is not waiting for a player action.');
    const player = this.state.players[this.state.activePlayerIndex];
    if (!player || player.userId !== userId) throw new Error('It is another player\'s turn.');
    if (action === 'HIT') {
      player.hand.push(this.draw());
      if (calculateHandValue(player.hand).isBust) {
        player.result = 'DEALER_WIN';
        player.stood = true;
      } else if (calculateHandValue(player.hand).score === 21) {
        player.stood = true;
      }
    } else if (action === 'STAND') {
      player.stood = true;
    } else {
      throw new Error(`Unsupported blackjack action: ${action}`);
    }
    this.advanceTurn();
    return this.getState();
  }

  private advanceTurn() {
    this.state.activePlayerIndex += 1;
    this.skipFinishedPlayers();
    if (this.state.activePlayerIndex >= this.state.players.length) this.resolveDealer();
  }

  private skipFinishedPlayers() {
    while (this.state.activePlayerIndex < this.state.players.length && this.state.players[this.state.activePlayerIndex].stood) {
      this.state.activePlayerIndex += 1;
    }
  }

  private resolveDealer() {
    this.state.phase = 'DEALER_TURN';
    while (!calculateHandValue(this.state.dealerHand).isBust && calculateHandValue(this.state.dealerHand).score < 17) {
      this.state.dealerHand.push(this.draw());
    }
    const dealerValue = calculateHandValue(this.state.dealerHand);
    for (const player of this.state.players) {
      if (player.result === 'DEALER_WIN') continue;
      const playerValue = calculateHandValue(player.hand);
      player.result = dealerValue.isBust || playerValue.score > dealerValue.score
        ? 'PLAYER_WIN'
        : playerValue.score < dealerValue.score
          ? 'DEALER_WIN'
          : 'DRAW';
    }
    this.state.phase = 'FINISHED';
  }

  private draw() {
    const card = this.deck.shift();
    if (!card) throw new Error('The blackjack deck is empty.');
    return card;
  }
}

function shuffleDeck(deck: BlackjackCard[]) {
  for (let index = deck.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [deck[index], deck[randomIndex]] = [deck[randomIndex], deck[index]];
  }
  return deck;
}
