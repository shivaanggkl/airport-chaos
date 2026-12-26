// Pure flight paths. Neither seeding nor network access belongs here.
import { cityAirports } from '../shared/city-airports.mjs';
import { journeyDallas01 } from '../shared/journey-mission.mjs';
import { dallasElevationAt } from '../server/dist/dallas-elevation.js';

export const airport = cityAirports.dallas.find(a => a.id === 'dfw');
export const ground = dallasElevationAt(airport.x, airport.z);
export const course = journeyDallas01.gates.map(g => ({ x: g.x, y: dallasElevationAt(g.x, g.z) + g.altitude, z: g.z }));
export const mission = '/api/journey/dallas/mission-01';

// Move toward a waypoint within the current aircraft's normal speed and turn
// limits. The server checks each swept crossing and owns all results.
export function advance(pose, goal, step) {
  const p = pose.position;
  const dx = goal.x - p.x, dy = goal.y - p.y, dz = goal.z - p.z;
  const distance = Math.hypot(dx, dy, dz);
  if (!distance) return true;
  const fraction = Math.min(1, step / distance);
  const turn = Math.atan2(-dx, -dz) - pose.heading;
  pose.heading += Math.max(-.08, Math.min(.08, Math.atan2(Math.sin(turn), Math.cos(turn))));
  p.x += dx * fraction;
  p.y += dy * fraction;
  p.z += dz * fraction;
  return fraction === 1;
}

export function runway(spawn) {
  return { position: { x: airport.x, y: ground, z: airport.z + airport.runwayLength * .32 + spawn.z - 45 }, heading: airport.heading };
}
