import { DALLAS_WORLD_SCALE as scale, scaleDallasPoint } from './dallas-world-scale.mjs';
import { COORDINATED_BANK_CAP } from './flight-control-rules.mjs';

export const dallasStuntZones = [
  { id: 'trinity-crossing', kind: 'bridge', x: -2380, z: 720, radius: 165, minAltitude: 16, maxAltitude: 92 },
  { id: 'downtown-dallas', kind: 'landmark', x: -600, z: -450, radius: 900, minAltitude: 0, maxAltitude: 360 },
  { id: 'las-colinas', kind: 'landmark', x: -13500, z: -9350, radius: 760, minAltitude: 0, maxAltitude: 300 },
];
export const scaledDallasStuntZones = dallasStuntZones.map(zone => ({ ...scaleDallasPoint(zone),
  radius: zone.radius * scale, minAltitude: zone.minAltitude * scale, maxAltitude: zone.maxAltitude * scale }));

const steepTurnBank = 40 * Math.PI / 180;
const rearmBank = 20 * Math.PI / 180;
// Transforms arrive every 100 ms. Allow jitter but never count a missed interval.
export const STEEP_TURN_MAX_GAP_SECONDS = 0.18;

// Shared thresholds and rearming for client feedback and accepted server motion.
export class FlightStunts {
  turnTime = 0;
  turnDirection = 0;
  turnArmed = true;
  lowPassTime = 0;
  lowPassArmed = true;
  highSpeedTime = 0;
  highSpeedArmed = true;
  bridgeArmed = new Set();
  diving = false;
  diveStartAltitude = 0;

  constructor(zones, award) {
    this.zones = zones;
    this.award = award;
    this.reset();
  }

  interruptTurn() {
    this.turnTime = 0;
    this.turnDirection = 0;
  }

  reset({ keepTurnLock = false } = {}) {
    this.interruptTurn();
    if (!keepTurnLock) this.turnArmed = true;
    this.lowPassTime = 0;
    this.lowPassArmed = true;
    this.highSpeedTime = 0;
    this.highSpeedArmed = true;
    this.diving = false;
    for (const zone of this.zones) if (zone.kind === 'bridge') this.bridgeArmed.add(zone.id);
  }

  update(frame, sampleDelta = frame.delta) {
    this.detectSteepTurn(frame, sampleDelta);
    if (!frame.airborne) {
      this.lowPassTime = 0;
      this.highSpeedTime = 0;
      return;
    }
    this.detectLowPass(frame);
    this.detectBridgeRun(frame);
    this.detectHighSpeedPass(frame);
    this.detectDiveRecovery(frame);
  }

  detectSteepTurn(frame, sampleDelta) {
    const bank = Math.abs(frame.roll);
    if (!this.turnArmed) {
      if (bank < rearmBank) this.turnArmed = true;
      return;
    }
    if (!frame.airborne || !(bank >= steepTurnBank && bank <= COORDINATED_BANK_CAP) ||
        !(frame.speed >= frame.stallSpeed * 1.2)) {
      this.interruptTurn();
      return;
    }
    // Only count time bracketed by consecutive qualifying samples on the same side.
    const direction = Math.sign(frame.roll);
    if (this.turnDirection !== direction || !(sampleDelta > 0 && sampleDelta <= STEEP_TURN_MAX_GAP_SECONDS) ||
        !(frame.delta > 0 && frame.delta <= STEEP_TURN_MAX_GAP_SECONDS)) {
      this.turnDirection = direction;
      this.turnTime = 0;
      return;
    }
    this.turnTime += Math.min(frame.delta, sampleDelta);
    if (this.turnTime + 1e-9 < 2.5) return;
    this.turnArmed = false;
    this.interruptTurn();
    // Retain the historical stunt identifier for the existing score and combo paths.
    this.award('invertedFlight', frame.aircraftType);
  }

  detectLowPass(frame) {
    const eligible = frame.altitude >= 7 && frame.altitude <= 45 && frame.speed >= Math.max(frame.stallSpeed * 1.35, frame.maxSpeed * 0.58);
    if (!eligible) {
      this.lowPassTime = 0;
      if (frame.altitude > 68 || frame.speed < frame.maxSpeed * 0.42) this.lowPassArmed = true;
      return;
    }
    if (!this.lowPassArmed) return;
    this.lowPassTime += frame.delta;
    if (this.lowPassTime >= 1.1) {
      this.lowPassArmed = false;
      this.lowPassTime = 0;
      this.award('lowPass', frame.aircraftType);
    }
  }

  detectBridgeRun(frame) {
    for (const zone of this.zones) {
      if (zone.kind !== 'bridge') continue;
      const distance = Math.hypot(frame.position.x - zone.x, frame.position.z - zone.z);
      const inside = distance <= zone.radius && frame.altitude >= zone.minAltitude && frame.altitude <= zone.maxAltitude;
      if (!inside) {
        if (distance > zone.radius * 1.2) this.bridgeArmed.add(zone.id);
        continue;
      }
      if (this.bridgeArmed.delete(zone.id)) this.award('bridgeRun', frame.aircraftType);
    }
  }

  detectHighSpeedPass(frame) {
    const nearLandmark = this.zones.some((zone) => zone.kind === 'landmark' && Math.hypot(frame.position.x - zone.x, frame.position.z - zone.z) <= zone.radius && frame.altitude <= zone.maxAltitude);
    const eligible = frame.speed >= frame.maxSpeed * 0.82 && (frame.altitude <= 150 || nearLandmark);
    if (!eligible) {
      this.highSpeedTime = 0;
      if (frame.altitude > 230 || frame.speed < frame.maxSpeed * 0.66) this.highSpeedArmed = true;
      return;
    }
    if (!this.highSpeedArmed) return;
    this.highSpeedTime += frame.delta;
    if (this.highSpeedTime >= 0.8) {
      this.highSpeedArmed = false;
      this.highSpeedTime = 0;
      this.award('highSpeedPass', frame.aircraftType);
    }
  }

  detectDiveRecovery(frame) {
    if (!this.diving && frame.altitude >= 180 && frame.verticalSpeed <= -Math.max(8, frame.maxSpeed * 0.11)) {
      this.diving = true;
      this.diveStartAltitude = frame.altitude;
      return;
    }
    if (!this.diving) return;
    if (frame.verticalSpeed >= 1.5 && frame.altitude >= 55 && this.diveStartAltitude - frame.altitude >= 110) {
      this.diving = false;
      this.award('diveRecovery', frame.aircraftType);
    } else if (frame.altitude < 25 || frame.verticalSpeed > -0.5 && this.diveStartAltitude - frame.altitude < 70) {
      this.diving = false;
    }
  }
}

export function isPrecisionLanding(quality, safeSpeed, safeDescentRate) {
  return quality.speed <= safeSpeed * 0.78 &&
    Math.abs(quality.descentRate) <= safeDescentRate * 0.58 &&
    quality.bankAngle <= 0.16 &&
    Math.abs(quality.pitch) <= 0.13 &&
    quality.headingError <= 0.18;
}
