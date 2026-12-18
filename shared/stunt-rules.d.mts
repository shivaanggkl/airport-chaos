import type { AircraftType } from './aircraft-flight-envelope.mjs';
export type StuntZone = {
  id: string;
  kind: 'bridge' | 'landmark';
  x: number;
  z: number;
  radius: number;
  minAltitude: number;
  maxAltitude: number;
};

export const dallasStuntZones: readonly StuntZone[];
export const scaledDallasStuntZones: readonly StuntZone[];
export type FlightStunt = 'lowPass' | 'highSpeedPass' | 'bridgeRun' | 'invertedFlight' | 'diveRecovery';
export type MotionFrame = {
  delta: number;
  airborne: boolean;
  position: { x: number; z: number };
  altitude: number;
  speed: number;
  maxSpeed: number;
  stallSpeed: number;
  verticalSpeed: number;
  roll: number;
  aircraftType: AircraftType;
};

export class FlightStunts {
  constructor(zones: readonly StuntZone[], award: (type: FlightStunt, aircraft: AircraftType) => void);
  update(frame: MotionFrame): void;
  reset(): void;
}

export function isPrecisionLanding(quality: {
  speed: number; descentRate: number; bankAngle: number; pitch: number; headingError: number;
}, safeSpeed: number, safeDescentRate: number): boolean;
