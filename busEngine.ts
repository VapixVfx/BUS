import { SUITS, isRed, rankValue } from './deck';
import { newRound } from './turnManager';
import { EngineError, type BusGuess, type GameEvent, type GameState, type Rng, type Suit } from './types';

/** Fresh deck, counter 0, clockwise, 3 new cards each, random first player. Penalties persist. */
export function restartRound(s: GameState, rng: Rng, ...extra: GameEvent[]): GameState {
  const fresh = newRound(s.order, rng, s.round + 1, s.penalties);
  fresh.events = [...s.events, ...extra, ...fresh.events];
  return fresh;
}

/** Mutates `s` (callers pass a clone). Needs 1 shown card + at least 1 card to guess. */
export function enterBus(s: GameState, rng: Rng): GameState {
  if (s.deck.length < 2) return restartRound(s, rng, { type: 'deck-exhausted' });
  s.status = 'bus';
  s.bus = { player: s.current, step: 1, prev: s.deck.shift()!, lastPenalty: 0 };
  s.events.push({ type: 'bus-start', player: s.current });
  return s;
}

export function busGuess(state: GameState, playerId: string, guess: BusGuess, rng: Rng): GameState {
  if (state.status !== 'bus' || !state.bus) throw new EngineError('NOT_IN_BUS');
  if (state.bus.player !== playerId) throw new EngineError('NOT_BUS_PLAYER');
  const step = state.bus.step;
  const valid = step === 1 ? guess === 'red' || guess === 'black'
    : step === 2 ? guess === 'higher' || guess === 'lower'
    : SUITS.includes(guess as Suit);
  if (!valid) throw new EngineError('INVALID_GUESS');

  const s = structuredClone(state);
  s.events = [];
  const bus = s.bus!;
  const drawn = s.deck.shift()!; // deck is never empty while status === 'bus'
  const ok = step === 1 ? (guess === 'red') === isRed(drawn)
    : step === 2 ? (guess === 'higher' ? rankValue(drawn) > rankValue(bus.prev) : rankValue(drawn) < rankValue(bus.prev)) // tie = wrong
    : drawn.suit === guess;
  bus.prev = drawn;

  if (ok) {
    if (step === 3) {
      s.events.push({ type: 'bus-win', player: playerId });
      return restartRound(s, rng);
    }
    bus.step = (step + 1) as 2 | 3;
    bus.lastPenalty = 0;
    s.events.push({ type: 'bus-step', player: playerId, step: bus.step as 2 | 3, drawn });
  } else {
    s.penalties[playerId] += step; // 1, 2 or 3 drinks
    bus.lastPenalty = step;
    bus.step = 1;
    s.events.push({ type: 'bus-fail', player: playerId, penalty: step, drawn });
  }
  return s.deck.length === 0 ? restartRound(s, rng, { type: 'deck-exhausted' }) : s;
}
