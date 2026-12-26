import * as THREE from 'three';
import dallasElevationJson from './data/dallas-elevation.json';

type CompactElevationData = {
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  width: number;
  height: number;
  baseElevation: number;
  scale: number;
  elevations: string;
};
export const dallasElevation = dallasElevationJson as CompactElevationData;
const elevationBytes = Uint8Array.from(atob(dallasElevation.elevations), (character) => character.charCodeAt(0));
const elevationSamples = new Uint16Array(elevationBytes.buffer, elevationBytes.byteOffset, elevationBytes.byteLength / 2);
export const airportSafetyWidth: Record<string, number> = { dfw: 1500, love: 700, addison: 600, executive: 560 };


export type TerrainAirport = { id: string; x: number; z: number; heading: number; runwayLength: number };
export type DallasTerrainEnvironment = { airports: ReadonlyArray<TerrainAirport>; arena: { x: number; z: number; radiusX: number; radiusZ: number } };

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = THREE.MathUtils.clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function rawHeight(x: number, z: number): number {
  const normalizedX = THREE.MathUtils.clamp((x - dallasElevation.bounds.minX) / (dallasElevation.bounds.maxX - dallasElevation.bounds.minX), 0, 1) * (dallasElevation.width - 1);
  const normalizedZ = THREE.MathUtils.clamp((z - dallasElevation.bounds.minZ) / (dallasElevation.bounds.maxZ - dallasElevation.bounds.minZ), 0, 1) * (dallasElevation.height - 1);
  const x0 = Math.floor(normalizedX);
  const z0 = Math.floor(normalizedZ);
  const x1 = Math.min(dallasElevation.width - 1, x0 + 1);
  const z1 = Math.min(dallasElevation.height - 1, z0 + 1);
  const blendX = normalizedX - x0;
  const blendZ = normalizedZ - z0;
  const sample = (sampleX: number, sampleZ: number): number => dallasElevation.baseElevation + elevationSamples[sampleZ * dallasElevation.width + sampleX] * dallasElevation.scale;
  return THREE.MathUtils.lerp(
    THREE.MathUtils.lerp(sample(x0, z0), sample(x1, z0), blendX),
    THREE.MathUtils.lerp(sample(x0, z1), sample(x1, z1), blendX),
    blendZ,
  );
}

export function createDallasTerrain(airports: ReadonlyArray<TerrainAirport>): (x: number, z: number) => number {
  const runways = airports.map(airport => ({
    x: airport.x, z: airport.z, c: Math.cos(airport.heading), s: Math.sin(airport.heading),
    safety: airportSafetyWidth[airport.id], halfLength: airport.runwayLength / 2,
    elevation: rawHeight(airport.x, airport.z),
  }));
  const influences = new Float64Array(runways.length);

  function getTerrainHeight(x: number, z: number): number {
    const raw = rawHeight(x, z);
    let flatten = 0;
    for (let i = 0; i < runways.length; i++) {
      const airport = runways[i];
      const dx = x - airport.x, dz = z - airport.z;
      const beyondX = Math.abs(dx * airport.c - dz * airport.s) - airport.safety;
      const beyondZ = Math.abs(dx * airport.s + dz * airport.c) - airport.halfLength - 300;
      const influence = beyondX >= 500 || beyondZ >= 500 ? 0
        : 1 - smoothstep(0, 500, Math.hypot(Math.max(0, beyondX), Math.max(0, beyondZ)));
      influences[i] = influence;
      flatten = Math.max(flatten, influence);
    }
    if (flatten === 0) return raw;
    // Preserve the original last matching runway on ties.
    for (let i = runways.length - 1; i >= 0; i--) {
      if (influences[i] > flatten - 0.0001) return raw * (1 - flatten) + runways[i].elevation * flatten;
    }
    return raw;
  }

  return getTerrainHeight;
}

export function createDallasExclusion({ airports, arena }: DallasTerrainEnvironment) {
  return (x: number, z: number, padding: number): boolean => airports.some((airport) => Math.abs(x - airport.x) < airportSafetyWidth[airport.id] + padding && Math.abs(z - airport.z) < airport.runwayLength / 2 + 500 + padding)
    || (Math.abs(x - arena.x) < arena.radiusX + 35 + padding && Math.abs(z - arena.z) < arena.radiusZ + 35 + padding);
}
