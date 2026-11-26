import { EngineError } from './types';

export function validateDistribution(players: string[], total: number, assignment: Record<string, number>) {
  let sum = 0;
  for (const [id, n] of Object.entries(assignment)) {
    if (!players.includes(id)) throw new EngineError('UNKNOWN_PLAYER');
    if (!Number.isInteger(n) || n < 0) throw new EngineError('INVALID_AMOUNT');
    sum += n;
  }
  if (sum !== total) throw new EngineError('WRONG_TOTAL');
}
