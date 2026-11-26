import { EngineError, type AceChoice, type Card } from './types';

export const MAX_COUNTER = 99;
export interface CardResult { counter: number; flip: boolean; penalties: number }

export const playOptions = (card: Card): (AceChoice | undefined)[] => (card.rank === 'A' ? [1, 11] : [undefined]);

/** Pure card effect. Returns null when the move would push the counter above 99. */
export function applyCard(counter: number, card: Card, ace?: AceChoice): CardResult | null {
  let next = counter;
  let flip = false;
  switch (card.rank) {
    case 'A':
      if (ace !== 1 && ace !== 11) throw new EngineError('ACE_CHOICE_REQUIRED');
      next += ace;
      break;
    case 'J': flip = true; break;
    case 'Q': next = Math.max(0, counter - 10); break; // floor at 0 (assumption)
    case 'K': next = 70; break;
    default: next += Number(card.rank);
  }
  if (next > MAX_COUNTER) return null;
  const penalties = !flip && next > 0 && next % 10 === 0 ? next / 10 : 0;
  return { counter: next, flip, penalties };
}
