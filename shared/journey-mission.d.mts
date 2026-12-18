export type JourneyPoint = Readonly<{ x: number; y: number; z: number }>;
export const journeyPauseLimitMs: 120000;
export const journeyDallas01: Readonly<{
  id: 'journey-dallas-01'; cityId: 'dallas'; name: 'ROOKIE RUSH'; chapter: 'GOLDEN GATES';
  objective: 'Fly through 10 Golden Gates before time runs out.';
  courseRevision: 5;
  timeLimitMs: 120000; difficulty: 'EASY'; firstClearCredits: 250;
  airborneSpawn: Readonly<{ x: number; z: number; altitude: number; heading: number; speed: number }>;
  gates: readonly { x: number; z: number; altitude: number; radius: number }[];
}>;
export const journeyDallas02: Readonly<{
  id: 'journey-dallas-02'; cityId: 'dallas'; name: 'LAKE RACER'; chapter: 'GOLDEN GATES';
  objective: 'Fly through 10 Golden Gates before time runs out.'; courseRevision: 2;
  firstClearCredits: 350; timeLimitMs: 180000;
  airborneSpawn: Readonly<{ x: number; z: number; altitude: number; heading: number; speed: number }>;
  gates: readonly { x: number; z: number; altitude: number; radius: number }[];
}>;
export const journeyDallas03: Readonly<{
  id: 'journey-dallas-03'; cityId: 'dallas'; name: 'GOLDEN ASCENT'; chapter: 'GOLDEN GATES';
  objective: 'Fly through 10 Golden Gates before time runs out.'; courseRevision: 3;
  timeLimitMs: 135000; difficulty: 'EASY'; firstClearCredits: 450;
  airborneSpawn: Readonly<{ x: number; z: number; altitude: number; heading: number; speed: number }>;
  gates: readonly { x: number; z: number; altitude: number; radius: number }[];
}>;
export const journeyDallas04: Readonly<{
  id: 'journey-dallas-04'; cityId: 'dallas'; name: 'DOWNTOWN SLALOM'; chapter: 'GOLDEN GATES';
  objective: 'Fly through 10 Golden Gates before time runs out.'; courseRevision: 3;
  firstClearCredits: 500; timeLimitMs: 120000; difficulty: 'EASY';
  airborneSpawn: Readonly<{ x: number; z: number; altitude: number; heading: number; speed: number }>;
  gates: readonly { x: number; z: number; altitude: number; radius: number }[];
}>;
export const journeyDallas05: Readonly<{
  id: 'journey-dallas-05'; cityId: 'dallas'; name: 'NEEDLE RUSH'; chapter: 'GOLDEN GATES';
  objective: 'Fly through 10 Golden Gates before time runs out.'; courseRevision: 3;
  timeLimitMs: 120000; difficulty: 'MEDIUM'; firstClearCredits: 600;
  airborneSpawn: Readonly<{ x: number; z: number; altitude: number; heading: number; speed: number }>;
  gates: readonly { x: number; z: number; altitude: number; radius: number }[];
}>;
export const journeyDallas06: Readonly<{
  id: 'journey-dallas-06'; cityId: 'dallas'; name: 'GOLDEN CHAMPIONSHIP'; chapter: 'GOLDEN GATES';
  objective: 'Fly through 10 Golden Gates before time runs out.'; courseRevision: 3;
  timeLimitMs: 120000; difficulty: 'HARD'; firstClearCredits: 750;
  airborneSpawn: Readonly<{ x: number; z: number; altitude: number; heading: number; speed: number }>;
  gates: readonly { x: number; z: number; altitude: number; radius: number }[];
}>;
export const journeyDallas07: Readonly<{
  id: 'journey-dallas-07'; cityId: 'dallas'; name: 'GIANT PLANE'; chapter: 'SKY SIEGE';
  timeLimitMs: 210000; difficulty: 'MEDIUM'; firstClearCredits: 850; startAirportId: 'dfw'; bossHealth: 2000;
  gates: readonly { x: number; z: number; altitude: number; radius: number }[];
}>;
export const journeyDallas08: Readonly<{
  id: 'journey-dallas-08'; cityId: 'dallas'; name: 'GIANT PLANE & TWO ESCORTS'; chapter: 'SKY ADVENTURES';
  firstClearCredits: 950; startAirportId: 'dfw'; timeLimitMs: 255000; difficulty: 'MEDIUM'; bossHealth: 2000;
  escortHealth: 300; escortCount: 2; escortScale: 16; escortFireDelayMs: 5000;
  escortAircraft: readonly ['trainer', 'trainer'];
  escortLiveries: readonly ['bluejay-royal-sky', 'bluejay-royal-blue-gold'];
  escortBurstIntervalMs: 6000; escortShotSpacingMs: 250; escortShotDamage: 10; followMs: 15000;
  minDistance: 80; maxDistance: 450; maxTailAngle: number;
  maxHeadingDifference: number; maxAltitudeDifference: 100;
  leaderCruiseFactor: 0.45;
  leaderRoute: readonly Readonly<{ x: number; z: number }>[];
}>;
export const journeyDallas09: Readonly<{
  id: 'journey-dallas-09'; cityId: 'dallas'; name: 'GIANT PLANE & THREE ESCORTS'; chapter: 'SKY ADVENTURES';
  firstClearCredits: 1050; startAirportId: 'dfw'; timeLimitMs: 260000; bossHealth: 2000;
  escortCount: 3; initialEscortCount: 3; escortScale: 16;
  escortHealth: readonly [75, 125, 175];
  escortAircraft: readonly ['trainer', 'cargo', 'privateJet'];
  escortLiveries: readonly ['bluejay-royal-blue-gold', 'mammoth-sand', 'nightowl-sunset-red'];
  reinforcementThreshold: 0.5; reinforcementWarningMs: 3000; reinforcementFireDelayMs: 3000;
  escortFireDelayMs: 5000; escortBurstIntervalMs: 4000; initialEscortBurstIntervalMs: 6000;
  escortShotSpacingMs: 250; escortShotDamage: 10;
}>;
export const journeyDallas10: Readonly<{
  id: 'journey-dallas-10'; cityId: 'dallas'; name: 'GIANT PLANE & FOUR ESCORTS'; chapter: 'SKY ADVENTURES';
  timeLimitMs: 240000; difficulty: 'VERY HARD'; firstClearCredits: 1150; startAirportId: 'dfw'; bossHealth: 2000;
  escortCount: 4; escortScale: 16; escortHealth: readonly [175, 225, 175, 225];
  escortAircraft: readonly ['privateJet', 'cargo', 'privateJet', 'cargo'];
  escortLiveries: readonly ['nightowl-sunset-red', 'mammoth-sand', 'nightowl-standard', 'mammoth-desert-sand'];
  escortFireDelayMs: 5000; escortBurstIntervalMs: 6000;
  escortShotSpacingMs: 250; escortShotDamage: 10;
  gunBurstIntervalMs: 3000; gunWarningMs: 1250;
  gunShotSpacingMs: 250; gunShotDamage: 15; gunProjectileSpeed: 6000; gunTrackingRate: 3.2;
}>;
export const journeyDallas11: Readonly<{
  id: 'journey-dallas-11'; cityId: 'dallas'; name: 'ARMORED GIANT PLANE'; chapter: 'SKY ADVENTURES';
  timeLimitMs: 240000; difficulty: 'HARD'; firstClearCredits: 1250; startAirportId: 'dfw';
  turretHealth: 250; coreHealth: 1500;
  hatch: Readonly<{ z: 22.05; bottom: -0.45; width: 3.85; height: 3.35 }>;
  coreLocal: Readonly<{ x: 0; y: 1.2; z: 21.2 }>; coreRadius: 0.9;
  gunBurstIntervalMs: 3000; gunWarningMs: 1000;
  gunShotSpacingMs: 250; gunShotDamage: 10;
}>;
export const journeyDallas12: Readonly<{
  id: 'journey-dallas-12'; cityId: 'dallas'; name: 'ARMORED GIANT PLANE & TWO ESCORTS'; chapter: 'SKY ADVENTURES';
  timeLimitMs: 260000; difficulty: 'VERY HARD'; firstClearCredits: 1500; startAirportId: 'dfw';
  turretHealth: 250; coreHealth: 1750;
  escortCount: 2; escortScale: number; escortHealth: readonly [175, 225];
  escortAircraft: readonly ['privateJet', 'fighter']; escortLiveries: readonly ['nightowl-sunset-red', 'firehawk-inferno'];
  escortFireDelayMs: 5000; escortBurstIntervalMs: 6000; escortShotSpacingMs: 250; escortShotDamage: 10;
  gunBurstIntervalMs: 3000; gunWarningMs: 1000; gunShotSpacingMs: 250; gunShotDamage: 10;
}>;
export const journeyDallas13: Readonly<{
  id: 'journey-dallas-13'; cityId: 'dallas'; name: 'FIRST CONTACT'; chapter: 'SKY HUNTERS';
  timeLimitMs: 180000; firstClearCredits: 1650; startAirportId: 'dfw';
  enemyAircraft: 'privateJet'; enemyLivery: 'nightowl-sunset-red'; enemyHealth: 150;
  enemyAltitude: 2400; aggressionDistance: 10500; patrolRadius: 4500; cruiseSpeed: 400;
  enemySpawn: Readonly<{ x: number; z: number }>;
}>;
export const journeyDallas14: Readonly<{
  id: 'journey-dallas-14'; cityId: 'dallas'; name: 'SURPRISE ATTACK'; chapter: 'SKY HUNTERS';
  timeLimitMs: 180000; difficulty: 'EASY'; firstClearCredits: 1800; startAirportId: 'love';
  enemyAircraft: 'trainer'; enemyLivery: 'bluejay-crimson-red-gold'; enemyHealth: 300;
  enemyAltitude: 2400; aggressionDistance: 30000; patrolRadius: 4500; cruiseSpeed: 460;
  warningMs: 5000; rearApproachMs: 18000; enemySpawn: Readonly<{ x: number; z: number }>;
}>;
export const journeyDallas15: Readonly<{
  id: 'journey-dallas-15'; cityId: 'dallas'; name: 'HOT PURSUIT'; chapter: 'SKY HUNTERS';
  firstClearCredits: 1950; startAirportId: 'addison'; bossName: 'ESCAPING MAMMOTH'; bossHealth: 300;
  timeLimitMs: 180000; difficulty: 'MEDIUM'; enemyAircraft:'cargo'; enemyLivery:'mammoth-sand'; enemyAltitude:2400;
  enemySpawn:Readonly<{x:number;z:number}>; cruiseSpeed:420; threatDistance:30000; arrivalRadius:1950;
  escapeRoute:readonly Readonly<{x:number;z:number}>[];
}>;
export const journeyDallas16: Readonly<{
  id:'journey-dallas-16';cityId:'dallas';name:'DOUBLE THREAT';chapter:'SKY HUNTERS';
  firstClearCredits:2100;startAirportId:'love';timeLimitMs: 210000; difficulty: 'HARD';enemyHealth:300;aggressionDistance: number;
  enemies:readonly Readonly<{aircraft:'privateJet'|'trainer';livery:string;x:number;z:number;altitude:number}>[];
  gates: readonly { x: number; z: number; altitude: number; radius: number }[];
}>;
export const journeyDallas17:Readonly<{
  id:'journey-dallas-17';cityId:'dallas';name:'IRON HUNTER';chapter:'SKY HUNTERS';firstClearCredits:2250;
  startAirportId:'love';timeLimitMs: 240000; difficulty: 'VERY HARD';enemyAircraft:'cargo';enemyLivery:'mammoth-desert-sand';enemyHealth:300;
  enemyAltitude:2400;aggressionDistance: number;patrolRadius:6000;cruiseSpeed:400;enemySpawn:Readonly<{x:number;z:number}>;
  maxSimultaneousShooters: 2;
  enemies: readonly Readonly<{aircraft:'cargo'|'privateJet'|'trainer';livery:string;name:string;level:'HARD'|'VERY_HARD';health:200|300;x:number;z:number;altitude:number}>[];
}>;
export const journeyDallas18: Readonly<{
  id: 'journey-dallas-18'; cityId: 'dallas'; name: 'FINAL SHOWDOWN'; chapter: 'SKY HUNTERS'; firstClearCredits: 2400;
  startAirportId: 'love'; timeLimitMs: 270000; difficulty: 'LEGENDARY'; enemyAircraft: 'fighter'; enemyLivery: 'firehawk-stealth-gray'; enemyHealth: 300;
  enemyAltitude: 2700; aggressionDistance: number; patrolRadius: 7500; cruiseSpeed: 600;
  enemySpawn: Readonly<{x:number;z:number}>; enemyDamage: 20; shotIntervalMs: 750; burstShots: 2; burstPauseMs: 2000;
  maxSimultaneousShooters: 2;
  enemies: readonly Readonly<{aircraft:'fighter'|'privateJet'|'trainer';livery:string;name:string;level:'LEGENDARY'|'VERY_HARD';health:300|200;x:number;z:number;altitude:number}>[];
}>;
export const journeyDallas19: Readonly<{
  id: 'journey-dallas-19'; cityId: 'dallas'; name: 'FINAL MONSTER BATTLE'; chapter: 'LEGENDARY SKIES';
  firstClearCredits: 4000; startAirportId:'love'; runwayStart:true; prepareMs: 0; timeLimitMs: 360000; difficulty: 'LEGENDARY'; bossHealth: 6000; maxVolleyDamage: 75;
  monster: Readonly<{ x: number; z: number; height: number }>;
  airborneSpawn: Readonly<{ x: number; z: number; altitude: number; heading: number; speed: number }>;
}>;
export const journeyDallas20: Readonly<{
  id: 'journey-dallas-20'; cityId: 'dallas'; name: 'MONSTER STRIKES'; chapter: 'LEGENDARY SKIES';
  firstClearCredits: 2700; startAirportId: 'love'; runwayStart:true; timeLimitMs: 360000;prepareMs:0;bossHealth:700;monster:Readonly<{x:number;z:number;height:1920}>;airborneSpawn:typeof journeyDallas19.airborneSpawn;
  gates: readonly { x: number; z: number; altitude: number; radius: number;
    normalX: number; normalY: number; normalZ: number }[];
}>;
export const journeyDallas21: Readonly<{
  id: 'journey-dallas-21'; cityId: 'dallas'; name: 'MONSTER HUNT'; chapter: 'LEGENDARY SKIES';
  prepareMs:0;timeLimitMs:360000;bossHealth:900;monster:typeof journeyDallas20.monster;airborneSpawn:typeof journeyDallas20.airborneSpawn;
  firstClearCredits: 2850; startAirportId: 'love'; alphaTerritoryId: 'addison';
  bravoTerritoryId: 'dallas-executive'; captureMs: 6000; transferMs: 120000;
}>;
export const journeyDallas22: Readonly<{
  id: 'journey-dallas-22'; cityId: 'dallas'; name: 'MONSTER SHOWDOWN'; chapter: 'LEGENDARY SKIES';
  startAirportId:'love';runwayStart:true;timeLimitMs:360000;bossHealth:1100;monster:typeof journeyDallas20.monster;
  firstClearCredits: 3000; prepareMs: 0; finishAirportId: 'dfw'; approachRestartZ: number;
  airborneSpawn: Readonly<{ x: number; z: number; altitude: number; heading: number; speed: number }>;
  gates: readonly { x: number; z: number; altitude: number; radius: number;
    normalX: number; normalY: number; normalZ: number }[];
}>;
export const journeyDallas23: Readonly<{
  id: 'journey-dallas-23'; cityId: 'dallas'; name: 'MONSTER PURSUIT'; chapter: 'LEGENDARY SKIES';
  prepareMs:0;timeLimitMs: 270000; difficulty: 'HARD'; bossHealth:3000; maxVolleyDamage: 50;monster:typeof journeyDallas20.monster;airborneSpawn:typeof journeyDallas20.airborneSpawn;
  firstClearCredits: 3150; startAirportId: 'love'; hunterHealth: 200;
  heartId: 'mission-23-repair-heart'; heartRadius: 115; hunterTwoDelayMs: 2500;
}>;
export const journeyDallas24: Readonly<{
  id: 'journey-dallas-24'; cityId: 'dallas'; name: 'LEGENDARY CHAMPIONSHIP'; chapter: 'LEGENDARY SKIES';
  firstClearCredits: 4000; startAirportId: 'love'; finishAirportId: 'dfw'; bossHealth: 300;
  gates: readonly { x: number; z: number; altitude: number; radius: number;
    normalX: number; normalY: number; normalZ: number }[];
}>;
export function journeyGatePlane(mission: Readonly<{ gates: readonly { x: number; z: number }[] }>, gateIndex: number):
  { normalX: number; normalZ: number } | null;
export function journeyGateCrossing(from: JourneyPoint, to: JourneyPoint, gateIndex: number, terrainHeight: number,
  mission?: typeof journeyDallas01 | typeof journeyDallas02 | typeof journeyDallas03 | typeof journeyDallas04 | typeof journeyDallas05 | typeof journeyDallas06 | typeof journeyDallas07 | typeof journeyDallas10 | typeof journeyDallas11 | typeof journeyDallas16 | typeof journeyDallas20 | typeof journeyDallas22 | typeof journeyDallas24): false | 'VALID' | 'TOO_HIGH';
export function crossesJourneyGate(from: JourneyPoint, to: JourneyPoint, gateIndex: number, terrainHeight: number): boolean;

export type JourneyCatalogSlot = Readonly<{ id: string; number: number; title: string; implementation: 'playable' | 'placeholder' }>;
export declare const journeyCatalog: readonly JourneyCatalogSlot[];
export declare const journeyMissionOrder: readonly string[];
export declare function journeyMissionSlot(missionId:string):number;

export const journeyDallas25: Readonly<Omit<typeof journeyDallas19,'id'|'name'|'chapter'|'firstClearCredits'|'timeLimitMs'|'bossHealth'|'monster'|'startAirportId'> & {id:'journey-dallas-25';name:'MONSTER ARRIVAL';chapter:'CITY DEFENDERS';firstClearCredits:2550;startAirportId:'love';timeLimitMs:360000;bossHealth:500;monster:Readonly<{x:number;z:number;height:960}>}>;

export function isMonsterJourneyMission(missionId?:string):boolean;

export const journeyCaptureBlockedPercent: 95;
export const journeyDallasCapture01: Readonly<{
  id: 'journey-dallas-capture-01'; cityId: 'dallas'; name: 'CAPTURE 1 TERRITORY';
  runwayStart: true; startAirportId: 'dfw';
  objective: string;
  territoryId: string; territoryIds: readonly ['las-colinas']; captureDurationMs: 15000; timeLimitMs: 150000; difficulty: 'MEDIUM'; firstClearCredits: 500;
  holdDurationMs: 0; guardianLevel:'EASY';hunterLevels:readonly ['EASY'];
  guardianRespawnMs:30000;hunterRespawnMs:30000; opponentCount: 2; opponentNames: readonly ['Noodle','Pickle'];
  owners: readonly [Readonly<{territoryId:'las-colinas';aircraft:'fighter';name:'Noodle';initiallyOwned:false}>];
  airborneSpawn: Readonly<{x:number;z:number;altitude:number;heading:number;speed:number}>;
}>;

export const journeyDallasAirportHop01: Readonly<{
  id: 'journey-dallas-airport-hop-01'; cityId: 'dallas'; name: 'AIRPORT HOP'; difficulty: 'MEDIUM';
  objective: string;
  startAirportId: 'dfw'; firstAirportId: 'love'; finishAirportId: 'addison';
  timeLimitMs: 480000; firstClearCredits: 750;
}>;

export const journeyDallasSharpshooter01: Readonly<{
 id:'journey-dallas-sharpshooter-01';cityId:'dallas';name:'SKY SHARPSHOOTER';
 objective:'SHOOT down 6 TARGETS';timeLimitMs: 150000; difficulty: 'EASY';firstClearCredits:800;
 targetHealth:25;targetCount:number;targetRadius:220;
 airborneSpawn:Readonly<{x:number;z:number;altitude:number;heading:number;speed:number}>;
}>;

export const journeyDallasSharpshooter02: Readonly<Omit<typeof journeyDallasSharpshooter01,'id'|'name'|'timeLimitMs'|'difficulty'|'objective'|'firstClearCredits'> & {
 id:'journey-dallas-sharpshooter-02';name:'MOVING TARGETS';objective:string;firstClearCredits:950;
  timeLimitMs: 255000; difficulty: 'EASY';
}>;
export const journeyDallasSharpshooter03: Readonly<Omit<typeof journeyDallasSharpshooter01,'id'|'name'|'objective'|'firstClearCredits'|'difficulty'|'timeLimitMs'> & {
 id:'journey-dallas-sharpshooter-03';name:'DOUBLE TROUBLE';objective:string;timeLimitMs: 270000; difficulty: 'MEDIUM';firstClearCredits:1100;
}>;
export const journeyDallasSharpshooter04: Readonly<Omit<typeof journeyDallasSharpshooter01,'id'|'name'|'objective'|'firstClearCredits'|'difficulty'|'timeLimitMs'> & {
 id:'journey-dallas-sharpshooter-04';name:'PRECISION FIRE';objective:string;timeLimitMs: 240000; difficulty: 'HARD';firstClearCredits:1250;
}>;
export const journeyDallasSharpshooter05: Readonly<Omit<typeof journeyDallasSharpshooter01,'id'|'name'|'objective'|'firstClearCredits'|'difficulty'|'timeLimitMs'> & {
 id:'journey-dallas-sharpshooter-05';name:'TARGET MASTER';objective:string;timeLimitMs: 450000; difficulty: 'MEDIUM';firstClearCredits:1500;
}>;
export function journeySharpshooterMission(id:string|undefined): typeof journeyDallasSharpshooter01 | typeof journeyDallasSharpshooter02 | typeof journeyDallasSharpshooter03 | typeof journeyDallasSharpshooter04 | typeof journeyDallasSharpshooter05 | undefined;

export const journeyDallasCoinHunt01: Readonly<{
 id:'journey-dallas-coin-hunt-01'; cityId:'dallas'; name:string;
 objective:string; timeLimitMs: 120000; difficulty: 'BONUS'; firstClearCredits:number; coinCount:number;
 creditsPerCoin:number; pickupRadius:number;
 airborneSpawn:Readonly<{x:number;z:number;altitude:number;heading:number;speed:number}>;
}>;

export const journeyDallasTwinHunters01: Readonly<{
  id: 'journey-dallas-twin-hunters-01'; cityId: 'dallas'; name: 'TWIN HUNTERS';
  runwayStart: true; startAirportId: 'love';
  objective: string; timeLimitMs: 240000; difficulty: 'MEDIUM'; firstClearCredits: 1500; enemyHealth: 300; aggressionDistance: number;
  airborneSpawn: Readonly<{x:number;z:number;altitude:number;heading:number;speed:number}>;
  enemies: readonly Readonly<{aircraft:'trainer'|'privateJet';livery:string;name:string;level:'MEDIUM';fireDelayMs:number;x:number;z:number;altitude:number}>[];
}>;
export function journeyCrossfireMission(missionId: string | undefined): typeof journeyDallasMostWantedSurvival01 | typeof journeyDallasTwinHunters01 | typeof journeyDallas16 | undefined;

export const journeyDallasTerritoryDefense01: Readonly<{
 id:'journey-dallas-territory-defense-01';cityId:'dallas';name:'CAPTURE 2 TERRITORIES';objective:string;territoryId:'las-colinas';
 territoryIds:readonly ['las-colinas','love-field'];holdDurationMs:0;opponentCount:4;guardianLevel:'EASY';hunterLevels:readonly ['EASY', 'HARD'];
  guardianRespawnMs:60000;hunterRespawnMs:45000;
 opponentNames:readonly ['Noodle','Patty','Pickle','Boop'];
 owners:readonly [
  Readonly<{territoryId:'las-colinas';aircraft:'fighter';name:'Noodle';initiallyOwned:false}>,
  Readonly<{territoryId:'love-field';aircraft:'privateJet';name:'Patty';initiallyOwned:false}>
 ];
 runwayStart:true;startAirportId:'dfw';captureDurationMs:15000;
 defenseDurationMs:60000;enemyCaptureDurationMs:60000;timeLimitMs: 225000; difficulty: 'HARD';firstClearCredits:1700;
 airborneSpawn:Readonly<{x:number;z:number;altitude:number;heading:number;speed:number}>;
 enemyAircraft:'privateJet';enemyLivery:string;enemyHealth:300;enemySpawn:Readonly<{x:number;z:number}>;
 enemyAltitude:1000;cruiseSpeed:420;aggressionDistance: number;fireDelayMs:0;
}>;

export const journeyDallasAceIntercept01: Readonly<{
  id: 'journey-dallas-ace-intercept-01'; cityId: 'dallas'; name: 'ACE INTERCEPT'; chapter: 'SKY COMMANDER';
  runwayStart: true; startAirportId: 'dfw';
  timeLimitMs: 240000; difficulty: 'HARD'; firstClearCredits: 2150; objective: 'Destroy the enemy Firehawk!';
  enemyAircraft: 'fighter'; enemyLivery: 'firehawk-stealth-gray'; enemyHealth: 350; escapeHealth: 175;
  fireDelayMs: 6000; aggressionDistance: number; dogfightRadius: 10000; cruiseSpeed: 650;
  escapeCruiseSpeed: 750; escapeMaxSpeed: 850; arrivalRadius: 650;
  airborneSpawn: Readonly<{x: -20000; z: -25000; altitude: 1100; heading: -0.432; speed: 650}>;
  enemySpawn: Readonly<{x: -17000; z: -18500; altitude: 1200; heading: 2.709}>;
  escapeRoute: readonly Readonly<{x: number; z: number}>[];
}>;

export const journeyDallasCaptureThree01: Readonly<{
  id: 'journey-dallas-capture-three-01'; cityId: 'dallas'; name: 'CAPTURE 3 TERRITORIES';
  runwayStart: true; startAirportId: 'dfw';
  chapter: 'SKY COMMANDER'; timeLimitMs: 270000; difficulty: 'HARD'; firstClearCredits: 2250;
  objective: string; captureDurationMs: 15000;
  holdDurationMs:0;guardianLevel:'HARD';hunterLevels:readonly ['EASY', 'EASY'];
  guardianRespawnMs:90000;hunterRespawnMs:75000;opponentCount:5;
  opponentNames:readonly ['Noodle','Patty','Goop','Pickle','Boop'];
  owners:readonly [...typeof journeyDallasTerritoryDefense01.owners,
    Readonly<{territoryId:'downtown';aircraft:'privateJet';name:'Goop';initiallyOwned:false}>];
  territoryIds: readonly ['las-colinas','love-field','downtown'];
  airborneSpawn: Readonly<{x: -58000; z: -28050; altitude: 900; heading: number; speed: 650}>;
}>;
export function journeyTerritoryCaptureMission(id: string | undefined): typeof journeyDallasCapture01 | typeof journeyDallasTerritoryDefense01 | typeof journeyDallasCaptureThree01 | typeof journeyDallasTerritoryHold01 | typeof journeyDallasTerritoryDomination01 | undefined;
export function journeyCaptureTerritoryId(id: string | undefined, stage?: number): string | undefined;

export const journeyDallasMostWantedSurvival01: Readonly<{
  id: 'journey-dallas-most-wanted-survival-01'; cityId: 'dallas'; name: 'MOST WANTED SURVIVAL'; chapter: 'SKY COMMANDER'; difficulty: 'VERY HARD';
  timeLimitMs: 120000; firstClearCredits: 2600; objective: 'Survive until the timer reaches zero!';
  replacementDelayMs: 15000; boundaryGraceMs: 10000; enemyHealth: 300; aggressionDistance: number; startAirportId: 'dfw'; gates: readonly never[];
  airborneSpawn: Readonly<{x: -28000; z: -22000; altitude: 1100; heading: number; speed: 650}>;
  bounds: Readonly<{minX: -61000; maxX: 3000; minZ: -54000; maxZ: 10000}>;
  enemies: readonly [
    Readonly<{aircraft:'fighter';livery:'firehawk-stealth-gray';level:'HARD';health:300;fireDelayMs:8000;x:-31800;z:-17100;altitude:100}>,
    Readonly<{aircraft:'privateJet';livery:'nightowl-sunset-red';level:'MEDIUM';health:250;fireDelayMs:10000;x:-23200;z:-26600;altitude:-100}>
  ];
}>;

export const journeyDallasTerritoryHold01: Readonly<Omit<typeof journeyDallasCaptureThree01,'id'|'name'|'timeLimitMs'|'difficulty'|'firstClearCredits'|'territoryIds'|'captureDurationMs'|'opponentNames'|'hunterLevels'|'guardianRespawnMs'|'hunterRespawnMs'|'opponentCount'|'owners'> & {
 territoryIds:readonly ['las-colinas','love-field','downtown','trinity-corridor'];id:'journey-dallas-territory-hold-01';name:'CAPTURE 4 TERRITORIES';objective:string;firstClearCredits:2500;
 captureDurationMs:15000;guardianLevel:'HARD';hunterLevels:readonly ['HARD', 'HARD'];
  guardianRespawnMs:135000;hunterRespawnMs:105000;opponentCount:6;
 opponentNames:readonly ['Noodle','Patty','Goop','Nose','Pickle','Boop'];
 owners:readonly [...typeof journeyDallasCaptureThree01.owners,
   Readonly<{territoryId:'trinity-corridor';aircraft:'cargo';name:'Nose';initiallyOwned:false}>];
  timeLimitMs: 330000; difficulty: 'VERY HARD';
}>;
export function journeyCompetitiveCaptureMission(id:string|undefined):typeof journeyDallasCapture01|typeof journeyDallasTerritoryDefense01|typeof journeyDallasCaptureThree01|typeof journeyDallasTerritoryHold01|typeof journeyDallasTerritoryDomination01|undefined;

export const journeyDallasTerritoryDomination01: Readonly<Omit<typeof journeyDallasTerritoryHold01,'id'|'name'|'timeLimitMs'|'firstClearCredits'|'territoryIds'|'opponentNames'|'hunterLevels'|'guardianRespawnMs'|'hunterRespawnMs'|'opponentCount'|'owners'> & {
 id:'journey-dallas-territory-domination-01';name:'CAPTURE 6 TERRITORIES';objective:string;timeLimitMs: 450000; difficulty: 'VERY HARD';firstClearCredits:3000;holdDurationMs:0;guardianLevel:'HARD';hunterLevels:readonly ['HARD', 'HARD', 'HARD'];
  guardianRespawnMs:225000;hunterRespawnMs:180000;opponentCount:9;opponentNames:readonly string[];
 ownershipColors:Readonly<{pilot:string;opponents:readonly string[]}>;
 territoryIds:readonly ['love-field','trinity-corridor','white-rock','las-colinas','downtown','addison'];
 owners:readonly Readonly<{territoryId:string;aircraft:'trainer'|'fighter'|'privateJet'|'cargo';name:string;initiallyOwned:boolean}>[];
}>;
