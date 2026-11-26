import { applyCard, playOptions } from './cardRules';
import { enterBus } from './busEngine';
import { validateDistribution } from './penaltyEngine';
import { nextPlayer } from './turnManager';
import { EngineError, type AceChoice, type Card, type GameState, type Rng } from './types';

export const legalPlays = (counter: number, hand: Card[]) =>
  hand.flatMap((card) =>
    playOptions(card).filter((a) => applyCard(counter, card, a) !== null).map((ace) => ({ cardId: card.id, ace })));

/** Moves to the next player; that player enters the BUS if they have no legal move. Mutates `s`. */
function advance(s: GameState, rng: Rng): GameState {
  s.status = 'playing';
  s.pending = null;
  s.current = nextPlayer(s.order, s.current, s.direction);
  return legalPlays(s.counter, s.hands[s.current]).length > 0 ? s : enterBus(s, rng);
}

export function playCard(state: GameState, playerId: string, cardId: string, ace: AceChoice | undefined, rng: Rng): GameState {
  if (state.status !== 'playing') throw new EngineError('NOT_PLAYING');
  if (state.current !== playerId) throw new EngineError('NOT_YOUR_TURN');
  const idx = state.hands[playerId].findIndex((c) => c.id === cardId);
  if (idx < 0) throw new EngineError('CARD_NOT_IN_HAND');
  const card = state.hands[playerId][idx];
  const res = applyCard(state.counter, card, ace);
  if (!res) throw new EngineError('ILLEGAL_MOVE');

  const s = structuredClone(state);
  s.events = [];
  s.hands[playerId].splice(idx, 1);
  s.lastCard = card;
  s.counter = res.counter;
  if (res.flip) s.direction = s.direction === 1 ? -1 : 1;
  const drawn = s.deck.shift(); // no refill once the deck is empty
  if (drawn) s.hands[playerId].push(drawn);
  s.events.push({ type: 'play', player: playerId, card, counter: s.counter });

  if (res.penalties > 0) {
    s.status = 'distributing';
    s.pending = { distributor: playerId, total: res.penalties };
    return s;
  }
  return advance(s, rng);
}

export function confirmPenalties(state: GameState, playerId: string, assignment: Record<string, number>, rng: Rng): GameState {
  if (state.status !== 'distributing' || !state.pending) throw new EngineError('NOT_DISTRIBUTING');
  if (state.pending.distributor !== playerId) throw new EngineError('NOT_DISTRIBUTOR');
  validateDistribution(state.order, state.pending.total, assignment);
  const s = structuredClone(state);
  s.events = [{ type: 'penalties', from: playerId, assignment }];
  for (const [id, n] of Object.entries(assignment)) s.penalties[id] += n;
  return advance(s, rng);
}

export type PublicState = Omit<GameState, 'hands' | 'deck'> & { deckCount: number; handCounts: Record<string, number>; hand: Card[] };

/** What one client may see: own hand only, other hands as counts, deck as a count. */
export function viewFor(state: GameState, viewerId: string): PublicState {
  const { hands, deck, ...rest } = state;
  return {
    ...rest, deckCount: deck.length, hand: hands[viewerId] ?? [],
    handCounts: Object.fromEntries(Object.entries(hands).map(([id, h]) => [id, h.length])),
  };
}
