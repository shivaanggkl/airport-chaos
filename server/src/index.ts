import { staticAsset } from './static-assets.js';
import { GameplayCapacity } from './gameplay-capacity.js';
import { ServiceMonitor, validMonitorToken } from './service-monitor.js';
import { realtimeClose } from '../../shared/realtime-connection.mjs';
import { deliverFrame } from './socket-delivery.js';
import { startStagingCapacity, type CapacityCounters } from './staging-capacity.js';
import { DeploymentDrain } from './deployment-drain.js';
import { pausePath, releaseControl, standby } from './release-snapshot.js';
import { releaseRevision } from './staging-cutover.js';
import { scheduleDatabaseBackup } from './database-schedule.js';
import { migrateDatabase } from './database-migration.js';
import { territoryDeparture, territoryDeparturePose, territoryDepartureTakeoffMs, territoryDepartureDurationMs } from '../../shared/territory-departure.mjs';
import { enforceCaptureAssignments, advanceCaptureCompetition, advanceCaptureRespawn, captureRespawnDelay, newCaptureCompetition, releaseCaptureActor, type CaptureActor, type CaptureCompetition, type CaptureOpponent } from './capture-competition.js';
import { defeatSurvivalHunter, insideSurvivalArea, survivalOutcome, survivalReplacement, survivalSteering, type SurvivalHunter, type SurvivalState } from './most-wanted-survival.js';
import { dallasCoinTrail } from '../../shared/collectible-trail.mjs';
import { coinTrailAltitude } from './coin-hunt.js';
import { sharpshooterTargetPose, type SharpshooterTarget } from '../../shared/sharpshooter-target.mjs';
import { createSharpshooterTargets, sharpshooterHitFraction } from './sharpshooter-target.js';
import { territoryCaptureProgress, territoryCaptureFlightEligible, territoryCaptureCeilingAgl } from '../../shared/city-territories.mjs';
import { journeyMissionOrder } from '../../shared/journey-mission.mjs';
import { maxRealtimePayload, RealtimeBudget, validRealtimeMessage } from './realtime-security.js';
import { PlayerSockets } from './player-sockets.js';
import {loadDallasCombatBuildings} from './dallas-building-occlusion.js';
import {queryBuildings} from './collision-buildings.js';
import {dallasElevationAt} from './dallas-elevation.js';
import {createPursuitWarlordEncounter} from './pursuit-warlord.js';
import {createShowdownWarlordEncounter} from './showdown-warlord.js';
import {createHuntingWarlordEncounter} from './hunting-warlord.js';
import {createStationaryWarlordEncounter} from './stationary-warlord.js';
import {createFinalWarlordEncounter} from './final-warlord.js';
import { finalShowdownFireReady, recordFinalShowdownShot, type FinalShowdownBurst } from './final-showdown.js';
import { planOpponentTactics, recordOpponentShot, recordOpponentHit, recordOpponentDamage, shiftOpponentTactics } from './opponent-tactics.js';
import { createOpponent, hasClientOpponentOverride, opponentAim, opponentReactionReady, type OpponentRuntime } from './opponent.js';
import { enemyAiLevels } from '../../shared/enemy-ai.mjs';
import { ambushApproach, ambushCanFire, ambushCruiseSpeed, type AmbushState } from './surprise-attack.js';
import { advanceHunterFlight, hunterFlightIntercept, hunterBallisticSolution, hunterObservedPosition } from './hunter-flight.js';
import { isMonsterJourneyMission } from '../../shared/journey-mission.mjs';
import {milwaukeeTerrainHeight} from '../../shared/milwaukee-terrain.mjs';
import {PortalTransitionStore,type PortalFlight} from './portal-transitions.js';
import {portalForCity,portalExit,sweptPortalCrossing,portalModeAllowed,portalRules,type PortalPose,type PortalGate} from '../../shared/intercity-portals.mjs';
import { assaultObservedTurn, assaultShotDirection, AirAssaultEncounter, AirAssaultRewards } from './air-assault.js';
import { airAssaultRules, type AssaultEnemy, type AssaultSnapshot } from '../../shared/air-assault.mjs';
import { CombatSpatialIndex } from './combat-spatial-index.js';
import { CombatProjectileBudget } from './combat-projectile-budget.js';
import {transportPose,transportTuning,transportFootprintRadius,transportLockParts} from '../../shared/giant-incoming.mjs';
import { aircraftHitRadii, remoteAircraftCollisionRadius, remoteAircraftContactRadius, remoteAircraftScale, remoteAircraftVisualScale } from '../../shared/remote-aircraft-visual-rules.mjs';
import {createTransportEncounter,transportBuildingCoverage,transportAltitude,transportImpact,transportAircraftImpact,transportHullImpact,transportFortressImpact,transportFortressTarget,transportFortressAimTarget,transportProjectileDisposition,stepTransportEncounter,type TransportEncounter} from './giant-incoming.js';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { createReadStream, lstatSync, readFileSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket, { WebSocketServer } from 'ws';
import { publicPilotAliases } from './public-pilot-names.js';
import { PlayerProfileStore, normalizePilotName, type LegacyProfileImport, type ObjectiveActivity, type ObjectiveUpdate, type PlayerProfile, type ProfileProgress, type WeeklyLeaderboardCategory } from './player-profiles.js';
import type { XpAwardResult } from './pilot-xp-ledger.js';
import { PilotProfileSummaryStore } from './pilot-profile-summary.js';
import { cityDisplayNames } from '../../shared/city-display-names.mjs';
import { cityRegistry, cityCapabilities, routeDefinition, nearestCityAirport } from '../../shared/city-registry.mjs';
import { DALLAS_WORLD_SCALE } from '../../shared/dallas-world-scale.mjs';
import { cityDiscoveries } from '../../shared/city-discoveries.mjs';
import { aircraftPresentationMuzzleSockets } from '../../shared/aircraft-presentation-scale.mjs';
import { primaryTerritoryAt, territoriesForCity, territoryContains, territoryMembershipTransition, type CityTerritory } from '../../shared/city-territories.mjs';
import { missionForCity, missionsForCity, type CityMission } from '../../shared/city-missions.mjs';
import { advanceMission, initializeMissionAttempt, type MissionSignal } from './mission-engine.js';
import { bankGateCrossing, challengeForCity } from '../../shared/city-challenges.mjs';
import { publicStoreCatalog } from '../../shared/store-catalog.mjs';
import { journeyDallasMostWantedSurvival01, journeyDallasCaptureThree01, journeyDallasTerritoryHold01, journeyDallasTerritoryDomination01, journeyCompetitiveCaptureMission, journeyTerritoryCaptureMission, journeyCaptureTerritoryId, journeyGateCrossing, journeyDallasTerritoryDefense01, journeyDallasTwinHunters01, journeyCrossfireMission, journeyDallasCoinHunt01, journeySharpshooterMission, journeyDallasSharpshooter01, journeyDallasSharpshooter02, journeyDallasSharpshooter03, journeyDallasSharpshooter04, journeyDallasSharpshooter05, journeyDallasAirportHop01, journeyDallasCapture01, journeyDallas01, journeyDallas02, journeyDallas03, journeyDallas04, journeyDallas05, journeyDallas06, journeyDallas07, journeyDallas08, journeyDallas09, journeyDallas10, journeyDallas11, journeyDallas12, journeyDallas13, journeyDallas14, journeyDallas16, journeyDallas17, journeyDallas18, journeyDallas25, journeyDallas19, journeyDallas20, journeyDallas21, journeyDallas22, journeyDallas23, journeyDallas24 } from '../../shared/journey-mission.mjs';
import { reinforcementApproachPoint } from './reinforcement-approach.js';
import {monsterBuildingCoverage,segmentBlockedByBuildings} from './monster-arrival.js';
import {createStrikingWarlordEncounter} from './striking-warlord.js';
import {stepM19,disposeM19,permittedM19Damage,type M19Encounter} from './m19-titan.js';
import { monsterHandSwipe } from '../../shared/monster-hand-swipe.mjs';
import { journeyCategorySlot, journeyCategorySlots, journeyDisplayGroups } from '../../shared/journey-categories.mjs';
import { authorizedJourneyAirborneSpawn } from './journey-airborne-spawn.js';
import { journeyFormationStatus, type FormationStatus } from '../../shared/journey-formation.mjs';
import { excludesFocusedBotInteraction, missionFocusForAttempt } from '../../shared/mission-focus.mjs';
import { journeyInteractionExcluded } from './journey-isolation.js';
import { boundJourneyHunterPoint, dallasEscortSteeringTarget, insideDallasEscortAirspace, insideJourneyHunterArena, journeyHunterSteeringTarget, keepDallasEscortInside, keepJourneyHunterInside } from './journey-hunter-airspace.js';
import { aceDamageAuthorized } from './journey-ace.js';
import { CrossfireFireCoordinator } from './journey-crossfire.js';
import { rearGuardShouldRejoin, createRearGuardFireState, finalInterceptEscortsCleared, rearGuardTakeoff, rearGuardShooter, rearGuardShotResolved, rearGuardReinforcementsJoined, shouldBeginReinforcements, type RearGuardFireState } from './rear-guard-fire.js';
import { JOURNEY_PAUSE_LIMIT_MS, JourneyAttemptStore, type JourneyAttempt } from './journey-attempts.js';
import { localJourneyQaUnlockEnabled, stagingJourneyQaPilotUnlockEnabled, stagingJourneyQaUnlockEnabled } from './staging-journey-qa.js';
import { observedChampionshipTouchdown } from './championship-landing.js';
import { aircraftGroundOffset, airportForCity, cityAirports } from '../../shared/city-airports.mjs';
import { maxHealthForAircraft } from '../../shared/aircraft-health.mjs';
import { earnedRankDefinitions, PILOT_LEVEL_CAP, utcDayId } from '../../shared/pilot-progression.mjs';
import { landingGradeForScore, landingPrecisionScore } from '../../shared/landing-scoring.mjs';
import { aircraftFlightEnvelope, playerFlightEnvelope } from '../../shared/aircraft-flight-envelope.mjs';
import { dallasDisplayNames as place } from '../../shared/dallas-display-names.mjs';
import { repairsForCity } from '../../shared/city-repairs.mjs';
import { creditReceipt } from '../../shared/credit-receipts.mjs';
import { isPrecisionLanding } from '../../shared/stunt-rules.mjs';
import { nearMissCrossing, StuntEvidence } from './stunt-evidence.js';
import { projectileImpactFraction } from '../../shared/projectile-collision.mjs';
import { AIM_ENVELOPE, AIM_SWITCH_MARGIN, COMBAT_RANGE, botFireIntervalMs, fireIntervalMs, nextFireDelayMs, projectileDamageForAircraft, aimTargetScore, aimGoal, biasAim, stepAim, interpolateAim, insideDynamicLock, localFiringDirection, ballisticShotSpeed, PROTOCOL_VERSION } from '../../shared/protocol.mjs';
import { startPush } from './push-runtime.js';
import { AnalyticsStore, analyticsDeployment, validAdminPassword, type AnalyticsContext, type AnalyticsEventName } from './analytics.js';
import { parseClientIntent } from './analytics-catalog.js';
import { FirehawkPayments } from './firehawk-payments.js';
import { localQaEnabled, serverConfiguration, testerCodeHash as configuredTesterCodeHash } from './release-config.js';
import { SkyTokenPayments } from './sky-token-payments.js';
import { NativePurchaseLedger, NativePurchaseVerifier, googleNotificationToken, googleSkyTokenNotification, googleVoidedPurchaseNotification, type NativePurchaseProvider } from './native-purchases.js';
import { PilotSessionStore, normalizeAccountEmail, shouldReplaceRealtimeConnection, type SessionIdentity } from './session-auth.js';
import { checkGoogleDeployment, createAuthorizationUrl, exchangeAndVerifyProviderCode, verifyAndRevokeForDeletion, nativeProviderConfig, pkceChallenge, providerConfig, verifyNativeProviderToken, type NativeAuthPlatform, type OAuthProvider } from './oauth-providers.js';
import { allowedOAuthReturn, isAppleOAuthFormPostCallback, matchesOAuthState, oauthStateCookie, rejectsApiRequestOrigin, sameOriginJsonRequest, sameProfileWriter } from './auth-request-security.js';
import { applyCors, isNativeAppOrigin, isTrustedRequestOrigin, nativePlatformForOrigin } from './request-origin.js';
import { acceptedFlightMs, scoringSpeedScale, validateClientRotation, validateClientTransform } from './transform-validation.js';
import { boostJitterAllowance, boostVelocityCap, restoreBoost, validateBoost, type BoostReserve } from './boost-validation.js';
import { policyPage } from './legal-pages.js';
import { firehawkProduct } from '../../shared/aircraft-economy.mjs';
import { skyTokenPack, skyTokenPacks, type SkyTokenPackId } from '../../shared/sky-token-economy.mjs';
import { cosmeticCatalog } from '../../shared/cosmetics.mjs';
import { advanceCargoRush, canCompleteLandingChaosEvent } from '../../shared/chaos-event-rules.mjs';
import { BoundedRateLimiter, trustedClientIp, type RateLimitRule } from './rate-limiter.js';
import { SponsorshipInquiryStore, validateSponsorshipInquiry } from './sponsorship-inquiries.js';
import { SponsorshipManagementStore } from './sponsorship-management.js';
import { SponsorshipDelivery, SponsorshipReportStore, disabledSponsorGates, sponsorDeliveryGates, sponsorReportReasons } from './sponsorship-delivery.js';
import { publicSponsorshipEnabled } from '../../shared/advertising-packages.mjs';
import { SponsorshipMeasurementStore, sponsorMeasurementEnabled, validSponsorEvent } from './sponsorship-measurement.js';
import { TrialNetworkGuard } from './trial-network-guard.js';
import { launchAircraft, ownsFirehawk, trialExpired, trialMissionGrace } from './firehawk-trial-flight.js';
import { tutorialLandingApproach, tutorialStepPrerequisitesResolved, tutorialSteps, type TutorialLessonStep, type TutorialStepStatus } from '../../shared/tutorial-flight-rules.mjs';
import { trainingSlideIds } from '../../shared/training-slides.mjs';
import { AdMobSsvVerifier, RewardedAdStore, type RewardedAdClientEvent } from './rewarded-ads.js';
import { ReferralFlightTracker } from './referral-flight.js';
import { SkyDuelStore, type DuelOutcome } from './sky-duel-store.js';
import {skyDuelOnlineCount} from './sky-duel-presence.js';
import { closestDuelOpponent, type DuelQueueEntry } from './sky-duel-matchmaking.js';
import { duelAbsenceExpired, duelReconnectMs, duelTimeoutWinner, duelScoreWinner } from './sky-duel-rules.js';
import { competitiveAircraftType, competitiveModes, usesCompetitiveAircraft } from '../../shared/competitive-modes.mjs';
import { skyDuelAirportIds, skyDuelArenaCenter, skyDuelRunwaySpawn } from './sky-duel-spawn.js';

type AircraftType = 'trainer' | 'privateJet' | 'cargo' | 'fighter';
type CityId = 'milwaukee' | 'dallas';
type PlayerLifeState = 'alive' | 'destroyed' | 'respawning';
type PlayerRosterStatus = 'flying' | 'onGround' | 'destroyed' | 'respawning' | 'spawnSafe';

type Transform = {
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number };
  aircraftType: AircraftType;
};

type PlayerState = Transform & {
  npcOpponent?: OpponentRuntime;
  boostReserve?: BoostReserve;
  lastBoostInputMs?: number;
  pilotId: string;
  accountId?: string;
  sessionTokenHash?: string;
  flightTab?: string;
  trainingEnded?: boolean;
  profile: PlayerProfile;
  trialFlight?: boolean;
  entityType: 'player';
  isBot: boolean;
  boostActive: boolean;
  cityId: CityId;
  timePreset?: 'day' | 'dusk' | 'evening';
  lastDiscoveryCheckAt?: number;
  displayName: string;
  // Generated once per human admission for peer-facing packets only.
  // Private profile sync and tied-score ordering still use displayName.
  readonly publicAlias?: string;
  score: number;
  health: number;
  lifeState: PlayerLifeState;
  hasRespawnTransform: boolean;
  lastFireAt: number;
  nextPlayerFireAt?: number;
  spawnProtectedUntil: number;
  lockedTargetId?: string;
  assistedAim?: { x: number; y: number; updatedAt: number; targetId?: string };
  recentShotIds?: Set<string>;
  acceptedStateSequence?: number;
  aimSamples?: Array<{ id: number; x: number; y: number; at: number; targetId?: string; rotation?: Vector3 }>;
  aimSequence?: number;
  velocity: Vector3;
  lastStateAt: number;
  lastNetworkStateAt?: number;
  lastAcceptedPosition: Vector3;
  stuntEvidence?: StuntEvidence;
  nearMissRequestAt?: number;
  lastAcceptedTransformAt: number;
  chaosQaEnabled: boolean;
  tutorialMode: boolean;
  competitiveFlight?: boolean;
  skyDuelMode?: boolean;
  soloExploreMode?: boolean;
  freeFlyMode?: string;
  portalTransit?: boolean;
  portalCrossedAt?: number;
  portalPersistAt?: number;
  airAssaultId?: string;
  airAssaultOwnerId?: string;
  airAssaultTurnRate?: number;
  skyDuelMatchId?: string;
  skyDuelPractice?: boolean;
  skyDuelPracticeRespawnAt?: number;
  skyDuelPracticeOwnerId?: string;
  milwaukeeBotsProvoked?: boolean;
  trainingOwnerId?: string;
  selectionRevision?: number;
  spawnSlot?: number;
  lastEquipRequestId?: number;
  territoryIds: Set<string>;
  journeySurvivalAttemptId?:string;
  journeyDefenseRejectedAt?:number;
  distanceXpMeters?: number;
  lastDistancePersistAt?: number;
  missionDistanceMeters?: number;
  missionLastFlightAt?: number;
  bot?: BotRuntime;
};

type BotPersonality = 'explorer' | 'racer' | 'hunter' | 'casual';
type BotPhase = 'spawn' | 'taxi' | 'takeoff' | 'cruise' | 'activity' | 'land' | 'approach' | 'attackPass' | 'extend' | 'reposition' | 'respawn';
type BotRuntime = {
  personality: BotPersonality;
  opponent?: OpponentRuntime;
  lastCombatBroadcastAt?: number;
  expertControl?: boolean;
  journeyAttemptId?: string;
  journeyDallasEntered?: boolean;
  journeyCaptureSlot?: number;
  journeyTargetPlayerId?: string;
  journeyProvoked?: boolean;
  journeyFirstFireAt?: number;
  journeyLeader?: boolean;
  journeyAce?: boolean;
  journeyTerritoryDefense?: boolean;
  journeyFirstContact?: boolean; // Server-owned airborne combat encounter.
  journeyContactOrdinal?: 1 | 2 | 3 | 4;
  journeyIronHunter?: boolean;
  journeySurpriseAttack?: boolean;
  ambush?: AmbushState;
  flightAltitude?: number;
  terrainAltitude?: number;
  journeyCrossfire?: boolean;
  journeyCrossfireMissionId?: string;
  journeySurvivalSlot?: 0 | 1;
  journeyCrossfireSide?:-1|1;
  journeyRearGuardEscort?: 1 | 2 | 3 | 4;
  journeyEscortMissionId?: string;
  escortReturnUntil?: number;
  journeyFinalShowdown?: boolean;
  finalShowdownBurst?: FinalShowdownBurst;
  journeyBreakout?: boolean;
  journeyDoubleOrdinal?: 1 | 2;
  journeyLegendary?: boolean;
  journeyPilotOutside?: boolean;
  journeyReturnGraceUntil?: number;
  phase: BotPhase;
  route: Vector3[];
  routeIndex: number;
  speed: number;
  desiredSpeed: number;
  nextDecisionAt: number;
  nextFireAt: number;
  respawnAt: number;
  homeAirportIndex: number;
  combatTargetId?: string;
  combatWaypoint?: Vector3;
  combatPhaseUntil: number;
  combatWaypointRefreshAt: number;
  attackFireAfter: number;
  combatTurnSign: -1 | 1;
  bankControl: number;
  attackShots?: number;
  noFireReason?: string;
  noFireLoggedAt?: number;
  blindZoneEscapeUntil: number;
  defenseTerritoryId?: string;
  defenseTargetId?: string;
  defenseReleaseAt?: number;
  defenseSpawned?: boolean;
};

type Vector3 = { x: number; y: number; z: number };
type ProjectileMode = 'ballistic';
type DynamicEventType = 'skyRush' | 'supplyDrop' | 'emergencyEscort' | 'cargoConvoy' | 'riskZone' | 'mostWanted' | 'aceIntercept' | 'vipEscort' | 'goldenSkyRun' | 'cityEmergency' | 'stormLanding' | 'fogApproach' | 'cargoRush' | 'soloAirportSprint';
type DynamicEventLifecycle = 'available' | 'active' | 'completed' | 'failed' | 'cooldown';
type EventRoutePoint = Vector3;
type CityEvent = {
  id: string;
  cityId: CityId;
  type: DynamicEventType;
  lifecycle: DynamicEventLifecycle;
  createdAt: number;
  activeAt: number;
  expiresAt: number;
  cooldownUntil: number;
  objective: EventRoutePoint;
  route: EventRoutePoint[];
  routeSpeed: number;
  eventRouteIds: string[];
  eventAircraftType?: AircraftType;
  eventCombatMode?: 'noncombat' | 'attackable';
  rare: boolean;
  bossHealth?: number;
  bossMaxHealth?: number;
  damageContribution: Map<string, number>;
  participants: Set<string>;
  progress: Map<string, number>;
  rewardsGiven: Set<string>;
  winnerId?: string;
  wantedPlayerId?: string;
  wantedStartedAt?: number;
  riskMode?: 'storm' | 'lowAltitude' | 'highAltitude' | 'downtownDanger';
  targetAirportId?: string;
  pickupAirportId?: string;
  riskRadius: number;
  goldenDrop: boolean;
  qaShortTimer: boolean;
  lastBroadcastAt: number;
};

type ChaosQaEvent = 'mostWanted' | 'supplyDrop' | 'goldenDrop' | 'skyRush' | 'stormRisk' | 'lowAltitudeRisk' | 'highAltitudeRisk' | 'downtownRisk' | 'aceIntercept' | 'vipEscort' | 'goldenSkyRun' | 'cityEmergency' | 'stormLanding' | 'fogApproach' | 'cargoRush' | 'soloAirportSprint';

type ProjectileState = {
  projectileId: string;
  ownerId: string;
  cityId: CityId;
  damage: number;
  position: Vector3;
  direction: Vector3;
  traveled: number;
  speed: number;
  mode: ProjectileMode;
  clientShotId?: string;
  privateAttemptId?: string;
  privateRecipientId?: string;
  skyDuelMatchId?: string;
  skyDuelPractice?: boolean;
  airAssaultId?: string;
};
type ActiveChallenge = { challengeId: string; cityId: CityId; startedAt: number; lastGateAt: number; gateIndex: number; gateRequestedAt?: number; rewarded: boolean };

const soloExploreMessages=new Set(['state','player','profileImport','profileProgress','equipAircraft','equipCosmetic','startFighterTrial','fighterTrialBoundary','landingIntent','respawn','analyticsEvent']);
const players = new Map<string, PlayerState>();
// A second socket or a replacement player object must inherit an active cooldown.
// The per-player copy also freezes with a paused mission.
const pilotFireDeadlines = new Map<string, number>();
const lastSentCredits = new Map<string, number>();
const repairCooldowns = new Map<string, number>();
const repairLastPosition = new Map<string, { x: number; y: number; z: number }>();
const airportRepairStays = new Map<string, { airportId: string; since: number }>();
const repairCheckMs = 500;
const repairBeaconCooldownMs = 90_000;
const repairHeartCooldownMs = 60_000;
const repairBeaconFraction = 0.45;
const airportRepairDelayMs = 4_000;
const repairAirportGroundSpeed = 8;
const repairAirportGroundAltitude = 45;
// The small (257x257) source grid is also needed for server-owned bot flight.
// Sample it exactly as Dallas rawHeight() does; fixed world Y is not AGL.
const dallasTerrain = (() => {
  const elevationAt = dallasElevationAt;
  const airportElevations = new Map<string, number>([
    ...cityAirports.dallas.map(airport => [airport.id, elevationAt(airport.x, airport.z)] as [string, number]),
  ]);
  return { elevationAt, airportElevations };
})();
const dallasAirportElevations = dallasTerrain.airportElevations;
const monsterDistrictBuildings = loadDallasCombatBuildings([monsterBuildingCoverage(),transportBuildingCoverage()]);
const monsterEncounters = new Map<string, M19Encounter>();
// The union preserves both coverage regions without a second city-sized copy.
const transportBuildings = monsterDistrictBuildings;
const transportFlightAltitude = transportAltitude(transportBuildings,dallasTerrain.elevationAt);
const transportEncounters = new Map<string,TransportEncounter>();
const transportReady = new Set<string>();
const journeyCountdownComplete = new Set<string>();
const activeChallenges = new Map<string, ActiveChallenge>();
const flightRecordCandidates = new Map<string, { topSpeed: number; highestAltitude: number; distance: number }>();
type PvpChallenge = { id: string; mode: 'dogfight' | 'airportSprint'; challengerId: string; opponentId: string; cityId: CityId; destinationAirportId?: string; status: 'pending' | 'countdown' | 'active'; expiresAt: number; startsAt?: number };
const pvpChallenges = new Map<string, PvpChallenge>();
type SkyDuelSession = {
  id: string; playerA: string; playerB: string; phase: 'loading' | 'countdown' | 'launch' | 'active';
  practice?: boolean; aiOpponent?: boolean;
  loadingEndsAt: number; readyA: boolean; readyB: boolean;
  presentationReadyAt: number; presentationReadyA: boolean; presentationReadyB: boolean;
  countdownEndsAt: number; launchStartedAt: number; launchCountdownAt: number; launchEndsAt: number;
  startedAt: number;
  scoreA: number; scoreB: number; respawnA: number; respawnB: number;
  disconnectedA: number; disconnectedB: number;
  activeMsA: number; activeMsB: number;
  lastStateAt: number;
};
const skyDuelQueue = new Map<string, DuelQueueEntry>();
const skyDuelSessions = new Map<string, SkyDuelSession>();
let skyDuelPresenceCache:{online:number;expires:number}|undefined;
const skyDuelScoredMatches = new Set<string>();
const skyDuelCombatDeaths = new Set<string>();
let skyDuelCombatStep = false;
const skyDuelFairWaitNotified = new Set<string>();
const pendingSkyDuelResults = new Map<string, { matchId: string; message: object; expiresAt: number; sessionTokenHash: string }>();
const skyDuelResultWindowMs = 60_000;
type SkyDuelRematch = { matchId: string; playerA: string; playerB: string; aiOpponent: boolean; practice: boolean;
  readyA: boolean; readyB: boolean; startsAt: number; expiresAt: number };
const skyDuelRematches = new Map<string, SkyDuelRematch>();
const SKY_DUEL_RUNWAY_INTRO_MS = 5_000;
const SKY_DUEL_RUNWAY_COUNTDOWN_MS = 3_000;
const skyDuelCenter = skyDuelArenaCenter;
const skyDuelRunwayElevations = skyDuelAirportIds.map(id => dallasAirportElevations.get(id)!);
const skyDuelHealth = 100;
const skyDuelAiTuning = Object.freeze({
  aircraft: 'fighter' as AircraftType,
  detectionRange: COMBAT_RANGE,

});

function skyDuelPilotLevel(player: PlayerState | undefined, aiOpponent: boolean): number {
  return aiOpponent ? PILOT_LEVEL_CAP : player?.profile?.pilotProgress.level ?? 1;
}

function skyDuelPeer(playerId: string): string | undefined {
  const session = players.get(playerId)?.skyDuelMatchId && skyDuelSessions.get(players.get(playerId)!.skyDuelMatchId!);
  return session ? session.playerA === playerId ? session.playerB : session.playerA : undefined;
}

function gameplayAircraftType(player: PlayerState): AircraftType {
  return player.competitiveFlight && !player.isBot ? competitiveAircraftType : player.aircraftType;
}

function gameplayFlightEnvelope(player: PlayerState) {
  return player.isBot || player.tutorialMode
    ? aircraftFlightEnvelope[player.aircraftType]
    : playerFlightEnvelope[gameplayAircraftType(player)];
}

function sameCombatContext(a: PlayerState, b: PlayerState): boolean {
  if(a.portalTransit || b.portalTransit || a.soloExploreMode || b.soloExploreMode)return false;
  if (!a.isBot && !b.isBot && (!a.competitiveFlight || !b.competitiveFlight)) return false;
  if(a.airAssaultId||b.airAssaultId)return Boolean(a.airAssaultId&&a.airAssaultId===b.airAssaultId&&airAssaultEncounters.get(a.airAssaultOwnerId!)?.canFight()&&a.isBot!==b.isBot);
  if (!a.skyDuelMode && !b.skyDuelMode) return true;
  if (!a.skyDuelMatchId || a.skyDuelMatchId !== b.skyDuelMatchId) return false;
  const phase = skyDuelSessions.get(a.skyDuelMatchId)?.phase;
  return phase === 'active';
}

function sendSkyDuel(session: SkyDuelSession, message: object): void {
  sendToPlayer(session.playerA, message);
  sendToPlayer(session.playerB, message);
}

function markSkyDuelDisconnected(playerId: string, now: number): void {
  const player = players.get(playerId);
  const session = player?.skyDuelMatchId && skyDuelSessions.get(player.skyDuelMatchId);
  if (!session) return;
  const isA = session.playerA === playerId;
  if (isA ? session.disconnectedA : session.disconnectedB) return;
  if (isA) session.disconnectedA = now;
  else session.disconnectedB = now;
  if (session.phase === 'loading') {
    if (isA) session.readyA = session.presentationReadyA = false;
    else session.readyB = session.presentationReadyB = false;
  }
  sendToPlayer(isA ? session.playerB : session.playerA,
    { type: 'skyDuelOpponentDisconnected', reconnectSeconds: duelReconnectMs / 1000 });
}

// The HUD needs its own pilot ID to determine sides. Only share temporary
// player IDs with the opponent. Provider photos stay in the signed-in UI.
function sendSkyDuelCards(session: SkyDuelSession, message: object, recipient?: string): void {
  const a = players.get(session.playerA), b = players.get(session.playerB);
  for (const id of [session.playerA, session.playerB]) {
    if (recipient && recipient !== id) continue;
    sendToPlayer(id, { ...message,
      playerAId: session.playerA, playerBId: session.playerB,
      pilotA: a?.publicAlias ?? a?.displayName, pilotB: b?.publicAlias ?? b?.displayName,
      pilotAId: id === session.playerA ? a?.pilotId : session.playerA,
      pilotBId: id === session.playerB ? b?.pilotId : session.playerB,
      levelA: a?.profile?.pilotProgress.level, levelB: skyDuelPilotLevel(b, session.aiOpponent === true),
      aircraftA: a?.aircraftType, aircraftB: b?.aircraftType,
    });
  }
}

function skyDuelBotRoute(position: Vector3, heading: number): Vector3[] {
  const forwardX = -Math.sin(heading), forwardZ = -Math.cos(heading);
  return [
    { x: position.x + forwardX * 180, y: position.y, z: position.z + forwardZ * 180 },
    { x: position.x + forwardX * 1_450, y: position.y + 450, z: position.z + forwardZ * 1_450 },
    { x: skyDuelCenter.x - 700, y: position.y + 650, z: skyDuelCenter.z - 500 },
    { x: skyDuelCenter.x + 700, y: position.y + 650, z: skyDuelCenter.z - 500 },
    { x: skyDuelCenter.x + 700, y: position.y + 650, z: skyDuelCenter.z + 500 },
    { x: skyDuelCenter.x - 700, y: position.y + 650, z: skyDuelCenter.z + 500 },
  ];
}

function sendSkyDuelPeerState(playerId: string, recipientId?: string): void {
  const player = players.get(playerId);
  const peerId = recipientId ?? skyDuelPeer(playerId);
  if (!player || !peerId) return;
  sendToPlayer(peerId, {
    type: 'playerState', playerId, cityId: 'dallas', position: player.position, rotation: player.rotation,
    altitudeMeters: Math.max(0, player.position.y - botTerrainHeight('dallas', player.position.x, player.position.z)),
    aircraftType: player.aircraftType, equippedCosmetics: player.profile?.cosmetics?.equipped ?? {},
    displayName: player.publicAlias ?? player.displayName, lifeState: player.lifeState, health: player.health,
    maxHealth: skyDuelHealth, isBot: player.isBot, boostActive: player.boostActive,
  });
}

function skyDuelSpawn(playerId: string, session: SkyDuelSession, now: number): void {
  const player = players.get(playerId);
  if (!player) return;
  const isA = session.playerA === playerId;
  const slot = isA ? 0 : 1;
  const { position, heading } = skyDuelRunwaySpawn(slot, skyDuelRunwayElevations[slot]);
  player.position = position;
  player.lastAcceptedPosition = { ...position };
  player.lastAcceptedTransformAt = now;
  player.rotation = { x: 0, y: heading, z: 0 };
  player.velocity = { x: 0, y: 0, z: 0 };
  player.health = skyDuelHealth;
  player.boostReserve = undefined;
  player.boostActive = false;
  player.lifeState = 'respawning';
  player.hasRespawnTransform = true; // This pose was assigned by the server, not submitted by the client.
  player.spawnProtectedUntil = now + competitiveModes.skyDuel.protectionMs;
  player.lastFireAt = now;
  player.assistedAim = undefined;
  if (player.bot && session.aiOpponent) {
    player.bot.phase = 'taxi';
    player.bot.speed = 0;
    player.bot.combatTargetId = undefined;
    if(player.bot.opponent) {player.bot.opponent.tactics=undefined;player.bot.opponent.detectedTarget=undefined;player.bot.opponent.dodgeAt=-Infinity;player.bot.opponent.dodgeUntil=0;player.bot.opponent.threatAt=undefined;}
    player.bot.route = skyDuelBotRoute(position, heading);
    player.bot.routeIndex = 0;
  }
  removePlayerProjectiles(playerId);
  setServerLock(playerId, player);
  sendToPlayer(playerId, { type: 'skyDuelSpawn', position, heading, speed: 0, health: skyDuelHealth,
    protectedUntil: player.spawnProtectedUntil, active: session.phase === 'active' });
  sendSkyDuelPeerState(playerId);
}

function startSkyDuelHumanMatch(playerId: string, opponentId: string, now: number): boolean {
  const player = players.get(playerId), other = players.get(opponentId);
  if (!player || !other || player.isBot || other.isBot || !skyDuelStakesEnabled || !hasOpenPlayerSocket(playerId) || !hasOpenPlayerSocket(opponentId) ||
    player.skyDuelMatchId || other.skyDuelMatchId || player.pilotId === other.pilotId ||
    player.accountId !== undefined && player.accountId === other.accountId) return false;
  if (!admission.owns(player.sessionTokenHash, playerSockets.socketFor(playerId)) ||
      !admission.owns(other.sessionTokenHash, playerSockets.socketFor(opponentId))) return false;
  const reservation = skyDuelStore.reserve(player.pilotId, other.pilotId, now);
  if (!reservation.ok) {
    sendToPlayer(playerId, { type: 'skyDuelError', reason: reservation.reason });
    sendToPlayer(opponentId, { type: 'skyDuelError', reason: reservation.reason });
    return false;
  }
  const session: SkyDuelSession = {
    id: reservation.match.id, playerA: playerId, playerB: opponentId,
    phase: 'loading', loadingEndsAt: now + 20_000, readyA: false, readyB: false,
    presentationReadyAt: now + 1_500, presentationReadyA: false, presentationReadyB: false,
    countdownEndsAt: 0, launchStartedAt: 0, launchCountdownAt: 0, launchEndsAt: 0,
    startedAt: 0,
    scoreA: 0, scoreB: 0, respawnA: 0, respawnB: 0, disconnectedA: 0, disconnectedB: 0, activeMsA: 0, activeMsB: 0,
    lastStateAt: 0,
  };
  skyDuelSessions.set(session.id, session);
  pendingSkyDuelResults.delete(player.pilotId);
  pendingSkyDuelResults.delete(other.pilotId);
  player.skyDuelMatchId = session.id; other.skyDuelMatchId = session.id;
  skyDuelSpawn(playerId, session, now); skyDuelSpawn(opponentId, session, now);
  sendProfile(playerId, undefined, undefined, undefined, 'Sky Duel Entry', true);
  sendProfile(opponentId, undefined, undefined, undefined, 'Sky Duel Entry', true);
  sendSkyDuelCards(session, { type: 'skyDuelLoading', matchId: session.id,
    entry: competitiveModes.skyDuel.entryCredits, prize: competitiveModes.skyDuel.prizeCredits });
  return true;
}

function connectedSkyDuelPilot(playerId: string): string | undefined {
  const player = players.get(playerId);
  return player?.skyDuelMode && !player.skyDuelMatchId && hasOpenPlayerSocket(playerId) &&
    ![...skyDuelQueue.values()].some(entry => entry.pilotId === player.pilotId) ? playerId : undefined;
}

function sendSkyDuelRematchState(offer: SkyDuelRematch, available = true, reason?: string): void {
  const message = { type: 'skyDuelRematchState', matchId: offer.matchId, available,
    readyA: offer.readyA, readyB: offer.readyB, ...(reason ? { reason } : {}) };
  const a = connectedSkyDuelPilot(offer.playerA);
  const b = offer.aiOpponent ? undefined : connectedSkyDuelPilot(offer.playerB);
  if (a) sendToPlayer(a, message);
  if (b) sendToPlayer(b, message);
}

function abandonSkyDuelRematches(playerId: string): void {
  for (const [id, offer] of skyDuelRematches) {
    if (offer.playerA !== playerId && offer.playerB !== playerId) continue;
    skyDuelRematches.delete(id);
    sendSkyDuelRematchState(offer, false, 'OPPONENT_LEFT');
  }
}

function offerSkyDuelRematch(session: SkyDuelSession, now: number): SkyDuelRematch | undefined {
  const a = players.get(session.playerA), b = players.get(session.playerB);
  if (!a || !b || a.isBot || b.isBot || session.aiOpponent || session.practice || !skyDuelStakesEnabled ||
    !hasOpenPlayerSocket(session.playerA) || !hasOpenPlayerSocket(session.playerB)) return undefined;
  const offer: SkyDuelRematch = { matchId: session.id, playerA: session.playerA, playerB: session.playerB,
    aiOpponent: false, practice: false,
    readyA: false, readyB: false, startsAt: 0, expiresAt: now + skyDuelResultWindowMs };
  skyDuelRematches.set(session.id, offer);
  return offer;
}

function skyDuelFinish(session: SkyDuelSession, outcome: DuelOutcome, now: number, cause: 'completed' | 'forfeit' | 'absence' = 'completed'): void {
  if (!skyDuelSessions.has(session.id) || (!session.practice && !skyDuelStakesEnabled)) return;
  // A validated terminal combat batch takes precedence over racing exit packets.
  if ((cause !== 'completed' || outcome === 'CANCELLED') && skyDuelScoredMatches.has(session.id) &&
    duelScoreWinner(session.scoreA,session.scoreB)) return;
  skyDuelScoredMatches.delete(session.id);
  if (session.practice) {
    skyDuelSessions.delete(session.id);
    const pilot = players.get(session.playerA);
    if (pilot) {
      pilot.skyDuelMatchId = undefined;
      pilot.lifeState = 'destroyed';
      removePlayerProjectiles(session.playerA);
      setServerLock(session.playerA, pilot); clearLocksForTarget(session.playerA);
    }
    const rematch = outcome === 'CANCELLED' ? undefined : offerSkyDuelRematch(session, now);
    removeBot(session.playerB);
    sendToPlayer(session.playerA, { type: 'skyDuelResult', matchId: session.id, practice: true,
      outcome, scoreA: session.scoreA, scoreB: session.scoreB,
      pilotA: pilot?.pilotId, pilotB: session.playerB, pilotNameB: 'AI PLAYER',
      levelB: PILOT_LEVEL_CAP, aiOpponent: true, rematchAvailable: Boolean(rematch) });
    if (!hasOpenPlayerSocket(session.playerA)) cleanupHumanPlayer(session.playerA);
    return;
  }
  // An authoritative result and both wallet mutations commit before clients
  // are notified. A retry after delivery failure reads the settled receipt.
  const naturalResult = cause === 'completed' && (outcome === 'WIN_A' || outcome === 'WIN_B');
  const xpBefore = new Map([session.playerA, session.playerB].map(id => {
    const player = players.get(id);
    return [id, player && !player.isBot ? profileStore.getOrCreate(player.pilotId, player.displayName).pilotProgress : undefined] as const;
  }));
  const xpEligibility = {
    a: naturalResult && (outcome === 'WIN_A' || session.activeMsA >= 60_000 && session.scoreA > 0),
    b: !session.aiOpponent && naturalResult && (outcome === 'WIN_B' || session.activeMsB >= 60_000 && session.scoreB > 0),
  };
  const receipt = skyDuelStore.settle(session.id, outcome, session.scoreA, session.scoreB, now, xpEligibility,
    cause !== 'completed' && outcome !== 'CANCELLED');
  skyDuelSessions.delete(session.id);
  for (const playerId of [session.playerA, session.playerB]) {
    const player = players.get(playerId);
    if (player?.skyDuelMatchId === session.id) {
      player.skyDuelMatchId = undefined;
      player.lifeState = 'destroyed';
      removePlayerProjectiles(playerId);
      setServerLock(playerId, player); clearLocksForTarget(playerId);
      if (!player.isBot) sendProfile(playerId, undefined, undefined, undefined, 'Sky Duel', true);
      const before = xpBefore.get(playerId);
      const after = !player.isBot ? profileStore.getOrCreate(player.pilotId, player.displayName).pilotProgress : undefined;
      if (before && after && after.xp > before.xp) reportPilotXp(playerId, outcome === 'WIN_A' && playerId === session.playerA || outcome === 'WIN_B' && playerId === session.playerB
        ? 'SKY_DUEL_WIN' : 'SKY_DUEL_LOSS', { awarded: true, amount: after.xp - before.xp, beforeLevel: before.level, afterLevel: after.level }, now);
      else if (before && (playerId === session.playerA ? xpEligibility.a : xpEligibility.b))
        reportPilotXp(playerId, 'SKY_DUEL', { awarded: false, amount: 0, beforeLevel: before.level, afterLevel: before.level, reason: 'LIMIT' }, now);
    }
  }
  if (!receipt) return;
  const rematch = outcome === 'CANCELLED' ? undefined : offerSkyDuelRematch(session, now);
  if (session.aiOpponent) removeBot(session.playerB);
  const sharedResult = { type: 'skyDuelResult', matchId: session.id, outcome,
    scoreA: session.scoreA, scoreB: session.scoreB,
    pilotNameA: players.get(session.playerA)?.publicAlias ?? players.get(session.playerA)?.displayName,
    pilotNameB: session.aiOpponent ? 'AI PLAYER' : players.get(session.playerB)?.publicAlias ?? players.get(session.playerB)?.displayName,
    levelA: players.get(session.playerA)?.profile?.pilotProgress.level,
    levelB: skyDuelPilotLevel(players.get(session.playerB), session.aiOpponent === true),
    entry: competitiveModes.skyDuel.entryCredits,
    prize: outcome === 'WIN_A' || outcome === 'WIN_B' && !(session.aiOpponent && cause === 'absence') ? competitiveModes.skyDuel.prizeCredits : 0,
    aiOpponent: session.aiOpponent === true, rematchAvailable: Boolean(rematch) };
  for (const playerId of [session.playerA, session.playerB]) {
    const player = players.get(playerId);
    const resultMessage = playerId === session.playerA
      ? { ...sharedResult, pilotA: receipt.match.pilotA, pilotB: session.playerB, balanceA: receipt.balanceA }
      : { ...sharedResult, pilotA: session.playerA, pilotB: receipt.match.pilotB, balanceB: receipt.balanceB };
    sendToPlayer(playerId, resultMessage);
    // The connection may fail between sending the result and the client's acknowledgement.
    if (player?.sessionTokenHash && !player.isBot)
      pendingSkyDuelResults.set(player.pilotId, { matchId: session.id, message: resultMessage,
        sessionTokenHash: player.sessionTokenHash, expiresAt: now + skyDuelResultWindowMs });
  }
  for (const playerId of [session.playerA, session.playerB]) {
    if (session.aiOpponent && playerId === session.playerB) continue;
    if (!hasOpenPlayerSocket(playerId)) cleanupHumanPlayer(playerId);
  }
  console.info('[sky-duel] settled', { outcome, scoreA: session.scoreA, scoreB: session.scoreB });
}

function skyDuelScoreDestruction(session: SkyDuelSession, victimId: string, now: number): void {
  if (skyDuelSessions.get(session.id) !== session || session.phase !== 'active' || now >= session.startedAt + competitiveModes.skyDuel.durationMs ||
    players.get(victimId)?.lifeState !== 'destroyed') return;
  if (victimId === session.playerA && !session.respawnA) {
    session.scoreB += 1;
    session.respawnA = now + competitiveModes.skyDuel.respawnMs;
  } else if (victimId === session.playerB && !session.respawnB) {
    session.scoreA += 1;
    session.respawnB = now + competitiveModes.skyDuel.respawnMs;
  } else return;
  skyDuelScoredMatches.add(session.id);
}

/** Complete trades already in flight before removing dead-life projectiles. */
function finishSkyDuelCombatStep(now: number): void {
  for (const id of skyDuelCombatDeaths) removePlayerProjectiles(id);
  skyDuelCombatDeaths.clear();
  for (const id of skyDuelScoredMatches) {
    const session = skyDuelSessions.get(id);
    if (!session) continue;
    const outcome = duelScoreWinner(session.scoreA, session.scoreB);
    if (outcome) skyDuelFinish(session, outcome, now);
  }
  skyDuelScoredMatches.clear();
}

function sendSkyDuelScore(session: SkyDuelSession): void {
  sendSkyDuel(session, { type: 'skyDuelState', matchId: session.id, phase: session.phase,
    scoreA: session.scoreA, scoreB: session.scoreB,
    endsAt: session.startedAt + competitiveModes.skyDuel.durationMs });
}

function expireSkyDuel(session: SkyDuelSession, now: number): boolean {
  if (duelAbsenceExpired(session, now)) {
    const aConnected = !session.disconnectedA && hasOpenPlayerSocket(session.playerA);
    const bConnected = session.aiOpponent || !session.disconnectedB && hasOpenPlayerSocket(session.playerB);
    const outcome = !aConnected && !bConnected ? 'CANCELLED' : !aConnected ? 'WIN_B' : 'WIN_A';
    if (!session.practice && outcome !== 'CANCELLED' && session.phase !== 'active')
      skyDuelStore.start(session.id, now);
    skyDuelFinish(session, outcome, now, 'absence');
    return true;
  }
  if (session.phase === 'active' && now >= session.startedAt + competitiveModes.skyDuel.durationMs) {
    skyDuelFinish(session, duelTimeoutWinner(session.scoreA, session.scoreB), now);
    return true;
  }
  return false;
}

function skyDuelTick(now: number): void {
  for (const [pilot, result] of pendingSkyDuelResults)
    if (now >= result.expiresAt) pendingSkyDuelResults.delete(pilot);
  for (const [id, offer] of skyDuelRematches) {
    if (now >= offer.expiresAt) {
      skyDuelRematches.delete(id);
      sendSkyDuelRematchState(offer, false, 'EXPIRED');
      continue;
    }
    if (!offer.startsAt || now < offer.startsAt) continue;
    skyDuelRematches.delete(id);
    const a = connectedSkyDuelPilot(offer.playerA);
    const b = offer.aiOpponent ? undefined : connectedSkyDuelPilot(offer.playerB);
    if (!a || !offer.aiOpponent && !b) {
      sendSkyDuelRematchState(offer, false, 'OPPONENT_LEFT');
      continue;
    }
    const started = !offer.aiOpponent && !offer.practice && Boolean(b) && startSkyDuelHumanMatch(a, b!, now);
    if (!started) sendSkyDuelRematchState(offer, false, 'UNAVAILABLE');
  }
  for (const [playerId, entry] of skyDuelQueue) {
    if (!players.get(playerId)?.skyDuelMode || !hasOpenPlayerSocket(playerId)) {
      skyDuelQueue.delete(playerId); skyDuelFairWaitNotified.delete(playerId); continue;
    }
    const opponent = closestDuelOpponent(entry,
      [...skyDuelQueue.values()].filter(candidate => hasOpenPlayerSocket(candidate.playerId)), now);
    if (!opponent) {
      if (now - entry.queuedAt >= 45_000 && !skyDuelFairWaitNotified.has(playerId)) {
        skyDuelFairWaitNotified.add(playerId);
        sendToPlayer(playerId, { type: 'skyDuelWaiting', elapsedMs: now - entry.queuedAt, fairWait: true });
      }
      continue;
    }
    const other = players.get(opponent.playerId);
    const player = players.get(playerId);
    if (!player || !other || !hasOpenPlayerSocket(opponent.playerId) || player.pilotId === other.pilotId ||
      (player.accountId !== undefined && player.accountId === other.accountId)) continue;
    skyDuelQueue.delete(playerId); skyDuelQueue.delete(opponent.playerId);
    skyDuelFairWaitNotified.delete(playerId); skyDuelFairWaitNotified.delete(opponent.playerId);
    startSkyDuelHumanMatch(playerId, opponent.playerId, now);
  }
  for (const session of skyDuelSessions.values()) {
    if (skyDuelScoredMatches.has(session.id)) continue; // The combat step owns pending terminal trades.
    if (expireSkyDuel(session, now)) continue;
    const aConnected = !session.disconnectedA && hasOpenPlayerSocket(session.playerA);
    const bConnected = session.aiOpponent || !session.disconnectedB && hasOpenPlayerSocket(session.playerB);
    if (session.phase === 'loading') {
      if (aConnected && bConnected && now >= session.loadingEndsAt) { skyDuelFinish(session, 'CANCELLED', now); continue; }
      if (!session.readyA || !session.readyB || !session.presentationReadyA || !session.presentationReadyB ||
        !aConnected || !bConnected || now < session.presentationReadyAt) continue;
      session.phase = 'countdown';
      session.countdownEndsAt = now + 5_000;
      for (const participantId of [session.playerA, session.playerB]) {
        const participant = players.get(participantId);
        if (participant) participant.spawnProtectedUntil = session.countdownEndsAt + competitiveModes.skyDuel.protectionMs;
      }
      sendSkyDuelCards(session, { type: 'skyDuelFound', matchId: session.id, practice: session.practice === true,
        aiOpponent: session.aiOpponent === true,
        countdownEndsAt: session.countdownEndsAt, entry: competitiveModes.skyDuel.entryCredits,
        prize: competitiveModes.skyDuel.prizeCredits, protectedUntil: session.countdownEndsAt + competitiveModes.skyDuel.protectionMs });
    }
    if (session.phase === 'countdown') {
      if (now < session.countdownEndsAt || !aConnected || !bConnected) continue;
      session.phase = 'launch';
      session.launchStartedAt = now;
      session.launchCountdownAt = now + SKY_DUEL_RUNWAY_INTRO_MS;
      session.launchEndsAt = session.launchCountdownAt + SKY_DUEL_RUNWAY_COUNTDOWN_MS;
      session.lastStateAt = 0;
      for (const participantId of [session.playerA, session.playerB]) {
        const participant = players.get(participantId);
        if (participant) participant.spawnProtectedUntil = session.launchEndsAt + competitiveModes.skyDuel.protectionMs;
        sendSkyDuelPeerState(participantId);
      }
    }
    if (session.phase === 'launch' && now >= session.launchEndsAt && aConnected && bConnected) {
      session.phase = 'active';
      session.startedAt = now;
      session.lastStateAt = 0;
      for (const id of [session.playerA, session.playerB]) {
        const participant = players.get(id);
        if (participant) participant.spawnProtectedUntil = now + competitiveModes.skyDuel.protectionMs;
      }
      if (!session.practice) skyDuelStore.start(session.id, now);
    }
    for (const [playerId, isA] of [[session.playerA, true], [session.playerB, false]] as const) {
      const player = players.get(playerId);
      if (!player) continue;
      const respawnAt = isA ? session.respawnA : session.respawnB;
      if (respawnAt && now >= respawnAt) {
        if (isA) session.respawnA = 0; else session.respawnB = 0;
        skyDuelSpawn(playerId, session, now);
      }
    }
    if (now - session.lastStateAt >= 1_000) {
      session.lastStateAt = now;
      sendSkyDuel(session, { type: 'skyDuelState', matchId: session.id, phase: session.phase,
        scoreA: session.scoreA, scoreB: session.scoreB,
        launchStartedAt: session.phase === 'launch' ? session.launchStartedAt : undefined,
        launchCountdownAt: session.phase === 'launch' ? session.launchCountdownAt : undefined,
        launchEndsAt: session.phase === 'launch' ? session.launchEndsAt : undefined,
        endsAt: session.phase === 'active'
          ? session.startedAt + competitiveModes.skyDuel.durationMs : undefined });
    }
  }
}

function challengeForPlayer(playerId: string): PvpChallenge | undefined {
  return [...pvpChallenges.values()].find(item => item.challengerId === playerId || item.opponentId === playerId);
}

function cancelPvpChallenge(playerId: string, reason: string): void {
  const challenge = challengeForPlayer(playerId);
  if (!challenge) return;
  pvpChallenges.delete(challenge.id);
  for (const id of [challenge.challengerId, challenge.opponentId]) {
    sendToPlayer(id, { type: 'pvpChallengeCancelled', challengeId: challenge.id, reason });
  }
}

function completePvpChallenge(challenge: PvpChallenge, winnerId: string, now: number): void {
  if (challenge.status !== 'active' || now < (challenge.startsAt ?? 0)) return;
  const winner = players.get(winnerId); const loserId = winnerId === challenge.challengerId ? challenge.opponentId : challenge.challengerId;
  const loser = players.get(loserId); if (!isHumanPilot(winner) || !isHumanPilot(loser)) return;
  if (!cityCapabilities(winner.cityId)?.competitiveEnabled) { pvpChallenges.delete(challenge.id); return; }
  // Direct invitations remain casual. They never share the paid duel pool.
  const result = profileStore.awardPvpWin(challenge.id, winner.pilotId, loser.pilotId, 0, now);
  if (result.profile) { winner.profile = result.profile; sendProfile(winnerId, result.profile, undefined, undefined, result.rewarded ? 'PvP Challenge Won' : undefined); }
  for (const id of [challenge.challengerId, challenge.opponentId]) sendToPlayer(id, { type: 'pvpChallengeResult', challengeId: challenge.id, winnerId, rewarded: result.rewarded });
  recordAnalytics(winnerId, 'pvp_challenge_completed', { metadata: { mode: challenge.mode, rewarded: result.rewarded } }, now);
  pvpChallenges.delete(challenge.id);
}

function expirePvpChallenges(now: number): void {
  for (const challenge of pvpChallenges.values()) {
    if (now <= challenge.expiresAt) continue;
    pvpChallenges.delete(challenge.id);
    for (const id of [challenge.challengerId, challenge.opponentId]) {
      sendToPlayer(id, { type: 'pvpChallengeCancelled', challengeId: challenge.id, reason: challenge.status === 'pending' ? 'INVITE EXPIRED' : 'CHALLENGE ENDED' });
    }
  }
}
const landingReceipts = new Map<string, number>();
const landingFlightState = new Map<string, {
  baselineY: number; airborne: boolean;
  sampleMs?: number; sampleDistance?: number;
  pendingLanding?: { airportId: string; telemetry: LandingTelemetry; at: number };
}>();
const championshipTouchdowns = new Map<string, { attemptId: string; approachCycle: number; airportId: string; telemetry: LandingTelemetry; at: number }>();
const airborneMilestones = new ReferralFlightTracker();
const flightAnalytics = new Map<string, { startedAt: number; airborneMs: number; distanceMeters: number; startingScore: number; kills: number; landings: number; missions: number }>();
const projectiles = new Map<string, ProjectileState>();
const projectilesByOwner = new Map<string, Set<ProjectileState>>();
const playerSockets = new PlayerSockets<WebSocket>(id => players.get(id)?.cityId);
const usedSpawnSlots = new Map<CityId, Set<number>>();
const cityIds = new Set<CityId>(['milwaukee', 'dallas']);
const botNames = ['Raven', 'Comet', 'Viper', 'Nova', 'Falcon', 'Echo', 'Atlas', 'Mako', 'Orbit', 'Sable', 'Juno', 'Cinder'];
const botPersonalities: readonly BotPersonality[] = ['explorer', 'racer', 'hunter', 'casual'];
const botTickMs = 200;
const botPopulationTickMs = 1_000;
const maxBotsPerCity = 7;
const maxBotsIncludingTemporaryDefenders = maxBotsPerCity + 2;
const botKillRewardMultiplier = 0.35;
const hunterDetectionRange = COMBAT_RANGE;
const hunterPursuitRange = 6_500;
const hunterFireRange = COMBAT_RANGE;
const hunterFireCone = 0.20;
// A defender at the mandatory 2,000-ft floor needs a modest downward gun
// depression to threaten low intruders. Horizontal authority stays unchanged.
const defenderDownwardFireAngle = 0.45;
const hunterBlindZoneEscapeMs = 3_600;
// Acquire the target shortly after a safe takeoff. DFW's southbound runway
// reaches the visible Dallas edge before a normal Bluejay climb to 1,500 ft.
const journeyHunterEngagementAgl = 300 * 0.3048;
// Ordinary non-takeoff/landing AI flight stays above 2,000 ft AGL.
const botAirborneClearance = 2_000 * 0.3048;
const botCruiseClearance = botAirborneClearance;
const botCombatClearance = botAirborneClearance;
// Mission 14 starts just after takeoff. Its Hunter flies above sampled terrain
// and buildings while staying close enough vertically for a real pursuit.
const journeyEscapeHunterClearance = 200;
const journeyAceClearance = 300;
// Bluejay's existing FAST throttle targets 850 world units/s. A mission-only
// 0.54 cruise factor targets 810 for the fighter Ace in level flight, leaving
// catch-up room without changing either aircraft envelope.
const journeyAceCruiseFactor = 0.54;
const botTerrainSampleSpacing = 180;
const territoryDefenderOwnerRange = 2_500;
const territoryDefenderReleaseMs = 1_000;
let nextBotSerial = 1;
const aircraftTypes = new Set<AircraftType>(['trainer', 'privateJet', 'cargo', 'fighter']);
// Player bullets use the visible remote-aircraft radii; transport gunshots
// against the local pilot retain this smaller physical radius.
const projectileHitRadiusMultiplier = 1.6;
const projectileVisualRadius = 0.65;
const combatTransformFreshMs = 1_500;
const respawnClearance = 24;
// Straight, unlocked rounds remain fast enough to be readable at flight speed.
const spawnProtectionMs = 3000;
const projectileBudget = new CombatProjectileBudget();
// Straight rounds are simulated locally between authoritative corrections.
const projectileStateBroadcastMs = 1000;
const eventTickMs = 250;
const eventBroadcastMs = 500;
const eventAvailableMinMs = 240_000;
const eventAvailableMaxMs = 480_000;
const eventActiveMs = 90_000 * DALLAS_WORLD_SCALE;
const eventTerminalMs = 5_000;
const eventCooldownMinMs = 24_000;
const eventCooldownMaxMs = 48_000;
const wantedTransformFreshMs = 1_500;
const cityEvents = new Map<CityId, CityEvent>();
const lastEventTypes = new Map<CityId, DynamicEventType>();
const admission = new GameplayCapacity<WebSocket>();
const release = serverConfiguration();
const aliasForPilot = publicPilotAliases(release.environment, process.env.AIRPORT_CHAOS_PUBLIC_ALIASES_ENABLED);

const analyticsScope = analyticsDeployment(release.environment, process.env.NODE_ENV);
let capacity: CapacityCounters | undefined;
const profileDatabasePath = release.database;
const deployment = new DeploymentDrain();
const runtime = process.env.RENDER === 'true' ? releaseRevision() : undefined;
if (runtime && lstatSync(pausePath(profileDatabasePath, runtime), { throwIfNoEntry: false })) {
  await standby(profileDatabasePath, release.environment, runtime, Number(process.env.PORT));
}
checkGoogleDeployment();
migrateDatabase(profileDatabasePath, release.environment === 'local' || (release.environment === 'unknown' && !process.env.NODE_ENV));
console.info('[database] Player storage ready. Migration verified.');
const monitor = new ServiceMonitor(profileDatabasePath);
const webAuthProviders = { google: providerConfig('google'), apple: providerConfig('apple') };
const localJourneyQaUnlockAll = localJourneyQaUnlockEnabled();
const stagingJourneyQaUnlockAll = stagingJourneyQaUnlockEnabled() || localJourneyQaUnlockAll;
const profileStore = new PlayerProfileStore(profileDatabasePath, stagingJourneyQaUnlockAll, localJourneyQaUnlockAll);
const portalStore=new PortalTransitionStore(profileDatabasePath);
const portalFlights=new Map<string,PortalFlight>();
const sponsorshipInquiryStore = new SponsorshipInquiryStore(profileDatabasePath);
const sponsorshipManagementStore = new SponsorshipManagementStore(profileDatabasePath, { assetRoot: process.env.AIRPORT_CHAOS_SPONSOR_ASSET_ROOT });
// Keep isolated QA fixtures usable. No hosted deployment can opt in through legacy flags alone.
const sponsorshipEnabled = (publicSponsorshipEnabled && release.environment !== 'unknown') || localQaEnabled();
const sponsorshipGates = sponsorshipEnabled ? sponsorDeliveryGates() : disabledSponsorGates;
const sponsorshipDelivery = new SponsorshipDelivery(sponsorshipManagementStore, sponsorshipGates);
const sponsorshipReportStore = new SponsorshipReportStore(profileDatabasePath);
const sponsorshipMeasurementStore = new SponsorshipMeasurementStore(profileDatabasePath);
// Independent of campaign delivery, website inquiries, payments and measurement.
const iosEmailWaitlistEnabled = release.environment !== 'unknown' &&
  process.env.AIRPORT_CHAOS_IOS_EMAIL_WAITLIST_ENABLED === 'true';
const sponsorshipInquiriesEnabled = sponsorshipEnabled && process.env.SPONSORSHIP_PUBLIC_INQUIRIES_ENABLED === 'true';
// Paid entry is deliberately opt-in. Public production must keep this unset
// until the operator has commercial, legal, and platform clearance.
const skyDuelStakesEnabled = release.skyDuelStakes;
const skyDuelStore = new SkyDuelStore(profileDatabasePath);
const airAssaultRewards = new AirAssaultRewards(profileDatabasePath);
const airAssaultEncounters = new Map<string, AirAssaultEncounter>();
const airAssaultLastSnapshot = new Map<string, number>();
function initialAssaultPosition(player: PlayerState): Vector3 { return expectedInitialTransform(player.cityId, 0, { x: 0, y: 0, z: 0 }, 'dfw'); }
function assaultPilot(playerId: string) {
  const player = players.get(playerId)!;
  return { lastStateAt: player.lastStateAt, aircraftType: player.aircraftType, lockedTargetId: player.lockedTargetId, position: player.position, rotation: player.rotation, velocity: player.velocity, health: player.health, maxHealth: maxHealthForAircraft(player.aircraftType, player), airborne: landingFlightState.get(playerId)?.airborne === true && player.position.y > botRunwayHeight(player.cityId, player.position.x, player.position.z) + 8 && Math.hypot(player.velocity.x, player.velocity.z) > gameplayFlightEnvelope(player).stallSpeed * .5,
    fresh: Date.now() - player.lastStateAt < 1500 };
}
function sendAirAssault(playerId: string, now: number, force = false): void {
  const encounter = airAssaultEncounters.get(playerId), owner = players.get(playerId);
  if (!encounter || !owner || !force && now - (airAssaultLastSnapshot.get(playerId) ?? 0) < 250)
    return;
  const includeQueue = force || !airAssaultLastSnapshot.has(playerId);
  airAssaultLastSnapshot.set(playerId, now);
  sendToPlayer(playerId, encounter.snapshot(assaultPilot(playerId), now, includeQueue));
}
function startAirAssault(ownerId: string, owner: PlayerState, now: number): void {
  let encounter: AirAssaultEncounter;
  encounter = new AirAssaultEncounter(owner.cityId, ownerId, {
    elevation: (x, z) => botRunwayHeight(owner.cityId, x, z),
    safeWaypoint: (from, to) => safeBotWaypoint(owner.cityId, from, to, 170),
    activate: enemy => {
      const bot: PlayerState = { ...owner, publicAlias: undefined, profile: { ...owner.profile, cosmetics: { ...owner.profile.cosmetics, equipped: { ...owner.profile.cosmetics.equipped, ...enemy.equippedCosmetics } } }, pilotId: `assault:${enemy.id}`, accountId: undefined, sessionTokenHash: undefined, isBot: true, npcOpponent:enemy.opponent, aircraftType: enemy.aircraftType ?? 'fighter', displayName: `${enemy.tier.toUpperCase()} ${enemy.ordinal + 1}`, score: 0, health: enemy.health, lifeState: 'alive', position: { ...enemy.position }, rotation: { ...enemy.rotation }, velocity: { ...enemy.velocity }, hasRespawnTransform: true, spawnProtectedUntil: 0, lastStateAt: Date.now(), lastFireAt: 0, lockedTargetId: undefined, assistedAim: undefined, recentShotIds: new Set(), territoryIds: new Set(), airAssaultId: encounter.id, airAssaultOwnerId: ownerId };
      players.set(enemy.id, bot);
    },
    move: enemy => { const bot = players.get(enemy.id); if (!bot)
      return; bot.airAssaultTurnRate = assaultObservedTurn(bot.velocity, enemy.velocity, Math.max(.02, (Date.now() - bot.lastStateAt) / 1000), aircraftFlightEnvelope[bot.aircraftType].yawRate); bot.position = { ...enemy.position }; bot.rotation = { ...enemy.rotation }; bot.velocity = { ...enemy.velocity }; bot.lastStateAt = Date.now(); },
    remove: id => { removePlayerProjectiles(id); clearLocksForTarget(id); players.delete(id); sendToPlayer(ownerId, { type: 'remove', playerId: id }); },
    bullets: () => [...projectiles.values()].filter(p => p.ownerId === ownerId && p.airAssaultId === encounter.id),
    enemyShotOwners: () => new Set([...projectiles.values()].filter(p => p.ownerId !== ownerId && p.airAssaultId === encounter.id).map(p => p.ownerId)),
    warn: id => sendIncomingFire(ownerId, id),
    fire: (enemy, spread) => {
      const bot = players.get(enemy.id);
      if (!bot)
        return false;
      const solution = botFireSolution(bot, owner, false);
      if (solution.reason)
        return false;
      return createProjectile(enemy.id, bot, undefined, undefined, opponentAim(enemy.opponent.profile,solution.aimX,solution.aimY));
    },
    heal: id => { owner.health = maxHealthForAircraft(owner.aircraftType, owner); sendToPlayer(ownerId, { type: 'repair', playerId: ownerId, sourceId: id, health: owner.health, maxHealth: owner.health, full: true, cooldownMs: 60000 }); },
    finish: (result, startedAt, at) => {
      const settlement = airAssaultRewards.settle(owner.pilotId, encounter.id, startedAt, result, at);
      removePlayerProjectiles(ownerId);
      setServerLock(ownerId, owner);
      sendProfile(ownerId, undefined, undefined, undefined, 'Air Assault');
      return settlement;
    },
  }, now);
  owner.airAssaultId = encounter.id;
  owner.airAssaultOwnerId = ownerId;
  owner.timePreset = 'day';
  airAssaultEncounters.set(ownerId, encounter);
}
function tickAirAssault(now: number): void {
  for (const [ownerId, encounter] of airAssaultEncounters) {
    const owner = players.get(ownerId);
    if (!owner || encounter.disconnectedAt !== null && !encounter.canReconnect(now)) {
      encounter.end('disconnected', now);
      airAssaultEncounters.delete(ownerId);
      airAssaultLastSnapshot.delete(ownerId);
      if (owner) cleanupHumanPlayer(ownerId);
      continue;
    }
    if (encounter.disconnectedAt !== null) continue;
    if (encounter.canFight() && landingFlightState.get(ownerId)?.airborne && owner.position.y <= botRunwayHeight(owner.cityId, owner.position.x, owner.position.z) + 4) {
      const envelope = gameplayFlightEnvelope(owner);
      if (Math.hypot(owner.velocity.x, owner.velocity.z) > envelope.safeLandingSpeed || owner.velocity.y < -envelope.safeDescentRate || Math.abs(owner.rotation.z) > envelope.landingTilt)
        markPlayerDestroyed(ownerId, owner, now);
    }
    if (encounter.phase === 'takeoff' && assaultPilot(ownerId).airborne) {
      const start = initialAssaultPosition(owner), airport = cityAirports.dallas.find(a => a.id === 'dfw')!, envelope = gameplayFlightEnvelope(owner);
      if (Math.abs(owner.position.x - airport.x) < airport.runwayWidth * 3 && Math.abs(owner.position.z - airport.z) < airport.runwayLength / 2 + 350 && Math.hypot(owner.velocity.x, owner.velocity.z) >= envelope.takeoffSpeed && Math.hypot(owner.position.x - start.x, owner.position.z - start.z) >= envelope.minimumTakeoffRoll)
        encounter.takeoff(now, 'dfw');
    }
    const wasCountingDown = encounter.phase === 'countdown';
    encounter.tick(assaultPilot(ownerId), now);
    if (wasCountingDown && encounter.phase === 'takeoff') releaseTrialControls(ownerId, owner, now);
    sendAirAssault(ownerId, now);
  }
}
deployment.every(() => tickAirAssault(Date.now()), 50);


const recoveredSkyDuelMatches = skyDuelStore.refundInterrupted();
skyDuelStore.reconcileXp();
if (recoveredSkyDuelMatches.length) console.warn('[sky-duel] refunded interrupted matches', { count: recoveredSkyDuelMatches.length });
const journeyStore = new JourneyAttemptStore(profileDatabasePath, stagingJourneyQaUnlockAll, stagingJourneyQaPilotUnlockEnabled());
const pilotProfileSummaryStore = new PilotProfileSummaryStore(profileDatabasePath);
const playerJourneyAttempts = new Map<string, string>();
const pausedJourneyPlayers = new Map<string, { attemptId: string; accountId?: string; sessionTokenHash: string }>();
const pausedTrainingPlayers = new Map<string, { pausedAt: number; sessionTokenHash: string }>();
const pausedJourneyAttempts = new Set<string>();
// A failed flight keeps its existing private encounter frozen for a bounded ad window.
const journeyContinuations = new Map<string, { playerId: string; failedAt: number; expiresAt: number; position: Vector3; heading: number; recovery: JourneyRecovery }>();
// Populated only from authenticated Journey attempts, never client intent.
const missionFocusedPlayers = new Set<string>();
const monsterFocusedPlayers = new Set<string>();
const missionFocusHunterTargets = new Map<string, string>();
const missionFocusCrossfireTargets = new Map<string, ReadonlySet<string>>();
const crossfireFireCoordinators = new Map<string, CrossfireFireCoordinator>();
const rearGuardFire = new Map<string, RearGuardFireState>();
const reinforcementWaves = new Map<string, { arriveAt: number; spawned: boolean; ids: [string | null, string | null] }>();
const crossfireDefeatedHunters = new Map<string, Set<string>>();
const crossfireHunterMotion = new Map<string, { x: number; z: number; at: number }>();
const breakoutDefeatedHunters = new Set<string>();
const breakoutHunterMotion = new Map<string, { x: number; z: number; at: number }>();
const journeyFormationStates = new Map<string, FormationStatus>();
function assignedFocusedHunter(botId: string, pilotId: string): boolean {
  const hunter = players.get(botId)?.bot;
  return missionFocusedPlayers.has(pilotId) && (missionFocusHunterTargets.get(pilotId) === botId ||
    missionFocusCrossfireTargets.get(pilotId)?.has(botId) === true) &&
    hunter?.journeyTargetPlayerId === pilotId && hunter.journeyAttemptId === playerJourneyAttempts.get(pilotId);
}
function allowedFocusedBot(botId: string, pilotId: string): boolean {
  return assignedFocusedHunter(botId, pilotId);
}
function focusedBotInteractionExcluded(firstId: string, first: PlayerState, secondId: string, second: PlayerState): boolean {
  if (journeyInteractionExcluded(firstId, first, playerJourneyAttempts.get(firstId),
    secondId, second, playerJourneyAttempts.get(secondId))) return true;
  if (monsterFocusedPlayers.has(firstId) || monsterFocusedPlayers.has(secondId)) return true;
  // The assigned formation leader is a visible flight objective, never a combatant.
  if (first.bot?.journeyLeader || second.bot?.journeyLeader) return true;
  return excludesFocusedBotInteraction(missionFocusedPlayers.has(firstId), first.isBot, missionFocusedPlayers.has(secondId), second.isBot,
    second.isBot && allowedFocusedBot(secondId, firstId), first.isBot && allowedFocusedBot(firstId, secondId));
}
const playerJourneyDfwTakeoff = new Set<string>();
const playerJourneyLoveTakeoff = new Set<string>();
const playerJourneyAddisonTakeoff = new Set<string>();
const playerJourneyExecutiveTakeoff = new Set<string>();
const playerJourneyRunwayPrep = new Set<string>();
const syntheticAnalytics = release.environment === 'local' && analyticsScope.environment === 'synthetic';
const analyticsStore = new AnalyticsStore(profileDatabasePath, undefined, syntheticAnalytics);
const firehawkPayments = new FirehawkPayments(profileDatabasePath, undefined, process.env, profileStore.purchaseDatabase);
const skyTokenPayments = new SkyTokenPayments(firehawkPayments.mode);
const nativePurchaseLedger = new NativePurchaseLedger(profileDatabasePath, process.env, profileStore.purchaseDatabase);
const nativePurchaseVerifier = new NativePurchaseVerifier();
const rewardedAdStore = new RewardedAdStore(profileDatabasePath);
const admobSsvVerifier = new AdMobSsvVerifier();
const trialNetworkGuard = new TrialNetworkGuard(profileDatabasePath, process.env.AIRPORT_CHAOS_TRIAL_IP_SECRET, profileStore.purchaseDatabase);
function reserveFighterTrial(profile: PlayerProfile, networkId: string | undefined): ReturnType<PlayerProfileStore['requestFighterTrial']> {
  if (!securityLimiter.attempt('trial-request', profile.pilotId, { limit: 5, windowMs: 60_000 }).allowed)
    return { ok: false, profile, reason: rateLimitMessage };
  return profileStore.requestFighterTrial(profile.pilotId, { guard: trialNetworkGuard, id: networkId });
}
const firehawkPromotionShownConnections = new Set<string>();
const firehawkPromotionRequestCounts = new Map<string, number>();
profileStore.migrateFighterEntitlementSources(firehawkPayments.activeEntitlementOwners(), analyticsStore.testerEntitlementPilots());
for (const owner of nativePurchaseLedger.activeEntitlementOwners()) {
  if (owner.source.startsWith('apple:') || owner.source.startsWith('google:')) profileStore.grantAircraftEntitlements(owner.pilotId, ['fighter'], owner.source);
}
const pilotSessions = new PilotSessionStore(profileDatabasePath);
pilotSessions.prune();
function pruneTelemetry(): void {
  analyticsStore.prune();
  try { trialNetworkGuard.prune(); }
  catch (error) { monitor.checkDatabaseError(error); console.error('[trial] network window cleanup failed'); }
  try { sponsorshipMeasurementStore.pruneDedupe(); }
  catch (error) { monitor.checkDatabaseError(error); console.error('[sponsorship] deduplication cleanup failed'); }
}
pruneTelemetry();
const securityLimiter = new BoundedRateLimiter(20_000);
const acceptedSponsorReports = new Map<string, number>();
const securityLimits = {
  sponsorshipInquiryIp: { limit: Math.max(1, Math.min(20, Number(process.env.SPONSORSHIP_INQUIRIES_PER_IP_HOUR) || 3)), windowMs: 60 * 60_000 },
  sponsorshipReportIp: { limit: 5, windowMs: 60 * 60_000 },
  sponsorshipEventIp: { limit: 240, windowMs: 60 * 60_000 },
  checkoutPilot: { limit: 5, windowMs: 10 * 60_000 }, checkoutIp: { limit: 10, windowMs: 10 * 60_000 },
  recoveryPilot: { limit: 5, windowMs: 15 * 60_000 }, recoveryIp: { limit: 10, windowMs: 15 * 60_000 },
  testerPilot: { limit: 5, windowMs: 10 * 60_000 }, testerIp: { limit: 10, windowMs: 10 * 60_000 },
  adminIp: { limit: 10, windowMs: 15 * 60_000 },
  sessionIp: { limit: 30, windowMs: 60 * 60_000 },
  signupIp: { limit: 5, windowMs: 60 * 60_000 }, signupEmail: { limit: 3, windowMs: 60 * 60_000 },
  loginIp: { limit: 12, windowMs: 15 * 60_000 }, loginEmail: { limit: 6, windowMs: 15 * 60_000 },
  oauthStartIp: { limit: 12, windowMs: 15 * 60_000 }, oauthStartPilot: { limit: 8, windowMs: 15 * 60_000 },
  oauthCallbackIp: { limit: 30, windowMs: 15 * 60_000 },
  socketIp: { limit: 240, windowMs: 60_000 },
  realtimeTicketPilot: { limit: 120, windowMs: 15 * 60_000 }, realtimeTicketIp: { limit: 240, windowMs: 15 * 60_000 },
  namePilot: { limit: 5, windowMs: 60 * 60_000 },
  dailyRewardPilot: { limit: 12, windowMs: 15 * 60_000 }, dailyRewardIp: { limit: 30, windowMs: 15 * 60_000 },
  rewardedAdPilot: { limit: 20, windowMs: 15 * 60_000 }, rewardedAdIp: { limit: 60, windowMs: 15 * 60_000 },
  rewardedAdStatusPilot: { limit: 120, windowMs: 15 * 60_000 }, rewardedAdSsvIp: { limit: 1_000, windowMs: 15 * 60_000 },
  nativePurchasePilot: { limit: 12, windowMs: 15 * 60_000 }, nativePurchaseIp: { limit: 30, windowMs: 15 * 60_000 },
  cosmeticPurchasePilot: { limit: 30, windowMs: 15 * 60_000 },
  referralLookupIp: { limit: 30, windowMs: 60 * 60_000 },
  analyticsIntentPilot: { limit: 120, windowMs: 60 * 60_000 },
  journeyLaunchPilot: { limit: 12, windowMs: 15 * 60_000 },
  skyDuelQueuePilot: { limit: 10, windowMs: 60_000 },
  skyDuelQueueIp: { limit: 30, windowMs: 60_000 },
} satisfies Record<string, RateLimitRule>;
const playerClientIps = new Map<string, string>();
const playerTrialNetworkIds = new Map<string, string>();
const rateLimitMessage = 'TOO MANY ATTEMPTS — Please wait a few minutes and try again.';
function serverFull(response: ServerResponse): void {
  response.setHeader('Retry-After', '5');
  response.setHeader('Access-Control-Expose-Headers', 'Retry-After');
  jsonResponse(response, 503, { code: 'SERVER_FULL', error: 'SERVER_FULL' });
}

function rejectFullSocket(socket: WebSocket): void {
  // The public connection can end without forwarding the application close code.
  sendSocketMessage(socket, { type: 'serverFull', code: 'SERVER_FULL', retryAfterMs: 5000 });
  socket.close(realtimeClose.serverFull, 'SERVER_FULL');
}

function flightTabId(value: unknown): string | undefined {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{16,64}$/.test(value) ? value : undefined;
}

function reserveLaunch(response: ServerResponse, key: string, tab?: string, ticket = false) {
  if (response.destroyed) return;
  const slot = admission.reserve(key, tab, ticket);
  if (!slot) { serverFull(response); return; }
  if (slot.kind === 'reservation') {
    response.once('close', () => {
      if (response.statusCode >= 400 || !response.writableFinished) admission.cancel(key, tab, slot);
    });
  }
  return slot;
}

function rateLimited(response: ServerResponse, retryAfterMs: number): void {
  response.setHeader('Access-Control-Expose-Headers', 'Retry-After');
  response.writeHead(429, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': String(Math.max(1, Math.ceil(retryAfterMs / 1000))) });
  response.end(JSON.stringify({ error: rateLimitMessage }));
}
function limitedBy(scope: string, identity: string, rule: RateLimitRule): { limited: boolean; retryAfterMs: number } {
  const result = securityLimiter.attempt(scope, identity, rule);
  return { limited: !result.allowed, retryAfterMs: result.retryAfterMs };
}
function nativeVerificationLimited(response: ServerResponse, identity: { pilotId: string; clientIp: string }): boolean {
  const pilot = limitedBy('native-verify-pilot', identity.pilotId, securityLimits.nativePurchasePilot);
  const ip = limitedBy('native-verify-ip', identity.clientIp, securityLimits.nativePurchaseIp);
  if (!pilot.limited && !ip.limited) return false;
  rateLimited(response, Math.max(pilot.retryAfterMs, ip.retryAfterMs));
  return true;
}

function reconcilePaidFirehawk(profile: PlayerProfile): PlayerProfile {
  let reconciled = firehawkPayments.completedForPilot(profile.pilotId)
    ? profileStore.grantAircraftEntitlements(profile.pilotId, ['fighter'], `stripe:${firehawkPayments.mode}`) ?? profile
    : profile;
  for (const source of nativePurchaseLedger.activeNativeSourcesForPilot(profile.pilotId)) {
    reconciled = profileStore.grantAircraftEntitlements(profile.pilotId, ['fighter'], source) ?? reconciled;
  }
  return reconciled;
}
function syncWalletProfile(pilotId: string): void {
  for (const [id, player] of players)
    if (isHumanPilot(player) && player.pilotId === pilotId) sendProfile(id, undefined, undefined, undefined, undefined, true);
}
function refundNativeTokens(provider: NativePurchaseProvider, transactionId: string, quantity: number): void {
  const reversal = profileStore.refundVerifiedSkyTokenPurchase(provider, transactionId, quantity);
  if (reversal.applied && reversal.profile) syncWalletProfile(reversal.profile.pilotId);
}
function revokeNativeFirehawk(provider: NativePurchaseProvider, transactionId: string, originalId?: string): void {
  const updated = profileStore.purchaseTransaction(() => {
    const revoked = nativePurchaseLedger.revoke(provider, transactionId, Date.now(), originalId);
    if (!revoked || nativePurchaseLedger.hasActiveSource(revoked.pilotId, revoked.source)) return;
    return profileStore.revokeAircraftEntitlementSource(revoked.pilotId, 'fighter', revoked.source);
  });
  if (updated) syncRefundedFirehawkProfile(updated.pilotId, updated);
}
const analyticsContexts = new Map<string, AnalyticsContext>();
const lastClientCrashAnalytics = new Map<string, number>();
function recordAnalytics(playerId: string, eventName: AnalyticsEventName, details: { amount?: number; source?: string; metadata?: Record<string, string | number | boolean> } = {}, now = Date.now()): void {
  const player = players.get(playerId); const context = analyticsContexts.get(playerId);
  if (!isHumanPilot(player) || !context) return;
  analyticsStore.recordEvent({ ...context, cityId: player.cityId, aircraftType: player.aircraftType }, eventName, details, now);
}
const testerCodeHash = configuredTesterCodeHash();
const testerCodeEnabled = Boolean(testerCodeHash);
function redeemTesterCode(pilotId: string, value: unknown, clientIp: string): { ok: boolean; reason: string; profile?: PlayerProfile } {
  if (!testerCodeEnabled || !testerCodeHash) return { ok: false, reason: 'Access code redemption unavailable.' };
  const pilotLimit = limitedBy('tester-pilot', pilotId, securityLimits.testerPilot);
  const ipLimit = limitedBy('tester-ip', clientIp, securityLimits.testerIp);
  if (pilotLimit.limited || ipLimit.limited) return { ok: false, reason: rateLimitMessage };
  const supplied = typeof value === 'string' ? value.trim() : '';
  if (!supplied) return { ok: false, reason: 'Invalid access code' };
  const digest = createHash('sha256').update(supplied).digest();
  if (digest.length !== testerCodeHash.length || !timingSafeEqual(digest, testerCodeHash)) return { ok: false, reason: 'Invalid access code' };
  const profile = profileStore.grantAircraftEntitlements(pilotId, ['fighter'], 'tester');
  return profile ? { ok: true, reason: 'Redspear Fighter Unlocked', profile } : { ok: false, reason: 'Profile unavailable.' };
}
type FormationState = { memberIds: [string, string]; qualifiedAt: number; active: boolean; lastRewardAt: number };
const cityKings = new Map<CityId, string>();
const formations = new Map<CityId, Map<string, FormationState>>();
const formationDelayMs = 5_000;
const formationRewardMs = 15_000;
const socialRewards = {
  formation: { score: 40, credits: 0 },
} as const;

const chaosActionCooldownMs = 8_000;
const chaosActionValues: Record<string, number> = {
  stunt: 35,
  nearMiss: 45,
  hit: 55,
  eventGate: 60,
  risk: 50,
};
const playerChaos = new Map<string, { multiplier: number; lastAction?: string; lastAt: number }>();
type PlayerHeat = { value: number; level: number; updatedAt: number; lastBroadcastAt: number; lastDangerAt: number };
const heatTiers = [0, 20, 45, 75, 110, 150] as const;
const heatMultipliers = [1, 1.05, 1.10, 1.20, 1.35, 1.50] as const;
const heatGains = {
  kill: 36,
  stunt: 7,
  nearMiss: 9,
  eventWin: 22,
  riskBank: 16,
  dangerousFlight: 4,
} as const;
const heatDecayPerMinute = 5;
const heatDangerCooldownMs = 10_000;
const heatKillCooldownMs = 120_000;
const playerHeat = new Map<string, PlayerHeat>();
const recentBountyKills = new Map<string, number>();
const recentHeatKills = new Map<string, number>();
const masteryCooldowns = new Map<string, number>();
const masteryValues: Partial<Record<ObjectiveActivity, number>> = { stunt: 18, territoryCapture: 55, event: 35, discovery: 24, kill: 45, landing: 16, challenge: 32, distance: 0.004 };
const masteryCooldownMs: Partial<Record<ObjectiveActivity, number>> = { stunt: 5_000, territoryCapture: 60_000, event: 30_000, discovery: 0, kill: heatKillCooldownMs, landing: 30_000, challenge: 30_000, distance: 30_000 };

type TerritoryRuntime = {
  definition: CityTerritory;
  controllerId?: string;
  capturingPlayerId?: string;
  captureProgress: number;
  contested: boolean;
  lastRewardAt: number;
  lastBroadcastAt: number;
  lastContestedHeatAt: Map<string, number>;
  defenseAttackerId?: string;
  defenseNotifiedOwnerId?: string;
  defenderBotId?: string;
  defenseMissingSince?: number;
  defenseLastDiagnosticAt?: number;
  defenseLastMoveAt?: number;
  defenseLastPosition?: { x: number; z: number };
  defenderLostForAttackerId?: string;
  aiRecaptureBlockedUntil?: number;
};
const territoryTickMs = 400;
const territoryAiRecaptureGraceMs = 60_000;
const territoryCaptureRewardCooldownMs = 120_000;
const territoryControlRewardMs = 45_000;
const territoryRewardCooldown = new Map<string, number>();
const cityTerritoryState = new Map<CityId, Map<string, TerritoryRuntime>>();

// `ws` will otherwise retain every outgoing frame for a client that has
// stopped consuming data (a backgrounded/crashed tab can remain OPEN for a
// long time).  State traffic is continuous, so that queue must be bounded.
const stabilityDiagnosticsEnabled = localQaEnabled();
const transformRejectLogAt = new Map<string, number>();
type TransformWorldBounds = { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number };
function buildTransformWorldBounds(cityId: CityId): TransformWorldBounds {
  const airports = cityAirports[cityId];
  const territories = territoriesForCity(cityId);
  const minX = Math.min(...airports.map(airport => airport.x - airport.runwayLength), ...territories.map(territory => territory.bounds.minX));
  const maxX = Math.max(...airports.map(airport => airport.x + airport.runwayLength), ...territories.map(territory => territory.bounds.maxX));
  const minZ = Math.min(...airports.map(airport => airport.z - airport.runwayLength), ...territories.map(territory => territory.bounds.minZ));
  const maxZ = Math.max(...airports.map(airport => airport.z + airport.runwayLength), ...territories.map(territory => territory.bounds.maxZ));
  // Airport/territory extents do not cover the whole rendered city. In
  // particular, M6's authorized airborne start lies east of those extents.
  const city = cityRegistry[cityId];
  const origin = city.worldOrigin as { x: number; z: number };
  const halfSize = Number(city.worldSize) / 2;
  return {
    minX: Math.min(minX - 30_000, origin.x - halfSize), maxX: Math.max(maxX + 30_000, origin.x + halfSize),
    minY: -2_000, maxY: 40_000,
    minZ: Math.min(minZ - 30_000, origin.z - halfSize), maxZ: Math.max(maxZ + 30_000, origin.z + halfSize),
  };
}
const transformWorldBounds: Record<CityId, TransformWorldBounds> = {
  dallas: buildTransformWorldBounds('dallas'),
  milwaukee: buildTransformWorldBounds('milwaukee'),
};
const wsPayloadWindow = {
  largestBytes: 0,
  largestType: 'none',
  sentBytes: 0,
  sentMessages: 0,
  droppedBackpressureFrames: 0,
};
const fireBlockedDebugAt = new Map<string, number>();

const port = Number(process.env.PORT ?? 8091);
const configuredWebOrigin = release.webOrigin;
const push = startPush(profileDatabasePath, analyticsStore, analyticsScope);
const clientDist = resolve(fileURLToPath(new URL('../../client/dist/', import.meta.url)));
const contentTypes: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.avif': 'image/avif',
  '.jpg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webm': 'video/webm',
  '.webp': 'image/webp',
};

function cacheControlFor(filePath: string): string {
  const extension = extname(filePath);
  // The HTML shell and manifest choose the current hashed module/chunk set.
  // They must never be kept across a local production rebuild, otherwise a
  // browser can boot an old Dallas streamer against a newly replaced build.
  if (extension === '.html' || filePath.endsWith(`${sep}manifest.json`)) return 'no-store';
  // Vite hashes top-level bundles. Models under assets/models use stable URLs.
  if (/^assets[\\/][^\\/]+-[\w-]{8}\.(js|css)$/.test(filePath.slice(clientDist.length + 1)))
    return 'public, max-age=31536000, immutable';
  return 'no-cache';
}

async function serveFile(filePath: string, response: ServerResponse, headOnly: boolean): Promise<boolean> {
  try {
    const file = await stat(filePath);
    if (!file.isFile()) return false;
    const hubPlaylist = filePath.endsWith(`${sep}audio${sep}production${sep}hub-playlist.m4a`)
      || filePath.endsWith(`${sep}audio${sep}production${sep}hub-playlist.ogg`);
    if (hubPlaylist) {
      const headers = {
        'Content-Type': extname(filePath) === '.m4a' ? 'audio/mp4' : 'audio/ogg',
        'Cache-Control': cacheControlFor(filePath),
        'Accept-Ranges': 'bytes',
      };
      const range = response.req.headers.range;
      if (!headOnly && range) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(range);
        const start = match?.[1] ? Number(match[1]) : Math.max(0, file.size - Number(match?.[2]));
        const end = match?.[1] && match[2] ? Math.min(Number(match[2]), file.size - 1) : file.size - 1;
        if (!match || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end) {
          response.writeHead(416, { ...headers, 'Content-Range': `bytes */${file.size}` }).end();
          return true;
        }
        response.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${file.size}`, 'Content-Length': end - start + 1 });
        createReadStream(filePath, { start, end }).on('error', () => response.destroy()).pipe(response);
      } else {
        response.writeHead(200, { ...headers, 'Content-Length': file.size });
        if (headOnly) response.end();
        else createReadStream(filePath).on('error', () => response.destroy()).pipe(response);
      }
      return true;
    }
    response.setHeader('Content-Type', contentTypes[extname(filePath)] ?? 'application/octet-stream');
    response.setHeader('Cache-Control', cacheControlFor(filePath));
    const asset = await staticAsset(clientDist, filePath, file, response);
    if (!asset) return true; // Already revalidated with a 304.
    response.writeHead(200, { 'Content-Length': asset.length });
    if (headOnly) response.end();
    else createReadStream(asset.path).on('error', () => response.destroy()).pipe(response);
    return true;
  } catch {
    return false;
  }
}

class InvalidBody extends Error {
  constructor(readonly status: 400 | 413) { super('Invalid request body'); }
}

async function readJson(request: IncomingMessage, maximum = 16_384): Promise<Record<string, unknown>> {
  const body = await readRawBody(request, maximum);
  if (!body) throw new InvalidBody(413);
  let value: unknown;
  try { value = JSON.parse(body.toString('utf8')); } catch { throw new InvalidBody(400); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new InvalidBody(400);
  return value as Record<string, unknown>;
}

async function readForm(request: IncomingMessage): Promise<URLSearchParams> {
  const body = await readRawBody(request, 16_384);
  if (!body) throw new InvalidBody(413);
  return new URLSearchParams(body.toString('utf8'));
}

async function readRawBody(request: IncomingMessage, maximum = 1_048_576): Promise<Buffer | undefined> {
  if (Number(request.headers['content-length']) > maximum) return undefined;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > maximum) { request.resume(); return undefined; }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks, size);
}

function secureCookieRequest(request: IncomingMessage): boolean {
  if (release.environment === 'production' || release.environment === 'staging') return true;
  return !/^(localhost|127\.0\.0\.1)(:\d{1,5})?$/i.test(request.headers.host ?? '');
}

function sessionCookie(request: IncomingMessage, token: string, expiresAt: number): string {
  const nativeRequest = isNativeAppOrigin(String(request.headers.origin ?? ''));
  return pilotSessions.cookie(token, secureCookieRequest(request), expiresAt, nativeRequest ? 'None' : 'Lax');
}

function jsonResponse(response: ServerResponse, status: number, payload: unknown): void {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(payload));
}

function authLimiterIdentity(email: unknown): string {
  const normalized = normalizeAccountEmail(email) ?? 'invalid';
  return createHash('sha256').update(normalized).digest('hex');
}

function oauthProvider(value: unknown): OAuthProvider | undefined {
  return value === 'google' || value === 'apple' ? value : undefined;
}

function nativeAuthPlatform(request: IncomingMessage): NativeAuthPlatform | undefined {
  return nativePlatformForOrigin(String(request.headers.origin ?? ''));
}

function sponsorQaPlatform(request: IncomingMessage): 'web' | 'ios' | 'android' | 'unknown' {
  if (sponsorshipGates.productionServing) {
    const native = nativeAuthPlatform(request);
    if (native) return native;
    return request.headers.origin === configuredWebOrigin || request.headers['sec-fetch-site'] === 'same-origin' ? 'web' : 'unknown';
  }
  const address = request.socket.remoteAddress ?? '';
  if (address !== '::1' && !address.startsWith('127.') && !address.startsWith('::ffff:127.')) return 'unknown';
  return nativeAuthPlatform(request) ?? 'web';
}

function nativeRecoveryAvailable(platform: NativeAuthPlatform | undefined): boolean {
  return platform === 'ios' ? nativePurchaseVerifier.appleEnabled :
    platform === 'android' && nativePurchaseVerifier.googleEnabled;
}

function skyTokenCommerceAvailable(request: IncomingMessage): boolean {
  const platform = nativeAuthPlatform(request);
  if (platform === 'ios') return nativePurchaseVerifier.skyTokenCheckoutEnabled('apple');
  if (platform === 'android') return nativePurchaseVerifier.skyTokenCheckoutEnabled('google');
  return skyTokenPayments.enabled;
}

function analyticsPlatform(request: IncomingMessage): NonNullable<AnalyticsContext['platform']> {
  const native = nativeAuthPlatform(request);
  if (native) return native;
  return /\b(?:Mobile|Android|iPhone|iPad)\b/i.test(String(request.headers['user-agent'] ?? '')) ? 'mobile_web' : 'desktop_web';
}

function recordTokenAircraftUnlock(request: IncomingMessage, profile: PlayerProfile, aircraftType: AircraftType, tokens: number, source: 'garage' | 'cosmetic'): void {
  const context = { pilotId: profile.pilotId, aircraftType, platform: analyticsPlatform(request), ...analyticsScope };
  analyticsStore.recordEvent(context, 'aircraft_unlocked', { source: 'sky_tokens' });
  analyticsStore.recordEvent(context, 'sky_token_spent', { amount: tokens, source });
  if (aircraftType === 'fighter') {
    // Token spending is an acquisition, not a second cash payment.
    analyticsStore.recordEvent(context, 'firehawk_purchase_succeeded', { source: 'sky_tokens' });
  }
}

function nativeProviderDisplayName(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const normalized = value.normalize('NFKC').replace(/[\u0000-\u001f\u007f]/g, '').trim().replace(/\s+/g, ' ');
  return normalized ? normalized.slice(0, 200) : undefined;
}

function redirectOAuthResult(response: ServerResponse, returnTo: string, provider: OAuthProvider, result: 'success' | 'collision' | 'failed', linked = false): void {
  if (result === 'failed') monitor.counts.authenticationFailures++;
  const target = new URL(returnTo);
  target.searchParams.set('auth', result);
  target.searchParams.set('provider', provider);
  if (linked) target.searchParams.set('linked', '1');
  response.writeHead(303, { Location: target.toString(), 'Cache-Control': 'no-store' });
  response.end();
}

function validRequestTarget(request: IncomingMessage): boolean {
  const target = request.url;
  return !!target && target.startsWith('/') && !target.startsWith('//') && !target.includes('\\');
}

let shuttingDown = false;
const httpServer = createServer({ headersTimeout: 15_000, requestTimeout: 30_000 }, (request, response) => {
  if (shuttingDown) { response.writeHead(503, { Connection: 'close' }); response.end(); return; }
  if (deployment.paused) {
    const health = request.method === 'GET' && request.url === '/health' && monitor.ready();
    response.writeHead(health ? 200 : 503, { 'Cache-Control': 'no-store', Connection: 'close' });
    response.end(health ? 'ok' : 'Maintenance');
    return;
  }
  deployment.track(handleHttpRequest(request, response).catch(error => {
    monitor.checkDatabaseError(error);
    if (!(error instanceof InvalidBody)) capacity?.error(error);
    if (response.destroyed || response.writableEnded) return;
    if (response.headersSent) { response.destroy(); return; }
    const status = error instanceof InvalidBody ? error.status : 500;
    if (status === 500) console.error('[server] Request failed');
    jsonResponse(response, status, { error: status === 500 ? 'Service unavailable.' : 'Invalid request body.' });
  }));
});

async function handleHttpRequest(request: IncomingMessage, response: ServerResponse): Promise<void> {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.setHeader('Content-Security-Policy', "script-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
  if (!validRequestTarget(request)) { jsonResponse(response, 400, { error: 'Bad request.' }); return; }
  response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  const requestOrigin = request.headers.origin;
  const trustedOrigin = applyCors(request, response, configuredWebOrigin);
  if (request.method === 'OPTIONS') {
    if (!requestOrigin || !trustedOrigin) { response.writeHead(403); response.end(); return; }
    response.writeHead(204, { 'Access-Control-Allow-Methods': 'GET,POST', 'Access-Control-Allow-Headers': 'Content-Type, X-Expected-Pilot' }); response.end(); return;
  }
  const requestUrl = new URL(request.url ?? '/', 'http://localhost');
  if (requestUrl.pathname === '/health') {
    const ready = monitor.ready();
    response.writeHead(ready ? 200 : 503, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    response.end(ready ? 'ok' : 'unavailable');
    return;
  }

  if (requestUrl.pathname.startsWith('/api/') || requestUrl.pathname.startsWith('/admin/')) {
    response.once('finish', () => monitor.response(requestUrl.pathname, response.statusCode,
      response.statusCode === 503 && response.hasHeader('Retry-After')));
  }
  if (rejectsApiRequestOrigin(request, requestUrl.pathname, configuredWebOrigin)) {
    jsonResponse(response, 403, { error: 'Request origin is not allowed.' }); return;
  }
  if(requestUrl.pathname==='/api/sky-duel/presence'){
    if(request.method!=='GET'){response.writeHead(405,{Allow:'GET'});response.end();return;}
    const now=Date.now();
    if(!skyDuelPresenceCache||skyDuelPresenceCache.expires<=now){
      skyDuelPresenceCache={online:skyDuelOnlineCount(skyDuelQueue.values(),skyDuelSessions.values(),players,hasOpenPlayerSocket),expires:now+5000};
    }
    jsonResponse(response,200,{online:skyDuelPresenceCache.online});return;
  }
  // Both endpoints can accept waitlist data. Reject before reading any submitted details.
  const emailWaitlistRequest = requestUrl.pathname === '/api/sponsorship/waitlist';
  if (emailWaitlistRequest || requestUrl.pathname === '/api/sponsorship/inquiries') {
    const iosWaitlist = iosEmailWaitlistEnabled && nativePlatformForOrigin(request.headers.origin) === 'ios';
    const available = emailWaitlistRequest ? sponsorshipEnabled || iosWaitlist : sponsorshipInquiriesEnabled;
    if (request.method === 'GET') {
      jsonResponse(response, 200, { available }); return;
    }
    if (request.method !== 'POST') { response.writeHead(405, { Allow: 'GET, POST' }); response.end(); return; }
    if (!available) { jsonResponse(response, 503, { error: 'Online inquiries are temporarily unavailable.' }); return; }
    const inquiryOrigin = String(request.headers.origin ?? '');
    const inquiryHost = String(request.headers.host ?? '').toLowerCase();
    let sameSite = false;
    try { sameSite = new URL(inquiryOrigin).host.toLowerCase() === inquiryHost; } catch { /* Reject missing or invalid origins. */ }
    if (!sameSite && !isNativeAppOrigin(inquiryOrigin)) {
      jsonResponse(response, 403, { error: 'Request origin is not allowed.' }); return;
    }
    const contentType = String(request.headers['content-type'] ?? '').toLowerCase();
    if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/.test(contentType)) {
      jsonResponse(response, 415, { error: 'JSON is required.' }); return;
    }
    if (!sameOriginJsonRequest(request, configuredWebOrigin)) {
      jsonResponse(response, 403, { error: 'Request origin is not allowed.' }); return;
    }
    const declaredSize = Number(request.headers['content-length'] ?? 0);
    if (declaredSize > 4096) { jsonResponse(response, 413, { error: 'Inquiry is too large.' }); return; }
    const raw = await readRawBody(request, 4096);
    if (!raw) { jsonResponse(response, 413, { error: 'Inquiry is too large.' }); return; }
    let parsed: unknown;
    try { parsed = JSON.parse(raw.toString('utf8')); } catch { jsonResponse(response, 400, { error: 'Invalid inquiry.' }); return; }
    const inquiry = validateSponsorshipInquiry(parsed);
    if (!inquiry || emailWaitlistRequest && !(inquiry.requestKind === 'WAITLIST' && inquiry.emailOnly === true)) { jsonResponse(response, 400, { error: 'Invalid inquiry.' }); return; }
    const ipLimit = limitedBy('sponsorship-inquiry-ip', trustedClientIp(request), securityLimits.sponsorshipInquiryIp);
    if (ipLimit.limited) { rateLimited(response, ipLimit.retryAfterMs); return; }
    try {
      const result = sponsorshipInquiryStore.create(inquiry);
      if ('limited' in result) { rateLimited(response, result.retryAfterMs); return; }
      jsonResponse(response, 201, { requestId: result.id, status: 'RECEIVED' });
    } catch {
      jsonResponse(response, 503, { error: 'Online inquiries are temporarily unavailable.' });
    }
    return;
  }
  if (requestUrl.pathname === '/api/sponsorship/catalog') {
    if (request.method !== 'GET') { response.writeHead(405, { Allow: 'GET' }); response.end(); return; }
    try {
      jsonResponse(response, 200, sponsorshipDelivery.catalog(new Date(), sponsorQaPlatform(request)));
    } catch {
      jsonResponse(response, 503, { error: 'Sponsor catalog unavailable.' });
    }
    return;
  }
  if (requestUrl.pathname === '/api/sponsorship/events') {
    if (request.method !== 'POST') { response.writeHead(405, { Allow: 'POST' }); response.end(); return; }
    if (!sponsorMeasurementEnabled(process.env, sponsorshipGates)) { jsonResponse(response, 503, { error: 'Measurement unavailable.' }); return; }
    const eventOrigin = String(request.headers.origin ?? '');
    let sameSite = false;
    try { sameSite = new URL(eventOrigin).host.toLowerCase() === String(request.headers.host ?? '').toLowerCase(); } catch { /* fail closed */ }
    if (!sameSite && !isNativeAppOrigin(eventOrigin)) {
      jsonResponse(response, 403, { error: 'Request origin is not allowed.' }); return;
    }
    if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(String(request.headers['content-type'] ?? ''))) {
      jsonResponse(response, 415, { error: 'JSON is required.' }); return;
    }
    if (!sameOriginJsonRequest(request, configuredWebOrigin)) {
      jsonResponse(response, 403, { error: 'Request origin is not allowed.' }); return;
    }
    if (Number(request.headers['content-length'] ?? 0) > 8192) { jsonResponse(response, 413, { error: 'Batch is too large.' }); return; }
    const raw = await readRawBody(request, 8192);
    if (!raw) { jsonResponse(response, 413, { error: 'Batch is too large.' }); return; }
    let input: unknown;
    try { input = JSON.parse(raw.toString('utf8')); } catch { jsonResponse(response, 400, { error: 'Invalid batch.' }); return; }
    if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => key !== 'events') ||
      !Array.isArray((input as { events?: unknown }).events) || (input as { events: unknown[] }).events.length < 1 ||
      (input as { events: unknown[] }).events.length > 20 || !(input as { events: unknown[] }).events.every(validSponsorEvent)) {
      jsonResponse(response, 400, { error: 'Invalid batch.' }); return;
    }
    const ipLimit = limitedBy('sponsorship-event-ip', trustedClientIp(request), securityLimits.sponsorshipEventIp);
    if (ipLimit.limited) { rateLimited(response, ipLimit.retryAfterMs); return; }
    try {
      const result = sponsorshipMeasurementStore.ingest((input as { events: import('./sponsorship-measurement.js').SponsorEvent[] }).events,
        sponsorshipDelivery, sponsorshipManagementStore, sponsorQaPlatform(request));
      jsonResponse(response, 202, result);
    } catch (error) {
      jsonResponse(response, error instanceof Error && /Invalid|Ineligible/.test(error.message) ? 400 : 503, { error: 'Measurement unavailable.' });
    }
    return;
  }
  const sponsorCreativeMatch = /^\/api\/sponsorship\/creative\/([0-9a-f-]{36})$/.exec(requestUrl.pathname);
  if (sponsorCreativeMatch) {
    if (request.method !== 'GET') { response.writeHead(405, { Allow: 'GET' }); response.end(); return; }
    try {
      const catalog = sponsorshipDelivery.catalog(new Date(), sponsorQaPlatform(request));
      if (catalog.hub?.creativeId !== sponsorCreativeMatch[1] && !catalog.world.some(item => item.creativeId === sponsorCreativeMatch[1])) {
        response.writeHead(404); response.end(); return;
      }
      const asset = sponsorshipManagementStore.readCreativeBytes(sponsorCreativeMatch[1]);
      if (!asset || requestUrl.searchParams.get('v') !== asset.sha256) { response.writeHead(404); response.end(); return; }
      response.writeHead(200, { 'Content-Type': asset.format === 'JPEG' ? 'image/jpeg' : asset.format === 'PNG' ? 'image/png' : 'image/webp',
        'Cache-Control': 'private, max-age=60', 'Content-Length': asset.bytes.length });
      response.end(asset.bytes);
    } catch { response.writeHead(404); response.end(); }
    return;
  }
  if (requestUrl.pathname === '/api/sponsorship/reports') {
    if (request.method !== 'POST') { response.writeHead(405, { Allow: 'POST' }); response.end(); return; }
    const reportOrigin = String(request.headers.origin ?? '');
    let sameSite = false;
    try { sameSite = new URL(reportOrigin).host.toLowerCase() === String(request.headers.host ?? '').toLowerCase(); } catch { /* fail closed */ }
    if ((!sameSite && !isNativeAppOrigin(reportOrigin)) || !sameOriginJsonRequest(request, configuredWebOrigin)) {
      jsonResponse(response, 403, { error: 'Request origin is not allowed.' }); return;
    }
    if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(String(request.headers['content-type'] ?? ''))) {
      jsonResponse(response, 415, { error: 'JSON is required.' }); return;
    }
    if (Number(request.headers['content-length'] ?? 0) > 2048) { jsonResponse(response, 413, { error: 'Report is too large.' }); return; }
    const raw = await readRawBody(request, 2048);
    if (!raw) { jsonResponse(response, 413, { error: 'Report is too large.' }); return; }
    let input: Record<string, unknown>;
    try { input = JSON.parse(raw.toString('utf8')) as Record<string, unknown>; } catch { jsonResponse(response, 400, { error: 'Invalid report.' }); return; }
    if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !['campaignId','creativeId','reason','description'].includes(key)) ||
      typeof input.campaignId !== 'string' || typeof input.creativeId !== 'string' ||
      !sponsorReportReasons.includes(input.reason as (typeof sponsorReportReasons)[number]) ||
      (input.description !== undefined && (typeof input.description !== 'string' || input.description.trim().length > 300 || /[\u0000-\u001f\u007f]/.test(input.description)))) {
      jsonResponse(response, 400, { error: 'Invalid report.' }); return;
    }
    try {
      const catalog = sponsorshipDelivery.catalog(new Date(), sponsorQaPlatform(request));
      const sponsor = catalog.hub?.campaignId === input.campaignId && catalog.hub?.creativeId === input.creativeId ? catalog.hub : undefined;
      if (!sponsor) { jsonResponse(response, 400, { error: 'Invalid report.' }); return; }
      const ip = trustedClientIp(request);
      const duplicateKey = `${ip}:${sponsor.campaignId}:${input.reason}`;
      const duplicateUntil = acceptedSponsorReports.get(duplicateKey) ?? 0;
      if (duplicateUntil > Date.now()) { rateLimited(response, duplicateUntil - Date.now()); return; }
      const general = limitedBy('sponsorship-report-ip', ip, securityLimits.sponsorshipReportIp);
      if (general.limited) { rateLimited(response, general.retryAfterMs); return; }
      const description = typeof input.description === 'string' ? input.description.trim() || null : null;
      const id = sponsorshipReportStore.create(sponsor, input.reason as (typeof sponsorReportReasons)[number], description);
      if (acceptedSponsorReports.size >= 20_000) for (const [key, until] of acceptedSponsorReports) if (until <= Date.now()) acceptedSponsorReports.delete(key);
      if (acceptedSponsorReports.size >= 20_000) acceptedSponsorReports.delete(acceptedSponsorReports.keys().next().value!);
      acceptedSponsorReports.set(duplicateKey, Date.now() + 60 * 60_000);
      jsonResponse(response, 201, { reportId: id, status: 'RECEIVED' });
    } catch { jsonResponse(response, 503, { error: 'Report unavailable.' }); }
    return;
  }
  if (requestUrl.pathname.startsWith('/api/sponsorship/')) {
    jsonResponse(response, 404, { error: 'Not found.' }); return;
  }
  if (requestUrl.pathname === '/api/rewarded-ads/admob/ssv') {
    if (!rewardedAdStore.configuration.enabled) { jsonResponse(response, 404, { error: 'Not found.' }); return; }
    if (request.method !== 'GET') { response.writeHead(405, { Allow: 'GET' }); response.end(); return; }
    const callbackLimit = limitedBy('rewarded-ad-ssv-ip', trustedClientIp(request), securityLimits.rewardedAdSsvIp);
    if (callbackLimit.limited) { rateLimited(response, callbackLimit.retryAfterMs); return; }
    let verified;
    try {
      verified = await admobSsvVerifier.verify(request.url ?? '');
    } catch {
      console.warn('[rewarded-ad] callback verification failed');
      jsonResponse(response, 401, { error: 'Reward verification failed.' });
      return;
    }
    try {
      const granted = rewardedAdStore.grantVerifiedReward(verified);
      if (granted.ok && granted.rewarded && !granted.duplicate && granted.pilotId) {
        if (granted.rewardCredits) syncWalletProfile(granted.pilotId);
        const context: AnalyticsContext = { pilotId: granted.pilotId, platform: granted.platform, ...analyticsScope };
        analyticsStore.recordEvent(context, 'rewarded_ad_verified', { source: 'admob' });
        analyticsStore.recordEvent(context, 'rewarded_ad_reward_granted', {
          amount: granted.rewardCredits, source: 'admob', metadata: { provider: 'ADMOB' },
        });
      }
      if (!granted.ok) console.warn('[rewarded-ad] verified callback rejected', granted.code ?? 'unknown');
      jsonResponse(response, granted.code === 'BALANCE_LIMIT' ? 503 : 200, { ok: granted.ok, rewarded: granted.rewarded, duplicate: granted.duplicate });
    } catch (error) {
      monitor.checkDatabaseError(error);
      monitor.counts.webhookProcessingErrors++;
      console.warn('[rewarded-ad] verified callback settlement unavailable');
      jsonResponse(response, 503, { error: 'Reward settlement unavailable.' });
    }
    return;
  }
  if (requestUrl.pathname === '/api/gameplay/admission') {
    if (request.method !== 'POST') { response.writeHead(405, { Allow: 'POST' }); response.end(); return; }
    if (!sameOriginJsonRequest(request, configuredWebOrigin)) { jsonResponse(response, 403, { error: 'Request could not be verified.' }); return; }
    const payload = await readJson(request);
    const tab = flightTabId(payload?.flightTab);
    if (!tab || !payload || (payload.action !== 'reserve' && payload.action !== 'cancel' && payload.action !== 'exit') ||
        Object.keys(payload).some(k => k !== 'action' && k !== 'flightTab')) {
      jsonResponse(response, 400, { error: 'Invalid admission request.' }); return;
    }
    const identity = authenticatedIdentity(request, response);
    if (!identity) return;
    const key = identity.session.tokenHash;
    if (payload.action === 'cancel') admission.cancel(key, tab);
    else if (payload.action === 'exit') admission.exit(key, tab);
    else {
      const pilot = limitedBy('flight-launch-pilot', identity.pilotId, securityLimits.realtimeTicketPilot);
      const ip = limitedBy('flight-launch-ip', identity.clientIp, securityLimits.socketIp);
      if (pilot.limited || ip.limited) { rateLimited(response, Math.max(pilot.retryAfterMs, ip.retryAfterMs)); return; }
      if (!reserveLaunch(response, key, tab)) return;
    }
    jsonResponse(response, 200, { ok: true }); return;
  }
  if (requestUrl.pathname === '/api/realtime-ticket') {
    if (request.method !== 'POST') { response.writeHead(405, { Allow: 'POST' }); response.end(); return; }
    if (requestOrigin !== 'capacitor://localhost' || !sameOriginJsonRequest(request, configuredWebOrigin)) {
      jsonResponse(response, 403, { error: 'Request could not be verified.' }); return;
    }
    const session = pilotSessions.resolveSession(request.headers.cookie);
    if (!session) { jsonResponse(response, 401, { error: 'Secure session required.' }); return; }
    const identity = { pilotId: session.pilotId, clientIp: trustedClientIp(request), session };
    const payload = await readJson(request);
    if (!payload) { jsonResponse(response, 400, { error: 'Invalid request.' }); return; }
    const pilotLimit = limitedBy('realtime-ticket-pilot', identity.pilotId, securityLimits.realtimeTicketPilot);
    const ipLimit = limitedBy('realtime-ticket-ip', identity.clientIp, securityLimits.realtimeTicketIp);
    if (pilotLimit.limited || ipLimit.limited) { rateLimited(response, Math.max(pilotLimit.retryAfterMs, ipLimit.retryAfterMs)); return; }
    if (!reserveLaunch(response, session.tokenHash, flightTabId(requestUrl.searchParams.get('flightTab')), true)) return;
    const issued = pilotSessions.issueWebSocketTicket(identity.session);
    if (!issued) { jsonResponse(response, 401, { error: 'Secure session required.' }); return; }
    jsonResponse(response, 200, issued);
    return;
  }
  if (requestUrl.pathname === '/api/referrals/validate') {
    if (request.method !== 'GET') { response.writeHead(405, { Allow: 'GET' }); response.end(); return; }
    const lookupLimit = limitedBy('referral-lookup-ip', trustedClientIp(request), securityLimits.referralLookupIp);
    if (lookupLimit.limited) { rateLimited(response, lookupLimit.retryAfterMs); return; }
    jsonResponse(response, 200, { valid: profileStore.validReferralCode(requestUrl.searchParams.get('code')) });
    return;
  }
  const publicPolicy = request.method === 'GET' || request.method === 'HEAD' ? policyPage(requestUrl.pathname) : undefined;
  if (publicPolicy) {
    response.writeHead(200, {
      'Referrer-Policy': 'no-referrer',
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
    });
    response.end(request.method === 'HEAD' ? undefined : publicPolicy);
    return;
  }
  const oauthCallbackMatch = /^\/api\/auth\/oauth\/(google|apple)\/callback$/.exec(requestUrl.pathname);
  if (oauthCallbackMatch) {
    const provider = oauthCallbackMatch[1] as OAuthProvider;
    const callbackLimit = limitedBy('oauth-callback-ip', trustedClientIp(request), securityLimits.oauthCallbackIp);
    if (callbackLimit.limited) { rateLimited(response, callbackLimit.retryAfterMs); return; }
    const expectedMethod = provider === 'apple' ? 'POST' : 'GET';
    if (request.method !== expectedMethod) { response.writeHead(405, { Allow: expectedMethod }); response.end(); return; }
    if (provider === 'apple' && !isAppleOAuthFormPostCallback(request, requestUrl.pathname)) {
      jsonResponse(response, 400, { error: 'Provider authentication failed.' }); return;
    }
    const form = provider === 'apple' ? await readForm(request) : requestUrl.searchParams;
    const state = form?.get('state') ?? '';
    const secure = secureCookieRequest(request);
    if (!matchesOAuthState(request.headers.cookie, provider, state, secure)) {
      jsonResponse(response, 400, { error: 'Provider authentication failed.' }); return;
    }
    response.setHeader('Set-Cookie', oauthStateCookie(provider, '', secure));
    const flow = pilotSessions.consumeOAuthFlow(state, provider);
    const current = pilotSessions.resolveSession(request.headers.cookie);
    if (!flow || flow.redirectUri.startsWith('native:') ||
        (current && current.tokenHash !== flow.session.tokenHash)) { jsonResponse(response, 400, { error: 'Provider authentication failed.' }); return; }
    if (flow.action === 'delete') {
      const config = webAuthProviders[provider];
      const code = form?.get('code');
      let result: 'mismatch' | 'pending' | 'revoked' = 'mismatch';
      try {
        if (config && config.redirectUri === flow.redirectUri && code && !form?.get('error')) {
          result = await verifyAndRevokeForDeletion(config, { code, nonce: flow.nonce, codeVerifier: flow.codeVerifier },
            verified => pilotSessions.requestProviderDeletion(flow, verified));
          if (result === 'revoked') pilotSessions.markProviderRevoked(flow);
        }
      } catch (error) { monitor.checkDatabaseError(error); }
      response.writeHead(result === 'mismatch' ? 403 : 202, {
        'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      });
      response.end(policyPage('/support', result));
      return;
    }
    try {
      const config = webAuthProviders[provider];
      const code = form?.get('code') ?? '';
      if (!config || config.redirectUri !== flow.redirectUri || !code || form?.get('error')) {
        redirectOAuthResult(response, flow.returnTo, provider, 'failed'); return;
      }
      const verified = await exchangeAndVerifyProviderCode(config, { code, nonce: flow.nonce, codeVerifier: flow.codeVerifier });
      if (provider === 'apple') {
        const userValue = form?.get('user');
        if (userValue && userValue.length <= 4_096) {
          try {
            const user = JSON.parse(userValue) as { name?: { firstName?: unknown; lastName?: unknown } };
            const name = [user.name?.firstName, user.name?.lastName].filter((part): part is string => typeof part === 'string' && part.trim().length > 0).join(' ').trim();
            if (name) verified.displayName = name.slice(0, 200);
          } catch { /* Apple's optional first-authorization profile is non-authoritative metadata. */ }
        }
      }
      const result = pilotSessions.completeProviderAuth(flow, verified);
      if (!result.ok || !result.identity || !result.cookie || !result.expiresAt) {
        redirectOAuthResult(response, flow.returnTo, provider, result.collision ? 'collision' : 'failed'); return;
      }
      profileStore.getOrCreate(result.identity.pilotId, 'Pilot');
      if (result.createdAccount) analyticsStore.recordEvent({ pilotId: result.identity.pilotId, ...analyticsScope, platform: analyticsPlatform(request) }, 'account_created', { source: result.referralAttributed ? 'referral' : 'unknown' });
      if (result.referralAttributed) analyticsStore.recordEvent({ pilotId: result.identity.pilotId, ...analyticsScope }, 'referral_signup_attributed');
      response.appendHeader('Set-Cookie', sessionCookie(request, result.cookie, result.expiresAt));
      closeSessionConnections(flow.session.tokenHash);
      redirectOAuthResult(response, flow.returnTo, provider, 'success', flow.action === 'link');
    } catch {
      console.warn('[auth] provider callback rejected', provider);
      redirectOAuthResult(response, flow.returnTo, provider, 'failed');
    }
    return;
  }
  if (requestUrl.pathname.startsWith('/api/auth/')) {
    const identity = authenticatedIdentity(request, response);
    if (!identity) return;
    profileStore.getOrCreate(identity.pilotId, identity.pilotName);
    if (requestUrl.pathname === '/api/auth/status') {
      if (request.method !== 'GET') { response.writeHead(405, { Allow: 'GET' }); response.end(); return; }
      const profile = reconcilePaidFirehawk(profileStore.getOrCreate(identity.pilotId, identity.pilotName));
      const platform = nativeAuthPlatform(request);
      const available = (provider: OAuthProvider) => Boolean(platform ? nativeProviderConfig(provider, platform) : webAuthProviders[provider]);
      const authProviders = { google: available('google'), apple: available('apple') };
      const firehawkRecoveryEnabled = platform ? nativeRecoveryAvailable(platform) : release.environment !== 'unknown';
      jsonResponse(response, 200, { account: pilotSessions.status(identity.session), authProviders, firehawkRecoveryEnabled, profile, serverNow: Date.now() });
      return;
    }
    if (request.method !== 'POST') { response.writeHead(405, { Allow: 'POST' }); response.end(); return; }
    if (!sameOriginJsonRequest(request, configuredWebOrigin)) { jsonResponse(response, 403, { error: 'Request could not be verified.' }); return; }
    const payload = await readJson(request);
    const currentSession = pilotSessions.resolveTokenHash(identity.session.tokenHash);
    if (!currentSession) {
      jsonResponse(response, 401, { error: 'Secure session required.' }); return;
    }
    if (requestUrl.pathname === '/api/auth/pilot-name' &&
        !sameProfileWriter(request.headers['x-expected-pilot'], identity.session, currentSession)) {
      jsonResponse(response, 409, { error: 'Pilot changed. Refresh before trying again.' }); return;
    }
    try {
      if (requestUrl.pathname === '/api/auth/native/start') {
        const platform = nativeAuthPlatform(request);
        const provider = oauthProvider(payload.provider);
        const action = payload.action === 'link' || payload.action === 'login' ? payload.action : undefined;
        if (!platform || !provider || !action || (provider === 'apple' && platform !== 'ios')) {
          jsonResponse(response, 400, { error: 'Invalid provider request.' }); return;
        }
        if (action === 'link') { jsonResponse(response, 409, { error: 'ACCOUNT_LINKING_DISABLED' }); return; }
        if (!identity.session.accountId && payload.guestSwitchConfirmed !== true) { jsonResponse(response, 409, { error: 'Confirm that signing in may make guest progress inaccessible on this device.' }); return; }
        const ipLimit = limitedBy('native-auth-start-ip', identity.clientIp, securityLimits.oauthStartIp);
        const pilotLimit = limitedBy('native-auth-start-pilot', identity.pilotId, securityLimits.oauthStartPilot);
        if (ipLimit.limited || pilotLimit.limited) { rateLimited(response, Math.max(ipLimit.retryAfterMs, pilotLimit.retryAfterMs)); return; }
        const config = nativeProviderConfig(provider, platform);
        if (!config) { jsonResponse(response, 503, { error: 'That sign-in provider is not configured yet.' }); return; }
        const marker = `native:${platform}`;
        const flow = pilotSessions.beginOAuthFlow(identity.session, provider, action, marker, marker, Date.now(), payload.referralCode);
        if (!flow) { jsonResponse(response, 409, { error: "You're already signed in. Log out first to use another account." }); return; }
        jsonResponse(response, 200, {
          state: flow.state,
          nonce: flow.nonce,
          provider,
          platform,
          ...(config.iosClientId ? { iosClientId: config.iosClientId } : {}),
          ...(config.serverClientId ? { serverClientId: config.serverClientId } : {}),
        });
        return;
      }
      if (requestUrl.pathname === '/api/auth/native/complete') {
        const platform = nativeAuthPlatform(request);
        const provider = oauthProvider(payload.provider);
        const state = typeof payload.state === 'string' ? payload.state : '';
        const idToken = typeof payload.idToken === 'string' ? payload.idToken : '';
        if (!platform || !provider || (provider === 'apple' && platform !== 'ios') || !state || !idToken) {
          jsonResponse(response, 400, { error: 'Provider authentication failed.' }); return;
        }
        const ipLimit = limitedBy('native-auth-complete-ip', identity.clientIp, securityLimits.oauthCallbackIp);
        const pilotLimit = limitedBy('native-auth-complete-pilot', identity.pilotId, securityLimits.oauthStartPilot);
        if (ipLimit.limited || pilotLimit.limited) { rateLimited(response, Math.max(ipLimit.retryAfterMs, pilotLimit.retryAfterMs)); return; }
        const flow = pilotSessions.consumeOAuthFlow(state, provider);
        const config = nativeProviderConfig(provider, platform);
        if (!flow || flow.session.tokenHash !== identity.session.tokenHash || flow.redirectUri !== `native:${platform}` || flow.returnTo !== `native:${platform}` || !config) {
          jsonResponse(response, 400, { error: 'Provider authentication failed.' }); return;
        }
        let verified: Awaited<ReturnType<typeof verifyNativeProviderToken>>;
        try {
          verified = await verifyNativeProviderToken(config, idToken, flow.nonce);
        } catch {
          jsonResponse(response, 401, { error: 'Provider authentication failed.' }); return;
        }
        if (flow.action === 'delete') {
          if (!pilotSessions.requestProviderDeletion(flow, verified)) {
            jsonResponse(response, 403, { error: 'Verify the same sign-in account.' }); return;
          }
          // Native sign-in returns only an ID token. It cannot revoke an OAuth grant.
          jsonResponse(response, 202, { requested: true, disconnect: provider });
          return;
        }
        if (provider === 'apple') verified.displayName = nativeProviderDisplayName(payload.displayName);
        const result = pilotSessions.completeProviderAuth(flow, verified);
        if (!result.ok || !result.identity || !result.cookie || !result.expiresAt) {
          jsonResponse(response, result.collision ? 409 : 401, { error: result.error ?? 'Provider authentication failed.' }); return;
        }
        const profile = reconcilePaidFirehawk(profileStore.getOrCreate(result.identity.pilotId, 'Pilot'));
        if (result.createdAccount) analyticsStore.recordEvent({ pilotId: result.identity.pilotId, ...analyticsScope, platform: analyticsPlatform(request) }, 'account_created', { source: result.referralAttributed ? 'referral' : 'unknown' });
        if (result.referralAttributed) analyticsStore.recordEvent({ pilotId: result.identity.pilotId, ...analyticsScope }, 'referral_signup_attributed');
        response.setHeader('Set-Cookie', sessionCookie(request, result.cookie, result.expiresAt));
        closeSessionConnections(flow.session.tokenHash);
        jsonResponse(response, 200, {
          account: pilotSessions.status(result.identity), profile,
          message: result.guestPreserved
            ? 'Account loaded. This device guest profile was preserved separately.'
            : 'Account loaded.',
          guestPreserved: result.guestPreserved === true,
        });
        return;
      }
      if (requestUrl.pathname === '/api/auth/oauth/start') {
        const provider = oauthProvider(payload.provider);
        const action = payload.action === 'link' || payload.action === 'login' ? payload.action : undefined;
        const returnTo = allowedOAuthReturn(payload.returnTo, String(request.headers.origin ?? ''), configuredWebOrigin);
        if (!provider || !action || !returnTo) { jsonResponse(response, 400, { error: 'Invalid provider request.' }); return; }
        if (action === 'link') { jsonResponse(response, 409, { error: 'ACCOUNT_LINKING_DISABLED' }); return; }
        if (!identity.session.accountId && payload.guestSwitchConfirmed !== true) { jsonResponse(response, 409, { error: 'Confirm that signing in may make guest progress inaccessible on this device.' }); return; }
        const ipLimit = limitedBy('oauth-start-ip', identity.clientIp, securityLimits.oauthStartIp);
        const pilotLimit = limitedBy('oauth-start-pilot', identity.pilotId, securityLimits.oauthStartPilot);
        if (ipLimit.limited || pilotLimit.limited) { rateLimited(response, Math.max(ipLimit.retryAfterMs, pilotLimit.retryAfterMs)); return; }
        const config = webAuthProviders[provider];
        if (!config) { jsonResponse(response, 503, { error: 'That sign-in provider is not configured yet.' }); return; }
        const flow = pilotSessions.beginOAuthFlow(identity.session, provider, action, config.redirectUri, returnTo, Date.now(), payload.referralCode);
        if (!flow) { jsonResponse(response, 409, { error: "You're already signed in. Log out first to use another account." }); return; }
        response.appendHeader('Set-Cookie', oauthStateCookie(provider, flow.state, secureCookieRequest(request)));
        jsonResponse(response, 200, { authorizationUrl: createAuthorizationUrl(config, {
          state: flow.state, nonce: flow.nonce, codeChallenge: flow.codeVerifier ? pkceChallenge(flow.codeVerifier) : undefined,
        }) });
        return;
      }
      if (requestUrl.pathname === '/api/auth/signup') {
        jsonResponse(response, 410, { error: 'Use Google or Apple to save progress across devices.' });
        return;
      }
      if (requestUrl.pathname === '/api/auth/login') {
        if (!identity.session.accountId && payload.guestSwitchConfirmed !== true) { jsonResponse(response, 409, { error: 'Confirm that signing in may make guest progress inaccessible on this device.' }); return; }
        const emailKey = authLimiterIdentity(payload.email);
        const ipLimit = limitedBy('login-ip', identity.clientIp, securityLimits.loginIp);
        const emailLimit = limitedBy('login-email', emailKey, securityLimits.loginEmail);
        if (ipLimit.limited || emailLimit.limited) { rateLimited(response, Math.max(ipLimit.retryAfterMs, emailLimit.retryAfterMs)); return; }
        const result = await pilotSessions.signIn(identity.session, payload.email, payload.password);
        if (!result.ok || !result.identity || !result.cookie || !result.expiresAt) {
          jsonResponse(response, 401, { error: result.error ?? 'Account request failed.' }); return;
        }
        const profile = reconcilePaidFirehawk(profileStore.getOrCreate(result.identity.pilotId, 'Pilot'));
        response.setHeader('Set-Cookie', sessionCookie(request, result.cookie, result.expiresAt));
        closeSessionConnections(identity.session.tokenHash);
        jsonResponse(response, 200, {
          account: pilotSessions.status(result.identity), profile,
          message: result.guestPreserved ? 'Account loaded. This device guest profile was preserved separately.' : 'Account loaded.',
          guestPreserved: result.guestPreserved === true,
        });
        return;
      }
      if (requestUrl.pathname === '/api/auth/logout') {
        if (!identity.session.accountId) { jsonResponse(response, 409, { error: 'Guest progress remains on this device. Sign in to protect it.' }); return; }
        const result = pilotSessions.signOut(identity.session);
        if (!result.identity || !result.cookie || !result.expiresAt) { jsonResponse(response, 400, { error: 'Unable to log out.' }); return; }
        // A post-account guest is deliberately fresh.  Seal legacy import so
        // cached values from the account being logged out cannot hydrate it.
        const profile = profileStore.createFreshGuest(result.identity.pilotId);
        response.setHeader('Set-Cookie', sessionCookie(request, result.cookie, result.expiresAt));
        closeSessionConnections(identity.session.tokenHash);
        jsonResponse(response, 200, { account: { state: 'guest' }, profile, message: 'Logged out. Continuing as a guest.' });
        return;
      }
      if (requestUrl.pathname === '/api/auth/pilot-name') {
        if (!identity.session.accountId) { jsonResponse(response, 401, { error: 'Sign in to change your pilot name.' }); return; }
        const limit = limitedBy('pilot-name', identity.pilotId, securityLimits.namePilot);
        if (limit.limited) { rateLimited(response, limit.retryAfterMs); return; }
        const name = normalizePilotName(payload.pilotName);
        if (!name) { jsonResponse(response, 400, { error: 'Pilot name must be 3–20 characters using letters, numbers, spaces, hyphens or underscores.' }); return; }
        const profile = profileStore.setPilotName(identity.pilotId, name);
        if (!profile) { jsonResponse(response, 400, { error: 'Choose a public nickname that does not identify you.' }); return; }
        updateConnectedPilotName(identity.pilotId, profile);
        jsonResponse(response, 200, { account: pilotSessions.status(identity.session), profile, message: 'Pilot name updated.' });
        return;
      }
      response.writeHead(404); response.end('Not found'); return;
    } catch (error) {
      monitor.checkDatabaseError(error);
      console.error('[auth] account request failed');
      jsonResponse(response, 500, { error: 'Account service is temporarily unavailable.' });
      return;
    }
  }
  if (requestUrl.pathname === '/api/store/apple/review') {
    // A cookie-free native preflight. No environment selection, guest creation
    // or session issuance. Production must never process this proof.
    if (release.environment !== 'staging') { jsonResponse(response, 404, { permitted: false }); return; }
    if (request.method !== 'POST') { response.writeHead(405, { Allow: 'POST' }); response.end(); return; }
    if (requestUrl.search || request.headers.cookie || request.headers.authorization ||
        nativeAuthPlatform(request) !== 'ios' || !sameOriginJsonRequest(request, configuredWebOrigin)) {
      jsonResponse(response, 403, { permitted: false }); return;
    }
    const limit = limitedBy('apple-review-ip', trustedClientIp(request), securityLimits.nativePurchaseIp);
    if (limit.limited) { rateLimited(response, limit.retryAfterMs); return; }
    if (!nativePurchaseVerifier.appleEnabled) { jsonResponse(response, 503, { permitted: false }); return; }
    const payload = await readJson(request, 36_864);
    let digest: string;
    try {
      digest = await nativePurchaseVerifier.verifyAppleReview(payload.signedAppTransaction, payload.transactionDigest);
    } catch {
      jsonResponse(response, 403, { permitted: false }); return;
    }
    jsonResponse(response, 200, { permitted: !nativePurchaseLedger.appleConsentWithdrawn(digest) });
    return;
  }
  if (requestUrl.pathname === '/api/store/apple/consent') {
    if (request.method !== 'POST') { response.writeHead(405, { Allow: 'POST' }); response.end(); return; }
    if (nativeAuthPlatform(request) !== 'ios' || !sameOriginJsonRequest(request, configuredWebOrigin)) {
      jsonResponse(response, 403, { permitted: false }); return;
    }
    const limit = limitedBy('apple-consent-ip', trustedClientIp(request), securityLimits.realtimeTicketIp);
    if (limit.limited) { rateLimited(response, limit.retryAfterMs); return; }
    const payload = await readJson(request, 128);
    const digest = payload?.transactionDigest;
    if (typeof digest !== 'string' || !/^[0-9a-f]{64}$/.test(digest)) {
      jsonResponse(response, 400, { permitted: false }); return;
    }
    // This endpoint never creates a guest or authenticates a session.
    if (!nativePurchaseVerifier.appleEnabled) { jsonResponse(response, 503, { permitted: false }); return; }
    const permitted = !nativePurchaseLedger.appleConsentWithdrawn(digest);
    jsonResponse(response, 200, { permitted }); return;
  }
  if (requestUrl.pathname === '/api/store/apple/notifications') {
    if (request.method !== 'POST') { response.writeHead(405, { Allow: 'POST' }); response.end(); return; }
    const payload = await readJson(request, 65_536);
    const signedPayload = typeof payload?.signedPayload === 'string' ? payload.signedPayload : '';
    let authenticated = false;
    try {
      const notification = await nativePurchaseVerifier.decodeAppleNotification(signedPayload);
      authenticated = true;
      if (notification.withdrawalDigest) {
        nativePurchaseLedger.recordAppleWithdrawal(notification.notificationId, notification.withdrawalDigest);
      } else if (notification.tokenEvent) {
        const pilotId = nativePurchaseLedger.settleAppleTokens(profileStore, notification.notificationId, notification.tokenEvent);
        if (pilotId) syncWalletProfile(pilotId);
      } else {
        if (notification.purchase && !notification.purchase.active)
          revokeNativeFirehawk('apple', notification.purchase.providerTransactionId, notification.purchase.providerOriginalId);
        nativePurchaseLedger.recordNotification('apple', notification.notificationId);
      }
      jsonResponse(response, 200, { received: true });
    } catch (error) {
      monitor.checkDatabaseError(error);
      if (authenticated) monitor.counts.webhookProcessingErrors++;
      console.warn('[apple-iap] notification rejected');
      jsonResponse(response, authenticated ? 503 : 400, { error: 'Unable to process notification.' });
    }
    return;
  }
  if (requestUrl.pathname === '/api/store/google/notifications') {
    if (request.method !== 'POST') { response.writeHead(405, { Allow: 'POST' }); response.end(); return; }
    if (!await nativePurchaseVerifier.verifyGooglePushAuthorization(String(request.headers.authorization ?? ''))) {
      jsonResponse(response, 401, { error: 'Notification authentication failed.' }); return;
    }
    const payload = await readJson(request, 36_864);
    const purchaseToken = googleNotificationToken(payload);
    const tokenNotification = googleSkyTokenNotification(payload);
    const voidedToken = googleVoidedPurchaseNotification(payload);
    if (!purchaseToken && !tokenNotification && !voidedToken) { jsonResponse(response, 400, { error: 'Invalid notification.' }); return; }
    try {
      if (voidedToken) {
        const transactionId = createHash('sha256').update(voidedToken).digest('base64url');
        const quantity = profileStore.skyTokenPurchaseQuantity('google', transactionId) ?? 0;
        refundNativeTokens('google', transactionId, quantity);
        revokeNativeFirehawk('google', transactionId);
      } else if (tokenNotification) {
        const purchase = await nativePurchaseVerifier.verifySkyTokenGoogle(tokenNotification.purchaseToken, tokenNotification.productId);
        if (purchase.revoked) refundNativeTokens('google', purchase.providerTransactionId, skyTokenPacks[purchase.packId].tokens);
      } else {
        const purchase = await nativePurchaseVerifier.verifyGoogle(purchaseToken!);
        const notificationId = createHash('sha256').update(purchaseToken!).digest('base64url');
        // A later cancellation uses the same purchase token as the original sale.
        if (purchase.revoked) revokeNativeFirehawk('google', purchase.providerTransactionId);
        nativePurchaseLedger.recordNotification('google', notificationId);
      }
      jsonResponse(response, 200, { received: true });
    } catch (error) {
      monitor.checkDatabaseError(error);
      monitor.counts.webhookProcessingErrors++;
      console.warn('[google-play] notification rejected');
      jsonResponse(response, 400, { error: 'Invalid notification.' });
    }
    return;
  }
  if (requestUrl.pathname === '/api/sky-tokens/native/context') {
    if (request.method !== 'POST') { response.writeHead(405, { Allow: 'POST' }); response.end(); return; }
    if (!sameOriginJsonRequest(request, configuredWebOrigin)) { jsonResponse(response, 403, { error: 'Request could not be verified.' }); return; }
    const identity = authenticatedIdentity(request, response);
    if (!identity) return;
    const provider = nativeAuthPlatform(request) === 'ios' ? 'apple' : nativeAuthPlatform(request) === 'android' ? 'google' : undefined;
    if (!identity.session.accountId || !provider || !skyTokenCommerceAvailable(request)) { jsonResponse(response, 403, { error: 'Native Token purchases are unavailable.' }); return; }
    const pilotLimit = limitedBy('native-purchase-pilot', identity.pilotId, securityLimits.nativePurchasePilot);
    const ipLimit = limitedBy('native-purchase-ip', identity.clientIp, securityLimits.nativePurchaseIp);
    if (pilotLimit.limited || ipLimit.limited) { rateLimited(response, Math.max(pilotLimit.retryAfterMs, ipLimit.retryAfterMs)); return; }
    const payload = await readJson(request);
    const packId = typeof payload?.packId === 'string' ? payload.packId : '';
    if (!skyTokenPack(packId)) { jsonResponse(response, 400, { error: 'Unknown Token pack.' }); return; }
    const current = pilotSessions.resolveTokenHash(identity.session.tokenHash);
    if (!current || !sameProfileWriter(request.headers['x-expected-pilot'], identity.session, current)) {
      jsonResponse(response, 409, { error: 'Pilot changed. Refresh before buying.' }); return;
    }
    const context = profileStore.createSkyTokenPurchaseContext(identity.pilotId, identity.session.accountId, provider, packId as SkyTokenPackId);
    if (!context) { jsonResponse(response, 400, { error: 'Unable to start purchase.' }); return; }
    analyticsStore.recordEvent({ pilotId: identity.pilotId, platform: analyticsPlatform(request), ...analyticsScope }, 'sky_token_purchase_started', { source: provider });
    jsonResponse(response, 200, context); return;
  }
  if (requestUrl.pathname === '/api/sky-tokens/native/verify') {
    if (request.method !== 'POST') { response.writeHead(405, { Allow: 'POST' }); response.end(); return; }
    if (!sameOriginJsonRequest(request, configuredWebOrigin)) { jsonResponse(response, 403, { error: 'Request could not be verified.' }); return; }
    const identity = authenticatedIdentity(request, response);
    if (!identity) return;
    const provider = nativeAuthPlatform(request) === 'ios' ? 'apple' : nativeAuthPlatform(request) === 'android' ? 'google' : undefined;
    if (!identity.session.accountId || !provider) { jsonResponse(response, 403, { error: 'Native purchase is unavailable.' }); return; }
    if (nativeVerificationLimited(response, identity)) return;
    const payload = await readJson(request, 36_864);
    const contextId = typeof payload?.contextId === 'string' && /^[0-9a-f-]{36}$/i.test(payload.contextId) ? payload.contextId : '';
    const signedTransaction = typeof payload?.signedTransaction === 'string' ? payload.signedTransaction : '';
    const purchaseToken = typeof payload?.purchaseToken === 'string' ? payload.purchaseToken : '';
    const productId = typeof payload?.productId === 'string' ? payload.productId : '';
    try {
      const verified = provider === 'apple' ? await nativePurchaseVerifier.verifySkyTokenApple(signedTransaction)
        : await nativePurchaseVerifier.verifySkyTokenGoogle(purchaseToken, productId);
      if (!verified.active) { jsonResponse(response, 400, { error: 'This purchase is not active.' }); return; }
      const current = pilotSessions.resolveTokenHash(identity.session.tokenHash);
      if (!current) { jsonResponse(response, 401, { error: 'Secure session required.' }); return; }
      if (verified.productId !== productId || !sameProfileWriter(request.headers['x-expected-pilot'] ?? identity.pilotId, identity.session, current)) {
        jsonResponse(response, 409, { error: 'Purchase or pilot changed. Please try again.' }); return;
      }
      const grant = nativePurchaseLedger.recordVerifiedTokens(profileStore,
        { pilotId: identity.pilotId, accountId: identity.session.accountId }, provider, contextId, verified);
      if (grant.applied) syncWalletProfile(identity.pilotId);
      if (grant.applied) analyticsStore.recordEvent({ pilotId: identity.pilotId, platform: analyticsPlatform(request), ...analyticsScope },
        'sky_token_purchase_succeeded', { amount: skyTokenPacks[verified.packId].tokens, source: provider });
      jsonResponse(response, 200, { profile: grant.profile, reference: grant.reference, applied: grant.applied });
    } catch (error) {
      monitor.checkDatabaseError(error);
      console.warn('[sky-tokens] native verification rejected');
      jsonResponse(response, 400, { error: 'Unable to verify purchase. Please try again.' });
    }
    return;
  }
  if (requestUrl.pathname === '/api/firehawk/native/context') {
    if (request.method !== 'POST') { response.writeHead(405, { Allow: 'POST' }); response.end(); return; }
    if (!sameOriginJsonRequest(request, configuredWebOrigin)) { jsonResponse(response, 403, { error: 'Request could not be verified.' }); return; }
    const identity = authenticatedIdentity(request, response);
    if (!identity) return;
    if (!identity.session.accountId) { jsonResponse(response, 403, { error: 'Sign in to purchase Firehawk.' }); return; }
    const payload = await readJson(request);
    const provider: NativePurchaseProvider | undefined = payload?.provider === 'apple' || payload?.provider === 'google' ? payload.provider : undefined;
    const action: 'purchase' | 'restore' | undefined = payload?.action === 'purchase' || payload?.action === 'restore' ? payload.action : undefined;
    const platform = nativeAuthPlatform(request);
    if (!provider || !action || (platform === 'ios' ? provider !== 'apple' : platform === 'android' ? provider !== 'google' : true)) {
      jsonResponse(response, 403, { error: 'Native store is unavailable.' }); return;
    }
    if (action === 'purchase') { jsonResponse(response, 409, { error: 'Unlock Firehawk with Sky Tokens in the Garage.' }); return; }
    if ((provider === 'apple' && !nativePurchaseVerifier.appleEnabled) || (provider === 'google' && !nativePurchaseVerifier.googleEnabled)) {
      jsonResponse(response, 503, { error: 'Store verification is not configured yet.' }); return;
    }
    const pilotLimit = limitedBy('native-purchase-pilot', identity.pilotId, securityLimits.nativePurchasePilot);
    const ipLimit = limitedBy('native-purchase-ip', identity.clientIp, securityLimits.nativePurchaseIp);
    if (pilotLimit.limited || ipLimit.limited) { rateLimited(response, Math.max(pilotLimit.retryAfterMs, ipLimit.retryAfterMs)); return; }
    const profile = reconcilePaidFirehawk(profileStore.getOrCreate(identity.pilotId, identity.pilotName));
    const context = nativePurchaseLedger.createContext({ accountId: identity.session.accountId, pilotId: identity.pilotId }, provider, action);
    if (!context) { jsonResponse(response, 403, { error: 'Sign in to purchase Firehawk.' }); return; }
    jsonResponse(response, 200, context);
    return;
  }
  if (requestUrl.pathname === '/api/firehawk/native/verify') {
    if (request.method !== 'POST') { response.writeHead(405, { Allow: 'POST' }); response.end(); return; }
    if (!sameOriginJsonRequest(request, configuredWebOrigin)) { jsonResponse(response, 403, { error: 'Request could not be verified.' }); return; }
    const identity = authenticatedIdentity(request, response);
    if (!identity) return;
    if (!identity.session.accountId) { jsonResponse(response, 403, { error: 'Sign in to restore or purchase Firehawk.' }); return; }
    if (nativeVerificationLimited(response, identity)) return;
    const payload = await readJson(request, 36_864);
    const provider: NativePurchaseProvider | undefined = payload?.provider === 'apple' || payload?.provider === 'google' ? payload.provider : undefined;
    const platform = nativeAuthPlatform(request);
    if (!provider || (platform === 'ios' ? provider !== 'apple' : platform === 'android' ? provider !== 'google' : true)) {
      jsonResponse(response, 403, { error: 'Native store is unavailable.' }); return;
    }
    const contextId = typeof payload?.contextId === 'string' && /^[0-9a-f-]{36}$/i.test(payload.contextId) ? payload.contextId : '';
    const signedTransaction = typeof payload?.signedTransaction === 'string' ? payload.signedTransaction : '';
    const purchaseToken = typeof payload?.purchaseToken === 'string' ? payload.purchaseToken : '';
    try {
      const verified = provider === 'apple'
        ? await nativePurchaseVerifier.verifyApple(signedTransaction)
        : await nativePurchaseVerifier.verifyGoogle(purchaseToken);
      if (!pilotSessions.resolveTokenHash(identity.session.tokenHash)) { jsonResponse(response, 401, { error: 'Secure session required.' }); return; }
      const purchaseIntent = nativePurchaseLedger.contextIntent({ accountId: identity.session.accountId, pilotId: identity.pilotId }, contextId, provider);
      const { grant, profile } = profileStore.purchaseTransaction(() => {
        const grant = nativePurchaseLedger.recordVerified({ accountId: identity.session.accountId, pilotId: identity.pilotId }, contextId, verified);
        if (!grant.ok || !grant.source) return { grant, profile: undefined };
        const profile = profileStore.grantAircraftEntitlements(identity.pilotId, ['fighter'], grant.source);
        if (!profile) throw new Error('PROFILE_NOT_FOUND');
        return { grant, profile };
      });
      if (!profile) {
        const message = grant.reason === 'ACCOUNT_MISMATCH' ? 'This store purchase belongs to another Airport Chaos account.' :
          grant.reason === 'PURCHASE_INACTIVE' ? 'This purchase is not active.' : 'Unable to verify purchase. Try again.';
        jsonResponse(response, grant.reason === 'ACCOUNT_MISMATCH' ? 409 : 400, { error: message }); return;
      }
      if (!grant.duplicate) syncWalletProfile(identity.pilotId);
      if (provider === 'google' && !verified.acknowledged) await nativePurchaseVerifier.acknowledgeGoogle(purchaseToken);
      if (!grant.duplicate && purchaseIntent === 'purchase') analyticsStore.recordEvent({ pilotId: identity.pilotId, platform: analyticsPlatform(request), ...analyticsScope, aircraftType: 'fighter' }, 'fighter_purchase_completed', {
        amount: verified.amountCents, source: provider, metadata: { environment: verified.environment },
      });
      if (purchaseIntent === 'restore') analyticsStore.recordEvent({ pilotId: identity.pilotId, platform: analyticsPlatform(request),
        aircraftType: 'fighter', ...analyticsScope }, 'firehawk_restore_succeeded', { source: contextId });
      jsonResponse(response, 200, { profile: reconcilePaidFirehawk(profile), transactionId: verified.providerTransactionId });
    } catch (error) {
      monitor.checkDatabaseError(error);
      console.warn(`[${provider ?? 'native'}-purchase] verification rejected`);
      analyticsStore.recordEvent({ pilotId: identity.pilotId, platform: analyticsPlatform(request), ...analyticsScope, aircraftType: 'fighter' }, 'firehawk_purchase_failed', { source: provider ?? 'native' });
      jsonResponse(response, 400, { error: 'Unable to verify purchase. Try again.' });
    }
    return;
  }
  if (requestUrl.pathname === '/api/stripe/webhook') {
    if (request.method !== 'POST') { response.writeHead(405, { Allow: 'POST' }); response.end(); return; }
    const rawBody = await readRawBody(request);
    let signed = false;
    try {
      if (!rawBody) throw new Error('INVALID_BODY');
      const event = firehawkPayments.verifyEvent(rawBody, request.headers['stripe-signature'] as string | undefined);
      signed = true;
      monitor.recordStripeEvent(event.type);
      if (!['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'charge.refunded',
          'refund.created', 'refund.updated', 'charge.refund.updated'].includes(event.type)) {
        if (event.type.startsWith('charge.dispute.')) {
          monitor.counts.disputes++;
          console.warn('[stripe] Unsupported dispute, manual reconciliation required.');
        }
        jsonResponse(response, 200, { received: true, ignored: true }); return;
      }
      const tokenCheckout = await skyTokenPayments.paidCheckout(event);
      if (tokenCheckout) {
        const grant = profileStore.recordVerifiedSkyTokenPurchase({ ...tokenCheckout, provider: 'stripe' });
        if (grant.applied) syncWalletProfile(tokenCheckout.pilotId);
        if (grant.applied && tokenCheckout.initialRefundedQuantity < skyTokenPacks[tokenCheckout.packId].tokens)
          analyticsStore.recordEvent({ pilotId: tokenCheckout.pilotId, ...analyticsScope }, 'sky_token_purchase_succeeded',
            { amount: skyTokenPacks[tokenCheckout.packId].tokens - tokenCheckout.initialRefundedQuantity, source: 'stripe' });
      }
      const evidence = await firehawkPayments.verifiedRefund(event);
      if (evidence) {
        const tokenPurchase = profileStore.skyTokenPurchaseForPaymentIntent(evidence.paymentIntentId);
        if (tokenPurchase) {
          const metadata = evidence.metadata;
          if (evidence.amount !== tokenPurchase.amountCents || tokenPurchase.environment !== firehawkPayments.mode ||
              metadata.purchaseType !== 'sky_tokens' || metadata.packId !== tokenPurchase.packId ||
              metadata.pilotId !== tokenPurchase.pilotId || metadata.accountId !== tokenPurchase.accountId)
            throw new Error('TOKEN_REFUND_MISMATCH');
          const refundedQuantity = Math.floor(tokenPurchase.quantity * evidence.refundedAmount / evidence.amount);
          const reversal = profileStore.refundVerifiedSkyTokenPurchase('stripe', tokenPurchase.transactionId, refundedQuantity);
          if (reversal.applied) {
            syncWalletProfile(tokenPurchase.pilotId);
            analyticsStore.recordEvent({ pilotId: tokenPurchase.pilotId, ...analyticsScope }, 'sky_token_purchase_refunded',
              { amount: reversal.delta, source: 'stripe' });
          }
        } else {
          if (evidence.metadata.purchaseType === 'sky_tokens') throw new Error('TOKEN_REFUND_PURCHASE_PENDING');
          const { refund, updatedProfile } = profileStore.purchaseTransaction(() => {
            const refund = firehawkPayments.recordRefund(evidence);
            if (refund?.fullRefund) nativePurchaseLedger.recordStripeRefund(refund.sessionId);
            const updatedProfile = refund?.fullRefund && !firehawkPayments.completedForPilot(refund.pilotId)
              ? profileStore.revokeAircraftEntitlementSource(refund.pilotId, 'fighter', `stripe:${refund.stripeMode}`) : undefined;
            return { refund, updatedProfile };
          });
          if (refund) {
            if (updatedProfile) syncRefundedFirehawkProfile(refund.pilotId, updatedProfile);
            analyticsStore.recordEvent({ pilotId: refund.pilotId, ...analyticsScope, aircraftType: 'fighter' }, 'fighter_purchase_refunded', {
              amount: refund.refundDelta, source: 'stripe', metadata: { stripeMode: refund.stripeMode, fullRefund: refund.fullRefund },
            });
          }
        }
      }
      const purchase = await firehawkPayments.recordPaidCheckout(event, paid => {
        nativePurchaseLedger.recordStripePurchase({ transactionId: paid.sessionId, originalId: paid.paymentIntentId, accountId: paid.accountId, pilotId: paid.pilotId, mode: paid.stripeMode });
        if (paid.refundedAmount === firehawkProduct.amountCents) return nativePurchaseLedger.recordStripeRefund(paid.sessionId);
        const entitled = profileStore.grantAircraftEntitlements(paid.pilotId, ['fighter'], `stripe:${paid.stripeMode}`);
        if (!entitled?.aircraftEntitlements.includes(firehawkProduct.entitlement)) throw new Error('ENTITLEMENT_FAILED');
      });
      if (purchase && purchase.refundedAmount < firehawkProduct.amountCents) {
        syncWalletProfile(purchase.pilotId);
        analyticsStore.recordEvent({ pilotId: purchase.pilotId, ...analyticsScope, aircraftType: 'fighter' }, 'fighter_purchase_completed',
          { amount: firehawkProduct.amountCents - purchase.refundedAmount, source: 'stripe', metadata: { stripeMode: purchase.stripeMode } });
      }
      response.writeHead(200, { 'Content-Type': 'application/json' }); response.end('{"received":true}');
    } catch (error) {
      monitor.checkDatabaseError(error);
      if (signed) monitor.counts.webhookProcessingErrors++;
      console.warn('[stripe] webhook rejected');
      response.writeHead(400, { 'Content-Type': 'application/json' }); response.end('{"error":"Invalid webhook"}');
    }
    return;
  }
  if (requestUrl.pathname === '/api/store/catalog') {
    if (request.method !== 'GET') { response.writeHead(405, { Allow: 'GET' }); response.end(); return; }
    jsonResponse(response, 200, { items: publicStoreCatalog() });
    return;
  }
  if (requestUrl.pathname === '/api/sky-tokens/catalog') {
    if (request.method !== 'GET') { response.writeHead(405, { Allow: 'GET' }); response.end(); return; }
    const identity = authenticatedIdentity(request, response);
    if (!identity) return;
    const platform = nativeAuthPlatform(request);
    const checkoutEnabled = skyTokenCommerceAvailable(request);
    const recoveryEnabled = nativeRecoveryAvailable(platform);
    jsonResponse(response, 200, { enabled: Boolean(identity.session.accountId && checkoutEnabled),
      checkoutEnabled, recoveryEnabled, spendingEnabled: Boolean(identity.session.accountId),
      packs: Object.entries(skyTokenPacks).map(([id, pack]) => ({ id, tokens: pack.tokens, usdCents: pack.usdCents })) });
    return;
  }
  if (requestUrl.pathname === '/api/sky-tokens/checkout') {
    if (request.method !== 'POST') { response.writeHead(405, { Allow: 'POST' }); response.end(); return; }
    if (!sameOriginJsonRequest(request, configuredWebOrigin)) { jsonResponse(response, 403, { error: 'Request could not be verified.' }); return; }
    const identity = authenticatedIdentity(request, response);
    if (!identity) return;
    if (!identity.session.accountId || nativeAuthPlatform(request) || !skyTokenPayments.enabled) { jsonResponse(response, 403, { error: 'Token purchases are unavailable.' }); return; }
    const pilotLimit = limitedBy('checkout-pilot', identity.pilotId, securityLimits.checkoutPilot);
    const ipLimit = limitedBy('checkout-ip', identity.clientIp, securityLimits.checkoutIp);
    if (pilotLimit.limited || ipLimit.limited) { rateLimited(response, Math.max(pilotLimit.retryAfterMs, ipLimit.retryAfterMs)); return; }
    const payload = await readJson(request);
    const packId = typeof payload?.packId === 'string' ? payload.packId : '';
    if (!skyTokenPack(packId)) { jsonResponse(response, 400, { error: 'Unknown Token pack.' }); return; }
    if (!profileStore.canStartTokenPurchase(identity.pilotId, identity.session.accountId, packId)) {
      jsonResponse(response, 409, { error: 'This pack would exceed your Sky Token balance limit.' }); return;
    }
    try {
      const checkout = await skyTokenPayments.createCheckout(identity.pilotId, identity.session.accountId, packId as SkyTokenPackId, configuredWebOrigin);
      analyticsStore.recordEvent({ pilotId: identity.pilotId, ...analyticsScope }, 'sky_token_purchase_started', { source: 'stripe' });
      jsonResponse(response, 200, checkout);
    } catch {
      jsonResponse(response, 503, { error: 'Token checkout is unavailable. Please try again.' });
    }
    return;
  }
  if (requestUrl.pathname === '/api/sky-tokens/purchase-status') {
    if (request.method !== 'GET') { response.writeHead(405, { Allow: 'GET' }); response.end(); return; }
    const identity = authenticatedIdentity(request, response);
    if (!identity) return;
    if (!identity.session.accountId) { jsonResponse(response, 401, { error: 'Sign in to view purchases.' }); return; }
    const sessionId = requestUrl.searchParams.get('sessionId') ?? '';
    if (!/^cs_[A-Za-z0-9_]{8,256}$/.test(sessionId)) { jsonResponse(response, 400, { error: 'Invalid purchase reference.' }); return; }
    jsonResponse(response, 200, { status: profileStore.skyTokenPurchaseStatus(identity.pilotId, sessionId),
      profile: profileStore.getOrCreate(identity.pilotId, identity.pilotName) });
    return;
  }
  if (requestUrl.pathname === '/api/firehawk/checkout') {
    if (request.method !== 'POST') { response.writeHead(405, { Allow: 'POST' }); response.end(); return; }
    if (!sameOriginJsonRequest(request, configuredWebOrigin)) { jsonResponse(response, 403, { error: 'Request could not be verified.' }); return; }
    const identity = authenticatedIdentity(request, response);
    if (!identity) return;
    jsonResponse(response, 409, { error: 'Unlock Firehawk with Sky Tokens in the Store.' }); return;
  }
  if (requestUrl.pathname === '/api/firehawk/purchase-status') {
    if (request.method !== 'GET') { response.writeHead(405, { Allow: 'GET' }); response.end(); return; }
    const identity = authenticatedIdentity(request, response); const sessionId = requestUrl.searchParams.get('sessionId') ?? '';
    if (!identity) return;
    if (!identity.session.accountId) { jsonResponse(response, 401, { error: 'Sign in to view purchase status.' }); return; }
    const status = firehawkPayments.status(identity.pilotId, sessionId);
    if (status.status === 'completed') reconcilePaidFirehawk(profileStore.getOrCreate(identity.pilotId, identity.pilotName));
    if (status.recoveryCode) analyticsStore.recordEvent({ pilotId: identity.pilotId, ...analyticsScope, aircraftType: 'fighter' }, 'purchase_recovery_created', { source: 'stripe' });
    response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); response.end(JSON.stringify(status)); return;
  }
  if (requestUrl.pathname === '/api/firehawk/restore') {
    if (request.method !== 'POST') { response.writeHead(405, { Allow: 'POST' }); response.end(); return; }
    if (!sameOriginJsonRequest(request, configuredWebOrigin)) { jsonResponse(response, 403, { error: 'Request could not be verified.' }); return; }
    const identity = authenticatedIdentity(request, response);
    if (!identity) return;
    if (!identity.session.accountId) { jsonResponse(response, 401, { error: 'Sign in to restore purchases.' }); return; }
    const pilotLimit = limitedBy('recovery-pilot', identity.pilotId, securityLimits.recoveryPilot);
    const ipLimit = limitedBy('recovery-ip', identity.clientIp, securityLimits.recoveryIp);
    if (pilotLimit.limited || ipLimit.limited) { rateLimited(response, Math.max(pilotLimit.retryAfterMs, ipLimit.retryAfterMs)); return; }
    const payload = await readJson(request); const code = typeof payload?.recoveryCode === 'string' ? payload.recoveryCode : '';
    const accountId = identity.session.accountId;
    const recovery = profileStore.purchaseTransaction(() => {
      const restored = firehawkPayments.restore(code, identity.pilotId);
      if (!restored.ok || !restored.sessionId || !restored.stripeMode) return;
      nativePurchaseLedger.transferStripePurchase(restored.sessionId, restored.stripeMode, identity.pilotId, accountId);
      const source = `stripe:${restored.stripeMode}`;
      const previous = restored.previousPilotId && restored.previousPilotId !== identity.pilotId && !firehawkPayments.completedForPilot(restored.previousPilotId)
        ? profileStore.revokeAircraftEntitlementSource(restored.previousPilotId, 'fighter', source) : undefined;
      const profile = profileStore.grantAircraftEntitlements(identity.pilotId, ['fighter'], source);
      if (!profile) throw new Error('PROFILE_NOT_FOUND');
      return { restored, previous, profile };
    });
    if (!recovery) { response.writeHead(400, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); response.end('{"error":"Invalid recovery code"}'); return; }
    const { restored, previous, profile } = recovery;
    if (previous) syncRefundedFirehawkProfile(previous.pilotId, previous);
    syncWalletProfile(identity.pilotId);
    securityLimiter.clear('recovery-pilot', identity.pilotId);
    analyticsStore.recordEvent({ pilotId: identity.pilotId, ...analyticsScope, aircraftType: 'fighter' }, 'purchase_recovery_succeeded', { source: restored.reference });
    response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    response.end(JSON.stringify({ profile: reconcilePaidFirehawk(profile), recoveryCode: restored.recoveryCode, reference: restored.reference })); return;
  }
  if (requestUrl.pathname === '/admin/analytics' || requestUrl.pathname === '/admin/monitoring') {
    response.removeHeader('Access-Control-Allow-Origin');
    response.removeHeader('Access-Control-Allow-Credentials');
    if (request.method !== 'GET' && request.method !== 'HEAD') { response.writeHead(405, { Allow: 'GET, HEAD' }); response.end(); return; }
    const clientIp = trustedClientIp(request);
    const adminLimit = limitedBy('admin-ip', clientIp, securityLimits.adminIp);
    if (adminLimit.limited) { rateLimited(response, adminLimit.retryAfterMs); return; }
    if (!validAdminPassword(request.headers.authorization, process.env.AIRPORT_CHAOS_ADMIN_PASSWORD_HASH) &&
        !validMonitorToken(requestUrl.pathname, request.headers.authorization, process.env.AIRPORT_CHAOS_MONITOR_TOKEN_HASH)) {
      response.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Airport Chaos Analytics"', 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end('Authentication required'); return;
    }
    securityLimiter.clear('admin-ip', clientIp);
    if (requestUrl.pathname === '/admin/monitoring') {
      const slots = admission.diagnostics();
      const occupied = slots.active + slots.reservations + slots.reconnectHolds;
      jsonResponse(response, 200, {
        environment: release.environment, ...monitor.report(), analyticsFailures: analyticsStore.failedOperations,
        admission: { ...slots, limit: admission.limit, occupied, utilization: occupied / admission.limit },
      });
      return;
    }
    let html: string;
    try { html = analyticsStore.dashboardHtml(analyticsScope.environment, Date.now(), firehawkPayments.metrics(), firehawkPayments.mode); }
    catch (error) { monitor.checkDatabaseError(error); jsonResponse(response, 503, { error: 'Report unavailable.' }); return; }
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'" });
    response.end(html); return;
  }
  if (requestUrl.pathname === '/api/account/deletion-request') {
    if (request.method !== 'POST') { response.writeHead(405, { Allow: 'POST' }); response.end(); return; }
    if (!sameOriginJsonRequest(request, configuredWebOrigin)) { jsonResponse(response, 403, { error: 'Invalid request.' }); return; }
    const identity = authenticatedIdentity(request, response);
    if (!identity) return;
    const limited = limitedBy('deletion-request-pilot', identity.pilotId, { limit: 5, windowMs: 3_600_000 });
    if (limited.limited) { rateLimited(response, limited.retryAfterMs); return; }
    const body = await readJson(request, 512);
    if (body.expectedPilotId !== identity.pilotId || Object.keys(body).length !== 1) {
      jsonResponse(response, 409, { error: 'Check the current pilot and try again.' }); return;
    }
    try {
      const account = pilotSessions.status(identity.session);
      if (account.state === 'account') {
        const provider = account.providers.apple ? 'apple' : account.providers.google ? 'google' : undefined;
        if (provider) {
          const platform = nativeAuthPlatform(request);
          const limit = limitedBy(platform ? 'native-auth-start-ip' : 'oauth-start-ip', identity.clientIp, securityLimits.oauthStartIp);
          if (limit.limited) { rateLimited(response, limit.retryAfterMs); return; }
          if (platform) {
            const config = nativeProviderConfig(provider, platform);
            if (!config) { jsonResponse(response, 409, { error: 'Use the original sign-in platform.' }); return; }
            const marker = `native:${platform}`;
            const flow = pilotSessions.beginOAuthFlow(identity.session, provider, 'delete', marker, marker);
            if (!flow) { jsonResponse(response, 403, { error: 'Sign in again.' }); return; }
            jsonResponse(response, 200, { challenge: { provider, platform, state: flow.state, nonce: flow.nonce,
              iosClientId: config.iosClientId, serverClientId: config.serverClientId } });
            return;
          }
          const config = webAuthProviders[provider];
          if (!config) { jsonResponse(response, 409, { error: 'Use the original sign-in platform.' }); return; }
          const flow = pilotSessions.beginOAuthFlow(identity.session, provider, 'delete', config.redirectUri, '/support');
          if (!flow) { jsonResponse(response, 403, { error: 'Sign in again.' }); return; }
          response.appendHeader('Set-Cookie', oauthStateCookie(provider, flow.state, secureCookieRequest(request)));
          jsonResponse(response, 200, { authorizationUrl: createAuthorizationUrl(config, {
            state: flow.state, nonce: flow.nonce, codeChallenge: flow.codeVerifier ? pkceChallenge(flow.codeVerifier) : undefined,
          }) });
          return;
        }
      }
      if (!pilotSessions.requestAccountDeletion(identity.session)) {
        jsonResponse(response, 409, { reauthenticate: true }); return;
      }
      jsonResponse(response, 202, { requested: true });
    } catch (error) { monitor.checkDatabaseError(error); jsonResponse(response, 503, { error: 'Unable to record request.' }); }
    return;
  }
  if (requestUrl.pathname === '/api/analytics/intent') {
    if (!syntheticAnalytics) { response.writeHead(404, { 'Cache-Control': 'no-store' }); response.end(); return; }
    if (request.method !== 'POST') { response.writeHead(405, { Allow: 'POST' }); response.end(); return; }
    const session = pilotSessions.resolveSession(request.headers.cookie);
    if (!session || !sameOriginJsonRequest(request, configuredWebOrigin)) { jsonResponse(response, 403, { error: 'Request could not be verified.' }); return; }
    const limited = limitedBy('analytics-intent-pilot', session.pilotId, securityLimits.analyticsIntentPilot);
    if (limited.limited) { rateLimited(response, limited.retryAfterMs); return; }
    const intent = parseClientIntent(await readJson(request));
    if (!intent) { jsonResponse(response, 400, { error: 'Invalid analytics event.' }); return; }
    const context: AnalyticsContext = {
      pilotId: session.pilotId, sessionId: `${session.pilotId}:${intent.sessionId}`,
      journeyId: `${session.pilotId}:${intent.sessionId}`,
      cityId: intent.cityId, aircraftType: intent.aircraftType,
      platform: analyticsPlatform(request), ...analyticsScope,
    };
    analyticsStore.startSession(context);
    analyticsStore.recordEvent(context, intent.event, intent.cosmeticId || intent.itemId ? { source: intent.itemId ?? intent.cosmeticId,
      metadata: { ...(intent.currency ? { currency: intent.currency } : {}), ...(intent.itemType ? { itemType: intent.itemType } : {}), ...(intent.category ? { category: intent.category } : {}) } }
      : intent.category ? { metadata: { category: intent.category } } : {});
    if (intent.event === 'rewards_viewed') {
      const dailyReward = profileStore.dailyRewardState(session.pilotId);
      if (dailyReward?.claimable) analyticsStore.recordEvent(context, 'daily_reward_available',
        { source: String(dailyReward.lastClaimedAt ?? 0), metadata: { day: dailyReward.nextDay } });
    }
    response.writeHead(204, { 'Cache-Control': 'no-store' }); response.end(); return;
  }
  if (requestUrl.pathname === '/api/native-push') {
    if (request.method !== 'POST' || !nativeAuthPlatform(request) || !sameOriginJsonRequest(request,configuredWebOrigin)) {
      jsonResponse(response,403,{error:'Request could not be verified.'}); return;
    }
    const session = pilotSessions.resolveSession(request.headers.cookie);
    if (!session) { jsonResponse(response,401,{error:'Session required.'}); return; }
    const limit = limitedBy('native-push',session.pilotId,{limit:60,windowMs:60_000});
    if (limit.limited) { rateLimited(response,limit.retryAfterMs); return; }
    const data = await readJson(request);
    try {
      if (!push) { jsonResponse(response,503,{error:'Notifications unavailable.'}); return; }
      const result = data && push.store.request(session,data,Date.now(),push.ready);
      if (!result) { jsonResponse(response,400,{error:'Invalid notification request.'}); return; }
      const boards = result.destination === 'leaderboard' ? weeklyLeaderboardSnapshot('dallas',session.pilotId) : undefined;
      jsonResponse(response,200,{...result,ready:push.ready,boards});
    } catch { jsonResponse(response,503,{error:'Notifications unavailable.'}); }
    return;
  }
  if (requestUrl.pathname === '/api/daily-reward') {
    if (request.method !== 'GET' && request.method !== 'POST') { response.writeHead(405, { Allow: 'GET, POST' }); response.end(); return; }
    const session = pilotSessions.resolveSession(request.headers.cookie);
    if (!session) { jsonResponse(response, 401, { error: 'Play as Guest or sign in to claim rewards.' }); return; }
    if (stalePilot(request, response, session.pilotId)) return;
    profileStore.getOrCreate(session.pilotId, 'Pilot');
    if (request.method === 'GET') {
      const dailyReward = profileStore.dailyRewardState(session.pilotId);
      if (dailyReward?.claimable) analyticsStore.recordEvent({ pilotId: session.pilotId, platform: analyticsPlatform(request), ...analyticsScope }, 'daily_reward_available',
        { source: String(dailyReward.lastClaimedAt ?? 0), metadata: { day: dailyReward.nextDay } });
      jsonResponse(response, 200, { dailyReward, serverNow: Date.now() });
      return;
    }
    if (!sameOriginJsonRequest(request, configuredWebOrigin)) { jsonResponse(response, 403, { error: 'Request could not be verified.' }); return; }
    const payload = await readJson(request);
    if (!payload || Object.keys(payload).length > 0) { jsonResponse(response, 400, { error: 'Invalid request.' }); return; }
    const clientIp = trustedClientIp(request);
    const pilotLimit = limitedBy('daily-reward-pilot', session.pilotId, securityLimits.dailyRewardPilot);
    const ipLimit = limitedBy('daily-reward-ip', clientIp, securityLimits.dailyRewardIp);
    if (pilotLimit.limited || ipLimit.limited) { rateLimited(response, Math.max(pilotLimit.retryAfterMs, ipLimit.retryAfterMs)); return; }
    try {
      const before = profileStore.dailyRewardState(session.pilotId);
      const result = profileStore.claimDailyReward(session.pilotId);
      if (!result) { jsonResponse(response, 404, { error: 'Player profile unavailable.' }); return; }
      if (!result.claimed) {
        jsonResponse(response, 409, { error: result.state.claimable ? 'Not enough room in your Credit balance.' : "Your next reward isn't ready yet.",
          profile: result.profile, dailyReward: result.state, serverNow: Date.now() });
        return;
      }
      syncWalletProfile(session.pilotId);
      analyticsStore.recordEvent({ pilotId: session.pilotId, platform: analyticsPlatform(request), ...analyticsScope }, 'daily_reward_claimed',
        { amount: result.credits, metadata: { day: result.day, delaySeconds: before?.nextEligibleAt ? Math.max(0, Math.round((Date.now() - before.nextEligibleAt) / 1_000)) : 0 } });
      jsonResponse(response, 200, { ...result, serverNow: Date.now() });
    } catch (error) {
      monitor.checkDatabaseError(error);
      console.warn('[daily-reward] claim failed');
      jsonResponse(response, 503, { error: 'Unable to claim reward. Please try again.' });
    }
    return;
  }
  if (requestUrl.pathname.startsWith('/api/rewarded-ads/')) {
    const session = pilotSessions.resolveSession(request.headers.cookie);
    const platform = nativeAuthPlatform(request);
    if (!session || !platform) { jsonResponse(response, 401, { error: 'Rewarded videos require a mobile player session.' }); return; }
    if (stalePilot(request, response, session.pilotId)) return;
    // Apply sign-in only to new hosted iOS offers. Existing pilot-bound
    // receipts and server-verified checkpoint redemptions must stay recoverable.
    if (platform === 'ios' && release.environment !== 'local') {
      if (!session.accountId && requestUrl.pathname === '/api/rewarded-ads/status' && request.method === 'GET') {
        jsonResponse(response, 200, { rewardedAds: { supported: false, creditRewardsEnabled: false, continuationEnabled: false } });
        return;
      }
      if (requestUrl.pathname === '/api/rewarded-ads/attempt' || requestUrl.pathname === '/api/rewarded-ads/journey-attempt') {
        if (!session.accountId) { jsonResponse(response, 403, { error: 'Sign in to request a video.' }); return; }
        if (request.headers['x-expected-pilot'] !== session.pilotId) {
          jsonResponse(response, 409, { error: 'Pilot changed. Refresh before trying again.' }); return;
        }
      }
    }
    profileStore.getOrCreate(session.pilotId, 'Pilot');
    const clientIp = trustedClientIp(request);
    const statusRequest = request.method === 'GET';
    const pilotLimit = limitedBy(statusRequest ? 'rewarded-ad-status-pilot' : 'rewarded-ad-pilot', session.pilotId,
      statusRequest ? securityLimits.rewardedAdStatusPilot : securityLimits.rewardedAdPilot);
    const ipLimit = limitedBy('rewarded-ad-ip', clientIp, securityLimits.rewardedAdIp);
    if (pilotLimit.limited || ipLimit.limited) { rateLimited(response, Math.max(pilotLimit.retryAfterMs, ipLimit.retryAfterMs)); return; }

    if (requestUrl.pathname === '/api/rewarded-ads/status') {
      if (request.method !== 'GET') { response.writeHead(405, { Allow: 'GET' }); response.end(); return; }
      jsonResponse(response, 200, { rewardedAds: rewardedAdStore.status(session.pilotId, platform) }); return;
    }
    if (requestUrl.pathname === '/api/rewarded-ads/attempt-status') {
      if (request.method !== 'GET') { response.writeHead(405, { Allow: 'GET' }); response.end(); return; }
      const attemptId = requestUrl.searchParams.get('attemptId') ?? '';
      const result = rewardedAdStore.attemptStatus(session.pilotId, attemptId);
      if (!result) { jsonResponse(response, 404, { error: 'Reward attempt unavailable.' }); return; }
      jsonResponse(response, 200, {
        ...result,
        profile: result.attemptStatus === 'REWARDED' ? reconcilePaidFirehawk(profileStore.getOrCreate(session.pilotId, 'Pilot')) : undefined,
      });
      return;
    }
    if (request.method !== 'POST') { response.writeHead(405, { Allow: 'POST' }); response.end(); return; }
    if (!sameOriginJsonRequest(request, configuredWebOrigin)) { jsonResponse(response, 403, { error: 'Request could not be verified.' }); return; }
    const payload = await readJson(request);
    if (!payload) { jsonResponse(response, 400, { error: 'Invalid request.' }); return; }
    if (requestUrl.pathname === '/api/rewarded-ads/journey-attempt' || requestUrl.pathname === '/api/rewarded-ads/journey-continue') {
      if (!rewardedAdStore.continuationEnabled(platform)) {
        jsonResponse(response, 403, { error: 'Rewarded continuation unavailable.' }); return;
      }
      const attemptId = typeof payload.attemptId === 'string' ? payload.attemptId : '';
      // A retry of a successfully redeemed request returns the live pose without healing again.
      if (requestUrl.pathname.endsWith('/journey-continue') && typeof payload.adAttemptId === 'string' &&
          Object.keys(payload).every(key => key === 'attemptId' || key === 'adAttemptId') &&
          journeyStore.get(session.pilotId, attemptId)?.status === 'RACING' &&
          journeyStore.continuedByAd(session.pilotId, attemptId, payload.adAttemptId)) {
        const liveId = [...playerSockets.values()].find(id => players.get(id)?.pilotId === session.pilotId && playerJourneyAttempts.get(id) === attemptId);
        const live = liveId && players.get(liveId);
        if (liveId && live && live.sessionTokenHash === session.tokenHash &&
            admission.owns(session.tokenHash, playerSockets.socketFor(liveId))) { jsonResponse(response, 200, { health: live.health, maxHealth: maxHealthForAircraft(live.aircraftType, live), resumeFlight: { position: live.position, rotation: live.rotation, velocity: live.velocity, onGround: playerJourneyRunwayPrep.has(liveId) || undefined, boostCharge: live.boostReserve?.charge ?? 100 } }); return; }
      }
      const checkpoint = journeyContinuations.get(attemptId);
      const player = checkpoint && players.get(checkpoint.playerId);
      const current = player && journeyStore.get(session.pilotId, attemptId);
      if (Object.keys(payload).some(key => key !== 'attemptId' && key !== 'adAttemptId') || !checkpoint || !player ||
          player.pilotId !== session.pilotId || player.sessionTokenHash !== session.tokenHash ||
          !hasOpenPlayerSocket(checkpoint.playerId) || !admission.owns(session.tokenHash, playerSockets.socketFor(checkpoint.playerId)) ||
          playerJourneyAttempts.get(checkpoint.playerId) !== attemptId || checkpoint.expiresAt <= Date.now() ||
          current?.status !== 'FAILED' || current.finishedAt !== checkpoint.failedAt) {
        jsonResponse(response, 409, { error: 'Checkpoint unavailable. Retry the mission.' }); return;
      }
      if (current.aircraftType === 'fighter' && trialExpired(profileStore.getOrCreate(session.pilotId, player.displayName), Date.now())) {
        jsonResponse(response, 409, { error: 'Firehawk test flight ended. Retry with an unlocked aircraft.' }); return;
      }
      if (requestUrl.pathname.endsWith('/journey-attempt')) {
        const created = rewardedAdStore.createAttempt(session.pilotId, platform, Date.now(), `${attemptId}:${checkpoint.failedAt}`);
        jsonResponse(response, created.ok ? 201 : 409, created.ok ? { attempt: created.attempt } : { error: 'Rewarded video unavailable. Please try again later.' }); return;
      }
      const now = Date.now();
      const resumed = typeof payload.adAttemptId === 'string' && journeyStore.continueAfterAd(session.pilotId, attemptId, payload.adAttemptId, now);
      if (!resumed) { jsonResponse(response, 409, { error: 'Waiting for ad verification. Your checkpoint is saved.' }); return; }
      restoreJourneyRecovery(checkpoint.playerId, current, checkpoint.recovery);
      shiftJourneyRuntime(checkpoint.playerId, attemptId, now - checkpoint.failedAt);
      const transport = transportEncounters.get(attemptId);
      journeyCountdownComplete.add(attemptId);
      if (checkpoint.recovery.needsRunwayDeparture) playerJourneyRunwayPrep.add(checkpoint.playerId);
      else playerJourneyRunwayPrep.delete(checkpoint.playerId);
      const mission = [journeyDallas01,journeyDallas02,journeyDallas03,journeyDallas04,journeyDallas05,journeyDallas06,
        journeyDallas07,journeyDallas08,journeyDallas09,journeyDallas10,journeyDallas11,journeyDallas12,journeyDallas13,
        journeyDallas14,journeyDallasTerritoryDefense01,journeyDallasTwinHunters01,journeyDallas16,journeyDallas17,journeyDallas18,journeyDallas19,journeyDallas20,
        journeyDallas21,journeyDallas22,journeyDallas23,journeyDallas25].find(m=>m.id===current!.missionId);
      const airport = mission && 'startAirportId' in mission ? mission.startAirportId : undefined;
      const departed = airport==='dfw'?playerJourneyDfwTakeoff:airport==='love'?playerJourneyLoveTakeoff:
        airport==='addison'?playerJourneyAddisonTakeoff:airport==='executive'?playerJourneyExecutiveTakeoff:undefined;
      if (!checkpoint.recovery.needsRunwayDeparture) departed?.add(checkpoint.playerId);
      journeyContinuations.delete(attemptId); pausedJourneyAttempts.delete(attemptId); pausedJourneyPlayers.delete(checkpoint.playerId);
      player.health = maxHealthForAircraft(player.aircraftType, player); player.lifeState = 'alive';
      player.position = { ...checkpoint.position }; player.lastAcceptedPosition = { ...checkpoint.position };
      player.rotation = { x: 0, y: checkpoint.heading, z: 0 };
      const speed = gameplayFlightEnvelope(player).stallSpeed * 1.5;
      player.velocity = { x: -Math.sin(checkpoint.heading) * speed, y: 0, z: -Math.cos(checkpoint.heading) * speed };
      player.lastAcceptedTransformAt = now; player.lastStateAt = now; player.hasRespawnTransform = true;
      player.stuntEvidence?.interruptTurn();
      player.boostReserve = { charge: checkpoint.recovery.boostCharge, excess: 0, debt: 0 };
      player.boostActive = false;
      player.spawnProtectedUntil = now + spawnProtectionMs; player.assistedAim = undefined; player.aimSamples = undefined;
      setServerLock(checkpoint.playerId, player);
      if (transport) { transport.lastCollisionPilotPosition={...player.position}; transport.lastCollisionPilotRotation={...player.rotation}; }
      const monster = monsterEncounters.get(attemptId);
      if (monster) { monster.engine.restoreCheckpoint(monster.engine.checkpoint()); monster.frame=monster.engine.snapshot(); monster.projectileIds.clear(); monster.events=[]; monster.fireballAudio.length=0; }
      if (resumed.missionId === journeyDallasAirportHop01.id || checkpoint.recovery.needsRunwayDeparture) {
        const runway = safeRespawnTransform(checkpoint.playerId, player, now);
        player.position = {...runway.position}; player.lastAcceptedPosition = {...runway.position};
        player.rotation = {x:0,y:runway.heading,z:0}; player.velocity = {x:0,y:0,z:0};
        if (resumed.missionId === journeyDallasAirportHop01.id)
          landingReceipts.delete(`${checkpoint.playerId}:${resumed.airportHopStage >= 2 ? 'love' : 'dfw'}`);
        landingFlightState.set(checkpoint.playerId,{baselineY:player.position.y,airborne:false});
      } else landingFlightState.set(checkpoint.playerId, { baselineY: checkpoint.position.y - 8, airborne: true });
      sendJourneyState(checkpoint.playerId, resumed);
      jsonResponse(response, 200, { health: player.health, maxHealth: maxHealthForAircraft(player.aircraftType, player), resumeFlight: { position: player.position, rotation: player.rotation, velocity: player.velocity, onGround: checkpoint.recovery.needsRunwayDeparture || undefined, boostCharge: player.boostReserve?.charge ?? 100 } }); return;
    }
    if (requestUrl.pathname === '/api/rewarded-ads/attempt') {
      if (Object.keys(payload).length > 0) { jsonResponse(response, 400, { error: 'Invalid request.' }); return; }
      const created = rewardedAdStore.createAttempt(session.pilotId, platform);
      if (!created.ok) {
        if (created.code === 'LIMIT_REACHED') analyticsStore.recordEvent({ pilotId: session.pilotId, ...analyticsScope }, 'rewarded_ad_limit_reached', { source: platform });
        const message = created.code === 'CLAIM_REQUIRED' ? 'Claim your free hourly reward to unlock videos.'
          : created.code === 'LIMIT_REACHED' ? 'All video rewards are claimed for this reward window.'
          : created.code === 'ACTIVE_ATTEMPT' ? 'Another rewarded video is already active.'
          : created.code === 'BALANCE_LIMIT' ? 'Spend some Credits before earning this reward.'
            : 'Rewarded videos are unavailable.';
        jsonResponse(response, created.code === 'UNSUPPORTED' ? 404 : 409, { error: message, rewardedAds: created.status }); return;
      }
      analyticsStore.recordEvent({ pilotId: session.pilotId, ...analyticsScope }, 'rewarded_ad_requested', {
        amount: created.attempt.rewardCredits, source: platform, metadata: { provider: created.attempt.provider, remaining: created.status.remaining },
      });
      jsonResponse(response, 201, { attempt: created.attempt, rewardedAds: created.status }); return;
    }
    if (requestUrl.pathname === '/api/rewarded-ads/event') {
      const attemptId = typeof payload.attemptId === 'string' ? payload.attemptId : '';
      const event = (['started', 'qualified', 'closed', 'failed'] as const).includes(payload.event as RewardedAdClientEvent)
        ? payload.event as RewardedAdClientEvent : undefined;
      if (!event || Object.keys(payload).some((key) => key !== 'attemptId' && key !== 'event')) {
        jsonResponse(response, 400, { error: 'Invalid request.' }); return;
      }
      const status = rewardedAdStore.recordClientEvent(session.pilotId, attemptId, event);
      if (!status) { jsonResponse(response, 404, { error: 'Reward attempt unavailable.' }); return; }
      const eventName = event === 'started' ? 'rewarded_ad_started'
        : event === 'qualified' ? 'rewarded_ad_pending'
          : event === 'closed' ? 'rewarded_ad_dismissed' : 'rewarded_ad_failed';
      analyticsStore.recordEvent({ pilotId: session.pilotId, ...analyticsScope }, eventName, {
        amount: status.rewardCredits, source: platform, metadata: { provider: 'ADMOB', remaining: status.remaining },
      });
      jsonResponse(response, 200, { rewardedAds: status }); return;
    }
    jsonResponse(response, 404, { error: 'Not found.' }); return;
  }
  const journeyAction = /^\/api\/journey\/dallas\/(mission-most-wanted-survival-01|mission-capture-three-01|mission-territory-hold-01|mission-territory-domination-01|mission-ace-intercept-01|mission-territory-defense-01|mission-twin-hunters-01|mission-coin-hunt-01|mission-sharpshooter-01|mission-sharpshooter-02|mission-sharpshooter-03|mission-sharpshooter-04|mission-sharpshooter-05|mission-airport-hop-01|mission-capture-01|mission-01|mission-02|mission-03|mission-04|mission-05|mission-06|mission-07|mission-08|mission-09|mission-10|mission-11|mission-12|mission-13|mission-14|mission-15|mission-16|mission-17|mission-18|mission-19|mission-20|mission-21|mission-22|mission-23|mission-24|mission-25)\/(launch|abandon)$/.exec(requestUrl.pathname);
  if (requestUrl.pathname === '/api/journey/dallas' || journeyAction) {
    const identity = authenticatedIdentity(request, response);
    if (!identity) return;
    const journeyProfile = profileStore.getOrCreate(identity.pilotId, identity.pilotName);
    const dallasUnlocked = journeyProfile.tutorial.dallasUnlocked;
    if (requestUrl.pathname === '/api/journey/dallas' && request.method === 'GET') {
      const canAccess = journeyStore.missionAccessSnapshot(identity.pilotId);
      const ready = dallasUnlocked && journeyProfile.unlockedAircraft.includes(journeyProfile.selectedAircraft);
      const progress = (id: string) => ({
        eligible: ready && canAccess(id),
        ...journeyStore.progress(identity.pilotId, id),
      });
      const bonusRounds = Object.fromEntries(journeyCategorySlots.filter(slot => slot.kind === 'bonus')
        .map(slot => [slot.id, progress(slot.id)]));
      jsonResponse(response, 200, {
        missionId: journeyDallas01.id,
        ...progress(journeyDallas01.id),
        bonusRounds,
        missionCoinHunt01: bonusRounds[journeyDallasCoinHunt01.id],
        missionSharpshooter05: progress(journeyDallasSharpshooter05.id),
        missionSharpshooter04: progress(journeyDallasSharpshooter04.id),
        missionSharpshooter03: progress(journeyDallasSharpshooter03.id),
        missionSharpshooter02: progress(journeyDallasSharpshooter02.id),
        missionSharpshooter01: progress(journeyDallasSharpshooter01.id),
        missionAirportHop01: progress(journeyDallasAirportHop01.id),
        missionCapture01: progress(journeyDallasCapture01.id),
        mission02: progress(journeyDallas02.id),
        mission03: progress(journeyDallas03.id),
        mission04: progress(journeyDallas04.id),
        mission05: progress(journeyDallas05.id),
        mission06: progress(journeyDallas06.id),
        mission07: progress(journeyDallas07.id),
        mission08: progress(journeyDallas08.id),
        mission09: progress(journeyDallas09.id),
        mission10: progress(journeyDallas10.id),
        mission11: progress(journeyDallas11.id),
        mission12: progress(journeyDallas12.id),
        mission13: { definitionVersion: 1, ...progress(journeyDallas13.id) },
        mission14: { definitionVersion: 1, ...progress(journeyDallas14.id) },
        missionMostWantedSurvival01: progress(journeyDallasMostWantedSurvival01.id),
        missionTerritoryDomination01: progress(journeyDallasTerritoryDomination01.id),
        missionTerritoryHold01: progress(journeyDallasTerritoryHold01.id),
        missionCaptureThree01: progress(journeyDallasCaptureThree01.id),
        missionTerritoryDefense01: progress(journeyDallasTerritoryDefense01.id),
        missionTwinHunters01: progress(journeyDallasTwinHunters01.id),
        mission16: progress(journeyDallas16.id),
        mission17: progress(journeyDallas17.id),
        mission18: progress(journeyDallas18.id),
        mission19: progress(journeyDallas19.id),
        mission20: progress(journeyDallas20.id),
        mission21: progress(journeyDallas21.id),
        mission22: progress(journeyDallas22.id),
        mission23: progress(journeyDallas23.id),
        mission25: progress(journeyDallas25.id),
        mission24: progress(journeyDallas24.id),
      }); return;
    }
    if (request.method !== 'POST' || !journeyAction) { response.writeHead(405, { Allow: 'GET, POST' }); response.end(); return; }
    if (!sameOriginJsonRequest(request, configuredWebOrigin)) { jsonResponse(response, 403, { error: 'Request could not be verified.' }); return; }
    const payload = await readJson(request);
    // Resolve the allowlisted gameplay route identically for launch and abandonment.
    const missionId = journeyAction[1]!.replace('mission-', 'journey-dallas-');
    if (journeyAction[2] === 'launch') {
      if (!payload || Object.keys(payload).some(key=>key!=='bonusSlotId') || ('bonusSlotId' in payload && (missionId!==journeyDallasCoinHunt01.id || typeof payload.bonusSlotId!=='string' || journeyCategorySlot(payload.bonusSlotId)?.kind!=='bonus'))) { jsonResponse(response, 400, { error: 'Invalid mission launch.' }); return; }
      if (!dallasUnlocked) { jsonResponse(response, 403, { error: `Complete ${cityDisplayNames.milwaukee} training to unlock ${cityDisplayNames.dallas}.` }); return; }
      const limit = limitedBy('journey-launch-pilot', identity.pilotId, securityLimits.journeyLaunchPilot);
      if (limit.limited) { rateLimited(response, limit.retryAfterMs); return; }
      if (!pilotSessions.resolveTokenHash(identity.session.tokenHash)) { jsonResponse(response, 401, { error: 'Secure session required.' }); return; }
      const slot = reserveLaunch(response, identity.session.tokenHash, flightTabId(requestUrl.searchParams.get('flightTab')));
      if (!slot) return;
      const progressId = typeof payload.bonusSlotId === 'string' ? payload.bonusSlotId : missionId;
      if (slot.kind === 'reservation' && slot.mission?.id === progressId) {
        const attempt = journeyStore.get(identity.pilotId, slot.mission.attemptId);
        if (attempt?.status === 'READY') { jsonResponse(response, 201, { attempt }); return; }
      }
      const launchProfile = profileStore.consumeExpiredFighterTrial(identity.pilotId)!;
      const aircraft = launchAircraft(launchProfile, true);
      if (!launchProfile.unlockedAircraft.includes(aircraft)) { jsonResponse(response, 403, { error: 'Aircraft is unavailable.' }); return; }
      if (!journeyStore.canAccessMission(identity.pilotId, progressId)) {
        jsonResponse(response, 403, { error: journeyMissionOrder.includes(missionId)
          ? 'Complete the next unlocked mission or bonus round first.' : 'Mission unavailable.' }); return;
      }
      if (Object.values(journeyProfile.missions).some(state => state?.active)) {
        jsonResponse(response, 409, { error: 'Finish or leave your current flight mission first.' }); return;
      }
      let attempt: JourneyAttempt;
      const trialBoundary = launchProfile.fighterTrial.status === 'pending' || trialExpired(launchProfile, Date.now());
      try { attempt = journeyStore.launch(identity.pilotId, aircraft, Date.now(), missionId, typeof payload.bonusSlotId==='string'?payload.bonusSlotId:undefined, trialBoundary); }
      catch (error) {
        if (error instanceof Error && error.message === 'Finish your bonus round first') {
          jsonResponse(response, 409, { error: error.message }); return;
        }
        throw error;
      }
      for (const [playerId, linkedId] of playerJourneyAttempts) {
        if (players.get(playerId)?.pilotId !== identity.pilotId || linkedId === attempt.attemptId) continue;
        if (pausedJourneyPlayers.get(playerId)?.attemptId === linkedId && !hasOpenPlayerSocket(playerId)) {
          cleanupHumanPlayer(playerId);
          continue;
        }
        playerJourneyRunwayPrep.delete(playerId);
        playerJourneyLoveTakeoff.delete(playerId);
        playerJourneyAddisonTakeoff.delete(playerId);
        playerJourneyExecutiveTakeoff.delete(playerId);
        const replaced = journeyStore.get(identity.pilotId, linkedId);
        if (replaced) { removeJourneyHunter(replaced); sendJourneyState(playerId, replaced); }
      }
      if (slot.kind === 'reservation') slot.mission = { id: progressId, attemptId: attempt.attemptId };
      jsonResponse(response, 201, { attempt }); return;
    }
    const attemptId = typeof payload?.attemptId === 'string' ? payload.attemptId : '';
    const current = journeyStore.get(identity.pilotId, attemptId);
    if (!current || current.missionId !== missionId) {
      jsonResponse(response, 404, { error: 'Mission attempt unavailable.' }); return;
    }
    const abandoned = journeyStore.abandon(identity.pilotId, attemptId);
    if (abandoned) admission.cancelMission(identity.session.tokenHash, attemptId);
    if (abandoned) removeJourneyHunter(abandoned);
    for (const [playerId, linkedId] of playerJourneyAttempts) {
      if (linkedId === attemptId) {
        if (pausedJourneyPlayers.get(playerId)?.attemptId === attemptId && !hasOpenPlayerSocket(playerId)) {
          cleanupHumanPlayer(playerId);
          continue;
        }
        playerJourneyRunwayPrep.delete(playerId);
        playerJourneyLoveTakeoff.delete(playerId);
        playerJourneyAddisonTakeoff.delete(playerId);
        playerJourneyExecutiveTakeoff.delete(playerId);
        if (abandoned) {
          sendJourneyState(playerId, abandoned);
          if(abandoned.missionId===journeyDallasCoinHunt01.id)sendProfile(playerId,profileStore.getOrCreate(identity.pilotId,identity.pilotName));
        }
      }
    }
    jsonResponse(response, 200, { attempt: abandoned }); return;
  }
  if (requestUrl.pathname === '/api/profile') {
    const identity = authenticatedIdentity(request, response);
    if (!identity) return;
    if (request.method === 'GET') {
      const profile = reconcilePaidFirehawk(profileStore.getOrCreate(identity.pilotId, identity.pilotName));
      const hasActiveFlight = [...players.values()].some(player => !player.isBot && player.pilotId === identity.pilotId);
      const currentProfile = hasActiveFlight ? profile : profileStore.consumeExpiredFighterTrial(identity.pilotId) ?? profile;
      response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end(JSON.stringify({ ...currentProfile, skyDuelStakesEnabled,
        legacyImportPending: !identity.session.accountId && currentProfile.legacyImportPending,
        legendaryPilot: journeyStore.progress(identity.pilotId, journeyDallas24.id).completed,
        profileSummary: pilotProfileSummaryStore.summary(identity.pilotId) }));
      return;
    }
    if (request.method === 'POST') {
      if (!sameOriginJsonRequest(request, configuredWebOrigin)) { jsonResponse(response, 403, { error: 'Request could not be verified.' }); return; }
      const payload = await readJson(request);
      const currentSession = pilotSessions.resolveTokenHash(identity.session.tokenHash);
      if (!currentSession) {
        jsonResponse(response, 401, { error: 'Secure session required.' }); return;
      }
      if (!sameProfileWriter(request.headers['x-expected-pilot'], identity.session, currentSession)) {
        jsonResponse(response, 409, { error: 'Pilot changed. Refresh before trying again.' }); return;
      }
      let profile: PlayerProfile | undefined;
      let error: string | undefined;
      let storeUnlockChanged = false;
      if (payload?.analyticsEvent === 'fighter_modal_viewed' || payload?.analyticsEvent === 'fighter_purchase_clicked') {
        if (!syntheticAnalytics) { response.writeHead(204, { 'Cache-Control': 'no-store' }); response.end(); return; }
        profile = profileStore.getOrCreate(identity.pilotId, identity.pilotName);
        const host = analyticsScope;
        analyticsStore.recordEvent({ pilotId: identity.pilotId, ...host }, payload.analyticsEvent, { source: 'start_garage' });
      } else if (payload.legacy !== undefined) {
        if (!payload.legacy || typeof payload.legacy !== 'object' || Array.isArray(payload.legacy)) {
          jsonResponse(response, 400, { error: 'Invalid profile update.' }); return;
        }
        profile = identity.session.accountId
          ? profileStore.getOrCreate(identity.pilotId, identity.pilotName)
          : profileStore.importLegacy(identity.pilotId, payload.legacy as LegacyProfileImport);
      }
      else if (payload?.equipAircraft !== undefined) {
        const previous = profileStore.consumeExpiredFighterTrial(identity.pilotId)?.selectedAircraft;
        profile = profileStore.equipAircraft(identity.pilotId, payload.equipAircraft);
        if (profile && profile.selectedAircraft !== previous) analyticsStore.recordEvent({ pilotId: identity.pilotId,
          platform: analyticsPlatform(request), aircraftType: profile.selectedAircraft, ...analyticsScope }, 'aircraft_equipped');
      }
      else if (typeof payload?.purchaseCosmetic === 'string' || typeof payload?.equipCosmetic === 'string') {
        const purchasing = typeof payload.purchaseCosmetic === 'string';
        if (purchasing) {
          const limit = limitedBy('cosmetic-purchase-pilot', identity.pilotId, securityLimits.cosmeticPurchasePilot);
          if (limit.limited) { rateLimited(response, limit.retryAfterMs); return; }
        }
        const currency = purchasing ? payload.cosmeticCurrency ?? 'CREDITS' : undefined;
        if (currency === 'SKY_TOKENS' && !identity.session.accountId) error = 'SKY TOKEN UNLOCKS UNAVAILABLE';
        else {
          const result: ReturnType<typeof profileStore.purchaseCosmetic> = purchasing
            ? profileStore.purchaseCosmetic(identity.pilotId, payload.purchaseCosmetic as string, currency)
            : profileStore.equipCosmetic(identity.pilotId, payload.equipCosmetic as string);
          profile = result.profile; error = result.ok ? undefined : result.reason;
          if (purchasing && result.ok && result.purchased) storeUnlockChanged = true;
          if (result.ok && result.profile && result.firehawkTokensSpent)
            recordTokenAircraftUnlock(request, result.profile, 'fighter', result.firehawkTokensSpent, 'cosmetic');
          if (result.ok && (purchasing ? result.purchased : true)) {
            const item = cosmeticCatalog.find(entry => entry.id === (purchasing ? payload.purchaseCosmetic : payload.equipCosmetic));
            if (item) analyticsStore.recordEvent({ pilotId: identity.pilotId, aircraftType: item.aircraftRestriction,
              platform: analyticsPlatform(request), ...analyticsScope }, purchasing ? 'cosmetic_unlocked' : 'cosmetic_equipped',
              { source: item.id, metadata: purchasing ? { currency: currency === 'SKY_TOKENS' ? 'sky_tokens' : 'credits' } : {} });
          }
        }
      }
      else if (payload?.startFighterTrial === true) {
        // A pending trial is selected in the store. It does not occupy a gameplay seat.
        if (!admission.available(identity.session.tokenHash)) { serverFull(response); return; }
        const result = reserveFighterTrial(profileStore.getOrCreate(identity.pilotId, identity.pilotName), trialNetworkGuard.identify(identity.clientIp));
        profile = result.profile; error = result.ok ? undefined : result.reason;
      }
      else if (payload?.purchaseAircraft !== undefined) {
        const before = profileStore.getOrCreate(identity.pilotId, identity.pilotName);
        const result = profileStore.purchaseAircraft(identity.pilotId, payload.purchaseAircraft);
        profile = result.profile; error = result.ok ? undefined : result.reason;
        if (result.ok && profile && typeof payload.purchaseAircraft === 'string' && !before.unlockedAircraft.includes(payload.purchaseAircraft as AircraftType) && profile.unlockedAircraft.includes(payload.purchaseAircraft as AircraftType)) {
          storeUnlockChanged = true;
          const host = analyticsScope;
          analyticsStore.recordEvent({ pilotId: identity.pilotId, ...host, aircraftType: payload.purchaseAircraft }, 'aircraft_unlocked', { source: 'credits' });
        }
      } else if (payload?.purchaseAircraftWithSkyTokens !== undefined) {
        if (!identity.session.accountId) { error = 'Sky Token unlocks are unavailable.'; }
        else {
          const before = profileStore.getOrCreate(identity.pilotId, identity.pilotName);
          const result = profileStore.purchaseAircraftWithSkyTokens(identity.pilotId, payload.purchaseAircraftWithSkyTokens);
          profile = result.profile; error = result.ok ? undefined : result.reason;
          const type = payload.purchaseAircraftWithSkyTokens as AircraftType;
          // Pending and active trials grant access without granting permanent ownership.
          if (result.ok && profile && (type === 'fighter'
            ? !before.aircraftEntitlements.includes(firehawkProduct.entitlement) && profile.aircraftEntitlements.includes(firehawkProduct.entitlement)
            : !before.unlockedAircraft.includes(type) && profile.unlockedAircraft.includes(type))) {
            storeUnlockChanged = true;
            recordTokenAircraftUnlock(request, profile, type, before.skyTokens - profile.skyTokens, 'garage');
          }
        }
      } else if (payload?.testerCode !== undefined) {
        const before = profileStore.getOrCreate(identity.pilotId, identity.pilotName);
        const result = redeemTesterCode(identity.pilotId, payload.testerCode, identity.clientIp);
        profile = result.profile; error = result.ok ? undefined : result.reason;
        if (result.ok && profile?.unlockedAircraft.includes('fighter') && !before.unlockedAircraft.includes('fighter')) {
          const host = analyticsScope;
          analyticsStore.recordEvent({ pilotId: identity.pilotId, ...host, aircraftType: 'fighter' }, 'aircraft_unlocked', { source: 'tester_code' });
        }
      } else if(payload?.tutorialSlides&&typeof payload.tutorialSlides==='object'){
        const slideRequest=payload.tutorialSlides as {action?:unknown;slideIndex?:unknown;slideId?:unknown};
        const action=slideRequest.action;
        if(action==='start'){
          if (!admission.available(identity.session.tokenHash)) { serverFull(response); return; }
          profileStore.getOrCreate(identity.pilotId,identity.pilotName);
          if(profileStore.startTrainingSlides(identity.pilotId))profile=profileStore.getOrCreate(identity.pilotId,identity.pilotName);
          else error=`Start ${cityDisplayNames.milwaukee} training before opening the guide.`;
        }else if(action==='advance'){
          if(typeof slideRequest.slideIndex==='number'&&typeof slideRequest.slideId==='string'&&
            profileStore.advanceTrainingSlide(identity.pilotId,slideRequest.slideIndex,slideRequest.slideId)){
            profile=profileStore.getOrCreate(identity.pilotId,identity.pilotName);
            for(const [id,player] of players){
              if(player.pilotId!==identity.pilotId||!player.tutorialMode)continue;
              if(slideRequest.slideId==='takeoff')sendTutorialScreenplayCruise(id,player);
              if(slideRequest.slideId==='approach')createTrainingTarget(id,player);
              if(slideRequest.slideId==='fire')sendTutorialLandingApproach(id,player,true);
            }
          }else error='Follow the training screenplay in order.';
        }else if(action==='complete'){
          profile=profileStore.completeTrainingSlides(identity.pilotId);
          if(!profile)error='Reach the final training slide first.';
          else{
            for(const [id,player] of players){
              if(player.pilotId!==identity.pilotId||!player.tutorialMode)continue;
              removeTrainingTarget(id);removePlayerProjectiles(id);
            }
            analyticsStore.recordEvent({pilotId:identity.pilotId,...analyticsScope},'tutorial_completed',{source:'training_screenplay',metadata:{tutorialVersion:'tutorial_v1'}});
          }
        }else error='Invalid training slide action';
      } else if(payload?.tutorialFilm){
        error=`Update the QA app to use the ${cityDisplayNames.milwaukee} training slides.`;
      } else if(payload?.tutorialState&&typeof payload.tutorialState==='object'){
        const tutorialState=payload.tutorialState as {version?:unknown;status?:unknown;freshRun?:unknown};
        if(tutorialState.version==='tutorial_v1'&&(tutorialState.status==='started'||tutorialState.status==='completed'||tutorialState.status==='skipped')){
          if (tutorialState.status === 'started' && !admission.available(identity.session.tokenHash)) {
            serverFull(response); return;
          }
          const sessions=[...players.entries()].filter(([,player])=>player.pilotId===identity.pilotId&&player.tutorialMode);
          if(tutorialState.status==='completed'&&(!profileStore.tutorialStepsResolved(identity.pilotId)||
              (!profileStore.dallasUnlocked(identity.pilotId)&&!profileStore.trainingCompletionVerified(identity.pilotId)))){
            response.writeHead(400,{'Content-Type':'application/json'});response.end(JSON.stringify({error:`Finish ${cityDisplayNames.milwaukee} training, including a verified landing.`}));return;
          }
          if(tutorialState.status!=='started')for(const [id,player] of sessions){
            player.trainingEnded = true;
            removeTrainingTarget(id);removePlayerProjectiles(id);
            // Keep the old socket isolated until navigation disconnects it.
            for(const [peer,peerId] of playerSockets)if(peerId===id)peer.close(realtimeClose.trainingEnded, 'Training ended');
          }
          if(tutorialState.status==='started'&&tutorialState.freshRun===true){
            // Discard the old flight before clearing its slides, including a socket
            // still closing as the pilot returns to the hub.
            for(const [id] of sessions){
              for(const [peer,peerId] of playerSockets)if(peerId===id){
                const key = players.get(id)?.sessionTokenHash;
                if (key) admission.disconnect(key, peer);
                playerSockets.delete(peer);
                peer.close(realtimeClose.replaced, 'Training restarted');
              }
              cleanupHumanPlayer(id);
            }
          }
          // A fresh run can retire this same session's socket above. Reserve
          // its replacement synchronously before resetting any progress.
          if (tutorialState.status === 'started') {
            if (!reserveLaunch(response, identity.session.tokenHash, flightTabId(requestUrl.searchParams.get('flightTab')))) return;
            if (tutorialState.freshRun === true) profileStore.resetTutorialRun(identity.pilotId);
          }
          profile=profileStore.setTutorialState(identity.pilotId,tutorialState.status);
          if(profile)analyticsStore.recordEvent({pilotId:identity.pilotId,...analyticsScope},tutorialState.status==='started'?'tutorial_started':tutorialState.status==='completed'?'tutorial_completed':'tutorial_skipped',{metadata:{tutorialVersion:'tutorial_v1'}});
        }else error='Invalid tutorial state';
      } else if (payload?.abandonMission && typeof payload.abandonMission === 'object') {
        const abandonMission = payload.abandonMission as { cityId?: unknown; expectedAttemptId?: unknown };
        const cityId = abandonMission.cityId;
        const expectedAttemptId = abandonMission.expectedAttemptId;
        if (typeof cityId !== 'string' || !cityIds.has(cityId as CityId) || typeof expectedAttemptId !== 'string') error = 'Invalid mission state';
        else profile = profileStore.abandonMission(identity.pilotId, cityId as CityId, expectedAttemptId);
      } else if (payload.progress && typeof payload.progress === 'object' && !Array.isArray(payload.progress)) {
        profile = profileStore.updateProgress(identity.pilotId, payload.progress);
      }
      if (storeUnlockChanged) syncWalletProfile(identity.pilotId);
      if (payload?.storeSource === true) {
        const itemId = typeof payload.purchaseCosmetic === 'string' ? payload.purchaseCosmetic
          : typeof payload.purchaseAircraft === 'string' ? payload.purchaseAircraft
            : typeof payload.purchaseAircraftWithSkyTokens === 'string' ? payload.purchaseAircraftWithSkyTokens : undefined;
        if (itemId && /^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/.test(itemId) && (storeUnlockChanged || error || !profile)) {
          analyticsStore.recordEvent({ pilotId: identity.pilotId, platform: analyticsPlatform(request), ...analyticsScope },
            storeUnlockChanged ? 'store_unlock_succeeded' : 'store_unlock_failed', { source: itemId });
        }
      }
      response.writeHead(profile && !error ? 200 : error === rateLimitMessage ? 429 : 400, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end(JSON.stringify(profile && !error ? reconcilePaidFirehawk(profile) : { error: error ?? 'Invalid profile update' }));
      return;
    }
    response.writeHead(405, { Allow: 'GET, POST' }); response.end(); return;
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' });
    response.end();
    return;
  }

  try {
    const pathname = requestUrl.pathname;
    const relativePath = pathname === '/' ? 'index.html'
      : pathname === '/advertise' || pathname === '/sponsors' || /^\/sponsors\/[0-9a-f-]{36}$/.test(pathname) ? 'advertise.html'
      : decodeURIComponent(pathname.slice(1));
    if (/(^|[\\/])\.(?!well-known\/)|\.(?:db|sqlite3?|pem|key|p12|p8|env)(?:$|-)/i.test(relativePath)) {
      response.writeHead(404); response.end('Not found'); return;
    }
    const requestedPath = resolve(clientDist, relativePath);
    if (requestedPath !== clientDist && !requestedPath.startsWith(`${clientDist}${sep}`)) {
      response.writeHead(404);
      response.end('Not found');
      return;
    }

    const headOnly = request.method === 'HEAD';
    if (await serveFile(requestedPath, response, headOnly)) return;
    // A missing hashed module must remain a 404. Falling through to the SPA
    // shell returns HTML to a module request, masking a stale build as three
    // unrelated browser errors and leaving old streaming code partially live.
    if (extname(relativePath) || /^(data|assets)\//.test(relativePath)) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end('Asset not found');
      return;
    }
    if (await serveFile(resolve(clientDist, 'index.html'), response, headOnly)) return;

    response.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Client build unavailable');
  } catch {
    response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Bad request');
  }
}

const connectionsByIp = new Map<string, number>();
const awaitingPong = new WeakSet<WebSocket>();

// Yield between inbound messages so a buffered reward/state burst cannot
// monopolize the event loop and starve Dallas chunk HTTP responses.
const server = new WebSocketServer({
  server: httpServer,
  allowSynchronousEvents: false,
  maxPayload: maxRealtimePayload,
  perMessageDeflate: false,
  verifyClient: ({ origin, req }: { origin: string; req: IncomingMessage }) => {
    if (shuttingDown || deployment.paused) return false;
    if (!validRequestTarget(req) || !isTrustedRequestOrigin(origin, req.headers.host, configuredWebOrigin)) {
      monitor.counts.wsHandshakeRejected++;
      return false;
    }
    const ip = trustedClientIp(req);
    const allowed = (connectionsByIp.get(ip) ?? 0) < 64 && !limitedBy('socket-ip', ip, securityLimits.socketIp).limited;
    if (!allowed) monitor.counts.wsHandshakeRejected++;
    return allowed;
  },
});

function shutDown(): void {
  if (shuttingDown) return;
  shuttingDown = true;
  // Drain HTTP and websocket connections before stopping the simulation.
  // Unanswered close handshakes cannot block a rolling restart indefinitely.
  let pending = 2;
  const complete = () => { if (--pending === 0) process.exit(0); };
  httpServer.close(complete);
  server.close(complete);
  for (const socket of server.clients) {
    removeHumanConnection(socket);
    socket.close(1012, 'Service restart');
  }
  setTimeout(() => {
    for (const socket of server.clients) socket.terminate();
    httpServer.closeAllConnections();
  }, 3_000).unref();
}
process.once('SIGTERM', shutDown);
process.once('SIGINT', shutDown);
process.on('uncaughtExceptionMonitor', () => console.error('[server] Fatal application error.'));
httpServer.once('close', () => monitor.close());

httpServer.listen(port, '0.0.0.0', () => {
  const closeCapacity = startStagingCapacity({
    clients: server.clients,
    matches: () => skyDuelSessions.size + skyDuelQueue.size + airAssaultEncounters.size + playerJourneyAttempts.size,
    admission: () => admission.diagnostics(),
    observe: stats => { capacity = stats; },
  });
  if (closeCapacity) httpServer.once('close', closeCapacity);
  const stopBackups = scheduleDatabaseBackup(release.environment, failed => { monitor.backupWorkerFailed = failed; },
    undefined, () => server.clients.size > 0);
  if (runtime) {
    const idle = () => {
      const seats = admission.diagnostics();
      return !shuttingDown && !server.clients.size && !seats.active && !seats.reservations && !seats.reconnectHolds &&
        !skyDuelSessions.size && !skyDuelQueue.size && !airAssaultEncounters.size && !playerJourneyAttempts.size &&
        !pausedJourneyPlayers.size && !pausedTrainingPlayers.size && !journeyContinuations.size && !portalFlights.size;
    };
    releaseControl(profileDatabasePath, release.environment, runtime, idle, () => deployment.stop(async () => {
      await Promise.all([stopBackups(), push?.drain()]);
    }));
  }
  console.log(`[server] healthy and listening on http://0.0.0.0:${port}`);
});

function isPublicCityActor(id: string, player: PlayerState): boolean {
  return !player.skyDuelMode && !player.airAssaultId && !player.soloExploreMode && !player.portalTransit &&
    !player.tutorialMode && !player.trainingOwnerId && !playerJourneyAttempts.has(id) &&
    !player.bot?.journeyAttemptId && !player.bot?.journeyLeader && !player.bot?.journeyTargetPlayerId;
}

function broadcastToCity(cityId: CityId, message: object, except?: WebSocket): void {
  const actorId=(message as {playerId?:string}).playerId;
  const actor = actorId ? players.get(actorId) : undefined;
  if (actorId && actor && !isPublicCityActor(actorId, actor)) {
    sendToPlayer(actor.trainingOwnerId ?? actor.bot?.journeyTargetPlayerId ?? actorId, message);
    return;
  }
  const encoded = encodeSocketMessage(message);
  for (const [client, playerId] of playerSockets.inCity(cityId)) {
    const player = playerId ? players.get(playerId) : undefined;
    if (actorId && player && !isPublicCityActor(playerId, player)) continue;
    if (client !== except && player?.cityId === cityId && !player.skyDuelMode && !player.airAssaultId && !player.soloExploreMode && !player.portalTransit) sendEncodedSocketMessage(client, encoded, message);
  }
}

function messageType(message: object): string {
  const type = (message as { type?: unknown }).type;
  return typeof type === 'string' ? type : 'unknown';
}

function encodeSocketMessage(message: object): string {
  const encoded = JSON.stringify(message);
  if (stabilityDiagnosticsEnabled) {
    const bytes = Buffer.byteLength(encoded);
    wsPayloadWindow.sentBytes += bytes;
    wsPayloadWindow.sentMessages += 1;
    if (bytes > wsPayloadWindow.largestBytes) {
      wsPayloadWindow.largestBytes = bytes;
      wsPayloadWindow.largestType = messageType(message);
    }
  }
  return encoded;
}

function sendEncodedSocketMessage(socket: WebSocket, encoded: string, message: object): boolean {
  if (socket.readyState !== WebSocket.OPEN) return false;
  const sent = deliverFrame(socket, encoded, messageType(message));
  capacity?.frame(socket, encoded, message, sent);
  if (!sent && stabilityDiagnosticsEnabled) wsPayloadWindow.droppedBackpressureFrames += 1;
  return sent;
}

function sendSocketMessage(socket: WebSocket, message: object): boolean {
  return sendEncodedSocketMessage(socket, encodeSocketMessage(message), message);
}

function sendLockState(playerId: string, targetId?: string): void {
  const player = players.get(playerId);
  if (!player) return;
  const aim = player.assistedAim;
  const socket = playerSockets.socketFor(playerId);
  if (socket?.readyState === WebSocket.OPEN) {
    const sample = { id: player.aimSequence = (player.aimSequence ?? 0) + 1, x: aim?.x ?? 0, y: aim?.y ?? 0, at: Date.now() };
    const samples = player.aimSamples ??= [];
    samples.push(sample);
    if (samples.length > 8) samples.shift();
    sendSocketMessage(socket, { type: 'lockState', targetId, candidateId: aim?.targetId, aimX: sample.x, aimY: sample.y, aimId: sample.id });
  }
}

function setServerLock(playerId: string, player: PlayerState, targetId?: string, notify = false): void {
  if (player.lockedTargetId === targetId) {
    if (notify) sendLockState(playerId, targetId);
    // Refresh the target's compact warning state so a dropped transition can
    // never leave a stale lock on screen indefinitely.
    if (targetId) sendToPlayer(targetId, { type: 'combatThreat', attackerId: playerId, locked: true });
    return;
  }
  const previousTargetId = player.lockedTargetId;
  player.lockedTargetId = targetId;
  if (targetId && !player.isBot) provokeJourneyHunter(playerId, player, targetId, Date.now());
  sendLockState(playerId, targetId);
  if (previousTargetId) sendToPlayer(previousTargetId, { type: 'combatThreat', attackerId: playerId, locked: false });
  if (targetId) sendToPlayer(targetId, { type: 'combatThreat', attackerId: playerId, locked: true });
  const target = targetId ? players.get(targetId) : undefined;
  if (player.tutorialMode && target?.trainingOwnerId === playerId) {
    profileStore.recordTrainingEvidence(player.pilotId,2);
    completeServerTutorialStep(playerId,player,'targetLock');
    sendToPlayer(playerId, { type: 'tutorialSignal', signal: 'targetLocked' });
  }
}

function sendIncomingFire(targetId: string, attackerId: string): void {
  sendToPlayer(targetId, { type: 'incomingFire', attackerId });
}

function clearLocksForTarget(targetId: string): void {
  for (const [playerId, player] of players) {
    if (player.assistedAim?.targetId === targetId) player.assistedAim.targetId = undefined;
    if (player.lockedTargetId === targetId) setServerLock(playerId, player);
  }
}

// Locks are state, not a one-off client request. Re-evaluate every affected
// city transform so a target leaving the shared cone is cleared immediately.
function refreshCityLocks(cityId: CityId, now: number): void {
  for (const [playerId, player] of players) {
    // Bot locks are refreshed by updateBots from botFireSolution; only human
    // assisted locks use currentLockedTarget and assistedAim samples.
    if (player.cityId !== cityId || player.isBot || !player.lockedTargetId) continue;
    if (!validSharpshooterLock(playerId,player,now) && !validFortressLock(playerId, player, now) && !validMonsterLock(playerId,player,now) && !currentLockedTarget(playerId, player, player.lockedTargetId, now)) setServerLock(playerId, player);
  }
}

const leaderboardSentAt = new Map<CityId, number>();
const leaderboardPending = new Map<CityId, ReturnType<typeof setTimeout>>();
function broadcastLeaderboard(cityId: CityId, immediate = false): void {
  const now = Date.now();
  // A burst of kills changes the same roster repeatedly. Send its latest state,
  // without delaying damage, rewards, removal or new-connection initialization.
  const remaining = 250 - (now - (leaderboardSentAt.get(cityId) ?? -Infinity));
  if (!immediate && remaining > 0) {
    if (!leaderboardPending.has(cityId)) leaderboardPending.set(cityId, setTimeout(() => {
      leaderboardPending.delete(cityId); broadcastLeaderboard(cityId);
    }, remaining));
    return;
  }
  const pending = leaderboardPending.get(cityId);
  if (pending) { clearTimeout(pending); leaderboardPending.delete(cityId); }
  leaderboardSentAt.set(cityId, now);
  const message = {
    type: 'leaderboard',
    cityId,
    players: [...players.entries()]
      .filter(([playerId, player]) => player.cityId === cityId && !player.isBot && isPublicCityActor(playerId, player))
      .sort(([, a], [, b]) => b.score - a.score || a.displayName.localeCompare(b.displayName))
      .map(([playerId, player]) => ({
        playerId,
        displayName: player.publicAlias ?? player.displayName,
        score: player.score,
        cityId: player.cityId,
        entityType: player.entityType,
        isBot: false,
        aircraftType: player.aircraftType,
        lifeState: player.lifeState,
        status: playerRosterStatus(playerId, player, now),
        masteryLevel: player.profile.mastery[player.cityId]?.level ?? 1,
        // The compact human roster is the authoritative radar-presence source.
        // Position keeps connected pilots trackable when their 3D render state
        // is culled or high-rate browser transforms are temporarily throttled.
        position: player.position,
        altitudeMeters: Math.max(0, player.position.y - botTerrainHeight(player.cityId, player.position.x, player.position.z)),
      })),
  };
  const encoded = encodeSocketMessage(message);

  for (const [client, playerId] of playerSockets.inCity(cityId)) {
    const player = playerId ? players.get(playerId) : undefined;
    if (player?.cityId === cityId && isPublicCityActor(playerId, player)) sendEncodedSocketMessage(client, encoded, message);
  }
}

function playerRosterStatus(playerId: string, player: PlayerState, now: number): PlayerRosterStatus {
  if (player.lifeState === 'destroyed') return 'destroyed';
  if (player.lifeState === 'respawning') {
    return player.hasRespawnTransform && now < player.spawnProtectedUntil ? 'spawnSafe' : 'respawning';
  }
  if (now < player.spawnProtectedUntil) return 'spawnSafe';
  const flight = landingFlightState.get(playerId);
  return flight?.airborne === false || Boolean(groundedAtAirport(player)) ? 'onGround' : 'flying';
}

function socialSnapshot(cityId: CityId): object {
  return { kingPlayerId: cityKings.get(cityId) };
}

function broadcastSocialState(cityId: CityId): void {
  broadcastToCity(cityId, { type: 'socialState', ...socialSnapshot(cityId) });
}

function updateKing(cityId: CityId, preferredId?: string): void {
  if (!cityCapabilities(cityId)?.competitiveEnabled) {
    if (cityKings.delete(cityId)) broadcastSocialState(cityId);
    return;
  }
  const eligible = [...players.entries()]
    .filter(([id, player]) => player.cityId === cityId && player.entityType === 'player' && isPublicCityActor(id, player))
    .sort(([, a], [, b]) => b.score - a.score || a.displayName.localeCompare(b.displayName));
  const nextId = preferredId && eligible.some(([id]) => id === preferredId) ? preferredId : eligible[0]?.[0];
  if (cityKings.get(cityId) === nextId) return;
  if (nextId) cityKings.set(cityId, nextId);
  else cityKings.delete(cityId);
  broadcastSocialState(cityId);
}

function awardSocialPlayer(playerId: string, score: number, credits: number, reason: string): void {
  const player = players.get(playerId);
  if (!player || !progressionEnabled(player)) return;
  const reward = rewardWithHeat(playerId, score, credits);
  player.score += reward.score;
  persistScore(player, reward.score);
  const profile = profileStore.awardServerReward(
    player.pilotId, reward.credits,
    { challengeCompletions: reason.includes('CHALLENGE WON') ? 1 : 0 },
    reason.includes('CHALLENGE WON') ? 'CHALLENGE_REWARD' : 'FLIGHT_REWARD',
  );
  if (profile) sendProfile(playerId, profile, undefined, undefined, reason);
  sendToPlayer(playerId, { type: 'socialReward', score: reward.score, credits: reward.credits, reason });
  broadcastLeaderboard(player.cityId);
  updateKing(player.cityId);
}

function persistScore(player: PlayerState, amount: number): void {
  if (isHumanPilot(player) && progressionEnabled(player) && amount > 0) profileStore.awardScore(player.pilotId, amount);
}

function isSocialPairEligible(first: PlayerState, second: PlayerState): boolean {
  if (!first.hasRespawnTransform || !second.hasRespawnTransform || first.lifeState !== 'alive' || second.lifeState !== 'alive') return false;
  if (Math.hypot(first.position.x - second.position.x, first.position.y - second.position.y, first.position.z - second.position.z) > 260) return false;
  const firstSpeed = Math.hypot(first.velocity.x, first.velocity.y, first.velocity.z);
  const secondSpeed = Math.hypot(second.velocity.x, second.velocity.y, second.velocity.z);
  if (firstSpeed < 18 || secondSpeed < 18 || Math.abs(firstSpeed - secondSpeed) > 28) return false;
  const firstForward = forwardDirection(first);
  const secondForward = forwardDirection(second);
  return firstForward.x * secondForward.x + firstForward.y * secondForward.y + firstForward.z * secondForward.z >= 0.9;
}

function updateFormations(now: number): void {
  for (const cityId of cityIds) {
    const cityPlayers = [...players.entries()].filter(([, player]) => player.cityId === cityId && player.entityType === 'player' && !player.isBot && !player.airAssaultId && !player.soloExploreMode && !player.portalTransit);
    const candidates: Array<{ firstId: string; secondId: string; distance: number }> = [];
    for (let firstIndex = 0; firstIndex < cityPlayers.length; firstIndex += 1) {
      for (let secondIndex = firstIndex + 1; secondIndex < cityPlayers.length; secondIndex += 1) {
        const [firstId, first] = cityPlayers[firstIndex];
        const [secondId, second] = cityPlayers[secondIndex];
        if (!isSocialPairEligible(first, second)) continue;
        candidates.push({ firstId, secondId, distance: Math.hypot(first.position.x - second.position.x, first.position.z - second.position.z) });
      }
    }
    candidates.sort((a, b) => a.distance - b.distance);
    const selected = new Set<string>();
    const activeKeys = new Set<string>();
    const cityFormations = formations.get(cityId) ?? new Map<string, FormationState>();
    formations.set(cityId, cityFormations);
    for (const candidate of candidates) {
      if (selected.has(candidate.firstId) || selected.has(candidate.secondId)) continue;
      selected.add(candidate.firstId); selected.add(candidate.secondId);
      const key = [candidate.firstId, candidate.secondId].sort().join(':');
      activeKeys.add(key);
      let formation = cityFormations.get(key);
      if (!formation) {
        formation = { memberIds: [candidate.firstId, candidate.secondId], qualifiedAt: now, active: false, lastRewardAt: now };
        cityFormations.set(key, formation);
      }
      if (!formation.active && now - formation.qualifiedAt >= formationDelayMs) {
        formation.active = true;
        broadcastToCity(cityId, { type: 'formationState', memberIds: formation.memberIds, active: true });
      }
      if (formation.active && now - formation.lastRewardAt >= formationRewardMs) {
        formation.lastRewardAt = now;
        for (const playerId of formation.memberIds) {
          awardSocialPlayer(playerId, socialRewards.formation.score, socialRewards.formation.credits, 'FORMATION BONUS');
        }
      }
    }
    for (const [key, formation] of cityFormations) {
      if (activeKeys.has(key)) continue;
      if (formation.active) broadcastToCity(cityId, { type: 'formationState', memberIds: formation.memberIds, active: false });
      cityFormations.delete(key);
    }
  }
}

type CityEventTemplate = {
  type: DynamicEventType;
  name: string;
  rewardScore: number;
  rewardCredits: number;
  objective: EventRoutePoint;
  route?: EventRoutePoint[];
  routeSpeed?: number;
  eventRouteIds?: string[];
  eventAircraftType?: AircraftType;
  eventCombatMode?: CityEvent['eventCombatMode'];
  rarity?: 'normal' | 'rare';
  weight?: number;
  bossHealth?: number;
  targetAirportId?: string;
  pickupAirportId?: string;
  durationMs?: number;
};

// Geographic event anchors are city-owned.  Milwaukee deliberately has no
// Chaos Director template yet, so a Dallas route or drop can never leak into
// a different world coordinate system.
const dallasEventTemplates: ReadonlyArray<CityEventTemplate> = ([
  {
    type: 'stormLanding', name: `STORM LANDING · ${place.love}`, rewardScore: 260, rewardCredits: 0,
    objective: { x: -5_140, y: 240, z: -7_780 }, targetAirportId: 'love', durationMs:180_000, rarity: 'normal', weight: 32,
  },
  {
    type: 'fogApproach', name: `FOG APPROACH · ${place.addison}`, rewardScore: 240, rewardCredits: 0,
    objective: { x: -3_700, y: 180, z: -21_100 }, targetAirportId: 'addison', durationMs:180_000, rarity: 'normal', weight: 30,
  },
  {
    type: 'cargoRush', name: `CARGO RUSH · ${place.dfw} TO ${place.executive}`, rewardScore: 320, rewardCredits: 0,
    objective: { x: -22_800, y: 150, z: -13_600 }, pickupAirportId: 'dfw', targetAirportId: 'executive', durationMs:240_000, rarity: 'normal', weight: 28,
  },
  {
    type: 'soloAirportSprint', name: `AIRPORT SPRINT · ${place.dfw} TO ${place.love}`, rewardScore: 280, rewardCredits: 0,
    objective: { x: -5_140, y: 180, z: -7_780 }, targetAirportId: 'love', durationMs:150_000, rarity: 'normal', weight: 30,
  },
  {
    type: 'skyRush', name: `SKY RUSH · ${place.dfw} CORRIDOR`, rewardScore: 400, rewardCredits: 0,
    objective: { x: -20_400, y: 420, z: -10_100 },
    route: [
      { x: -20_400, y: 420, z: -10_100 }, { x: -16_600, y: 540, z: -8_900 },
      { x: -12_900, y: 570, z: -7_400 }, { x: -9_400, y: 520, z: -5_800 },
    ],
    routeSpeed: 170,
  },
  {
    type: 'supplyDrop', name: `SUPPLY DROP · ${place.riverBend}`, rewardScore: 350, rewardCredits: 0,
    objective: { x: -2_400, y: 360, z: 1_100 }, routeSpeed: 0,
  },
  {
    type: 'emergencyEscort', name: `EMERGENCY ESCORT · ${place.dfw} TO ${place.love}`, rewardScore: 360, rewardCredits: 0,
    objective: { x: -22_800, y: 230, z: -10_650 },
    route: [
      { x: -22_800, y: 230, z: -10_650 }, { x: -16_500, y: 560, z: -9_900 },
      { x: -9_600, y: 450, z: -8_600 }, { x: -5_140, y: 190, z: -5_950 },
    ],
    routeSpeed: 76,
    eventRouteIds: ['civilian-dfw-love'],
  },
  {
    type: 'cargoConvoy', name: `CARGO CONVOY · ${cityDisplayNames.dallas.toUpperCase()} CROSSING`, rewardScore: 380, rewardCredits: 0,
    objective: { x: -20_000, y: 300, z: -10_850 },
    route: [
      { x: -20_000, y: 300, z: -10_850 }, { x: -15_000, y: 1_000, z: -7_500 },
      { x: -9_000, y: 1_120, z: -2_000 }, { x: -6_700, y: 220, z: 9_550 },
    ],
    routeSpeed: 105,
    eventRouteIds: ['cargo-dfw-executive', 'cargo-dfw-addison', 'cargo-dfw-east-logistics'],
  },
  {
    type: 'riskZone', name: `RISK ZONE · ${place.lasColinas}`, rewardScore: 340, rewardCredits: 0,
    objective: { x: -14_000, y: 2_400, z: -9_200 },
    route: [
      { x: -14_000, y: 2_400, z: -9_200 }, { x: -12_000, y: 2_700, z: -8_200 },
      { x: -10_400, y: 2_520, z: -7_400 },
    ],
    routeSpeed: 45,
  },
  {
    type: 'mostWanted', name: 'MOST WANTED PILOT', rewardScore: 500, rewardCredits: 0,
    objective: { x: -600, y: 650, z: -450 }, routeSpeed: 0,
  },
  {
    type: 'aceIntercept', name: `ACE INTERCEPT · ${cityDisplayNames.dallas.toUpperCase()} AIRSPACE`, rewardScore: 900, rewardCredits: 0,
    objective: { x: -8_800, y: 1_450, z: -5_800 },
    route: [
      { x: -15_400, y: 1_120, z: -10_900 }, { x: -8_800, y: 1_450, z: -5_800 },
      { x: -1_500, y: 1_180, z: -1_400 }, { x: 5_400, y: 1_520, z: -6_500 },
      { x: -3_600, y: 1_680, z: -12_000 },
    ],
    routeSpeed: 178, eventRouteIds: ['ace-intercept'], eventAircraftType: 'fighter', eventCombatMode: 'attackable', bossHealth: 300,
    rarity: 'rare', weight: 4,
  },
  {
    type: 'vipEscort', name: `VIP ESCORT · ${place.lasColinas} TO ${place.downtown}`, rewardScore: 620, rewardCredits: 0,
    objective: { x: -13_500, y: 620, z: -9_350 },
    route: [
      { x: -13_500, y: 620, z: -9_350 }, { x: -8_600, y: 720, z: -5_300 },
      { x: -4_100, y: 610, z: -1_900 }, { x: -650, y: 420, z: -450 },
    ],
    routeSpeed: 220, eventRouteIds: ['vip-escort'], eventAircraftType: 'privateJet', eventCombatMode: 'attackable', bossHealth: 200,
    rarity: 'rare', weight: 5,
  },
  {
    type: 'goldenSkyRun', name: 'GOLDEN SKY RUN · METRO GAUNTLET', rewardScore: 850, rewardCredits: 0,
    objective: { x: -21_000, y: 500, z: -10_800 },
    route: [
      { x: -21_000, y: 500, z: -10_800 }, { x: -16_000, y: 760, z: -9_400 },
      { x: -10_800, y: 980, z: -6_400 }, { x: -5_300, y: 820, z: -2_500 },
      { x: -700, y: 570, z: -420 }, { x: 4_800, y: 700, z: -4_600 },
    ],
    routeSpeed: 225, rarity: 'rare', weight: 4,
  },
  {
    type: 'cityEmergency', name: `CITY EMERGENCY · ${place.riverBend} STORM CORRIDOR`, rewardScore: 620, rewardCredits: 0,
    objective: { x: -2_600, y: 680, z: 950 },
    route: [{ x: -7_400, y: 640, z: 3_000 }, { x: -2_600, y: 680, z: 950 }, { x: 2_000, y: 590, z: -1_600 }],
    routeSpeed: 42, rarity: 'rare', weight: 5,
  },
] satisfies CityEventTemplate[]).map(template => ({ ...template,
  objective: { x: template.objective.x * DALLAS_WORLD_SCALE, y: template.objective.y * DALLAS_WORLD_SCALE, z: template.objective.z * DALLAS_WORLD_SCALE },
  route: template.route?.map(point => ({ x: point.x * DALLAS_WORLD_SCALE, y: point.y * DALLAS_WORLD_SCALE, z: point.z * DALLAS_WORLD_SCALE })),
  durationMs: template.durationMs === undefined ? undefined : template.durationMs * DALLAS_WORLD_SCALE,
}));

const eventTemplatesByCity: Partial<Record<CityId, ReadonlyArray<CityEventTemplate>>> = {
  dallas: dallasEventTemplates,
};

function eventTemplatesForCity(cityId: CityId): ReadonlyArray<CityEventTemplate> {
  return eventTemplatesByCity[cityId] ?? [];
}

function eventTemplateFor(event: Pick<CityEvent, 'cityId' | 'type'>): CityEventTemplate | undefined {
  return eventTemplatesForCity(event.cityId).find((template) => template.type === event.type);
}

function eventName(event: Pick<CityEvent, 'cityId' | 'type' | 'goldenDrop'>): string {
  const name = eventTemplateFor(event)?.name ?? event.type;
  return event.goldenDrop ? name.replace('SUPPLY DROP', 'GOLDEN DROP') : name;
}

function bountyMultiplier(event: Pick<CityEvent, 'type' | 'wantedPlayerId'>): number {
  return event.type === 'mostWanted' && event.wantedPlayerId
    ? heatMultiplier(currentHeat(event.wantedPlayerId).level)
    : 1;
}

function qaEventSpec(forced: ChaosQaEvent): { type: DynamicEventType; riskMode?: CityEvent['riskMode']; goldenDrop: boolean } {
  switch (forced) {
    case 'goldenDrop': return { type: 'supplyDrop', goldenDrop: true };
    case 'stormRisk': return { type: 'riskZone', riskMode: 'storm', goldenDrop: false };
    case 'lowAltitudeRisk': return { type: 'riskZone', riskMode: 'lowAltitude', goldenDrop: false };
    case 'highAltitudeRisk': return { type: 'riskZone', riskMode: 'highAltitude', goldenDrop: false };
    case 'downtownRisk': return { type: 'riskZone', riskMode: 'downtownDanger', goldenDrop: false };
    default: return { type: forced, goldenDrop: false };
  }
}

function isGateEvent(type: DynamicEventType): boolean { return type === 'skyRush' || type === 'goldenSkyRun'; }
function isRiskEvent(type: DynamicEventType): boolean { return type === 'riskZone' || type === 'cityEmergency'; }

function eventRoutePosition(event: CityEvent, now: number): EventRoutePoint {
  if (event.route.length < 2 || event.routeSpeed <= 0) return event.objective;
  let remaining = ((now - event.activeAt) / 1000) * event.routeSpeed;
  for (let index = 0; index < event.route.length - 1; index += 1) {
    const start = event.route[index];
    const end = event.route[index + 1];
    const length = Math.hypot(end.x - start.x, end.y - start.y, end.z - start.z);
    if (remaining <= length) {
      const t = length === 0 ? 0 : remaining / length;
      return evasiveEventPosition(event, { x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t, z: start.z + (end.z - start.z) * t }, now);
    }
    remaining -= length;
  }
  return evasiveEventPosition(event, event.route[event.route.length - 1], now);
}

function evasiveEventPosition(event: CityEvent, position: EventRoutePoint, now: number): EventRoutePoint {
  if (event.type !== 'aceIntercept') return position;
  // Deterministic weave: memorable but deliberately not an AI flight model.
  const phase = (now - event.activeAt) / 1000;
  return { x: position.x + Math.sin(phase * 0.9) * 220, y: position.y + Math.sin(phase * 1.6) * 85, z: position.z + Math.cos(phase * 0.7) * 170 };
}

function eventAircraftStates(event: CityEvent, now: number): Array<{ routeId: string; position: Vector3; direction: Vector3; aircraftType?: AircraftType; eventCombatMode?: 'noncombat' | 'attackable' }> {
  if (event.lifecycle !== 'active' || event.eventRouteIds.length === 0) return [];
  const position = eventRoutePosition(event, now);
  const ahead = eventRoutePosition(event, now + 1000);
  const direction = normalize({ x: ahead.x - position.x, y: ahead.y - position.y, z: ahead.z - position.z });
  return event.eventRouteIds.map((routeId, index) => {
    const lateral = index - (event.eventRouteIds.length - 1) / 2;
    return {
      routeId,
      position: { x: position.x + lateral * 85, y: position.y + Math.abs(lateral) * 18, z: position.z + lateral * 55 },
      direction,
      aircraftType: event.eventAircraftType,
      eventCombatMode: event.eventCombatMode,
    };
  });
}

function eventSnapshot(event: CityEvent): object {
  const template = eventTemplateFor(event);
  const rankedProgress = [...event.progress.entries()].sort((left, right) => right[1] - left[1]);
  const visibleProgress = rankedProgress.slice(0, 3);
  // The same compact event packet drives each pilot's next gate. Keep every
  // human participant visible even when AI fills the first three ranks.
  for (const entry of rankedProgress) {
    if (!isHumanPilot(players.get(entry[0])) || visibleProgress.some(([id]) => id === entry[0])) continue;
    visibleProgress.push(entry);
  }
  const currentObjective = event.type === 'aceIntercept' && event.lifecycle === 'active'
    ? eventRoutePosition(event, Date.now())
    : event.objective;
  const wantedPlayerId = event.type === 'mostWanted' && event.wantedPlayerId &&
    isWantedEligible(event.wantedPlayerId, players.get(event.wantedPlayerId), event.cityId, Date.now())
    ? event.wantedPlayerId
    : undefined;
  return {
    type: 'eventState',
    event: {
      id: event.id,
      cityId: event.cityId,
      eventType: event.type,
      lifecycle: event.lifecycle,
      name: eventName(event),
      objective: currentObjective,
      route: event.route,
      activeAt: event.activeAt,
      expiresAt: event.expiresAt,
      participantCount: event.participants.size,
      rankings: visibleProgress.map(([playerId, progress]) => ({ playerId, progress })),
      eventAircraft: eventAircraftStates(event, Date.now()),
      wantedPlayerId,
      riskMode: event.riskMode,
      riskRadius: event.riskRadius,
      goldenDrop: event.goldenDrop,
      rare: event.rare,
      bossHealth: event.bossHealth,
      bossMaxHealth: event.bossMaxHealth,
      rewardCredits: 0,
    },
  };
}

function sendToPlayer(playerId: string, message: object): void {
  const socket = playerSockets.socketFor(playerId);
  if (socket?.readyState === WebSocket.OPEN) sendSocketMessage(socket, message);
}
function sharpshooterClearanceAt(x:number,z:number):number {
  let top=dallasTerrain.elevationAt(x,z);
  queryBuildings(transportBuildings,x-journeyDallasSharpshooter01.targetRadius,x+journeyDallasSharpshooter01.targetRadius,z-journeyDallasSharpshooter01.targetRadius,z+journeyDallasSharpshooter01.targetRadius,b=>{top=Math.max(top,b.top);return false;});
  return top;
}

let cachedCoinTrailAltitude:number|undefined;
function getCoinTrailAltitude():number {
  return cachedCoinTrailAltitude??=coinTrailAltitude(sharpshooterClearanceAt);
}
function sendJourneyState(playerId: string, attempt: JourneyAttempt): void {
  if (journeyCompetitiveCaptureMission(attempt.missionId) && ['APPROACH','RACING'].includes(attempt.status)) ensureCaptureCompetition(playerId, attempt);
  if(attempt.missionId===journeyDallasCoinHunt01.id && attempt.status==='APPROACH' && !attempt.coinHunt)
    attempt=journeyStore.prepareCoinHunt(attempt.pilotId,attempt.attemptId,getCoinTrailAltitude())??attempt;
  const sharpPilot=players.get(playerId);
  if(journeySharpshooterMission(attempt.missionId)&&!attempt.sharpshooter?.targets&&sharpPilot&&
    (attempt.status==='APPROACH'||attempt.status==='RACING')) {
    const legacyTarget=(attempt.sharpshooter as {target?:SharpshooterTarget}|null)?.target;
    attempt=journeyStore.prepareSharpshooter(attempt.pilotId,attempt.attemptId,
      createSharpshooterTargets(attempt.missionId,sharpPilot.position,sharpPilot.rotation.y,sharpshooterClearanceAt,legacyTarget)
        .filter(target=>target.stage>=(attempt.sharpshooter?.destroyed??0))) ?? attempt;
  }
  if (attempt.status === 'COMPLETED' || attempt.status === 'FAILED' || attempt.status === 'ABANDONED')
    journeyCountdownComplete.delete(attempt.attemptId);
  if((attempt.missionId===journeyDallas07.id || attempt.missionId===journeyDallas08.id || attempt.missionId===journeyDallas09.id || attempt.missionId===journeyDallas10.id || attempt.missionId===journeyDallas11.id || attempt.missionId===journeyDallas12.id) && attempt.status==='RACING' && attempt.startedAt!==null){
    const existingEncounter=transportEncounters.get(attempt.attemptId);
    const e=existingEncounter??createTransportEncounter(attempt.attemptId,playerId,attempt.startedAt,transportFlightAltitude,
      transportTuning.journeyRouteMs,
      attempt.missionId===journeyDallas10.id, attempt.missionId===journeyDallas11.id || attempt.missionId===journeyDallas12.id, attempt.missionId);
    if(!existingEncounter){const pilot=players.get(playerId);if(pilot){e.lastCollisionPilotPosition={...pilot.position};e.lastCollisionPilotRotation={...pilot.rotation};}}
    if(e.fortressTurrets){e.fortressTurrets[0]=attempt.fortressLeftHealth??0;e.fortressTurrets[1]=attempt.fortressRightHealth??0;e.fortressGunsEnabled=true;}
    e.playerId=playerId;transportEncounters.set(attempt.attemptId,e);
  }
  if (((attempt.missionId===journeyDallas19.id||attempt.missionId===journeyDallas25.id||attempt.missionId===journeyDallas21.id||attempt.missionId===journeyDallas22.id||attempt.missionId===journeyDallas23.id)||attempt.missionId===journeyDallas20.id) && (attempt.status === 'APPROACH' || attempt.status === 'RACING'))
    monsterFocusedPlayers.add(playerId);
  else monsterFocusedPlayers.delete(playerId);
  if (((attempt.missionId===journeyDallas19.id||attempt.missionId===journeyDallas25.id||attempt.missionId===journeyDallas21.id||attempt.missionId===journeyDallas22.id||attempt.missionId===journeyDallas23.id)||attempt.missionId===journeyDallas20.id) && attempt.status === 'RACING' && attempt.startedAt !== null) {
    const encounter = monsterEncounters.get(attempt.attemptId) ?? (attempt.missionId===journeyDallas23.id?createPursuitWarlordEncounter:attempt.missionId===journeyDallas22.id?createShowdownWarlordEncounter:attempt.missionId===journeyDallas21.id?createHuntingWarlordEncounter:attempt.missionId===journeyDallas25.id?createStationaryWarlordEncounter:attempt.missionId===journeyDallas20.id?createStrikingWarlordEncounter:createFinalWarlordEncounter)(attempt.attemptId,playerId,attempt.startedAt,(x,z)=>dallasTerrain.elevationAt(x,z),monsterDistrictBuildings,attempt.monsterHealth??(attempt.missionId===journeyDallas23.id?journeyDallas23.bossHealth:attempt.missionId===journeyDallas22.id?1100:attempt.missionId===journeyDallas21.id?900:attempt.missionId===journeyDallas25.id?500:attempt.missionId===journeyDallas20.id?700:journeyDallas19.bossHealth));
    encounter.playerId = playerId;
    encounter.pilotId=players.get(playerId)?.pilotId??encounter.pilotId;
    monsterEncounters.set(attempt.attemptId, encounter);
  }
  if (missionFocusForAttempt(attempt)) missionFocusedPlayers.add(playerId);
  else missionFocusedPlayers.delete(playerId);
  const focusedTargetId = attempt.missionId === journeyDallas24.id
    ? attempt.legendaryPhase === 'ACE' ? attempt.targetId : null
    : attempt.missionId === journeyDallas23.id
    ? attempt.doublePhase === 'FINAL_FIGHT' ? attempt.secondaryTargetId : attempt.doublePhase === 'FIRST_FIGHT' ? attempt.targetId : null
    : journeyCompetitiveCaptureMission(attempt.missionId) ? null : attempt.targetId;
  if (missionFocusedPlayers.has(playerId) && (attempt.missionId === journeyDallas13.id || attempt.missionId === journeyDallas14.id || attempt.missionId === journeyDallas17.id || attempt.missionId === journeyDallas18.id || (attempt.missionId===journeyDallas19.id||attempt.missionId===journeyDallas25.id||attempt.missionId===journeyDallas21.id||attempt.missionId===journeyDallas22.id||attempt.missionId===journeyDallas23.id) || attempt.missionId === journeyDallas23.id || attempt.missionId === journeyDallas24.id) && focusedTargetId)
    missionFocusHunterTargets.set(playerId, focusedTargetId);
  else missionFocusHunterTargets.delete(playerId);
  if (missionFocusedPlayers.has(playerId) && (journeyCrossfireMission(attempt.missionId) || attempt.missionId === journeyDallas17.id || attempt.missionId === journeyDallas18.id || attempt.missionId === journeyDallas08.id || attempt.missionId === journeyDallas09.id || attempt.missionId === journeyDallas10.id || attempt.missionId === journeyDallas12.id))
    missionFocusCrossfireTargets.set(playerId, new Set([attempt.targetId, attempt.secondaryTargetId,
      attempt.rearGuardThirdId,attempt.rearGuardFourthId]
      .filter((id): id is string => Boolean(id))));
  else if (missionFocusedPlayers.has(playerId) && journeyCompetitiveCaptureMission(attempt.missionId) && captureCompetitions.has(attempt.attemptId))
    missionFocusCrossfireTargets.set(playerId, new Set(captureCompetitions.get(attempt.attemptId)!.opponents.filter(enemy => enemy.health > 0).map(enemy => enemy.id)));
  else missionFocusCrossfireTargets.delete(playerId);
  const target = focusedTargetId ? players.get(focusedTargetId) : undefined;
  sendToPlayer(playerId, { type: 'journeyAttempt', attempt: {
    ...attempt, targetId: attempt.missionId === journeyDallasTerritoryDefense01.id ? null : attempt.targetId,
    captureTerritories: journeyCompetitiveCaptureMission(attempt.missionId) ? captureCompetitionSnapshot(playerId, attempt) : undefined,
    captureOpponentIds: journeyCompetitiveCaptureMission(attempt.missionId) ? captureCompetitions.get(attempt.attemptId)?.opponents.filter(enemy => enemy.health > 0).map(enemy => enemy.id) : undefined,
    mostWanted:undefined, captureFlight:undefined, canContinueAfterAd: attempt.status === 'FAILED' && Boolean(journeyStore.continuation(attempt.pilotId, attempt.attemptId)), aiIsolated: missionFocusedPlayers.has(playerId),
    firstContactSupported: attempt.missionId === journeyDallas13.id ? true : undefined,
    chapterOneComplete: attempt.status === 'COMPLETED'
      && (attempt.bonusSlotId ?? attempt.missionId) === journeyDisplayGroups[0]!.missionIds.at(-1)
      && journeyStore.chapterOneComplete(attempt.pilotId),
    bestTimeMs: (attempt.status === 'COMPLETED' || attempt.status === 'FAILED') ? journeyCompetitiveCaptureMission(attempt.missionId) ? journeyStore.progress(attempt.pilotId,attempt.missionId).bestTimeMs : attempt.missionId === journeyDallas01.id
      ? journeyStore.rookieRushBestTime(attempt.pilotId) : attempt.missionId === journeyDallas02.id
      ? journeyStore.lakeRacerBestTime(attempt.pilotId) : attempt.missionId === journeyDallas03.id
      ? journeyStore.goldenAscentBestTime(attempt.pilotId) : attempt.missionId === journeyDallas04.id
      ? journeyStore.downtownSlalomBestTime(attempt.pilotId) : attempt.missionId === journeyDallas05.id
      ? journeyStore.needleRushBestTime(attempt.pilotId) : attempt.missionId === journeyDallas06.id
      ? journeyStore.goldenChampionshipBestTime(attempt.pilotId) : attempt.missionId===journeyDallas25.id?journeyStore.progress(attempt.pilotId,journeyDallas25.id).bestTimeMs:attempt.missionId===journeyDallas19.id
      ? journeyStore.monsterArrivalBestTime(attempt.pilotId) : attempt.missionId===journeyDallas07.id
      ? journeyStore.giantIncomingBestTime(attempt.pilotId) : undefined : undefined,
    survival:attempt.missionId===journeyDallasMostWantedSurvival01.id&&attempt.mostWanted?{active:attempt.mostWanted.hunters.filter(h=>h.health>0&&h.nextSpawnAt===null).length,
      incoming:attempt.mostWanted.incomingUntil>Date.now(),outsideRemainingMs:attempt.mostWanted.outsideSince===null?null:Math.max(0,journeyDallasMostWantedSurvival01.boundaryGraceMs-(Date.now()-attempt.mostWanted.outsideSince))}:undefined,
    enemyHealths:journeyCrossfireMission(attempt.missionId) || attempt.missionId===journeyDallas17.id || attempt.missionId===journeyDallas18.id ? [attempt.targetId,attempt.secondaryTargetId,...(attempt.missionId===journeyDallas17.id||attempt.missionId===journeyDallas18.id?[attempt.rearGuardThirdId]:[]),...(attempt.missionId===journeyDallas18.id?[attempt.rearGuardFourthId]:[])].map(id=>id?players.get(id)?.health??0:0) : undefined,
    surpriseAttackSupported: attempt.missionId === journeyDallas14.id ? true : undefined,
    ambushWarningAt: target?.bot?.ambush?.warningAt,
    ambushRearWarning: target?.bot?.ambush?.rearWarning,
    targetHealth: attempt.missionId === journeyDallas07.id || attempt.missionId === journeyDallas08.id || attempt.missionId === journeyDallas09.id || attempt.missionId === journeyDallas10.id || attempt.missionId === journeyDallas11.id || attempt.missionId === journeyDallas12.id || (attempt.missionId===journeyDallas19.id||attempt.missionId===journeyDallas25.id||attempt.missionId===journeyDallas21.id||attempt.missionId===journeyDallas22.id||attempt.missionId===journeyDallas23.id) ||attempt.missionId===journeyDallas20.id? attempt.monsterHealth ?? 0
      : target?.bot?.journeyAttemptId === attempt.attemptId && target.lifeState === 'alive' ? target.health : 0,
    targetEngaged: target?.bot?.journeyAttemptId === attempt.attemptId && target.bot.journeyProvoked === true,
    crossfireHuntersAlive: journeyCrossfireMission(attempt.missionId) || attempt.missionId === journeyDallas17.id || attempt.missionId === journeyDallas18.id
      ? [attempt.targetId, attempt.secondaryTargetId, ...(attempt.missionId === journeyDallas17.id || attempt.missionId === journeyDallas18.id ? [attempt.rearGuardThirdId] : []), ...(attempt.missionId === journeyDallas18.id ? [attempt.rearGuardFourthId] : [])].filter(id => id && players.get(id)?.lifeState === 'alive').length : undefined,
    fighterEscortsAlive: attempt.missionId === journeyDallas08.id || attempt.missionId === journeyDallas09.id || attempt.missionId === journeyDallas10.id || attempt.missionId === journeyDallas12.id
      ? [attempt.targetId, attempt.secondaryTargetId,
        attempt.rearGuardThirdId,attempt.rearGuardFourthId]
        .filter(id => id && players.get(id)?.lifeState === 'alive').length : undefined,
    reinforcementWarningUntil: attempt.missionId === journeyDallas09.id && !reinforcementWaves.get(attempt.attemptId)?.spawned
      ? reinforcementWaves.get(attempt.attemptId)?.arriveAt : undefined,
  }, serverNow: Date.now() });
  if((attempt.missionId===journeyDallas07.id || attempt.missionId===journeyDallas08.id || attempt.missionId===journeyDallas09.id || attempt.missionId===journeyDallas10.id || attempt.missionId===journeyDallas11.id || attempt.missionId===journeyDallas12.id) && (attempt.status==='APPROACH'||attempt.status==='RACING')){
    const e=transportEncounters.get(attempt.attemptId),now=attempt.pausedAt ?? Date.now();
    sendToPlayer(playerId,{type:'transportState',attemptId:attempt.attemptId,fortress:attempt.missionId===journeyDallas11.id || attempt.missionId===journeyDallas12.id ? {leftHealth:attempt.fortressLeftHealth??0,rightHealth:attempt.fortressRightHealth??0,coreHealth:attempt.monsterHealth??0,phase:attempt.finalPhase}:undefined,pose:transportPose(attempt.startedAt===null?0:now-(e?.startedAt ?? attempt.startedAt),transportFlightAltitude,
      transportTuning.journeyRouteMs,attempt.missionId),gunYaw:e?.gunYaw??0,gunPitch:e?.gunPitch??0,warningUntil:e?.warningUntil??0,crossfireGuns:e?.crossfire?.guns,activeGun:e?.crossfire?.activeGun,hitSequence:e?.hitSequence??0,hitPosition:e?.hitPosition,hitShotId:e?.hitShotId,health:attempt.monsterHealth??2000,shots:e?.shots??[],serverNow:now});
  }
}
function removeJourneyHunter(attempt: JourneyAttempt): void {
  const competition = captureCompetitions.get(attempt.attemptId);
  if (competition) { for (const enemy of competition.opponents) if (players.has(enemy.id)) removeBot(enemy.id); captureCompetitions.delete(attempt.attemptId); }
  journeyStore.discardContinuation(attempt.pilotId, attempt.attemptId);
  const continuation = journeyContinuations.get(attempt.attemptId);
  if (continuation) {
    journeyContinuations.delete(attempt.attemptId); pausedJourneyAttempts.delete(attempt.attemptId);
    pausedJourneyPlayers.delete(continuation.playerId);
  }
  for (const [playerId, player] of players) {
    if (playerJourneyAttempts.get(playerId) !== attempt.attemptId) continue;
    player.assistedAim = undefined;
    player.aimSamples = undefined;
    setServerLock(playerId, player);
    removePlayerProjectiles(playerId);
  }
  if(attempt.missionId===journeyDallas07.id || attempt.missionId===journeyDallas08.id || attempt.missionId===journeyDallas09.id || attempt.missionId===journeyDallas10.id || attempt.missionId===journeyDallas11.id || attempt.missionId===journeyDallas12.id){
    const e=transportEncounters.get(attempt.attemptId);if(e)removePlayerProjectiles(e.playerId);
    transportEncounters.delete(attempt.attemptId);transportReady.delete(attempt.attemptId);
    rearGuardFire.delete(attempt.attemptId);
    const wave = reinforcementWaves.get(attempt.attemptId);
    reinforcementWaves.delete(attempt.attemptId);
    for (const id of wave?.ids ?? []) if (id) removeBot(id);
  }
  if((attempt.missionId===journeyDallas19.id||attempt.missionId===journeyDallas25.id||attempt.missionId===journeyDallas21.id||attempt.missionId===journeyDallas22.id||attempt.missionId===journeyDallas23.id)||attempt.missionId===journeyDallas20.id){const e=monsterEncounters.get(attempt.attemptId);if(e)disposeM19(e);monsterEncounters.delete(attempt.attemptId);}
  for (const id of [attempt.targetId, attempt.secondaryTargetId, attempt.rearGuardThirdId, attempt.rearGuardFourthId]) {
    const target = id ? players.get(id) : undefined;
    if (target?.bot?.journeyAttemptId === attempt.attemptId) removeBot(id!);
  }
  crossfireFireCoordinators.delete(attempt.attemptId);
  crossfireDefeatedHunters.delete(attempt.attemptId);
  for (const id of [attempt.targetId, attempt.secondaryTargetId]) if (id) crossfireHunterMotion.delete(id);
  if (attempt.targetId && (attempt.missionId===journeyDallas19.id||attempt.missionId===journeyDallas25.id||attempt.missionId===journeyDallas21.id||attempt.missionId===journeyDallas22.id||attempt.missionId===journeyDallas23.id)) { breakoutDefeatedHunters.delete(attempt.targetId); breakoutHunterMotion.delete(attempt.targetId); }

}
/** Hostility starts only after accepted runway takeoff and safe airborne departure. */
function skyHunterDepartureReady(playerId: string, pilot: PlayerState, missionId: string): boolean {
  const mission = missionId === journeyDallasTwinHunters01.id ? journeyDallasTwinHunters01
    : missionId === journeyDallas13.id ? journeyDallas13 : missionId === journeyDallas14.id ? journeyDallas14
    : missionId === journeyDallas16.id ? journeyDallas16
    : missionId === journeyDallas17.id ? journeyDallas17 : missionId === journeyDallas18.id ? journeyDallas18 : undefined;
  if (!mission) return true;
  const tookOff = mission.startAirportId === 'dfw' ? playerJourneyDfwTakeoff.has(playerId) : mission.startAirportId === 'love' ? playerJourneyLoveTakeoff.has(playerId) : playerJourneyAddisonTakeoff.has(playerId);
  const airport = cityAirports.dallas.find(candidate => candidate.id === mission.startAirportId)!;
  return tookOff && !playerJourneyRunwayPrep.has(playerId) &&
    pilot.position.y - botTerrainHeight('dallas', pilot.position.x, pilot.position.z) >= 120 &&
    Math.hypot(pilot.position.x - airport.x, pilot.position.z - airport.z) >= 1200;
}

function ensureFirstContact(playerId: string, pilot: PlayerState, active: JourneyAttempt, now: number): void {
  if ((active.missionId !== journeyDallas13.id && active.missionId !== journeyDallas14.id && active.missionId !== journeyDallas17.id && active.missionId !== journeyDallas18.id) || pilot.lifeState !== 'alive' ||
    (active.status !== 'APPROACH' && active.status !== 'RACING')) return;
  const squad = active.missionId === journeyDallas17.id || active.missionId === journeyDallas18.id;
  for (const ordinal of (active.missionId === journeyDallas18.id ? [1, 2, 3, 4] : squad ? [1, 2, 3] : [1]) as (1 | 2 | 3 | 4)[]) {
    const targetId = ordinal === 1 ? active.targetId : ordinal === 2 ? active.secondaryTargetId : ordinal === 3 ? active.rearGuardThirdId : active.rearGuardFourthId;
    if (active.missionId === journeyDallasTerritoryDefense01.id && active.crossfireKills & 1) {
      if (active.status !== 'RACING' || active.pausedAt !== null || active.deadlineAt === null || now >= active.deadlineAt || !targetId) return;
      const created = createBot('dallas', undefined, {attemptId:active.attemptId,targetPlayerId:playerId,target:pilot,
        firstContact:true,territoryDefense:true,territoryDefenseRespawn:true});
      const restored = journeyStore.respawnTerritoryDefenseInvader(pilot.pilotId,active.attemptId,targetId,created,now);
      if (!restored) { removeBot(created); return; }
      removeBot(targetId);
      active = restored; sendJourneyState(playerId,restored);
      continue;
    }
    if (squad && active.crossfireKills & (1 << (ordinal - 1))) continue;
    if (!targetId) {
      if (active.status !== 'APPROACH') { failPlayerJourney(playerId, 'INTERRUPTED', now); return; }
      const created = createBot('dallas', undefined,
        { attemptId: active.attemptId, targetPlayerId: playerId, target: pilot, firstContact: true, territoryDefense:active.missionId===journeyDallasTerritoryDefense01.id, ironHunter: active.missionId === journeyDallas17.id,
          contactOrdinal: squad ? ordinal : undefined, finalShowdown: active.missionId === journeyDallas18.id, surpriseAttack: active.missionId === journeyDallas14.id });
      const assigned = journeyStore.assignFirstContact(pilot.pilotId, active.attemptId, created, ordinal);
      if (!assigned) { removeBot(created); return; }
      active = assigned;
      sendJourneyState(playerId, assigned);
      continue;
    }
    const enemy = players.get(targetId);
    if (!enemy?.bot?.journeyFirstContact || enemy.bot.journeyAttemptId !== active.attemptId ||
      enemy.bot.journeyTargetPlayerId !== playerId || enemy.lifeState !== 'alive' || enemy.health <= 0) {
      failPlayerJourney(playerId, 'INTERRUPTED', now);
      return;
    }
    if (active.status === 'RACING' && !enemy.bot.journeyProvoked &&
      (enemy.bot.journeyTerritoryDefense || Math.hypot(pilot.position.x - enemy.position.x, pilot.position.z - enemy.position.z) <= (enemy.bot.journeyFinalShowdown ? journeyDallas18 : enemy.bot.journeyIronHunter ? journeyDallas17 : enemy.bot.journeySurpriseAttack ? journeyDallas14 : journeyDallas13).aggressionDistance))
      provokeJourneyHunter(playerId, pilot, targetId, now);
  }
}

const legendaryAceMotion = new Map<string, { x: number; z: number; movedAt: number }>();
function ensureJourneyLegendary(playerId: string, pilot: PlayerState, active: JourneyAttempt, now: number): void {
  if (active.missionId !== journeyDallas24.id || active.status !== 'RACING' ||
    active.legendaryPhase !== 'ACE' || pilot.lifeState !== 'alive') return;
  if (active.targetId) {
    const ace = players.get(active.targetId);
    if (!ace?.bot?.journeyLegendary || ace.bot.journeyAttemptId !== active.attemptId ||
      ace.bot.journeyTargetPlayerId !== playerId || ace.lifeState !== 'alive' || ace.health <= 0) {
      failPlayerJourney(playerId, 'ACE_INTERRUPTED', now);
      return;
    }
    const motion = legendaryAceMotion.get(active.targetId);
    if (!motion) { failPlayerJourney(playerId, 'ACE_INTERRUPTED', now); return; }
    if (Math.hypot(ace.position.x - motion.x, ace.position.z - motion.z) >= 40) {
      motion.x = ace.position.x; motion.z = ace.position.z; motion.movedAt = now;
    } else if (now - motion.movedAt > 8_000) failPlayerJourney(playerId, 'ACE_INTERRUPTED', now);
    return;
  }
  const id = createBot('dallas', undefined,
    { attemptId: active.attemptId, targetPlayerId: playerId, target: pilot, ace: true, legendary: true });
  const assigned = journeyStore.assignLegendaryAce(pilot.pilotId, active.attemptId, id);
  if (!assigned) { removeBot(id); return; }
  legendaryAceMotion.set(id, { x: players.get(id)!.position.x, z: players.get(id)!.position.z, movedAt: now });
  players.get(id)!.bot!.nextFireAt = now + 3_000;
  provokeJourneyHunter(playerId, pilot, id, now);
  sendJourneyState(playerId, assigned);
}
function checkpointSurvival(playerId:string,attempt:JourneyAttempt,now:number):JourneyAttempt|undefined {
  const pilot=players.get(playerId),state=attempt.mostWanted;if(!pilot||!state)return undefined;
  state.pilot={position:{...pilot.lastAcceptedPosition},rotation:{...pilot.rotation},velocity:{...pilot.velocity},health:pilot.health,boostReserve:pilot.boostReserve,acceptedAt:pilot.lastAcceptedTransformAt};state.updatedAt=now;
  for(const hunter of state.hunters){const live=hunter.id?players.get(hunter.id):undefined;
    if(live?.bot?.journeyAttemptId!==attempt.attemptId)continue;
    hunter.position={...live.position};hunter.rotation={...live.rotation};hunter.velocity={...live.velocity};hunter.speed=live.bot.speed;hunter.health=live.health;
  }
  return journeyStore.saveSurvival(pilot.pilotId,attempt.attemptId,state);
}

function ensureMostWantedSurvival(playerId:string,pilot:PlayerState,attempt:JourneyAttempt,now:number):void {
  if(!['APPROACH','RACING'].includes(attempt.status)||attempt.pausedAt!==null||pilot.lifeState!=='alive')return;
  const mission=journeyDallasMostWantedSurvival01;
  let state=attempt.mostWanted,changed=false;
  if(!state){
    state={goAt:null,outsideSince:null,updatedAt:now,incomingUntil:0,lastShooter:null,shooterUntil:0,
      pilot:{position:{...pilot.lastAcceptedPosition},rotation:{...pilot.rotation},velocity:{...pilot.velocity},health:pilot.health,boostReserve:pilot.boostReserve,acceptedAt:pilot.lastAcceptedTransformAt},
      hunters:mission.enemies.map((definition,index)=>{
        const position={x:definition.x,y:Math.max(pilot.position.y+definition.altitude,botSafeFloor('dallas',definition.x,definition.z,journeyAceClearance)+50),z:definition.z};
        const rotation={x:0,y:Math.atan2(position.x-pilot.position.x,position.z-pilot.position.z),z:0};
        const speed=Math.min(650,aircraftFlightEnvelope[definition.aircraft].maxSpeed*botCruiseFactor('hunter'));
        return {id:null,generation:0,health:definition.health,nextSpawnAt:null,fireAt:0,position,rotation,velocity:{x:-Math.sin(rotation.y)*speed,y:0,z:-Math.cos(rotation.y)*speed},speed};
      }) as SurvivalState['hunters']};attempt={...attempt,mostWanted:state};changed=true;
  }
  if(attempt.status==='RACING'){
    if(state.goAt===null){state.goAt=attempt.startedAt!;for(const [slot,hunter]of state.hunters.entries())hunter.fireAt=state.goAt+mission.enemies[slot]!.fireDelayMs;changed=true;}
    state.pilot={position:{...pilot.lastAcceptedPosition},rotation:{...pilot.rotation},velocity:{...pilot.velocity},health:pilot.health,boostReserve:pilot.boostReserve,acceptedAt:pilot.lastAcceptedTransformAt};
    const outside=state.outsideSince;
    const fresh=hasOpenPlayerSocket(playerId)&&pilot.hasRespawnTransform&&now-pilot.lastAcceptedTransformAt<=1500;
    const outcome=survivalOutcome(state,attempt.deadlineAt!,now,fresh);changed ||= outside!==state.outsideSince;
    if(outcome){
      const saved=checkpointSurvival(playerId,attempt,now);
      if(outcome==='LEFT_COMBAT_AREA')failPlayerJourney(playerId,'LEFT_COMBAT_AREA',now);
      else if(saved){const done=journeyStore.completeSurvival(pilot.pilotId,attempt.attemptId,now);if(done){removePlayerProjectiles(playerId);setServerLock(playerId,pilot);removeJourneyHunter(done);sendJourneyState(playerId,done);}}
      return;
    }
  }
  for(const slot of [0,1] as const){
    const hunter=state.hunters[slot];let enemy=hunter.id?players.get(hunter.id):undefined;
    if(hunter.nextSpawnAt!==null){
      if(attempt.status!=='RACING'||now<hunter.nextSpawnAt)continue;
      const others=state.hunters.filter((h,index)=>index!==slot&&h.health>0&&h.nextSpawnAt===null).map(h=>h.id?players.get(h.id)?.position??h.position:h.position);
      const pose=survivalReplacement(slot,state.pilot,others,(x,z)=>safeBotWaypoint('dallas',pilot.position,{x,y:Math.max(pilot.position.y,botSafeFloor('dallas',x,z,journeyAceClearance)+50),z},journeyAceClearance).y);
      if(!pose)continue;
      hunter.generation++;hunter.id=null;hunter.position=pose.position;hunter.rotation=pose.rotation;hunter.health=mission.enemies[slot].health;hunter.nextSpawnAt=null;hunter.fireAt=now+3000;
      hunter.velocity={x:-Math.sin(hunter.rotation.y)*hunter.speed,y:0,z:-Math.cos(hunter.rotation.y)*hunter.speed};state.incomingUntil=now+1500;changed=true;enemy=undefined;
    }
    if(hunter.health<=0)continue;
    if(!enemy){
      hunter.id=`bot:journey:${attempt.attemptId}:survival:${slot}:${hunter.generation}`;
      const id=createBot('dallas',undefined,{attemptId:attempt.attemptId,targetPlayerId:playerId,target:pilot,crossfireOrdinal:slot===0?1:2,crossfireMissionId:mission.id,survivalSlot:slot,survivalHunter:hunter});
      enemy=players.get(id)!;changed=true;
    }
    if(enemy.bot?.journeyAttemptId!==attempt.attemptId||enemy.bot.journeySurvivalSlot!==slot)continue;
    enemy.bot.journeyTargetPlayerId=playerId;
    if(attempt.status==='RACING'){
      enemy.bot.journeyProvoked=true;enemy.bot.combatTargetId=playerId;
      enemy.bot.nextFireAt=Math.max(enemy.bot.nextFireAt,hunter.fireAt);enemy.bot.attackFireAfter=Math.max(enemy.bot.attackFireAfter,hunter.fireAt);
    }
  }
  if(!crossfireFireCoordinators.has(attempt.attemptId))crossfireFireCoordinators.set(attempt.attemptId,new CrossfireFireCoordinator());
  if(attempt.status==='RACING'){
    const coordinator=crossfireFireCoordinators.get(attempt.attemptId)!,previous=coordinator.activeShooterId;
    if(previous&&now>=state.shooterUntil){state.lastShooter=previous;coordinator.revoke(previous,now);}
    const candidates=[];
    for(const hunter of state.hunters){const enemy=hunter.id?players.get(hunter.id):undefined;
      if(!enemy||hunter.health<=0||hunter.nextSpawnAt!==null||botFireSolution(enemy,pilot,false).reason)continue;
      candidates.push({id:hunter.id!,score:hunter.id===state.lastShooter?1:3});
    }
    coordinator.select(candidates,now);
    if(coordinator.activeShooterId&&coordinator.activeShooterId!==previous)state.shooterUntil=now+2000;
  }
  if(changed||now-state.updatedAt>=1000){const saved=checkpointSurvival(playerId,attempt,now);if(saved)sendJourneyState(playerId,saved);}
}

function ensureJourneyCrossfire(playerId:string,pilot:PlayerState,active:JourneyAttempt,now:number):void {
  const mission=journeyCrossfireMission(active.missionId);
  if(!mission||mission.id===journeyDallasMostWantedSurvival01.id||!['APPROACH','RACING'].includes(active.status)||pilot.lifeState!=='alive')return;
  if(active.status==='RACING'&&active.deadlineAt!==null&&now>=active.deadlineAt){failPlayerJourney(playerId,'TIME_UP',now);return;}
  for(const ordinal of [1,2] as const){
    const id=ordinal===1?active.targetId:active.secondaryTargetId;
    if(id){
      if(active.crossfireKills&(ordinal===1?1:2))continue;
      const enemy=players.get(id);
      if(!enemy?.bot?.journeyCrossfire||enemy.bot.journeyAttemptId!==active.attemptId||enemy.bot.journeyTargetPlayerId!==playerId||enemy.lifeState!=='alive'){
        failPlayerJourney(playerId,'CROSSFIRE_INTERRUPTED',now);return;
      }
      if(active.status==='RACING'&&!enemy.bot.journeyProvoked&&(mission.id===journeyDallasTwinHunters01.id||Math.hypot(pilot.position.x-enemy.position.x,pilot.position.z-enemy.position.z)<=mission.aggressionDistance))
        provokeJourneyHunter(playerId,pilot,id,now);
      continue;
    }
    if(active.status!=='APPROACH'){failPlayerJourney(playerId,'CROSSFIRE_INTERRUPTED',now);return;}
    const created=createBot('dallas',undefined,{attemptId:active.attemptId,targetPlayerId:playerId,target:pilot,crossfireOrdinal:ordinal,crossfireMissionId:mission.id});
    const assigned=journeyStore.assignCrossfireHunter(pilot.pilotId,active.attemptId,created,ordinal);
    if(!assigned){removeBot(created);continue;}sendJourneyState(playerId,assigned);
  }
  if(!crossfireFireCoordinators.has(active.attemptId))crossfireFireCoordinators.set(active.attemptId,new CrossfireFireCoordinator());
  if(active.status==='RACING'){
    const candidates=[];
    for(const id of [active.targetId,active.secondaryTargetId]){
      const enemy=id?players.get(id):undefined;
      if(!enemy?.bot?.journeyProvoked||enemy.lifeState!=='alive'||now < (enemy.bot.journeyFirstFireAt ?? 0))continue;
      const solution=botFireSolution(enemy,pilot,false);
      const dx=pilot.position.x-enemy.position.x,dy=pilot.position.y-enemy.position.y,dz=pilot.position.z-enemy.position.z;
      const distance=Math.max(1,Math.hypot(dx,dy,dz)),forward=hunterForward(enemy);
      const alignment=(dx*forward.x+dy*forward.y+dz*forward.z)/distance;
      candidates.push({id:id!,score:(solution.reason?0:2)+alignment+Math.max(0,1-distance/COMBAT_RANGE)});
    }
    crossfireFireCoordinators.get(active.attemptId)!.select(candidates,now);
  }
}
function activateRearGuardEscorts(playerId: string, attempt: JourneyAttempt, now: number): void {
  const fire = rearGuardFire.get(attempt.attemptId);
  if (!fire) return;
  rearGuardTakeoff(fire, now);
  for (const id of [attempt.targetId, attempt.secondaryTargetId, attempt.rearGuardThirdId, attempt.rearGuardFourthId]) {
    const escort = id ? players.get(id) : undefined;
    const bot = escort?.bot;
    if (escort?.lifeState === 'alive' && bot?.journeyRearGuardEscort &&
        bot.journeyAttemptId === attempt.attemptId && bot.journeyTargetPlayerId === playerId) bot.journeyProvoked = true;
  }
}

function spawnRearGuardEscorts(playerId: string, pilot: PlayerState, attempt: JourneyAttempt, now: number): void {
  if ((attempt.missionId !== journeyDallas08.id && attempt.missionId !== journeyDallas09.id && attempt.missionId !== journeyDallas10.id && attempt.missionId !== journeyDallas12.id) || attempt.status !== 'RACING' || attempt.targetId || attempt.secondaryTargetId) return;
  const mission = attempt.missionId === journeyDallas12.id ? journeyDallas12 : attempt.missionId === journeyDallas10.id ? journeyDallas10 : attempt.missionId === journeyDallas09.id ? journeyDallas09 : journeyDallas08;
  rearGuardFire.set(attempt.attemptId, createRearGuardFireState(mission));
  for (const ordinal of (mission.id===journeyDallas10.id?[1,2,3,4] as const:mission.id===journeyDallas09.id?[1,2,3] as const:[1,2] as const)) {
    const escortId = createBot('dallas', undefined,
      { attemptId: attempt.attemptId, targetPlayerId: playerId, target: pilot, rearGuardOrdinal: ordinal,
        escortMissionId: mission.id, escortPose: transportPose(0, transportFlightAltitude, transportTuning.journeyRouteMs, mission.id) });
    const assigned = journeyStore.assignRearGuardEscort(pilot.pilotId, attempt.attemptId, escortId, ordinal);
    if (!assigned) { removeBot(escortId); break; }
    attempt = assigned;
    if(mission.id===journeyDallas09.id&&ordinal>=3){
      const wave=reinforcementWaves.get(attempt.attemptId)??{arriveAt:now,spawned:true,ids:[null,null] as [string|null,string|null]};
      wave.ids[ordinal-3]=escortId;reinforcementWaves.set(attempt.attemptId,wave);
    }
  }
  if (playerJourneyDfwTakeoff.has(playerId)) activateRearGuardEscorts(playerId, attempt, now);
  sendJourneyState(playerId, attempt);
}

function beginReinforcementWave(attempt: JourneyAttempt, now: number): void {
  if (attempt.missionId !== journeyDallas09.id || attempt.monsterHealth === null ||
    !shouldBeginReinforcements(attempt.monsterHealth, attempt.status, reinforcementWaves.has(attempt.attemptId))) return;
  reinforcementWaves.set(attempt.attemptId, {
    arriveAt: now + journeyDallas09.reinforcementWarningMs, spawned: false, ids: [null, null],
  });
}

function updateReinforcementWaves(now: number): void {
  for (const [attemptId, wave] of reinforcementWaves) {
    if (wave.spawned || now < wave.arriveAt || pausedJourneyAttempts.has(attemptId)) continue;
    const encounter = transportEncounters.get(attemptId);
    const pilot = encounter && players.get(encounter.playerId);
    const attempt = pilot && journeyStore.activeSnapshot(pilot.pilotId, attemptId);
    if (!pilot || attempt?.missionId !== journeyDallas09.id || attempt.status !== 'RACING') {
      reinforcementWaves.delete(attemptId);
      continue;
    }
    wave.spawned = true;
    const pose = transportPose(now - encounter!.startedAt, encounter!.altitude, encounter!.durationMs, encounter!.missionId);
    for (const ordinal of [3, 4] as const) {
      const id = createBot('dallas', undefined, { attemptId, targetPlayerId: encounter!.playerId,
        target: pilot, rearGuardOrdinal: ordinal, escortMissionId: journeyDallas09.id, escortPose: pose });
      wave.ids[ordinal - 3] = id;
      const escort = players.get(id);
      if (escort?.bot) {
        escort.bot.journeyProvoked = true;
        // Let the incoming formation cross the player's view before combat AI turns it away.
        escort.bot.escortReturnUntil = now + journeyDallas09.reinforcementFireDelayMs;
      }
    }
    const fire = rearGuardFire.get(attemptId);
    if (fire) rearGuardReinforcementsJoined(fire, now);
    sendJourneyState(encounter!.playerId, attempt);
  }
}

function ensureJourneyLeader(playerId: string, pilot: PlayerState, active: JourneyAttempt, now: number): void {
  if (active.missionId !== journeyDallas08.id || !['APPROACH', 'RACING'].includes(active.status) ||
    pilot.lifeState !== 'alive') return;
  const current = active.targetId ? players.get(active.targetId) : undefined;
  if (current?.bot?.journeyLeader && current.bot.journeyAttemptId === active.attemptId &&
    current.bot.journeyTargetPlayerId === playerId && current.lifeState === 'alive') return;
  if (active.targetId) removeJourneyHunter(active);
  const targetId = createBot('dallas', undefined, { attemptId: active.attemptId, targetPlayerId: playerId, target: pilot, leader: true });
  const assigned = journeyStore.assignLeader(pilot.pilotId, active.attemptId, targetId, active.targetId, now);
  if (!assigned || assigned.targetId !== targetId) { removeBot(targetId); return; }
  journeyFormationStates.set(playerId, 'AIRBORNE_REQUIRED');
  sendJourneyState(playerId, assigned);
}
function updateJourneyFormation(now: number): void {
  for (const [playerId, attemptId] of playerJourneyAttempts) {
    if (pausedJourneyAttempts.has(attemptId)) continue;
    const pilot = players.get(playerId);
    const active = pilot && journeyStore.activeSnapshot(pilot.pilotId, attemptId);
    if (!pilot || active?.missionId !== journeyDallas08.id || active.status !== 'RACING' || !active.targetId) continue;
    const leader = players.get(active.targetId);
    const fresh = pilot.lifeState === 'alive' && leader?.lifeState === 'alive' && leader.bot?.journeyLeader === true &&
      leader.bot.journeyAttemptId === attemptId && leader.bot.journeyTargetPlayerId === playerId &&
      pilot.cityId === 'dallas' && leader.cityId === 'dallas' &&
      now - pilot.lastAcceptedTransformAt < 450 && now - leader.lastStateAt < 450 &&
      playerJourneyLoveTakeoff.has(playerId) && !playerJourneyRunwayPrep.has(playerId);
    const status: FormationStatus = fresh ? journeyFormationStatus({
      position: pilot.position, heading: pilot.rotation.y,
      speed: Math.hypot(pilot.velocity.x, pilot.velocity.z),
      airborne: landingFlightState.get(playerId)?.airborne === true &&
        pilot.position.y - botTerrainHeight('dallas', pilot.position.x, pilot.position.z) > 8,
    }, {
      position: leader!.position, heading: leader!.rotation.y,
      speed: Math.hypot(leader!.velocity.x, leader!.velocity.z),
      airborne: leader!.position.y - botTerrainHeight('dallas', leader!.position.x, leader!.position.z) > 25,
    }) : 'AIRBORNE_REQUIRED';
    const next = journeyStore.updateFormationHold(pilot.pilotId, attemptId, active.targetId, status === 'VALID', now);
    if (!next) continue;
    const previousStatus = journeyFormationStates.get(playerId);
    journeyFormationStates.set(playerId, status);
    if (next.status !== active.status || Math.floor(next.holdMs / 1_000) !== Math.floor(active.holdMs / 1_000) ||
      previousStatus !== status) {
      sendJourneyState(playerId, next);
      if (next.status === 'COMPLETED') {
        sendProfile(playerId, profileStore.getOrCreate(pilot.pilotId, pilot.displayName), undefined, undefined, journeyDallas08.name);
        removeJourneyHunter(next);
      }
    }
  }
}
type JourneyRecovery = {
  needsRunwayDeparture?: boolean;
  boostCharge: number;
  position: Vector3; heading: number;
  bots: { id: string; position: Vector3; rotation: Vector3; velocity: Vector3; health: number;
    aircraftType: AircraftType; displayName: string; bot: Omit<BotRuntime, 'opponent'>;
    opponent?: Pick<OpponentRuntime, 'definition' | 'detectedAt' | 'detectedTarget' | 'dodgeAt' | 'dodgeUntil' | 'tactics'> }[];
  transport?: Omit<TransportEncounter, 'shots'>;
  monster?: { state: ReturnType<M19Encounter['engine']['checkpoint']>; destroyedSites: number[]; debris: string[] };
  escortFire?: RearGuardFireState;
  wave?: { arriveAt: number; spawned: boolean; ids: [string | null, string | null] };
};

function captureJourneyRecovery(playerId: string, attempt: JourneyAttempt, now: number): JourneyRecovery | undefined {
  const player = players.get(playerId);
  if (!player || !journeyMissionOrder.includes(attempt.missionId)) return undefined;
  const bots: JourneyRecovery['bots'] = [];
  for (const [id, enemy] of players) {
    if (enemy.bot?.journeyAttemptId !== attempt.attemptId || enemy.lifeState !== 'alive' || enemy.health <= 0) continue;
    const { opponent, ...bot } = enemy.bot;
    bots.push({ id, position: { ...enemy.position }, rotation: { ...enemy.rotation },
      velocity: { ...enemy.velocity }, health: enemy.health, aircraftType: enemy.aircraftType, displayName: enemy.displayName,
      bot, opponent: opponent && { definition: opponent.definition, detectedAt: opponent.detectedAt, detectedTarget: opponent.detectedTarget,
        dodgeAt: Number.isFinite(opponent.dodgeAt) ? opponent.dodgeAt : 0, dodgeUntil: opponent.dodgeUntil, tactics: opponent.tactics } });
  }
  const fighterIds: readonly string[] = [journeyDallas13.id,journeyDallas14.id,journeyDallasTwinHunters01.id,journeyDallas16.id,journeyDallas17.id,journeyDallas18.id];
  const transportIds: readonly string[] = [journeyDallas07.id,journeyDallas08.id,journeyDallas09.id,journeyDallas10.id,journeyDallas11.id,journeyDallas12.id];
  const fighterIndex = fighterIds.indexOf(attempt.missionId);
  const transportIndex = transportIds.indexOf(attempt.missionId);
  const count = fighterIndex >= 0 ? [1,1,2,2,3,4][fighterIndex]! : transportIndex >= 0 ? [0,2,3,4,0,2][transportIndex]! : 0;
  const defeated = fighterIndex >= 0 ? attempt.crossfireKills ?? 0 : attempt.rearGuardKills ?? 0;
  const remaining = Array.from({length:count},(_,i)=>i).filter(i=>(defeated & (1<<i))===0).length;
  if ((fighterIndex >= 0 || transportIndex >= 0) && bots.length !== remaining) return undefined;
  const transport = transportEncounters.get(attempt.attemptId);
  const monster = monsterEncounters.get(attempt.attemptId);
  if (transportIndex >= 0 && !transport || isMonsterJourneyMission(attempt.missionId) && !monster) return undefined;
  let position = { ...player.lastAcceptedPosition }, heading = player.rotation.y;
  const mission = [journeyDallas01,journeyDallas02,journeyDallas03,journeyDallas04,journeyDallas05,journeyDallas06].find(mission => mission.id === attempt.missionId);
  if (mission) {
    const gate = mission.gates[attempt.gateIndex];
    if (!gate) return undefined;
    const prior = mission.gates[attempt.gateIndex-1] ?? mission.airborneSpawn;
    heading = Math.atan2(prior.x-gate.x, prior.z-gate.z);
    position = {x: gate.x + Math.sin(heading) * 1800, y: botTerrainHeight('dallas',gate.x,gate.z)+gate.altitude, z: gate.z + Math.cos(heading) * 1800};
  } else {
    const objective = monster ? monster.engine.checkpoint().position : bots[0]?.position ??
      (transport && transportPose(now - transport.startedAt, transport.altitude, transport.durationMs, attempt.missionId));
    if (objective) {
      heading = Math.atan2(player.position.x - objective.x, player.position.z - objective.z);
      position = {x: objective.x + Math.sin(heading)*2500, y: objective.y + (monster ? 400 : 150), z: objective.z + Math.cos(heading)*2500};
    }
  }
  if(attempt.missionId===journeyDallasMostWantedSurvival01.id){const b=journeyDallasMostWantedSurvival01.bounds;position.x=Math.max(b.minX+1500,Math.min(b.maxX-1500,position.x));position.z=Math.max(b.minZ+1500,Math.min(b.maxZ-1500,position.z));}
  position.y = Math.max(position.y, botTerrainHeight('dallas', position.x, position.z) + 300);
  queryBuildings(transportBuildings,position.x-100,position.x+100,position.z-100,position.z+100,b=>{
    if(position.x>=b.minX-100&&position.x<=b.maxX+100&&position.z>=b.minZ-100&&position.z<=b.maxZ+100)position.y=Math.max(position.y,b.top+300);
    return false;
  });
  const { shots: _shots, ...transportState } = transport ?? {} as TransportEncounter;
  return { position, heading, bots, boostCharge: player.boostReserve?.charge ?? 100, transport: transport && transportState,
    needsRunwayDeparture: attempt.missionId === journeyDallasTwinHunters01.id && !playerJourneyLoveTakeoff.has(playerId),
    monster: monster && {state: monster.engine.checkpoint(), destroyedSites:[...monster.destroyedSites], debris:[...monster.debris]},
    escortFire: rearGuardFire.get(attempt.attemptId), wave: reinforcementWaves.get(attempt.attemptId) };
}

function restoreJourneyRecovery(playerId: string, attempt: JourneyAttempt, recovery: JourneyRecovery): void {
  const pilot = players.get(playerId)!;
  const captureMission = journeyCompetitiveCaptureMission(attempt.missionId);
  const staleCaptureRoster = captureMission && attempt.captureFlight?.competition?.opponents.length !== captureMission.opponentCount;
  for (const saved of staleCaptureRoster ? [] : recovery.bots) {
    if (players.has(saved.id)) continue;
    const bot = structuredClone(saved.bot);
    bot.journeyTargetPlayerId = playerId; bot.combatTargetId = undefined;
    const opponent = saved.opponent && createOpponent({...saved.opponent.definition, ownerId: playerId});
    if (saved.opponent?.tactics) saved.opponent.tactics.targetId=playerId;
    if (opponent && saved.opponent) Object.assign(opponent, {detectedAt:saved.opponent.detectedAt,
      detectedTarget:undefined, dodgeAt:saved.opponent.dodgeAt ?? 0,dodgeUntil:saved.opponent.dodgeUntil,tactics:saved.opponent.tactics});
    players.set(saved.id, { ...pilot, publicAlias: undefined, pilotId: saved.id, accountId: undefined, sessionTokenHash: undefined,
      isBot:true, profile:undefined as unknown as PlayerProfile, position:{...saved.position}, rotation:{...saved.rotation}, velocity:{...saved.velocity},
      health:saved.health, lifeState:'alive', aircraftType:saved.aircraftType, displayName:saved.displayName,
      bot:{...bot,opponent}, lastStateAt:0, lastAcceptedPosition:{...saved.position}, lastAcceptedTransformAt:0,
      assistedAim:undefined, aimSamples:undefined, lockedTargetId:undefined, territoryIds:new Set() });
  }
  if (recovery.transport && !transportEncounters.has(attempt.attemptId))
    transportEncounters.set(attempt.attemptId, {...structuredClone(recovery.transport), playerId, shots:[]});
  if (recovery.escortFire) rearGuardFire.set(attempt.attemptId, structuredClone(recovery.escortFire));
  if (recovery.wave) reinforcementWaves.set(attempt.attemptId, structuredClone(recovery.wave));
  if (recovery.monster && !monsterEncounters.has(attempt.attemptId)) {
    const create = attempt.missionId===journeyDallas23.id ? createPursuitWarlordEncounter : attempt.missionId===journeyDallas22.id ? createShowdownWarlordEncounter :
      attempt.missionId===journeyDallas21.id ? createHuntingWarlordEncounter : attempt.missionId===journeyDallas25.id ? createStationaryWarlordEncounter :
      attempt.missionId===journeyDallas20.id ? createStrikingWarlordEncounter : createFinalWarlordEncounter;
    const e = create(attempt.attemptId,playerId,attempt.startedAt!,dallasTerrain.elevationAt,monsterDistrictBuildings,attempt.monsterHealth!);
    // Recovery discards in-flight shots, preserves the next attack serial,
    // and must reject any receipt already emitted before the checkpoint.
    const state = recovery.monster.state;
    e.damageEventSequence = state.eventSerial;
    e.engine.restoreCheckpoint(attempt.missionId === journeyDallas19.id && state.health > journeyDallas19.bossHealth
      ? { ...state, health: journeyDallas19.bossHealth } : state);
    e.frame=e.engine.snapshot(); e.destroyedSites=new Set(recovery.monster.destroyedSites); e.debris=new Set(recovery.monster.debris);
    e.lastTickAt=attempt.finishedAt!; monsterEncounters.set(attempt.attemptId,e);
  }
}

function coinHuntRecoveryPose(attempt: JourneyAttempt) {
  const index=Math.max(0,Math.min(dallasCoinTrail.length-2,attempt.coinHunt?.lastIndex??0));
  const point=dallasCoinTrail[index]!;
  // Recover facing along the same three-bend trail used for pickups.
  const heading=Math.atan2(-33000*Math.PI*Math.cos(3*Math.PI*point.t),-75000);
  const position={x:point.x,y:attempt.coinHunt!.altitude,z:point.z};
  return {position,heading,speed:journeyDallasCoinHunt01.airborneSpawn.speed};
}
function recoverCoinHunt(playerId:string,now=Date.now()):boolean {
  const player=players.get(playerId),id=playerJourneyAttempts.get(playerId);
  const attempt=player&&id?journeyStore.get(player.pilotId,id):undefined;
  if(!player||attempt?.missionId!==journeyDallasCoinHunt01.id||!attempt.coinHunt||attempt.status!=='RACING')return false;
  if(attempt.deadlineAt!==null&&now>=attempt.deadlineAt){
    const result=journeyStore.settleCoinHunt(player.pilotId,attempt.attemptId,now);
    if(result){sendJourneyState(playerId,result);sendProfile(playerId,profileStore.getOrCreate(player.pilotId,player.profile.pilotName));}return true;
  }
  if(!player.hasRespawnTransform)return true;
  const pose=coinHuntRecoveryPose(attempt);
  player.position=pose.position;player.lastAcceptedPosition={...pose.position};player.lastAcceptedTransformAt=now;
  player.rotation={x:0,y:pose.heading,z:0};player.velocity={x:-Math.sin(pose.heading)*pose.speed,y:0,z:-Math.cos(pose.heading)*pose.speed};
  player.health=maxHealthForAircraft(player.aircraftType, player);player.lifeState='alive';player.hasRespawnTransform=false;
  player.assistedAim=undefined;player.aimSamples=undefined;setServerLock(playerId,player);removePlayerProjectiles(playerId);
  landingFlightState.set(playerId,{baselineY:pose.position.y-8,airborne:true});
  sendToPlayer(playerId,{type:'respawn',playerId,health:player.health,maxHealth:player.health,lifeState:'alive',
    spawnPosition:pose.position,spawnHeading:pose.heading,bonusRecovery:{speed:pose.speed}});
  return true;
}

function failPlayerJourney(playerId: string, reason: 'TIME_UP' | 'CRASHED' | 'MONSTER_KILLED' | 'INTERRUPTED' | 'INVALID' | 'ACE_INTERRUPTED' | 'CROSSFIRE_INTERRUPTED' | 'DEFENSE_INTERRUPTED' | 'DOUBLE_INTERRUPTED' | 'TERRITORY_OVERRUN' | 'LEFT_COMBAT_AREA', now = Date.now()): void {
  const attemptId = playerJourneyAttempts.get(playerId);
  const player = players.get(playerId);
  if (!attemptId || !player) return;
  const previous = journeyStore.activeSnapshot(player.pilotId, attemptId);
  if (!previous || !['READY', 'APPROACH', 'RACING'].includes(previous.status)) return;
  if(previous.missionId===journeyDallasCoinHunt01.id){
    if(reason==='CRASHED')recoverCoinHunt(playerId,now);
    else if(reason==='TIME_UP'){
      const result=journeyStore.settleCoinHunt(player.pilotId,attemptId,now);
      if(result)sendJourneyState(playerId,result);
      sendProfile(playerId,profileStore.getOrCreate(player.pilotId,player.displayName));
    }
    return;
  }
  if(previous.missionId===journeyDallasMostWantedSurvival01.id)checkpointSurvival(playerId,previous,now);
  if (journeyCompetitiveCaptureMission(previous.missionId)) checkpointJourneyCapture(playerId, attemptId, now);
  const recovery = previous.status === 'RACING' && previous.deadlineAt !== null &&
    !(previous.aircraftType === 'fighter' && trialExpired(player.profile, now)) &&
    ['TIME_UP','CRASHED','MONSTER_KILLED','TERRITORY_OVERRUN','LEFT_COMBAT_AREA'].includes(reason) ? captureJourneyRecovery(playerId,previous,now) : undefined;
  const failed = journeyStore.fail(player.pilotId, attemptId, reason, now);
  const canContinue = Boolean(recovery && journeyStore.saveContinuation(player.pilotId, attemptId, now, recovery));
  if (canContinue) {
    journeyContinuations.set(attemptId, { playerId, failedAt: now, expiresAt: now + 10 * 60_000,
      position: recovery!.position, heading: recovery!.heading, recovery: recovery! });
    pausedJourneyAttempts.add(attemptId);
    if (player.sessionTokenHash) pausedJourneyPlayers.set(playerId, { attemptId, accountId: player.accountId, sessionTokenHash: player.sessionTokenHash });
    removePlayerProjectiles(playerId);
    for (const enemy of recovery!.bots) removePlayerProjectiles(enemy.id);
    const transport = transportEncounters.get(attemptId); if (transport) transport.shots=[];
  }
  if((failed?.missionId===journeyDallas07.id || failed?.missionId===journeyDallas08.id || failed?.missionId===journeyDallas09.id || failed?.missionId===journeyDallas10.id || failed?.missionId===journeyDallas11.id || failed?.missionId===journeyDallas12.id) && reason==='TIME_UP')sendToPlayer(playerId,{type:'transportFinal',attemptId:failed.attemptId,kind:'timeout',at:now});
  if (((failed?.missionId===journeyDallas19.id||failed?.missionId===journeyDallas25.id||failed?.missionId===journeyDallas21.id||failed?.missionId===journeyDallas22.id||failed?.missionId===journeyDallas23.id)||failed?.missionId===journeyDallas20.id) && reason === 'TIME_UP')
    sendToPlayer(playerId, { type: 'monsterFinal', attemptId: failed.attemptId, kind: 'timeout', at: now });
  if (!canContinue) {
    playerJourneyRunwayPrep.delete(playerId);
    playerJourneyLoveTakeoff.delete(playerId);
    playerJourneyAddisonTakeoff.delete(playerId);
    playerJourneyExecutiveTakeoff.delete(playerId);
  }
  if(failed?.missionId===journeyDallasTerritoryDefense01.id&&canContinue&&failed.targetId)removeBot(failed.targetId);
  if(failed?.missionId===journeyDallasMostWantedSurvival01.id)crossfireFireCoordinators.delete(failed.attemptId);
  if(failed?.missionId===journeyDallasMostWantedSurvival01.id&&canContinue)for(const hunter of failed.mostWanted?.hunters??[])if(hunter.id)removeBot(hunter.id);
  if (failed) { sendJourneyState(playerId, failed); if (!canContinue) removeJourneyHunter(failed); }
}

const serverVerifiedTutorialSteps=new Set<TutorialLessonStep>(['takeoff','approach','targetLock','fire','landing']);
function sendTutorialStepResult(playerId:string,result:{ok:boolean;changed:boolean;reason?:string;nextStep?:TutorialLessonStep;steps:Record<TutorialLessonStep,TutorialStepStatus>},step:TutorialLessonStep,status:Exclude<TutorialStepStatus,'pending'>):void{
  sendToPlayer(playerId,{type:'tutorialStepResult',ok:result.ok,step,status,nextStep:result.nextStep,steps:result.steps,reason:result.reason});
}
function sendTutorialScreenplayCruise(playerId:string,player:PlayerState):void{
  if(!player.tutorialMode||player.cityId!=='milwaukee')return;
  const airport=cityAirports.milwaukee[0];
  const heading=airport.heading;
  const speed=55;
  const position={x:airport.x,y:2_500,z:airport.z};
  const now=Date.now();
  player.position={...position};player.lastAcceptedPosition={...position};player.lastAcceptedTransformAt=now;
  player.rotation={x:0,y:heading,z:0};
  player.velocity={x:-Math.sin(heading)*speed,y:0,z:-Math.cos(heading)*speed};
  player.hasRespawnTransform=false;player.lifeState='alive';player.lastStateAt=now;
  sendToPlayer(playerId,{type:'tutorialScreenplayCruise',position,heading,speed});
}
function sendTutorialLandingApproach(playerId:string,player:PlayerState,screenplay=false):void{
  if(!player.tutorialMode||player.cityId!=='milwaukee'||(!screenplay&&profileStore.nextPendingTutorialStep(player.pilotId)!=='landing'))return;
  const approach=tutorialLandingApproach(cityAirports.milwaukee[0],aircraftFlightEnvelope.trainer.safeLandingSpeed);
  const now=Date.now();
  removeTrainingTarget(playerId);removePlayerProjectiles(playerId);
  // An earlier tutorial touchdown must not consume the final lesson's receipt.
  landingReceipts.delete(`${playerId}:${approach.airportId}`);
  player.position={...approach.position};player.lastAcceptedPosition={...approach.position};player.lastAcceptedTransformAt=now;
  player.rotation={x:0,y:approach.heading,z:0};
  player.velocity={x:-Math.sin(approach.heading)*approach.speed,y:0,z:-Math.cos(approach.heading)*approach.speed};
  player.hasRespawnTransform=false;player.lifeState='alive';player.lastStateAt=now;
  landingFlightState.set(playerId,{baselineY:approach.position.y-8,airborne:true});
  sendToPlayer(playerId,{type:'tutorialLandingApproach',...approach});
}
function completeServerTutorialStep(playerId:string,player:PlayerState,step:TutorialLessonStep,now=Date.now()):void{
  if(!player.tutorialMode)return;
  // Authoritative events can arrive while the preceding lesson's 600ms
  // success card is still visible. Persist the evidence immediately; the
  // client serializes presentation without weakening server verification.
  const result=profileStore.recordTutorialStepStatus(player.pilotId,step,'completed',now);
  // The slide guide moves to landing after saving FIRE. The legacy guide
  // must not remove its target and reposition the pilot before that save.
  if(result.changed){sendTutorialStepResult(playerId,result,step,'completed');if(result.nextStep==='landing'&&profileStore.trainingSlideIndex(player.pilotId)===undefined)sendTutorialLandingApproach(playerId,player);recordAnalytics(playerId,'tutorial_step_completed',{metadata:{cityId:player.cityId,mode:step}},now);}
}

function isHumanPilot(player: PlayerState | undefined): player is PlayerState & { isBot: false } {
  return Boolean(player && !player.isBot);
}

function tutorialCombatPairAllowed(ownerId: string, owner: PlayerState, targetId: string, target: PlayerState): boolean {
  if (owner.trainingOwnerId) return false;
  if (owner.tutorialMode) return target.trainingOwnerId === ownerId;
  if (target.tutorialMode || target.trainingOwnerId) return false;
  return targetId !== ownerId;
}

function progressionEnabled(player: PlayerState | undefined): boolean {
  return Boolean(player && !player.journeySurvivalAttemptId && !player.tutorialMode && !player.skyDuelMode && !player.airAssaultId && !player.soloExploreMode && !player.portalTransit && cityCapabilities(player.cityId)?.progressionEnabled);
}

function sendProfile(playerId: string, _profile?: PlayerProfile, rewardId?: string, equipRequestId?: number, creditReason?: string, preserveActiveAircraft = false, serverReset = false): void {
  const player = players.get(playerId);
  if (!isHumanPilot(player)) return;
  // Caller snapshots can be stale after another reward source commits. Read
  // the persisted profile at send time so the receipt and balance agree.
  const current = reconcilePaidFirehawk(profileStore.getOrCreate(player.pilotId, player.displayName));
  const previousCredits = lastSentCredits.get(playerId);
  const receipt = previousCredits === undefined ? undefined : creditReceipt(previousCredits, current.credits, randomUUID(), creditReason ?? 'Profile Sync');
  lastSentCredits.set(playerId, current.credits);
  const keepActiveAircraft = preserveActiveAircraft || player.tutorialMode ||
    // A profile refresh (including a purchase on another device) is never
    // permission to replace a reserved or already airborne trial aircraft.
    (!serverReset && equipRequestId === undefined && player.aircraftType !== current.selectedAircraft &&
      (player.trialFlight === true || (current.selectedAircraft === 'fighter' && !ownsFirehawk(current)) ||
        (player.aircraftType === 'fighter' && playerJourneyAttempts.has(playerId))));
  player.profile = current;
  player.displayName = current.pilotName;
  if (!keepActiveAircraft) player.aircraftType = current.selectedAircraft;
  const legendaryPilot = journeyStore.progress(player.pilotId, journeyDallas24.id).completed;
  sendToPlayer(playerId, { type: 'profile', profile: current, legendaryPilot, rewardId, creditReceipt: receipt,
    selectionRevision: player.selectionRevision ?? 0, equipRequestId, creditReason, preserveActiveAircraft: keepActiveAircraft, serverReset });

  // A purchase or reward in one live session can change the other device's
  // wallet. Do not replay a receipt, an equip request or an aircraft reset.
  if (!player.accountId || (preserveActiveAircraft && !creditReason)) return;
  for (const [peerSocket, peerId] of playerSockets) {
    if (peerId === playerId) continue;
    const peer = players.get(peerId);
    if (!peer || peer.accountId !== player.accountId || peer.pilotId !== player.pilotId) continue;
    const prior = peer.profile;
    if (prior.creditRevision === current.creditRevision && prior.skyTokens === current.skyTokens &&
        prior.unlockedAircraft.length === current.unlockedAircraft.length &&
        prior.cosmetics.ownedIds.length === current.cosmetics.ownedIds.length) continue;
    peer.profile = current;
    lastSentCredits.set(peerId, current.credits);
    sendSocketMessage(peerSocket, { type: 'profile', profile: current, legendaryPilot,
      selectionRevision: peer.selectionRevision ?? 0, preserveActiveAircraft: true });
  }
}

function reportPilotXp(playerId: string, source: string, result: XpAwardResult, now = Date.now()): void {
  if (!result.awarded) {
    recordAnalytics(playerId, 'pilot_xp_rejected', { source, metadata: { reason: result.reason ?? 'INELIGIBLE' } }, now);
    return;
  }
  recordAnalytics(playerId, 'pilot_xp_earned', { source, amount: result.amount, metadata: { level: result.afterLevel, day: utcDayId(now) } }, now);
  const player = players.get(playerId);
  if (syntheticAnalytics && player) recordAnalytics(playerId, 'pilot_xp_daily_total', { amount: profileStore.xpDailyTotal(player.pilotId, now), source: utcDayId(now) }, now);
  if (result.afterLevel > result.beforeLevel) {
    const profile = profileStore.getOrCreate(players.get(playerId)!.pilotId, players.get(playerId)!.displayName);
    sendToPlayer(playerId, { type: 'pilotLevelUp', previousLevel: result.beforeLevel, level: result.afterLevel, title: profile.pilotProgress.title });
    recordAnalytics(playerId, 'pilot_level_up', { metadata: { level: result.afterLevel, title: profile.pilotProgress.title } }, now);
    for (const rank of earnedRankDefinitions)
      if (rank.level > result.beforeLevel && rank.level <= result.afterLevel)
        recordAnalytics(playerId, 'pilot_rank_achieved', { source: rank.id, metadata: { level: rank.level } }, now);
  }
}

function qualifyReferralFromFlight(playerId: string, now = Date.now()): void {
  const player = players.get(playerId);
  if (!isHumanPilot(player) || !player.accountId || !progressionEnabled(player)) return;
  let result: ReturnType<PlayerProfileStore['qualifyReferral']>;
  try { result = profileStore.qualifyReferral(player.pilotId, now); }
  catch {
    // Both payouts roll back together. Leave the relationship pending for another eligible flight.
    console.warn('[referral] Settlement deferred. Check wallet capacity and storage.');
    return;
  }
  if (!result.rewarded) return;
  const referredProfile = result.profile ?? profileStore.getOrCreate(player.pilotId, player.displayName);
  sendProfile(playerId, referredProfile, undefined, undefined, 'Referral Welcome Reward');
  recordAnalytics(playerId, 'referral_qualified', { metadata: { role: 'referred' } }, now);
  recordAnalytics(playerId, 'referral_new_player_rewarded', { amount: 500 }, now);
  const referredContext = analyticsContexts.get(playerId);
  const inviterContext: AnalyticsContext = { pilotId: result.inviterId!,
    environment: referredContext?.environment ?? analyticsScope.environment, host: referredContext?.host ?? analyticsScope.host };
  if (!result.inviterRewarded) { analyticsStore.recordEvent(inviterContext, 'referral_cap_reached', {}, now); return; }
  analyticsStore.recordEvent(inviterContext, 'referral_inviter_rewarded', { amount: 750 }, now);
  for (const [otherId, other] of players) if (isHumanPilot(other) && other.pilotId === result.inviterId) {
    const inviterProfile = profileStore.getOrCreate(other.pilotId, other.displayName);
    sendProfile(otherId, inviterProfile, undefined, undefined, 'Referral Reward');
  }
}

function syncRefundedFirehawkProfile(pilotId: string, profile: PlayerProfile): void {
  for (const [playerId, player] of players) {
    if (!isHumanPilot(player) || player.pilotId !== pilotId) continue;
    const preserveActiveAircraft = player.aircraftType === 'fighter' && player.lifeState === 'alive' && landingFlightState.get(playerId)?.airborne === true;
    const previousAircraft = player.aircraftType;
    player.selectionRevision = (player.selectionRevision ?? 0) + 1;
    sendProfile(playerId, profile, undefined, undefined, undefined, preserveActiveAircraft);
    if (preserveActiveAircraft || player.aircraftType === previousAircraft) continue;
    player.health = maxHealthForAircraft(player.aircraftType, player);
    broadcastToCity(player.cityId, {
      type: 'playerState', playerId, health: player.health, lifeState: player.lifeState,
      position: player.position, rotation: player.rotation, aircraftType: player.aircraftType,
      cityId: player.cityId, displayName: player.publicAlias ?? player.displayName, boostActive: player.boostActive, maxHealth: maxHealthForAircraft(player.aircraftType, player),
    });
  }
}

function sendMissionState(playerId: string): void {
  const player = players.get(playerId);
  if (!isHumanPilot(player)) return;
  sendToPlayer(playerId, { type: 'missionState', cityId: player.cityId, state: player.profile.missions[player.cityId] });
}

function missionAcceptanceUnavailableReason(playerId: string, player: PlayerState, definition: CityMission): string | undefined {
  if (definition.retired) return 'MISSION RETIRED';
  if (definition.type === 'assignedHunter') {
    const available = [...players.values()].some((candidate) => candidate.cityId === player.cityId && candidate.isBot &&
      candidate.bot?.personality === 'hunter' && !candidate.bot.journeyAttemptId && candidate.lifeState === 'alive');
    if (!available) return 'NO HUNTER AVAILABLE — TRY AGAIN SOON';
  }
  if (definition.type === 'humanKill') {
    const opponentAvailable = [...players.entries()].some(([candidateId, candidate]) => candidateId !== playerId &&
      isHumanPilot(candidate) && candidate.cityId === player.cityId && hasOpenPlayerSocket(candidateId));
    if (!opponentAvailable) return 'REQUIRES ANOTHER HUMAN PILOT IN THIS CITY';
  }
  if (definition.type === 'event') {
    const event = cityEvents.get(player.cityId);
    const available = Boolean(event && event.type === definition.requirements.eventType &&
      (event.lifecycle === 'available' || event.lifecycle === 'active') &&
      ((event.type !== 'aceIntercept' && event.type !== 'vipEscort') || event.lifecycle === 'available' || (event.bossHealth ?? 0) > 0));
    if (!available) {
      if (definition.requirements.eventType === 'aceIntercept') return 'ACE EVENT NOT CURRENTLY AVAILABLE';
      if (definition.requirements.eventType === 'vipEscort') return 'VIP EVENT NOT CURRENTLY AVAILABLE';
      if (definition.requirements.eventType === 'goldenSkyRun') return 'GOLDEN SKY RUN NOT CURRENTLY AVAILABLE';
      return 'MATCHING EVENT NOT CURRENTLY AVAILABLE';
    }
  }
  return undefined;
}

function controlledTerritoryIds(playerId: string, cityId: CityId): ReadonlySet<string> {
  return new Set(territoryStates(cityId).filter((state) => state.controllerId === playerId).map((state) => state.definition.id));
}

function missionSignal(playerId: string, signal: MissionSignal): void {
  const player = players.get(playerId);
  if (player?.portalTransit || player?.soloExploreMode || player?.airAssaultId || !isHumanPilot(player) || (player.tutorialMode && signal.type !== 'lostFlight')) return;
  if (playerJourneyAttempts.has(playerId) && signal.type !== 'lostFlight' && signal.type !== 'disconnect') return;
  const state = profileStore.missionState(player.pilotId, player.cityId);
  const active = state?.active;
  if (!active) return;
  const definition = missionForCity(player.cityId, active.missionId);
  if (!definition) return;
  // "Every territory" is resolved from the active city's actual manifest.
  const mission = definition.requirements.allCityTerritories
    ? { ...definition, requirements: { ...definition.requirements, requiredTerritoryIds: territoriesForCity(player.cityId).map((item) => item.id) } }
    : definition;
  const result = advanceMission(mission, active, signal);
  if (!result.changed && !result.completed) return;
  if (result.completed) {
    const reward = profileStore.completeMission(player.pilotId, player.cityId, active.attemptId, signal.at);
    if (!reward) return;
    player.score += reward.score;
    sendProfile(playerId, reward.profile, undefined, undefined, 'Mission Complete');
    sendToPlayer(playerId, { type: 'missionCompleted', missionId: reward.missionId, credits: reward.credits, score: reward.score });
    recordAnalytics(playerId, 'credits_earned', { amount: reward.credits, source: 'mission' }, signal.at);
    recordAnalytics(playerId, 'mission_completed', { source: reward.missionId, amount: reward.credits, metadata: { mammothCargoBonus: reward.cargoBonusCredits, cargoBonusApplied: reward.cargoBonusCredits > 0 } }, signal.at);
    const flightMetrics = flightAnalytics.get(playerId);
    if (flightMetrics) flightMetrics.missions += 1;
    if (reward.xpSource) reportPilotXp(playerId, reward.xpSource, reward.xp, signal.at);
    broadcastLeaderboard(player.cityId);
    updateKing(player.cityId);
  } else {
    const updated = profileStore.updateMissionAttempt(player.pilotId, player.cityId, result.attempt);
    if (!updated) return;
    player.profile.missions[player.cityId] = updated.missions[player.cityId]!;
    sendMissionState(playerId);
  }
}

function tickMissions(now: number): void {
  for (const cityId of cityIds) {
    const humans = [...players.entries()].filter(([playerId, player]) => !player.isBot && !player.airAssaultId && !player.soloExploreMode && !player.portalTransit && player.cityId === cityId && hasOpenPlayerSocket(playerId))
      .sort((a, b) => b[1].score - a[1].score || a[0].localeCompare(b[0]));
    const controlled = new Map<string, Set<string>>();
    for (const territory of territoryStates(cityId)) if (territory.controllerId) {
      const owned = controlled.get(territory.controllerId) ?? new Set<string>();
      owned.add(territory.definition.id);
      controlled.set(territory.controllerId, owned);
    }
    for (let rank = 0; rank < humans.length; rank += 1) {
      const [playerId, player] = humans[rank];
      if (!player.profile.missions[cityId]?.active) continue;
      missionSignal(playerId, {
        type: 'tick', at: now, alive: player.lifeState === 'alive', connected: hasOpenPlayerSocket(playerId),
        airborne: Boolean(landingFlightState.get(playerId)?.airborne),
        controlledTerritories: controlled.get(playerId) ?? new Set(),
        scoreRank: rank + 1, humanCount: humans.length, score: player.score,
      });
    }
  }
}

// Every gameplay system reports weekly values through this one server-side
// path; lifecycle handlers never need storage details.
function recordWeeklyActivity(playerId: string, category: WeeklyLeaderboardCategory, amount: number, highest = false): void {
  const player = players.get(playerId);
  if (!isHumanPilot(player) || !progressionEnabled(player) || amount <= 0) return;
  profileStore.recordWeeklyLeaderboard(player.pilotId, player.cityId, category, amount, highest);
  const forRecipient = profileStore.weeklyLeaderboardSnapshot(player.cityId, aliasForPilot);
  for (const [socket, recipientId] of playerSockets.inCity(player.cityId)) {
    const recipient = players.get(recipientId);
    if (recipient?.cityId !== player.cityId || socket.readyState !== WebSocket.OPEN) continue;
    sendSocketMessage(socket, { type: 'weeklyLeaderboards', weeklyLeaderboards: forRecipient(recipient.pilotId, recipientId) });
  }
}

function weeklyLeaderboardSnapshot(cityId: CityId, playerId: string): object[] {
  return profileStore.weeklyLeaderboardSnapshot(cityId, aliasForPilot)(players.get(playerId)?.pilotId ?? playerId, playerId);
}

function recordObjectiveActivity(playerId: string, activity: ObjectiveActivity, amount = 1, airportId?: string): void {
  const player = players.get(playerId);
  if (!isHumanPilot(player) || !progressionEnabled(player)) return;
  const result = profileStore.recordObjectiveActivity(player.pilotId, player.cityId, activity, amount, airportId);
  if (result) reportObjectiveActivity(playerId, player, activity, amount, result);
}

function reportObjectiveActivity(playerId: string, player: PlayerState, activity: ObjectiveActivity, amount: number, result: ObjectiveUpdate): void {
  const earnedCredits = result.completed.reduce((sum, item) => sum + item.reward, 0) + result.bonusCredits;
  if (earnedCredits > 0) recordAnalytics(playerId, 'credits_earned', { amount: earnedCredits, source: 'objective' });
  const seasonalActivity = activity === 'distance' || activity === 'stunt' || activity === 'heat3' ? undefined : activity;
  const seasonResult = seasonalActivity ? profileStore.recordSeasonActivity(player.pilotId, player.cityId, seasonalActivity, `${seasonalActivity}:${randomUUID()}`, amount) : undefined;
  if (seasonResult?.awarded) recordAnalytics(playerId, 'season_points_earned', { amount: seasonResult.points, source: seasonalActivity });
  // Build the authoritative profile once, after objective and seasonal writes.
  sendProfile(playerId, undefined, undefined, undefined, result.completed.length || result.bonusCredits ? 'Objective Complete' : undefined);
  if (activity !== 'distance' || amount >= 250) awardMastery(playerId, activity, activity === 'distance' ? Math.min(30, amount * (masteryValues.distance ?? 0)) : undefined);
  if (activity !== 'distance') {
    const cycle = result.cycle;
    const item = [...cycle.daily, ...cycle.weekly].find((candidate) => candidate.activity === activity && !candidate.completed);
    if (item) sendToPlayer(playerId, { type: 'objectiveProgress', label: item.label, progress: item.progress, target: item.target });
  }
  for (const item of result.completed) {
    sendToPlayer(playerId, { type: 'objectiveComplete', objectiveId: item.id, label: item.label, credits: item.reward });
    if (item.id.startsWith('daily-')) recordAnalytics(playerId, 'daily_flight_plan_task_completed', { source: item.activity });
  }
  if (result.bonusCredits) {
    sendToPlayer(playerId, { type: 'objectiveComplete', objectiveId: 'cycle-bonus', label: 'Daily Flight Plan complete', credits: result.bonusCredits });
    if (result.cycle.dailyBonusAwarded) {
      recordAnalytics(playerId, 'daily_flight_plan_completed', { source: player.cityId });
      recordAnalytics(playerId, 'daily_flight_plan_reward_claimed', { amount: result.bonusCredits, source: player.cityId });
      const dailySeason = profileStore.recordSeasonActivity(player.pilotId, player.cityId, 'dailyComplete', `daily:${result.cycle.dailyId}`);
      if (dailySeason.awarded) recordAnalytics(playerId, 'season_points_earned', { amount: dailySeason.points, source: 'dailyComplete' });
    }
  }
  if (result.completed.length) awardMastery(playerId, 'event', 20 * result.completed.length);
}

function flushFlightRecords(playerId: string, player: PlayerState): void {
  const candidate = flightRecordCandidates.get(playerId); if (!candidate || player.isBot) return;
  if (!progressionEnabled(player)) { flightRecordCandidates.delete(playerId); return; }
  const records = [['top_speed', candidate.topSpeed * 1.943844], ['highest_altitude', candidate.highestAltitude * 3.28084], ['longest_flight', candidate.distance]] as const;
  let changed = false;
  for (const [type, value] of records) if (profileStore.updatePersonalRecord(player.pilotId, type, value, player.cityId)) {
    changed = true;
    recordAnalytics(playerId, 'personal_record_broken', { metadata: { recordType: type, value: Math.round(value) } });
  }
  flightRecordCandidates.delete(playerId);
  if (changed) sendProfile(playerId, profileStore.getOrCreate(player.pilotId, player.displayName));
}

function awardMastery(playerId: string, source: ObjectiveActivity, amount?: number): void {
  const player = players.get(playerId);
  const base = amount ?? masteryValues[source];
  if (!isHumanPilot(player) || !progressionEnabled(player) || !base || base <= 0) return;
  const now = Date.now(); const key = `${playerId}:${source}`; const cooldown = masteryCooldownMs[source] ?? 0;
  if ((masteryCooldowns.get(key) ?? 0) > now - cooldown) return;
  masteryCooldowns.set(key, now);
  const result = profileStore.awardMasteryXp(player.pilotId, player.cityId, base);
  if (!result) return;
  recordWeeklyActivity(playerId, 'mastery', result.gained);
  const category = source === 'stunt' ? 'stunt' : source === 'kill' ? 'kills' : source === 'event' ? 'events' : source === 'territoryCapture' ? 'territories' : undefined;
  if (category) recordWeeklyActivity(playerId, category, 1);
  sendProfile(playerId, result.profile);
  if (result.levelUp) sendToPlayer(playerId, { type: 'masteryLevel', cityId: player.cityId, level: result.levelUp, rewards: result.rewards });
}

function startSkyChallenge(playerId: string, player: PlayerState, challengeId: unknown): void {
  if (typeof challengeId !== 'string' || player.lifeState !== 'alive' || !progressionEnabled(player) || playerJourneyAttempts.has(playerId)) return;
  const challenge = challengeForCity(player.cityId, challengeId);
  if (!challenge) return;
  const now = Date.now();
  // Starting again discards any incomplete route. Every gate must be crossed in order.
  activeChallenges.set(playerId, { challengeId, cityId: player.cityId, startedAt: now, lastGateAt: now, gateIndex: 0, rewarded: false });
}

function requestSkyChallengeGate(playerId: string, player: PlayerState, challengeId: unknown, gateIndex: unknown): void {
  const active = activeChallenges.get(playerId);
  if (!active || active.cityId !== player.cityId || active.challengeId !== challengeId || gateIndex !== active.gateIndex ||
      player.lifeState !== 'alive' || !player.hasRespawnTransform || active.rewarded || !progressionEnabled(player)) return;
  const now = Date.now();
  // Flying into gate zero starts the challenge and can trigger a pass on the very next frame.
  if (now - player.lastStateAt > 1_500 || (active.gateIndex > 0 && now - active.lastGateAt < 350)) return;
  active.gateRequestedAt = now;
}

function passSkyChallengeGate(playerId: string, player: PlayerState, active: ActiveChallenge,
  previous: Vector3, previousRotation: Vector3, now: number): void {
  // The client sends its crossing before the next state. Require the accepted
  // movement segment to intersect this gate, including on low-frame-rate devices.
  const requestedAt = active.gateRequestedAt;
  active.gateRequestedAt = undefined;
  const challenge = challengeForCity(player.cityId, active.challengeId);
  const gate = challenge?.gates[active.gateIndex];
  if (!challenge || !gate || requestedAt === undefined || now - requestedAt > 1_500 ||
      requestedAt - active.startedAt > challenge.timeLimit * 1000 || active.cityId !== player.cityId ||
      player.lifeState !== 'alive' || !progressionEnabled(player) || playerJourneyAttempts.has(playerId)) return;
  const center = { x: gate.x, y: botTerrainHeight(player.cityId, gate.x, gate.z) + gate.altitude, z: gate.z };
  if (gate.bank) {
    // Score only at entry, never from an endpoint outside the ring or the
    // wider proximity allowance used by the other routes.
    if (!bankGateCrossing(gate, center.y, previous, player.position, previousRotation.z, player.rotation.z)) return;
  } else if (distanceToSegmentSquared(center, previous.x, previous.y, previous.z, player.position) > (gate.radius + 24) ** 2) return;
  if (gate.maxAltitude !== undefined && player.position.y - (botTerrainHeight(player.cityId, player.position.x, player.position.z) + aircraftGroundOffset) > gate.maxAltitude) return;
  if (gate.minDescentRate !== undefined && player.velocity.y > gate.minDescentRate) return;
  active.lastGateAt = now;
  active.gateIndex += 1;
  if (active.gateIndex < challenge.gateCount) return;
  active.rewarded = true;
  activeChallenges.delete(playerId);
  const canProgress = progressionEnabled(player);
  const challengeScore = canProgress ? challenge.reward : 0;
  player.score += challengeScore;
  persistScore(player, challengeScore);
  const settled = canProgress ? profileStore.completeSkyChallenge(player.pilotId, player.cityId, challenge.id, now) : undefined;
  const challengeCredits = settled?.credits ?? 0;
  const profile = settled?.profile;
  if (profile) sendProfile(playerId, profile, undefined, undefined, 'Sky Challenge');
  if (challengeCredits > 0) recordAnalytics(playerId, 'credits_earned', { amount: challengeCredits, source: 'challenge' }, now);
  recordObjectiveActivity(playerId, 'challenge');
  awardMastery(playerId, 'challenge');
  sendToPlayer(playerId, { type: 'challengeComplete', challengeId: challenge.id, score: challengeScore, credits: challengeCredits });
  broadcastLeaderboard(player.cityId);
}

type LandingTelemetry = { speed: number; descentRate: number; bankAngle: number; pitch: number; headingError: number };

function validLandingTelemetry(value: unknown, minimumSpeed = 12): LandingTelemetry | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const telemetry = value as Partial<LandingTelemetry>;
  const fields = [telemetry.speed, telemetry.descentRate, telemetry.bankAngle, telemetry.pitch, telemetry.headingError];
  if (!fields.every((field) => typeof field === 'number' && Number.isFinite(field))) return undefined;
  if (telemetry.speed! < minimumSpeed || telemetry.speed! > 300 || Math.abs(telemetry.descentRate!) > 40 || telemetry.bankAngle! < 0 || telemetry.bankAngle! > Math.PI || Math.abs(telemetry.pitch!) > Math.PI || telemetry.headingError! < 0 || telemetry.headingError! > Math.PI) return undefined;
  return telemetry as LandingTelemetry;
}

function validateAndRecordLanding(playerId: string, player: PlayerState, airportId: unknown, telemetryValue: unknown,
  previous?: Vector3, previousRotation?: Vector3, speedScale = 1): void {
  if (typeof airportId !== 'string' || player.lifeState !== 'alive' || !player.hasRespawnTransform || Date.now() - player.lastStateAt > 1_500) return;
  const airport = airportForCity(player.cityId, airportId);
  const telemetry = validLandingTelemetry(telemetryValue, player.tutorialMode ? 0 : 12);
  if (!airport || !telemetry) return;
  const now = Date.now(); const receiptKey = `${playerId}:${airport.id}`;
  if ((landingReceipts.get(receiptKey) ?? 0) > now - 30_000) return;
  const dx = player.position.x - airport.x; const dz = player.position.z - airport.z;
  const along = dx * Math.sin(airport.heading) + dz * Math.cos(airport.heading);
  const lateral = dx * Math.cos(airport.heading) - dz * Math.sin(airport.heading);
  if (Math.abs(along) > airport.runwayLength / 2 + 140 || Math.abs(lateral) > Math.max(airport.runwayWidth * 2, 90)) return;
  const serverSpeed = Math.hypot(player.velocity.x, player.velocity.z);
  if ((!player.tutorialMode && serverSpeed < 12) || Math.abs(serverSpeed - telemetry.speed) > Math.max(45, serverSpeed * 0.75) || Math.abs(player.velocity.y - telemetry.descentRate) > 22) return;
  const flight = landingFlightState.get(playerId);
  const aircraft = gameplayFlightEnvelope(player);
  const envelope = { speed: aircraft.safeLandingSpeed, descent: aircraft.safeDescentRate, tilt: aircraft.landingTilt };
  // Match the assisted touchdown envelope accepted by flight/HUD.
  if (!flight?.airborne || telemetry.speed > envelope.speed * 1.18 || Math.abs(telemetry.descentRate) > envelope.descent * 1.35 || telemetry.bankAngle > envelope.tilt + 0.12 || Math.abs(telemetry.pitch) > envelope.tilt + 0.10 || telemetry.headingError > 0.62) return;
  // The final lesson tells players to move the lever to IDLE before touchdown.
  // Keep the runway-height check, but allow the resulting low-speed landing.
  if (player.tutorialMode && !runwayOrTaxiSpawnArea(player)) return;
  const journeyAttemptId = playerJourneyAttempts.get(playerId);
  const championship = journeyAttemptId ? journeyStore.activeSnapshot(player.pilotId, journeyAttemptId) : undefined;
  const goldenChampionshipRace = championship?.missionId === journeyDallas06.id &&
    (championship.status === 'APPROACH' || championship.status === 'RACING');
  const legendaryEncounter = championship?.missionId === journeyDallas24.id;
  const airportHop = championship?.missionId === journeyDallasAirportHop01.id;
  const scoredJourneyLanding = legendaryEncounter || airportHop;
  const championshipActive = scoredJourneyLanding &&
    (championship?.status === 'APPROACH' || championship?.status === 'RACING');
  // Ordinary clients report touchdown immediately before the next state.
  // Wait for that accepted segment and grade its actual runway contact.
  let serverLandingTelemetry: LandingTelemetry | null;
  if (championshipActive) {
    const touchdown = championshipTouchdowns.get(playerId);
    serverLandingTelemetry = touchdown && touchdown.attemptId === journeyAttemptId && touchdown.approachCycle === championship?.approachCycle &&
      touchdown.airportId === airport.id && now - touchdown.at < 3_000 ? touchdown.telemetry : null;
  } else if (player.tutorialMode) {
    serverLandingTelemetry = telemetry;
  } else {
    if (!previous || !previousRotation) {
      flight.pendingLanding = { airportId, telemetry, at: now };
      return;
    }
    const elevation = player.cityId === 'dallas' ? dallasAirportElevations.get(airport.id) : 0;
    if (elevation === undefined) return;
    serverLandingTelemetry = observedChampionshipTouchdown(previous, player.position, player.velocity, previousRotation,
      airport, elevation + aircraftGroundOffset, envelope, speedScale);
  }
  if (!serverLandingTelemetry) return;
  // Taxi/parked contacts cannot satisfy the runway, speed, fresh-transform,
  // and telemetry-consistency requirements together.
  landingReceipts.set(receiptKey, now);
  championshipTouchdowns.delete(playerId);
  landingFlightState.set(playerId, { baselineY: player.position.y, airborne: false });
  player.stuntEvidence?.interruptTurn();
  if (isHumanPilot(player)) profileStore.recordScoredLanding(player.pilotId);
  airborneMilestones.reset(playerId);
  const flightMetrics = flightAnalytics.get(playerId);
  if (flightMetrics) { flightMetrics.landings += 1; recordAnalytics(playerId, 'flight_landed', { source: airport.id }, now); }
  if (player.stuntEvidence && isPrecisionLanding(serverLandingTelemetry, envelope.speed, envelope.descent) && player.stuntEvidence.preciseTouchdown(now))
    registerChaosAction(playerId, 'stunt', now);
  const quality = landingPrecisionScore(serverLandingTelemetry, envelope);
  const grade = landingGradeForScore(quality);
  if (airportHop && championship && journeyAttemptId) {
    const result = journeyStore.airportHopEvent(player.pilotId, journeyAttemptId, 'landing', airport.id, now);
    if (result) {
      sendJourneyState(playerId, result);
      if (result.status === 'COMPLETED') sendProfile(playerId, profileStore.getOrCreate(player.pilotId, player.displayName), undefined, undefined, journeyDallasAirportHop01.name);
    }
    sendToPlayer(playerId, {type:'landingScored',airportId:airport.id,quality,grade,score:quality,credits:0});
    return;
  }
  if (championshipActive) {
    const result = championship && journeyAttemptId && legendaryEncounter && championship.legendaryPhase === 'LANDING'
        ? journeyStore.recordLegendaryLanding(player.pilotId, journeyAttemptId, airport.id, quality, championship.approachCycle, now) : undefined;
    if (result) {
      sendJourneyState(playerId, result);
      if (result.status === 'COMPLETED') sendProfile(playerId, profileStore.getOrCreate(player.pilotId, player.displayName), undefined, undefined,
        journeyDallas24.name);
    }
  }
  if (!scoredJourneyLanding && !goldenChampionshipRace) {
    completeLandingChaosEvent(playerId, player, airport.id, grade, now);
    missionSignal(playerId, { type: 'landing', at: now, airportId: airport.id, quality, controlledTerritories: controlledTerritoryIds(playerId, player.cityId) });
  }
  if (!progressionEnabled(player)) {
    const tutorialStepsState=player.tutorialMode?profileStore.tutorialStepStates(player.pilotId):undefined;
    if(player.tutorialMode&&airport.id===cityAirports.milwaukee[0].id&&
      profileStore.trainingSlideIndex(player.pilotId)===trainingSlideIds.length-1)
      profileStore.recordTrainingEvidence(player.pilotId,8);
    if(player.tutorialMode&&tutorialStepsState&&tutorialStepPrerequisitesResolved('landing',tutorialStepsState)){
      profileStore.recordTrainingEvidence(player.pilotId,8);
      completeServerTutorialStep(playerId,player,'landing',now);
      sendToPlayer(playerId,{type:'tutorialSignal',signal:'completed'});
    }
    sendToPlayer(playerId, { type: 'landingScored', airportId: airport.id, quality, grade, score: quality, credits: 0 });
    return;
  }
  if (scoredJourneyLanding) {
    sendToPlayer(playerId, { type: 'landingScored', airportId: airport.id, quality, grade, score: quality, credits: 0 });
    return;
  }
  const landingCredits = 0;
  const landingReward = profileStore.awardServerRewardAndXp(player.pilotId, landingCredits, undefined, 'LANDING_REWARD', airport.id,
    { source: 'LANDING', eventId: `${player.cityId}:${airport.id}:${utcDayId(now)}`, cityId: player.cityId, now });
  const landingProfile = landingReward.profile;
  if (landingProfile) {
    const boundaryProfile = profileStore.consumeExpiredFighterTrial(player.pilotId, now) ?? landingProfile;
    player.profile = boundaryProfile;
    sendProfile(playerId, boundaryProfile, undefined, undefined, 'Safe Landing');
  }
  recordAnalytics(playerId, 'successful_landing', { source: airport.id, metadata: { quality } }, now);
  recordAnalytics(playerId, 'landing_scored', { source: grade.toLowerCase(), metadata: { quality } }, now);
  pilotProfileSummaryStore.recordSmoothLanding(player.pilotId, quality, now);
  if (grade === 'PERFECT' || grade === 'LEGENDARY') recordAnalytics(playerId, 'perfect_landing_earned', { source: airport.id }, now);
  sendToPlayer(playerId, { type: 'landingScored', airportId: airport.id, quality, grade, score: quality, credits: landingCredits });
  recordObjectiveActivity(playerId, 'landing', 1, airport.id);
  recordWeeklyActivity(playerId, 'precisionLanding', quality, true);
  const sprint = challengeForPlayer(playerId);
  if (sprint?.mode === 'airportSprint' && sprint.destinationAirportId === airport.id) completePvpChallenge(sprint, playerId, now);
  profileStore.updatePersonalRecord(player.pilotId, 'best_landing', quality, player.cityId, now);
  flushFlightRecords(playerId, player);
  if (landingReward.xp) reportPilotXp(playerId, 'LANDING', landingReward.xp, now);
}

function broadcastEvent(event: CityEvent): void {
  broadcastToCity(event.cityId, eventSnapshot(event));
  event.lastBroadcastAt = Date.now();
}

function hasOpenPlayerSocket(playerId: string): boolean {
  return playerSockets.socketFor(playerId)?.readyState === WebSocket.OPEN;
}

function isWantedEligible(playerId: string, player: PlayerState | undefined, cityId: CityId, now: number): player is PlayerState {
  if (!player || player.entityType !== 'player' || player.cityId !== cityId) return false;
  if (player.lifeState !== 'alive' || !player.hasRespawnTransform || now < player.spawnProtectedUntil) return false;
  if (now - player.lastStateAt > wantedTransformFreshMs || !hasOpenPlayerSocket(playerId)) return false;
  const values = [
    player.position.x, player.position.y, player.position.z,
    player.rotation.x, player.rotation.y, player.rotation.z,
  ];
  return values.every(Number.isFinite);
}

function selectMostWanted(cityId: CityId, now: number): [string, PlayerState] | undefined {
  return [...players.entries()]
    .filter(([playerId, player]) => isWantedEligible(playerId, player, cityId, now))
    .sort((left, right) =>
      currentHeat(right[0], now).value - currentHeat(left[0], now).value ||
      right[1].score - left[1].score,
    )[0];
}

function refreshMostWantedTarget(event: CityEvent, now: number): boolean {
  const current = event.wantedPlayerId ? players.get(event.wantedPlayerId) : undefined;
  if (event.wantedPlayerId && isWantedEligible(event.wantedPlayerId, current, event.cityId, now)) {
    event.objective = { ...current.position };
    return true;
  }
  const replacement = selectMostWanted(event.cityId, now);
  if (!replacement) {
    event.wantedPlayerId = undefined;
    setEventTerminal(event, 'failed', now);
    return false;
  }
  event.wantedPlayerId = replacement[0];
  event.wantedStartedAt = now;
  event.objective = { ...replacement[1].position };
  missionSignal(replacement[0], { type: 'wantedStarted', at: now, eventId: event.id, heatLevel: currentHeat(replacement[0], now).level });
  return true;
}

function recordMostWantedSurvival(playerId: string, event: CityEvent, now: number): void {
  const durationSeconds = Math.max(0, Math.round((now - (event.wantedStartedAt ?? event.activeAt)) / 1000));
  recordWeeklyActivity(playerId, 'wantedSurvival', durationSeconds, true);
  missionSignal(playerId, { type: 'wantedSurvived', at: now, eventId: event.id });
}

function reconcileMostWanted(cityId: CityId, now: number): void {
  const event = cityEvents.get(cityId);
  if (!event || event.lifecycle !== 'active' || event.type !== 'mostWanted') return;
  const previousTargetId = event.wantedPlayerId;
  if (refreshMostWantedTarget(event, now) && event.wantedPlayerId !== previousTargetId) broadcastEvent(event);
}

function awardEventPlayer(event: CityEvent, playerId: string, score: number, credits: number, reason: string, xpEligible = true): void {
  if (event.rewardsGiven.has(playerId)) return;
  const player = players.get(playerId);
  if (!player || player.tutorialMode || player.cityId !== event.cityId) return;
  if (!progressionEnabled(player)) {
    event.rewardsGiven.add(playerId);
    sendToPlayer(playerId, { type: 'eventReward', eventId: event.id, score: 0, credits: 0, reason: 'PRACTICE — NO REWARDS' });
    return;
  }
  const reward = rewardWithHeat(playerId, score, 0);
  if (isHumanPilot(player)) {
    const now = Date.now();
    const result = profileStore.awardServerRewardOnce(player.pilotId, `chaos-event:${event.id}`, reward.credits,
      { eventCompletions: 1 }, 'EVENT_REWARD', xpEligible ? { source: 'EVENT', eventId: event.id, cityId: event.cityId, now } : undefined);
    if (!result.awarded) return;
    persistScore(player, reward.score);
    const profile = profileStore.getOrCreate(player.pilotId, player.displayName);
    if (profile) sendProfile(playerId, profile, undefined, undefined, reason);
    recordObjectiveActivity(playerId, 'event');
    if (result.xp) reportPilotXp(playerId, 'EVENT', result.xp, now);
    recordAnalytics(playerId, 'chaos_moment_completed', { source: event.type });
    recordAnalytics(playerId, 'chaos_event_completed', { source:event.type });
    recordAnalytics(playerId, 'chaos_event_reward_claimed', { amount:reward.credits, source:event.type });
  }
  event.rewardsGiven.add(playerId);
  addHeat(playerId, reason.includes('RISK ZONE')
    ? heatGains.riskBank
    : reason.includes('WON') || reason.includes('BOUNTY') || reason.includes('SURVIVED')
      ? heatGains.eventWin
      : 5);
  player.score += reward.score;
  sendToPlayer(playerId, { type: 'eventReward', eventId: event.id, score: reward.score, credits: reward.credits, reason });
  broadcastLeaderboard(event.cityId);
}

function completeLandingChaosEvent(playerId: string, player: PlayerState, airportId: string, grade: ReturnType<typeof landingGradeForScore>, now: number): void {
  const event = cityEvents.get(player.cityId);
  if (!event || !event.participants.has(playerId)) return;
  if (!canCompleteLandingChaosEvent({ eventType:event.type, lifecycle:event.lifecycle, targetAirportId:event.targetAirportId, progress:event.progress.get(playerId) ?? 0 }, airportId)) return;
  const template = eventTemplateFor(event);
  if (!template) return;
  const difficultyBonus = event.type === 'fogApproach' && (grade === 'SMOOTH' || grade === 'PERFECT' || grade === 'LEGENDARY') ? 1.15 : 1;
  awardEventPlayer(event, playerId, Math.round(template.rewardScore * difficultyBonus), Math.round(template.rewardCredits * difficultyBonus), `${eventName(event)} COMPLETE`);
  event.winnerId = playerId;
  event.progress.set(playerId, 2);
  if (progressionEnabled(player)) profileStore.finishChaosEvent(player.pilotId, event.id, 'completed', { airportId, grade }, now);
  missionSignal(playerId, { type:'event', at:now, eventId:event.id, eventType:event.type, result:'completed' });
  setEventTerminal(event, 'completed', now);
}

function randomBetween(minimum: number, maximum: number): number {
  return minimum + Math.floor(Math.random() * (maximum - minimum + 1));
}

function registerChaosAction(playerId: string, action: keyof typeof chaosActionValues, now = Date.now()): void {
  if(players.get(playerId)?.soloExploreMode)return;
  const player = players.get(playerId);
  if (!player || player.lifeState !== 'alive') return;
  if (!progressionEnabled(player)) return;
  const previous = playerChaos.get(playerId) ?? { multiplier: 1, lastAt: 0 };
  if (previous.lastAction === action && now - previous.lastAt < chaosActionCooldownMs) return;
  const chained = previous.lastAction !== undefined && now - previous.lastAt <= 10_000;
  const multiplier = chained && previous.lastAction !== action ? Math.min(5, previous.multiplier + 1) : 1;
  const baseScore = chaosActionValues[action] * multiplier;
  previous.multiplier = multiplier;
  previous.lastAction = action;
  previous.lastAt = now;
  const heatGain = action === 'nearMiss' ? heatGains.nearMiss : action === 'stunt' ? heatGains.stunt : 0;
  if (heatGain > 0) addHeat(playerId, heatGain, now);
  const reward = rewardWithHeat(playerId, baseScore, 0, now);
  player.score += reward.score;
  persistScore(player, reward.score);
  playerChaos.set(playerId, previous);
  if (action === 'stunt') recordObjectiveActivity(playerId, 'stunt');
  sendToPlayer(playerId, { type: 'chaosState', multiplier, action, score: reward.score, pendingCredits: 0 });
  broadcastLeaderboard(player.cityId);
}

function heatLevel(value: number): number {
  for (let level = heatTiers.length - 1; level > 0; level -= 1) if (value >= heatTiers[level]) return level;
  return 0;
}

function heatMultiplier(level: number): number {
  return heatMultipliers[Math.max(0, Math.min(heatMultipliers.length - 1, level))];
}

function currentHeat(playerId: string, now = Date.now()): PlayerHeat {
  const player = players.get(playerId);
  const existing = playerHeat.get(playerId);
  if (!existing) {
    const initial: PlayerHeat = { value: 0, level: 0, updatedAt: now, lastBroadcastAt: 0, lastDangerAt: 0 };
    playerHeat.set(playerId, initial);
    return initial;
  }
  const elapsed = Math.max(0, now - existing.updatedAt);
  if (elapsed > 0) {
    existing.value = Math.max(0, existing.value - elapsed / 60_000 * heatDecayPerMinute);
    existing.updatedAt = now;
    existing.level = heatLevel(existing.value);
  }
  if (player?.cityId !== 'dallas') {
    existing.value = 0;
    existing.level = 0;
  }
  return existing;
}

function heatSnapshot(playerId: string, now = Date.now()): { playerId: string; value: number; level: number; multiplier: number } {
  const heat = currentHeat(playerId, now);
  return { playerId, value: Math.round(heat.value), level: heat.level, multiplier: heatMultiplier(heat.level) };
}

function broadcastHeat(playerId: string, levelChanged = false, now = Date.now()): void {
  const player = players.get(playerId);
  if (!player) return;
  const heat = currentHeat(playerId, now);
  heat.lastBroadcastAt = now;
  broadcastToCity(player.cityId, { type: 'heatState', ...heatSnapshot(playerId, now), levelChanged });
}

function addHeat(playerId: string, amount: number, now = Date.now()): void {
  const player = players.get(playerId);
  if (!player || player.journeySurvivalAttemptId || player.cityId !== 'dallas' || amount <= 0) return;
  const heat = currentHeat(playerId, now);
  const priorLevel = heat.level;
  heat.value = Math.min(200, heat.value + amount);
  heat.level = heatLevel(heat.value);
  heat.updatedAt = now;
  broadcastHeat(playerId, heat.level !== priorLevel, now);
  if (priorLevel < 3 && heat.level >= 3) recordObjectiveActivity(playerId, 'heat3');
}

function reduceHeatAfterDestruction(playerId: string, now = Date.now()): void {
  const heat = currentHeat(playerId, now);
  const priorLevel = heat.level;
  heat.value *= 0.35;
  heat.level = heatLevel(heat.value);
  heat.updatedAt = now;
  broadcastHeat(playerId, heat.level !== priorLevel, now);
}

function rewardWithHeat(playerId: string, score: number, credits: number, now = Date.now()): { score: number; credits: number; multiplier: number } {
  const multiplier = heatMultiplier(currentHeat(playerId, now).level);
  return { score: Math.round(score * multiplier), credits: 0, multiplier };
}

function updateCityHeat(now: number): void {
  for (const [pair, lastKillAt] of recentHeatKills) if (now - lastKillAt > heatKillCooldownMs) recentHeatKills.delete(pair);
  for (const [playerId, player] of players) {
    const previousLevel = playerHeat.get(playerId)?.level ?? 0;
    const heat = currentHeat(playerId, now);
    if (previousLevel !== heat.level || now - heat.lastBroadcastAt >= 5_000) broadcastHeat(playerId, previousLevel !== heat.level, now);
    if (player.cityId !== 'dallas' || player.lifeState !== 'alive') continue;
    const speed = Math.hypot(player.velocity.x, player.velocity.y, player.velocity.z);
    const dangerous = speed >= 90 && player.position.y <= 220;
    if (dangerous && now - heat.lastDangerAt >= heatDangerCooldownMs) {
      heat.lastDangerAt = now;
      addHeat(playerId, heatGains.dangerousFlight, now);
    }
  }
}

function territoryStates(cityId: CityId): TerritoryRuntime[] {
  let states = cityTerritoryState.get(cityId);
  if (!states) {
    states = new Map(territoriesForCity(cityId).map((definition) => [definition.id, {
      definition,
      captureProgress: 0,
      contested: false,
      lastRewardAt: 0,
      lastBroadcastAt: 0,
      lastContestedHeatAt: new Map<string, number>(),
    }]));
    cityTerritoryState.set(cityId, states);
  }
  return [...states.values()];
}

function territorySnapshot(cityId: CityId): Array<{ id: string; controllerId?: string; controllerName?: string; capturingPlayerId?: string; defenderBotId?: string; captureProgress: number; contested: boolean; captureContested: boolean }> {
  return territoryStates(cityId).map((territory) => ({
    id: territory.definition.id,
    controllerId: territory.controllerId,
    controllerName: territory.controllerId ? players.get(territory.controllerId)?.publicAlias ?? players.get(territory.controllerId)?.displayName : undefined,
    capturingPlayerId: territory.capturingPlayerId,
    defenderBotId: territory.defenderBotId,
    captureProgress: Math.round(territory.captureProgress),
    contested: territory.contested || Boolean(territory.controllerId && territory.capturingPlayerId && territory.capturingPlayerId !== territory.controllerId),
    captureContested: territory.contested,
  }));
}

function broadcastTerritories(cityId: CityId, now = Date.now(), force = false): void {
  const territories = territoryStates(cityId);
  if (!territories.length) return;
  if (!force && territories.every((territory) => now - territory.lastBroadcastAt < 1_000)) return;
  for (const territory of territories) territory.lastBroadcastAt = now;
  broadcastToCity(cityId, { type: 'territoryState', cityId, territories: territorySnapshot(cityId) });
}

function territoryCaptureAltitudeEligible(player: PlayerState): boolean {
  const agl = player.position.y - botTerrainHeight(player.cityId, player.position.x, player.position.z);
  return agl >= 0 && agl <= territoryCaptureCeilingAgl;
}

function isTerritoryActive(playerId: string, player: PlayerState, now: number): boolean {
  if (player.tutorialMode || player.lifeState !== 'alive' || !player.hasRespawnTransform || now - player.lastStateAt > 1_500) return false;
  const speed = Math.hypot(player.velocity.x, player.velocity.y, player.velocity.z);
  const chaos = playerChaos.get(playerId);
  const event = cityEvents.get(player.cityId);
  const activeEventParticipant = event?.lifecycle === 'active' && event.participants.has(playerId) && speed >= 6;
  // Meaningful movement/firing/event participation count; a parked player never does.
  return speed >= 12 || now - player.lastFireAt < 3_000 || Boolean(chaos && now - chaos.lastAt < 8_000) || activeEventParticipant;
}

function awardTerritory(playerId: string, territory: TerritoryRuntime, kind: 'capture' | 'control', now: number): void {
  const player = players.get(playerId);
  if (!player) return;
  const key = `${player.cityId}:${territory.definition.id}:${playerId}:${kind}`;
  const cooldown = kind === 'capture' ? territoryCaptureRewardCooldownMs : territoryControlRewardMs;
  if ((territoryRewardCooldown.get(key) ?? 0) > now - cooldown) return;
  territoryRewardCooldown.set(key, now);
  const reward = rewardWithHeat(playerId, kind === 'capture' ? 125 : 35, 0, now);
  player.score += reward.score;
  persistScore(player, reward.score);
  if (isHumanPilot(player)) {
    const territoryReward = profileStore.awardServerRewardAndXp(player.pilotId, reward.credits, undefined, 'TERRITORY_REWARD', territory.definition.id,
      kind === 'capture' ? { source: 'TERRITORY', eventId: `${player.cityId}:${territory.definition.id}:${utcDayId(now)}`, cityId: player.cityId, now } : undefined);
    const profile = territoryReward.profile;
    if (profile) sendProfile(playerId, profile, undefined, undefined, kind === 'capture' ? 'Territory Captured' : 'Territory Held');
    if (kind === 'capture') recordObjectiveActivity(playerId, 'territoryCapture');
    if (kind === 'capture') recordAnalytics(playerId, 'territory_captured', { source: territory.definition.id }, now);
    if (kind === 'capture') {
      if (territoryReward.xp) reportPilotXp(playerId, 'TERRITORY', territoryReward.xp, now);
      profileStore.updatePersonalRecord(player.pilotId, 'most_territories', controlledTerritoryIds(playerId, player.cityId).size, player.cityId, now);
    }
  }
  sendToPlayer(playerId, { type: 'territoryReward', territoryId: territory.definition.id, score: reward.score, credits: reward.credits, kind });
  broadcastLeaderboard(player.cityId);
}

function removeTerritoryContribution(playerId: string, releaseOwnership = false): void {
  const touched = new Set<CityId>();
  for (const [cityId, states] of cityTerritoryState) for (const territory of states.values()) {
    if (territory.capturingPlayerId === playerId) {
      territory.capturingPlayerId = undefined;
      territory.captureProgress = 0;
      territory.lastBroadcastAt = 0;
      touched.add(cityId);
    }
    // A connected pilot keeps captured airspace through destruction/respawn.
    // Only a true disconnect/despawn releases the ephemeral session owner;
    // mission hold time still resets on lostFlight/disconnect separately.
    if (releaseOwnership && territory.controllerId === playerId) {
      territory.controllerId = undefined;
      territory.captureProgress = 0;
      territory.lastBroadcastAt = 0;
      touched.add(cityId);
    }
  }
  for (const cityId of touched) broadcastTerritories(cityId);
}

function releaseTerritoryDefender(territory: TerritoryRuntime): void {
  const defender = territory.defenderBotId ? players.get(territory.defenderBotId) : undefined;
  territory.defenderBotId = undefined;
  territory.defenseMissingSince = undefined;
  territory.defenseLastMoveAt = undefined;
  territory.defenseLastPosition = undefined;
  if (defender?.bot) {
    if (stabilityDiagnosticsEnabled) console.info(`TERRITORY_DEFENDER territory=${territory.definition.id} state=released`);
    const wasTemporary = defender.bot.defenseSpawned === true;
    defender.bot.defenseTerritoryId = undefined;
    defender.bot.defenseTargetId = undefined;
    defender.bot.defenseReleaseAt = undefined;
    defender.bot.defenseSpawned = false;
    clearHunterCombat(defender, defender.bot);
    if (wasTemporary) removeBot(defender.pilotId);
    else if(defender.bot.opponent) defender.bot.opponent=createOpponent({...defender.bot.opponent.definition,level:'MEDIUM',behavior:'pursuit'});
  }
}

function logMissingTerritoryDefense(territory: TerritoryRuntime, attackerId: string, reason: string, now: number): void {
  if (!stabilityDiagnosticsEnabled) return;
  territory.defenseMissingSince ??= now;
  if (now - territory.defenseMissingSince < 5_000 || now - (territory.defenseLastDiagnosticAt ?? 0) < 5_000) return;
  territory.defenseLastDiagnosticAt = now;
  console.warn(`TERRITORY_DEFENSE_MISSING territory=${territory.definition.id} reason=${reason}`);
}

function updateTerritoryDefense(territory: TerritoryRuntime, attackerId: string | undefined, now: number): void {
  const cityId = territory.definition.cityId;
  const attacker = attackerId ? players.get(attackerId) : undefined;
  const activeAttacker = attacker && !attacker.isBot && attacker.cityId === cityId && attacker.lifeState === 'alive' ? attacker : undefined;
  if (!territory.controllerId || !activeAttacker || territory.controllerId === attackerId) {
    if (territory.defenseAttackerId && !territory.defenderBotId) territory.defenseAttackerId = undefined;
    const defender = territory.defenderBotId ? players.get(territory.defenderBotId)?.bot : undefined;
    if (defender && now < (defender.defenseReleaseAt ?? 0)) return;
    releaseTerritoryDefender(territory);
    territory.defenseAttackerId = undefined;
    territory.defenseNotifiedOwnerId = undefined;
    territory.defenderLostForAttackerId = undefined;
    return;
  }
  const owner = players.get(territory.controllerId);
  if (!owner || owner.lifeState !== 'alive') territory.defenseNotifiedOwnerId = undefined;
  if (territory.defenseAttackerId !== attackerId) {
    territory.defenseAttackerId = attackerId;
    territory.defenseNotifiedOwnerId = undefined;
    territory.defenderLostForAttackerId = undefined;
  }
  if (owner && !owner.isBot && owner.cityId === cityId && owner.lifeState === 'alive' && territory.defenseNotifiedOwnerId !== territory.controllerId) {
    sendToPlayer(territory.controllerId, {
      type: 'territoryNotice', territoryId: territory.definition.id, kind: 'underAttack', attackerName: activeAttacker.publicAlias ?? activeAttacker.displayName,
    });
    territory.defenseNotifiedOwnerId = territory.controllerId;
  }
  const humanOwnerNearby = owner && !owner.isBot && owner.lifeState === 'alive' && owner.cityId === cityId &&
    isTerritoryActive(territory.controllerId, owner, now) && now - owner.lastFireAt < 4_000 &&
    Math.hypot(owner.position.x - activeAttacker.position.x, owner.position.y - activeAttacker.position.y, owner.position.z - activeAttacker.position.z) <=
      Math.min(territoryDefenderOwnerRange, COMBAT_RANGE);
  if (humanOwnerNearby && !territory.defenderBotId) { territory.defenseMissingSince = undefined; return; }

  let defender = territory.defenderBotId ? players.get(territory.defenderBotId) : undefined;
  if (!defender?.bot || defender.lifeState !== 'alive' || defender.bot.defenseTerritoryId !== territory.definition.id) {
    if (defender && defender.lifeState !== 'alive') territory.defenderLostForAttackerId = attackerId;
    if (defender?.bot && defender.bot.defenseTerritoryId === territory.definition.id) {
      const wasTemporary = defender.bot.defenseSpawned === true;
      defender.bot.defenseTerritoryId = undefined;
      defender.bot.defenseTargetId = undefined;
      defender.bot.defenseReleaseAt = undefined;
      defender.bot.defenseSpawned = false;
      territory.defenderBotId = undefined;
      if (wasTemporary) removeBot(defender.pilotId);
    else if(defender.bot.opponent) defender.bot.opponent=createOpponent({...defender.bot.opponent.definition,level:'MEDIUM',behavior:'pursuit'});
    }
    territory.defenderBotId = undefined;
    defender = undefined;
  }
  if (!defender && territory.defenderLostForAttackerId === attackerId) {
    logMissingTerritoryDefense(territory, attackerId!, 'defender_destroyed', now);
    return;
  }
  const pursuerCap = currentHeat(attackerId!, now).level >= 4 || cityEvents.get(cityId)?.wantedPlayerId === attackerId ? 2 : 1;
  const pursuing = [...players.values()].filter((pilot) => pilot.isBot && pilot.cityId === cityId && pilot.lifeState === 'alive' &&
    !pilot.bot?.journeyAttemptId &&
    pilot.bot !== undefined && pilot.bot.combatTargetId === attackerId && isHunterCombatPhase(pilot.bot.phase));
  if (!defender) {
    // An existing Hunter already consumes the pursuer slot. Make that Hunter
    // the explicit defender instead of silently refusing territory defense.
    defender = pursuing.find((pilot) => !pilot.bot?.defenseTerritoryId);
    if (!defender && pursuing.length >= pursuerCap) {
      logMissingTerritoryDefense(territory, attackerId!, 'pursuer_cap_other_territory', now);
      return;
    }
    if (!defender) {
      const candidate = [...players.values()]
        .filter((pilot) => pilot.isBot && pilot.cityId === cityId && pilot.lifeState === 'alive' && pilot.bot &&
          !pilot.bot.journeyAttemptId &&
          !pilot.bot.defenseTerritoryId && !isHunterCombatPhase(pilot.bot.phase) &&
          pilot.position.y - botTerrainHeight(cityId, pilot.position.x, pilot.position.z) >= botCombatClearance)
        .sort((a, b) => Math.hypot(a.position.x - territory.definition.center.x, a.position.z - territory.definition.center.z) -
          Math.hypot(b.position.x - territory.definition.center.x, b.position.z - territory.definition.center.z))[0];
      defender = candidate;
    }
    if (!defender) {
      const cityBots = [...players.values()].filter((pilot) => pilot.isBot && !pilot.airAssaultId && !pilot.soloExploreMode && !pilot.portalTransit && pilot.cityId === cityId && !pilot.bot?.journeyLeader);
      if (cityBots.length >= maxBotsIncludingTemporaryDefenders) {
        const humans = [...players.values()].filter((pilot) => !pilot.isBot && !pilot.airAssaultId && !pilot.soloExploreMode && !pilot.portalTransit && pilot.cityId === cityId);
        const replaceable = cityBots
          .filter((pilot) => pilot.bot && !pilot.bot.journeyAttemptId && !pilot.bot.defenseTerritoryId && !isHunterCombatPhase(pilot.bot.phase) &&
            !territoryStates(cityId).some((state) => state.controllerId === pilot.pilotId))
          .sort((a, b) => {
            const nearest = (pilot: PlayerState) => Math.min(...humans.map((human) =>
              Math.hypot(pilot.position.x - human.position.x, pilot.position.z - human.position.z)));
            return nearest(b) - nearest(a);
          })[0];
        if (replaceable) removeBot(replaceable.pilotId);
      }
      if ([...players.values()].filter((pilot) => pilot.isBot && !pilot.airAssaultId && !pilot.soloExploreMode && !pilot.portalTransit && pilot.cityId === cityId && !pilot.bot?.journeyLeader).length < maxBotsIncludingTemporaryDefenders) {
        const id = createBot(cityId, { territory: territory.definition, attacker: activeAttacker });
        defender = players.get(id);
      }
    }
    if (!defender?.bot) {
      logMissingTerritoryDefense(territory, attackerId!, 'temporary_defender_cap', now);
      return;
    }
    territory.defenderBotId = defender.pilotId;
    territory.defenseLastMoveAt = now;
    territory.defenseLastPosition = { x: defender.position.x, z: defender.position.z };
    defender.bot.opponent = createOpponent({ aircraft:defender.aircraftType,level:'HARD',cityId:defender.cityId,position:defender.position,rotation:defender.rotation,speed:Math.min(defender.bot.speed,aircraftFlightEnvelope[defender.aircraftType].maxSpeed),health:defender.health,behavior:'defend' });
    defender.bot.defenseTerritoryId = territory.definition.id;
    defender.bot.defenseTargetId = attackerId;
    beginHunterApproach(defender, defender.bot, attackerId!, activeAttacker, now);
    sendToPlayer(attackerId!, { type: 'territoryNotice', territoryId: territory.definition.id, kind: 'defenderInbound' });
    if (stabilityDiagnosticsEnabled) console.info(`TERRITORY_DEFENDER territory=${territory.definition.id} state=approach`);
  }
  if (defender.bot!.defenseTargetId !== attackerId || !isHunterCombatPhase(defender.bot!.phase) || defender.bot!.combatTargetId !== attackerId) {
    defender.bot!.defenseTargetId = attackerId;
    beginHunterApproach(defender, defender.bot!, attackerId!, activeAttacker, now);
  }
  defender.bot!.defenseReleaseAt = now + territoryDefenderReleaseMs;
  if (!territory.defenseLastPosition || Math.hypot(defender.position.x - territory.defenseLastPosition.x, defender.position.z - territory.defenseLastPosition.z) >= 50) {
    territory.defenseLastPosition = { x: defender.position.x, z: defender.position.z };
    territory.defenseLastMoveAt = now;
  }
  if (now - (territory.defenseLastMoveAt ?? now) >= 5_000) {
    territory.defenseMissingSince ??= territory.defenseLastMoveAt;
    logMissingTerritoryDefense(territory, attackerId!, 'defender_not_moving', now);
  }
  else territory.defenseMissingSince = undefined;
}

const captureCompetitions = new Map<string, CaptureCompetition>();
const captureOwnerColors = ['#ef5350','#f6a623','#a777ef','#4d8ffa','#f06eaa','#a4cc3b'];
function ensureCaptureCompetition(playerId: string, attempt: JourneyAttempt): CaptureCompetition | undefined {
  const pilot = players.get(playerId);
  const mission = journeyCompetitiveCaptureMission(attempt.missionId);
  if (!pilot || !mission) return undefined;
  const queuedDeparture = mission.id === journeyDallasTerritoryDomination01.id;
  const airborneRivals = mission.opponentCount > 0 && !queuedDeparture;
  let state = captureCompetitions.get(attempt.attemptId);
  if (!state) {
    state = attempt.captureFlight?.competition && structuredClone(attempt.captureFlight.competition);
    if (state && queuedDeparture && attempt.status === 'APPROACH' && state.departurePending === undefined) state = undefined;
    const previous = state;
    const levelForSlot = (slot: number) => slot < mission.owners.length
      ? mission.guardianLevel : mission.hunterLevels[slot - mission.owners.length]!;
    if (state && (state.opponents.length !== mission.opponentCount ||
      state.opponents.some(enemy => !enemy.role) ||
      mission.territoryIds.some(id => !state!.territories.some(territory => territory.id === id)))) state = undefined;
    if (!state) {
      const opponents = Array.from({length:mission.opponentCount}, (_,slot): CaptureOpponent => {
        const territory = territoriesForCity('dallas').find(item => item.id === mission.territoryIds[slot % mission.territoryIds.length])!;
        const angle = Math.random() * Math.PI * 2;
        const point = keepDallasEscortInside({x:territory.center.x+Math.sin(angle)*3500,z:territory.center.z+Math.cos(angle)*3500},400);
        const aircraft = mission.owners[slot]?.aircraft ?? 'fighter';
        const speed = aircraftFlightEnvelope[aircraft].maxSpeed * .6;
        return {id:`bot:journey:${attempt.attemptId}:capture:${slot}`,aircraft,level:levelForSlot(slot),
          position:{...point,y:botSafeFloor('dallas',point.x,point.z,journeyAceClearance)+300},
          rotation:{x:0,y:angle,z:0},velocity:{x:-Math.sin(angle)*speed,y:0,z:-Math.cos(angle)*speed},
          health:maxHealthForAircraft(aircraft, { isBot: true }),goal:slot%mission.territoryIds.length,name:('opponentNames' in mission?mission.opponentNames[slot]:undefined)??mission.owners[slot]?.name??`FIREHAWK HUNTER ${slot-mission.owners.length+1}`,role:slot<mission.owners.length?'owner' as const:'attacker' as const};
      });
      state = newCaptureCompetition(opponents,Date.now(),mission.territoryIds);
      if (queuedDeparture) {
        state.departurePending = true;
        state.departureOrigin = {...pilot.position};
        for (const [slot, enemy] of opponents.entries()) {
          const pose = territoryDeparturePose(slot, 0, state.departureOrigin);
          enemy.position = pose.position; enemy.rotation = pose.rotation; enemy.velocity = pose.velocity;
          enemy.runwayStart = true;
        }
      }
      state.territories.forEach((territory, index) => {
        const owner = mission.owners[index];
        if (owner && owner.initiallyOwned !== false) territory.ownerId = opponents[index]!.id;
        // Preserve the pilot's progress when resuming a prior capture-only layout.
        if (mission.opponentCount > 0 && (!airborneRivals || previous?.opponents.length)) return;
        const saved = previous?.territories.find(item => item.id === territory.id);
        if (saved?.ownerId === 'pilot' ||
            (mission.id === journeyDallasTerritoryDefense01.id && !previous &&
             territory.id === mission.territoryId && attempt.captureMs >= mission.defenseDurationMs)) {
          territory.ownerId = 'pilot';
        } else if (saved?.capturingId === 'pilot') {
          territory.capturingId = 'pilot';
          territory.captureMs = Math.min(saved.captureMs, mission.captureDurationMs);
        }
      });
    }
    // Discard territory IDs outside the current requirement on restored attempts.
    state.territories = state.territories.filter(territory => mission.territoryIds.some(candidate=>candidate===territory.id));
    for (const [slot, enemy] of state.opponents.entries()) {
      enemy.goal %= mission.territoryIds.length;
      enemy.level = levelForSlot(slot);
    }
    if (mission.id === journeyDallasCapture01.id) {
      // Restore older M1 saves with the current guardian and the same health fraction.
      const guardian = state.opponents[0]!;
      const { aircraft } = mission.owners[0];
      if (guardian.aircraft !== aircraft) {
        guardian.health = Math.ceil(guardian.health * maxHealthForAircraft(aircraft, { isBot: true }) / maxHealthForAircraft(guardian.aircraft, { isBot: true }));
        guardian.aircraft = aircraft;
      }
    }
    if (airborneRivals && (!state.departureOrigin || state.departurePending)) {
      const origin = state.departureOrigin ?? pilot.position;
      const airborneAt = territoryDepartureTakeoffMs + (state.opponents.length - 1) * territoryDeparture.spacingMs
        + territoryDeparture.rollMs + territoryDeparture.clearMs;
      for (const [slot, enemy] of state.opponents.entries()) {
        const pose = territoryDeparturePose(slot, airborneAt, origin);
        pose.position.y = Math.max(pose.position.y, botSafeFloor('dallas', pose.position.x, pose.position.z, journeyAceClearance));
        enemy.position = pose.position; enemy.rotation = pose.rotation; enemy.velocity = pose.velocity;
        enemy.runwayStart = false;
      }
      state.departureOrigin = {...origin};
      state.departurePending = false;
    }
    if (airborneRivals || queuedDeparture) enforceCaptureAssignments(state);
    // Never credit time spent paused, disconnected or restarting the server.
    state.updatedAt = Date.now();
    for(const enemy of state.opponents)if(enemy.health<=0)enemy.respawnUpdatedAt=state.updatedAt;
    captureCompetitions.set(attempt.attemptId,state);
  }
  for (const [slot,enemy] of state.opponents.entries()) {
    const name = 'opponentNames' in mission ? mission.opponentNames[slot] : undefined;
    if (name) enemy.name = name;
    if (enemy.health <= 0) continue;
    const existing = players.get(enemy.id);
    if (existing?.bot?.journeyAttemptId === attempt.attemptId) {
      existing.bot.journeyTargetPlayerId = playerId;
      if (name) existing.displayName = name;
      continue;
    }
    createBot('dallas',undefined,{attemptId:attempt.attemptId,targetPlayerId:playerId,target:pilot,captureOpponent:enemy,captureSlot:slot});
  }
  return state;
}
function reviveTerritoryHoldOpponent(playerId:string,pilot:PlayerState,attempt:JourneyAttempt,enemy:CaptureOpponent,slot:number):void {
  const airport=cityAirports.dallas.find(item=>item.id==='dfw')!;
  const along=airport.runwayLength*.3;
  enemy.position={x:airport.x+Math.sin(airport.heading)*along,y:botRunwayHeight('dallas',airport.x,airport.z)+1.2,z:airport.z+Math.cos(airport.heading)*along};
  enemy.rotation={x:0,y:airport.heading,z:0};enemy.velocity={x:0,y:0,z:0};
  enemy.health=maxHealthForAircraft(enemy.aircraft, { isBot: true });enemy.runwayStart=true;enemy.respawnRemainingMs=undefined;enemy.provokedUntil=undefined;
  if(players.has(enemy.id))removeBot(enemy.id);
  createBot('dallas',undefined,{attemptId:attempt.attemptId,targetPlayerId:playerId,target:pilot,captureOpponent:enemy,captureSlot:slot});
}

/** Commit the rivals' airborne runway departure once at GO. */
function completeDominationDepartures(playerId: string, attempt: JourneyAttempt): void {
  if (attempt.missionId !== journeyDallasTerritoryDomination01.id || attempt.status !== 'RACING') return;
  const state = captureCompetitions.get(attempt.attemptId);
  if (!state?.departurePending || !state.departureOrigin) return;
  for (const [slot, enemy] of state.opponents.entries()) {
    if (enemy.health <= 0) continue;
    const pose = territoryDeparturePose(slot, territoryDepartureDurationMs, state.departureOrigin);
    enemy.position = pose.position; enemy.rotation = pose.rotation; enemy.velocity = pose.velocity; enemy.runwayStart = false;
    const live = players.get(enemy.id);
    if (!live?.bot) continue;
    live.position = {...pose.position}; live.rotation = {...pose.rotation}; live.velocity = {...pose.velocity};
    live.bot.phase = 'cruise'; live.bot.speed = Math.hypot(pose.velocity.y, pose.velocity.z);
    sendToPlayer(playerId, botStateMessage(enemy.id, live, 'playerState'));
  }
  state.departurePending = false;
}

function captureCompetitionSnapshot(playerId: string, attempt: JourneyAttempt) {
  const colors = attempt.missionId === journeyDallasTerritoryDomination01.id ? journeyDallasTerritoryDomination01.ownershipColors : undefined;
  const state = captureCompetitions.get(attempt.attemptId) ?? attempt.captureFlight?.competition;
  const mission = journeyCompetitiveCaptureMission(attempt.missionId)!;
  return mission.territoryIds.map(id => {
    const territory = state?.territories.find(item => item.id === id);
    const slot = state?.opponents.findIndex(enemy => enemy.id === territory?.ownerId) ?? -1;
    return {id,controllerId:territory?.ownerId === 'pilot' ? playerId : territory?.ownerId,
      controllerName:territory?.ownerId === 'pilot' ? players.get(playerId)?.displayName : territory?.ownerId ? players.get(territory.ownerId)?.displayName ?? state?.opponents[slot]?.name : undefined,
      ownerColor:territory?.ownerId === 'pilot' ? colors?.pilot ?? '#35e0b7' : slot>=0 ? (colors?.opponents ?? captureOwnerColors)[slot] : undefined,
      capturingPlayerId:territory?.capturingId==='pilot'?playerId:territory?.capturingId,
      captureProgress:Math.min(100,(territory?.captureMs??0)*100/mission.captureDurationMs),
      contested:territory?.contested??false};
  });
}
function updateCompetitiveCapture(playerId: string, player: PlayerState, attempt: JourneyAttempt, now: number): void {
  const state = ensureCaptureCompetition(playerId,attempt);
  const mission = journeyCompetitiveCaptureMission(attempt.missionId)!;
  if (!state || pausedJourneyAttempts.has(attempt.attemptId) || attempt.pausedAt !== null) return;
  if (state.departurePending) completeDominationDepartures(playerId, attempt);
  if (attempt.deadlineAt !== null && now >= attempt.deadlineAt) { failPlayerJourney(playerId,'TIME_UP',now); return; }
  const definitions = territoriesForCity('dallas').filter(item => journeyCompetitiveCaptureMission(attempt.missionId)!.territoryIds.some(candidate=>candidate===item.id));
  const fresh = player.cityId === mission.cityId && player.lifeState==='alive' && player.health>0 && hasOpenPlayerSocket(playerId) && player.hasRespawnTransform && !player.portalTransit && now-player.lastAcceptedTransformAt<=800 &&
    now-player.lastStateAt<=1500 && player.lastAcceptedTransformAt>(player.journeyDefenseRejectedAt??0);
  const eligibleTerritory = (position: Vector3, velocity: Vector3, airborne: boolean) => definitions.find(territory =>
    territoryCaptureFlightEligible(territory,position,botTerrainHeight('dallas',position.x,position.z),Math.hypot(velocity.x,velocity.y,velocity.z),airborne,Infinity))?.id;
  const actors: CaptureActor[] = [{id:'pilot',alive:player.lifeState==='alive'&&player.health>0,
    insideTerritoryId:landingFlightState.get(playerId)?.airborne===true && player.lastAcceptedPosition.y>botTerrainHeight('dallas',player.lastAcceptedPosition.x,player.lastAcceptedPosition.z)
      ? definitions.find(territory=>territoryContains(territory,player.lastAcceptedPosition))?.id : undefined,
    territoryId:fresh?eligibleTerritory(player.lastAcceptedPosition,player.velocity,landingFlightState.get(playerId)?.airborne===true):undefined}];
  for (const enemy of state.opponents) {
    const live = players.get(enemy.id);
    if (live?.lifeState === 'alive' && live.health > 0) {
      enemy.position={...live.position};enemy.rotation={...live.rotation};enemy.velocity={...live.velocity};enemy.health=live.health;
      enemy.runwayStart=live.bot?.phase==='taxi'||live.bot?.phase==='takeoff';
      const territoryId=eligibleTerritory(live.position,live.velocity,true);
      const holdSlot=state.opponents.indexOf(enemy);
      actors.push({id:enemy.id,alive:true,
        insideTerritoryId:enemy.role==='owner'&&!enemy.runwayStart&&territoryContains(definitions.find(item=>item.id===mission.territoryIds[holdSlot])!,live.position)?mission.territoryIds[holdSlot]:undefined,
        territoryId:enemy.role==='attacker'||enemy.runwayStart||territoryId!==mission.territoryIds[holdSlot]?undefined:territoryId});
    } else {
      if (advanceCaptureRespawn(enemy, now, fresh, captureRespawnDelay(mission, enemy))) {
        reviveTerritoryHoldOpponent(playerId,player,attempt,enemy,state.opponents.indexOf(enemy));continue;
      }
      enemy.health=0;actors.push({id:enemy.id,alive:false,territoryId:undefined});
    }
  }
  if (!fresh) state.updatedAt=now;
  advanceCaptureCompetition(state, actors, now, true, true, mission.captureDurationMs);
  const saved = attempt.captureFlight?.competition;
  if (now-(attempt.captureFlight?.updatedAt??0)>=1000 || !saved ||
      state.territories.some((territory,index)=>territory.ownerId!==saved.territories[index]?.ownerId) ||
      state.opponents.some((enemy,index)=>(enemy.health<=0) !== ((saved.opponents[index]?.health??0)<=0)))
    checkpointJourneyCapture(playerId,attempt.attemptId,now);
  const updated = journeyStore.advanceTerritoryCapture(player.pilotId,attempt.attemptId,fresh,now,false,state);
  if (updated) {
    sendJourneyState(playerId,updated);
    if (updated.status === 'COMPLETED') {
      sendProfile(playerId,profileStore.getOrCreate(player.pilotId,player.displayName),undefined,undefined,journeyCompetitiveCaptureMission(updated.missionId)!.name);
      removeJourneyHunter(updated);
    }
  }
}

function checkpointJourneyCapture(playerId:string,attemptId:string,now:number):void {
  const player=players.get(playerId),attempt=player&&journeyStore.activeSnapshot(player.pilotId,attemptId);
  const mission = journeyCompetitiveCaptureMission(attempt?.missionId);
  if(!player||!attempt||!player.hasRespawnTransform||!mission||attempt.pausedAt!==null)return;
  const competition = captureCompetitions.get(attemptId);
  // A pause or failure can occur between ticks. Save the remaining time at that instant.
  if (competition && attempt.status === 'RACING') {
    for (const enemy of competition.opponents) {
      if (enemy.health <= 0) advanceCaptureRespawn(enemy, now, now - player.lastAcceptedTransformAt <= 800, captureRespawnDelay(mission, enemy));
    }
  }
  journeyStore.saveCaptureFlight(player.pilotId,attemptId,{position:{...player.lastAcceptedPosition},rotation:{...player.rotation},velocity:{...player.velocity},health:player.health,boostReserve:player.boostReserve,updatedAt:now,competition});
}

function updateJourneyTerritoryCapture(now: number): void {
  for (const [playerId, attemptId] of playerJourneyAttempts) {
    const player = players.get(playerId);
    if (!player) continue;
    const attempt = journeyStore.activeSnapshot(player.pilotId, attemptId);
    const mission=journeyTerritoryCaptureMission(attempt?.missionId);
    if (!attempt||!mission||attempt.status!=='RACING')continue;
    if (journeyCompetitiveCaptureMission(mission.id)) { updateCompetitiveCapture(playerId,player,attempt,now); continue; }
    const target=territoriesForCity(mission.cityId).find(item=>item.id===journeyCaptureTerritoryId(mission.id,attempt.captureStage));
    if(!target)continue;
    // M05 captures throughout the territory column, with no upper altitude limit.
    const eligible = hasOpenPlayerSocket(playerId) && !pausedJourneyAttempts.has(attemptId) &&
      player.cityId === mission.cityId && player.lifeState === 'alive' && player.health > 0 &&
      player.hasRespawnTransform && !player.portalTransit && now - player.lastStateAt <= 1500 &&
      territoryCaptureFlightEligible(target, player.lastAcceptedPosition, botTerrainHeight(player.cityId,
        player.lastAcceptedPosition.x, player.lastAcceptedPosition.z),
        Math.hypot(player.velocity.x, player.velocity.y, player.velocity.z), landingFlightState.get(playerId)?.airborne === true, Infinity);
    const outsideTerritory = hasOpenPlayerSocket(playerId) && now - player.lastStateAt <= 1500 &&
      Number.isFinite(player.lastAcceptedPosition.x) && Number.isFinite(player.lastAcceptedPosition.z) &&
      !territoryContains(target, player.lastAcceptedPosition);
    const updated = journeyStore.advanceTerritoryCapture(player.pilotId, attemptId, eligible, now, outsideTerritory);
    if (updated && (updated.captureMs !== attempt.captureMs || updated.captureStage !== attempt.captureStage || updated.status !== attempt.status)) sendJourneyState(playerId, updated);
  }
}

function updateTerritories(now: number): void {
  updateJourneyTerritoryCapture(now);
  for (const cityId of cityIds) {
    const cityTerritories = territoryStates(cityId);
    const definitions = cityTerritories.map((territory) => territory.definition);
    for (const [playerId, player] of players) {
      if (player.cityId !== cityId || player.skyDuelMode || player.airAssaultId || player.soloExploreMode || player.portalTransit) continue;
      const linkedAttempt = playerJourneyAttempts.get(playerId);
      if (player.bot?.journeyCaptureSlot !== undefined || player.bot?.journeyTerritoryDefense || linkedAttempt && [journeyDallasCaptureThree01.id,journeyDallasTerritoryHold01.id,journeyDallasTerritoryDomination01.id,journeyDallasCapture01.id,journeyDallasTerritoryDefense01.id].includes(journeyStore.activeSnapshot(player.pilotId,linkedAttempt)?.missionId as typeof journeyDallasCapture01.id)) continue;
      if (!player.hasRespawnTransform) {
        player.territoryIds.clear();
        continue;
      }
      const membership = territoryMembershipTransition(player.territoryIds, definitions, player.position);
      for (const territoryId of membership.entered) {
        sendToPlayer(playerId, { type: 'territoryNotice', territoryId, kind: 'enter' });
      }
      for (const territoryId of membership.exited) {
        sendToPlayer(playerId, { type: 'territoryNotice', territoryId, kind: 'exit' });
      }
      player.territoryIds = membership.current;
    }
    const activePlayers = [...players.entries()].filter(([playerId, player]) => {
      const attemptId = playerJourneyAttempts.get(playerId);
      if (attemptId && pausedJourneyAttempts.has(attemptId)) return false;
      // Linked mission attempts never contribute to persistent territory ownership,
      // including while its completion or failure screen is still open.
      const missionId = attemptId ? journeyStore.activeSnapshot(player.pilotId, attemptId)?.missionId : undefined;
      if (missionId === journeyDallasMostWantedSurvival01.id || journeyCompetitiveCaptureMission(missionId) || missionId === journeyDallasTerritoryDefense01.id || missionId === journeyDallasCapture01.id || missionId === journeyDallas18.id || missionId === journeyDallas21.id) return false;
      return player.bot?.journeyCaptureSlot === undefined && !player.bot?.journeyTerritoryDefense && player.cityId === cityId && !player.skyDuelMode && !player.airAssaultId && !player.soloExploreMode && !player.portalTransit && !player.bot?.journeyLeader &&
        !missionFocusedPlayers.has(playerId) &&
        territoryCaptureAltitudeEligible(player) && isTerritoryActive(playerId, player, now);
    });
    const captureTerritoryByPlayer = new Map(activePlayers.map(([playerId, player]) => {
      const territoryId = primaryTerritoryAt(definitions, player.position)?.id;
      return [playerId, territoryId];
    }));
    let changed = false;
    let urgentChanged = false;
    let ownershipChanged = false;
    for (const territory of cityTerritories) {
      // A summoned defender is a combat threat, not a second capture
      // contributor; its arrival must not freeze the invader's progress.
      const inside = activePlayers.filter(([id, player]) => id !== territory.defenderBotId &&
        (!player.isBot || !territory.controllerId || now >= (territory.aiRecaptureBlockedUntil ?? 0)) &&
        captureTerritoryByPlayer.get(id) === territory.definition.id);
      const humansInside = inside.filter(([, pilot]) => !pilot.isBot);
      const intruder = territory.controllerId ? humansInside.find(([id]) => id !== territory.controllerId)?.[0] : undefined;
      const previousDefenderId = territory.defenderBotId;
      updateTerritoryDefense(territory, intruder, now);
      if (territory.defenderBotId !== previousDefenderId) { changed = true; urgentChanged = true; }
      // Ambient AI and the summoned defender must not veto a human's capture.
      // Multiple opposing humans can still contest each other. With no humans,
      // retain the existing bot-only territory participation rule.
      const contenders = humansInside.length ? humansInside : inside;
      const contested = contenders.length > 1;
      if (territory.contested !== contested) {
        territory.contested = contested;
        changed = true;
        urgentChanged = true;
      }
      if (contested) {
        for (const [playerId] of inside) {
          if (now - (territory.lastContestedHeatAt.get(playerId) ?? 0) >= 15_000) {
            territory.lastContestedHeatAt.set(playerId, now);
            addHeat(playerId, 2, now);
          }
        }
        continue;
      }
      const contributor = contenders[0];
      if (!contributor) {
        if (territory.capturingPlayerId) { territory.capturingPlayerId = undefined; territory.captureProgress = 0; changed = true; urgentChanged = true; }
        continue;
      }
      const [playerId] = contributor;
      if (territory.controllerId === playerId) {
        if (territory.capturingPlayerId) { territory.capturingPlayerId = undefined; territory.captureProgress = 0; changed = true; urgentChanged = true; }
        if (now - territory.lastRewardAt >= territoryControlRewardMs) {
          territory.lastRewardAt = now;
          awardTerritory(playerId, territory, 'control', now);
        }
        continue;
      }
      if (territory.capturingPlayerId !== playerId) {
        territory.capturingPlayerId = playerId;
        territory.captureProgress = 0;
        changed = true;
        urgentChanged = true;
      }
      const defender = territory.defenderBotId ? players.get(territory.defenderBotId) : undefined;
      const owner = territory.controllerId ? players.get(territory.controllerId) : undefined;
      const ownerDefending = owner && !owner.isBot && owner.cityId === cityId && owner.lifeState === 'alive' &&
        isTerritoryActive(territory.controllerId!, owner, now) && now - owner.lastFireAt < 4_000 &&
        Math.hypot(owner.position.x - contributor[1].position.x, owner.position.y - contributor[1].position.y, owner.position.z - contributor[1].position.z) <=
          Math.min(territoryDefenderOwnerRange, COMBAT_RANGE);
      const defenderActive = defender?.lifeState === 'alive' && defender.bot?.defenseTerritoryId === territory.definition.id &&
        defender.bot.defenseTargetId === playerId;
      const captureLimit = territory.controllerId && (defenderActive || ownerDefending) ? 95 : 100;
      territory.captureProgress = Math.min(captureLimit, territory.captureProgress + territoryCaptureProgress(territory.definition, territoryTickMs));
      changed = true;
      if (territory.captureProgress >= 100) {
        releaseTerritoryDefender(territory);
        territory.defenseAttackerId = undefined;
        territory.defenderLostForAttackerId = undefined;
        territory.controllerId = playerId;
        territory.aiRecaptureBlockedUntil = !contributor[1].isBot ? now + territoryAiRecaptureGraceMs : undefined;
        ownershipChanged = true;
        territory.capturingPlayerId = undefined;
        territory.lastRewardAt = now;
        awardTerritory(playerId, territory, 'capture', now);
        missionSignal(playerId, { type: 'territoryCapture', at: now, territoryId: territory.definition.id });
        sendToPlayer(playerId, { type: 'territoryNotice', territoryId: territory.definition.id, kind: 'captured' });
        changed = true;
        urgentChanged = true;
      }
    }
    if (changed) broadcastTerritories(cityId, now, urgentChanged);
    if (ownershipChanged) tickMissions(now);
  }
}

function expireChaos(now: number): void {
  for (const [playerId, state] of playerChaos) {
    if (now - state.lastAt < 10_000) continue;
    playerChaos.delete(playerId);
  }
}

function createCityEvent(cityId: CityId, now: number, forced?: ChaosQaEvent): CityEvent | undefined {
  const templates = eventTemplatesForCity(cityId);
  if (!templates.length) return undefined;
  const forcedSpec = forced ? qaEventSpec(forced) : undefined;
  const previousType = lastEventTypes.get(cityId);
  const candidates = templates.filter((template) => template.type !== previousType);
  const hasHighHeatPilot = cityId === 'dallas' && [...players.entries()].some(([playerId, player]) => player.cityId === cityId && currentHeat(playerId, now).level >= 4);
  const weighted = (choices: readonly CityEventTemplate[]): CityEventTemplate | undefined => {
    const total = choices.reduce((sum, choice) => sum + (choice.weight ?? (choice.rarity === 'rare' ? 5 : 100)), 0);
    let pick = Math.random() * total;
    for (const choice of choices) { pick -= choice.weight ?? (choice.rarity === 'rare' ? 5 : 100); if (pick <= 0) return choice; }
    return choices[choices.length - 1];
  };
  const template = forcedSpec
    ? templates.find((candidate) => candidate.type === forcedSpec.type)
    : hasHighHeatPilot && candidates.some((candidate) => candidate.type === 'mostWanted') && Math.random() < 0.65
      ? candidates.find((candidate) => candidate.type === 'mostWanted')
      : weighted(candidates) ?? templates[0];
  if (!template) return undefined;
  lastEventTypes.set(cityId, template.type);
  const activeAt = now + randomBetween(eventAvailableMinMs, eventAvailableMaxMs);
  const event: CityEvent = {
    id: randomUUID(), cityId, type: template.type, lifecycle: 'available', createdAt: now,
    activeAt, expiresAt: activeAt + eventActiveMs,
    cooldownUntil: 0, objective: { ...template.objective }, route: template.route?.map((point) => ({ ...point })) ?? [],
    routeSpeed: template.routeSpeed ?? 0, eventRouteIds: [...(template.eventRouteIds ?? [])], eventAircraftType: template.eventAircraftType, eventCombatMode: template.eventCombatMode,
    participants: new Set(), progress: new Map(), rewardsGiven: new Set(), damageContribution: new Map(), rare: template.rarity === 'rare', bossHealth: template.bossHealth, bossMaxHealth: template.bossHealth, riskRadius: isRiskEvent(template.type) ? 900 : 260,
    goldenDrop: forcedSpec?.goldenDrop ?? (template.type === 'supplyDrop' && Math.random() < 0.06),
    qaShortTimer: forced !== undefined,
    riskMode: template.type === 'stormLanding' ? 'storm' : forcedSpec?.riskMode,
    targetAirportId: template.targetAirportId,
    pickupAirportId: template.pickupAirportId,
    lastBroadcastAt: 0,
  };
  cityEvents.set(cityId, event);
  broadcastEvent(event);
  return event;
}

function setEventTerminal(event: CityEvent, lifecycle: Extract<DynamicEventLifecycle, 'completed' | 'failed'>, now: number): void {
  if (event.lifecycle !== 'active') return;
  event.lifecycle = lifecycle;
  event.cooldownUntil = now + eventTerminalMs;
  broadcastEvent(event);
  for (const playerId of event.participants) {
    const player = players.get(playerId);
    if (!isHumanPilot(player)) continue;
    if (progressionEnabled(player)) profileStore.finishChaosEvent(player.pilotId, event.id, lifecycle, { progress:event.progress.get(playerId) ?? 0 }, now);
    if (lifecycle === 'failed') recordAnalytics(playerId, 'chaos_event_failed', { source:event.type }, now);
  }
  // Winners have already completed their attempt through the shared event
  // signal. Everyone else needs a fresh attempt for a later event.
  for (const [playerId, player] of players) {
    if (!isHumanPilot(player) || player.cityId !== event.cityId) continue;
    const active = profileStore.missionState(player.pilotId, player.cityId)?.active;
    const mission = active && missionForCity(player.cityId, active.missionId);
    if (!active || mission?.type !== 'event' || mission.requirements.eventType !== event.type) continue;
    const profile = profileStore.abandonMission(player.pilotId, player.cityId, active.attemptId);
    if (!profile) continue;
    sendProfile(playerId, profile);
    sendToPlayer(playerId, { type: 'missionFailed', missionId: mission.id, reason: lifecycle === 'failed' ? 'EVENT ENDED' : 'EVENT COMPLETED BY ANOTHER PILOT' });
    if (lifecycle === 'failed' && (['HARD', 'VERY HARD', 'EXTREME'].includes(mission.difficulty) || ['aceIntercept', 'vipEscort'].includes(event.type)) &&
        profileStore.recordFirehawkMissionFailure(player.pilotId, mission.id, now)) {
      sendToPlayer(playerId, { type: 'firehawkPromotionReady', missionId: mission.id });
    }
  }
}

function distanceToEventObjective(player: PlayerState, event: CityEvent): number {
  return Math.hypot(player.position.x - event.objective.x, player.position.y - event.objective.y, player.position.z - event.objective.z);
}

function activateEvent(event: CityEvent, now: number): void {
  event.lifecycle = 'active';
  event.activeAt = now;
  const qaDuration = ['stormLanding','fogApproach','cargoRush','soloAirportSprint'].includes(event.type) ? 120_000 : 20_000;
  event.expiresAt = now + (event.qaShortTimer ? qaDuration : (eventTemplateFor(event)?.durationMs ?? eventActiveMs));
  event.objective = eventRoutePosition(event, now);
  if (isRiskEvent(event.type) && !event.riskMode) {
    event.riskMode = event.type === 'cityEmergency'
      ? 'storm'
      : (['storm', 'lowAltitude', 'highAltitude', 'downtownDanger'] as const)[Math.floor(Math.random() * 4)];
  }
  if (event.type === 'mostWanted') {
    // Do not announce a bounty until it has a connected, transformed, and
    // attackable real player behind it.
    if (!refreshMostWantedTarget(event, now)) return;
  }
  const template = eventTemplateFor(event);
  if (!template) {
    setEventTerminal(event, 'failed', now);
    return;
  }
  broadcastToCity(event.cityId, { type: 'eventAnnouncement', eventId: event.id, name: eventName(event), reward: 0, expiresAt: event.expiresAt });
  for (const [playerId, player] of players) if (isHumanPilot(player) && player.cityId === event.cityId) {
    recordAnalytics(playerId, 'chaos_moment_started', { source: event.type }, now);
    recordAnalytics(playerId, 'chaos_event_offered', { source: event.type }, now);
  }
  broadcastEvent(event);
}

function updateActiveEvent(event: CityEvent, now: number): void {
  const template = eventTemplateFor(event);
  if (!template) {
    setEventTerminal(event, 'failed', now);
    return;
  }
  if (event.type === 'emergencyEscort' || event.type === 'cargoConvoy' || event.type === 'vipEscort' || event.type === 'aceIntercept') event.objective = eventRoutePosition(event, now);
  if (event.type === 'mostWanted') {
    const previousTargetId = event.wantedPlayerId;
    if (!refreshMostWantedTarget(event, now)) return;
    if (event.wantedPlayerId !== previousTargetId) broadcastEvent(event);
    if (now >= event.expiresAt) {
      const bounty = bountyMultiplier(event);
      const survivor = players.get(event.wantedPlayerId!);
      if (survivor) recordMostWantedSurvival(event.wantedPlayerId!, event, now);
      awardEventPlayer(event, event.wantedPlayerId!, template.rewardScore * bounty, template.rewardCredits * bounty, 'BOUNTY SURVIVED');
      setEventTerminal(event, 'completed', now);
    }
    return;
  }

  if (event.type === 'aceIntercept') {
    if (now >= event.expiresAt) setEventTerminal(event, 'failed', now);
    return;
  }

  if (event.type === 'stormLanding' || event.type === 'fogApproach' || event.type === 'soloAirportSprint' || event.type === 'cargoRush') {
    if (event.type === 'cargoRush' && event.pickupAirportId) {
      const pickup = airportForCity(event.cityId, event.pickupAirportId);
      if (pickup) for (const playerId of event.participants) {
        const player = players.get(playerId);
        if (!player || player.cityId !== event.cityId || player.lifeState !== 'alive' || (event.progress.get(playerId) ?? 0) >= 1) continue;
        if (Math.hypot(player.position.x - pickup.x, player.position.z - pickup.z) <= 420) {
          const progress = advanceCargoRush({ eventType:event.type, lifecycle:event.lifecycle, progress:event.progress.get(playerId) ?? 0 }, true);
          event.progress.set(playerId, progress);
          if (isHumanPilot(player)) profileStore.updateChaosEventProgress(player.pilotId, event.id, progress);
          const destination = event.targetAirportId ? airportForCity(event.cityId, event.targetAirportId) : undefined;
          sendToPlayer(playerId, { type:'eventProgress', eventId:event.id, message:'CARGO LOADED', progress:1, target:destination ? { x:destination.x, z:destination.z } : undefined });
        }
      }
    }
    if (now >= event.expiresAt) setEventTerminal(event, 'failed', now);
    return;
  }

  if (event.type === 'vipEscort') {
    for (const [playerId, player] of players) {
      if (player.cityId === event.cityId && player.lifeState === 'alive' && distanceToEventObjective(player, event) <= 480) {
        event.participants.add(playerId);
        event.progress.set(playerId, event.progress.get(playerId) ?? 0);
      }
    }
    let completed = false;
    for (const playerId of event.participants) {
      const player = players.get(playerId);
      if (!player || player.cityId !== event.cityId || player.lifeState !== 'alive') continue;
      const checkpoint = Math.floor(event.progress.get(playerId) ?? 0);
      const point = event.route[Math.min(checkpoint, event.route.length - 1)];
      if (!point || Math.hypot(player.position.x - point.x, player.position.y - point.y, player.position.z - point.z) > 480) continue;
      event.progress.set(playerId, checkpoint + 1);
      if (checkpoint + 1 >= event.route.length) completed = true;
    }
    if (completed) {
      for (const playerId of event.participants) {
        const progress = event.progress.get(playerId) ?? 0;
        if (progress > 0) awardEventPlayer(event, playerId, Math.round(template.rewardScore * Math.min(1, 0.35 + progress / event.route.length * 0.65)), Math.round(template.rewardCredits * Math.min(1, 0.35 + progress / event.route.length * 0.65)), 'VIP ESCORT COMPLETE', progress >= event.route.length);
        if (progress >= event.route.length) missionSignal(playerId, { type: 'event', at: now, eventId: event.id, eventType: event.type, result: 'completed' });
      }
      setEventTerminal(event, 'completed', now);
    } else if (now >= event.expiresAt) setEventTerminal(event, 'failed', now);
    return;
  }

  if (isRiskEvent(event.type)) {
    for (const [playerId, player] of players) {
      if (player.cityId !== event.cityId || player.lifeState !== 'alive') continue;
      const horizontalDistance = Math.hypot(player.position.x - event.objective.x, player.position.z - event.objective.z);
      const altitudeValid = event.riskMode === 'highAltitude'
        ? player.position.y >= event.objective.y - 380
        : event.riskMode === 'lowAltitude'
          ? player.position.y <= event.objective.y + 160
          : true;
      const inside = horizontalDistance <= event.riskRadius && altitudeValid;
      const previous = event.progress.get(playerId) ?? 0;
      if (inside) {
        event.participants.add(playerId);
        event.progress.set(playerId, previous + eventTickMs / 1000);
        registerChaosAction(playerId, 'risk', now);
      } else if (previous >= 2) {
        const multiplier = Math.min(5, Math.max(1, Math.floor(previous / 3)));
        awardEventPlayer(event, playerId, template.rewardScore * multiplier, template.rewardCredits * multiplier, `RISK ZONE BANK x${multiplier}`, false);
      }
    }
    if (now >= event.expiresAt) setEventTerminal(event, 'completed', now);
    return;
  }

  // Routes and drops are opt-in by proximity as well as the compact JOIN
  // control. A player naturally entering the first Sky Rush gate is in.
  for (const [playerId, player] of players) {
    if (player.cityId !== event.cityId || player.lifeState !== 'alive') continue;
    if (distanceToEventObjective(player, event) <= (isGateEvent(event.type) ? 150 : 420)) {
      event.participants.add(playerId);
      event.progress.set(playerId, event.progress.get(playerId) ?? 0);
    }
  }

  let completedBy: string | undefined;
  for (const playerId of event.participants) {
    const player = players.get(playerId);
    if (!player || player.cityId !== event.cityId || player.lifeState !== 'alive') continue;
    const gateIndex = isGateEvent(event.type) ? Math.floor(event.progress.get(playerId) ?? 0) : 0;
    const objective = isGateEvent(event.type) ? event.route[Math.min(gateIndex, event.route.length - 1)] : event.objective;
    const withinObjective = Math.hypot(player.position.x - objective.x, player.position.y - objective.y, player.position.z - objective.z) <= (isGateEvent(event.type) ? 150 : 420);
    if (!withinObjective) continue;
    if (isGateEvent(event.type)) {
      const progress = gateIndex + 1;
      event.progress.set(playerId, progress);
      registerChaosAction(playerId, 'eventGate', now);
      if (progress >= event.route.length) completedBy = playerId;
    } else {
      const progress = (event.progress.get(playerId) ?? 0) + eventTickMs / 1000;
      event.progress.set(playerId, progress);
      if (progress >= (event.type === 'supplyDrop' ? 2 : 12)) completedBy = playerId;
    }
  }
  if (completedBy) {
    const goldenMultiplier = event.goldenDrop ? 2 : 1;
    awardEventPlayer(event, completedBy, template.rewardScore * goldenMultiplier, template.rewardCredits * goldenMultiplier, `${eventName(event)} WON`);
    if (event.type === 'goldenSkyRun') missionSignal(completedBy, { type: 'event', at: now, eventId: event.id, eventType: event.type, result: 'completed' });
    for (const playerId of event.participants) {
      if (playerId !== completedBy && (event.progress.get(playerId) ?? 0) > 1) awardEventPlayer(event, playerId, 80, 60, `${template.name} PARTICIPATION`, false);
    }
    event.winnerId = completedBy;
    setEventTerminal(event, 'completed', now);
    return;
  }
  if (now >= event.expiresAt) setEventTerminal(event, 'failed', now);
}

function updateDynamicEvents(now: number): void {
  for (const cityId of cityIds) {
    let event = cityEvents.get(cityId);
    if (!event) {
      createCityEvent(cityId, now);
      continue;
    }
    if (event.lifecycle === 'available' && now >= event.activeAt) activateEvent(event, now);
    else if (event.lifecycle === 'active') updateActiveEvent(event, now);
    else if ((event.lifecycle === 'completed' || event.lifecycle === 'failed') && now >= event.cooldownUntil) {
      event.lifecycle = 'cooldown';
      event.cooldownUntil = now + randomBetween(eventCooldownMinMs, eventCooldownMaxMs);
      broadcastEvent(event);
    } else if (event.lifecycle === 'cooldown' && now >= event.cooldownUntil) {
      cityEvents.delete(cityId);
      event = undefined;
    }
    if (event && now - event.lastBroadcastAt >= (event.type === 'aceIntercept' ? 100 : eventBroadcastMs)) broadcastEvent(event);
  }
  expireChaos(now);
}

function runChaosQaCommand(player: PlayerState, action: unknown, requestedEvent: unknown): void {
  if (!player.chaosQaEnabled || player.cityId !== 'dallas') return;
  const now = Date.now();
  const current = cityEvents.get(player.cityId);
  if (action === 'reset') {
    cityEvents.delete(player.cityId);
    broadcastToCity(player.cityId, { type: 'eventClear' });
    return;
  }
  if (action === 'end') {
    if (!current) return;
    if (current.lifecycle === 'available') activateEvent(current, now);
    setEventTerminal(current, 'failed', now);
    return;
  }
  const allowed: readonly ChaosQaEvent[] = ['mostWanted', 'supplyDrop', 'goldenDrop', 'skyRush', 'stormRisk', 'lowAltitudeRisk', 'highAltitudeRisk', 'downtownRisk', 'aceIntercept', 'vipEscort', 'goldenSkyRun', 'cityEmergency', 'stormLanding', 'fogApproach', 'cargoRush', 'soloAirportSprint'];
  if (action !== 'start' || typeof requestedEvent !== 'string' || !allowed.includes(requestedEvent as ChaosQaEvent)) return;
  // This intentionally goes through the production factory and activation
  // path, only replacing randomized template selection in DEV QA.
  cityEvents.delete(player.cityId);
  const event = createCityEvent(player.cityId, now, requestedEvent as ChaosQaEvent);
  if (event) activateEvent(event, now);
}

function joinDynamicEvent(playerId: string, player: PlayerState, requestedEventId?: string): void {
  const event = cityEvents.get(player.cityId);
  if (!event || (event.lifecycle !== 'available' && event.lifecycle !== 'active') || (requestedEventId && requestedEventId !== event.id)) return;
  event.participants.add(playerId);
  event.progress.set(playerId, event.progress.get(playerId) ?? 0);
  if (isHumanPilot(player)) profileStore.saveActiveChaosEvent(player.pilotId, { id:event.id, type:event.type, cityId:event.cityId, startedAt:event.activeAt, expiresAt:event.expiresAt, target:{ targetAirportId:event.targetAirportId, pickupAirportId:event.pickupAirportId } });
  recordAnalytics(playerId, 'chaos_event_accepted', { source:event.type });
  broadcastEvent(event);
}

function handleWantedDestruction(killerId: string, victimId: string, now: number): void {
  const victim = players.get(victimId);
  if (!victim) return;
  const event = cityEvents.get(victim.cityId);
  if (!event || event.lifecycle !== 'active' || event.type !== 'mostWanted' || event.wantedPlayerId !== victimId) return;
  const pairKey = `${killerId}:${victimId}`;
  if ((recentBountyKills.get(pairKey) ?? 0) > now - 120_000) return;
  recentBountyKills.set(pairKey, now);
  const template = eventTemplateFor(event);
  if (!template) return;
  const bounty = bountyMultiplier(event);
  awardEventPlayer(event, killerId, template.rewardScore * bounty, template.rewardCredits * bounty, 'MOST WANTED BOUNTY');
  event.winnerId = killerId;
  setEventTerminal(event, 'completed', now);
}

function removeProjectile(projectileId: string, monsterImpact?: {attemptId:string;position:Vector3;bodyPosition:Vector3;yaw:number;sequence:number}, impactPosition?: Vector3): void {
  const projectile = projectiles.get(projectileId);
  if (!projectile || !projectiles.delete(projectileId)) return;
  if(projectile.privateAttemptId)monsterEncounters.get(projectile.privateAttemptId)?.projectileIds.delete(projectileId);
  const owned = projectilesByOwner.get(projectile.ownerId);
  owned?.delete(projectile);
  if (owned?.size === 0) projectilesByOwner.delete(projectile.ownerId);
  projectileBudget.release(projectile.ownerId, projectile.cityId);
  const removed={type:'projectileRemove',projectileId,monsterImpact,impactPosition};
  if (projectile.skyDuelPractice) sendToPlayer(projectile.ownerId, removed);
  else if (projectile.skyDuelMatchId) {
    const session = skyDuelSessions.get(projectile.skyDuelMatchId);
    if (session) sendSkyDuel(session, removed);
  } else if(projectile.airAssaultId)sendToPlayer(projectile.privateRecipientId!,removed);else if(projectile.privateAttemptId)sendToPlayer(projectile.privateRecipientId ?? projectile.ownerId,removed);else broadcastToCity(projectile.cityId,removed);
}

function removePlayerProjectiles(playerId: string): void {
  for (const projectile of projectilesByOwner.get(playerId) ?? []) {
    removeProjectile(projectile.projectileId);
  }
}

function updateRespawningPlayers(now: number): void {
  for (const [playerId, player] of players) {
    if (pausedJourneyPlayers.has(playerId) || pausedTrainingPlayers.has(playerId)) continue;
    if (player.skyDuelMatchId && skyDuelSessions.get(player.skyDuelMatchId)?.phase !== 'active') continue;
    if (
      player.lifeState !== 'respawning' ||
      !player.hasRespawnTransform ||
      now < player.spawnProtectedUntil && !player.skyDuelMode
    ) continue;
    player.lifeState = 'alive';
    const stateMessage = {
      type: 'playerState',
      playerId,
      lifeState: player.lifeState,
      health: player.health,
      position: player.position,
      rotation: player.rotation,
      aircraftType: player.aircraftType,
      equippedCosmetics: player.profile?.cosmetics?.equipped ?? {},
      cityId: player.cityId,
      displayName: player.publicAlias ?? player.displayName,
      isBot: player.isBot,
      boostActive: player.boostActive,
      maxHealth: player.skyDuelMode ? skyDuelHealth : maxHealthForAircraft(player.aircraftType, player),
    };
    const session = player.skyDuelMatchId && skyDuelSessions.get(player.skyDuelMatchId);
    if (session) sendSkyDuel(session, stateMessage);
    else if (player.skyDuelMode || player.airAssaultId) sendToPlayer(playerId, stateMessage);
    else broadcastToCity(player.cityId, stateMessage);
    if (!player.skyDuelMode) broadcastLeaderboard(player.cityId);
  }
}

// The event-boss test still uses its current point against the projectile segment.
function distanceToSegmentSquared(
  point: Vector3,
  startX: number,
  startY: number,
  startZ: number,
  end: Vector3,
): number {
  const segmentX = end.x - startX;
  const segmentY = end.y - startY;
  const segmentZ = end.z - startZ;
  const lengthSquared = segmentX * segmentX + segmentY * segmentY + segmentZ * segmentZ;
  const projection = lengthSquared === 0
    ? 0
    : Math.max(
        0,
        Math.min(
          1,
          ((point.x - startX) * segmentX +
            (point.y - startY) * segmentY +
            (point.z - startZ) * segmentZ) /
            lengthSquared,
        ),
      );
  const closestX = startX + segmentX * projection;
  const closestY = startY + segmentY * projection;
  const closestZ = startZ + segmentZ * projection;
  const dx = point.x - closestX;
  const dy = point.y - closestY;
  const dz = point.z - closestZ;
  return dx * dx + dy * dy + dz * dz;
}

// Test both moving objects over the same server tick. At Redspear Boost speeds
// a four-point target sample can skip a crossing between samples. Relative-
// motion closest approach is continuous and keeps the existing hit radius.
function sweptProjectileHitTime(
  player: PlayerState,
  startX: number,
  startY: number,
  startZ: number,
  end: Vector3,
  deltaSeconds: number,
  visualScale = 1,
): number | undefined {
  const hitRadius = aircraftHitRadii[player.aircraftType] * visualScale * projectileHitRadiusMultiplier + projectileVisualRadius;
  // The stored transform is the target's end-of-tick position. Rewind it to
  // the segment start before testing relative swept motion; otherwise fast
  // targets are offset by an extra tick of travel and clean shots can miss.
  const relativeX = startX - (player.position.x - player.velocity.x * deltaSeconds);
  const relativeY = startY - (player.position.y - player.velocity.y * deltaSeconds);
  const relativeZ = startZ - (player.position.z - player.velocity.z * deltaSeconds);
  const motionX = end.x - startX - player.velocity.x * deltaSeconds;
  const motionY = end.y - startY - player.velocity.y * deltaSeconds;
  const motionZ = end.z - startZ - player.velocity.z * deltaSeconds;
  const motionSquared = motionX * motionX + motionY * motionY + motionZ * motionZ;
  const closestTime = motionSquared > 0
    ? Math.max(0, Math.min(1, -(relativeX * motionX + relativeY * motionY + relativeZ * motionZ) / motionSquared))
    : 0;
  const dx = relativeX + motionX * closestTime;
  const dy = relativeY + motionY * closestTime;
  const dz = relativeZ + motionZ * closestTime;
  return dx * dx + dy * dy + dz * dz <= hitRadius * hitRadius ? closestTime : undefined;
}

function normalize(vector: Vector3): Vector3 {
  const length = Math.hypot(vector.x, vector.y, vector.z) || 1;
  return { x: vector.x / length, y: vector.y / length, z: vector.z / length };
}

function rotateLocalYxz(vector: Vector3, rotation: Transform['rotation']): Vector3 {
  const c1 = Math.cos(rotation.x * 0.5);
  const c2 = Math.cos(rotation.y * 0.5);
  const c3 = Math.cos(rotation.z * 0.5);
  const s1 = Math.sin(rotation.x * 0.5);
  const s2 = Math.sin(rotation.y * 0.5);
  const s3 = Math.sin(rotation.z * 0.5);
  // Exact Three.js Quaternion.setFromEuler() YXZ order: roll is preserved for
  // off-axis sockets and inverted attitudes rather than being silently lost.
  const qx = s1 * c2 * c3 + c1 * s2 * s3;
  const qy = c1 * s2 * c3 - s1 * c2 * s3;
  const qz = c1 * c2 * s3 - s1 * s2 * c3;
  const qw = c1 * c2 * c3 + s1 * s2 * s3;
  const ix = qw * vector.x + qy * vector.z - qz * vector.y;
  const iy = qw * vector.y + qz * vector.x - qx * vector.z;
  const iz = qw * vector.z + qx * vector.y - qy * vector.x;
  const iw = -qx * vector.x - qy * vector.y - qz * vector.z;
  return {
    x: ix * qw + iw * -qx + iy * -qz - iz * -qy,
    y: iy * qw + iw * -qy + iz * -qx - ix * -qz,
    z: iz * qw + iw * -qz + ix * -qy - iy * -qx,
  };
}

function forwardDirection(transform: Pick<Transform, 'rotation'>): Vector3 {
  return normalize(rotateLocalYxz({ x: 0, y: 0, z: -1 }, transform.rotation));
}

function muzzleTransform(transform: Transform, aim?: { x: number; y: number }, weaponType = transform.aircraftType): { position: Vector3; direction: Vector3 } {
  const socket = aircraftPresentationMuzzleSockets[weaponType];
  const localPosition = rotateLocalYxz(socket.position, transform.rotation);
  return {
    position: {
      x: transform.position.x + localPosition.x,
      y: transform.position.y + localPosition.y,
      z: transform.position.z + localPosition.z,
    },
    direction: normalize(rotateLocalYxz(aim ? localFiringDirection(aim, { x: 0, y: 0, z: -1 }) : socket.forward, transform.rotation)),
  };
}

function combatLineBlocked(owner: PlayerState, origin: Vector3, end: Vector3): boolean {
  if (owner.skyDuelMode || owner.cityId !== 'dallas') return false;
  const buildings = transportBuildings;
  return segmentBlockedByBuildings(origin, end, buildings) || end.y <= dallasTerrain.elevationAt(end.x, end.z);
}

function validFireTransform(player: PlayerState, candidate: unknown): Transform | undefined {
  if (!candidate || typeof candidate !== 'object') return undefined;
  const value = candidate as Partial<Transform>;
  if (!value.position || !value.rotation || value.aircraftType !== player.aircraftType) return undefined;
  const values = [value.position.x, value.position.y, value.position.z, value.rotation.x, value.rotation.y, value.rotation.z];
  if (!values.every(Number.isFinite)) return undefined;
  const speed = Math.hypot(player.velocity.x, player.velocity.y, player.velocity.z);
  const envelope = gameplayFlightEnvelope(player);
  const tolerance = 20 + Math.min(speed, envelope.maxSpeed * envelope.boostMaxSpeed) * 0.35;
  const positionDelta = Math.hypot(
    value.position.x - player.position.x,
    value.position.y - player.position.y,
    value.position.z - player.position.z,
  );
  if (positionDelta > tolerance) return undefined;
  const proposed = forwardDirection(value as Transform);
  if (dot(proposed, forwardDirection(player)) < 0.65) return undefined;
  return value as Transform;
}

function dot(left: Vector3, right: Vector3): number {
  return left.x * right.x + left.y * right.y + left.z * right.z;
}

function closestLockTarget(
  ownerId: string,
  player: PlayerState,
  direction: Vector3,
  now: number,
  origin: Vector3 = player.position,
): [string, PlayerState] | undefined {
  let closest: [string, PlayerState] | undefined;
  let closestScore = Number.POSITIVE_INFINITY;
  let retained: [string, PlayerState] | undefined;
  let retainedScore = Number.POSITIVE_INFINITY;
  for (const [targetId, target] of players) {
    if (
      targetId === ownerId ||
      target.entityType !== 'player' ||
      target.cityId !== player.cityId ||
      !tutorialCombatPairAllowed(ownerId, player, targetId, target) ||
      !sameCombatContext(player, target) ||
      target.lifeState !== 'alive' ||
      now < target.spawnProtectedUntil || runwayCombatProtected(targetId, target) ||
      now - target.lastStateAt > combatTransformFreshMs ||
      focusedBotInteractionExcluded(ownerId, player, targetId, target)
    ) continue;
    const offset = {
      x: target.position.x - origin.x,
      y: target.position.y - origin.y,
      z: target.position.z - origin.z,
    };
    const distance = Math.hypot(offset.x, offset.y, offset.z);
    if (distance > COMBAT_RANGE) continue;
    const angle = Math.acos(Math.max(-1, Math.min(1, dot(direction, normalize(offset)))));
    if (distance < 0.000001 || angle > AIM_ENVELOPE) continue;
    const score = aimTargetScore(angle, distance);
    if (targetId === player.assistedAim?.targetId) { retained = [targetId, target]; retainedScore = score; }
    if (score < closestScore) {
      closest = [targetId, target];
      closestScore = score;
    }
  }
  return retained && retainedScore <= closestScore + AIM_SWITCH_MARGIN ? retained : closest;
}

function targetInAircraftSpace(transform: Transform, target: Pick<PlayerState,'position'>): Vector3 {
  const offset = { x: target.position.x - transform.position.x, y: target.position.y - transform.position.y, z: target.position.z - transform.position.z };
  return {
    x: dot(offset, rotateLocalYxz({ x: 1, y: 0, z: 0 }, transform.rotation)),
    y: dot(offset, rotateLocalYxz({ x: 0, y: 1, z: 0 }, transform.rotation)),
    z: -dot(offset, forwardDirection(transform)),
  };
}

// M13–M18 use the same server-confirmed assisted-shot contract as aircraft combat.
// Component locks additionally require a clear hit on the actual authored mesh.
function fortressLockSolution(ownerId: string, owner: PlayerState, now: number, targetId?: string,
    manualHorizontal?: unknown, manualVertical?: unknown, fireTransform: Transform = owner) {
  const attemptId = playerJourneyAttempts.get(ownerId);
  const encounter = attemptId ? transportEncounters.get(attemptId) : undefined;
  if (!encounter || !transportLockParts(encounter.missionId).length || encounter.playerId !== ownerId ||
      owner.cityId !== 'dallas' || owner.lifeState !== 'alive' || now-owner.lastStateAt > combatTransformFreshMs ||
      encounter.fortressGunsEnabled === false) return undefined;
  const attempt = journeyStore.activeSnapshot(owner.pilotId, encounter.attemptId);
  if (attempt?.status !== 'RACING' || attempt.missionId !== encounter.missionId || attempt.pausedAt !== null || attempt.deadlineAt === null || now >= attempt.deadlineAt) return undefined;
  const prefix = `transport:${attemptId}:`;
  const parts = transportLockParts(encounter.missionId);
  const fortress = encounter.missionId===journeyDallas11.id || encounter.missionId===journeyDallas12.id;
  const health = { body: attempt.monsterHealth ?? 0, left: attempt.fortressLeftHealth ?? 0, right: attempt.fortressRightHealth ?? 0, core: attempt.monsterHealth ?? 0 };
  if (targetId) {
    if (!parts.some(side => targetId === prefix+side && health[side] > 0)) return undefined;
    for (const side of ['body','left','right','core'] as const) if (targetId !== prefix+side) health[side] = 0;
  }
  const pose = transportPose(now-encounter.startedAt,encounter.altitude,encounter.durationMs,encounter.missionId);
  const manual = { x: 0, y: 0 };
  biasAim(manual,manualHorizontal,manualVertical);
  const direction = rotateLocalYxz({x:manual.x,y:manual.y,z:-1},fireTransform.rotation);
  const target = fortress ? transportFortressAimTarget(pose,fireTransform.position,direction,health)
    : health.body>0 ? {component:'body' as const,position:transportFortressTarget(pose,'body')} : undefined;
  if (!target) return undefined;
  const local=targetInAircraftSpace(fireTransform,{position:target.position});
  if (Math.hypot(local.x,local.y,local.z)>COMBAT_RANGE || local.z>=0 || Math.atan2(Math.hypot(local.x,local.y),-local.z)>AIM_ENVELOPE) return undefined;
  const collisionPose = {...pose,gunYaw:encounter.gunYaw,gunPitch:encounter.gunPitch,sideGuns:encounter.crossfire?.guns.slice(1)};
  const origin = muzzleTransform(fireTransform).position;
  const bodyImpact = fortress ? undefined : transportImpact(origin,target.position,collisionPose,collisionPose);
  const impact = fortress ? transportFortressImpact(origin,target.position,collisionPose,collisionPose,true)
    : bodyImpact ? {component:'body' as const,point:bodyImpact} : undefined;
  if (!impact || impact.component !== target.component || segmentBlockedByBuildings(origin,impact.point,transportBuildings) ||
      impact.point.y <= dallasTerrain.elevationAt(impact.point.x,impact.point.z)) return undefined;
  return {id:prefix+target.component,local,origin,position:impact.point,end:target.position};
}

// Displayed M19–M24. Acquiring a target never mutates Titan health.
function monsterLockSolution(ownerId:string,owner:PlayerState,now:number,transform:Transform=owner){
  const attemptId=playerJourneyAttempts.get(ownerId),encounter=attemptId?monsterEncounters.get(attemptId):undefined;
  if(!encounter || encounter.playerId!==ownerId || owner.cityId!=='dallas' || owner.lifeState!=='alive' ||
      now-owner.lastStateAt>combatTransformFreshMs || runwayCombatProtected(ownerId,owner))return undefined;
  const attempt=journeyStore.activeSnapshot(owner.pilotId,attemptId!);
  if(!attempt || !isMonsterJourneyMission(attempt.missionId) || attempt.status!=='RACING' || attempt.pausedAt!==null ||
      attempt.deadlineAt===null || now>=attempt.deadlineAt || !(Number(attempt.monsterHealth)>0))return undefined;
  let best: {position:Vector3;local:Vector3}|undefined,score=Infinity;
  for(const region of encounter.engine.species.regions){
    const position=encounter.frame.limbs[region.joint];if(!position)continue;
    const local=targetInAircraftSpace(transform,{position}),distance=Math.hypot(local.x,local.y,local.z);
    const angle=Math.atan2(Math.hypot(local.x,local.y),-local.z);
    if(local.z>=0 || distance>COMBAT_RANGE || angle>AIM_ENVELOPE)continue;
    const rank=aimTargetScore(angle,distance);
    if(rank<score){best={position,local};score=rank;}
  }
  if(!best)return undefined;
  const origin=muzzleTransform(transform).position,impact=encounter.engine.hitTest(origin,best.position);
  if(!impact)return undefined;
  return {id:`monster:${attemptId}`,local:best.local,position:impact,origin,end:best.position};
}
function sharpshooterLockSolution(ownerId:string,owner:PlayerState,now:number,targetId?:string,transform:Transform=owner){
  const id=playerJourneyAttempts.get(ownerId),attempt=id?journeyStore.activeSnapshot(owner.pilotId,id):undefined;
  if(!(attempt && journeySharpshooterMission(attempt.missionId))||attempt.status!=='RACING'||attempt.pausedAt!==null||
    now>=attempt.deadlineAt!||owner.lifeState!=='alive'||owner.cityId!=='dallas'||now-owner.lastStateAt>combatTransformFreshMs)return undefined;
  let best:{id:string;local:Vector3;position:Vector3;target:NonNullable<JourneyAttempt['sharpshooter']>['targets'][number];elapsed:number}|undefined,score=Infinity;
  const elapsed=now-attempt.startedAt!;
  for(const target of attempt.sharpshooter?.targets??[]){
    const name=`bullseye:${id}:${target.stage}`;if(targetId&&targetId!==name)continue;
    const position=sharpshooterTargetPose(target,elapsed,{x:0,y:0,z:0}),local=targetInAircraftSpace(transform,{position});
    const distance=Math.hypot(local.x,local.y,local.z),angle=Math.atan2(Math.hypot(local.x,local.y),-local.z);
    if(local.z>=0||distance>COMBAT_RANGE||angle>AIM_ENVELOPE)continue;
    const origin=muzzleTransform(transform).position;
    if(segmentBlockedByBuildings(origin,position,transportBuildings))continue;
    const rank=aimTargetScore(angle,distance)-(owner.assistedAim?.targetId===name?AIM_SWITCH_MARGIN:0);
    if(rank<score){best={id:name,local,position,target,elapsed};score=rank;}
  }
  return best;
}
function validSharpshooterLock(ownerId:string,owner:PlayerState,now:number):boolean{
  if(!owner.lockedTargetId?.startsWith('bullseye:')||owner.assistedAim?.targetId!==owner.lockedTargetId||now-owner.assistedAim.updatedAt>500)return false;
  const target=sharpshooterLockSolution(ownerId,owner,now,owner.lockedTargetId);
  return !!target&&insideDynamicLock(target.local.x,target.local.y,target.local.z,owner.assistedAim);
}

function validMonsterLock(ownerId:string,owner:PlayerState,now:number):boolean{
  if(!owner.lockedTargetId?.startsWith('monster:') || owner.assistedAim?.targetId!==owner.lockedTargetId || now-owner.assistedAim.updatedAt>500)return false;
  const target=monsterLockSolution(ownerId,owner,now);
  return !!target && target.id===owner.lockedTargetId && insideDynamicLock(target.local.x,target.local.y,target.local.z,owner.assistedAim);
}

function validFortressLock(ownerId: string, owner: PlayerState, now: number): boolean {
  if (!owner.lockedTargetId?.startsWith('transport:') || owner.assistedAim?.targetId !== owner.lockedTargetId || now-owner.assistedAim.updatedAt > 500) return false;
  const target = fortressLockSolution(ownerId,owner,now,owner.lockedTargetId);
  return Boolean(target && insideDynamicLock(target.local.x,target.local.y,target.local.z,owner.assistedAim));
}

function updateAssistedAim(ownerId: string, owner: PlayerState, now: number, manualHorizontal: unknown, manualVertical: unknown): void {
  const aim = owner.assistedAim ??= { x: 0, y: 0, updatedAt: now };
  const transportId = playerJourneyAttempts.get(ownerId), transport = transportId ? transportEncounters.get(transportId) : undefined;
  let candidate = (!transport || transport.missionId===journeyDallas08.id || transport.missionId===journeyDallas09.id ||
    transport.missionId===journeyDallas10.id || transport.missionId===journeyDallas12.id) && owner.lifeState==='alive' && now-owner.lastStateAt<=combatTransformFreshMs
    ? closestLockTarget(ownerId,owner,forwardDirection(owner),now) : undefined;
  let component = sharpshooterLockSolution(ownerId,owner,now) ?? (transport ? fortressLockSolution(ownerId,owner,now,undefined,manualHorizontal,manualVertical) : monsterLockSolution(ownerId,owner,now));
  if (component && candidate) {
    const local=targetInAircraftSpace(owner,candidate[1]);
    const score=(point:Vector3,id:string)=>aimTargetScore(Math.atan2(Math.hypot(point.x,point.y),-point.z),Math.hypot(point.x,point.y,point.z))-
      (aim.targetId===id ? AIM_SWITCH_MARGIN : 0);
    if (score(component.local,component.id)<score(local,candidate[0])) candidate=undefined;
    else component=undefined;
  }
  const goal = { x: 0, y: 0 };
  aim.targetId = candidate?.[0];
  if (candidate) {
    const local=targetInAircraftSpace(owner,candidate[1]);
    aimGoal(local.x,local.y,local.z,goal);
  }
  if (component && aimGoal(component.local.x,component.local.y,component.local.z,goal)) aim.targetId=component.id;
  if (owner.lifeState === 'alive') biasAim(goal, manualHorizontal, manualVertical);
  stepAim(aim, goal, (now - aim.updatedAt) / 1000, AIM_ENVELOPE);
  aim.updatedAt = now;
  const targetId = component && aim.targetId === component.id && insideDynamicLock(component.local.x,component.local.y,component.local.z,aim)
    ? component.id : candidate && validDynamicTarget(ownerId, owner, candidate[0], now) ? candidate[0] : undefined;
  setServerLock(ownerId, owner, targetId, true);
}

function validDynamicTarget(ownerId: string, owner: PlayerState, targetId: string, now: number, transform: Transform = owner): PlayerState | undefined {
  const aim = owner.assistedAim;
  const target = players.get(targetId);
  if (!aim || aim.targetId !== targetId || now - aim.updatedAt > 500 ||
      owner.lifeState !== 'alive' || now - owner.lastStateAt > combatTransformFreshMs ||
      !target || targetId === ownerId || target.entityType !== 'player' || target.cityId !== owner.cityId ||
      !sameCombatContext(owner, target) ||
      focusedBotInteractionExcluded(ownerId, owner, targetId, target) ||
      !tutorialCombatPairAllowed(ownerId, owner, targetId, target) ||
      target.lifeState !== 'alive' || now < target.spawnProtectedUntil || runwayCombatProtected(ownerId, owner) || runwayCombatProtected(targetId, target) ||
      now - target.lastStateAt > combatTransformFreshMs) return undefined;
  const local = targetInAircraftSpace(transform, target);
  if (Math.hypot(local.x, local.y, local.z) > COMBAT_RANGE || !insideDynamicLock(local.x, local.y, local.z, aim)) return undefined;
  return target;
}

// The lock displayed to the shooter and the eligibility check at trigger time
// share one authoritative predicate.
function currentLockedTarget(
  ownerId: string,
  owner: PlayerState,
  targetId: string | undefined,
  now: number,
  fireTransform?: Transform,
): PlayerState | undefined {
  if (!targetId || owner.lockedTargetId !== targetId) return undefined;
  const transform = fireTransform ?? owner;
  return validDynamicTarget(ownerId, owner, targetId, now, transform);
}

/** Ground safety comes from accepted flight state and runway geometry, never client claims. */
function runwayCombatProtected(playerId: string | undefined, player: PlayerState): boolean {
  if (player.skyDuelMatchId) {
    const session = skyDuelSessions.get(player.skyDuelMatchId);
    return !session || session.phase !== 'active' || Date.now() < player.spawnProtectedUntil;
  }
  if (player.skyDuelPractice) return Date.now() < player.spawnProtectedUntil;
  return (!player.isBot && playerId !== undefined && landingFlightState.get(playerId)?.airborne === false) ||
    Boolean(runwayOrTaxiSpawnArea(player));
}

function canFire(player: PlayerState, now: number, playerId?: string): boolean {
  return fireBlockReason(player, now, playerId) === undefined;
}

function fireBlockReason(player: PlayerState, now: number, playerId?: string): 'lifecycle' | 'cooldown' | undefined {
  if(player.soloExploreMode||player.portalTransit)return 'lifecycle';
  if (player.skyDuelMode) {
    const session = player.skyDuelMatchId ? skyDuelSessions.get(player.skyDuelMatchId) : undefined;
    if (now < player.spawnProtectedUntil || session?.phase === 'active' &&
      (now >= session.startedAt + competitiveModes.skyDuel.durationMs || duelScoreWinner(session.scoreA,session.scoreB))) return 'lifecycle';
  }
  if (player.entityType !== 'player' || player.lifeState !== 'alive' || runwayCombatProtected(playerId, player)) return 'lifecycle';
  if(player.airAssaultId&&!airAssaultEncounters.get(player.airAssaultOwnerId!)?.canFight())return 'lifecycle';
  if (player.skyDuelMode && !player.skyDuelPractice &&
    (!player.skyDuelMatchId || skyDuelSessions.get(player.skyDuelMatchId)?.phase !== 'active')) return 'lifecycle';
  if (!player.isBot) return now + 1 < (player.nextPlayerFireAt ?? 0) ? 'cooldown' : undefined;
  const interval = player.bot?.journeyCrossfireMissionId === journeyDallas16.id
    ? enemyAiLevels[journeyDallas16.difficulty].shotIntervalMs : player.bot?.journeyEscortMissionId === journeyDallas08.id || player.bot?.journeyEscortMissionId === journeyDallas09.id || player.bot?.journeyEscortMissionId === journeyDallas10.id
    ? Math.max(journeyDallas08.escortShotSpacingMs, botFireIntervalMs(player.aircraftType)) : botFireIntervalMs(player.aircraftType);
  if (now - player.lastFireAt < interval) return 'cooldown';
  return undefined;
}

function recordPlayerShot(player: PlayerState, now: number): void {
  const interval = player.tutorialMode ? botFireIntervalMs(player.aircraftType) : fireIntervalMs(gameplayAircraftType(player));
  const lateness = now - (player.nextPlayerFireAt ?? now);
  player.nextPlayerFireAt = now + nextFireDelayMs(interval, lateness, 65);
  pilotFireDeadlines.set(player.pilotId, player.nextPlayerFireAt);
}

function logFireBlocked(playerId: string, reason: string, now = Date.now()): void {
  if (!stabilityDiagnosticsEnabled) return;
  const key = `${playerId}:${reason}`;
  if (now - (fireBlockedDebugAt.get(key) ?? 0) < 1_000) return;
  fireBlockedDebugAt.set(key, now);
  console.info(`[combat] FIRE_BLOCKED ${reason}`);
}

function logLockShotReject(
  ownerId: string,
  owner: PlayerState,
  targetId: string | undefined,
  fireTransform: Transform | undefined,
  reason: string,
  now = Date.now(),
): void {
  if (!stabilityDiagnosticsEnabled) return;
  const key = `${ownerId}:lock-shot:${reason}`;
  if (now - (fireBlockedDebugAt.get(key) ?? 0) < 1_000) return;
  fireBlockedDebugAt.set(key, now);
  const transform = fireTransform ?? owner;
  const target = targetId ? players.get(targetId) : undefined;
  const offset = target ? {
    x: target.position.x - transform.position.x,
    y: target.position.y - transform.position.y,
    z: target.position.z - transform.position.z,
  } : undefined;
  const distance = offset ? Math.hypot(offset.x, offset.y, offset.z) : Number.NaN;
  const angle = offset && distance > 0
    ? Math.acos(Math.max(-1, Math.min(1, dot(forwardDirection(transform), normalize(offset)))))
    : Number.NaN;
  console.info(`[combat] LOCK_SHOT_REJECT ${reason} distance=${Number.isFinite(distance) ? distance.toFixed(1) : 'n/a'}m angle=${Number.isFinite(angle) ? (angle * 180 / Math.PI).toFixed(2) : 'n/a'}deg`);
}

function validatedShotAim(player: PlayerState, reference: unknown, now: number): { x: number; y: number } | undefined {
  const neutral = { x: 0, y: 0 };
  if (reference === undefined) return neutral;
  if (!reference || typeof reference !== 'object') return undefined;
  const ref = reference as { from?: number; to?: number; blend?: number };
  if (!Number.isFinite(ref.blend) || ref.blend! < 0 || ref.blend! > 1) return undefined;
  if (ref.from === 0 && ref.to === 0 && !player.aimSamples?.length) return neutral;
  const from = player.aimSamples?.find(sample => sample.id === ref.from);
  const to = player.aimSamples?.find(sample => sample.id === ref.to);
  if (!from || !to || from.id > to.id || now - from.at > 600 || now - to.at > 500) return undefined;
  return interpolateAim(from, to, ref.blend!, neutral);
}

function createProjectile(playerId: string, player: PlayerState, clientShotId?: string, fireTransform?: Transform, aim = { x: 0, y: 0 }, damageOverride?: number): boolean {
  const now = Date.now();
  if (
    !canFire(player, now, playerId) ||
    !projectileBudget.reserve(playerId, player.cityId)
  ) {
    return false;
  }
  player.lastFireAt = now;

  const transform = fireTransform ?? player;
  const { position, direction } = muzzleTransform(transform, aim, gameplayAircraftType(player));
  const privateId=playerJourneyAttempts.get(playerId);
  const projectile: ProjectileState = {
    projectileId: randomUUID(),
    ownerId: playerId,
    airAssaultId: player.airAssaultId,
    cityId: player.cityId,
    damage: damageOverride ?? projectileDamageForAircraft(player.aircraftType),
    position,
    direction,
    traveled: 0,
    speed: ballisticShotSpeed(player.velocity, direction),
    mode: 'ballistic',
    privateAttemptId: privateId ?? player.bot?.journeyAttemptId,
    privateRecipientId: player.airAssaultOwnerId ?? player.bot?.journeyTargetPlayerId ?? playerId,
    skyDuelMatchId: player.skyDuelMatchId,
    skyDuelPractice: player.skyDuelPractice,
    clientShotId,
  };
  projectiles.set(projectile.projectileId, projectile);
  let owned = projectilesByOwner.get(playerId);
  if (!owned) { owned = new Set(); projectilesByOwner.set(playerId, owned); }
  owned.add(projectile);
  if(projectile.privateAttemptId){const e=monsterEncounters.get(projectile.privateAttemptId);if(e&&e.projectileIds.size<32)e.projectileIds.add(projectile.projectileId);}
  const spawned = {
    type: 'projectileSpawn',
    projectileId: projectile.projectileId,
    ownerId: projectile.ownerId,
    position: projectile.position,
    direction: projectile.direction,
    speed: projectile.speed,
    serverNow: now,
    mode: projectile.mode,
    clientShotId: projectile.clientShotId,
  };
  if (projectile.skyDuelPractice) sendToPlayer(playerId, spawned);
  else if (projectile.skyDuelMatchId) {
    const session = skyDuelSessions.get(projectile.skyDuelMatchId);
    if (session) sendSkyDuel(session, spawned);
  } else if(projectile.airAssaultId)sendToPlayer(projectile.privateRecipientId!,spawned);else if(projectile.privateAttemptId)sendToPlayer(projectile.privateRecipientId!,spawned);else broadcastToCity(projectile.cityId,spawned);
  return true;
}

let lastProjectileStateBroadcastAt = 0;

function broadcastProjectileStates(now: number): void {
  if (projectiles.size === 0 || now - lastProjectileStateBroadcastAt < projectileStateBroadcastMs) return;
  lastProjectileStateBroadcastAt = now;
  const statesByCity = new Map<CityId, Array<{
    projectileId: string;
    position: Vector3;
    direction: Vector3;
    mode: ProjectileMode;
  }>>();
  const privateStatesByOwner=new Map<string,ProjectileState[]>();
  const duelStates = new Map<string, ProjectileState[]>();
  for (const projectile of projectiles.values()) {
    if (projectile.skyDuelPractice) {
      const batch = privateStatesByOwner.get(projectile.ownerId) ?? [];
      batch.push(projectile); privateStatesByOwner.set(projectile.ownerId, batch); continue;
    }
    if (projectile.skyDuelMatchId) {
      const batch = duelStates.get(projectile.skyDuelMatchId) ?? [];
      batch.push(projectile); duelStates.set(projectile.skyDuelMatchId, batch); continue;
    }
    if(projectile.airAssaultId){const recipient=projectile.privateRecipientId!;const batch=privateStatesByOwner.get(recipient)??[];batch.push(projectile);privateStatesByOwner.set(recipient,batch);continue;}
    if(projectile.privateAttemptId){const recipient=projectile.privateRecipientId ?? projectile.ownerId;const batch=privateStatesByOwner.get(recipient)??[];batch.push(projectile);privateStatesByOwner.set(recipient,batch);continue;}
    const states = statesByCity.get(projectile.cityId) ?? [];
    states.push({
      projectileId: projectile.projectileId,
      position: projectile.position,
      direction: projectile.direction,
      mode: projectile.mode,
    });
    statesByCity.set(projectile.cityId, states);
  }
  for(const [owner,batch]of privateStatesByOwner)sendToPlayer(owner,{type:'projectileStates',serverNow:now,projectiles:batch.map(p=>({projectileId:p.projectileId,position:p.position,direction:p.direction,mode:p.mode}))});
  for (const [id, batch] of duelStates) {
    const session = skyDuelSessions.get(id);
    if (session) sendSkyDuel(session, { type: 'projectileStates', serverNow: now, projectiles: batch.map(p => ({
      projectileId: p.projectileId, position: p.position, direction: p.direction, mode: p.mode,
    })) });
  }
  const globalProjectiles = projectiles;
  for (const [cityId, projectiles] of statesByCity) {
    for (const [socket, playerId] of playerSockets.inCity(cityId)) {
      const viewer = players.get(playerId);
      if (!viewer || viewer.cityId !== cityId || viewer.skyDuelMode || viewer.airAssaultId || viewer.soloExploreMode) continue;
      const visible = projectiles.filter(p => {
        const shot = globalProjectiles.get(p.projectileId);
        return shot?.ownerId === playerId;
      });
      for (const shot of projectiles) {
        if (visible.length >= 256) break;
        if (globalProjectiles.get(shot.projectileId)?.ownerId === playerId) continue;
        const p = shot.position;
        if ((p.x-viewer.position.x)**2 + (p.y-viewer.position.y)**2 + (p.z-viewer.position.z)**2 <= 1500**2) visible.push(shot);
      }
      sendSocketMessage(socket, { type: 'projectileStates', serverNow: now, projectiles: visible });
    }
  }
}

function applyCombatHit(ownerId: string, victimId: string, cityId: CityId, now: number, damage: number, shotDistance = 0, impact?: { impactId: string; impactPosition: Vector3 }): boolean {
  const victim = players.get(victimId);
  const owner = players.get(ownerId);
  if (
    !owner || !victim || victimId === ownerId || victim.entityType !== 'player' ||
    victim.cityId !== cityId || victim.lifeState !== 'alive' || now < victim.spawnProtectedUntil || playerJourneyRunwayPrep.has(victimId) ||
    runwayCombatProtected(ownerId, owner) || runwayCombatProtected(victimId, victim) ||
    focusedBotInteractionExcluded(ownerId, owner, victimId, victim) ||
    !tutorialCombatPairAllowed(ownerId, owner, victimId, victim) || !sameCombatContext(owner, victim)
  ) return false;
  const captureBot = owner.bot?.journeyCaptureSlot !== undefined ? owner.bot : victim.bot?.journeyCaptureSlot !== undefined ? victim.bot : undefined;
  if (captureBot) {
    const pilotId = captureBot.journeyTargetPlayerId;
    const pilot = pilotId ? players.get(pilotId) : undefined;
    const attempt = pilot && captureBot.journeyAttemptId ? journeyStore.activeSnapshot(pilot.pilotId,captureBot.journeyAttemptId) : undefined;
    if (!attempt || !journeyCompetitiveCaptureMission(attempt.missionId) || attempt.status !== 'RACING' ||
        attempt.pausedAt !== null || pausedJourneyAttempts.has(attempt.attemptId) || attempt.deadlineAt === null || now >= attempt.deadlineAt) return false;
  }
  if(owner.airAssaultId){
    const encounter=airAssaultEncounters.get(owner.airAssaultOwnerId!);
    if(!encounter?.canFight()||encounter.deadlineAt===null||now>=encounter.deadlineAt)return false;
    const dealt=Math.min(victim.health,damage);victim.health-=dealt;
    const enemy=encounter.enemies.find(e=>e.id===victimId);if(enemy)enemy.health=victim.health;
    sendToPlayer(encounter.ownerId,{type:'damage',playerId:victimId,shooterId:ownerId,health:victim.health,maxHealth:enemy?.maxHealth??maxHealthForAircraft(victim.aircraftType, victim),damage:dealt,...impact});
    if(victim.health===0){
      victim.lifeState='destroyed';removePlayerProjectiles(victimId);clearLocksForTarget(victimId);
      sendToPlayer(encounter.ownerId,{type:'destroyed',cause:'combat',playerId:victimId,position:victim.position,aircraftType:victim.aircraftType,killerId:ownerId,killerDisplayName:owner.displayName,victimDisplayName:victim.displayName,killerScore:0,killerReward:0});
      if(enemy)encounter.defeated(victimId,now);else encounter.end('destroyed',now);
    }
    return true;
  }
  if (owner.skyDuelMatchId) {
    const session = skyDuelSessions.get(owner.skyDuelMatchId);
    if (!session || session.phase !== 'active' || now >= session.startedAt + competitiveModes.skyDuel.durationMs ||
      now < owner.spawnProtectedUntil) return false;
    const dealt = Math.min(victim.health, damage);
    victim.health -= dealt;
    sendSkyDuel(session, { type: 'damage', playerId: victimId, shooterId: ownerId,
      health: victim.health, maxHealth: skyDuelHealth, damage: dealt, ...impact });
    if (victim.health === 0) {
      markPlayerDestroyed(victimId, victim, now);
      sendSkyDuel(session, { type: 'destroyed', cause: 'combat', playerId: victimId,
        position: victim.position, aircraftType: victim.aircraftType, killerId: ownerId,
        killerDisplayName: owner.publicAlias ?? owner.displayName, victimDisplayName: victim.publicAlias ?? victim.displayName,
        killerScore: 0, killerReward: 0 });
      skyDuelScoreDestruction(session, victimId, now);
      sendSkyDuelScore(session);
    }
    return true;
  }
  if ((owner.bot?.journeyTargetPlayerId === victimId && !owner.bot.journeyRearGuardEscort && !(owner.bot.journeyDallasEntered?insideDallasEscortAirspace:insideJourneyHunterArena)(victim.position)) ||
    (victim.bot?.journeyTargetPlayerId === ownerId && !victim.bot.journeyRearGuardEscort && !(victim.bot.journeyDallasEntered?insideDallasEscortAirspace:insideJourneyHunterArena)(owner.position))) return false;
  if (owner.bot?.journeyCrossfire && owner.bot.journeyCrossfireMissionId === journeyDallasTwinHunters01.id &&
      (owner.bot.journeyFirstFireAt === undefined || now < owner.bot.journeyFirstFireAt)) return false;
  if (victim.bot?.journeyFirstContact || owner.bot?.journeyFirstContact) {
    const bot = victim.bot?.journeyFirstContact ? victim.bot : owner.bot!;
    const pilotId = bot.journeyTargetPlayerId;
    const pilot = pilotId ? players.get(pilotId) : undefined;
    const active = pilot ? journeyStore.activeSnapshot(pilot.pilotId, bot.journeyAttemptId!) : undefined;
    if (!pilotId || (ownerId !== pilotId && victimId !== pilotId) ||
      playerJourneyAttempts.get(pilotId) !== bot.journeyAttemptId || (active?.missionId !== journeyDallasTerritoryDefense01.id && active?.missionId !== journeyDallas13.id && active?.missionId !== journeyDallas14.id && active?.missionId !== journeyDallas17.id && active?.missionId !== journeyDallas18.id) ||
      active.status !== 'RACING' || ![active.targetId,...(active.missionId===journeyDallas17.id||active.missionId===journeyDallas18.id?[active.secondaryTargetId,active.rearGuardThirdId]:[]),...(active.missionId===journeyDallas18.id?[active.rearGuardFourthId]:[])].includes(victim.bot?.journeyFirstContact ? victimId : ownerId) ||
      active.deadlineAt === null || now >= active.deadlineAt || active.missionId===journeyDallasTerritoryDefense01.id&&active.pausedAt!==null || !bot.journeyProvoked ||
      owner.bot?.journeyTerritoryDefense && now<(active.startedAt ?? now)+journeyDallasTerritoryDefense01.fireDelayMs || owner.bot?.journeySurpriseAttack && !ambushCanFire(bot.ambush, now)) return false;
  }
  if (owner.bot?.journeyFinalShowdown && owner.aircraftType === 'fighter') damage = journeyDallas18.enemyDamage;
  if ((victim.bot?.journeyCrossfire && !victim.bot.journeyProvoked) ||
      (owner.bot?.journeyCrossfire && !owner.bot.journeyProvoked)) return false;
  if (victim.bot?.journeyAce) {
    const activeAttemptId = playerJourneyAttempts.get(ownerId);
    const activeAttempt = activeAttemptId ? journeyStore.activeSnapshot(owner.pilotId, activeAttemptId) : undefined;
    if (!aceDamageAuthorized({ shooterId: ownerId, assignedPilotId: victim.bot.journeyTargetPlayerId ?? '',
      activeAttemptId, bossAttemptId: victim.bot.journeyAttemptId!, activeTargetId: activeAttempt?.targetId ?? null,
      bossId: victimId, attemptStatus: activeAttempt?.status,
      tookOffFromLove: playerJourneyLoveTakeoff.has(ownerId), runwayPreparation: playerJourneyRunwayPrep.has(ownerId) })) return false;
    if (victim.bot.journeyLegendary && (activeAttempt?.missionId !== journeyDallas24.id ||
      activeAttempt.legendaryPhase !== 'ACE')) return false;
  }
  if(owner.bot?.journeySurvivalSlot!==undefined){
    const pilotId=owner.bot.journeyTargetPlayerId,pilot=pilotId?players.get(pilotId):undefined;
    const a=pilot&&owner.bot.journeyAttemptId?journeyStore.activeSnapshot(pilot.pilotId,owner.bot.journeyAttemptId):undefined;
    if(victimId!==pilotId||!a?.mostWanted||a.missionId!==journeyDallasMostWantedSurvival01.id||a.status!=='RACING'||a.pausedAt!==null||a.targetId!==ownerId&&a.secondaryTargetId!==ownerId||now<a.mostWanted.hunters[owner.bot.journeySurvivalSlot].fireAt)return false;
  }
  if (victim.bot?.journeyCrossfire) {
    const attemptId = playerJourneyAttempts.get(ownerId);
    const active = attemptId ? journeyStore.activeSnapshot(owner.pilotId, attemptId) : undefined;
    if (!active || victim.bot.journeyTargetPlayerId !== ownerId || !journeyCrossfireMission(active?.missionId ?? '') ||
      active.attemptId !== victim.bot.journeyAttemptId || active.pausedAt!==null || active.status !== 'RACING' || active.deadlineAt===null || active.missionId!==journeyDallasMostWantedSurvival01.id&&now>=active.deadlineAt || (active.missionId === journeyDallas16.id && !playerJourneyLoveTakeoff.has(ownerId)) ||
      active.targetId !== victimId && active.secondaryTargetId !== victimId) return false;
  }
  if (victim.bot?.journeyRearGuardEscort) {
    const attemptId = playerJourneyAttempts.get(ownerId);
    const active = attemptId ? journeyStore.activeSnapshot(owner.pilotId, attemptId) : undefined;
    if (victim.bot.journeyTargetPlayerId !== ownerId ||
      (active?.missionId !== journeyDallas08.id && active?.missionId !== journeyDallas09.id && active?.missionId !== journeyDallas10.id && active?.missionId !== journeyDallas12.id) ||
      active.attemptId !== victim.bot.journeyAttemptId || active.status !== 'RACING' ||
      active.deadlineAt === null || now >= active.deadlineAt ||
      (active.targetId !== victimId && active.secondaryTargetId !== victimId &&
      ![active.rearGuardThirdId,active.rearGuardFourthId].includes(victimId))) return false;
  }
  if (victim.bot?.journeyBreakout) {
    const attemptId = playerJourneyAttempts.get(ownerId);
    const active = attemptId ? journeyStore.activeSnapshot(owner.pilotId, attemptId) : undefined;
    if (victim.bot.journeyTargetPlayerId !== ownerId || (active?.missionId!==journeyDallas19.id&&active?.missionId!==journeyDallas25.id&&active?.missionId!==journeyDallas21.id&&active?.missionId!==journeyDallas22.id&&active?.missionId!==journeyDallas23.id) ||
      active.attemptId !== victim.bot.journeyAttemptId || active.status !== 'RACING' || active.targetId !== victimId) return false;
  }
  if (victim.bot?.journeyDoubleOrdinal) {
    const attemptId = playerJourneyAttempts.get(ownerId);
    const active = attemptId ? journeyStore.activeSnapshot(owner.pilotId, attemptId) : undefined;
    if (victim.bot.journeyTargetPlayerId !== ownerId || active?.missionId !== journeyDallas23.id ||
      active.attemptId !== victim.bot.journeyAttemptId || active.status !== 'RACING' ||
      (victim.bot.journeyDoubleOrdinal === 1
        ? active.doublePhase !== 'FIRST_FIGHT' || active.targetId !== victimId
        : active.doublePhase !== 'FINAL_FIGHT' || active.secondaryTargetId !== victimId || active.repairCollectedAt === null)) return false;
  }

  // The training target only accepts a hit during the FIRE lesson. A lucky
  // early ballistic shot must not destroy the lesson target or skip LOCK.
  if(victim.trainingOwnerId&&ownerId===victim.trainingOwnerId&&
    !profileStore.trainingTargetFireAllowed(owner.pilotId))return false;

  if (cityId === 'milwaukee' && !owner.isBot && victim.bot) owner.milwaukeeBotsProvoked = true;
  const damageDealt = Math.min(victim.health, victim.trainingOwnerId ? 1 : damage);
  victim.health -= damageDealt;
  if (victim.bot?.journeyCaptureSlot !== undefined && victim.bot.journeyAttemptId && victim.bot.journeyTargetPlayerId) {
    const state = captureCompetitions.get(victim.bot.journeyAttemptId);
    const enemy = state?.opponents[victim.bot.journeyCaptureSlot];
    if (enemy) {
      enemy.health=victim.health;
      enemy.provokedUntil=now+10000;
      const missionPilot=players.get(victim.bot.journeyTargetPlayerId);
      const attempt=missionPilot&&journeyStore.activeSnapshot(missionPilot.pilotId,victim.bot.journeyAttemptId);
      const mission = journeyCompetitiveCaptureMission(attempt?.missionId);
      if (victim.health === 0 && mission) {
        enemy.respawnRemainingMs = captureRespawnDelay(mission, enemy);
        enemy.respawnUpdatedAt = now;
        releaseCaptureActor(state!, victimId);
      }
      checkpointJourneyCapture(victim.bot.journeyTargetPlayerId,victim.bot.journeyAttemptId,now);
    }
  }
  if(victim.bot?.journeySurvivalSlot!==undefined&&victim.bot.journeyTargetPlayerId){
    const a=journeyStore.activeSnapshot(owner.pilotId,victim.bot.journeyAttemptId!);
    if(a?.mostWanted){if(victim.health===0)defeatSurvivalHunter(a.mostWanted,victimId,now);else a.mostWanted.hunters[victim.bot.journeySurvivalSlot].health=victim.health;
      checkpointSurvival(victim.bot.journeyTargetPlayerId,a,now);const saved=journeyStore.get(owner.pilotId,a.attemptId);if(saved)sendJourneyState(victim.bot.journeyTargetPlayerId,saved);}
  }
  recordOpponentHit(owner.bot?.opponent ?? owner.npcOpponent);
  recordOpponentDamage(victim.bot?.opponent ?? victim.npcOpponent);
  if (victim.health > 0 && !owner.isBot) provokeJourneyHunter(ownerId, owner, victimId, now);
  if (stabilityDiagnosticsEnabled && players.get(ownerId)?.bot?.defenseTerritoryId) {
    console.info(`DEFENDER_HIT health=${victim.health} territory=${players.get(ownerId)!.bot!.defenseTerritoryId}`);
  }
  airportRepairStays.delete(victimId);
  const damageMessage = {
    type: 'damage', playerId: victimId, shooterId: ownerId, health: victim.health,
    maxHealth: victim.trainingOwnerId ? 6 : victim.bot?.journeyCrossfire ? (victim.bot.journeySurvivalSlot!==undefined?journeyDallasMostWantedSurvival01.enemies[victim.bot.journeySurvivalSlot].health:journeyCrossfireMission(victim.bot.journeyCrossfireMissionId ?? journeyDallas16.id)?.enemyHealth ?? journeyDallas16.enemyHealth) : transportEscortHealth(victim.bot) ?? (victim.bot?.journeyLegendary ? journeyDallas24.bossHealth : maxHealthForAircraft(victim.aircraftType, victim)), damage: damageDealt, ...impact,
  };
  if ((victim.bot?.journeyRearGuardEscort || victim.bot?.journeyFirstContact || victim.bot?.journeyCrossfire) && victim.bot.journeyTargetPlayerId) sendToPlayer(victim.bot.journeyTargetPlayerId, damageMessage);
  else if (victim.trainingOwnerId) sendToPlayer(victim.trainingOwnerId, damageMessage);
  else broadcastToCity(cityId, damageMessage);
  if (victim.health > 0 && victim.bot?.journeyAttemptId) {
    for (const [playerId, attemptId] of playerJourneyAttempts) {
      if (attemptId !== victim.bot.journeyAttemptId) continue;
      const pilot = players.get(playerId);
      const active = pilot && journeyStore.activeSnapshot(pilot.pilotId, attemptId);
      if (active && (active.targetId === victimId || (journeyCrossfireMission(active?.missionId)||active?.missionId===journeyDallas17.id||active?.missionId===journeyDallas18.id)&&(active.secondaryTargetId===victimId||(active.missionId===journeyDallas17.id||active.missionId===journeyDallas18.id)&&active.rearGuardThirdId===victimId||active.missionId===journeyDallas18.id&&active.rearGuardFourthId===victimId) || active?.missionId === journeyDallas23.id &&
        active.secondaryTargetId === victimId && active.doublePhase === 'FINAL_FIGHT')) sendJourneyState(playerId, active);
    }
  }
  if (victim.health !== 0) return true;

  if (victim.trainingOwnerId) {
    const trainingOwnerId = victim.trainingOwnerId;
    if(ownerId===trainingOwnerId&&(profileStore.trainingEvidence(owner.pilotId)&2)!==0)profileStore.recordTrainingEvidence(owner.pilotId,4);
    if(ownerId===trainingOwnerId)completeServerTutorialStep(trainingOwnerId,owner,'fire',now);
    victim.lifeState = 'destroyed';
    removePlayerProjectiles(victimId);
    clearLocksForTarget(victimId);
    players.delete(victimId);
    sendToPlayer(trainingOwnerId, {
      type: 'destroyed', cause: 'combat', playerId: victimId, position: victim.position, aircraftType: victim.aircraftType,
      killerId: ownerId, killerDisplayName: owner.displayName, victimDisplayName: victim.displayName, killerScore: owner.score, killerReward: 0,
    });
    sendToPlayer(trainingOwnerId, { type: 'tutorialSignal', signal: 'targetHit' });
    deployment.later(()=>{
      const currentOwner=players.get(trainingOwnerId);
      if(currentOwner?.tutorialMode&&profileStore.tutorialStepsResolved(currentOwner.pilotId))createTrainingTarget(trainingOwnerId,currentOwner);
    },1_500);
    return true;
  }

  markPlayerDestroyed(victimId, victim, now);
  if (victim.bot?.journeyRearGuardEscort && victim.bot.journeyAttemptId) {
    const active = journeyStore.activeSnapshot(owner.pilotId, victim.bot.journeyAttemptId);
    if (active) {
      if(active.missionId===journeyDallas08.id||active.missionId===journeyDallas09.id||active.missionId===journeyDallas10.id||active.missionId===journeyDallas12.id){
        const result=journeyStore.recordRearGuardKill(owner.pilotId,active.attemptId,victimId,now);
        sendJourneyState(ownerId,result??active);
        if(result?.status==='COMPLETED'){
          if(result.missionId===journeyDallas12.id)sendToPlayer(ownerId,{type:'transportFinal',attemptId:result.attemptId,kind:'defeat',at:now});
          removeJourneyHunter(result);
          sendProfile(ownerId,profileStore.getOrCreate(owner.pilotId,owner.displayName),undefined,undefined,active.missionId===journeyDallas12.id?journeyDallas12.name:active.missionId===journeyDallas10.id?journeyDallas10.name:active.missionId===journeyDallas09.id?journeyDallas09.name:journeyDallas08.name);
        }
      } else sendJourneyState(ownerId, active);
    }
  }
  if (victim.bot?.journeyCrossfire && victim.bot.journeySurvivalSlot===undefined && victim.bot.journeyAttemptId) {
    const attemptId = victim.bot.journeyAttemptId;
    const defeated = crossfireDefeatedHunters.get(attemptId) ?? new Set<string>();
    defeated.add(victimId);
    crossfireDefeatedHunters.set(attemptId, defeated);
    crossfireFireCoordinators.get(attemptId)?.revoke(victimId, now);
    crossfireHunterMotion.delete(victimId);
    const active = journeyStore.completeHunter(owner.pilotId,attemptId,victimId,now);
    if (active) sendJourneyState(ownerId, active);
  }
  if (victim.bot?.journeyBreakout && victim.bot.journeyAttemptId) {
    breakoutDefeatedHunters.add(victimId);
    breakoutHunterMotion.delete(victimId);
    const linked = playerJourneyAttempts.get(ownerId);
    if (linked === victim.bot.journeyAttemptId) {
      const active = journeyStore.activeSnapshot(owner.pilotId, linked);
      if ((active?.missionId===journeyDallas19.id||active?.missionId===journeyDallas25.id||active?.missionId===journeyDallas21.id||active?.missionId===journeyDallas22.id||active?.missionId===journeyDallas23.id) && active.targetId === victimId) sendJourneyState(ownerId, active);
    }
  }
  const killer = owner;
  if (killer?.entityType !== 'player') return true;
  const heatKillKey = `${ownerId}:${victimId}`;
  const linkedAttemptId = playerJourneyAttempts.get(ownerId);
  const linkedAttempt = linkedAttemptId ? journeyStore.activeSnapshot(killer.pilotId, linkedAttemptId) : undefined;
  const campaignTargetDefeat = Boolean(victim.bot?.journeyAttemptId && victim.bot.journeyTargetPlayerId === ownerId);
  const journeyHunterKill = !killer.isBot && victim.bot?.journeyAttemptId === linkedAttemptId && (linkedAttempt?.targetId === victimId || (linkedAttempt?.missionId === journeyDallas17.id || linkedAttempt?.missionId === journeyDallas18.id) && [linkedAttempt.secondaryTargetId,linkedAttempt.rearGuardThirdId,...(linkedAttempt.missionId === journeyDallas18.id ? [linkedAttempt.rearGuardFourthId] : [])].includes(victimId)) &&
    (linkedAttempt.missionId === journeyDallasTerritoryDefense01.id || linkedAttempt.missionId === journeyDallas13.id || linkedAttempt.missionId === journeyDallas14.id || linkedAttempt.missionId === journeyDallas17.id || linkedAttempt.missionId === journeyDallas18.id) && victim.bot?.journeyFirstContact &&
    victim.bot?.journeyTargetPlayerId === ownerId
    ? journeyStore.completeHunter(killer.pilotId, linkedAttemptId!, victimId, now) : undefined;
  if (journeyHunterKill) sendJourneyState(ownerId, journeyHunterKill);
  if (!killer.isBot && victim.bot?.journeyLegendary && linkedAttempt?.missionId === journeyDallas24.id &&
    victim.bot.journeyAttemptId === linkedAttemptId && victim.bot.journeyTargetPlayerId === ownerId) {
    const result = journeyStore.defeatLegendaryAce(killer.pilotId, linkedAttemptId!, victimId);
    if (result) sendJourneyState(ownerId, result);
  }
  const eligibleForReward = isHumanPilot(killer) && progressionEnabled(killer) && (recentHeatKills.get(heatKillKey) ?? 0) <= now - heatKillCooldownMs;
  if (eligibleForReward) {
    recentHeatKills.set(heatKillKey, now);
    // Bot takedowns retain their score reward, never a renewable
    // Heat/combo source. Human-versus-human combat retains the full path.
    if (!victim.isBot) {
      addHeat(ownerId, heatGains.kill, now);
      registerChaosAction(ownerId, 'hit', now);
    }
  }
  if (eligibleForReward && !campaignTargetDefeat) missionSignal(ownerId, { type: 'kill', at: now, targetId: victimId, isBot: victim.isBot, valid: true, controlledTerritories: controlledTerritoryIds(ownerId, killer.cityId) });
  const rewardScale = victim.isBot ? botKillRewardMultiplier : 1;
  const baseKillReward = eligibleForReward ? rewardWithHeat(ownerId, 500 * rewardScale, 0, now) : { score: 0, credits: 0, multiplier: 1 };
  const killReward = victim.bot?.journeySurvivalSlot!==undefined ? {...baseKillReward,score:0,credits:0} : campaignTargetDefeat ? { ...baseKillReward, credits: 0 } : baseKillReward;
  killer.score += killReward.score;
  persistScore(killer, killReward.score);
  if (isHumanPilot(killer)) {
    if (eligibleForReward) { const metrics = flightAnalytics.get(ownerId); if (metrics) metrics.kills += 1; recordAnalytics(ownerId, 'combat_kill', { source: victim.isBot ? 'bot' : 'pilot' }, now); }
    const killerReward = campaignTargetDefeat || !progressionEnabled(killer) ? undefined
      : profileStore.awardServerRewardAndXp(killer.pilotId, killReward.credits, { kills: victim.isBot ? 0 : 1 }, 'COMBAT_REWARD', undefined,
        eligibleForReward && victim.isBot && !killer.skyDuelMode && !killer.skyDuelPractice
          ? { source: 'AI_KILL', eventId: `${victimId}:${now}`, cityId: killer.cityId, now } : undefined);
    const killerProfile = campaignTargetDefeat ? profileStore.getOrCreate(killer.pilotId, killer.displayName) : killerReward?.profile;
    if (killerProfile) sendProfile(ownerId, killerProfile, undefined, undefined, victim.isBot ? 'AI Pilot Destroyed' : 'Enemy Destroyed');
    if (killerReward?.xp) reportPilotXp(ownerId, 'AI_KILL', killerReward.xp, now);
    if (eligibleForReward && shotDistance > 0 && profileStore.updatePersonalRecord(killer.pilotId, 'longest_kill', shotDistance, killer.cityId, now)) {
      recordAnalytics(ownerId, 'personal_record_broken', { metadata: { recordType: 'longest_kill', value: Math.round(shotDistance) } }, now);
      sendProfile(ownerId, profileStore.getOrCreate(killer.pilotId, killer.displayName));
    }
    if (eligibleForReward && !victim.isBot) recordObjectiveActivity(ownerId, 'kill');
  }
  const destroyedMessage = {
    type: 'destroyed', cause: 'combat', playerId: victimId, position: victim.position, aircraftType: victim.aircraftType, killerId: ownerId, killerDisplayName: killer.publicAlias ?? killer.displayName, victimDisplayName: victim.publicAlias ?? victim.displayName, killerScore: killer.score, killerReward: killReward.score,
  };
  if (victim.bot?.journeyRearGuardEscort || victim.bot?.journeyFirstContact || victim.bot?.journeyCrossfire) sendToPlayer(ownerId, destroyedMessage);
  else broadcastToCity(cityId, destroyedMessage);
  broadcastLeaderboard(cityId);
  if (victim.bot?.journeyAttemptId) removeBot(victimId);
  if(victim.bot?.journeySurvivalSlot===undefined){
    updateKing(cityId, cityKings.get(cityId) === victimId ? ownerId : undefined);
    handleWantedDestruction(ownerId, victimId, now);
  }
  const pvp = challengeForPlayer(ownerId);
  if (pvp?.mode === 'dogfight' && (pvp.challengerId === victimId || pvp.opponentId === victimId)) completePvpChallenge(pvp, ownerId, now);
  return true;
}

function markPlayerDestroyed(victimId: string, victim: PlayerState, now: number): void {
  if (victim.airAssaultId) {
    if (victim.lifeState === 'destroyed') return;
    victim.lifeState = 'destroyed';
    victim.health = 0;
    removePlayerProjectiles(victimId);
    clearLocksForTarget(victimId);
    const encounter = airAssaultEncounters.get(victim.airAssaultOwnerId!);
    if (encounter) {
      sendToPlayer(encounter.ownerId, { type: 'destroyed', cause: 'crash', playerId: victimId,
        position: victim.position, aircraftType: victim.aircraftType, victimDisplayName: victim.displayName,
        killerScore: 0, killerReward: 0 });
      if (victim.isBot) encounter.defeated(victimId, now);
      else encounter.end('destroyed', now);
    }
    return;
  }
  if (victim.skyDuelMode) {
    if (victim.lifeState === 'destroyed') return;
    victim.lifeState = 'destroyed';
    victim.health = 0;
    setServerLock(victimId, victim);
    clearLocksForTarget(victimId);
    if (skyDuelCombatStep && victim.skyDuelMatchId) skyDuelCombatDeaths.add(victimId);
    else removePlayerProjectiles(victimId);
    return;
  }
  if(recoverCoinHunt(victimId,now))return;
  // Mark destruction before another shot/collision can inspect this player.
  victim.lifeState = 'destroyed';
  victim.stuntEvidence?.interruptTurn();
  failPlayerJourney(victimId, 'CRASHED', now);
  missionSignal(victimId, { type: 'lostFlight', at: now });
  victim.health = 0;
  reduceHeatAfterDestruction(victimId, now);
  playerChaos.delete(victimId);
  activeChallenges.delete(victimId);
  removeTerritoryContribution(victimId);
  const activeRiskZone = cityEvents.get(victim.cityId);
  if (activeRiskZone?.lifecycle === 'active' && activeRiskZone.type === 'riskZone') {
    activeRiskZone.progress.delete(victimId);
    activeRiskZone.participants.delete(victimId);
  }
  if (isHumanPilot(victim)) {
    flushFlightRecords(victimId, victim);
    recordAnalytics(victimId, 'crash', { source: 'destruction' }, now);
    if (flightAnalytics.has(victimId)) recordAnalytics(victimId, 'flight_crashed', { source: 'combat' }, now);
    const victimProfile = progressionEnabled(victim) ? profileStore.awardServerReward(victim.pilotId, 0, { deaths: 1 }) : undefined;
    if (victimProfile) {
      const boundaryProfile = profileStore.consumeExpiredFighterTrial(victim.pilotId, now) ?? victimProfile;
      victim.profile = boundaryProfile;
      sendProfile(victimId, boundaryProfile);
    }
  } else if (victim.bot) {
    victim.bot.phase = 'respawn';
    victim.bot.respawnAt = now + 7_000;
  }
  setServerLock(victimId, victim);
  clearLocksForTarget(victimId);
  removePlayerProjectiles(victimId);
}

function applyAircraftCollision(firstId: string, secondId: string, now: number): boolean {
  const first = players.get(firstId), second = players.get(secondId);
  if (!first || !second || first.tutorialMode || second.tutorialMode || playerJourneyRunwayPrep.has(firstId) || playerJourneyRunwayPrep.has(secondId) || firstId === secondId || first.cityId !== second.cityId ||
      focusedBotInteractionExcluded(firstId, first, secondId, second) ||
      !sameCombatContext(first, second) ||
      first.entityType !== 'player' || second.entityType !== 'player' ||
      first.lifeState !== 'alive' || second.lifeState !== 'alive' ||
      !first.hasRespawnTransform || !second.hasRespawnTransform ||
      now < first.spawnProtectedUntil || now < second.spawnProtectedUntil ||
      now - first.lastStateAt > combatTransformFreshMs || now - second.lastStateAt > combatTransformFreshMs) return false;
  // Parked pilots cannot collide while taxiing or taking off.
  if (!first.skyDuelMatchId && (runwayOrTaxiSpawnArea(first) || runwayOrTaxiSpawnArea(second))) return false;
  const relativeAllowance = Math.min(30, (Math.hypot(first.velocity.x, first.velocity.y, first.velocity.z) +
    Math.hypot(second.velocity.x, second.velocity.y, second.velocity.z)) * 0.1);
  const distance = Math.hypot(first.position.x - second.position.x, first.position.y - second.position.y, first.position.z - second.position.z);
  const visibleRadius = remoteAircraftCollisionRadius(gameplayAircraftType(second), distance);
  if (distance > visibleRadius + relativeAllowance) return false;
  if(first.airAssaultId){markPlayerDestroyed(firstId,first,now);markPlayerDestroyed(secondId,second,now);return true;}
  if (first.skyDuelMatchId) {
    const session = skyDuelSessions.get(first.skyDuelMatchId);
    if (!session || session.phase !== 'active' || now >= session.startedAt + competitiveModes.skyDuel.durationMs) return false;
    markPlayerDestroyed(firstId, first, now);
    markPlayerDestroyed(secondId, second, now);
    skyDuelScoreDestruction(session, firstId, now);
    skyDuelScoreDestruction(session, secondId, now);
    for (const [victimId, killerId, victim, killer] of [
      [firstId, secondId, first, second], [secondId, firstId, second, first],
    ] as const) sendSkyDuel(session, { type: 'destroyed', cause: 'collision', playerId: victimId,
      position: victim.position, aircraftType: victim.aircraftType, killerId,
      killerDisplayName: killer.publicAlias ?? killer.displayName, victimDisplayName: victim.publicAlias ?? victim.displayName,
      killerScore: 0, killerReward: 0 });
    sendSkyDuelScore(session);
    return true;
  }
  markPlayerDestroyed(firstId, first, now);
  markPlayerDestroyed(secondId, second, now);
  broadcastToCity(first.cityId, { type: 'destroyed', cause: 'collision', playerId: firstId, position: first.position, aircraftType: first.aircraftType, killerId: secondId, killerDisplayName: second.publicAlias ?? second.displayName, victimDisplayName: first.publicAlias ?? first.displayName, killerScore: second.score, killerReward: 0 });
  broadcastToCity(first.cityId, { type: 'destroyed', cause: 'collision', playerId: secondId, position: second.position, aircraftType: second.aircraftType, killerId: firstId, killerDisplayName: first.publicAlias ?? first.displayName, victimDisplayName: second.publicAlias ?? second.displayName, killerScore: first.score, killerReward: 0 });
  broadcastLeaderboard(first.cityId);
  updateKing(first.cityId);
  handleWantedDestruction(secondId, firstId, now);
  handleWantedDestruction(firstId, secondId, now);
  return true;
}

function assistedTracerSpeed(velocity: Vector3, origin: Vector3, target: Vector3): number {
  return ballisticShotSpeed(velocity, normalize({ x: target.x - origin.x, y: target.y - origin.y, z: target.z - origin.z }));
}

function createFortressAssistedShot(playerId: string, player: PlayerState, targetId: string,
    clientShotId: string | undefined, fireTransform: Transform | undefined, shotAim: {x:number;y:number}): boolean {
  const now = Date.now();
  // Match aircraft combat: validate the bounded fire pose, not an additional
  // older transform that can cross the range boundary between state packets.
  if (player.lockedTargetId !== targetId || player.assistedAim?.targetId !== targetId ||
      now-player.assistedAim.updatedAt>500 || !canFire(player,now,playerId)) return false;
  const target = fortressLockSolution(playerId,player,now,targetId,undefined,undefined,fireTransform ?? player);
  if (!target || !insideDynamicLock(target.local.x,target.local.y,target.local.z,shotAim)) return false;
  player.lastFireAt = now;
  const shotId = randomUUID();
  sendToPlayer(playerId,{type:'assistedShot',shotId,ownerId:playerId,targetId,
    origin:target.origin,targetPosition:target.position,
    speed:assistedTracerSpeed(player.velocity,target.origin,target.position),clientShotId});
  // Reuse the exact component collision, damage, mission and reward path.
  // No client-provided target point or health change is accepted.
  applyTransportHit(playerId,target.origin,target.end,now,0,projectileDamageForAircraft(player.aircraftType),shotId);
  return true;
}

// Dr. Boss uses the same authoritative locked-hit contract as aircraft and giant planes.
function createMonsterAssistedShot(playerId:string,player:PlayerState,targetId:string,clientShotId:string|undefined,
    fireTransform:Transform|undefined,shotAim:{x:number;y:number}):boolean {
  const now=Date.now(),attemptId=playerJourneyAttempts.get(playerId);
  const attempt=attemptId?journeyStore.activeSnapshot(player.pilotId,attemptId):undefined;
  if(attempt?.missionId!==journeyDallas23.id&&attempt?.missionId!==journeyDallas19.id)return false;
  if(player.lockedTargetId!==targetId||player.assistedAim?.targetId!==targetId||
      now-player.assistedAim.updatedAt>500||!canFire(player,now,playerId))return false;
  const target=monsterLockSolution(playerId,player,now,fireTransform??player);
  if(!target||target.id!==targetId||!insideDynamicLock(target.local.x,target.local.y,target.local.z,shotAim))return false;
  const shotId=randomUUID();
  const hit=applyMonsterHit(playerId,player.cityId,target.origin,target.end,now,projectileDamageForAircraft(player.aircraftType),0,monsterImpact=>{
    // Send the confirmed contact before mission/monster state so feedback waits for this tracer.
    sendToPlayer(playerId,{type:'assistedShot',shotId,ownerId:playerId,targetId,origin:target.origin,
      targetPosition:monsterImpact.position,speed:assistedTracerSpeed(player.velocity,target.origin,monsterImpact.position),clientShotId,monsterImpact});
  });
  if(hit)player.lastFireAt=now;
  return hit;
}

function createSharpshooterAssistedShot(playerId:string,player:PlayerState,targetId:string,clientShotId:string|undefined,
    fireTransform:Transform|undefined,shotAim:{x:number;y:number}):boolean {
  const now=Date.now();
  if(!validSharpshooterLock(playerId,player,now)||player.lockedTargetId!==targetId||!canFire(player,now,playerId))return false;
  const target=sharpshooterLockSolution(playerId,player,now,targetId,fireTransform??player);
  if(!target||!insideDynamicLock(target.local.x,target.local.y,target.local.z,shotAim))return false;
  const origin=muzzleTransform(fireTransform??player,shotAim).position;
  if(sharpshooterHitFraction(target.target,target.target.stage,origin,target.position,target.elapsed,0.000001,(fireTransform??player).position)===null)return false;
  const attemptId=playerJourneyAttempts.get(playerId)!;
  const advanced=journeyStore.hitSharpshooter(player.pilotId,attemptId,target.target.stage,now);
  if(!advanced)return false;
  player.lastFireAt=now;
  sendToPlayer(playerId,{type:'assistedShot',shotId:randomUUID(),ownerId:playerId,targetId,origin,
    targetPosition:target.position,speed:assistedTracerSpeed(player.velocity,origin,target.position),clientShotId});
  sendJourneyState(playerId,advanced);
  if(advanced.status==='COMPLETED')sendProfile(playerId,profileStore.getOrCreate(player.pilotId,player.displayName),undefined,undefined,journeySharpshooterMission(advanced.missionId)!.name);
  return true;
}

function createAssistedShot(
  playerId: string,
  player: PlayerState,
  targetId: string,
  clientShotId: string | undefined,
  fireTransform: Transform | undefined,
  shotAim: { x: number; y: number },
): boolean {
  if (targetId.startsWith('monster:')) return createMonsterAssistedShot(playerId,player,targetId,clientShotId,fireTransform,shotAim);
  if (targetId.startsWith('bullseye:')) return createSharpshooterAssistedShot(playerId,player,targetId,clientShotId,fireTransform,shotAim);
  if (targetId.startsWith('transport:')) return createFortressAssistedShot(playerId,player,targetId,clientShotId,fireTransform,shotAim);
  const now = Date.now();
  const target = currentLockedTarget(playerId, player, targetId, now, fireTransform);
  if (!target || !canFire(player, now, playerId)) return false;
  const local = targetInAircraftSpace(fireTransform ?? player, target);
  if (!insideDynamicLock(local.x, local.y, local.z, shotAim)) return false;
  player.lastFireAt = now;
  sendIncomingFire(targetId, playerId);
  const muzzle = muzzleTransform(fireTransform ?? player, undefined, gameplayAircraftType(player));
  const assistedShot = {
    type: 'assistedShot',
    shotId: randomUUID(),
    ownerId: playerId,
    targetId,
    origin: muzzle.position,
    targetPosition: target.position,
    speed: assistedTracerSpeed(player.velocity, muzzle.position, target.position),
    clientShotId,
  };
  if (player.skyDuelMatchId) {
    const session = skyDuelSessions.get(player.skyDuelMatchId);
    if (session) sendSkyDuel(session, assistedShot);
  } else if (player.airAssaultId) sendToPlayer(player.airAssaultOwnerId ?? playerId, assistedShot);
  else if (target.bot?.journeyRearGuardEscort) sendToPlayer(playerId, assistedShot);
  else broadcastToCity(player.cityId, assistedShot);
  // A server-valid lock is an assisted hit.  Damage can only fail here if a
  // concurrent lifecycle transition made the target invalid after validation;
  // do not turn that already-emitted assisted shot into a second ballistic one.
  if (!applyCombatHit(playerId, targetId, player.cityId, now, projectileDamageForAircraft(player.aircraftType), Math.hypot(local.x, local.y, local.z),
    { impactId: assistedShot.shotId, impactPosition: assistedShot.targetPosition })) {
    logLockShotReject(playerId, player, targetId, fireTransform, 'damage_state_changed', now);
  }
  return true;
}

function applyEventAircraftHit(ownerId: string, cityId: CityId, start: Vector3, end: Vector3, now: number, damage: number): boolean {
  const event = cityEvents.get(cityId);
  if (!event || event.lifecycle !== 'active' || (event.type !== 'aceIntercept' && event.type !== 'vipEscort') || !event.bossHealth || event.bossHealth <= 0) return false;
  // This is a server-only event target: it never enters player lock or collision paths.
  const bossPosition = eventRoutePosition(event, now);
  const owner = players.get(ownerId);
  if (!owner || owner.tutorialMode || owner.cityId !== cityId || owner.lifeState !== 'alive') return false;
  const distance = Math.hypot(owner.position.x - bossPosition.x, owner.position.y - bossPosition.y, owner.position.z - bossPosition.z);
  const hitRadius = event.eventAircraftType ? remoteAircraftContactRadius(event.eventAircraftType, distance) : 14;
  if (distanceToSegmentSquared(bossPosition, start.x, start.y, start.z, end) > hitRadius * hitRadius) return false;
  const damageDealt = Math.min(event.bossHealth, damage);
  if (event.type === 'vipEscort') {
    event.bossHealth -= damageDealt;
    if (event.bossHealth > 0) broadcastEvent(event);
    else setEventTerminal(event, 'failed', now);
    return true;
  }
  event.participants.add(ownerId);
  event.damageContribution.set(ownerId, (event.damageContribution.get(ownerId) ?? 0) + damageDealt);
  event.bossHealth -= damageDealt;
  if (event.bossHealth > 0) { broadcastEvent(event); return true; }
  const template = eventTemplateFor(event);
  const totalDamage = Math.max(1, [...event.damageContribution.values()].reduce((sum, value) => sum + value, 0));
  for (const [playerId, damage] of event.damageContribution) {
    const share = 0.4 + 0.6 * damage / totalDamage;
    awardEventPlayer(event, playerId, Math.round((template?.rewardScore ?? 0) * share), Math.round((template?.rewardCredits ?? 0) * share), 'ACE INTERCEPT CONTRIBUTION', false);
  }
  event.winnerId = [...event.damageContribution.entries()].sort((left, right) => right[1] - left[1])[0]?.[0];
  missionSignal(ownerId, { type: 'event', at: now, eventId: event.id, eventType: event.type, result: 'aceDestroyed' });
  setEventTerminal(event, 'completed', now);
  return true;
}

function applyMonsterHit(ownerId: string, cityId: CityId, start: Vector3, end: Vector3, now: number, damage: number,delta:number,onImpact?:(impact:{attemptId:string;position:Vector3;bodyPosition:Vector3;yaw:number;sequence:number})=>void): boolean {
  const owner = players.get(ownerId);
  const attemptId = playerJourneyAttempts.get(ownerId);
  if (!owner || owner.isBot || owner.cityId !== 'dallas' || cityId !== 'dallas' || !attemptId) return false;
  const encounter = monsterEncounters.get(attemptId);
  if (!encounter || encounter.playerId !== ownerId) return false;
  const attempt = journeyStore.activeSnapshot(owner.pilotId, attemptId);
  if (((attempt?.missionId!==journeyDallas19.id&&attempt?.missionId!==journeyDallas25.id&&attempt?.missionId!==journeyDallas21.id&&attempt?.missionId!==journeyDallas22.id&&attempt?.missionId!==journeyDallas23.id)&&attempt?.missionId!==journeyDallas20.id) || attempt.status !== 'RACING' ||
    attempt.deadlineAt === null || now >= attempt.deadlineAt) return false;
  const amount=encounter.engine.damage({encounterId:attemptId,source:owner.pilotId,sequence:++encounter.damageSequence,from:start,to:end,amount:damage,radius:1,delta});
  if(!amount)return false;
  const hit=journeyStore.hitMonster(owner.pilotId,attemptId,now,amount);
  if(!hit){disposeM19(encounter);monsterEncounters.delete(attemptId);return false;}
  encounter.hitSequence++;encounter.hitPosition={...(encounter.engine.damageImpact??end)};
  if((attempt.missionId===journeyDallas19.id||attempt.missionId===journeyDallas25.id||attempt.missionId===journeyDallas21.id||attempt.missionId===journeyDallas22.id||attempt.missionId===journeyDallas23.id))onImpact?.({attemptId,position:encounter.hitPosition,bodyPosition:{...encounter.frame.position},yaw:encounter.frame.yaw,sequence:encounter.hitSequence});
  sendJourneyState(ownerId, hit);
  if (hit.status === 'COMPLETED') {
    sendToPlayer(ownerId, { type: 'monsterFinal', attemptId, kind: 'defeat', at: now });
    removeJourneyHunter(hit);
    sendProfile(ownerId, profileStore.getOrCreate(owner.pilotId, owner.displayName), undefined, undefined, attempt.missionId===journeyDallas19.id?journeyDallas19.name:journeyDallas25.name);
  }
  return true;
}

function damageMonsterPilot(encounter: M19Encounter, pilot: PlayerState, amount: number, now: number, monsterFireball: boolean): void {
  if (pilot.lifeState !== 'alive' || now < pilot.spawnProtectedUntil) return;
  pilot.health = Math.max(0, pilot.health - amount);
  airportRepairStays.delete(encounter.playerId);
  broadcastToCity('dallas', { type: 'damage', playerId: encounter.playerId, shooterId: `monster:${encounter.attemptId}`,
    health: pilot.health, maxHealth: maxHealthForAircraft(pilot.aircraftType, pilot), damage: amount,
    ...(monsterFireball ? { monsterFireball: true } : {}) });
  if (pilot.health === 0) {
    failPlayerJourney(encounter.playerId, 'MONSTER_KILLED', now);
    markPlayerDestroyed(encounter.playerId, pilot, now);
  }
}

function updateMonsterEncounters(now:number):void {
 for(const encounter of monsterEncounters.values()){
  if(pausedJourneyAttempts.has(encounter.attemptId))continue;
  const pilot=players.get(encounter.playerId),attempt=pilot&&journeyStore.activeSnapshot(pilot.pilotId,encounter.attemptId);
  if(!pilot||((attempt?.missionId!==journeyDallas19.id&&attempt?.missionId!==journeyDallas25.id&&attempt?.missionId!==journeyDallas21.id&&attempt?.missionId!==journeyDallas22.id&&attempt?.missionId!==journeyDallas23.id)&&attempt?.missionId!==journeyDallas20.id)||attempt.status!=='RACING'||attempt.deadlineAt===null||now>=attempt.deadlineAt)continue;
  if((attempt.missionId===journeyDallas21.id||attempt.missionId===journeyDallas22.id)&&playerJourneyRunwayPrep.has(encounter.playerId))continue;
  const threats=[];
  for(const id of encounter.projectileIds){const shot=projectiles.get(id);if(shot&&threats.length<32)threats.push({id:shot.projectileId,encounterId:encounter.attemptId,position:shot.position,velocity:{x:shot.direction.x*shot.speed,y:shot.direction.y*shot.speed,z:shot.direction.z*shot.speed},radius:1});}
  const drBoss = attempt.missionId === journeyDallas23.id || attempt.missionId === journeyDallas19.id;
  const pilotAirborne = !drBoss || landingFlightState.get(encounter.playerId)?.airborne === true && !runwayCombatProtected(encounter.playerId,pilot);
  stepM19(encounter,pilot.position,pilot.velocity,aircraftHitRadii[pilot.aircraftType],now,threats,pilotAirborne);
  for (const event of encounter.events) {
    const amount = permittedM19Damage(encounter, event, now);
    if (amount > 0)
      damageMonsterPilot(encounter, pilot, amount, now, event.type === 'projectile' && event.ability === 'fireball-barrage');
  }
  const cityImpact = drBoss && encounter.events.some(event => event.type === 'city-fireball-impact' || event.type === 'roar');
  if((now-encounter.lastBroadcastAt>=100||cityImpact)&&pilot.lifeState==='alive'){
   encounter.lastBroadcastAt=now;const f=encounter.frame,a=f.ability;
   sendToPlayer(encounter.playerId,{type:'monsterState',attemptId:encounter.attemptId,x:f.position.x,y:f.position.y,z:f.position.z,yaw:f.yaw,
    phase:a&&['WARNING','WINDUP'].includes(a.stage)?'windup':'walk',hitSequence:encounter.hitSequence,hitPosition:encounter.hitPosition,
    velocity:f.velocity,yawVelocity:f.yawVelocity,gaitPhase:f.gait,aimYaw:f.headYaw,aimPitch:f.headPitch,jumpProgress:null,
    titan:{...f,destroyedSites:[...encounter.destroyedSites],claimedDebris:[...encounter.debris]},shots:[],serverNow:now,
    fireballAudio: encounter.fireballAudio });
   encounter.fireballAudio.length = 0;
  }
 }
}

function applyTransportHit(ownerId: string, start: Vector3, end: Vector3, now: number, delta: number, damage: number, hitShotId?: string, projectile?: ProjectileState): boolean {
    const owner = players.get(ownerId), id = playerJourneyAttempts.get(ownerId), e = id ? transportEncounters.get(id) : undefined;
    if (!owner || owner.isBot || owner.cityId !== 'dallas' || !e || e.playerId !== ownerId)
        return false;
    const a = journeyStore.activeSnapshot(owner.pilotId, e.attemptId);
    if (a?.status !== 'RACING' || a.deadlineAt === null || now >= a.deadlineAt)
        return false;
    const sideGuns = e.crossfire?.guns.slice(1);
    const beforePose = {...transportPose(now - delta * 1000 - e.startedAt, e.altitude, e.durationMs, e.missionId),gunYaw:e.gunYaw,gunPitch:e.gunPitch,sideGuns};
    const afterPose = {...transportPose(now - e.startedAt, e.altitude, e.durationMs, e.missionId),gunYaw:e.gunYaw,gunPitch:e.gunPitch,sideGuns};
    const fortressHit = a.missionId === journeyDallas11.id || a.missionId === journeyDallas12.id ? transportFortressImpact(start, end, beforePose, afterPose,
      true) : undefined;
    const hit = fortressHit?.point ?? (a.missionId === journeyDallas11.id || a.missionId === journeyDallas12.id ? undefined : transportImpact(start, end, beforePose, afterPose));
    if (!hit || segmentBlockedByBuildings(start, hit, transportBuildings) || hit.y <= dallasTerrain.elevationAt(hit.x, hit.z))
        return false;
    // Armored hull shots are consumed but cannot mutate health or rewards.
    if (fortressHit?.component === 'armor') return true;
    const result = fortressHit ? journeyStore.hitFortressComponent(owner.pilotId, e.attemptId, fortressHit.component, now, damage)
      : journeyStore.hitTransport(owner.pilotId, e.attemptId, now, damage);
    if (!result) return true;
    if (e.fortressTurrets) {
      e.fortressTurrets[0] = result.fortressLeftHealth ?? 0;
      e.fortressTurrets[1] = result.fortressRightHealth ?? 0;
      for (const gun of [1, 2]) if (e.fortressTurrets[gun - 1] === 0 && e.crossfire) {
        e.crossfire.guns[gun]!.warningUntil = 0;
        if (e.crossfire.activeGun === gun) { e.crossfire.activeGun = null; e.crossfire.shotsRemaining = 0; }
      }
      if (a.missionId === journeyDallas12.id && a.finalPhase === 'TURRETS' && result.finalPhase === 'CORE')
        removePlayerProjectiles(ownerId);
    }
    e.hitSequence++;
    e.hitPosition = hit;
    e.hitShotId = hitShotId;
    if (result.missionId === journeyDallas09.id) beginReinforcementWave(result, now);
    const armored = result.missionId === journeyDallas11.id || result.missionId === journeyDallas12.id;
    const giantDestroyed = result.monsterHealth === 0 &&
      (!armored || result.fortressLeftHealth === 0 && result.fortressRightHealth === 0) &&
      (a.monsterHealth !== 0 || armored && (a.fortressLeftHealth !== 0 || a.fortressRightHealth !== 0));
    if (giantDestroyed || result.status === 'COMPLETED') {
        const origin = projectile ? {
            x: end.x - projectile.direction.x * projectile.traveled,
            y: end.y - projectile.direction.y * projectile.traveled,
            z: end.z - projectile.direction.z * projectile.traveled,
        } : start;
        const finishingShot = hitShotId ? {
            id: hitShotId, origin, impact: hit, pose: afterPose,
            speed: projectile?.speed ?? assistedTracerSpeed(owner.velocity, origin, hit),
        } : undefined;
        sendToPlayer(ownerId, { type: 'transportFinal', attemptId: e.attemptId, kind: 'defeat', at: now, finishingShot });
    }
    sendJourneyState(ownerId, result);
    if (result.status === 'COMPLETED') {
        removeJourneyHunter(result);
        sendProfile(ownerId, profileStore.getOrCreate(owner.pilotId, owner.displayName), undefined, undefined,
          result.missionId === journeyDallas12.id ? journeyDallas12.name : result.missionId === journeyDallas11.id ? journeyDallas11.name : result.missionId === journeyDallas10.id ? journeyDallas10.name : result.missionId === journeyDallas09.id ? journeyDallas09.name : result.missionId === journeyDallas08.id ? journeyDallas08.name : journeyDallas07.name);
    }
    return true;
}
function updateTransportEncounters(now: number): void {
    for (const e of transportEncounters.values()) {
        if (pausedJourneyAttempts.has(e.attemptId)) continue;
        const pilot = players.get(e.playerId), a = pilot && journeyStore.activeSnapshot(pilot.pilotId, e.attemptId);
        if (!pilot || a?.status !== 'RACING' || a.deadlineAt === null || now >= a.deadlineAt)
            continue;
        if(a.monsterHealth===0 && (a.missionId===journeyDallas08.id || a.missionId===journeyDallas09.id || a.missionId===journeyDallas10.id ||
          a.missionId===journeyDallas12.id && a.fortressLeftHealth===0 && a.fortressRightHealth===0))continue;
        const previousTickAt=e.lastTickAt;
        const dt = Math.max(0, Math.min(.1, (now - previousTickAt) / 1000));
        const pose = stepTransportEncounter(e, pilot.position, pilot.velocity, transportBuildings, now);
        const previousPilot=e.lastCollisionPilotPosition??{x:pilot.position.x-pilot.velocity.x*dt,y:pilot.position.y-pilot.velocity.y*dt,z:pilot.position.z-pilot.velocity.z*dt};
        const previousRotation=e.lastCollisionPilotRotation??pilot.rotation;
        e.lastCollisionPilotPosition={...pilot.position};
        e.lastCollisionPilotRotation={...pilot.rotation};
        const fortress=a.missionId===journeyDallas11.id||a.missionId===journeyDallas12.id;
        const sideGuns=e.crossfire?.guns.slice(1);
        const beforePose={...transportPose(previousTickAt-e.startedAt,e.altitude,e.durationMs,e.missionId),gunYaw:e.gunYaw,gunPitch:e.gunPitch,sideGuns};
        const transportHit=transportAircraftImpact(previousPilot,pilot.position,previousRotation,pilot.rotation,pilot.aircraftType,beforePose,
          {...pose,gunYaw:e.gunYaw,gunPitch:e.gunPitch,sideGuns},fortress);
        if (pilot.lifeState === 'alive' && transportHit) {
            sendToPlayer(e.playerId, { type: 'transportCollision', attemptId: e.attemptId, position: transportHit });
            failPlayerJourney(e.playerId, 'CRASHED', now);
            markPlayerDestroyed(e.playerId, pilot, now);
            continue;
        }
        for (let i = e.shots.length - 1; i >= 0; i--) {
            const shot = e.shots[i]!, before = { ...shot.position }, step = Math.min(shot.speed * dt, COMBAT_RANGE - shot.traveled);
            shot.position.x += shot.direction.x * step;
            shot.position.y += shot.direction.y * step;
            shot.position.z += shot.direction.z * step;
            shot.traveled += step;
            if (segmentBlockedByBuildings(before, shot.position, transportBuildings) || shot.position.y <= dallasTerrain.elevationAt(shot.position.x, shot.position.z)) {
                e.shots.splice(i, 1);
                continue;
            }
            const hitTime = sweptProjectileHitTime(pilot, before.x, before.y, before.z, shot.position, dt);
            if (hitTime !== undefined) {
                e.shots.splice(i, 1);
                if (pilot.lifeState === 'alive' && now >= pilot.spawnProtectedUntil) {
                    const shotDamage = e.missionId===journeyDallas10.id ? journeyDallas10.gunShotDamage : e.fortressTurrets ? journeyDallas11.gunShotDamage : transportTuning.shotDamage;
                    pilot.health = Math.max(0, pilot.health - shotDamage);
                    const contactTravel = step * hitTime;
                    const transportImpact = { ...shot, traveled: shot.traveled - step + contactTravel, position: {
                        x: before.x + shot.direction.x * contactTravel,
                        y: before.y + shot.direction.y * contactTravel,
                        z: before.z + shot.direction.z * contactTravel,
                    } };
                    sendToPlayer(e.playerId, { type: 'damage', playerId: e.playerId, shooterId: `transport:${e.attemptId}`,
                        health: pilot.health, maxHealth: maxHealthForAircraft(pilot.aircraftType, pilot), damage: shotDamage,
                        impactId: shot.id, impactPosition: transportImpact.position, transportImpact });
                    if (!pilot.health) {
                        failPlayerJourney(e.playerId, 'CRASHED', now);
                        markPlayerDestroyed(e.playerId, pilot, now);
                    }
                }
            }
            else if (shot.traveled >= COMBAT_RANGE)
                e.shots.splice(i, 1);
        }
        if (now - e.lastBroadcastAt >= 100) {
            e.lastBroadcastAt = now;
            sendToPlayer(e.playerId, { type: 'transportState', attemptId: e.attemptId, fortress: a.missionId===journeyDallas11.id || a.missionId===journeyDallas12.id ? {leftHealth:a.fortressLeftHealth??0,rightHealth:a.fortressRightHealth??0,coreHealth:a.monsterHealth??0,phase:a.finalPhase}:undefined, pose, gunYaw: e.gunYaw, gunPitch: e.gunPitch, warningUntil: e.warningUntil, crossfireGuns:e.crossfire?.guns, activeGun:e.crossfire?.activeGun, hitSequence:e.hitSequence, hitPosition:e.hitPosition, hitShotId:e.hitShotId, health:a.monsterHealth, shots:e.shots, serverNow:now });
        }
    }
}

function combatPartition(playerId: string, player: PlayerState): string {
  if (player.airAssaultId) return `assault:${player.airAssaultId}`;
  if (player.skyDuelMode) return `duel:${player.skyDuelMatchId ?? playerId}`;
  const attemptId = player.bot?.journeyAttemptId ?? playerJourneyAttempts.get(playerId);
  if (attemptId) return `journey:${attemptId}`;
  if (player.trainingOwnerId || player.tutorialMode) return `training:${player.trainingOwnerId ?? playerId}`;
  return '';
}

const combatSpatialIndex = new CombatSpatialIndex<{ cityId: CityId; partition: string; position: Vector3; id: string; player: PlayerState }>();
const combatNearbyPlayers: { cityId: CityId; partition: string; position: Vector3; id: string; player: PlayerState }[] = [];
const maxCombatHitRadius = Math.max(...Object.values(aircraftHitRadii)) * remoteAircraftScale * projectileHitRadiusMultiplier + projectileVisualRadius;
function updateProjectiles(deltaSeconds: number): void {
  const now = Date.now();
  updateRespawningPlayers(now);
  const maxTargetSpeed = new Map<CityId, number>();
  const indexedPlayers: typeof combatNearbyPlayers = [];
  for (const [id, player] of players) if (player.entityType === 'player' && player.lifeState === 'alive') {
    indexedPlayers.push({ cityId: player.cityId, partition: combatPartition(id, player), position: player.position, id, player });
    maxTargetSpeed.set(player.cityId, Math.max(maxTargetSpeed.get(player.cityId) ?? 0, Math.hypot(player.velocity.x, player.velocity.y, player.velocity.z)));
  }
  combatSpatialIndex.rebuild(indexedPlayers);


  for (const projectile of projectiles.values()) {
    const owner = players.get(projectile.ownerId);
    if (pausedJourneyAttempts.has(projectile.privateAttemptId ?? owner?.bot?.journeyAttemptId ?? playerJourneyAttempts.get(projectile.ownerId) ?? '')) continue;
    if (!owner || owner.entityType !== 'player' || owner.lifeState !== 'alive' && !(projectile.skyDuelMatchId && skyDuelCombatDeaths.has(projectile.ownerId)) ||
      projectile.skyDuelMatchId && owner.skyDuelMatchId !== projectile.skyDuelMatchId) {
      removeProjectile(projectile.projectileId);
      continue;
    }
    if (projectile.skyDuelMatchId) {
      const session = skyDuelSessions.get(projectile.skyDuelMatchId);
      if (!session || session.phase !== 'active' || now >= session.startedAt + competitiveModes.skyDuel.durationMs || now < owner.spawnProtectedUntil) {
        removeProjectile(projectile.projectileId); continue;
      }
    }
    if(projectile.airAssaultId&&!airAssaultEncounters.get(owner.airAssaultOwnerId!)?.canFight()){removeProjectile(projectile.projectileId);continue;}
    if(projectile.privateAttemptId){
      const missionPilotId=owner.bot?.journeyAttemptId ? owner.bot.journeyTargetPlayerId : projectile.ownerId;
      const missionPilot=missionPilotId ? players.get(missionPilotId) : undefined;
      const a=missionPilot ? journeyStore.activeSnapshot(missionPilot.pilotId,projectile.privateAttemptId) : undefined;
      if(!missionPilotId || playerJourneyAttempts.get(missionPilotId)!==projectile.privateAttemptId||a?.status!=='RACING'||a.missionId!==journeyDallasMostWantedSurvival01.id&&a.deadlineAt!==null&&now>=a.deadlineAt){removeProjectile(projectile.projectileId);continue;}
    }
    const previousX = projectile.position.x;
    const previousY = projectile.position.y;
    const previousZ = projectile.position.z;
    const start = { x: previousX, y: previousY, z: previousZ };
    const step = Math.min(projectile.speed * deltaSeconds, COMBAT_RANGE - projectile.traveled);
    projectile.position.x += projectile.direction.x * step;
    projectile.position.y += projectile.direction.y * step;
    projectile.position.z += projectile.direction.z * step;
    projectile.traveled += step;

    if (!projectile.airAssaultId && !projectile.skyDuelMatchId && !projectile.skyDuelPractice &&
      !transportEncounters.has(playerJourneyAttempts.get(projectile.ownerId) ?? '') &&
      combatLineBlocked(owner, start, projectile.position)) {
      removeProjectile(projectile.projectileId); continue;
    }
    const missionAttemptId = playerJourneyAttempts.get(projectile.ownerId);
    if (projectile.cityId === 'dallas' && missionAttemptId && monsterEncounters.has(missionAttemptId) &&
      (segmentBlockedByBuildings(start, projectile.position, monsterDistrictBuildings) ||
       projectile.position.y <= dallasTerrain.elevationAt(projectile.position.x, projectile.position.z))) {
      removeProjectile(projectile.projectileId);
      continue;
    }

    const missionAttempt = missionAttemptId ? journeyStore.activeSnapshot(owner.pilotId, missionAttemptId) : undefined;
    const transportMissionId = missionAttempt?.missionId;
    if((missionAttempt && journeySharpshooterMission(missionAttempt.missionId))){
      const targets=missionAttempt.sharpshooter?.targets??[];
      if(targets.length&&projectile.privateAttemptId===missionAttempt.attemptId&&!owner.isBot&&
        missionAttempt.status==='RACING'&&missionAttempt.pausedAt===null&&now<missionAttempt.deadlineAt!){
        const elapsed=now-missionAttempt.startedAt!;
        let target:typeof targets[number]|undefined,fraction:number|null=null;
        for(const item of targets){const contact=sharpshooterHitFraction(item,item.stage,start,projectile.position,elapsed,deltaSeconds,owner.position);
          if(contact!==null&&(fraction===null||contact<fraction)){target=item;fraction=contact;}}
        if(fraction!==null&&target){
          const impact={x:previousX+(projectile.position.x-previousX)*fraction,y:previousY+(projectile.position.y-previousY)*fraction,z:previousZ+(projectile.position.z-previousZ)*fraction};
          const advanced=journeyStore.hitSharpshooter(owner.pilotId,missionAttempt.attemptId,target.stage,now);
          removeProjectile(projectile.projectileId,undefined,impact);
          if(advanced){sendJourneyState(projectile.ownerId,advanced);
            if(advanced.status==='COMPLETED')sendProfile(projectile.ownerId,profileStore.getOrCreate(owner.pilotId,owner.displayName),undefined,undefined,journeySharpshooterMission(advanced.missionId)!.name);}
          continue;
        }
      }
      if(projectile.traveled>=COMBAT_RANGE)removeProjectile(projectile.projectileId);
      continue;
    }

    if (transportMissionId === journeyDallas07.id || transportMissionId === journeyDallas08.id || transportMissionId === journeyDallas09.id || transportMissionId === journeyDallas10.id || transportMissionId === journeyDallas11.id || transportMissionId === journeyDallas12.id) {
      if(applyTransportHit(projectile.ownerId,start,projectile.position,now,deltaSeconds,projectile.damage,projectile.projectileId,projectile)) {removeProjectile(projectile.projectileId);continue;}
      const blocked = segmentBlockedByBuildings(start, projectile.position, transportBuildings) ||
        projectile.position.y <= dallasTerrain.elevationAt(projectile.position.x, projectile.position.z);
      const disposition = transportProjectileDisposition(transportMissionId, projectile.traveled, blocked);
      if (disposition === 'remove') {removeProjectile(projectile.projectileId);continue;}
      if (disposition === 'continue') continue;
    } else if (!projectile.airAssaultId && !projectile.skyDuelMatchId && !projectile.skyDuelPractice) {
      let monsterImpact: Parameters<typeof removeProjectile>[1];
      if ((missionAttemptId && applyMonsterHit(projectile.ownerId, projectile.cityId, start, projectile.position, now, projectile.damage,deltaSeconds,impact=>{monsterImpact=impact;})) ||
        applyEventAircraftHit(projectile.ownerId, projectile.cityId, start, projectile.position, now, projectile.damage)) {
        removeProjectile(projectile.projectileId,monsterImpact);
        continue;
      }
    }

    let hitPlayerId: string | null = null;
    let hitFraction = Infinity;
    const expertShot=Boolean((owner.bot?.opponent??owner.npcOpponent)?.profile.tactics.expert);
    combatSpatialIndex.query(projectile.cityId, start, projectile.position, maxCombatHitRadius + (maxTargetSpeed.get(projectile.cityId) ?? 0) * (deltaSeconds+(expertShot ? 0.15 : 0)), combatNearbyPlayers, combatPartition(projectile.ownerId, owner));
    for (const { id: playerId, player } of combatNearbyPlayers) {
      if (
        playerId === projectile.ownerId ||
        player.entityType !== 'player' ||
        player.cityId !== projectile.cityId ||
        !sameCombatContext(owner, player) ||
        ((transportMissionId === journeyDallas08.id || transportMissionId === journeyDallas09.id || transportMissionId === journeyDallas10.id || transportMissionId === journeyDallas12.id) && (!player.bot?.journeyRearGuardEscort || player.bot.journeyAttemptId !== missionAttemptId)) ||
        !tutorialCombatPairAllowed(projectile.ownerId, owner, playerId, player) ||
        player.lifeState !== 'alive' ||
        playerJourneyRunwayPrep.has(playerId) ||
        focusedBotInteractionExcluded(projectile.ownerId, owner, playerId, player) ||
        now < player.spawnProtectedUntil || runwayCombatProtected(playerId, player)
      ) {
        continue;
      }
      const distance = Math.hypot(owner.position.x - player.position.x, owner.position.y - player.position.y, owner.position.z - player.position.z);
      const targetScale = owner.isBot && !player.isBot ? 1
        : player.bot?.journeyRearGuardEscort ? remoteAircraftScale : remoteAircraftVisualScale(distance);
      // Only standard aircraft bullets in a private encounter use a common pilot hit area.
      const equalPilotHit = owner.isBot && !player.isBot && player.aircraftType !== 'cargo' &&
        (player.airAssaultId !== undefined || playerJourneyAttempts.has(playerId));
      const hitType = equalPilotHit ? 'trainer' : gameplayAircraftType(player);
      const radius = aircraftHitRadii[hitType] * targetScale * projectileHitRadiusMultiplier + projectileVisualRadius;
      const targetPosition=expertShot&&!player.isBot?hunterObservedPosition(player.position,player.velocity,player.lastStateAt,now):player.position;
      const fraction = projectileImpactFraction(start, projectile.position,
        targetPosition, player.velocity, deltaSeconds, radius);
      if (fraction !== null && fraction < hitFraction) { hitPlayerId = playerId; hitFraction = fraction; }

    }

    if (hitPlayerId) {
      projectile.position = { x: previousX + (projectile.position.x - previousX) * hitFraction,
        y: previousY + (projectile.position.y - previousY) * hitFraction,
        z: previousZ + (projectile.position.z - previousZ) * hitFraction };
      removeProjectile(projectile.projectileId, undefined, projectile.position);
      applyCombatHit(projectile.ownerId, hitPlayerId, projectile.cityId, now, projectile.damage, projectile.traveled,
        { impactId: projectile.projectileId, impactPosition: { ...projectile.position } });
      continue;
    }

    if (projectile.traveled >= COMBAT_RANGE) removeProjectile(projectile.projectileId);
  }
  broadcastProjectileStates(now);
  updateMonsterEncounters(now);
  updateTransportEncounters(now);
}

function desiredBotCount(cityId: CityId): number {
  const humans = [...players.values()].filter((player) => player.cityId === cityId && !player.isBot && !player.tutorialMode && !player.skyDuelMode && !player.airAssaultId && !player.soloExploreMode && !player.portalTransit).length;
  if (humans === 0) return 0;
  if (cityId === 'milwaukee') return 3;
  if (humans <= 2) return 7 - humans;
  if (humans <= 5) return 8 - humans;
  if (humans <= 8) return 9 - humans;
  return 0;
}

function transportEscortHealth(bot: BotRuntime | undefined): number | undefined {
  if (bot?.journeyFirstContact) return bot.journeyTerritoryDefense ? journeyDallasTerritoryDefense01.enemyHealth : bot.journeyFinalShowdown ? journeyDallas18.enemies[(bot.journeyContactOrdinal ?? 1)-1]!.health : bot.journeyIronHunter ? journeyDallas17.enemies[(bot.journeyContactOrdinal ?? 1)-1]!.health : bot.journeySurpriseAttack ? journeyDallas14.enemyHealth : journeyDallas13.enemyHealth;
  if (!bot?.journeyRearGuardEscort) return undefined;
  return bot.journeyEscortMissionId === journeyDallas10.id || bot.journeyEscortMissionId === journeyDallas12.id
    ? (bot.journeyEscortMissionId === journeyDallas12.id ? journeyDallas12 : journeyDallas10).escortHealth[bot.journeyRearGuardEscort - 1]
    : bot.journeyEscortMissionId === journeyDallas09.id
      ? journeyDallas09.escortHealth[bot.journeyRearGuardEscort - 1] : journeyDallas08.escortHealth;
}

function transportEscortCosmetics(bot: BotRuntime | undefined): Record<string, string> | undefined {
  if (bot?.journeyTerritoryDefense) return { 'livery:privateJet':journeyDallasTerritoryDefense01.enemyLivery };
  if (bot?.journeyFirstContact) {
    const enemy = bot.journeyFinalShowdown ? journeyDallas18.enemies[(bot.journeyContactOrdinal ?? 1)-1]
      : bot.journeyIronHunter ? journeyDallas17.enemies[(bot.journeyContactOrdinal ?? 1)-1] : undefined;
    if (enemy) return { [`livery:${enemy.aircraft}`]: enemy.livery };
    const mission = bot.journeyTerritoryDefense ? journeyDallasTerritoryDefense01 : bot.journeyFinalShowdown ? journeyDallas18 : bot.journeyIronHunter ? journeyDallas17 : bot.journeySurpriseAttack ? journeyDallas14 : journeyDallas13;
    return { [`livery:${mission.enemyAircraft}`]: mission.enemyLivery };
  }
  if (!bot?.journeyRearGuardEscort || bot.journeyEscortMissionId !== journeyDallas08.id && bot.journeyEscortMissionId !== journeyDallas09.id && bot.journeyEscortMissionId !== journeyDallas10.id && bot.journeyEscortMissionId !== journeyDallas12.id) return undefined;
  const mission = bot.journeyEscortMissionId === journeyDallas12.id ? journeyDallas12 : bot.journeyEscortMissionId === journeyDallas10.id ? journeyDallas10 : bot.journeyEscortMissionId === journeyDallas09.id ? journeyDallas09 : journeyDallas08;
  const type = mission.escortAircraft[bot.journeyRearGuardEscort - 1];
  const livery = mission.escortLiveries[bot.journeyRearGuardEscort - 1];
  return type && livery ? { [`livery:${type}`]: livery } : undefined;
}

function botStateMessage(playerId: string, player: PlayerState, type: 'state' | 'playerState' = 'state'): object {
  return {
    type, playerId, position: player.position, rotation: player.rotation,
    ...(smoothHunter(player) ? { hunterFlight: true, velocity: player.velocity, serverNow: player.lastStateAt } : {}),
    altitudeMeters: Math.max(0, player.position.y - botTerrainHeight(player.cityId, player.position.x, player.position.z)),
    aircraftType: player.aircraftType, cityId: player.cityId, displayName: player.displayName,
    lifeState: player.lifeState, health: player.health,
    maxHealth: player.trainingOwnerId ? 6 : player.bot?.journeyCrossfire ? (player.bot.journeySurvivalSlot!==undefined?journeyDallasMostWantedSurvival01.enemies[player.bot.journeySurvivalSlot].health:journeyCrossfireMission(player.bot.journeyCrossfireMissionId ?? journeyDallas16.id)?.enemyHealth ?? journeyDallas16.enemyHealth) : transportEscortHealth(player.bot) ?? (player.bot?.journeyLegendary ? journeyDallas24.bossHealth : maxHealthForAircraft(player.aircraftType, player)), isBot: true,
    botPersonality: player.bot?.personality, boostActive: false,
    ...(player.bot?.journeyRearGuardEscort ? { rearGuardEscort: true } : {}),
    ...(player.npcOpponent ? { equippedCosmetics: player.npcOpponent.cosmetics } : player.bot?.opponent ? { equippedCosmetics: player.bot.opponent.cosmetics } : transportEscortCosmetics(player.bot) ? { equippedCosmetics: transportEscortCosmetics(player.bot) } : {}),
  };
}

function botTerrainHeight(cityId: CityId, x: number, z: number): number {
  return cityId === 'dallas' ? dallasTerrain.elevationAt(x, z) : 0;
}

function botRunwayHeight(cityId: CityId, x: number, z: number): number {
  for (const airport of cityAirports[cityId]) {
    const dx = x - airport.x, dz = z - airport.z;
    const along = dx * Math.sin(airport.heading) + dz * Math.cos(airport.heading);
    const lateral = dx * Math.cos(airport.heading) - dz * Math.sin(airport.heading);
    if (Math.abs(along) <= airport.runwayLength * 0.5 + 300 &&
      Math.abs(lateral) <= Math.max(110, airport.runwayWidth * 3)) {
      return cityId === 'dallas' ? dallasAirportElevations.get(airport.id)! : 0;
    }
  }
  return botTerrainHeight(cityId, x, z);
}

function botSafeFloor(cityId: CityId, x: number, z: number, clearance: number): number {
  let floor = (clearance <= 2 ? botRunwayHeight(cityId, x, z) : botTerrainHeight(cityId, x, z)) + clearance;
  // Major downtown towers have no server collision meshes. A city-supplied
  // clearance envelope keeps bot routes above that known obstruction cluster.
  for (const area of territoriesForCity(cityId)) {
    if (area.botObstacleClearance && territoryContains(area, { x, z })) {
      floor = Math.max(floor, botTerrainHeight(cityId, x, z) + area.botObstacleClearance);
    }
  }
  return floor;
}

function safeBotWaypoint(cityId: CityId, from: Vector3, waypoint: Vector3, clearance: number): Vector3 {
  const steps = Math.max(1, Math.ceil(Math.hypot(waypoint.x - from.x, waypoint.z - from.z) / botTerrainSampleSpacing));
  let requiredY = waypoint.y;
  for (let step = 0; step <= steps; step += 1) {
    const t = step / steps;
    requiredY = Math.max(requiredY, botSafeFloor(cityId, from.x + (waypoint.x - from.x) * t, from.z + (waypoint.z - from.z) * t, clearance));
  }
  return requiredY > waypoint.y ? { ...waypoint, y: requiredY } : waypoint;
}

const botAirportsByCity = {
  dallas: cityAirports.dallas.filter(airport => airport.id !== 'dfw'),
  milwaukee: cityAirports.milwaukee.filter(airport => airport.id !== 'central'),
};
function botAirports(cityId: CityId) { return botAirportsByCity[cityId]; }

function airportRoute(cityId: CityId, startIndex: number, personality: BotPersonality, startAirportId?: string): Vector3[] {
  const airports = botAirports(cityId);
  const origin = startAirportId ? cityAirports[cityId].find(airport => airport.id === startAirportId)! : airports[startIndex % airports.length];
  const destination = airports[(startIndex + 1) % airports.length];
  const altitude = Math.max(botAirborneClearance, personality === 'racer' ? 820 : personality === 'hunter' ? 680 : personality === 'explorer' ? 520 : 410);
  const territory = territoriesForCity(cityId)[Math.floor(Math.random() * Math.max(1, territoriesForCity(cityId).length))];
  const activity = personality === 'explorer' || personality === 'casual'
    ? [{ x: territory?.center.x ?? destination.x, y: botTerrainHeight(cityId, territory?.center.x ?? destination.x, territory?.center.z ?? destination.z) + altitude, z: territory?.center.z ?? destination.z }]
    : [];
  const originY = botRunwayHeight(cityId, origin.x, origin.z);
  const destinationY = botRunwayHeight(cityId, destination.x, destination.z);
  const route = [
    { x: origin.x, y: originY + 1.2, z: origin.z + origin.runwayLength * 0.30 },
    { x: origin.x, y: originY + 160, z: origin.z - origin.runwayLength * 0.32 },
    { x: origin.x, y: originY + altitude, z: origin.z - origin.runwayLength * 0.12 },
    ...activity,
    { x: destination.x, y: destinationY + altitude, z: destination.z + destination.runwayLength * 0.16 },
    { x: destination.x, y: destinationY + 1.2, z: destination.z + destination.runwayLength * 0.30 },
  ];
  for (let index = 2; index < route.length - 1; index += 1) {
    route[index] = safeBotWaypoint(cityId, route[index - 1], route[index], botCruiseClearance);
  }
  return route;
}

function botAircraft(personality: BotPersonality): AircraftType {
  if (personality === 'hunter') return 'fighter';
  if (personality === 'racer') return Math.random() < 0.7 ? 'privateJet' : 'fighter';
  if (personality === 'explorer') return Math.random() < 0.65 ? 'trainer' : 'privateJet';
  return Math.random() < 0.5 ? 'trainer' : 'cargo';
}

function createBot(cityId: CityId, defenseSpawn?: { territory: CityTerritory; attacker: PlayerState },
  journeySpawn?: { attemptId: string; targetPlayerId: string; target: PlayerState; leader?: boolean; recovery?: boolean; firstContact?: boolean; territoryDefense?: boolean; territoryDefenseRespawn?: boolean; ironHunter?: boolean; contactOrdinal?: 1 | 2 | 3 | 4; surpriseAttack?: boolean; ace?: boolean; legendary?: boolean; finalShowdown?: boolean; breakout?: boolean; crossfireOrdinal?: 1 | 2; crossfireMissionId?: string; survivalSlot?: 0 | 1; survivalHunter?: SurvivalHunter; doubleOrdinal?: 1 | 2; rearGuardOrdinal?: 1 | 2 | 3 | 4; escortMissionId?: string; escortPose?: ReturnType<typeof transportPose>; captureOpponent?: CaptureOpponent; captureSlot?: number }): string {
  const captureSpawn = journeySpawn?.captureOpponent;
  const leaderSpawn = journeySpawn?.leader === true;
  const crossfireMission=journeyCrossfireMission(journeySpawn?.crossfireMissionId ?? journeyDallas16.id)!;
  const crossfireSpawn=journeySpawn?.crossfireOrdinal ? crossfireMission.enemies[journeySpawn.crossfireOrdinal-1]! : undefined;
  const contactEnemy = journeySpawn?.finalShowdown ? journeyDallas18.enemies[(journeySpawn.contactOrdinal ?? 1) - 1]!
    : journeySpawn?.ironHunter ? journeyDallas17.enemies[(journeySpawn.contactOrdinal ?? 1) - 1]! : undefined;
  const contactMission = journeySpawn?.territoryDefense ? journeyDallasTerritoryDefense01 : journeySpawn?.finalShowdown ? journeyDallas18 : journeySpawn?.ironHunter ? journeyDallas17 : journeySpawn?.surpriseAttack ? journeyDallas14 : journeyDallas13;
  const personality = leaderSpawn ? 'casual' : journeySpawn ? 'hunter' : botPersonalities[(nextBotSerial - 1) % botPersonalities.length];
  const airports = botAirports(cityId);
  const homeAirportIndex = (nextBotSerial - 1) % airports.length;
  const home = airports[homeAirportIndex];
  const id = captureSpawn?.id ?? journeySpawn?.survivalHunter?.id ?? `bot:${cityId}:${nextBotSerial}`;
  const name = `${botNames[(nextBotSerial - 1) % botNames.length]}-${20 + ((nextBotSerial * 7) % 80)}`;
  const botAircraftType = captureSpawn ? captureSpawn.aircraft : crossfireSpawn ? crossfireSpawn.aircraft : journeySpawn?.firstContact ? contactEnemy?.aircraft ?? contactMission.enemyAircraft : leaderSpawn ? 'trainer' : journeySpawn?.rearGuardOrdinal
    ? (journeySpawn.escortMissionId === journeyDallas10.id || journeySpawn.escortMissionId === journeyDallas12.id ? (journeySpawn.escortMissionId === journeyDallas12.id ? journeyDallas12 : journeyDallas10).escortAircraft[journeySpawn.rearGuardOrdinal - 1]
      : journeySpawn.escortMissionId === journeyDallas09.id ? journeyDallas09.escortAircraft[journeySpawn.rearGuardOrdinal - 1]
      : journeyDallas08.escortAircraft[journeySpawn.rearGuardOrdinal - 1]) as AircraftType : botAircraft(personality);
  const downtown = journeySpawn && !leaderSpawn && !journeySpawn.recovery && !journeySpawn.ace && !journeySpawn.firstContact && !journeySpawn.breakout && !journeySpawn.crossfireOrdinal && !journeySpawn.doubleOrdinal && !journeySpawn.rearGuardOrdinal && !captureSpawn ? territoriesForCity('dallas').find(territory => territory.id === 'downtown')! : undefined;
  const escortPose = journeySpawn?.rearGuardOrdinal ? journeySpawn.escortPose ?? transportPose(0, transportFlightAltitude, transportTuning.journeyRouteMs, journeySpawn.escortMissionId) : undefined;
  const escortSide = journeySpawn?.rearGuardOrdinal && journeySpawn.rearGuardOrdinal % 2 ? -1 : 1;
  const reinforcement = (journeySpawn?.rearGuardOrdinal ?? 0) >= 3;
  const reinforcementEntry = reinforcement && escortPose
    ? reinforcementApproachPoint(escortPose, journeySpawn!.rearGuardOrdinal as 3 | 4, 'formation') : undefined;
  const reinforcementFormation = reinforcement && escortPose
    ? reinforcementApproachPoint(escortPose, journeySpawn!.rearGuardOrdinal as 3 | 4, 'formation') : undefined;
  const escortLateral = 780;
  const escortAlong = 500;
  const crossfireBehind = journeySpawn?.crossfireOrdinal === 2 ? 1_850 : 1_500;
  const crossfireSide = journeySpawn?.crossfireOrdinal === 2 ? 900 : -650;
  const proposedSpawnX = captureSpawn ? captureSpawn.position.x : journeySpawn?.survivalHunter ? journeySpawn.survivalHunter.position.x : crossfireSpawn ? crossfireSpawn.x : journeySpawn?.firstContact ? contactEnemy?.x ?? contactMission.enemySpawn.x : reinforcementEntry ? reinforcementEntry.x
    : escortPose ? escortPose.x + Math.cos(escortPose.yaw) * escortSide * escortLateral + Math.sin(escortPose.yaw) * escortAlong
    : journeySpawn?.crossfireOrdinal ? journeySpawn.target.position.x + Math.sin(journeySpawn.target.rotation.y) * crossfireBehind + Math.cos(journeySpawn.target.rotation.y) * crossfireSide
    : journeySpawn?.legendary ? journeySpawn.target.position.x - Math.sin(journeySpawn.target.rotation.y) * 2_600 + Math.cos(journeySpawn.target.rotation.y) * 850
    : journeySpawn?.doubleOrdinal === 1 ? -5_140
    : journeySpawn?.doubleOrdinal === 2 ? journeySpawn.target.position.x - Math.sin(journeySpawn.target.rotation.y) * 2_600 + Math.cos(journeySpawn.target.rotation.y) * 850
    : journeySpawn?.breakout ? journeySpawn.target.position.x + 0
    : journeySpawn?.ace ? -5_140
    : journeySpawn?.recovery ? journeySpawn.target.position.x + 450
    : leaderSpawn ? journeyDallas08.leaderRoute[0]!.x : journeySpawn
    ? downtown!.center.x : defenseSpawn
    ? defenseSpawn.attacker.position.x >= defenseSpawn.territory.center.x ? defenseSpawn.territory.bounds.minX - 500 : defenseSpawn.territory.bounds.maxX + 500
    : home.x;
  const proposedSpawnZ = captureSpawn ? captureSpawn.position.z : journeySpawn?.survivalHunter ? journeySpawn.survivalHunter.position.z : crossfireSpawn ? crossfireSpawn.z : journeySpawn?.firstContact ? contactEnemy?.z ?? contactMission.enemySpawn.z : reinforcementEntry ? reinforcementEntry.z
    : escortPose ? escortPose.z - Math.sin(escortPose.yaw) * escortSide * escortLateral + Math.cos(escortPose.yaw) * escortAlong
    : journeySpawn?.crossfireOrdinal ? journeySpawn.target.position.z + Math.cos(journeySpawn.target.rotation.y) * crossfireBehind - Math.sin(journeySpawn.target.rotation.y) * crossfireSide
    : journeySpawn?.legendary ? journeySpawn.target.position.z - Math.cos(journeySpawn.target.rotation.y) * 2_600 - Math.sin(journeySpawn.target.rotation.y) * 850
    : journeySpawn?.doubleOrdinal === 1 ? -12_000
    : journeySpawn?.doubleOrdinal === 2 ? journeySpawn.target.position.z - Math.cos(journeySpawn.target.rotation.y) * 2_600 - Math.sin(journeySpawn.target.rotation.y) * 850
    : journeySpawn?.breakout ? journeySpawn.target.position.z + 0
    : journeySpawn?.ace ? -12_000
    : journeySpawn?.recovery ? journeySpawn.target.position.z + 1_800
    : leaderSpawn ? journeyDallas08.leaderRoute[0]!.z : journeySpawn
    ? downtown!.bounds.minZ + 2_400
    : defenseSpawn ? defenseSpawn.territory.center.z : home.z + home.runwayLength * 0.34;
  const { x: spawnX, z: spawnZ } = journeySpawn && journeySpawn.survivalSlot===undefined && !leaderSpawn && !journeySpawn.rearGuardOrdinal && !captureSpawn ? boundJourneyHunterPoint({ x: proposedSpawnX, z: proposedSpawnZ })
    : { x: proposedSpawnX, z: proposedSpawnZ };
  const spawnY = captureSpawn ? captureSpawn.position.y : journeySpawn?.survivalHunter ? journeySpawn.survivalHunter.position.y : journeySpawn?.territoryDefense ? Math.max(botTerrainHeight(cityId,spawnX,spawnZ)+journeyDallasTerritoryDefense01.enemyAltitude,botSafeFloor(cityId,spawnX,spawnZ,journeyAceClearance)+50) : crossfireSpawn ? crossfireMission.id===journeyDallasTwinHunters01.id
    ? Math.max(botTerrainHeight(cityId,journeyDallasTwinHunters01.airborneSpawn.x,journeyDallasTwinHunters01.airborneSpawn.z)+journeyDallasTwinHunters01.airborneSpawn.altitude+crossfireSpawn.altitude,botSafeFloor(cityId,spawnX,spawnZ,journeyEscapeHunterClearance)+50)
    : botTerrainHeight(cityId,spawnX,spawnZ)+crossfireSpawn.altitude : journeySpawn?.firstContact ? botTerrainHeight(cityId, spawnX, spawnZ) + (contactEnemy?.altitude ?? contactMission.enemyAltitude) : escortPose ? Math.max(reinforcementEntry?.y ?? escortPose.y + 150, botSafeFloor(cityId, spawnX, spawnZ, journeyAceClearance) + 50)
    : leaderSpawn ? Math.max(...journeyDallas08.leaderRoute.map((point, index) => {
    const previous = journeyDallas08.leaderRoute[(index + journeyDallas08.leaderRoute.length - 1) % journeyDallas08.leaderRoute.length]!;
    return safeBotWaypoint(cityId, { ...previous, y: 0 }, { ...point, y: 0 }, botCruiseClearance).y;
  })) + 120
    : journeySpawn?.breakout ? Math.max(botSafeFloor(cityId, spawnX, spawnZ, journeyEscapeHunterClearance) + 40, journeySpawn.target.position.y + 30)
    : journeySpawn?.crossfireOrdinal ? Math.max(botSafeFloor(cityId, spawnX, spawnZ, journeyEscapeHunterClearance) + 40,
      journeySpawn.target.position.y + (journeySpawn.crossfireOrdinal === 2 ? 100 : 20))
    : journeySpawn?.doubleOrdinal ? Math.max(botSafeFloor(cityId, spawnX, spawnZ, journeyAceClearance) + 100,
      journeySpawn.target.position.y + (journeySpawn.doubleOrdinal === 2 ? 60 : 0))
    : journeySpawn?.legendary ? Math.max(botSafeFloor(cityId, spawnX, spawnZ, journeyAceClearance) + 100, journeySpawn.target.position.y + 60)
    : journeySpawn?.ace ? botSafeFloor(cityId, spawnX, spawnZ, journeyAceClearance) + 60
    : journeySpawn ? botSafeFloor(cityId, spawnX, spawnZ, botCombatClearance) + 180
    : defenseSpawn ? botSafeFloor(cityId, spawnX, spawnZ, botCruiseClearance) : botRunwayHeight(cityId, home.x, home.z) + 1.2;
  const spawnHeading = journeySpawn?.survivalHunter ? journeySpawn.survivalHunter.rotation.y : journeySpawn?.territoryDefense ? Math.PI/2 : journeySpawn?.firstContact ? -Math.PI / 2 : reinforcementFormation ? escortPose!.yaw
    : escortPose ? escortPose.yaw
    : leaderSpawn ? Math.atan2(spawnX - journeyDallas08.leaderRoute[1]!.x, spawnZ - journeyDallas08.leaderRoute[1]!.z)
    : journeySpawn?.breakout ? journeySpawn.target.rotation.y
    : journeySpawn?.crossfireOrdinal ? crossfireMission.id===journeyDallasTwinHunters01.id?Math.PI:journeySpawn.target.rotation.y
    : journeySpawn?.doubleOrdinal === 2 ? journeySpawn.target.rotation.y
    : journeySpawn?.doubleOrdinal === 1 ? 0
    : journeySpawn?.legendary ? journeySpawn.target.rotation.y
    : journeySpawn?.ace ? 0
    : journeySpawn ? Math.PI : defenseSpawn
    ? Math.atan2(spawnX - defenseSpawn.territory.center.x, spawnZ - defenseSpawn.territory.center.z)
    : home.heading;
  nextBotSerial += 1;
  const bot: BotRuntime = {
    personality, phase: defenseSpawn || journeySpawn ? 'cruise' : 'taxi', route: airportRoute(cityId, homeAirportIndex, personality), routeIndex: 0,
    journeyAttemptId: journeySpawn?.attemptId, journeyTargetPlayerId: journeySpawn?.targetPlayerId,
    journeyLeader: leaderSpawn,
    journeyAce: journeySpawn?.ace === true,
    journeyTerritoryDefense:journeySpawn?.territoryDefense===true,
    journeyFirstContact: journeySpawn?.firstContact === true,
    journeyContactOrdinal: journeySpawn?.contactOrdinal,
    journeyIronHunter: journeySpawn?.ironHunter === true,
    journeySurpriseAttack: journeySpawn?.surpriseAttack === true,
    journeyLegendary: journeySpawn?.legendary === true,
    journeyCrossfire: Boolean(journeySpawn?.crossfireOrdinal),
    journeySurvivalSlot:journeySpawn?.survivalSlot,
    journeyCrossfireMissionId:journeySpawn?.crossfireOrdinal ? crossfireMission.id : undefined,
    journeyCrossfireSide:journeySpawn?.crossfireOrdinal ? journeySpawn.crossfireOrdinal===1?-1:1 : undefined,
    journeyRearGuardEscort: journeySpawn?.rearGuardOrdinal,
    journeyEscortMissionId: journeySpawn?.escortMissionId,
    journeyFinalShowdown: journeySpawn?.finalShowdown === true,
    finalShowdownBurst: journeySpawn?.finalShowdown && botAircraftType === 'fighter' ? { shots: 0, nextShotAt: 0 } : undefined,
    journeyBreakout: journeySpawn?.breakout === true,
    journeyDoubleOrdinal: journeySpawn?.doubleOrdinal,
    speed: journeySpawn?.survivalHunter ? journeySpawn.survivalHunter.speed : crossfireSpawn ? Math.min(460,aircraftFlightEnvelope[botAircraftType].maxSpeed*.6) : journeySpawn?.firstContact ? contactMission.cruiseSpeed : defenseSpawn || journeySpawn ? aircraftFlightEnvelope[botAircraftType].stallSpeed * 1.25 : 0,
    desiredSpeed: 0, nextDecisionAt: 0, nextFireAt: Date.now() + 1_200,
    respawnAt: 0, homeAirportIndex, combatPhaseUntil: 0, combatWaypointRefreshAt: 0, attackFireAfter: 0, combatTurnSign: 1, bankControl: 0,
    blindZoneEscapeUntil: 0, defenseSpawned: Boolean(defenseSpawn),
  };
  bot.journeyCaptureSlot = journeySpawn?.captureSlot;
  if (captureSpawn || journeySpawn?.territoryDefense) bot.journeyDallasEntered = true;
  if (downtown) {
    bot.route = [
      { x: downtown.center.x - 1_100, y: spawnY, z: downtown.bounds.minZ + 2_400 },
      { x: downtown.center.x - 1_100, y: spawnY, z: downtown.bounds.minZ + 4_300 },
      { x: downtown.center.x + 1_100, y: spawnY, z: downtown.bounds.minZ + 4_300 },
      { x: downtown.center.x + 1_100, y: spawnY, z: downtown.bounds.minZ + 2_400 },
    ].map(point => safeBotWaypoint(cityId, { x: spawnX, y: spawnY, z: spawnZ }, point, botCombatClearance));
  }
  if (journeySpawn?.firstContact) {
    const radius = ('patrolRadius' in contactMission ? contactMission.patrolRadius : 4000);
    bot.route = [
      { x: spawnX + radius, y: spawnY, z: spawnZ },
      { x: spawnX, y: spawnY, z: spawnZ + radius },
      { x: spawnX - radius, y: spawnY, z: spawnZ },
      { x: spawnX, y: spawnY, z: spawnZ - radius },
    ].map(point => safeBotWaypoint(cityId, { x: spawnX, y: spawnY, z: spawnZ }, point, journeyAceClearance));
  }
  if (leaderSpawn) bot.route = journeyDallas08.leaderRoute.map(point => ({ x: point.x, y: spawnY, z: point.z }));
  if (escortPose) bot.route = [reinforcementFormation
    ? safeBotWaypoint(cityId, { x: spawnX, y: spawnY, z: spawnZ }, reinforcementFormation, journeyAceClearance)
    : { x: spawnX + 1_000, y: spawnY, z: spawnZ }];
  if (journeySpawn?.ace) bot.route = [
    { x: -5_140, y: spawnY, z: -12_000 }, { x: -6_240, y: spawnY, z: -13_300 },
    { x: -5_140, y: spawnY, z: -14_600 }, { x: -4_040, y: spawnY, z: -13_300 },
  ].map(point => safeBotWaypoint(cityId, { x: spawnX, y: spawnY, z: spawnZ }, { ...point, x: point.x * DALLAS_WORLD_SCALE, z: point.z * DALLAS_WORLD_SCALE }, journeyAceClearance));
  if (journeySpawn?.legendary) bot.route = [
    { x: spawnX - 1_200, y: spawnY, z: spawnZ - 1_200 },
    { x: spawnX + 1_200, y: spawnY, z: spawnZ - 1_200 },
    { x: spawnX + 1_200, y: spawnY, z: spawnZ + 1_200 },
    { x: spawnX - 1_200, y: spawnY, z: spawnZ + 1_200 },
  ].map(point => safeBotWaypoint(cityId, { x: spawnX, y: spawnY, z: spawnZ }, point, journeyAceClearance));
  if (journeySpawn?.doubleOrdinal) bot.route = [
    { x: spawnX - 900, y: spawnY, z: spawnZ - 900 },
    { x: spawnX + 900, y: spawnY, z: spawnZ - 900 },
    { x: spawnX + 900, y: spawnY, z: spawnZ + 900 },
    { x: spawnX - 900, y: spawnY, z: spawnZ + 900 },
  ].map(point => safeBotWaypoint(cityId, { x: spawnX, y: spawnY, z: spawnZ }, point, journeyAceClearance));
  if(crossfireSpawn)bot.route=[{x:spawnX+1500,y:spawnY,z:spawnZ},{x:spawnX,y:spawnY,z:spawnZ+1500},
    {x:spawnX-1500,y:spawnY,z:spawnZ},{x:spawnX,y:spawnY,z:spawnZ-1500}];
  const player: PlayerState = {
    pilotId: id, profile: undefined as unknown as PlayerProfile, entityType: 'player', isBot: true,
    cityId, position: { x: spawnX, y: spawnY, z: spawnZ },
    rotation: { x: 0, y: spawnHeading, z: 0 }, aircraftType: botAircraftType,
    displayName: journeySpawn?.territoryDefense ? 'INVADING NIGHTOWL' : crossfireSpawn ? ('name' in crossfireSpawn && typeof crossfireSpawn.name === 'string'?crossfireSpawn.name:(journeySpawn!.crossfireOrdinal===1?'RED NIGHTOWL':'BLUEJAY WINGMAN')) : journeySpawn?.firstContact ? journeySpawn.finalShowdown ? contactEnemy!.name : journeySpawn.ironHunter ? contactEnemy!.name : journeySpawn.surpriseAttack ? 'ATTACKING BLUEJAY' : 'RED NIGHTOWL' : journeySpawn?.rearGuardOrdinal ? journeySpawn.escortMissionId === journeyDallas10.id || journeySpawn.escortMissionId === journeyDallas12.id
      ? `${(journeySpawn.escortMissionId === journeyDallas12.id ? ['NIGHTOWL', 'FIREHAWK'] : ['NIGHTOWL', 'MAMMOTH', 'NIGHTOWL', 'MAMMOTH'])[journeySpawn.rearGuardOrdinal - 1]} ESCORT` : journeySpawn.escortMissionId === journeyDallas09.id
      ? `${['BLUEJAY', 'MAMMOTH', 'NIGHTOWL', 'VIOLET NIGHTOWL'][journeySpawn.rearGuardOrdinal - 1]} ESCORT` : `BLUEJAY ESCORT ${journeySpawn.rearGuardOrdinal}` : leaderSpawn ? 'AI LEADER' : journeySpawn?.legendary ? 'LEGENDARY ACE' : journeySpawn?.doubleOrdinal ? `HUNTER ${journeySpawn.doubleOrdinal}` : name,
    score: 0, health: journeySpawn?.survivalHunter ? journeySpawn.survivalHunter.health : crossfireSpawn ? crossfireMission.enemyHealth : journeySpawn?.firstContact ? contactEnemy?.health ?? contactMission.enemyHealth : journeySpawn?.rearGuardOrdinal ? journeySpawn.escortMissionId === journeyDallas10.id || journeySpawn.escortMissionId === journeyDallas12.id
      ? (journeySpawn.escortMissionId === journeyDallas12.id ? journeyDallas12 : journeyDallas10).escortHealth[journeySpawn.rearGuardOrdinal - 1]! : journeySpawn.escortMissionId === journeyDallas09.id
      ? journeyDallas09.escortHealth[journeySpawn.rearGuardOrdinal - 1]! : journeyDallas08.escortHealth : journeySpawn?.legendary ? journeyDallas24.bossHealth : maxHealthForAircraft(botAircraftType, { isBot: true }), lifeState: 'alive', hasRespawnTransform: true,
    lastFireAt: 0, spawnProtectedUntil: journeySpawn?.territoryDefense?0:Date.now() + 1_500, velocity: { x: 0, y: 0, z: 0 }, boostActive: false,
    lastStateAt: Date.now(), lastAcceptedPosition: { x: spawnX, y: spawnY, z: spawnZ }, lastAcceptedTransformAt: Date.now(),
    chaosQaEnabled: false, tutorialMode:false, territoryIds: new Set(), bot,
  };
  if (!leaderSpawn && (defenseSpawn || personality === 'hunter' || journeySpawn?.rearGuardOrdinal)) {
    const livery = captureSpawn ? undefined : journeySpawn?.territoryDefense ? journeyDallasTerritoryDefense01.enemyLivery : contactEnemy?.livery ?? (crossfireSpawn ? crossfireSpawn.livery : transportEscortCosmetics(bot)?.[`livery:${botAircraftType}`]);
    bot.opponent = createOpponent({ aircraft:botAircraftType,livery,
      level: captureSpawn ? captureSpawn.level
        : journeySpawn?.territoryDefense ? 'MEDIUM' : contactEnemy ? contactEnemy.level
        : crossfireSpawn ? ('level' in crossfireSpawn ? crossfireSpawn.level : journeyDallas16.difficulty)
        : journeySpawn?.surpriseAttack ? journeyDallas14.difficulty
        : journeySpawn?.legendary ? 'LEGENDARY' : defenseSpawn || journeySpawn?.ace || journeySpawn?.doubleOrdinal ? 'HARD'
        : journeySpawn?.firstContact ? 'EASY' : 'MEDIUM',
      cityId,position:player.position,rotation:player.rotation,speed:bot.speed,health:player.health,
      encounterId:journeySpawn?.attemptId,ownerId:journeySpawn?.targetPlayerId,
      personality:journeySpawn?.survivalSlot===0?'aggressive':journeySpawn?.finalShowdown || journeySpawn?.ironHunter?'aggressive':undefined,
      behavior:journeySpawn?.territoryDefense ? 'objective' : journeySpawn?.surpriseAttack ? 'ambush' : defenseSpawn ? 'defend' : journeySpawn?.rearGuardOrdinal ? 'escort' : journeySpawn ? 'patrol' : 'pursuit' });
  }
  if (journeySpawn?.firstContact || crossfireSpawn) player.velocity = { x: -Math.sin(spawnHeading) * bot.speed, y: 0, z: -Math.cos(spawnHeading) * bot.speed };
  if(journeySpawn?.survivalHunter){
    player.position={...journeySpawn.survivalHunter.position};player.rotation={...journeySpawn.survivalHunter.rotation};player.velocity={...journeySpawn.survivalHunter.velocity};
    player.displayName=journeySpawn.survivalSlot===0?'FIREHAWK':'NIGHTOWL';bot.nextFireAt=Math.max(bot.nextFireAt,journeySpawn.survivalHunter.fireAt);bot.attackFireAfter=Math.max(bot.attackFireAfter,journeySpawn.survivalHunter.fireAt);
  }
  if (captureSpawn) {
    player.position = {...captureSpawn.position}; player.rotation = {...captureSpawn.rotation};
    player.velocity = {...captureSpawn.velocity}; player.health = captureSpawn.health;
    player.displayName = captureSpawn.name ?? `${({trainer:'BLUEJAY',fighter:'FIREHAWK',privateJet:'NIGHTOWL',cargo:'MAMMOTH'}[captureSpawn.aircraft])} ${journeySpawn!.captureSlot! + 1}`;
    if(captureSpawn.runwayStart){
      bot.phase='taxi';bot.speed=0;
      bot.homeAirportIndex=airports.reduce((best,item,index)=>Math.hypot(item.x-player.position.x,item.z-player.position.z)<Math.hypot(airports[best]!.x-player.position.x,airports[best]!.z-player.position.z)?index:best,0);
      bot.route=airportRoute(cityId,bot.homeAirportIndex,bot.personality,'dfw');bot.routeIndex=0;
    }
    bot.speed = Math.hypot(player.velocity.x, player.velocity.y, player.velocity.z);
    bot.journeyProvoked = true;
  }
  if (journeySpawn?.territoryDefense) bot.nextFireAt = Date.now();
  if (journeySpawn?.territoryDefenseRespawn) {
    bot.route = airportRoute(cityId, bot.homeAirportIndex, bot.personality, journeyDallasTerritoryDefense01.startAirportId); bot.routeIndex = 0;
    player.position = {...bot.route[0]!}; player.rotation = {x:0,y:0,z:0}; player.velocity = {x:0,y:0,z:0};
    bot.phase = 'taxi'; bot.speed = 0;
  }
  players.set(id, player);
  if (journeySpawn) sendToPlayer(journeySpawn.targetPlayerId,journeySpawn.survivalSlot!==undefined||journeySpawn.territoryDefense||journeySpawn.crossfireMissionId===journeyDallasTwinHunters01.id?{...botStateMessage(id,player,'playerState'),velocity:{x:0,y:0,z:0}}:botStateMessage(id, player, 'playerState'));
  else broadcastToCity(cityId, botStateMessage(id, player, 'playerState'));
  return id;
}

function removeTrainingTarget(ownerId: string): void {
  for (const [targetId, target] of players) {
    if (target.trainingOwnerId !== ownerId) continue;
    removePlayerProjectiles(targetId);
    clearPlayerRuntimeState(targetId);
    players.delete(targetId);
    sendToPlayer(ownerId, { type: 'remove', playerId: targetId });
  }
}

// Keep the teaching target readable, inside the existing combat envelope.
const trainingApproachRange = Math.min(COMBAT_RANGE, 600);
function createTrainingTarget(ownerId: string, owner: PlayerState, now = Date.now()): string | undefined {
  if (!owner.tutorialMode || owner.cityId !== 'milwaukee' || owner.lifeState !== 'alive' || !owner.hasRespawnTransform) return undefined;
  const slideIndex = profileStore.trainingSlideIndex(owner.pilotId);
  const screenplay = slideIndex !== undefined;
  if (screenplay && slideIndex !== trainingSlideIds.indexOf('fire')) return undefined;
  const forward = forwardDirection(owner);
  const targetDistance = screenplay ? trainingApproachRange * 0.65 : trainingApproachRange + 150;
  const targetX = owner.position.x + forward.x * targetDistance;
  const targetZ = owner.position.z + forward.z * targetDistance;
  const targetY = Math.max(owner.position.y + (screenplay ? forward.y * targetDistance : 20), botTerrainHeight(owner.cityId, targetX, targetZ) + 85);
  const existing=[...players.entries()].find(([,candidate])=>candidate.trainingOwnerId===ownerId&&candidate.lifeState==='alive');
  if(existing){
    if(screenplay){
      existing[1].position={x:targetX,y:targetY,z:targetZ};
      existing[1].lastAcceptedPosition={...existing[1].position};
      existing[1].lastAcceptedTransformAt=now;
    }
    existing[1].lastStateAt=now;
    sendToPlayer(ownerId,botStateMessage(existing[0],existing[1],'playerState'));
    sendToPlayer(ownerId,{type:'tutorialTarget',targetId:existing[0]});
    return existing[0];
  }
  removeTrainingTarget(ownerId);
  const targetId = `training:${ownerId}`;
  const target: PlayerState = {
    pilotId: targetId, profile: undefined as unknown as PlayerProfile, entityType: 'player', isBot: true,
    cityId: owner.cityId, position: { x: targetX, y: targetY, z: targetZ },
    rotation: { x: 0, y: owner.rotation.y + Math.PI, z: 0 }, aircraftType: 'trainer',
    displayName: 'TRAINING TARGET', score: 0, health: 6, lifeState: 'alive', hasRespawnTransform: true,
    lastFireAt: 0, spawnProtectedUntil: 0, velocity: { x: 0, y: 0, z: 0 }, boostActive: false,
    lastStateAt: now, lastAcceptedPosition: { x: targetX, y: targetY, z: targetZ }, lastAcceptedTransformAt: now,
    chaosQaEnabled: false, tutorialMode: true, trainingOwnerId: ownerId, territoryIds: new Set(),
  };
  players.set(targetId, target);
  sendToPlayer(ownerId, botStateMessage(targetId, target, 'playerState'));
  sendToPlayer(ownerId, { type: 'tutorialTarget', targetId });
  return targetId;
}

function updateTrainingTargets(now: number): void {
  for (const [targetId, target] of players) {
    if (!target.trainingOwnerId) continue;
    const owner = players.get(target.trainingOwnerId);
    if (!owner?.tutorialMode || owner.lifeState !== 'alive') {
      removeTrainingTarget(target.trainingOwnerId);
      continue;
    }
    target.lastStateAt = now;
    const range=Math.hypot(target.position.x-owner.position.x,target.position.y-owner.position.y,target.position.z-owner.position.z);
    if(range<=trainingApproachRange){completeServerTutorialStep(target.trainingOwnerId,owner,'approach',now);sendToPlayer(target.trainingOwnerId,{type:'tutorialSignal',signal:'targetInRange'});}
    if(owner.lockedTargetId===targetId){
      // APPROACH may resolve on this same tick after the lock was first
      // acquired. Recheck the live lock now so LOCK completes in order.
      completeServerTutorialStep(target.trainingOwnerId,owner,'targetLock',now);
      sendToPlayer(target.trainingOwnerId,{type:'tutorialSignal',signal:'targetLocked'});
    }
    sendToPlayer(target.trainingOwnerId, botStateMessage(targetId, target));
  }
}

function removeBot(playerId: string): void {
  const player = players.get(playerId);
  if (!player?.isBot) return;
  if (player.bot?.journeyLegendary) legendaryAceMotion.delete(playerId);
  removePlayerProjectiles(playerId);
  clearPlayerRuntimeState(playerId);
  portalFlights.delete(playerId);
  players.delete(playerId);
  if (player.skyDuelPracticeOwnerId)
    sendToPlayer(player.skyDuelPracticeOwnerId, { type: 'remove', playerId });
  else if (player.bot?.journeyAttemptId && player.bot.journeyTargetPlayerId)
    sendToPlayer(player.bot.journeyTargetPlayerId, { type: 'remove', playerId });
  else broadcastToCity(player.cityId, { type: 'remove', playerId });
}

function reconcileBots(cityId: CityId): void {
  const bots = [...players.entries()].filter(([, player]) => player.cityId === cityId && player.isBot && Boolean(player.bot) && !player.bot?.journeyAttemptId && !player.skyDuelMode);
  const desired = Math.min(maxBotsPerCity, desiredBotCount(cityId));
  if (bots.length < desired) {
    createBot(cityId);
    return;
  }
  if (bots.length <= desired) return;
  const humans = [...players.values()].filter((player) => player.cityId === cityId && !player.isBot && !player.tutorialMode && !player.skyDuelMode && !player.airAssaultId && !player.soloExploreMode && !player.portalTransit && player.lifeState === 'alive');
  const removable = bots
    .filter(([, bot]) => !bot.bot?.defenseTerritoryId)
    .map(([id, bot]) => ({ id, distance: humans.length ? Math.min(...humans.map((human) => Math.hypot(bot.position.x - human.position.x, bot.position.z - human.position.z))) : Infinity }))
    .filter((candidate) => cityId === 'milwaukee' || candidate.distance >= 1_800 || humans.length === 0)
    .sort((left, right) => right.distance - left.distance)[0];
  if (removable) removeBot(removable.id);
}

function wrapAngle(value: number): number {
  return Math.atan2(Math.sin(value), Math.cos(value));
}

function botCombatTarget(botId: string, bot: PlayerState, now: number): [string, PlayerState] | undefined {
  if ((bot.cityId !== 'milwaukee' && bot.bot?.personality !== 'hunter') || bot.position.y - botTerrainHeight(bot.cityId, bot.position.x, bot.position.z) < hunterClearance(bot.bot!)) return undefined;
  const candidate = [...players.entries()]
    // Hunters add pressure to real pilots only. Bots remain route traffic and
    // never form a self-sustaining bot-vs-bot combat loop.
    .filter(([id, target]) => id !== botId && !target.isBot && !target.tutorialMode && !playerJourneyRunwayPrep.has(id) &&
      (bot.skyDuelPracticeOwnerId ? id === bot.skyDuelPracticeOwnerId && target.skyDuelMatchId === bot.skyDuelMatchId : !target.skyDuelMode && !target.airAssaultId && !target.soloExploreMode && !target.portalTransit) &&
      (!missionFocusedPlayers.has(id) || allowedFocusedBot(botId, id)) && target.cityId === bot.cityId && !runwayCombatProtected(id, target) &&
      (!bot.bot?.journeyTargetPlayerId || id === bot.bot.journeyTargetPlayerId) &&
      (bot.cityId !== 'milwaukee' || target.milwaukeeBotsProvoked) && target.lifeState === 'alive' && target.hasRespawnTransform && now >= target.spawnProtectedUntil && now - target.lastStateAt < 1_500)
    .map(([id, target]) => ({ id, target, distance: Math.hypot(target.position.x - bot.position.x, target.position.y - bot.position.y, target.position.z - bot.position.z) }))
    .filter((candidate) => candidate.distance > 90 && candidate.distance <=
      (bot.skyDuelPracticeOwnerId ? skyDuelAiTuning.detectionRange : hunterDetectionRange))
    .filter((candidate) => {
      const currentHunters = [...players.values()].filter((other) => other.isBot && other.lifeState === 'alive' && other.bot?.combatTargetId === candidate.id && isHunterCombatPhase(other.bot.phase)).length;
      const heat = currentHeat(candidate.id, now).level;
      const wanted = cityEvents.get(bot.cityId)?.wantedPlayerId === candidate.id;
      return currentHunters < (wanted || heat >= 4 ? 2 : 1);
    })
    .sort((left, right) => left.distance - right.distance)[0];
  return candidate ? [candidate.id, candidate.target] : undefined;
}

function isHunterCombatPhase(phase: BotPhase): phase is 'approach' | 'attackPass' | 'extend' | 'reposition' {
  return phase === 'approach' || phase === 'attackPass' || phase === 'extend' || phase === 'reposition';
}

function hunterForward(player: PlayerState): Vector3 {
  return forwardDirection(player);
}

function hunterTarget(botId: string, player: PlayerState, bot: BotRuntime, now: number): [string, PlayerState] | undefined {
  const targetId = bot.combatTargetId;
  const target = targetId ? players.get(targetId) : undefined;
  if (!targetId || !target || targetId === botId || target.isBot || target.tutorialMode || target.airAssaultId || target.soloExploreMode || target.portalTransit || playerJourneyRunwayPrep.has(targetId) ||
    (player.skyDuelPracticeOwnerId ? targetId !== player.skyDuelPracticeOwnerId || target.skyDuelMatchId !== player.skyDuelMatchId : target.skyDuelMode) ||
    (missionFocusedPlayers.has(targetId) && !allowedFocusedBot(botId, targetId)) ||
    target.cityId !== player.cityId || target.lifeState !== 'alive' || !target.hasRespawnTransform || now - target.lastStateAt >= 1_500 || now < target.spawnProtectedUntil || runwayCombatProtected(targetId, target)) return undefined;
  return [targetId, target];
}

function hunterClearance(bot: BotRuntime): number {
  return bot.journeyAce || bot.journeyDoubleOrdinal ? journeyAceClearance : bot.journeyBreakout ? journeyEscapeHunterClearance : botCombatClearance;
}

function smoothHunter(player: PlayerState): boolean {
  return Boolean(player.npcOpponent || player.bot?.opponent && !player.bot.journeyLeader);
}

function hunterInterceptWaypoint(player: PlayerState, bot: BotRuntime, target: PlayerState): Vector3 {
  const distance = Math.hypot(target.position.x - player.position.x, target.position.y - player.position.y, target.position.z - player.position.z);
  const leadSeconds = Math.max(0.65, Math.min(1.35, distance / Math.max(70, bot.speed)));
  const velocityLength = Math.hypot(target.velocity.x, target.velocity.y, target.velocity.z);
  const targetEnvelope = aircraftFlightEnvelope[target.aircraftType];
  const targetSpeedCap = targetEnvelope.maxSpeed * (target.boostActive ? targetEnvelope.boostMaxSpeed : 1);
  const velocityScale = velocityLength > targetSpeedCap ? targetSpeedCap / velocityLength : 1;
  if (smoothHunter(player) && distance <= COMBAT_RANGE) {
    const shot = hunterBallisticSolution(muzzleTransform(player).position, player.velocity, target.position,
      { x: target.velocity.x * velocityScale, y: target.velocity.y * velocityScale, z: target.velocity.z * velocityScale });
    if (shot) return safeBotWaypoint(player.cityId, player.position, shot.point, hunterClearance(bot));
  }
  if (smoothHunter(player)) return safeBotWaypoint(player.cityId, player.position,
    hunterFlightIntercept(player.position, bot.speed, target.position, {
      x: target.velocity.x * velocityScale, y: target.velocity.y * velocityScale, z: target.velocity.z * velocityScale,
    }), hunterClearance(bot));
  return safeBotWaypoint(player.cityId, player.position, {
    x: target.position.x + target.velocity.x * velocityScale * leadSeconds,
    y: target.position.y + target.velocity.y * velocityScale * leadSeconds,
    z: target.position.z + target.velocity.z * velocityScale * leadSeconds,
  }, hunterClearance(bot));
}

function botFireSolution(shooter: PlayerState, target: PlayerState, defender: boolean): { distance: number; vertical: number; angle: number; aimX: number; aimY: number; reason?: string } {
  if (runwayCombatProtected(undefined, target)) return {distance:0,vertical:0,angle:Infinity,aimX:0,aimY:0,reason:'RUNWAY_PROTECTED'};
  const expert=(shooter.bot?.opponent??shooter.npcOpponent)?.profile.tactics.expert===true;
  const bankTracking = expert || shooter.bot?.journeyCrossfire === true || shooter.bot?.journeyIronHunter === true || shooter.bot?.journeyFinalShowdown === true;
  const fireCone=expert?AIM_ENVELOPE:hunterFireCone;
  const targetPosition=bankTracking&&!target.isBot?hunterObservedPosition(target.position,target.velocity,target.lastStateAt,Date.now()):target.position;
  const muzzle = muzzleTransform(shooter).position;
  const actualDistance = Math.hypot(targetPosition.x - muzzle.x, targetPosition.y - muzzle.y, targetPosition.z - muzzle.z);
  const envelope = aircraftFlightEnvelope[target.aircraftType];
  const targetCap = envelope.maxSpeed * (bankTracking || target.boostActive ? envelope.boostMaxSpeed : 1) + (bankTracking ? 10 : 0);
  const targetSpeed = Math.hypot(target.velocity.x, target.velocity.y, target.velocity.z);
  const scale = targetSpeed > targetCap ? targetCap / targetSpeed : 1;
  if (shooter.airAssaultId) {
    const forward = hunterForward(shooter);
    const direction = assaultShotDirection(muzzle, shooter.velocity, targetPosition,
      { x: target.velocity.x * scale, y: target.velocity.y * scale, z: target.velocity.z * scale },
      forward, shooter.isBot ? fireCone : AIM_ENVELOPE, expert ? (shooter.bot?.opponent??shooter.npcOpponent)?.tactics?.targetTurnRate ?? target.airAssaultTurnRate ?? 0 : target.airAssaultTurnRate ?? 0);
    if (!direction) return { distance: actualDistance, vertical: targetPosition.y - shooter.position.y,
      angle: Infinity, aimX: 0, aimY: 0, reason: 'NO_FORWARD_SOLUTION' };
    const depth = dot(direction, forward);
    return { distance: actualDistance, vertical: targetPosition.y - shooter.position.y,
      angle: Math.acos(Math.max(-1, Math.min(1, depth))),
      aimX: dot(direction, rotateLocalYxz({ x: 1, y: 0, z: 0 }, shooter.rotation)) / depth,
      aimY: dot(direction, rotateLocalYxz({ x: 0, y: 1, z: 0 }, shooter.rotation)) / depth };
  }
  let leadTime = 0;
  let aimPoint = targetPosition;
  if (smoothHunter(shooter)) {
    const solution = hunterBallisticSolution(muzzle, shooter.velocity, targetPosition,
      { x: target.velocity.x * scale, y: target.velocity.y * scale, z: target.velocity.z * scale },
      bankTracking
        ? (shooter.bot?.opponent ?? shooter.npcOpponent)?.tactics?.targetTurnRate ?? 0 : 0);
    if (!solution) return { distance: actualDistance, vertical: targetPosition.y - shooter.position.y,
      angle: Infinity, aimX: 0, aimY: 0, reason: 'NO_BALLISTIC_INTERCEPT' };
    aimPoint = solution.point;
  } else {
    // Projectile velocity is fixed at launch. Estimate its intercept in a few
    // bounded iterations, then use that one point for the entire ballistic shot.
    for (let iteration = 0; iteration < 3; iteration += 1) {
      const offset = { x: aimPoint.x - muzzle.x, y: aimPoint.y - muzzle.y, z: aimPoint.z - muzzle.z };
      const direction = normalize(offset);
      leadTime = Math.min(defender ? 2.5 : 1.75, Math.hypot(offset.x, offset.y, offset.z) / ballisticShotSpeed(shooter.velocity, direction));
      aimPoint = {
        x: targetPosition.x + target.velocity.x * scale * leadTime,
        y: targetPosition.y + target.velocity.y * scale * leadTime,
        z: targetPosition.z + target.velocity.z * scale * leadTime,
      };
    }
  }
  const offset = { x: aimPoint.x - muzzle.x, y: aimPoint.y - muzzle.y, z: aimPoint.z - muzzle.z };
  const local = {
    x: dot(offset, rotateLocalYxz({ x: 1, y: 0, z: 0 }, shooter.rotation)),
    y: dot(offset, rotateLocalYxz({ x: 0, y: 1, z: 0 }, shooter.rotation)),
    z: -dot(offset, hunterForward(shooter)),
  };
  const distance = Math.hypot(local.x, local.y, local.z);
  const vertical = targetPosition.y - shooter.position.y;
  const horizontal = Math.hypot(local.x, local.z);
  const angle = Math.acos(Math.max(-1, Math.min(1, dot(hunterForward(shooter), normalize(offset)))));
  const yaw = Math.atan2(local.x, -local.z);
  const pitch = Math.atan2(local.y, horizontal);
  const downwardLimit = defender && vertical < 0 ? defenderDownwardFireAngle : fireCone;
  const reason = local.z >= 0 ? 'NO_FORWARD_SOLUTION'
    : actualDistance > hunterFireRange || distance > hunterFireRange ? 'OUT_OF_RANGE'
    : !defender && angle > fireCone ? 'NO_FORWARD_SOLUTION'
    : Math.abs(yaw) > fireCone ? 'NO_FORWARD_SOLUTION'
    : pitch < -downwardLimit ? 'TOO_VERTICAL'
    : pitch > fireCone ? 'TOO_VERTICAL' : undefined;
  return { distance: actualDistance, vertical, angle, aimX: local.x / Math.max(1, -local.z), aimY: local.y / Math.max(1, -local.z), reason };
}

function moveTowardBot(value: number, target: number, maximumDelta: number): number {
  if (value < target) return Math.min(target, value + maximumDelta);
  return Math.max(target, value - maximumDelta);
}

function botCruiseFactor(personality: BotPersonality): number {
  // Personality changes the mission pace, never the aircraft's physical cap.
  if (personality === 'racer') return 0.82;
  if (personality === 'hunter') return 0.78;
  if (personality === 'explorer') return 0.68;
  return 0.60;
}

function botMinimumTurnRadius(aircraftType: AircraftType, speed: number): number {
  const envelope = aircraftFlightEnvelope[aircraftType];
  const speedRatio = Math.max(0, Math.min(1, speed / envelope.maxSpeed));
  // This is the same yaw + bank-turn authority used by the player update,
  // evaluated at a conservative, flyable bank rather than an arbitrary bot turn.
  const turnRate =
    (0.42 + speedRatio * 0.5) * envelope.yawRate / envelope.inertia +
    Math.sin(0.82) * speedRatio * envelope.bankTurn;
  return Math.max(180, speed / Math.max(0.12, turnRate));
}

function advanceBotFlight(player: PlayerState, bot: BotRuntime, target: Vector3, delta: number): void {
  const envelope = aircraftFlightEnvelope[player.aircraftType];
  const cityConfined = player.cityId === 'dallas' && Boolean(bot.journeyAttemptId) && Boolean(
    bot.journeyCaptureSlot !== undefined || bot.journeyRearGuardEscort || bot.journeyCrossfire && bot.journeySurvivalSlot === undefined ||
    bot.journeyFirstContact);
  if (cityConfined && !bot.journeyDallasEntered) {
    const inside = keepDallasEscortInside(player.position);
    if (inside.x === player.position.x && inside.z === player.position.z) bot.journeyDallasEntered = true;
  }
  const boundedDallasOpponent = cityConfined && bot.journeyDallasEntered === true ||
    player.cityId === 'dallas' && bot.journeyCrossfire === true && bot.journeySurvivalSlot !== undefined;
  if (boundedDallasOpponent && !((bot.journeyTerritoryDefense || bot.journeyCaptureSlot !== undefined) && (bot.phase === 'taxi' || bot.phase === 'takeoff'))) target = { ...target, ...dallasEscortSteeringTarget(player.position, hunterForward(player), target) };
  const dx = target.x - player.position.x;
  const dy = target.y - player.position.y;
  const dz = target.z - player.position.z;
  const horizontal = Math.hypot(dx, dz);
  const desiredHeading = Math.atan2(-dx, -dz);
  const headingError = wrapAngle(desiredHeading - player.rotation.y);
  const groundY = botRunwayHeight(player.cityId, player.position.x, player.position.z);
  const isGroundLeg = target.y - botRunwayHeight(player.cityId, target.x, target.z) <= 2 && player.position.y - groundY <= 3;
  const previous = { ...player.position };

  if (isGroundLeg || bot.phase === 'taxi') {
    // Ground steering mirrors the player's speed-dependent taxi authority.
    bot.desiredSpeed = Math.min(22, envelope.groundMaxSpeed * 0.5);
    bot.speed = moveTowardBot(
      bot.speed,
      bot.desiredSpeed,
      delta * (bot.speed < bot.desiredSpeed ? envelope.groundAcceleration : envelope.groundDrag),
    );
    const groundTurnRate = (0.12 + Math.min(1, Math.abs(bot.speed) / 20) * 0.72) * envelope.groundSteering;
    player.rotation.y = wrapAngle(player.rotation.y + Math.max(-groundTurnRate * delta, Math.min(groundTurnRate * delta, headingError)));
    player.rotation.x = moveTowardBot(player.rotation.x, target.y > 2 ? 0.08 : 0, envelope.pitchRate * 0.72 * delta);
    player.rotation.z = 0;
    const forward = hunterForward(player);
    const travel = Math.min(bot.speed * delta, horizontal);
    player.position.x += forward.x * travel;
    player.position.z += forward.z * travel;
    player.position.y = groundY + 1.2;
    player.velocity = { x: forward.x * bot.speed, y: 0, z: forward.z * bot.speed };
    return;
  }

  if (smoothHunter(player) && bot.phase !== 'takeoff' && bot.phase !== 'land') {
    const ambushTarget = bot.journeySurpriseAttack && bot.journeyProvoked && bot.journeyTargetPlayerId ? players.get(bot.journeyTargetPlayerId) : undefined;
    const cruise = ambushTarget ? ambushCruiseSpeed(ambushTarget.velocity) : bot.journeyFirstContact ? (bot.journeyTerritoryDefense ? journeyDallasTerritoryDefense01 : bot.journeyFinalShowdown ? journeyDallas18 : bot.journeyIronHunter ? journeyDallas17 : bot.journeySurpriseAttack ? journeyDallas14 : journeyDallas13).cruiseSpeed
      : envelope.maxSpeed * (bot.journeyAce || bot.journeyDoubleOrdinal ? journeyAceCruiseFactor : botCruiseFactor(bot.personality));
    bot.expertControl = bot.opponent?.profile.tactics.expert;
    advanceHunterFlight(player, bot, target, bot.opponent?.tactics?.plan.cruise ?? cruise, delta,
      (x, z) => botSafeFloor(player.cityId, x, z, hunterClearance(bot)));
    if (boundedDallasOpponent) {
      const bounded = keepDallasEscortInside(player.position);
      if (bounded.x !== player.position.x) {
        player.position.x = bounded.x;
        player.velocity.x = (bounded.x - previous.x) / delta;
      }
      if (bounded.z !== player.position.z) {
        player.position.z = bounded.z;
        player.velocity.z = (bounded.z - previous.z) / delta;
      }
    }
    return;
  }
  const speedRatio = Math.max(0, Math.min(1, bot.speed / envelope.maxSpeed));
  // A desired heading produces a bank command first.  The resulting bank and
  // the aircraft's yaw authority then turn the nose; bots never slide directly
  // toward a waypoint or rotate their heading in one decision tick.
  const bankTarget = Math.max(-0.82, Math.min(0.82, headingError * 1.2));
  const bankCommand = Math.max(-1, Math.min(1, (bankTarget - player.rotation.z) / 0.82));
  bot.bankControl += (bankCommand - bot.bankControl) * (1 - Math.exp(-envelope.rollInputResponse * delta));
  player.rotation.z = Math.max(-0.82, Math.min(0.82, player.rotation.z + bot.bankControl * envelope.rollRate * delta));
  const yawAuthority = (0.42 + speedRatio * 0.5) * envelope.yawRate / envelope.inertia;
  const coordinatedTurn = Math.sin(player.rotation.z) * speedRatio * envelope.bankTurn;
  const yawCommand = Math.max(-1, Math.min(1, headingError)) * Math.min(1, Math.abs(player.rotation.z) / 0.3);
  const turnStep = (yawCommand * yawAuthority + coordinatedTurn) * delta;
  player.rotation.y = wrapAngle(player.rotation.y + (Math.sign(turnStep) === Math.sign(headingError) && Math.abs(turnStep) > Math.abs(headingError) ? headingError : turnStep));

  const hardTurn = Math.abs(Math.sin(player.rotation.z));
  const escortEncounter = bot.journeyRearGuardEscort && bot.journeyAttemptId ? transportEncounters.get(bot.journeyAttemptId) : undefined;
  const escortPose = escortEncounter ? transportPose(Date.now() - escortEncounter.startedAt, escortEncounter.altitude, escortEncounter.durationMs, escortEncounter.missionId) : undefined;
  const escortDistance = escortPose ? Math.hypot(player.position.x - escortPose.x, player.position.z - escortPose.z) : 0;
  const cruiseSpeed = bot.journeyFirstContact ? (bot.journeyTerritoryDefense ? journeyDallasTerritoryDefense01 : bot.journeyFinalShowdown ? journeyDallas18 : bot.journeyIronHunter ? journeyDallas17 : bot.journeySurpriseAttack ? journeyDallas14 : journeyDallas13).cruiseSpeed : escortPose ? Math.min(540, Math.max(250, Math.hypot(escortPose.velocity.x, escortPose.velocity.z) + 80 + escortDistance * 0.1))
    : envelope.maxSpeed * (bot.journeyLeader ? journeyDallas08.leaderCruiseFactor
    : bot.journeyAce || bot.journeyDoubleOrdinal ? journeyAceCruiseFactor : botCruiseFactor(bot.personality));
  // Induced drag during a bank forces a wide, energy-losing turn instead of a
  // full-speed orbit.  The cap is the normal player aircraft maximum, not a bot bonus.
  bot.desiredSpeed = Math.max(envelope.stallSpeed * 1.1, cruiseSpeed * (1 - hardTurn * 0.16));
  const airspeed = Math.max(0.01, bot.speed);
  const drag = (envelope.drag * (airspeed / envelope.maxSpeed) ** 2 * (1 + hardTurn * 0.25)) / envelope.inertia;
  const acceleration = envelope.acceleration / envelope.inertia;
  const speedDelta = bot.desiredSpeed >= bot.speed ? Math.max(0, acceleration - drag) * delta : drag * delta;
  bot.speed = Math.min(envelope.maxSpeed, moveTowardBot(bot.speed, bot.desiredSpeed, speedDelta));

  // A direct angle-to-waypoint commands a full climb until the bot is nearly
  // overhead. At arcade speeds its limited vertical acceleration then takes
  // many seconds to brake, producing multi-kilometre altitude overshoots.
  const verticalResponse = Math.max(8, Math.min(18, acceleration * 0.55));
  const brakingSpeed = Math.sqrt(2 * verticalResponse * Math.abs(dy)) * 0.65;
  const targetVerticalSpeed = Math.sign(dy) * Math.min(bot.speed * 0.3, brakingSpeed);
  const pitchTarget = Math.max(-envelope.maxDivePitch, Math.min(envelope.maxClimbPitch,
    Math.asin(Math.max(-0.9, Math.min(0.9, targetVerticalSpeed / Math.max(1, bot.speed * 0.58))))));
  player.rotation.x = moveTowardBot(player.rotation.x, pitchTarget, envelope.pitchRate * 0.72 * delta);
  const stallFactor = Math.max(0.18, Math.min(1, (bot.speed - envelope.stallSpeed * 0.48) / (envelope.stallSpeed * 0.52)));
  const desiredVerticalSpeed = Math.sin(player.rotation.x) * bot.speed * 0.58 - (1 - stallFactor) * 4.5;
  player.velocity.y = moveTowardBot(player.velocity.y, desiredVerticalSpeed, verticalResponse * delta);
  const forward = hunterForward(player);
  const nextX = player.position.x + forward.x * bot.speed * delta;
  const nextZ = player.position.z + forward.z * bot.speed * delta;
  const nextPosition = !boundedDallasOpponent && bot.journeyAttemptId && !bot.journeyLeader && !bot.journeyRearGuardEscort ? keepJourneyHunterInside({ x: nextX, z: nextZ }) : { x: nextX, z: nextZ };
  if (bot.journeyRearGuardEscort && bot.journeyAttemptId) {
    const encounter = transportEncounters.get(bot.journeyAttemptId);
    if (encounter) {
      const transport = transportPose(Date.now() - encounter.startedAt, encounter.altitude, encounter.durationMs, encounter.missionId);
      const dx = nextPosition.x - transport.x, dz = nextPosition.z - transport.z;
      const distance = Math.hypot(dx, dz), safeDistance = transportFootprintRadius + 120;
      if (distance < safeDistance) {
        const side = bot.journeyRearGuardEscort === 1 ? -1 : 1;
        const ux = distance > 1 ? dx / distance : Math.cos(transport.yaw) * side;
        const uz = distance > 1 ? dz / distance : -Math.sin(transport.yaw) * side;
        nextPosition.x = transport.x + ux * safeDistance;
        nextPosition.z = transport.z + uz * safeDistance;
      }
    }
    for (const other of players.values()) {
      if (other === player || other.lifeState !== 'alive' || !other.bot?.journeyRearGuardEscort || other.bot.journeyAttemptId !== bot.journeyAttemptId) continue;
      const dx = nextPosition.x - other.position.x, dz = nextPosition.z - other.position.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 90) {
        const side = bot.journeyRearGuardEscort === 1 ? -1 : 1;
        nextPosition.x = other.position.x + (distance > 1 ? dx / distance : side) * 90;
        nextPosition.z = other.position.z + (distance > 1 ? dz / distance : 0) * 90;
      }
    }
  }
  if (boundedDallasOpponent) Object.assign(nextPosition, keepDallasEscortInside(nextPosition));
  const clearance = bot.journeyAce || bot.journeyDoubleOrdinal ? journeyAceClearance : bot.journeyBreakout ? journeyEscapeHunterClearance
    : isHunterCombatPhase(bot.phase) ? botCombatClearance : bot.phase === 'takeoff' || bot.phase === 'land' ? 2 : botCruiseClearance;
  const safeFloor = Math.max(
    botSafeFloor(player.cityId, player.position.x, player.position.z, clearance),
    botSafeFloor(player.cityId, (player.position.x + nextPosition.x) * 0.5, (player.position.z + nextPosition.z) * 0.5, clearance),
    botSafeFloor(player.cityId, nextPosition.x, nextPosition.z, clearance),
  );
  player.position.x = nextPosition.x;
  player.position.z = nextPosition.z;
  const nextY = player.position.y + player.velocity.y * delta;
  player.position.y = Math.max(safeFloor, nextY);
  // Terrain clearance is a positional safety correction, not lift. Turning
  // its displacement into velocity could launch a bot far above combat.
  if (player.position.y > nextY) player.velocity.y = 0;
  player.velocity.x = (player.position.x - previous.x) / delta;
  player.velocity.z = (player.position.z - previous.z) / delta;
}

function provokeJourneyHunter(pilotId: string, pilot: PlayerState, targetId: string, now: number): void {
  const hunter = players.get(targetId);
  const bot = hunter?.bot;
  if (!hunter || !bot?.journeyAttemptId || bot.journeyTargetPlayerId !== pilotId || bot.journeyProvoked ||
    hunter.lifeState !== 'alive' || playerJourneyAttempts.get(pilotId) !== bot.journeyAttemptId) return;
  const attempt = journeyStore.activeSnapshot(pilot.pilotId, bot.journeyAttemptId);
  if ((attempt?.missionId !== journeyDallasMostWantedSurvival01.id && attempt?.missionId !== journeyDallasTerritoryDefense01.id && attempt?.missionId !== journeyDallas13.id && attempt?.missionId !== journeyDallas14.id && attempt?.missionId !== journeyDallas17.id && attempt?.missionId !== journeyDallas18.id && attempt?.missionId !== journeyDallasTwinHunters01.id && attempt?.missionId !== journeyDallas16.id && (attempt?.missionId!==journeyDallas19.id&&attempt?.missionId!==journeyDallas25.id&&attempt?.missionId!==journeyDallas21.id&&attempt?.missionId!==journeyDallas22.id&&attempt?.missionId!==journeyDallas23.id) && attempt?.missionId !== journeyDallas23.id && attempt?.missionId !== journeyDallas24.id) || attempt.status !== 'RACING' ||
    attempt.targetId !== targetId && attempt.secondaryTargetId !== targetId && !((attempt.missionId === journeyDallas17.id || attempt.missionId === journeyDallas18.id) && attempt.rearGuardThirdId === targetId || attempt.missionId === journeyDallas18.id && attempt.rearGuardFourthId === targetId)) return;
  if (attempt.missionId === journeyDallasTwinHunters01.id &&
      (attempt.pausedAt !== null || attempt.deadlineAt === null || now >= attempt.deadlineAt)) return;
  if (bot.journeyFirstFireAt === undefined &&
      !skyHunterDepartureReady(pilotId, pilot, attempt.missionId)) return;
  if ((bot.journeyTerritoryDefense || bot.journeyCaptureSlot !== undefined) && (bot.phase === 'taxi' || bot.phase === 'takeoff')) return;
  if (attempt.missionId === journeyDallas24.id && attempt.legendaryPhase !== 'ACE') return;
  if (attempt.missionId === journeyDallas23.id && (bot.journeyDoubleOrdinal === 1
    ? attempt.doublePhase !== 'FIRST_FIGHT' || attempt.targetId !== targetId
    : attempt.doublePhase !== 'FINAL_FIGHT' || attempt.secondaryTargetId !== targetId)) return;
  if ((attempt.missionId === journeyDallas13.id || attempt.missionId === journeyDallas14.id || attempt.missionId === journeyDallas17.id || attempt.missionId === journeyDallas18.id) && Math.hypot(pilot.position.x - hunter.position.x, pilot.position.z - hunter.position.z) > (attempt.missionId === journeyDallas13.id ? journeyDallas13 : attempt.missionId === journeyDallas14.id ? journeyDallas14 : attempt.missionId === journeyDallas17.id ? journeyDallas17 : journeyDallas18).aggressionDistance) return;
  if(attempt.missionId===journeyDallas16.id&&(!playerJourneyLoveTakeoff.has(pilotId)||Math.hypot(pilot.position.x-hunter.position.x,pilot.position.z-hunter.position.z)>journeyDallas16.aggressionDistance))return;
  bot.journeyProvoked = true;
  if (bot.journeySurpriseAttack) bot.ambush = { activatedAt: now };
  beginHunterApproach(hunter, bot, pilotId, pilot, now);
  if(attempt.missionId===journeyDallasMostWantedSurvival01.id&&attempt.mostWanted&&bot.journeySurvivalSlot!==undefined){const fireAt=attempt.mostWanted.hunters[bot.journeySurvivalSlot].fireAt;bot.nextFireAt=Math.max(bot.nextFireAt,fireAt);bot.attackFireAfter=Math.max(bot.attackFireAfter,fireAt);}
  if(attempt.missionId===journeyDallasTerritoryDefense01.id){
    const firstFireAt=(attempt.startedAt ?? now)+journeyDallasTerritoryDefense01.fireDelayMs;
    bot.nextFireAt=Math.max(bot.nextFireAt,firstFireAt);bot.attackFireAfter=Math.max(bot.attackFireAfter,firstFireAt);
  }
  if (attempt.missionId === journeyDallasTwinHunters01.id && bot.journeyFirstFireAt === undefined) {
    // The first accepted departure starts both protections, even if a lock triggered this call.
    for (const [index, id] of [attempt.targetId, attempt.secondaryTargetId].entries()) {
      const twin = id ? players.get(id)?.bot : undefined;
      if (twin?.journeyAttemptId === attempt.attemptId && twin.journeyTargetPlayerId === pilotId)
        twin.journeyFirstFireAt ??= now + journeyDallasTwinHunters01.enemies[index]!.fireDelayMs;
    }
  }
  if (bot.journeyFirstFireAt !== undefined) {
    bot.nextFireAt = Math.max(bot.nextFireAt, bot.journeyFirstFireAt);
    bot.attackFireAfter = Math.max(bot.attackFireAfter, bot.journeyFirstFireAt);
  }
  sendJourneyState(pilotId, attempt);
}

function beginHunterApproach(player: PlayerState, bot: BotRuntime, targetId: string, target: PlayerState, now: number): void {
  const forward = hunterForward(player);
  const offsetX = target.position.x - player.position.x;
  const offsetZ = target.position.z - player.position.z;
  const cross = forward.x * offsetZ - forward.z * offsetX;
  bot.combatTargetId = targetId;
  const reacted = !bot.opponent || opponentReactionReady(bot.opponent,targetId,now);
  bot.combatTurnSign = smoothHunter(player) ? cross <= 0 ? 1 : -1 : cross >= 0 ? 1 : -1;
  bot.combatWaypoint = reacted ? hunterInterceptWaypoint(player, bot, target) : {x:player.position.x+forward.x*Math.max(1000,bot.speed*2),y:player.position.y,z:player.position.z+forward.z*Math.max(1000,bot.speed*2)};
  bot.combatWaypointRefreshAt = now + (bot.opponent?.profile.trackingMs ?? enemyAiLevels.MEDIUM.trackingMs);
  bot.blindZoneEscapeUntil = 0;
  const distance = Math.hypot(target.position.x - player.position.x, target.position.y - player.position.y, target.position.z - player.position.z);
  bot.combatPhaseUntil = now + Math.min(25_000, Math.max(8_000, distance / Math.max(70, bot.speed) * 1_400));
  bot.attackFireAfter = Math.max(now, bot.opponent ? bot.opponent.detectedAt + bot.opponent.profile.reactionMs : now + enemyAiLevels.MEDIUM.reactionMs);
  bot.phase = 'approach';
  if(bot.journeySurvivalSlot!==undefined&&bot.journeyTargetPlayerId&&bot.journeyAttemptId){const owner=players.get(bot.journeyTargetPlayerId),a=owner&&journeyStore.activeSnapshot(owner.pilotId,bot.journeyAttemptId);bot.attackFireAfter=Math.max(bot.attackFireAfter,a?.mostWanted?.hunters[bot.journeySurvivalSlot].fireAt??now);}
}

function clearHunterCombat(player: PlayerState, bot: BotRuntime): void {
  bot.combatTargetId = undefined;
  if (bot.opponent) bot.opponent.tactics = undefined;
  bot.combatWaypoint = undefined;
  bot.combatPhaseUntil = 0;
  bot.combatWaypointRefreshAt = 0;
  bot.attackFireAfter = 0;
  bot.blindZoneEscapeUntil = 0;
  if (isHunterCombatPhase(bot.phase)) bot.phase = 'cruise';
}

function hunterNavigationTarget(botId: string, player: PlayerState, bot: BotRuntime, now: number): { waypoint: Vector3; target?: [string, PlayerState] } | undefined {
  if (player.cityId !== 'milwaukee' && bot.personality !== 'hunter' && !bot.defenseTerritoryId) return undefined;
  if (player.skyDuelPracticeOwnerId && (bot.phase === 'taxi' || bot.phase === 'takeoff')) return undefined;
  if (bot.journeyCaptureSlot !== undefined && bot.journeyTargetPlayerId && bot.journeyAttemptId && bot.opponent) {
    if(bot.phase==='taxi'||bot.phase==='takeoff')return undefined;
    const pilot = players.get(bot.journeyTargetPlayerId);
    const state = captureCompetitions.get(bot.journeyAttemptId);
    const saved = state?.opponents[bot.journeyCaptureSlot];
    if (!pilot || !state || !saved || saved.health <= 0) return undefined;
    const territories = state.territories.map(({id}) => territoriesForCity('dallas').find(item => item.id === id)!);
    const holdMission=Boolean(saved.role);
    if(holdMission&&saved.role==='owner')saved.goal=bot.journeyCaptureSlot;
    if (!holdMission && state.territories[saved.goal]?.ownerId === botId) {
      const next = territories.map((territory,index) => ({index,distance:Math.hypot(territory.center.x-player.position.x,territory.center.z-player.position.z)}))
        .filter(item => state.territories[item.index]?.ownerId !== botId).sort((a,b)=>a.distance-b.distance);
      if (next.length) saved.goal = next[0]!.index;
    }
    if (!holdMission && state.territories[saved.goal]?.contested && now >= (saved.retargetAt ?? 0)) {
      saved.goal = (saved.goal + 1 + bot.journeyCaptureSlot % 2) % territories.length;
      saved.retargetAt = now + 8000 + bot.journeyCaptureSlot * 1300;
    }
    const defending = territories.find((territory,index) => state.territories[index]?.ownerId === botId && territoryContains(territory,pilot.position));
    const nearby = pilot.lifeState === 'alive' && pilot.health > 0 && Math.hypot(pilot.position.x-player.position.x,pilot.position.z-player.position.z) <= COMBAT_RANGE*1.5;
    const attack = holdMission ? pilot.lifeState==='alive' && pilot.health>0 && (saved.role==='attacker' || territoryContains(territories[saved.goal]!,pilot.position) || now<(saved.provokedUntil??0)) : Boolean(defending) || nearby;
    const territory = defending ?? territories[saved.goal]!;
    const radius = Math.min(territory.bounds.maxX-territory.bounds.minX,territory.bounds.maxZ-territory.bounds.minZ)*.18;
    const angle = now/8000+bot.journeyCaptureSlot;
    const objective = {x:territory.center.x+Math.sin(angle)*radius,z:territory.center.z+Math.cos(angle)*radius,y:Math.max(pilot.position.y,botSafeFloor('dallas',territory.center.x,territory.center.z,journeyAceClearance)+100)};
    const plan = planOpponentTactics(bot.opponent,{enemy:player,target:pilot,targetId:bot.journeyTargetPlayerId,speed:bot.speed,now,
      cruise:Math.max(aircraftFlightEnvelope[player.aircraftType].stallSpeed*1.4,aircraftFlightEnvelope[player.aircraftType].maxSpeed*.5),
      objective:attack?undefined:objective,firingSolution:attack&&!botFireSolution(player,pilot,false).reason,
      lockedByTarget:pilot.lockedTargetId===botId,floorAt:(x,z)=>botSafeFloor('dallas',x,z,journeyAceClearance),
      safeWaypoint:(from,to)=>safeBotWaypoint('dallas',from,to,journeyAceClearance),inside:insideDallasEscortAirspace});
    bot.combatTurnSign=plan.turnSign<0?-1:1;bot.phase=plan.tactic==='attackPass'?'attackPass':plan.tactic==='defensiveBreak'?'extend':'approach';
    return {waypoint:plan.waypoint,target:attack?[bot.journeyTargetPlayerId,pilot]:undefined};
  }
  if(bot.journeyTerritoryDefense&&bot.journeyTargetPlayerId){
    const pilot=players.get(bot.journeyTargetPlayerId),attempt=pilot&&journeyStore.activeSnapshot(pilot.pilotId,bot.journeyAttemptId!);
    if(!pilot||attempt?.status!=='RACING'||!bot.opponent)return undefined;
    if(bot.phase==='taxi'||bot.phase==='takeoff')return undefined;
    const nearby=pilot.lifeState==='alive'&&Math.hypot(pilot.position.x-player.position.x,pilot.position.z-player.position.z)<=journeyDallasTerritoryDefense01.aggressionDistance;
    const plan=planOpponentTactics(bot.opponent,{enemy:player,target:pilot,targetId:bot.journeyTargetPlayerId,speed:bot.speed,now,
      cruise:journeyDallasTerritoryDefense01.cruiseSpeed,
      firingSolution:nearby&&!botFireSolution(player,pilot,false).reason,lockedByTarget:nearby&&pilot.lockedTargetId===botId,
      floorAt:(x,z)=>botSafeFloor(player.cityId,x,z,journeyAceClearance),safeWaypoint:(from,to)=>safeBotWaypoint(player.cityId,from,to,journeyAceClearance),inside:insideDallasEscortAirspace});
    bot.combatTurnSign=plan.turnSign<0?-1:1;bot.phase=plan.tactic==='attackPass'?'attackPass':plan.tactic==='defensiveBreak'?'extend':'approach';
    if(nearby)opponentReactionReady(bot.opponent,bot.journeyTargetPlayerId,now);
    return {waypoint:plan.waypoint,target:nearby?[bot.journeyTargetPlayerId,pilot]:undefined};
  }
  if (bot.journeyAttemptId && !bot.journeyProvoked) {
    clearHunterCombat(player, bot);
    return undefined;
  }
  const missionPilot = bot.journeyTargetPlayerId ? players.get(bot.journeyTargetPlayerId) : undefined;
  if(bot.journeySurvivalSlot!==undefined&&(!missionPilot||missionPilot.lifeState!=='alive'||now-missionPilot.lastAcceptedTransformAt>1500))return {waypoint:survivalSteering(player.position,hunterForward(player),{x:-29000,y:player.position.y,z:-22000})};
  if (bot.journeyRearGuardEscort && (bot.escortReturnUntil ?? 0) > now) {
    clearHunterCombat(player, bot);
    return undefined;
  }
  if (bot.journeyAttemptId && missionPilot && !bot.journeyRearGuardEscort && !(bot.journeyDallasEntered?insideDallasEscortAirspace:insideJourneyHunterArena)(missionPilot.position)) {
    bot.journeyPilotOutside = true;
    clearHunterCombat(player, bot);
    return { waypoint: safeBotWaypoint(player.cityId, player.position,
      { ...boundJourneyHunterPoint(missionPilot.position), y: player.position.y }, hunterClearance(bot)) };
  }
  if (bot.journeyPilotOutside) {
    bot.journeyPilotOutside = false;
    bot.journeyReturnGraceUntil = now + 30_000;
    clearHunterCombat(player, bot);
  }
  if (bot.opponent?.detectedTarget && !opponentReactionReady(bot.opponent,bot.opponent.detectedTarget,now)) {
    return bot.combatWaypoint ? {waypoint:bot.combatWaypoint} : undefined;
  }
  if (bot.journeySurpriseAttack && bot.ambush && missionPilot && missionPilot.lifeState === 'alive') {
    const previousWarning = bot.ambush.warningAt;
    const rearPoint = ambushApproach(bot.ambush, player.position, bot.speed, missionPilot, now);
    if (previousWarning === undefined && bot.ambush.warningAt !== undefined) {
      const active = journeyStore.activeSnapshot(missionPilot.pilotId, bot.journeyAttemptId!);
      if (active) sendJourneyState(bot.journeyTargetPlayerId!, active);
      beginHunterApproach(player, bot, bot.journeyTargetPlayerId!, missionPilot, now);
    }
    if (rearPoint) {
      bot.phase = 'approach';
      if (!bot.combatWaypoint || now >= bot.combatWaypointRefreshAt) {
        bot.combatWaypoint = safeBotWaypoint(player.cityId, player.position, rearPoint, hunterClearance(bot));
        bot.combatWaypointRefreshAt = now + (bot.opponent?.profile.trackingMs ?? enemyAiLevels.MEDIUM.trackingMs);
      }
      return { waypoint: bot.combatWaypoint,
        target: [bot.journeyTargetPlayerId!, missionPilot] };
    }
  }
  let target = hunterTarget(botId, player, bot, now);
  if (!isHunterCombatPhase(bot.phase)) {
    const assigned = bot.defenseTargetId ? players.get(bot.defenseTargetId) : undefined;
    const journeyTarget = missionPilot;
    const availableJourneyTarget = journeyTarget && (!missionFocusedPlayers.has(bot.journeyTargetPlayerId!) || assignedFocusedHunter(botId, bot.journeyTargetPlayerId!)) &&
      journeyTarget.cityId === player.cityId && journeyTarget.lifeState === 'alive' &&
      journeyTarget.hasRespawnTransform && !playerJourneyRunwayPrep.has(bot.journeyTargetPlayerId!) && now - journeyTarget.lastStateAt < 1_500
      ? [bot.journeyTargetPlayerId!, journeyTarget] as [string, PlayerState] : undefined;
    const candidate: [string, PlayerState] | undefined = bot.defenseTerritoryId && assigned &&
      (!missionFocusedPlayers.has(bot.defenseTargetId!) || allowedFocusedBot(botId, bot.defenseTargetId!)) && assigned.lifeState === 'alive' &&
      assigned.cityId === player.cityId && !assigned.isBot && !assigned.tutorialMode && now < (bot.defenseReleaseAt ?? 0)
      ? [bot.defenseTargetId!, assigned] : availableJourneyTarget ?? botCombatTarget(botId, player, now);
    if (!candidate) return undefined;
    beginHunterApproach(player, bot, candidate[0], candidate[1], now);
    target = candidate;
  }

  if (!target || !bot.opponent) {
    clearHunterCombat(player, bot);
    return undefined;
  }
  const targetPlayer = target[1];
  const bullets = now >= (bot.opponent.tactics?.nextDecision ?? 0)
    ? [...(projectilesByOwner.get(target[0]) ?? [])].filter(shot => shot.cityId === player.cityId) : [];
  const plan = planOpponentTactics(bot.opponent, {
    enemy: player, target: targetPlayer, targetId: target[0], speed: bot.speed, now,
    supportSide:bot.journeyCrossfire&&(crossfireDefeatedHunters.get(bot.journeyAttemptId!)?.size??0)===0&&crossfireFireCoordinators.get(bot.journeyAttemptId!)?.activeShooterId!==botId ? bot.journeyCrossfireSide : undefined,
    roaming: Boolean(player.skyDuelPracticeOwnerId || !bot.journeyAttemptId && !bot.defenseTerritoryId),
    committedPasses: bot.journeyFinalShowdown === true,
    firingSolution: !botFireSolution(player, targetPlayer, Boolean(bot.defenseTerritoryId)).reason,
    lockedByTarget: targetPlayer.lockedTargetId === botId, bullets,
    cruise: bot.journeySurpriseAttack ? ambushCruiseSpeed(targetPlayer.velocity)
      : bot.journeyFirstContact ? (bot.journeyTerritoryDefense ? journeyDallasTerritoryDefense01 : bot.journeyFinalShowdown ? journeyDallas18 : bot.journeyIronHunter ? journeyDallas17 : journeyDallas13).cruiseSpeed : aircraftFlightEnvelope[player.aircraftType].maxSpeed * (bot.journeyAce || bot.journeyDoubleOrdinal ? journeyAceCruiseFactor : bot.opponent.profile.tactics.expert ? 1 : botCruiseFactor(bot.personality)),
    floorAt: (x,z) => botSafeFloor(player.cityId,x,z,hunterClearance(bot)),
    safeWaypoint: (from,to) => safeBotWaypoint(player.cityId,from,to,hunterClearance(bot)),
    inside: bot.journeySurvivalSlot!==undefined ? insideSurvivalArea : bot.journeyAttemptId ? bot.journeyDallasEntered?insideDallasEscortAirspace:insideJourneyHunterArena : undefined,
  });
  bot.combatTurnSign = plan.turnSign < 0 ? -1 : 1;
  bot.combatWaypoint = plan.waypoint;
  bot.phase = plan.tactic === 'attackPass' ? 'attackPass'
    : ['extendAway','defensiveBreak','energyRecovery','disengage'].includes(plan.tactic) ? 'extend'
    : ['wideReposition','lagPursuit'].includes(plan.tactic) ? 'reposition' : 'approach';
  return {waypoint:plan.waypoint,target};
}

// Keep the lock and the shot on the same two attackers across normal and expert ticks.
// A pass ends as soon as its firing solution is lost. Navigation never needs a slot.
function squadFireAllowed(botId: string, bot: BotRuntime): boolean {
  const pilotId = bot.journeyTargetPlayerId;
  const squad = pilotId && missionFocusCrossfireTargets.get(pilotId);
  if (!squad || !squad.has(botId)) return false;
  const mission = bot.journeyFinalShowdown ? journeyDallas18 : journeyDallas17;
  let shooters = 0;
  for (const id of squad) {
    if (id === botId) continue;
    const other = players.get(id);
    if (other?.lifeState === 'alive' && other.lockedTargetId === pilotId && other.bot?.journeyAttemptId === bot.journeyAttemptId &&
        ++shooters >= mission.maxSimultaneousShooters) return false;
  }
  return true;
}

function updateBots(now: number, expertOnly = false): void {
  if (!expertOnly) {
    updateTrainingTargets(now);
    for (const [playerId, attemptId] of playerJourneyAttempts) {
      if (pausedJourneyAttempts.has(attemptId)) continue;
      const pilot = players.get(playerId);
      const active = pilot && journeyStore.activeSnapshot(pilot.pilotId, attemptId);
      if (pilot && (active?.missionId === journeyDallas13.id || active?.missionId === journeyDallas14.id || active?.missionId === journeyDallas17.id || active?.missionId === journeyDallas18.id)) ensureFirstContact(playerId, pilot, active, now);
      if (pilot && active?.missionId===journeyDallasMostWantedSurvival01.id)ensureMostWantedSurvival(playerId,pilot,active,now);
      if (pilot && active && journeyCrossfireMission(active.missionId)) ensureJourneyCrossfire(playerId, pilot, active, now);
      if (pilot && active?.missionId === journeyDallas24.id) ensureJourneyLegendary(playerId, pilot, active, now);
    }
  }
  const delta = (expertOnly ? botTickMs / 4 : botTickMs) / 1000;
  for (const [botId, player] of players) {
    const bot = player.bot;
    if (!player.isBot || !bot) continue;
    const fastCombat = Boolean(bot.opponent?.profile.tactics.expert && isHunterCombatPhase(bot.phase));
    if (fastCombat !== expertOnly) continue;
    if (player.skyDuelPracticeOwnerId) {
      const session = player.skyDuelMatchId ? skyDuelSessions.get(player.skyDuelMatchId) : undefined;
      if (!session || session.phase === 'loading' || session.phase === 'countdown' || session.phase === 'launch') continue;
    }
    if (bot.journeyAttemptId && pausedJourneyAttempts.has(bot.journeyAttemptId)) continue;
    if(bot.journeyCaptureSlot!==undefined||bot.journeySurvivalSlot!==undefined||bot.journeyTerritoryDefense||bot.journeyCrossfireMissionId===journeyDallasTwinHunters01.id){
      const owner=bot.journeyTargetPlayerId?players.get(bot.journeyTargetPlayerId):undefined;
      const attempt=owner&&bot.journeyAttemptId?journeyStore.activeSnapshot(owner.pilotId,bot.journeyAttemptId):undefined;
      if(attempt?.status!=='RACING'){
        if(attempt?.status==='APPROACH'&&bot.journeyTargetPlayerId)sendToPlayer(bot.journeyTargetPlayerId,{...botStateMessage(botId,player),velocity:{x:0,y:0,z:0}});
        continue;
      }
    }
    if (player.lifeState === 'destroyed') {
      if (player.skyDuelPracticeOwnerId || bot.journeyCaptureSlot !== undefined) continue;
      const missionPilot = bot.journeyTargetPlayerId ? players.get(bot.journeyTargetPlayerId) : undefined;
      const missionId = missionPilot && bot.journeyAttemptId ? journeyStore.activeSnapshot(missionPilot.pilotId, bot.journeyAttemptId)?.missionId : undefined;
      if (missionPilot && bot.journeyAttemptId && (missionId === journeyDallas09.id ||
        missionId === journeyDallas10.id ||
        missionId === journeyDallas12.id ||
        missionId === journeyDallasMostWantedSurvival01.id || missionId === journeyDallasTerritoryDefense01.id || missionId === journeyDallas13.id ||
        missionId === journeyDallas14.id ||
        missionId === journeyDallas08.id ||
        missionId === journeyDallasTwinHunters01.id || missionId === journeyDallas16.id ||
        missionId === journeyDallas18.id ||
        [journeyDallas19.id,journeyDallas25.id,journeyDallas21.id,journeyDallas22.id,journeyDallas23.id].includes(missionId as typeof journeyDallas19.id) ||
        missionId === journeyDallas23.id ||
        missionId === journeyDallas24.id)) {
        removeBot(botId);
        continue;
      }
      if (now < bot.respawnAt) continue;
      const airports = botAirports(player.cityId);
      const airport = airports[bot.homeAirportIndex % airports.length];
      player.position = { x: airport.x, y: botRunwayHeight(player.cityId, airport.x, airport.z) + 1.2, z: airport.z + airport.runwayLength * 0.34 };
      player.rotation = { x: 0, y: airport.heading, z: 0 };
      player.velocity = { x: 0, y: 0, z: 0 };
      player.health = maxHealthForAircraft(player.aircraftType, player);
      player.lifeState = 'respawning';
      player.hasRespawnTransform = true;
      player.spawnProtectedUntil = now + 1_500;
      bot.phase = 'taxi';
      bot.speed = 0;
      bot.combatTargetId = undefined;
      bot.defenseTerritoryId = undefined;
      bot.defenseTargetId = undefined;
      bot.defenseReleaseAt = undefined;
      bot.combatWaypoint = undefined;
      bot.combatPhaseUntil = 0;
      bot.combatWaypointRefreshAt = 0;
      bot.attackFireAfter = 0;
      bot.blindZoneEscapeUntil = 0;
      bot.bankControl = 0;
      if(bot.opponent) {bot.opponent.tactics=undefined;bot.opponent.detectedTarget=undefined;bot.opponent.dodgeAt=-Infinity;bot.opponent.dodgeUntil=0;bot.opponent.threatAt=undefined;}
      bot.route = airportRoute(player.cityId, bot.homeAirportIndex, bot.personality);
      bot.routeIndex = 0;
      broadcastToCity(player.cityId, botStateMessage(botId, player, 'playerState'));
      continue;
    }
    if (player.lifeState !== 'alive') continue;

    const activeEvent = cityEvents.get(player.cityId);
    if (now >= bot.nextDecisionAt) {
      bot.nextDecisionAt = now + 5_000 + Math.random() * 4_000;
      if (!player.skyDuelMode && !bot.journeyAttemptId && activeEvent?.lifecycle === 'active' && bot.personality !== 'casual' && !isHunterCombatPhase(bot.phase) && Math.random() < 0.45) {
        activeEvent.participants.add(botId);
        bot.route = [safeBotWaypoint(player.cityId, player.position, { x: activeEvent.objective.x, y: activeEvent.objective.y + 420, z: activeEvent.objective.z }, botCruiseClearance), ...airportRoute(player.cityId, bot.homeAirportIndex, bot.personality).slice(-2)];
        bot.routeIndex = 0;
        bot.phase = 'activity';
      }
    }

    if (bot.journeyRearGuardEscort && bot.journeyAttemptId) {
      const encounter = transportEncounters.get(bot.journeyAttemptId);
      if (encounter) {
        const pose = transportPose(now - encounter.startedAt + 2_000, encounter.altitude, encounter.durationMs, encounter.missionId);
        const side = bot.journeyRearGuardEscort % 2 ? -1 : 1;
        const formation = bot.journeyRearGuardEscort >= 3
          ? reinforcementApproachPoint(pose, bot.journeyRearGuardEscort as 3 | 4, 'formation')
          : { x: pose.x + Math.cos(pose.yaw) * side * 850 + Math.sin(pose.yaw) * 350,
              y: pose.y + 150,
              z: pose.z - Math.sin(pose.yaw) * side * 850 + Math.cos(pose.yaw) * 350 };
        bot.route[0] = safeBotWaypoint(player.cityId, player.position, formation, journeyAceClearance);
        bot.routeIndex = 0;
        if (bot.journeyEscortMissionId === journeyDallas08.id && rearGuardShouldRejoin(bot.journeyEscortMissionId,
          players.get(bot.journeyTargetPlayerId!)?.position, player.position, pose)) bot.escortReturnUntil = now + 2_000;
      }
    }
    const previousPhase = bot.phase;
    const combatNavigation = hunterNavigationTarget(botId, player, bot, now);
    if (stabilityDiagnosticsEnabled && (bot.personality === 'hunter' || bot.defenseTerritoryId) && previousPhase !== bot.phase) {
      const tracked = bot.combatTargetId ? players.get(bot.combatTargetId) : undefined;
      console.log(`HUNTER state=${bot.phase} dist=${tracked ? Math.round(Math.hypot(tracked.position.x - player.position.x, tracked.position.y - player.position.y, tracked.position.z - player.position.z)) : '-'}`);
    }
    const combatTarget = combatNavigation?.target;
    const combatSolution = combatTarget ? botFireSolution(player, combatTarget[1], Boolean(bot.defenseTerritoryId)) : undefined;
    const canAttack = (!bot.journeyAttemptId || bot.journeyProvoked === true) &&
      (bot.journeyFirstFireAt === undefined || now >= bot.journeyFirstFireAt) &&
      (!(bot.journeyIronHunter || bot.journeyFinalShowdown) || squadFireAllowed(botId, bot)) &&
      (!bot.opponent || Boolean(combatTarget && opponentReactionReady(bot.opponent,combatTarget[0],now))) &&
      (!bot.journeySurpriseAttack || ambushCanFire(bot.ambush, now));
    if (bot.journeyCrossfire && bot.journeyAttemptId && (!canAttack || !combatTarget))
      crossfireFireCoordinators.get(bot.journeyAttemptId)?.revoke(botId, now);
    const botLockTargetId = (!bot.journeyCrossfire||crossfireFireCoordinators.get(bot.journeyAttemptId!)?.activeShooterId===botId) && canAttack && combatTarget && combatSolution && !combatSolution.reason &&
      combatTarget[1].lifeState === 'alive' && now >= combatTarget[1].spawnProtectedUntil
      ? combatTarget[0]
      : undefined;
    // Bot warning state reuses the active combat target and the exact firing
    // solution below. Proximity and radar presence never create a lock.
    setServerLock(botId, player, botLockTargetId);
    const firingProfile = bot.opponent?.profile ?? enemyAiLevels.MEDIUM;
    if (canAttack && (!bot.finalShowdownBurst || finalShowdownFireReady(bot.finalShowdownBurst, now)) && combatTarget && combatSolution && (now >= Math.max(bot.nextFireAt, bot.attackFireAfter, player.lastFireAt + firingProfile.shotIntervalMs))) {
      const [targetId, target] = combatTarget;
      const solution = combatSolution;
      // Attack-pass shots use the normal ballistic projectile pipeline. The
      // separate, modest bot cone and random dispersion create pressure
      // without granting a bot the player's assisted LOCKED-hit contract.
      const canShoot = !target.isBot && target.lifeState === 'alive' && now >= target.spawnProtectedUntil &&
        !solution.reason;
      const crossfireAllowed = !bot.journeyCrossfire || Boolean(bot.journeyAttemptId &&
        crossfireFireCoordinators.get(bot.journeyAttemptId)?.canInitiate(botId, canShoot, now));
      const escortFire = bot.journeyRearGuardEscort && bot.journeyAttemptId ? rearGuardFire.get(bot.journeyAttemptId) : undefined;
      const escortAttempt = escortFire ? journeyStore.activeSnapshot(combatTarget[1].pilotId, bot.journeyAttemptId!) : undefined;
      const escortAlive = escortAttempt ? [escortAttempt.targetId, escortAttempt.secondaryTargetId,
        escortAttempt.rearGuardThirdId,escortAttempt.rearGuardFourthId]
        .map(id => Boolean(id && players.get(id)?.lifeState === 'alive')) : [];
      const escortAllowed = !bot.journeyRearGuardEscort || Boolean(escortFire &&
        rearGuardShooter(escortFire, now, escortAlive) === bot.journeyRearGuardEscort);
      if (canShoot && crossfireAllowed && escortAllowed && (smoothHunter(player) || player.skyDuelPracticeOwnerId || bot.journeyRearGuardEscort || Math.random() < (bot.defenseTerritoryId ? 0.92 : 0.84))) {
        // Hunters use restrained independent aim error. Dedicated modes retain
        // their authored spread; every shot remains a server-owned ballistic.
        const aim = opponentAim(firingProfile,solution.aimX,solution.aimY);
        if (createProjectile(botId, player, undefined, undefined, aim,
          bot.journeyFinalShowdown && player.aircraftType === 'fighter' ? journeyDallas18.enemyDamage : bot.journeyRearGuardEscort ? journeyDallas08.escortShotDamage : undefined)) {
          if (bot.finalShowdownBurst) recordFinalShowdownShot(bot.finalShowdownBurst, now);
          if (escortFire) rearGuardShotResolved(escortFire, now);
          recordOpponentShot(bot.opponent);
          bot.attackShots = (bot.attackShots ?? 0) + 1;
          bot.noFireReason = undefined;
          if (player.lockedTargetId === targetId) sendIncomingFire(targetId, botId);
          if (stabilityDiagnosticsEnabled && bot.defenseTerritoryId && bot.attackShots === 1) {
            console.info(`DEFENDER_FIRE dist=${Math.round(solution.distance)} vertical=${Math.round(solution.vertical)} angle=${Math.round(solution.angle * 180 / Math.PI)} agl=${Math.round(player.position.y - botTerrainHeight(player.cityId, player.position.x, player.position.z))} phase=${bot.phase}`);
          }
        } else bot.noFireReason = 'cooldown_protection_or_capacity';
      } else {
        bot.noFireReason = !canShoot ? solution.reason ?? 'PROTECTED' : !crossfireAllowed ? 'COORDINATED_HOLD' : 'burst_pause';
      }
      if (stabilityDiagnosticsEnabled && bot.noFireReason && now - (bot.noFireLoggedAt ?? 0) >= 2_000) {
        bot.noFireLoggedAt = now;
        if (bot.defenseTerritoryId) console.log(`DEFENDER_NO_FIRE dist=${Math.round(solution.distance)} vertical=${Math.round(solution.vertical)} angle=${Math.round(solution.angle * 180 / Math.PI)} reason=${bot.noFireReason}`);
        else console.log(`HUNTER_NO_FIRE ${bot.noFireReason}`);
      }
      bot.nextFireAt = now + (canShoot ? firingProfile.shotIntervalMs : 200);

    }

    const followingCombatWaypoint = Boolean(combatNavigation);
    const requestedTarget = combatNavigation?.waypoint ?? bot.route[Math.min(bot.routeIndex, bot.route.length - 1)];
    const target = requestedTarget && bot.journeyAttemptId && !bot.journeyLeader && !bot.journeyRearGuardEscort &&
      !((bot.journeyTerritoryDefense || bot.journeyCaptureSlot !== undefined) && (bot.phase === 'taxi' || bot.phase === 'takeoff'))
      ? bot.journeySurvivalSlot!==undefined ? survivalSteering(player.position,hunterForward(player),requestedTarget) : bot.journeyDallasEntered ? {...requestedTarget,...dallasEscortSteeringTarget(player.position,hunterForward(player),requestedTarget)} : { ...requestedTarget, ...journeyHunterSteeringTarget(player.position, hunterForward(player), requestedTarget, (bot.journeyCrossfire || bot.journeyIronHunter || bot.journeyFinalShowdown) ? Number(cityRegistry.dallas.worldSize) / 2 : undefined) }
      : requestedTarget;
    if (!target) continue;
    const dx = target.x - player.position.x;
    const dy = target.y - player.position.y;
    const dz = target.z - player.position.z;
    const horizontal = Math.hypot(dx, dz);
    const distance = Math.hypot(horizontal, dy);
    // Begin the leader's next turn before reaching the waypoint so it does
    // not steer back toward the old point after carrying past it.
    const arrivalRadius = bot.journeyLeader || bot.journeyFirstContact
      ? Math.max(26, bot.speed * delta * 1.25, botMinimumTurnRadius(player.aircraftType, bot.speed) * 0.75)
      : Math.max(26, bot.speed * delta * 1.25);
    if (!followingCombatWaypoint && distance <= arrivalRadius) {
      bot.routeIndex += 1;
      if (bot.phase === 'taxi') bot.phase = 'takeoff';
      if (bot.routeIndex === bot.route.length - 1 && !bot.journeyAttemptId && !player.skyDuelMode) bot.phase = 'land';
      if (bot.routeIndex >= bot.route.length) {
        if (player.skyDuelPracticeOwnerId || bot.journeyAttemptId && (!bot.journeyProvoked || bot.journeyAce || bot.journeyFirstContact || bot.journeyCrossfire || bot.journeyDoubleOrdinal || bot.journeyRearGuardEscort)) {
          bot.routeIndex = player.skyDuelPracticeOwnerId ? 2 : 0;
          bot.phase = 'cruise';
        } else {
          bot.homeAirportIndex = (bot.homeAirportIndex + 1) % botAirports(player.cityId).length;
          bot.route = airportRoute(player.cityId, bot.homeAirportIndex, bot.personality);
          bot.routeIndex = 0;
          bot.phase = 'taxi';
        }
      }
      // The Journey Hunter keeps flying through patrol turns. A zero-velocity
      // tick here made its authoritative transform pause for 200 ms per corner.
      const nextPatrolWaypoint = bot.journeyAttemptId && !bot.journeyProvoked ? bot.route[bot.routeIndex] : undefined;
      if (nextPatrolWaypoint) {
        advanceBotFlight(player, bot, bot.journeyLeader || bot.journeyTerritoryDefense || bot.journeyCaptureSlot !== undefined ? nextPatrolWaypoint : {
          ...nextPatrolWaypoint, ...journeyHunterSteeringTarget(player.position, hunterForward(player), nextPatrolWaypoint, (bot.journeyCrossfire || bot.journeyIronHunter || bot.journeyFinalShowdown) ? Number(cityRegistry.dallas.worldSize) / 2 : undefined),
        }, delta);
      } else if (smoothHunter(player)) {
        advanceBotFlight(player, bot, bot.route[bot.routeIndex] ?? target, delta);
      } else {
        player.velocity = { x: 0, y: 0, z: 0 };
      }
    } else {
      advanceBotFlight(player, bot, target, delta);
      if (player.position.y >= botSafeFloor(player.cityId, player.position.x, player.position.z, botCruiseClearance) && bot.phase === 'takeoff') bot.phase = 'cruise';
    }
    player.lastStateAt = now;
    player.hasRespawnTransform = true;
    if (expertOnly && now - (bot.lastCombatBroadcastAt ?? 0) < botTickMs) continue;
    bot.lastCombatBroadcastAt = now;
    if (player.skyDuelPracticeOwnerId) sendToPlayer(player.skyDuelPracticeOwnerId, botStateMessage(botId, player));
    else if (bot.journeyAttemptId && bot.journeyTargetPlayerId) sendToPlayer(bot.journeyTargetPlayerId, botStateMessage(botId, player));
    else broadcastToCity(player.cityId, botStateMessage(botId, player));
  }
}

function groundedAtAirport(player: PlayerState): { id: string } | undefined {
  if (Math.hypot(player.velocity.x, player.velocity.z) > repairAirportGroundSpeed) return undefined;
  for (const airport of cityAirports[player.cityId]) {
    const groundY = player.cityId === 'dallas' ? dallasAirportElevations.get(airport.id)! : 0;
    if (Math.abs(player.position.y - groundY) > repairAirportGroundAltitude) continue;
    const dx = player.position.x - airport.x;
    const dz = player.position.z - airport.z;
    const along = dx * Math.sin(airport.heading) + dz * Math.cos(airport.heading);
    const lateral = dx * Math.cos(airport.heading) - dz * Math.sin(airport.heading);
    if (Math.abs(along) <= airport.runwayLength * 0.5 + 150 &&
      Math.abs(lateral) <= Math.max(110, airport.runwayWidth * 3)) return airport;
  }
  return undefined;
}

function runwayOrTaxiSpawnArea(player: PlayerState): { id: string } | undefined {
  for (const airport of cityAirports[player.cityId]) {
    const groundY = player.cityId === 'dallas' ? dallasAirportElevations.get(airport.id)! : 0;
    if (Math.abs(player.position.y - groundY) > 6) continue;
    const dx = player.position.x - airport.x;
    const dz = player.position.z - airport.z;
    const along = dx * Math.sin(airport.heading) + dz * Math.cos(airport.heading);
    const lateral = dx * Math.cos(airport.heading) - dz * Math.sin(airport.heading);
    if (Math.abs(along) <= airport.runwayLength * 0.5 + 150 &&
      Math.abs(lateral) <= Math.max(110, airport.runwayWidth * 3)) return airport;
  }
  return undefined;
}

function safeRespawnTransform(playerId: string, player: PlayerState, now: number): { position: Vector3; heading: number } {
  const activeAttemptId = playerJourneyAttempts.get(playerId);
  const activeAttempt = activeAttemptId ? journeyStore.activeSnapshot(player.pilotId, activeAttemptId) : undefined;
  const activeSlot = activeAttempt ? journeyCategorySlot(activeAttempt.missionId) : undefined;
  const missionAirportId = activeSlot?.categoryId === 'territory-missions' && activeSlot.kind === 'main' ? 'dfw'
    : activeAttempt?.missionId === journeyDallasTwinHunters01.id ? journeyDallasTwinHunters01.startAirportId
    : activeAttempt?.missionId === journeyDallasAirportHop01.id ? (activeAttempt.airportHopStage >= 2 ? 'love' : 'dfw')
    : activeAttempt?.missionId === journeyDallas19.id ? journeyDallas19.startAirportId
    : activeAttempt?.missionId === journeyDallas23.id ? journeyDallas23.startAirportId
    : activeAttempt?.missionId === journeyDallas22.id ? journeyDallas22.startAirportId
    : activeAttempt?.missionId === journeyDallas21.id ? journeyDallas21.startAirportId
    : activeAttempt?.missionId === journeyDallas20.id ? undefined
    : activeAttempt?.missionId === journeyDallas18.id ? journeyDallas18.startAirportId
    : activeAttempt?.missionId === journeyDallas16.id ? journeyDallas16.startAirportId
    : activeAttempt?.missionId === journeyDallas17.id ? journeyDallas17.startAirportId
    : activeAttempt?.missionId === journeyDallas09.id ? journeyDallas09.startAirportId
    : activeAttempt?.missionId === journeyDallas14.id ? journeyDallas14.startAirportId
    : activeAttempt?.missionId === journeyDallas13.id ? journeyDallas13.startAirportId
    : activeAttempt?.missionId === journeyDallas12.id ? journeyDallas12.startAirportId
    : activeAttempt?.missionId === journeyDallas11.id ? journeyDallas11.startAirportId
    : activeAttempt?.missionId === journeyDallas10.id ? journeyDallas10.startAirportId
    : activeAttempt?.missionId === journeyDallas08.id ? journeyDallas08.startAirportId
    : activeAttempt?.missionId === journeyDallas07.id ? journeyDallas07.startAirportId
    : undefined;
  const airports = missionAirportId && activeAttempt && ['APPROACH', 'RACING'].includes(activeAttempt.status)
    ? cityAirports.dallas.filter(airport => airport.id === missionAirportId) : cityAirports[player.cityId];
  // Only ordinary Free Fly recovery follows the pilot's current city/location.
  const nearest = player.freeFlyMode ? nearestCityAirport(player.cityId, player.position) : undefined;
  const recoveryAirports = nearest ? [nearest, ...airports.filter(airport => airport.id !== nearest.id)] : airports;
  const preferredSlot = player.spawnSlot ?? 0;
  const reverseRunway = Boolean(activeAttempt && journeyUsesReverseRunway(activeAttempt.missionId) && ['APPROACH', 'RACING'].includes(activeAttempt.status));
  let fallback: { position: Vector3; heading: number } | undefined;
  for (const airport of recoveryAirports) {
    const groundY = player.cityId === 'dallas' ? (dallasAirportElevations.get(airport.id) ?? 0) : 0;
    const baseAlong = Math.min(airport.runwayLength * 0.32, airport.runwayLength * 0.5 - 120);
    for (let step = 0; step < 12; step += 1) {
      const lane = (preferredSlot + step) % 12;
      const along = (baseAlong + (lane - 5.5) * respawnClearance * 1.35) * (reverseRunway ? -1 : 1);
      const heading = airport.heading + (reverseRunway ? Math.PI : 0);
      const position = {
        x: airport.x + Math.sin(airport.heading) * along,
        y: groundY,
        z: airport.z + Math.cos(airport.heading) * along,
      };
      fallback ??= { position, heading };
      const occupied = [...players.entries()].some(([otherId, other]) => otherId !== playerId &&
        other.cityId === player.cityId && other.entityType === 'player' && other.lifeState !== 'destroyed' &&
        other.hasRespawnTransform && now - other.lastStateAt <= combatTransformFreshMs &&
        Math.abs(other.position.y - position.y) < 12 && Math.hypot(other.position.x - position.x, other.position.z - position.z) < respawnClearance);
      if (!occupied) return { position, heading };
    }
  }
  // All defined runway slots being occupied is practically unreachable; the
  // fallback remains on the configured runway with temporary spawn protection.
  return fallback ?? { position: { ...player.position }, heading: player.rotation.y };
}

function resetHumanToSafeRunway(playerId: string, player: PlayerState, profile: PlayerProfile, now: number, serverReset = false, aircraftOverride?: AircraftType): void {
  missionSignal(playerId, { type: 'lostFlight', at: now });
  const safeSpawn = safeRespawnTransform(playerId, player, now);
  player.assistedAim = undefined;
  player.aimSamples = undefined;
  const activeAircraft = aircraftOverride ?? profile.selectedAircraft;
  player.trialFlight = activeAircraft === 'fighter' && !ownsFirehawk(profile);
  if (activeAircraft !== player.aircraftType) player.selectionRevision = (player.selectionRevision ?? 0) + 1;
  player.profile = profile;
  player.aircraftType = activeAircraft;
  player.health = maxHealthForAircraft(player.aircraftType, player);
  player.lifeState = 'respawning';
  player.hasRespawnTransform = false;
  player.spawnProtectedUntil = now + spawnProtectionMs;
  player.position = safeSpawn.position;
  player.lastAcceptedPosition = { ...safeSpawn.position };
  player.lastAcceptedTransformAt = now;
  player.rotation = { x: 0, y: safeSpawn.heading, z: 0 };
  player.velocity = { x: 0, y: 0, z: 0 };
  const checkpoint = portalFlights.get(playerId);
  player.boostReserve = undefined;
  player.boostActive = false;
  if (player.freeFlyMode && checkpoint && ['ARRIVED','CANCELLED'].includes(checkpoint.phase)) {
    checkpoint.boostReserve = { charge: 100, excess: 0, debt: 0 };
    checkpoint.pose = portalPose(player); checkpoint.health = player.health; checkpoint.updatedAt = now;
    portalStore.save(checkpoint);
  }
  playerChaos.delete(playerId);
  activeChallenges.delete(playerId);
  landingFlightState.delete(playerId);
  championshipTouchdowns.delete(playerId);
  airborneMilestones.reset(playerId);
  airportRepairStays.delete(playerId);
  removeTerritoryContribution(playerId);
  const activeRiskZone = cityEvents.get(player.cityId);
  if (activeRiskZone?.lifecycle === 'active' && activeRiskZone.type === 'riskZone') {
    activeRiskZone.progress.delete(playerId);
    activeRiskZone.participants.delete(playerId);
  }
  setServerLock(playerId, player);
  sendProfile(playerId, profile, undefined, undefined, undefined, false, serverReset);
  reconcileMostWanted(player.cityId, now);
  broadcastToCity(player.cityId, {
    type: 'respawn', playerId, health: player.health, maxHealth: maxHealthForAircraft(player.aircraftType, player),
    lifeState: player.lifeState, spawnPosition: safeSpawn.position, spawnHeading: safeSpawn.heading,
  });
  broadcastLeaderboard(player.cityId);
}

function journeyUsesReverseRunway(missionId?: string): boolean {
  const slot = missionId ? journeyCategorySlot(missionId) : undefined;
  return missionId === journeyDallas19.id || missionId === journeyDallas23.id || (slot?.categoryId === 'plane-battles' || slot?.categoryId === 'territory-missions') && slot.kind === 'main';
}

function expectedInitialTransform(cityId: CityId, spawnSlot: number, generic: Vector3, airportId = 'dfw', reverseRunway = false): Vector3 {
  if (cityId !== 'dallas') return { ...generic };
  const airport = cityAirports[cityId].find(candidate => candidate.id === airportId)!;
  const along = (Math.min(airport.runwayLength * 0.32, airport.runwayLength * 0.5 - 120) + spawnSlot * 15) * (reverseRunway ? -1 : 1);
  return {
    x: airport.x + Math.sin(airport.heading) * along,
    y: dallasAirportElevations.get(airport.id) ?? generic.y,
    z: airport.z + Math.cos(airport.heading) * along,
  };
}

function logTransformReject(playerId: string, player: PlayerState, reason: string, distance: number, allowed: number, now: number): void {
  if (capacity) capacity.counters.rejected++;
  player.stuntEvidence?.interruptTurn();
  const attemptId=playerJourneyAttempts.get(playerId);
  if(attemptId&&[journeyDallasCaptureThree01.id,journeyDallasTerritoryHold01.id,journeyDallasTerritoryDomination01.id,journeyDallasTerritoryDefense01.id].includes(journeyStore.activeSnapshot(player.pilotId,attemptId)?.missionId as typeof journeyDallasTerritoryDefense01.id))player.journeyDefenseRejectedAt=now;
  if (!stabilityDiagnosticsEnabled || now - (transformRejectLogAt.get(playerId) ?? 0) < 2_000) return;
  transformRejectLogAt.set(playerId, now);
  console.warn(`PLAYER_TRANSFORM_REJECT aircraft=${player.aircraftType} reason=${reason} distance=${distance.toFixed(1)}m allowed=${allowed.toFixed(1)}m`);
}

function broadcastRepair(playerId: string, player: PlayerState, sourceId: string, full: boolean, cooldownMs?: number): void {
  broadcastToCity(player.cityId, {
    type: 'repair', playerId, sourceId, full,
    cooldownMs,
    health: player.health,
    maxHealth: maxHealthForAircraft(player.aircraftType, player),
  });
}

function clearRepairState(playerId: string): void {
  airportRepairStays.delete(playerId);
  repairLastPosition.delete(playerId);
  // Cooldowns belong to the pilot, not the ephemeral socket. Expiry pruning
  // below clears them; a reconnect cannot collect the same Heart early.
}

// All of these maps are keyed by an ephemeral connection/bot id.  A bot can
// be retired and a browser can disappear without a clean gameplay transition,
// so remove every such reference in the same lifecycle path.
function clearPlayerRuntimeState(playerId: string): void {
  const player = players.get(playerId);
  if (isHumanPilot(player)) cancelPvpChallenge(playerId, 'PILOT DISCONNECTED');
  if (player?.lockedTargetId) setServerLock(playerId, player);
  clearLocksForTarget(playerId);
  playerChaos.delete(playerId);
  activeChallenges.delete(playerId);
  landingFlightState.delete(playerId);
  championshipTouchdowns.delete(playerId);
  airborneMilestones.reset(playerId);
  playerHeat.delete(playerId);
  clearRepairState(playerId);
  for (const key of landingReceipts.keys()) if (key.startsWith(`${playerId}:`)) landingReceipts.delete(key);
  for (const key of masteryCooldowns.keys()) if (key.startsWith(`${playerId}:`)) masteryCooldowns.delete(key);
  for (const key of territoryRewardCooldown.keys()) if (key.includes(`:${playerId}:`)) territoryRewardCooldown.delete(key);
  for (const key of recentBountyKills.keys()) if (key.startsWith(`${playerId}:`) || key.endsWith(`:${playerId}`)) recentBountyKills.delete(key);
  for (const key of recentHeatKills.keys()) if (key.startsWith(`${playerId}:`) || key.endsWith(`:${playerId}`)) recentHeatKills.delete(key);
  for (const key of fireBlockedDebugAt.keys()) if (key.startsWith(`${playerId}:`)) fireBlockedDebugAt.delete(key);
  for (const cityFormations of formations.values()) {
    for (const [key, formation] of cityFormations) {
      if (formation.memberIds.includes(playerId)) cityFormations.delete(key);
    }
  }
  for (const territories of cityTerritoryState.values()) {
    for (const territory of territories.values()) territory.lastContestedHeatAt.delete(playerId);
  }
  for (const event of cityEvents.values()) {
    event.participants.delete(playerId);
    event.progress.delete(playerId);
    event.rewardsGiven.delete(playerId);
    event.damageContribution.delete(playerId);
    if (event.winnerId === playerId) event.winnerId = undefined;
    if (event.wantedPlayerId === playerId) event.wantedPlayerId = undefined;
  }
  removeTerritoryContribution(playerId, true);
}

function pruneEphemeralRuntimeState(now: number): void {
  for (const [key, expiresAt] of repairCooldowns) if (expiresAt <= now) repairCooldowns.delete(key);
  for (const [key, receivedAt] of landingReceipts) if (now - receivedAt > 30_000) landingReceipts.delete(key);
  for (const [key, touchdown] of championshipTouchdowns) if (now - touchdown.at > 3_000) championshipTouchdowns.delete(key);
  for (const [key, receivedAt] of recentBountyKills) if (now - receivedAt > 120_000) recentBountyKills.delete(key);
  for (const [key, receivedAt] of recentHeatKills) if (now - receivedAt > heatKillCooldownMs) recentHeatKills.delete(key);
  for (const [key, receivedAt] of masteryCooldowns) if (now - receivedAt > heatKillCooldownMs) masteryCooldowns.delete(key);
  for (const [key, receivedAt] of territoryRewardCooldown) if (now - receivedAt > territoryCaptureRewardCooldownMs) territoryRewardCooldown.delete(key);
  for (const [key, receivedAt] of fireBlockedDebugAt) if (now - receivedAt > 1_000) fireBlockedDebugAt.delete(key);
  for (const territories of cityTerritoryState.values()) {
    for (const territory of territories.values()) {
      for (const [playerId, lastAt] of territory.lastContestedHeatAt) {
        if (!players.has(playerId) || now - lastAt > 15_000) territory.lastContestedHeatAt.delete(playerId);
      }
    }
  }
}

function logStabilityDiagnostics(): void {
  if (!stabilityDiagnosticsEnabled) {
    // Staging release verification reuses this interval without enabling gameplay QA flags.
    if (stagingJourneyQaPilotUnlockEnabled()) {
      const memory = process.memoryUsage();
      console.info(`[memory] uptime=${Math.round(process.uptime())}s heap=${(memory.heapUsed / 1048576).toFixed(1)}MiB rss=${(memory.rss / 1048576).toFixed(1)}MiB`);
    }
    return;
  }
  const memory = process.memoryUsage();
  const receipts = profileStore.rewardReceiptDiagnostics();
  const humans = [...players.values()].filter((player) => !player.isBot).length;
  const bots = players.size - humans;
  const eventMembers = [...cityEvents.values()].reduce((count, event) => count + event.participants.size + event.progress.size + event.damageContribution.size, 0);
  const territoryHeatEntries = [...cityTerritoryState.values()].reduce((count, territories) => count + [...territories.values()].reduce((total, territory) => total + territory.lastContestedHeatAt.size, 0), 0);
  const buffered = [...server.clients].reduce((total, socket) => total + socket.bufferedAmount, 0);
  const maxBuffered = [...server.clients].reduce((largest, socket) => Math.max(largest, socket.bufferedAmount), 0);
  console.info(
    `[stability] heap=${Math.round(memory.heapUsed / 1024 / 1024)}/${Math.round(memory.heapTotal / 1024 / 1024)}MB rss=${Math.round(memory.rss / 1024 / 1024)}MB ` +
    `humans=${humans} bots=${bots} projectiles=${projectiles.size} events=${cityEvents.size}/${eventMembers} ` +
    `maps=repair:${repairCooldowns.size},landing:${landingReceipts.size},challenge:${activeChallenges.size},mastery:${masteryCooldowns.size},territory:${territoryRewardCooldown.size}/${territoryHeatEntries},heat:${recentHeatKills.size}/${recentBountyKills.size} ` +
    `receipts=${receipts.rows},dbBytes:${receipts.databaseBytes},lastPrune:${receipts.lastPruneCount}@${receipts.lastPruneAt || 0} ` +
    `ws=max:${maxBuffered},total:${buffered},payload=${wsPayloadWindow.largestType}:${wsPayloadWindow.largestBytes}B,avg:${wsPayloadWindow.sentMessages ? Math.round(wsPayloadWindow.sentBytes / wsPayloadWindow.sentMessages) : 0}B,dropped:${wsPayloadWindow.droppedBackpressureFrames}`,
  );
  wsPayloadWindow.largestBytes = 0;
  wsPayloadWindow.largestType = 'none';
  wsPayloadWindow.sentBytes = 0;
  wsPayloadWindow.sentMessages = 0;
  wsPayloadWindow.droppedBackpressureFrames = 0;
}

function updateRepairStations(now: number): void {
  for (const [playerId, player] of players) {
    if (pausedJourneyPlayers.has(playerId) || pausedTrainingPlayers.has(playerId) || player.skyDuelMode || player.airAssaultId || player.soloExploreMode || player.portalTransit || player.bot?.journeyIronHunter || player.bot?.journeyFinalShowdown) continue;
    if (player.lifeState !== 'alive' || !player.hasRespawnTransform || now - player.lastStateAt > 1_500) {
      airportRepairStays.delete(playerId);
      repairLastPosition.delete(playerId);
      continue;
    }
    const previous = repairLastPosition.get(playerId);
    const priorX = previous?.x ?? player.position.x, priorY = previous?.y ?? player.position.y, priorZ = previous?.z ?? player.position.z;
    const travel = previous ? Math.hypot(player.position.x - previous.x, player.position.y - previous.y, player.position.z - previous.z) : 0;
    const repairEnvelope = gameplayFlightEnvelope(player);
    const maxTravel = repairEnvelope.maxSpeed * repairEnvelope.boostMaxSpeed * 0.9 + 150;
    const swept = previous && travel <= maxTravel && travel > 0.001;
    if (previous) {
      previous.x = player.position.x; previous.y = player.position.y; previous.z = player.position.z;
    } else repairLastPosition.set(playerId, { x: player.position.x, y: player.position.y, z: player.position.z });
    const maxHealth = maxHealthForAircraft(player.aircraftType, player);
    if (player.health < maxHealth) {
      for (const beacon of repairsForCity(player.cityId)) {
        if (beacon.kind === 'heart') {
          const heartY = botTerrainHeight(player.cityId, beacon.x, beacon.z) + beacon.altitudeAgl;
          let distance = Math.hypot(player.position.x - beacon.x, player.position.y - heartY, player.position.z - beacon.z);
          if (swept) {
            const dx = player.position.x - priorX, dy = player.position.y - priorY, dz = player.position.z - priorZ;
            const t = Math.max(0, Math.min(1, ((beacon.x - priorX) * dx + (heartY - priorY) * dy + (beacon.z - priorZ) * dz) / (travel * travel)));
            distance = Math.min(distance, Math.hypot(priorX + dx * t - beacon.x, priorY + dy * t - heartY, priorZ + dz * t - beacon.z));
          }
          if (distance > beacon.radius) continue;
        } else {
          if (player.position.y > beacon.maxAltitude || Math.hypot(player.position.x - beacon.x, player.position.z - beacon.z) > beacon.radius) continue;
        }
        const cooldownKey = `${player.pilotId}:${beacon.id}`;
        if ((repairCooldowns.get(cooldownKey) ?? 0) > now) continue;
        const repaired = beacon.kind === 'heart' ? maxHealth - player.health :
          Math.min(maxHealth - player.health, Math.max(1, Math.round(maxHealth * repairBeaconFraction)));
        player.health += repaired;
        repairCooldowns.set(cooldownKey, now + (beacon.kind === 'heart' ? repairHeartCooldownMs : repairBeaconCooldownMs));
        airportRepairStays.delete(playerId);
        broadcastRepair(playerId, player, beacon.id, beacon.kind === 'heart', beacon.kind === 'heart' ? repairHeartCooldownMs : undefined);
        break;
      }
    }
    const airport = groundedAtAirport(player);
    const stay = airportRepairStays.get(playerId);
    if (!airport || player.health >= maxHealth) {
      airportRepairStays.delete(playerId);
      continue;
    }
    if (!stay || stay.airportId !== airport.id) {
      airportRepairStays.set(playerId, { airportId: airport.id, since: now });
    } else if (now - stay.since >= airportRepairDelayMs) {
      player.health = maxHealth;
      airportRepairStays.delete(playerId);
      broadcastRepair(playerId, player, airport.id, true);
    }
  }
}

function releaseTrialControls(playerId: string, player: PlayerState, now: number): void {
  if (player.aircraftType !== 'fighter' || player.tutorialMode || player.competitiveFlight ||
      player.profile.fighterTrial.status !== 'pending' || !hasOpenPlayerSocket(playerId)) return;
  // Read again at GO. A second session can have activated the reservation or
  // bought the aircraft during the intro. Never restart another session's clock.
  const before = profileStore.getOrCreate(player.pilotId, player.displayName);
  const current = profileStore.activateFighterTrial(player.pilotId, now);
  if (!current) return;
  sendProfile(playerId, current, undefined, undefined, undefined, true);
  if (before.fighterTrial.status === 'pending' && current.fighterTrial.status === 'active')
    recordAnalytics(playerId, 'fighter_trial_started', { source: 'garage' }, now);
}

function finishExpiredTrial(playerId: string, player: PlayerState, now: number): void {
  if (!trialExpired(player.profile, now)) return;
  if (player.profile.fighterTrial.status === 'active') {
    if (profileStore.markFighterTrialCompleted(player.pilotId, now))
      recordAnalytics(playerId, 'fighter_trial_completed', { metadata: { cityId: player.cityId } }, now);
    const consumed = profileStore.consumeExpiredFighterTrial(player.pilotId, now);
    if (!consumed) return;
    sendProfile(playerId, consumed, undefined, undefined, undefined, true);
  }
  if (player.aircraftType !== 'fighter' || ownsFirehawk(player.profile) || player.skyDuelMatchId) return;
  if (player.airAssaultId) {
    // Defeat or match end already returns the pilot to the hub. Air Assault
    // never accepts respawns. A still-loading match has no grace period.
    const encounter = airAssaultEncounters.get(playerId);
    if (encounter && encounter.phase !== 'active' && encounter.phase !== 'finished') encounter.end('exit', now);
    return;
  }
  const attemptId = playerJourneyAttempts.get(playerId);
  if (attemptId) {
    const attempt = journeyStore.activeSnapshot(player.pilotId, attemptId);
    if (trialMissionGrace(attempt, attemptId, player.profile.fighterTrial.expiresAt, now)) return;
    if (attempt && ['APPROACH', 'READY', 'RACING'].includes(attempt.status)) {
      // A running clock settles through the normal mission-specific timeout.
      if (attempt.deadlineAt !== null && now >= attempt.deadlineAt && attempt.pausedAt === null) return;
      failPlayerJourney(playerId, 'INTERRUPTED', now);
    }
    if (pausedJourneyPlayers.has(playerId) && !hasOpenPlayerSocket(playerId)) {
      cleanupHumanPlayer(playerId);
      return;
    }
  }
  // Let a committed crossing finish or a cancelled crossing recover before
  // applying the existing safe runway transform in the correct city.
  if (player.portalTransit) return;
  const current = profileStore.getOrCreate(player.pilotId, player.displayName);
  if (ownsFirehawk(current)) { sendProfile(playerId, current, undefined, undefined, undefined, true); return; }
  resetHumanToSafeRunway(playerId, player, current, now, true);
}

function updateFighterTrialExpiries(now: number): void {
  for (const [playerId, player] of players) {
    if (isHumanPilot(player) && (player.profile.fighterTrial.status === 'active' || player.trialFlight))
      finishExpiredTrial(playerId, player, now);
  }
}

let lastProjectileUpdate = Date.now();
deployment.every(() => {
  const now = Date.now();
  const deltaSeconds = Math.min(0.1, (now - lastProjectileUpdate) / 1000);
  // Count entire missed periods of the 50 ms authoritative combat step.
  if (capacity) capacity.counters.overruns += Math.max(0, Math.floor((now - lastProjectileUpdate) / 50) - 1);
  lastProjectileUpdate = now;
  skyDuelCombatStep = true;
  try { updateProjectiles(deltaSeconds); }
  finally { skyDuelCombatStep = false; finishSkyDuelCombatStep(now); }
}, 50);

deployment.every(() => updateDynamicEvents(Date.now()), eventTickMs);
deployment.every(() => skyDuelTick(Date.now()), 1_000);
deployment.every(() => {
  updateCityHeat(Date.now());
  // Existing compact roster doubles as presence, independent of render FPS.
  // Periodic snapshots also recover a dropped join/remove under backpressure.
  for (const cityId of cityIds) broadcastLeaderboard(cityId);
}, 1_000);
deployment.every(() => updateTerritories(Date.now()), territoryTickMs);
deployment.every(() => tickMissions(Date.now()), 1_000);
deployment.every(() => {
  const now = Date.now();
  expirePausedJourneys(now); expirePausedTraining(now);
  for (const [pilotId, deadline] of pilotFireDeadlines) {
    if (now - deadline >= 1_000) pilotFireDeadlines.delete(pilotId);
  }
  for(const result of journeyStore.settleExpiredCoinHunts(now)){
    for(const [playerId,id] of playerJourneyAttempts)if(id===result.attemptId){
      sendJourneyState(playerId,result);
      const player=players.get(playerId);if(player)sendProfile(playerId,profileStore.getOrCreate(player.pilotId,player.displayName));
    }
  }
  for (const [attemptId, checkpoint] of journeyContinuations) {
    if (checkpoint.expiresAt > now) continue;
    const player = players.get(checkpoint.playerId);
    const attempt = player && journeyStore.get(player.pilotId, attemptId);
    if (attempt) {
      removeJourneyHunter(attempt); sendJourneyState(checkpoint.playerId, attempt);
      if (!hasOpenPlayerSocket(checkpoint.playerId)) cleanupHumanPlayer(checkpoint.playerId);
    }
    else { journeyContinuations.delete(attemptId); pausedJourneyAttempts.delete(attemptId); }
  }
}, 1_000);
// Start on the authenticated GO handoff. The periodic check below is a
// fallback for a late asset-ready or first accepted transform.
function startReadyJourneyEncounter(playerId: string, player: PlayerState, attemptId: string, attempt: JourneyAttempt, now: number): void {
  if((attempt?.missionId===journeyDallas07.id || attempt?.missionId===journeyDallas08.id || attempt?.missionId===journeyDallas09.id || attempt?.missionId===journeyDallas10.id || attempt?.missionId===journeyDallas11.id || attempt?.missionId===journeyDallas12.id) && attempt.status==='APPROACH' && transportReady.has(attemptId) && journeyCountdownComplete.has(attemptId) &&
    player.lifeState==='alive' && player.hasRespawnTransform && hasOpenPlayerSocket(playerId)){
    const started=journeyStore.startGiantIncoming(player.pilotId,attemptId,now);if(started){
      if(started.missionId===journeyDallas08.id || started.missionId===journeyDallas09.id || started.missionId===journeyDallas10.id || started.missionId===journeyDallas12.id)spawnRearGuardEscorts(playerId,player,started,now);
      else sendJourneyState(playerId,started);
    }
  }
  if (((attempt?.missionId===journeyDallas19.id||attempt?.missionId===journeyDallas25.id||attempt?.missionId===journeyDallas21.id||attempt?.missionId===journeyDallas22.id||attempt?.missionId===journeyDallas23.id)||attempt?.missionId===journeyDallas20.id) && attempt.status === 'APPROACH' && journeyCountdownComplete.has(attemptId) &&
      player.lifeState === 'alive' && player.hasRespawnTransform && hasOpenPlayerSocket(playerId)) {
    const started = journeyStore.startMonsterArrival(player.pilotId, attemptId, now);
    if (started) sendJourneyState(playerId, started);
  }
}
deployment.every(() => {
  const now = Date.now();
  for (const [playerId, attemptId] of playerJourneyAttempts) {
    if (pausedJourneyAttempts.has(attemptId)) continue;
    const player = players.get(playerId);
    if (!player) continue;
    const attempt = journeyStore.activeSnapshot(player.pilotId, attemptId);
    if (attempt?.status === 'APPROACH') startReadyJourneyEncounter(playerId, player, attemptId, attempt, now);
    const current = journeyStore.activeSnapshot(player.pilotId, attemptId);
    if (current?.missionId!==journeyDallasMostWantedSurvival01.id && (current?.status === 'APPROACH' || current?.status === 'RACING') && current.deadlineAt && now >= current.deadlineAt)
      failPlayerJourney(playerId, 'TIME_UP', now);
  }
  updateReinforcementWaves(now);
}, 250);
deployment.every(() => expirePvpChallenges(Date.now()), 1_000);
deployment.every(() => updateFighterTrialExpiries(Date.now()), 500);
// Keep patrol/runway handling and snapshot traffic at 5 Hz; only active expert combat uses 20 Hz.
deployment.every(() => updateBots(Date.now()), botTickMs);
deployment.every(() => updateBots(Date.now(), true), botTickMs / 4);
deployment.every(() => { for (const cityId of cityIds) reconcileBots(cityId); }, botPopulationTickMs);
deployment.every(() => updateRepairStations(Date.now()), repairCheckMs);
deployment.every(() => {
  const now = Date.now();
  updateFormations(now);
}, 500);
deployment.every(() => {
  const now = Date.now();
  for (const [socket, id] of playerSockets) {
    if (socket.readyState !== WebSocket.OPEN) continue;
    if (awaitingPong.has(socket)) { socket.terminate(); continue; }
    const player = players.get(id);
    const session = player?.sessionTokenHash && pilotSessions.resolveTokenHash(player.sessionTokenHash, now);
    if (!session || session.pilotId !== player?.pilotId) { socket.close(realtimeClose.authExpired, 'Session expired'); continue; }
    awaitingPong.add(socket);
    socket.ping();
  }
  pruneEphemeralRuntimeState(now);
  logStabilityDiagnostics();
}, 30_000);
deployment.every(() => {
  const now = Date.now();
  for (const [playerId, context] of analyticsContexts) {
    const player = players.get(playerId);
    if (isHumanPilot(player)) analyticsStore.heartbeat(context.sessionId!, player.aircraftType, now);
  }
}, 60_000);
deployment.every(() => {
  pruneTelemetry();
  try { pilotSessions.prune(); profileStore.pruneRewardReceipts(); nativePurchaseLedger.prune(); }
  catch (error) {
    monitor.checkDatabaseError(error);
    console.error('[profiles] reward receipt prune failed');
  }
}, 6 * 60 * 60_000);

function cityFromRequest(request: IncomingMessage): CityId {
  const cityId = new URL(request.url ?? '/', 'http://localhost').searchParams.get('city');
  return cityIds.has(cityId as CityId) ? cityId as CityId : 'milwaukee';
}

function chaosQaFromRequest(request: IncomingMessage): boolean {
  return stabilityDiagnosticsEnabled &&
    new URL(request.url ?? '/', 'http://localhost').searchParams.get('chaosqa') === '1';
}

function protocolMatchesRequest(request: IncomingMessage): boolean {
  const requested = new URL(request.url ?? '/', 'http://localhost').searchParams.get('protocol');
  return requested === String(PROTOCOL_VERSION);
}

// A tab may still show the previous account after another tab switches.
// This optional precondition can only reject an already authenticated request.
function stalePilot(request: IncomingMessage, response: ServerResponse, pilotId: string): boolean {
  const expected = request.headers['x-expected-pilot'];
  if (request.method !== 'POST' || expected === undefined || expected === pilotId) return false;
  jsonResponse(response, 409, { error: 'Pilot changed. Refresh before trying again.' });
  return true;
}

function authenticatedIdentity(request: IncomingMessage, response: ServerResponse): { pilotId: string; pilotName: string; clientIp: string; session: SessionIdentity } | undefined {
  const clientIp = trustedClientIp(request);
  const resolved = pilotSessions.resolveSession(request.headers.cookie);
  if (resolved && stalePilot(request, response, resolved.pilotId)) return;
  if (resolved) return { pilotId: resolved.pilotId, pilotName: 'Pilot', clientIp, session: resolved };
  const url = new URL(request.url ?? '/', 'http://localhost');
  if (request.method !== 'GET' || (url.pathname !== '/api/profile' && url.pathname !== '/api/auth/status')) {
    jsonResponse(response, 401, { error: 'Secure session required.' }); return undefined;
  }
  const issuanceLimit = limitedBy('session-ip', clientIp, securityLimits.sessionIp);
  if (issuanceLimit.limited) { rateLimited(response, issuanceLimit.retryAfterMs); return undefined; }
  const cachedPilot = request.headers['x-expected-pilot'];
  const legacyId = typeof cachedPilot === 'string' ? cachedPilot : url.searchParams.get('pilotId') ?? '';
  const validLegacyId = /^[a-zA-Z0-9-]{16,80}$/.test(legacyId);
  const existingLegacyProfile = validLegacyId && profileStore.hasProfile(legacyId);
  // A cached pilot ID is public. It can signal a stale local cache, never
  // authenticate a returning pilot or grant access to a stored profile.
  const issued = pilotSessions.issue(undefined, false);
  if (!validLegacyId || existingLegacyProfile) {
    profileStore.createFreshGuest(issued.pilotId);
  }
  response.setHeader('Set-Cookie', sessionCookie(request, issued.cookie, issued.expiresAt));
  return { pilotId: issued.pilotId, pilotName: 'Pilot', clientIp, session: { pilotId: issued.pilotId, tokenHash: issued.tokenHash } };
}

function sessionIdentity(request: IncomingMessage): { pilotId: string; pilotName: string; session: SessionIdentity & { expiresAt: number } } | undefined {
  const ticket = new URL(request.url ?? '/', 'http://localhost').searchParams.get('ticket') ?? undefined;
  const session = ticket
    ? (request.headers.origin === 'capacitor://localhost' ? pilotSessions.consumeWebSocketTicket(ticket) : undefined)
    : pilotSessions.resolveSession(request.headers.cookie);
  return session ? { pilotId: session.pilotId, pilotName: 'Pilot', session } : undefined;
}

function closeSessionConnections(tokenHash: string): void {
  admission.revoke(tokenHash);
  for (const [socket, playerId] of playerSockets) {
    if (players.get(playerId)?.sessionTokenHash !== tokenHash) continue;
    removeHumanConnection(socket);
    socket.close(realtimeClose.sessionChanged, 'Session changed');
  }
}

function updateConnectedPilotName(pilotId: string, profile: PlayerProfile): void {
  for (const [playerId, player] of players) {
    if (player.pilotId !== pilotId || player.isBot) continue;
    player.profile = profile;
    player.displayName = profile.pilotName;
    broadcastToCity(player.cityId, {
      type: 'playerState', playerId, health: player.health, lifeState: player.lifeState,
      position: player.position, rotation: player.rotation, aircraftType: player.aircraftType,
      equippedCosmetics: player.profile.cosmetics.equipped, cityId: player.cityId,
      displayName: player.publicAlias ?? player.displayName, boostActive: player.boostActive, maxHealth: maxHealthForAircraft(player.aircraftType, player),
    });
    broadcastLeaderboard(player.cityId);
  }
}

function reserveSpawnSlot(cityId: CityId): number {
  const slots = usedSpawnSlots.get(cityId) ?? new Set<number>();
  usedSpawnSlots.set(cityId, slots);
  for (let slot = 0; slot < 10; slot += 1) {
    if (!slots.has(slot)) {
      slots.add(slot);
      return slot;
    }
  }
  return 0;
}

function pausePlayerJourney(playerId: string, now = Date.now()): boolean {
  const player = players.get(playerId);
  const attemptId = playerJourneyAttempts.get(playerId);
  if (!player || !attemptId || !player.sessionTokenHash) return false;
  const survival=journeyStore.activeSnapshot(player.pilotId,attemptId);if(survival?.missionId===journeyDallasMostWantedSurvival01.id)checkpointSurvival(playerId,survival,now);
  checkpointJourneyCapture(playerId,attemptId,now);
  const attempt = journeyStore.pause(player.pilotId, attemptId, now);
  if (!attempt || !['READY', 'APPROACH', 'RACING'].includes(attempt.status) || attempt.pausedAt === null) return false;
  player.stuntEvidence?.interruptTurn();
  pausedJourneyPlayers.set(playerId, { attemptId, accountId: player.accountId, sessionTokenHash: player.sessionTokenHash });
  pausedJourneyAttempts.add(attemptId);
  sendToPlayer(playerId, { type: 'journeyPauseState', attemptId, paused: true, pausedAt: attempt.pausedAt, serverNow: Date.now() });
  return true;
}

function pausePlayerTraining(playerId: string, now = Date.now()): boolean {
  const player = players.get(playerId);
  if (!player?.tutorialMode || !player.sessionTokenHash || player.trainingEnded) return false;
  pausedTrainingPlayers.set(playerId, { pausedAt: pausedTrainingPlayers.get(playerId)?.pausedAt ?? now, sessionTokenHash: player.sessionTokenHash });
  return true;
}

function expirePausedTraining(now = Date.now()): void {
  for (const [playerId, paused] of pausedTrainingPlayers) {
    if (now - paused.pausedAt < JOURNEY_PAUSE_LIMIT_MS) continue;
    pausedTrainingPlayers.delete(playerId);
    for (const [socket, connectedId] of playerSockets) {
      if (connectedId !== playerId) continue;
      const key = players.get(playerId)?.sessionTokenHash;
      if (key) admission.disconnect(key, socket);
      playerSockets.delete(socket);
      socket.close(realtimeClose.trainingExpired, 'Training pause expired');
    }
    cleanupHumanPlayer(playerId);
  }
}

function shiftJourneyRuntime(playerId: string, attemptId: string, pausedMs: number): void {
  const shift = (value: number): number => value > 0 ? value + pausedMs : value;
  const competition = captureCompetitions.get(attemptId);
  if (competition) {
    competition.updatedAt = shift(competition.updatedAt);
    for (const enemy of competition.opponents) {
      if (enemy.health <= 0 && enemy.respawnUpdatedAt !== undefined) enemy.respawnUpdatedAt = shift(enemy.respawnUpdatedAt);
    }
  }
  const player = players.get(playerId);
  if (player) {
    player.lastStateAt = shift(player.lastStateAt);
    player.lastAcceptedTransformAt = shift(player.lastAcceptedTransformAt);
    player.spawnProtectedUntil = shift(player.spawnProtectedUntil);
    player.lastFireAt = shift(player.lastFireAt);
    if (player.nextPlayerFireAt !== undefined) {
      player.nextPlayerFireAt = Math.max(shift(player.nextPlayerFireAt), pilotFireDeadlines.get(player.pilotId) ?? 0);
      pilotFireDeadlines.set(player.pilotId, player.nextPlayerFireAt);
    }
    if (player.assistedAim) {
      player.assistedAim.updatedAt = shift(player.assistedAim.updatedAt);
    }
    for (const sample of player.aimSamples ?? []) sample.at = shift(sample.at);
    if (player.missionLastFlightAt !== undefined) player.missionLastFlightAt = shift(player.missionLastFlightAt);
  }
  for (const [botId, botPlayer] of players) {
    const bot = botPlayer.bot;
    if (bot?.journeyAttemptId !== attemptId) continue;
    botPlayer.lastStateAt = shift(botPlayer.lastStateAt);
    botPlayer.spawnProtectedUntil = shift(botPlayer.spawnProtectedUntil);
    bot.nextDecisionAt = shift(bot.nextDecisionAt);
    bot.nextFireAt = shift(bot.nextFireAt);
    if (bot.journeyFirstFireAt !== undefined) bot.journeyFirstFireAt = shift(bot.journeyFirstFireAt);
    bot.respawnAt = shift(bot.respawnAt);
    bot.combatPhaseUntil = shift(bot.combatPhaseUntil);
    bot.combatWaypointRefreshAt = shift(bot.combatWaypointRefreshAt);
    bot.attackFireAfter = shift(bot.attackFireAfter);
    if(bot.opponent) {bot.opponent.detectedAt=shift(bot.opponent.detectedAt);bot.opponent.dodgeAt=shift(bot.opponent.dodgeAt);bot.opponent.dodgeUntil=shift(bot.opponent.dodgeUntil);if(bot.opponent.threatAt!==undefined)bot.opponent.threatAt=shift(bot.opponent.threatAt);}
    shiftOpponentTactics(bot.opponent, pausedMs);
    if (bot.ambush) {
      bot.ambush.activatedAt = shift(bot.ambush.activatedAt);
      if (bot.ambush.warningAt !== undefined) bot.ambush.warningAt = shift(bot.ambush.warningAt);
    }
    bot.blindZoneEscapeUntil = shift(bot.blindZoneEscapeUntil);
    if (bot.journeyReturnGraceUntil !== undefined) bot.journeyReturnGraceUntil = shift(bot.journeyReturnGraceUntil);
    if (bot.finalShowdownBurst) bot.finalShowdownBurst.nextShotAt = shift(bot.finalShowdownBurst.nextShotAt);
    if (bot.escortReturnUntil !== undefined) bot.escortReturnUntil = shift(bot.escortReturnUntil);
    if (bot.defenseReleaseAt !== undefined) bot.defenseReleaseAt = shift(bot.defenseReleaseAt);
    for (const motions of [crossfireHunterMotion, breakoutHunterMotion]) {
      const motion = motions.get(botId);
      if (motion) motion.at = shift(motion.at);
    }
  }
  const transport = transportEncounters.get(attemptId);
  if (transport) for (const key of ['startedAt', 'lastTickAt', 'lastBroadcastAt', 'nextBurstAt', 'warningUntil', 'nextShotAt'] as const)
    transport[key] = shift(transport[key]);
  if (transport?.crossfire) {
    transport.crossfire.nextBurstAt = shift(transport.crossfire.nextBurstAt);
    transport.crossfire.nextShotAt = shift(transport.crossfire.nextShotAt);
    for (const cycle of transport.crossfire.independent ?? []) { cycle.nextBurstAt=shift(cycle.nextBurstAt); cycle.nextShotAt=shift(cycle.nextShotAt); }
    for (const gun of transport.crossfire.guns) if (gun.warningUntil) gun.warningUntil = shift(gun.warningUntil);
  }
  const escortFire = rearGuardFire.get(attemptId);
  if (escortFire) {
    if (escortFire.tookOffAt !== null) escortFire.tookOffAt = shift(escortFire.tookOffAt);
    escortFire.nextBurstAt = shift(escortFire.nextBurstAt);
    escortFire.nextShotAt = shift(escortFire.nextShotAt);
    if (escortFire.lastBurstAt !== null) escortFire.lastBurstAt = shift(escortFire.lastBurstAt);
    if (escortFire.waveCombatAt !== null) escortFire.waveCombatAt = shift(escortFire.waveCombatAt);
    escortFire.eligibleAfter = escortFire.eligibleAfter.map(at => shift(at));
  }
  const wave = reinforcementWaves.get(attemptId);
  if (wave && !wave.spawned) wave.arriveAt = shift(wave.arriveAt);
  const monster=monsterEncounters.get(attemptId);
  if(monster){monster.startedAt=shift(monster.startedAt);monster.lastTickAt=shift(monster.lastTickAt);monster.lastBroadcastAt=shift(monster.lastBroadcastAt);monster.contactAt=shift(monster.contactAt);monster.lastDamageAt=shift(monster.lastDamageAt);}

}

function resumePlayerJourney(playerId: string, now = Date.now()): boolean {
  expirePausedJourneys(now);
  const paused = pausedJourneyPlayers.get(playerId);
  const player = players.get(playerId);
  if (!paused || !player) return false;
  const trialGrace = player.aircraftType === 'fighter' && trialExpired(player.profile, now);
  if (trialGrace && !trialMissionGrace(journeyStore.get(player.pilotId, paused.attemptId),
    playerJourneyAttempts.get(playerId), player.profile.fighterTrial.expiresAt, now)) return false;
  const resumed = journeyStore.resume(player.pilotId, paused.attemptId, now, trialGrace);
  if (!resumed) return false;
  shiftJourneyRuntime(playerId, paused.attemptId, resumed.pausedMs);
  pausedJourneyPlayers.delete(playerId);
  pausedJourneyAttempts.delete(paused.attemptId);
  sendJourneyState(playerId, resumed.attempt);
  sendToPlayer(playerId, { type: 'journeyPauseState', attemptId: paused.attemptId, paused: false });
  return true;
}

function expirePausedJourneys(now = Date.now()): void {
  for (const attempt of journeyStore.expirePaused(now)) {
    const paused = [...pausedJourneyPlayers].find(([, state]) => state.attemptId === attempt.attemptId);
    if (!paused) continue; // Persisted attempt from a prior server process.
    const [playerId] = paused;
    pausedJourneyPlayers.delete(playerId);
    pausedJourneyAttempts.delete(attempt.attemptId);
    sendJourneyState(playerId, attempt);
    removeJourneyHunter(attempt);
    for (const [socket, connectedId] of playerSockets) {
      if (connectedId !== playerId) continue;
      const key = players.get(playerId)?.sessionTokenHash;
      if (key) admission.disconnect(key, socket);
      playerSockets.delete(socket);
      socket.close(realtimeClose.missionExpired, 'Mission pause expired');
    }
    cleanupHumanPlayer(playerId);
  }
}

function cleanupHumanPlayer(playerId: string, socket?: WebSocket): void {
  const player = players.get(playerId);
  if (!player) return;
  const wasPublic = isPublicCityActor(playerId, player);
  if (player.skyDuelMode) abandonSkyDuelRematches(playerId);
  if (isHumanPilot(player) && (player.distanceXpMeters ?? 0) > 0) {
    const now = Date.now();
    if (progressionEnabled(player)) {
      for (const result of profileStore.recordAcceptedFlightDistance(player.pilotId, player.distanceXpMeters!, now))
        reportPilotXp(playerId, 'DISTANCE', result, now);
    } else profileStore.recordAcceptedPracticeDistance(player.pilotId, player.distanceXpMeters!);
    player.distanceXpMeters = 0;
  }
  const continuationId = playerJourneyAttempts.get(playerId);
  if (continuationId && journeyContinuations.has(continuationId)) {
    const failed = journeyStore.get(player.pilotId, continuationId);
    if (failed) removeJourneyHunter(failed);
  }
  const paused = pausedJourneyPlayers.get(playerId);
  if (paused) pausedJourneyAttempts.delete(paused.attemptId);
  pausedJourneyPlayers.delete(playerId);
  pausedTrainingPlayers.delete(playerId);
  const analyticsContext = analyticsContexts.get(playerId);
  const flight = flightAnalytics.get(playerId);
  if (analyticsContext && flight) {
    const endedAt = Date.now();
    analyticsStore.recordEvent({ ...analyticsContext, cityId: player.cityId, aircraftType: player.aircraftType }, 'flight_ended', {
      amount: analyticsStore.flightCreditsEarned(player.pilotId, flight.startedAt, endedAt),
      metadata: { durationSeconds: Math.round((endedAt - flight.startedAt) / 1_000), airborneSeconds: Math.round(flight.airborneMs / 1_000),
        distanceMeters: Math.round(flight.distanceMeters), score: Math.max(0, player.score - flight.startingScore),
        kills: flight.kills, landings: flight.landings, missions: flight.missions },
    }, endedAt);
  }
  flightAnalytics.delete(playerId);
  if (analyticsContext) analyticsStore.endSession({ ...analyticsContext, cityId: player.cityId, aircraftType: player.aircraftType });
  analyticsContexts.delete(playerId);
  playerClientIps.delete(playerId);
  playerTrialNetworkIds.delete(playerId);
  firehawkPromotionShownConnections.delete(playerId);
  firehawkPromotionRequestCounts.delete(playerId);
  lastSentCredits.delete(playerId);
  lastClientCrashAnalytics.delete(playerId);
  transformRejectLogAt.delete(playerId);
  failPlayerJourney(playerId, 'INTERRUPTED');
  playerJourneyAttempts.delete(playerId);if(players.get(playerId))players.get(playerId)!.journeySurvivalAttemptId=undefined;
  missionFocusedPlayers.delete(playerId);
  monsterFocusedPlayers.delete(playerId);
  missionFocusHunterTargets.delete(playerId);
  missionFocusCrossfireTargets.delete(playerId);
  journeyFormationStates.delete(playerId);
  playerJourneyLoveTakeoff.delete(playerId);
  playerJourneyAddisonTakeoff.delete(playerId);
  playerJourneyExecutiveTakeoff.delete(playerId);
  playerJourneyDfwTakeoff.delete(playerId);
  playerJourneyRunwayPrep.delete(playerId);
  missionSignal(playerId, { type: 'disconnect', at: Date.now() });
  removeTrainingTarget(playerId);
  removePlayerProjectiles(playerId);
  clearPlayerRuntimeState(playerId);
  players.delete(playerId);portalFlights.delete(playerId);
  if (cityKings.get(player.cityId) === playerId) updateKing(player.cityId);
  if (!player.soloExploreMode && !player.portalTransit && player.spawnSlot !== undefined) usedSpawnSlots.get(player.cityId)?.delete(player.spawnSlot);
  reconcileMostWanted(player.cityId, Date.now());
  if (wasPublic) broadcastToCity(player.cityId, { type: 'remove', playerId }, socket);
  broadcastLeaderboard(player.cityId);
  if (stabilityDiagnosticsEnabled) console.log(`[server] player disconnected (${playerSockets.size} humans online)`);
}

const temporaryFlightClosures = new Set([
  'Backgrounded', 'Offline', 'Page cached', 'Page hidden', 'Change city',
  'Journey retry', 'Air Assault replay', 'Realtime handshake timed out', 'Flight preparation interrupted',
]);

function removeHumanConnection(socket: WebSocket, closeCode?: number, reason?: string): void {
  const playerId = playerSockets.get(socket);
  if (!playerId) return; // Replacement and the subsequent close are idempotent.
  const player = players.get(playerId);
  if (player?.sessionTokenHash) {
    // A peer sending an empty close frame (1005) has closed cleanly.
    // Keep ambiguous closes recoverable during a live competitive match.
    const competitive = player.airAssaultId || player.skyDuelMatchId;
    const interrupted = closeCode === 1000 ? temporaryFlightClosures.has(reason ?? '') :
      closeCode === 1005 ? Boolean(competitive) : closeCode !== undefined && closeCode < 4000;
    const grace = player.airAssaultId ? airAssaultRules.reconnectMs : player.skyDuelMatchId ? duelReconnectMs : 15_000;
    admission.disconnect(player.sessionTokenHash, socket, interrupted ? grace : 0);
  }
  playerSockets.delete(socket);
  awaitingPong.delete(socket);
  if (!player) return;
  const portal=portalFlights.get(playerId);if(portal){portal.health=player.health;portal.pose=portalPose(player);portalStore.save(portal);}
  if(player.airAssaultId){const encounter=airAssaultEncounters.get(playerId);if(encounter){encounter.disconnectedAt=Date.now();return;}}
  if (player.skyDuelMode) {
    skyDuelQueue.delete(playerId);
    skyDuelFairWaitNotified.delete(playerId);
    const session = player.skyDuelMatchId && skyDuelSessions.get(player.skyDuelMatchId);
    if (session) {
      markSkyDuelDisconnected(playerId, Date.now());
      return;
    }
  }
  if (journeyContinuations.has(playerJourneyAttempts.get(playerId) ?? '')) return;
  const disconnectedAttemptId=playerJourneyAttempts.get(playerId);
  const disconnectedBonus=disconnectedAttemptId&&journeyStore.get(player.pilotId,disconnectedAttemptId)?.missionId===journeyDallasCoinHunt01.id;
  if (disconnectedBonus && disconnectedAttemptId && player.boostReserve) {
    journeyStore.saveCoinHuntBoost(player.pilotId, disconnectedAttemptId, player.boostReserve);
  }
  if ((!disconnectedBonus && pausePlayerJourney(playerId)) || pausePlayerTraining(playerId)) {
    broadcastToCity(player.cityId, { type: 'remove', playerId }, socket);
    if (stabilityDiagnosticsEnabled) console.log(`[server] flight paused`);
    return;
  }
  cleanupHumanPlayer(playerId, socket);
}

server.on('connection', (socket, request) => {
  if (capacity) capacity.joins++;
  // ws emits an error after rejecting malformed frames. Let it send its
  // protocol close code and use the same cleanup path as a normal close.
  socket.on('error', () => {
    monitor.counts.wsErrors++;
    if (socket.readyState === WebSocket.OPEN) socket.terminate();
  });
  const ip = trustedClientIp(request);
  connectionsByIp.set(ip, (connectionsByIp.get(ip) ?? 0) + 1);
  socket.once('close', () => {
    const remaining = (connectionsByIp.get(ip) ?? 1) - 1;
    if (remaining > 0) connectionsByIp.set(ip, remaining);
    else connectionsByIp.delete(ip);
  });
  if (!protocolMatchesRequest(request)) {
    const tab = flightTabId(new URL(request.url ?? '/', 'http://localhost').searchParams.get('flightTab'));
    const session = tab && sessionIdentity(request);
    if (session) admission.cancel(session.session.tokenHash, tab);
    sendSocketMessage(socket, { type: 'protocolMismatch', expectedProtocolVersion: PROTOCOL_VERSION });
    socket.close(realtimeClose.version, 'Protocol mismatch');
    return;
  }
  const identity = sessionIdentity(request);
  if (!identity) {
    monitor.counts.authenticationFailures++;
    sendSocketMessage(socket, { type: 'sessionRequired' });
    socket.close(realtimeClose.authExpired, 'Secure session required');
    return;
  }
  // The entire handshake is synchronous. Check before any game state changes,
  // including portal cleanup, and take over the seat only after validation.
  const key = identity.session.tokenHash;
  if (!admission.available(key)) return rejectFullSocket(socket);
  const connectionParams = new URL(request.url ?? '/', 'http://localhost').searchParams;
  const flightTab = flightTabId(connectionParams.get('flightTab'));
  try {
    acceptGameplay(socket, request, identity, connectionParams, flightTab);
  } finally {
    if (!playerSockets.has(socket)) {
      admission.disconnect(key, socket);
      admission.cancel(key, flightTab);
    }
  }
});

function acceptGameplay(socket: WebSocket, request: IncomingMessage, identity: NonNullable<ReturnType<typeof sessionIdentity>>,
  connectionParams: URLSearchParams, flightTab?: string): void {
  let playerId: string = randomUUID();
  let cityId = cityFromRequest(request);
  const chaosQaEnabled = chaosQaFromRequest(request);
  const entryProfile = profileStore.getOrCreate(identity.pilotId, identity.pilotName);
  const requestedMode = connectionParams.get('launchMode');
  if ((requestedMode && !['missions', 'training', 'free-fly', 'solo-free-fly', 'sky-duel', 'air-assault'].includes(requestedMode)) ||
      (requestedMode === 'sky-duel' && cityId !== 'dallas')) {
    socket.close(realtimeClose.unsupportedMode, 'Unsupported mode'); return;
  }
  if (connectionParams.get('resume') === '1') {
    if (connectionParams.has('pilotId') && connectionParams.get('pilotId') !== identity.pilotId) {
      socket.close(realtimeClose.sessionChanged, 'Session changed'); return;
    }
    // A delayed retry must never evict a newer tab. This nonce is only a
    // tie-breaker within an already authenticated session.
    for (const id of playerSockets.values()) {
      const active = players.get(id);
      if (active?.sessionTokenHash === identity.session.tokenHash && active.flightTab && active.flightTab !== flightTab) {
        socket.close(realtimeClose.replaced, 'Newer connection active'); return;
      }
    }
  }
  const requestedTime = connectionParams.get('time');
  const timePreset = requestedTime === 'dusk' || requestedTime === 'evening' ? requestedTime : 'day';
  const requestedJourneyAttemptId = connectionParams.get('journeyAttempt');
  if (!requestedJourneyAttemptId && (requestedMode === 'missions' || connectionParams.has('journeyAttempt'))) {
    socket.close(realtimeClose.journeyUnavailable, 'Missing mission attempt'); return;
  }
  if (requestedJourneyAttemptId && requestedMode && requestedMode !== 'missions') {
    socket.close(realtimeClose.unsupportedMode, 'Choose one flight mode'); return;
  }
  expirePausedTraining(Date.now());
  if (connectionParams.get('resume') === '1' && connectionParams.get('training') === '1') {
    if (entryProfile.tutorial.status !== 'started') { socket.close(realtimeClose.trainingEnded, 'Training ended'); return; }
    const available = [...players.values()].some(player =>
      player.tutorialMode && player.cityId === cityId && shouldReplaceRealtimeConnection(player, identity.session));
    if (!available) { socket.close(realtimeClose.trainingExpired, 'Training pause expired'); return; }
  }
  if(requestedMode==='air-assault'&&cityId!=='dallas'){socket.close(realtimeClose.unsupportedMode, 'Air Assault is unavailable in this city');return;}
  const soloExploreMode = requestedMode === 'solo-free-fly';
  const portalMode = portalModeAllowed(requestedMode ?? '');
  const freshFreeFly = connectionParams.get('newFreeFly') === '1' && portalMode;
  const recoveredPortal = portalMode && !freshFreeFly ? portalStore.get(identity.pilotId, identity.session.tokenHash) : undefined;
  let portalRestore = recoveredPortal?.mode === requestedMode ? recoveredPortal : undefined;
  if (portalRestore) cityId = ['COMMITTED','ARRIVED'].includes(portalRestore.phase) ? portalRestore.to : portalRestore.from;
  if (soloExploreMode && cityId !== 'dallas' && !portalRestore) {
    socket.close(realtimeClose.unsupportedMode, `Solo Free Fly is available in ${cityDisplayNames.dallas} without a mission`); return;
  }
  if(freshFreeFly){
    const active=[...portalFlights].some(([id,f])=>f.pilotId===identity.pilotId&&players.get(id)?.portalTransit&&hasOpenPlayerSocket(id));
    if(active){socket.close(1013,'Previous portal flight is still closing');return;}
    portalStore.clear(identity.pilotId,identity.session.tokenHash);
    for(const [id,f] of portalFlights)if(f.pilotId===identity.pilotId&&f.session===identity.session.tokenHash)portalFlights.delete(id);
  }
  const airAssaultMode=cityId==='dallas'&&connectionParams.get('launchMode')==='air-assault';
  const reconnectingAssaultPlayerId = airAssaultMode ? [...airAssaultEncounters].find(([ownerId, encounter]) => {
    const owner = players.get(ownerId);
    return owner?.pilotId === identity.pilotId && owner.sessionTokenHash === identity.session.tokenHash &&
      encounter.canReconnect(Date.now());
  })?.[0] : undefined;
  if (airAssaultMode && !reconnectingAssaultPlayerId && connectionParams.get('resume') === '1') {
    socket.close(realtimeClose.encounterUnavailable, 'Air Assault unavailable');
    return;
  }
  if(reconnectingAssaultPlayerId)playerId=reconnectingAssaultPlayerId;
  const skyDuelMode = cityId === 'dallas' && connectionParams.get('launchMode') === 'sky-duel';
  if (requestedJourneyAttemptId && cityId === 'dallas' && !entryProfile.tutorial.dallasUnlocked) {
    sendSocketMessage(socket, { type: 'journeyUnavailable', reason: `Complete ${cityDisplayNames.milwaukee} training to unlock ${cityDisplayNames.dallas}.` });
    socket.close(realtimeClose.trainingRequired, 'Training required');
    return;
  }
  // Validate before replacing a socket. A second device must not interrupt or
  // simulate the same live attempt. Paused flights can transfer within an account.
  let journeyAircraft: AircraftType | undefined;
  let grace = false;
  if (requestedJourneyAttemptId) {
    const now = Date.now();
    expirePausedJourneys(now);
    journeyStore.settleExpiredCoinHunts(now);
    const pilot = profileStore.consumeExpiredFighterTrial(identity.pilotId, now)!;
    const candidate = journeyStore.get(pilot.pilotId, requestedJourneyAttemptId);
    if (candidate?.failureReason === 'PAUSE_EXPIRED' && connectionParams.get('resume') === '1') {
      socket.close(realtimeClose.missionExpired, 'Mission pause expired'); return;
    }
    const ownerId = [...playerJourneyAttempts].find(([, id]) => id === requestedJourneyAttemptId)?.[0];
    const owner = ownerId && players.get(ownerId);
    if (candidate && ownerId && owner && owner.sessionTokenHash !== identity.session.tokenHash) {
      if (!pausedJourneyPlayers.has(ownerId) || !owner.accountId || owner.accountId !== identity.session.accountId) {
        sendSocketMessage(socket, { type: 'journeyUnavailable', reason: 'This mission is active on another device.' });
        socket.close(realtimeClose.journeyUnavailable, 'Mission active elsewhere'); return;
      }
      if (connectionParams.get('resume') === '1' && hasOpenPlayerSocket(ownerId)) {
        socket.close(realtimeClose.pausedElsewhere, 'Paused mission opened elsewhere'); return;
      }
    }
    // A later Hangar selection must not rewrite the launch aircraft or extend a trial.
    journeyAircraft = pilot.unlockedAircraft.find(type => type === candidate?.aircraftType);
    const bound = owner || candidate?.coinHunt || candidate?.captureFlight || candidate?.mostWanted;
    grace = trialExpired(pilot, now) && trialMissionGrace(candidate, bound ? requestedJourneyAttemptId : undefined, pilot.fighterTrial.expiresAt, now);
    if (cityId !== journeyDallas01.cityId || !candidate || (!journeyAircraft && !grace) ||
        !journeyStore.canAccessMission(pilot.pilotId, candidate.bonusSlotId ?? candidate.missionId)) {
      sendSocketMessage(socket, { type: 'journeyUnavailable', reason: 'Mission attempt is no longer available. Return to Journey and retry.' });
      socket.close(realtimeClose.journeyUnavailable, 'Journey attempt unavailable'); return;
    }
  }
  let connectionKind = 'NEW';
  const reconnectingDuelPlayerId = skyDuelMode ? [...players.entries()].find(([, candidate]) => {
    if (!candidate.skyDuelMatchId || candidate.pilotId !== identity.pilotId ||
      candidate.sessionTokenHash !== identity.session.tokenHash) return false;
    const session = skyDuelSessions.get(candidate.skyDuelMatchId);
    return session && !expireSkyDuel(session, Date.now());
  })?.[0] : undefined;
  const result = skyDuelMode && !reconnectingDuelPlayerId ? pendingSkyDuelResults.get(identity.pilotId) : undefined;
  const pendingResult = result?.sessionTokenHash === identity.session.tokenHash && result.expiresAt > Date.now() ? result : undefined;
  const skyDuelRecovery = reconnectingDuelPlayerId ? 'match' : pendingResult ? 'result' :
    skyDuelMode && connectionParams.get('resume') === '1' ? 'unavailable' : undefined;
  if (reconnectingDuelPlayerId) playerId = reconnectingDuelPlayerId;
  const reservedAt = admission.reservationStart(identity.session.tokenHash, flightTab);
  if (!admission.connect(identity.session.tokenHash, socket, flightTab)) {
    return rejectFullSocket(socket);
  }
  // A persistent profile may be active on multiple authenticated devices.
  // Replace only another socket from this exact first-party session; a Web
  // session and an iPhone session can safely share the same pilot/profile.
  for (const [otherSocket, otherId] of playerSockets) {
    const existingPlayer = players.get(otherId);
    if (!existingPlayer || !shouldReplaceRealtimeConnection(existingPlayer, identity.session)) continue;
    connectionKind = 'REPLACED';
    removeHumanConnection(otherSocket);
    // Disconnection flushes the last accepted pose and health to the checkpoint.
    if (portalRestore) portalRestore = portalStore.get(identity.pilotId, identity.session.tokenHash);
    otherSocket.close(realtimeClose.replaced, 'Session opened in another tab');
  }
  if (!requestedJourneyAttemptId) profileStore.consumeExpiredFighterTrial(identity.pilotId);
  let profile = profileStore.objectivesForCity(identity.pilotId, cityId)!;
  const tutorialMode = Boolean(!portalModeAllowed(connectionParams.get('launchMode')??'') && !skyDuelMode && !airAssaultMode && !soloExploreMode && cityCapabilities(cityId)?.tutorialEnabled && profile.tutorial.status === 'started');
  const competitiveFlight = usesCompetitiveAircraft({
    skyDuelMode, soloExploreMode, airAssaultMode, tutorialMode, journeyMode: Boolean(requestedJourneyAttemptId),
  });
  let restoringPausedTraining = false;
  if (tutorialMode) {
    const pausedPlayerId = [...pausedTrainingPlayers].find(([id, paused]) =>
      players.get(id)?.pilotId === profile.pilotId && players.get(id)?.cityId === cityId &&
      paused.sessionTokenHash === identity.session.tokenHash)?.[0];
    if (pausedPlayerId) {
      // Recover sessions stranded by an earlier fresh start that cleared the slide row.
      if(profileStore.trainingSlideIndex(profile.pilotId)===undefined)profileStore.startTrainingSlides(profile.pilotId);
      playerId = pausedPlayerId;
      restoringPausedTraining = true;
      const restored = players.get(playerId)!;
      restored.sessionTokenHash = identity.session.tokenHash;
      restored.profile = profile;
    }
  }

  const priorWeeklyRewardId = profile.weeklyReward?.weekId;
  const weeklyReward = !soloExploreMode && !airAssaultMode && !tutorialMode && cityCapabilities(cityId)?.progressionEnabled ? profileStore.finalizePreviousWeeklyReward(identity.pilotId) : undefined;
  const weeklyRewardNew = Boolean(weeklyReward && weeklyReward.weekId !== priorWeeklyRewardId);
  if (weeklyReward) profile = profileStore.getOrCreate(identity.pilotId, identity.pilotName);
  if (connectionKind === 'NEW' && !profile.legacyImportPending) connectionKind = 'RECONNECT';
  const restoredFlight = reconnectingDuelPlayerId ?? reconnectingAssaultPlayerId;
  let activeAircraftType: AircraftType = tutorialMode ? 'trainer' : restoredFlight
    ? players.get(restoredFlight)!.aircraftType : launchAircraft(profile, !competitiveFlight);
  let journeyAttempt: JourneyAttempt | undefined;
  let restoringPausedJourney = false;
  if (requestedJourneyAttemptId) {
    // Replacement can checkpoint the previous socket's final state above.
    let candidate = journeyStore.get(profile.pilotId, requestedJourneyAttemptId)!;
    const pausedPlayerId = [...pausedJourneyPlayers].find(([id, paused]) =>
      paused.attemptId === requestedJourneyAttemptId &&
      (paused.accountId && paused.accountId === identity.session.accountId ||
        paused.sessionTokenHash === identity.session.tokenHash) &&
      players.get(id)?.pilotId === profile.pilotId)?.[0];
    activeAircraftType = journeyAircraft ?? 'fighter';
    // A server restart loses the in-memory aircraft pose. Fail honestly through
    // the normal result dialog rather than leave a paused attempt inaccessible.
    const checkpointedSurvival=candidate.missionId===journeyDallasMostWantedSurvival01.id&&(candidate.mostWanted!==undefined||candidate.status==='APPROACH');
    if(checkpointedSurvival&&!pausedPlayerId&&candidate.status==='RACING'&&candidate.pausedAt===null&&candidate.mostWanted)
      candidate=journeyStore.pause(profile.pilotId,requestedJourneyAttemptId,candidate.mostWanted.updatedAt)??candidate;
    if(checkpointedSurvival&&!pausedPlayerId&&candidate.pausedAt!==null){
      candidate=journeyStore.resume(profile.pilotId,requestedJourneyAttemptId,Date.now(),grace)?.attempt??journeyStore.get(profile.pilotId,requestedJourneyAttemptId)!;
    }
    const checkpointedCapture=journeyCompetitiveCaptureMission(candidate.missionId)&&(candidate.captureFlight!==undefined||candidate.status==='APPROACH');
    if((checkpointedCapture||candidate.missionId===journeyDallasCoinHunt01.id)&&candidate.pausedAt!==null&&!pausedPlayerId)candidate=journeyStore.resume(profile.pilotId,requestedJourneyAttemptId,Date.now(),grace)?.attempt??candidate;
    const unrestorable = !checkpointedSurvival && !checkpointedCapture && candidate.missionId!==journeyDallasCoinHunt01.id && candidate.pausedAt !== null && !pausedPlayerId
      ? journeyStore.fail(profile.pilotId, requestedJourneyAttemptId, 'INTERRUPTED') : undefined;
    if (pausedPlayerId) {
      for (const [otherSocket, otherId] of playerSockets) if (otherId === pausedPlayerId) {
        removeHumanConnection(otherSocket);
        otherSocket.close(realtimeClose.pausedElsewhere, 'Paused mission opened elsewhere');
      }
      playerId = pausedPlayerId;
      restoringPausedJourney = true;
    }
    journeyAttempt = unrestorable ?? (restoringPausedJourney ? candidate : candidate.status === 'READY'
      ? journeyStore.approach(profile.pilotId, requestedJourneyAttemptId)
      : checkpointedSurvival||checkpointedCapture||candidate.missionId===journeyDallasCoinHunt01.id ? candidate : candidate.status === 'APPROACH' || candidate.status === 'RACING'
        ? journeyStore.fail(profile.pilotId, requestedJourneyAttemptId, 'INTERRUPTED')
        : candidate);
    if (!journeyAttempt) { socket.close(realtimeClose.journeyUnavailable, 'Journey attempt unavailable'); return; }
  }
  const spawnSlot = airAssaultMode || soloExploreMode ? 0 : reconnectingDuelPlayerId || restoringPausedJourney || restoringPausedTraining ? players.get(playerId)?.spawnSlot ?? 0 : reserveSpawnSlot(cityId);
  const spawnPosition = { x: 0, y: 1.2, z: 45 + spawnSlot * 15 };
  const spawnAirportId = journeyAttempt?.missionId === journeyDallasCapture01.id ? journeyDallasCapture01.startAirportId : (journeyAttempt && journeyCompetitiveCaptureMission(journeyAttempt.missionId)) ? journeyDallasCaptureThree01.startAirportId : journeyAttempt?.missionId === journeyDallasTwinHunters01.id ? journeyDallasTwinHunters01.startAirportId : journeyAttempt?.missionId === journeyDallasTerritoryDefense01.id ? journeyDallasTerritoryDefense01.startAirportId : journeyAttempt?.missionId === journeyDallasAirportHop01.id ? (journeyAttempt.airportHopStage >= 2 ? 'love' : 'dfw') : soloExploreMode ? 'dfw' : journeyAttempt?.missionId === journeyDallas24.id ? journeyDallas24.startAirportId
    : journeyAttempt?.missionId === journeyDallas19.id ? journeyDallas19.startAirportId
    : journeyAttempt?.missionId === journeyDallas23.id ? journeyDallas23.startAirportId
    : journeyAttempt?.missionId === journeyDallas22.id ? journeyDallas22.startAirportId
    : journeyAttempt?.missionId === journeyDallas21.id ? journeyDallas21.startAirportId
    : journeyAttempt?.missionId === journeyDallas25.id ? journeyDallas25.startAirportId
    : journeyAttempt?.missionId === journeyDallas20.id ? journeyDallas20.startAirportId
    : journeyAttempt?.missionId === journeyDallas18.id ? journeyDallas18.startAirportId
    : journeyAttempt?.missionId === journeyDallas16.id ? journeyDallas16.startAirportId
    : journeyAttempt?.missionId === journeyDallas17.id ? journeyDallas17.startAirportId
    : journeyAttempt?.missionId === journeyDallas09.id ? journeyDallas09.startAirportId
    : journeyAttempt?.missionId === journeyDallas14.id ? journeyDallas14.startAirportId
    : journeyAttempt?.missionId === journeyDallas13.id ? journeyDallas13.startAirportId
    : journeyAttempt?.missionId === journeyDallas12.id ? journeyDallas12.startAirportId
    : journeyAttempt?.missionId === journeyDallas11.id ? journeyDallas11.startAirportId
    : journeyAttempt?.missionId === journeyDallas10.id ? journeyDallas10.startAirportId
    : journeyAttempt?.missionId === journeyDallas08.id ? journeyDallas08.startAirportId
    : journeyAttempt?.missionId === journeyDallas07.id ? journeyDallas07.startAirportId
    : (journeyAttempt?.missionId===journeyDallas19.id||journeyAttempt?.missionId===journeyDallas25.id||journeyAttempt?.missionId===journeyDallas20.id||journeyAttempt?.missionId===journeyDallas21.id||journeyAttempt?.missionId===journeyDallas22.id||journeyAttempt?.missionId===journeyDallas23.id) ? journeyDallas19.startAirportId
    : undefined;
  // All six Golden Gates races start from their server-authorized airborne definitions.
  const resumingBonus=journeyAttempt?.missionId===journeyDallasCoinHunt01.id&&journeyAttempt.status==='RACING'&&Boolean(journeyAttempt.coinHunt);
  const survivalResume=journeyAttempt?.missionId===journeyDallasMostWantedSurvival01.id&&journeyAttempt.status==='RACING'?journeyAttempt.mostWanted?.pilot:undefined;
  const captureResume=(journeyAttempt && journeyCompetitiveCaptureMission(journeyAttempt.missionId))&&journeyAttempt.status==='RACING'?journeyAttempt.captureFlight:undefined;
  const airborneSpawn = (survivalResume?{position:{...survivalResume.position},heading:survivalResume.rotation.y,speed:Math.hypot(survivalResume.velocity.x,survivalResume.velocity.y,survivalResume.velocity.z)}:undefined) ?? (captureResume?{position:{...captureResume.position},heading:captureResume.rotation.y,speed:Math.hypot(captureResume.velocity.x,captureResume.velocity.y,captureResume.velocity.z)}:undefined) ?? (resumingBonus ? coinHuntRecoveryPose(journeyAttempt!) : undefined) ?? authorizedJourneyAirborneSpawn(journeyAttempt, journeyDallasCoinHunt01, dallasTerrain.elevationAt)
    ?? authorizedJourneyAirborneSpawn(journeyAttempt, journeyDallasTerritoryDefense01, dallasTerrain.elevationAt)
    ?? authorizedJourneyAirborneSpawn(journeyAttempt, journeyDallasTwinHunters01, dallasTerrain.elevationAt)
    ?? authorizedJourneyAirborneSpawn(journeyAttempt, journeyDallasSharpshooter01, dallasTerrain.elevationAt)
    ?? authorizedJourneyAirborneSpawn(journeyAttempt, journeyDallasSharpshooter02, dallasTerrain.elevationAt)
    ?? authorizedJourneyAirborneSpawn(journeyAttempt, journeyDallasSharpshooter05, dallasTerrain.elevationAt)
    ?? authorizedJourneyAirborneSpawn(journeyAttempt, journeyDallasSharpshooter04, dallasTerrain.elevationAt)
    ?? authorizedJourneyAirborneSpawn(journeyAttempt, journeyDallasSharpshooter03, dallasTerrain.elevationAt)
    ?? authorizedJourneyAirborneSpawn(journeyAttempt, journeyDallasMostWantedSurvival01, dallasTerrain.elevationAt)
    ?? authorizedJourneyAirborneSpawn(journeyAttempt, journeyDallasTerritoryHold01, dallasTerrain.elevationAt)
    ?? authorizedJourneyAirborneSpawn(journeyAttempt, journeyDallasCaptureThree01, dallasTerrain.elevationAt)
    ?? authorizedJourneyAirborneSpawn(journeyAttempt, journeyDallasCapture01, dallasTerrain.elevationAt)
    ?? authorizedJourneyAirborneSpawn(journeyAttempt, journeyDallas01, dallasTerrain.elevationAt)
    ?? authorizedJourneyAirborneSpawn(journeyAttempt, journeyDallas02, dallasTerrain.elevationAt)
    ?? authorizedJourneyAirborneSpawn(journeyAttempt, journeyDallas03, dallasTerrain.elevationAt)
    ?? authorizedJourneyAirborneSpawn(journeyAttempt, journeyDallas04, dallasTerrain.elevationAt)
    ?? authorizedJourneyAirborneSpawn(journeyAttempt, journeyDallas05, dallasTerrain.elevationAt)
    ?? authorizedJourneyAirborneSpawn(journeyAttempt, journeyDallas06, dallasTerrain.elevationAt)
    ?? authorizedJourneyAirborneSpawn(journeyAttempt, journeyDallas19, dallasTerrain.elevationAt)
    ?? authorizedJourneyAirborneSpawn(journeyAttempt,journeyDallas20,dallasTerrain.elevationAt)
    ?? authorizedJourneyAirborneSpawn(journeyAttempt, journeyDallas22, dallasTerrain.elevationAt);
  if(airborneSpawn&&journeyAttempt?.missionId===journeyDallasMostWantedSurvival01.id&&!survivalResume)airborneSpawn.position.y=Math.max(airborneSpawn.position.y,...journeyDallasMostWantedSurvival01.enemies.map(enemy=>botSafeFloor('dallas',enemy.x,enemy.z,journeyAceClearance)+200),botSafeFloor('dallas',airborneSpawn.position.x,airborneSpawn.position.z,journeyAceClearance)+200);
  if(airborneSpawn&&(journeyAttempt && journeyCompetitiveCaptureMission(journeyAttempt.missionId))&&!captureResume)airborneSpawn.position.y=Math.max(airborneSpawn.position.y,botSafeFloor('dallas',airborneSpawn.position.x,airborneSpawn.position.z,journeyAceClearance)+50);
  if(airborneSpawn && journeyAttempt?.missionId===journeyDallasCoinHunt01.id)
    airborneSpawn.position.y=journeyAttempt!.coinHunt?.altitude??getCoinTrailAltitude();
  const reverseRunway = journeyUsesReverseRunway(journeyAttempt?.missionId);
  const initialAcceptedPosition = airborneSpawn?.position ?? expectedInitialTransform(cityId, spawnSlot, spawnPosition, spawnAirportId, reverseRunway);
  const initialHeading = airborneSpawn?.heading ?? (cityId === 'dallas'
    ? (cityAirports[cityId].find(airport => airport.id === spawnAirportId)?.heading ?? 0) + (reverseRunway ? Math.PI : 0) : 0);

  if (restoringPausedJourney) {
    const restored = players.get(playerId)!;
    restored.profile = profile;
    restored.sessionTokenHash = identity.session.tokenHash;
  } else if (!restoringPausedTraining && !reconnectingDuelPlayerId && !reconnectingAssaultPlayerId) players.set(playerId, {
    pilotId: profile.pilotId,
    timePreset,
    accountId: identity.session.accountId,
    sessionTokenHash: identity.session.tokenHash,
    profile,
    entityType: 'player',
    isBot: false,
    cityId,
    position: initialAcceptedPosition,
    rotation: { x: 0, y: initialHeading, z: 0 },
    aircraftType: activeAircraftType,
    trialFlight: activeAircraftType === 'fighter' && !ownsFirehawk(profile),
    displayName: profile.pilotName,
    publicAlias: aliasForPilot?.(profile.pilotId),
    score: 0,
    health: survivalResume?.health ?? captureResume?.health ?? maxHealthForAircraft(activeAircraftType, { competitiveFlight }),
    lifeState: survivalResume || captureResume || resumingBonus ? 'alive' : 'respawning',
    hasRespawnTransform: false,
    lastFireAt: 0,
    spawnProtectedUntil: Date.now() + Math.max(spawnProtectionMs, (journeyAttempt?.missionId===journeyDallas19.id||journeyAttempt?.missionId===journeyDallas25.id||journeyAttempt?.missionId===journeyDallas21.id||journeyAttempt?.missionId===journeyDallas22.id||journeyAttempt?.missionId===journeyDallas23.id) ? journeyDallas19.prepareMs : journeyAttempt?.missionId === journeyDallas22.id ? journeyDallas22.prepareMs : 0),
    velocity: airborneSpawn ? { x: -Math.sin(airborneSpawn.heading) * airborneSpawn.speed, y: 0,
      z: -Math.cos(airborneSpawn.heading) * airborneSpawn.speed } : { x: 0, y: 0, z: 0 },
    boostActive: false,
    boostReserve: survivalResume || captureResume || resumingBonus
      ? restoreBoost(survivalResume?.boostReserve ?? captureResume?.boostReserve ?? journeyAttempt?.coinHunt?.boostReserve)
      : undefined,
    lastStateAt: Date.now(),
    lastAcceptedPosition: initialAcceptedPosition,
    lastAcceptedTransformAt: Date.now(),
    chaosQaEnabled,
    tutorialMode,
    competitiveFlight,
    skyDuelMode,
    soloExploreMode,
    freeFlyMode:portalModeAllowed(connectionParams.get('launchMode')??'',tutorialMode,Boolean(requestedJourneyAttemptId))?connectionParams.get('launchMode')!:undefined,
    territoryIds: new Set(),
    spawnSlot: airAssaultMode || soloExploreMode ? undefined : spawnSlot,
  });
  if(portalRestore){
    const p=players.get(playerId)!;
    if (portalRestore.phase === 'COMMITTED') {
      portalRestore.phase = 'ARRIVED';
      portalRestore.finishedAt = portalRestore.updatedAt = Date.now();
      portalStore.save(portalRestore);
    }
    p.boostReserve = restoreBoost(portalRestore.boostReserve);
    let pose=portalRestore.pose;
    const cap = boostVelocityCap(gameplayFlightEnvelope(p), p.boostReserve);
    const speed = Math.hypot(pose.velocity.x, pose.velocity.y, pose.velocity.z);
    if (speed > cap) {
      const scale = cap / speed;
      pose.velocity = { x: pose.velocity.x * scale, y: pose.velocity.y * scale, z: pose.velocity.z * scale };
    }
    if(!['COMMITTED','ARRIVED','CANCELLED'].includes(portalRestore.phase)){pose=portalExit(portalGate(portalRestore.from)!,pose,portalRestore.entry,(x,z)=>portalGround(portalRestore.from,x,z),true,portalRestore.entryGround);portalRestore.phase='CANCELLED';portalRestore.pose=pose;portalStore.save(portalRestore);}
    Object.assign(p,pose,{lastAcceptedPosition:{...pose.position},health:Math.min(portalRestore.health, maxHealthForAircraft(p.aircraftType, p)),timePreset:cityId==='dallas'?portalRestore.dallasTimePreset??timePreset:'day',lifeState:'alive',hasRespawnTransform:true});portalFlights.set(playerId,portalRestore);landingFlightState.set(playerId,{baselineY:p.position.y-(groundedAtAirport(p)?0:8),airborne:!groundedAtAirport(p)});
  }
  if(airAssaultMode){
    const owner=players.get(playerId)!;
    if(reconnectingAssaultPlayerId){const encounter=airAssaultEncounters.get(playerId)!;encounter.disconnectedAt=null;owner.profile=profile;owner.lastAcceptedTransformAt=Date.now();owner.acceptedStateSequence=undefined;}
    else startAirAssault(playerId,owner,Date.now());
  }
  if (reconnectingDuelPlayerId) {
    const restored = players.get(playerId)!;
    restored.profile = profile;
    restored.sessionTokenHash = identity.session.tokenHash;
    restored.lastAcceptedTransformAt = Date.now();
    const session = restored.skyDuelMatchId && skyDuelSessions.get(restored.skyDuelMatchId);
    if (session) {
      const disconnectedAt = session.playerA === playerId ? session.disconnectedA : session.disconnectedB;
      if (session.phase === 'loading' && disconnectedAt) {
        // When both pilots drop, count only the non-overlapping portion of this pause.
        const peerDisconnectedAt = session.playerA === playerId ? session.disconnectedB : session.disconnectedA;
        session.loadingEndsAt += Math.max(0, (peerDisconnectedAt || Date.now()) - disconnectedAt);
      }
      if (session.playerA === playerId) session.disconnectedA = 0;
      else session.disconnectedB = 0;
      if (session.phase === 'countdown' || session.phase === 'launch') {
        session.phase = 'countdown';
        session.countdownEndsAt = Date.now() + 5_000;
        session.launchStartedAt = session.launchCountdownAt = session.launchEndsAt = 0;
        session.lastStateAt = 0;
        for (const participantId of [session.playerA, session.playerB]) {
          const participant = players.get(participantId);
          if (participant) participant.spawnProtectedUntil = session.countdownEndsAt + competitiveModes.skyDuel.protectionMs;
        }
        sendToPlayer(skyDuelPeer(playerId) ?? '', { type: 'skyDuelState', matchId: session.id,
          phase: 'countdown', scoreA: session.scoreA, scoreB: session.scoreB,
          countdownEndsAt: session.countdownEndsAt, endsAt: 0 });
      }
      sendToPlayer(skyDuelPeer(playerId) ?? '', { type: 'skyDuelOpponentReconnected' });
    }
  }
  lastSentCredits.set(playerId, profile.credits);
  players.get(playerId)!.acceptedStateSequence = undefined;
  players.get(playerId)!.lastBoostInputMs = 0;
  players.get(playerId)!.flightTab = flightTab;
  playerSockets.set(socket, playerId);
  if (reservedAt !== undefined) monitor.launch(Date.now() - reservedAt);
  if (journeyAttempt) {
    playerJourneyAttempts.set(playerId, journeyAttempt.attemptId);
    if(journeyAttempt.missionId===journeyDallasMostWantedSurvival01.id)players.get(playerId)!.journeySurvivalAttemptId=journeyAttempt.attemptId;
    if(resumingBonus)journeyCountdownComplete.add(journeyAttempt.attemptId);
    if (missionFocusForAttempt(journeyAttempt)) missionFocusedPlayers.add(playerId);
    if (missionFocusedPlayers.has(playerId) && (journeyAttempt.missionId === journeyDallas13.id || journeyAttempt.missionId === journeyDallas14.id || journeyAttempt.missionId === journeyDallas17.id || journeyAttempt.missionId === journeyDallas18.id || (journeyAttempt.missionId===journeyDallas19.id||journeyAttempt.missionId===journeyDallas25.id||journeyAttempt.missionId===journeyDallas21.id||journeyAttempt.missionId===journeyDallas22.id||journeyAttempt.missionId===journeyDallas23.id)) && journeyAttempt.targetId)
      missionFocusHunterTargets.set(playerId, journeyAttempt.targetId);
    if (missionFocusedPlayers.has(playerId) && (journeyCrossfireMission(journeyAttempt.missionId) || journeyAttempt.missionId === journeyDallas17.id || journeyAttempt.missionId === journeyDallas18.id || journeyAttempt.missionId === journeyDallas08.id || journeyAttempt.missionId === journeyDallas09.id || journeyAttempt.missionId === journeyDallas10.id))
      missionFocusCrossfireTargets.set(playerId, new Set([journeyAttempt.targetId, journeyAttempt.secondaryTargetId, ...(journeyAttempt.missionId === journeyDallas17.id || journeyAttempt.missionId === journeyDallas18.id ? [journeyAttempt.rearGuardThirdId] : []), ...(journeyAttempt.missionId === journeyDallas18.id ? [journeyAttempt.rearGuardFourthId] : [])].filter((id): id is string => Boolean(id))));
    if (!restoringPausedJourney && journeyAttempt.status === 'APPROACH' && !airborneSpawn) playerJourneyRunwayPrep.add(playerId);
  }
  if (!restoringPausedJourney && airborneSpawn) landingFlightState.set(playerId, { baselineY: airborneSpawn.position.y - 8, airborne: true });
  const restoredChaosEvent = profileStore.activeChaosEvent(profile.pilotId);
  const currentChaosEvent = cityEvents.get(cityId);
  if (journeyAttempt?.missionId!==journeyDallasMostWantedSurvival01.id && restoredChaosEvent && currentChaosEvent?.id === restoredChaosEvent.eventId && currentChaosEvent.lifecycle === 'active') {
    currentChaosEvent.participants.add(playerId);
    currentChaosEvent.progress.set(playerId, restoredChaosEvent.progress);
  }
  const clientIp = trustedClientIp(request);
  playerClientIps.set(playerId, clientIp);
  const trialNetworkId = trialNetworkGuard.identify(clientIp);
  if (trialNetworkId) playerTrialNetworkIds.set(playerId, trialNetworkId);
  const host = analyticsScope;
  const journeyToken = syntheticAnalytics && new URL(request.url ?? '/', 'http://localhost').searchParams.get('analyticsSession');
  const journeyId = journeyToken && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(journeyToken) ? `${profile.pilotId}:${journeyToken}` : undefined;
  const analyticsContext: AnalyticsContext = { pilotId: profile.pilotId, sessionId: playerId, journeyId, cityId, aircraftType: activeAircraftType, platform: analyticsPlatform(request), ...host };
  if (syntheticAnalytics && !restoringPausedJourney && !restoringPausedTraining) {
    analyticsContexts.set(playerId, analyticsContext);
    const mode = tutorialMode ? 'training' : requestedJourneyAttemptId ? 'journey' : skyDuelMode ? 'sky-duel'
      : airAssaultMode ? 'air-assault' : cityCapabilities(cityId)?.practiceMode ? 'practice'
      : soloExploreMode ? 'solo-free-fly' : 'public-free-fly';
    analyticsStore.startSession(analyticsContext, Date.now(), mode);
  }
  if (syntheticAnalytics && !tutorialMode && !restoringPausedJourney && !restoringPausedTraining) {
    const startedAt = Date.now();
    flightAnalytics.set(playerId, { startedAt, airborneMs: 0, distanceMeters: 0, startingScore: players.get(playerId)?.score ?? 0, kills: 0, landings: 0, missions: 0 });
  }
  if (!restoringPausedJourney && !restoringPausedTraining) {
    analyticsStore.recordEvent(analyticsContext,'city_entered',{source:'direct'});
  }
  if (stabilityDiagnosticsEnabled) console.log(`[server] player connected (${playerSockets.size} humans online)`);
  if (stabilityDiagnosticsEnabled) console.info('[connection]', {
    cityId, kind: connectionKind,
    humans: [...players.values()].filter(player => !player.isBot && player.cityId === cityId).length,
  });
  // Populate a newly occupied city before its first snapshot, so a late join
  // immediately receives the same server-owned bot roster as existing pilots.
  if (!skyDuelMode && !airAssaultMode && !soloExploreMode) reconcileBots(cityId);

  const publicFlight = isPublicCityActor(playerId, players.get(playerId)!);
  sendSocketMessage(socket,
    {
      type: 'welcome',
      protocolVersion: PROTOCOL_VERSION,
      journeyPauseSupported: true,
      airAssaultSupported: airAssaultMode,
      soloExploreSupported: soloExploreMode,
      portalNavigation:portalNavigation(players.get(playerId)!),
      boostCharge: players.get(playerId)!.boostReserve?.charge ?? 100,
      portalDallasTimePreset:portalRestore?.dallasTimePreset,
      selectionRevision: 0,
      playerId,
      pilotId: profile.pilotId,
      cityId,
      tutorialMode,
      competitiveFlight,
      skyDuelStakesEnabled: skyDuelMode && skyDuelStakesEnabled,
      skyDuelRecovery,
      skyDuelAiPracticeEnabled: false,
      tutorialSteps: profileStore.tutorialStepStates(profile.pilotId),
      ...(restoringPausedTraining ? { trainingSlideIndex: profileStore.trainingSlideIndex(profile.pilotId) } : {}),
      ...(restoringPausedTraining ? { trainingPausedAt: pausedTrainingPlayers.get(playerId)!.pausedAt, serverNow: Date.now() } : {}),
      activeAircraftType,
      spawnPosition,
      spawnAirportId,
      ...(reverseRunway ? { runwaySpawn: { position: initialAcceptedPosition, heading: initialHeading } } : {}),
      ...(!restoringPausedJourney && airborneSpawn ? { airborneSpawn } : {}),
      ...(portalRestore || restoringPausedJourney || restoringPausedTraining || reconnectingDuelPlayerId || reconnectingAssaultPlayerId || resumingBonus ? { resumeFlight: {
        position: players.get(playerId)!.position,
        rotation: players.get(playerId)!.rotation,
        velocity: players.get(playerId)!.velocity,
        onGround: resumingBonus ? false : portalRestore ? Boolean(groundedAtAirport(players.get(playerId)!)) : reconnectingDuelPlayerId
          ? Boolean(runwayOrTaxiSpawnArea(players.get(playerId)!))
          : landingFlightState.get(playerId)?.airborne !== true,
      } } : {}),
      health: players.get(playerId)!.health,
      maxHealth: skyDuelMode ? skyDuelHealth : maxHealthForAircraft(activeAircraftType, { competitiveFlight }),
      lifeState: players.get(playerId)!.lifeState,
      event: !airAssaultMode && !skyDuelMode && !soloExploreMode && cityEvents.get(cityId) ? (eventSnapshot(cityEvents.get(cityId)!) as { event?: unknown }).event : undefined,
      social: soloExploreMode ? undefined : socialSnapshot(cityId),
      heatStates: !publicFlight ? [] : [...players.entries()]
        .filter(([id, existing]) => existing.cityId === cityId && isPublicCityActor(id, existing))
        .map(([existingPlayerId]) => heatSnapshot(existingPlayerId)),
      territories: soloExploreMode ? [] : territorySnapshot(cityId),
      weeklyLeaderboards: weeklyLeaderboardSnapshot(cityId, playerId),
      profile: activeAircraftType === profile.selectedAircraft || tutorialMode ? profile : { ...profile, selectedAircraft: activeAircraftType },
      repairCooldowns: repairsForCity(cityId).filter((beacon) => beacon.kind === 'heart').flatMap((beacon) => {
        const remainingMs = (repairCooldowns.get(`${profile.pilotId}:${beacon.id}`) ?? 0) - Date.now();
        return remainingMs > 0 ? [{ id: beacon.id, remainingMs }] : [];
      }),
      players: skyDuelMode || airAssaultMode || soloExploreMode || (journeyAttempt && journeyCompetitiveCaptureMission(journeyAttempt.missionId)) ? [] : [...players.entries()]
        .filter(([id, player]) => id !== playerId && player.cityId === cityId && (publicFlight
          ? isPublicCityActor(id, player)
          : tutorialMode ? player.trainingOwnerId === playerId
          : player.bot?.journeyAttemptId === journeyAttempt?.attemptId && player.bot?.journeyTargetPlayerId === playerId))
        .map(([existingPlayerId, player]) => ({
          playerId: existingPlayerId,
          cityId: player.cityId,
          displayName: player.publicAlias ?? player.displayName,
          position: player.position,
          altitudeMeters: Math.max(0, player.position.y - botTerrainHeight(player.cityId, player.position.x, player.position.z)),
          rotation: player.rotation,
          aircraftType: player.aircraftType,
          equippedCosmetics: player.profile?.cosmetics?.equipped ?? {},
          lifeState: player.lifeState,
          isBot: player.isBot,
          botPersonality: player.bot?.personality,
          boostActive: player.boostActive,
          health: player.health,
          maxHealth: player.trainingOwnerId ? 6 : player.bot?.journeyCrossfire ? (player.bot.journeySurvivalSlot!==undefined?journeyDallasMostWantedSurvival01.enemies[player.bot.journeySurvivalSlot].health:journeyCrossfireMission(player.bot.journeyCrossfireMissionId ?? journeyDallas16.id)?.enemyHealth ?? journeyDallas16.enemyHealth) : transportEscortHealth(player.bot) ?? (player.bot?.journeyLegendary ? journeyDallas24.bossHealth : maxHealthForAircraft(player.aircraftType, player)),
          ...(player.bot?.journeyRearGuardEscort ? { rearGuardEscort: true } : {}),
          ...(player.npcOpponent ? { equippedCosmetics: player.npcOpponent.cosmetics } : player.bot?.opponent ? { equippedCosmetics: player.bot.opponent.cosmetics } : transportEscortCosmetics(player.bot) ? { equippedCosmetics: transportEscortCosmetics(player.bot) } : {}),
        })),
    },
  );
  if (reconnectingDuelPlayerId) {
    const participant = players.get(playerId)!;
    const session = participant.skyDuelMatchId && skyDuelSessions.get(participant.skyDuelMatchId);
    if (session) {
      if (session.phase === 'loading') skyDuelSpawn(playerId, session, Date.now());
      else sendSkyDuelPeerState(playerId, playerId);
      const opponent = players.get(session.playerA === playerId ? session.playerB : session.playerA);
      if (opponent) sendToPlayer(playerId, {
        type: 'playerState', playerId: session.playerA === playerId ? session.playerB : session.playerA,
        cityId: 'dallas', position: opponent.position, rotation: opponent.rotation,
        altitudeMeters: Math.max(0, opponent.position.y - botTerrainHeight('dallas', opponent.position.x, opponent.position.z)),
        aircraftType: opponent.aircraftType, equippedCosmetics: opponent.profile?.cosmetics?.equipped ?? {},
        displayName: opponent.publicAlias ?? opponent.displayName, lifeState: opponent.lifeState, health: opponent.health,
        maxHealth: skyDuelHealth, isBot: opponent.isBot, boostActive: opponent.boostActive,
      });
      sendSkyDuelCards(session, { type: session.phase === 'loading' ? 'skyDuelLoading' : 'skyDuelFound', matchId: session.id,
        practice: session.practice === true, aiOpponent: session.aiOpponent === true,
        phase: session.phase, recovered: true,
        opponentDisconnected: Boolean(session.playerA === playerId ? session.disconnectedB : session.disconnectedA),
        countdownEndsAt: session.countdownEndsAt, entry: competitiveModes.skyDuel.entryCredits,
        launchStartedAt: session.phase === 'launch' ? session.launchStartedAt : undefined,
        launchCountdownAt: session.phase === 'launch' ? session.launchCountdownAt : undefined,
        launchEndsAt: session.phase === 'launch' ? session.launchEndsAt : undefined,
        prize: competitiveModes.skyDuel.prizeCredits, protectedUntil: players.get(playerId)?.spawnProtectedUntil }, playerId);
      if (session.phase !== 'loading') sendToPlayer(playerId, { type: 'skyDuelState', matchId: session.id, phase: session.phase,
        scoreA: session.scoreA, scoreB: session.scoreB,
        countdownEndsAt: session.phase === 'countdown' ? session.countdownEndsAt : undefined,
        launchStartedAt: session.phase === 'launch' ? session.launchStartedAt : undefined,
        launchCountdownAt: session.phase === 'launch' ? session.launchCountdownAt : undefined,
        launchEndsAt: session.phase === 'launch' ? session.launchEndsAt : undefined,
        endsAt: session.phase === 'active'
          ? session.startedAt + competitiveModes.skyDuel.durationMs : undefined });
    }
  }
  if(airAssaultMode)sendAirAssault(playerId,Date.now(),true);
  if (pendingResult) {
    sendToPlayer(playerId, { ...pendingResult.message, recovered: true,
      rematchAvailable: skyDuelRematches.has(pendingResult.matchId) });
  }
  if (journeyAttempt) {
    const saved = journeyStore.continuation<JourneyRecovery>(profile.pilotId, journeyAttempt.attemptId);
    if (saved && !journeyContinuations.has(journeyAttempt.attemptId)) {
      restoreJourneyRecovery(playerId, journeyAttempt, saved.data);
      journeyContinuations.set(journeyAttempt.attemptId,{playerId,failedAt:saved.failedAt,expiresAt:saved.expiresAt,
        position:saved.data.position,heading:saved.data.heading,recovery:saved.data});
      pausedJourneyAttempts.add(journeyAttempt.attemptId);
      pausedJourneyPlayers.set(playerId,{attemptId:journeyAttempt.attemptId,accountId:identity.session.accountId,sessionTokenHash:identity.session.tokenHash});
    }
    if((journeyAttempt.missionId===journeyDallasMostWantedSurvival01.id||journeyCompetitiveCaptureMission(journeyAttempt.missionId))&&journeyAttempt.status==='RACING')journeyCountdownComplete.add(journeyAttempt.attemptId);
    sendJourneyState(playerId, journeyAttempt);
  }
  if(tutorialMode&&!restoringPausedTraining&&profileStore.nextPendingTutorialStep(profile.pilotId)==='landing')sendTutorialLandingApproach(playerId,players.get(playerId)!);
  if (restoringPausedTraining && (profileStore.trainingSlideIndex(profile.pilotId) ?? 0) >= trainingSlideIds.indexOf('approach') &&
      (profileStore.trainingSlideIndex(profile.pilotId) ?? 0) <= trainingSlideIds.indexOf('fire'))
    createTrainingTarget(playerId, players.get(playerId)!);
  if (publicFlight) broadcastToCity(cityId, { type: 'cosmeticChanged', playerId, equipped: profile.cosmetics.equipped });
  const pushSocket = randomUUID();
  push?.flight(pushSocket,identity.pilotId,true);
  if (weeklyRewardNew && weeklyReward) {
    sendSocketMessage(socket, { type: 'weeklyRewardClaimed', reward: weeklyReward });
    analyticsStore.recordEvent(analyticsContext, 'weekly_reward_awarded', { amount: weeklyReward.credits, metadata: { rank: weeklyReward.rank, category: weeklyReward.category } });
  }
  broadcastLeaderboard(cityId, true);

  const inputBudget = new RealtimeBudget();
  socket.on('pong', () => awaitingPong.delete(socket));
  socket.on('message', (data, isBinary) => {
    if (socket.readyState !== WebSocket.OPEN || playerSockets.get(socket) !== playerId) return;
    const receivedAt = Date.now();
    if (receivedAt >= identity.session.expiresAt) { socket.close(realtimeClose.authExpired, 'Session expired'); return; }
    if (isBinary || !Buffer.isBuffer(data)) { socket.close(1003, 'Text messages required'); return; }
    if (!inputBudget.accept(data.length, receivedAt)) { monitor.counts.wsRateLimited++; return; }
    try {
      const message = JSON.parse(data.toString()) as {
        type?: string; attemptId?: unknown; matchId?: unknown;
        displayName?: unknown;
        score?: unknown;
        targetId?: unknown;
        aimHorizontal?: unknown;
        aimVertical?: unknown;
        aimSample?: unknown;
        stateSequence?: unknown;
        clientShotId?: unknown;
        eventId?: unknown;
        challengeId?: unknown;
        gateIndex?: unknown;
        challengeType?: unknown;
        action?: unknown;
        qaEvent?: unknown;
        legacy?: LegacyProfileImport;
        progress?: ProfileProgress;
        aircraftType?: unknown;
        purchaseRequestId?: unknown;
        testerCode?: unknown;
        startFighterTrial?: unknown;
        fighterTrialBoundary?: unknown;
        trialControlsReady?: unknown;
        equipRequestId?: unknown;
        airportId?: unknown;
        telemetry?: unknown;
        rewardId?: unknown;
        rewardSource?: unknown;
        missionId?: unknown;
        missionCityId?: unknown;
        replaceMission?: unknown;
        expectedAttemptId?: unknown;
        maneuver?: unknown;
        boostActive?: unknown;
        boostInputMs?: unknown;
        transform?: unknown;
        event?: unknown;
        opponentId?: unknown;
        mode?: unknown;
        destinationAirportId?: unknown;
        accept?: unknown;
        code?: unknown;
        tutorialStatus?: unknown;
        tutorialStep?: unknown;
        tutorialStepStatus?: unknown;
        tutorialResetReason?: unknown;
        cosmeticId?: unknown;
        currency?: unknown;
        weeklyEventId?: unknown;
        routeId?: unknown; transitionId?:unknown;
      } & Partial<Transform>;
      if (hasClientOpponentOverride(message)) { socket.close(1008, 'Opponent configuration is server-owned'); return; }
      if (!validRealtimeMessage(message, data.length)) { monitor.counts.wsInvalidMessages++; return; }
      const player = players.get(playerId);
      if (!player) return;
      if(message.type?.startsWith('portal')){handlePortalMessage(playerId,player,message);return;}
      if(player.portalTransit && message.type!=='state' && message.type!=='analyticsEvent')return;
      if(player.soloExploreMode){
        if(typeof message.type!=='string'||!soloExploreMessages.has(message.type))return;
      }
      if(player.airAssaultId){
        const encounter=airAssaultEncounters.get(playerId);if(!encounter)return;
        if(message.type?.startsWith('airAssault')&&!securityLimiter.attempt('air-assault-controls',playerId,{limit:12,windowMs:10000}).allowed)return;
        if(message.type==='airAssaultReady'){encounter.ready(Date.now());return;}
        if(message.type==='airAssaultSkip'){encounter.skip(Date.now());return;}
        if(message.type==='airAssaultCrash'){if((encounter.phase==='takeoff'||encounter.canFight())&&Date.now()-player.lastStateAt<1500&&(player.position.y<=dallasTerrain.elevationAt(player.position.x,player.position.z)+20||segmentBlockedByBuildings({x:player.position.x-1,y:player.position.y,z:player.position.z},{x:player.position.x+1,y:player.position.y,z:player.position.z},transportBuildings)))markPlayerDestroyed(playerId,player,Date.now());return;}
        if(message.type==='airAssaultExit'){encounter.end('exit',Date.now());return;}
        if((typeof message.type!=='string'||!['state','lock','fire'].includes(message.type))||encounter.phase==='finished')return;
        if(message.type==='state'&&player.hasRespawnTransform&&(encounter.phase==='intro'||encounter.phase==='countdown'))return;
      }
      if (player.skyDuelMode) {
        if (message.type === 'skyDuelRematchReady' || message.type === 'skyDuelRematchLeave') {
          if (typeof message.matchId !== 'string') return;
          const offer = skyDuelRematches.get(message.matchId);
          if (!offer || offer.playerA !== playerId && offer.playerB !== playerId) {
            sendToPlayer(playerId, { type: 'skyDuelRematchState', matchId: message.matchId, available: false,
              readyA: false, readyB: false, reason: 'EXPIRED' });
            return;
          }
          if (message.type === 'skyDuelRematchLeave') { abandonSkyDuelRematches(playerId); return; }
          if (!skyDuelStakesEnabled && !offer.practice || player.skyDuelMatchId ||
            !offer.practice && (skyDuelStore.balance(player.pilotId) ?? 0) < competitiveModes.skyDuel.entryCredits) {
            skyDuelRematches.delete(offer.matchId);
            sendSkyDuelRematchState(offer, false, 'INSUFFICIENT_CREDITS');
            return;
          }
          if (offer.playerA === playerId) offer.readyA = true;
          else offer.readyB = true;
          if (offer.aiOpponent) offer.readyB = true;
          if (offer.readyA && offer.readyB && !offer.startsAt) offer.startsAt = Date.now() + 650;
          sendSkyDuelRematchState(offer);
          return;
        }
        if (message.type === 'skyDuelBackgrounded') {
          const session = player.skyDuelMatchId ? skyDuelSessions.get(player.skyDuelMatchId) : undefined;
          if (session?.phase === 'loading' || session?.phase === 'countdown' || session?.phase === 'launch')
            markSkyDuelDisconnected(playerId, Date.now());
          return;
        }
        if (message.type === 'skyDuelResultSeen') {
          const pending = pendingSkyDuelResults.get(player.pilotId);
          if (pending && pending.sessionTokenHash === player.sessionTokenHash && 'matchId' in message && pending.matchId === message.matchId)
            pendingSkyDuelResults.delete(player.pilotId);
          return;
        }
        if (message.type === 'skyDuelReady') {
          const session = player.skyDuelMatchId ? skyDuelSessions.get(player.skyDuelMatchId) : undefined;
          if (session?.phase === 'loading') {
            if (session.playerA === playerId) session.readyA = true;
            else if (session.playerB === playerId) session.readyB = true;
          }
          return;
        }
        if (message.type === 'skyDuelPresentationReady') {
          const session = player.skyDuelMatchId ? skyDuelSessions.get(player.skyDuelMatchId) : undefined;
          if (session?.phase === 'loading') {
            if (session.playerA === playerId) session.presentationReadyA = true;
            else if (session.playerB === playerId) session.presentationReadyB = true;
          }
          return;
        }
        if (message.type === 'skyDuelQueue') {
          abandonSkyDuelRematches(playerId);
          if (!skyDuelStakesEnabled) { sendToPlayer(playerId, { type: 'skyDuelError', reason: 'PAID_MATCHES_UNAVAILABLE' }); return; }
          if (!hasOpenPlayerSocket(playerId)) return;
          if (player.skyDuelMatchId || skyDuelStore.activeFor(player.pilotId) ||
            [...skyDuelQueue.values()].some(entry => entry.pilotId === player.pilotId)) {
            sendToPlayer(playerId, { type: 'skyDuelError', reason: 'ALREADY_ACTIVE' }); return;
          }
          if (limitedBy('sky-duel-queue-pilot', player.pilotId, securityLimits.skyDuelQueuePilot).limited ||
            limitedBy('sky-duel-queue-ip', playerClientIps.get(playerId) ?? '', securityLimits.skyDuelQueueIp).limited) {
            sendToPlayer(playerId, { type: 'skyDuelError', reason: 'RATE_LIMITED' }); return;
          }
          const balance = skyDuelStore.balance(player.pilotId) ?? 0;
          if (balance < competitiveModes.skyDuel.entryCredits) {
            sendToPlayer(playerId, { type: 'skyDuelError', reason: 'INSUFFICIENT_CREDITS' }); return;
          }
          if (balance + competitiveModes.skyDuel.entryCredits > 1_000_000) {
            sendToPlayer(playerId, { type: 'skyDuelError', reason: 'WALLET_CAP' }); return;
          }
          const now = Date.now();
          player.skyDuelPractice = false;
          removePlayerProjectiles(playerId);
          skyDuelQueue.set(playerId, { playerId, pilotId: player.pilotId, queuedAt: now,
            rating: skyDuelStore.rating(player.pilotId),
            recentOpponents: new Set(skyDuelStore.recentOpponents(player.pilotId, now - 15 * 60_000)) });
          skyDuelFairWaitNotified.delete(playerId);
          sendToPlayer(playerId, { type: 'skyDuelWaiting', elapsedMs: 0, fairWait: false });
          return;
        }
        if (message.type === 'skyDuelPractice') {
          sendToPlayer(playerId, { type: 'skyDuelError', reason: 'PRACTICE_UNAVAILABLE' });
          return;
        }
        if (message.type === 'skyDuelCancel' || message.type === 'skyDuelSurrender') {
          if (message.type === 'skyDuelCancel') {
            skyDuelQueue.delete(playerId);
            skyDuelFairWaitNotified.delete(playerId);
          }
          // The runway intro is still a reservation. Only active play can be surrendered.
          const session = player.skyDuelMatchId && skyDuelSessions.get(player.skyDuelMatchId);
          if (session) skyDuelFinish(session, session.phase !== 'active' ? 'CANCELLED' :
            session.playerA === playerId ? 'WIN_B' : 'WIN_A', Date.now(), 'forfeit');
          else if (message.type === 'skyDuelCancel') sendToPlayer(playerId, { type: 'skyDuelCancelled' });
          return;
        }
        if (message.type === 'skyDuelGroundCrash') {
          const session = player.skyDuelMatchId && skyDuelSessions.get(player.skyDuelMatchId);
          if (player.lifeState !== 'alive' || !player.hasRespawnTransform ||
            !session && !player.skyDuelPractice) return;
          const now = Date.now();
          if (now < player.spawnProtectedUntil || session && (session.phase !== 'active' || now >= session.startedAt + competitiveModes.skyDuel.durationMs) ||
            player.position.y > botTerrainHeight(player.cityId, player.position.x, player.position.z) + aircraftGroundOffset + Math.min(25,Math.max(5,Math.abs(player.velocity.y)*.15))) return;
          const envelope = gameplayFlightEnvelope(player);
          const speed = Math.hypot(player.velocity.x, player.velocity.z);
          if (speed <= envelope.safeLandingSpeed && player.velocity.y >= -envelope.safeDescentRate &&
            Math.abs(player.rotation.z) <= envelope.landingTilt && (groundedAtAirport(player) || speed <= 1)) return;
          markPlayerDestroyed(playerId, player, now);
          const destroyed = { type: 'destroyed', cause: 'collision', playerId, position: player.position,
            aircraftType: player.aircraftType, killerId: '', killerDisplayName: '',
            victimDisplayName: player.publicAlias ?? player.displayName, killerScore: 0, killerReward: 0 };
          if (session) {
            sendSkyDuel(session, destroyed);
            if (session.phase === 'active') {
              skyDuelScoreDestruction(session, playerId, now);
              sendSkyDuelScore(session);
            } else if (session.playerA === playerId) session.respawnA = now + competitiveModes.skyDuel.respawnMs;
            else session.respawnB = now + competitiveModes.skyDuel.respawnMs;
          } else if (player.skyDuelPractice) {
            sendToPlayer(playerId, destroyed);
            player.skyDuelPracticeRespawnAt = now + competitiveModes.skyDuel.respawnMs;
          }
          return;
        }
        if (message.type !== 'state' && message.type !== 'lock' && message.type !== 'fire' && message.type !== 'collision') return;
      }
      if (message.type === 'trainingResume' && pausedTrainingPlayers.has(playerId)) {
        const paused = pausedTrainingPlayers.get(playerId)!;
        if (Date.now() - paused.pausedAt >= JOURNEY_PAUSE_LIMIT_MS) { expirePausedTraining(Date.now()); return; }
        pausedTrainingPlayers.delete(playerId);
        player.lastStateAt = Date.now();
        player.lastAcceptedTransformAt = Date.now();
        sendToPlayer(playerId, { type: 'trainingPauseState', paused: false });
        return;
      }
      if (pausedTrainingPlayers.has(playerId)) return;
      if (message.type === 'journeyPause') {
        if (message.attemptId === playerJourneyAttempts.get(playerId)) pausePlayerJourney(playerId);
        return;
      }
      if (message.type === 'journeyResume') {
        if (message.attemptId === pausedJourneyPlayers.get(playerId)?.attemptId) resumePlayerJourney(playerId);
        return;
      }
      if (pausedJourneyPlayers.has(playerId)) return;

      if (message.type === 'analyticsEvent') {
        // Two legacy messages also settle a trial or cancel a planned reminder.
        if (!syntheticAnalytics && message.event !== 'fighter_trial_completed' && message.event !== 'daily_flight_plan_viewed') return;
        const now = Date.now();
        if (message.event === 'crash' && player.lifeState === 'alive' && player.hasRespawnTransform && now - player.lastStateAt <= 2_000 && (lastClientCrashAnalytics.get(playerId) ?? 0) <= now - 5_000) {
          lastClientCrashAnalytics.set(playerId, now);
          recordAnalytics(playerId, 'crash', { source: 'terrain_or_landing' }, now);
        }
        if (message.event === 'fighter_modal_viewed' || message.event === 'fighter_purchase_clicked' || message.event === 'photo_mode_opened' || message.event === 'secret_discovered' || message.event === 'flight_recap_shown' || message.event === 'fly_again_clicked' || message.event === 'daily_flight_plan_viewed' || message.event === 'input_mode_detected' || message.event === 'touch_controls_enabled' || message.event === 'graphics_quality_changed' || message.event === 'mobile_layout_used' || message.event === 'photo_mode_touch_opened' || message.event === 'tutorial_retried' || message.event === 'tutorial_crashed') {
          if (message.event === 'daily_flight_plan_viewed') push?.viewed(player.pilotId);
          const boundedMode = typeof message.mode === 'string' && ['touch', 'auto', 'on', 'off', 'high', 'balanced', 'low', 'narrow', 'wide','tutorial_v1','joystick','throttle','takeoff','turnLeft','turnRight','climb','descend','targetLock','fire','landing'].includes(message.mode) ? message.mode : undefined;
          recordAnalytics(playerId, message.event, { metadata: { cityId: player.cityId, ...(boundedMode ? { mode: boundedMode } : {}) } }, now);
        }
        if (message.event === 'fighter_trial_completed' && profileStore.markFighterTrialCompleted(player.pilotId, now)) {
          player.profile = profileStore.getOrCreate(player.pilotId, player.displayName);
          recordAnalytics(playerId, 'fighter_trial_completed', { metadata: { cityId: player.cityId } }, now);
          sendProfile(playerId, player.profile);
        }
        return;
      }

      if (message.type === 'firehawkPromotionRequest') {
        const attempts = firehawkPromotionRequestCounts.get(playerId) ?? 0;
        if (attempts >= 5 || firehawkPromotionShownConnections.has(playerId) || player.tutorialMode || !cityCapabilities(player.cityId)?.progressionEnabled) return;
        firehawkPromotionRequestCounts.set(playerId, attempts + 1);
        const mission = typeof message.missionId === 'string' ? missionForCity(player.cityId, message.missionId) : undefined;
        if (!mission || !(['HARD', 'VERY HARD', 'EXTREME'].includes(mission.difficulty) || (mission.type === 'event' && ['aceIntercept', 'vipEscort'].includes(mission.requirements.eventType ?? '')))) return;
        const claimed = profileStore.claimFirehawkPromotion(player.pilotId, mission.id, Date.now());
        if (!claimed) return;
        firehawkPromotionShownConnections.add(playerId);
        sendToPlayer(playerId, { type: 'firehawkPromotionOffer', missionId: mission.id, trialEligible: claimed.trialEligible && trialNetworkGuard.enabled, displayPrice: '2,400 Sky Tokens' });
        return;
      }

      if(message.type==='tutorialState'&&(message.tutorialStatus==='started'||message.tutorialStatus==='completed'||message.tutorialStatus==='skipped')){
        if(!cityCapabilities(player.cityId)?.tutorialEnabled)return;
        if(message.tutorialStatus==='completed'&&(!profileStore.tutorialStepsResolved(player.pilotId)||
            (!profileStore.dallasUnlocked(player.pilotId)&&!profileStore.trainingCompletionVerified(player.pilotId))))return;
        if(message.tutorialStatus!=='started'){
          removeTrainingTarget(playerId);removePlayerProjectiles(playerId);
          profileStore.setTutorialState(player.pilotId,message.tutorialStatus,Date.now());
          player.trainingEnded = true;
          socket.close(realtimeClose.trainingEnded, 'Training ended');return;
        }
        player.tutorialMode=message.tutorialStatus==='started';
        const profile=profileStore.setTutorialState(player.pilotId,message.tutorialStatus,Date.now());
        if(player.tutorialMode && profile) {
          cancelPvpChallenge(playerId, 'TUTORIAL FLIGHT STARTED');
          resetHumanToSafeRunway(playerId, player, profile, Date.now(), true, 'trainer');
        } else if(profile){removeTrainingTarget(playerId);player.profile=profile;sendProfile(playerId,profile,undefined,undefined,undefined,true);}
        recordAnalytics(playerId,message.tutorialStatus==='started'?'tutorial_started':message.tutorialStatus==='completed'?'tutorial_completed':'tutorial_skipped',{metadata:{cityId:player.cityId,tutorialVersion:'tutorial_v1'}},Date.now());
        return;
      }

      if(message.type==='tutorialStepStatus'){
        if(!player.tutorialMode||player.cityId!=='milwaukee'||!tutorialSteps.includes(message.tutorialStep as TutorialLessonStep)||(message.tutorialStepStatus!=='completed'&&message.tutorialStepStatus!=='skipped'))return;
        const step=message.tutorialStep as TutorialLessonStep;const status=message.tutorialStepStatus as Exclude<TutorialStepStatus,'pending'>;
        if(status==='completed'&&serverVerifiedTutorialSteps.has(step))return;
        const result=profileStore.recordTutorialStepStatus(player.pilotId,step,status,Date.now());
        sendTutorialStepResult(playerId,result,step,status);
        if(result.ok&&result.changed&&result.nextStep==='landing')sendTutorialLandingApproach(playerId,player);
        if(result.ok&&result.changed)recordAnalytics(playerId,status==='completed'?'tutorial_step_completed':'tutorial_step_skipped',{metadata:{cityId:player.cityId,mode:step}},Date.now());
        return;
      }

      if(message.type==='tutorialRunReset'&&(message.tutorialResetReason==='crash'||message.tutorialResetReason==='replay')){
        if(!player.tutorialMode||player.cityId!=='milwaukee')return;
        removeTrainingTarget(playerId);removePlayerProjectiles(playerId);profileStore.resetTutorialRun(player.pilotId,message.tutorialResetReason==='crash');
        const profile=profileStore.setTutorialState(player.pilotId,'started',Date.now());if(!profile)return;
        resetHumanToSafeRunway(playerId,player,profile,Date.now(),true,'trainer');
        const trainingSlideIndex=message.tutorialResetReason==='crash'?profileStore.trainingSlideIndex(player.pilotId):undefined;
        sendToPlayer(playerId,{type:'tutorialRunReset',reason:message.tutorialResetReason,steps:profileStore.tutorialStepStates(player.pilotId),nextStep:tutorialSteps[0],trainingSlideIndex});
        if(trainingSlideIndex!==undefined){
          const slide=trainingSlideIds[trainingSlideIndex];
          if(slide==='landing')sendTutorialLandingApproach(playerId,player,true);
          else if(trainingSlideIndex>trainingSlideIds.indexOf('takeoff')){
            sendTutorialScreenplayCruise(playerId,player);
            if(slide==='fire')createTrainingTarget(playerId,player,Date.now());
          }
        }
        return;
      }

      if(message.type==='tutorialTargetRequest'){
        if(!player.tutorialMode||player.cityId!=='milwaukee')return;
        const lesson=profileStore.nextPendingTutorialStep(player.pilotId);
        if(lesson!=='approach'&&lesson!=='targetLock'&&lesson!=='fire')return;
        createTrainingTarget(playerId,player,Date.now());
        return;
      }

      if (message.type === 'player') {
        // Names are durable profile data and may only change through the
        // validated, rate-limited HTTP account/profile endpoint.
        broadcastLeaderboard(player.cityId);
        updateKing(player.cityId);
        return;
      }

      // Profile sync normally runs once per second and performs database reads.
      if ((message.type === 'profileImport' || message.type === 'profileProgress') &&
          !securityLimiter.attempt('profile-sync', player.pilotId, { limit: 8, windowMs: 1000 }, receivedAt).allowed) return;

      if (message.type === 'profileImport') {
        if (player.accountId || !player.profile.legacyImportPending ||
            !profileStore.getOrCreate(player.pilotId, player.displayName).legacyImportPending) {
          sendProfile(playerId, player.profile, undefined, undefined, undefined, true);
          return;
        }
        const profile = profileStore.importLegacy(player.pilotId, message.legacy!);
        if (player.hasRespawnTransform || playerJourneyAttempts.has(playerId) || player.aircraftType === 'fighter' ||
            (profile.selectedAircraft === 'fighter' && !ownsFirehawk(profile))) {
          sendProfile(playerId, profile, undefined, undefined, undefined, true);
          return;
        }
        // The first legacy hydration is also an explicit server-side profile
        // reconciliation. Keep the active player transform aligned with that
        // persisted selection before any later transform can be broadcast.
        player.aircraftType = player.tutorialMode ? 'trainer' : profile.selectedAircraft;
        player.health = maxHealthForAircraft(player.aircraftType, player);
        sendProfile(playerId, profile, undefined, undefined, undefined, player.tutorialMode);
        broadcastToCity(player.cityId, {
          type: 'playerState', playerId, health: player.health, lifeState: player.lifeState,
          position: player.position, rotation: player.rotation, aircraftType: player.aircraftType, equippedCosmetics: player.profile?.cosmetics?.equipped ?? {},
          cityId: player.cityId, displayName: player.publicAlias ?? player.displayName, boostActive: player.boostActive, maxHealth: maxHealthForAircraft(player.aircraftType, player),
        });
        return;
      }

      if (message.type === 'profileProgress') {
        // A snapshot is neither proof of progress nor permission to swap a plane mid-flight.
        if (player.aircraftType !== player.profile.selectedAircraft || player.hasRespawnTransform) {
          sendProfile(playerId, player.profile, undefined, undefined, undefined, true);
          return;
        }
        sendProfile(playerId, player.profile);
        return;
      }

      if (message.type === 'equipAircraft') {
        const requestId = message.equipRequestId;
        if (typeof requestId !== 'number' || !Number.isSafeInteger(requestId) || requestId <= 0) return;
        if ((player.aircraftType === 'fighter' || message.aircraftType === 'fighter') && playerJourneyAttempts.has(playerId)) {
          sendToPlayer(playerId, { type: 'equipRejected', equipRequestId: requestId, reason: 'FINISH OR LEAVE THE MISSION FIRST' });
          return;
        }
        if (journeyStore.activeSnapshot(player.pilotId, playerJourneyAttempts.get(playerId) ?? '')?.missionId === journeyDallas09.id) {
          sendToPlayer(playerId, { type: 'equipRejected', equipRequestId: requestId, reason: 'FINISH OR LEAVE THE MISSION FIRST' });
          return;
        }
        if(player.tutorialMode){sendToPlayer(playerId,{type:'equipRejected',equipRequestId:requestId,reason:'BLUEJAY IS LOCKED FOR TRAINING'});return;}
        if (requestId <= (player.lastEquipRequestId ?? 0)) {
          sendToPlayer(playerId, { type: 'equipRejected', equipRequestId: requestId, reason: 'AIRCRAFT REQUEST ALREADY HANDLED' });
          return;
        }
        player.lastEquipRequestId = requestId;
        // A selection is profile-owned, but equipping it is a physical airport
        // action.  Enforcing the same safe-ground predicate on the server
        // prevents mid-air health/speed swaps and keeps every client honest.
        if (player.lifeState !== 'alive' || !player.hasRespawnTransform || Date.now() - player.lastStateAt > 1500 || !groundedAtAirport(player)) {
          sendToPlayer(playerId, { type: 'equipRejected', equipRequestId: requestId, reason: 'STOP AT AN AIRPORT TO CHANGE AIRCRAFT' });
          return;
        }
        const previousAircraft = player.aircraftType;
        if (message.aircraftType === 'fighter') {
          const current = profileStore.consumeExpiredFighterTrial(player.pilotId)!;
          if (!ownsFirehawk(current) && current.fighterTrial.status !== 'active') {
            sendToPlayer(playerId, { type: 'equipRejected', equipRequestId: requestId, reason: 'START A TEST FLIGHT IN SOLO FREE FLY' });
            return;
          }
        }
        const profile = profileStore.equipAircraft(player.pilotId, message.aircraftType);
        if (!profile || profile.selectedAircraft !== message.aircraftType) {
          sendToPlayer(playerId, { type: 'equipRejected', equipRequestId: requestId, reason: 'AIRCRAFT LOCKED — CHOOSE AN OWNED AIRCRAFT' });
          return;
        }
        player.profile = profile;
        player.selectionRevision = (player.selectionRevision ?? 0) + 1;
        player.aircraftType = profile.selectedAircraft;
        player.trialFlight = player.aircraftType === 'fighter' && !ownsFirehawk(profile);
        if (previousAircraft !== player.aircraftType) recordAnalytics(playerId, 'aircraft_equipped');
        player.health = maxHealthForAircraft(player.aircraftType, player);
        sendProfile(playerId, profile, undefined, requestId);
        broadcastToCity(player.cityId, {
          type: 'playerState', playerId, health: player.health, lifeState: player.lifeState,
          position: player.position, rotation: player.rotation, aircraftType: player.aircraftType, equippedCosmetics: player.profile?.cosmetics?.equipped ?? {},
          cityId: player.cityId, displayName: player.publicAlias ?? player.displayName, boostActive: player.boostActive, maxHealth: maxHealthForAircraft(player.aircraftType, player),
        });
        return;
      }

      if (message.type === 'startFighterTrial') {
        if (!player.soloExploreMode || player.tutorialMode || player.competitiveFlight || playerJourneyAttempts.has(playerId)) {
          sendToPlayer(playerId, { type: 'fighterTrialResult', ok: false, reason: 'START A TEST FLIGHT IN SOLO FREE FLY' }); return;
        }
        if (player.lifeState !== 'alive' || !player.hasRespawnTransform || Date.now() - player.lastStateAt > 1500 || !groundedAtAirport(player)) {
          sendToPlayer(playerId, { type: 'fighterTrialResult', ok: false, reason: 'STOP AT AN AIRPORT TO START TEST FLIGHT' }); return;
        }
        const currentProfile = profileStore.getOrCreate(player.pilotId, player.profile.pilotName);
        const requested = reserveFighterTrial(currentProfile, playerTrialNetworkIds.get(playerId));
        if (!requested.ok) { sendToPlayer(playerId, { type: 'fighterTrialResult', ok: false, reason: requested.reason }); return; }
        const profile = profileStore.activateFighterTrial(player.pilotId);
        if (!profile || profile.fighterTrial.status !== 'active') return;
        player.profile = profile; player.aircraftType = 'fighter'; player.health = maxHealthForAircraft('fighter', player);
        player.trialFlight = true;
        player.selectionRevision = (player.selectionRevision ?? 0) + 1;
        sendProfile(playerId, profile);
        recordAnalytics(playerId, 'fighter_trial_started', { metadata: { cityId: player.cityId } });
        sendToPlayer(playerId, { type: 'fighterTrialResult', ok: true, reason: 'FIREHAWK TEST FLIGHT STARTED' });
        return;
      }

      if (message.type === 'fighterTrialBoundary') {
        if (player.profile.fighterTrial.status === 'active') finishExpiredTrial(playerId, player, Date.now());
        return;
      }

      if (message.type === 'purchaseAircraft') {
        const requestId = message.purchaseRequestId;
        if (typeof requestId !== 'number' || !Number.isSafeInteger(requestId) || requestId <= 0) return;
        const previouslyOwned = new Set(player.profile.unlockedAircraft);
        const result = profileStore.purchaseAircraft(player.pilotId, message.aircraftType);
        if (result.profile) { player.profile = result.profile; sendProfile(playerId, result.profile); }
        if (result.ok && result.profile && typeof message.aircraftType === 'string' && !previouslyOwned.has(message.aircraftType as AircraftType) && result.profile.unlockedAircraft.includes(message.aircraftType as AircraftType)) {
          const context = analyticsContexts.get(playerId);
          if (context) analyticsStore.recordEvent({ ...context, cityId: player.cityId, aircraftType: message.aircraftType }, 'aircraft_unlocked', { source: 'credits' });
        }
        sendToPlayer(playerId, { type: 'aircraftPurchaseResult', purchaseRequestId: requestId, aircraftType: message.aircraftType, ok: result.ok, reason: result.reason });
        return;
      }

      if (message.type === 'purchaseCosmetic' && typeof message.cosmeticId === 'string') {
        const limit = limitedBy('cosmetic-purchase-pilot', player.pilotId, securityLimits.cosmeticPurchasePilot);
        if (limit.limited) {
          sendToPlayer(playerId, { type: 'cosmeticResult', action: 'purchase', cosmeticId: message.cosmeticId, ok: false, reason: rateLimitMessage });
          return;
        }
        const result: ReturnType<typeof profileStore.purchaseCosmetic> = message.currency === 'SKY_TOKENS' && !player.accountId
          ? { ok: false, reason: 'SKY TOKEN UNLOCKS UNAVAILABLE' }
          : profileStore.purchaseCosmetic(player.pilotId, message.cosmeticId, message.currency ?? 'CREDITS');
        if (result.profile) { player.profile = result.profile; sendProfile(playerId, result.profile); }
        if (result.purchased) recordAnalytics(playerId, 'cosmetic_unlocked', { source: message.cosmeticId,
          metadata: { currency: message.currency === 'SKY_TOKENS' ? 'sky_tokens' : 'credits' } });
        if (result.ok && result.profile && result.firehawkTokensSpent)
          recordTokenAircraftUnlock(request, result.profile, 'fighter', result.firehawkTokensSpent, 'cosmetic');
        sendToPlayer(playerId, { type: 'cosmeticResult', action: 'purchase', cosmeticId: message.cosmeticId, ok: result.ok, reason: result.reason });
        return;
      }
      if (message.type === 'seasonRewardClaim' && typeof message.rewardId === 'string') {
        const result=profileStore.claimSeasonReward(player.pilotId,player.cityId,message.rewardId);
        if(result.profile) sendProfile(playerId,result.profile,undefined,undefined,result.ok?'Season Reward Claimed':result.reason);
        return;
      }
      if (message.type === 'weeklyEventRewardClaim' && typeof message.weeklyEventId === 'string') {
        const result=profileStore.claimWeeklyEventReward(player.pilotId,player.cityId,message.weeklyEventId);
        if(result.profile) sendProfile(playerId,result.profile,undefined,undefined,result.ok?'Weekly Event Reward Claimed':result.reason);
        if(result.ok) recordAnalytics(playerId,'weekly_event_reward_claimed',{source:player.cityId});
        return;
      }
      if(message.type==='intercityRouteStart'){sendToPlayer(playerId,{type:'intercityRouteResult',ok:false,reason:'FLY THROUGH THE INTERCITY GATE'});return;}
      if (message.type === 'equipCosmetic' && typeof message.cosmeticId === 'string') {
        const result = profileStore.equipCosmetic(player.pilotId, message.cosmeticId);
        if (result.profile) {
          player.profile = result.profile; sendProfile(playerId, result.profile);
          broadcastToCity(player.cityId, { type: 'cosmeticChanged', playerId, equipped: result.profile.cosmetics.equipped });
        }
        if (result.ok) recordAnalytics(playerId, 'cosmetic_equipped', { source: message.cosmeticId });
        sendToPlayer(playerId, { type: 'cosmeticResult', action: 'equip', cosmeticId: message.cosmeticId, ok: result.ok, reason: result.reason });
        return;
      }

      if (message.type === 'redeemTesterCode') {
        const previouslyOwned = player.profile.unlockedAircraft.includes('fighter');
        const result = redeemTesterCode(player.pilotId, message.testerCode, playerClientIps.get(playerId) ?? 'unknown');
        if (result.profile) { player.profile = result.profile; sendProfile(playerId, result.profile); }
        if (result.ok && result.profile?.unlockedAircraft.includes('fighter') && !previouslyOwned) {
          const context = analyticsContexts.get(playerId);
          if (context) analyticsStore.recordEvent({ ...context, cityId: player.cityId, aircraftType: 'fighter' }, 'aircraft_unlocked', { source: 'tester_code' });
        }
        sendToPlayer(playerId, { type: 'testerCodeResult', ok: result.ok, reason: result.reason });
        return;
      }

      if (message.type === 'profileReward') {
        // The old client-generated Contracts path is retired. Never accept a
        // browser-originated Credits claim as a mission completion.
        return;
      }

      if (message.type === 'missionAccept') {
        if (player.tutorialMode || playerJourneyAttempts.has(playerId)) return;
        if (typeof message.missionId !== 'string') return;
        if (stabilityDiagnosticsEnabled && process.env.AIRPORT_CHAOS_MISSION_DEBUG === '1') console.log('[mission-accept]', { replace: message.replaceMission === true, expected: Boolean(message.expectedAttemptId), active: Boolean(profileStore.missionState(player.pilotId, player.cityId)?.active) });
        const definition = missionForCity(player.cityId, message.missionId);
        if (!definition) return;
        const unavailableReason = missionAcceptanceUnavailableReason(playerId, player, definition);
        if (unavailableReason) {
          sendToPlayer(playerId, { type: 'missionResult', ok: false, missionId: definition.id, reason: unavailableReason });
          return;
        }
        const hunter = definition.type === 'assignedHunter'
          ? [...players.entries()]
            .filter(([, candidate]) => candidate.cityId === player.cityId && candidate.isBot && candidate.bot?.personality === 'hunter' &&
              !candidate.bot.journeyAttemptId && candidate.lifeState === 'alive')
            .sort((a, b) => Math.hypot(a[1].position.x - player.position.x, a[1].position.z - player.position.z) - Math.hypot(b[1].position.x - player.position.x, b[1].position.z - player.position.z))[0]
          : undefined;
        const result = profileStore.acceptMission(player.pilotId, player.cityId, definition.id, message.replaceMission === true,
          typeof message.expectedAttemptId === 'string' ? message.expectedAttemptId : undefined);
        if (!result.ok) {
          sendToPlayer(playerId, { type: 'missionResult', ok: false, missionId: definition.id, reason: result.reason, confirmationRequired: result.confirmationRequired });
          return;
        }
        let profile = result.profile!;
        const acceptedAttempt = profile.missions[player.cityId]?.active;
        if (acceptedAttempt) {
          const initialized = initializeMissionAttempt(definition, acceptedAttempt, {
            at: Date.now(),
            alive: player.lifeState === 'alive',
            connected: hasOpenPlayerSocket(playerId),
            airborne: Boolean(landingFlightState.get(playerId)?.airborne),
            heading: player.rotation.y,
            x: player.position.x,
            z: player.position.z,
            altitudeMeters: Math.max(0, player.position.y - botTerrainHeight(player.cityId, player.position.x, player.position.z)),
          });
          if (hunter) initialized.targetId = hunter[0];
          profile = profileStore.updateMissionAttempt(player.pilotId, player.cityId, initialized) ?? profile;
        }
        sendProfile(playerId, profile);
        if (stabilityDiagnosticsEnabled && process.env.AIRPORT_CHAOS_MISSION_DEBUG === '1') console.log('[mission-issued]', Boolean(profile.missions[player.cityId]?.active));
        sendToPlayer(playerId, { type: 'missionResult', ok: true, missionId: definition.id, attemptId: profile.missions[player.cityId]?.active?.attemptId });
        // Existing server ownership counts on the accepted attempt immediately;
        // no new capture event is required to initialize its checklist/timer.
        tickMissions(Date.now());
        return;
      }

      if (message.type === 'missionAbandon') {
        const missionCityId = message.missionCityId === 'dallas' || message.missionCityId === 'milwaukee'
          ? message.missionCityId : player.cityId;
        const profile = profileStore.abandonMission(player.pilotId, missionCityId,
          typeof message.expectedAttemptId === 'string' ? message.expectedAttemptId : undefined);
        if (profile) sendProfile(playerId, profile);
        return;
      }

      if (message.type === 'chaosAction') {
        const now = Date.now();
        if (!progressionEnabled(player) || player.lifeState !== 'alive' || !player.hasRespawnTransform ||
            now - player.lastAcceptedTransformAt > combatTransformFreshMs) return;
        if (message.action === 'stunt' && player.stuntEvidence?.request(now)) registerChaosAction(playerId, 'stunt', now);
        if (message.action === 'nearMiss') player.nearMissRequestAt = now;
        return;
      }

      if (message.type === 'landingIntent') {
        validateAndRecordLanding(playerId, player, message.airportId, message.telemetry);
        return;
      }

      if (message.type === 'challengeStart') { if (!playerJourneyAttempts.has(playerId)) startSkyChallenge(playerId, player, message.challengeId); return; }
      if (message.type === 'challengeGate') { if (!playerJourneyAttempts.has(playerId)) requestSkyChallengeGate(playerId, player, message.challengeId, message.gateIndex); return; }
      if (message.type === 'transportReady') {
        const id=playerJourneyAttempts.get(playerId);
        const a=id?journeyStore.activeSnapshot(player.pilotId,id):undefined;
        if (id && message.attemptId === id && a?.status === 'APPROACH' &&
            (a.missionId===journeyDallas07.id || a.missionId===journeyDallas08.id || a.missionId===journeyDallas09.id || a.missionId===journeyDallas10.id || a.missionId===journeyDallas11.id || a.missionId===journeyDallas12.id)) {
          transportReady.add(id);
          if (journeyCountdownComplete.has(id) && !pausedJourneyAttempts.has(id))
            startReadyJourneyEncounter(playerId, player, id, a, Date.now());
        }
        return;
      }
      if (message.type === 'journeyCountdownComplete') {
        const id = playerJourneyAttempts.get(playerId);
        const attempt = id ? journeyStore.activeSnapshot(player.pilotId, id) : undefined;
        if (message.attemptId === id && (attempt?.status === 'APPROACH' || attempt?.status === 'RACING') && !pausedJourneyAttempts.has(id!)) {
          if (player.aircraftType === 'fighter' && trialExpired(player.profile, Date.now()) && attempt.status !== 'RACING') return;
          releaseTrialControls(playerId, player, Date.now());
          journeyCountdownComplete.add(id!);
          if (attempt.status === 'APPROACH') {
            const now = Date.now();
            const started = journeyStore.startCoinHunt(player.pilotId, id!, now)
              ?? journeyStore.startSharpshooter(player.pilotId, id!, now)
              ?? journeyStore.startAirportHop(player.pilotId, id!, now)
              ?? journeyStore.startTerritoryCapture(player.pilotId, id!, now)
              ?? journeyStore.startRookieRush(player.pilotId, id!, now)
              ?? journeyStore.startTimedGateClock(player.pilotId, id!, now)
              ?? journeyStore.startFirstContact(player.pilotId, id!, now)
              ?? journeyStore.startDoubleThreat(player.pilotId, id!, now);
            if (started) {
              completeDominationDepartures(playerId, started);
              sendJourneyState(playerId, started);
            } else {
              startReadyJourneyEncounter(playerId, player, id!, attempt, now);
            }
          }
        }
        return;
      }
      if (message.type === 'journeyCrash') {
        // The intro and start countdown have not produced a gameplay transform yet.
        if (player.hasRespawnTransform) failPlayerJourney(playerId, 'CRASHED');
        return;
      }

      if (message.type === 'chaosQa') {
        runChaosQaCommand(player, message.action, message.qaEvent);
        return;
      }

      if (message.type === 'lock') {
        // Target IDs/aim coordinates are hints at most; selection and the
        // bounded moving aim are computed entirely from authoritative state.
        updateAssistedAim(playerId, player, Date.now(), message.aimHorizontal, message.aimVertical);
        return;
      }

      if (message.type === 'fire') {
        if (player.aircraftType === 'fighter' && player.profile.fighterTrial.status === 'pending') return;
        const captureAttempt=playerJourneyAttempts.get(playerId);
        if (captureAttempt) {
          const attempt = journeyStore.activeSnapshot(player.pilotId,captureAttempt);
          if (attempt && journeyCompetitiveCaptureMission(attempt.missionId) && (attempt.status !== 'RACING' || attempt.pausedAt !== null || Date.now() >= attempt.deadlineAt!)) return;
        }
        const now = Date.now();
        if (playerJourneyRunwayPrep.has(playerId)) return;
        const firingAttemptId = playerJourneyAttempts.get(playerId);
        const firingAttempt = firingAttemptId ? journeyStore.activeSnapshot(player.pilotId, firingAttemptId) : undefined;
        if((firingAttempt && journeySharpshooterMission(firingAttempt.missionId))&&(firingAttempt.status!=='RACING'||firingAttempt.pausedAt!==null||now>=firingAttempt.deadlineAt!))return;
        if (((firingAttempt?.missionId===journeyDallas19.id||firingAttempt?.missionId===journeyDallas25.id||firingAttempt?.missionId===journeyDallas21.id||firingAttempt?.missionId===journeyDallas22.id||firingAttempt?.missionId===journeyDallas23.id)||firingAttempt?.missionId===journeyDallas20.id || firingAttempt?.missionId === journeyDallas07.id || firingAttempt?.missionId === journeyDallas08.id || firingAttempt?.missionId === journeyDallas09.id || firingAttempt?.missionId === journeyDallas10.id || firingAttempt?.missionId === journeyDallas11.id || firingAttempt?.missionId === journeyDallas12.id) &&
          (firingAttempt.status !== 'RACING' || now - player.lastAcceptedTransformAt > combatTransformFreshMs)) return;
        if((firingAttempt?.missionId===journeyDallas13.id || firingAttempt?.missionId===journeyDallas14.id || firingAttempt?.missionId===journeyDallas17.id || firingAttempt?.missionId===journeyDallas18.id || firingAttempt?.missionId===journeyDallas07.id || firingAttempt?.missionId===journeyDallas08.id || firingAttempt?.missionId===journeyDallas09.id || firingAttempt?.missionId===journeyDallas10.id || firingAttempt?.missionId===journeyDallas11.id || firingAttempt?.missionId===journeyDallas12.id) && (firingAttempt.deadlineAt===null||now>=firingAttempt.deadlineAt))return;
        const sharedDeadline = pilotFireDeadlines.get(player.pilotId);
        if (sharedDeadline !== undefined && sharedDeadline > (player.nextPlayerFireAt ?? 0)) player.nextPlayerFireAt = sharedDeadline;
        const blocked = fireBlockReason(player, now);
        if (blocked) {
          logFireBlocked(playerId, blocked, now);
          return;
        }
        const clientShotId = typeof message.clientShotId === 'string' && message.clientShotId.length <= 80
          ? message.clientShotId
          : undefined;
        // Preserve current replay protection around the restored assisted-hit path.
        if (clientShotId && player.recentShotIds?.has(clientShotId)) return;
        if (clientShotId) {
          const ids = player.recentShotIds ??= new Set<string>();
          ids.add(clientShotId);
          if (ids.size > 128) ids.delete(ids.values().next().value!);
        }
        const requestedTargetId = typeof message.targetId === 'string' ? message.targetId : undefined;
        const fireTransform = validFireTransform(player, message.transform);
        const shotAim = validatedShotAim(player, message.aimSample, now);
        if (!shotAim || now-player.lastAcceptedTransformAt > combatTransformFreshMs) {
          if (clientShotId) sendToPlayer(playerId,{type:'shotRejected',clientShotId});
          return;
        }
        const assisted = requestedTargetId && requestedTargetId === player.lockedTargetId
          ? createAssistedShot(playerId, player, requestedTargetId, clientShotId, fireTransform, shotAim)
          : false;
        if (requestedTargetId && !assisted && !players.get(requestedTargetId)?.bot?.journeyRearGuardEscort) {
          logLockShotReject(
            playerId,
            player,
            requestedTargetId,
            fireTransform,
            requestedTargetId === player.lockedTargetId ? 'lock_geometry' : 'stale_lock',
            now,
          );
        }
        if (!assisted && !createProjectile(playerId, player, clientShotId, fireTransform, shotAim)) {
          logFireBlocked(playerId, 'invalid_state_or_projectile_cap', now);
          if (clientShotId) sendToPlayer(playerId, { type: 'shotRejected', clientShotId });
          return;
        }
        // Charge exactly once, including a failed lock followed by a ballistic shot.
        recordPlayerShot(player, now);
        if (!assisted) {
          const lockedTarget = currentLockedTarget(playerId, player, player.lockedTargetId, now, fireTransform);
          if (lockedTarget && player.lockedTargetId) sendIncomingFire(player.lockedTargetId, playerId);
        }
        return;
      }

      if (message.type === 'eventJoin') {
        if (player.tutorialMode) return;
        joinDynamicEvent(playerId, player, typeof message.eventId === 'string' ? message.eventId : undefined);
        return;
      }

      if (message.type === 'pvpChallengeInvite') {
        if (player.tutorialMode || !cityCapabilities(player.cityId)?.competitiveEnabled) return;
        if (typeof message.opponentId !== 'string' || challengeForPlayer(playerId)) return;
        const opponent = players.get(message.opponentId);
        const mode = message.mode === 'airportSprint' ? 'airportSprint' : message.mode === 'dogfight' ? 'dogfight' : undefined;
        if (!mode || !isHumanPilot(opponent) || opponent.tutorialMode || opponent.cityId !== player.cityId ||
            opponent.pilotId === player.pilotId || player.skyDuelMode || !sameCombatContext(player, opponent) ||
            playerSockets.socketFor(message.opponentId)?.readyState !== WebSocket.OPEN || challengeForPlayer(message.opponentId)) return;
        const destination = mode === 'airportSprint' && typeof message.destinationAirportId === 'string' ? airportForCity(player.cityId, message.destinationAirportId) : undefined;
        if (mode === 'airportSprint' && !destination) return;
        if (mode === 'airportSprint') {
          const challengerAirport = groundedAtAirport(player)?.id;
          const opponentAirport = groundedAtAirport(opponent)?.id;
          if (!challengerAirport || challengerAirport !== opponentAirport || destination?.id === challengerAirport) return;
        }
        const challenge: PvpChallenge = { id: randomUUID(), mode, challengerId: playerId, opponentId: message.opponentId, cityId: player.cityId, destinationAirportId: destination?.id, status: 'pending', expiresAt: Date.now() + 30_000 };
        pvpChallenges.set(challenge.id, challenge);
        sendToPlayer(message.opponentId, { type: 'pvpChallengeInvite', challenge });
        sendToPlayer(playerId, { type: 'pvpChallengeState', challenge });
        recordAnalytics(playerId, 'pvp_challenge_sent', { metadata: { mode } }); return;
      }
      if (message.type === 'pvpChallengeResponse') {
        if (!cityCapabilities(player.cityId)?.competitiveEnabled) return;
        const challenge = typeof message.challengeId === 'string' ? pvpChallenges.get(message.challengeId) : undefined;
        if (!challenge || challenge.opponentId !== playerId || challenge.status !== 'pending' || Date.now() > challenge.expiresAt) return;
        if (message.accept !== true) { pvpChallenges.delete(challenge.id); for (const id of [challenge.challengerId, challenge.opponentId]) sendToPlayer(id, { type: 'pvpChallengeCancelled', challengeId: challenge.id }); return; }
        challenge.status = 'countdown'; challenge.startsAt = Date.now() + 3_000; challenge.expiresAt = challenge.startsAt + (challenge.mode === 'dogfight' ? 300_000 : 480_000);
        deployment.later(() => { if (pvpChallenges.get(challenge.id) === challenge) { challenge.status = 'active'; for (const id of [challenge.challengerId, challenge.opponentId]) sendToPlayer(id, { type: 'pvpChallengeState', challenge }); } }, 3_000);
        for (const id of [challenge.challengerId, challenge.opponentId]) sendToPlayer(id, { type: 'pvpChallengeState', challenge });
        recordAnalytics(playerId, 'pvp_challenge_accepted', { metadata: { mode: challenge.mode } }); return;
      }

      if (message.type === 'collision') {
        if (typeof message.targetId === 'string') applyAircraftCollision(playerId, message.targetId, Date.now());
        return;
      }

      if (message.type === 'respawn') {
        if(recoverCoinHunt(playerId))return;
        failPlayerJourney(playerId, 'CRASHED');
        const boundaryProfile = profileStore.consumeExpiredFighterTrial(player.pilotId)!;
        resetHumanToSafeRunway(playerId, player, boundaryProfile, Date.now());
        return;
      }

      if (message.type !== 'state' || !message.position || !message.rotation) return;
      if (message.stateSequence !== undefined && (!Number.isSafeInteger(message.stateSequence) ||
        (message.stateSequence as number) <= (player.acceptedStateSequence ?? -1))) return;

      const stateNow = Date.now();
      const journeyAttemptId = playerJourneyAttempts.get(playerId);
      // The intro can establish the spawn pose once. Travel and rewards must
      // wait until the server has handled GO, even if a client withholds it.
      if (journeyAttemptId && player.hasRespawnTransform && !journeyCountdownComplete.has(journeyAttemptId) &&
          journeyStore.activeSnapshot(player.pilotId, journeyAttemptId)?.status === 'APPROACH') return;
      if (!Number.isFinite(message.position.x) || !Number.isFinite(message.position.y) || !Number.isFinite(message.position.z) ||
          !Number.isFinite(message.rotation.x) || !Number.isFinite(message.rotation.y) || !Number.isFinite(message.rotation.z)) {
        logTransformReject(playerId, player, 'MALFORMED', Infinity, 0, stateNow);
        return;
      }

      // Preserve fast aircraft velocity for interpolation, pursuit and swept
      // hits instead of truncating every aircraft at the old 300m/s limit.
      const envelope = gameplayFlightEnvelope(player);
      const elapsedMs = stateNow - player.lastAcceptedTransformAt;
      const validation = validateClientTransform(
        player.lastAcceptedPosition, message.position, elapsedMs,
        envelope, boostJitterAllowance(envelope, elapsedMs), player.portalTransit?undefined:transformWorldBounds[player.cityId],
      );
      const firstValidTransform = !player.hasRespawnTransform;
      const rotationValidation = validateClientRotation(
        player.rotation, message.rotation, stateNow - player.lastAcceptedTransformAt, envelope,
      );
      const traveled = Math.hypot(
        message.position.x - player.lastAcceptedPosition.x,
        message.position.y - player.lastAcceptedPosition.y,
        message.position.z - player.lastAcceptedPosition.z,
      );
      // A discontinuity is trusted only while the server has put this player
      // into its spawn lifecycle, at the server-selected runway or tutorial approach.
      if ((!validation.accepted && (!firstValidTransform || validation.reason === 'WORLD_BOUNDS')) || (firstValidTransform && traveled > 250)) {
        const reason = validation.accepted ? 'SPAWN_MISMATCH' : validation.reason;
        logTransformReject(playerId, player, reason, traveled, validation.accepted ? 250 : validation.allowedDistance, stateNow);
        return;
      }
      if (!firstValidTransform && !rotationValidation.accepted) {
        logTransformReject(playerId, player, rotationValidation.reason, rotationValidation.angularDistance, rotationValidation.allowedAngularDistance, stateNow);
        return;
      }
      if (player.aircraftType === 'fighter' && player.profile.fighterTrial.status === 'pending') {
        // Solo Free Fly has no countdown. An accepted ready transform or the
        // first real movement releases controls. A withheld hint cannot buy time.
        if (player.soloExploreMode && (message.trialControlsReady === true || (!firstValidTransform && traveled > 0)))
          releaseTrialControls(playerId, player, stateNow);
        else if (!firstValidTransform && traveled > 0) return;
      }
      const previousInput = player.lastBoostInputMs ?? 0;
      const input = typeof message.boostInputMs === 'number' && Number.isSafeInteger(message.boostInputMs)
        && message.boostInputMs >= previousInput ? message.boostInputMs : previousInput;
      const boost = validateBoost(player.boostReserve, envelope, elapsedMs,
        firstValidTransform ? 0 : traveled, message.boostActive === true, input - previousInput);
      if (!boost) {
        logTransformReject(playerId, player, 'BOOST_BUDGET', traveled, envelope.maxSpeed * validation.elapsedSeconds, stateNow);
        return;
      }
      const flightMs = acceptedFlightMs(elapsedMs, firstValidTransform);
      const stateSeconds = validation.accepted ? validation.elapsedSeconds : Math.max(0.05, (stateNow - player.lastAcceptedTransformAt) / 1000);
      const nextVelocity = firstValidTransform || !validation.accepted ? { x: 0, y: 0, z: 0 } : validation.velocity;
      const velocityLength = Math.hypot(nextVelocity.x, nextVelocity.y, nextVelocity.z);
      const velocityCap = boostVelocityCap(envelope, boost);
      if (player.airAssaultId) player.airAssaultTurnRate = assaultObservedTurn(player.velocity, nextVelocity, stateSeconds, envelope.yawRate);
      player.velocity = velocityLength > velocityCap
        ? { x: nextVelocity.x / velocityLength * velocityCap, y: nextVelocity.y / velocityLength * velocityCap, z: nextVelocity.z / velocityLength * velocityCap }
        : nextVelocity;
      const previousAcceptedPosition = player.lastAcceptedPosition;
      const previousAcceptedRotation = player.rotation;
      player.lastStateAt = stateNow;
      player.position = { x: message.position.x, y: message.position.y, z: message.position.z };
      player.lastAcceptedPosition = { ...player.position };
      player.lastAcceptedTransformAt = stateNow;
      if (typeof message.stateSequence === 'number') player.acceptedStateSequence = message.stateSequence;
      player.rotation = { x: message.rotation.x, y: message.rotation.y, z: message.rotation.z };
      player.boostReserve = boost;
      player.lastBoostInputMs = input;
      player.boostActive = message.boostActive === true && boost.charge > 0.05;
      const checkpoint = portalFlights.get(playerId);
      if (checkpoint) checkpoint.boostReserve = boost;
      if(player.portalTransit){
        const f=portalFlights.get(playerId);if(f&&!['COMMITTED','ARRIVED'].includes(f.phase)){f.pose={position:{...player.position},rotation:{...player.rotation},velocity:{...player.velocity}};f.updatedAt=stateNow;if(stateNow-(player.portalPersistAt??0)>500){portalStore.save(f);player.portalPersistAt=stateNow;}}
        return;
      }
      const gate=player.freeFlyMode?portalGate(player.cityId):undefined;
      if(!firstValidTransform&&gate&&sweptPortalCrossing(gate,previousAcceptedPosition,player.position)&&landingFlightState.get(playerId)?.airborne)player.portalCrossedAt=stateNow;
      if(checkpoint&&['ARRIVED','CANCELLED'].includes(checkpoint.phase)&&stateNow-(player.portalPersistAt??0)>1000){checkpoint.pose={position:{...player.position},rotation:{...player.rotation},velocity:{...player.velocity}};checkpoint.health=player.health;checkpoint.updatedAt=stateNow;portalStore.save(checkpoint);player.portalPersistAt=stateNow;}
      // Transform packets never equip aircraft. Explicit equipAircraft above
      // is the only selection path accepted by the server profile.
      player.hasRespawnTransform = true;
      if (player.skyDuelMatchId && velocityLength >= 10 && player.lifeState === 'alive') {
        const session = skyDuelSessions.get(player.skyDuelMatchId);
        if (session?.phase === 'active') {
          if (session.playerA === playerId) session.activeMsA += flightMs;
          else if (session.playerB === playerId) session.activeMsB += flightMs;
        }
      }
      if (isHumanPilot(player) && progressionEnabled(player) && !player.skyDuelMode && !player.tutorialMode &&
        stateNow - (player.lastDiscoveryCheckAt ?? 0) >= 500) {
        player.lastDiscoveryCheckAt = stateNow;
        const altitude = player.position.y - botTerrainHeight(player.cityId, player.position.x, player.position.z);
        for (const location of cityDiscoveries[player.cityId]) {
          if ((player.profile.discoveries[player.cityId] ?? []).includes(location.id)) continue;
          if (location.timePreset && location.timePreset !== player.timePreset ||
            altitude < location.minAltitude || altitude > location.maxAltitude ||
            Math.hypot(player.position.x - location.x, player.position.z - location.z) > location.radius) continue;
          const discovery = profileStore.recordVerifiedDiscovery(player.pilotId, player.cityId, location.id, stateNow);
          if (!discovery) continue;
          sendProfile(playerId, discovery.profile, undefined, undefined, 'Discovery');
          reportPilotXp(playerId, 'DISCOVERY', discovery.xp, stateNow);
          recordObjectiveActivity(playerId, 'discovery');
          recordAnalytics(playerId, 'city_discovery_found', { source: location.id }, stateNow);
          break;
        }
      }
      const flight = landingFlightState.get(playerId);
      const wasAirborne = Boolean(flight?.airborne);
      if (!flight) landingFlightState.set(playerId, { baselineY: player.position.y, airborne: false });
      else if (player.position.y >= flight.baselineY + 8) flight.airborne = true;
      let speedScale = 1;
      if (flight?.airborne) {
        speedScale = scoringSpeedScale(flight.sampleMs, flight.sampleDistance, elapsedMs, traveled);
        flight.sampleMs = firstValidTransform ? undefined : elapsedMs;
        flight.sampleDistance = traveled;
      }
      if (firstValidTransform || !progressionEnabled(player) || player.lifeState !== 'alive') {
        player.stuntEvidence = undefined;
        player.nearMissRequestAt = undefined;
      } else if (elapsedMs > 1500) {
        player.stuntEvidence?.interruptMotion();
        player.nearMissRequestAt = undefined;
      } else if (flight?.airborne) {
        const evidence = player.stuntEvidence ??= new StuntEvidence();
        const altitude = player.position.y - (botTerrainHeight(player.cityId, player.position.x, player.position.z) + aircraftGroundOffset);
        const delta = Math.max(0, elapsedMs / 1000);
        const speed = Math.min(velocityLength * speedScale, velocityCap);
        if (evidence.update(stateNow, { position: player.position, delta, altitude, airborne: altitude > 0,
          maxSpeed: envelope.maxSpeed, stallSpeed: envelope.stallSpeed, speed, roll: player.rotation.z,
          verticalSpeed: player.velocity.y, aircraftType: gameplayAircraftType(player) }))
          registerChaosAction(playerId, 'stunt', stateNow);

        // Evaluate a claimed close pass once against the next accepted segment.
        if (player.nearMissRequestAt !== undefined && stateNow - player.nearMissRequestAt <= combatTransformFreshMs &&
            velocityLength >= envelope.stallSpeed && !runwayOrTaxiSpawnArea(player)) {
          for (const [id, peer] of players) {
            if (id === playerId || peer.cityId !== player.cityId || peer.lifeState !== 'alive' || peer.tutorialMode ||
                !peer.hasRespawnTransform || peer.entityType !== 'player' || stateNow - peer.lastStateAt > combatTransformFreshMs ||
                !sameCombatContext(player, peer) || focusedBotInteractionExcluded(playerId, player, id, peer) || runwayOrTaxiSpawnArea(peer)) continue;
            if (nearMissCrossing(previousAcceptedPosition, player.position, peer.position, peer.velocity, delta, gameplayAircraftType(peer))) {
              registerChaosAction(playerId, 'nearMiss', stateNow);
              break;
            }
          }
        }
        player.nearMissRequestAt = undefined;
      }
      const currentJourney = journeyAttemptId ? journeyStore.activeSnapshot(player.pilotId, journeyAttemptId) : undefined;
      if (capacity && !firstValidTransform && traveled > 0 && player.lifeState === 'alive') {
        if (journeyAttemptId && journeyCountdownComplete.has(journeyAttemptId) && !pausedJourneyAttempts.has(journeyAttemptId) &&
            (currentJourney?.status === 'RACING' || currentJourney?.status === 'APPROACH')) capacity.moved(socket, 'missions', stateNow);
        else if (airAssaultEncounters.get(playerId)?.canFight()) capacity.moved(socket, 'air-assault', stateNow);
        else if (player.skyDuelMatchId && !player.skyDuelPractice && skyDuelSessions.get(player.skyDuelMatchId)?.phase === 'active')
          capacity.moved(socket, 'sky-duel', stateNow);
        else if (player.freeFlyMode === 'free-fly' && isPublicCityActor(playerId, player)) capacity.moved(socket, 'free-fly', stateNow);
      }
      if (firstValidTransform && journeyAttemptId && currentJourney?.status === 'APPROACH' &&
          journeyCountdownComplete.has(journeyAttemptId) && !pausedJourneyAttempts.has(journeyAttemptId)) {
        startReadyJourneyEncounter(playerId, player, journeyAttemptId, currentJourney, stateNow);
      }
      const challenge = activeChallenges.get(playerId);
      if (challenge?.gateRequestedAt !== undefined && !firstValidTransform && flight?.airborne && elapsedMs <= 1_500)
        passSkyChallengeGate(playerId, player, challenge, previousAcceptedPosition, previousAcceptedRotation, stateNow);
      if (flight?.pendingLanding) {
        const intent = flight.pendingLanding;
        flight.pendingLanding = undefined;
        if (!firstValidTransform && wasAirborne && elapsedMs <= 1_500 && stateNow - intent.at <= 1_500)
          validateAndRecordLanding(playerId, player, intent.airportId, intent.telemetry, previousAcceptedPosition, previousAcceptedRotation, speedScale);
      }
      if (journeyAttemptId && wasAirborne) {
        const active = currentJourney;
        if ((active?.missionId === journeyDallasAirportHop01.id || active?.missionId === journeyDallas24.id && active.legendaryPhase === 'LANDING') && active.status === 'RACING') {
          const aircraft = gameplayFlightEnvelope(player);
          for (const airport of cityAirports.dallas) {
            const runwayElevation = dallasAirportElevations.get(airport.id);
            if (runwayElevation === undefined) continue;
            const touchdown = observedChampionshipTouchdown(previousAcceptedPosition, player.position, player.velocity, previousAcceptedRotation,
              airport, runwayElevation + aircraftGroundOffset, { speed: aircraft.safeLandingSpeed, descent: aircraft.safeDescentRate, tilt: aircraft.landingTilt }, speedScale);
            if (touchdown) {
              championshipTouchdowns.set(playerId, { attemptId: journeyAttemptId, approachCycle: active.approachCycle, airportId: airport.id, telemetry: touchdown, at: stateNow });
              break;
            }
          }
        }
      }
      if(journeyAttemptId && !firstValidTransform && player.lifeState==='alive' && flight?.airborne &&
          currentJourney?.missionId===journeyDallasCoinHunt01.id && journeyCountdownComplete.has(journeyAttemptId)) {
        const collected=journeyStore.collectCoins(player.pilotId,journeyAttemptId,previousAcceptedPosition,player.position,stateNow,boost);
        if(collected){
          sendJourneyState(playerId,collected);
          if(collected.status==='COMPLETED')sendProfile(playerId,profileStore.getOrCreate(player.pilotId,player.displayName),undefined,undefined,journeyDallasCoinHunt01.name);
        }
      }
      if (journeyAttemptId && (player.lifeState === 'alive' || (currentJourney?.missionId === journeyDallas01.id || currentJourney?.missionId === journeyDallas02.id || currentJourney?.missionId === journeyDallas03.id || currentJourney?.missionId === journeyDallas04.id || currentJourney?.missionId === journeyDallas05.id || currentJourney?.missionId === journeyDallas06.id) &&
        player.lifeState === 'respawning') && !firstValidTransform && flight?.airborne) {
        const active = currentJourney;
        const tookOffFromMissionAirport = active?.missionId === journeyDallasTwinHunters01.id ? true : active?.missionId === journeyDallas18.id || active?.missionId === journeyDallas17.id || active?.missionId===journeyDallas16.id ? playerJourneyLoveTakeoff.has(playerId) : active?.missionId === journeyDallas07.id || active?.missionId === journeyDallas08.id || active?.missionId === journeyDallas09.id || active?.missionId === journeyDallas10.id || active?.missionId === journeyDallas11.id || active?.missionId === journeyDallas12.id ? true
          : active?.missionId === journeyDallas01.id || active?.missionId === journeyDallas02.id || active?.missionId === journeyDallas03.id || active?.missionId === journeyDallas04.id || active?.missionId === journeyDallas05.id || active?.missionId === journeyDallas06.id || active?.missionId === journeyDallas11.id || (active?.missionId===journeyDallas19.id||active?.missionId===journeyDallas25.id||active?.missionId===journeyDallas21.id||active?.missionId===journeyDallas22.id||active?.missionId===journeyDallas23.id) ? true
          : active?.missionId === journeyDallas08.id || active?.missionId === journeyDallas12.id || active?.missionId === journeyDallas14.id || active?.missionId === journeyDallas16.id || active?.missionId === journeyDallas20.id || active?.missionId === journeyDallas21.id || active?.missionId === journeyDallas23.id || active?.missionId === journeyDallas24.id
            ? playerJourneyLoveTakeoff.has(playerId) : playerJourneyDfwTakeoff.has(playerId);
        if (!tookOffFromMissionAirport) { /* Wait for an authorized runway takeoff. */ }
        else if ((active?.missionId === journeyDallas13.id || active?.missionId === journeyDallas14.id || active?.missionId === journeyDallas17.id || active?.missionId === journeyDallas18.id) && active.status === 'APPROACH' && journeyCountdownComplete.has(journeyAttemptId)) {
          const started = journeyStore.startFirstContact(player.pilotId, journeyAttemptId, stateNow);
          if (started) sendJourneyState(playerId, started);
        }
        else if(active&&journeyCrossfireMission(active.missionId)&&active.status==='APPROACH'&&journeyCountdownComplete.has(journeyAttemptId)){
          const started=journeyStore.startDoubleThreat(player.pilotId,journeyAttemptId,stateNow);if(started)sendJourneyState(playerId,started);
        }
        else if (active?.missionId!==journeyDallasMostWantedSurvival01.id && active?.status === 'RACING' && active.deadlineAt && stateNow >= active.deadlineAt) {
          failPlayerJourney(playerId, 'TIME_UP', stateNow);
        } else if (active && journeyCountdownComplete.has(journeyAttemptId) && (active.missionId === journeyDallas01.id || active.missionId === journeyDallas02.id || active.missionId === journeyDallas03.id || active.missionId === journeyDallas04.id || active.missionId === journeyDallas05.id || active.missionId === journeyDallas06.id || active.missionId === journeyDallas20.id || active.missionId === journeyDallas24.id && active.legendaryPhase === 'GATES') &&
          (active.status === 'APPROACH' || active.status === 'RACING')) {
          const mission = active.missionId === journeyDallas24.id ? journeyDallas24 : active.missionId === journeyDallas20.id ? journeyDallas20 : active.missionId === journeyDallas06.id ? journeyDallas06 : active.missionId === journeyDallas05.id ? journeyDallas05 : active.missionId === journeyDallas04.id ? journeyDallas04 : active.missionId === journeyDallas03.id ? journeyDallas03 : active.missionId === journeyDallas02.id ? journeyDallas02 : journeyDallas01;
          const gate = mission.gates[active.gateIndex];
          const crossing = gate ? journeyGateCrossing(previousAcceptedPosition, message.position, active.gateIndex,
            dallasTerrain.elevationAt(gate.x, gate.z), mission) : false;
          if (crossing === 'TOO_HIGH') {
            sendToPlayer(playerId, { type: 'journeyGateTooHigh', gateIndex: active.gateIndex });
          } else if (crossing === 'VALID') {
            const advanced = active.missionId === journeyDallas24.id
              ? journeyStore.acceptLegendaryGate(player.pilotId, journeyAttemptId, active.gateIndex, stateNow)
              : journeyStore.acceptGate(player.pilotId, journeyAttemptId, active.gateIndex, stateNow);
            if (advanced) {
              sendJourneyState(playerId, advanced);
              if (advanced.missionId === journeyDallas24.id && advanced.legendaryPhase === 'ACE')
                ensureJourneyLegendary(playerId, player, advanced, stateNow);
              if (advanced.status === 'COMPLETED') {
                sendProfile(playerId, profileStore.getOrCreate(player.pilotId, player.displayName), undefined, undefined, mission.name);
              }
            }
          }
        }
      }
      if (isHumanPilot(player) && flight?.airborne && !wasAirborne) {
        if (player.accountId && progressionEnabled(player)) airborneMilestones.begin(playerId);
        const departure = cityAirports[player.cityId].find((airport) => {
          const dx = player.position.x - airport.x; const dz = player.position.z - airport.z;
          const along = dx * Math.sin(airport.heading) + dz * Math.cos(airport.heading);
          const lateral = dx * Math.cos(airport.heading) - dz * Math.sin(airport.heading);
          return Math.abs(along) <= airport.runwayLength / 2 + 350 && Math.abs(lateral) <= Math.max(airport.runwayWidth * 3, 160);
        });
        if (journeyAttemptId && departure && currentJourney?.missionId === journeyDallasAirportHop01.id &&
            Math.hypot(player.velocity.x,player.velocity.z) >= gameplayFlightEnvelope(player).takeoffSpeed) {
          const advanced = journeyStore.airportHopEvent(player.pilotId,journeyAttemptId,'takeoff',departure.id,stateNow);
          landingReceipts.delete(`${playerId}:${departure.id}`);
          if (advanced) sendJourneyState(playerId,advanced);
        }
        if (journeyAttemptId && departure?.id === 'dfw') {
          playerJourneyDfwTakeoff.add(playerId);
          playerJourneyRunwayPrep.delete(playerId);
        }
        if (journeyAttemptId && departure?.id === journeyDallas24.finishAirportId &&
          journeyStore.activeSnapshot(player.pilotId, journeyAttemptId)?.legendaryPhase === 'LANDING')
          landingReceipts.delete(`${playerId}:${journeyDallas24.finishAirportId}`);
        if (journeyAttemptId && (departure?.id === journeyDallas08.startAirportId || departure?.id === journeyDallas14.startAirportId || departure?.id === journeyDallas16.startAirportId || departure?.id === journeyDallas25.startAirportId || departure?.id === journeyDallas20.startAirportId || departure?.id === journeyDallas21.startAirportId || departure?.id === journeyDallas22.startAirportId || departure?.id === journeyDallas19.startAirportId || departure?.id === journeyDallas24.startAirportId)) {
          const active = journeyStore.activeSnapshot(player.pilotId, journeyAttemptId);
          if (active?.missionId === journeyDallas08.id || active?.missionId === journeyDallas14.id || active?.missionId === journeyDallas16.id || active?.missionId === journeyDallas25.id || active?.missionId === journeyDallas20.id || active?.missionId === journeyDallas21.id || active?.missionId === journeyDallas22.id || active?.missionId === journeyDallas23.id || active?.missionId === journeyDallas19.id || active?.missionId === journeyDallas24.id) {
            playerJourneyLoveTakeoff.add(playerId);
            playerJourneyRunwayPrep.delete(playerId);
          }
        }
        const departureMission = journeyAttemptId ? journeyStore.activeSnapshot(player.pilotId, journeyAttemptId)?.missionId : undefined;
        if (departure?.id === 'love' && departureMission && journeyCategorySlot(departureMission)?.categoryId === 'plane-battles') {
          playerJourneyLoveTakeoff.add(playerId);
          playerJourneyRunwayPrep.delete(playerId);
        }
        if (journeyAttemptId && departure?.id === journeyDallas07.startAirportId &&
          (departureMission === journeyDallas07.id || departureMission === journeyDallas08.id ||
            departureMission === journeyDallas09.id || departureMission === journeyDallas10.id)) {
          playerJourneyAddisonTakeoff.add(playerId);
          playerJourneyRunwayPrep.delete(playerId);
        }
        if (journeyAttemptId) {
          const active = journeyStore.activeSnapshot(player.pilotId, journeyAttemptId);
          if ((active?.missionId === journeyDallas08.id || active?.missionId === journeyDallas09.id || active?.missionId === journeyDallas10.id || active?.missionId === journeyDallas12.id) && active.status === 'RACING') {
            activateRearGuardEscorts(playerId, active, stateNow);
          }
        }
        missionSignal(playerId, { type: 'takeoff', at: stateNow, airportId: departure?.id });
        recordAnalytics(playerId, 'takeoff', { source: departure?.id ?? 'unknown' }, stateNow);
        if(player.airAssaultId&&velocityLength>=gameplayFlightEnvelope(player).takeoffSpeed&&Math.hypot(player.position.x-initialAssaultPosition(player).x,player.position.z-initialAssaultPosition(player).z)>=gameplayFlightEnvelope(player).minimumTakeoffRoll)airAssaultEncounters.get(playerId)?.takeoff(stateNow,departure?.id);
        sendToPlayer(playerId, { type: 'takeoffConfirmed', airportId: departure?.id, confirmedAt: stateNow });
        if(player.tutorialMode){profileStore.recordTrainingEvidence(player.pilotId,1);completeServerTutorialStep(playerId,player,'takeoff',stateNow);sendToPlayer(playerId,{type:'tutorialSignal',signal:'airborne'});}
      }
      if (isHumanPilot(player) && flight?.airborne && player.lifeState === 'alive') {
        const aboveTerrain = player.position.y >= botTerrainHeight(player.cityId, player.position.x, player.position.z) + 8;
        if (syntheticAnalytics && wasAirborne && aboveTerrain && velocityLength >= 10) {
          const metrics = flightAnalytics.get(playerId);
          if (metrics) metrics.airborneMs += flightMs;
        }
        if (wasAirborne && airborneMilestones.has(playerId) && player.accountId && progressionEnabled(player)) {
          if (aboveTerrain && velocityLength >= 10 && airborneMilestones.advance(playerId, flightMs)) {
            const context = analyticsContexts.get(playerId);
            if (context) analyticsStore.recordActivation({ ...context, cityId: player.cityId, aircraftType: player.aircraftType }, stateNow);
            if (profileStore.hasPendingReferral(player.pilotId)) qualifyReferralFromFlight(playerId, stateNow);
            airborneMilestones.reset(playerId);
          }
        }
        const acceptedTravel = firstValidTransform ? 0 : Math.min(traveled, velocityCap * stateSeconds * 1.15);
        const metrics = syntheticAnalytics && flightAnalytics.get(playerId);
        if (metrics) metrics.distanceMeters += acceptedTravel;
        player.missionDistanceMeters = (player.missionDistanceMeters ?? 0) + acceptedTravel;
        if (progressionEnabled(player)) {
          const candidate = flightRecordCandidates.get(playerId) ?? { topSpeed: 0, highestAltitude: 0, distance: 0 };
          candidate.topSpeed = Math.max(candidate.topSpeed, Math.hypot(player.velocity.x, player.velocity.y, player.velocity.z));
          candidate.highestAltitude = Math.max(candidate.highestAltitude, player.position.y - botTerrainHeight(player.cityId, player.position.x, player.position.z));
          candidate.distance += acceptedTravel;
          flightRecordCandidates.set(playerId, candidate);
          player.distanceXpMeters = (player.distanceXpMeters ?? 0) + acceptedTravel;
          if (stateNow - (player.lastDistancePersistAt ?? 0) >= 1_000 && player.distanceXpMeters > 0) {
            const acceptedMeters = player.distanceXpMeters;
            const { awards: distanceAwards, objective } = profileStore.recordFlightProgress(player.pilotId, acceptedMeters, stateNow, player.cityId);
            player.distanceXpMeters = 0;
            player.lastDistancePersistAt = stateNow;
            if (distanceAwards.some(result => result.awarded)) sendProfile(playerId, undefined, undefined, undefined, 'Flight Distance');
            for (const result of distanceAwards)
              reportPilotXp(playerId, 'DISTANCE', result, stateNow);
            if (objective) reportObjectiveActivity(playerId, player, 'distance', acceptedMeters, objective);
            else recordObjectiveActivity(playerId, 'distance', acceptedMeters);
          }
        } else {
          player.distanceXpMeters = (player.distanceXpMeters ?? 0) + acceptedTravel;
          if (stateNow - (player.lastDistancePersistAt ?? 0) >= 1_000 && player.distanceXpMeters > 0) {
            profileStore.recordAcceptedPracticeDistance(player.pilotId, player.distanceXpMeters);
            player.distanceXpMeters = 0;
            player.lastDistancePersistAt = stateNow;
          }
        }
      }
      if (isHumanPilot(player) && stateNow - (player.missionLastFlightAt ?? 0) >= 1_000) {
        player.missionLastFlightAt = stateNow;
        missionSignal(playerId, {
          type: 'flight', at: stateNow, alive: player.lifeState === 'alive', airborne: Boolean(flight?.airborne),
          meters: player.missionDistanceMeters ?? 0, heading: player.rotation.y,
          x: player.position.x, z: player.position.z,
          altitudeMeters: Math.max(0, player.position.y - botTerrainHeight(player.cityId, player.position.x, player.position.z)),
        });
        player.missionDistanceMeters = 0;
      }
      refreshCityLocks(player.cityId, stateNow);

      if (!firstValidTransform && stateNow - (player.lastNetworkStateAt ?? 0) < 100) return;
      player.lastNetworkStateAt = stateNow;
      const update = {
        type: 'state',
        playerId,
        position: player.position,
        altitudeMeters: Math.max(0, player.position.y - botTerrainHeight(player.cityId, player.position.x, player.position.z)),
        rotation: player.rotation,
        aircraftType: player.aircraftType,
        equippedCosmetics: player.profile?.cosmetics?.equipped ?? {},
        cityId: player.cityId,
        displayName: player.publicAlias ?? player.displayName,
        // Periodic transforms are independent snapshots. The client decodes
        // absent lifeState as alive and absent boostActive as false, even
        // immediately after a respawn or a dropped frame. Keep joins explicit.
        lifeState: firstValidTransform || player.lifeState !== 'alive' ? player.lifeState : undefined,
        boostActive: firstValidTransform || player.boostActive ? player.boostActive : undefined,
        health: player.health,
        maxHealth: player.skyDuelMode ? skyDuelHealth : maxHealthForAircraft(player.aircraftType, player),
      };
      // A join is announced from the server's accepted first transform, not
      // from a best-effort client-side timing assumption. This gives already
      // connected peers a complete fallback-renderable player immediately.
      if(player.soloExploreMode) { /* No peers in solo exploration. */ }
      else if(player.airAssaultId) { sendAirAssault(playerId,stateNow); }
      else if (player.skyDuelMode) {
        const peerId = skyDuelPeer(playerId);
        if (peerId) sendToPlayer(peerId, firstValidTransform ? { ...update, type: 'playerState' } : update);
      } else if (firstValidTransform) {
        broadcastToCity(player.cityId, { ...update, type: 'playerState', health: player.health });
        broadcastLeaderboard(player.cityId);
      } else if (isPublicCityActor(playerId, player)) {
        // Private flights have no peer for movement. The local client
        // discards its own state, but still needs the initial playerState.
        broadcastToCity(player.cityId, update, socket);
      }
    } catch (error) {
      capacity?.error(error);
      monitor.checkDatabaseError(error);
      if (error instanceof SyntaxError) monitor.counts.wsInvalidMessages++;
      else monitor.counts.wsHandlerErrors++;
    }
  });

  socket.on('close', (code,reason) => {
    if (!shuttingDown && (code === 1006 || code === 1011)) monitor.counts.unexpectedDisconnects++;
    push?.flight(pushSocket,identity.pilotId,false);
    if(code===1000&&['Exit flight','Change city'].includes(reason.toString())){
      const id=playerSockets.get(socket),player=id?players.get(id):undefined;
      if(id&&player?.freeFlyMode){portalStore.clear(player.pilotId,player.sessionTokenHash!);portalFlights.delete(id);}
    }
    removeHumanConnection(socket, code, reason.toString());
    // Settlement may have already removed the player while the socket was closing.
    admission.disconnect(identity.session.tokenHash, socket);
  });
}

server.on('error', error => {
  monitor.counts.wsErrors++;
  capacity?.error(error);
  console.error('[server] WebSocket error');
});

httpServer.on('error', error => {
  monitor.counts.httpErrors++;
  capacity?.error(error);
  console.error('[server] HTTP error');
});


function portalGround(city:CityId,x:number,z:number):number{return city==='milwaukee'?milwaukeeTerrainHeight(x,z):dallasTerrain.elevationAt(x,z);}
const portalGateCache = new Map<CityId, PortalGate>();
function portalGate(city: CityId) { let gate = portalGateCache.get(city); if (!gate) {
    gate = portalForCity(city, (x, z) => portalGround(city, x, z));
    if (gate)
        portalGateCache.set(city, gate);
} return gate; }
function portalNavigation(p: PlayerState) { const gate = p.freeFlyMode ? portalGate(p.cityId) : undefined; return gate ? { gate, claimed: profileStore.intercityRewardClaimed(p.pilotId, gate.routeId) } : undefined; }
function portalPose(p: PlayerState): PortalPose { return { position: { ...p.position }, rotation: { ...p.rotation }, velocity: { ...p.velocity } }; }
function sendPortal(playerId: string, f: PortalFlight) { const p = players.get(playerId); if (!p)
    return; sendToPlayer(playerId, { type: 'portalTransition', id: f.id, phase: f.phase,recovered:f.phase==='CANCELLED'&&!p.portalTransit, from: f.from, to: f.to, startedAt: f.startedAt, pose: f.pose, health: f.health, reward: f.reward, cityId: p.cityId, destinationTimePreset: f.to === 'milwaukee' ? 'day' : f.dallasTimePreset ?? 'day', navigation: portalNavigation(p), territories: p.soloExploreMode ? [] : territorySnapshot(p.cityId), social: p.soloExploreMode ? undefined : socialSnapshot(p.cityId), event: !p.soloExploreMode && cityEvents.get(p.cityId) ? (eventSnapshot(cityEvents.get(p.cityId)!) as {
        event?: unknown;
    }).event : undefined, players: f.phase === 'COMMITTED' && !p.soloExploreMode ? [...players.entries()].filter(([id, o]) => id !== playerId && o.cityId === p.cityId && !o.soloExploreMode && !o.portalTransit && !o.skyDuelMode && !o.airAssaultId && !o.tutorialMode && !o.trainingOwnerId && !playerJourneyAttempts.has(id) && !pausedJourneyPlayers.has(id) && !pausedTrainingPlayers.has(id) && !o.bot?.journeyAttemptId && !o.bot?.journeyLeader && !o.bot?.journeyTargetPlayerId).map(([playerId, o]) => ({ playerId, position: o.position, rotation: o.rotation, velocity: o.velocity, aircraftType: o.aircraftType, equippedCosmetics: o.npcOpponent?.cosmetics ?? o.bot?.opponent?.cosmetics ?? transportEscortCosmetics(o.bot) ?? o.profile?.cosmetics?.equipped ?? {}, displayName: o.publicAlias ?? o.displayName, cityId: o.cityId, lifeState: o.lifeState, health: o.health, maxHealth: maxHealthForAircraft(o.aircraftType, o), isBot: o.isBot, entityType: o.entityType })) : [] }); }
function applyPortalPose(p: PlayerState, pose: PortalPose) { Object.assign(p, pose); p.lastAcceptedPosition = { ...pose.position }; p.lastAcceptedTransformAt = Date.now(); p.acceptedStateSequence = undefined; p.lockedTargetId = undefined; p.assistedAim = undefined; p.territoryIds.clear(); p.health = Math.max(0, p.health); p.hasRespawnTransform = true; p.lifeState = 'alive'; }
function handlePortalMessage(id: string, p: PlayerState, m: {
    type?: string;
    transitionId?: unknown;
}) {
    if (!p.freeFlyMode || p.tutorialMode || playerJourneyAttempts.has(id) || p.lifeState !== 'alive' || p.health<=0 || !securityLimiter.attempt('portal-controls', id, { limit: 20, windowMs: 10000 }).allowed)
        return;
    const now = Date.now();
    let f = portalFlights.get(id);
    if (m.type === 'portalEnter') {
        if (p.aircraftType === 'fighter' && (p.profile.fighterTrial.status === 'pending' || trialExpired(p.profile, now))) return;
        const gate = portalGate(p.cityId);
        if (!gate || p.portalTransit || !p.portalCrossedAt || now - p.portalCrossedAt > portalRules.crossingGraceMs || !p.hasRespawnTransform)
            return;
        f = portalStore.approve(p.pilotId, p.sessionTokenHash!, p.freeFlyMode, p.cityId, gate.destination, gate.routeId, portalPose(p), p.health, now, portalGround(p.cityId, p.position.x, p.position.z), p.cityId === 'dallas' ? p.timePreset ?? 'day' : f?.dallasTimePreset ?? 'day', p.boostReserve);
        if (!f)
            return;
        if (!p.soloExploreMode)
            broadcastToCity(p.cityId, { type: 'remove', playerId: id });
        if (p.spawnSlot !== undefined) {
            usedSpawnSlots.get(p.cityId)?.delete(p.spawnSlot);
            p.spawnSlot = undefined;
        }
        for (const [otherId, other] of players)
            if (other.lockedTargetId === id)
                setServerLock(otherId, other, undefined, true);
        const sourceCity = p.cityId;
        cancelPvpChallenge(id, 'INTERCITY TRAVEL');
        activeChallenges.delete(id);
        removeTerritoryContribution(id, true);
        for (const formationsInCity of formations.values())
            for (const [key, formation] of formationsInCity)
                if (formation.memberIds.includes(id))
                    formationsInCity.delete(key);
        for (const event of cityEvents.values()) {
            event.participants.delete(id);
            event.progress.delete(id);
        }
        portalFlights.set(id, f);
        p.portalTransit = true;
        p.stuntEvidence?.interruptTurn();
        if (!p.soloExploreMode) {
            updateKing(sourceCity);
            broadcastLeaderboard(sourceCity);
            reconcileBots(sourceCity);reconcileMostWanted(sourceCity,now);
        }
        p.portalCrossedAt = undefined;
        p.lockedTargetId = undefined;
        p.assistedAim = undefined;
        removePlayerProjectiles(id);
        landingFlightState.delete(id);
        sendPortal(id, f);
        return;
    }
    if (!f || m.transitionId !== f.id || f.session !== p.sessionTokenHash)
        return;
    if (m.type === 'portalCancel' && ['APPROVED', 'TRANSIT', 'DESTINATION_READY'].includes(f.phase)) {
        rollbackPortal(id, p, f);
        return;
    }
    if (m.type === 'portalTransit' && f.phase === 'APPROVED') {
        f.phase = 'TRANSIT';
        portalStore.save(f);
        return;
    }
    if (m.type === 'portalReady' && f.phase==='TRANSIT') {
        f.ready = true;
        f.phase = 'DESTINATION_READY';
        portalStore.save(f);
        return;
    }
    if(m.type==='portalRecovered'&&f.phase==='CANCELLED'&&p.portalTransit){finishPortalRecovery(id,p,f,now);return;}
    if (m.type === 'portalArrived' && f.phase === 'COMMITTED')
        finishPortalArrival(id, p, f, now);
}
function finishPortalArrival(id: string, p: PlayerState, f: PortalFlight, now: number) { f.pose=portalPose(p);f.health=p.health; f.phase = 'ARRIVED'; f.finishedAt = now; f.updatedAt = now; p.portalTransit = false; portalStore.save(f); if (!p.soloExploreMode) {
    broadcastToCity(p.cityId, { type: 'playerState', playerId: id, ...portalPose(p),cityId:p.cityId, aircraftType: p.aircraftType, displayName: p.publicAlias ?? p.displayName, health: p.health, maxHealth: maxHealthForAircraft(p.aircraftType, p), lifeState: p.lifeState, equippedCosmetics: p.profile.cosmetics.equipped });
    reconcileBots(p.cityId);broadcastLeaderboard(p.cityId,true);broadcastSocialState(p.cityId);
} sendPortal(id, f); sendProfile(id, undefined, undefined, undefined, f.reward ? 'Intercity exploration' : undefined); }
function finishPortalRecovery(id:string,p:PlayerState,f:PortalFlight,now:number){
  p.portalTransit=false;f.pose=portalPose(p);f.health=p.health;f.updatedAt=now;portalStore.save(f);
  if(!p.soloExploreMode){broadcastToCity(p.cityId,{type:'playerState',playerId:id,...portalPose(p),cityId:p.cityId,aircraftType:p.aircraftType,displayName:p.publicAlias??p.displayName,health:p.health,maxHealth:maxHealthForAircraft(p.aircraftType, p),lifeState:p.lifeState,equippedCosmetics:p.profile.cosmetics.equipped});reconcileBots(p.cityId);broadcastLeaderboard(p.cityId,true);broadcastSocialState(p.cityId);}
  sendPortal(id,f);
}
function rollbackPortal(id: string, p: PlayerState, f: PortalFlight) { const gate = portalGate(f.from)!; f.pose = portalExit(gate, f.pose, f.entry, (x, z) => portalGround(f.from, x, z), true, f.entryGround); f.phase = 'CANCELLED'; f.finishedAt = Date.now(); f.updatedAt = Date.now(); p.cityId = f.from; playerSockets.refreshCity(id); p.portalTransit = true; applyPortalPose(p, f.pose); landingFlightState.set(id, { baselineY: p.position.y - 8, airborne: true }); portalStore.save(f); sendPortal(id, f); }
deployment.every(() => { const now = Date.now(); for (const [id, f] of portalFlights) {
    const p = players.get(id);
    if (!p || !p.portalTransit)
        continue;
    if(f.phase==='CANCELLED'){if(now-(f.finishedAt??f.updatedAt)>=30000)finishPortalRecovery(id,p,f,now);continue;}
    if (p.aircraftType === 'fighter' && trialExpired(p.profile, now) && !['COMMITTED', 'ARRIVED'].includes(f.phase)) {
        rollbackPortal(id, p, f);
        continue;
    }
    if (now - f.startedAt > portalRules.timeoutMs && !['COMMITTED', 'ARRIVED'].includes(f.phase)) {
        rollbackPortal(id, p, f);
        continue;
    }
    if (f.phase === 'DESTINATION_READY' && f.ready && now - f.startedAt >= portalRules.tunnelMinMs) {
        const gate = portalGate(f.to)!;
        f.pose = portalExit(gate, f.pose, f.entry, (x, z) => portalGround(f.to, x, z), false, f.entryGround);
        f.phase = 'COMMITTED';
        f.updatedAt = now;
        f.reward = profileStore.commitPortalArrival(p.pilotId, f.routeId, f.id, JSON.stringify(f), now);
        p.cityId = f.to; playerSockets.refreshCity(id);
        p.timePreset = f.to === 'milwaukee' ? 'day' : f.dallasTimePreset ?? 'day';
        applyPortalPose(p, f.pose);
        landingFlightState.set(id, { baselineY: p.position.y - 8, airborne: true });
        portalStore.save(f);
        sendPortal(id, f);
    }
    else if (f.phase === 'COMMITTED') {
        if (now - f.updatedAt >= 5000)
            finishPortalArrival(id, p, f, now);
        else
            sendPortal(id, f);
    }
} }, 250);
