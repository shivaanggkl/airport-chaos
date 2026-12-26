import { aircraftDisplayOrder, type StableAircraftType } from '../../shared/aircraft-economy.mjs';

export function validPilotId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9-]{16,80}$/.test(value);
}

// Read the original v1 record before filling in any local UI defaults. Older
// saves predate pilot IDs. Neither historical format proves ownership.
export function legacyProfile(value: unknown) {
  if (!value || typeof value !== 'object') return;
  const saved = value as Record<string, unknown>;
  if (saved.version !== 1 || saved.serverBacked === true ||
      (saved.pilotId !== undefined && !validPilotId(saved.pilotId)) ||
      typeof saved.credits !== 'number' || !Number.isFinite(saved.credits) || saved.credits < 0 ||
      typeof saved.displayName !== 'string' || !saved.displayName.trim() || saved.displayName.length > 32) return;
  const selectedAircraft = saved.selectedAircraft as StableAircraftType;
  if (!aircraftDisplayOrder.includes(selectedAircraft) && selectedAircraft !== 'cargo') return;
  const pilotName = saved.displayName.trim().slice(0, 20);
  if (pilotName === 'Pilot' && selectedAircraft === 'trainer') return;
  return { pilotName, selectedAircraft };
}

// A response can arrive after either the session or the displayed pilot changed.
export function pilotGuard(pilotId: string, current: () => boolean) {
  if (!pilotId || !current()) throw new Error('PILOT CHANGED');
  return {
    headers: { 'Content-Type': 'application/json', 'X-Expected-Pilot': pilotId },
    current,
    accepts: (profile: unknown) => current() && !!profile && typeof profile === 'object' &&
      'pilotId' in profile && profile.pilotId === pilotId,
  };
}
