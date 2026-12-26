export function transportGunMounts(missionId?:string): readonly Readonly<{x:number;y:number;z:number;yaw:number}>[];
export type TransportLockPart = 'body' | 'left' | 'right' | 'core';
export function transportLockParts(missionId?: string): readonly TransportLockPart[];
export type TransportPoint = {
    x: number;
    y: number;
    z: number;
};
export type TransportPose = TransportPoint & {
    missionId?: string;
    scale?: number;
    yaw: number;
    gunYaw?: number;
    gunPitch?: number;
    roll: number;
    velocity: TransportPoint;
};
export const transportTuning: Readonly<{
    scale: number;
    altitudeMultiplier: number;
    health: number;
    journeyRouteMs: number;
    durationMs: number;
    speed: number;
    separation: number;
    warningMs: number;
    burstIntervalMs: number;
    shotSpacingMs: number;
    shotDamage: number;
    yawArc: number;
    pitchArc: number;
}>;
export function transportScaleForMission(missionId?: string): number;
export function transportFootprintForMission(missionId?: string): number;
export const transportRouteLength: number;
export const transportFootprintRadius: number;
export const transportTurnRadius: number;
export const transportCourse: Readonly<{ start: {x:number;z:number}; whiteRock: {x:number;z:number}; end: {x:number;z:number}; exitX:number }>;
export function transportRouteForMission(missionId?: string): typeof transportCourse & Readonly<{length:number}>;
export function transportPose(elapsedMs: number, altitude?: number, durationMs?: number, missionId?: string): TransportPose;
export function transportHatchEntry(from: readonly number[], to: readonly number[],
    hatch: { z: number; bottom: number; width: number; height: number }): number | undefined;
export function transportSpawn(groundHeight?: number): {
    position: TransportPoint;
    heading: number;
    speed: number;
};
export type TransportShotState = {
    id: string;
    position: TransportPoint;
    direction: TransportPoint;
    speed: number;
    traveled: number;
};
export type TransportStateMessage = {
    type: 'transportState';
    attemptId: string;
    pose: TransportPose;
    gunYaw: number;
    gunPitch: number;
    warningUntil: number;
    crossfireGuns?: readonly { yaw: number; pitch: number; warningUntil: number }[];
    activeGun?: number | null;
    hitSequence: number;
    hitPosition?: TransportPoint;
    hitShotId?: string;
    health: number;
    fortress?: { leftHealth: number; rightHealth: number; coreHealth: number; phase?: 'ESCORTS' | 'TURRETS' | 'CORE' | null };
    shots: TransportShotState[];
    serverNow: number;
};
