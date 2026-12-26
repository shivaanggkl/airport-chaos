import { createHmac, randomBytes } from 'node:crypto';
import type { ReleaseEnvironment } from './release-config.js';

// Only the server selects the policy. The same pilot has the same label in a
// flight and on every board, but another process can't correlate it by name.
// Labels can collide and must never be used as identifiers or for ranking.
export function publicPilotAliases(environment: ReleaseEnvironment, flag: string | undefined) {
  if (environment !== 'staging' && environment !== 'production') return undefined;
  if (flag === undefined || flag === 'false') return undefined;
  if (flag !== 'true') throw new Error('Invalid AIRPORT_CHAOS_PUBLIC_ALIASES_ENABLED');
  const key = randomBytes(32);
  return (pilotId: string): string => {
    const value = createHmac('sha256', key).update(pilotId).digest().readUInt32BE(0);
    return 'Pilot-' + (100000 + value % 900000);
  };
}
