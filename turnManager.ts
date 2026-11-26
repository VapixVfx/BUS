import { createDeck, shuffle } from './deck';
import { EngineError, type Card, type Direction, type GameState, type Rng } from './types';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 12;

export function newRound(order: string[], rng: Rng, round = 1, penalties?: Record<string, number>): GameState {
  if (order.length < MIN_PLAYERS || order.length > MAX_PLAYERS || new Set(order).size !== order.length)
    throw new EngineError('INVALID_PLAYERS');
  const deck = shuffle(createDeck(), rng);
  const hands: Record<string, Card[]> = {};
  for (const id of order) hands[id] = deck.splice(0, 3);
  const current = order[Math.floor(rng() * order.length)];
  return {
    round, order: [...order], hands, deck, counter: 0, direction: 1, current,
    penalties: penalties ? { ...penalties } : Object.fromEntries(order.map((id) => [id, 0])),
    status: 'playing', pending: null, bus: null, lastCard: null,
    events: [{ type: 'round-start', first: current }],
  };
}

export const nextPlayer = (order: string[], current: string, dir: Direction) =>
  order[(order.indexOf(current) + dir + order.length) % order.length];
