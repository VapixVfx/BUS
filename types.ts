export type Suit = 'H' | 'D' | 'C' | 'S';
export type Rank = '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K' | 'A';
export interface Card { id: string; rank: Rank; suit: Suit }
export type Direction = 1 | -1; // 1 = clockwise
export type AceChoice = 1 | 11;
export type Rng = () => number;
export type BusGuess = 'red' | 'black' | 'higher' | 'lower' | Suit;

export type GameEvent =
  | { type: 'round-start'; first: string }
  | { type: 'play'; player: string; card: Card; counter: number }
  | { type: 'penalties'; from: string; assignment: Record<string, number> }
  | { type: 'bus-start'; player: string }
  | { type: 'bus-step'; player: string; step: 2 | 3; drawn: Card }
  | { type: 'bus-fail'; player: string; penalty: number; drawn: Card }
  | { type: 'bus-win'; player: string }
  | { type: 'deck-exhausted' };

export interface BusState { player: string; step: 1 | 2 | 3; prev: Card; lastPenalty: number }

export interface GameState {
  round: number;
  order: string[]; // seating order, clockwise
  hands: Record<string, Card[]>;
  deck: Card[];
  counter: number;
  direction: Direction;
  current: string;
  penalties: Record<string, number>; // cumulative drinks received
  status: 'playing' | 'distributing' | 'bus';
  pending: { distributor: string; total: number } | null;
  bus: BusState | null;
  lastCard: Card | null;
  events: GameEvent[]; // events produced by the last action (for UI toasts/animations)
}

export class EngineError extends Error {
  constructor(public code: string) { super(code); }
}
