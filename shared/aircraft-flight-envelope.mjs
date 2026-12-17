// Shared flight-envelope values used by both the player handling configuration
// and server-owned bot steering.  Keep this deliberately limited to physical
// controls so presentation, camera, and progression remain client concerns.
// Keep the original envelopes for bots and the introductory training flight.
// These are deliberately arcade speeds; ground handling remains independent
// and the stronger airbrakes bring each aircraft back into its landing window.
export const KNOTS_PER_METER_PER_SECOND = 3600 / 1852;
export const MPH_PER_METER_PER_SECOND = KNOTS_PER_METER_PER_SECOND * 1.150779448;
// World geometry is in meters; use a consistent five flight-units per meter.
// HUD knots remain physical. Targets are recorded explicitly for balancing.
export const FLIGHT_UNITS_PER_METER = 5;
// Match the gameplay HUD's mph conversion so each normal cap displays exactly as tuned.
const speedEnvelope = (normalMaxMph, boostRatio) => {
  const maxSpeed = normalMaxMph / MPH_PER_METER_PER_SECOND;
  return { topSpeed: maxSpeed * FLIGHT_UNITS_PER_METER, maxSpeed, boostMaxSpeed: boostRatio };
};
export const aircraftFlightEnvelope = Object.freeze({
  trainer: Object.freeze({ ...speedEnvelope(6075, 1.28), groundMaxSpeed: 110, acceleration: 185, drag: 15, groundAcceleration: 22, groundDrag: 12, stallSpeed: 15, takeoffSpeed: 55, minimumTakeoffRoll: 220, pitchRate: 1, maxClimbPitch: 15 * Math.PI / 180, maxDivePitch: 15 * Math.PI / 180, rollRate: 1.05, rollInputResponse: 4.5, yawRate: 1.3, groundSteering: 1.3, inertia: 0.88, bankTurn: 0.95, alignmentRate: 1.12, boostThrust: 3.1, boostDrain: 24, boostRegen: 13, overspeedDecaySeconds: 6, airbrakeDrag: 17, airbrakeResponse: 6, safeLandingSpeed: 72, safeDescentRate: 11, landingTilt: 0.7 }),
  privateJet: Object.freeze({ ...speedEnvelope(9112.5, 1.3), groundMaxSpeed: 140, acceleration: 345, drag: 7, groundAcceleration: 18, groundDrag: 6.2, stallSpeed: 25.5, takeoffSpeed: 70, minimumTakeoffRoll: 390, pitchRate: 0.7, maxClimbPitch: 15 * Math.PI / 180, maxDivePitch: 15 * Math.PI / 180, rollRate: 1.8, rollInputResponse: 5.2, yawRate: 0.86, groundSteering: 0.92, inertia: 1.45, bankTurn: 0.74, alignmentRate: 1.08, boostThrust: 3.25, boostDrain: 22, boostRegen: 11, overspeedDecaySeconds: 8, airbrakeDrag: 68, airbrakeResponse: 5, safeLandingSpeed: 100, safeDescentRate: 11, landingTilt: 0.56 }),
  cargo: Object.freeze({ ...speedEnvelope(7087.5, 1.25), groundMaxSpeed: 136, acceleration: 270, drag: 6.2, groundAcceleration: 14, groundDrag: 4.6, stallSpeed: 29, takeoffSpeed: 68, minimumTakeoffRoll: 480, pitchRate: 0.56, maxClimbPitch: 12 * Math.PI / 180, maxDivePitch: 12 * Math.PI / 180, rollRate: 1.15, rollInputResponse: 2.5, yawRate: 0.95, groundSteering: 0.82, inertia: 1.9, bankTurn: 0.7, alignmentRate: 0.88, boostThrust: 3.35, boostDrain: 20, boostRegen: 10, overspeedDecaySeconds: 7, airbrakeDrag: 75, airbrakeResponse: 2.5, safeLandingSpeed: 95, safeDescentRate: 12, landingTilt: 0.62 }),
  fighter: Object.freeze({ ...speedEnvelope(10125, 1.35), groundMaxSpeed: 176, acceleration: 340, drag: 23, groundAcceleration: 40, groundDrag: 8.5, stallSpeed: 34, takeoffSpeed: 88, minimumTakeoffRoll: 300, pitchRate: 1.3, maxClimbPitch: 18 * Math.PI / 180, maxDivePitch: 18 * Math.PI / 180, rollRate: 3.1, rollInputResponse: 7, yawRate: 1.5, groundSteering: 1.04, inertia: 0.62, bankTurn: 1.62, alignmentRate: 1.65, boostThrust: 3.6, boostDrain: 32, boostRegen: 15, overspeedDecaySeconds: 9, airbrakeDrag: 34, airbrakeResponse: 7, safeLandingSpeed: 120, safeDescentRate: 9.5, landingTilt: 0.44 }),
});

// Player-only overrides never change enemy steering, scripted encounters or
// tutorial handling. Responses are speed-controller gains in inverse seconds.
export const playerFlightEnvelope = Object.freeze({
  trainer: Object.freeze({
    ...aircraftFlightEnvelope.trainer, boostResponse: 0.85, cruiseResponse: 0.60,
  }),
  privateJet: Object.freeze({
    ...aircraftFlightEnvelope.privateJet, ...speedEnvelope(8100, 1.25),
    acceleration: 400, yawRate: 1.10, bankTurn: 0.95,
    normalResponse: 0.135, boostResponse: 0.85, cruiseResponse: 0.75,
  }),
  cargo: aircraftFlightEnvelope.cargo,
  fighter: Object.freeze({
    ...aircraftFlightEnvelope.fighter, ...speedEnvelope(11745, 13668.75 / 11745),
    boostDrain: 25, normalResponse: 0.20, boostResponse: 1.20, cruiseResponse: 0.90,
  }),
});
