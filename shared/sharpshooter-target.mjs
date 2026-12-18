import { dallasDisplayNames as place } from './dallas-display-names.mjs';
import { cityDisplayNames } from './city-display-names.mjs';
import { scaleDallasPoint } from './dallas-world-scale.mjs';
// Relative to the server-accepted launch position and heading; already world units.
export const sharpshooterPlacements = Object.freeze([
  Object.freeze({ angleDegrees: 0, distance: 4200, altitude: 0 }),
  Object.freeze({ angleDegrees: 35, distance: 8000, altitude: 650 }),
  Object.freeze({ angleDegrees: -40, distance: 10500, altitude: 1300 }),
  Object.freeze({ angleDegrees: 65, distance: 12500, altitude: 400 }),
  Object.freeze({ angleDegrees: -65, distance: 14500, altitude: 1800 }),
  Object.freeze({ angleDegrees: 0, distance: 18000, altitude: 2400 }),
]);

// Mission 2 anchors follow the Dallas district positions in the mission map.
// Four east/west sweeps, then two stationary targets south of Downtown.
export const movingTargetPlacements = Object.freeze([
  {label:place.lasColinas,x:-13500,z:-9350,moving:true},
  {label:`SOUTH OF ${place.addison}`,x:-2500,z:-16100,moving:true},
  {label:place.eastLake,x:6000,z:-6500,moving:true},
  {label:place.westDistrict,x:-12000,z:-3800,moving:true},
  {label:`${place.executive} APPROACH`,x:-5600,z:6800,moving:false},
  {label:`SOUTHEAST ${cityDisplayNames.dallas.toUpperCase()}`,x:6500,z:6800,moving:false},
].map(point => Object.freeze(scaleDallasPoint(point))));

// Mission 3 follows the reference's clockwise Dallas route. Targets 4 and 7 stay fixed.
export const doubleTroublePlacements = Object.freeze([
  {label:`NORTH ${place.lasColinas}`,x:-13500,z:-11000,altitude:1050,moving:true},
  {label:`SOUTH OF ${place.addison}`,x:-2500,z:-16100,altitude:1550,moving:true},
  {label:place.eastLake,x:6000,z:-8500,altitude:2050,moving:true},
  {label:`EAST ${cityDisplayNames.dallas.toUpperCase()}`,x:4800,z:-2500,altitude:1250,moving:false},
  {label:`SOUTHEAST ${cityDisplayNames.dallas.toUpperCase()}`,x:6500,z:6000,altitude:1850,moving:true},
  {label:`EAST OF ${place.executive}`,x:-1000,z:10000,altitude:1100,moving:true},
  {label:place.riverBend,x:-10000,z:4000,altitude:2250,moving:false},
  {label:place.westDistrict,x:-16000,z:-2500,altitude:1450,moving:true},
].map(point => Object.freeze(scaleDallasPoint(point))));

// Mission 4: clockwise route from Irving; targets 3 and 8 stay fixed.
// Altitudes are world-space heights; target creation also enforces scenery clearance.
export const precisionFirePlacements = Object.freeze([
  {label:place.northwestDistrict,x:-16000,z:-6500,altitude:950,moving:true},
  {label:place.lasColinas,x:-10500,z:-13000,altitude:1550,moving:true},
  {label:place.addison,x:-1500,z:-18000,altitude:2200,moving:false},
  {label:'NORTHEAST DISTRICT',x:6500,z:-14000,altitude:1250,moving:true},
  {label:place.eastLake,x:8500,z:-6500,altitude:1850,moving:true},
  {label:'EAST DISTRICT APPROACH',x:8500,z:4000,altitude:1050,moving:true},
  {label:`SOUTHEAST ${cityDisplayNames.dallas.toUpperCase()}`,x:2000,z:9500,altitude:2450,moving:true},
  {label:`EAST OF ${place.executive}`,x:-6500,z:10500,altitude:1400,moving:false},
  {label:place.riverBend,x:-12500,z:4000,altitude:2000,moving:true},
  {label:place.westDistrict,x:-9000,z:-4500,altitude:1150,moving:true},
].map(point => Object.freeze(scaleDallasPoint(point))));

// Mission 5: twelve moving targets at the reference's Dallas-area locations.
export const targetMasterPlacements = Object.freeze([
  {label:place.northwestDistrict,x:-19000,z:-21000,altitude:1000,moving:true},
  {label:place.addison,x:0,z:-18000,altitude:1750,moving:true},
  {label:'NORTHEAST EDGE',x:12000,z:-24000,altitude:2500,moving:true},
  {label:place.eastLake,x:8500,z:-6500,altitude:1350,moving:true},
  {label:place.lasColinas,x:-13500,z:-10000,altitude:2100,moving:true},
  {label:`EAST OF ${place.love}`,x:0,z:-7000,altitude:1150,moving:true},
  {label:'EAST OF DOWNTOWN',x:4500,z:0,altitude:2850,moving:true},
  {label:`EAST ${cityDisplayNames.dallas.toUpperCase()}`,x:15000,z:2000,altitude:1550,moving:true},
  {label:place.westDistrict,x:-18000,z:2000,altitude:2300,moving:true},
  {label:`SOUTH OF ${place.executive}`,x:-6500,z:13000,altitude:1250,moving:true},
  {label:'EAST DISTRICT',x:6500,z:8500,altitude:1950,moving:true},
  {label:'SOUTHEAST DISTRICT',x:14500,z:15000,altitude:2650,moving:true},
].map(point => Object.freeze(scaleDallasPoint(point))));

// A target's anchor never changes after activation. Motion uses mission elapsed
// time, so pausing/reconnecting preserves the same phase without frame packets.
export function sharpshooterTargetPose(target, elapsedMs, out) {
  const amplitude = target.motionAmplitude ?? (target.stage === 2 ? 150 : 0);
  const phase = Math.max(0, elapsedMs - target.activatedAt) * Math.PI * 2 / (target.motionPeriodMs ?? 8000);
  const offset = Math.sin(phase) * amplitude;
  out.x = target.x + Math.cos(target.heading) * offset;
  out.y = target.y;
  out.z = target.z - Math.sin(target.heading) * offset;
  return out;
}
