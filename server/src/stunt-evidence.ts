import { FlightStunts, scaledDallasStuntZones, type MotionFrame } from '../../shared/stunt-rules.mjs';
import { projectileImpactFraction } from '../../shared/projectile-collision.mjs';
import { remoteAircraftCollisionRadius, remoteAircraftNearMissRadius } from '../../shared/remote-aircraft-visual-rules.mjs';
import type { AircraftType } from '../../shared/aircraft-flight-envelope.mjs';

const windowMs = 1_500;

// Socket hints can precede or follow the accepted flight sample. Neither
// half alone scores, and a successful match consumes both halves.
export class StuntEvidence {
  private requested = -Infinity;
  private observed = -Infinity;
  private sampleTime = -Infinity;
  private readonly detector = new FlightStunts(scaledDallasStuntZones, () => { this.observed = this.sampleTime; });

  request(now: number): boolean {
    this.requested = now;
    return this.consume(now);
  }

  update(now: number, frame: MotionFrame): boolean {
    if (!Number.isFinite(now) || now <= this.sampleTime) return false;
    const elapsed = now - this.sampleTime;
    if (elapsed > windowMs) this.detector.reset({ keepTurnLock: true });
    this.sampleTime = now;
    this.detector.update(frame, elapsed / 1000);
    return this.consume(now);
  }

  interruptTurn(): void {
    this.detector.interruptTurn();
  }

  interruptMotion(): void {
    this.requested = this.observed = this.sampleTime = -Infinity;
    this.detector.reset({ keepTurnLock: true });
  }

  preciseTouchdown(now: number): boolean {
    this.observed = now;
    return this.consume(now);
  }

  private consume(now: number): boolean {
    if (now - Math.min(this.observed, this.requested) > windowMs) return false;
    this.observed = this.requested = -Infinity;
    return true;
  }
}

type Point = { x: number; y: number; z: number };

// Look for an actual entry into the near-miss band, excluding a collision
// or staying next to the same aircraft. Use the existing relative-motion sweep.
export function nearMissCrossing(from: Point, to: Point, peer: Point, velocity: Point, delta: number, type: AircraftType): boolean {
  const distance = Math.hypot(peer.x - to.x, peer.y - to.y, peer.z - to.z);
  const entry = projectileImpactFraction(from, to, peer, velocity, delta, remoteAircraftNearMissRadius(type, distance));
  return entry !== null && entry > 0 &&
    projectileImpactFraction(from, to, peer, velocity, delta, remoteAircraftCollisionRadius(type, distance)) === null;
}
