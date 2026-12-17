import { firehawkProduct } from '../../shared/aircraft-economy.mjs';
import type { JourneyAttempt } from './journey-attempts.js';
import type { PlayerProfile } from './player-profiles.js';

type FlightProfile = Pick<PlayerProfile, 'selectedAircraft' | 'aircraftEntitlements' | 'fighterTrial'>;

export function ownsFirehawk(profile: FlightProfile): boolean {
  return profile.aircraftEntitlements.includes(firehawkProduct.entitlement);
}

// Selection for this flight is independent of the stored Hangar preference.
// A pending reservation grants a model for loading, never a running timer.
export function launchAircraft(profile: FlightProfile, eligible: boolean): PlayerProfile['selectedAircraft'] {
  if (ownsFirehawk(profile) || profile.fighterTrial.status !== 'pending') return profile.selectedAircraft;
  if (eligible) return 'fighter';
  return profile.selectedAircraft === 'fighter' ? 'trainer' : profile.selectedAircraft;
}

export function trialExpired(profile: FlightProfile, now: number): boolean {
  if (ownsFirehawk(profile)) return false;
  const trial = profile.fighterTrial;
  return trial.status === 'consumed' || (trial.status === 'active' && (trial.expiresAt ?? 0) <= now);
}

// The server's original attempt, not a client-provided expiry or a fresh
// attempt for the same mission, is the only source of post-trial access.
export function trialMissionGrace(
  attempt: JourneyAttempt | undefined, boundAttemptId: string | undefined, expiresAt: number | undefined, now: number,
): boolean {
  return !!attempt && attempt.aircraftType === 'fighter' && attempt.attemptId === boundAttemptId &&
    attempt.status === 'RACING' && attempt.startedAt !== null && expiresAt !== undefined &&
    attempt.startedAt < expiresAt && attempt.deadlineAt !== null && now < attempt.deadlineAt;
}
