// The store and ordinary pilots use these values. NPC upgrades are independent.
export const aircraftMaxHealth = Object.freeze({
  trainer: 100,
  privateJet: 150,
  cargo: 200,
  fighter: 200,
});

const npcMaxHealth = Object.freeze({ trainer: 100, privateJet: 100, cargo: 200, fighter: 200 });

export function maxHealthForAircraft(aircraftType, context) {
  if (context?.competitiveFlight) return 100;
  const hulls = context?.isBot ? npcMaxHealth : aircraftMaxHealth;
  return hulls[aircraftType] ?? hulls.trainer;
}
