// The mission Speed Course uses the same tiny route coordinates in browser
// visuals and server gate validation. No city rendering data is duplicated.
import { DALLAS_WORLD_SCALE, scaleDallasPoint } from './dallas-world-scale.mjs';
import { COORDINATED_BANK_CAP } from './flight-control-rules.mjs';
const scaleGates = gates => Object.freeze(gates.map(gate => ({ ...scaleDallasPoint(gate), altitude: gate.altitude * DALLAS_WORLD_SCALE,
  radius: gate.radius * DALLAS_WORLD_SCALE,
  ...(gate.maxAltitude === undefined ? {} : { maxAltitude: gate.maxAltitude * DALLAS_WORLD_SCALE }) })));
export const dfwSpeedGates = scaleGates([
  { x: -20_400, z: -10_100, altitude: 380, radius: 82 },
  { x: -16_600, z: -8_900, altitude: 510, radius: 82 },
  { x: -12_900, z: -7_400, altitude: 540, radius: 82 },
  { x: -9_400, z: -5_800, altitude: 500, radius: 82 },
]);
export const whiteRockLowGates = scaleGates([
  { x: 2_900, z: -7_100, altitude: 145, radius: 68, maxAltitude: 290 },
  { x: 4_550, z: -8_080, altitude: 135, radius: 64, maxAltitude: 275 },
  { x: 6_450, z: -9_050, altitude: 150, radius: 64, maxAltitude: 290 },
  { x: 7_950, z: -8_000, altitude: 165, radius: 68, maxAltitude: 310 },
]);
export const downtownPrecisionGates = scaleGates([
  { x: -2_400, z: -1_700, altitude: 390, radius: 42 },
  { x: -980, z: -720, altitude: 470, radius: 38 },
  { x: 640, z: -1_160, altitude: 420, radius: 38 },
  { x: 1_100, z: 480, altitude: 500, radius: 42 },
]);
export const lasColinasFlybyGates = scaleGates([
  { x: -15_400, z: -10_200, altitude: 330, radius: 70 },
  { x: -13_700, z: -9_400, altitude: 360, radius: 68 },
  { x: -12_100, z: -8_500, altitude: 340, radius: 70 },
]);
// Existing Addison departure-climb course, shared by Free Flight rendering and Journey validation.
export const addisonClimbGates = scaleGates([
  { x: -3_880, z: -19_550, altitude: 310, radius: 76 },
  { x: -3_780, z: -18_000, altitude: 680, radius: 72 },
  { x: -3_580, z: -16_500, altitude: 1_080, radius: 70 },
  { x: -3_440, z: -15_000, altitude: 1_460, radius: 72 },
]);
// Keep the original id for completed routes and first-clear wallet receipts.
export const bankRunId = 'trinity-inverted';
export const riverBendBankGates = scaleGates([
  { x: -4_100, z: 2_300, altitude: 460, radius: 56, bank: true },
  { x: -2_250, z: 1_050, altitude: 510, radius: 52, bank: true },
  { x: -420, z: 1_600, altitude: 470, radius: 56, bank: true },
]);

// First contact with the existing spherical gate. Sample signed roll at that
// fraction of the flight segment, even when both endpoints lie outside it.
// undefined = no entry, false = crossed without enough bank.
export function bankGateCrossing(gate, centerY, from, to, fromRoll, toRoll) {
  const x = from.x - gate.x, y = from.y - centerY, z = from.z - gate.z;
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  const outside = x * x + y * y + z * z - gate.radius * gate.radius;
  const toward = -(x * dx + y * dy + z * dz);
  if (outside <= 0 || toward <= 0) return;
  const discriminant = toward * toward - (dx * dx + dy * dy + dz * dz) * outside;
  if (discriminant < 0) return;
  const entry = outside / (toward + Math.sqrt(discriminant));
  if (!(entry >= 0 && entry <= 1)) return;
  if (Math.abs(fromRoll) > COORDINATED_BANK_CAP || Math.abs(toRoll) > COORDINATED_BANK_CAP) return false;
  return Math.abs(fromRoll + (toRoll - fromRoll) * entry) >= 35 * Math.PI / 180;
}
export const trinityDiveGates = scaleGates([
  { x: -5_000, z: 2_900, altitude: 1_050, radius: 78, minDescentRate: -3 },
  { x: -4_100, z: 2_300, altitude: 690, radius: 72, minDescentRate: -3 },
  { x: -2_380, z: 720, altitude: 360, radius: 76, minDescentRate: -2 },
]);
export const downtownCorkscrewGates = scaleGates([
  { x: -1_850, z: -1_500, altitude: 430, radius: 52 },
  { x: -420, z: -1_900, altitude: 620, radius: 48 },
  { x: 740, z: -650, altitude: 790, radius: 46 },
  { x: -310, z: 810, altitude: 960, radius: 48 },
  { x: -1_700, z: 140, altitude: 1_110, radius: 52 },
]);
export const cityChallenges = {
  dallas: [
    ['dfw-speed', dfwSpeedGates, 62, 180], ['downtown-precision', downtownPrecisionGates, 72, 280],
    [bankRunId, riverBendBankGates, 54, 340], ['white-rock-low', whiteRockLowGates, 64, 240],
    ['trinity-dive', trinityDiveGates, 58, 310], ['addison-climb', addisonClimbGates, 66, 280],
    ['downtown-corkscrew', downtownCorkscrewGates, 70, 360], ['las-colinas-flyby', lasColinasFlybyGates, 64, 230],
  ].map(([id, gates, timeLimit, reward]) => ({ id, gates, gateCount: gates.length, timeLimit: timeLimit * DALLAS_WORLD_SCALE, reward })),
  milwaukee: [],
};
export function challengeForCity(cityId, challengeId) { return cityChallenges[cityId]?.find((challenge) => challenge.id === challengeId); }
