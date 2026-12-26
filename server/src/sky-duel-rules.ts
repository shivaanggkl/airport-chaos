import { competitiveModes } from '../../shared/competitive-modes.mjs';

export const duelReconnectMs = 15_000;

/** Check both seats before accepting either reconnection, even between server ticks. */
export function duelAbsenceExpired(session: { disconnectedA: number; disconnectedB: number }, now: number): boolean {
  return session.disconnectedA > 0 && now - session.disconnectedA >= duelReconnectMs ||
    session.disconnectedB > 0 && now - session.disconnectedB >= duelReconnectMs;
}

export function duelTimeoutWinner(scoreA: number, scoreB: number): 'WIN_A' | 'WIN_B' | 'DRAW' {
  return scoreA === scoreB ? 'DRAW' : scoreA > scoreB ? 'WIN_A' : 'WIN_B';
}

/** Evaluate only after all eligible destructions from the combat step. */
export function duelScoreWinner(scoreA: number, scoreB: number): 'WIN_A' | 'WIN_B' | 'DRAW' | undefined {
  return Math.max(scoreA, scoreB) >= competitiveModes.skyDuel.winningScore
    ? duelTimeoutWinner(scoreA, scoreB) : undefined;
}
