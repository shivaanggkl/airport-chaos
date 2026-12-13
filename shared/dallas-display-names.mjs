import { cityDisplayNames } from './city-display-names.mjs';

// Stable geography IDs and saved progress stay unchanged; only these labels face players.
export const dallasDisplayNames = Object.freeze({
  dfw: `${cityDisplayNames.dallas.toUpperCase()} INTERNATIONAL`,
  love: 'CENTRAL AIRFIELD',
  addison: 'NORTH AIRFIELD',
  executive: 'SOUTH AIRFIELD',
  airportDistrict: 'AIRPORT DISTRICT',
  reunion: 'SKYLINE TOWER',
  lasColinas: 'CANAL DISTRICT',
  downtown: 'DOWNTOWN',
  eastLake: 'EAST LAKE',
  riverBend: 'RIVER BEND',
  riverBridge: 'RIVER BEND BRIDGE',
  westOverlook: 'WEST OVERLOOK',
  westDistrict: 'WEST DISTRICT',
  northwestDistrict: 'NORTHWEST DISTRICT',
});
