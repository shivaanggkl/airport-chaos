import { bluejayCrimsonRedGoldId, bluejayRoyalBlueGoldId, bluejayRoyalSkyId } from './cosmetics.mjs';
import { COMBAT_RANGE } from './protocol.mjs';
import { cityDisplayNames } from './city-display-names.mjs';
import { dallasDisplayNames as airportName } from './dallas-display-names.mjs';
import { sharpshooterPlacements, doubleTroublePlacements, precisionFirePlacements, targetMasterPlacements } from './sharpshooter-target.mjs';
import { territoriesForCity } from './city-territories.mjs';
import { transportTuning, transportLockParts } from './giant-incoming.mjs';
import { remoteAircraftScale } from './remote-aircraft-visual-rules.mjs';
import { addisonClimbGates } from './city-challenges.mjs';
import { cityAirports } from './city-airports.mjs';
import { DALLAS_WORLD_SCALE, scaleDallasPoint } from './dallas-world-scale.mjs';

export const journeyPauseLimitMs = 120_000;

const baseJourneyDallas01 = Object.freeze({
  id: 'journey-dallas-01',
  cityId: 'dallas',
  name: 'ROOKIE RUSH',
  courseRevision: 4,
  objective: 'Fly through 10 Golden Gates before time runs out.',
  chapter: 'GOLDEN GATES',
  timeLimitMs: 60_000, // 3:00 after the single Dallas world-scale conversion.
  firstClearCredits: 250,
  airborneSpawn: Object.freeze({ x: -23_774.425306686753, z: -24_500, altitude: 840, heading: -2.3160829596050476, speed: 650 }),
  // The extended straight approach stays within Dallas and faces gate one.
  // The unchanged gate course ends beside the Trinity.
  gates: Object.freeze([
    // Give the player a 78 km opening approach at the current aircraft speeds.
    { x: -4668, z: -6868, altitude: 840, radius: 340 },
    { x: -3340, z: -5760, altitude: 845, radius: 335 },
    { x: -1580, z: -4165, altitude: 850, radius: 330 },
    { x: 290, z: -2515, altitude: 860, radius: 325 },
    { x: 2200, z: -900, altitude: 870, radius: 320 },
    { x: 2400, z: 1300, altitude: 870, radius: 315 },
    { x: 1000, z: 3300, altitude: 860, radius: 310 },
    { x: -1300, z: 4000, altitude: 850, radius: 305 },
    { x: -3500, z: 3500, altitude: 845, radius: 300 },
    { x: -5100, z: 1800, altitude: 840, radius: 350 },
  ]),
});

// Match M1's player-controlled opening distance, before the single Dallas scale conversion.
const rookieRushOpeningDistance = Math.hypot(
  baseJourneyDallas01.gates[0].x - baseJourneyDallas01.airborneSpawn.x,
  baseJourneyDallas01.gates[0].z - baseJourneyDallas01.airborneSpawn.z,
);

const baseJourneyDallas02 = Object.freeze({
  id: 'journey-dallas-02', cityId: 'dallas', name: 'LAKE RACER',
  objective: 'Fly through 10 Golden Gates before time runs out.',
  courseRevision: 2,
  chapter: 'GOLDEN GATES', firstClearCredits: 350, timeLimitMs: 60_000, // 3:00 after Dallas scaling.
  airborneSpawn: Object.freeze({ x: 1629 - rookieRushOpeningDistance, z: -15_441, altitude: 770, heading: -Math.PI / 2, speed: 650 }),
  // Two broad opposing bends pass along White Rock Lake's western approach.
  gates: Object.freeze([
    { x: 1629, z: -15441, altitude: 770, radius: 320 },
    { x: 4162, z: -15441, altitude: 780, radius: 315 },
    { x: 6238, z: -13988, altitude: 795, radius: 310 },
    { x: 7104, z: -11607, altitude: 810, radius: 305 },
    { x: 6238, z: -9227, altitude: 825, radius: 300 },
    { x: 4162, z: -7773, altitude: 840, radius: 295 },
    { x: 3296, z: -5393, altitude: 850, radius: 290 },
    { x: 4162, z: -3012, altitude: 845, radius: 285 },
    { x: 6238, z: -1559, altitude: 825, radius: 285 },
    { x: 8771, z: -1559, altitude: 800, radius: 330 },
  ]),
});

// Match M1/M2 opening distance while staying inside the Dallas boundary.
const ascentApproachZ = 1 * Math.sqrt(rookieRushOpeningDistance ** 2 - 20300 ** 2);

const baseJourneyDallas03 = Object.freeze({
  id: 'journey-dallas-03', cityId: 'dallas', name: 'GOLDEN ASCENT',
  objective: 'Fly through 10 Golden Gates before time runs out.',
  courseRevision: 2,
  chapter: 'GOLDEN GATES', timeLimitMs: 60_000, firstClearCredits: 450, // 3:00 after Dallas scaling.
  airborneSpawn: Object.freeze({ x: -24500, z: -20000 + ascentApproachZ, altitude: 700, heading: Math.atan2(-20300, ascentApproachZ), speed: 650 }),
  // Broad North Dallas arc: gates 1–5 climb, then gates 6–10 descend.
  gates: Object.freeze([
    { x: -4200, z: -20000, altitude: 700, radius: 310 },
    { x: -1467, z: -20000, altitude: 800, radius: 300 },
    { x: 1225, z: -19525, altitude: 900, radius: 290 },
    { x: 3702, z: -18370, altitude: 1000, radius: 285 },
    { x: 5459, z: -16276, altitude: 1100, radius: 280 },
    { x: 5934, z: -13585, altitude: 1020, radius: 275 },
    { x: 4999, z: -11016, altitude: 940, radius: 270 },
    { x: 2905, z: -9259, altitude: 860, radius: 265 },
    { x: 213, z: -8784, altitude: 780, radius: 260 },
    { x: -2355, z: -9719, altitude: 700, radius: 330 },
  ]),
});

// Match M1/M2 opening distance while staying inside the Dallas boundary.
const slalomApproachZ = -1 * Math.sqrt(rookieRushOpeningDistance ** 2 - 12200 ** 2);

const baseJourneyDallas04 = Object.freeze({
  id: 'journey-dallas-04', cityId: 'dallas', name: 'DOWNTOWN SLALOM',
  objective: 'Fly through 10 Golden Gates before time runs out.',
  courseRevision: 2,
  chapter: 'GOLDEN GATES', firstClearCredits: 500, timeLimitMs: 60_000, // 3:00 after Dallas scaling.
  airborneSpawn: Object.freeze({ x: -24500, z: 1000 + slalomApproachZ, altitude: 850, heading: Math.atan2(-12200, slalomApproachZ), speed: 650 }),
  // Alternating 30-degree turns cross the western approach, Trinity and Downtown.
  gates: Object.freeze([
    { x: -12300, z: 1000, altitude: 850, radius: 325 },
    { x: -9563, z: 1733, altitude: 865, radius: 310 },
    { x: -6826, z: 1000, altitude: 900, radius: 300 },
    { x: -4090, z: 1733, altitude: 935, radius: 290 },
    { x: -1353, z: 1000, altitude: 960, radius: 280 },
    { x: 1384, z: 1733, altitude: 945, radius: 275 },
    { x: 4121, z: 1000, altitude: 910, radius: 270 },
    { x: 6858, z: 1733, altitude: 880, radius: 265 },
    { x: 9594, z: 1000, altitude: 860, radius: 260 },
    { x: 12331, z: 1733, altitude: 850, radius: 340 },
  ]),
});

// Match M1/M2 opening distance while staying inside the Dallas boundary.
const needleApproachZ = 1 * Math.sqrt(rookieRushOpeningDistance ** 2 - 10000 ** 2);

const baseJourneyDallas05 = Object.freeze({
  id: 'journey-dallas-05', cityId: 'dallas', name: 'NEEDLE RUSH',
  objective: 'Fly through 10 Golden Gates before time runs out.',
  courseRevision: 2,
  chapter: 'GOLDEN GATES', timeLimitMs: 60_000, firstClearCredits: 600, // 3:00 after Dallas scaling.
  airborneSpawn: Object.freeze({ x: -24500, z: -11500 + needleApproachZ, altitude: 730, heading: Math.atan2(-10000, needleApproachZ), speed: 650 }),
  // Las Colinas to Trinity: gradual bends keep the shrinking openings easy to line up.
  gates: Object.freeze([
    { x: -14500, z: -11500, altitude: 730, radius: 300 },
    { x: -11513, z: -11973, altitude: 755, radius: 290 },
    { x: -8764, z: -10691, altitude: 780, radius: 275 },
    { x: -6440, z: -8742, altitude: 810, radius: 260 },
    { x: -4700, z: -6257, altitude: 840, radius: 250 },
    { x: -3663, z: -3406, altitude: 870, radius: 245 },
    { x: -3398, z: -385, altitude: 900, radius: 240 },
    { x: -3925, z: 2603, altitude: 880, radius: 235 },
    { x: -5207, z: 5352, altitude: 840, radius: 230 },
    { x: -7157, z: 7675, altitude: 800, radius: 225 },
  ]),
});

// Match M1/M2 opening distance while staying inside the Dallas boundary.
const championshipApproachZ = -1 * Math.sqrt(rookieRushOpeningDistance ** 2 - 19820 ** 2);

const baseJourneyDallas06 = Object.freeze({
  id: 'journey-dallas-06', cityId: 'dallas', name: 'GOLDEN CHAMPIONSHIP',
  objective: 'Fly through 10 Golden Gates before time runs out.',
  courseRevision: 2,
  chapter: 'GOLDEN GATES', timeLimitMs: 60_000, firstClearCredits: 750, // 3:00 after Dallas scaling.
  airborneSpawn: Object.freeze({ x: 24820, z: -8000 + championshipApproachZ, altitude: 780, heading: Math.atan2(19820, championshipApproachZ), speed: 650 }),
  // White Rock to Trinity and Executive: broad curves, alternating turns, then a precise finish.
  gates: Object.freeze([
    { x: 5000, z: -8000, altitude: 780, radius: 300 },
    { x: 2500, z: -6000, altitude: 820, radius: 290 },
    { x: -700, z: -6000, altitude: 860, radius: 280 },
    { x: -3000, z: -3800, altitude: 900, radius: 265 },
    { x: -5800, z: -3000, altitude: 850, radius: 255 },
    { x: -6400, z: -450, altitude: 920, radius: 245 },
    { x: -4100, z: 2300, altitude: 980, radius: 235 },
    { x: -4100, z: 5500, altitude: 900, radius: 225 },
    { x: -5300, z: 8500, altitude: 820, radius: 215 },
    { x: -6700, z: 11400, altitude: 780, radius: 205 },
  ]),
});

const baseJourneyDallas07 = Object.freeze({
  id: 'journey-dallas-07', cityId: 'dallas', name: 'GIANT PLANE',
  chapter: 'SKY SIEGE', timeLimitMs: 260_000, firstClearCredits: 850,
  startAirportId: 'dfw', gates: Object.freeze([]), bossHealth: transportTuning.health,
});

const baseJourneyDallas08 = Object.freeze({
  id: 'journey-dallas-08', cityId: 'dallas', name: 'GIANT PLANE & TWO ESCORTS',
  chapter: 'SKY ADVENTURES', firstClearCredits: 950,
  startAirportId: 'dfw', timeLimitMs: 260_000, bossHealth: transportTuning.health,
  escortHealth: 300, escortCount: 2, escortScale: remoteAircraftScale, escortFireDelayMs: 5_000,
  escortAircraft: Object.freeze(['trainer', 'trainer']),
  escortLiveries: Object.freeze([bluejayRoyalSkyId, bluejayRoyalBlueGoldId]),
  escortBurstIntervalMs: 6_000, escortShotSpacingMs: 250, escortShotDamage: 10,
  followMs: 15_000,
  minDistance: 80, maxDistance: 450, maxTailAngle: 40 * Math.PI / 180,
  maxHeadingDifference: 45 * Math.PI / 180, maxAltitudeDifference: 100,
  // Match the free Bluejay's MED throttle so pilots can hold formation
  // without boost or a purchased aircraft.
  leaderCruiseFactor: 0.45,
  // A broad circuit northwest of Love Field. The server's existing bot
  // steering and terrain clearance determine the actual flown trajectory.
  leaderRoute: Object.freeze([
    { x: -5_140, z: -10_500 }, { x: -5_900, z: -13_200 },
    { x: -8_600, z: -15_200 }, { x: -11_200, z: -13_700 },
    { x: -12_000, z: -10_600 }, { x: -9_800, z: -8_500 },
    { x: -7_100, z: -8_900 },
  ]),
});

const baseJourneyDallas09 = Object.freeze({
  id: 'journey-dallas-09', cityId: 'dallas', name: 'GIANT PLANE & THREE ESCORTS',
  chapter: 'SKY ADVENTURES', firstClearCredits: 1_050,
  startAirportId: 'dfw', timeLimitMs: 260_000, bossHealth: transportTuning.health,
  escortCount: 3, initialEscortCount: 3, escortScale: remoteAircraftScale,
  escortHealth: Object.freeze([75, 125, 175]),
  escortAircraft: Object.freeze(['trainer', 'cargo', 'privateJet']),
  escortLiveries: Object.freeze([bluejayRoyalBlueGoldId, 'mammoth-sand', 'nightowl-sunset-red']),
  reinforcementThreshold: 0.5, reinforcementWarningMs: 3_000, reinforcementFireDelayMs: 3_000,
  escortFireDelayMs: 5_000, escortBurstIntervalMs: 4_000,
  initialEscortBurstIntervalMs: 6_000, escortShotSpacingMs: 250, escortShotDamage: 10,
});

const baseJourneyDallas10 = Object.freeze({
  id: 'journey-dallas-10', cityId: 'dallas', name: 'GIANT PLANE & FOUR ESCORTS',
  chapter: 'SKY ADVENTURES', timeLimitMs: 260_000, firstClearCredits: 1_150,
  startAirportId: 'dfw', bossHealth: transportTuning.health,
  escortCount: 4, escortScale: remoteAircraftScale,
  escortHealth: Object.freeze([175, 225, 175, 225]),
  escortAircraft: Object.freeze(['privateJet', 'cargo', 'privateJet', 'cargo']),
  escortLiveries: Object.freeze(['nightowl-sunset-red', 'mammoth-sand', 'nightowl-standard', 'mammoth-desert-sand']),
  escortFireDelayMs: 5_000, escortBurstIntervalMs: 6_000,
  escortShotSpacingMs: 250, escortShotDamage: 10,
  gunBurstIntervalMs: 3_000, gunWarningMs: 1_000,
  gunShotSpacingMs: 250, gunShotDamage: 20, gunProjectileSpeed: 6_000, gunTrackingRate: 3.2,
});

const baseJourneyDallas11 = Object.freeze({
  id: 'journey-dallas-11', cityId: 'dallas', name: 'ARMORED GIANT PLANE',
  chapter: 'SKY ADVENTURES', timeLimitMs: 260_000, firstClearCredits: 1_250,
  startAirportId: 'dfw', turretHealth: 250, coreHealth: 1_500,
  hatch: Object.freeze({ z: 22.05, bottom: -0.45, width: 3.85, height: 3.35 }),
  coreLocal: Object.freeze({ x: 0, y: 1.2, z: 21.2 }), coreRadius: 0.9,
  gunBurstIntervalMs: 3_000, gunWarningMs: 1_000,
  gunShotSpacingMs: 250, gunShotDamage: 10,
});

const baseJourneyDallas12 = Object.freeze({
  id: 'journey-dallas-12', cityId: 'dallas', name: 'ARMORED GIANT PLANE & TWO ESCORTS',
  chapter: 'SKY ADVENTURES', timeLimitMs: 260_000, firstClearCredits: 1_500,
  startAirportId: 'dfw', turretHealth: baseJourneyDallas11.turretHealth, coreHealth: 1_750,
  escortCount: 2, escortScale: baseJourneyDallas10.escortScale,
  escortHealth: Object.freeze([175, 225]),
  escortAircraft: Object.freeze(['privateJet', 'fighter']),
  escortLiveries: Object.freeze(['nightowl-sunset-red', 'firehawk-inferno']),
  escortFireDelayMs: baseJourneyDallas10.escortFireDelayMs,
  escortBurstIntervalMs: baseJourneyDallas10.escortBurstIntervalMs,
  escortShotSpacingMs: baseJourneyDallas10.escortShotSpacingMs,
  escortShotDamage: baseJourneyDallas10.escortShotDamage,
  gunBurstIntervalMs: baseJourneyDallas11.gunBurstIntervalMs,
  gunWarningMs: baseJourneyDallas11.gunWarningMs,
  gunShotSpacingMs: baseJourneyDallas11.gunShotSpacingMs,
  gunShotDamage: baseJourneyDallas11.gunShotDamage,
});

// Keep the historical identity: this combat mission is displayed Journey slot 7.
const firstContactDfw = { x: -22_800, z: -13_600 };
const baseJourneyDallas13 = Object.freeze({
  id: 'journey-dallas-13', cityId: 'dallas', name: 'FIRST CONTACT',
  chapter: 'SKY HUNTERS', timeLimitMs: 60_000, firstClearCredits: 1_650,
  startAirportId: 'dfw', enemyAircraft: 'privateJet', enemyLivery: 'nightowl-sunset-red',
  enemyHealth: 150, enemyAltitude: 800, aggressionDistance: 3_500,
  patrolRadius: 1_500, cruiseSpeed: 400,
  enemySpawn: Object.freeze({
    x: firstContactDfw.x + 300,
    z: firstContactDfw.z - 6_500,
  }),
});

const baseJourneyDallas14 = Object.freeze({
  id: 'journey-dallas-14', cityId: 'dallas', name: 'SURPRISE ATTACK',
  chapter: 'SKY HUNTERS', timeLimitMs: 60_000, firstClearCredits: 1_800,
  startAirportId: 'love', enemyAircraft: 'trainer', enemyLivery: bluejayCrimsonRedGoldId,
  enemyHealth: 300, enemyAltitude: 800, aggressionDistance: 10_000,
  patrolRadius: 1_500, cruiseSpeed: 460, warningMs: 3_000, rearApproachMs: 18_000,
  // Trailing Love Field’s northbound departure, 16 km from the airport center.
  enemySpawn: Object.freeze({ x: -5_140 - 600, z: -7_780 + Math.sqrt((16_000 / 3) ** 2 - 600 ** 2) }),
});

const baseJourneyDallas15 = Object.freeze({
  id: 'journey-dallas-15', cityId: 'dallas', name: 'HOT PURSUIT',
  chapter: 'SKY HUNTERS', firstClearCredits: 1_950, timeLimitMs: 60_000,
  startAirportId: 'addison', bossName: 'ESCAPING MAMMOTH', bossHealth: 300,
  enemyAircraft: 'cargo', enemyLivery: 'mammoth-sand', enemyAltitude: 800,
  enemySpawn: Object.freeze({x:-23_000 / DALLAS_WORLD_SCALE,z:-74_000 / DALLAS_WORLD_SCALE}), cruiseSpeed: 420, threatDistance: 10_000, arrivalRadius: 650,
  // A continuous North Dallas escape corridor, kept inside the scaled world and Hunter turning margin.
  escapeRoute: Object.freeze([
    Object.freeze({x:-45_000 / DALLAS_WORLD_SCALE,z:-68_000 / DALLAS_WORLD_SCALE}),
    Object.freeze({x:-58_000 / DALLAS_WORLD_SCALE,z:-50_000 / DALLAS_WORLD_SCALE}),
    Object.freeze({x:-59_000 / DALLAS_WORLD_SCALE,z:-40_000 / DALLAS_WORLD_SCALE}),
  ]),
});

// Two independently flying opponents share permission to initiate shots.
const baseJourneyDallas16 = Object.freeze({
  id:'journey-dallas-16',cityId:'dallas',name:'DOUBLE THREAT',chapter:'SKY HUNTERS',
  firstClearCredits:2_100,startAirportId:'love',timeLimitMs: 60_000,enemyHealth:300,aggressionDistance:8_000 / DALLAS_WORLD_SCALE,
  enemies:Object.freeze([
    Object.freeze({aircraft:'privateJet',livery:'nightowl-sunset-red',x:-65_000 / DALLAS_WORLD_SCALE,z:-53_500 / DALLAS_WORLD_SCALE,altitude:750}),
    Object.freeze({aircraft:'trainer',livery:bluejayRoyalSkyId,x:-57_000 / DALLAS_WORLD_SCALE,z:-51_000 / DALLAS_WORLD_SCALE,altitude:900}),
  ]),
  gates:Object.freeze([]),
});

// A heavy, aggressive opponent uses the same single-enemy combat lifecycle.
const baseJourneyDallas17 = Object.freeze({
  id: 'journey-dallas-17', cityId: 'dallas', name: 'IRON HUNTER', chapter: 'SKY HUNTERS', firstClearCredits: 2_250,
  startAirportId: 'love', timeLimitMs: 60_000, enemyAircraft: 'cargo', enemyLivery: 'mammoth-desert-sand', enemyHealth: 300,
  enemyAltitude: 800, aggressionDistance: 6_000 / DALLAS_WORLD_SCALE, patrolRadius: 2_000, cruiseSpeed: 400,
  enemySpawn: Object.freeze({ x: -10_500 / DALLAS_WORLD_SCALE, z: 16_000 / DALLAS_WORLD_SCALE }),
  enemies: Object.freeze([
    Object.freeze({ aircraft: 'cargo', livery: 'mammoth-desert-sand', name: 'ARMORED MAMMOTH', level: 'VERY_HARD', health: 300, x: -10_500 / DALLAS_WORLD_SCALE, z: 16_000 / DALLAS_WORLD_SCALE, altitude: 800 }),
    Object.freeze({ aircraft: 'privateJet', livery: 'nightowl-sunset-red', name: 'NIGHTOWL', level: 'VERY_HARD', health: 300, x: -9_300 / DALLAS_WORLD_SCALE, z: 15_200 / DALLAS_WORLD_SCALE, altitude: 850 }),
    Object.freeze({ aircraft: 'trainer', livery: bluejayRoyalSkyId, name: 'BLUEJAY', level: 'VERY_HARD', health: 200, x: -11_700 / DALLAS_WORLD_SCALE, z: 15_200 / DALLAS_WORLD_SCALE, altitude: 750 }),
  ]),
});

// Chapter 2 finale; weapon pacing and damage are private to this encounter.
const baseJourneyDallas18 = Object.freeze({
  id: 'journey-dallas-18', cityId: 'dallas', name: 'FINAL SHOWDOWN', chapter: 'SKY HUNTERS', firstClearCredits: 2_400,
  startAirportId: 'love', timeLimitMs: 60_000, enemyAircraft: 'fighter', enemyLivery: 'firehawk-stealth-gray', enemyHealth: 300,
  enemyAltitude: 900, aggressionDistance: 8_000 / DALLAS_WORLD_SCALE, patrolRadius: 2_500, cruiseSpeed: 600,
  enemySpawn: Object.freeze({ x: -47_500 / DALLAS_WORLD_SCALE, z: -48_000 / DALLAS_WORLD_SCALE }),
  enemies: Object.freeze([
    Object.freeze({ aircraft: 'fighter', livery: 'firehawk-stealth-gray', name: 'LEGENDARY FIREHAWK 1', level: 'LEGENDARY', health: 300, x: -47_500 / DALLAS_WORLD_SCALE, z: -48_000 / DALLAS_WORLD_SCALE, altitude: 900 }),
    Object.freeze({ aircraft: 'fighter', livery: 'firehawk-stealth-gray', name: 'LEGENDARY FIREHAWK 2', level: 'LEGENDARY', health: 300, x: -45_500 / DALLAS_WORLD_SCALE, z: -47_000 / DALLAS_WORLD_SCALE, altitude: 950 }),
    Object.freeze({ aircraft: 'privateJet', livery: 'nightowl-sunset-red', name: 'NIGHTOWL', level: 'VERY_HARD', health: 200, x: -49_500 / DALLAS_WORLD_SCALE, z: -46_600 / DALLAS_WORLD_SCALE, altitude: 850 }),
    Object.freeze({ aircraft: 'trainer', livery: bluejayRoyalSkyId, name: 'BLUEJAY', level: 'LEGENDARY', health: 200, x: -47_500 / DALLAS_WORLD_SCALE, z: -45_600 / DALLAS_WORLD_SCALE, altitude: 800 }),
  ]),
  enemyDamage: 20, shotIntervalMs: 750, burstShots: 2, burstPauseMs: 2_000,
});

// Monster timers resolve to 6:00; M19/M20 use real milliseconds below.
const baseJourneyDallas19 = Object.freeze({
  id: 'journey-dallas-19', cityId: 'dallas', name: 'FINAL MONSTER BATTLE',
  chapter: 'LEGENDARY SKIES', firstClearCredits: 4_000, startAirportId:'love', runwayStart:true,
  prepareMs: 0, timeLimitMs: 120_000, bossHealth: 10_000,
  monster: Object.freeze({ x: -5_500, z: -2_400, height: 1920 }),
  airborneSpawn: Object.freeze({ x: -7_500, z: -3_555, altitude: 850, heading: -2.094, speed: 110 }),
});

// Visible M19 keeps its approved beginner settings independently of the finale.
const baseJourneyDallas25 = Object.freeze({...baseJourneyDallas19,id:'journey-dallas-25',
 name:'MONSTER ARRIVAL',chapter:'CITY DEFENDERS',firstClearCredits:2550,startAirportId:'love',timeLimitMs:360000,bossHealth:500,
 monster:Object.freeze({...baseJourneyDallas19.monster,height:960}),
});

const baseJourneyDallas20 = Object.freeze({
  id:'journey-dallas-20',cityId:'dallas',name:'MONSTER STRIKES',chapter:'LEGENDARY SKIES',firstClearCredits:2700,
  prepareMs:0,timeLimitMs:360000,bossHealth:700,monster:Object.freeze({...baseJourneyDallas19.monster,height:1920}),airborneSpawn:baseJourneyDallas19.airborneSpawn,
  // Empty compatibility field: no gate can complete this boss mission.
  gates:Object.freeze([]),startAirportId:'love',runwayStart:true,
});

const baseJourneyDallas21 = Object.freeze({
  id: 'journey-dallas-21', cityId: 'dallas', name: 'MONSTER HUNT',
  chapter: 'LEGENDARY SKIES', firstClearCredits: 2_850,
  startAirportId: 'love', prepareMs:0,timeLimitMs:120000,bossHealth:900,monster:baseJourneyDallas20.monster,airborneSpawn:baseJourneyDallas20.airborneSpawn,
  // Compatibility metadata for historical territory records only.
  alphaTerritoryId: 'addison', bravoTerritoryId: 'dallas-executive',
  captureMs: 6_000, transferMs: 120_000,
});

const baseJourneyDallas22 = Object.freeze({
  id:'journey-dallas-22',cityId:'dallas',name:'MONSTER SHOWDOWN',chapter:'LEGENDARY SKIES',firstClearCredits:3000,
  startAirportId:'love',runwayStart:true,prepareMs:0,timeLimitMs:120000,bossHealth:1100,
  monster:baseJourneyDallas20.monster,airborneSpawn:baseJourneyDallas19.airborneSpawn,
  // Compatibility fields never advance the retired landing objective.
  finishAirportId:'dfw',approachRestartZ:-23400,gates:Object.freeze([]),
});

const baseJourneyDallas23 = Object.freeze({
  id: 'journey-dallas-23', cityId: 'dallas', name: 'MONSTER PURSUIT',
  chapter: 'LEGENDARY SKIES', firstClearCredits: 3_150, startAirportId: 'love',
  prepareMs:0,timeLimitMs:120000,bossHealth:3000,monster:baseJourneyDallas20.monster,airborneSpawn:baseJourneyDallas20.airborneSpawn,
  // Compatibility metadata only; no aircraft or repair-heart objectives remain.
  hunterHealth: 200, heartId: 'mission-23-repair-heart', heartRadius: 115,
  hunterTwoDelayMs: 2_500,
});

// One forward route from Love Field into the open west side of downtown.
const baseJourneyDallas24 = Object.freeze({
  id: 'journey-dallas-24', cityId: 'dallas', name: 'LEGENDARY CHAMPIONSHIP',
  chapter: 'LEGENDARY SKIES', startAirportId: 'love', finishAirportId: 'dfw',
  firstClearCredits: 4_000, bossHealth: 300,
  gates: Object.freeze([
    { x: -6_000, z: -10_500, altitude: 500, radius: 190, normalX: -.301, normalY: .105, normalZ: -.948 },
    { x: -7_600, z: -11_800, altitude: 570, radius: 130, normalX: -.775, normalY: .033, normalZ: -.631 },
    { x: -9_500, z: -13_100, altitude: 620, radius: 82, normalX: -.825, normalY: .017, normalZ: -.565 },
  ]),
});

// Mission coordinates are authored against the unscaled Dallas source map.
// Keep aircraft speed, handling, and model-local geometry unchanged.
// M13–M18 combat deadlines are already real milliseconds, independent of map scale.
const scaleDallasJourney = mission => Object.freeze({
  ...mission,
  // M19/M20 deadlines are real milliseconds, independent of world scale.
  ...(mission.timeLimitMs === undefined || transportLockParts(mission.id).length > 0 || mission.id === baseJourneyDallas25.id || mission.id === baseJourneyDallas20.id ? {} : { timeLimitMs: mission.timeLimitMs * DALLAS_WORLD_SCALE }),
  ...(mission.airborneSpawn ? { airborneSpawn: Object.freeze({ ...scaleDallasPoint(mission.airborneSpawn), altitude: mission.airborneSpawn.altitude * DALLAS_WORLD_SCALE }) } : {}),
  ...(mission.gates ? { gates: Object.freeze(mission.gates.map(gate => Object.freeze({ ...scaleDallasPoint(gate), altitude: gate.altitude * DALLAS_WORLD_SCALE, radius: gate.radius * DALLAS_WORLD_SCALE }))) } : {}),
  ...(mission.leaderRoute ? { leaderRoute: Object.freeze(mission.leaderRoute.map(scaleDallasPoint)) } : {}),
  ...(mission.escapeRoute ? { escapeRoute: Object.freeze(mission.escapeRoute.map(scaleDallasPoint)) } : {}),
  ...(mission.enemySpawn ? { enemySpawn: Object.freeze(scaleDallasPoint(mission.enemySpawn)) } : {}),
  ...(mission.enemies ? { enemies: Object.freeze(mission.enemies.map(enemy => Object.freeze({ ...scaleDallasPoint(enemy), altitude: enemy.altitude * DALLAS_WORLD_SCALE }))) } : {}),
  ...(mission.monster ? { monster: Object.freeze(scaleDallasPoint(mission.monster)) } : {}),
  ...Object.fromEntries(['enemyAltitude', 'aggressionDistance', 'patrolRadius', 'threatDistance', 'arrivalRadius', 'approachRestartZ'].filter(key => mission[key] !== undefined).map(key => [key, key === 'aggressionDistance' ? Math.max(COMBAT_RANGE, mission[key] * DALLAS_WORLD_SCALE) : mission[key] * DALLAS_WORLD_SCALE])),
});
export const journeyDallas01 = scaleDallasJourney(baseJourneyDallas01);
export const journeyDallas02 = scaleDallasJourney(baseJourneyDallas02);
export const journeyDallas03 = scaleDallasJourney(baseJourneyDallas03);
export const journeyDallas04 = scaleDallasJourney(baseJourneyDallas04);
export const journeyDallas05 = scaleDallasJourney(baseJourneyDallas05);
export const journeyDallas06 = scaleDallasJourney(baseJourneyDallas06);
export const journeyDallas07 = scaleDallasJourney(baseJourneyDallas07);
export const journeyDallas08 = scaleDallasJourney(baseJourneyDallas08);
export const journeyDallas09 = scaleDallasJourney(baseJourneyDallas09);
export const journeyDallas10 = scaleDallasJourney(baseJourneyDallas10);
export const journeyDallas11 = scaleDallasJourney(baseJourneyDallas11);
export const journeyDallas12 = scaleDallasJourney(baseJourneyDallas12);
export const journeyDallas13 = scaleDallasJourney(baseJourneyDallas13);
export const journeyDallas14 = scaleDallasJourney(baseJourneyDallas14);
export const journeyDallas15 = scaleDallasJourney(baseJourneyDallas15);
export const journeyDallas16 = scaleDallasJourney(baseJourneyDallas16);
export const journeyDallas17 = scaleDallasJourney(baseJourneyDallas17);
export const journeyDallas18 = scaleDallasJourney(baseJourneyDallas18);
export const journeyDallas19 = scaleDallasJourney(baseJourneyDallas19);
export const journeyDallas20 = scaleDallasJourney(baseJourneyDallas20);
export const journeyDallas21 = scaleDallasJourney(baseJourneyDallas21);
export const journeyDallas22 = scaleDallasJourney(baseJourneyDallas22);
export const journeyDallas23 = scaleDallasJourney(baseJourneyDallas23);
export const journeyDallas24 = scaleDallasJourney(baseJourneyDallas24);
export const journeyDallas25 = scaleDallasJourney(baseJourneyDallas25);

// The plane used by authoritative gate crossings.
export function journeyGatePlane(mission, gateIndex) {
  if(mission.id===journeyDallas20.id)return false;
  const gate = mission.gates[gateIndex];
  if (!gate) return null;
  const previous = mission.gates[Math.max(0, gateIndex - 1)];
  const next = mission.gates[Math.min(mission.gates.length - 1, gateIndex + 1)];
  const directionX = next.x - previous.x;
  const directionZ = next.z - previous.z;
  const length = Math.hypot(directionX, directionZ);
  if (length < 1) return null;
  return { normalX: directionX / length, normalZ: directionZ / length };
}

// Cross either face of the next Golden Gates ring within its accepted collision region.
// The caller supplies the authoritative terrain elevation at the gate.
export function journeyGateCrossing(from, to, gateIndex, terrainHeight, mission = journeyDallas01) {
  if(mission.id===journeyDallas20.id)return false;
  const gate = mission.gates[gateIndex];
  if (!gate || !Number.isFinite(terrainHeight)) return false;
  if (mission.id === journeyDallas20.id || mission.id === journeyDallas22.id || mission.id === journeyDallas24.id) {
    const centerY = terrainHeight + gate.altitude;
    const nx = gate.normalX, ny = gate.normalY, nz = gate.normalZ;
    const before = (from.x - gate.x) * nx + (from.y - centerY) * ny + (from.z - gate.z) * nz;
    const after = (to.x - gate.x) * nx + (to.y - centerY) * ny + (to.z - gate.z) * nz;
    if (!(before < 0 && after >= 0)) return false;
    const fraction = -before / (after - before);
    const dx = from.x + (to.x - from.x) * fraction - gate.x;
    const dy = from.y + (to.y - from.y) * fraction - centerY;
    const dz = from.z + (to.z - from.z) * fraction - gate.z;
    return dx * dx + dy * dy + dz * dz <= (gate.radius * .92) ** 2 ? 'VALID' : false;
  }
  const plane = journeyGatePlane(mission, gateIndex);
  if (!plane) return false;
  const { normalX, normalZ } = plane;
  const before = (from.x - gate.x) * normalX + (from.z - gate.z) * normalZ;
  const after = (to.x - gate.x) * normalX + (to.z - gate.z) * normalZ;
  const crossed = (before < 0 && after >= 0) || (before > 0 && after <= 0);
  if (!crossed) return false;
  const fraction = -before / (after - before);
  const x = from.x + (to.x - from.x) * fraction - gate.x;
  const y = from.y + (to.y - from.y) * fraction - terrainHeight - gate.altitude;
  const z = from.z + (to.z - from.z) * fraction - gate.z;
  // Mission 4's solid torus reaches 1.12 radii. Include the existing 2.5-unit
  // aircraft collision sphere, but never the decorative 1.22-radius halo.
  const acceptedRadius = mission.id === journeyDallas04.id ? gate.radius * 1.12 + 2.5 + 1e-6 : gate.radius * .92;
  if (x * x + z * z > acceptedRadius ** 2) return false;
  if (gate.maxAltitude !== undefined && y + gate.altitude > gate.maxAltitude) return 'TOO_HIGH';
  return x * x + y * y + z * z <= acceptedRadius ** 2 ? 'VALID' : false;
}
export function crossesJourneyGate(from, to, gateIndex, terrainHeight) {
  return journeyGateCrossing(from, to, gateIndex, terrainHeight) === 'VALID';
}

const territoryPatty = Object.freeze({territoryId:'love-field',aircraft:'privateJet',name:'Patty',initiallyOwned:false});
const territoryNoodle = Object.freeze({territoryId:'las-colinas',aircraft:'fighter',name:'Noodle',initiallyOwned:false});
const territoryGoop = Object.freeze({territoryId:'downtown',aircraft:'privateJet',name:'Goop',initiallyOwned:false});
const territoryNose = Object.freeze({territoryId:'trinity-corridor',aircraft:'cargo',name:'Nose',initiallyOwned:false});
const territoryPickle = 'Pickle';
const territoryBoop = 'Boop';
const territoryRivalRespawnMs = 10_000;

function territoryCaptureObjective(count) {
  return count === 1
    ? 'Capture 1 TERRITORY\nDefend it from rivals\nOwn it to win'
    : `Capture all ${count} TERRITORIES\nDefend them from rivals\nOwn all ${count} together to win`;
}

export const journeyDallasTerritoryDefense01 = Object.freeze({
  id:'journey-dallas-territory-defense-01', cityId:'dallas', name:'CAPTURE 2 TERRITORIES', difficulty:'MEDIUM',
  objective:territoryCaptureObjective(2), territoryId:'las-colinas',
  territoryIds:Object.freeze(['las-colinas', 'love-field']),
  holdDurationMs:0, opponentCount:4, opponentRespawnMs:territoryRivalRespawnMs,
  opponentNames:Object.freeze([territoryNoodle.name, territoryPatty.name, territoryPickle, territoryBoop]),
  owners:Object.freeze([territoryNoodle, territoryPatty]),
  runwayStart:true, startAirportId:'dfw', captureDurationMs:30000,
  defenseDurationMs:60000, enemyCaptureDurationMs:60000, timeLimitMs:304000, firstClearCredits:1700,
  airborneSpawn:Object.freeze({x:-47000,z:-28050,altitude:900,heading:-Math.PI/2,speed:650}),
  enemyAircraft:'privateJet', enemyLivery:'nightowl-sunset-red', enemyHealth:300,
  enemySpawn:Object.freeze({x:-22000,z:-28050}), enemyAltitude:1000, cruiseSpeed:420, aggressionDistance: COMBAT_RANGE, fireDelayMs:0,
});

// Already-scaled Dallas coordinates; shared by spawn, HUD and authoritative combat.
export const journeyDallasTwinHunters01 = Object.freeze({
  id: 'journey-dallas-twin-hunters-01', cityId: 'dallas', name: 'TWIN HUNTERS', difficulty: 'MEDIUM',
  objective: 'Shoot down both enemy aircraft before time runs out!',
  runwayStart: true, startAirportId: 'love',
  timeLimitMs: 242_000, firstClearCredits: 1500, enemyHealth: 300, aggressionDistance: COMBAT_RANGE,
  airborneSpawn: Object.freeze({x: -27000, z: -40000, altitude: 1100, heading: Math.PI, speed: 650}),
  enemies: Object.freeze([
    Object.freeze({aircraft: 'trainer', livery: bluejayRoyalSkyId, name: 'BLUEJAY', level: 'MEDIUM', fireDelayMs: 6000, x: -28900, z: -35700, altitude: 100}),
    Object.freeze({aircraft: 'privateJet', livery: 'nightowl-sunset-red', name: 'NIGHTOWL', level: 'MEDIUM', fireDelayMs: 8000, x: -25100, z: -35700, altitude: 150}),
  ]),
});
export function journeyCrossfireMission(missionId) {
  return missionId === journeyDallasMostWantedSurvival01.id ? journeyDallasMostWantedSurvival01 : missionId === journeyDallasTwinHunters01.id ? journeyDallasTwinHunters01 : missionId === journeyDallas16.id ? journeyDallas16 : undefined;
}

const captureTerritory = territoriesForCity('dallas').find(territory => territory.id === 'las-colinas');
export const journeyDallasCoinHunt01 = Object.freeze({
  id: 'journey-dallas-coin-hunt-01', cityId: 'dallas', name: `${cityDisplayNames.dallas.toUpperCase()} COIN HUNT`, difficulty: 'MEDIUM',
  objective: 'Fly through as many golden coins as you can!',
  timeLimitMs: 124_000, firstClearCredits: 1000, coinCount: 1000,
  creditsPerCoin: 1, pickupRadius: 260,
  airborneSpawn: Object.freeze({ x:10102.53,z:-37059.03, altitude:1100, heading:-2.397, speed:1200 }),
});

export const journeyDallasSharpshooter01 = Object.freeze({
  id: 'journey-dallas-sharpshooter-01', cityId: 'dallas', name: 'SKY SHARPSHOOTER', difficulty: 'MEDIUM',
  objective: 'SHOOT down 6 TARGETS',
  timeLimitMs: 180_000, firstClearCredits: 800, targetHealth: 25, targetCount: sharpshooterPlacements.length, targetRadius: 220,
  airborneSpawn: Object.freeze({x: cityAirports.dallas.find(a => a.id === 'love').x,
    z: cityAirports.dallas.find(a => a.id === 'love').z, altitude: 800, heading: 0, speed: 180}),
});
export const journeyDallasSharpshooter02 = Object.freeze({
  ...journeyDallasSharpshooter01,
  id: 'journey-dallas-sharpshooter-02', name: 'MOVING TARGETS',
  objective: 'SHOOT down 6 TARGETS\n4 moving + 2 stationary', firstClearCredits: 950,
});
export const journeyDallasSharpshooter03 = Object.freeze({
  ...journeyDallasSharpshooter01,
  id: 'journey-dallas-sharpshooter-03', name: 'DOUBLE TROUBLE', difficulty: 'HARD',
  objective: 'SHOOT down 8 TARGETS\n6 moving + 2 stationary',
  targetCount: doubleTroublePlacements.length, timeLimitMs: 360_000, firstClearCredits: 1_100,
});
export const journeyDallasSharpshooter04 = Object.freeze({
  ...journeyDallasSharpshooter01,
  id: 'journey-dallas-sharpshooter-04', name: 'PRECISION FIRE', difficulty: 'HARD',
  objective: 'SHOOT down 10 TARGETS\n8 moving + 2 stationary',
  targetCount: precisionFirePlacements.length, timeLimitMs: 195_000, firstClearCredits: 1_250,
  airborneSpawn: Object.freeze({x:-60000,z:-6000,altitude:1000,heading:-0.55,speed:180}),
});
export const journeyDallasSharpshooter05 = Object.freeze({
  ...journeyDallasSharpshooter01,
  id: 'journey-dallas-sharpshooter-05', name: 'TARGET MASTER', difficulty: 'VERY HARD',
  objective: 'SHOOT down 12 TARGETS\n12 moving targets',
  targetCount: targetMasterPlacements.length, timeLimitMs: 540_000, firstClearCredits: 1_500,
});
export function journeySharpshooterMission(id) {
  return id === journeyDallasSharpshooter01.id ? journeyDallasSharpshooter01
    : id === journeyDallasSharpshooter02.id ? journeyDallasSharpshooter02
    : id === journeyDallasSharpshooter03.id ? journeyDallasSharpshooter03
    : id === journeyDallasSharpshooter04.id ? journeyDallasSharpshooter04
    : id === journeyDallasSharpshooter05.id ? journeyDallasSharpshooter05 : undefined;
}
export const journeyDallasAirportHop01 = Object.freeze({
  id: 'journey-dallas-airport-hop-01', cityId: 'dallas', name: 'AIRPORT HOP', difficulty: 'MEDIUM',
  objective: `Take off from ${airportName.dfw}\nFly to ${airportName.love} and land\nFly to ${airportName.addison} and land before time ends`,
  startAirportId: 'dfw', firstAirportId: 'love', finishAirportId: 'addison',
  timeLimitMs: 480_000, firstClearCredits: 750,
});

export const journeyDallasCapture01 = Object.freeze({
  id: 'journey-dallas-capture-01', cityId: 'dallas', name: 'CAPTURE 1 TERRITORY', difficulty: 'EASY',
  runwayStart: true, startAirportId: 'dfw',
  objective: territoryCaptureObjective(1),
  territoryId: captureTerritory.id, territoryIds: Object.freeze(['las-colinas']), captureDurationMs: 30_000,
  holdDurationMs: 0, opponentRespawnMs: territoryRivalRespawnMs, opponentCount: 2,
  opponentNames: Object.freeze([territoryNoodle.name, territoryPickle]),
  owners: Object.freeze([territoryNoodle]),
  timeLimitMs: 180_000, firstClearCredits: 500,
  airborneSpawn: Object.freeze({x: captureTerritory.bounds.minX - 15_000, z: captureTerritory.center.z,
    altitude: 800, heading: -Math.PI / 2, speed: 650}),
});

// M20 coordinates are authoritative Dallas world coordinates, already scaled.
export const journeyDallasAceIntercept01 = Object.freeze({
  id: 'journey-dallas-ace-intercept-01', cityId: 'dallas', name: 'ACE INTERCEPT',
  runwayStart: true, startAirportId: 'dfw',
  chapter: 'SKY COMMANDER', difficulty: 'HARD', timeLimitMs: 260_000, firstClearCredits: 2_150,
  objective: 'Destroy the enemy Firehawk!', enemyAircraft: 'fighter', enemyLivery: 'firehawk-stealth-gray',
  enemyHealth: 350, escapeHealth: 175, fireDelayMs: 6_000, aggressionDistance: COMBAT_RANGE,
  dogfightRadius: 10_000, cruiseSpeed: 650, escapeCruiseSpeed: 750, escapeMaxSpeed: 850, arrivalRadius: 650,
  airborneSpawn: Object.freeze({x: -20_000, z: -25_000, altitude: 1_100, heading: -.432, speed: 650}),
  enemySpawn: Object.freeze({x: -17_000, z: -18_500, altitude: 1_200, heading: 2.709}),
  escapeRoute: Object.freeze([
    Object.freeze({x: -6_000, z: -12_000}), Object.freeze({x: 10_000, z: -2_000}),
    Object.freeze({x: 25_000, z: 16_000}), Object.freeze({x: 38_000, z: 43_000}),
  ]),
});

const dallasMultiTerritoryDefaults = Object.freeze({
  cityId: 'dallas',
  runwayStart: true, startAirportId: 'dfw',
  chapter: 'SKY COMMANDER', difficulty: 'HARD', timeLimitMs: 360_000, holdDurationMs: 0, captureDurationMs: 15_000,
  airborneSpawn: Object.freeze({x: -58_000, z: -28_050, altitude: 900, heading: -Math.PI / 2, speed: 650}),
});

export const journeyDallasCaptureThree01 = Object.freeze({
  ...dallasMultiTerritoryDefaults,
  id: 'journey-dallas-capture-three-01', name: 'CAPTURE 3 TERRITORIES', firstClearCredits: 2250,
  objective: territoryCaptureObjective(3),
  opponentRespawnMs: 15_000, opponentCount: 5,
  territoryIds: Object.freeze([...journeyDallasTerritoryDefense01.territoryIds, 'downtown']),
  owners: Object.freeze([territoryNoodle, territoryPatty, territoryGoop]),
  opponentNames: Object.freeze([territoryNoodle.name, territoryPatty.name, territoryGoop.name, territoryPickle, territoryBoop]),
});

export const journeyDallasTerritoryHold01 = Object.freeze({
  ...dallasMultiTerritoryDefaults,
  id: 'journey-dallas-territory-hold-01', name: 'CAPTURE 4 TERRITORIES',
  territoryIds: Object.freeze([...journeyDallasCaptureThree01.territoryIds, 'trinity-corridor']),
  objective: territoryCaptureObjective(4),
  firstClearCredits: 2500, opponentRespawnMs: 15_000, opponentCount: 6,
  owners: Object.freeze([...journeyDallasCaptureThree01.owners, territoryNose]),
  opponentNames: Object.freeze([territoryNoodle.name, territoryPatty.name, territoryGoop.name, territoryNose.name, territoryPickle, territoryBoop]),
});
const dallasDominationPilotNames = Object.freeze([territoryPatty.name,territoryNose.name,'Bop',territoryNoodle.name,territoryGoop.name,'Tofu',territoryPickle,territoryBoop,'Wobble']);
export const journeyDallasTerritoryDomination01 = Object.freeze({
  ...dallasMultiTerritoryDefaults,
  id: 'journey-dallas-territory-domination-01', name: 'CAPTURE 6 TERRITORIES',
  objective: territoryCaptureObjective(6),
  timeLimitMs: 540000, firstClearCredits: 3000, holdDurationMs: 0, opponentRespawnMs: 84_000, opponentCount: 9,
  opponentNames: dallasDominationPilotNames,
  ownershipColors: Object.freeze({pilot: '#39d353', opponents: Object.freeze(['#ef5350','#f6a623','#a777ef','#4d8ffa','#f06eaa','#ffd54f'])}),
  territoryIds: Object.freeze(['love-field','trinity-corridor','white-rock','las-colinas','downtown','addison']),
  owners: Object.freeze([
    territoryPatty,
    territoryNose,
    Object.freeze({territoryId:'white-rock',aircraft:'trainer',name:dallasDominationPilotNames[2],initiallyOwned:false}),
    territoryNoodle,
    territoryGoop,
    Object.freeze({territoryId:'addison',aircraft:'trainer',name:dallasDominationPilotNames[5],initiallyOwned:false}),
  ]),
});
export function journeyCompetitiveCaptureMission(id) {
  return id === journeyDallasCapture01.id ? journeyDallasCapture01
    : id === journeyDallasTerritoryDefense01.id ? journeyDallasTerritoryDefense01
    : id === journeyDallasCaptureThree01.id ? journeyDallasCaptureThree01
    : id === journeyDallasTerritoryHold01.id ? journeyDallasTerritoryHold01
    : id === journeyDallasTerritoryDomination01.id ? journeyDallasTerritoryDomination01 : undefined;
}

/** Shared capture timing and rewards for M05 and competitive M21. */
export function journeyTerritoryCaptureMission(id) {
  return id === journeyDallasCapture01.id ? journeyDallasCapture01 : journeyCompetitiveCaptureMission(id);
}
export function journeyCaptureTerritoryId(id, stage = 0) {
  return journeyCompetitiveCaptureMission(id) ? journeyCompetitiveCaptureMission(id).territoryIds[stage]
    : id === journeyDallasCapture01.id ? journeyDallasCapture01.territoryId : undefined;
}

export const journeyDallasMostWantedSurvival01 = Object.freeze({
  id: 'journey-dallas-most-wanted-survival-01', cityId: 'dallas', name: 'MOST WANTED SURVIVAL',
  chapter: 'SKY COMMANDER', difficulty: 'VERY HARD', timeLimitMs: 120_000, firstClearCredits: 2_600,
  objective: 'Survive until the timer reaches zero!', replacementDelayMs: 15_000, boundaryGraceMs: 10_000,
  enemyHealth: 300, aggressionDistance: COMBAT_RANGE, startAirportId: 'dfw', gates: Object.freeze([]),
  airborneSpawn: Object.freeze({x: -28_000, z: -22_000, altitude: 1_100, heading: Math.PI, speed: 650}),
  bounds: Object.freeze({minX: -61_000, maxX: 3_000, minZ: -54_000, maxZ: 10_000}),
  enemies: Object.freeze([
    Object.freeze({aircraft: 'fighter', livery: 'firehawk-stealth-gray', level: 'HARD', health: 300, fireDelayMs: 8_000, x: -31_800, z: -17_100, altitude: 100}),
    Object.freeze({aircraft: 'privateJet', livery: 'nightowl-sunset-red', level: 'MEDIUM', health: 250, fireDelayMs: 10_000, x: -23_200, z: -26_600, altitude: -100}),
  ]),
});

// Display slots are presentation; persisted gameplay and receipts keep their historical IDs.
export const journeyChapters = Object.freeze(['ROOKIE PILOT', 'RISING ACE', 'SKY COMMANDER', 'DR. BOSS RISING']);
export const journeyCatalog = Object.freeze([
  [1, 'Rookie Rush'],
  // Retired Lake Racer slot keeps other persisted identities and legacy numbers stable.
  [2, 'Lake Racer'],
  [13, 'First Contact'],
  [3, 'Golden Ascent'],
  [journeyDallasCapture01.id, 'Capture 1 Territory'],
  [14, 'Surprise Attack'],
  // Retired Airport Hop slot keeps later historical numbers stable.
  [journeyDallasAirportHop01.id, 'Airport Hop'],
  [journeyDallasSharpshooter01.id, 'Sky Sharpshooter'],
  [7, 'Giant Plane'],
  [4, 'Downtown Slalom'],
  [15, 'Hot Pursuit'],
  [journeyDallasCoinHunt01.id, `${cityDisplayNames.dallas} Coin Hunt`],
  [8, 'Giant Plane & Two Escorts'],
  [5, 'Needle Rush'],
  [journeyDallasTwinHunters01.id, 'Twin Hunters'],
  [journeyDallasTerritoryDefense01.id, 'Capture 2 Territories'],
  [16, 'Double Threat'],
  [9, 'Giant Plane & Three Escorts'],
  [6, 'Golden Championship'],
  [journeyDallasAceIntercept01.id, 'Ace Intercept'],
  [journeyDallasCaptureThree01.id, 'Capture 3 Territories'],
  [10, 'Giant Plane & Four Escorts'],
  [17, 'Iron Hunter'],
  [11, 'Armored Giant Plane'],
  [18, 'Final Showdown'],
  [journeyDallasMostWantedSurvival01.id, 'SURVIVAL'],
  [null, 'TERRITORY - 6 minutes total'],
  [12, 'Armored Giant & Two Escorts'],
  [23, 'Monster Pursuit'],
  [19, 'Final Monster Battle'],
  [journeyDallasSharpshooter02.id, 'Moving Targets'],
  [journeyDallasSharpshooter03.id, 'Double Trouble'],
  [journeyDallasSharpshooter04.id, 'Precision Fire'],
  [journeyDallasSharpshooter05.id, 'Target Master'],
  [journeyDallasTerritoryHold01.id, 'Capture 4 Territories'],
  [journeyDallasTerritoryDomination01.id, 'Capture 6 Territories'],
].map(([identity, title], index) => Object.freeze({
  id: identity === null ? `placeholder-dallas-${String(index + 1).padStart(2, '0')}` : typeof identity === 'string' ? identity : `journey-dallas-${String(identity).padStart(2, '0')}`,
  number: index + 1, title,
  chapter: index < 9 ? 1 : index < 18 ? 2 : index < 28 ? 3 : 4,
  implementation: identity === null || identity === journeyDallasMostWantedSurvival01.id ? 'placeholder' : 'playable',
})).filter(slot => slot.id !== journeyDallasAirportHop01.id && slot.id !== journeyDallas02.id && slot.id !== journeyDallas13.id && slot.id !== journeyDallas09.id));
export const journeyMissionOrder = Object.freeze(journeyCatalog.filter(slot => slot.implementation === 'playable').map(slot => slot.id));
export function journeyMissionSlot(missionId) { return journeyCatalog.find(slot => slot.id === missionId)?.number ?? 0; }
export function isMonsterJourneyMission(id) { return id === 'journey-dallas-23' || id === 'journey-dallas-19'; }
