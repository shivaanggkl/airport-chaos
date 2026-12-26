export const DESTRUCTION_EFFECT_DURATION_SECONDS = 0.9;
export const DESTRUCTION_FRAGMENT_COUNT = 6;
export const MAX_DESTRUCTION_EFFECTS = 6;
// Highest painted runway surface is 0.2495 above terrain (Milwaukee).
// Leave a small gap so tires do not intersect either city's runway markings.
export const runwayVisualSurfaceOffset = 0.26;

export const aircraftVisualConfig = Object.freeze({
  trainer: Object.freeze({
    // Normalized SKYRIFT SCOUT aft-fuselage center and authored prop-wash length.
    effectAnchors: Object.freeze([
      Object.freeze({ x: 0, y: -0.35, z: 3.25, radius: 0.575, boostLength: 3.2 }),
    ]),
    groundContacts: Object.freeze([
      Object.freeze({ x: -0.96, y: -1.21, z: 0.70 }),
      Object.freeze({ x: 0.96, y: -1.21, z: 0.70 }),
      Object.freeze({ x: 0, y: -1.21, z: -2.19 }),
    ]),
  }),
  privateJet: Object.freeze({
    effectAnchors: Object.freeze([
      Object.freeze({ x: -2.026, y: -1.536, z: -0.132, radius: 0.47 }),
      Object.freeze({ x: 2.026, y: -1.536, z: -0.132, radius: 0.47 }),
      Object.freeze({ x: -3.468, y: -1.389, z: 0.635, radius: 0.47 }),
      Object.freeze({ x: 3.468, y: -1.389, z: 0.635, radius: 0.47 }),
    ]),
    groundContacts: Object.freeze([
      Object.freeze({ x: -0.936, y: -1.923, z: 0.700 }),
      Object.freeze({ x: 0.936, y: -1.923, z: 0.700 }),
      Object.freeze({ x: 0, y: -1.926, z: -4.576 }),
    ]),
  }),
  cargo: Object.freeze({
    effectAnchors: Object.freeze([
      Object.freeze({ x: -3.85, y: 0.17, z: 0.88, radius: 0.24 }),
      Object.freeze({ x: -2.05, y: 0.17, z: 0.44, radius: 0.27 }),
      Object.freeze({ x: 2.05, y: 0.17, z: 0.44, radius: 0.27 }),
      Object.freeze({ x: 3.85, y: 0.17, z: 0.88, radius: 0.24 }),
    ]),
    groundContacts: Object.freeze([
      Object.freeze({ x: -0.92, y: -1.224, z: 1.38 }),
      Object.freeze({ x: 0.92, y: -1.224, z: 1.38 }),
      Object.freeze({ x: 0, y: -1.224, z: -2.67 }),
    ]),
  }),
  fighter: Object.freeze({
    // Primitive fallback only; the loaded REDSPEAR uses ExhaustSocket_Main.
    effectAnchors: Object.freeze([
      Object.freeze({ x: 0, y: -0.333, z: 4.259, radius: 0.38 }),
    ]),
    groundContacts: Object.freeze([
      Object.freeze({ x: -0.795, y: -1.471, z: 1.142 }),
      Object.freeze({ x: 0.795, y: -1.471, z: 1.142 }),
      Object.freeze({ x: 0, y: -1.471, z: -2.086 }),
    ]),
  }),
});

// Returns the smallest local +Y airframe offset that keeps every configured
// wheel/contact at or above the ground while the network/physics root rotates.
export function groundContactVisualOffset(contacts, quaternion, rootClearance) {
  const { x, y, z, w } = quaternion;
  const worldYFromX = 2 * (x * y + z * w);
  const worldYFromY = 1 - 2 * (x * x + z * z);
  const worldYFromZ = 2 * (y * z - x * w);
  if (worldYFromY <= 0.1) return 0;

  let lowestWorldY = Number.POSITIVE_INFINITY;
  for (const contact of contacts) {
    lowestWorldY = Math.min(lowestWorldY,
      worldYFromX * contact.x + worldYFromY * contact.y + worldYFromZ * contact.z);
  }
  return Math.max(0, (-rootClearance - lowestWorldY) / worldYFromY);
}

// Release the runway wheel offset gradually after liftoff. Never go below the
// clearance required by the contacts, so the model cannot sink into the ground.
export function smoothAirborneGroundContactOffset(currentOffset, requiredOffset, delta) {
  return requiredOffset + Math.max(0, currentOffset - requiredOffset) * Math.exp(-3 * Math.max(0, delta));
}
