import { describe, it, expect } from 'vitest';
import {
  applyCard, busGuess, confirmPenalties, enterBus, legalPlays, mulberry32, newRound, playCard, shuffle, createDeck, viewFor,
  type Card, type GameState, type Rank, type Suit,
} from './index';

const r = mulberry32(1);
const c = (id: string): Card => ({ id, rank: id.slice(0, -1) as Rank, suit: id.slice(-1) as Suit });
const cards = (...ids: string[]) => ids.map(c);
const mk = (over: Partial<GameState> = {}): GameState => ({
  round: 1, order: ['a', 'b', 'c', 'd'],
  hands: { a: cards('5H', '6C', '7D'), b: cards('2H', '3C', '4D'), c: cards('8H', '9C', '10D'), d: cards('4H', '4C', '3D') },
  deck: cards('2S', '3S', '4S', '5S', '6S', '7S', '8S', '9S'),
  counter: 0, direction: 1, current: 'a', penalties: { a: 0, b: 0, c: 0, d: 0 },
  status: 'playing', pending: null, bus: null, lastCard: null, events: [], ...over,
});
const withHand = (id: string, ...ids: string[]) => ({ ...mk().hands, [id]: cards(...ids) });
const bus = (step: 1 | 2 | 3, prev: string, deck: string[], over: Partial<GameState> = {}) =>
  mk({ status: 'bus', bus: { player: 'a', step, prev: c(prev), lastPenalty: 0 }, deck: cards(...deck), ...over });

describe('card rules', () => {
  it('normal cards add their face value', () => {
    for (const v of ['2', '3', '4', '5', '6', '7', '8', '9', '10']) expect(applyCard(1, c(v + 'H'))?.counter).toBe(1 + Number(v));
  });
  it('ace is +1 or +11 and requires a choice', () => {
    expect(applyCard(5, c('AS'), 1)?.counter).toBe(6);
    expect(applyCard(5, c('AS'), 11)?.counter).toBe(16);
    expect(() => applyCard(5, c('AS'))).toThrow('ACE_CHOICE_REQUIRED');
  });
  it('jack flips direction without touching the counter or penalising', () => {
    expect(applyCard(40, c('JH'))).toEqual({ counter: 40, flip: true, penalties: 0 });
  });
  it('queen subtracts 10, king sets 70', () => {
    expect(applyCard(45, c('QH'))?.counter).toBe(35);
    expect(applyCard(3, c('QH'))?.counter).toBe(0);
    expect(applyCard(12, c('KH'))?.counter).toBe(70);
  });
  it.each([[8, '2H', 1], [18, '2H', 2], [65, '5H', 7], [85, '5H', 9], [12, 'KH', 7], [40, 'QH', 3], [0, 'QH', 0]] as const)(
    'counter %i + %s gives %i penalties', (n, id, pen) => expect(applyCard(n, c(id))?.penalties).toBe(pen));
  it('never exceeds 99', () => {
    expect(applyCard(95, c('6H'))).toBeNull();
    expect(applyCard(99, c('AS'), 1)).toBeNull();
    expect(applyCard(89, c('AS'), 11)).toBeNull();
    expect(applyCard(99, c('QS'))?.counter).toBe(89);
    expect(() => playCard(mk({ counter: 95, hands: withHand('a', '6H', '7C', '8D') }), 'a', '6H', undefined, r)).toThrow('ILLEGAL_MOVE');
  });
  it('evaluates legal moves across all cards', () => {
    expect(legalPlays(98, cards('10H', '5C', '2D'))).toEqual([]);
    expect(legalPlays(98, cards('10H', 'AS', '2D'))).toEqual([{ cardId: 'AS', ace: 1 }]);
    expect(legalPlays(98, cards('10H', 'JS', '2D'))).toHaveLength(1);
    expect(legalPlays(98, cards('QH'))).toHaveLength(1);
    expect(legalPlays(50, cards('AS'))).toHaveLength(2);
  });
});

describe('penalties', () => {
  const reach70 = () => playCard(mk({ counter: 60, hands: withHand('a', '10H', '6C', '7D') }), 'a', '10H', undefined, r);
  it('the player who reached the multiple distributes; play is blocked until confirmed', () => {
    const s = reach70();
    expect(s).toMatchObject({ status: 'distributing', pending: { distributor: 'a', total: 7 }, current: 'a' });
    expect(() => playCard(s, 'b', '2H', undefined, r)).toThrow('NOT_PLAYING');
  });
  it('accepts an exact split (including self) and passes the turn on', () => {
    const s = confirmPenalties(reach70(), 'a', { b: 2, c: 3, d: 1, a: 1 }, r);
    expect(s.penalties).toEqual({ a: 1, b: 2, c: 3, d: 1 });
    expect(s).toMatchObject({ status: 'playing', current: 'b', pending: null });
  });
  it('allows assigning everything to yourself', () => {
    expect(confirmPenalties(reach70(), 'a', { a: 7 }, r).penalties.a).toBe(7);
  });
  it('rejects wrong totals, negatives, unknown players and non-distributors', () => {
    const s = reach70();
    expect(() => confirmPenalties(s, 'a', { b: 6 }, r)).toThrow('WRONG_TOTAL');
    expect(() => confirmPenalties(s, 'a', { b: 8 }, r)).toThrow('WRONG_TOTAL');
    expect(() => confirmPenalties(s, 'a', { b: 9, c: -2 }, r)).toThrow('INVALID_AMOUNT');
    expect(() => confirmPenalties(s, 'a', { zed: 7 }, r)).toThrow('UNKNOWN_PLAYER');
    expect(() => confirmPenalties(s, 'b', { b: 7 }, r)).toThrow('NOT_DISTRIBUTOR');
  });
});

describe('turns and BUS trigger', () => {
  it('jack reverses direction so the previous seat plays next', () => {
    const s = playCard(mk({ counter: 30, hands: withHand('a', 'JH', '6C', '7D') }), 'a', 'JH', undefined, r);
    expect(s).toMatchObject({ direction: -1, counter: 30, current: 'd' });
  });
  it('refills the hand until the deck is empty, then stops', () => {
    const s = playCard(mk(), 'a', '5H', undefined, r);
    expect(s.hands.a).toHaveLength(3);
    expect(s.deck).toHaveLength(7);
    expect(playCard(mk({ deck: [] }), 'a', '5H', undefined, r).hands.a).toHaveLength(2);
  });
  it('starts the BUS only when the next player truly has no legal move', () => {
    const stuck = mk({ counter: 88, hands: withHand('b', '10H', '9C', '8D') });
    expect(playCard(stuck, 'a', '5H', undefined, r)).toMatchObject({ status: 'bus', bus: { player: 'b', step: 1 } });
    const notStuck = mk({ counter: 88, hands: withHand('b', '10H', 'QC', '9D') });
    expect(playCard(notStuck, 'a', '5H', undefined, r).status).toBe('playing');
  });
  it('restarts the round if a BUS is due but the deck cannot support it', () => {
    const s = playCard(mk({ counter: 88, deck: [], hands: withHand('b', '10H', '9C', '8D') }), 'a', '5H', undefined, r);
    expect(s).toMatchObject({ round: 2, counter: 0, status: 'playing' });
    expect(s.events.some((e) => e.type === 'deck-exhausted')).toBe(true);
  });
  it('empty hands with an empty deck never leave the game stuck', () => {
    const s = playCard(mk({ deck: [], hands: { a: cards('5H'), b: [], c: [], d: [] } }), 'a', '5H', undefined, r);
    expect(s).toMatchObject({ round: 2, status: 'playing' });
  });
});

describe('BUS', () => {
  it('phase 1: right colour advances, wrong colour costs 1 and restarts', () => {
    const ok = busGuess(bus(1, '2S', ['3H', '4S', '5S']), 'a', 'red', r);
    expect(ok.bus).toMatchObject({ step: 2, prev: c('3H') });
    expect(ok.penalties.a).toBe(0);
    const ko = busGuess(bus(1, '2S', ['3C', '4S', '5S']), 'a', 'red', r);
    expect(ko.bus).toMatchObject({ step: 1, lastPenalty: 1 });
    expect(ko.penalties.a).toBe(1);
  });
  it('phase 2: higher/lower with ace highest; wrong costs 2', () => {
    expect(busGuess(bus(2, '5H', ['9D', '4S']), 'a', 'higher', r).bus?.step).toBe(3);
    expect(busGuess(bus(2, '5H', ['3D', '4S']), 'a', 'lower', r).bus?.step).toBe(3);
    expect(busGuess(bus(2, 'KH', ['AD', '4S']), 'a', 'higher', r).bus?.step).toBe(3);
    const ko = busGuess(bus(2, '5H', ['3D', '4S']), 'a', 'higher', r);
    expect(ko.penalties.a).toBe(2);
    expect(ko.bus?.step).toBe(1);
  });
  it('phase 2: equal rank is always wrong (2 penalties)', () => {
    for (const g of ['higher', 'lower'] as const) {
      const s = busGuess(bus(2, '5H', ['5S', '4S']), 'a', g, r);
      expect(s.penalties.a).toBe(2);
      expect(s.bus?.step).toBe(1);
    }
  });
  it('phase 3: wrong suit costs 3 and restarts the BUS', () => {
    const s = busGuess(bus(3, '5H', ['9D', '4S']), 'a', 'S', r);
    expect(s.penalties.a).toBe(3);
    expect(s.bus?.step).toBe(1);
  });
  it('phase 3: right suit restarts the whole game with no extra penalty', () => {
    const s = busGuess(bus(3, '5H', ['9D', '4S'], { counter: 80, direction: -1, penalties: { a: 4, b: 0, c: 0, d: 0 } }), 'a', 'D', r);
    expect(s).toMatchObject({ status: 'playing', round: 2, counter: 0, direction: 1, bus: null });
    expect(s.penalties.a).toBe(4);
    expect(s.deck).toHaveLength(52 - 12);
    expect(Object.values(s.hands).every((h) => h.length === 3)).toBe(true);
    expect(s.events.some((e) => e.type === 'bus-win')).toBe(true);
  });
  it('full run: failures restart at phase 1, deck exhaustion ends the round', () => {
    let s = bus(1, '2S', ['3H', '9D', '5C', '6S', '7S']);
    s = busGuess(s, 'a', 'red', r);    // 3H ok
    s = busGuess(s, 'a', 'higher', r); // 9D ok
    s = busGuess(s, 'a', 'S', r);      // 5C wrong → 3
    expect(s.bus?.step).toBe(1);
    s = busGuess(s, 'a', 'red', r);    // 6S wrong → 1
    expect(s.penalties.a).toBe(4);
    s = busGuess(s, 'a', 'black', r);  // 7S ok, deck now empty
    expect(s).toMatchObject({ round: 2, status: 'playing' });
    expect(s.penalties.a).toBe(4);
  });
  it('enterBus restarts instead of crashing on a near-empty deck', () => {
    expect(enterBus(mk({ deck: cards('2S') }), r).round).toBe(2);
  });
  it('only the BUS player may guess, and only valid guesses for the phase', () => {
    const s = bus(1, '2S', ['3H', '4S']);
    expect(() => busGuess(s, 'b', 'red', r)).toThrow('NOT_BUS_PLAYER');
    expect(() => busGuess(s, 'a', 'higher', r)).toThrow('INVALID_GUESS');
  });
});

describe('rounds and multiplayer safety (engine level)', () => {
  it('deals 3 cards each from one 52-card deck, counter 0, clockwise', () => {
    const s = newRound(['a', 'b', 'c'], mulberry32(7));
    const all = [...s.deck, ...Object.values(s.hands).flat()];
    expect(new Set(all.map((x) => x.id)).size).toBe(52);
    expect(all).toHaveLength(52);
    expect(s).toMatchObject({ counter: 0, direction: 1, status: 'playing' });
    expect(Object.values(s.hands).every((h) => h.length === 3)).toBe(true);
  });
  it('picks every player as first player across seeds; shuffle varies by seed', () => {
    const firsts = new Set(Array.from({ length: 60 }, (_, i) => newRound(['a', 'b', 'c'], mulberry32(i)).current));
    expect(firsts.size).toBe(3);
    expect(shuffle(createDeck(), mulberry32(1))).not.toEqual(shuffle(createDeck(), mulberry32(2)));
  });
  it('enforces 2–12 players', () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => 'p' + i);
    expect(() => newRound(ids(1), r)).toThrow('INVALID_PLAYERS');
    expect(() => newRound(ids(13), r)).toThrow('INVALID_PLAYERS');
    expect(() => newRound(['x', 'x'], r)).toThrow('INVALID_PLAYERS');
    expect(newRound(ids(12), r).deck).toHaveLength(16);
  });
  it('rejects out-of-turn, foreign-card and double-submitted actions without mutating state', () => {
    const s0 = mk();
    expect(() => playCard(s0, 'b', '2H', undefined, r)).toThrow('NOT_YOUR_TURN');
    expect(() => playCard(s0, 'a', '2H', undefined, r)).toThrow('CARD_NOT_IN_HAND');
    const s1 = playCard(s0, 'a', '5H', undefined, r);
    expect(() => playCard(s1, 'a', '6C', undefined, r)).toThrow('NOT_YOUR_TURN'); // 2nd of two concurrent submits
    expect(s0.counter).toBe(0);
  });
  it('private view hides other hands and the deck contents', () => {
    const v = viewFor(mk(), 'a');
    expect(v.hand).toEqual(mk().hands.a);
    expect(v.handCounts.b).toBe(3);
    expect(v.deckCount).toBe(8);
    expect(JSON.stringify(v)).not.toMatch(/"(2H|3C|4D|2S|9S)"/);
  });
});
