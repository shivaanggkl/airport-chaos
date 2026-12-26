import type * as THREE from 'three';
import { FlightStunts, isPrecisionLanding, type FlightStunt, type MotionFrame, type StuntZone } from '../../shared/stunt-rules.mjs';
export type { StuntZone } from '../../shared/stunt-rules.mjs';

export type StuntType = FlightStunt | 'nearMiss' | 'precisionLanding';
export type StuntFrame = MotionFrame & { position: THREE.Vector3 };

export type LandingQuality = {
  speed: number;
  safeSpeed: number;
  descentRate: number;
  safeDescentRate: number;
  bankAngle: number;
  pitch: number;
  headingError: number;
  aircraftType: StuntFrame['aircraftType'];
};

type StuntCallbacks = {
  onScore: (points: number) => void;
  onCredits: (credits: number) => void;
  onMessage: (message: string) => void;
  onStunt?: (type: StuntType) => void;
};

const STUNT_POINTS: Record<StuntType, number> = {
  invertedFlight: 200,
  lowPass: 250,
  nearMiss: 300,
  bridgeRun: 400,
  highSpeedPass: 300,
  diveRecovery: 350,
  precisionLanding: 500,
};

const STUNT_LABELS: Record<StuntType, string> = {
  invertedFlight: 'STEEP TURN',
  lowPass: 'LOW PASS',
  nearMiss: 'NEAR MISS',
  bridgeRun: 'BRIDGE RUN',
  highSpeedPass: 'HIGH-SPEED PASS',
  diveRecovery: 'DIVE RECOVERY',
  precisionLanding: 'PRECISION LANDING',
};

export const stuntGuide: ReadonlyArray<{ type: StuntType; name: string; how: string; where: string; reward: number }> = [
  { type: 'invertedFlight', name: STUNT_LABELS.invertedFlight, how: 'Hold a sharp turn for 2.5 seconds.', where: 'Open sky', reward: STUNT_POINTS.invertedFlight },
  { type: 'lowPass', name: STUNT_LABELS.lowPass, how: 'Fly fast and safely close to terrain without touching it.', where: 'Open ground or water corridors', reward: STUNT_POINTS.lowPass },
  { type: 'nearMiss', name: STUNT_LABELS.nearMiss, how: 'Pass close to another real pilot without colliding.', where: 'Multiplayer airspace', reward: STUNT_POINTS.nearMiss },
  { type: 'bridgeRun', name: STUNT_LABELS.bridgeRun, how: 'Fly through a designated bridge corridor at low altitude.', where: 'Marked bridge corridors', reward: STUNT_POINTS.bridgeRun },
  { type: 'highSpeedPass', name: STUNT_LABELS.highSpeedPass, how: 'Sustain high speed near terrain or a stunt landmark.', where: 'Low routes and landmark zones', reward: STUNT_POINTS.highSpeedPass },
  { type: 'diveRecovery', name: STUNT_LABELS.diveRecovery, how: 'Commit to a steep dive, then recover well above terrain.', where: 'Open air with clear recovery room', reward: STUNT_POINTS.diveRecovery },
  { type: 'precisionLanding', name: STUNT_LABELS.precisionLanding, how: 'Land gently and straight, with no red speed warning.', where: 'Any runway', reward: STUNT_POINTS.precisionLanding },
];

const comboTimeout = 9;

export class StuntComboSystem {
  private readonly motion: FlightStunts;
  private comboMultiplier = 1;
  private comboPoints = 0;
  private comboStunts = 0;
  private comboIdle = 0;
  private lastStunt: StuntType | null = null;

  constructor(
    zones: readonly StuntZone[],
    private readonly callbacks: StuntCallbacks,
  ) {
    this.motion = new FlightStunts(zones, (type, aircraft) => this.award(type, aircraft));
  }

  update(frame: StuntFrame): void {
    if (frame.airborne) {
      this.comboIdle += frame.delta;
      if (this.comboStunts > 0 && this.comboIdle >= comboTimeout) this.finishCombo();
    }
    this.motion.update(frame);
  }

  notifyNearMiss(aircraftType: StuntFrame['aircraftType']): void {
    this.award('nearMiss', aircraftType);
  }

  interruptTurn(): void {
    this.motion.interruptTurn();
  }

  notifyLanding(quality: LandingQuality): void {
    if (isPrecisionLanding(quality, quality.safeSpeed, quality.safeDescentRate)) this.award('precisionLanding', quality.aircraftType);
  }

  reset(): void {
    this.comboMultiplier = 1;
    this.comboPoints = 0;
    this.comboStunts = 0;
    this.comboIdle = 0;
    this.lastStunt = null;
    this.motion.reset();
  }

  private award(type: StuntType, aircraftType: StuntFrame['aircraftType']): void {
    const repeat = this.lastStunt === type && this.comboStunts > 0;
    // A newly rearmed turn scores, but repeating a stunt cannot build the multiplier.
    if (repeat && type !== 'invertedFlight') return;
    const continuesCombo = this.comboStunts > 0 && this.comboIdle < comboTimeout;
    if (!repeat) this.comboMultiplier = continuesCombo ? Math.min(5, this.comboMultiplier + 1) : 1;
    const heavyBonus = aircraftType === 'cargo' && type !== 'precisionLanding' && type !== 'invertedFlight' ? 1.25 : 1;
    const points = Math.round(STUNT_POINTS[type] * this.comboMultiplier * heavyBonus);
    this.comboPoints += points;
    this.comboStunts += 1;
    this.comboIdle = 0;
    this.lastStunt = type;
    this.callbacks.onScore(points);
    this.callbacks.onStunt?.(type);
    this.callbacks.onMessage(`${STUNT_LABELS[type]} +${points}${this.comboMultiplier > 1 ? ` · COMBO x${this.comboMultiplier}` : ''}`);
  }

  private finishCombo(): void {
    const credits = Math.min(8, Math.max(1, Math.floor(this.comboPoints / 450)));
    this.callbacks.onCredits(credits);
    this.callbacks.onMessage('COMBO BANKED');
    this.comboMultiplier = 1;
    this.comboPoints = 0;
    this.comboStunts = 0;
    this.comboIdle = 0;
    this.lastStunt = null;
  }
}
