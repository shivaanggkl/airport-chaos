import type { AircraftFlightEnvelope } from '../../shared/aircraft-flight-envelope.mjs';
import { stepBoostBlend } from '../../shared/flight-control-rules.mjs';

// Owned by the server. Preserve charge, residual thrust, momentum and distance
// debt together with any saved pose so reconnects cannot reset their limits.
export type BoostReserve = {
  charge: number;
  excess: number;
  debt: number;
  spool?: number;
  pending?: number;
};

const jitterSeconds = 0.18;
function bounded(value: number | undefined, max: number) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : 0;
}

export function restoreBoost(saved?: BoostReserve): BoostReserve {
  return {
    charge: bounded(saved?.charge, 100),
    excess: bounded(saved?.excess, 1),
    debt: bounded(saved?.debt, Number.MAX_VALUE),
    spool: bounded(saved?.spool, 1),
    pending: bounded(saved?.pending, jitterSeconds),
  };
}

export function boostVelocityCap(envelope: AircraftFlightEnvelope, reserve: BoostReserve): number {
  return envelope.maxSpeed * (1 + (envelope.boostMaxSpeed - 1) * reserve.excess) + 10;
}

// Only used with the rolling distance budget below. A 100 ms network tick
// can arrive 30 ms early with ±15 ms jitter. Existing displacement slack
// covers part of that gap. Do not widen the guard for a packet flood.
export function boostJitterAllowance(envelope: AircraftFlightEnvelope, elapsedMs: number): number {
  if (elapsedMs < 50 || elapsedMs >= 100) return 0;
  return envelope.maxSpeed * envelope.boostMaxSpeed * Math.min(25, 100 - elapsedMs) / 1000;
}

/** Called after the per-packet position and rotation checks. Commit on success
 * only. Device time, claimed velocity and client charge are never authoritative. */
export function validateBoost(
  previous: BoostReserve | undefined, envelope: AircraftFlightEnvelope,
  elapsedMs: number, distance: number, requested: boolean, requestMs: unknown,
): BoostReserve | undefined {
  if (!Number.isFinite(elapsedMs) || !Number.isFinite(distance) || distance < 0) return;
  const seconds = bounded(elapsedMs / 1000, 1.5);
  const charge = previous?.charge ?? 100;
  // Capture taps between packets. An early packet can only spend actual
  // elapsed time now. Process its remainder in the next interval, also paid.
  const sample = typeof requestMs === 'number' && Number.isFinite(requestMs) && requestMs > 0
    ? requestMs / 1000 : requested ? seconds : 0;
  const demand = sample + (previous?.pending ?? 0);
  const held = Math.min(seconds, demand);
  const pending = Math.min(jitterSeconds, demand - held);
  const powered = Math.min(held, charge / envelope.boostDrain);
  const remaining = Math.max(0, charge - powered * envelope.boostDrain);
  const nextCharge = Math.min(100, remaining + (seconds - held) * envelope.boostRegen);

  // Bound the highest reachable spool anywhere in this packet, and the
  // highest possible end value (paid time last). Rapid taps cannot grant
  // full thrust. A smooth release continues to coast without another debit.
  const start = previous?.spool ?? 0;
  const peak = powered ? stepBoostBlend(start, true, powered) : start;
  const released = start && seconds > powered ? stepBoostBlend(start, false, seconds - powered) : start;
  const spool = powered ? stepBoostBlend(released, true, powered) : released;
  const blend = envelope.boostResponse === undefined ? peak : peak * peak * (3 - 2 * peak);
  const before = previous?.excess ?? 0;
  const gain = blend > before ? (blend - before) * (1 - Math.exp(-(envelope.boostResponse ?? 0.85) * 1.1 * seconds)) : 0;
  const high = before + gain;
  const excess = high ? high * Math.exp(-seconds * (1 - blend) / (envelope.overspeedDecaySeconds + 0.5)) : 0;
  const maxSpeed = envelope.maxSpeed * envelope.boostMaxSpeed;
  const allowed = envelope.maxSpeed + 10 + (maxSpeed - envelope.maxSpeed) * high;
  // Carry excess distance forward. Jitter tolerance cannot be collected
  // again every tick or accumulated while idle.
  const debt = Math.max(0, (previous?.debt ?? 0) + distance - allowed * seconds);
  if (debt > maxSpeed * jitterSeconds + 18) return;
  return { charge: nextCharge, excess, debt, spool, pending };
}
