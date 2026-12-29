import { cityDisplayNames } from '../../shared/city-display-names.mjs';
import { bindGameplayTap } from './gameplay-tap';
import { disposeAircraftRig, updateAircraftControlSurfaces } from './aircraft-control-surfaces';
import { fighterBoostGeometry, fighterExhaustColor, fighterExhaustGeometry, fighterExhaustMaterial } from './firehawk-exhaust';
import { bonusRibbonMarkup } from './bonus-badge';
import {DallasFinale} from './dallas-finale';
import { aircraftCameraProfile, normalAircraftCameraProfile, cacheAircraftSafetyPoints, fitAircraftChase, requiredChaseDistance } from './chase-camera-framing';
import { TerritoryCaptureBar, territoryCaptureCelebrationMs } from './territory-capture-bar';
import { dallasDisplayNames as dallasAirportNames } from '../../shared/dallas-display-names.mjs';
import { setMissionInstructions } from './mission-instructions';
import { CollectibleTrailView } from './collectible-trail';
import { CoinHuntIntro } from './coin-hunt-intro';
import { dallasCoinTrail, coinCollected, queryCoinTrail, type CoinHuntState } from '../../shared/collectible-trail.mjs';
import { SharpshooterIntro } from './sharpshooter-intro';
import { SharpshooterTargetView } from './sharpshooter-target';
import { type SharpshooterTarget } from '../../shared/sharpshooter-target.mjs';
import { rewardedAdProvider, type RewardedAdAttempt } from './rewarded-ads';
import { missionJourneyDetails, captureMissionTerritoryName } from './mission-journey-content';
import { CombatStatsHeader } from './combat-stats-header';
import { horizontalDistanceSquared, isFiniteGuidancePosition, opponentAltitudeGuidance } from './opponent-altitude-guidance';
import { AircraftVictory } from './aircraft-victory';
import { createProjectileCore, fitProjectileRound as fitRound, projectileForwardStep, projectileMaterial, projectileMaterialForOpponent, projectileRoundDiameter as roundDiameter } from './projectile-visual';
import { MissionOneAircraftPreview } from './mission-one-aircraft-preview';
import {M24_INTRO,M24_INTRO_PHOTO_DISSOLVE_MS} from './m24-intro';
import {M23_INTRO} from './m23-intro';
import {m22IntroText} from './m22-intro';
import {M21_INTRO,m21IntroText} from './m21-intro';
import {M20_INTRO,m20IntroText} from './m20-intro';
import {ImageStorySequence,IMAGE_STORY_FADE_MS} from './image-story';
import { M19_ORIGIN_STORY, M19_STORY_AUDIO } from './m19-origin-story';
import { ImageStoryPlayback } from './image-story-cinematic';
import { StoryPlayback, gameplayStoryHandoff } from './story-audio';
import {M2_DR_BOSS_STORY} from './m2-dr-boss-story';
import {M19_INTRO,M19_DOWNTOWN,m19IntroText} from './m19-intro';
import {ashenWarlordModel} from '../../shared/ashen-warlord-model.mjs';
import {pursuitWarlord} from '../../shared/pursuit-warlord.mjs';
import { CombatMissionIntroPath } from './mission-combat-intro';
import { HunterMotionBuffer } from '../../shared/hunter-motion.mjs';
import { journeyMissionSlot, isMonsterJourneyMission } from '../../shared/journey-mission.mjs';
import { journeyCategorySlot } from '../../shared/journey-categories.mjs';
import { DALLAS_WORLD_SCALE } from '../../shared/dallas-world-scale.mjs';
import { cityPreparationBudget } from './city-preparation';
import { IntercityVisuals, disposeCityScene, prepareCityGpu, prepareLaunchGpu, cityPreparationStep } from './intercity-visuals';
import { ownRenderer } from './renderer-lifetime';
import { portalForCity, portalModeAllowed, sweptPortalCrossing, portalRules, type PortalGate, type PortalPose } from '../../shared/intercity-portals.mjs';
import { AirAssaultUi } from './air-assault';
import { airAssaultHearts, type AssaultSnapshot } from '../../shared/air-assault.mjs';
import { missionTimePreset } from './mission-time-presets';
import { transportTuning, transportScaleForMission, transportLockParts, type TransportShotState } from '../../shared/giant-incoming.mjs';
import {GiantIncomingView,type TransportStateMessage} from './giant-incoming';
import { CrashSequence, type CrashSurface } from './crash-sequence';
import { applyAircraftCosmetics as applyEquippedLivery, applyReinforcementEscortPaint } from './aircraft-cosmetics';
import { fallbackLiveryIds } from '../../shared/cosmetics.mjs';
import { selectedFirehawkQaPaint } from './firehawk-qa-paints';
import { PLAYER_STORAGE_KEY, pendingImport, setPendingImport } from './player-storage';
import { pilotGuard } from './profile-sync';
import { queueVerifiedRankHelmetUnlock } from './rank-helmet-unlock';
import { CreditCollection } from './credit-collection';
import { JourneyReward, storeJourneyRewardReceipt } from './journey-reward-receipt';
import { flightLaunchAircraft } from './flight-launch-aircraft';
import * as THREE from 'three';
import { actionKeyLabel, cameraControlLabels, keyboardActionBindings, menuBindings, type FlightAction } from './flight-input';
import { isEditableControl, shouldIgnoreGameplayKeyboardEvent, shouldToggleDesktopControlsHelp } from './controls-help';
import { visualLanguage, identityText, playerFacingText, territoryOwnershipColors, type TerritoryAppearance } from './visual-language';
import { flightTutorial } from './tutorial';
import './style.css';
import { AdPlacementManager, attachAircraftLivery, createRingSponsor, eventSponsorFor, getAircraftLivery, resolveAdPlacement, sponsorCreative } from './ad-placement';
import { getSponsorCatalog } from './sponsorship-catalog';
import { flushSponsorMeasurements, setSponsorMeasurementCatalog } from './sponsorship-measurement';
import { aircraftDefinitions, trainingAircraftDefinition, aircraftDisplayName, aircraftEffectAnchors, aircraftGroundContacts, aircraftPresentationDimensions, type AircraftDefinition, type AircraftType } from './aircraft';
import { aircraftPresentationMuzzleSockets, aircraftPresentationScale } from '../../shared/aircraft-presentation-scale.mjs';
import { aircraftMuzzleSockets } from '../../shared/aircraft-muzzles.mjs';
import { AircraftGarage } from './garage';
import { AmbientTrafficSystem } from './ambient-traffic';
import { attachAircraftAsset, preloadAircraftAssets } from './assets';
import { CITY_QUERY_PARAM, activeCityFromUrl, getCity, resolveCityTimePreset, type CityId } from './cities';
import { LAUNCH_MODE_PARAM, launchModeFromUrl } from './launch-mode';
import type { CityTimeOfDay } from './city-visuals';
import { createTimeVisuals } from './time-visuals';
import { entityCapabilities, type EntityType } from './entity-types';
import { updateOsmCityChunks } from './osm-city';
import { SkyChallengeSystem } from './sky-challenges';
import { JourneyGateSystem } from './journey-gates';
import { ObjectiveGuidance, confirmedGateObjective, formatObjectiveDistance, climbGateInstruction, climbDepartureTurnSide, precisionGateBearing, gravityDropGuidance, pendulumGateGuidance, type MissionObjective, type PrecisionTurnSide } from './objective-guidance';
import { journeyDallasMostWantedSurvival01, journeyDallasCaptureThree01, journeyDallasTerritoryHold01, journeyDallasTerritoryDomination01, journeyCaptureBlockedPercent, journeyCompetitiveCaptureMission, journeyTerritoryCaptureMission, journeyCaptureTerritoryId, journeyDallasTerritoryDefense01, journeyDallasTwinHunters01, journeyCrossfireMission, journeyDallasCoinHunt01, journeySharpshooterMission, journeyDallasSharpshooter01, journeyDallasSharpshooter02, journeyDallasSharpshooter03, journeyDallasSharpshooter04, journeyDallasSharpshooter05, journeyDallasAirportHop01, journeyDallasCapture01, journeyDallas01, journeyDallas02, journeyDallas03, journeyDallas04, journeyDallas05, journeyDallas06, journeyDallas07, journeyDallas08, journeyDallas09, journeyDallas10, journeyDallas11, journeyDallas12, journeyDallas13, journeyDallas14, journeyDallas16, journeyDallas17, journeyDallas18, journeyDallas24, journeyDallas20, journeyDallas21, journeyDallas22, journeyDallas23, journeyDallas25, journeyDallas19, journeyPauseLimitMs } from '../../shared/journey-mission.mjs';
import type { FormationStatus } from '../../shared/journey-formation.mjs';
import { missionFocusForAttempt, type MissionFocusConfig } from '../../shared/mission-focus.mjs';
import { StuntComboSystem, stuntGuide, type LandingQuality, type StuntFrame } from './stunt-combo';
import { STEEP_TURN_MAX_GAP_SECONDS } from '../../shared/stunt-rules.mjs';
import { DiscoverySystem } from './discoveries';
import { ContextualHintSystem, contextualHintDefinitions, type ContextualHintId } from './contextual-hints';
import { PilotMenu, type PilotMenuAction, type PilotMenuData, type PilotMenuSection } from './pilot-menu';
import { HubInfoDialog } from './hub-info-dialog';
import { publicPushDeliveryEnabled } from '../../shared/push.mjs';
import { productAnalyticsSessionId, syntheticAnalytics } from './product-analytics';
import { cityPublicSlugs, cityCapabilities, cityDefinition, routesFromCity, routeDefinition, nearestCityAirport } from '../../shared/city-registry.mjs';
import { MobileInputControls, mobileIdleBrakeRequested, pinchZoomFactor, preferredGraphicsQuality, resolvedGraphicsQuality, type GraphicsQualityMode, type MobileControlId, type MobileControlPlacement } from './mobile-input';
import {TUTORIAL_VERSION,tutorialSteps,nextTutorialStep,tutorialInstruction,tutorialLockPreviewInstruction,tutorialDetectedInstruction,tutorialLandingCoachStage,tutorialLandingCoachInstruction,tutorialTakeoffRecoveryInstruction,tutorialTurnProgress,type TutorialBindings,type TutorialLandingCoachStage,type TutorialLessonStep,type TutorialStepStatus}from'../../shared/tutorial-flight-rules.mjs';
import { PlayersPanel, CityTerritoriesPanel, type CityTerritoryEntry, type HumanRosterEntry } from './players-panel';
import { bindGameplayInfoTap, GameplayInfoCard } from './gameplay-info-card';
import { bindMissionPanelLayout } from './mission-panel-layout';
import { SkyDuelUi } from './sky-duel-ui';
import { TrainingSlides } from './training-slides';
import { WorldMap, type WorldMapLayer, type MapPlayer, type MapObjective } from './world-map';
import {worldMapMissionContext} from './world-map-mission';
import { NavigationBeaconSystem, type NavigationDestination } from './navigation-beacons';
import { combatAimBlend, combatShotAimSample } from '../../shared/combat-aim.mjs';
import { LOCK_ANGLE, AIM_ENVELOPE, AIM_SWITCH_MARGIN, COMBAT_RANGE, BASE_PROJECTILE_SPEED, botFireIntervalMs, fireIntervalMs, nextFireDelayMs, aimTargetScore, stepAim, interpolateAim, insideDynamicLock, localFiringDirection, ballisticShotSpeed, PROTOCOL_VERSION } from '../../shared/protocol.mjs';
import { beginFirehawkCheckout, restoreFirehawkPurchase } from './firehawk-checkout';
import { TERRITORY_WALL_HEIGHT_METERS, territoriesForCity, territoryContains, type CityTerritory } from '../../shared/city-territories.mjs';
import { missionForCity, missionsForCity, type CityMission } from '../../shared/city-missions.mjs';
import { missionHudObjective, missionHudProgress } from '../../shared/mission-hud.mjs';
import { maxHealthForAircraft } from '../../shared/aircraft-health.mjs';
import { remoteAircraftCollisionRadius, remoteAircraftNearMissRadius, remoteAircraftScale, remoteAircraftVisualScale, remoteInterpolationDuration, remotePredictionSeconds, remoteProxyPixelWidth } from '../../shared/remote-aircraft-visual-rules.mjs';
import { formatRewardFeedback } from '../../shared/reward-feedback.mjs';
import { reconcileCreditSnapshot, type CreditReceipt } from '../../shared/credit-receipts.mjs';
import { FLIGHT_UNITS_PER_METER, KNOTS_PER_METER_PER_SECOND, MPH_PER_METER_PER_SECOND } from '../../shared/aircraft-flight-envelope.mjs';
import { aircraftGroundOffset } from '../../shared/city-airports.mjs';
import { competitiveAircraftType, competitiveModes, usesCompetitiveAircraft } from '../../shared/competitive-modes.mjs';
import { cruiseThrottleStops, runwayPowerScale, runwayRotationSpeed, landingApproachSpeedTarget, airborneAirbrakeDeceleration, airborneLiftFactor, airbornePitchTarget, COORDINATED_BANK_CAP, COORDINATED_BANK_STRONG_TARGET, desktopTurnIntent, hasRunwayLiftoffLift, normalizedPitchCommand, smoothMobileSteering, stepBoostBlend, stepCoordinatedBank, throttleSpeedTarget, throttleDecelerationResponse, controlledEngineThrust, throttleTargetDeceleration, turnFlightVelocity } from '../../shared/flight-control-rules.mjs';
import { aircraftDisplayOrder, firehawkProduct } from '../../shared/aircraft-economy.mjs';
import { repairsForCity } from '../../shared/city-repairs.mjs';
import { challengeCreditReward } from '../../shared/reward-economy.mjs';
import { pilotXpForLevel } from '../../shared/pilot-progression.mjs';
import { weatherZoneAt, weatherZonesForCity, type WeatherZone } from '../../shared/weather-zones.mjs';
import { combatThreatDirection } from '../../shared/combat-warning.mjs';
import { killNotice } from '../../shared/kill-notice.mjs';
import { DESTRUCTION_EFFECT_DURATION_SECONDS, DESTRUCTION_FRAGMENT_COUNT, MAX_DESTRUCTION_EFFECTS, groundContactVisualOffset, runwayVisualSurfaceOffset, smoothAirborneGroundContactOffset } from '../../shared/aircraft-visual-rules.mjs';
import { admissionClaimed, cancelAdmission, exitDisconnectedFlight, flightTab, requestGameplay } from './gameplay-admission';
import { apiFetch, apiUrl, appStoreRelease, accountAccessReady, directInvitesAllowed, freeIosBuild, internalTestFlight, realtimeUrl, RealtimeSessionExpired, RealtimeServerFull } from './transport';
import { realtimeClose } from '../../shared/realtime-connection.mjs';
import { monitorConnectivity } from './connectivity';
import { reconnectDelay } from '../../shared/native-transport.mjs';
import { acquireNativeCredential, configuredProviders, type AuthProviders, clearNativeProviderState, nativeAuthPlatform, type NativeAuthChallenge } from './native-auth';
import { nativePurchaseProvider, purchaseNativeFirehawk, restoreNativeFirehawk } from './native-purchases';
import type {
  AirportDefinition,
  AirportId,
  RegionName,
} from './world';
import { closeTopUiLayer, registerUiBackLayer, uiBackPriority } from './ui-back-navigation';
import { audioManager, type AudioLevels } from './audio-manager';
import { MonsterArrivalView, type MonsterStateMessage } from './monster-arrival';
import { emitConfirmedJourneyFeedback, emitConfirmedProfileRewardFeedback, hapticsManager } from './haptics-manager';
import {
  FLIGHT_LAUNCH_MIN_SKIP_MS,
  FLIGHT_LAUNCH_SKIP_BLEND_MS,
  flightLaunchProgress,
  smoothstep01,
} from '../../shared/flight-launch-rules.mjs';
import { CinematicDirector } from './cinematic-director';
import { MissionOneIntroPath, MISSION_ONE_INTRO_DURATION_MS, MISSION_ONE_INTRO_SWEEP_MS } from './mission-one-intro';
import { MissionTwoIntroPath } from './mission-two-intro';
import { MissionThreeIntroPath } from './mission-three-intro';
import { MissionFourIntroPath } from './mission-four-intro';
import { MissionFiveIntroPath } from './mission-five-intro';
import { MissionSixIntroPath } from './mission-six-intro';
import { MissionCaptureIntroPath } from './mission-capture-intro';
import { AirportHopIntro } from './mission-airport-hop-intro';
import { isPerfectLandingGrade, regionCinematicPresentation } from '../../shared/gameplay-cinematic-rules.mjs';
import { formatPilotAltitude, formatRelativeAltitude } from '../../shared/multiplayer-altitude.mjs';
import { TutorialStepReconciler } from '../../shared/tutorial-step-reconciler.mjs';
import { closeFlightDialog, flightDialogOpen, showFlightDialog as showSharedFlightDialog, type FlightDialogAction } from './flight-dialog';

audioManager.install();

// Capacitor also runs on localhost. Only Vite development enables diagnostics.
const localQaEnabled = import.meta.env.DEV;
if (import.meta.env.DEV) void import('./qa-panels.css');
const flightTestMode = localQaEnabled && new URLSearchParams(window.location.search).get('flighttest') === '1';
const chaosQaMode = localQaEnabled && new URLSearchParams(window.location.search).get('chaosqa') === '1';
const stabilityQaMode = localQaEnabled && new URLSearchParams(window.location.search).get('stabilityqa') === '1';
let territoryWallsQaDisabled = localQaEnabled && new URLSearchParams(window.location.search).get('territorywalls') === 'off';
let stabilityQaFrames = 0;
const stabilityQaTiming = stabilityQaMode ? {
  lastFrameStartedAt: 0,
  samples: 0,
  frameTotalMs: 0,
  frameMaxMs: 0,
  frameSamplesMs: [] as number[],
  updateTotalMs: 0,
  updateMaxMs: 0,
  renderTotalMs: 0,
  renderMaxMs: 0,
  over50Ms: 0,
  over100Ms: 0,
  over250Ms: 0,
} : undefined;
let stabilityQaSocketsCreated = 0;
let stabilityQaSocketOpens = 0;
let stabilityQaSocketCloses = 0;
let stabilityQaReconnectsScheduled = 0;
let stabilityQaSocketState: number = WebSocket.CONNECTING;
const combatQaMode = import.meta.env.DEV && new URLSearchParams(window.location.search).get('combatqa') === '1';
let activeCity = activeCityFromUrl();
if (!activeCity || activeCity.status !== 'available') throw new Error('A playable city is required before starting the game.');
let cityId = activeCity.id;
let baseCityRules = cityCapabilities(cityId)!;
const trainingRequested = new URLSearchParams(window.location.search).get('training') === '1';
let journeyAttemptId = new URLSearchParams(window.location.search).get('journeyAttempt') ?? '';
const launchMode = launchModeFromUrl(window.location.search);
const soloExploreMode = launchMode === 'solo-free-fly';
const flightPaintPreview = localQaEnabled && soloExploreMode && !trainingRequested && !flightTestMode && selectedFirehawkQaPaint();
let cityRules = soloExploreMode ? {...baseCityRules,practiceMode:false,progressionEnabled:false,competitiveEnabled:false,territoriesEnabled:false,tutorialEnabled:false} : baseCityRules;
const skyDuelMode = launchMode === 'sky-duel' && cityId === 'dallas';
const airAssaultMode = launchMode === 'air-assault' && cityId === 'dallas';
const journeyMode = launchMode === 'missions' && cityId === 'dallas' && /^[0-9a-f-]{36}$/i.test(journeyAttemptId);
type JourneyAttemptState = {
  settlement?: { balance: number; aircraft: string[] };
  canContinueAfterAd?: boolean;
  crossfireKills?:number; rearGuardKills?:number; rearGuardThirdId?:string|null; rearGuardFourthId?:string|null; enemyHealths?:number[];
  attemptId: string; missionId: string; bonusSlotId?: string; targetId: string | null; secondaryTargetId?: string | null; crossfireHuntersAlive?: number; targetHealth: number; targetEngaged?: boolean; firstContactSupported?: boolean; surpriseAttackSupported?: boolean; ambushWarningAt?: number; ambushRearWarning?: boolean;
  aiIsolated?: boolean;
  legendaryPhase?: 'GATES' | 'ACE' | 'LANDING' | null;
  doublePhase?: 'TAKEOFF' | 'FIRST_FIGHT' | 'REPAIR' | 'FINAL_FIGHT' | null;
  heartPosition?: { x: number; y: number; z: number } | null;
  status: 'READY' | 'APPROACH' | 'RACING' | 'COMPLETED' | 'FAILED' | 'ABANDONED';
  pausedAt?: number | null;
  phase?: 'PREPARING' | 'APPROACH_GATES' | 'REPAIR' | 'RACING' | 'LANDING' | 'COMPLETED' | 'FAILED' | 'ABANDONED';
  landingGrade?: 'ROUGH' | 'SAFE' | 'SMOOTH' | 'PERFECT' | 'LEGENDARY' | null;
  landingScore?: number | null; repairCollectedAt?: number | null; approachCycle?: number;
  gateIndex: number; deadlineAt: number | null; prepareUntil?: number | null; startedAt: number | null; finishedAt: number | null; finishTimeMs: number | null;
  bestTimeMs?: number; chapterOneComplete?: boolean;
  coinHunt?: CoinHuntState | null;
  sharpshooter?: {destroyed:number;targets:SharpshooterTarget[]} | null;
  airportHopStage?: number;
  survival?: {active:number;incoming:boolean;outsideRemainingMs:number|null};
  captureStage?: number;
  captureTerritories?: (NetworkTerritoryState & {ownerColor?:string})[];
  captureOpponentIds?: string[];
  holdMs: number; captureMs: number; defenseMs?:number; enemyCaptureMs?:number; defenseEligible?:boolean; invaderInside?:boolean;
  followStatus?: FormationStatus;

  hunterDistance?: number | null;
  firstClearCredits: number; failureReason: string | null;
  fighterEscortsAlive?: number;
  fortressLeftHealth?: number | null; fortressRightHealth?: number | null; monsterHealth?: number | null;
  finalPhase?: 'ESCORTS' | 'TURRETS' | 'CORE' | null;
  reinforcementWarningUntil?: number | null;
};
let journeyAttempt: JourneyAttemptState | null = null;
const sharpshooterViews=new Map<number,SharpshooterTargetView>();
const sharpshooterPosition=new THREE.Vector3();
let sharpshooterSelectedStage:number|undefined;
let pendingSharpshooterCompletion:JourneyAttemptState|null=null;
function finishSharpshooterCompletion():void {
  const result=pendingSharpshooterCompletion;
  if(!result)return;
  if(journeyAttempt?.attemptId!==result.attemptId||journeyAttempt.status!=='COMPLETED'){
    pendingSharpshooterCompletion=null;return;
  }
  if(sharpshooterViews.size)return; // The confirmed round must arrive and its target must be removed first.
  pendingSharpshooterCompletion=null;
  beginMissionClear(result);
}

function updateSharpshooterTarget():void {
  const a=journeyAttempt,active=(a && journeySharpshooterMission(a.missionId))&&['APPROACH','RACING'].includes(a.status);
  const targets=active?a!.sharpshooter?.targets??[]:[];
  for(const [stage,view]of sharpshooterViews)if(view.root.userData.attemptId!==a?.attemptId||!targets.some(target=>target.stage===stage)&&!(view.root.userData.pendingHit&&a?.status!=='FAILED'&&a?.status!=='ABANDONED')){view.dispose();sharpshooterViews.delete(stage);}
  const elapsed=!a||a.startedAt===null?0:Math.max(0,(a.pausedAt??Date.now()+journeyServerTimeOffset)-a.startedAt);
  let selected:SharpshooterTarget|undefined,score=Infinity;
  for(const target of targets){
    let view=sharpshooterViews.get(target.stage);
    if(!view){view=new SharpshooterTargetView(scene);view.root.userData.attemptId=a!.attemptId;sharpshooterViews.set(target.stage,view);}
    view.update(target,elapsed,airplane.position);
    const rank=airplane.position.distanceToSquared(view.root.position);
    if(serverAimTargetId===`bullseye:${a!.attemptId}:${target.stage}`){selected=target;score=-1;}
    else if(rank<score){selected=target;score=rank;}
  }
  sharpshooterSelectedStage=selected?.stage;
  if(selected){
    sharpshooterPosition.copy(sharpshooterViews.get(selected.stage)!.root.position);
    if(missionObjective?.id===`${a!.attemptId}:bullseye`){
      missionObjective.position.copy(sharpshooterPosition);missionObjective.label=`TARGET ${selected.stage+1}`;
    }
  }
  finishSharpshooterCompletion();
}

let reinforcementArrivedUntil = 0;
let reinforcementArrivedAttemptId = '';
let legendaryPilotUnlocked = false;
let missionFocus: MissionFocusConfig | null = null;
let botIsolationActive = false;
let focusedHunterId: string | null = null;
const focusedBotsAreSafe = () => botIsolationActive;
const assignedFormationLeader = (_id: string) => false;
const unrelatedFocusedBot = (id: string) => (journeyAttempt && journeyCompetitiveCaptureMission(journeyAttempt.missionId))
  ? !journeyAttempt.captureOpponentIds?.includes(id) : focusedBotsAreSafe() && journeyAttempt !== null &&
  ((journeyAttempt?.missionId !== journeyDallasTerritoryDefense01.id && journeyAttempt?.missionId !== journeyDallas13.id && journeyAttempt?.missionId !== journeyDallas14.id && journeyAttempt?.missionId !== journeyDallas17.id && journeyAttempt?.missionId !== journeyDallas18.id && !journeyCrossfireMission(journeyAttempt?.missionId) && (journeyAttempt?.missionId!==journeyDallas19.id&&journeyAttempt?.missionId!==journeyDallas25.id&&journeyAttempt?.missionId!==journeyDallas21.id&&journeyAttempt?.missionId!==journeyDallas22.id&&journeyAttempt?.missionId!==journeyDallas23.id) && journeyAttempt?.missionId !== journeyDallas23.id && journeyAttempt?.missionId !== journeyDallas24.id) || journeyAttempt.targetId !== id && journeyAttempt.secondaryTargetId !== id && !((journeyAttempt.missionId === journeyDallas17.id || journeyAttempt.missionId === journeyDallas18.id) && journeyAttempt.rearGuardThirdId === id || journeyAttempt.missionId === journeyDallas18.id && journeyAttempt.rearGuardFourthId === id) || journeyAttempt.missionId === journeyDallas24.id && journeyAttempt.legendaryPhase !== 'ACE') &&
  (journeyAttempt?.missionId !== journeyDallas08.id && journeyAttempt?.missionId !== journeyDallas09.id && journeyAttempt?.missionId !== journeyDallas10.id && journeyAttempt?.missionId !== journeyDallas12.id || journeyAttempt.targetId !== id && journeyAttempt.secondaryTargetId !== id && journeyAttempt.rearGuardThirdId !== id && journeyAttempt.rearGuardFourthId !== id && !remotePlayers.get(id)?.plane.userData.rearGuardEscort);
let journeyServerTimeOffset = 0;
type FlightLaunchState = 'disabled' | 'pending' | 'active' | 'complete';
const flightGameRoot = document.querySelector<HTMLElement>('#game-root')!;
flightGameRoot.classList.toggle('training-start-pending', trainingRequested);
flightGameRoot.classList.toggle('journey-flight', journeyMode);
flightGameRoot.classList.toggle('multiplayer-flight', launchMode === 'free-fly' && !trainingRequested);
flightGameRoot.classList.toggle('sky-duel-flight', skyDuelMode);
flightGameRoot.classList.toggle('air-assault-flight', airAssaultMode);
flightGameRoot.classList.toggle('solo-explore-flight', soloExploreMode);
const missionStartCountdownElement = document.createElement('div');
missionStartCountdownElement.className = 'mission-start-countdown';
missionStartCountdownElement.setAttribute('role', 'status');
missionStartCountdownElement.setAttribute('aria-live', 'assertive');
missionStartCountdownElement.hidden = true;
missionStartCountdownElement.innerHTML = '<span>3</span>';
flightGameRoot.append(missionStartCountdownElement);
const missionStartCountdownNumber = missionStartCountdownElement.querySelector('span')!;
const MISSION_START_COUNTDOWN_MS = 3_000;
let missionStartCountdownPending = false;
let missionStartCountdownStartedAt: number | null = null;
let missionStartCountdownLastSecond = 0;
let missionStartCountdownGoTimeout: number | undefined;
let missionStartCountdownWaitingForTransport = false;
const flightLaunchTitle = document.createElement('div');
flightLaunchTitle.className = 'flight-launch-title';
flightLaunchTitle.setAttribute('aria-hidden', 'true');
flightLaunchTitle.textContent = activeCity.displayName.toUpperCase();
flightGameRoot.append(flightLaunchTitle);
const missionPreviewBanner = document.createElement('div');
missionPreviewBanner.className = 'mission-preview-banner';
missionPreviewBanner.textContent = 'MISSION PREVIEW';
flightGameRoot.append(missionPreviewBanner);
const missionIntroSkip = document.createElement('button');
missionIntroSkip.type = 'button';
missionIntroSkip.className = 'mission-intro-skip';
missionIntroSkip.textContent = 'SKIP INTRO';
missionIntroSkip.setAttribute('aria-label', 'Skip intro');
missionIntroSkip.hidden = true;
missionIntroSkip.addEventListener('click', () => {
  if (transportView?.arrivalActive) {
    missionIntroSkip.hidden = true;
    transportView.skipArrival();
    completeFlightLaunchCinematic();
  }
  else requestFlightLaunchSkip();
});
flightGameRoot.append(missionIntroSkip);
let flightLaunchState: FlightLaunchState = trainingRequested || airAssaultMode ? 'disabled' : 'pending';
let flightLaunchStartedAt = 0;
let flightLaunchSkipStartedAt: number | undefined;
let flightLaunchWelcomeHandled = false;
let airborneIntroAwaiting = false;
let runwayJourneyIntroAwaiting = false;
let cinematicDirector: CinematicDirector;
let dallasFinale:DallasFinale|undefined;
let missionClearStartedAt: number | null = null;
let missionClearCapturePreludeMs = 0;
let missionClearAttemptId: string | null = null;
const launchCinematicBlocksInput = (): boolean => dallasFinale?.active === true || aircraftVictory?.pending === true || flightLaunchState === 'pending' || flightLaunchState === 'active' || missionStartCountdownPending || missionStartCountdownStartedAt !== null || missionClearStartedAt !== null || skyDuelUi?.blocksFlightInput() === true || airAssaultUi?.blocked() === true || flightDialogOpen();
const journeyPreflightActive = (): boolean => journeyMode &&
  (flightLaunchState === 'pending' || flightLaunchState === 'active' ||
    missionStartCountdownPending || missionStartCountdownStartedAt !== null);
flightGameRoot.classList.toggle('launch-cinematic-pending', flightLaunchState === 'pending');
document.body.classList.toggle('launch-cinematic-pending', flightLaunchState === 'pending');
document.body.classList.toggle('practice-mode', cityRules.practiceMode);
let cityWorld = await activeCity.loadWorld!();
let { airports, centralAirport, createWorld, getTerrainHeight, regionBounds, WORLD_METERS_PER_UNIT, WORLD_SIZE } = cityWorld;
function resolveActiveCityAds(){
const spawnBrand = activeCity!.spawnBrandPlacement;
const spawnAirport = airports.find((airport) => airport.id === activeCity!.spawn.airportId) ?? centralAirport;
const brandX = spawnBrand ? spawnAirport.x + Math.sin(spawnAirport.heading) * (spawnAirport.spawnOffset - spawnBrand.forwardDistance) : 0;
const brandZ = spawnBrand ? spawnAirport.z + Math.cos(spawnAirport.heading) * (spawnAirport.spawnOffset - spawnBrand.forwardDistance) : 0;
const adPlacements = spawnBrand ? [...(cityWorld.adPlacements ?? []), resolveAdPlacement({
  id: `${cityId}-spawn-brand`, cityId, type: 'SKYBOARD',
  position: { x: brandX, y: getTerrainHeight(brandX, brandZ) + spawnBrand.clearanceAgl + spawnBrand.height * 0.5, z: brandZ },
  rotation: { x: 0, y: spawnAirport.heading, z: 0 },
  size: { x: spawnBrand.width, y: spawnBrand.height, z: 0.5 },
  campaignId: spawnBrand.campaignId,
})] : cityWorld.adPlacements ?? [];
return {spawnAirport,adPlacements};
}
let {spawnAirport,adPlacements}=resolveActiveCityAds();
const visualQaMode = localQaEnabled && cityId === 'dallas' && new URLSearchParams(window.location.search).get('visualqa') === '1' && Boolean(cityWorld.visualQaPresets?.length);
let visualQaHold = false;
let visualQaInspectionActive = false;
let visualQaRouteSpeed = 0;
const adDebugMode = import.meta.env.DEV && new URLSearchParams(window.location.search).get('addebug') === '1';
const PLANE_GROUND_Y = aircraftGroundOffset;
const METERS_TO_FEET = 3.28084 * WORLD_METERS_PER_UNIT;
const METERS_PER_SECOND_TO_KNOTS = KNOTS_PER_METER_PER_SECOND * WORLD_METERS_PER_UNIT;
const METERS_PER_SECOND_TO_MPH = MPH_PER_METER_PER_SECOND * WORLD_METERS_PER_UNIT;
const MIN_REWARDED_FLIGHT_DISTANCE = 40;
let isDallas = cityId === 'dallas';
let worldTimeOfDay: CityTimeOfDay = resolveCityTimePreset(activeCity, airAssaultMode ? 'day' : skyDuelMode ? 'evening' : new URLSearchParams(window.location.search).get('time'));
let portalDallasTimeOfDay:CityTimeOfDay=isDallas?worldTimeOfDay:'day';
let timeVisuals = createTimeVisuals(isDallas);
let visualConfig = timeVisuals[worldTimeOfDay];
let graphicsQualityMode:GraphicsQualityMode=preferredGraphicsQuality();
const resolvedQuality=resolvedGraphicsQuality(graphicsQualityMode,matchMedia('(pointer: coarse)').matches,innerWidth<=900);
const worldVisualQuality = (localQaEnabled && new URLSearchParams(window.location.search).get('visualquality') === 'low') || resolvedQuality !== 'high' ? 'low' : 'high';
cityWorld.configureWorldVisuals?.({ quality: worldVisualQuality, timeOfDay: worldTimeOfDay });
let SKY_COLOR: number = visualConfig.background;
const CAMERA_NEAR = 2;
let CAMERA_BASE_FAR = isDallas ? 42_000 * DALLAS_WORLD_SCALE : WORLD_SIZE > 20_000 ? 30_000 : 22_000;
let CAMERA_HIGH_FAR = isDallas ? 50_000 * DALLAS_WORLD_SCALE : WORLD_SIZE > 20_000 ? 44_000 : 32_000;
const CAMERA_CHASE_FOV = 58;
const SKY_DOME_RADIUS = 18_000;

let portalInTransit = false;
let portalTransitGround=0;
function groundPlaneY(x: number, z: number): number {
  if(portalInTransit)return portalTransitGround;
  return getTerrainHeight(x, z) + PLANE_GROUND_Y;
}

function aircraftVisualGroundY(position: THREE.Vector3): number {
  return getTerrainHeight(position.x, position.z) +
    (getAirportAtPosition(position) ? runwayVisualSurfaceOffset * (isDallas ? DALLAS_WORLD_SCALE : 1) : 0);
}

function cameraOrbitGroundY(position: THREE.Vector3): number {
  return (portalInTransit ? portalTransitGround : aircraftVisualGroundY(position)) + 0.3;
}

function altitudeAboveTerrain(): number {
  return Math.max(0, airplane.position.y - groundPlaneY(airplane.position.x, airplane.position.z));
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(SKY_COLOR);
scene.fog = new THREE.Fog(SKY_COLOR, WORLD_SIZE > 20_000 ? 7000 : 4500, WORLD_SIZE > 20_000 ? 28_000 : 15_000);

const camera = new THREE.PerspectiveCamera(
  CAMERA_CHASE_FOV,
  window.innerWidth / window.innerHeight,
  CAMERA_NEAR,
  CAMERA_BASE_FAR,
);
const renderer = new THREE.WebGLRenderer({ antialias: true, reversedDepthBuffer: true });
ownRenderer(renderer);
renderer.domElement.style.width = window.innerWidth + 'px';
renderer.domElement.style.height = window.innerHeight + 'px';
renderer.shadowMap.enabled = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = isDallas ? 1.23 : 1.16;
if (isDallas && worldTimeOfDay === 'evening') renderer.toneMappingExposure = 0.82;
renderer.setClearColor(SKY_COLOR, 1);
document.querySelector<HTMLElement>('#game-root')!.prepend(renderer.domElement);
preloadAircraftAssets();

function resizeRenderer(): void {
  const width = document.documentElement.clientWidth;
  const height = document.documentElement.clientHeight;
  const ratio = Math.min(window.devicePixelRatio, 2);
  if (renderer.getPixelRatio() !== ratio || renderer.domElement.width !== Math.floor(width * ratio) ||
      renderer.domElement.height !== Math.floor(height * ratio)) {
    renderer.setDrawingBufferSize(width, height, ratio);
  }
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

resizeRenderer();

const skyAmbient = new THREE.HemisphereLight(visualConfig.ambientSky, visualConfig.ambientGround, visualConfig.ambientIntensity);
scene.add(skyAmbient);
const sun = new THREE.DirectionalLight(visualConfig.sunColor, visualConfig.sunIntensity);
sun.position.set(visualConfig.sunPosition[0], visualConfig.sunPosition[1], visualConfig.sunPosition[2]);
sun.castShadow = false;
scene.add(sun);

const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(SKY_DOME_RADIUS, 48, 24),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    toneMapped: false,
    uniforms: {
      horizonColor: { value: new THREE.Color(visualConfig.horizon) },
      middleColor: { value: new THREE.Color(visualConfig.middle) },
      zenithColor: { value: new THREE.Color(visualConfig.zenith) },
      gradientLow: { value: visualConfig.gradientLow },
      gradientHigh: { value: visualConfig.gradientHigh },
      duskAmount: { value: visualConfig.duskAmount },
      eveningAmount: { value: visualConfig.eveningAmount },
      sunDirection: { value: new THREE.Vector3(...visualConfig.sunPosition).normalize() },
    },
    vertexShader: 'varying float vHeight; varying vec3 vDirection; void main() { vDirection = normalize(position); vHeight = vDirection.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 horizonColor; uniform vec3 middleColor; uniform vec3 zenithColor;
      uniform vec3 sunDirection;
      uniform float gradientLow; uniform float gradientHigh; uniform float duskAmount; uniform float eveningAmount;
      varying float vHeight; varying vec3 vDirection;
      void main() {
        float dayT = smoothstep(gradientLow, gradientHigh, vHeight);
        vec3 dayColor = mix(horizonColor, zenithColor, dayT);
        float duskUpperT = smoothstep(0.08, 0.40, vHeight);
        vec3 duskBase = mix(middleColor * 0.48, mix(middleColor, zenithColor, duskUpperT), smoothstep(-0.30, 0.025, vHeight));
        float warmBand = smoothstep(-0.015, 0.002, vHeight) * (1.0 - smoothstep(0.025, 0.065, vHeight));
        vec3 duskColor = mix(duskBase, horizonColor, warmBand * 0.62);
        vec3 color = mix(dayColor, duskColor, duskAmount);
        if (eveningAmount > 0.5) {
          float height = max(vHeight, 0.0);
          vec3 atmosphere = mix(horizonColor, middleColor, smoothstep(-0.035, 0.30, vHeight));
          atmosphere = mix(atmosphere, zenithColor, smoothstep(0.10, 0.80, height));
          float sunFacing = max(dot(normalize(vDirection), sunDirection), 0.0);
          float sunAzimuth = max(dot(normalize(vDirection.xz + vec2(0.00001)), normalize(sunDirection.xz)), 0.0);
          float horizonHaze = 1.0 - smoothstep(-0.04, 0.34, vHeight);
          atmosphere = mix(atmosphere, vec3(0.68, 0.35, 0.30), horizonHaze * 0.12);
          float warmScatter = pow(sunAzimuth, 4.0) * horizonHaze;
          atmosphere = mix(atmosphere, vec3(1.0, 0.39, 0.23), warmScatter * 0.70);
          float angle = acos(clamp(sunFacing, -1.0, 1.0));
          float aureole = 1.0 - smoothstep(0.025, 0.22, angle);
          atmosphere += vec3(1.0, 0.50, 0.17) * aureole * 0.19;
          float disc = 1.0 - smoothstep(0.018, 0.025, angle);
          atmosphere = mix(atmosphere, vec3(1.0, 0.74, 0.38), disc);
          color = atmosphere;
        }
        gl_FragColor = vec4(color, 1.0);
        if (eveningAmount > 0.5) gl_FragColor = linearToOutputTexel(gl_FragColor);
      }
    `,
  }),
);
skyDome.renderOrder = -10;
scene.add(skyDome);
const duskSky = new THREE.Group();
duskSky.visible = worldTimeOfDay === 'dusk';
skyDome.add(duskSky);
let skyMoon: THREE.Mesh | undefined;
{
  // One camera-following sky group: no per-star meshes, lights or updates.
  const starPositions = new Float32Array(150 * 3);
  const starColors = new Float32Array(150 * 3);
  for (let index = 0; index < 150; index += 1) {
    const azimuth = index * 2.3999632297;
    const elevation = 0.15 + ((index * 73) % 101) / 101 * 0.78;
    const radius = SKY_DOME_RADIUS * 0.95;
    starPositions[index * 3] = Math.cos(azimuth) * Math.cos(elevation) * radius;
    starPositions[index * 3 + 1] = Math.sin(elevation) * radius;
    starPositions[index * 3 + 2] = Math.sin(azimuth) * Math.cos(elevation) * radius;
    const brightness = 0.68 + ((index * 47) % 31) / 100;
    starColors[index * 3] = brightness * 0.92;
    starColors[index * 3 + 1] = brightness * 0.96;
    starColors[index * 3 + 2] = brightness;
  }
  const starsGeometry = new THREE.BufferGeometry();
  starsGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starsGeometry.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
  const stars = new THREE.Points(starsGeometry, new THREE.PointsMaterial({ vertexColors: true, size: 3, sizeAttenuation: false, transparent: true, opacity: 0.88, depthTest: true, depthWrite: false, fog: false, toneMapped: false }));
  stars.renderOrder = -9;
  duskSky.add(stars);
  const moonDirection = new THREE.Vector3(0.42, 0.13, -0.90).normalize();
  const moonPosition = moonDirection.multiplyScalar(SKY_DOME_RADIUS * 0.9);
  const moonHalo = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.ShaderMaterial({
    transparent: true,
    depthTest: true,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vUv; void main() { float radius = length(vUv - 0.5) * 2.0; float alpha = (1.0 - smoothstep(0.08, 1.0, radius)) * 0.14; gl_FragColor = vec4(0.86, 0.91, 1.0, alpha); }',
  }));
  moonHalo.position.copy(moonPosition);
  moonHalo.scale.setScalar(1_000);
  moonHalo.lookAt(0, 0, 0);
  moonHalo.renderOrder = -8;
  skyMoon = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: 0xfff2d4, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
  skyMoon.position.copy(moonPosition).multiplyScalar(0.999);
  skyMoon.scale.setScalar(680);
  skyMoon.lookAt(0, 0, 0);
  skyMoon.renderOrder = -7;
  duskSky.add(moonHalo, skyMoon);
}

function setLocalTimePreset(requestedPreset: unknown): void {
  const preset = resolveCityTimePreset(activeCity!, requestedPreset);
  if (skyDuelMode || airAssaultMode) return;
  worldTimeOfDay = preset;
  visualConfig = timeVisuals[preset];
  SKY_COLOR = visualConfig.background;
  (scene.background as THREE.Color).setHex(SKY_COLOR);
  skyAmbient.color.setHex(visualConfig.ambientSky);
  skyAmbient.groundColor.setHex(visualConfig.ambientGround);
  skyAmbient.intensity = visualConfig.ambientIntensity;
  sun.color.setHex(visualConfig.sunColor);
  sun.intensity = visualConfig.sunIntensity;
  sun.position.set(visualConfig.sunPosition[0], visualConfig.sunPosition[1], visualConfig.sunPosition[2]);
  renderer.toneMappingExposure = isDallas ? preset === 'evening' ? 0.82 : 1.23 : 1.16;
  const uniforms = (skyDome.material as THREE.ShaderMaterial).uniforms;
  (uniforms.horizonColor.value as THREE.Color).setHex(visualConfig.horizon);
  (uniforms.middleColor.value as THREE.Color).setHex(visualConfig.middle);
  (uniforms.zenithColor.value as THREE.Color).setHex(visualConfig.zenith);
  uniforms.gradientLow.value = visualConfig.gradientLow;
  uniforms.gradientHigh.value = visualConfig.gradientHigh;
  uniforms.duskAmount.value = visualConfig.duskAmount;
  uniforms.eveningAmount.value = visualConfig.eveningAmount;
  (uniforms.sunDirection.value as THREE.Vector3).copy(sun.position).normalize();
  duskSky.visible = preset === 'dusk';
  territoryWallMaterial.uniforms.curtainAlpha.value = preset === 'dusk' ? 0.65 : 0.55;
  ambientTraffic?.setTimeOfDay(preset);
  cityWorld.configureWorldVisuals?.({ quality: worldVisualQuality, timeOfDay: preset });
  cityWorld.setTimeOfDay?.(preset);
}
window.addEventListener('airport-chaos-time-change', (event) => setLocalTimePreset((event as CustomEvent<unknown>).detail));

const depthOffsetDirection = renderer.capabilities.reversedDepthBuffer ? 1 : -1;
let cityScene = new THREE.Scene();
scene.add(cityScene);
const yieldLaunch = cityPreparationBudget();
let { obstacleBounds, mountainBounds, waterBounds } = await createWorld(cityScene, depthOffsetDirection);
await yieldLaunch();
if (skyDuelMode) scene.getObjectByName('dallas-scenic-balloons-and-boats')?.removeFromParent();
// City gameplay configuration owns repair placement; these are intentionally
// tiny shared meshes, not streamed world detail or collectables.
const repairBeaconGroup = new THREE.Group();
const repairBeaconGeometry = new THREE.TorusGeometry(22, 1.8, 8, 28);
const repairBeaconMaterial = new THREE.MeshBasicMaterial({ color: visualLanguage.repair.color, transparent: true, opacity: 0.82, depthWrite: false, toneMapped: false });
const repairHeartCanvas = document.createElement('canvas');
repairHeartCanvas.width = repairHeartCanvas.height = 256;
const repairHeartContext = repairHeartCanvas.getContext('2d')!;
repairHeartContext.shadowColor = '#ff5c77';
repairHeartContext.shadowBlur = 25;
repairHeartContext.fillStyle = visualLanguage.repairHeart.color;
repairHeartContext.font = 'bold 200px sans-serif';
repairHeartContext.textAlign = 'center';
repairHeartContext.textBaseline = 'middle';
repairHeartContext.strokeStyle = '#fff0f5';
repairHeartContext.lineWidth = 6;
repairHeartContext.strokeText('♥', 128, 134);
repairHeartContext.fillText('♥', 128, 134);
const repairHeartMaterial = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(repairHeartCanvas), transparent: true, depthWrite: false, toneMapped: false });
const repairHeartSprites = new Map<string, THREE.Sprite>();
const repairHeartTimers = new Map<string, number>();
const repairHeartCooldownUntil = new Map<string, number>();
const airAssaultRepairBeacons=airAssaultHearts.map(heart=>({...heart,altitudeAgl:heart.y-groundPlaneY(heart.x,heart.z)}));
let repairMapMarkers = (airAssaultMode?airAssaultRepairBeacons:repairsForCity(cityId)).map((beacon) => ({ ...beacon, cooldownUntil: 0 }));
let repairMapMarkerById = new Map(repairMapMarkers.map((beacon) => [beacon.id, beacon]));
function setHeartCooldown(id: string, remainingMs: number): void {
  const heart = repairHeartSprites.get(id);
  const marker = repairMapMarkerById.get(id);
  if (!heart) return;
  const oldTimer = repairHeartTimers.get(id);
  if (oldTimer !== undefined) window.clearTimeout(oldTimer);
  const cooldownUntil = Date.now() + remainingMs;
  repairHeartCooldownUntil.set(id, cooldownUntil);
  if (marker) marker.cooldownUntil = cooldownUntil;
  heart.visible = remainingMs <= 0;
  if (remainingMs > 0) repairHeartTimers.set(id, window.setTimeout(() => {
    heart.visible = true;
    if (marker) marker.cooldownUntil = 0;
    repairHeartCooldownUntil.delete(id);
    repairHeartTimers.delete(id);
  }, remainingMs));
  else repairHeartTimers.delete(id);
}
function rebuildRepairBeacons():void {
for (const beacon of airAssaultMode ? airAssaultRepairBeacons : repairsForCity(cityId)) {
  if (beacon.kind === 'heart') {
    const heart = new THREE.Sprite(repairHeartMaterial);
    heart.position.set(beacon.x, groundPlaneY(beacon.x, beacon.z) + beacon.altitudeAgl, beacon.z);
    heart.scale.set(128,128,1);
    repairBeaconGroup.add(heart);
    repairHeartSprites.set(beacon.id, heart);
    continue;
  }
  const ring = new THREE.Mesh(repairBeaconGeometry, repairBeaconMaterial);
  ring.rotation.x = Math.PI * 0.5;
  ring.position.set(beacon.x, groundPlaneY(beacon.x, beacon.z) + 2.5, beacon.z);
  repairBeaconGroup.add(ring);
}
}
rebuildRepairBeacons();
scene.add(repairBeaconGroup);
repairBeaconGroup.visible = !skyDuelMode;
await yieldLaunch();
let adPlacementManager = await AdPlacementManager.create(scene, cityId, adPlacements, adDebugMode, getTerrainHeight, cityWorld.hasWorldBuildingDetailAt, worldVisualQuality, depthOffsetDirection);
adPlacementManager.setEnabled(!skyDuelMode);
const requestedLaunchMode = new URLSearchParams(window.location.search).get(LAUNCH_MODE_PARAM);
const worldSponsorshipAllowed = !appStoreRelease && (launchMode === 'free-fly' || soloExploreMode) &&
  (requestedLaunchMode === null || requestedLaunchMode === 'free-fly') && !trainingRequested;
let worldSponsorRequest = 0;
let worldSponsorTimer: ReturnType<typeof setTimeout> | undefined;
let worldSponsorActive = true;
async function refreshWorldSponsorship(): Promise<void> {
  if (cityId!=='dallas'||!worldSponsorshipAllowed || !worldSponsorActive) return;
  const request = ++worldSponsorRequest;
  if (worldSponsorTimer) clearTimeout(worldSponsorTimer);
  worldSponsorTimer = undefined;
  const catalog = await getSponsorCatalog(true);
  if (request !== worldSponsorRequest || !worldSponsorActive) return;
  setSponsorMeasurementCatalog(catalog);
  adPlacementManager.setSponsorMeasurementEnabled(catalog.measurementEnabled);
  adPlacementManager.setWorldSponsors(catalog.world.filter(item => item.cityId === cityId));
  if (catalog.world.length && catalog.maxAgeMs > 0) worldSponsorTimer = setTimeout(() => {
    adPlacementManager.setWorldSponsors([]);
    void refreshWorldSponsorship();
  }, catalog.maxAgeMs);
}
function stopWorldSponsorship(): void {
  void flushSponsorMeasurements();
  worldSponsorActive = false;
  worldSponsorRequest += 1;
  if (worldSponsorTimer) clearTimeout(worldSponsorTimer);
  worldSponsorTimer = undefined;
  adPlacementManager.setSponsorMeasurementEnabled(false);
  adPlacementManager.setWorldSponsors([]);
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) void refreshWorldSponsorship();
});
window.addEventListener('pagehide', stopWorldSponsorship);
window.addEventListener('pageshow', event => {
  if (event.persisted) { worldSponsorActive = true; void refreshWorldSponsorship(); }
});
void refreshWorldSponsorship();
await yieldLaunch();
let ambientTraffic = !airAssaultMode && !soloExploreMode && cityWorld.ambientTrafficConfig
  ? new AmbientTrafficSystem(scene, cityWorld.ambientTrafficConfig, getTerrainHeight, worldVisualQuality === 'high' && !skyDuelMode)
  : undefined;
ambientTraffic?.setTimeOfDay(worldTimeOfDay);
await yieldLaunch();
let configuredWeatherZones = weatherZonesForCity(cityId);
let activeWeatherZone: WeatherZone | undefined;
let weatherZoneCheckAt = 0;
let weatherAnalyticsAt = 0;

function enabledWeatherZoneIds(): Set<string> {
  const enabled = new Set<string>();
  for (const zone of configuredWeatherZones) {
    if (zone.type === 'dusk_signal') { if (worldTimeOfDay === 'dusk') enabled.add(zone.id); continue; }
    if (zone.type === 'storm') {
      if (cityEvent?.lifecycle === 'active' && (cityEvent.riskMode === 'storm' || cityEvent.eventType === 'stormLanding') && (!zone.eventId || zone.eventId === cityEvent.eventType)) enabled.add(zone.id);
      continue;
    }
    if (zone.type === 'fog') { if (cityEvent?.lifecycle === 'active' && cityEvent.eventType === 'fogApproach') enabled.add(zone.id); continue; }
    enabled.add(zone.id);
  }
  return enabled;
}

function updateLocalWeather(now: number): void {
  if (now < weatherZoneCheckAt) return;
  weatherZoneCheckAt = now + 250;
  const next = guidedTutorialActive ? undefined : weatherZoneAt(configuredWeatherZones, airplane.position, enabledWeatherZoneIds());
  if (next?.id === activeWeatherZone?.id) return;
  const previous = activeWeatherZone;
  activeWeatherZone = next;
  if(next?.type==='storm')audioManager.playEffect('thunder',{gain:.45,cooldown:8});
  document.body.dataset.weather = next?.type ?? 'clear';
  if (!syntheticAnalytics) return;
  if (next && now - weatherAnalyticsAt > 2_000) {
    weatherAnalyticsAt = now;

    if (connectionReady()) socket.send(JSON.stringify({ type:'analyticsEvent', event:'chaos_weather_zone_entered', source:next.type }));
  } else if (previous && connectionReady()) {
    socket.send(JSON.stringify({ type:'analyticsEvent', event:'chaos_weather_zone_exited', source:previous.type }));
  }
}
const eventCrate = new THREE.Mesh(
  new THREE.BoxGeometry(18, 14, 18),
  new THREE.MeshStandardMaterial({ color: 0xffa52c, emissive: 0x4c2300, emissiveIntensity: 0.7, roughness: 0.55 }),
);
eventCrate.visible = false;
eventCrate.castShadow = false;
scene.add(eventCrate);
const chaosGateMaterial = new THREE.MeshBasicMaterial({ color: 0xffaa42, transparent: true, opacity: 0.88, depthWrite: false, toneMapped: false });
const chaosGates = Array.from({ length: 6 }, () => {
  const gate = new THREE.Mesh(new THREE.TorusGeometry(78, 4.5, 8, 30), chaosGateMaterial.clone());
  gate.add(createRingSponsor({ type: 'RING_SPONSOR', campaignId: 'airport-chaos' }, 78));
  gate.visible = false;
  scene.add(gate);
  return gate;
});
function createMissionEventMarker(): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 64;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }));
  marker.userData.canvas = canvas;
  marker.scale.set(32, 6.4, 1);
  marker.renderOrder = 8;
  marker.visible = false;
  return marker;
}
function paintMissionEventMarker(marker: THREE.Sprite, label: string, health?: number, maximum?: number): void {
  const signature = `${label}|${health ?? ''}|${maximum ?? ''}`;
  if (marker.userData.signature === signature) return;
  marker.userData.signature = signature;
  const canvas = marker.userData.canvas as HTMLCanvasElement;
  const context = canvas.getContext('2d')!;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = 'rgba(5, 17, 27, 0.84)';
  context.fillRect(4, 4, 312, 56);
  context.strokeStyle = visualLanguage.mission.color;
  context.lineWidth = 4;
  context.strokeRect(5, 5, 310, 54);
  context.fillStyle = '#ffffff';
  context.font = '800 25px ui-sans-serif, system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(`${visualLanguage.mission.icon} ${label}${health === undefined ? '' : ` · ${Math.max(0, health)}/${maximum ?? health} HP`}`, 160, 32, 300);
  (marker.material as THREE.SpriteMaterial).map!.needsUpdate = true;
}
const missionEventMarker = createMissionEventMarker();
scene.add(missionEventMarker);
const missionLocationMarker = new THREE.Group();
const missionLocationRing = new THREE.Mesh(
  new THREE.TorusGeometry(220, 10, 6, 32),
  new THREE.MeshBasicMaterial({ color: visualLanguage.mission.color, transparent: true, opacity: 0.72, depthWrite: false, toneMapped: false }),
);
missionLocationRing.rotation.x = Math.PI / 2;
missionLocationRing.position.y = 20;
const missionLocationBeam = new THREE.Mesh(
  new THREE.CylinderGeometry(7, 22, 620, 8, 1, true),
  new THREE.MeshBasicMaterial({ color: visualLanguage.mission.color, transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
);
missionLocationBeam.position.y = 310;
const missionLocationLabel = createMissionEventMarker();
missionLocationLabel.scale.set(280, 56, 1);
missionLocationLabel.position.y = 670;
missionLocationLabel.visible = true;
missionLocationMarker.add(missionLocationRing, missionLocationBeam, missionLocationLabel);
missionLocationMarker.visible = false;
scene.add(missionLocationMarker);
const COLLISION_CELL_SIZE = 600;
const COLLISION_PADDING = 3.5;

function collisionCellKey(cellX: number, cellZ: number): number {
  return cellX * 65_536 + cellZ;
}

function buildCollisionGrid<T>(
  entries: ReadonlyArray<T>,
  centerX: (entry: T) => number,
  centerZ: (entry: T) => number,
  radiusX: (entry: T) => number,
  radiusZ: (entry: T) => number,
): Map<number, T[]> {
  const grid = new Map<number, T[]>();
  for (const entry of entries) {
    const x = centerX(entry);
    const z = centerZ(entry);
    const minCellX = Math.floor((x - radiusX(entry) - COLLISION_PADDING) / COLLISION_CELL_SIZE);
    const maxCellX = Math.floor((x + radiusX(entry) + COLLISION_PADDING) / COLLISION_CELL_SIZE);
    const minCellZ = Math.floor((z - radiusZ(entry) - COLLISION_PADDING) / COLLISION_CELL_SIZE);
    const maxCellZ = Math.floor((z + radiusZ(entry) + COLLISION_PADDING) / COLLISION_CELL_SIZE);
    for (let cellX = minCellX; cellX <= maxCellX; cellX += 1) {
      for (let cellZ = minCellZ; cellZ <= maxCellZ; cellZ += 1) {
        const key = collisionCellKey(cellX, cellZ);
        const cell = grid.get(key);
        if (cell) cell.push(entry);
        else grid.set(key, [entry]);
      }
    }
  }
  return grid;
}

let obstacleGrid = buildCollisionGrid(
  obstacleBounds,
  (obstacle) => obstacle.x,
  (obstacle) => obstacle.z,
  (obstacle) => obstacle.halfX,
  (obstacle) => obstacle.halfZ,
);
let mountainGrid = buildCollisionGrid(
  mountainBounds,
  (mountain) => mountain.x,
  (mountain) => mountain.z,
  (mountain) => mountain.radius,
  (mountain) => mountain.radius,
);
const noNearbyObstacles: typeof obstacleBounds = [];
const noNearbyMountains: typeof mountainBounds = [];

type ContractType = 'passenger' | 'cargo' | 'sightseeing' | 'intercept';

type ContractDefinition = {
  id: number;
  type: ContractType;
  aircraftType: AircraftType;
  originAirportId: AirportId;
  destinationAirportId: AirportId;
  regionNames: RegionName[];
};

type ActiveContract = {
  definition: ContractDefinition;
  departed: boolean;
  visitedRegions: Set<RegionName>;
  killCompleted: boolean;
};

const aircraftBodyGeometry = new THREE.CylinderGeometry(0.82, 1, 1, 14);
const aircraftNoseGeometry = new THREE.ConeGeometry(1, 1, 14);
const aircraftCockpitGeometry = new THREE.SphereGeometry(1, 14, 8);
const aircraftBoxGeometry = new THREE.BoxGeometry(1, 1, 1);
const aircraftEngineGeometry = new THREE.CylinderGeometry(1, 1, 1, 12);
const aircraftExhaustGeometry = new THREE.ConeGeometry(1, 1, 8);
const aircraftHubGeometry = new THREE.SphereGeometry(1, 10, 6);
const fighterWingGeometry = new THREE.BufferGeometry();
fighterWingGeometry.setAttribute(
  'position',
  new THREE.Float32BufferAttribute(
    [0, 0, -2.15, -3.4, 0, 1.15, 0, 0, 0.35, 0, 0, -2.15, 0, 0, 0.35, 3.4, 0, 1.15],
    3,
  ),
);
fighterWingGeometry.setIndex([0, 1, 2, 3, 4, 5]);
fighterWingGeometry.computeVertexNormals();

type AircraftVisuals = {
  propeller: THREE.Group | null;
  exhaustMaterial: THREE.MeshBasicMaterial | null;
  exhausts: THREE.Mesh[];
  boostMaterial: THREE.MeshBasicMaterial;
  boostTrails: THREE.Mesh[];
  fighterBoostEnvelope: number;
};

function isAircraftType(value: unknown): value is AircraftType {
  return typeof value === 'string' && value in aircraftDefinitions;
}

type PersistedPlayer = {
  version: 1;
  serverBacked?: boolean;
  pilotId: string;
  credits: number;
  selectedAircraft: AircraftType;
  displayName: string;
  muted: boolean;
  bestScore: number;
  discoveries: Partial<Record<CityId, string[]>>;
  totalDistance: number;
  successfulLandings: number;
  hintsEnabled: boolean;
  dismissedHints: readonly ContextualHintId[];
  navigationMarkersEnabled: boolean;
  onboardingSeen: boolean;
};

function createPilotId(): string {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `pilot-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function loadPlayerProgress(): PersistedPlayer {
  const fallbackCredits = 0;
  const fallbackName = 'Pilot';
  const fallback: PersistedPlayer = {
    version: 1,
    pilotId: createPilotId(),
    credits: fallbackCredits,
    selectedAircraft: 'trainer',
    displayName: fallbackName,
    muted: false,
    bestScore: 0,
    discoveries: {},
    totalDistance: 0,
    successfulLandings: 0,
    hintsEnabled: true,
    dismissedHints: [],
    navigationMarkersEnabled: true,
    onboardingSeen: false,
  };

  try {
    const stored = localStorage.getItem(PLAYER_STORAGE_KEY);
    if (!stored) return fallback;
    const value = JSON.parse(stored) as Partial<PersistedPlayer>;
    if (value.version !== 1) return fallback;
    const storedCredits = typeof value.credits === 'number' && Number.isFinite(value.credits) && value.credits >= 0
      ? Math.floor(value.credits)
      : fallbackCredits;
    // Local storage is a cache, never aircraft entitlement authority.
    const storedAircraft = flightTestMode && isAircraftType(value.selectedAircraft) && aircraftDisplayOrder.includes(value.selectedAircraft) ? value.selectedAircraft : 'trainer';
    const discoveries: Partial<Record<CityId, string[]>> = {};
    if (value.discoveries && typeof value.discoveries === 'object') {
      for (const city of ['milwaukee', 'dallas'] as const) {
        const ids = (value.discoveries as Partial<Record<CityId, unknown>>)[city];
        if (!Array.isArray(ids)) continue;
        discoveries[city] = [...new Set(ids.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 96))].slice(0, 256);
      }
    }
    return {
      version: 1,
      serverBacked: value.serverBacked === true,
      pilotId: typeof value.pilotId === 'string' && /^[a-zA-Z0-9-]{16,80}$/.test(value.pilotId) ? value.pilotId : createPilotId(),
      credits: storedCredits,
      selectedAircraft: storedAircraft,
      displayName: typeof value.displayName === 'string' && value.displayName.trim().length > 0 && value.displayName.length <= 32
        ? value.displayName
        : fallbackName,
      muted: typeof value.muted === 'boolean' ? value.muted : false,
      bestScore: typeof value.bestScore === 'number' && Number.isFinite(value.bestScore) && value.bestScore >= 0
        ? Math.floor(value.bestScore)
        : 0,
      discoveries,
      totalDistance: typeof value.totalDistance === 'number' && Number.isFinite(value.totalDistance) && value.totalDistance >= 0 ? value.totalDistance : 0,
      successfulLandings: typeof value.successfulLandings === 'number' && Number.isFinite(value.successfulLandings) && value.successfulLandings >= 0 ? Math.floor(value.successfulLandings) : 0,
      hintsEnabled: typeof value.hintsEnabled === 'boolean' ? value.hintsEnabled : true,
      dismissedHints: Array.isArray(value.dismissedHints)
        ? [...new Set(value.dismissedHints.filter((id): id is ContextualHintId => typeof id === 'string' && id in contextualHintDefinitions))].slice(0, 16)
        : [],
      navigationMarkersEnabled: typeof value.navigationMarkersEnabled === 'boolean' ? value.navigationMarkersEnabled : true,
      onboardingSeen: typeof value.onboardingSeen === 'boolean' ? value.onboardingSeen : false,
    };
  } catch {
    return fallback;
  }
}

const persistedPlayer = loadPlayerProgress();
let navigationMarkersEnabled = persistedPlayer.navigationMarkersEnabled;
const fallbackNavigationDestinations: readonly NavigationDestination[] = airports.map((airport) => ({
  id: airport.id,
  label: airport.name.toUpperCase(),
  x: airport.x,
  z: airport.z,
  kind: 'airport',
}));
let navigationBeacons = new NavigationBeaconSystem(
  scene,
  cityWorld.navigationDestinations ?? fallbackNavigationDestinations,
  getTerrainHeight,
);
navigationBeacons.setEnabled(navigationMarkersEnabled && !skyDuelMode);

function applyMissionFocus(attempt: JourneyAttemptState | null): void {
  const next = missionFocusForAttempt(attempt);
  const targetOneIntro = missionSharpshooterIntro && flightLaunchState === 'active' && attempt?.missionId === journeyDallasSharpshooter01.id;
  adPlacementManager.setEnabled(!skyDuelMode && !targetOneIntro && !(next && (attempt?.missionId === journeyDallas07.id || attempt?.missionId === journeyDallas24.id || attempt?.missionId === journeyDallas23.id || attempt?.missionId === journeyDallas22.id || attempt?.missionId === journeyDallas21.id || attempt?.missionId === journeyDallas20.id || (attempt?.missionId===journeyDallas19.id||attempt?.missionId===journeyDallas25.id||attempt?.missionId===journeyDallas21.id||attempt?.missionId===journeyDallas22.id||attempt?.missionId===journeyDallas23.id) || attempt?.missionId === journeyDallas18.id || attempt?.missionId === journeyDallas17.id || attempt?.missionId === journeyDallas08.id || attempt?.missionId === journeyDallas09.id || attempt?.missionId === journeyDallas10.id || attempt?.missionId === journeyDallas11.id || attempt?.missionId === journeyDallas12.id || attempt?.missionId === journeyDallasTerritoryDefense01.id || attempt?.missionId === journeyDallas13.id || attempt?.missionId === journeyDallas14.id || Boolean(journeyCrossfireMission(attempt?.missionId)) || attempt?.missionId === journeyDallas04.id)));
  const nextBotIsolation = next !== null && attempt?.aiIsolated === true;
  const nextHunterId = next && attempt?.missionId === journeyDallas24.id
    ? attempt.legendaryPhase === 'ACE' ? attempt.targetId : null

    : next && (attempt?.missionId === journeyDallas13.id || attempt?.missionId === journeyDallas14.id || attempt?.missionId === journeyDallas17.id || attempt?.missionId === journeyDallas18.id || (attempt?.missionId===journeyDallas19.id||attempt?.missionId===journeyDallas25.id||attempt?.missionId===journeyDallas21.id||attempt?.missionId===journeyDallas22.id||attempt?.missionId===journeyDallas23.id)) ? attempt.targetId : attempt && journeyCrossfireMission(attempt.missionId) ? `${attempt.targetId ?? ''}:${attempt.secondaryTargetId ?? ''}` : null;
  flightGameRoot.classList.toggle('territory-capture-focus', next !== null && Boolean(journeyTerritoryCaptureMission(attempt?.missionId)));
  flightGameRoot.classList.toggle('mission4-clean-hud', next !== null && attempt?.missionId === journeyDallas04.id);
  flightGameRoot.classList.toggle('monster-arrival-focus', next !== null && (attempt?.missionId===journeyDallas19.id||attempt?.missionId===journeyDallas25.id||attempt?.missionId===journeyDallas21.id||attempt?.missionId===journeyDallas22.id||attempt?.missionId===journeyDallas23.id));
  flightGameRoot.classList.toggle('giant-incoming-focus',next!==null && (attempt?.missionId===journeyDallas07.id || attempt?.missionId===journeyDallas08.id || attempt?.missionId===journeyDallas09.id || attempt?.missionId===journeyDallas10.id || attempt?.missionId===journeyDallas11.id || attempt?.missionId===journeyDallas12.id));
  if (missionFocus === next && botIsolationActive === nextBotIsolation && focusedHunterId === nextHunterId) return;
  missionFocus = next;
  botIsolationActive = nextBotIsolation;
  focusedHunterId = nextHunterId;
  for (const [id,sprite] of repairHeartSprites) {
    const marker=repairMapMarkerById.get(id);sprite.visible=!marker||marker.cooldownUntil<=Date.now();
  }
  for (const child of repairBeaconGroup.children) if (child instanceof THREE.Mesh) child.visible=true;
  flightGameRoot.classList.toggle('mission-focus-active', next !== null);
  navigationBeacons.setEnabled(!skyDuelMode && navigationMarkersEnabled && (next?.showUnrelatedAirportLabels ?? true) && (next?.showUnrelatedLandmarkLabels ?? true));
  ambientTraffic?.setMissionFocus(next !== null && !next.showAmbientAIAircraft);
  territoryBorderRefreshAt = 0;
  if (journeyTerritoryCaptureMission(attempt?.missionId)) refreshTerritoryBorders();
  if (next) for (const entry of territoryBorders) { entry.wall.visible = false; entry.label.hidden = true; }
  if (selectedCombatTarget?.remote.isBot && unrelatedFocusedBot(selectedCombatTarget.remote.playerId)) clearCombatTarget();
  if (focusedBotsAreSafe()) for (const [id, projectile] of clientProjectiles) {
    if (projectile.ownerIsBot && unrelatedFocusedBot(projectile.ownerId)) removeClientProjectile(id);
  }
  updateDynamicEventHud();
  updateContractPanel();
  updateCaptureHud();
  updateTerritoryLabels();
}

function createAirplane(type: AircraftType, remote = false): THREE.Group {
  const definition = aircraftDefinitions[type];
  const plane = new THREE.Group();
  const airframeRoot = new THREE.Group();
  airframeRoot.name = 'aircraft-visual-root';
  const presentationScale = aircraftPresentationScale[type];
  airframeRoot.userData.presentationScale = presentationScale;
  airframeRoot.scale.setScalar((remote ? remoteAircraftScale : 1) * presentationScale);
  plane.add(airframeRoot);
  const fallback = new THREE.Group();
  fallback.name = `aircraft-fallback-${type}`;
  airframeRoot.add(fallback);
  const bodyMaterial = new THREE.MeshStandardMaterial({ color: remote && type !== 'fighter' ? 0xe05252 : definition.bodyColor, roughness: 0.55 });
  bodyMaterial.name = 'AC_LIVERY_BASE';
  const accentMaterial = new THREE.MeshStandardMaterial({ color: remote && type !== 'fighter' ? 0x9e1f2b : definition.accentColor, roughness: 0.5 });
  accentMaterial.name = 'AC_LIVERY_PRIMARY';
  const dark = new THREE.MeshStandardMaterial({ color: 0x18323f, roughness: 0.35 });
  const exhaustMaterial = type === 'trainer' ? null : type === 'fighter' ? fighterExhaustMaterial()
    : new THREE.MeshBasicMaterial({
      color: 0x7adfff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    });
  const boostMaterial = new THREE.MeshBasicMaterial({
    color: type === 'fighter' ? 0xff4d1f : type === 'trainer' ? 0xd8f4ff : 0x9eeaff,
    toneMapped: type !== 'fighter',
    vertexColors: type === 'fighter',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const visuals: AircraftVisuals = {
    propeller: null,
    exhaustMaterial,
    exhausts: [],
    boostMaterial,
    boostTrails: [],
    fighterBoostEnvelope: 0,
  };
  const fighterExhaustSocket = type === 'fighter' ? new THREE.Group() : null;
  if (fighterExhaustSocket) {
    fighterExhaustSocket.name = 'fighter-exhaust-effects';
    airframeRoot.add(fighterExhaustSocket);
  }

  const addBox = (
    width: number,
    height: number,
    depth: number,
    x: number,
    y: number,
    z: number,
    material: THREE.Material,
    rotationY = 0,
    rotationZ = 0,
  ): THREE.Mesh => {
    const part = new THREE.Mesh(aircraftBoxGeometry, material);
    part.scale.set(width, height, depth);
    part.position.set(x, y, z);
    part.rotation.set(0, rotationY, rotationZ);
    fallback.add(part);
    return part;
  };

  const addEngine = (x: number, y: number, z: number, length: number, radius: number): void => {
    const pod = new THREE.Mesh(aircraftEngineGeometry, dark);
    pod.rotation.x = Math.PI / 2;
    pod.scale.set(radius, length, radius);
    pod.position.set(x, y, z);
    fallback.add(pod);
  };

  const addExhaustEffect = (x: number, y: number, z: number, radius: number, configuredBoostLength?: number): void => {
    const baseLength = type === 'fighter' ? 1.25 : 1.45;
    if (fighterExhaustSocket) {
      fighterExhaustSocket.position.set(x, y, z);
      const exhaust = new THREE.Mesh(fighterExhaustGeometry, exhaustMaterial!);
      exhaust.rotation.x = Math.PI / 2;
      exhaust.scale.set(radius * 0.83, baseLength, radius * 0.83);
      exhaust.userData.baseLength = baseLength;
      fighterExhaustSocket.add(exhaust);
      visuals.exhausts.push(exhaust);
    } else if (exhaustMaterial) {
      const exhaust = new THREE.Mesh(aircraftExhaustGeometry, exhaustMaterial);
      exhaust.rotation.x = Math.PI / 2;
      exhaust.scale.set(radius * 0.34, baseLength, radius * 0.34);
      exhaust.position.set(x, y, z + baseLength * 0.46);
      exhaust.userData.baseLength = baseLength;
      airframeRoot.add(exhaust);
      visuals.exhausts.push(exhaust);
    }
    const boostTrail = new THREE.Mesh(fighterExhaustSocket ? fighterBoostGeometry : aircraftExhaustGeometry, boostMaterial);
    const boostLength = configuredBoostLength ?? (fighterExhaustSocket ? 0.9 : baseLength * 1.9);
    const boostRadius = radius * (fighterExhaustSocket ? 0.6 : 0.52);
    boostTrail.rotation.x = Math.PI / 2;
    boostTrail.scale.set(boostRadius, boostLength, boostRadius);
    if (!fighterExhaustSocket) boostTrail.position.set(x, y, z + boostLength * 0.46);
    (fighterExhaustSocket ?? airframeRoot).add(boostTrail);
    boostTrail.userData.baseLength = boostLength;
    boostTrail.visible = false;
    visuals.boostTrails.push(boostTrail);
  };

  const body = new THREE.Mesh(aircraftBodyGeometry, bodyMaterial);
  body.rotation.x = Math.PI / 2;
  body.scale.set(definition.bodyRadius, definition.bodyLength, definition.bodyRadius);
  fallback.add(body);

  const nose = new THREE.Mesh(aircraftNoseGeometry, type === 'fighter' ? dark : accentMaterial);
  nose.rotation.x = -Math.PI / 2;
  nose.scale.set(definition.bodyRadius * 0.9, definition.noseLength, definition.bodyRadius * 0.9);
  nose.position.z = -(definition.bodyLength + definition.noseLength) / 2;
  fallback.add(nose);

  const cockpit = new THREE.Mesh(aircraftCockpitGeometry, dark);
  cockpit.scale.set(
    definition.bodyRadius * (type === 'fighter' ? 0.72 : 0.78),
    definition.bodyRadius * 0.42,
    definition.bodyRadius * (type === 'fighter' ? 1.75 : 1.25),
  );
  cockpit.position.set(0, definition.bodyRadius * 0.8, -definition.bodyLength * (type === 'fighter' ? 0.3 : 0.24));
  fallback.add(cockpit);

  if (type === 'trainer') {
    addBox(definition.wingSpan, 0.16, definition.wingDepth, 0, 0.05, -0.15, accentMaterial);
    addBox(definition.tailSpan, 0.13, 0.72, 0, 0.35, definition.bodyLength * 0.42, accentMaterial);
    addBox(0.13, 1.55, 1.05, 0, 0.78, definition.bodyLength * 0.41, accentMaterial);
    const propeller = new THREE.Group();
    propeller.position.z = -definition.bodyLength / 2 - definition.noseLength - 0.08;
    const hub = new THREE.Mesh(aircraftHubGeometry, dark);
    hub.scale.setScalar(0.28);
    propeller.add(hub);
    const bladeA = new THREE.Mesh(aircraftBoxGeometry, accentMaterial);
    bladeA.scale.set(0.13, 3.2, 0.08);
    propeller.add(bladeA);
    const bladeB = new THREE.Mesh(aircraftBoxGeometry, accentMaterial);
    bladeB.scale.set(3.2, 0.13, 0.08);
    propeller.add(bladeB);
    // The primitive propeller is part of the fallback model only. When the
    // GLB succeeds, its authored local propeller replaces this visual.
    fallback.add(propeller);
    visuals.propeller = propeller;
  } else if (type === 'privateJet') {
    for (const side of [-1, 1]) {
      addBox(definition.wingSpan * 0.55, 0.12, definition.wingDepth, side * definition.wingSpan * 0.23, 0, -0.05, accentMaterial, side * 0.3);
    }
    for (const { x, y, z } of aircraftEffectAnchors.privateJet) {
      const length = 1.65;
      addEngine(x, y, z - length / 2, length, 0.35);
      addBox(0.21, -y, 0.45, x, y / 2, z - 0.35, bodyMaterial);
    }
    addBox(definition.tailSpan, 0.12, 0.68, 0, 1.15, definition.bodyLength * 0.41, accentMaterial);
    addBox(0.07, 1.125, 0.525, 0, 0.5375, definition.bodyLength * 0.4, accentMaterial);
  } else if (type === 'cargo') {
    addBox(definition.wingSpan, 0.28, definition.wingDepth, 0, 0.35, -0.05, accentMaterial);
    addBox(definition.tailSpan, 0.2, 0.9, 0, 0.75, definition.bodyLength * 0.41, accentMaterial);
    addBox(0.22, 2.75, 1.45, 0, 1.32, definition.bodyLength * 0.39, accentMaterial);
    for (const side of [-1, 1]) {
      addEngine(side * definition.wingSpan * 0.23, -0.42, 0.05, 1.65, 0.38);
      addEngine(side * definition.wingSpan * 0.39, -0.38, 0.32, 1.45, 0.32);
    }
  } else {
    const deltaWings = new THREE.Mesh(fighterWingGeometry, bodyMaterial);
    deltaWings.scale.set(definition.wingSpan / 6.8, 1, definition.wingDepth / 2.2);
    deltaWings.position.z = -0.05;
    fallback.add(deltaWings);
    addBox(1.1, 0.025, 1.65, -1.08, 0.09, -0.65, accentMaterial, -0.34);
    addBox(1.1, 0.025, 1.65, 1.08, 0.09, -0.65, accentMaterial, 0.34);
    addBox(0.07, 0.8, 0.55, 0, 0.38, definition.bodyLength * 0.38, accentMaterial, 0.35);
    addEngine(0, -0.47, -0.52, 0.78, 0.27);
    addEngine(0, -0.18, 1.55, 2.7, 0.46);
  }

  for (const anchor of aircraftEffectAnchors[type]) {
    addExhaustEffect(anchor.x, anchor.y, anchor.z, anchor.radius, anchor.boostLength);
  }

  plane.traverse((part) => {
    if (part instanceof THREE.Mesh) {
      part.castShadow = false;
      part.receiveShadow = false;
    }
  });
  plane.userData.aircraftType = type;
  plane.userData.entityType = 'player';
  plane.userData.visuals = visuals;
  plane.userData.airframeRoot = airframeRoot;
  // Follow the visible airframe, including its runway and lift-off offset.
  const muzzle = aircraftMuzzleSockets[type];
  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.name = 'aircraft-muzzle-anchor';
  muzzleAnchor.position.set(muzzle.position.x, muzzle.position.y, muzzle.position.z);
  airframeRoot.add(muzzleAnchor);
  plane.userData.muzzleAnchor = muzzleAnchor;
  plane.userData.assetReady = attachAircraftAsset(plane, fallback, type, definition.bodyLength + definition.noseLength, definition.wingSpan, (model) => {
    if (!fighterExhaustSocket) return;
    const nozzle = model.getObjectByName('ExhaustSocket_Main');
    if (!nozzle) {
      if (import.meta.env.DEV) console.warn('Redspear GLB missing ExhaustSocket_Main; using fallback exhaust origin');
      return;
    }
    nozzle.add(fighterExhaustSocket);
    fighterExhaustSocket.position.set(0, 0, 0);
    }, airframeRoot, true);
  if (adDebugMode && !remote) attachAircraftLivery(plane, getAircraftLivery(cityId, adPlacements, type), definition);

  return plane;
}

function disposeAirplaneMaterials(plane: THREE.Group): void {
  disposeAircraftRig(plane);
  const materials = new Set<THREE.Material>();
  plane.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    if (part.userData.sharedAsset && !part.userData.cosmeticMaterialsCloned) return;
    if (Array.isArray(part.material)) {
      for (const material of part.material) materials.add(material);
    } else {
      materials.add(part.material);
    }
  });
  for (const material of materials) material.dispose();
}

const launchAircraft = (launchMode === 'free-fly' || soloExploreMode) && !trainingRequested ? flightLaunchAircraft(persistedPlayer.pilotId) : null;
let waitingForAuthoritativeAircraft = (launchMode === 'free-fly' || soloExploreMode) && !trainingRequested && !flightTestMode && !launchAircraft;
let aircraftType: AircraftType = flightTestMode ? persistedPlayer.selectedAircraft : launchAircraft?.type ?? 'trainer';
let competitiveFlight = !flightTestMode && usesCompetitiveAircraft({
  skyDuelMode, soloExploreMode, airAssaultMode, tutorialMode: trainingRequested, journeyMode,
});
let trainingFlight = trainingRequested;
function gameplayAircraftType(): AircraftType {
  return competitiveFlight ? competitiveAircraftType : aircraftType;
}
function flightDefinition(): AircraftDefinition {
  return trainingFlight ? trainingAircraftDefinition : aircraftDefinitions[gameplayAircraftType()];
}
let currentAircraft = flightDefinition();
let airplane = createAirplane(aircraftType);
function paintPlayerAircraft(equipped: Record<string, string>): void {
  applyEquippedLivery(airplane, aircraftType, flightPaintPreview && aircraftType === flightPaintPreview.aircraftType
    ? { ...equipped, [`livery:${aircraftType}`]: flightPaintPreview.id } : equipped);
}

const starterLivery = { 'livery:trainer': fallbackLiveryIds.trainer };
if (launchAircraft) paintPlayerAircraft(launchAircraft.equippedCosmetics);
else if (aircraftType === 'trainer' && !waitingForAuthoritativeAircraft) paintPlayerAircraft(starterLivery);
if (waitingForAuthoritativeAircraft) airplane.visible = false;
airplane.position.set(centralAirport.x, groundPlaneY(centralAirport.x, centralAirport.z + centralAirport.spawnOffset), centralAirport.z + centralAirport.spawnOffset);
scene.add(airplane);
const spawnPosition = airplane.position.clone();
let spawnHeading = centralAirport.heading;

const challengeModeEnabled = false;

const checkpointPositions = [
  new THREE.Vector3(0, 22, -20),
  new THREE.Vector3(0, 22, -85),
  new THREE.Vector3(0, 22, -150),
  new THREE.Vector3(45, 30, -215),
  new THREE.Vector3(100, 38, -205),
  new THREE.Vector3(125, 45, -130),
  new THREE.Vector3(95, 38, -45),
  new THREE.Vector3(45, 30, 15),
  new THREE.Vector3(-20, 25, 40),
  new THREE.Vector3(-75, 35, -10),
];

const checkpointRings = checkpointPositions.map((position, index) => {
  const material = new THREE.MeshStandardMaterial({
    color: 0x78c9dc,
    emissive: 0x163a45,
    transparent: true,
    opacity: 0.42,
    roughness: 0.4,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(8, 0.7, 16, 48), material);
  ring.position.copy(position);
  ring.lookAt(index === 0 ? airplane.position : checkpointPositions[index - 1]);
  ring.castShadow = true;
  ring.visible = challengeModeEnabled;
  scene.add(ring);
  return ring;
});

let activeCheckpoint = 0;
let score = 0;
let bestScore = persistedPlayer.bestScore;
let multiplier = 1;
let checkpointsPassed = 0;
let crashed = false;
let maxHealth = maxHealthForAircraft(aircraftType, { competitiveFlight });
let health = maxHealth;
let remainingTime = 12;
let speedBonus = 0;
let currentSpeed = 0;
let verticalSpeed = 0;
type FlightState = 'TAXI' | 'TAKEOFF' | 'FLYING' | 'LANDED' | 'CRASHED';
let flightState: FlightState = 'TAXI';
let onGround = true;
let takeoffRollMeters = 0;
let takeoffThrustBlend = 1;
let landedFeedbackTime = 0;
let credits = persistedPlayer.credits;
let skyTokens = 0;
let distanceFlown = 0;
let totalDistance = persistedPlayer.totalDistance;
let distanceCreditProgress = 0;
let flightDistanceSinceTakeoff = 0;
const flightRecapElement = document.querySelector<HTMLElement>('#flight-recap')!;
let flightRecap = { startedAt: 0, topSpeed: 0, maxAltitude: 0, kills: 0, discoveries: 0, territories: 0, eventResults: [] as string[], creditsAtStart: 0, xpAtStart: 0, seasonPointsAtStart: 0, recordsAtStart: {} as Record<string, number> };
let visibleRecap: { title: string; landing?: string } | undefined;
function beginFlightRecap(): void {
  flightRecap = { startedAt: Date.now(), topSpeed: 0, maxAltitude: 0, kills: 0, discoveries: 0, territories: 0, eventResults: [], creditsAtStart: serverProfile.credits, xpAtStart: serverProfile.pilotProgress.xp, seasonPointsAtStart: serverProfile.season?.points ?? 0, recordsAtStart: Object.fromEntries(Object.entries(serverProfile.personalRecords).map(([key, record]) => [key, record.value])) };
  visibleRecap = undefined; flightRecapElement.hidden = true;
}
function flightRecapLines(landing?: string, endedAt = Date.now()): string[] {
  const duration = flightRecap.startedAt ? Math.max(0, endedAt - flightRecap.startedAt) : 0;
  const lines = [`${(flightDistanceSinceTakeoff / 1000).toFixed(1)} KM · ${Math.floor(duration / 60000)}:${String(Math.floor(duration / 1000) % 60).padStart(2,'0')}`, `TOP SPEED ${Math.round(flightRecap.topSpeed * 1.943844).toLocaleString()} KT · MAX ALT ${Math.round(flightRecap.maxAltitude * 3.28084).toLocaleString()} FT`];
  if (landing) lines.push(landing); if (flightRecap.kills) lines.push(`${flightRecap.kills} KILLS`); if (flightRecap.discoveries) lines.push(`${flightRecap.discoveries} DISCOVERIES`); if (flightRecap.territories) lines.push(`${flightRecap.territories} TERRITORIES`);
  lines.push(...flightRecap.eventResults.slice(-2));
  const improvedRecords = Object.entries(serverProfile.personalRecords).filter(([key, record]) => record.value > (flightRecap.recordsAtStart[key] ?? -Infinity)).length;
  if (improvedRecords) lines.push(`${improvedRecords} RECORD${improvedRecords === 1 ? '' : 'S'} IMPROVED`);
  lines.push(`+${Math.max(0,serverProfile.credits-flightRecap.creditsAtStart)} CREDITS · +${Math.max(0,serverProfile.pilotProgress.xp-flightRecap.xpAtStart)} XP`);
  const seasonPoints=Math.max(0,(serverProfile.season?.points??0)-flightRecap.seasonPointsAtStart);if(seasonPoints)lines.push(`+${seasonPoints} SEASON POINTS`);
  return lines;
}
function showFlightRecap(title: string, landing?: string, announce = true): void {
  const duration = Math.max(0, Date.now() - flightRecap.startedAt); if (!flightRecap.startedAt || (duration < 15_000 && flightDistanceSinceTakeoff < 500)) return;
  const lines = flightRecapLines(landing);
  flightRecapElement.querySelector<HTMLElement>('[data-recap-title]')!.textContent=title; flightRecapElement.querySelector<HTMLElement>('[data-recap-stats]')!.textContent=lines.join('\n'); flightRecapElement.hidden=false;
  visibleRecap = { title, landing };
  if (announce && syntheticAnalytics && connectionReady()) socket.send(JSON.stringify({type:'analyticsEvent',event:'flight_recap_shown'}));
}
let successfulLandings = 0;
let totalSuccessfulLandings = persistedPlayer.successfulLandings;
let regionsDiscovered = 0;
const discoveredLocationsByCity = persistedPlayer.discoveries;
const discoveredLocationIds = new Set(discoveredLocationsByCity[cityId] ?? []);
let resetRegionsOnNextTakeoff = false;
const visitedRegionsThisFlight = new Set<RegionName>();
const landedAirportIds = new Set<AirportId>();
let lastSuccessfulAirportId: AirportId = centralAirport.id;
let contractSequence = 0;
let availableContract: ContractDefinition | null = null;
let activeContract: ActiveContract | null = null;
type Waypoint = { x: number; z: number; label?: string };
let waypoint: Waypoint | null = null;
let activePvpChallenge: { id: string; mode: 'dogfight' | 'airportSprint'; status: string; expiresAt: number } | null = null;
let cameraShakeTime = 0;
let checkpointPulseTime = 0;
let checkpointFlashIndex = -1;
let checkpointFlashTime = 0;
let displayName = persistedPlayer.displayName;

const finalScoreElement = document.querySelector<HTMLSpanElement>('#final-score')!;
const crashOverlay = document.querySelector<HTMLDivElement>('#crash-overlay')!;
const endTitleElement = document.querySelector<HTMLDivElement>('#end-title')!;
const crashActions=document.querySelector<HTMLElement>('.crash-actions')!;
document.querySelector<HTMLButtonElement>('[data-crash-restart]')!.addEventListener('click',()=>{ if (journeyMode) void retryJourneyMission(); else restartGame(); });
const nearMissMessageElement = document.querySelector<HTMLDivElement>('#near-miss-message')!;
const checkpointMessageElement = document.querySelector<HTMLDivElement>('#checkpoint-message')!;
const skyChallengeElement = document.querySelector<HTMLDivElement>('#sky-challenge')!;
const multiplayerInfoElement = document.createElement('div');
multiplayerInfoElement.className = 'sky-challenge hidden';
const gameplayInfoElement = journeyMode ? skyChallengeElement : multiplayerInfoElement;
if (journeyMode) {
  skyChallengeElement.innerHTML = '<div class="journey-hud-header"><strong data-journey-heading>MISSION</strong><span data-journey-bonus-badge hidden>' + bonusRibbonMarkup + '</span><span data-journey-header-timer hidden></span></div><strong class="journey-bonus-title" data-journey-bonus-title hidden></strong><span data-journey-objective></span><span data-journey-progress></span><span data-journey-target hidden></span><span data-journey-timer hidden></span><span data-journey-hint hidden></span><div class="journey-hud-segments"><i></i><i></i><i></i><i></i></div><div class="journey-hud-enemy" hidden><i></i></div>';
}
const missionStatusLayer = document.querySelector<HTMLDivElement>('#mission-status-layer')!;
missionStatusLayer.classList.toggle('journey-status-layer', journeyMode || trainingRequested || launchMode === 'free-fly' && !trainingRequested);
missionStatusLayer.prepend(gameplayInfoElement);
const gameplayInfoCard = new GameplayInfoCard(gameplayInfoElement);
const missionTerritoryCard = document.createElement('section');
missionTerritoryCard.className = 'mission-territory-card gameplay-info-card journey-hud has-mission-territories';
missionTerritoryCard.hidden = true;
missionTerritoryCard.setAttribute('aria-label', 'City territories');
const missionTerritoryToggle = document.createElement('button');
missionTerritoryToggle.type = 'button';
missionTerritoryToggle.className = 'mission-territory-toggle journey-hud-toggle';
missionTerritoryToggle.setAttribute('aria-label', 'Hide territory details');
missionTerritoryToggle.setAttribute('aria-expanded', 'true');
bindGameplayInfoTap(missionTerritoryToggle, () => {
  const collapsed = missionTerritoryCard.classList.toggle('is-collapsed');
  missionTerritoryToggle.setAttribute('aria-expanded', String(!collapsed));
  missionTerritoryToggle.setAttribute('aria-label', collapsed ? 'Show territory details' : 'Hide territory details');
});
missionTerritoryCard.append(missionTerritoryToggle);
missionStatusLayer.append(missionTerritoryCard);
gameplayInfoCard.setMode(journeyMode ? 'mission' : launchMode === 'free-fly' && !trainingRequested ? 'multiplayer' : 'none');
const journeyHudHeading = skyChallengeElement.querySelector<HTMLElement>('[data-journey-heading]');
const journeyHudHeaderTimer = skyChallengeElement.querySelector<HTMLElement>('[data-journey-header-timer]');
const journeyHudBonusBadge = skyChallengeElement.querySelector<HTMLElement>('[data-journey-bonus-badge]');
const journeyHudBonusTitle = skyChallengeElement.querySelector<HTMLElement>('[data-journey-bonus-title]');
const m19MissionObjective = 'Destroy The MONSTER Before Time Runs Out.';
const journeyMissionDefinitions = [journeyDallasMostWantedSurvival01,journeyDallasCaptureThree01, journeyDallasTerritoryHold01,journeyDallasTerritoryDomination01,journeyDallasTerritoryDefense01,journeyDallasTwinHunters01, journeyDallasCoinHunt01, journeyDallasSharpshooter01, journeyDallasSharpshooter02, journeyDallasSharpshooter03, journeyDallasSharpshooter04, journeyDallasSharpshooter05, journeyDallasAirportHop01, journeyDallasCapture01,
  journeyDallas01, journeyDallas02, journeyDallas03, journeyDallas04, journeyDallas05, journeyDallas06,
  journeyDallas13, journeyDallas14, journeyDallas16, journeyDallas17, journeyDallas18,
  journeyDallas07, journeyDallas08, journeyDallas09, journeyDallas10, journeyDallas11, journeyDallas12,
  journeyDallas25, journeyDallas20, journeyDallas21, journeyDallas22, journeyDallas23, journeyDallas19,
] as const;
function journeyTransportLabel(missionId?: string): string {
  return missionId === journeyDallas07.id || missionId === journeyDallas08.id || missionId === journeyDallas09.id || missionId === journeyDallas10.id ? 'GIANT' : 'TRANSPORT';
}
function journeyMissionHeading(id: string): string {
  const slot = journeyCategorySlot(id);
  if (slot?.kind === 'bonus') return 'BONUS ROUND';
  const title = slot?.title.toUpperCase() ?? 'MISSION';
  return slot?.missionNumber != null ? `M${slot.missionNumber}: ${title}` : title;
}
const journeyHudObjective = skyChallengeElement.querySelector<HTMLElement>('[data-journey-objective]');
const journeyHudProgress = skyChallengeElement.querySelector<HTMLElement>('[data-journey-progress]');
const journeyHudTarget = skyChallengeElement.querySelector<HTMLElement>('[data-journey-target]');
const journeyHudTimer = skyChallengeElement.querySelector<HTMLElement>('[data-journey-timer]');
const journeyHudHint = skyChallengeElement.querySelector<HTMLElement>('[data-journey-hint]');
const journeyHudSegmentRow = skyChallengeElement.querySelector<HTMLElement>('.journey-hud-segments');
const journeyHudSegments = [...skyChallengeElement.querySelectorAll<HTMLElement>('.journey-hud-segments i')];
if (journeyHudSegmentRow) {
  for (let index = 4; index < journeyDallas01.gates.length; index += 1) journeyHudSegmentRow.append(document.createElement('i'));
  journeyHudSegments.push(...[...journeyHudSegmentRow.querySelectorAll<HTMLElement>('i')].slice(4));
}
const journeyHudEnemy = skyChallengeElement.querySelector<HTMLElement>('.journey-hud-enemy');
const missionObjectiveGuidance = journeyMode ? new ObjectiveGuidance(flightGameRoot) : undefined;
let missionObjective: MissionObjective | null = null;
let journeyGateClearedUntil = 0;
let elevatorDepartureTurnSide: PrecisionTurnSide = null;
let elevatorDepartureAttemptId: string | null = null;
const journeyResultElement = document.createElement('div');
journeyResultElement.className = 'journey-result hidden';
journeyResultElement.innerHTML = '<div class="journey-result-card"><div class="journey-result-status-banner" aria-hidden="true"><span class="journey-result-status-mark">✓</span></div><p data-journey-result-heading>MISSION 01 · GOLDEN GATES</p><h2 data-journey-result-title></h2><strong data-journey-result-name>ROOKIE RUSH</strong><div data-journey-result-detail></div><div data-journey-result-reward><img class="journey-result-credits-icon" src="/media/hub/credits.avif" alt="" aria-hidden="true"><img class="journey-result-crash-icon" src="/media/hub/aircraft.png" alt="" aria-hidden="true"><div><span data-journey-reward-copy></span><small data-journey-loss-copy hidden>NO CREDITS LOST</small></div></div><section class="journey-result-checkpoint"><h3>Continue where you left off.</h3><button type="button" data-journey-ad><img src="/media/hub/watch-ad.jpg" alt="" aria-hidden="true"><span>WATCH AD<small>CONTINUE FREE</small></span></button><small data-journey-ad-notice role="status"></small></section><div class="journey-result-actions"><button type="button" data-journey-primary></button><button type="button" data-journey-exit>EXIT TO JOURNEY</button></div></div>';
const journeyResultCard = journeyResultElement.querySelector<HTMLElement>('.journey-result-card')!;
let trainingResultActive = false;
let flightEndResultActive = false;
let flightEndedAt = 0;
flightGameRoot.append(journeyResultElement);
const missionClearElement = document.createElement('div');
missionClearElement.className = 'mission-clear hidden';
missionClearElement.setAttribute('role', 'status');
missionClearElement.setAttribute('aria-label', 'Mission cleared');
const missionFireworkSparks = Array.from({ length: 12 }, (_, index) => `<i style="--angle:${index * 30}deg"></i>`).join('');
missionClearElement.innerHTML = '<div class="mission-clear-content"><div class="mission-clear-fireworks" aria-hidden="true">' + `<div class="mission-clear-firework">${missionFireworkSparks}</div>`.repeat(3) + '</div><div class="mission-clear-stars" aria-hidden="true">' + '<i></i>'.repeat(10) + '</div><div class="mission-clear-sparkles" aria-hidden="true">' + '<i></i>'.repeat(12) + '</div><div class="mission-clear-icon" aria-hidden="true"><span></span></div><strong>MISSION CLEARED</strong><span class="mission-clear-name">ROOKIE RUSH</span></div>';
flightGameRoot.append(missionClearElement);
const missionReward = new JourneyReward();
const missionCollection = new CreditCollection(
  journeyResultElement.querySelector<HTMLElement>('.journey-result-credits-icon')!,
  amount => { journeyResultElement.querySelector<HTMLElement>('[data-journey-reward-copy]')!.textContent = `+${amount.toLocaleString()} CREDITS`; },
);
document.addEventListener('visibilitychange', () => { if (document.hidden) missionCollection.stop(); });
journeyResultElement.querySelector<HTMLButtonElement>('[data-journey-primary]')!.addEventListener('click', () => {
  if (trainingResultActive) { navigateToDallasUnlock(); return; }
  if (flightEndResultActive) { if (syntheticAnalytics && connectionReady()) socket.send(JSON.stringify({ type: 'analyticsEvent', event: 'fly_again_clicked' })); restartGame(); return; }
  if (journeyAttempt?.status === 'COMPLETED') void exitFlightToHub(false, true, true);
  else void retryJourneyMission();
});
journeyResultElement.querySelector<HTMLButtonElement>('[data-journey-exit]')!.addEventListener('click', () => void exitFlightToHub(false, !flightEndResultActive));
registerUiBackLayer({
  id: 'journey-result',
  priority: uiBackPriority.blockingModal + 30,
  isActive: () => !journeyResultElement.classList.contains('hidden'),
  close: () => { if (trainingResultActive) navigateToDallasUnlock(); else void exitFlightToHub(false, !flightEndResultActive); },
});
const dynamicEventElement = document.querySelector<HTMLElement>('#dynamic-event')!;
const dynamicEventNameElement = document.querySelector<HTMLElement>('#dynamic-event-name')!;
const dynamicEventObjectiveElement = document.querySelector<HTMLElement>('#dynamic-event-objective')!;
const dynamicEventSponsorElement = document.querySelector<HTMLElement>('#dynamic-event-sponsor')!;
const dynamicEventJoinElement = document.querySelector<HTMLButtonElement>('#dynamic-event-join')!;
const dynamicEventSkipElement = document.querySelector<HTMLButtonElement>('#dynamic-event-skip')!;
const formationStatusElement = document.querySelector<HTMLElement>('#formation-status')!;
formationStatusElement.closest<HTMLElement>('#social-panel')!.hidden = !cityRules.competitiveEnabled;
const citySelectorElement = document.querySelector<HTMLElement>('#city-selector')!;
const garageOverlayElement = document.querySelector<HTMLElement>('#garage-overlay')!;
const pilotMenuOverlayElement = document.querySelector<HTMLElement>('#pilot-menu-overlay')!;
const flightMenuButtonElement = document.querySelector<HTMLButtonElement>('#flight-menu-button')!;
const journeyPauseButtonElement = document.querySelector<HTMLButtonElement>('#journey-pause-button')!;
journeyPauseButtonElement.hidden = true;
const flightGarageButtonElement = document.querySelector<HTMLButtonElement>('#flight-garage-button')!;
const flightMapButtonElement = document.querySelector<HTMLButtonElement>('#flight-map-button')!;
const flightAccountButtonElement = document.querySelector<HTMLButtonElement>('#flight-account-button')!;
const flightAccountAvatarElement = document.querySelector<HTMLImageElement>('#flight-account-avatar')!;
const flightAccountLabelElement = document.querySelector<HTMLElement>('#flight-account-label')!;
const desktopControlsHelpElement = document.querySelector<HTMLElement>('#desktop-controls-help')!;
const desktopControlsHelpToggleElement = document.querySelector<HTMLButtonElement>('#desktop-controls-help-toggle')!;
const desktopControlsHelpItemsElement = document.querySelector<HTMLElement>('#desktop-controls-help-items')!;
const contextualHintElement = document.querySelector<HTMLElement>('#contextual-hint')!;
const contextualHintTitleElement = document.querySelector<HTMLElement>('#contextual-hint-title')!;
const contextualHintBodyElement = document.querySelector<HTMLElement>('#contextual-hint-body')!;
const contextualHintDismissElement = document.querySelector<HTMLButtonElement>('#contextual-hint-dismiss')!;
const altitudeElement = document.querySelector<HTMLSpanElement>('#altitude')!;
function canSwitchAircraft(): boolean {
  return onGround && !crashed && currentSpeed <= 8 && Boolean(getAirportAtPosition(airplane.position));
}
let equipSequence = 0;
let pendingEquip: { id: number; aircraftType: AircraftType; sentAt: number } | undefined;
const creditsElement = document.querySelector<HTMLSpanElement>('#credits')!;
const activeMissionOverlayElement = document.querySelector<HTMLElement>('#active-mission-overlay')!;
const activeMissionTitleElement = document.querySelector<HTMLElement>('#active-mission-title')!;
const activeMissionObjectiveElement = document.querySelector<HTMLElement>('#active-mission-objective')!;
const activeMissionProgressElement = document.querySelector<HTMLElement>('#active-mission-progress')!;
const activeMissionBarElement = document.querySelector<HTMLProgressElement>('#active-mission-bar')!;
const worldStatusElement = document.querySelector<HTMLDivElement>('#world-status')!;
const radarPanelElement = document.querySelector<HTMLElement>('#radar-panel')!;
const radarCanvas = document.querySelector<HTMLCanvasElement>('#radar')!;
const radarContext = radarCanvas.getContext('2d')!;
const worldMapOverlayElement = document.querySelector<HTMLElement>('#world-map-overlay')!;
const worldMapCanvas = document.querySelector<HTMLCanvasElement>('#world-map-canvas')!;
const worldMapCloseElement = document.querySelector<HTMLButtonElement>('#world-map-close')!;
const worldMapRecenterElement = document.querySelector<HTMLButtonElement>('#world-map-recenter')!;
document.querySelector<HTMLElement>('#world-map-title')!.textContent = `${activeCity.displayName.toUpperCase()} MAP`;
const progressMessageElement = document.querySelector<HTMLDivElement>('#progress-message')!;
const connectionStatusElement = document.querySelector<HTMLDivElement>('#connection-status')!;
const territoryDefenseAlertElement = document.querySelector<HTMLDivElement>('#territory-defense-alert')!;
const territoryDefenseTextElement = document.querySelector<HTMLSpanElement>('#territory-defense-text')!;
const territoryDefenseWaypointElement = document.querySelector<HTMLButtonElement>('#territory-defense-waypoint')!;
let territoryDefenseAlertId: string | null = null;
territoryDefenseWaypointElement.addEventListener('click', () => {
  const territory = territoryDefenseAlertId ? territoryDefinition(territoryDefenseAlertId) : undefined;
  if (territory) setActivityWaypoint(territory.center.x, territory.center.z, territory.displayName);
});
const rewardFeedbackElement = document.querySelector<HTMLDivElement>('#reward-feedback')!;
const dallasPracticeSuggestionElement = document.querySelector<HTMLElement>('#dallas-practice-suggestion')!;
const dallasPracticeSuggestionKey = `airport-chaos-dallas-practice-suggestion-v1:${persistedPlayer.pilotId}`;
let dallasPracticeSuggestionDismissed = false;
function dismissDallasPracticeSuggestion(): void {
  dallasPracticeSuggestionDismissed = true;
  dallasPracticeSuggestionElement.hidden = true;
  try { localStorage.setItem(dallasPracticeSuggestionKey, 'dismissed'); } catch { /* session dismissal still applies */ }
}
function offerDallasPracticeSuggestion(profile: NetworkProfile): void {
  if (journeyMode || airAssaultMode || cityId !== 'dallas' || profile.tutorial.status !== 'new' || profile.totalDistance > 500 || profile.successfulLandings > 0 || profile.kills > 0 || profile.deaths > 0 || dallasPracticeSuggestionDismissed) return;
  try { if (localStorage.getItem(dallasPracticeSuggestionKey) === 'dismissed') return; } catch { /* show once this session */ }
  dallasPracticeSuggestionElement.hidden = false;
}
dallasPracticeSuggestionElement.querySelector<HTMLButtonElement>('[data-continue-dallas]')!.addEventListener('click', closeTopUiLayer);
dallasPracticeSuggestionElement.querySelector<HTMLButtonElement>('[data-practice-city]')!.addEventListener('click', () => {
  dismissDallasPracticeSuggestion();
  window.dispatchEvent(new CustomEvent('airport-chaos-city-exit', { detail: { cityId: 'milwaukee', timePreset: 'day', practiceSuggestion: true } }));
});
const combatMessageElement = document.querySelector<HTMLDivElement>('#combat-message')!;
const hitMarkerElement = document.querySelector<HTMLDivElement>('#hit-marker')!;
const damageFlashElement = document.querySelector<HTMLDivElement>('#damage-flash')!;
const healthElement = document.querySelector<HTMLSpanElement>('#health')!;
const healthRowElement = document.querySelector<HTMLElement>('.flight-hud-health')!;
const repairFeedbackElement = document.querySelector<HTMLSpanElement>('#repair-feedback')!;
let repairFeedbackTimer = 0;
const heatRowElement = document.querySelector<HTMLElement>('#heat-row')!;
heatRowElement.style.color = visualLanguage.heat.color;
heatRowElement.hidden = !cityRules.competitiveEnabled;
const heatLevelElement = document.querySelector<HTMLSpanElement>('#heat-level')!;
const radarAirportColor = 'rgba(205, 219, 229, 0.62)';
document.getElementById('radar-legend')!.innerHTML = (['airport', 'ai', 'player'] as const)
  .map(kind => `<span style="color:${kind === 'airport' ? radarAirportColor : visualLanguage[kind].color}">${identityText(kind)}</span>`).join('');

const acquisitionCircleElement = document.querySelector<HTMLDivElement>('#acquisition-circle')!;
const targetFeedbackElement = document.querySelector<HTMLDivElement>('#target-feedback')!;
const targetNameDistanceElement = document.querySelector<HTMLSpanElement>('#target-name-distance')!;
const targetRangeElement = document.querySelector<HTMLElement>('#target-range')!;
const combatThreatWarningElement = document.querySelector<HTMLDivElement>('#combat-threat-warning')!;
const combatThreatDirectionElement = document.querySelector<HTMLSpanElement>('#combat-threat-direction')!;
const combatThreatLabelElement = document.querySelector<HTMLElement>('#combat-threat-label')!;
const activeContractElement = document.querySelector<HTMLDivElement>('#active-contract')!;
const contractPanelElement = document.querySelector<HTMLElement>('#contract-panel')!;
const territoryCaptureElement = document.querySelector<HTMLElement>('#territory-capture')!;
const missionCaptureBar = new TerritoryCaptureBar(territoryCaptureElement);
let competitiveCaptureHandoff: {
  attemptId: string; owned: Set<string>;
  active?: {id: string; until: number};
  entry?: {id: string; until: number};
} | undefined;
territoryCaptureElement.hidden = !cityRules.territoriesEnabled || skyDuelMode;
territoryDefenseAlertElement.hidden = !cityRules.territoriesEnabled || skyDuelMode;
const practiceModeLabel = document.querySelector<HTMLElement>('#practice-mode-label')!;
const practiceModeCityLabel = practiceModeLabel.querySelector<HTMLElement>('[data-practice-mode-city]')!;
practiceModeCityLabel.textContent = cityDisplayNames[cityId].toUpperCase();
practiceModeLabel.hidden = !cityRules.practiceMode;
document.querySelector<HTMLElement>('#tutorial-help')!.hidden = !cityRules.tutorialEnabled;
contractPanelElement.classList.add('hidden');
const contractTypeElement = document.querySelector<HTMLElement>('#contract-type')!;
const contractDetailElement = document.querySelector<HTMLDivElement>('#contract-detail')!;
const contractAircraftElement = document.querySelector<HTMLSpanElement>('#contract-aircraft')!;
const contractRewardElement = document.querySelector<HTMLSpanElement>('#contract-reward')!;
const contractAcceptElement = document.querySelector<HTMLButtonElement>('#contract-accept')!;
const contractSkipElement = document.querySelector<HTMLButtonElement>('#contract-skip')!;
let nearMissMessageTimer: number | undefined;
let checkpointMessageTimer: number | undefined;
let progressMessageTimer: number | undefined;
let rewardBatchTimer: number | undefined;
let rewardHideTimer: number | undefined;
let rewardRemoveTimer: number | undefined;
let rewardBatchScore = 0;
const seenCreditRewardIds = new Set<string>();
let combatMessageTimer: number | undefined;
let healthFlashTimer: number | undefined;
let hitMarkerTimer: number | undefined;
let firedSinceWelcome = false;
let damageFlashTimer: number | undefined;

type AudioCategory = 'engine' | 'combat' | 'impacts' | 'ui';
const audioLevels: AudioLevels = audioManager.getLevels();
audioManager.setMuted(persistedPlayer.muted);
function setAudioLevel(category: keyof AudioLevels, value: number): void {
  audioLevels[category] = THREE.MathUtils.clamp(Math.round(value), 0, 100);
  audioManager.setLevel(category, audioLevels[category]);
}
let progressSaveTimer: number | undefined;
let identityTransitionInProgress = false;
function beginIdentityTransition(): void {
  if (!identityTransitionInProgress && appStoreRelease) void rewardedAdProvider?.discard().catch(() => undefined);
  identityTransitionInProgress = true;
}

function writePlayerProgress(): void {
  if (flightTestMode || identityTransitionInProgress || pendingImport) return;
  const value: PersistedPlayer = {
    version: 1,
    serverBacked: persistedPlayer.serverBacked,
    pilotId: persistedPlayer.pilotId,
    credits,
    // Retain a cached selection only until the authoritative profile arrives;
    // never overwrite migration data with the temporary Trainer state.
    selectedAircraft: profileHydrated ? aircraftType : persistedPlayer.selectedAircraft,
    displayName,
    muted: audioManager.isMuted(),
    bestScore,
    discoveries: discoveredLocationsByCity,
    totalDistance,
    successfulLandings: totalSuccessfulLandings,
    hintsEnabled: contextualHints.isEnabled(),
    dismissedHints: contextualHintDismissed,
    navigationMarkersEnabled,
    onboardingSeen: persistedPlayer.onboardingSeen,
  };
  try {
    localStorage.setItem(PLAYER_STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Storage may be unavailable; gameplay remains session-only.
  }
}

function savePlayerProgress(immediate = false): void {
  if (immediate) {
    window.clearTimeout(progressSaveTimer);
    progressSaveTimer = undefined;
    writePlayerProgress();
    return;
  }
  if (progressSaveTimer !== undefined) return;
  progressSaveTimer = window.setTimeout(() => {
    progressSaveTimer = undefined;
    writePlayerProgress();
  }, 500);
}

window.addEventListener('pagehide', () => savePlayerProgress(true));

let contextualHintDismissed: readonly ContextualHintId[] = persistedPlayer.dismissedHints;
function renderContextualHint(id: ContextualHintId | null): void {
  if (journeyMode || airAssaultMode || soloExploreMode && id === 'missionBoard' || launchMode === 'free-fly' && id === 'missionBoard') id = null;
  contextualHintElement.classList.toggle('hidden', id === null);
  if (!id) return;
  const definition = contextualHintDefinitions[id];
  contextualHintTitleElement.textContent = definition.title;
  contextualHintBodyElement.textContent = definition.body;
}
const contextualHints = new ContextualHintSystem(
  persistedPlayer.dismissedHints,
  persistedPlayer.hintsEnabled,
  renderContextualHint,
  (dismissed, enabled) => {
    contextualHintDismissed = dismissed;
    if (enabled !== persistedPlayer.hintsEnabled || dismissed.length) savePlayerProgress();
  },
);
contextualHintDismissElement.addEventListener('click', closeTopUiLayer);
// Returning pilots receive the compact runway reminder; first-time pilots see
// the visual guide first, then enter the same contextual hint sequence.
if (!journeyMode) {
  if (launchMode !== 'free-fly' && !airAssaultMode && !soloExploreMode) contextualHints.trigger('missionBoard');
  contextualHints.trigger('runwayControls');
}

function recordBestScore(candidate: number): void {
  if (candidate <= bestScore) return;
  bestScore = candidate;
  savePlayerProgress(true);
}

function activateAudio(): void {
  void audioManager.unlock().then(ok=>{if (ok) { void audioManager.prepareFlightAudio(); void audioManager.prepareGameplay(); }});
}

function playTone(
  frequency: number,
  duration: number,
  type: OscillatorType,
  volume: number,
  endFrequency = frequency,
  delay = 0,
  category: AudioCategory = 'ui',
): void {
  audioManager.playTone(frequency, duration, type, volume, endFrequency, delay,
    category === 'combat' ? 'weapons' : category);
}

function playRingSound(index: number): void {
  if (!audioManager.playCue('20A', { rate: 1 + Math.min(9, Math.max(0,index - 1)) * .035 }, 'checkpoint'))
    playCheckpointSound();
}

function playCheckpointSound(): void {
  if(audioManager.playEffect('checkpoint',{cooldown:.15}))return;
  playTone(520, 0.12, 'square', 0.055, 700);
  playTone(760, 0.14, 'square', 0.045, 980, 0.1);
}

function playNearMissSound(): void {
  if(audioManager.playEffect('swipe',{gain:.3,cooldown:.6}))return;
  playTone(260, 0.24, 'sawtooth', 0.06, 820, 0, 'combat');
}

function playFireSound(): void {
  audioManager.playRegisteredEvent('01');
}

let lastLockWarningSoundAt = -Infinity;
let lastIncomingWarningSoundAt = -Infinity;
function playLockWarningSound(): void {
  const now = performance.now();
  if (now - lastLockWarningSoundAt < 600) return;
  lastLockWarningSoundAt = now;
  audioManager.playWarning('lock', 'threat');
}

function playIncomingWarningSound(): void {
  const now = performance.now();
  if (now - lastIncomingWarningSoundAt < 450) return;
  lastIncomingWarningSoundAt = now;
  audioManager.playWarning('incoming', 'threat');
}

let crashAudioPlayed = false;
function playCrashSound(): void {
  if (crashAudioPlayed) return;
  crashAudioPlayed = true;
  audioManager.playRegisteredEvent('09');
}

const soundProjection = new THREE.Vector3();
function positionedCue(position?: NetworkVector) {
  if (!position) return {};
  soundProjection.set(position.x, position.y, position.z);
  const distance = soundProjection.distanceTo(airplane.position);
  soundProjection.project(camera);
  return { distance, referenceDistance: 1200, pan: soundProjection.x };
}

type EndReason = 'CRASHED' | 'TIME UP' | 'MID-AIR COLLISION' | 'DESTROYED';

function playEndSound(message: EndReason): void {
  if(message==='TIME UP'&&audioManager.playEffect('error',{priority:true}))return;
  if (message !== 'TIME UP') { playCrashSound(); return; }
  if (message === 'TIME UP') {
    playTone(420, 0.2, 'square', 0.055, 260);
    playTone(280, 0.24, 'square', 0.05, 150, 0.18);
    return;
  }

}

function playLeaderSound(): void {
  playTone(520, 0.12, 'triangle', 0.05, 620);
  playTone(660, 0.12, 'triangle', 0.05, 780, 0.1);
  playTone(880, 0.18, 'triangle', 0.055, 1040, 0.2);
}

let environmentAudioAt=0;
let previousAudioBoost=false;
function updateEngineAudio(): void {
  const active=connectionReady()&&!realtimeStopped&&!crashed;
  audioManager.setGameplayAudio(active);
  audioManager.setScenePaused(journeyPaused||trainingPaused||document.hidden);
  const gameplayView = active && !dallasFinale && !portalInTransit && !journeyPreflightActive()
    && !monsterView?.timeoutCinematicActive && missionClearStartedAt === null
    && (!journeyMode || !journeyAttempt || !['COMPLETED','FAILED','ABANDONED'].includes(journeyAttempt.status));
  // Carry the same flight loops from each Golden Rings preview through GO.
  const previewMission = active && journeyAttempt && (flightLaunchState === 'active' || missionStartCountdownStartedAt !== null)
    ? journeyCategorySlot(journeyAttempt.missionId)
    : undefined;
  const ringsPreflightAudio = previewMission?.categoryId === 'golden-rings' && previewMission.kind === 'main';
  const countdownMix = missionStartCountdownStartedAt === null ? 0
    : smoothstep01((performance.now() - missionStartCountdownStartedAt) / MISSION_START_COUNTDOWN_MS);
  const flightLoopScale = ringsPreflightAudio ? THREE.MathUtils.lerp(2.5, 1, countdownMix) : 1;
  const airflow = (gameplayView || ringsPreflightAudio) && !onGround
    ? Math.min(.27, currentSpeed / currentAircraft.maxSpeed * .20) * flightLoopScale
    : 0;
  if (gameplayView && boostActive && !previousAudioBoost) audioManager.playRegisteredEvent('08', { gain: .45 });
  previousAudioBoost=boostActive;
  if(performance.now()>environmentAudioAt){environmentAudioAt=performance.now()+1000;
    const nearLake=gameplayView&&waterBounds.some(w=>airplane.position.x>=w.minX&&airplane.position.x<=w.maxX&&airplane.position.z>=w.minZ&&airplane.position.z<=w.maxZ&&airplane.position.y-w.surfaceY<250&&(!w.polygon||pointInWorldPolygon(airplane.position.x,airplane.position.z,w.polygon)));
    audioManager.setLoop('lake',nearLake ? 0.045:0);
    audioManager.setLoop('outdoor',gameplayView&&altitudeAboveTerrain()<250&&!nearLake ? 0.025:0);
  }
  const speedAmount = THREE.MathUtils.clamp(currentSpeed / currentAircraft.maxSpeed, 0, 1);
  // The launch lift is audio-only. It never changes throttle, velocity, or the
  // authoritative grounded aircraft state.
  const engineAmount = Math.max(speedAmount, throttle * 0.72, flightLaunchEngineLift + cinematicDirector.engineLift()) + boostVisualStrength * 0.12;
  const engine = aircraftType === 'cargo' ? 'engine-mammoth' : aircraftType === 'privateJet' ? 'engine-nightowl'
    : aircraftType === 'fighter' ? 'engine-firehawk' : 'engine-bluejay';
  const bossRunway = drBossStoryLaunch && drBossHandoffPlayed;
  const countdownEngine = missionStartCountdownStartedAt !== null && isMonsterJourneyMission(journeyAttempt?.missionId);
  const useFlightEngine = gameplayView || ringsPreflightAudio || bossRunway || countdownEngine;
  if (audioManager.updateFlightLoops(useFlightEngine ? engine : undefined, engineAmount, airflow, flightLoopScale)) return;
  const profile = aircraftType === 'cargo' ? { base: 42, range: 58, weight: 1.22 }
    : aircraftType === 'privateJet' ? { base: 62, range: 72, weight: 0.92 }
    : aircraftType === 'fighter' ? { base: 72, range: 96, weight: 1.08 }
    : { base: 55, range: 70, weight: 0.94 };
  audioManager.updateEngine(
    profile.base + engineAmount * profile.range,
    !active || useFlightEngine || dallasFinale || drBossStoryLaunch && !bossRunway ? 0 : (0.006 + engineAmount * 0.02) * profile.weight * (boostVisualStrength > 0.1 ? 1 + boostVisualStrength * 0.35 : 1),
    0.08,
    0.1,
  );
}

function toggleAudio(): void {
  activateAudio();
  audioManager.toggleMuted();
  savePlayerProgress(true);
}

function showActiveCheckpoint(): void {
  checkpointRings.forEach((ring, index) => {
    const routeOffset = (index - activeCheckpoint + checkpointRings.length) % checkpointRings.length;
    const active = routeOffset === 0;
    const validAhead = routeOffset === 1 || routeOffset === 2;
    ring.material.color.setHex(active ? 0xffd34d : validAhead ? 0x78dceb : 0x78c9dc);
    ring.material.emissive.setHex(active ? 0x9b5d00 : validAhead ? 0x23535e : 0x0d252c);
    ring.material.emissiveIntensity = active ? 1.4 : validAhead ? 1 : 0.55;
    ring.material.opacity = active ? 1 : routeOffset === 1 ? 0.72 : routeOffset === 2 ? 0.56 : 0.22;
    ring.scale.setScalar(active ? 1.15 : routeOffset === 1 ? 1.06 : routeOffset === 2 ? 1.03 : 1);
  });
}

function checkCheckpoint(): void {
  let checkpointOffset = -1;
  for (let offset = 0; offset <= 2; offset += 1) {
    const checkpointIndex = (activeCheckpoint + offset) % checkpointPositions.length;
    if (airplane.position.distanceTo(checkpointPositions[checkpointIndex]) <= 10) {
      checkpointOffset = offset;
      break;
    }
  }
  if (checkpointOffset < 0) return;

  const passedCheckpoint = (activeCheckpoint + checkpointOffset) % checkpointRings.length;
  const points = 100 * multiplier * (checkpointOffset === 0 ? 1 : checkpointOffset === 1 ? 0.5 : 0.25);
  if (cityRules.progressionEnabled) {
    score += points;
    queueRewardFeedback(0, points);
    recordBestScore(score);
  }
  checkpointsPassed += 1;
  multiplier = Math.min(5, 1 + Math.floor(checkpointsPassed / 3));
  speedBonus = Math.min(10, Math.floor(checkpointsPassed / 2) * 2);
  remainingTime = Math.min(14, Math.max(10, remainingTime) + 2);
  activeCheckpoint = (passedCheckpoint + 1) % checkpointRings.length;
  showActiveCheckpoint();
  checkpointFlashIndex = passedCheckpoint;
  checkpointFlashTime = 0.45;
  const passedRing = checkpointRings[passedCheckpoint];
  passedRing.material.color.setHex(0x74e89a);
  passedRing.material.emissive.setHex(0x2c8b4d);
  passedRing.material.emissiveIntensity = 1.8;
  passedRing.material.opacity = 1;
  passedRing.scale.setScalar(1.3);
  checkpointMessageElement.textContent = 'CHECKPOINT';
  checkpointMessageElement.classList.remove('hidden');
  window.clearTimeout(checkpointMessageTimer);
  checkpointMessageTimer = window.setTimeout(() => checkpointMessageElement.classList.add('hidden'), 900);
  playRingSound(checkpointsPassed);
  sendPlayerUpdate();
}

function updateCheckpointFeedback(delta: number): void {
  checkpointPulseTime += delta;
  const activeRing = checkpointRings[activeCheckpoint];
  const pulse = Math.sin(checkpointPulseTime * 6);
  activeRing.scale.setScalar(1.16 + pulse * 0.06);
  activeRing.material.emissiveIntensity = 1.45 + pulse * 0.3;

  if (checkpointFlashIndex < 0) return;
  checkpointFlashTime -= delta;
  if (checkpointFlashTime > 0) return;

  checkpointFlashIndex = -1;
  showActiveCheckpoint();
}

function setFlightState(state: FlightState): void {
  if (flightState === state) return;
  flightState = state;
  updatePendingAircraftEquip();
}

const journeyCombatMissions = [journeyDallasMostWantedSurvival01,journeyDallasTwinHunters01, journeyDallas13, journeyDallas14, journeyDallas16, journeyDallas17, journeyDallas18];
const journeyCombatHeader = new CombatStatsHeader('Mission aircraft status');
journeyCombatHeader.element.classList.add('journey-combat-header');
journeyCombatHeader.localScore.hidden = true;
journeyCombatHeader.opponentScore.hidden = true;
flightGameRoot.append(journeyCombatHeader.element);
function guidanceOpponent(remote?: RemotePlayer): remote is RemotePlayer {
  return !!remote && remote.cityId === cityId && remote.entityType === 'player' &&
    remote.lifeState === 'alive' && remote.health > 0 && remote.timeSinceUpdate < remoteStateStaleSeconds &&
    isFiniteGuidancePosition(remote.targetPosition);
}

function combatGuidanceAvailable(): boolean {
  return connectionReady() && !crashed && localLifeState === 'alive' && !flightExitPending &&
    !tutorialMenuOpen() && !flightDialogOpen() && !launchCinematicBlocksInput() && !aircraftVictory?.hasCamera;
}

function nearestGuidanceOpponent(primary?: RemotePlayer, secondary?: RemotePlayer): RemotePlayer | undefined {
  if (!guidanceOpponent(secondary)) return guidanceOpponent(primary) ? primary : undefined;
  if (!guidanceOpponent(primary)) return secondary;
  return horizontalDistanceSquared(airplane.position, secondary.targetPosition) <
    horizontalDistanceSquared(airplane.position, primary.targetPosition) ? secondary : primary;
}

let nextJourneyCombatHudUpdateAt = 0;
function updateJourneyCombatHeader(): void {
  const mission = journeyMode && journeyAttempt ? journeyCombatMissions.find(definition => definition.id === journeyAttempt?.missionId) : undefined;
  const countdownVisible = missionStartCountdownStartedAt !== null && !journeyPaused && !flightDialogOpen();
  const visible = Boolean(journeyMode && mission && mission !== journeyDallas13 && mission !== journeyDallas14 && !journeyCrossfireMission(mission.id) && mission !== journeyDallas17 && mission !== journeyDallas18 && (journeyAttempt?.status === 'APPROACH' || journeyAttempt?.status === 'RACING' || countdownVisible && journeyAttempt?.status === 'READY') &&
    !crashed && (!launchCinematicBlocksInput() || countdownVisible));
  if (journeyCombatHeader.element.hidden !== !visible) journeyCombatHeader.element.hidden = !visible;
  flightGameRoot.classList.toggle('journey-combat-header-active', visible);
  const guidanceActive = visible && journeyAttempt?.status === 'RACING' && !journeyPaused &&
    !countdownVisible && !missionStartCountdownPending && combatGuidanceAvailable();
  if (!guidanceActive) journeyCombatHeader.setOpponentGuidance('');
  if (!visible || !journeyAttempt || !mission || performance.now() < nextJourneyCombatHudUpdateAt) return;
  nextJourneyCombatHudUpdateAt = performance.now() + 100;
  const { targetId, secondaryTargetId, rearGuardThirdId, rearGuardFourthId } = journeyAttempt;
  const primary = targetId ? remotePlayers.get(targetId) : undefined;
  const secondary = (Boolean(journeyCrossfireMission(mission.id)) || mission === journeyDallas17 || mission === journeyDallas18) && secondaryTargetId ? remotePlayers.get(secondaryTargetId) : undefined;
  const third = (mission === journeyDallas17 || mission === journeyDallas18) && rearGuardThirdId ? remotePlayers.get(rearGuardThirdId) : undefined;
  const fourth = mission === journeyDallas18 && rearGuardFourthId ? remotePlayers.get(rearGuardFourthId) : undefined;
  const selected = selectedCombatTarget?.remote;
  const selectedAssigned = selected === primary || selected === secondary || selected === third || selected === fourth ? selected : undefined;
  const guidanceTarget = guidanceActive
    ? guidanceOpponent(selectedAssigned) ? selectedAssigned : nearestGuidanceOpponent(nearestGuidanceOpponent(primary, secondary), nearestGuidanceOpponent(third, fourth))
    : undefined;
  const opponent = guidanceTarget ?? (selectedAssigned?.lifeState === 'alive' ? selectedAssigned
    : primary?.lifeState === 'alive' ? primary : secondary?.lifeState === 'alive' ? secondary : third?.lifeState === 'alive' ? third : fourth?.lifeState === 'alive' ? fourth : undefined);
  if (guidanceActive) journeyCombatHeader.setOpponentGuidance(opponentAltitudeGuidance(
    airplane.position, guidanceTarget?.targetPosition, WORLD_METERS_PER_UNIT, METERS_TO_FEET));
  const index = opponent ? opponent.playerId === targetId ? 0 : opponent.playerId === secondaryTargetId ? 1 : opponent.playerId === rearGuardThirdId ? 2 : 3 : -1;
  const opponentHealth = index < 0 ? undefined : Boolean(journeyCrossfireMission(mission.id)) || mission === journeyDallas17 || mission === journeyDallas18
    ? journeyAttempt.enemyHealths?.[index] ?? opponent?.health
    : journeyAttempt.targetHealth;
  const opponentAircraft = opponent?.aircraftType ?? ('enemies' in mission ? mission.enemies[0].aircraft : mission.enemyAircraft);
  journeyCombatHeader.setIdentity({ name: serverProfile.pilotName || 'YOU', level: serverProfile.pilotProgress.level },
    { name: aircraftDefinitions[opponentAircraft].callsign, level: 1, helmetVerified: false });
  journeyCombatHeader.updateTelemetry(health, altitudeAboveTerrain() * METERS_TO_FEET,
    opponentHealth, opponent?.altitudeMeters === undefined ? undefined : opponent.altitudeMeters * METERS_TO_FEET);
  const remaining = journeyAttempt.deadlineAt
    ? Math.max(0, Math.ceil((journeyAttempt.deadlineAt - Date.now() - journeyServerTimeOffset) / 1000)) : Math.ceil(mission.timeLimitMs / 1000);
  const clock = remaining === null ? '—:—' : `${String(Math.floor(remaining / 60)).padStart(2, '0')}:${String(remaining % 60).padStart(2, '0')}`;
  if (journeyCombatHeader.clock.textContent !== clock) journeyCombatHeader.clock.textContent = clock;
}
function skyDuelOpponentGuidance(opponent?: RemotePlayer): string {
  if (!skyDuelUi?.canGuideOpponent() || !combatGuidanceAvailable() || !guidanceOpponent(opponent)) return '';
  const position = opponent.targetPosition;
  if (performance.now() < (opponent.duelSpawnProtectedUntil ?? 0) &&
      (position.y - groundPlaneY(position.x, position.z)) * WORLD_METERS_PER_UNIT <= 8) return '';
  return opponentAltitudeGuidance(airplane.position, position, WORLD_METERS_PER_UNIT, METERS_TO_FEET);
}

let nextSkyDuelHudUpdateAt = 0;
function updateFlightHud(): void {
  updateJourneyCombatHeader();
  const speedMph = Math.round(currentSpeed * METERS_PER_SECOND_TO_MPH).toLocaleString();
  if (speedElement.textContent !== speedMph) speedElement.textContent = speedMph;
  const altitude = altitudeAboveTerrain();
  const altitudeFeet = Math.round(altitude * METERS_TO_FEET).toLocaleString();
  if (altitudeElement.textContent !== altitudeFeet) altitudeElement.textContent = altitudeFeet;
  if (skyDuelMode && skyDuelUi && performance.now() >= nextSkyDuelHudUpdateAt) {
    nextSkyDuelHudUpdateAt = performance.now() + 100;
    const opponent = remotePlayers.get(skyDuelUi.opponentEntityId());
    skyDuelUi.updateTelemetry(health, altitude * METERS_TO_FEET,
      opponent?.health, opponent?.altitudeMeters === undefined ? undefined : opponent.altitudeMeters * METERS_TO_FEET,
      skyDuelOpponentGuidance(opponent));
  }
  // Guidance must remain visible when the pilot is misaligned and assist is
  // unavailable. It observes the same touchdown predicate, not a new envelope.
  const approachAirport = !onGround && !crashed && flightState !== 'TAKEOFF' &&
    altitude <= 160 && verticalSpeed <= 2
    ? getLandingAssistAirport(airplane.position, false) : null;
  let speedRisk = false;
  let descentRisk = false;
  let warning = '';
  if (approachAirport) {
    evaluateLanding(approachAirport, landingStatus);
    speedRisk = !landingStatus.speedSafe;
    descentRisk = !landingStatus.descentSafe;
    const dx = airplane.position.x - approachAirport.x;
    const dz = airplane.position.z - approachAirport.z;
    const centered = Math.abs(dx * Math.cos(approachAirport.heading) - dz * Math.sin(approachAirport.heading)) <= approachAirport.runwayWidth / 2;
    warning = speedRisk ? 'TOO FAST — HOLD S' : descentRisk ? 'COMING DOWN TOO FAST' :
      !landingStatus.bankSafe ? 'LEVEL WINGS' : !landingStatus.pitchSafe ? 'CRASH RISK — ADJUST NOSE' :
      !landingStatus.alignmentSafe || !centered ? 'LINE UP WITH RUNWAY' : '';
  }
  if(guidedTutorialActive&&guidedTutorialStep==='landing')warning='';
  if (landingSpeedCueElement.textContent !== warning) landingSpeedCueElement.textContent = warning;
  landingSpeedCueElement.classList.toggle('hidden', !warning);
  speedElement.classList.toggle('landing-risk', speedRisk);
  altitudeElement.classList.toggle('landing-risk', descentRisk);
  const trial = serverProfile.fighterTrial;
  const trialActive = aircraftType === 'fighter' && trial.status === 'active' && typeof trial.expiresAt === 'number' &&
    !serverProfile.aircraftEntitlements.includes(firehawkProduct.entitlement);
  if (trialActive) {
    const remaining = Math.max(0, trial.expiresAt! - Date.now());
    const totalSeconds = Math.ceil(remaining / 1000);
    fighterTrialIndicator.textContent = remaining > 0
      ? `FIREHAWK TRIAL — ${String(Math.floor(totalSeconds / 60)).padStart(2, '0')}:${String(totalSeconds % 60).padStart(2, '0')}`
      : appStoreRelease ? 'FIREHAWK TRIAL COMPLETE' : 'FIREHAWK TRIAL COMPLETE · UNLOCK — 2,400 SKY TOKENS';
    if (!appStoreRelease && remaining === 0 && !trial.completedReportedAt && connectionReady()) socket.send(JSON.stringify({ type: 'analyticsEvent', event: 'fighter_trial_completed' }));
  }
  fighterTrialIndicator.classList.toggle('hidden', !trialActive);
}

const radarAirportLabels: Record<AirportId, string> = {
  central: 'CEN',
  coast: 'CST',
  mountain: 'MTN',
  countryside: 'CTR',
};
const navigationForward = new THREE.Vector3(0, 0, -1);
let radarRange = 3000;
const radarRings = [26, 52, 78] as const;

function getNavigationForward(): THREE.Vector3 {
  navigationForward.set(0, 0, -1).applyQuaternion(airplane.quaternion);
  navigationForward.y = 0;
  if (navigationForward.lengthSq() < 0.0001) navigationForward.set(0, 0, -1);
  return navigationForward.normalize();
}

function drawRadarThreatPulse(x: number, y: number): void {
  const pulse = 0.5 + Math.sin(performance.now() * 0.01) * 0.5;
  radarContext.save();
  radarContext.strokeStyle = `rgba(255, 92, 58, ${0.58 + pulse * 0.36})`;
  radarContext.lineWidth = 2.2;
  radarContext.shadowColor = 'rgba(255, 72, 40, 0.8)';
  radarContext.shadowBlur = 5 + pulse * 4;
  radarContext.beginPath();
  radarContext.arc(x, y, 10 + pulse * 3, 0, Math.PI * 2);
  radarContext.stroke();
  radarContext.restore();
}

function drawRadarMarker(
  direction: THREE.Vector3,
  targetX: number,
  targetZ: number,
  kind: 'airport' | 'player' | 'ai' | 'ambient' | 'event' | 'wanted' | 'challenge' | 'waypoint' | 'repair' | 'repairHeart' | 'mission',
  label = '',
  king = false,
  hot = false,
  targeted = false,
  locked = false,
  ownershipAccent?: string,
  threatened = false,
  relativeAltitude = '',
  team?: 'red',
): void {
  const center = radarCanvas.width / 2;
  const radarRadius = center - 13;
  const offsetX = targetX - airplane.position.x;
  const offsetZ = targetZ - airplane.position.z;
  const distance = Math.hypot(offsetX, offsetZ);
  // Connected humans remain trackable at any distance and pin to the radar
  // edge. Other world entities keep their existing local-range filtering.
  if (team !== 'red' && (kind === 'ai' || kind === 'ambient' || kind === 'challenge' || kind === 'repair' || kind === 'repairHeart') && distance > (kind === 'ai' && hot ? radarRange * 2 : radarRange)) return;

  const rightX = -direction.z;
  const rightZ = direction.x;
  let radarX = (offsetX * rightX + offsetZ * rightZ) / radarRange * radarRadius;
  let radarY = -(offsetX * direction.x + offsetZ * direction.z) / radarRange * radarRadius;
  const markerDistance = Math.hypot(radarX, radarY);
  const pinned = distance > radarRange;
  if (markerDistance > radarRadius) {
    radarX = radarX / markerDistance * radarRadius;
    radarY = radarY / markerDistance * radarRadius;
  }

  const x = center + radarX;
  const y = center + radarY;
  if (kind === 'player') {
    radarContext.fillStyle = team==='red'?'#ff4141':visualLanguage.player.color;
    radarContext.beginPath();
    radarContext.arc(x, y, 5, 0, Math.PI * 2);
    radarContext.fill();
    radarContext.strokeStyle = '#101d27'; radarContext.lineWidth = 1.5; radarContext.stroke();
    if (ownershipAccent) {
      radarContext.strokeStyle = '#081722'; radarContext.lineWidth = 5;
      radarContext.beginPath(); radarContext.arc(x, y, 9.5, 0, Math.PI * 2); radarContext.stroke();
      radarContext.strokeStyle = ownershipAccent; radarContext.lineWidth = 3;
      radarContext.stroke();
    }
    if (targeted) {
      radarContext.strokeStyle = locked ? '#ffffff' : visualLanguage.player.color;
      radarContext.lineWidth = locked ? 2 : 1.5;
      radarContext.beginPath(); radarContext.arc(x, y, locked ? 12 : 11, 0, Math.PI * 2); radarContext.stroke();
    }
    if (hot) {
      radarContext.strokeStyle = visualLanguage.heat.color;
      radarContext.lineWidth = 1.5;
      radarContext.beginPath();
      radarContext.arc(x, y, 6, 0, Math.PI * 2);
      radarContext.stroke();
    }
    if (king) {
      radarContext.fillStyle = '#ffd96d';
      radarContext.font = '10px ui-monospace, monospace';
      radarContext.textAlign = 'center';
      radarContext.fillText('♛', x, y - 6);
    }
    if (relativeAltitude) {
      radarContext.fillStyle = '#eaf8ff';
      radarContext.font = '700 8px ui-monospace, monospace';
      radarContext.textAlign = 'center';
      radarContext.fillText(relativeAltitude, x, Math.min(radarCanvas.height - 5, y + 15));
    }
    if (threatened) drawRadarThreatPulse(x, y);
    return;
  }

  if (kind === 'ambient') {
    radarContext.fillStyle = '#d5e0e2';
    radarContext.beginPath();
    radarContext.arc(x, y, 2.2, 0, Math.PI * 2);
    radarContext.fill();
    return;
  }

  if (kind === 'repairHeart') {
    radarContext.fillStyle = visualLanguage.repairHeart.color;
    radarContext.font = 'bold 16px sans-serif';
    radarContext.textAlign = 'center';
    radarContext.fillText('♥', x, y + 5);
    return;
  }
  if (kind === 'repair' || kind === 'ai') {
    radarContext.save();
    radarContext.translate(x, y);
    radarContext.rotate(Math.PI / 4);
    radarContext.fillStyle = team === 'red' ? '#ff4141' : visualLanguage[kind].color;
    radarContext.fillRect(-4.5, -4.5, 9, 9);
    if (kind === 'ai') {
      radarContext.strokeStyle = '#10222b'; radarContext.lineWidth = 1.5;
      radarContext.strokeRect(-4.5, -4.5, 9, 9);
      if (ownershipAccent) {
        radarContext.strokeStyle = '#081722'; radarContext.lineWidth = 5;
        radarContext.beginPath(); radarContext.arc(0, 0, 10, 0, Math.PI * 2); radarContext.stroke();
        radarContext.strokeStyle = ownershipAccent; radarContext.lineWidth = 3; radarContext.stroke();
      }
      if (targeted) {
        radarContext.strokeStyle = locked ? '#ffffff' : visualLanguage.ai.color;
        radarContext.lineWidth = locked ? 2 : 1.5;
        radarContext.strokeRect(-7, -7, 14, 14);
      }
    }
    radarContext.restore();
    if (kind === 'ai' && threatened) drawRadarThreatPulse(x, y);
    return;
  }

  if (kind === 'event' || kind === 'wanted') {
    radarContext.strokeStyle = visualLanguage[kind].color;
    radarContext.lineWidth = 2;
    radarContext.beginPath();
    radarContext.arc(x, y, 4, 0, Math.PI * 2);
    radarContext.stroke();
    radarContext.fillStyle = visualLanguage[kind].color;
    radarContext.font = '8px ui-monospace, monospace';
    radarContext.fillText(kind === 'wanted' ? identityText('wanted') : 'EVENT', x, Math.max(9, y - 7));
    return;
  }

  if (kind === 'mission') {
    radarContext.strokeStyle = visualLanguage.mission.color;
    radarContext.fillStyle = 'rgba(8, 20, 30, 0.82)';
    radarContext.lineWidth = 2.5;
    radarContext.beginPath();
    radarContext.arc(x, y, 7, 0, Math.PI * 2);
    radarContext.fill();
    radarContext.stroke();
    radarContext.fillStyle = visualLanguage.mission.color;
    radarContext.font = '700 8px ui-monospace, monospace';
    radarContext.textAlign = 'center';
    // Keep the airport instruction inside the circle when its bearing pins to the rim.
    const airportHop = journeyAttempt?.missionId === journeyDallasAirportHop01.id;
    radarContext.fillText(label || 'MISSION', airportHop ? center + radarX * .55 : x,
      airportHop ? center + radarY * .55 - 12 : Math.max(9, y - 10));
    return;
  }

  if (kind === 'challenge') {
    radarContext.strokeStyle = visualLanguage.challenge.color;
    radarContext.lineWidth = 2;
    radarContext.beginPath();
    radarContext.moveTo(x, y - 5); radarContext.lineTo(x + 4.5, y + 4);
    radarContext.lineTo(x - 4.5, y + 4); radarContext.closePath();
    radarContext.stroke();
    return;
  }

  if (kind === 'waypoint') {
    radarContext.strokeStyle = visualLanguage.waypoint.color;
    radarContext.lineWidth = 2;
    radarContext.beginPath();
    radarContext.moveTo(x - 4, y); radarContext.lineTo(x + 4, y);
    radarContext.moveTo(x, y - 4); radarContext.lineTo(x, y + 4);
    radarContext.stroke();
    return;
  }

  radarContext.fillStyle = radarAirportColor;
  radarContext.beginPath();
  radarContext.arc(x, y, 2.5, 0, Math.PI * 2);
  radarContext.fill();
  if (!pinned) {
    radarContext.font = '8px ui-monospace, monospace';
    radarContext.textAlign = 'center';
    radarContext.fillText(label, x, Math.max(9, y - 7));
  }
}

function drawRadarTerritories(direction: THREE.Vector3, onlyId?: string): void {
  if (!territoryDefinitions.length) return;
  const focusedId = focusedTerritoryTargetId();
  const center = radarCanvas.width / 2;
  const radarRadius = center - 13;
  const rightX = -direction.z;
  const rightZ = direction.x;
  const project = (x: number, z: number) => {
    const offsetX = x - airplane.position.x;
    const offsetZ = z - airplane.position.z;
    return {
      x: center + (offsetX * rightX + offsetZ * rightZ) / radarRange * radarRadius,
      y: center - (offsetX * direction.x + offsetZ * direction.z) / radarRange * radarRadius,
    };
  };
  radarContext.save();
  radarContext.beginPath();
  radarContext.arc(center, center, radarRadius, 0, Math.PI * 2);
  radarContext.clip();
  for (const definition of territoryDefinitions) {
    if (onlyId && definition.id !== onlyId) continue;
    const { minX, maxX, minZ, maxZ } = definition.bounds;
    const corners = [[minX, minZ], [maxX, minZ], [maxX, maxZ], [minX, maxZ]] as const;
    const state = displayedTerritoryState(definition.id);
    radarContext.beginPath();
    corners.forEach(([x, z], index) => {
      const point = project(x, z);
      if (index === 0) radarContext.moveTo(point.x, point.y);
      else radarContext.lineTo(point.x, point.y);
    });
    radarContext.closePath();
    const journeyTarget = definition.id === focusedId;
    if (journeyTarget) {
      radarContext.fillStyle = state?.controllerId ? state.ownerColor ?? definition.fixedColor : neutralTerritoryColor;
      radarContext.globalAlpha = 0.16;
      radarContext.fill();
    }
    radarContext.strokeStyle = state?.controllerId ? state.ownerColor ?? definition.fixedColor : neutralTerritoryColor;
    radarContext.globalAlpha = journeyTarget ? 0.9 : state?.contested ? 0.58 : 0.28;
    radarContext.lineWidth = journeyTarget ? 2.5 : state?.contested ? 2 : 1;
    radarContext.stroke();
    if (journeyTarget) {
      const label = project(definition.center.x, definition.center.z);
      const offsetX = label.x - center, offsetY = label.y - center;
      const distance = Math.hypot(offsetX, offsetY);
      if (distance > radarRadius - 10) {
        // Keep the target bearing visible even when the whole territory is off radar.
        label.x = center + offsetX / distance * (radarRadius - 10);
        label.y = center + offsetY / distance * (radarRadius - 10);
        radarContext.globalAlpha = 1;
        radarContext.beginPath();
        radarContext.moveTo(label.x, label.y - 5);
        radarContext.lineTo(label.x + 5, label.y);
        radarContext.lineTo(label.x, label.y + 5);
        radarContext.lineTo(label.x - 5, label.y);
        radarContext.closePath();
        radarContext.fill();
        label.x = Math.max(center - radarRadius + 30, Math.min(center + radarRadius - 30, label.x));
        label.y = Math.max(center - radarRadius + 24, Math.min(center + radarRadius - 4, label.y));
      }
      radarContext.globalAlpha = 1;
      radarContext.fillStyle = state?.controllerId ? state.ownerColor ?? definition.fixedColor : neutralTerritoryColor;
      radarContext.font = 'bold 9px ui-monospace, monospace';
      radarContext.textAlign = 'center';
      radarContext.fillText('CAPTURE', label.x, label.y - 12);
    }
  }
  radarContext.restore();
}

function transportMissionHasLiveTarget(attempt: JourneyAttemptState | null): boolean {
  const parts=transportLockParts(attempt?.missionId);
  if (!attempt || !parts.length || !['APPROACH','RACING'].includes(attempt.status)) return false;
  return (attempt.monsterHealth??attempt.targetHealth??0)>0 || parts[0]!=='body' &&
    ((attempt.fortressLeftHealth??0)>0 || (attempt.fortressRightHealth??0)>0);
}

function transportEscortInactive(remote: RemotePlayer): boolean {
  if (!journeyAttempt || !transportLockParts(journeyAttempt.missionId).length) return false;
  const bit=remote.playerId===journeyAttempt.targetId ? 1 : remote.playerId===journeyAttempt.secondaryTargetId ? 2
    : remote.playerId===journeyAttempt.rearGuardThirdId ? 4 : remote.playerId===journeyAttempt.rearGuardFourthId ? 8 : 0;
  if (bit === 0) return journeyAttempt.missionId === journeyDallas10.id && journeyAttempt.status === 'RACING' &&
    remote.plane.userData.rearGuardEscort === true;
  return Boolean((journeyAttempt.rearGuardKills??0)&bit) || remote.health<=0 || remote.lifeState!=='alive';
}

function updateRadar(direction: THREE.Vector3): void {
  radarRange = 3000;
  const focusedId = focusedTerritoryTargetId();
  const captureTerritory = focusedId ? territoryDefinitions.find(definition => definition.id === focusedId) : undefined;
  if (captureTerritory) {
    // Fit the real boundary and original approach at one stable scale. All markers
    // use this same range so the shaded area and aircraft cannot disagree.
    const { minX, maxX, minZ, maxZ } = captureTerritory.bounds;
    const spawn = (journeyAttempt && journeyCompetitiveCaptureMission(journeyAttempt.missionId))?airplane.position:journeyAttempt?.missionId===journeyDallasTerritoryDefense01.id?journeyDallasTerritoryDefense01.airborneSpawn:journeyDallasCapture01.airborneSpawn;
    const farX = Math.max(Math.abs(minX - spawn.x), Math.abs(maxX - spawn.x));
    const farZ = Math.max(Math.abs(minZ - spawn.z), Math.abs(maxZ - spawn.z));
    radarRange = Math.max(radarRange, Math.hypot(farX, farZ) * 1.15);
  }
  const width = radarCanvas.width;
  const height = radarCanvas.height;
  const center = width / 2;
  radarContext.clearRect(0, 0, width, height);
  radarContext.strokeStyle = 'rgba(115, 216, 237, 0.25)';
  radarContext.lineWidth = 1;
  for (const radius of radarRings) {
    radarContext.beginPath();
    radarContext.arc(center, center, radius, 0, Math.PI * 2);
    radarContext.stroke();
  }
  radarContext.beginPath();
  radarContext.moveTo(center, 8);
  radarContext.lineTo(center, height - 8);
  radarContext.moveTo(8, center);
  radarContext.lineTo(width - 8, center);
  radarContext.stroke();
  if (!missionFocus || missionFocus.showUnrelatedTerritoryLabels) drawRadarTerritories(direction);
  else if (focusedId) drawRadarTerritories(direction, focusedId);
  const activeMission = serverProfile.missions[cityId]?.active;
  const activeMissionDefinition = activeMission && missionForCity(cityId, activeMission.missionId);

  if(journeyAttempt?.missionId===journeyDallasCoinHunt01.id && journeyAttempt.coinHunt && coinObjectiveIndex>=0){
    let shown=0;
    for(let i=coinObjectiveIndex;i<dallasCoinTrail.length&&shown<5;i++)if(!coinCollected(journeyAttempt.coinHunt.mask,i)){
      const p=dallasCoinTrail[i]!;drawRadarMarker(direction,p.x,p.z,'mission',shown===0?'COINS':'');shown++;
    }
  }
  if((journeyAttempt && journeySharpshooterMission(journeyAttempt.missionId))&&['APPROACH','RACING'].includes(journeyAttempt.status))
    for(const [stage,view]of sharpshooterViews)if(!view.root.userData.pendingHit)drawRadarMarker(direction,view.root.position.x,view.root.position.z,'mission',`TARGET ${stage+1}`);
  const hopDestination = airportHopDestination(true);
  for (const airport of airports) {
    if (missionFocus?.showUnrelatedAirportLabels === false && airport.id !== hopDestination?.id) continue;
    if (airport.id === hopDestination?.id) {
      const stage = journeyAttempt?.airportHopStage ?? 0;
      const stop = stage < 2 ? 2 : 3;
      drawRadarMarker(direction, airport.x, airport.z, 'mission', `AIRPORT ${stop}`);
    } else drawRadarMarker(direction, airport.x, airport.z, 'airport', radarAirportLabels[airport.id]);
  }
  if (!skyDuelMode) for (const beacon of airAssaultMode?airAssaultRepairBeacons:repairsForCity(cityId)) {
    if (beacon.kind === 'heart') drawRadarMarker(direction, beacon.x, beacon.z, 'repairHeart');
  }
  if(airAssaultMode){
    for(const enemy of airAssaultUi?.activeEnemies()??[])drawRadarMarker(direction,enemy.position.x,enemy.position.z,'player','',false,false,false,false,enemy.tier==='legendary'?'#ffd66a':undefined,false,'','red');
  } else if (skyDuelMode) {
    const opponent = remotePlayers.get(skyDuelUi?.opponentEntityId() ?? '');
    if (opponent && opponent.lifeState !== 'destroyed') {
      drawRadarMarker(direction, opponent.plane.position.x, opponent.plane.position.z, 'player', '', false, false,
        selectedCombatTarget?.remote === opponent, selectedCombatTarget?.remote === opponent && selectedCombatTarget.locked);
    }
  } else {
    // Human radar presence comes from the authoritative same-city roster, not
    // the optional 3D remote-aircraft lifecycle. Last-known positions remain
    // stable through brief transform throttling, but never outlive an active
    // aircraft lifecycle (destroyed/respawning pilots stay in PLAYERS only).
    for (const human of cityHumanRoster.values()) {
      if (human.playerId === localPlayerId || !humanHasActiveAircraft(human)) continue;
      const track = humanRadarTracks.get(human.playerId);
      if (!track) continue;
      const remote = remotePlayers.get(human.playerId);
      drawRadarMarker(direction, track.x, track.z, 'player', '', human.playerId === kingPlayerId, (remote?.heatLevel ?? 0) >= 4,
        selectedCombatTarget?.remote.playerId === human.playerId, selectedCombatTarget?.remote.playerId === human.playerId && selectedCombatTarget.locked,
        primaryTerritoryColorForPlayer(human.playerId), lockingThreatIds.has(human.playerId),
        formatRelativeAltitude(track.altitudeMeters - altitudeAboveTerrain()));
    }
    for (const remote of remotePlayers.values()) {
      if (transportEscortInactive(remote) || !remote.isBot || (missionFocus?.showAmbientAIMarkers === false && unrelatedFocusedBot(remote.playerId)) || !remoteIdentityVisible(remote)) continue;
      drawRadarMarker(direction, remote.plane.position.x, remote.plane.position.z, 'ai', journeyAttempt?.missionId === journeyDallas18.id && [journeyAttempt.targetId,journeyAttempt.secondaryTargetId,journeyAttempt.rearGuardThirdId,journeyAttempt.rearGuardFourthId].includes(remote.playerId) ? remote.displayName : journeyAttempt?.missionId === journeyDallas17.id && [journeyAttempt.targetId,journeyAttempt.secondaryTargetId,journeyAttempt.rearGuardThirdId].includes(remote.playerId) ? remote.displayName : journeyAttempt?.missionId === journeyDallasTerritoryDefense01.id || journeyAttempt?.missionId === journeyDallas13.id && journeyAttempt.targetId === remote.playerId ? 'RED NIGHTOWL' : journeyAttempt?.missionId === journeyDallas14.id && journeyAttempt.targetId === remote.playerId ? 'ATTACKING BLUEJAY' : journeyAttempt !== null && Boolean(journeyCrossfireMission(journeyAttempt.missionId)) && (journeyAttempt.targetId === remote.playerId || journeyAttempt.secondaryTargetId === remote.playerId) ? journeyAttempt?.missionId===journeyDallasTwinHunters01.id?remote.displayName:remote.aircraftType==='privateJet'?'RED NIGHTOWL':'BLUEJAY WINGMAN' : journeyAttempt?.missionId === journeyDallas24.id && journeyAttempt.legendaryPhase === 'ACE' && journeyAttempt.targetId === remote.playerId ? 'LEGENDARY ACE' : '', false, remote.heatLevel >= 4,
        selectedCombatTarget?.remote === remote, selectedCombatTarget?.remote === remote && selectedCombatTarget.locked,
        primaryTerritoryColorForPlayer(remote.playerId), lockingThreatIds.has(remote.playerId),
        remote.altitudeMeters === undefined ? '' : formatRelativeAltitude(remote.altitudeMeters - altitudeAboveTerrain()),
        journeyAttempt !== null && (journeyAttempt.missionId === journeyDallasTerritoryDefense01.id || journeyAttempt.missionId === journeyDallas13.id || journeyAttempt.missionId === journeyDallas14.id || journeyAttempt.missionId === journeyDallas17.id || journeyAttempt.missionId === journeyDallas18.id || Boolean(journeyCrossfireMission(journeyAttempt.missionId))) && (journeyAttempt.targetId === remote.playerId || journeyAttempt.secondaryTargetId === remote.playerId || (journeyAttempt.missionId === journeyDallas17.id || journeyAttempt.missionId === journeyDallas18.id) && journeyAttempt.rearGuardThirdId === remote.playerId || journeyAttempt.missionId === journeyDallas18.id && journeyAttempt.rearGuardFourthId === remote.playerId) ? 'red' : undefined);
    }
  }
  if (activeMissionDefinition?.type === 'assignedHunter' && activeMission?.targetId) {
    const hunter = remotePlayers.get(activeMission.targetId);
    if (hunter?.lifeState === 'alive') drawRadarMarker(direction, hunter.plane.position.x, hunter.plane.position.z, 'mission', 'HUNTER');
  }
  if (journeyAttempt?.missionId === journeyDallas08.id || journeyAttempt?.missionId === journeyDallas09.id || journeyAttempt?.missionId === journeyDallas10.id || journeyAttempt?.missionId === journeyDallas12.id) {
    for (const escort of remotePlayers.values()) {
      if (escort.plane.userData.rearGuardEscort && escort.lifeState === 'alive' && !transportEscortInactive(escort))
        drawRadarMarker(direction, escort.plane.position.x, escort.plane.position.z, 'mission', 'ESCORT');
    }
  }
  const missionLocation = activeMissionDefinition && activeMission ? missionLocationTarget(activeMissionDefinition, activeMission) : undefined;
  if (missionLocation && !missionFocus) drawRadarMarker(direction, missionLocation.x, missionLocation.z, 'mission', 'NEXT');
  if (!missionFocus) for (const ambient of ambientTraffic?.getRadarEntities(airplane.position, radarRange) ?? []) {
    drawRadarMarker(direction, ambient.x, ambient.z, entityCapabilities(ambient.entityType, ambient.eventCombatMode).radarMarker);
  }
  const challengeMarker = skyChallenges?.getRadarMarker(airplane.position);
  if (challengeMarker && !missionFocus) drawRadarMarker(direction, challengeMarker.x, challengeMarker.z, 'challenge');
  const journeyTarget = journeyGates?.target();
  if (journeyTarget) drawRadarMarker(direction, journeyTarget.x, journeyTarget.z, 'mission', `${journeyAttempt?.missionId === journeyDallas01.id ? 'RING' : 'GATE'} ${journeyTarget.index + 1}`);
  if(transportMissionHasLiveTarget(journeyAttempt) && transportView && missionFocus)drawRadarMarker(direction,transportView.position.x,transportView.position.z,'mission',journeyTransportLabel(journeyAttempt?.missionId));
  if (((journeyAttempt?.missionId===journeyDallas19.id||journeyAttempt?.missionId===journeyDallas25.id||journeyAttempt?.missionId===journeyDallas21.id||journeyAttempt?.missionId===journeyDallas22.id||journeyAttempt?.missionId===journeyDallas23.id)||journeyAttempt?.missionId===journeyDallas20.id) &&
    (journeyAttempt.status === 'APPROACH' || journeyAttempt.status === 'RACING') &&
    missionObjective?.id === `${journeyAttempt.attemptId}:monster`) {
    drawRadarMarker(direction, missionObjective.position.x, missionObjective.position.z, 'mission', 'MONSTER');
  }
  const eventObjective = cityEvent ? eventObjectiveForLocal(cityEvent) : undefined;
  if (!missionFocus && cityEvent && eventObjective && (cityEvent.lifecycle === 'available' || cityEvent.lifecycle === 'active')) {
    const missionEvent = activeMissionDefinition?.type === 'event' && activeMissionDefinition.requirements.eventType === cityEvent.eventType;
    const label = cityEvent.eventType === 'aceIntercept' ? 'ACE' : cityEvent.eventType === 'vipEscort' ? 'VIP' : cityEvent.eventType === 'goldenSkyRun' ? 'GATE' : 'MISSION';
    drawRadarMarker(direction, eventObjective.x, eventObjective.z, missionEvent ? 'mission' : cityEvent.eventType === 'mostWanted' ? 'wanted' : 'event', missionEvent ? label : '');
  }
  if (waypoint && !missionFocus) drawRadarMarker(direction, waypoint.x, waypoint.z, 'waypoint');

  radarContext.fillStyle = airAssaultMode ? '#4abfff' : '#f8fbff';
  radarContext.beginPath();
  radarContext.moveTo(center, center - 6);
  radarContext.lineTo(center - 5, center + 5);
  radarContext.lineTo(center + 5, center + 5);
  radarContext.closePath();
  radarContext.fill();
  if (kingPlayerId === localPlayerId) {
    radarContext.fillStyle = '#ffd96d';
    radarContext.font = '10px ui-monospace, monospace';
    radarContext.textAlign = 'center';
    radarContext.fillText('♛', center, center - 9);
  }
}

function updateNavigationHud(): void {
  refreshPlayersPanelAltitude();
  updateMarkerQa();
  const direction = getNavigationForward();
  updateRadar(direction);
  if (worldMap.isVisible()) updateWorldMap(direction);
  navigationBeacons.update(airplane.position, camera, waypoint, getTerrainHeight, {
    x: lockCircleCenterX,
    y: lockCircleCenterY,
    radius: lockCircleRadius,
    active: selectedCombatTarget !== null,
  }, airportHopDestination(true)?.id);
  updateTerritoryLabels();
  updateCaptureHud();
  updateSocialHud();
  const outsideCity = !portalInTransit && (
    Math.abs(airplane.position.x) > WORLD_SIZE / 2 || Math.abs(airplane.position.z) > WORLD_SIZE / 2);
  worldStatusElement.classList.toggle('hidden', !outsideCity);
  updateContextualHints();
  refreshPilotMenu();
}

function updateContextualHints(): void {
  if (flightTutorial.isOpen() || missionFocus) return;
  contextualHints.update();
  if (!crashed && health < maxHealth * 0.65) contextualHints.trigger('repair');
  if (!journeyMode && runStarted && onGround && !crashed) contextualHints.trigger('runwayControls');
  if (!runStarted || onGround || crashed) return;
  const altitude = altitudeAboveTerrain();
  if (altitude >= 80 && currentSpeed >= currentAircraft.takeoffSpeed * 1.2 && boostMeter > 8) contextualHints.trigger('boost');
}

function updateProgressHud(): void {
  creditsElement.textContent = credits.toLocaleString();
  creditsElement.title = `${credits.toLocaleString()} Credits`;
}

// Reserved for connection/account errors and Sky Duel connectivity notices.
function showProgressMessage(message: string, durationMs = 1400): void {
  if(/failed|unavailable|cannot|invalid|not enough/i.test(message))audioManager.playCue('26E', { gain: .45, scope: 'ui' }, 'error');
  progressMessageElement.textContent = playerFacingText(message);
  progressMessageElement.classList.remove('hidden');
  window.clearTimeout(progressMessageTimer);
  progressMessageTimer = window.setTimeout(() => progressMessageElement.classList.add('hidden'), durationMs);
}

function showRewardFeedback(creditDelta: number, scoreDelta: number): void {
  if (!cityRules.progressionEnabled) return;
  if (creditDelta <= 0 && scoreDelta <= 0) return;
  rewardFeedbackElement.textContent = formatRewardFeedback(creditDelta, scoreDelta);
  const wasHidden = rewardFeedbackElement.classList.contains('hidden');
  window.clearTimeout(rewardHideTimer);
  window.clearTimeout(rewardRemoveTimer);
  rewardFeedbackElement.classList.remove('hidden');
  if (wasHidden) {
    rewardFeedbackElement.classList.remove('show');
    void rewardFeedbackElement.offsetWidth;
  }
  rewardFeedbackElement.classList.add('show');
  rewardHideTimer = window.setTimeout(() => {
    rewardFeedbackElement.classList.remove('show');
    rewardRemoveTimer = window.setTimeout(() => {
      rewardFeedbackElement.classList.add('hidden');
    }, 220);
  }, 1400);
}
function queueRewardFeedback(creditDelta = 0, scoreDelta = 0): void {
  if (creditDelta > 0) {
    showRewardFeedback(Math.round(creditDelta), Math.max(0, Math.round(scoreDelta)));
    return;
  }
  rewardBatchScore += Math.max(0, Math.round(scoreDelta));
  if (!rewardBatchScore || rewardBatchTimer !== undefined) return;
  rewardBatchTimer = window.setTimeout(() => {
    rewardBatchTimer = undefined;
    const score = rewardBatchScore;
    rewardBatchScore = 0;
    showRewardFeedback(0, score);
  }, 180);
}

let skyChallenges: SkyChallengeSystem | undefined;
let journeyGates: JourneyGateSystem | undefined;
let monsterView: MonsterArrivalView | undefined;
let latestMonsterState: MonsterStateMessage | undefined;
let titanAssetsReady=true;
let transportView:GiantIncomingView|undefined;
let transportViewAttemptId="";
let pendingTransportResultId:string|null=null;
let transportCollisionAttemptId: string | null = null;
let aircraftVictory: AircraftVictory | null = null;
const aircraftVictoryCandidates: AircraftVictory[] = [];
type QueuedAircraftVictory = { ending: AircraftVictory; original?: THREE.Group; transport?: GiantIncomingView };
const aircraftVictoryQueue: QueuedAircraftVictory[] = [];
let aircraftVictoryTransport: GiantIncomingView | undefined;
let aircraftVictoryReplay: { root: THREE.Group; pilot: THREE.Group; enemy?: THREE.Group; tracer: THREE.Group; muzzle: THREE.Vector3; playerWasVisible: boolean } | null = null;
function clearAircraftVictoryReplay(): void {
  if (!aircraftVictoryReplay) return;
  scene.remove(aircraftVictoryReplay.root);
  disposeAirplaneMaterials(aircraftVictoryReplay.pilot);
  if (aircraftVictoryReplay.enemy) disposeAirplaneMaterials(aircraftVictoryReplay.enemy);
  airplane.visible = aircraftVictoryReplay.playerWasVisible;
  aircraftVictoryReplay = null;
}
function prepareAircraftVictoryReplay(ending: AircraftVictory, original?: THREE.Group, transport?: GiantIncomingView): void {
  if (!ending.hasReplay || aircraftVictoryReplay) return;
  const root = new THREE.Group();
  const pilot = createAirplane(aircraftType);
  applyEquippedLivery(pilot, aircraftType, serverProfile.cosmetics.equipped);
  pilot.quaternion.copy(airplane.quaternion);
  const liveAirframe = airplane.userData.airframeRoot as THREE.Group | undefined;
  const replayAirframe = pilot.userData.airframeRoot as THREE.Group;
  if (liveAirframe) {
    replayAirframe.position.copy(liveAirframe.position);
    replayAirframe.scale.copy(liveAirframe.scale);
  }
  const liveMuzzle = new THREE.Vector3();
  getCurrentMuzzlePosition(liveMuzzle);
  const muzzle = liveMuzzle.clone().sub(airplane.position);
  ending.beginFromGameplayCamera(camera, liveMuzzle);
  pilot.position.copy(ending.shotOrigin).sub(muzzle);
  const enemy = transport ? undefined : createAirplane(ending.mission.enemyAircraft);
  if (enemy) {
    applyEquippedLivery(enemy, ending.mission.enemyAircraft, {[`livery:${ending.mission.enemyAircraft}`]: ending.mission.enemyLivery});
    if (original?.userData.airframeRoot) (enemy.userData.airframeRoot as THREE.Group).scale.copy(original.userData.airframeRoot.scale);
    enemy.position.copy(ending.enemyPosition);
    enemy.rotation.copy(ending.enemyRotation);
    root.add(enemy);
  }
  ending.setTargetRadius(new THREE.Box3().setFromObject(enemy ?? transport!.root).getSize(new THREE.Vector3()).length() / 2);
  const tracer = createProjectileMesh();
  tracer.position.copy(ending.shotOrigin);
  tracer.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),ending.shotDirection);
  root.add(pilot,tracer);root.visible=false;scene.add(root);
  aircraftVictoryReplay={root,pilot,enemy,tracer,muzzle,playerWasVisible:airplane.visible};
  airplane.visible=false;
}
function playAircraftVictory(ending: AircraftVictory, original?: THREE.Group, transport?: GiantIncomingView): void {
  ending.confirmSuccess();
  if (transportView?.defeatActive || aircraftVictory?.pending && aircraftVictory !== ending) {
    aircraftVictoryQueue.push({ ending, original, transport });
    return;
  }
  aircraftVictory = ending;
  aircraftVictoryTransport = transport;
  clearHeldActions();
  mobileInput.reset();
  boostActive = false;
  flightGameRoot.classList.add('aircraft-victory-active');
  prepareAircraftVictoryReplay(ending, original, transport);
}
let crashSequence: CrashSequence | null = null;
let crashPresentationStarted = false;
let crashPlayerWasVisible = true;
let crashTrainingResetPending = false;
const transportCrashFlash = document.createElement('div');
transportCrashFlash.className = 'transport-crash-flash';
flightGameRoot.append(transportCrashFlash);
function resetCrashPresentation(): void {
  updateAircraftControlSurfaces(airplane, 0, false);
  crashAudioPlayed = false;
  clearAircraftVictoryReplay();
  aircraftVictory = null;
  aircraftVictoryQueue.length = 0;
  aircraftVictoryTransport = undefined;
  aircraftVictoryCandidates.length = 0;
  flightGameRoot.classList.remove('aircraft-victory-active');
  crashSequence = null;
  crashTrainingResetPending = false;
  transportCrashFlash.style.opacity = '0';
  if (crashPresentationStarted) airplane.visible = crashPlayerWasVisible;
  crashPresentationStarted = false;
  transportCollisionAttemptId = null;
}
function showCrashBlast(sequence: CrashSequence): void {
  // Break up the aircraft the pilot can actually see, not an older remote
  // contact point that may be buried inside the giant transport.
  const blast = airplane.position.clone().add(new THREE.Vector3(0, 1, 0));
  const fragments=createDestructionEffect(blast, aircraftType, 3);
  if(sequence.surface==='transport')fragments.traverse(object=>{
    if(object instanceof THREE.Mesh){object.renderOrder=40;const materials=Array.isArray(object.material)?object.material:[object.material];for(const material of materials)material.depthTest=false;}
  });
  playCrashSound();
  hapticsManager.emit('failure', `impact-crash:${sequence.attemptId}:${sequence.surface}`);
  airplane.visible = false;
}
function beginCrashPresentation(surface: CrashSurface): void {
  if ((crashed&&surface!=='transport') || journeyPreflightActive() || crashSequence || crashPresentationStarted) return;
  crashPlayerWasVisible = airplane.visible;
  crashPresentationStarted = true;
  crashSequence = new CrashSequence(journeyAttemptId, surface);
  const firstFrame = crashSequence.update(0);
  if (firstFrame.blast) showCrashBlast(crashSequence);
  transportCrashFlash.style.opacity = String(firstFrame.flash);
}
function playMonsterEnding(view: MonsterArrivalView, result: JourneyAttemptState): void {
  view.onEndingComplete = () => presentMonsterResult(result);
  view.finish(result.status === 'COMPLETED' ? 'defeat' : 'timeout');
}
let transportHidPlayer=false;
let transportPlayerWasVisible=true;
const monsterBossHud = document.createElement('div');
monsterBossHud.className = 'monster-boss-hud hidden';
monsterBossHud.innerHTML = '<strong>MONSTER</strong><div><i></i></div><span>100%</span>';
skyChallengeElement.append(monsterBossHud);
const escortHudMissions = [journeyDallas08, journeyDallas09, journeyDallas10, journeyDallas12] as const;
const escortHealthRowCount = Math.max(journeyDallas18.enemies.length, ...escortHudMissions.map(mission => mission.escortCount));
const escortHealthHud = document.createElement('div');
escortHealthHud.className = 'escort-health-hud hidden';
escortHealthHud.innerHTML = Array.from({ length: escortHealthRowCount }, () =>
  '<div data-escort-health><strong>ESCORT</strong><div><i></i></div><span>—</span></div>').join('');
skyChallengeElement.append(escortHealthHud);
const escortHealthRows = [...escortHealthHud.querySelectorAll<HTMLElement>('[data-escort-health]')].map(row => ({
  row, name: row.querySelector<HTMLElement>('strong')!, value: row.querySelector<HTMLElement>('span')!,
}));
const escortHudHealth: (number | null)[] = Array(escortHealthRowCount).fill(null);
const escortHudHitPoints: (number | null)[] = Array(escortHealthRowCount).fill(null);
const escortHudAircraft: (AircraftType | null)[] = Array(escortHealthRowCount).fill(null);
let escortHudAttemptId = '';
function recordEscortHudHealth(remote: RemotePlayer, health = remote.health): void {
  if (!remote.plane.userData.rearGuardEscort) return;
  const mission = escortHudMissions.find(item => item.id === journeyAttempt?.missionId);
  if (!mission) return;
  const equipped = remote.plane.userData.equippedCosmetics as Record<string, string> | undefined;
  const livery = equipped?.[`livery:${remote.aircraftType}`];
  const index = mission.escortLiveries.findIndex((id, slot) => id === livery && mission.escortAircraft[slot] === remote.aircraftType);
  const fallback = remote.playerId === journeyAttempt?.targetId ? 0 : remote.playerId === journeyAttempt?.secondaryTargetId ? 1 : -1;
  const slot = index >= 0 ? index : fallback;
  if (slot >= 0) {
    escortHudAircraft[slot] = remote.aircraftType;
    escortHudHitPoints[slot] = remote.lifeState === 'destroyed' ? 0 : Math.max(0, health);
    escortHudHealth[slot] = remote.lifeState === 'destroyed' ? 0
      : Math.max(0, Math.min(100, health / Math.max(1, remote.maxHealth) * 100));
  }
}
let journeyGateMissionId = '';
let stuntCombo: StuntComboSystem | undefined;
const stuntFrame: StuntFrame = {
  delta: 0, airborne: false, position: airplane.position, altitude: 0, speed: 0,
  maxSpeed: 0, stallSpeed: 0, verticalSpeed: 0, roll: 0, aircraftType,
};
let discoverySystem: DiscoverySystem | undefined;
let cityEvent: NetworkCityEvent | null = null;
let joinedEventId: string | null = null;
let skippedEventId: string | null = null;
let kingPlayerId: string | undefined;
const formationMembers = new Set<string>();
function navigationTerritories(city: CityId): readonly CityTerritory[] {
  const territories = territoriesForCity(city);
  if (!journeyMode) return territories;
  // District landmarks can be off-center. Use the scaled rectangle for Journey bearings and waypoints.
  return territories.map(territory => {
    const {minX, maxX, minZ, maxZ} = territory.bounds;
    return {...territory, center: {x: (minX + maxX) / 2, z: (minZ + maxZ) / 2}};
  });
}
let territoryDefinitions = skyDuelMode || soloExploreMode ? [] : navigationTerritories(cityId);
const territoryState = new Map<string, NetworkTerritoryState>();
const neutralTerritoryColor: string = territoryOwnershipColors.neutral;
function ownedTerritoriesForPlayer(playerId: string): Array<{ name: string; color: string }> {
  const owned: Array<{ name: string; color: string }> = [];
  for (const definition of territoryDefinitions) {
    const state = displayedTerritoryState(definition.id);
    if (state?.controllerId !== playerId) continue;
    owned.push({ name: territoryDisplayName(definition), color: state.ownerColor ?? definition.fixedColor });
  }
  return owned;
}
function primaryTerritoryColorForPlayer(playerId: string): string | undefined {
  // One deterministic accent per human prevents multi-territory rainbow clutter.
  for (const definition of territoryDefinitions) {
    const state = displayedTerritoryState(definition.id);
    if (state?.controllerId === playerId) return state.ownerColor ?? definition.fixedColor;
  }
  return undefined;
}
let weeklyLeaderboards: NetworkWeeklyLeaderboard[] = [];

const territoryCurtainHeight = TERRITORY_WALL_HEIGHT_METERS;
const territoryWallFadeStart = 5_500;
const territoryWallCullDistance = 10_000;
const territoryWallVertexShader = `
  attribute float layer;
  attribute float verticalFade;
  attribute float emphasis;
  varying vec3 vColor;
  varying float vLayer;
  varying float vVerticalFade;
  varying float vEmphasis;
  varying float vDistance;
  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vColor = color;
    vLayer = layer;
    vVerticalFade = verticalFade;
    vEmphasis = emphasis;
    vDistance = distance(worldPosition.xz, cameraPosition.xz);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;
const territoryWallFragmentShader = `
  uniform float curtainAlpha;
  uniform float haloAlpha;
  uniform float coreAlpha;
  uniform float fadeStart;
  uniform float fadeEnd;
  uniform float globalOpacity;
  uniform float overview;
  varying vec3 vColor;
  varying float vLayer;
  varying float vVerticalFade;
  varying float vEmphasis;
  varying float vDistance;
  void main() {
    float distanceAlpha = mix(1.0 - smoothstep(fadeStart, fadeEnd, vDistance), 1.0, overview);
    float alpha = vLayer < 0.5 ? curtainAlpha * sqrt(max(0.0, vVerticalFade)) : (vLayer < 1.5 ? haloAlpha : coreAlpha);
    alpha *= distanceAlpha * vEmphasis * globalOpacity;
    if (alpha < 0.003) discard;
    float brightness = vLayer < 0.5 ? 0.95 : (vLayer < 1.5 ? 1.15 : 1.35);
    gl_FragColor = vec4(vColor * brightness, alpha);
  }
`;
function createTerritoryWallMaterial(pulse = false): THREE.ShaderMaterial {
  const dusk = worldTimeOfDay === 'dusk';
  return new THREE.ShaderMaterial({
    uniforms: {
      curtainAlpha: { value: pulse ? 0.18 : dusk ? 0.65 : 0.55 },
      haloAlpha: { value: pulse ? 0.5 : dusk ? 0.58 : 0.5 },
      coreAlpha: { value: pulse ? 0.7 : 1.0 },
      fadeStart: { value: territoryWallFadeStart },
      fadeEnd: { value: territoryWallCullDistance },
      globalOpacity: { value: pulse ? 0 : 1 },
      overview: { value: 0 },
    },
    vertexShader: territoryWallVertexShader,
    fragmentShader: territoryWallFragmentShader,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}
const territoryWallMaterial = createTerritoryWallMaterial();
const territoryPulseMaterial = createTerritoryWallMaterial(true);
const territoryLabelLayer = document.createElement('div');
territoryLabelLayer.className = 'territory-world-labels';
document.querySelector('#game-root')!.append(territoryLabelLayer);
const territoryLabelProjection = new THREE.Vector3();

function createTerritoryWallGeometry(definition: CityTerritory): THREE.BufferGeometry {
  const positions: number[] = [];
  const layers: number[] = [];
  const verticalFades: number[] = [];
  const emphases: number[] = [];
  const colors: number[] = [];
  const initialColor = new THREE.Color(neutralTerritoryColor);
  const pushVertex = (x: number, y: number, z: number, layer: number, verticalFade = 1): void => {
    positions.push(x, y, z);
    layers.push(layer);
    verticalFades.push(verticalFade);
    emphases.push(1);
    colors.push(initialColor.r, initialColor.g, initialColor.b);
  };
  const { minX, maxX, minZ, maxZ } = definition.bounds;
  const corners: Array<[number, number]> = [[minX, minZ], [maxX, minZ], [maxX, maxZ], [minX, maxZ], [minX, minZ]];
  for (const [width, layer] of [[72, 1], [14, 2]] as const) {
    for (let edge = 0; edge < 4; edge += 1) {
      const [x0, z0] = corners[edge], [x1, z1] = corners[edge + 1];
      const length = Math.hypot(x1 - x0, z1 - z0);
      const steps = Math.max(1, Math.ceil(length / 90));
      const nx = -(z1 - z0) / length * width * 0.5;
      const nz = (x1 - x0) / length * width * 0.5;
      for (let step = 0; step < steps; step += 1) {
        const a = step / steps, b = (step + 1) / steps;
        const ax = x0 + (x1 - x0) * a, az = z0 + (z1 - z0) * a;
        const bx = x0 + (x1 - x0) * b, bz = z0 + (z1 - z0) * b;
        const lift = layer === 2 ? 1.7 : 1.5;
        pushVertex(ax + nx, groundPlaneY(ax + nx, az + nz) + lift, az + nz, layer);
        pushVertex(ax - nx, groundPlaneY(ax - nx, az - nz) + lift, az - nz, layer);
        pushVertex(bx + nx, groundPlaneY(bx + nx, bz + nz) + lift, bz + nz, layer);
        pushVertex(ax - nx, groundPlaneY(ax - nx, az - nz) + lift, az - nz, layer);
        pushVertex(bx - nx, groundPlaneY(bx - nx, bz - nz) + lift, bz - nz, layer);
        pushVertex(bx + nx, groundPlaneY(bx + nx, bz + nz) + lift, bz + nz, layer);
      }
    }
  }
  const height = TERRITORY_WALL_HEIGHT_METERS;
  for (let edge = 0; edge < 4; edge += 1) {
    const [x0, z0] = corners[edge], [x1, z1] = corners[edge + 1];
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 180));
    for (let step = 0; step < steps; step += 1) {
      const a = step / steps, b = (step + 1) / steps;
      const ax = x0 + (x1 - x0) * a, az = z0 + (z1 - z0) * a;
      const bx = x0 + (x1 - x0) * b, bz = z0 + (z1 - z0) * b;
      const ay = groundPlaneY(ax, az) + 1.4, by = groundPlaneY(bx, bz) + 1.4;
      pushVertex(ax, ay, az, 0, 1); pushVertex(ax, ay + height, az, 0, 0); pushVertex(bx, by, bz, 0, 1);
      pushVertex(ax, ay + height, az, 0, 0); pushVertex(bx, by + height, bz, 0, 0); pushVertex(bx, by, bz, 0, 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('layer', new THREE.Float32BufferAttribute(layers, 1));
  geometry.setAttribute('verticalFade', new THREE.Float32BufferAttribute(verticalFades, 1));
  geometry.setAttribute('emphasis', new THREE.Float32BufferAttribute(emphases, 1));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

function territoryDisplayName(definition: CityTerritory): string {
  return definition.displayName;
}
function createCityTerritoryBorders(){return territoryDefinitions.map((definition) => {
  const wall = new THREE.Mesh(createTerritoryWallGeometry(definition), territoryWallMaterial);
  wall.name = `territory-wall-${definition.id}`;
  wall.renderOrder = 9;
  const label = document.createElement('div');
  const title = document.createElement('strong');
  const owner = document.createElement('span');
  label.className = 'territory-world-label';
  label.hidden = true;
  title.textContent = territoryDisplayName(definition).toUpperCase();
  label.append(title, owner);
  territoryLabelLayer.append(label);
  scene.add(wall);
  return { definition, wall, label, title, owner, displayColor: neutralTerritoryColor, appearance: 'neutral' as TerritoryAppearance, missionTarget: false, pulseUntil: 0, styleSignature: '' };
});}
let territoryBorders = createCityTerritoryBorders();
const territoryPulseMesh = new THREE.Mesh(new THREE.BufferGeometry(), territoryPulseMaterial);
territoryPulseMesh.name = 'territory-wall-pulse';
territoryPulseMesh.renderOrder = 10;
territoryPulseMesh.visible = false;
scene.add(territoryPulseMesh);
let pulsingTerritory: (typeof territoryBorders)[number] | undefined;
let territoryBorderRefreshAt = 0;
function applyTerritoryBorderStyle(entry: (typeof territoryBorders)[number]): void {
  const retainOwnerColor = journeyAttempt?.missionId === journeyDallasTerritoryDomination01.id;
  const signature = `${entry.displayColor}:${entry.appearance}:${entry.missionTarget}:${retainOwnerColor}`;
  if (signature === entry.styleSignature) return;
  entry.styleSignature = signature;
  const colorAttribute = entry.wall.geometry.getAttribute('color') as THREE.BufferAttribute;
  const layerAttribute = entry.wall.geometry.getAttribute('layer') as THREE.BufferAttribute;
  const emphasisAttribute = entry.wall.geometry.getAttribute('emphasis') as THREE.BufferAttribute;
  const baseColor = new THREE.Color(entry.displayColor);
  const contestedColor = new THREE.Color(territoryOwnershipColors.contested);
  for (let index = 0; index < colorAttribute.count; index += 1) {
    const color = !retainOwnerColor && entry.appearance === 'contested' && layerAttribute.getX(index) >= 0.5 ? contestedColor : baseColor;
    colorAttribute.setXYZ(index, color.r, color.g, color.b);
    emphasisAttribute.setX(index, entry.missionTarget ? 1.3 : 1);
  }
  colorAttribute.needsUpdate = true;
  emphasisAttribute.needsUpdate = true;
}
function pulseTerritoryBoundary(territoryId: string): void {
  const entry = territoryBorders.find(({ definition }) => definition.id === territoryId);
  if (!entry) return;
  entry.pulseUntil = performance.now() + 1_400;
  pulsingTerritory = entry;
  territoryPulseMesh.geometry = entry.wall.geometry;
  territoryPulseMesh.visible = entry.wall.visible;
}
/** Mission ownership is private to this attempt; never borrow Free Fly ownership. */
function displayedTerritoryState(id: string): NetworkTerritoryState | undefined {
  if (journeyMode && (journeyAttempt && journeyCompetitiveCaptureMission(journeyAttempt.missionId)) && journeyCompetitiveCaptureMission(journeyAttempt.missionId)!.territoryIds.some(candidate=>candidate===id)) {
    return journeyAttempt.captureTerritories?.find(item => item.id === id) ?? {id,captureProgress:0,contested:false};
  }
  return territoryState.get(id);
}

function refreshTerritoryOwnershipTags(): void {
  for (const remote of remotePlayers.values()) {
    if (remote.ownershipSignature !== ownedTerritoriesForPlayer(remote.playerId).map(({ color }) => color).join('|')) refreshPlayerIdentityTag(remote);
  }
}

function refreshTerritoryBorders(): void {
  const active = serverProfile.missions[cityId]?.active;
  const mission = active && missionForCity(cityId, active.missionId);
  const missionTerritories = mission ? missionRequirements(mission, active) : [];
  for (const entry of territoryBorders) {
    const { definition } = entry;
    const state = displayedTerritoryState(definition.id);
    const appearance: TerritoryAppearance = !state?.controllerId ? 'neutral' : state.contested ? 'contested' : state.controllerId === localPlayerId ? 'own' : 'enemy';
    entry.appearance = appearance;
    entry.missionTarget = missionTerritories.includes(definition.id) ||
      definition.id === focusedTerritoryTargetId();
    entry.displayColor = state?.controllerId ? state.ownerColor ?? definition.fixedColor : neutralTerritoryColor;
    applyTerritoryBorderStyle(entry);
    entry.owner.textContent = definition.id === focusedTerritoryTargetId()
      ? 'MISSION TARGET · CAPTURE'
      : state?.contested ? 'CONTESTED' : state?.controllerId ? `Owned by ${state.controllerName ?? 'another pilot'}` : 'NEUTRAL';
    entry.label.style.setProperty('--territory-accent', entry.displayColor);
    entry.label.classList.toggle('mission', entry.missionTarget);
    entry.label.classList.toggle('journey-target', definition.id === focusedTerritoryTargetId());
    entry.label.classList.toggle('contested', appearance === 'contested');
  }
  refreshTerritoryOwnershipTags();
}
function updateTerritoryBorderVisibility(now: number): void {
  const overview = Boolean(missionCaptureIntroPath && flightLaunchState === 'active' && flightLaunchSkipStartedAt === undefined &&
    missionCaptureIntroPath.showsTerritory(now - flightLaunchStartedAt));
  const targetId = focusedTerritoryTargetId();
  const target = territoryBorders.find(entry => entry.definition.id === targetId)?.definition;
  let fullBoundaryOpacity = overview ? 1 : 0;
  if (target && !overview) {
    const { minX, maxX, minZ, maxZ } = target.bounds;
    const dx = Math.max(minX - camera.position.x, 0, camera.position.x - maxX);
    const dz = Math.max(minZ - camera.position.z, 0, camera.position.z - maxZ);
    // The capture objective must read as one complete area from the approach,
    // not disconnected 10 km segments. Fade the whole perimeter together.
    fullBoundaryOpacity = 1 - THREE.MathUtils.smoothstep(Math.hypot(dx, dz), 30_000, 45_000);
  }
  if ((territoryWallMaterial.uniforms.overview.value > 0) !== (fullBoundaryOpacity > 0)) territoryBorderRefreshAt = 0;
  territoryWallMaterial.uniforms.overview.value = fullBoundaryOpacity;
  if (now < territoryBorderRefreshAt) return;
  const activeBoundaryPulse = Boolean(pulsingTerritory && pulsingTerritory.pulseUntil > now);
  territoryBorderRefreshAt = now + (activeBoundaryPulse ? 80 : 500);
  for (const entry of territoryBorders) {
    const { definition, wall } = entry;
    const viewPosition = missionCaptureIntroPath && flightLaunchState === 'active' ? camera.position : airplane.position;
    const dx = Math.max(definition.bounds.minX - viewPosition.x, 0, viewPosition.x - definition.bounds.maxX);
    const dz = Math.max(definition.bounds.minZ - viewPosition.z, 0, viewPosition.z - definition.bounds.maxZ);
    const distanceSquared = dx * dx + dz * dz;
    const focusedTerritory = Boolean(missionFocus && (definition.id === focusedTerritoryTargetId() || (journeyAttempt && journeyCompetitiveCaptureMission(journeyAttempt.missionId)) && journeyCompetitiveCaptureMission(journeyAttempt.missionId)!.territoryIds.some(candidate=>candidate===definition.id)));
    wall.visible = !territoryWallsQaDisabled && !guidedTutorialActive && (!missionFocus || focusedTerritory) &&
      (fullBoundaryOpacity > 0 && focusedTerritory || distanceSquared < territoryWallCullDistance * territoryWallCullDistance);
  }
  if (pulsingTerritory && pulsingTerritory.pulseUntil > now) {
    const remaining = (pulsingTerritory.pulseUntil - now) / 1_400;
    territoryPulseMaterial.uniforms.globalOpacity.value = Math.max(0, remaining) * (0.72 + Math.sin(now * 0.018) * 0.22);
    territoryPulseMesh.visible = pulsingTerritory.wall.visible;
  } else {
    territoryPulseMesh.visible = false;
    pulsingTerritory = undefined;
  }
}

function updateTerritoryLabels(): void {
  const overview = missionCaptureIntroPath && flightLaunchState === 'active' && flightLaunchSkipStartedAt === undefined
    && missionCaptureIntroPath.showsTerritory(performance.now() - flightLaunchStartedAt);
  const numberedTerritories = overview && missionCaptureIntroPath?.sequence?.combinedOverview ? missionCaptureIntroPath.sequence!.territories : undefined;
  const singleTerritory = overview && journeyAttempt?.missionId === journeyDallasCapture01.id
    ? journeyDallasCapture01.territoryId : undefined;
  const numberedOverview = numberedTerritories !== undefined || singleTerritory !== undefined;
  for(const entry of territoryBorders){
    entry.label.classList.toggle('numbered-overview', numberedOverview);
    const number = singleTerritory === entry.definition.id ? 0 : numberedTerritories?.findIndex(t => t.id === entry.definition.id) ?? -1;
    const title=number>=0?String(number+1):territoryDisplayName(entry.definition).toUpperCase();
    if(entry.title.textContent!==title)entry.title.textContent=title;
    if(!numberedOverview)continue;
    if(number<0){entry.label.hidden=true;continue;}
    const xCenter=(entry.definition.bounds.minX+entry.definition.bounds.maxX)/2,zCenter=(entry.definition.bounds.minZ+entry.definition.bounds.maxZ)/2;
    territoryLabelProjection.set(xCenter,groundPlaneY(xCenter,zCenter)+450,zCenter).project(camera);
    entry.label.hidden=territoryLabelProjection.z < -1 || territoryLabelProjection.z > 1;
    const x=(territoryLabelProjection.x+1)*window.innerWidth*.5,y=(1-territoryLabelProjection.y)*window.innerHeight*.5;
    entry.label.style.transform=`translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }
  if(numberedOverview)return;
  if (missionFocus?.showUnrelatedTerritoryLabels === false && !focusedTerritoryTargetId()) {
    for (const entry of territoryBorders) entry.label.hidden = true;
    return;
  }
  let first = -1, second = -1, firstPriority = Infinity, secondPriority = Infinity;
  for (let index = 0; index < territoryBorders.length; index += 1) {
    const entry = territoryBorders[index];
    if (missionFocus && entry.definition.id !== focusedTerritoryTargetId()) continue;
    const dx = entry.definition.center.x - airplane.position.x;
    const dz = entry.definition.center.z - airplane.position.z;
    const distanceSquared = dx * dx + dz * dz;
    if (distanceSquared > 7_000 * 7_000 || !entry.wall.visible) continue;
    const priority = entry.missionTarget ? distanceSquared * 0.25 : distanceSquared;
    if (priority < firstPriority) { second = first; secondPriority = firstPriority; first = index; firstPriority = priority; }
    else if (priority < secondPriority) { second = index; secondPriority = priority; }
  }
  for (let index = 0; index < territoryBorders.length; index += 1) {
    const entry = territoryBorders[index];
    if (index !== first && index !== second) { entry.label.hidden = true; continue; }
    territoryLabelProjection.set(entry.definition.center.x,
      groundPlaneY(entry.definition.center.x, entry.definition.center.z) + Math.min(900, Math.max(450, (entry.definition.boundaryHeight ?? territoryCurtainHeight) * 0.22)),
      entry.definition.center.z).project(camera);
    const x = (territoryLabelProjection.x + 1) * window.innerWidth * 0.5;
    const y = (1 - territoryLabelProjection.y) * window.innerHeight * 0.5;
    const nearReticle = Math.hypot(x - lockCircleCenterX, y - lockCircleCenterY) < lockCircleRadius + 95;
    entry.label.hidden = territoryLabelProjection.z < -1 || territoryLabelProjection.z > 1 ||
      Math.abs(territoryLabelProjection.x) > 0.92 || Math.abs(territoryLabelProjection.y) > 0.88 || nearReticle || navigationBeacons.isHudArea(x, y) ||
      (selectedCombatTarget !== null && Math.hypot(x - window.innerWidth * 0.5, y - window.innerHeight * 0.5) < 260);
    if (!entry.label.hidden) entry.label.style.transform = `translate(-50%, -100%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }
}

const captureAudioMilestones = new Map<string, number>();

function playCaptureMilestone(key: string, progress: number, previousProgress: number): void {
  const milestone = Math.min(3, Math.floor(progress / 25));
  if (progress <= 0) { captureAudioMilestones.delete(key); return; }
  if (milestone <= (captureAudioMilestones.get(key) ?? Math.floor(previousProgress / 25))) return;
  captureAudioMilestones.set(key, milestone);
  if (captureAudioMilestones.size > 32) captureAudioMilestones.delete(captureAudioMilestones.keys().next().value!);
  if (progress < 100) audioManager.playCue('19C', {}, 'checkpoint');
}

function presentTerritoryAudio(previous: NetworkTerritoryState | undefined, current: NetworkTerritoryState,
  key: string, victory: boolean, playFinalCapture = false): void {
  if (!previous || !localPlayerId) return;
  const owned = current.controllerId === localPlayerId;
  if (owned !== (previous.controllerId === localPlayerId)) {
    if (owned && victory && playFinalCapture) {
      audioManager.playCue('19A', { eventKey: key, scope: 'result' }, 'checkpoint');
    } else if (!owned || !victory) {
      audioManager.playCue(owned ? '19A' : '19B', {}, owned ? 'checkpoint' : 'minorError');
    }
  }
  const progress = current.capturingPlayerId === localPlayerId && !owned ? current.captureProgress : 0;
  const previousProgress = previous.capturingPlayerId === localPlayerId ? previous.captureProgress : 0;
  playCaptureMilestone(key, victory ? 0 : progress, previousProgress);
}

function presentSingleTerritoryCaptureAudio(previous: JourneyAttemptState, current: JourneyAttemptState): void {
  if (current.status === 'RACING') {
    const duration = journeyDallasCapture01.captureDurationMs;
    playCaptureMilestone(current.attemptId, current.captureMs / duration * 100, previous.captureMs / duration * 100);
  } else if (current.status === 'COMPLETED' && previous.status !== 'COMPLETED') {
    playCaptureMilestone(current.attemptId, 0, 0);
    audioManager.playCue('19A', { eventKey: current.attemptId, scope: 'result' }, 'checkpoint');
  }
}

function applyTerritoryState(states: readonly NetworkTerritoryState[], presentAudio = false): void {
  if (presentAudio && !missionFocus && !portalInTransit)
    for (const state of states) presentTerritoryAudio(territoryState.get(state.id), state, cityId + ':' + state.id, false);
  territoryState.clear();
  for (const state of states) territoryState.set(state.id, state);
  if (territoryDefenseAlertId) {
    const attacked = territoryState.get(territoryDefenseAlertId);
    if (!attacked || attacked.controllerId !== localPlayerId || (!attacked.contested && !attacked.capturingPlayerId)) {
      territoryDefenseAlertId = null;
      audioManager.stopTerritoryWarning();
      territoryDefenseAlertElement.classList.add('hidden');
    }
  }
  refreshTerritoryBorders();
  playersPanel.update([...cityHumanRoster.values()], localPlayerId, ownedTerritoriesForPlayer);
  updateTerritoryPanel();
  updateCaptureHud();
  updateMissionHud();
  refreshPilotMenu();
}

function updateTerritoryPanel(allowDemonstration = true): void {
  if (journeyMode && (journeyAttempt && journeyCompetitiveCaptureMission(journeyAttempt.missionId))) {
    const attempt = journeyAttempt;
    const mission = journeyCompetitiveCaptureMission(attempt.missionId)!;
    const demo = allowDemonstration && flightLaunchState === 'active' && flightLaunchSkipStartedAt === undefined &&
      attempt.status === 'APPROACH' && !journeyPaused && connectionReady() &&
      (mission.id === journeyDallasCapture01.id || missionCaptureIntroPath?.sequence?.combinedOverview)
      ? missionCaptureIntroPath?.demonstrationPercent(performance.now() - flightLaunchStartedAt) : undefined;
    cityTerritoriesPanel.update(mission.territoryIds.map((id, index) => {
      const target = territoryDefinitions.find(item => item.id === id)!;
      const state = displayedTerritoryState(id);
      const captured = Boolean(state?.controllerId && state.controllerId === localPlayerId);
      const simulated = index === 0 ? demo : undefined;
      const singleProgress = mission.id === journeyDallasCapture01.id && attempt.status === 'RACING'
        ? attempt.captureMs * 100 / mission.captureDurationMs : 0;
      const capturing = (simulated !== undefined && simulated > 0) || singleProgress > 0 ||
        Boolean(localPlayerId && state?.capturingPlayerId === localPlayerId);
      const limit = state?.controllerId && !captured ? journeyCaptureBlockedPercent : 100;
      const percent = simulated ?? Math.min(limit, Math.floor(singleProgress || state?.captureProgress || 0));
      return {name:territoryDisplayName(target),color:state?.controllerId ? state.ownerColor ?? target.fixedColor : neutralTerritoryColor,
        controllerId:state?.controllerId,controllerName:state?.controllerName,contested:state?.contested??false,captured,
        statusLabel:state?.contested?'CONTESTED':capturing?`CAPTURING ${percent}%`:captured?'OWNED':state?.controllerName??'UNASSIGNED'};
    }),localPlayerId);
    return;
  }
  cityTerritoriesPanel.update(cityTerritoryEntries(), localPlayerId);
}

function celebrateMissionTerritoryCapture(territoryIndex?: number): void {
  missionTerritoryCard.hidden = false;
  missionTerritoryCard.classList.remove('is-collapsed');
  missionTerritoryToggle.setAttribute('aria-expanded', 'true');
  missionTerritoryToggle.setAttribute('aria-label', 'Hide territory details');
  updateTerritoryPanel(false);
  missionCaptureBar.celebrate(territoryIndex === undefined ? missionTerritoryCard : cityTerritoriesPanel.captureTarget(territoryIndex) ?? missionTerritoryCard);
}

function updateCaptureHud(): void {
  const competitiveMission = journeyAttempt && journeyCompetitiveCaptureMission(journeyAttempt.missionId);
  const captureActive = !journeyPaused && (journeyAttempt?.status === 'RACING' || journeyAttempt?.status === 'COMPLETED');
  let competitiveJustOwned = false;
  if (competitiveMission && journeyAttempt && localPlayerId) {
    const current = journeyAttempt.captureTerritories ?? [];
    if (competitiveCaptureHandoff?.attemptId !== journeyAttempt.attemptId) {
      competitiveCaptureHandoff = {attemptId: journeyAttempt.attemptId, owned: new Set(current.filter(t => t.controllerId === localPlayerId).map(t => t.id))};
    } else {
      for (const territory of current) {
        if (territory.controllerId === localPlayerId) {
          if (!competitiveCaptureHandoff.owned.has(territory.id) && captureActive) {
            competitiveCaptureHandoff.active = {id: territory.id, until: performance.now() + territoryCaptureCelebrationMs};
            competitiveJustOwned = true;
          }
          competitiveCaptureHandoff.owned.add(territory.id);
        } else {
          competitiveCaptureHandoff.owned.delete(territory.id);
          if (competitiveCaptureHandoff.active?.id === territory.id) {
            missionCaptureBar.stopCelebration();
            competitiveCaptureHandoff.active = undefined;
          }
        }
      }
      if (!captureActive ||
          (competitiveCaptureHandoff.active && performance.now() >= competitiveCaptureHandoff.active.until)) {
        if (competitiveCaptureHandoff.active) missionCaptureBar.stopCelebration();
        competitiveCaptureHandoff.active = undefined;
      }
    }
  } else competitiveCaptureHandoff = undefined;
  const acquired = competitiveCaptureHandoff?.active;
  const captureMission = competitiveMission;
  if (captureMission && journeyAttempt) {
    const single = captureMission.id === journeyDallasCapture01.id;
    const hasRivals = captureMission.opponentCount > 0;
    const inside = journeyAttempt.status === 'RACING' && !onGround && !crashed
      ? territoryDefinitions.find(item => captureMission.territoryIds.some(id => id === item.id) && territoryContains(item, airplane.position))
      : undefined;
    const insideState = inside && displayedTerritoryState(inside.id);
    if (competitiveCaptureHandoff && journeyHudHint) {
      if (!inside || insideState?.controllerId === localPlayerId) competitiveCaptureHandoff.entry = undefined;
      else if (competitiveCaptureHandoff.entry?.id !== inside.id) {
        const progressMs = insideState?.capturingPlayerId === localPlayerId ? journeyAttempt.captureMs : 0;
        competitiveCaptureHandoff.entry = {id: inside.id, until: performance.now() + 3_000 - progressMs};
        journeyHudHint.textContent = 'Switch to Slow inside the zone.';
      }
      journeyHudHint.hidden = journeyPaused || !competitiveCaptureHandoff.entry ||
        performance.now() >= competitiveCaptureHandoff.entry.until || !contextualHints.isEnabled();
    }
    const neutralTarget = hasRivals && inside && !insideState?.controllerId &&
      (insideState?.contested || insideState?.capturingPlayerId && insideState.capturingPlayerId !== localPlayerId) &&
      airplane.position.y > getTerrainHeight(airplane.position.x, airplane.position.z) ? inside : undefined;
    const liveTarget = (localPlayerId ? territoryDefinitions.find(item => captureMission.territoryIds.some(id => id === item.id) &&
      displayedTerritoryState(item.id)?.capturingPlayerId === localPlayerId) : undefined) ?? neutralTarget;
    const liveState = liveTarget ? displayedTerritoryState(liveTarget.id) : undefined;
    const blockedByContest = hasRivals && Boolean(liveTarget && !liveState?.controllerId && liveState?.contested);
    const blockedByRival = hasRivals && Boolean(liveTarget && !liveState?.controllerId && liveState?.capturingPlayerId && liveState.capturingPlayerId !== localPlayerId);
    const name = !single && journeyAttempt.status === 'COMPLETED' ? 'ALL TERRITORIES' : liveTarget ? territoryDisplayName(liveTarget) : captureMissionTerritoryName;
    const captured = journeyAttempt.status === 'COMPLETED';
    const confirmedProgress = liveState?.capturingPlayerId === localPlayerId && localPlayerId
      ? liveState.captureProgress : 0;
    const capturing = journeyAttempt.status === 'RACING' && (journeyAttempt.captureMs > 0 || confirmedProgress > 0 || blockedByContest || blockedByRival);
    const live = !journeyPaused && (Boolean(acquired) || captured || capturing);
    flightGameRoot.classList.toggle('has-live-territory-status', live);
    if (live) {
      const showNewCapture = !competitiveJustOwned && liveTarget && liveTarget.id !== acquired?.id && capturing;
      if (acquired && !showNewCapture) {
        missionCaptureBar.show(territoryDisplayName(territoryDefinitions.find(t => t.id === acquired.id)!), 100, true);
        if (competitiveJustOwned) celebrateMissionTerritoryCapture(captureMission.territoryIds.findIndex(id => id === acquired.id));
      } else {
        const state = liveState;
        const progress = single && journeyAttempt.captureMs > 0 ? journeyAttempt.captureMs * 100 / captureMission.captureDurationMs
          : liveTarget ? state?.captureProgress ?? 0 : journeyAttempt.captureMs * 100 / captureMission.captureDurationMs;
        const blocked = !captured && progress >= journeyCaptureBlockedPercent && state?.capturingPlayerId === localPlayerId &&
          state?.controllerId && state.controllerId !== localPlayerId;
        if (blockedByRival) missionCaptureBar.show(name, 0, captured, undefined, false, true);
        else if (blockedByContest) missionCaptureBar.show(name, state?.capturingPlayerId === localPlayerId ? progress : 0, captured, undefined, true);
        else if (blocked) missionCaptureBar.show(name, journeyCaptureBlockedPercent, captured, state.controllerName ?? 'the owner');
        else missionCaptureBar.show(name, progress, captured);
      }
    } else missionCaptureBar.hide();
    return;
  }
  flightGameRoot.classList.remove('has-live-territory-status');
  if (territoryCaptureElement.classList.contains('is-mission-capture')) missionCaptureBar.hide();
  if (focusedTerritoryTargetId() && journeyAttempt) {
    territoryCaptureElement.classList.add('hidden');
    return;
  }
  const capturing = localPlayerId ? territoryDefinitions.find((definition) => {
    const state = displayedTerritoryState(definition.id);
    return state?.capturingPlayerId === localPlayerId &&
      territoryContains(definition, airplane.position);
  }) : undefined;
  territoryCaptureElement.classList.toggle('hidden', !capturing || Boolean(missionFocus));
  if (capturing) {
    const state = territoryState.get(capturing.id);
    const text = `${capturing.displayName.toUpperCase()} · CAPTURING ${Math.min(100, Math.max(0, state?.captureProgress ?? 0))}%${state?.defenderBotId ? '\n⚠ DEFENDER INBOUND' : ''}`;
    if (territoryCaptureElement.textContent !== text) territoryCaptureElement.textContent = text;
  }
}

function cityTerritoryEntries(): CityTerritoryEntry[] {
  return territoryDefinitions.map((definition) => {
    const state = displayedTerritoryState(definition.id);
    return {
      name: territoryDisplayName(definition), color: definition.fixedColor,
      controllerId: state?.controllerId, controllerName: state?.controllerName,
      contested: state?.contested ?? false,
      captureProgress: state?.captureProgress ?? 0,
    };
  });
}

function territoryDefinition(id: string): CityTerritory | undefined {
  return territoryDefinitions.find((territory) => territory.id === id);
}

function updateSocialHud(): void {
  const inFormation = localPlayerId !== null && formationMembers.has(localPlayerId);
  formationStatusElement.textContent = inFormation ? 'FORMATION' : kingPlayerId === localPlayerId ? '♛ KING OF THE SKY' : 'SOCIAL SKY';
}

function applySocialState(state: NetworkSocialState | undefined): void {
  kingPlayerId = state?.kingPlayerId;
  refreshAllPlayerIdentityTags();
  updateSocialHud();
}

function updateSkyChallengeHud(): void {
  if (journeyMode) { updateJourneyHud(); return; }
  const challenge = skyChallenges?.getHud() ?? null;
  skyChallengeElement.classList.toggle('hidden', challenge === null);
  if (!challenge) return;
  const instruction = challenge.instruction ? ' · ' + challenge.instruction : '';
  skyChallengeElement.textContent = `${challenge.name} · GATE ${challenge.gate}/${challenge.total} · COMBO x${challenge.combo} · ${Math.ceil(challenge.timeRemaining)}s${instruction}`;
}

let coinObjectiveRefreshAt=0;
function updateCoinObjective():void {
  const a=journeyAttempt;
  if(a?.missionId!==journeyDallasCoinHunt01.id||!a.coinHunt||!['APPROACH','RACING'].includes(a.status))return;
  const now=performance.now();if(now<coinObjectiveRefreshAt)return;coinObjectiveRefreshAt=now+250;
  let nearest=-1,distance=Infinity;
  const choose=(i:number)=>{if(coinCollected(a.coinHunt!.mask,i))return;
    const p=dallasCoinTrail[i]!,d=(p.x-airplane.position.x)**2+(p.z-airplane.position.z)**2;
    if(d<distance){distance=d;nearest=i;}};
  queryCoinTrail(airplane.position.x-4000,airplane.position.x+4000,airplane.position.z-4000,airplane.position.z+4000,choose);
  if(nearest<0){for(let i=a.coinHunt.lastIndex??0;i<dallasCoinTrail.length;i++)if(!coinCollected(a.coinHunt.mask,i)){nearest=i;break;}}
  coinObjectiveIndex=nearest;
  if(nearest>=0){
    const p=dallasCoinTrail[nearest]!;coinObjectivePosition.set(p.x,a.coinHunt.altitude,p.z);
    if(missionObjective?.id===`${a.attemptId}:coin-${nearest}`)return;
    missionObjective={id:`${a.attemptId}:coin-${nearest}`,position:coinObjectivePosition,label:'COIN TRAIL',radius:journeyDallasCoinHunt01.pickupRadius,peripheralCue:true};
    missionObjectiveGuidance?.setObjective(missionObjective);
  }
}

function airportHopDestination(nextLanding = false): AirportDefinition | undefined {
  if (journeyAttempt?.missionId !== journeyDallasAirportHop01.id || !['APPROACH','RACING'].includes(journeyAttempt.status)) return undefined;
  const stage = journeyAttempt.airportHopStage ?? 0;
  const id = nextLanding ? stage < 2 ? 'love' : 'addison' : stage === 0 ? 'dfw' : stage < 3 ? 'love' : 'addison';
  return airports.find(airport => airport.id === id);
}

function updateJourneyHud(): void {
  const survivalMission=journeyAttempt?.missionId===journeyDallasMostWantedSurvival01.id;
  skyChallengeElement.classList.toggle('journey-most-wanted-survival',survivalMission);
  const territoryCaptureMission = journeyCompetitiveCaptureMission(journeyAttempt?.missionId);
  const leavingCaptureThree = !territoryCaptureMission && skyChallengeElement.classList.contains('journey-capture-three');
  skyChallengeElement.classList.toggle('journey-capture-three', Boolean(territoryCaptureMission));
  if(leavingCaptureThree)for(const segment of journeyHudSegments){segment.textContent='';segment.hidden=false;segment.classList.remove('is-current','is-cleared');}
  skyChallengeElement.classList.toggle('journey-airport-card', journeyAttempt?.missionId === journeyDallasAirportHop01.id);
  skyChallengeElement.classList.toggle('journey-targets-card', Boolean(journeyAttempt && journeySharpshooterMission(journeyAttempt.missionId)));
  skyChallengeElement.classList.toggle('journey-coins-card', journeyAttempt?.missionId === journeyDallasCoinHunt01.id);
  const separateTerritoryPanel = Boolean(territoryCaptureMission);
  skyChallengeElement.classList.toggle('journey-territory-card', separateTerritoryPanel);
  gameplayInfoCard.setTerritoryPanelHost(separateTerritoryPanel ? missionTerritoryCard : null);
  missionTerritoryCard.hidden = !separateTerritoryPanel || !journeyAttempt || !['APPROACH', 'RACING'].includes(journeyAttempt.status);
  gameplayInfoCard.setMode(separateTerritoryPanel ? 'mission-territories' : 'mission');
  skyChallengeElement.classList.add('journey-hud');
  skyChallengeElement.classList.toggle('hidden', journeyAttempt?.status === 'COMPLETED' || journeyAttempt?.status === 'FAILED' || journeyAttempt?.status === 'ABANDONED');
  const dfwMission = journeyAttempt?.missionId === journeyDallas01.id;
  const lakeMission = journeyAttempt?.missionId === journeyDallas02.id;
  const ascentMission = journeyAttempt?.missionId === journeyDallas03.id;
  const ringMissionCard = dfwMission || lakeMission || ascentMission || journeyAttempt?.missionId === journeyDallas04.id || journeyAttempt?.missionId === journeyDallas05.id || journeyAttempt?.missionId === journeyDallas06.id;
  const leavingRingCard = !ringMissionCard && skyChallengeElement.classList.contains('journey-ring-card');
  skyChallengeElement.classList.toggle('journey-ring-card', ringMissionCard);
  if (leavingRingCard) {
    for (const segment of journeyHudSegments) { segment.textContent = ''; segment.classList.remove('is-current'); }
    journeyHudSegmentRow?.removeAttribute('role');
    journeyHudSegmentRow?.removeAttribute('aria-label');
  }
  if (!survivalMission && !dfwMission && !lakeMission && journeyAttempt?.missionId !== journeyDallas03.id && journeyAttempt?.missionId !== journeyDallas04.id) skyChallengeElement.classList.remove('journey-timer-urgent');
  const downtownMission = journeyAttempt?.missionId === journeyDallas04.id;
  const precisionMission = journeyAttempt?.missionId === journeyDallas05.id;
  const championshipMission = journeyAttempt?.missionId === journeyDallas06.id;
  const elevatorMission = journeyAttempt?.missionId === journeyDallas07.id || journeyAttempt?.missionId === journeyDallas08.id || journeyAttempt?.missionId === journeyDallas09.id || journeyAttempt?.missionId === journeyDallas10.id || journeyAttempt?.missionId === journeyDallas11.id || journeyAttempt?.missionId === journeyDallas12.id;
  skyChallengeElement.classList.toggle('journey-giant-hud', elevatorMission);
  const reinforcementsJustArrived = journeyAttempt?.missionId === journeyDallas09.id &&
    reinforcementArrivedAttemptId === journeyAttempt.attemptId && performance.now() < reinforcementArrivedUntil;
  journeyHudTarget?.classList.toggle('reinforcements-arrived', reinforcementsJustArrived);
  const formationMission = false;
  const slalomMission = false;
  const gravityMission = journeyAttempt?.missionId === journeyDallas11.id;
  const finaleMission = journeyAttempt?.missionId === journeyDallas12.id;
  const firstContactMission = journeyAttempt?.missionId === journeyDallas13.id;
  skyChallengeElement.classList.toggle('journey-battle-card', journeyAttempt?.missionId === journeyDallas19.id || journeyAttempt?.missionId === journeyDallas23.id || journeyAttempt?.missionId === journeyDallas12.id || survivalMission || journeyAttempt?.missionId === journeyDallas18.id || journeyAttempt?.missionId === journeyDallas11.id || journeyAttempt?.missionId === journeyDallas17.id || journeyAttempt?.missionId === journeyDallas10.id || journeyAttempt?.missionId === journeyDallas09.id || journeyAttempt?.missionId === journeyDallas16.id || journeyAttempt?.missionId === journeyDallasTwinHunters01.id || journeyAttempt?.missionId === journeyDallas13.id || journeyAttempt?.missionId === journeyDallas14.id || journeyAttempt?.missionId === journeyDallas07.id || journeyAttempt?.missionId === journeyDallas08.id);
  const surpriseMission = journeyAttempt?.missionId === journeyDallas14.id;
  const crossfireMission = journeyCrossfireMission(journeyAttempt?.missionId);
  const ironMission = journeyAttempt?.missionId === journeyDallas17.id;
  const showdownMission = journeyAttempt?.missionId === journeyDallas18.id;
  const breakoutMission = ((journeyAttempt?.missionId===journeyDallas19.id||journeyAttempt?.missionId===journeyDallas25.id||journeyAttempt?.missionId===journeyDallas21.id||journeyAttempt?.missionId===journeyDallas22.id||journeyAttempt?.missionId===journeyDallas23.id)||journeyAttempt?.missionId===journeyDallas20.id);
  const apexMission = journeyAttempt?.missionId === journeyDallas20.id;
  const huntMission = journeyAttempt?.missionId === journeyDallas21.id;
  const monsterShowdownMission = journeyAttempt?.missionId === journeyDallas22.id;
  const pursuitMission = journeyAttempt?.missionId === journeyDallas23.id;
  const legendaryMission = journeyAttempt?.missionId === journeyDallas24.id;
  skyChallengeElement.classList.toggle('journey-championship', false);
  skyChallengeElement.classList.toggle('journey-rookie-rush', dfwMission || lakeMission || ascentMission || downtownMission || precisionMission || championshipMission);
  skyChallengeElement.classList.toggle('journey-slalom', slalomMission || gravityMission);
  // Rings and Surprise Attack set their final row visibility below. Applying
  // defaults first would reveal hidden rows and hide them again on every tick.
  if (!ringMissionCard && !surpriseMission) {
    if (journeyHudProgress) {
      journeyHudProgress.hidden = breakoutMission || (elevatorMission && journeyAttempt?.missionId !== journeyDallas08.id &&
        journeyAttempt?.missionId !== journeyDallas09.id && journeyAttempt?.missionId !== journeyDallas10.id);
    }
    const showDetails = elevatorMission || formationMission || slalomMission || gravityMission || firstContactMission ||
      crossfireMission || ironMission || showdownMission || breakoutMission || apexMission || huntMission ||
      monsterShowdownMission || pursuitMission || legendaryMission;
    if (journeyHudTarget) journeyHudTarget.hidden = !showDetails;
    if (journeyHudTimer) journeyHudTimer.hidden = !showDetails;
    if (journeyHudHint) journeyHudHint.hidden = true;
  }
  if (!journeyAttempt) {
    if (journeyHudHeading) journeyHudHeading.textContent = 'MISSION · CONNECTING';
    if (journeyHudHeaderTimer) journeyHudHeaderTimer.hidden = true;
    if (journeyHudObjective) journeyHudObjective.textContent = 'CONNECTING TO MISSION';
    if (journeyHudProgress) journeyHudProgress.textContent = '';
    const segments = skyChallengeElement.querySelector<HTMLElement>('.journey-hud-segments');
    if (segments) segments.hidden = true;
    if (journeyHudEnemy) journeyHudEnemy.hidden = true;
    return;
  }
  const bonusRound = journeyCategorySlot(journeyAttempt.missionId)?.kind === 'bonus';
  if (journeyHudBonusBadge) journeyHudBonusBadge.hidden = !bonusRound;
  if (journeyHudBonusTitle) journeyHudBonusTitle.hidden = !bonusRound;
  if (bonusRound && journeyHudBonusTitle) journeyHudBonusTitle.textContent = missionJourneyDetails.find(mission => mission.id === journeyAttempt?.missionId)?.title ?? 'COLLECT COINS';
  if (journeyHudHeading) journeyHudHeading.textContent = journeyMissionHeading(journeyAttempt.missionId);
  const missionDefinition = journeyMissionDefinitions.find(mission => mission.id === journeyAttempt?.missionId);
  const initialLimit = missionDefinition && 'timeLimitMs' in missionDefinition ? missionDefinition.timeLimitMs : null;
  const hasCountdown = initialLimit != null || huntMission;
  const countdown = !hasCountdown ? null : journeyAttempt.deadlineAt !== null
    ? Math.max(0, Math.ceil((journeyAttempt.deadlineAt - Date.now() - journeyServerTimeOffset) / 1_000))
    : initialLimit == null ? null : Math.ceil(initialLimit / 1_000);
  if (journeyHudHeaderTimer) {
    journeyHudHeaderTimer.hidden = countdown === null;
    if (countdown !== null) journeyHudHeaderTimer.textContent = `${Math.floor(countdown / 60)}:${String(countdown % 60).padStart(2, '0')}`;
  }
  if(journeyAttempt.missionId===journeyDallasCoinHunt01.id){
    if(journeyHudObjective) setMissionInstructions(journeyHudObjective, `• ${missionJourneyDetails.find(mission=>mission.id===journeyDallasCoinHunt01.id)!.description}`);
    if(journeyHudProgress){journeyHudProgress.hidden=false;journeyHudProgress.textContent=`CREDITS COLLECTED ${journeyAttempt.coinHunt?.collected ?? 0}`;}
    if(journeyHudTarget){journeyHudTarget.hidden=coinObjectiveIndex<0;journeyHudTarget.textContent=coinObjectiveIndex<0?'':`COIN TRAIL · ${formatObjectiveDistance(airplane.position.distanceTo(coinObjectivePosition)*WORLD_METERS_PER_UNIT)}`;}
    if(journeyHudTimer)journeyHudTimer.hidden=true;
    if (journeyHudHint) {
      journeyHudHint.hidden = !runStarted || !contextualHints.isEnabled() || (journeyAttempt.coinHunt?.collected ?? 0) > 0;
      journeyHudHint.textContent = 'Keep the coins centered.';
    }
    if(journeyHudSegmentRow)journeyHudSegmentRow.hidden=true;
    if(journeyHudEnemy)journeyHudEnemy.hidden=true;
    monsterBossHud.classList.add('hidden');escortHealthHud.classList.add('hidden');return;
  }
  if(journeySharpshooterMission(journeyAttempt.missionId)){
    if (journeyHudObjective) setMissionInstructions(journeyHudObjective, `• ${missionJourneyDetails.find(mission => mission.id === journeyAttempt?.missionId)!.description}`);
    const targetTotal = journeyAttempt.sharpshooter ? journeyAttempt.sharpshooter.destroyed + journeyAttempt.sharpshooter.targets.length : journeySharpshooterMission(journeyAttempt.missionId)!.targetCount;
    if(journeyHudProgress){journeyHudProgress.hidden=false;journeyHudProgress.textContent=`TARGETS ${journeyAttempt.sharpshooter?.destroyed ?? 0}/${targetTotal}${journeyAttempt.status==='COMPLETED'?' — MISSION COMPLETE!':''}`;}
    if(journeyHudTarget){journeyHudTarget.hidden=false;journeyHudTarget.textContent=sharpshooterSelectedStage!==undefined?`TARGET ${sharpshooterSelectedStage+1} · ${formatObjectiveDistance(airplane.position.distanceTo(sharpshooterPosition) * WORLD_METERS_PER_UNIT)}`:'';}
    if (journeyHudHint) {
      const elapsed = initialLimit != null && countdown != null ? initialLimit / 1000 - countdown : 0;
      const fire = journeyAttempt.missionId === journeyDallasSharpshooter01.id && elapsed < 4 &&
        !journeyAttempt.sharpshooter?.destroyed;
      journeyHudHint.hidden = !runStarted || !contextualHints.isEnabled() || elapsed >= 12;
      journeyHudHint.textContent = fire ? 'Fire' : 'Fast to travel. Cruise to aim.';
    }
    if(journeyHudTimer)journeyHudTimer.hidden=true;
    const segments=skyChallengeElement.querySelector<HTMLElement>('.journey-hud-segments');if(segments)segments.hidden=true;
    if(journeyHudEnemy)journeyHudEnemy.hidden=true;
    monsterBossHud.classList.add('hidden');escortHealthHud.classList.add('hidden');return;
  }
  if (journeyAttempt.missionId === journeyDallasAirportHop01.id) {
    const stage = journeyAttempt.airportHopStage ?? 0;
    const airport = airportHopDestination();
    if (journeyHudObjective && !journeyHudObjective.querySelector('.airport-hop-instructions')) {
      const list = document.createElement('span');
      list.className = 'airport-hop-instructions';
      list.setAttribute('role', 'list');
      for (const instruction of missionJourneyDetails.find(mission => mission.id === journeyDallasAirportHop01.id)!.description.split('\n')) {
        const item = document.createElement('span');
        item.setAttribute('role', 'listitem'); item.textContent = instruction; list.append(item);
      }
      journeyHudObjective.replaceChildren(list);
    }
    if (journeyHudProgress) { journeyHudProgress.hidden = false; journeyHudProgress.textContent = `LANDINGS ${stage >= 4 ? 2 : stage >= 2 ? 1 : 0}/2`; }
    if (journeyHudTarget) {
      journeyHudTarget.hidden = false;
      const takingOff = stage === 0 || stage === 2;
      journeyHudTarget.dataset.airportAction = stage >= 4 ? 'complete' : takingOff ? 'takeoff' : 'land';
      const airportName = airport?.name.toUpperCase() ?? '';
      journeyHudTarget.textContent = stage >= 4 ? 'MISSION COMPLETE!'
        : `${takingOff ? 'TAKE OFF FROM' : 'LAND AT'} ${airportName}`;
    }
    if (journeyHudTimer) journeyHudTimer.hidden = true;
    const segments = skyChallengeElement.querySelector<HTMLElement>('.journey-hud-segments');
    if (segments) segments.hidden = true;
    if (journeyHudEnemy) journeyHudEnemy.hidden = true;
    monsterBossHud.classList.add('hidden'); escortHealthHud.classList.add('hidden');
    return;
  }
  if (territoryCaptureMission) {
    if (journeyHudObjective) setMissionInstructions(journeyHudObjective, territoryCaptureMission.objective.split('\n').map(line => `• ${line}`).join('\n'));
    for(const item of [journeyHudProgress,journeyHudTarget,journeyHudSegmentRow,journeyHudTimer,journeyHudHint,journeyHudEnemy])if(item)item.hidden=true;
    if(journeyHudProgress)journeyHudProgress.textContent='';
    updateTerritoryPanel();
    monsterBossHud.classList.add('hidden');escortHealthHud.classList.add('hidden');updateCaptureHud();return;
  }
  const segments = skyChallengeElement.querySelector<HTMLElement>('.journey-hud-segments');
  if (segments) segments.hidden = Boolean(crossfireMission) || elevatorMission || formationMission || firstContactMission || surpriseMission || ironMission || showdownMission || breakoutMission || huntMission || pursuitMission || legendaryMission;
  if (journeyHudEnemy) journeyHudEnemy.hidden = !formationMission && !(legendaryMission && journeyAttempt.legendaryPhase === 'ACE');
  const activeMissionId = journeyAttempt.missionId;
  const escortMission = escortHudMissions.find(item => item.id === activeMissionId);
  const healthPointEnemies = showdownMission ? journeyDallas18.enemies : ironMission ? journeyDallas17.enemies : crossfireMission ? crossfireMission.enemies : undefined;
  const singleHealthMission = firstContactMission ? journeyDallas13 : surpriseMission ? journeyDallas14 : undefined;
  const showsHealthPoints = Boolean(singleHealthMission || healthPointEnemies);
  const activeEscortPhase = showsHealthPoints || escortMission && (journeyAttempt.fighterEscortsAlive??0)>0;
  const activeHud = journeyAttempt.status === 'APPROACH' || journeyAttempt.status === 'RACING';
  monsterBossHud.classList.toggle('hidden', !(breakoutMission || elevatorMission) || !activeHud);
  escortHealthHud.classList.toggle('hidden', !activeEscortPhase || !activeHud);
  escortHealthHud.classList.toggle('shows-health-points', showsHealthPoints);
  if (activeEscortPhase) {
    for (const remote of remotePlayers.values()) recordEscortHudHealth(remote);
    for (const [index, { row, name, value }] of escortHealthRows.entries()) {
      const type = singleHealthMission ? singleHealthMission.enemyAircraft : healthPointEnemies ? healthPointEnemies[index]?.aircraft : escortHudAircraft[index] ?? escortMission!.escortAircraft[index];
      row.hidden = index >= (singleHealthMission ? 1 : healthPointEnemies ? healthPointEnemies.length : escortMission!.escortCount);
      if (row.hidden || !type) continue;
      const callsign = aircraftDefinitions[type].callsign;
      const duplicate = healthPointEnemies ? healthPointEnemies.some((enemy, slot) => enemy.aircraft === type && slot !== index)
        : !showsHealthPoints && escortMission!.escortAircraft.some((aircraft, slot) =>
          (escortHudAircraft[slot] ?? aircraft) === type && slot !== index);
      const label = duplicate ? `${callsign} ${index + 1}` : callsign;
      if (name.textContent !== label) name.textContent = label;
      const healthPointMaximum = survivalMission ? journeyDallasMostWantedSurvival01.enemies[index]!.health : singleHealthMission ? singleHealthMission.enemyHealth : showdownMission ? journeyDallas18.enemies[index]!.health : ironMission ? journeyDallas17.enemies[index]!.health : crossfireMission ? crossfireMission.enemyHealth : null;
      const currentHealth = singleHealthMission ? journeyAttempt.targetHealth : (journeyAttempt.crossfireKills ?? 0) & (1 << index) ? 0
        : journeyAttempt.enemyHealths?.[index] ?? healthPointMaximum;
      const hp = healthPointMaximum === null ? null : Math.max(0, Math.min(healthPointMaximum, currentHealth ?? healthPointMaximum));
      const percent = hp === null ? escortHudHealth[index] : hp / healthPointMaximum! * 100;
      const escortHp = escortMission?.id === journeyDallas08.id || escortMission?.id === journeyDallas09.id || escortMission?.id === journeyDallas10.id || escortMission?.id === journeyDallas12.id ? escortHudHitPoints[index] : null;
      const healthLabel = escortMission?.id === journeyDallas08.id || escortMission?.id === journeyDallas09.id || escortMission?.id === journeyDallas10.id || escortMission?.id === journeyDallas12.id ? escortHp == null ? '—' : `${Math.round(escortHp)} HP`
        : hp === null ? percent === null ? '—' : `${Math.round(percent)}%`
        : (journeyAttempt.missionId === journeyDallas13.id || journeyAttempt.missionId === journeyDallas14.id || journeyAttempt.missionId === journeyDallasTwinHunters01.id || journeyAttempt.missionId === journeyDallas16.id || journeyAttempt.missionId === journeyDallas17.id || journeyAttempt.missionId === journeyDallas18.id) ? `${Math.round(hp)} HP` : `${Math.round(hp)} / ${healthPointMaximum} HP`;
      if (value.textContent !== healthLabel) value.textContent = healthLabel;
      row.style.setProperty('--escort-health', `${percent ?? 0}%`);
    }
  }
  if (legendaryMission) {
    const phase = journeyAttempt.legendaryPhase;
    const ace = phase === 'ACE' && journeyAttempt.targetId ? remotePlayers.get(journeyAttempt.targetId) : undefined;
    const distance = phase === 'ACE' && ace ? airplane.position.distanceTo(ace.plane.position) * WORLD_METERS_PER_UNIT
      : missionObjective ? airplane.position.distanceTo(missionObjective.position) * WORLD_METERS_PER_UNIT : null;
    const aimed = Boolean(ace && selectedCombatTarget?.remote === ace && selectedCombatTarget.locked && distance !== null && distance <= COMBAT_RANGE);
    if (journeyHudObjective) journeyHudObjective.textContent = phase === 'GATES'
      ? onGround ? 'Pass 3 gates, defeat ace, land perfectly' : `Fly through gate ${journeyAttempt.gateIndex + 1}`
      : phase === 'ACE' ? aimed ? 'Fire at the ace' : ace ? 'Get behind the ace' : 'Defeat the ace'
      : distance !== null && distance < 900 ? 'Land perfectly' : `Fly to ${dallasAirportNames.dfw} and land perfectly`;
    if (journeyHudProgress) journeyHudProgress.textContent = phase === 'GATES' ? `GATES ${journeyAttempt.gateIndex}/3 · PHASE 1/3`
      : phase === 'ACE' ? `ACE ${journeyAttempt.targetHealth}/300 HP · PHASE 2/3`
      : 'LANDING · PHASE 3/3';
    if (journeyHudTarget) journeyHudTarget.textContent = `${phase === 'GATES' ? `GATE ${journeyAttempt.gateIndex + 1}` : phase === 'ACE' ? 'LEGENDARY ACE' : `${dallasAirportNames.dfw} RUNWAY`} · ${distance === null ? 'LOCATING' : formatObjectiveDistance(distance)}`;
    if (journeyHudTimer) journeyHudTimer.textContent = `HEALTH ${Math.round(health / maxHealth * 100)}%`;
    if (journeyHudEnemy) journeyHudEnemy.style.setProperty('--enemy-health', `${journeyAttempt.targetHealth / 3}%`);
    return;
  }
  if(elevatorMission){
    if(journeyHudObjective) setMissionInstructions(journeyHudObjective, missionJourneyDetails.find(mission=>mission.id===journeyAttempt?.missionId)!.description.split('\n').map(line=>`• ${line}`).join('\n'));
    if (journeyHudProgress) { journeyHudProgress.hidden = true; journeyHudProgress.textContent = ''; }
    if (journeyHudTarget) { journeyHudTarget.hidden = true; journeyHudTarget.textContent = ''; }
    if (journeyHudTimer) journeyHudTimer.hidden = true;
    const turretSide = transportView?.updateFortressTarget(airplane.position, airplane.rotation.y, airplane.quaternion, serverAimTargetId) ?? 'left';
    const fortressExposed=turretSide==='core';
    if (journeyHudHint && fortressExposed && journeyAttempt.status==='RACING' && !onGround &&
        contextualHints.isEnabled() && transportView?.engineApproachBlocked(airplane.position)) {
      journeyHudHint.hidden = false;
      journeyHudHint.textContent = 'Get behind the Giant to hit the engine.';
    }
    const turretHealth = turretSide === 'right' ? journeyAttempt.fortressRightHealth : journeyAttempt.fortressLeftHealth;
    const percent=Math.max(0,Math.min(100,journeyAttempt.missionId===journeyDallas11.id || journeyAttempt.missionId===journeyDallas12.id
      ? fortressExposed ? (journeyAttempt.monsterHealth??journeyDallas11.coreHealth)/(journeyAttempt.missionId===journeyDallas12.id ? journeyDallas12.coreHealth : journeyDallas11.coreHealth)*100
        : (turretHealth??journeyDallas11.turretHealth)/journeyDallas11.turretHealth*100
      : (journeyAttempt.targetHealth??journeyDallas07.bossHealth)/journeyDallas07.bossHealth*100));
    monsterBossHud.querySelector('strong')!.textContent=journeyAttempt.missionId===journeyDallas11.id || journeyAttempt.missionId===journeyDallas12.id ? fortressExposed?'ENGINE':`${turretSide.toUpperCase()} WING`
      : journeyTransportLabel(journeyAttempt.missionId);
    monsterBossHud.style.setProperty('--monster-health',`${percent}%`);
    const componentMaximum = fortressExposed
      ? journeyAttempt.missionId===journeyDallas12.id ? journeyDallas12.coreHealth : journeyDallas11.coreHealth
      : journeyDallas11.turretHealth;
    monsterBossHud.querySelector('span')!.textContent=journeyAttempt.missionId===journeyDallas11.id || journeyAttempt.missionId===journeyDallas12.id
      ? `${Math.round(percent * componentMaximum / 100)} HP`
      : `${Math.round(Math.max(0,Math.min(journeyDallas07.bossHealth,journeyAttempt.targetHealth??journeyDallas07.bossHealth)))} HP`;
    return;
  }
  if (breakoutMission) {
    const boss=journeyAttempt.missionId===journeyDallas23.id?journeyDallas23:journeyAttempt.missionId===journeyDallas22.id?journeyDallas22:journeyAttempt.missionId===journeyDallas21.id?journeyDallas21:journeyAttempt.missionId===journeyDallas25.id?journeyDallas25:journeyAttempt.missionId===journeyDallas20.id?journeyDallas20:journeyDallas19;
    monsterBossHud.querySelector('strong')!.textContent=(journeyAttempt.missionId===journeyDallas19.id||journeyAttempt.missionId===journeyDallas25.id||journeyAttempt.missionId===journeyDallas21.id||journeyAttempt.missionId===journeyDallas22.id||journeyAttempt.missionId===journeyDallas23.id)?'MONSTER':boss.name;
    if (journeyHudObjective && (journeyAttempt.missionId===journeyDallas23.id || journeyAttempt.missionId===journeyDallas19.id)) setMissionInstructions(journeyHudObjective,missionJourneyDetails.find(mission=>mission.id===journeyAttempt?.missionId)!.description.split('\n').map(line=>`• ${line}`).join('\n'));
    else if (journeyHudObjective) journeyHudObjective.textContent = journeyAttempt.missionId===journeyDallas25.id ? m19MissionObjective : (journeyAttempt.missionId===journeyDallas20.id||journeyAttempt.missionId===journeyDallas21.id||journeyAttempt.missionId===journeyDallas22.id||journeyAttempt.missionId===journeyDallas23.id||journeyAttempt.missionId===journeyDallas19.id)?'DEFEAT THE MONSTER':journeyAttempt.status==='APPROACH'?`TAKE OFF FROM ${dallasAirportNames.dfw}`:'DESTROY THE MONSTER';
    if (journeyHudProgress) journeyHudProgress.textContent = '';
    if (journeyHudTarget) journeyHudTarget.hidden = true;
    const health=Math.max(0,Math.min(boss.bossHealth,journeyAttempt.monsterHealth??journeyAttempt.targetHealth??boss.bossHealth));
    if(journeyHudTimer){journeyHudTimer.hidden=false;journeyHudTimer.textContent=`MONSTER: ${Math.ceil(health)} / ${boss.bossHealth} HP`;}
    const percent = Math.max(0, Math.min(100, health / boss.bossHealth * 100));
    monsterBossHud.style.setProperty('--monster-health', `${percent}%`);
    monsterBossHud.querySelector('span')!.textContent = journeyAttempt.missionId===journeyDallas23.id || journeyAttempt.missionId===journeyDallas19.id ? `${Math.ceil(health)} HP` : `${Math.round(percent)}%`;
    if(journeyAttempt.missionId===journeyDallas23.id || journeyAttempt.missionId===journeyDallas19.id){
      monsterBossHud.querySelector('strong')!.textContent='Dr. BOSS';
      if(journeyHudTimer)journeyHudTimer.hidden=true;
    }
    return;
  }
  if (firstContactMission) {
    const hp = Math.max(0, Math.min(journeyDallas13.enemyHealth, journeyAttempt.targetHealth));
    if (journeyHudObjective) setMissionInstructions(journeyHudObjective, missionJourneyDetails.find(mission => mission.id === journeyDallas13.id)!.description.split('\n').map(line => `• ${line}`).join('\n'));
    for (const row of [journeyHudProgress, journeyHudTarget]) {
      if (row) { row.hidden = true; row.textContent = ''; }
    }
    if (journeyHudTimer) journeyHudTimer.hidden = true;
    if (journeyHudEnemy) journeyHudEnemy.style.setProperty('--enemy-health', `${hp / journeyDallas13.enemyHealth * 100}%`);
    return;
  }
  if(survivalMission){
    const status=journeyAttempt.survival;
    if(journeyHudObjective) setMissionInstructions(journeyHudObjective,`• ${missionJourneyDetails.find(mission=>mission.id===journeyDallasMostWantedSurvival01.id)!.description}`);
    if(journeyHudProgress){journeyHudProgress.hidden=false;journeyHudProgress.textContent=`HUNTERS ACTIVE ${status?.active??2}/2`;}
    if(journeyHudTarget){journeyHudTarget.hidden=false;journeyHudTarget.textContent='MOST WANTED';}
    if(journeyHudTimer){journeyHudTimer.hidden=status?.outsideRemainingMs==null;journeyHudTimer.textContent=`RETURN TO COMBAT AREA · ${Math.ceil((status?.outsideRemainingMs??0)/1000)} SEC`;}
    if(journeyHudHint){journeyHudHint.hidden=!status?.incoming;journeyHudHint.textContent='HUNTER INCOMING!';}
    if(journeyHudEnemy)journeyHudEnemy.hidden=true;
    skyChallengeElement.classList.toggle('journey-timer-urgent',countdown!==null&&countdown<=20);
    return;
  }
  if (surpriseMission) {
    if (journeyHudObjective) setMissionInstructions(journeyHudObjective,
      missionJourneyDetails.find(mission => mission.id === journeyDallas14.id)!.description.split('\n').map(line => `• ${line}`).join('\n'));
    if (journeyHudHint) {
      const warning = runStarted && journeyAttempt.status === 'RACING' && journeyAttempt.ambushWarningAt !== undefined &&
        Date.now() + journeyServerTimeOffset < journeyAttempt.ambushWarningAt + journeyDallas14.warningMs;
      journeyHudHint.hidden = !warning;
      if (warning) journeyHudHint.textContent = journeyAttempt.ambushRearWarning ? 'Enemy behind you!' : 'Enemy approaching!';
    }
    for (const row of [journeyHudProgress, journeyHudTarget, journeyHudTimer]) {
      if (row) { row.hidden = true; row.textContent = ''; }
    }
    return;
  }
  if (formationMission) {
    const leader = journeyAttempt.targetId ? remotePlayers.get(journeyAttempt.targetId) : undefined;
    const distance = leader?.lifeState === 'alive' ? airplane.position.distanceTo(leader.plane.position) * WORLD_METERS_PER_UNIT : null;
    const status = journeyAttempt.followStatus;
    const instruction = onGround ? 'TAKE OFF — FOLLOW THE GOLD ARROW'
      : !leader ? 'FOLLOW THE ARROW TO THE LEADER'
        : status === 'VALID' ? 'GOOD POSITION — KEEP FOLLOWING!'
          : status === 'GET_BEHIND' ? journeyAttempt.holdMs > 0 ? 'GET BACK BEHIND THE LEADER' : 'GET BEHIND THE LEADER'
            : status === 'TOO_CLOSE' ? 'SLOW DOWN — GIVE SPACE'
              : status === 'TOO_FAR' ? `GET WITHIN ${journeyDallas08.maxDistance} M`
                : status === 'ALTITUDE' ? "MATCH THE LEADER'S ALTITUDE"
                  : status === 'ALIGN' ? "MATCH THE LEADER'S DIRECTION" : 'FOLLOW THE AI LEADER';
    if (journeyHudObjective) journeyHudObjective.textContent = instruction;
    if (journeyHudProgress) journeyHudProgress.textContent = `FOLLOW TIME: ${Math.min(15, Math.floor(journeyAttempt.holdMs / 1_000))}/15 SEC${status === 'VALID' ? '' : journeyAttempt.holdMs > 0 ? ' · PAUSED' : ''}`;
    if (journeyHudTarget) journeyHudTarget.textContent = `TARGET: AI LEADER${distance === null ? '' : ` · ${formatObjectiveDistance(distance)}`}`;
    if (journeyHudTimer) journeyHudTimer.textContent = 'NO TIME LIMIT';
    if (journeyHudEnemy) journeyHudEnemy.style.setProperty('--enemy-health', `${journeyAttempt.holdMs / journeyDallas08.followMs * 100}%`);
    return;
  }
  const gateIndex = journeyAttempt?.gateIndex ?? 0;
  const racing = journeyAttempt?.status === 'RACING';
  const timeLeft = journeyAttempt?.deadlineAt
    ? Math.max(0, Math.ceil((journeyAttempt.deadlineAt - Date.now() - journeyServerTimeOffset) / 1000)) : null;
  const target = journeyGates?.target();
  const distance = target ? Math.round(Math.hypot(airplane.position.x - target.x, airplane.position.y - target.y, airplane.position.z - target.z)) : 0;
  if(crossfireMission || ironMission || showdownMission){
    const definition = showdownMission ? journeyDallas18 : ironMission ? journeyDallas17 : crossfireMission!;
    const ids=[journeyAttempt.targetId,journeyAttempt.secondaryTargetId,...(ironMission||showdownMission?[journeyAttempt.rearGuardThirdId]:[]),...(showdownMission?[journeyAttempt.rearGuardFourthId]:[])];
    const selected=selectedCombatTarget?.remote;
    const enemy=selected&&ids.includes(selected.playerId)&&selected.lifeState==='alive' ? selected : ids.map(id=>id?remotePlayers.get(id):undefined).find(remote=>remote?.lifeState==='alive');
    const index=enemy?ids.indexOf(enemy.playerId):-1;
    const maximumHealth=showdownMission?journeyDallas18.enemies[Math.max(0,index)]!.health:definition.enemyHealth;
    const hp=index<0?0:journeyAttempt.enemyHealths?.[index]??enemy?.health??maximumHealth;
    const killed=(journeyAttempt.crossfireKills??0),remaining=ids.length-ids.reduce((count,_id,index)=>count+Number(Boolean(killed&(1<<index))),0);
    if(journeyHudObjective){
      const description=missionJourneyDetails.find(mission=>mission.id===definition.id)!.description;
      setMissionInstructions(journeyHudObjective,(definition.id===journeyDallasTwinHunters01.id || definition.id===journeyDallas16.id || definition.id===journeyDallas17.id || definition.id===journeyDallas18.id)?description.split('\n').map(line=>`• ${line}`).join('\n'):description);
    }
    const compactTwinHunters = definition.id === journeyDallasTwinHunters01.id;
    if(journeyHudProgress){
      journeyHudProgress.hidden=compactTwinHunters;
      journeyHudProgress.textContent=compactTwinHunters?'':`ENEMIES LEFT: ${remaining}/${ids.length}`;
    }
    if(journeyHudTarget){
      journeyHudTarget.hidden=compactTwinHunters;
      journeyHudTarget.textContent=compactTwinHunters?'':enemy ? crossfireMission || ironMission || showdownMission ? aircraftDefinitions[enemy.aircraftType].callsign : `${aircraftDefinitions[enemy.aircraftType].callsign}: ${Math.max(0,hp)} / ${maximumHealth} HP` : 'LOCATING ENEMIES';
    }
    if(journeyHudTimer)journeyHudTimer.textContent=enemy?`DISTANCE: ${formatObjectiveDistance(airplane.position.distanceTo(enemy.plane.position)*WORLD_METERS_PER_UNIT)}`:'';
    if(journeyHudEnemy)journeyHudEnemy.style.setProperty('--enemy-health',`${Math.max(0,hp)/maximumHealth*100}%`);
    if (definition.id === journeyDallas16.id || definition.id === journeyDallas17.id || definition.id === journeyDallas18.id) {
      for (const item of [journeyHudProgress, journeyHudTarget, journeyHudTimer, journeyHudHint, journeyHudEnemy]) if (item) item.hidden = true;
    }
    if(enemy&&missionObjective?.id!==`${journeyAttempt.attemptId}:${enemy.playerId}`)syncAceObjective();
    return;
  }
  if (dfwMission || lakeMission || ascentMission || downtownMission || precisionMission || championshipMission) {
    const mission = championshipMission ? journeyDallas06 : precisionMission ? journeyDallas05 : downtownMission ? journeyDallas04 : ascentMission ? journeyDallas03 : lakeMission ? journeyDallas02 : journeyDallas01;
    const gateCount = mission.gates.length;
    const distanceMeters = target ? distance * WORLD_METERS_PER_UNIT : 0;
    if (journeyHudObjective) setMissionInstructions(journeyHudObjective, ringMissionCard ? `• ${missionJourneyDetails.find(mission => mission.id === journeyAttempt?.missionId)!.description}` : ascentMission ? `• ${missionJourneyDetails.find(mission => mission.id === journeyAttempt?.missionId)!.description}` : downtownMission ? journeyDallas04.objective : precisionMission ? journeyDallas05.objective : journeyDallas06.objective);
    if (journeyHudProgress) {
      journeyHudProgress.hidden = false;
      if (ringMissionCard) {
        const progress = `RINGS: ${Math.min(gateIndex, gateCount)} / ${gateCount}`;
        if (journeyHudProgress.textContent !== progress) {
          const label = document.createElement('span'); label.textContent = 'RINGS: ';
          const count = document.createElement('strong'); count.textContent = `${Math.min(gateIndex, gateCount)} / ${gateCount}`;
          journeyHudProgress.replaceChildren(label, count);
        }
      } else journeyHudProgress.textContent = lakeMission || ascentMission ? '' : `GATE ${Math.min(gateIndex + 1, gateCount)} / ${gateCount}`;
    }
    if (journeyHudTarget) {
      journeyHudTarget.hidden = !precisionMission;
      if (lakeMission || ascentMission || championshipMission) journeyHudTarget.textContent = '';
      else if (!downtownMission) journeyHudTarget.textContent = `${dfwMission ? 'RING' : 'GATE'} ${gateIndex + 1} · ${formatObjectiveDistance(distanceMeters)}`;
    }
    if (journeyHudTimer) journeyHudTimer.hidden = true;
    skyChallengeElement.classList.toggle('journey-timer-urgent', timeLeft !== null && timeLeft <= 10);
    if (journeyHudHint) {
      const behind = target && (target.x - airplane.position.x) * Math.sin(heading) +
        (target.z - airplane.position.z) * Math.cos(heading) > 0;
      journeyHudHint.hidden = !contextualHints.isEnabled() || !runStarted || (!behind && !missionObjectiveGuidance?.hintVisible);
      journeyHudHint.textContent = journeyHudHint.hidden ? '' : behind
        ? `Turn back to ring ${gateIndex + 1}.` : `Follow the arrow to ring ${gateIndex + 1}`;
    }
    journeyHudSegments.forEach((segment, index) => {
      segment.classList.toggle('is-cleared', index < gateIndex);
      if (ringMissionCard) {
        segment.classList.toggle('is-current', index === gateIndex && gateIndex < gateCount);
        const mark = index < gateIndex ? '✓' : '';
        if (segment.textContent !== mark) segment.textContent = mark;
      }
    });
    if (ringMissionCard && journeyHudSegmentRow) {
      journeyHudSegmentRow.setAttribute('role', 'img');
      const label = `${Math.min(gateIndex, gateCount)} of ${gateCount} rings cleared`;
      if (journeyHudSegmentRow.getAttribute('aria-label') !== label) journeyHudSegmentRow.setAttribute('aria-label', label);
    }
    return;
  }
  if (journeyHudObjective) journeyHudObjective.textContent = racing ? 'PASS THROUGH THE NEXT GLOWING GATE' : 'TAKE OFF AND REACH GATE 1';
  if (journeyHudProgress) journeyHudProgress.textContent = `GATES ${gateIndex}/4 · NEXT ${gateIndex < 4 ? `GATE ${gateIndex + 1} · ${distance.toLocaleString()}m` : 'FINISH'}`;
  journeyHudSegments.forEach((segment, index) => segment.classList.toggle('is-cleared', index < gateIndex));
}

function formatJourneyResultTime(milliseconds: number, tenths = false): string {
  const totalTenths = Math.floor(Math.max(0, milliseconds) / 100);
  const seconds = Math.floor(totalTenths / 10);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}${tenths ? `.${totalTenths % 10}` : ''}`;
}

function journeyResultMetric(label: string, value: string): HTMLElement {
  const metric = document.createElement('div');
  const caption = document.createElement('span');
  const amount = document.createElement('strong');
  caption.textContent = label;
  amount.textContent = value;
  metric.append(caption, amount);
  return metric;
}

let dallasFinaleAttemptId:string|null=null;
let dallasFinaleFinishedAttemptId:string|null=null;
function presentMonsterResult(result:JourneyAttemptState):void {
  if(journeyAttempt?.attemptId!==result.attemptId||journeyAttempt.status!==result.status)return;
  if(result.missionId!==journeyDallas19.id||result.status!=='COMPLETED'||dallasFinaleFinishedAttemptId===result.attemptId){showJourneyResult(result);return;}
  if(dallasFinaleAttemptId===result.attemptId)return;
  dallasFinaleAttemptId=result.attemptId;
  clearHeldActions();mobileInput.reset();boostActive=false;runStarted=false;
  cinematicDirector.clearPresentation();journeyResultElement.classList.add('hidden');
  try{
    const downtown=new THREE.Vector3(M19_DOWNTOWN.x,getTerrainHeight(M19_DOWNTOWN.x,M19_DOWNTOWN.z),M19_DOWNTOWN.z);
    const still=new THREE.Vector3();
    dallasFinale=new DallasFinale(renderer,scene,downtown,(finaleCamera,delta)=>{
      if(cityWorld.updateWorldStreaming)cityWorld.updateWorldStreaming(downtown,still);
      else updateOsmCityChunks(downtown);
      cityWorld.updateWorldVisuals?.(delta,downtown);
      skyDome.position.copy(finaleCamera.position);
    },flightGameRoot,type=>createAirplane(type),disposeAirplaneMaterials,()=>{
      dallasFinale=undefined;dallasFinaleAttemptId=null;dallasFinaleFinishedAttemptId=result.attemptId;
      if(journeyAttempt?.attemptId===result.attemptId&&journeyAttempt.status==='COMPLETED')showJourneyResult(result);
    });
    audioManager.playCue('25', { eventKey: result.attemptId, scope: 'result' }, 'victory');
  }catch(error){
    dallasFinale?.dispose();dallasFinale=undefined;dallasFinaleAttemptId=null;dallasFinaleFinishedAttemptId=result.attemptId;
    console.warn('Dallas victory presentation unavailable', import.meta.env.DEV ? error : undefined);showJourneyResult(result);
  }
}
function clearDallasFinale():void{
  dallasFinale?.dispose();dallasFinale=undefined;dallasFinaleAttemptId=null;
}
window.addEventListener('pagehide',clearDallasFinale);

function showJourneyResult(attempt: JourneyAttemptState): void {
  if(dallasFinaleAttemptId===attempt.attemptId)return;
  if(attempt.missionId===journeyDallas19.id&&attempt.status==='COMPLETED'&&dallasFinaleFinishedAttemptId!==attempt.attemptId){
    if(!monsterView?.timeoutCinematicActive)presentMonsterResult(attempt);
    return;
  }
  if (attempt.status !== 'COMPLETED' && attempt.status !== 'FAILED' && attempt.status !== 'ABANDONED') return;
  if (attempt.status === 'FAILED' && attempt.attemptId === crashSequence?.attemptId) return;
  if (attempt.status === 'FAILED' && attempt.missionId === journeyDallas23.id && monsterView?.timeoutCinematicActive) return;
  if (attempt.status === 'COMPLETED' && aircraftVictoryQueue.length && !aircraftVictory?.pending) return;
  if (attempt.status === 'COMPLETED' && aircraftVictory?.attemptId === attempt.attemptId && !aircraftVictory.complete) {
    aircraftVictory.confirmSuccess();
    clearHeldActions(); mobileInput.reset(); boostActive = false; runStarted = false;
    cinematicDirector.clearPresentation();
    journeyResultElement.classList.add('hidden');
    flightGameRoot.classList.add('aircraft-victory-active');
    return;
  }
  if((attempt.missionId===journeyDallas07.id || attempt.missionId===journeyDallas08.id || attempt.missionId===journeyDallas09.id || attempt.missionId===journeyDallas10.id || attempt.missionId===journeyDallas11.id || attempt.missionId===journeyDallas12.id) && attempt.status==='COMPLETED' && transportView && !transportView.defeatComplete){
    const view=transportView;view.finish('defeat');
    if(pendingTransportResultId===attempt.attemptId)return;
    pendingTransportResultId=attempt.attemptId;clearHeldActions();boostActive=false;
    view.defeatFinished.then(()=>{
      if(pendingTransportResultId!==attempt.attemptId)return;
      pendingTransportResultId=null;
      if(transportView===view && journeyAttempt?.attemptId===attempt.attemptId && journeyAttempt.status==='COMPLETED')showJourneyResult(attempt);
    });
    return;
  }
  const success = attempt.status === 'COMPLETED';
  // Displayed M16 uses the shared victory flyby after the last combat cinematic.
  if (success && attempt.missionId === journeyDallas10.id) {
    if (missionClearAttemptId !== attempt.attemptId) {
      beginMissionClear(attempt);
      return;
    }
    if (missionClearStartedAt !== null) return;
  }
  missionCaptureBar.stopCelebration();
  flightGameRoot.classList.remove('territory-capture-celebrating');
  flightEndResultActive = false;
  trainingResultActive = false;
  journeyResultElement.classList.remove('is-training', 'is-flight-result');
  updateJourneyAdButton(attempt);
  const dfwMission = attempt.missionId === journeyDallas01.id;
  const lakeMission = attempt.missionId === journeyDallas02.id;
  const ascentMission = attempt.missionId === journeyDallas03.id;
  const downtownMission = attempt.missionId === journeyDallas04.id;
  const precisionMission = attempt.missionId === journeyDallas05.id;
  const championshipMission = attempt.missionId === journeyDallas06.id;
  const elevatorMission = attempt.missionId === journeyDallas07.id || attempt.missionId === journeyDallas08.id || attempt.missionId === journeyDallas09.id || attempt.missionId === journeyDallas10.id || attempt.missionId === journeyDallas11.id || attempt.missionId === journeyDallas12.id;
  const formationMission = attempt.missionId === journeyDallas08.id;
  const gunshipMission = attempt.missionId === journeyDallas10.id;
  const slalomMission = false;
  const gravityMission = attempt.missionId === journeyDallas11.id;
  const finaleMission = attempt.missionId === journeyDallas12.id;
  const firstContactMission = attempt.missionId === journeyDallas13.id;
  const surpriseMission = attempt.missionId === journeyDallas14.id;
  const crossfireMission = Boolean(journeyCrossfireMission(attempt.missionId));
  const ironMission = attempt.missionId === journeyDallas17.id;
  const showdownMission = attempt.missionId === journeyDallas18.id;
  const breakoutMission = ((attempt.missionId===journeyDallas19.id||attempt.missionId===journeyDallas25.id||attempt.missionId===journeyDallas21.id||attempt.missionId===journeyDallas22.id||attempt.missionId===journeyDallas23.id)||attempt.missionId===journeyDallas20.id);
  const finalBossMission = attempt.missionId === journeyDallas19.id;
  const apexMission = attempt.missionId === journeyDallas20.id;
  const huntMission = attempt.missionId === journeyDallas21.id;
  const monsterShowdownMission = attempt.missionId === journeyDallas22.id;
  const pursuitMission = attempt.missionId === journeyDallas23.id;
  const legendaryMission = attempt.missionId === journeyDallas24.id;
  clearHeldActions();
  boostActive = false;
  journeyGates?.setProgress(attempt.gateIndex, false);
  crashOverlay.classList.add('hidden');
  flightRecapElement.hidden = true;
  journeyResultElement.classList.remove('hidden');
  journeyResultElement.classList.add('is-terminal');
  journeyResultElement.classList.toggle('is-success', success);
  journeyResultElement.classList.toggle('is-failure', !success);
  journeyResultCard.classList.add('game-card-frame');
  journeyResultElement.querySelector<HTMLElement>('.journey-result-status-mark')!.textContent = success ? '✓' : '';
  const resultSlot = journeyCategorySlot(attempt.bonusSlotId ?? attempt.missionId);
  journeyResultElement.querySelector<HTMLElement>('[data-journey-result-heading]')!.textContent =
    resultSlot?.kind === 'bonus' ? 'BONUS' : resultSlot?.missionNumber != null ? `M${resultSlot.missionNumber}` : 'MISSION';
  journeyResultElement.querySelector<HTMLElement>('[data-journey-result-name]')!.textContent = resultSlot?.title.toUpperCase() ?? 'MISSION';
  journeyResultElement.querySelector<HTMLElement>('[data-journey-result-title]')!.textContent = success ? attempt.missionId===journeyDallasCoinHunt01.id ? 'BONUS ROUND COMPLETE' : 'MISSION CLEARED' : 'MISSION FAILED';
  const formatResultTime = (milliseconds: number): string => {
    const seconds = Math.max(0, Math.floor(milliseconds / 1000));
    return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  };
  const finishTime = formatResultTime(attempt.finishTimeMs ?? 0);
  const bestTime = formatResultTime(attempt.bestTimeMs ?? attempt.finishTimeMs ?? 0);
  journeyResultElement.querySelector<HTMLElement>('[data-journey-result-detail]')!.textContent = success
    ? attempt.missionId === journeyDallasMostWantedSurvival01.id ? 'MOST WANTED SURVIVED! · YOU ESCAPED THE HUNTERS!' : journeyCompetitiveCaptureMission(attempt.missionId) ? `ALL ${journeyCompetitiveCaptureMission(attempt.missionId)!.territoryIds.length} TERRITORIES ${journeyCompetitiveCaptureMission(attempt.missionId)!.holdDurationMs>0?'CAPTURED & HELD':'CAPTURED'}! · TERRITORIES ${journeyCompetitiveCaptureMission(attempt.missionId)!.territoryIds.length}/${journeyCompetitiveCaptureMission(attempt.missionId)!.territoryIds.length}` : attempt.missionId === journeyDallasCoinHunt01.id ? `${attempt.coinHunt?.collected??0} CREDITS COLLECTED · ${attempt.firstClearCredits} CREDITS AWARDED` : journeySharpshooterMission(attempt.missionId) ? `TARGETS ${attempt.sharpshooter?.destroyed ?? journeySharpshooterMission(attempt.missionId)!.targetCount}/${attempt.sharpshooter?.destroyed ?? journeySharpshooterMission(attempt.missionId)!.targetCount} — MISSION COMPLETE!` : attempt.missionId === journeyDallasAirportHop01.id ? `LANDINGS 2/2 · TIME: ${finishTime}` : attempt.missionId === journeyDallasCapture01.id ? 'TERRITORY CAPTURED!' : (dfwMission || lakeMission || ascentMission || downtownMission || precisionMission || championshipMission) ? `10/10 ${dfwMission ? 'RINGS' : 'GOLDEN GATES'} CLEARED · TIME: ${finishTime} · BEST: ${bestTime}`
      : legendaryMission ? `AIRPORT CHAOS — JOURNEY COMPLETE · 20/20 PLAYABLE MISSIONS · PRECISION FLIGHT — COMPLETE · LEGENDARY ACE — DEFEATED · PERFECT LANDING — ACHIEVED · SCORE: ${attempt.landingScore ?? 0}/1000 · LEGENDARY PILOT UNLOCKED`
      : pursuitMission ? `MONSTER DEFEATED · TIME: ${finishTime}`
      : monsterShowdownMission ? `MONSTER DEFEATED · TIME: ${finishTime}`
      : huntMission ? `MONSTER DEFEATED · TIME: ${finishTime}`
      : apexMission ? `MONSTER DEFEATED · TIME: ${finishTime}`
      : elevatorMission ? `${gravityMission || finaleMission ? 'Fortress core' : gunshipMission ? 'Gunship' : 'Transport'} destroyed. Time: ${finishTime}`
      : breakoutMission ? `Monster defeated. Downtown saved. Time: ${finishTime}`
      : showdownMission ? 'ALL FOUR ENEMIES DEFEATED'
      : ironMission ? 'ALL THREE ENEMIES DESTROYED'
      : attempt.missionId === journeyDallasTwinHunters01.id ? 'TWIN HUNTERS DEFEATED! · ENEMIES DEFEATED 2/2' : crossfireMission ? 'BOTH ENEMIES DESTROYED'
      : firstContactMission ? 'RED NIGHTOWL DESTROYED'
      : surpriseMission ? 'ATTACKING BLUEJAY DESTROYED'
      : formationMission ? `Transport destroyed. Time: ${finishTime}`
      : `${dfwMission ? '10/10 GOLDEN' : gravityMission || slalomMission ? '5/5' : '4/4'} GATES CLEARED · FINISH TIME: ${finishTime}`
    : attempt.failureReason === 'PAUSE_EXPIRED' ? 'Mission pause expired. Try again.'
      : elevatorMission && attempt.failureReason==='TIME_UP' ? `${gunshipMission ? 'Gunship' : 'Transport'} escaped`
      : elevatorMission && (attempt.failureReason==='CRASHED'||attempt.failureReason==='MONSTER_KILLED') ? 'Aircraft destroyed'
      : attempt.failureReason === 'LANDING_TOO_ROUGH' ? 'SMOOTH LANDING REQUIRED'
      : attempt.failureReason === 'WRONG_AIRPORT' ? `LAND AT ${dallasAirportNames.dfw} TO WIN`
      : attempt.failureReason==='TERRITORY_OVERRUN'?'TERRITORY OVERRUN': attempt.failureReason === 'DOUBLE_INTERRUPTED' ? 'ENCOUNTER INTERRUPTED'
      : attempt.failureReason === 'ACE_INTERRUPTED' ? 'ACE ENCOUNTER INTERRUPTED'
      : attempt.failureReason === 'GIANT PLANE & FOUR ESCORTS_INTERRUPTED' ? 'ENCOUNTER INTERRUPTED'
      : attempt.failureReason === 'DEFENSE_INTERRUPTED' ? 'DEFENSE INTERRUPTED'
      : attempt.failureReason === 'TIME_UP' ? attempt.missionId===journeyDallasTerritoryDefense01.id?'TIME UP': (huntMission||monsterShowdownMission||pursuitMission||finalBossMission) ? 'TIME EXPIRED' : breakoutMission ? 'The monster destroyed Downtown' : "TIME'S UP" : attempt.failureReason === 'MONSTER_KILLED' ? 'Your aircraft was destroyed' : attempt.failureReason === 'LEFT_COMBAT_AREA' ? 'LEFT COMBAT AREA' : attempt.failureReason === 'CRASHED' && (attempt.missionId===journeyDallasMostWantedSurvival01.id||journeyCompetitiveCaptureMission(attempt.missionId)) ? 'AIRCRAFT DESTROYED' : attempt.failureReason === 'CRASHED' ? breakoutMission ? 'Your aircraft crashed' : firstContactMission || surpriseMission || showdownMission || breakoutMission ? 'AIRCRAFT DESTROYED' : 'AIRCRAFT CRASHED'
      : 'FLIGHT INTERRUPTED';
  const resultDetail = journeyResultElement.querySelector<HTMLElement>('[data-journey-result-detail]')!;
  const failureReasonLabel = resultDetail.textContent?.trim() || 'FLIGHT INTERRUPTED';
  const resultMission = journeyMissionDefinitions.find(mission => mission.id === attempt.missionId);
  const gateCount = resultMission && 'gates' in resultMission ? resultMission.gates.length : 0;
  resultDetail.classList.toggle('has-metrics', gateCount > 0);
  resultDetail.hidden = !success && gateCount === 0;
  if(journeyCompetitiveCaptureMission(attempt.missionId)){
    resultDetail.hidden=false;resultDetail.classList.add('has-metrics');
    resultDetail.replaceChildren(journeyResultMetric('TERRITORIES',`${attempt.captureStage??0}/${journeyCompetitiveCaptureMission(attempt.missionId)!.territoryIds.length}`),journeyResultMetric('TIME',finishTime),journeyResultMetric('BEST',bestTime));
  }
  if (gateCount > 0) {
    const elapsedMs = attempt.finishTimeMs ?? (attempt.startedAt !== null && attempt.finishedAt !== null
      ? Math.max(0, attempt.finishedAt - attempt.startedAt) : null);
    const thirdMetric = attempt.bestTimeMs !== undefined
      ? journeyResultMetric('BEST', formatJourneyResultTime(attempt.bestTimeMs))
      : success && attempt.landingScore !== null && attempt.landingScore !== undefined
        ? journeyResultMetric('SCORE', `${attempt.landingScore}/1000`)
        : journeyResultMetric(success ? 'STATUS' : 'BEST', success ? 'CLEARED' : '—');
    resultDetail.replaceChildren(
      journeyResultMetric(dfwMission ? 'RINGS' : 'GATES', `${attempt.gateIndex} / ${gateCount}`),
      journeyResultMetric('TIME', elapsedMs === null ? '—' : formatJourneyResultTime(elapsedMs, true)),
      thirdMetric,
    );
  }
  journeyResultElement.querySelector<HTMLElement>('[data-journey-reward-copy]')!.textContent = success
    ? attempt.firstClearCredits > 0 ? `+${attempt.firstClearCredits.toLocaleString()} CREDITS` : 'NO ADDITIONAL CREDITS'
    : attempt.failureReason === 'LEFT_COMBAT_AREA' ? 'LEFT COMBAT AREA' : attempt.failureReason === 'CRASHED' && (attempt.missionId===journeyDallasMostWantedSurvival01.id||journeyCompetitiveCaptureMission(attempt.missionId)) ? 'AIRCRAFT DESTROYED' : attempt.failureReason === 'CRASHED' ? 'AIRCRAFT CRASHED' : failureReasonLabel;
  journeyResultElement.querySelector<HTMLElement>('[data-journey-loss-copy]')!.hidden = success;
  journeyResultElement.querySelector<HTMLButtonElement>('[data-journey-primary]')!.textContent = success ? 'CONTINUE' : 'RETRY MISSION';
  const journeyExit = journeyResultElement.querySelector<HTMLButtonElement>('[data-journey-exit]')!;
  journeyExit.textContent = 'EXIT TO JOURNEY';
  journeyExit.hidden = success;
  if (success && attempt.missionId === journeyDallas19.id)
    audioManager.playCue('25', { eventKey: attempt.attemptId, scope: 'result' }, 'victory');
  else if (attempt.status !== 'ABANDONED') audioManager.playResult(success, attempt.attemptId);
  if (success && !flightExitPending) missionReward.present(attempt.attemptId, credits => {
    const source = journeyResultElement.querySelector<HTMLElement>('[data-journey-result-title]')!;
    missionCollection.animateCreditsEarned(source.getBoundingClientRect(), 0, credits);
    audioManager.playCue('24B', { eventKey: 'journey:' + attempt.attemptId, scope: 'ui' }, 'reward');
  });
  if (success && legendaryMission) legendaryPilotUnlocked = true;
}

let pendingJourneyAd: { attemptId: string; failureKey: string; adAttemptId: string } | undefined;
let journeyAdBusy = false;
function journeyAdRecoveryPending(attempt: JourneyAttemptState): boolean {
  return attempt.status === 'RACING' && pendingJourneyAd?.attemptId === attempt.attemptId;
}
function updateJourneyAdButton(attempt: JourneyAttemptState): void {
  const button = journeyResultElement.querySelector<HTMLButtonElement>('[data-journey-ad]')!;
  const notice = journeyResultElement.querySelector<HTMLElement>('[data-journey-ad-notice]')!;
  journeyResultElement.classList.remove('has-continuation');
  button.disabled = journeyAdBusy || !rewardedAdProvider || !attempt.canContinueAfterAd;
  if (attempt.canContinueAfterAd && rewardedAdProvider && !journeyAdBusy && (!appStoreRelease || clientAccount.state === 'account')) {
    button.disabled = true;
    void rewardedAdProvider.eligible().then(async eligible => {
      if (!eligible || journeyAttempt?.attemptId !== attempt.attemptId || journeyAdBusy) return;
      const response = await apiFetch(apiUrl('/api/rewarded-ads/status'));
      const result = await response.json() as { rewardedAds?: { supported: boolean; continuationEnabled?: boolean } };
      if (journeyAttempt?.attemptId !== attempt.attemptId || journeyAttempt.finishedAt !== attempt.finishedAt || journeyAdBusy) return;
      button.disabled = !response.ok || result.rewardedAds?.supported !== true || result.rewardedAds.continuationEnabled !== true;
      journeyResultElement.classList.toggle('has-continuation', !button.disabled);
    }).catch(() => { /* Keep unavailable continuation hidden. */ });
  }
  notice.textContent = '';
}
journeyResultElement.querySelector<HTMLButtonElement>('[data-journey-ad]')!.addEventListener('click', () => void continueJourneyWithAd());
async function continueJourneyWithAd(): Promise<void> {
  const failed = journeyAttempt;
  if (!failed || !(failed.status === 'FAILED' && failed.canContinueAfterAd || journeyAdRecoveryPending(failed)) || !rewardedAdProvider || journeyAdBusy) return;
  journeyAdBusy = true;
  const failureKey = journeyAdRecoveryPending(failed) ? pendingJourneyAd!.failureKey : `${failed.attemptId}:${failed.finishedAt}`;
  const notice = journeyResultElement.querySelector<HTMLElement>('[data-journey-ad-notice]')!;
  const buttons = [...journeyResultElement.querySelectorAll<HTMLButtonElement>('button')];
  buttons.forEach(button => { button.disabled = true; });
  try {
    const pilot = flightPilotGuard();
    const post = async (path: string, payload: object): Promise<Response> => {
      if (!pilot.current()) throw new Error('Pilot changed. Reconnect to your mission.');
      return apiFetch(apiUrl(`/api/rewarded-ads/${path}`), {
        method: 'POST', headers: pilot.headers, body: JSON.stringify(payload),
      });
    };
    if (pendingJourneyAd?.failureKey !== failureKey) {
      if (!await rewardedAdProvider.eligible()) throw new Error('Video unavailable.');
      notice.textContent = 'Loading video…';
      const response = await post('journey-attempt', { attemptId: failed.attemptId });
      const result = await response.json() as { attempt?: RewardedAdAttempt; error?: string };
      if (!response.ok || !result.attempt || result.attempt.rewardCredits !== 0 || !pilot.current()) throw new Error(result.error ?? 'Video unavailable. Please try again later.');
      const ad = result.attempt;
      const statusResponse = await apiFetch(apiUrl(`/api/rewarded-ads/attempt-status?attemptId=${encodeURIComponent(ad.attemptId)}`));
      if (!statusResponse.ok) throw new Error('Unable to check video. Try again.');
      const status = await statusResponse.json() as {attemptStatus:string};
      if (!pilot.current() || journeyAttempt?.attemptId !== failed.attemptId ||
          journeyAttempt.finishedAt !== failed.finishedAt) throw new Error('Video request cancelled.');
      if (['REWARDED','PENDING_VERIFICATION','AD_STARTED'].includes(status.attemptStatus)) {
        pendingJourneyAd={attemptId:failed.attemptId,failureKey,adAttemptId:ad.attemptId};
      } else if (status.attemptStatus !== 'CREATED') {
        throw new Error('Video unavailable. Please try again later.');
      } else try {
        await rewardedAdProvider.load(ad);
        const started = await post('event', { attemptId: ad.attemptId, event: 'started' });
        if (!started.ok || !pilot.current() || journeyAttempt?.attemptId !== failed.attemptId ||
            journeyAttempt.finishedAt !== failed.finishedAt || !journeyAttempt.canContinueAfterAd ||
            ad.expiresAt <= Date.now()) throw new Error('Video unavailable. Please try again later.');
        const shown = await rewardedAdProvider.show();
        await post('event', { attemptId: ad.attemptId, event: shown.state }).catch(() => undefined);
        if (shown.state !== 'qualified') throw new Error('Video was not completed. Your checkpoint is saved.');
        pendingJourneyAd = { attemptId:failed.attemptId, failureKey, adAttemptId: ad.attemptId };
      } catch (error) {
        await post('event', { attemptId: ad.attemptId, event: 'failed' }).catch(() => undefined);
        throw error;
      }
    }
    notice.textContent = 'Verifying video…';
    for (let count = 0; count < 20; count++) {
      if (!pilot.current() || journeyAttempt?.attemptId !== failed.attemptId) return;
      const verification = await apiFetch(apiUrl(`/api/rewarded-ads/attempt-status?attemptId=${encodeURIComponent(pendingJourneyAd!.adAttemptId)}`));
      if (!verification.ok) throw new Error('Unable to check video verification. Please try again.');
      const verified = await verification.json() as { attemptStatus: string };
      if (['FAILED', 'EXPIRED', 'CLOSED_WITHOUT_REWARD'].includes(verified.attemptStatus)) {
        pendingJourneyAd = undefined;
        throw new Error('Video could not be verified. Please try again.');
      }
      if (verified.attemptStatus !== 'REWARDED') {
        await new Promise(resolve => window.setTimeout(resolve, 1500));
        continue;
      }
      const payload = { attemptId: failed.attemptId, adAttemptId: pendingJourneyAd!.adAttemptId };
      let response: Response;
      try { response = await post('journey-continue', payload); }
      catch {
        // Redemption is idempotent: recover its live pose if the first response was lost.
        notice.textContent = 'Reconnecting to your mission…';
        if (journeyAttempt?.attemptId !== failed.attemptId) return;
        response = await post('journey-continue', payload);
      }
      if (response.ok) {
        const result = await response.json() as { health: number; maxHealth: number; resumeFlight: { position: NetworkVector; rotation: NetworkVector; velocity: NetworkVector; onGround?: boolean; boostCharge?: number } };
        if (!pilot.current() || journeyAttempt?.attemptId !== failed.attemptId) return;
        const flight = result.resumeFlight;
        if (typeof flight.boostCharge === 'number') boostMeter = THREE.MathUtils.clamp(flight.boostCharge, 0, 100);
        resetCrashPresentation(); cinematicDirector.resetFlight();
        crashed = false; runStarted = true; onGround = flight.onGround === true || journeyAttempt.missionId === journeyDallasAirportHop01.id; localLifeState = 'alive'; airplane.visible = true;
        airplane.position.set(flight.position.x, flight.position.y, flight.position.z);
        heading = flight.rotation.y; pitch = flight.rotation.x; roll = flight.rotation.z;
        airplane.rotation.set(pitch, heading, roll, 'YXZ');
        velocity.set(flight.velocity.x, flight.velocity.y, flight.velocity.z);
        currentSpeed = Math.hypot(flight.velocity.x, flight.velocity.z); verticalSpeed = flight.velocity.y;
        if (onGround) { throttle = 0; mobileInput.setThrottleState(0); takeoffRollMeters = 0; }
        applyLocalHull(result.health, result.maxHealth); updateHealthDisplay(); setFlightState(onGround ? 'TAXI' : 'FLYING');
        setJourneyPaused(false); journeyResultElement.classList.add('hidden'); updateCamera(1); sendLocalState();
        pendingJourneyAd = undefined;
        return;
      }
      if (response.status !== 409) throw new Error('Unable to verify video. Please try again.');
      await new Promise(resolve => window.setTimeout(resolve, 1500));
    }
    throw new Error('Verification is pending. Press Watch Ad again to check without replaying the video.');
  } catch (error) {
    notice.textContent = error instanceof Error ? error.message : 'Video unavailable. Please try again.';
  } finally {
    await rewardedAdProvider.discard().catch(() => undefined);
    journeyAdBusy = false;
    buttons.forEach(button => { button.disabled = false; });
    journeyResultElement.querySelector<HTMLButtonElement>('[data-journey-ad]')!.disabled = !journeyAttempt || !(journeyAttempt.canContinueAfterAd || journeyAdRecoveryPending(journeyAttempt));
  }
}

function showTrainingResult(): void {
  flightEndResultActive = false;
  trainingResultActive = true;
  visibleRecap = undefined;
  flightRecapElement.hidden = true;
  journeyResultElement.classList.remove('hidden', 'is-failure', 'is-flight-result');
  journeyResultElement.classList.add('is-terminal', 'is-success', 'is-training');
  journeyResultCard.classList.add('game-card-frame');
  journeyResultElement.querySelector<HTMLElement>('[data-journey-result-title]')!.textContent = 'TUTORIAL FINISHED';
  journeyResultElement.querySelector<HTMLElement>('[data-journey-result-name]')!.textContent = `${cityDisplayNames.milwaukee.toUpperCase()} TRAINING`;
  const detail = journeyResultElement.querySelector<HTMLElement>('[data-journey-result-detail]')!;
  detail.classList.remove('has-metrics');
  detail.textContent = '11 / 11 FLIGHT LESSONS COMPLETE';
  detail.hidden = false;
  journeyResultElement.querySelector<HTMLElement>('[data-journey-reward-copy]')!.textContent = `${cityDisplayNames.dallas.toUpperCase()} IS NEXT`;
  journeyResultElement.querySelector<HTMLElement>('[data-journey-loss-copy]')!.hidden = true;
  journeyResultElement.querySelector<HTMLButtonElement>('[data-journey-primary]')!.textContent = 'CONTINUE';
  journeyResultElement.querySelector<HTMLButtonElement>('[data-journey-exit]')!.hidden = true;
  journeyResultElement.querySelector<HTMLButtonElement>('[data-journey-primary]')!.focus();
}

function showFlightEndResult(title: string): void {
  if (airAssaultMode) return;
  clearHeldActions();
  flightEndResultActive = true;
  trainingResultActive = false;
  visibleRecap = undefined;
  flightRecapElement.hidden = true;
  crashOverlay.classList.add('hidden');
  journeyResultElement.classList.remove('hidden', 'is-success', 'is-training');
  journeyResultElement.classList.add('is-terminal', 'is-failure', 'is-flight-result');
  journeyResultCard.classList.add('game-card-frame');
  journeyResultElement.querySelector<HTMLElement>('.journey-result-status-mark')!.textContent = '';
  journeyResultElement.querySelector<HTMLElement>('[data-journey-result-heading]')!.textContent = 'FLIGHT SUMMARY';
  journeyResultElement.querySelector<HTMLElement>('[data-journey-result-title]')!.textContent = 'FLIGHT ENDED';
  journeyResultElement.querySelector<HTMLElement>('[data-journey-result-name]')!.textContent = title;
  const detail = journeyResultElement.querySelector<HTMLElement>('[data-journey-result-detail]')!;
  detail.classList.remove('has-metrics');
  detail.textContent = [`SESSION SCORE ${score.toLocaleString()}`, ...flightRecapLines(undefined, flightEndedAt)].join('\n');
  detail.hidden = false;
  journeyResultElement.querySelector<HTMLElement>('[data-journey-reward-copy]')!.textContent = title.startsWith('CRASH') ? 'AIRCRAFT CRASHED' : title === 'DESTROYED' ? 'AIRCRAFT DESTROYED' : title;
  journeyResultElement.querySelector<HTMLElement>('[data-journey-loss-copy]')!.hidden = false;
  journeyResultElement.querySelector<HTMLButtonElement>('[data-journey-primary]')!.textContent = 'FLY AGAIN';
  const exit = journeyResultElement.querySelector<HTMLButtonElement>('[data-journey-exit]')!;
  exit.textContent = 'EXIT TO HUB';
  exit.hidden = false;
}

const missionClearDirection = new THREE.Vector3();
const missionClearLevel = new THREE.Quaternion();
const missionClearVelocity = new THREE.Vector3();
const missionClearCruiseVelocity = new THREE.Vector3();
const missionClearMissionIds = new Set<string>([journeyDallasTerritoryDomination01.id,journeyDallasMostWantedSurvival01.id,journeyDallasCaptureThree01.id,journeyDallasTerritoryHold01.id,journeyDallasTerritoryDefense01.id,journeyDallasCoinHunt01.id,journeyDallasSharpshooter01.id, journeyDallasSharpshooter02.id, journeyDallasSharpshooter03.id, journeyDallasSharpshooter04.id, journeyDallasSharpshooter05.id, journeyDallasAirportHop01.id, journeyDallasCapture01.id, journeyDallas01.id, journeyDallas02.id, journeyDallas03.id,
  journeyDallas04.id, journeyDallas05.id, journeyDallas06.id]);
const MISSION_CLEAR_DURATION_MS = 4_200;
const MISSION_CLEAR_REVEAL_MS = 700;
function beginMissionClear(attempt: JourneyAttemptState): void {
  if (missionClearAttemptId === attempt.attemptId) return;
  missionClearAttemptId = attempt.attemptId;
  missionClearStartedAt = performance.now();
  missionClearCapturePreludeMs = attempt.missionId === journeyDallasCapture01.id || competitiveCaptureHandoff?.active ? territoryCaptureCelebrationMs : 0;
  missionClearDirection.set(0, 0, -1).applyQuaternion(airplane.quaternion);
  missionClearDirection.y = 0;
  if (missionClearDirection.lengthSq() < 0.0001) missionClearDirection.set(velocity.x, 0, velocity.z);
  if (missionClearDirection.lengthSq() < 0.0001) missionClearDirection.set(0, 0, -1);
  missionClearDirection.normalize();
  missionClearLevel.setFromAxisAngle(cameraWorldUp, Math.atan2(-missionClearDirection.x, -missionClearDirection.z));
  missionClearVelocity.copy(velocity);
  if (attempt.missionId !== journeyDallasAirportHop01.id && missionClearVelocity.lengthSq() < 1) missionClearVelocity.copy(missionClearDirection).multiplyScalar(Math.max(80, currentSpeed));
  missionClearCruiseVelocity.copy(missionClearDirection).multiplyScalar(
    THREE.MathUtils.clamp(Math.hypot(missionClearVelocity.x, missionClearVelocity.z) * 0.45, 90, 220));
  missionClearCruiseVelocity.y = 5;
  clearHeldActions();
  mobileInput.reset();
  boostActive = false;
  runStarted = false;
  if (attempt.missionId !== journeyDallasAirportHop01.id) {
    resetCameraPointers();
    cameraOrbitRecenterAt = performance.now() + 400;
  }
  cinematicDirector.clearPresentation();
  journeyResultElement.classList.add('hidden');
  const missionName = journeyCategorySlot(attempt.bonusSlotId ?? attempt.missionId)?.title ?? 'MISSION';
  missionClearElement.setAttribute('aria-label', `Mission cleared: ${missionName}`);
  missionClearElement.querySelector<HTMLElement>('.mission-clear-name')!.textContent = missionName;
  missionClearElement.classList.remove('is-exiting');
  missionClearElement.classList.add('hidden');
  flightGameRoot.classList.add('mission-clear-active');
  if (missionClearCapturePreludeMs) flightGameRoot.classList.add('territory-capture-celebrating');
  if (attempt.missionId === journeyDallasCapture01.id) {
    updateCaptureHud();
  }
}

function updateAircraftVictory(delta: number): void {
  if (transportView?.defeatActive) return;
  const ending = aircraftVictory;
  if (!ending?.pending) {
    const next = aircraftVictoryQueue.shift();
    if (next) playAircraftVictory(next.ending, next.original, next.transport);
    return;
  }
  const frame = ending.update(delta);
  if (aircraftVictoryReplay) {
    aircraftVictoryReplay.root.visible = ending.replaying;
    aircraftVictoryReplay.tracer.position.copy(ending.bulletPosition);
    aircraftVictoryReplay.pilot.position.copy(ending.pilotMuzzlePosition).sub(aircraftVictoryReplay.muzzle);
    aircraftVictoryReplay.enemy?.position.copy(ending.enemyPosition);
  }
  if (frame.blast) {
    clearAircraftVictoryReplay();
    if (aircraftVictoryTransport) {
      aircraftVictoryTransport.finishFinishingShot();
      aircraftVictoryTransport = undefined;
      aircraftVictory = null;
      flightGameRoot.classList.remove('aircraft-victory-active');
      if (journeyAttempt?.attemptId === ending.attemptId && journeyAttempt.status === 'COMPLETED') showJourneyResult(journeyAttempt);
      return;
    }
    createDestructionEffect(ending.impactPosition, ending.mission.enemyAircraft, 3);
    audioManager.playEnemyDestroyed();
  }
  transportCrashFlash.style.opacity = String(frame.flash);
  if (frame.complete) {
    transportCrashFlash.style.opacity = '0';
    clearAircraftVictoryReplay();
    const queued = aircraftVictoryQueue.shift();
    if (queued) {
      playAircraftVictory(queued.ending, queued.original, queued.transport);
      return;
    }
    // The result packet can arrive before the final opponent's destruction.
    if (journeyAttempt?.status === 'COMPLETED') {
      const next = aircraftVictoryCandidates.find(candidate => candidate.pending);
      if (next) {
        aircraftVictory = next;
        return;
      }
    }
    flightGameRoot.classList.remove('aircraft-victory-active');
    if (journeyAttempt?.attemptId === ending.attemptId && journeyAttempt.status === 'COMPLETED') showJourneyResult(journeyAttempt);
  }
}

function updateMissionClear(delta: number): void {
  if (missionClearStartedAt === null) return;
  const capturePrelude = missionClearCapturePreludeMs;
  const elapsed = performance.now() - missionClearStartedAt - capturePrelude;
  if (capturePrelude && elapsed >= 0 && flightGameRoot.classList.contains('territory-capture-celebrating')) {
    flightGameRoot.classList.remove('territory-capture-celebrating');
    missionCaptureBar.stopCelebration();
  }
  if (elapsed >= MISSION_CLEAR_DURATION_MS) {
    missionClearStartedAt = null;
    missionClearElement.classList.add('hidden');
    missionClearElement.classList.remove('is-exiting');
    flightGameRoot.classList.remove('mission-clear-active');
    if (journeyAttempt?.attemptId === missionClearAttemptId && journeyAttempt.status === 'COMPLETED') showJourneyResult(journeyAttempt);
    return;
  }
  if (elapsed >= MISSION_CLEAR_REVEAL_MS && missionClearElement.classList.contains('hidden')) {
    missionClearElement.classList.remove('hidden');
    if (missionClearAttemptId) audioManager.playResult(true, missionClearAttemptId);
  }
  missionClearElement.classList.toggle('is-exiting', elapsed >= MISSION_CLEAR_DURATION_MS - 400);
  if (journeyAttempt?.missionId === journeyDallasAirportHop01.id) {
    // Airport Hop finishes on the runway: retain touchdown pose and camera,
    // and ease the existing ground velocity to rest instead of flying away.
    const decay = Math.exp(-delta * 2);
    missionClearVelocity.y = 0;
    airplane.position.addScaledVector(missionClearVelocity, (1 - decay) / 2);
    missionClearVelocity.multiplyScalar(decay);
    velocity.copy(missionClearVelocity);
    currentSpeed = Math.hypot(velocity.x, velocity.z);
    verticalSpeed = 0;
    return;
  }
  missionClearVelocity.lerp(missionClearCruiseVelocity, 1 - Math.exp(-delta * 0.7));
  airplane.position.addScaledVector(missionClearVelocity, delta);
  airplane.position.y = Math.max(airplane.position.y, getTerrainHeight(airplane.position.x, airplane.position.z) + 35);
  airplane.quaternion.slerp(missionClearLevel, 1 - Math.exp(-delta * 0.7));
  velocity.copy(missionClearVelocity);
  currentSpeed = Math.hypot(velocity.x, velocity.z);
  verticalSpeed = velocity.y;
}

function eventObjectiveForLocal(event: NetworkCityEvent): NetworkVector | undefined {
  if (event.eventType === 'mostWanted') {
    const wantedPlayerId = event.wantedPlayerId;
    if (!wantedPlayerId) return undefined;
    if (wantedPlayerId === localPlayerId) {
      return localLifeState === 'alive'
        ? { x: airplane.position.x, y: airplane.position.y, z: airplane.position.z }
        : undefined;
    }
    const wanted = remotePlayers.get(wantedPlayerId);
    // A Most Wanted marker is never a surrogate aircraft. Only anchor it to
    // the actual, scene-attached fallback/GLB remote that the player can see.
    if (!wanted || !remoteIdentityVisible(wanted)) return undefined;
    return { x: wanted.plane.position.x, y: wanted.plane.position.y, z: wanted.plane.position.z };
  }
  if (event.eventType !== 'skyRush' && event.eventType !== 'goldenSkyRun') return event.objective;
  const gateIndex = Math.floor(event.rankings.find((entry) => entry.playerId === localPlayerId)?.progress ?? 0);
  return event.route[Math.min(gateIndex, event.route.length - 1)] ?? event.objective;
}

function updateDynamicEventHud(): void {
  const event = cityEvent;
  const objective = event ? eventObjectiveForLocal(event) : undefined;
  const visible = !missionFocus && event !== null && event.id !== skippedEventId && (event.lifecycle === 'available' || event.lifecycle === 'active') && objective !== undefined;
  dynamicEventElement.classList.toggle('hidden', !visible);
  if (!event || !objective || !visible) return;
  const remaining = Math.max(0, Math.ceil((event.expiresAt - Date.now()) / 1000));
  const objectiveDistance = Math.round(Math.hypot(airplane.position.x - objective.x, airplane.position.z - objective.z));
  dynamicEventNameElement.textContent = `${visualLanguage[event.eventType === 'mostWanted' ? 'wanted' : 'event'].icon} ${event.name}`;
  const progress = event.rankings.find((entry) => entry.playerId === localPlayerId)?.progress;
  const mode = (event.eventType === 'riskZone' || event.eventType === 'cityEmergency') && event.riskMode ? ` · ${event.riskMode.replace(/([A-Z])/g, ' $1').toUpperCase()}` : '';
  const boss = event.eventType === 'aceIntercept' && event.bossHealth !== undefined ? ` · ACE ${event.bossHealth}/${event.bossMaxHealth}` : '';
  dynamicEventObjectiveElement.textContent = `${event.lifecycle === 'available' ? 'NEXT' : 'ACTIVE'}${mode}${boss} · ${objectiveDistance}M · ${remaining}s${progress ? ` · ${progress.toFixed(1)}s` : ''}`;
  const sponsor = eventSponsorFor(event.eventType);
  dynamicEventSponsorElement.textContent = sponsor ? `PRESENTED BY ${sponsorCreative(sponsor.campaignId).headline.toUpperCase()}` : '';
  const joined = joinedEventId === event.id;
  dynamicEventJoinElement.disabled = joined || !localPlayerId;
  dynamicEventJoinElement.textContent = joined ? 'JOINED' : 'JOIN';
  dynamicEventSkipElement.hidden = joined;
}

function updateEventVisual(): void {
  if (missionFocus?.showUnrelatedChallengeMarkers === false) {
    for (const gate of chaosGates) gate.visible = false;
    missionEventMarker.visible = false;
    eventCrate.visible = false;
    return;
  }
  const event = cityEvent;
  const pulse = 1 + Math.sin(performance.now() * 0.006) * 0.075;
  for (const gate of chaosGates) gate.visible = false;
  const activeMission = serverProfile.missions[cityId]?.active;
  const activeMissionDefinition = activeMission && missionForCity(cityId, activeMission.missionId);
  missionLocationMarker.visible = false;
  const locationTarget = activeMissionDefinition && activeMission ? missionLocationTarget(activeMissionDefinition, activeMission) : undefined;
  if (locationTarget) {
    missionLocationMarker.visible = true;
    missionLocationMarker.position.set(locationTarget.x, groundPlaneY(locationTarget.x, locationTarget.z) + 5, locationTarget.z);
    missionLocationRing.scale.setScalar(pulse);
    paintMissionEventMarker(missionLocationLabel, `NEXT: ${locationTarget.label}`);
  }
  const missionEventActive = Boolean(event?.lifecycle === 'active' && activeMissionDefinition?.type === 'event' &&
    activeMissionDefinition.requirements.eventType === event.eventType);
  missionEventMarker.visible = false;
  if (event && missionEventActive && (event.eventType === 'aceIntercept' || event.eventType === 'vipEscort')) {
    missionEventMarker.visible = true;
    missionEventMarker.position.set(event.objective.x, event.objective.y + 42, event.objective.z);
    paintMissionEventMarker(missionEventMarker, event.eventType === 'aceIntercept' ? 'ACE TARGET' : 'VIP', event.bossHealth, event.bossMaxHealth);
  }
  if (event?.lifecycle === 'active' && (event.eventType === 'skyRush' || event.eventType === 'goldenSkyRun')) {
    const localGateIndex = Math.floor(event.rankings.find((entry) => entry.playerId === localPlayerId)?.progress ?? 0);
    for (let index = 0; index < event.route.length && index < chaosGates.length; index += 1) {
      const point = event.route[index];
      const gate = chaosGates[index];
      gate.visible = true;
      gate.position.set(point.x, point.y, point.z);
      const material = gate.material as THREE.MeshBasicMaterial;
      const missionGoldenRun = missionEventActive && event.eventType === 'goldenSkyRun';
      material.opacity = missionGoldenRun ? index < localGateIndex ? 0.18 : index === localGateIndex ? 0.98 : 0.38 : 0.88;
      material.color.setHex(missionGoldenRun && index === localGateIndex ? 0xffdf70 : 0xffaa42);
      gate.scale.setScalar((missionGoldenRun ? index < localGateIndex ? 0.66 : index === localGateIndex ? 1.18 : 0.80 : index === localGateIndex ? 1.12 : 0.78) * pulse);
    }
  }
  if (event?.lifecycle === 'active' && missionEventActive && event.eventType === 'vipEscort') {
    const passed = Math.min(event.route.length, Math.floor(event.rankings.find((entry) => entry.playerId === localPlayerId)?.progress ?? 0));
    for (let index = 0; index < event.route.length && index < chaosGates.length; index += 1) {
      const point = event.route[index];
      const gate = chaosGates[index];
      gate.visible = true;
      gate.position.set(point.x, point.y, point.z);
      const material = gate.material as THREE.MeshBasicMaterial;
      material.color.setHex(index === passed ? 0xff65db : 0xa85aa1);
      material.opacity = index < passed ? 0.14 : index === passed ? 0.92 : 0.28;
      gate.scale.setScalar((index < passed ? 0.62 : index === passed ? 1.12 : 0.76) * pulse);
    }
  }
  if (!event || event.lifecycle !== 'active' || event.eventType !== 'supplyDrop') {
    eventCrate.visible = false;
    return;
  }
  const fallProgress = THREE.MathUtils.clamp((Date.now() - event.activeAt) / 8_000, 0, 1);
  eventCrate.visible = true;
  eventCrate.position.set(event.objective.x, event.objective.y + (1 - fallProgress) * 1_500 + Math.sin(performance.now() * 0.004) * 1.5, event.objective.z);
  eventCrate.rotation.y += 0.012;
  eventCrate.scale.setScalar(1 + Math.sin(performance.now() * 0.007) * 0.045);
}

function applyCityEvent(event: NetworkCityEvent | undefined): void {
  if(guidedTutorialActive){cityEvent=null;ambientTraffic?.syncEventRoutes([]);ambientTraffic?.setStormEvent(false);updateDynamicEventHud();return;}
  if (event?.id !== cityEvent?.id) skippedEventId = null;
  cityEvent = event ?? null;
  if (event && localPlayerId && event.rankings.some((entry) => entry.playerId === localPlayerId)) joinedEventId = event.id;
  if (!event || event.lifecycle === 'completed' || event.lifecycle === 'failed' || event.lifecycle === 'cooldown') {
    joinedEventId = null;
  }
  ambientTraffic?.syncEventRoutes(event?.lifecycle === 'active' ? event.eventAircraft : []);
  ambientTraffic?.setStormEvent(Boolean(
    event?.lifecycle === 'active' &&
    (event.eventType === 'riskZone' || event.eventType === 'cityEmergency' || event.eventType === 'stormLanding') &&
    event.riskMode === 'storm',
  ));
  updateDynamicEventHud();
  updateMissionHud();
  refreshPilotMenu();
  if (!missionFocus && event && (event.lifecycle === 'available' || event.lifecycle === 'active')) {
    contextualHints.trigger('liveEvent');
    if (event.eventType === 'mostWanted') contextualHints.trigger('mostWanted');
  }
}

dynamicEventJoinElement.addEventListener('click', () => {
  if (!cityEvent || !localPlayerId || !connectionReady()) return;
  socket.send(JSON.stringify({ type: 'eventJoin', eventId: cityEvent.id }));
  joinedEventId = cityEvent.id;
  updateDynamicEventHud();
});

dynamicEventSkipElement.addEventListener('click', () => {
  if (!cityEvent || joinedEventId === cityEvent.id) return;
  skippedEventId = cityEvent.id;
  if (syntheticAnalytics && connectionReady()) socket.send(JSON.stringify({ type: 'analyticsEvent', event: 'chaos_event_skipped', source: cityEvent.eventType }));
  updateDynamicEventHud();
});

function rebuildCityActivities():void {
if (cityWorld.skyChallenges?.length && !journeyMode && !skyDuelMode && !soloExploreMode) {
  skyChallenges = new SkyChallengeSystem(scene, cityWorld.skyChallenges, getTerrainHeight, {
    onScore: (points) => {
      if (!cityRules.progressionEnabled) return;
      score += points;
      queueRewardFeedback(0, points);
      recordBestScore(score);
      sendPlayerUpdate();
    },
    onCredits: () => { /* completion credits arrive through the server profile */ },
    onMessage: showProgressMessage,
    onStateChange: updateSkyChallengeHud,
    onStarted: (challengeId) => { if (connectionReady()) socket.send(JSON.stringify({ type: 'challengeStart', challengeId })); },
    onGate: (challengeId, gateIndex) => { if (connectionReady()) socket.send(JSON.stringify({ type: 'challengeGate', challengeId, gateIndex })); },
    onComplete: () => { /* server awards the authoritative completion reward */ },
  });
}

stuntCombo = new StuntComboSystem(cityWorld.stuntZones ?? [], {
  onScore: (points) => {
    if (!cityRules.progressionEnabled) return;
    score += points;
    queueRewardFeedback(0, points);
    recordBestScore(score);
    sendPlayerUpdate();
  },
  onCredits: () => { /* stunts award score and XP only */ },
  onMessage: showProgressMessage,
  onStunt: (type) => {
    if (!localPlayerId || !connectionReady()) return;
    socket.send(JSON.stringify({ type: 'chaosAction', action: type === 'nearMiss' ? 'nearMiss' : 'stunt' }));
  },
});

if (cityWorld.discoveries?.length) {
  discoverySystem = new DiscoverySystem(cityWorld.discoveries, discoveredLocationIds, {
    onDiscover: (definition) => {
      if (cityRules.progressionEnabled) {
        discoveredLocationsByCity[cityId] = [...discoveredLocationIds];
        savePlayerProgress();
        queueProfileProgress();
      }
      flightRecap.discoveries += 1;
      if (definition.type === 'secret' && syntheticAnalytics && connectionReady()) socket.send(JSON.stringify({ type: 'analyticsEvent', event: 'secret_discovered' }));
      updateProgressHud();
      if (!missionFocus) contextualHints.trigger('discovery');
    },
    onSetComplete: (setId, bonus) => {
      if (bonus <= 0) return;
      if (cityRules.progressionEnabled) {
        discoveredLocationsByCity[cityId] = [...discoveredLocationIds];
        savePlayerProgress();
        queueProfileProgress();
      }
    },
  });
}

}
rebuildCityActivities();

const contractTypes: ReadonlyArray<ContractType> = ['sightseeing', 'passenger', 'cargo', 'intercept'];
const contractAircraft: Record<ContractType, AircraftType> = {
  passenger: 'privateJet',
  cargo: 'cargo',
  sightseeing: 'trainer',
  intercept: 'fighter',
};
function airportById(id: AirportId): AirportDefinition {
  return airports.find((airport) => airport.id === id) ?? centralAirport;
}

function contractTitle(type: ContractType): string {
  return type.toUpperCase();
}

function ownsAircraft(type: AircraftType): boolean {
  return flightTestMode || (profileHydrated && serverProfile.unlockedAircraft.includes(type));
}

function aircraftAccessReason(type: AircraftType): string | undefined {
  if (ownsAircraft(type)) return undefined;
  const definition = aircraftDefinitions[type];
  if (definition.access === 'premium') return `${definition.name} + Inferno costs 2,400 Sky Tokens.`;
  return `Choose a ${definition.callsign} appearance in Aircraft Hangar to unlock this plane.`;
}

function generateContract(): void {
  if (activeContract) return;
  const id = contractSequence;
  const type = contractTypes[id % contractTypes.length];
  contractSequence += 1;
  const originIndex = Math.max(0, airports.findIndex((airport) => airport.id === lastSuccessfulAirportId));
  const destinationIndex = (originIndex + 1 + (Math.floor(id / contractTypes.length) % (airports.length - 1))) % airports.length;
  const regionStart = Math.floor(id / contractTypes.length) % regionBounds.length;
  const regionNames = Array.from(
    { length: 3 },
    (_, index) => regionBounds[(regionStart + index) % regionBounds.length].name,
  );
  availableContract = {
    id,
    type,
    aircraftType: contractAircraft[type],
    originAirportId: airports[originIndex].id,
    destinationAirportId: airports[destinationIndex].id,
    regionNames,
  };
  updateContractPanel();
}

function contractRegionLabel(name: RegionName): string {
  return regionBounds.find(region => region.name === name)?.label ?? name;
}

function contractDetail(contract: ContractDefinition): string {
  const origin = airportById(contract.originAirportId).name;
  const destination = airportById(contract.destinationAirportId).name;
  if (contract.type === 'sightseeing') {
    return `Visit ${contract.regionNames.map(contractRegionLabel).join(', ')}, then land at ${destination}.`;
  }
  if (contract.type === 'intercept') {
    return `Destroy one multiplayer aircraft, then land at ${destination}.`;
  }
  return `${origin} → ${destination}. Land safely to complete.`;
}

function updateContractPanel(): void {
  contractPanelElement.classList.toggle('hidden', availableContract === null || Boolean(missionFocus));
  if (!availableContract) return;
  const accessReason = aircraftAccessReason(availableContract.aircraftType);
  contractTypeElement.textContent = contractTitle(availableContract.type);
  contractDetailElement.textContent = contractDetail(availableContract);
  contractAircraftElement.textContent = accessReason
    ? `${aircraftDefinitions[availableContract.aircraftType].name} · LOCKED`
    : aircraftDefinitions[availableContract.aircraftType].name;
  contractRewardElement.hidden = true;
  contractAcceptElement.disabled = Boolean(accessReason);
  contractAcceptElement.textContent = accessReason ? 'Aircraft Locked' : 'Accept';
}

function updateActiveContractHud(): void {
  activeContractElement.classList.toggle('hidden', activeContract === null);
  if (!activeContract) return;
  const contract = activeContract.definition;
  const aircraftName = aircraftDefinitions[contract.aircraftType].name;
  const origin = airportById(contract.originAirportId).name;
  const destination = airportById(contract.destinationAirportId).name;
  const header = document.createElement('div');
  header.className = 'active-contract-header';
  header.textContent = `ACTIVE CONTRACT · ${contractTitle(contract.type)}`;
  const meta = document.createElement('div');
  meta.className = 'active-contract-meta';
  meta.textContent = aircraftName;
  const route = document.createElement('div');
  route.className = 'active-contract-route';

  const addTask = (complete: boolean, label: string): void => {
    const task = document.createElement('div');
    task.className = `active-contract-task${complete ? ' complete' : ''}`;
    task.textContent = `${complete ? '✓' : '○'} ${label}`;
    activeContractElement.append(task);
  };

  activeContractElement.replaceChildren(header, meta);
  if (contract.type === 'passenger' || contract.type === 'cargo') {
    route.textContent = `${origin} → ${destination}`;
    activeContractElement.append(route);
    addTask(activeContract.departed, `Depart ${origin}`);
    addTask(false, `Land safely at ${destination}`);
  } else if (contract.type === 'sightseeing') {
    route.textContent = `Final landing: ${destination}`;
    activeContractElement.append(route);
    for (const region of contract.regionNames) addTask(activeContract.visitedRegions.has(region), contractRegionLabel(region));
    addTask(false, `Land at ${destination}`);
  } else {
    route.textContent = `Final landing: ${destination}`;
    activeContractElement.append(route);
    addTask(activeContract.killCompleted, 'Destroy another aircraft');
    addTask(false, `Land safely at ${destination}`);
  }
}

function acceptAvailableContract(): void {
  if (!availableContract) return;
  const accessReason = aircraftAccessReason(availableContract.aircraftType);
  if (accessReason) {
    showProgressMessage(accessReason);
    return;
  }
  activeContract = {
    definition: availableContract,
    departed: false,
    visitedRegions: new Set<RegionName>(),
    killCompleted: false,
  };
  availableContract = null;
  updateContractPanel();
  updateActiveContractHud();
}

function completeContract(): void {
  if (!activeContract) return;
  activeContract = null;
  updateActiveContractHud();
  generateContract();
}

function failActiveContract(): void {
  if (!activeContract || activeContract.definition.type === 'intercept') return;
  activeContract = null;
  updateActiveContractHud();
  generateContract();
}

function handleContractTakeoff(airport: AirportDefinition | null): void {
  if (!activeContract || aircraftType !== activeContract.definition.aircraftType) return;
  const contract = activeContract.definition;
  if (
    (contract.type === 'passenger' || contract.type === 'cargo') &&
    airport?.id === contract.originAirportId
  ) {
    activeContract.departed = true;
    updateActiveContractHud();
  }
}

function handleContractRegion(regionName: RegionName): void {
  if (
    !activeContract ||
    activeContract.definition.type !== 'sightseeing' ||
    aircraftType !== activeContract.definition.aircraftType ||
    !activeContract.definition.regionNames.includes(regionName) ||
    activeContract.visitedRegions.has(regionName)
  ) {
    return;
  }
  activeContract.visitedRegions.add(regionName);
  updateActiveContractHud();
}

function handleContractKill(): void {
  if (
    !activeContract ||
    activeContract.definition.type !== 'intercept' ||
    aircraftType !== activeContract.definition.aircraftType ||
    activeContract.killCompleted
  ) {
    return;
  }
  activeContract.killCompleted = true;
  updateActiveContractHud();
}

function handleContractLanding(airport: AirportDefinition): void {
  if (!activeContract || aircraftType !== activeContract.definition.aircraftType) return;
  const contract = activeContract.definition;
  if (airport.id !== contract.destinationAirportId) return;
  if ((contract.type === 'passenger' || contract.type === 'cargo') && activeContract.departed) {
    completeContract();
  } else if (
    contract.type === 'sightseeing' &&
    contract.regionNames.every((region) => activeContract?.visitedRegions.has(region))
  ) {
    completeContract();
  } else if (contract.type === 'intercept' && activeContract.killCompleted) {
    completeContract();
  }
}

contractAcceptElement.addEventListener('click', acceptAvailableContract);
contractSkipElement.addEventListener('click', generateContract);

function showCombatMessage(message: string, hitConfirmed = false): void {
  combatMessageElement.textContent = message;
  combatMessageElement.classList.toggle('hit-confirmed', hitConfirmed);
  combatMessageElement.classList.remove('hidden');
  window.clearTimeout(combatMessageTimer);
  combatMessageTimer = window.setTimeout(() => combatMessageElement.classList.add('hidden'), 1000);
}

function showHitMarker(): void {
  if (!firedSinceWelcome) return;
  hitMarkerElement.classList.remove('visible');
  void hitMarkerElement.offsetWidth;
  hitMarkerElement.classList.add('visible');
  window.clearTimeout(hitMarkerTimer);
  hitMarkerTimer = window.setTimeout(() => hitMarkerElement.classList.remove('visible'), 220);
}

function showDamageFeedback(): void {
  damageFlashElement.classList.remove('visible');
  void damageFlashElement.offsetWidth;
  damageFlashElement.classList.add('visible');
  cameraShakeTime = Math.max(cameraShakeTime, 0.22);
  window.clearTimeout(damageFlashTimer);
  damageFlashTimer = window.setTimeout(() => damageFlashElement.classList.remove('visible'), 190);
}

function showLocalProjectileDamage(damage: number, remainingHealth: number): void {
  updateHealthDisplay(true);
  if (remainingHealth > 0) hapticsManager.emit('damage');
  showCombatMessage(`-${damage} DAMAGE`);
  showDamageFeedback();
  audioManager.playRegisteredEvent('03');
}

function updateHealthDisplay(damaged = false): void {
  // A stale server packet during a rolling deploy must never turn the local
  // HUD into `100/undefined`; aircraft config is the safe authoritative
  // fallback for the active aircraft.
  const safeMaximum = Number.isFinite(maxHealth) && maxHealth > 0
    ? Math.round(maxHealth)
    : maxHealthForAircraft(aircraftType, { competitiveFlight });
  const safeCurrent = Number.isFinite(health)
    ? THREE.MathUtils.clamp(Math.round(health), 0, safeMaximum)
    : safeMaximum;
  maxHealth = safeMaximum;
  health = safeCurrent;
  const ratio = safeCurrent / safeMaximum;
  healthElement.textContent = safeCurrent.toString();
  healthElement.title = `Health ${safeCurrent} / ${safeMaximum}`;
  healthRowElement.classList.toggle('warning', ratio <= 0.5 && ratio > 0.25);
  healthRowElement.classList.toggle('critical', ratio <= 0.25);
  healthRowElement.classList.toggle('damaged', damaged);
  window.clearTimeout(healthFlashTimer);
  if (damaged) {
    healthFlashTimer = window.setTimeout(() => healthRowElement.classList.remove('damaged'), 350);
  }
}

function applyLocalHull(current: unknown, reportedMaximum: unknown, type: AircraftType = aircraftType): void {
  const configuredMaximum = maxHealthForAircraft(type, { competitiveFlight });
  maxHealth = typeof reportedMaximum === 'number' && Number.isFinite(reportedMaximum) && reportedMaximum > 0
    ? Math.round(reportedMaximum)
    : configuredMaximum;
  health = typeof current === 'number' && Number.isFinite(current)
    ? THREE.MathUtils.clamp(Math.round(current), 0, maxHealth)
    : maxHealth;
}

function applyHeatState(state: NetworkHeatState): void {
  const level = THREE.MathUtils.clamp(Math.round(state.level), 0, 5);
  if (state.playerId === localPlayerId) {
    localHeat = level;
    localHeatMultiplier = state.multiplier;
    heatLevelElement.textContent = level.toString();
    heatRowElement.dataset.level = level.toString();
    return;
  }
  const remote = remotePlayers.get(state.playerId);
  if (remote) remote.heatLevel = level;
}

function updatePendingAircraftEquip(): void {
  if (pendingEquip && performance.now() - pendingEquip.sentAt > 8000) {
    pendingEquip = undefined;
    showProgressMessage('AIRCRAFT SWITCH NOT CONFIRMED — TRY AGAIN');
  }
}

function checkRegionDiscovery(): void {
  for (const region of regionBounds) {
    const insideRegion =
      airplane.position.x >= region.minX &&
      airplane.position.x <= region.maxX &&
      airplane.position.z >= region.minZ &&
      airplane.position.z <= region.maxZ;
    if (!insideRegion) continue;
    handleContractRegion(region.name);
    if (visitedRegionsThisFlight.has(region.name)) continue;
    visitedRegionsThisFlight.add(region.name);
    regionsDiscovered += 1;
    const presentation = regionCinematicPresentation(cityId, region.name);
    if (presentation) cinematicDirector.requestRegion(`${cityId}:${region.name}`, presentation.title, presentation.subtitle);
  }
}

function updateAirborneProgress(delta: number): void {
  if (visualQaMode) return;
  const traveled = currentSpeed * delta;
  if (traveled <= 0) return;
  distanceFlown += traveled;
  flightDistanceSinceTakeoff += traveled;
  if (cityRules.progressionEnabled) {
    totalDistance += traveled;
    distanceCreditProgress += traveled;
    if (distanceCreditProgress >= 250) {
      distanceCreditProgress %= 250;
      queueProfileProgress();
    }
  }
  checkRegionDiscovery();
}

function setRestartAirport(airport: AirportDefinition): void {
  lastSuccessfulAirportId = airport.id;
  spawnPosition.set(
    airport.x + Math.sin(airport.heading) * airport.spawnOffset,
    getTerrainHeight(airport.x, airport.z) + PLANE_GROUND_Y,
    airport.z + Math.cos(airport.heading) * airport.spawnOffset,
  );
  spawnHeading = airport.heading;
}

function sendLandingIntent(airport:AirportDefinition,landingQuality:LandingQuality):boolean{
  if(!localPlayerId||!connectionReady())return false;
  socket.send(JSON.stringify({type:'landingIntent',airportId:airport.id,telemetry:{
    speed:landingQuality.speed,descentRate:landingQuality.descentRate,bankAngle:landingQuality.bankAngle,
    pitch:landingQuality.pitch,headingError:landingQuality.headingError,
  }}));
  return true;
}

function rewardLanding(airport: AirportDefinition, landingQuality?: LandingQuality, rough = false): void {
  if (journeyAttempt?.missionId === journeyDallasAirportHop01.id) {
    if (landingQuality) {
      championshipLandingIntentPending = {attemptId:journeyAttempt.attemptId,airport,quality:landingQuality,attempts:0,lastSentAt:0};
    }
    return;
  }
  if (journeyMode && (journeyAttempt?.missionId === journeyDallas06.id || journeyAttempt?.missionId === journeyDallas24.id)) {
    if (landingQuality && (journeyAttempt.missionId === journeyDallas24.id && journeyAttempt.legendaryPhase === 'LANDING' || journeyAttempt.phase === 'LANDING') &&
      flightDistanceSinceTakeoff >= MIN_REWARDED_FLIGHT_DISTANCE) {
      championshipLandingIntentPending = { attemptId: journeyAttempt.attemptId, airport, quality: landingQuality, attempts: 0, lastSentAt: 0 };
    }
    return;
  }
  setRestartAirport(airport);
  if (visualQaMode) return;
  if (flightDistanceSinceTakeoff < MIN_REWARDED_FLIGHT_DISTANCE) return;
  successfulLandings += 1;
  if (cityRules.progressionEnabled) {
    totalSuccessfulLandings += 1;
    queueProfileProgress();
  }
  resetRegionsOnNextTakeoff = true;
  const destinationBonus = !landedAirportIds.has(airport.id);
  landedAirportIds.add(airport.id);
  if (landingQuality && !trainingSlidesOpen) showFlightRecap('GREAT FLIGHT');
  if(landingQuality&&!(guidedTutorialActive&&(trainingSlides.currentStep()==='landing'||guidedTutorialStep==='landing')))sendLandingIntent(airport,landingQuality);
  if (landingQuality) stuntCombo?.notifyLanding(landingQuality);
  contextualHints.trigger('garage');
}

function endRun(message: EndReason, title: string = message, reportCrash = true): void {
  clearProjectileVisuals();
  clearCombatTarget();
  if (crashed) return;
  if (journeyPreflightActive()) return;
  if (message !== 'TIME UP' && !crashSequence) playCrashSound();
  if(journeyAttempt?.missionId===journeyDallasCoinHunt01.id&&journeyAttempt.status==='RACING'){
    if(reportCrash&&connectionReady())socket.send(JSON.stringify({type:'journeyCrash'}));
    crashed=true;runStarted=false;return;
  }
  if(airAssaultMode){if(reportCrash&&connectionReady()){sendLocalState();socket.send(JSON.stringify({type:'airAssaultCrash'}));}crashed=true;runStarted=false;return;}
  if (skyDuelMode) {
    if (reportCrash && connectionReady()) {
      sendLocalState();
      socket.send(JSON.stringify({ type: 'skyDuelGroundCrash' }));
    }
    crashed = true;
    runStarted = false;
    return;
  }
  if (trainingSlides.currentStep() === 'landing') trainingCrashFeedback = title.startsWith('CRASH — ')
    ? `${title.slice(8)}. Line up, slow down and descend gently.`
    : 'You hit an obstacle. Stay clear and line up with the runway.';
  cinematicDirector.clearPresentation();
  if (reportCrash && journeyMode && connectionReady()) socket.send(JSON.stringify({ type: 'journeyCrash' }));
  if (reportCrash && message === 'CRASHED' && syntheticAnalytics && connectionReady()) socket.send(JSON.stringify({ type: 'analyticsEvent', event: 'crash' }));
  crashed = true;
  landingSpeedCueElement.classList.add('hidden');
  speedElement.classList.remove('landing-risk');
  altitudeElement.classList.remove('landing-risk');
  boostActive = false;
  boostVisualStrength = 0;
  resetRegionsOnNextTakeoff = true;
  failActiveContract();
  skyChallenges?.fail(message);
  stuntCombo?.reset();
  if (message === 'CRASHED') airplane.position.y = Math.max(groundPlaneY(airplane.position.x, airplane.position.z), airplane.position.y);
  recordBestScore(score);
  speedElement.textContent = '0';
  altitudeElement.textContent = Math.round(altitudeAboveTerrain() * METERS_TO_FEET).toLocaleString();
  endTitleElement.textContent = title;
  finalScoreElement.textContent = score.toString();
  const guidedTrainingCrash=cityRules.tutorialEnabled&&guidedTutorialActive&&guidedTutorialStep!=='freePractice'&&message!=='TIME UP';
  crashOverlay.classList.toggle('hidden', !guidedTrainingCrash || crashSequence !== null);
  crashActions.hidden=guidedTrainingCrash;
  if(guidedTrainingCrash){
    tutorialEvent('tutorial_crashed',guidedTutorialStep);
    window.clearTimeout(tutorialCrashResetTimer);
    if (crashSequence) crashTrainingResetPending = true;
    else tutorialCrashResetTimer=window.setTimeout(()=>requestTutorialRunReset('crash'),350);
  }
  if (!journeyMode && !guidedTrainingCrash) {
    flightEndedAt = Date.now();
    if (!crashSequence) showFlightEndResult(title);
  }
  cameraShakeTime = 0.35;
  currentSpeed = 0;
  verticalSpeed = 0;
  velocity.set(0, 0, 0);
  setFlightState('CRASHED');
  if (!crashSequence) playEndSound(message);
}

let freeFlyRespawnPending = false;
function restartGame(notifyServer = true): void {
  if (notifyServer && portalEligible) {
    if (portalInTransit) return;
    if (freeFlyRespawnPending) return;
    if (!connectionReady()) { showProgressMessage('Reconnecting before restarting flight…'); return; }
    clearHeldActions();
    freeFlyRespawnPending = true;
    sendRespawn();
    return;
  }
  freeFlyRespawnPending = false;
  resetCrashPresentation();
  airplane.visible = true;
  cinematicDirector.resetFlight();
  clearHeldActions();
  fireCooldown = 0;
  runStarted = true;
  airplane.position.copy(spawnPosition);
  airplane.rotation.set(0, spawnHeading, 0, 'YXZ');
  heading = spawnHeading;
  pitch = 0;
  roll = 0;
  pitchControlStrength = 0;
  yawControlStrength = 0;
  bankControlStrength = 0;
  smoothedTouchSteering = { x: 0, y: 0 };
  throttle = 0;
  mobileInput.setThrottleState(0);
  boostMeter = 100;
  boostActive = false;
  boostVisualStrength = 0;
  speedBrakeStrength = 0;
  landingAssistActive = false;
  score = 0;
  multiplier = 1;
  checkpointsPassed = 0;
  remainingTime = 12;
  speedBonus = 0;
  currentSpeed = 0;
  verticalSpeed = 0;
  velocity.set(0, 0, 0);
  onGround = true;
  takeoffRollMeters = 0;
  takeoffThrustBlend = 1;
  landedFeedbackTime = 0;
  cameraShakeTime = 0;
  checkpointFlashIndex = -1;
  checkpointFlashTime = 0;
  activeCheckpoint = 0;
  skyChallenges?.cancel();
  stuntCombo?.reset();
  crashed = false;
  health = maxHealth;
  localLifeState = 'respawning';
  setFlightState('TAXI');
  for (const remote of remotePlayers.values()) remote.nearMissActive = false;
  window.clearTimeout(nearMissMessageTimer);
  window.clearTimeout(checkpointMessageTimer);
  nearMissMessageElement.classList.add('hidden');
  checkpointMessageElement.classList.add('hidden');
  combatMessageElement.classList.add('hidden');
  hitMarkerElement.classList.remove('visible');
  damageFlashElement.classList.remove('visible');
  crashOverlay.classList.add('hidden');
  crashActions.hidden=false;
  flightRecapElement.hidden = true;
  if (flightEndResultActive) journeyResultElement.classList.add('hidden');
  flightEndResultActive = false;
  flightEndedAt = 0;
  visibleRecap = undefined;
  updateHealthDisplay();
  updateFlightHud();
  showActiveCheckpoint();
  updateCamera(1);
  if (notifyServer) sendRespawn();
  sendLocalState();
  sendPlayerUpdate();
}
flightRecapElement.querySelector('[data-recap-fly]')!.addEventListener('click', () => { if(syntheticAnalytics && connectionReady()) socket.send(JSON.stringify({type:'analyticsEvent',event:'fly_again_clicked'})); restartGame(); });
flightRecapElement.querySelector('[data-recap-close]')!.addEventListener('click', closeTopUiLayer);

function applyServerSelectedAircraft(nextType: AircraftType, resetFlight = true, notifyServer = true): void {
  if (nextType === aircraftType) return;
  scene.remove(airplane);
  disposeAirplaneMaterials(airplane);
  aircraftType = nextType;
  currentAircraft = flightDefinition();
  maxHealth = maxHealthForAircraft(aircraftType, { competitiveFlight });
  health = Math.min(health, maxHealth);
  airplane = createAirplane(aircraftType);
  paintPlayerAircraft(serverProfile.cosmetics.equipped);
  scene.add(airplane);
  if (resetFlight) restartGame(notifyServer);
}

function selectAircraft(nextType: AircraftType): void {
  if (pendingEquip) { updatePendingAircraftEquip(); return; }
  if (nextType === aircraftType) return;
  if (!canSwitchAircraft()) {
    return;
  }
  if (flightTestMode) {
    applyServerSelectedAircraft(nextType);
    return;
  }
  if (!profileHydrated || !serverProfile.unlockedAircraft.includes(nextType)) {
    showProgressMessage(!profileHydrated ? 'WAITING FOR SERVER PROFILE' : (aircraftAccessReason(nextType) ?? 'AIRCRAFT NOT OWNED'));
    return;
  }
  if (!connectionReady()) {
    showProgressMessage('SERVER REQUIRED TO EQUIP AIRCRAFT');
    return;
  }
  // The local model changes only after the server returns its accepted profile.
  pendingEquip = { id: ++equipSequence, aircraftType: nextType, sentAt: performance.now() };
  updatePendingAircraftEquip();
  sendLocalState();
  socket.send(JSON.stringify({ type: 'equipAircraft', aircraftType: nextType, equipRequestId: pendingEquip.id }));
}

const aircraftGarage = new AircraftGarage(garageOverlayElement, (nextType) => {
  selectAircraft(nextType);
  aircraftGarage.close();
}, undefined, undefined, (code) => {
  if (!connectionReady() || !profileHydrated) { aircraftGarage.showActionResult('SERVER REQUIRED FOR TESTER CODE'); return; }
  try { socket.send(JSON.stringify({ type: 'redeemTesterCode', testerCode: code })); }
  catch { aircraftGarage.showActionResult('SERVER UNAVAILABLE — CODE NOT REDEEMED'); }
}, () => {
  if (!connectionReady() || !profileHydrated) { aircraftGarage.showActionResult('SERVER REQUIRED FOR TEST FLIGHT'); return; }
  try { socket.send(JSON.stringify({ type: 'startFighterTrial' })); }
  catch { aircraftGarage.showActionResult('SERVER UNAVAILABLE — TEST FLIGHT NOT STARTED'); }
}, async () => {
  if (freeIosBuild) return;
  if (clientAccount.state !== 'account') { promptGameplayPurchaseSignIn(); return; }
  if (syntheticAnalytics && connectionReady()) socket.send(JSON.stringify({ type: 'analyticsEvent', event: 'fighter_purchase_clicked' }));
  if (nativePurchaseProvider) {
    try {
      const pilot = flightPilotGuard();
      const result = await purchaseNativeFirehawk(serverProfile.pilotId);
      if (!pilot.current()) return;
      if (result.state === 'cancelled') { aircraftGarage.showActionResult('PURCHASE CANCELLED'); return; }
      if (result.state === 'pending') { aircraftGarage.showActionResult('PURCHASE PENDING'); return; }
      if (!pilot.accepts(result.profile) || !applyServerProfile(result.profile)) return;
      aircraftGarage.showActionResult('FIREHAWK UNLOCKED · PURCHASE CONFIRMED');
      audioManager.playCue('27A', { scope: 'ui' }, 'purchase');
      hapticsManager.emit('rewardSuccess', 'aircraft:fighter');
    } catch (error) { aircraftGarage.showActionResult(error instanceof Error ? error.message.toUpperCase() : 'UNABLE TO VERIFY PURCHASE. TRY AGAIN.'); }
    return;
  }
  void beginFirehawkCheckout({ pilotId: serverProfile.pilotId, pilotName: serverProfile.pilotName })
    .catch((error: unknown) => aircraftGarage.showActionResult(error instanceof Error ? error.message.toUpperCase() : 'CHECKOUT UNAVAILABLE'));
}, () => {
  if (syntheticAnalytics && connectionReady()) socket.send(JSON.stringify({ type: 'analyticsEvent', event: 'fighter_modal_viewed' }));
}, async (code) => {
  if (freeIosBuild) return;
  if (clientAccount.state !== 'account') { promptGameplayPurchaseSignIn(); return; }
  try {
    if (nativePurchaseProvider) {
      const pilot = flightPilotGuard();
      const result = await restoreNativeFirehawk(serverProfile.pilotId);
      if (!pilot.current()) return;
      if (result.state === 'notFound') { aircraftGarage.showActionResult('NO FIREHAWK PURCHASE FOUND'); return; }
      if (!pilot.accepts(result.profile) || !applyServerProfile(result.profile)) return;
      aircraftGarage.showActionResult('FIREHAWK RESTORED'); audioManager.playReward(); return;
    }
    if (!code) { aircraftGarage.showActionResult('PURCHASE RESTORE FAILED'); return; }
    const pilot = flightPilotGuard();
    const result = await restoreFirehawkPurchase(code, serverProfile.pilotId);
    if (!pilot.accepts(result.profile) || !applyServerProfile(result.profile)) return;
    aircraftGarage.showActionResult(`FIREHAWK RESTORED · NEW RECOVERY CODE: ${result.recoveryCode ?? 'CONTACT SUPPORT'}`);
  } catch (error) { aircraftGarage.showActionResult(error instanceof Error ? error.message.toUpperCase() : 'PURCHASE RESTORE FAILED'); }
}, (id, currency) => sendCosmeticAction('purchaseCosmetic', id, currency),
  (id) => sendCosmeticAction('equipCosmetic', id));
if (nativePurchaseProvider) {
  aircraftGarage.setNativeStorePrice();
}
function sendCosmeticAction(type: 'purchaseCosmetic' | 'equipCosmetic', cosmeticId: string, currency: 'CREDITS' | 'SKY_TOKENS' = 'CREDITS'): void {
  if (internalTestFlight && type === 'purchaseCosmetic') return;
  if (type === 'purchaseCosmetic' && currency === 'SKY_TOKENS' && clientAccount.state !== 'account') { promptGameplayPurchaseSignIn(); return; }
  if (!connectionReady() || !profileHydrated) { aircraftGarage.showActionResult('SERVER UNAVAILABLE — COSMETIC NOT CHANGED'); return; }
  try { socket.send(JSON.stringify({ type, cosmeticId, ...(type === 'purchaseCosmetic' ? { currency } : {}) })); } catch { aircraftGarage.showActionResult('SERVER UNAVAILABLE — COSMETIC NOT CHANGED'); }
}
function openGarage(): boolean {
  if (!onGround || crashed) {
    return false;
  }
  // The Garage owns the whole screen while open. Clear held flight input and
  // close the two other full-screen surfaces before its preview takes focus.
  clearHeldActions();
  if (worldMap.isOpen()) worldMap.setOpen(false);
  if (pilotMenu.isOpen()) pilotMenu.close();
  if (connectionReady() && serverProfile.fighterTrial.status === 'active' && (serverProfile.fighterTrial.expiresAt ?? Infinity) <= Date.now()) {
    socket.send(JSON.stringify({ type: 'fighterTrialBoundary' }));
  }
  aircraftGarage.open({
    credits,
    skyTokens,
    selectedAircraft: aircraftType,
    unlockedAircraft: flightTestMode ? [...aircraftDisplayOrder] : serverProfile.unlockedAircraft,
    economyVersion: serverProfile.economyVersion,
    aircraftEntitlements: serverProfile.aircraftEntitlements,
    testerCodeEnabled: serverProfile.testerCodeEnabled,
    firehawkTrialEnabled: serverProfile.firehawkTrialEnabled,
    fighterTrial: serverProfile.fighterTrial,
    cosmetics: serverProfile.cosmetics,
  });
  return true;
}
bindGameplayTap(flightGarageButtonElement, openGarage);

const heldActions = new Set<FlightAction>();
const heldKeyboardCodes = new Set<string>();
let trainingSlidesOpen=false;
let pendingFirePress = false;
function clearHeldActions(): void {
  pendingFirePress = false;
  heldActions.clear();
  heldKeyboardCodes.clear();
}
document.addEventListener('focusin', (event) => {
  if (isEditableControl(event.target)) clearHeldActions();
}, true);
let touchInputReported=false;
const reportTouchInput=()=>{if(!touchInputReported&&syntheticAnalytics && connectionReady()){touchInputReported=true;socket.send(JSON.stringify({type:'analyticsEvent',event:'input_mode_detected',mode:'touch'}));}};
const mobileInput=new MobileInputControls(document.querySelector<HTMLElement>('#touch-controls')!, acquisitionCircleElement, (action,active)=>{
  if (launchCinematicBlocksInput()) {
    if (!active) heldActions.delete(action);
    return;
  }
  if(active)reportTouchInput();
  if(active){heldActions.add(action);runStarted=true;noteTutorialActionInput(action);if(action==='fire')pendingFirePress=true;}
  else if (![...heldKeyboardCodes].some(code => keyboardActionBindings[code] === action)) heldActions.delete(action);
},(value)=>{if(launchCinematicBlocksInput())return;reportTouchInput();runStarted=true;noteTutorialThrottleInput(value);if(trainingSlides.acceptsInput('landing'))screenplayLandingLastInputAt=performance.now();});
bindMissionPanelLayout(missionStatusLayer, document.querySelector<HTMLElement>('#touch-controls [data-touch-control="stick"]')!);
window.addEventListener('airport-chaos-menu-preferences-changed',()=>{
  const latest=loadPlayerProgress();
  persistedPlayer.muted=audioManager.isMuted();
  persistedPlayer.hintsEnabled=latest.hintsEnabled;
  persistedPlayer.navigationMarkersEnabled=latest.navigationMarkersEnabled;
  contextualHints.setEnabled(latest.hintsEnabled);
  navigationMarkersEnabled=latest.navigationMarkersEnabled;
  navigationBeacons.setEnabled(!skyDuelMode && navigationMarkersEnabled && (missionFocus?.showUnrelatedAirportLabels ?? true) && (missionFocus?.showUnrelatedLandmarkLabels ?? true));
  graphicsQualityMode=preferredGraphicsQuality();
  Object.assign(audioLevels,audioManager.getLevels());
  mobileInput.syncPreferences();
  renderDesktopControlsHelp();
  if(pilotMenu.isOpen())renderPilotMenu();
});
const desktopControlsHelpPreferenceKey = 'airport-chaos-desktop-controls-help-v1';
let desktopControlsHelpCollapsed = false;
try { desktopControlsHelpCollapsed = localStorage.getItem(desktopControlsHelpPreferenceKey) === 'collapsed'; } catch { /* default expanded */ }
function renderDesktopControlsHelp(): void {
  const touchLayout = mobileInput.isTouchLayout();
  desktopControlsHelpElement.hidden = touchLayout;
  desktopControlsHelpElement.setAttribute('aria-hidden', touchLayout ? 'true' : 'false');
  desktopControlsHelpElement.classList.toggle('is-collapsed', desktopControlsHelpCollapsed);
  desktopControlsHelpItemsElement.hidden = desktopControlsHelpCollapsed;
  desktopControlsHelpToggleElement.textContent = desktopControlsHelpCollapsed ? '▶ CONTROLS' : '◀';
  desktopControlsHelpToggleElement.setAttribute('aria-expanded', desktopControlsHelpCollapsed ? 'false' : 'true');
  desktopControlsHelpToggleElement.title = desktopControlsHelpCollapsed ? 'Expand controls reference' : 'Collapse controls reference';
}
function setDesktopControlsHelpCollapsed(collapsed: boolean): void {
  desktopControlsHelpCollapsed = collapsed;
  try { localStorage.setItem(desktopControlsHelpPreferenceKey, collapsed ? 'collapsed' : 'expanded'); } catch { /* Optional local preference. */ }
  renderDesktopControlsHelp();
}
function toggleDesktopControlsHelp(): void {
  setDesktopControlsHelpCollapsed(!desktopControlsHelpCollapsed);
}
function syncDesktopControlsHelp(): void {
  renderDesktopControlsHelp();
}
window.addEventListener('resize', syncDesktopControlsHelp);
window.addEventListener('orientationchange', syncDesktopControlsHelp);
desktopControlsHelpToggleElement.addEventListener('click', toggleDesktopControlsHelp);
renderDesktopControlsHelp();
let runStarted = false;
let journeyPaused = false;
let journeyPauseSupported = false;
type GuidedTutorialStep=(typeof tutorialSteps)[number]|'freePractice';
let guidedTutorialActive=false;
let guidedTutorialStep:GuidedTutorialStep='throttle';
let guidedTutorialSteps=Object.fromEntries(tutorialSteps.map(step=>[step,'pending'])) as Record<TutorialLessonStep,TutorialStepStatus>;
// Client presentation between the existing camera zoom and approach lessons.
type TutorialNavigationCoach='radar'|'map'|'players'|'territories';
let tutorialNavigationCoach:TutorialNavigationCoach|undefined;
let tutorialNavigationCoachSeen=false;
let guidedTutorialTargetAirport:AirportDefinition|undefined;
let tutorialIntroPending=false;
let tutorialIntroShown=false;
let tutorialCompletionPending=false;
let tutorialStepCompleting=false;
let tutorialStepRequestPending=false;
let tutorialStepRequestStep:TutorialLessonStep|undefined;
let tutorialCompletionPresentationStep:TutorialLessonStep|undefined;
const tutorialStepReconciler=new TutorialStepReconciler();
let tutorialInputFeedback='';
let tutorialVisibleStep:GuidedTutorialStep='throttle';
let tutorialLandingStage:TutorialLandingCoachStage='steady';
let tutorialLandingStageChangedAt=Number.NEGATIVE_INFINITY;
let tutorialLandingCandidateStage:TutorialLandingCoachStage|undefined;
let tutorialLandingCandidateSince=0;
let tutorialLandingIntentPending:{airport:AirportDefinition;quality:LandingQuality;attempts:number;lastSentAt:number}|undefined;
let championshipLandingIntentPending:{attemptId:string;airport:AirportDefinition;quality:LandingQuality;attempts:number;lastSentAt:number}|undefined;
let tutorialAdvanceTimer:number|undefined;
let tutorialLockPreviewTimer:number|undefined;
let tutorialLockPreview=false;
let tutorialTakeoffRecovery=false;
let tutorialLandingNeedsTakeoff=false;
let tutorialTurnLast=0;
let tutorialMovementAmount=0;
let tutorialAltitudeOrigin=0;
let tutorialTargetRequested=false;
let tutorialTargetRequestedAt=Number.NEGATIVE_INFINITY;
let tutorialTargetId:string|undefined;
let tutorialCameraTravel=0;
let tutorialZoomTravel=0;
let tutorialExitPending=false;
let tutorialRunResetPending=false;
let tutorialCrashResetTimer:number|undefined;
const flightControlCodes = new Set(Object.keys(keyboardActionBindings));
function showFirstRunGuide(): void {
  if (!cityRules.tutorialEnabled) return;
  if (pilotMenu.isOpen()) pilotMenu.close();
  if (worldMap.isOpen()) worldMap.setOpen(false);
  if (aircraftGarage.isOpen()) aircraftGarage.close();
  flightTutorial.open();
}
flightTutorial.setVisibilityHandler(() => {
  clearHeldActions();
  boostActive = false;
  if (cameraOrbitPointerId !== null && renderer.domElement.hasPointerCapture(cameraOrbitPointerId)) {
    renderer.domElement.releasePointerCapture(cameraOrbitPointerId);
  }
});
flightTutorial.setHelpAction(showFirstRunGuide);
window.addEventListener('keydown', (event) => {
  if (shouldIgnoreGameplayKeyboardEvent(event)) return;
  if (guidedTutorialActive && (tutorialIntroPending || tutorialCompletionPending || tutorialExitPending)) {
    if (flightControlCodes.has(event.code)) event.preventDefault();
    return;
  }
  if (launchCinematicBlocksInput()) {
    if (flightControlCodes.has(event.code)) event.preventDefault();
    return;
  }
  if (!citySelectorElement.hidden) {
    if (flightControlCodes.has(event.code)) event.preventDefault();
    return;
  }
  if (aircraftGarage.isOpen()) {
    if (flightControlCodes.has(event.code) || event.code === menuBindings.map || event.code === menuBindings.restart || event.code === menuBindings.menu) {
      event.preventDefault();
      if (event.code === 'Space') reportFireBlocked('menu');
    }
    return;
  }
  if (event.code === menuBindings.menu) {
    event.preventDefault();
    togglePilotMenu();
    return;
  }
  if (pilotMenu.isOpen()) {
    if (flightControlCodes.has(event.code)) event.preventDefault();
    if (event.code === 'Space') reportFireBlocked('menu');
    return;
  }
  if (!worldMap.isOpen() && shouldToggleDesktopControlsHelp(event.code, mobileInput.isTouchLayout(), event.target)) {
    event.preventDefault();
    toggleDesktopControlsHelp();
    return;
  }
  if (flightControlCodes.has(event.code)) {
    event.preventDefault();
    if (!['aimLeft', 'aimRight', 'aimUp', 'aimDown'].includes(keyboardActionBindings[event.code])) runStarted = true;
  }
  const action = keyboardActionBindings[event.code];
  if (!event.repeat && action === 'fire') pendingFirePress = true;
  if (event.code === menuBindings.restart && crashed) {
    restartGame();
    return;
  }
  if (action) {
    heldKeyboardCodes.add(event.code);
    heldActions.add(action);
    noteTutorialActionInput(action);
  }
});
window.addEventListener('keyup', (event) => {
  if (shouldIgnoreGameplayKeyboardEvent(event)) return;
  if (launchCinematicBlocksInput()) {
    heldKeyboardCodes.delete(event.code);
    return;
  }
  if (flightControlCodes.has(event.code) || (aircraftGarage.isOpen() && (event.code === menuBindings.map || event.code === menuBindings.restart || event.code === menuBindings.menu))) event.preventDefault();
  const action = keyboardActionBindings[event.code];
  heldKeyboardCodes.delete(event.code);
  if (action && !mobileInput.isActionHeld(action) && ![...heldKeyboardCodes].some((code) => keyboardActionBindings[code] === action)) heldActions.delete(action);
});
window.addEventListener('blur', () => {
  // Browser focus loss must not leave any flight input latched.
  clearHeldActions();
  mobileInput.reset();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearHeldActions();mobileInput.reset();}});

let throttle = 0;
let boostMeter = 100;
let boostInputMs = 0;
let boostActive = false;
// The reserve switches physics on/off immediately, while this short visual
// envelope gives the boost response a deliberate, readable surge and fade.
let boostVisualStrength = 0;
let speedBrakeStrength = 0;
let landingAssistActive = false;
let heading = 0;
let pitch = 0;
let roll = 0;
let pitchControlStrength = 0;
let yawControlStrength = 0;
let bankControlStrength = 0;
let smoothedTouchSteering = { x: 0, y: 0 };
const pitchBeforeQuaternion = new THREE.Quaternion();
const pitchDeltaQuaternion = new THREE.Quaternion();
let lastPitchAxisLeakAt = -Infinity;
const clock = new THREE.Clock();
const forward = new THREE.Vector3();
const velocity = new THREE.Vector3();
const liftDirection = new THREE.Vector3();
const sideSlip = new THREE.Vector3();
const targetCameraPosition = new THREE.Vector3();
const lookTarget = new THREE.Vector3();
const cameraOrbitOffset = new THREE.Vector3();
const cameraOrbitYawQuaternion = new THREE.Quaternion();
const cameraChaseQuaternion = new THREE.Quaternion();
const cameraChasePitchQuaternion = new THREE.Quaternion();
const cameraPitchAxis = new THREE.Vector3(1, 0, 0);
const cameraOrbitReferenceQuaternion = new THREE.Quaternion();
const cameraOrbitInverseYawQuaternion = new THREE.Quaternion();
const cameraAircraftForward = new THREE.Vector3();
const cameraWorldUp = new THREE.Vector3(0, 1, 0);
const cameraFrameLocalBounds = new THREE.Box3();
const cameraFrameMeshBounds = new THREE.Box3();
const cameraFrameSize = new THREE.Vector3();
const cameraFrameVertex = new THREE.Vector3();
const cameraFramePoints: number[] = [];
const cameraFrameCenter = new THREE.Vector3();
const cameraFrameWorldCenter = new THREE.Vector3();
const cameraOrbitReturnFocus = new THREE.Vector3();
let cameraChaseRoll = 0;
let cameraFramingWidth = 0;
let cameraFramingHeight = 0;
let cameraFramingAspect = 0;
let cameraFramingAssetStatus = '';
let cameraFramingAirframeY = 0;
let smoothedChaseElevation = normalAircraftCameraProfile(aircraftType).elevation;
let smoothedChaseFocusRatio: number = normalAircraftCameraProfile(aircraftType).focusRatio;
let cameraSafetyPoints: number[] = [];
let smoothedCameraSafetyDistance = 0;
const cameraSafetyRotation = new THREE.Quaternion();
const cameraFrameRootInverse = new THREE.Matrix4();
const cameraFrameRelativeMatrix = new THREE.Matrix4();
const chaseCameraPosition = new THREE.Vector3();
const chaseLookTarget = new THREE.Vector3();
const orbitCameraPosition = new THREE.Vector3();
const orbitLookTarget = new THREE.Vector3();
const targetCameraRelativeOffset = new THREE.Vector3();
const smoothedCameraRelativeOffset = new THREE.Vector3();
const targetCameraLookOffset = new THREE.Vector3();
const smoothedCameraLookOffset = new THREE.Vector3();
const cameraOrbitFocusLocal = new THREE.Vector3();
const cameraOrbitPitchLimit = 80 * Math.PI / 180;
let cameraOrbitYaw = 0;
let cameraOrbitPitch = 0;
let cameraOrbitRadius = 0;
let cameraOrbitRadiusTarget = 0;
let cameraOrbitBlend = 0;
let cameraOrbitDragging = false;
let cameraOrbitPointerId: number | null = null;
let cameraOrbitPointerX = 0;
let cameraOrbitPointerY = 0;
const cameraTouchPointers = new Map<number, { x: number; y: number; startX: number; startY: number }>();
let cameraPendingPointerId: number | null = null;
let cameraPinchStartDistance = 0;
let cameraPinchActive = false;
let cameraPinchDistance = 0;
let trackpadGestureScale = 0;
let cameraOrbitRecenterAt: number | null = null;
let cameraDistanceMultiplier = 1;
let minCameraDistanceMultiplier = 1;
let maxCameraDistanceMultiplier = 1;
let defaultChaseDistance = 10;
let defaultChaseHeight = currentAircraft.cameraHeight;
let cameraFocusAhead = 1.5;
let smoothedChaseDistance = defaultChaseDistance;
let cameraFramingKey = '';
let cameraRelativeOffsetInitialized = false;
const lastValidCameraPosition = camera.position.clone();
const lastValidCameraQuaternion = camera.quaternion.clone();
let lastValidCameraFov = camera.fov;
let lastValidCameraFar = camera.far;
const flightLaunchOrbitPosition = new THREE.Vector3();
const flightLaunchOrbitTarget = new THREE.Vector3();
const flightLaunchCurrentTarget = new THREE.Vector3();
const flightLaunchSkipPosition = new THREE.Vector3();
const flightLaunchSkipTarget = new THREE.Vector3();
let missionOneIntroPath: MissionOneIntroPath | undefined;
const missionOneAircraftPreview = new MissionOneAircraftPreview();
let missionOnePreviewChaseFov = CAMERA_CHASE_FOV;
let missionTwoIntroPath: MissionTwoIntroPath | undefined;
let missionThreeIntroPath: MissionThreeIntroPath | undefined;
let missionFourIntroPath: MissionFourIntroPath | undefined;
let missionFiveIntroPath: MissionFiveIntroPath | undefined;
let missionSixIntroPath: MissionSixIntroPath | undefined;
let missionCoinHuntIntro=false;
let coinTrailView:CollectibleTrailView|undefined;
let coinHuntIntro:CoinHuntIntro|undefined;
let coinObjectiveIndex=-1;
const coinObjectivePosition=new THREE.Vector3();
let missionSharpshooterIntro = false;
let sharpshooterIntroPresentation:SharpshooterIntro|undefined;
let missionAirportHopIntro = false;
let missionAirportHopPresentation: AirportHopIntro | undefined;
let missionCaptureIntroPath: MissionCaptureIntroPath | undefined;
let missionCombatIntroPath: CombatMissionIntroPath | undefined;
let missionCombatIntroAircraft: THREE.Group | undefined;
const missionCombatIntroIdentityTags: {
  label: THREE.Sprite;
  aircraft: THREE.Object3D;
  aircraftType: AircraftType;
  targetId: string | null | undefined;
  fallbackName: string;
  role: string;
  row: number;
  height: number;
}[] = [];
const missionCombatIntroLabelPosition = new THREE.Vector3();
let flightLaunchSkipFov = CAMERA_CHASE_FOV;
let flightLaunchEngineLift = 0;
let missionImageStory:ImageStorySequence|undefined;
let missionDirectedStory: ImageStoryPlayback | undefined;
let missionStoryPreparation: AbortController | undefined;
let missionStoryAudio: StoryPlayback | undefined;
let drBossStoryLaunch = false;
let drBossHandoffPlayed = false;
let drBossCameraFrame: number | undefined;

function stopMissionStory(): void {
  missionStoryPreparation?.abort();
  missionStoryPreparation = undefined;
  missionDirectedStory?.dispose();
  missionDirectedStory = undefined;
  missionImageStory?.dispose();
  missionImageStory = undefined;
  missionStoryAudio?.dispose();
  missionStoryAudio = undefined;
}
let m19StoryOffsetMs=0;
let m19IntroSceneryCut=0;
let m19IntroSceneryWait:number|undefined;
const m19IntroSceneryVelocity=new THREE.Vector3();
function m19IntroSceneryReady(position:THREE.Vector3,now:number):boolean {
  cityWorld.updateWorldStreaming?.(position,m19IntroSceneryVelocity);
  const stats=cityWorld.getWorldStreamingStats?.();
  if(!stats||stats.missingImmediateCells===0&&stats.loadedChunks>0){m19IntroSceneryWait=undefined;return true;}
  m19IntroSceneryWait??=now;
  if(now-m19IntroSceneryWait>8000){abortFlightLaunchCinematic();cancelMissionStartCountdown();showProgressMessage('Scenery could not load. Exit and retry.');}
  return false;
}

function setFlightLaunchChrome(opacity: number): void {
  const revealing = opacity > 0;
  flightGameRoot.style.setProperty('--launch-hud-opacity', revealing ? '1' : '0');
  document.body.style.setProperty('--launch-hud-opacity', revealing ? '1' : '0');
  flightGameRoot.classList.toggle('launch-cinematic-handoff', revealing);
}

function resetFlightLaunchInput(): void {
  clearHeldActions();
  mobileInput.reset();
  fireCooldown = 0;
  boostActive = false;
  boostVisualStrength = 0;
}

function cancelMissionStartCountdown(): void {
  missionStartCountdownPending = false;
  missionStartCountdownStartedAt = null;
  missionStartCountdownWaitingForTransport = false;
  if (missionStartCountdownGoTimeout !== undefined) window.clearTimeout(missionStartCountdownGoTimeout);
  missionStartCountdownGoTimeout = undefined;
  missionStartCountdownElement.hidden = true;
  missionStartCountdownElement.classList.remove('is-go', 'has-callout');
}

function beginMissionStartCountdown(): void {
  if (!missionStartCountdownPending || !journeyAttempt ||
    !['READY', 'APPROACH', 'RACING'].includes(journeyAttempt.status) || journeyPaused ||
    missionStartCountdownWaitingForTransport || ((journeyAttempt.missionId===journeyDallas20.id||journeyAttempt.missionId===journeyDallas21.id||journeyAttempt.missionId===journeyDallas22.id||journeyAttempt.missionId===journeyDallas23.id||journeyAttempt.missionId===journeyDallas19.id)||(journeyAttempt.missionId===journeyDallas19.id||journeyAttempt.missionId===journeyDallas25.id||journeyAttempt.missionId===journeyDallas21.id||journeyAttempt.missionId===journeyDallas22.id||journeyAttempt.missionId===journeyDallas23.id))&&!titanAssetsReady || !connectionReady() ||
    (flightLaunchState !== 'complete' && flightLaunchState !== 'disabled')) return;
  missionStartCountdownPending = false;
  missionStartCountdownStartedAt = performance.now();
  missionStartCountdownLastSecond = 3;
  runStarted = false;
  resetFlightLaunchInput();
  if (missionStartCountdownGoTimeout !== undefined) window.clearTimeout(missionStartCountdownGoTimeout);
  missionStartCountdownGoTimeout = undefined;
  missionStartCountdownElement.classList.remove('is-go', 'has-callout');
  missionStartCountdownNumber.textContent = '3';
  audioManager.playCountdown(3, `mission:${journeyAttempt.attemptId}:3`);
  missionStartCountdownElement.setAttribute('aria-label', 'Mission starts in 3');
  missionStartCountdownElement.hidden = false;
}

function updateMissionStartCountdown(): void {
  if (missionStartCountdownStartedAt === null || journeyPaused) return;
  const remaining = Math.max(0, Math.ceil((MISSION_START_COUNTDOWN_MS - (performance.now() - missionStartCountdownStartedAt)) / 1_000));
  if (remaining > 0) {
    if (remaining !== missionStartCountdownLastSecond) {
      missionStartCountdownLastSecond = remaining;
      audioManager.playCountdown(remaining, `mission:${journeyAttempt?.attemptId}:${remaining}`);
      missionStartCountdownNumber.textContent = String(remaining);
      missionStartCountdownElement.setAttribute('aria-label', `Mission starts in ${remaining}`);
    }
    return;
  }
  missionStartCountdownStartedAt = null;
  missionStartCountdownNumber.textContent = 'GO!';
  audioManager.playCountdown(0, `mission:${journeyAttempt?.attemptId}:go`);
  missionStartCountdownElement.setAttribute('aria-label', 'Go');
  missionStartCountdownElement.classList.add('is-go');
  // Welcome can precede the authenticated attempt. Apply the detent once at GO,
  // after intro input resets, without overriding a resumed pilot's throttle.
  if (journeyAttempt?.status === 'APPROACH') {
    const category = journeyCategorySlot(journeyAttempt.missionId)?.categoryId;
    if (category === 'golden-rings' || category === 'shooting-targets' || journeyAttempt.missionId === journeyDallasCoinHunt01.id) {
      throttle = cruiseThrottleStops[2];
      mobileInput.setThrottleState(throttle);
    }
  }
  runStarted = true;
  if (journeyAttempt?.missionId === journeyDallasSharpshooter01.id) updateJourneyHud();
  if (journeyAttempt && connectionReady())
    socket.send(JSON.stringify({ type: 'journeyCountdownComplete', attemptId: journeyAttempt.attemptId }));
  sendLocalState();
  const countdownAttemptId = journeyAttempt?.attemptId;
  const callout = journeyAttempt?.missionId === journeyDallas23.id ? `Stop Dr. Boss. Save ${cityDisplayNames.dallas}.`
    : journeyAttempt?.missionId === journeyDallas19.id ? 'He’s stronger now. Make this his last fight.'
    : undefined;
  missionStartCountdownGoTimeout = window.setTimeout(() => {
    missionStartCountdownElement.classList.remove('is-go');
    missionStartCountdownGoTimeout = undefined;
    if (callout && journeyAttempt?.attemptId === countdownAttemptId && runStarted && !journeyPaused) {
      missionStartCountdownNumber.textContent = callout;
      missionStartCountdownElement.setAttribute('aria-label', callout);
      missionStartCountdownElement.classList.add('has-callout');
      missionStartCountdownGoTimeout = window.setTimeout(() => {
        missionStartCountdownElement.hidden = true;
        missionStartCountdownGoTimeout = undefined;
      }, 2500);
    } else {
      missionStartCountdownElement.hidden = true;
    }
  }, 500);
}

function clearMissionCombatIntroAircraft(): void {
  for (const { label } of missionCombatIntroIdentityTags) {
    label.removeFromParent();
    disposePlayerIdentityTag(label);
  }
  missionCombatIntroIdentityTags.length = 0;
  const aircraft = missionCombatIntroAircraft;
  missionCombatIntroAircraft = undefined;
  if (!aircraft) return;
  aircraft.removeFromParent();
  disposeAirplaneMaterials(aircraft);
  aircraft.traverse(part => {
    if (part instanceof THREE.Mesh && !part.userData.sharedAsset) part.geometry.dispose();
  });
}

/** Assigned actor packets and attempt updates can arrive in either order. */
function prepareAssignedMissionIntro(): void {
  if(journeyAttempt?.status!=='APPROACH'||flightLaunchState!=='pending'||missionCombatIntroPath||missionCaptureIntroPath)return;
  if(journeyAttempt.missionId===journeyDallasMostWantedSurvival01.id||journeyAttempt.missionId===journeyDallasTwinHunters01.id)
    void prepareMissionCombatIntro(journeyAttempt.attemptId,journeyAttempt.missionId);
}

async function prepareMissionCombatIntro(attemptId: string, missionId: string): Promise<void> {
  if (missionId === journeyDallasTwinHunters01.id || missionId===journeyDallasMostWantedSurvival01.id) {
    const first = journeyAttempt?.targetId ? remotePlayers.get(journeyAttempt.targetId)?.plane : undefined;
    const second = journeyAttempt?.secondaryTargetId ? remotePlayers.get(journeyAttempt.secondaryTargetId)?.plane : undefined;
    if (!first || !second) return;
    await Promise.all([airplane.userData.assetReady, first.userData.assetReady, second.userData.assetReady]);
    if (journeyAttempt?.attemptId !== attemptId || journeyAttempt.status !== 'APPROACH' || flightLaunchState !== 'pending' || missionCombatIntroPath) return;
    missionCombatIntroPath = new CombatMissionIntroPath(first, airplane, missionId===journeyDallasMostWantedSurvival01.id?26:15, false, false, undefined, undefined, false, false, false, undefined, false, second);
    flightGameRoot.classList.add('twin-hunters-intro');
    beginFlightLaunchCinematic();
    return;
  }
  clearMissionCombatIntroAircraft();
  // Cinematic variants are selected by historical mission identity, not displayed Journey slots.
  const missionNumber = missionId === journeyDallas14.id ? 8 : missionId === journeyDallas16.id ? 10 : missionId === journeyDallas17.id ? 11 : missionId === journeyDallas18.id ? 12 : 7;
  const singleMission = missionNumber === 12 ? journeyDallas18 : missionNumber === 11 ? journeyDallas17 : missionNumber === 8 ? journeyDallas14 : journeyDallas13;
  const stage = new THREE.Group();
  missionCombatIntroAircraft = stage;
  const airport = airports.find(item => item.id === (missionNumber === 12 ? journeyDallas18.startAirportId : missionNumber === 11 ? journeyDallas17.startAirportId : 'love'))!;
  const along = airport.spawnOffset + (missionNumber === 8 ? 900 : 0);
  const x = (missionNumber === 7 || missionNumber === 11 || missionNumber === 12) ? singleMission.enemySpawn.x : missionNumber === 10 ? journeyDallas16.enemies[0]!.x : airport.x + Math.sin(airport.heading) * along;
  const z = (missionNumber === 7 || missionNumber === 11 || missionNumber === 12) ? singleMission.enemySpawn.z : missionNumber === 10 ? journeyDallas16.enemies[0]!.z : airport.z + Math.cos(airport.heading) * along;
  stage.position.set(x, missionNumber === 7 ? getTerrainHeight(x, z) + singleMission.enemyAltitude : groundPlaneY(x, z) + (missionNumber === 8 ? 180 : (missionNumber === 11 || missionNumber === 12) ? singleMission.enemyAltitude : 750), z);
  stage.rotation.y = missionNumber === 7 ? -Math.PI / 2
    : (missionNumber === 11 || missionNumber === 12) ? Math.atan2(x - airplane.position.x, z - airplane.position.z) : airport.heading;
  const enemies = missionNumber === 12 ? journeyDallas18.enemies : missionNumber === 11 ? journeyDallas17.enemies : missionNumber === 10 ? journeyDallas16.enemies
    : [{ aircraft: singleMission.enemyAircraft, livery: singleMission.enemyLivery }];
  for (const [index, enemy] of enemies.entries()) {
    const aircraft = createAirplane(enemy.aircraft);
    if (missionNumber === 10) aircraft.position.set(index === 0 ? -30 : 30, index * 10, index * 25);
    if (missionNumber === 11 || missionNumber === 12) aircraft.position.set((index - (enemies.length - 1) / 2) * 35, index * 10, index * 20);
    applyEquippedLivery(aircraft, enemy.aircraft, { [`livery:${enemy.aircraft}`]: enemy.livery });
    stage.add(aircraft);
  }
  await Promise.all([airplane.userData.assetReady, ...stage.children.map(aircraft => aircraft.userData.assetReady)]);
  if (missionCombatIntroAircraft !== stage || journeyAttempt?.attemptId !== attemptId ||
    journeyAttempt.status !== 'APPROACH' || flightLaunchState !== 'pending') {
    if (missionCombatIntroAircraft === stage) clearMissionCombatIntroAircraft();
    else disposeAirplaneMaterials(stage);
    return;
  }
  const aircraftPosition = new THREE.Vector3();
  const aircraftOrientation = new THREE.Quaternion();
  for (const child of stage.children) {
    const aircraft = child as THREE.Group;
    const gear = aircraft.userData.assetGear as THREE.Object3D | undefined;
    if (gear) gear.visible = false;
    aircraft.getWorldPosition(aircraftPosition);
    aircraft.getWorldQuaternion(aircraftOrientation);
    applyPlaneGroundContact(aircraft, aircraftPosition.y - aircraftVisualGroundY(aircraftPosition), aircraftOrientation);
  }
  scene.add(stage);
  for (const [index, enemy] of enemies.entries()) {
    const aircraft = stage.children[index]!;
    const targetId = index === 0 ? journeyAttempt.targetId : index === 1 ? journeyAttempt.secondaryTargetId : index === 2 ? journeyAttempt.rearGuardThirdId : journeyAttempt.rearGuardFourthId;
    const target = remotePlayers.get(targetId ?? '');
    const fallbackName = missionNumber === 12 ? journeyDallas18.enemies[index]!.name : missionNumber === 11 ? journeyDallas17.enemies[index]!.name
      : missionNumber === 8 ? 'ATTACKING BLUEJAY'
      : index === 1 ? 'BLUEJAY WINGMAN' : 'RED NIGHTOWL';
    addMissionIntroIdentityTag(aircraft, enemy.aircraft, targetId, target?.displayName ?? fallbackName);
  }
  missionCombatIntroPath = new CombatMissionIntroPath(stage, airplane, missionNumber);
  cityWorld.updateWorldStreaming?.(stage.position);
  beginFlightLaunchCinematic();
}

function addMissionIntroIdentityTag(aircraft: THREE.Object3D, aircraftType: AircraftType,
  targetId: string | null | undefined, fallbackName: string, role = 'HUNTER', row = 0): void {
  const target = remotePlayers.get(targetId ?? '');
  const colors = target?.identityTag.userData.ownershipColors as readonly string[] | undefined;
  const label = createPlayerIdentityTag(target?.displayName ?? fallbackName, aircraftType, false, true, colors);
  label.visible = false;
  missionCombatIntroIdentityTags.push({ label, aircraft, aircraftType, targetId, fallbackName, role, row,
    height: new THREE.Box3().setFromObject(aircraft).getSize(missionCombatIntroLabelPosition).y });
  scene.add(label);
}

function updateMissionCombatIntroIdentityTags(): void {
  const stage = missionCombatIntroAircraft;
  const path = missionCombatIntroPath;
  const now = performance.now();
  const visible = transportView?.arrivalActive ? !transportView.arrivalShowsPlayer
    : Boolean(stage && path && flightLaunchState === 'active' && path.streamingPosition(now - flightLaunchStartedAt) === stage.position);
  for (const entry of missionCombatIntroIdentityTags) {
    const { label, aircraft, aircraftType, targetId, fallbackName, role, row, height } = entry;
    label.visible = visible;
    if (!visible) continue;
    aircraft.getWorldPosition(missionCombatIntroLabelPosition);
    if (now >= (label.userData.nextPaintAt as number ?? 0)) {
      const target = remotePlayers.get(targetId ?? '');
      paintPlayerIdentityTag(label, target?.displayName ?? fallbackName, aircraftType, false, true,
        target?.identityTag.userData.ownershipColors as readonly string[] ?? [],
        airplane.position.distanceTo(missionCombatIntroLabelPosition), false, false, true,
        Math.max(0, missionCombatIntroLabelPosition.y - getTerrainHeight(missionCombatIntroLabelPosition.x, missionCombatIntroLabelPosition.z)),
        role, true);
      label.userData.nextPaintAt = now + 500;
    }
    const depth = Math.max(camera.near, missionCombatIntroLabelPosition.distanceTo(camera.position));
    const worldPerPixel = depth * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * .5)) / Math.max(1, window.innerHeight);
    label.scale.set(worldPerPixel * 168, worldPerPixel * 42, 1);
    label.position.setFromMatrixColumn(camera.matrixWorld, 1)
      .multiplyScalar(height * .5 + worldPerPixel * (30 + row * 46)).add(missionCombatIntroLabelPosition);
    // Keep the full sticker inside the screen; stagger additional escort pairs above it.
    missionCombatIntroLabelPosition.copy(label.position).project(camera);
    const edge = Math.max(0, 1 - 188 / Math.max(1, window.innerWidth));
    missionCombatIntroLabelPosition.x = THREE.MathUtils.clamp(missionCombatIntroLabelPosition.x, -edge, edge);
    label.position.copy(missionCombatIntroLabelPosition.unproject(camera));
  }
}

function handleMonsterLoadFailure(attemptId: string, view: MonsterArrivalView | undefined): void {
  if (flightExitPending || !view || monsterView !== view || journeyAttempt?.attemptId !== attemptId ||
      (journeyAttempt.status !== 'APPROACH' && journeyAttempt.status !== 'RACING')) return;
  // A missing boss cannot be played safely. Leave through the normal abandon
  // path, including when the player dismisses the dialog with Back.
  abortFlightLaunchCinematic();
  cancelMissionStartCountdown();
  runStarted = false;
  const leave = () => {
    if (journeyAttempt?.attemptId === attemptId && monsterView === view) void exitFlightToHub(false, true);
  };
  showFlightDialog('MISSION UNAVAILABLE', 'The boss could not load. Return to Journey and try again.',
    [{ label: 'EXIT TO JOURNEY', run: leave }], leave);
}

async function prepareMonsterMissionIntro(attemptId:string):Promise<void>{
  const view=monsterView;if(!view)return;
  await Promise.all([view.ready,airplane.userData.assetReady]);
  if(monsterView!==view||journeyAttempt?.attemptId!==attemptId||journeyAttempt.status!=='APPROACH'||flightLaunchState!=='pending')return;
  const arrivalIntro=journeyAttempt.missionId===journeyDallas25.id;
  const strikingIntro=journeyAttempt.missionId===journeyDallas20.id;
  const huntingIntro=journeyAttempt.missionId===journeyDallas21.id;
  const showdownIntro=journeyAttempt.missionId===journeyDallas22.id;
  const pursuitIntro=journeyAttempt.missionId===journeyDallas23.id;
  const finalIntro=journeyAttempt.missionId===journeyDallas19.id;
  if(finalIntro)view.prepareHuntingIntro(obstacleBounds,false,true,true);
  if(pursuitIntro)view.prepareHuntingIntro(obstacleBounds,false,true);
  if(huntingIntro)view.prepareHuntingIntro(obstacleBounds);
  if(showdownIntro)view.prepareHuntingIntro(obstacleBounds,true);
  if(strikingIntro)view.prepareStrikingIntro();
  if(arrivalIntro||pursuitIntro||finalIntro){
    const story = new ImageStorySequence(flightGameRoot, finalIntro ? M2_DR_BOSS_STORY : M19_ORIGIN_STORY);
    const storyAudio = finalIntro ? new StoryPlayback('M2', audioManager) : undefined;
    stopMissionStory();
    missionImageStory = story;
    missionStoryAudio = storyAudio;
    drBossStoryLaunch = true;
    // Keep the existing image and scenery preparation. Asset-specific
    // audio loading continues within its cache limits after this deadline.
    let audioDeadline: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();
    if (!finalIntro) missionStoryPreparation = controller;
    const audioReady = Promise.race([
      Promise.all([
        storyAudio?.preload() ?? audioManager.prepareStorySoundtrack(M19_STORY_AUDIO, story.durationMs / 1000, controller.signal).then(soundtrack => {
          if (missionImageStory === story && !controller.signal.aborted) missionDirectedStory = new ImageStoryPlayback(soundtrack, () => audioManager.cinematicStatus().suspended);
          else soundtrack?.dispose();
        }),
        audioManager.prepareStoryHandoff(),
      ]),
      new Promise<void>(resolve => { audioDeadline = setTimeout(() => {
        if (!finalIntro) {
          controller.abort();
          if (missionImageStory === story) missionDirectedStory ??= new ImageStoryPlayback(undefined, () => audioManager.cinematicStatus().suspended);
        }
        resolve();
      }, finalIntro ? 1_500 : 3_500); }),
    ]).finally(() => clearTimeout(audioDeadline));
    const [ready] = await Promise.all([story.prepare(), audioReady]);
    if (missionStoryPreparation === controller) missionStoryPreparation = undefined;
    if (monsterView !== view || journeyAttempt?.attemptId !== attemptId
      || journeyAttempt.status !== 'APPROACH' || flightLaunchState !== 'pending') {
      if (missionImageStory === story) stopMissionStory();
      return;
    }
    if (!ready) stopMissionStory();
  }
  if(arrivalIntro)view.prepareStationaryIntro(obstacleBounds);
  view.setIntroTime(0);
  const path=new CombatMissionIntroPath(view.introRoot,airplane,19,arrivalIntro,strikingIntro,view.introFistPosition,view.introProjectilePosition,huntingIntro||showdownIntro||pursuitIntro||finalIntro,showdownIntro,pursuitIntro||finalIntro,()=>view.introFootstepTime,finalIntro);
  missionCombatIntroPath=path;
  if((arrivalIntro||huntingIntro||showdownIntro||pursuitIntro||finalIntro)&&cityWorld.updateWorldStreaming&&cityWorld.getWorldStreamingStats){
    const deadline=performance.now()+8000,sceneryVelocity=new THREE.Vector3();
    for(;;){
      if(monsterView!==view||journeyAttempt?.attemptId!==attemptId||journeyAttempt.status!=='APPROACH'||flightLaunchState!=='pending'){
        view.setIntroTime(null);return;
      }
      cityWorld.updateWorldStreaming(path.streamingPosition(0),sceneryVelocity);
      const stats=cityWorld.getWorldStreamingStats();
      if(stats&&stats.loadedChunks>0&&stats.missingImmediateCells===0)break;
      if(performance.now()>deadline)throw Error('M19 skyline scenery could not be prepared');
      await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
    }
  }else cityWorld.updateWorldStreaming?.(view.introRoot.position);
  if (!drBossStoryLaunch) audioManager.playTone(60,.9,'triangle',.12,30,0,'impacts','cinematic');
  beginFlightLaunchCinematic();
}

function renderMissionIntroSummary(description?: string): void {
  const slot = journeyAttempt && journeyCategorySlot(journeyAttempt.missionId);
  const detail = slot && (slot.kind === 'bonus' || (slot.categoryId === 'plane-battles' || slot.categoryId === 'territory-missions') && slot.kind === 'main')
    ? missionJourneyDetails.find(mission => mission.id === slot.missionId) : undefined;
  flightLaunchTitle.classList.toggle('is-mission-intro-summary', Boolean(detail));
  if (!detail) return;
  const instructions = description ?? detail.description;
  if (flightLaunchTitle.querySelector('strong') && flightLaunchTitle.textContent === detail.title + instructions.replaceAll('\n', '')) return;
  const heading = document.createElement('strong');
  heading.textContent = detail.title;
  const lines = instructions.split('\n').map(text => {
    const line = document.createElement('span');
    line.textContent = text;
    return line;
  });
  flightLaunchTitle.replaceChildren(heading, ...lines);
}

function beginFlightLaunchCinematic(): void {
  void audioManager.prepareFlightAudio();
  void audioManager.prepareGameplay();
  if (flightLaunchState !== 'pending' || trainingRequested || guidedTutorialActive) return;
  cinematicDirector.clearPresentation();
  flightLaunchState = 'active';
  if (missionSharpshooterIntro && journeyAttempt?.missionId === journeyDallasSharpshooter01.id) applyMissionFocus(journeyAttempt);
  flightLaunchTitle.classList.toggle('is-story-continuation', journeyAttempt?.missionId === journeyDallas23.id || journeyAttempt?.missionId === journeyDallas19.id);
  flightLaunchTitle.classList.toggle('is-ring-mission-info', [journeyDallas01, journeyDallas03, journeyDallas04, journeyDallas05, journeyDallas06].some(mission => mission.id === journeyAttempt?.missionId));
  flightLaunchTitle.classList.toggle('is-m3-instructions', journeyAttempt?.missionId === journeyDallas19.id || journeyAttempt?.missionId === journeyDallas23.id || journeyAttempt?.missionId === journeyDallasMostWantedSurvival01.id || journeyAttempt?.missionId === journeyDallas18.id || journeyAttempt?.missionId === journeyDallas17.id || Boolean(journeyAttempt && journeyCompetitiveCaptureMission(journeyAttempt.missionId)) || journeyAttempt?.missionId === journeyDallas16.id || journeyAttempt?.missionId === journeyDallasTerritoryDefense01.id || journeyAttempt?.missionId === journeyDallasTwinHunters01.id || journeyAttempt?.missionId === journeyDallas13.id || journeyAttempt?.missionId === journeyDallas14.id || journeyAttempt?.missionId === journeyDallasAirportHop01.id);
  if (missionOneIntroPath || missionTwoIntroPath || missionThreeIntroPath || missionFourIntroPath || missionFiveIntroPath || missionSixIntroPath || missionCoinHuntIntro || missionSharpshooterIntro || missionAirportHopIntro || missionCaptureIntroPath || missionCombatIntroPath) {
    flightLaunchTitle.classList.add('is-golden-gates');
    flightLaunchTitle.classList.add('is-runway-gates');
    flightLaunchTitle.innerHTML = missionCoinHuntIntro ? '' : missionSharpshooterIntro ? `<span>• ${missionJourneyDetails.find(mission => mission.id === journeyAttempt?.missionId)!.description}</span>` : missionAirportHopIntro ? missionJourneyDetails.find(mission => mission.id === journeyDallasAirportHop01.id)!.description.split('\n').map(line => `<span>• ${line}</span>`).join('') : missionCaptureIntroPath ? `<span>${journeyAttempt?.missionId === journeyDallasCapture01.id || (journeyAttempt && journeyCompetitiveCaptureMission(journeyAttempt.missionId)) ? '• ' : ''}${missionCaptureIntroPath.text(0)}</span>` : missionCombatIntroPath
      ? missionCombatIntroPath.missionNumber === 19 ? journeyAttempt?.missionId===journeyDallas19.id?'<span>FINAL MONSTER BATTLE · DEFEAT THE MONSTER</span>':journeyAttempt?.missionId===journeyDallas25.id?'<span>DR. BOSS · DEFEAT THE MONSTER</span>':'<span>ASHEN WARLORD · DESTROY THE BOSS</span>'
        : missionCombatIntroPath.missionNumber === 26 ? `<span>• ${missionJourneyDetails.find(mission=>mission.id===journeyDallasMostWantedSurvival01.id)!.description}</span>`
        : missionCombatIntroPath.missionNumber === 15 ? missionJourneyDetails.find(mission=>mission.id===journeyDallasTwinHunters01.id)!.description.split('\n').map(line=>`<span>• ${line}</span>`).join('')
        : missionCombatIntroPath.missionNumber === 7 ? `${missionJourneyDetails.find(mission => mission.id === journeyDallas13.id)!.description.split('\n').map(line => `<span>• ${line}</span>`).join('')}`
        : missionCombatIntroPath.missionNumber === 8 ? missionJourneyDetails.find(mission => mission.id === journeyDallas14.id)!.description.split('\n').map(line => `<span>• ${line}</span>`).join('')
        : missionCombatIntroPath.missionNumber === 10 ? missionJourneyDetails.find(mission => mission.id === journeyDallas16.id)!.description.split('\n').map(line => `<span>• ${line}</span>`).join('')
          : missionCombatIntroPath.missionNumber === 11 ? missionJourneyDetails.find(mission => mission.id === journeyDallas17.id)!.description.split('\n').map(line => `<span>• ${line}</span>`).join('')
          : missionCombatIntroPath.missionNumber === 12 ? missionJourneyDetails.find(mission => mission.id === journeyDallas18.id)!.description.split('\n').map(line => `<span>• ${line}</span>`).join('')
          : '<span>Find And Shoot Down NIGHTOWL Plane Before Time Runs Out.</span>'
      : journeyAttempt?.missionId === journeyDallas01.id ? `<span>• ${missionJourneyDetails.find(mission => mission.id === journeyDallas01.id)!.description}</span>` : journeyAttempt?.missionId === journeyDallas03.id ? `<span>• ${missionJourneyDetails.find(mission => mission.id === journeyDallas03.id)!.description}</span>` : journeyAttempt?.missionId === journeyDallas04.id ? `<span>• ${missionJourneyDetails.find(mission => mission.id === journeyDallas04.id)!.description}</span>` : journeyAttempt?.missionId === journeyDallas05.id ? `<span>• ${missionJourneyDetails.find(mission => mission.id === journeyDallas05.id)!.description}</span>` : journeyAttempt?.missionId === journeyDallas06.id ? `<span>• ${missionJourneyDetails.find(mission => mission.id === journeyDallas06.id)!.description}</span>` : '<span>Fly through 10 Golden Gates before time runs out.</span>';
    renderMissionIntroSummary();
    flightLaunchTitle.classList.toggle('is-monster-arrival',Boolean(missionCombatIntroPath?.arrivalIntro||missionCombatIntroPath?.strikingIntro||missionCombatIntroPath?.huntingIntro));
    if(missionCombatIntroPath?.arrivalIntro)flightLaunchTitle.textContent=m19IntroText(0);
    if(missionCombatIntroPath?.strikingIntro)flightLaunchTitle.textContent=m20IntroText(0);
    if(missionCombatIntroPath?.pursuitIntro || missionCombatIntroPath?.finalIntro){
      flightLaunchTitle.classList.remove('is-monster-arrival');
      flightLaunchTitle.textContent='';
    }else if(missionCombatIntroPath?.huntingIntro){
      flightLaunchTitle.textContent=missionCombatIntroPath.showdownIntro?m22IntroText(0):m21IntroText(0);
    }
    flightGameRoot.classList.add('golden-gates-intro');
  }
  m19StoryOffsetMs=missionImageStory?.durationMs??0;
  m19IntroSceneryCut=0;m19IntroSceneryWait=undefined;
  flightLaunchStartedAt = performance.now();
  flightLaunchSkipStartedAt = undefined;
  flightLaunchEngineLift = 0;
  runStarted = false;
  resetFlightLaunchInput();
  resetCameraPointers();
  cameraOrbitBlend = 0;
  cameraOrbitRecenterAt = null;
  cameraRelativeOffsetInitialized = false;
  flightGameRoot.classList.remove('launch-cinematic-pending');
  flightGameRoot.classList.add('launch-cinematic-active');
  flightGameRoot.style.setProperty('--launch-hud-fade-duration', '500ms');
  document.body.style.setProperty('--launch-hud-fade-duration', '500ms');
  document.body.classList.remove('launch-cinematic-pending');
  document.body.classList.add('launch-cinematic-active');
  flightLaunchTitle.classList.toggle('is-visible',!missionImageStory&&Boolean(flightLaunchTitle.textContent));
  drBossCameraFrame = undefined;
  drBossHandoffPlayed = false;
  if (missionImageStory) missionImageStory.update(missionStoryAudio?.advance(flightLaunchStartedAt) ?? 0);
  missionDirectedStory?.setPaused(journeyPaused);
  // Giant Battle arrivals own the controls once their separate scene starts.
  missionIntroSkip.hidden = !(transportView?.arrivalActive || journeyMode && journeyAttempt && !missionStartCountdownWaitingForTransport);
  setFlightLaunchChrome(0);
  if (!missionImageStory && (missionOneIntroPath || missionTwoIntroPath || missionThreeIntroPath || missionFourIntroPath || missionFiveIntroPath || missionSixIntroPath || missionCoinHuntIntro || missionSharpshooterIntro || missionAirportHopIntro || missionCaptureIntroPath || missionCombatIntroPath) && matchMedia('(prefers-reduced-motion: reduce)').matches) completeFlightLaunchCinematic();
}

function clearFlightLaunchPresentation(): void {
  audioManager.cancelAudioScope('cinematic');
  stopMissionStory();m19StoryOffsetMs=0;drBossStoryLaunch=false;
  m19IntroSceneryCut=0;m19IntroSceneryWait=undefined;
  monsterView?.setIntroTime(null);
  journeyGates?.setCoursePreview(false);
  missionOneIntroPath = undefined;
  missionTwoIntroPath = undefined;
  missionThreeIntroPath = undefined;
  missionFourIntroPath = undefined;
  missionFiveIntroPath = undefined;
  missionSixIntroPath = undefined;
  missionCoinHuntIntro=false;coinHuntIntro=undefined;coinTrailView?.restoreCounter();
  flightGameRoot.classList.remove('coin-hunt-intro','coin-hunt-intro-details');
  const endedTargetOneIntro = missionSharpshooterIntro && journeyAttempt?.missionId === journeyDallasSharpshooter01.id;
  missionSharpshooterIntro = false;
  if (endedTargetOneIntro) applyMissionFocus(journeyAttempt);
  sharpshooterIntroPresentation?.dispose();sharpshooterIntroPresentation=undefined;
  flightGameRoot.classList.remove('sharpshooter-intro', 'sharpshooter-aim-intro');
  missionAirportHopIntro = false;
  missionAirportHopPresentation?.dispose();
  missionAirportHopPresentation = undefined;
  missionCaptureIntroPath = undefined;
  territoryWallMaterial.uniforms.overview.value = 0;
  territoryBorderRefreshAt = 0;
  missionCombatIntroPath = undefined;
  clearMissionCombatIntroAircraft();
  flightLaunchEngineLift = 0;
  resetFlightLaunchInput();
  cameraOrbitBlend = 0;
  cameraOrbitRecenterAt = null;
  cameraRelativeOffsetInitialized = false;
  flightLaunchTitle.classList.remove('is-visible','is-monster-arrival','is-ring-mission-info','is-mission-intro-summary','is-story-continuation');
  if (!transportView?.arrivalActive) missionIntroSkip.hidden = true;
  flightGameRoot.classList.remove('golden-gates-intro', 'airport-hop-intro', 'capture-intro-row', 'twin-hunters-intro', 'territory-defense-intro');
  if (journeyAttempt?.missionId === journeyDallasCapture01.id) updateTerritoryPanel();
  else if((journeyAttempt && journeyCompetitiveCaptureMission(journeyAttempt.missionId)))refreshTerritoryBorders();
  flightGameRoot.style.removeProperty('--golden-gates-wipe-opacity');
  flightGameRoot.classList.remove('launch-cinematic-pending', 'launch-cinematic-active', 'launch-cinematic-handoff');
  flightGameRoot.style.removeProperty('--launch-hud-opacity');
  flightGameRoot.style.removeProperty('--launch-hud-fade-duration');
  document.body.style.removeProperty('--launch-hud-opacity');
  document.body.style.removeProperty('--launch-hud-fade-duration');
  document.body.classList.remove('launch-cinematic-pending', 'launch-cinematic-active');
}

function completeFlightLaunchCinematic(): void {
  if (flightLaunchState !== 'active') return;
  const wasGoldenGateIntro = Boolean(missionOneIntroPath || missionTwoIntroPath || missionThreeIntroPath || missionFourIntroPath || missionFiveIntroPath || missionSixIntroPath || missionCoinHuntIntro || missionSharpshooterIntro || missionAirportHopIntro || missionCaptureIntroPath || missionCombatIntroPath);
  flightLaunchState = 'complete';
  clearFlightLaunchPresentation();
  runStarted = !missionStartCountdownPending;
  if (missionStartCountdownPending) beginMissionStartCountdown();
  if (wasGoldenGateIntro) sendLocalState();
  offerDallasPracticeSuggestion(serverProfile);
}

function abortFlightLaunchCinematic(): void {
  if (flightLaunchState === 'pending') { cancelPendingFlightLaunch(); return; }
  if (flightLaunchState !== 'active') return;
  flightLaunchState = 'disabled';
  clearFlightLaunchPresentation();
  runStarted = false;
}

function cancelPendingFlightLaunch(): void {
  if (flightLaunchState !== 'pending') return;
  audioManager.cancelAudioScope('cinematic');
  flightLaunchState = 'disabled';
  stopMissionStory();m19StoryOffsetMs=0;drBossStoryLaunch=false;
  if(missionCombatIntroPath?.arrivalIntro||missionCombatIntroPath?.strikingIntro||missionCombatIntroPath?.huntingIntro){monsterView?.setIntroTime(null);missionCombatIntroPath=undefined;flightLaunchTitle.classList.remove('is-visible','is-monster-arrival');}
  clearMissionCombatIntroAircraft();
  flightGameRoot.classList.remove('launch-cinematic-pending');
  document.body.classList.remove('launch-cinematic-pending');
}

// Consume canvas taps and Back during missions without dismissing the intro.
function skipNonMissionLaunch(): void {
  if (!journeyMode) requestFlightLaunchSkip();
}

function requestFlightLaunchSkip(): void {
  flightGameRoot.classList.remove('capture-intro-row');
  if (missionCaptureIntroPath) updateTerritoryPanel(false);
  if (flightLaunchState !== 'active' || flightLaunchSkipStartedAt !== undefined) return;
  const now = performance.now();
  if (missionIntroSkip.hidden && now - flightLaunchStartedAt < FLIGHT_LAUNCH_MIN_SKIP_MS) return;
  audioManager.cancelAudioScope('cinematic');
  missionStoryAudio?.dispose();
  missionStoryAudio = undefined;
  if (missionDirectedStory) stopMissionStory();
  flightLaunchSkipStartedAt = now;
  if(missionCombatIntroPath?.arrivalIntro||missionCombatIntroPath?.strikingIntro||missionCombatIntroPath?.huntingIntro)m19IntroSceneryWait=undefined;
  flightLaunchSkipPosition.copy(camera.position);
  flightLaunchSkipTarget.copy(flightLaunchCurrentTarget);
  flightLaunchSkipFov = camera.fov;
  flightLaunchTitle.classList.remove('is-visible');
  missionIntroSkip.hidden = true;
  flightGameRoot.style.setProperty('--launch-hud-fade-duration', `${FLIGHT_LAUNCH_SKIP_BLEND_MS}ms`);
  document.body.style.setProperty('--launch-hud-fade-duration', `${FLIGHT_LAUNCH_SKIP_BLEND_MS}ms`);
  setFlightLaunchChrome(missionOneIntroPath || missionTwoIntroPath || missionThreeIntroPath || missionFourIntroPath || missionFiveIntroPath || missionSixIntroPath || missionCoinHuntIntro || missionSharpshooterIntro || missionAirportHopIntro || missionCaptureIntroPath || missionCombatIntroPath ? 0 : 1);
}

function applyFlightLaunchCamera(chasePosition: THREE.Vector3, chaseTarget: THREE.Vector3, chaseFov: number): boolean {
  if (flightLaunchState !== 'active') return false;
  if (missionOneIntroPath || missionTwoIntroPath || missionThreeIntroPath || missionFourIntroPath || missionFiveIntroPath || missionSixIntroPath || missionSharpshooterIntro) missionOnePreviewChaseFov = chaseFov;
  const now = performance.now();
  if (missionDirectedStory) {
    const story = missionImageStory;
    const elapsed = story && !story.failed ? missionDirectedStory.advance(now) : m19StoryOffsetMs;
    if (story && elapsed < m19StoryOffsetMs && story.update(elapsed)) {
      flightLaunchTitle.classList.remove('is-visible');
      setFlightLaunchChrome(0);
      return true;
    }
    if (missionCombatIntroPath?.pursuitIntro) {
      drBossCameraFrame = now;
      // The soundtrack clocks the photos. Start the city sequence at its own zero.
      missionDirectedStory.dispose();
      missionDirectedStory = undefined;
      if (!story || story.failed) { stopMissionStory(); m19StoryOffsetMs = 0; }
      flightLaunchStartedAt = now - m19StoryOffsetMs;
      audioManager.setScenePaused(journeyPaused || trainingPaused || document.hidden);
    } else {
      requestFlightLaunchSkip();
    }
  }
  if(missionCoinHuntIntro && journeyAttempt?.coinHunt){
    const elapsed=now-flightLaunchStartedAt;
    const handoff=THREE.MathUtils.smoothstep(flightLaunchSkipStartedAt!==undefined
      ?(now-flightLaunchSkipStartedAt)/FLIGHT_LAUNCH_SKIP_BLEND_MS:(elapsed-11_000)/1000,0,1);
    coinHuntIntro??=new CoinHuntIntro();
    coinHuntIntro.sample(elapsed,handoff,journeyAttempt.coinHunt.altitude,camera,chasePosition,chaseTarget,chaseFov);
    flightLaunchCurrentTarget.copy(coinHuntIntro.target);
    flightLaunchTitle.classList.toggle('is-visible',handoff<.5);
    flightGameRoot.classList.add('coin-hunt-intro-details');
    if(elapsed>=6500&&flightLaunchSkipStartedAt===undefined)coinTrailView?.demonstrate();
    if(handoff>=1)completeFlightLaunchCinematic();
    return true;
  }
  if (missionSharpshooterIntro) {
    const elapsed=now-flightLaunchStartedAt;
    const handoff=THREE.MathUtils.smoothstep(flightLaunchSkipStartedAt!==undefined
      ?(now-flightLaunchSkipStartedAt)/FLIGHT_LAUNCH_SKIP_BLEND_MS:(elapsed-11_000)/1_000,0,1);
    sharpshooterIntroPresentation??=new SharpshooterIntro(scene,
      Array.from(sharpshooterViews.values(),view=>view.root.position),journeyDallasSharpshooter01.targetRadius,flightGameRoot);
    sharpshooterIntroPresentation.sample(elapsed,handoff,camera,airplane,chasePosition,chaseTarget,chaseFov,
      point=>spawnFlash(impactFlashes,impactFlashPool,point,.22,24),window.innerHeight);
    flightLaunchCurrentTarget.copy(sharpshooterIntroPresentation.cameraTarget);
    const text=`• ${journeySharpshooterMission(journeyAttempt?.missionId)!.objective}`;
    if(flightLaunchTitle.firstElementChild?.textContent!==text)
      flightLaunchTitle.replaceChildren(Object.assign(document.createElement('span'),{textContent:text}));
    flightLaunchTitle.classList.toggle('is-visible',handoff<.5);
    flightGameRoot.classList.toggle('sharpshooter-aim-intro',Boolean(sharpshooterIntroPresentation.aiming)&&handoff===0);
    flightGameRoot.classList.toggle('sharpshooter-intro',handoff<1);
    if(handoff>=1)completeFlightLaunchCinematic();
    return true;
  }
  if (missionAirportHopIntro) {
    const elapsed = now - flightLaunchStartedAt;
    const skipped = flightLaunchSkipStartedAt !== undefined;
    const handoff = THREE.MathUtils.smoothstep(skipped
      ? (now - flightLaunchSkipStartedAt!) / FLIGHT_LAUNCH_SKIP_BLEND_MS
      : (elapsed - 10_500) / 1_500, 0, 1);
    missionAirportHopPresentation?.sample(elapsed, camera.position, flightLaunchCurrentTarget,
      chasePosition, chaseTarget, camera.aspect, handoff);
    camera.lookAt(flightLaunchCurrentTarget);
    const fov = THREE.MathUtils.lerp(58, chaseFov, handoff);
    if (Math.abs(camera.fov - fov) >= .01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    missionAirportHopPresentation?.update(camera, handoff);
    flightLaunchTitle.classList.toggle('is-visible', handoff < .5);
    if (handoff >= 1) completeFlightLaunchCinematic();
    return true;
  }
  const runwayGateIntroPath = missionOneIntroPath ?? missionTwoIntroPath ?? missionThreeIntroPath ?? missionFourIntroPath ?? missionFiveIntroPath ?? missionSixIntroPath ?? missionCaptureIntroPath ?? missionCombatIntroPath;
  if (runwayGateIntroPath) {
    const sweepMs = missionCaptureIntroPath ? missionCaptureIntroPath.sweepMs : missionCombatIntroPath ? missionCombatIntroPath.sweepMs : MISSION_ONE_INTRO_SWEEP_MS;
    const durationMs = missionCaptureIntroPath ? missionCaptureIntroPath.durationMs : missionCombatIntroPath ? missionCombatIntroPath.durationMs : MISSION_ONE_INTRO_DURATION_MS;
    let elapsed = now - flightLaunchStartedAt;
    const skipped = flightLaunchSkipStartedAt !== undefined;
    if (drBossStoryLaunch && !skipped) {
      const status = audioManager.cinematicStatus();
      const frameGap = drBossCameraFrame === undefined ? 0 : now - drBossCameraFrame;
      drBossCameraFrame = now;
      if (missionImageStory && missionStoryAudio) {
        if (missionImageStory.failed) {
          stopMissionStory();
          m19StoryOffsetMs = 0;
          flightLaunchStartedAt = now;
          elapsed = 0;
        } else {
          const photoElapsed = missionStoryAudio.advance(now);
          if (photoElapsed < m19StoryOffsetMs) {
            missionImageStory.update(photoElapsed);
            // Also keep world streaming on the photo side of the runway cut.
            flightLaunchStartedAt = now - photoElapsed;
            monsterView?.setIntroTime(0);
            flightLaunchTitle.classList.remove('is-visible');
            setFlightLaunchChrome(0);
            return true;
          }
          missionStoryAudio.dispose();
          missionStoryAudio = undefined;
          void audioManager.prepareStoryHandoff();
          void audioManager.prepareFlightAudio();
          void audioManager.prepareGameplay();
          if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
            completeFlightLaunchCinematic();
            return true;
          }
          missionImageStory.fadeOut();
          flightLaunchStartedAt = now - m19StoryOffsetMs;
          elapsed = m19StoryOffsetMs;
        }
      } else if (status.suspended || frameGap > 250) {
        flightLaunchStartedAt += frameGap;
        elapsed -= frameGap;
        if (status.suspended) return true;
      }
      if (missionImageStory) {
        const fadeElapsed = elapsed - m19StoryOffsetMs;
        const fadeMs = missionCombatIntroPath?.finalIntro ? M24_INTRO_PHOTO_DISSOLVE_MS : IMAGE_STORY_FADE_MS;
        if (fadeElapsed >= fadeMs) stopMissionStory();
        else missionImageStory.fadeOut(fadeElapsed, fadeMs);
      }
    }
    elapsed=Math.max(0,elapsed-m19StoryOffsetMs);
    flightGameRoot.classList.toggle('capture-intro-row', Boolean(missionCaptureIntroPath && !skipped && missionCaptureIntroPath.showsCaptureRow(elapsed)));
    if (missionCaptureIntroPath && !skipped) {
      updateTerritoryPanel();
      const text = missionCaptureIntroPath.text(elapsed);
      if (flightLaunchTitle.classList.contains('is-mission-intro-summary')) {
        renderMissionIntroSummary(missionCaptureIntroPath.sequence ? text : undefined);
      } else if (!missionCaptureIntroPath.sequence) {
        if (!flightLaunchTitle.querySelector('.capture-intro-instructions')) {
          const list = document.createElement('ul');
          list.className = 'capture-intro-instructions';
          const lines = text.split('\n');
          for (const line of lines) {
            const item = document.createElement('li');
            item.textContent = line;
            list.append(item);
          }
          flightLaunchTitle.replaceChildren(list);
        }
      } else {
        setMissionInstructions(flightLaunchTitle, text.split('\n').map(line=>`• ${line}`).join('\n'));
      }
    }
    const drBossRunwayGlide=missionCombatIntroPath?.pursuitIntro;
    const huntingTiming=missionCombatIntroPath?.finalIntro?M24_INTRO:drBossRunwayGlide?M23_INTRO:M21_INTRO;
    if((missionCombatIntroPath?.arrivalIntro||missionCombatIntroPath?.strikingIntro||missionCombatIntroPath?.huntingIntro)&&!skipped){
      const runwaySceneryAt=1000*(drBossRunwayGlide?huntingTiming.handoff:huntingTiming.runway);
      const cut=missionCombatIntroPath.huntingIntro?(elapsed>=runwaySceneryAt&&m19IntroSceneryCut<runwaySceneryAt?runwaySceneryAt:0):missionCombatIntroPath.strikingIntro?(elapsed>=23000&&m19IntroSceneryCut<23000?23000:0):elapsed>=14000&&m19IntroSceneryCut<14000?14000:elapsed>=4000&&m19IntroSceneryCut<4000?4000:0;
      if(cut){
        if(!m19IntroSceneryReady(missionCombatIntroPath.streamingPosition(cut),now)){
          if(flightLaunchState!=='active')return true;
          flightLaunchStartedAt=now-m19StoryOffsetMs-cut;elapsed=cut;
        }else m19IntroSceneryCut=cut;
      }
    }
    if(missionCombatIntroPath?.missionNumber===26){
      setMissionInstructions(flightLaunchTitle,`• ${missionJourneyDetails.find(mission=>mission.id===journeyDallasMostWantedSurvival01.id)!.description}`);
    } else if (missionCombatIntroPath?.missionNumber === 15 && !flightLaunchTitle.classList.contains('is-mission-intro-summary')) {
      setMissionInstructions(flightLaunchTitle,missionJourneyDetails.find(mission=>mission.id===journeyDallasTwinHunters01.id)!.description.split('\n').map(line=>`• ${line}`).join('\n'));
    } else if(missionCombatIntroPath?.missionNumber===19){
      if(!skipped||!(missionCombatIntroPath.arrivalIntro||missionCombatIntroPath.strikingIntro||missionCombatIntroPath.huntingIntro))monsterView?.setIntroTime(missionCombatIntroPath.arrivalIntro||missionCombatIntroPath.strikingIntro||missionCombatIntroPath.huntingIntro?elapsed/1000:elapsed<6000?elapsed/1000:null);
      if(missionCombatIntroPath.pursuitIntro || missionCombatIntroPath.finalIntro){
        flightLaunchTitle.classList.remove('is-visible');
      } else if(missionCombatIntroPath.arrivalIntro||missionCombatIntroPath.strikingIntro||missionCombatIntroPath.huntingIntro){
        const text=missionCombatIntroPath.huntingIntro?(missionCombatIntroPath.showdownIntro?m22IntroText(elapsed/1000):m21IntroText(elapsed/1000)):missionCombatIntroPath.strikingIntro?m20IntroText(elapsed/1000):m19IntroText(elapsed/1000);
        if(flightLaunchTitle.textContent!==text){
          flightLaunchTitle.textContent=text;
          if(!drBossStoryLaunch&&!skipped&&elapsed>=(missionCombatIntroPath.huntingIntro?M21_INTRO.runway:missionCombatIntroPath.strikingIntro?M20_INTRO.runway:M19_INTRO.monsterEnd)*1000&&text)audioManager.playTone(440,.4,'triangle',.07,220,0,'impacts','cinematic');
          if(flightLaunchSkipStartedAt===undefined)flightLaunchTitle.classList.toggle('is-visible',Boolean(text));
        }
      }
    }
    let transition = skipped ? (now - flightLaunchSkipStartedAt!) / FLIGHT_LAUNCH_SKIP_BLEND_MS : 0;
    if(skipped&&(missionCombatIntroPath?.arrivalIntro||missionCombatIntroPath?.strikingIntro||missionCombatIntroPath?.huntingIntro)&&transition>=.5&&!m19IntroSceneryReady(airplane.position,now)){
      if(flightLaunchState!=='active')return true;
      flightLaunchSkipStartedAt=now-FLIGHT_LAUNCH_SKIP_BLEND_MS*.5;transition=.5;
    }
    const cutToChase = skipped ? transition >= .5 : elapsed >= (missionCaptureIntroPath||missionCombatIntroPath?.arrivalIntro||missionCombatIntroPath?.strikingIntro||missionCombatIntroPath?.huntingIntro?durationMs:sweepMs + 500);
    const wipe = skipped ? transition < .5 ? transition * 2 : (1 - transition) * 2
      : missionCaptureIntroPath ? 0
      : missionCombatIntroPath ? missionCombatIntroPath.wipe(elapsed)
      : elapsed < sweepMs ? 0
      : elapsed < sweepMs + 500 ? (elapsed - sweepMs) / 500
      : (durationMs - elapsed) / 500;
    flightGameRoot.style.setProperty('--golden-gates-wipe-opacity', String(THREE.MathUtils.clamp(wipe, 0, 1)));
    if (cutToChase) {
      if(skipped&&(missionCombatIntroPath?.arrivalIntro||missionCombatIntroPath?.strikingIntro||missionCombatIntroPath?.huntingIntro)){stopMissionStory();monsterView?.setIntroTime(null);}
      camera.position.copy(chasePosition);
      flightLaunchCurrentTarget.copy(chaseTarget);
    } else if (skipped) {
      camera.position.copy(flightLaunchSkipPosition);
      flightLaunchCurrentTarget.copy(flightLaunchSkipTarget);
    } else {
      if (missionCaptureIntroPath) missionCaptureIntroPath.sample(elapsed, camera.position, flightLaunchCurrentTarget, chasePosition, chaseTarget, camera.aspect);
      else runwayGateIntroPath.sample(elapsed, camera.position, flightLaunchCurrentTarget, chasePosition, chaseTarget);
    }
    camera.lookAt(flightLaunchCurrentTarget);
    const fov = cutToChase ? chaseFov : runwayGateIntroPath.fov(elapsed, chaseFov);
    if (Math.abs(camera.fov - fov) >= .01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    const runwayAudioAt = missionCombatIntroPath?.finalIntro ? M24_INTRO.runwayAudio * 1000
      : missionCombatIntroPath?.huntingIntro ? huntingTiming.runway * 1000 : 14_000;
    if (drBossStoryLaunch && !skipped && !drBossHandoffPlayed && elapsed >= runwayAudioAt
      && (drBossRunwayGlide || m19IntroSceneryCut >= runwayAudioAt)) {
      drBossHandoffPlayed = true;
      const remaining = (durationMs - elapsed) / 1000;
      if (remaining > 0) audioManager.startCinematicCue(gameplayStoryHandoff(remaining), 0, 'cinematic');
    }
    if(missionCombatIntroPath?.huntingIntro)flightLaunchEngineLift=elapsed>=runwayAudioAt?.14*(1-THREE.MathUtils.smoothstep(elapsed/1000,huntingTiming.handoff,huntingTiming.duration)):0;
    if(missionCombatIntroPath?.finalIntro)flightLaunchEngineLift*=THREE.MathUtils.smoothstep(elapsed,runwayAudioAt,runwayAudioAt+1000);
    if(missionCombatIntroPath?.strikingIntro)flightLaunchEngineLift=elapsed>=23000?.14*(1-THREE.MathUtils.smoothstep(elapsed/1000,M20_INTRO.handoff,M20_INTRO.duration)):0;
    if(missionCombatIntroPath?.arrivalIntro)flightLaunchEngineLift=elapsed>=14000?.14*(1-THREE.MathUtils.smoothstep(elapsed/1000,M19_INTRO.handoff,M19_INTRO.duration)):0;
    setFlightLaunchChrome(missionCombatIntroPath?.huntingIntro&&!skipped?THREE.MathUtils.smoothstep(elapsed/1000,huntingTiming.handoff,huntingTiming.duration):missionCombatIntroPath?.strikingIntro&&!skipped?THREE.MathUtils.smoothstep(elapsed/1000,M20_INTRO.handoff,M20_INTRO.duration):missionCombatIntroPath?.arrivalIntro&&!skipped?THREE.MathUtils.smoothstep(elapsed/1000,M19_INTRO.handoff,M19_INTRO.duration):cutToChase ? 1 : 0);
    if (cutToChase && (!missionCaptureIntroPath || skipped)) {
      flightLaunchTitle.classList.remove('is-visible');
      missionIntroSkip.hidden = true;
    }
    if (skipped ? transition >= 1 : elapsed >= durationMs) completeFlightLaunchCinematic();
    return true;
  }
  if (flightLaunchSkipStartedAt !== undefined) {
    const skipProgress = smoothstep01((now - flightLaunchSkipStartedAt) / FLIGHT_LAUNCH_SKIP_BLEND_MS);
    camera.position.lerpVectors(flightLaunchSkipPosition, chasePosition, skipProgress);
    flightLaunchCurrentTarget.lerpVectors(flightLaunchSkipTarget, chaseTarget, skipProgress);
    camera.lookAt(flightLaunchCurrentTarget);
    const skipFov = THREE.MathUtils.lerp(flightLaunchSkipFov, chaseFov, skipProgress);
    if (Math.abs(camera.fov - skipFov) >= 0.01) {
      camera.fov = skipFov;
      camera.updateProjectionMatrix();
    }
    setFlightLaunchChrome(skipProgress);
    flightLaunchEngineLift = (1 - skipProgress) * 0.42;
    if (skipProgress >= 1) completeFlightLaunchCinematic();
    return true;
  }

  const elapsed = now - flightLaunchStartedAt;
  const progress = flightLaunchProgress(elapsed);
  const cinematicFov = 50;
  const horizontalHalfFov = Math.atan(Math.tan(THREE.MathUtils.degToRad(cinematicFov) * 0.5) * camera.aspect);
  const visualSpan = Math.max(cameraFrameSize.x, cameraFrameSize.z * 0.9, 4);
  const radius = Math.max(defaultChaseDistance * 0.86, visualSpan / (2 * 0.44 * Math.tan(horizontalHalfFov)));
  const orbitAngle = THREE.MathUtils.lerp(2.34, 0.32, progress.sweep);
  flightLaunchOrbitPosition.set(
    Math.sin(orbitAngle) * radius,
    Math.max(2.1, cameraFrameSize.y * 0.38),
    Math.cos(orbitAngle) * radius,
  ).applyQuaternion(airplane.quaternion).add(airplane.position);
  flightLaunchOrbitPosition.y = Math.max(
    flightLaunchOrbitPosition.y,
    groundPlaneY(flightLaunchOrbitPosition.x, flightLaunchOrbitPosition.z) + 1.7,
  );
  flightLaunchOrbitTarget.set(0, Math.max(1.25, cameraFrameSize.y * 0.32), 0)
    .applyQuaternion(airplane.quaternion).add(airplane.position);
  camera.position.lerpVectors(flightLaunchOrbitPosition, chasePosition, progress.handoff);
  flightLaunchCurrentTarget.lerpVectors(flightLaunchOrbitTarget, chaseTarget, progress.handoff);
  camera.lookAt(flightLaunchCurrentTarget);
  const launchFov = THREE.MathUtils.lerp(cinematicFov, chaseFov, progress.handoff);
  if (Math.abs(camera.fov - launchFov) >= 0.01) {
    camera.fov = launchFov;
    camera.updateProjectionMatrix();
  }
  setFlightLaunchChrome(progress.hudOpacity);
  flightLaunchTitle.classList.toggle('is-visible', elapsed < 1_050);
  flightLaunchEngineLift = THREE.MathUtils.lerp(0.08, 0.46, smoothstep01(elapsed / 1_500)) * (1 - progress.handoff * 0.2);
  if (progress.complete) completeFlightLaunchCinematic();
  return true;
}
const speedElement = document.querySelector<HTMLSpanElement>('#speed')!;
const fighterTrialIndicator = document.querySelector<HTMLDivElement>('#fighter-trial-indicator')!;
const landingSpeedCueElement = document.querySelector<HTMLDivElement>('#landing-speed-cue')!;
const landingStatus = { speedSafe: true, descentSafe: true, bankSafe: true, pitchSafe: true, alignmentSafe: true, bankAngle: 0, headingError: 0, reason: '', rough: false };
let lastLandingResult: { airportId: string; quality: number; grade: string; at: number } | undefined;

type NetworkTransform = {
  position: { x: number; y: number; z: number };
  altitudeMeters?: number;
  rotation: { x: number; y: number; z: number };
  aircraftType: AircraftType;
  cityId: CityId;
  displayName?: string;
  lifeState?: PlayerLifeState;
  isBot?: boolean;
  botPersonality?: 'explorer' | 'racer' | 'hunter' | 'casual';
  boostActive?: boolean;
  health?: number;
  maxHealth?: number;
  equippedCosmetics?: Record<string, string>;
  rearGuardEscort?: boolean;
  hunterFlight?: boolean;
  velocity?: NetworkVector;
  serverNow?: number;
};

type NetworkPlayer = NetworkTransform & { playerId: string };
type PlayerLifeState = 'alive' | 'destroyed' | 'respawning';

function applyEscortPaint(root: THREE.Group, player: NetworkTransform): void {
  applyReinforcementEscortPaint(root, player.aircraftType, journeyDallas08.escortScale, player.equippedCosmetics ?? {});
}

type LeaderboardPlayer = HumanRosterEntry & {
  cityId: CityId;
  entityType: EntityType;
  isBot: boolean;
  aircraftType: AircraftType;
  lifeState: PlayerLifeState;
  position: NetworkVector;
};

function updateHumanRosterStatus(playerId: string, status: HumanRosterEntry['status']): void {
  const player = cityHumanRoster.get(playerId);
  if (!player || player.status === status) return;
  player.status = status;
  playersPanel.update([...cityHumanRoster.values()], localPlayerId, ownedTerritoriesForPlayer);
}

function humanHasActiveAircraft(player: HumanRosterEntry): boolean {
  return player.status === 'flying' || player.status === 'onGround' || player.status === 'spawnSafe';
}

type NetworkVector = { x: number; y: number; z: number };
type ProjectileMode = 'ballistic';
type NetworkHeatState = { playerId: string; value: number; level: number; multiplier: number; levelChanged?: boolean };
type DynamicEventType = 'skyRush' | 'supplyDrop' | 'emergencyEscort' | 'cargoConvoy' | 'riskZone' | 'mostWanted' | 'aceIntercept' | 'vipEscort' | 'goldenSkyRun' | 'cityEmergency' | 'stormLanding' | 'fogApproach' | 'cargoRush' | 'soloAirportSprint';
type DynamicEventLifecycle = 'available' | 'active' | 'completed' | 'failed' | 'cooldown';
type NetworkCityEvent = {
  id: string;
  cityId: CityId;
  eventType: DynamicEventType;
  lifecycle: DynamicEventLifecycle;
  name: string;
  objective: NetworkVector;
  route: NetworkVector[];
  activeAt: number;
  expiresAt: number;
  participantCount: number;
  rankings: Array<{ playerId: string; progress: number }>;
  eventAircraft: Array<{ routeId: string; position: NetworkVector; direction: NetworkVector; aircraftType?: AircraftType; eventCombatMode?: 'noncombat' | 'attackable' }>;
  wantedPlayerId?: string;
  riskMode?: 'storm' | 'lowAltitude' | 'highAltitude' | 'downtownDanger';
  riskRadius: number;
  goldenDrop?: boolean;
  rare?: boolean;
  bossHealth?: number;
  bossMaxHealth?: number;
  rewardCredits?: number;
};
type NetworkSocialState = { kingPlayerId?: string };
type NetworkObjectiveItem = { id: string; label: string; activity: string; target: number; progress: number; reward: number; completed: boolean; rewarded: boolean };
type NetworkObjectiveCycle = { dailyId: string; weeklyId: string; daily: NetworkObjectiveItem[]; weekly: NetworkObjectiveItem[]; dailyBonusAwarded: boolean; weeklyBonusAwarded: boolean };
type NetworkMastery = { xp: number; level: number; unlockedRewards: string[] };
type NetworkMissionAttempt = { missionId: string; attemptId: string; startedAt: number; updatedAt: number; progress: number; holdStartedAt?: number; flightStartedAt?: number; heading?: number; distanceMeters?: number; completedIds: string[]; ownedTerritoryIds?: string[]; targetId?: string; eventId?: string; sequenceIndex?: number };
type NetworkMissionCityState = { active?: NetworkMissionAttempt; completions: Record<string, { count: number; lastCompletedAt: number }> };
type NetworkWeeklyLeaderboard = { category: string; weekId: string; top: Array<{ pilotId: string; pilotName: string; value: number }>; localRank?: number };
type NetworkTerritoryState = {
  id: string;
  controllerId?: string;
  controllerName?: string;
  ownerColor?: string;
  capturingPlayerId?: string;
  defenderBotId?: string;
  captureProgress: number;
  contested: boolean;
  captureContested?: boolean;
};
type NetworkProfile = {
  pilotId: string;
  pilotName: string;
  credits: number;
  skyTokens?: number;
  creditRevision: number;
  score: number;
  economyVersion: number;
  aircraftEntitlements: string[];
  testerCodeEnabled: boolean;
  firehawkTrialEnabled?: boolean;
  fighterTrial: { status: 'available' | 'pending' | 'active' | 'consumed'; startedAt?: number; expiresAt?: number; completedReportedAt?: number };
  selectedAircraft: AircraftType;
  unlockedAircraft: AircraftType[];
  totalDistance: number;
  successfulLandings: number;
  kills: number;
  deaths: number;
  discoveries: Partial<Record<CityId, string[]>>;
  challengeCompletions: number;
  claimedSkyChallenges?: string[];
  eventCompletions: number;
  objectives: Partial<Record<CityId, NetworkObjectiveCycle>>;
  mastery: Partial<Record<CityId, NetworkMastery>>;
  missions: Partial<Record<CityId, NetworkMissionCityState>>;
  legacyImportPending: boolean;
  pilotProgress: { xp: number; level: number; title: string; rankId?: string; nextLevelXp: number };
  dailyStreak: { current: number; longest: number; cycleDay: number; lastClaimDay?: string; nextReward: number };
  personalRecords: Record<string, { value: number; cityId?: CityId; achievedAt: number }>;
  weeklyReward?: { weekId: string; rank: number; category: string; credits: number; badge: string; badgeExpiresAt: number };
  referral: { code: string; status: 'none' | 'pending' | 'qualified' | 'rewarded'; rewardedCount: number };
  cosmetics: { ownedIds: string[]; equipped: Record<string, string> };
  profileCosmetics?: { ownedPremiumBadges: string[]; ownedAvatarFrames: string[]; equippedPremiumBadge: string | null; equippedAvatarFrame: string };
  intercityRoute?: {routeId:string;fromCityId:CityId;toCityId:CityId;startedAt:number};
  tutorial:{version:'tutorial_v1';status:'new'|'started'|'completed'|'skipped';completedAt?:number;dallasUnlocked?:boolean};
  season?: { seasonId:string;name:string;theme:string;startsAt:number;endsAt:number;points:number;
    rewards:Array<{id:string;points:number;label:string;state:'locked'|'claimable'|'claimed'}>;
    missions:Array<{id:string;label:string;progress:number;target:number;completed:boolean}>;
    weeklyEvent?:{weeklyEventId:string;title:string;description:string;progress:number;target:number;completed:boolean;rewarded:boolean;weekEnd:number} };
};

type PortalNavigation={gate:PortalGate;claimed:boolean};
type PortalMessage={type:'portalTransition';id:string;phase:string;recovered?:boolean;from:CityId;to:CityId;cityId:CityId;destinationTimePreset?:CityTimeOfDay;startedAt:number;pose:PortalPose;health:number;reward:number;navigation?:PortalNavigation;territories:NetworkTerritoryState[];social?:NetworkSocialState;event?:NetworkCityEvent;players:NetworkPlayer[]};
type ServerMessage =
  | PortalMessage
  | AssaultSnapshot
  | {
      type: 'welcome';
      protocolVersion: number;
      selectionRevision: number;
      playerId: string;
      pilotId: string;
      cityId: CityId;
      spawnPosition: { x: number; y: number; z: number };
      spawnAirportId?: string;
      runwaySpawn?: { position: { x: number; y: number; z: number }; heading: number };
      airborneSpawn?: { position: NetworkVector; heading: number; speed: number };
      portalNavigation?: PortalNavigation;
      portalDallasTimePreset?:CityTimeOfDay;
      boostCharge?: number;
      resumeFlight?: { position: NetworkVector; rotation: NetworkVector; velocity: NetworkVector; onGround: boolean };
      trainingSlideIndex?: number;
      trainingPausedAt?: number;
      serverNow?: number;
      journeyPauseSupported?: boolean; airAssaultSupported?: boolean; soloExploreSupported?: boolean;
      skyDuelRecovery?: 'match' | 'result' | 'unavailable';
      skyDuelStakesEnabled?: boolean;
      skyDuelAiPracticeEnabled?: boolean;
      health: number;
      maxHealth: number;
      tutorialMode: boolean;
      competitiveFlight: boolean;
      tutorialSteps: Record<TutorialLessonStep,TutorialStepStatus>;
      activeAircraftType: AircraftType;
      lifeState?: PlayerLifeState;
      players: NetworkPlayer[];
      event?: NetworkCityEvent;
      social?: NetworkSocialState;
      heatStates?: NetworkHeatState[];
      territories?: NetworkTerritoryState[];
      weeklyLeaderboards?: NetworkWeeklyLeaderboard[];
      repairCooldowns?: Array<{ id: string; remainingMs: number }>;
      profile: NetworkProfile;
    }
  | { type: 'journeyPauseState'; attemptId: string; paused: boolean; pausedAt?: number; serverNow?: number }
  | { type: 'trainingPauseState'; paused: boolean }
  | { type: 'protocolMismatch'; expectedProtocolVersion: number }
  | { type: 'serverFull'; code: 'SERVER_FULL'; retryAfterMs: number }
  | { type: 'equipRejected'; reason: string; equipRequestId: number }
  | { type: 'aircraftPurchaseResult'; purchaseRequestId: number; aircraftType?: unknown; ok: boolean; reason?: string }
  | { type: 'testerCodeResult'; ok: boolean; reason: string }
  | { type: 'fighterTrialResult'; ok: boolean; reason?: string }
  | { type: 'missionState'; cityId: CityId; state: NetworkMissionCityState }
  | { type: 'missionResult'; missionId: string; ok: boolean; reason?: string; confirmationRequired?: boolean; attemptId?: string }
  | { type: 'missionCompleted'; missionId: string; credits: number; score: number }
  | { type: 'missionFailed'; missionId: string; reason: string }
  | { type: 'journeyAttempt'; attempt: JourneyAttemptState; serverNow: number }
  | TransportStateMessage
  | {type:'transportFinal';attemptId:string;kind:'defeat'|'timeout';at:number;finishingShot?: {id:string;origin:NetworkVector;impact:NetworkVector;pose:TransportStateMessage['pose'];speed:number}}
  | {type:'transportCollision';attemptId:string;position:NetworkVector}
  | MonsterStateMessage
  | { type: 'monsterFinal'; attemptId: string; kind: 'defeat' | 'timeout'; at: number }
  | { type: 'journeyGateTooHigh'; gateIndex: number }
  | { type: 'journeyGateTooSlow'; attemptId: string; gateIndex: number }
  | { type: 'journeyUnavailable'; reason: string }
  | { type: 'firehawkPromotionReady'; missionId: string }
  | { type: 'firehawkPromotionOffer'; missionId: string; trialEligible: boolean; displayPrice: string }
  | { type: 'weeklyLeaderboards'; weeklyLeaderboards: NetworkWeeklyLeaderboard[] }
  | { type: 'weeklyRewardClaimed'; reward: { rank: number; category: string; credits: number; badge: string } }
  | { type: 'takeoffConfirmed'; airportId?: string; confirmedAt: number }
  | { type: 'tutorialSignal'; signal: 'airborne' | 'targetInRange' | 'targetLocked' | 'targetHit' | 'completed' }
  | { type:'tutorialStepResult';ok:boolean;step:TutorialLessonStep;status:Exclude<TutorialStepStatus,'pending'>;nextStep?:TutorialLessonStep;steps:Record<TutorialLessonStep,TutorialStepStatus>;reason?:string }
  | { type:'tutorialRunReset';reason:'crash'|'replay';nextStep:TutorialLessonStep;steps:Record<TutorialLessonStep,TutorialStepStatus>;trainingSlideIndex?:number }
  | { type:'tutorialScreenplayCruise';position:{x:number;y:number;z:number};heading:number;speed:number }
  | { type:'tutorialLandingApproach';airportId:string;position:{x:number;y:number;z:number};heading:number;speed:number }
  | { type: 'tutorialTarget'; targetId: string }
  | { type: 'pilotLevelUp'; previousLevel: number; level: number; title?: string }
  | { type: 'landingScored'; airportId: string; quality: number; score: number; credits: number; grade: 'ROUGH' | 'SAFE' | 'SMOOTH' | 'PERFECT' | 'LEGENDARY' }
  | { type: 'cosmeticResult'; action: 'purchase' | 'equip'; cosmeticId: string; ok: boolean; reason?: string }
  | { type: 'cosmeticChanged'; playerId: string; equipped: Record<string, string> }
  | { type:'intercityRouteResult';ok:boolean;reason?:string;routeId?:string;toCityId?:CityId }
  | { type: 'pvpChallengeInvite'; challenge: { id: string; mode: 'dogfight' | 'airportSprint'; challengerId: string; opponentId: string; expiresAt: number } }
  | { type: 'pvpChallengeState'; challenge: { id: string; mode: 'dogfight' | 'airportSprint'; status: string; expiresAt: number; startsAt?: number } }
  | { type: 'pvpChallengeCancelled'; challengeId: string }
  | { type: 'pvpChallengeResult'; challengeId: string; winnerId: string; rewarded: boolean }
  | { type: 'skyDuelWaiting'; elapsedMs: number; fairWait: boolean }
  | { type: 'skyDuelCancelled' }
  | { type: 'skyDuelError'; reason: string }
  | { type: 'skyDuelLoading'; matchId: string; pilotA: string; pilotB: string; pilotAId: string; pilotBId: string; playerAId?: string; playerBId?: string; levelA: number; levelB: number; aircraftA?: string; aircraftB?: string; avatarA?: string; avatarB?: string; entry?: number; prize?: number; practice?: boolean; phase?: string; recovered?: boolean; opponentDisconnected?: boolean }
  | { type: 'skyDuelFound'; matchId: string; pilotA: string; pilotB: string; pilotAId: string; pilotBId: string; playerAId?: string; playerBId?: string; levelA: number; levelB: number; aircraftA?: string; aircraftB?: string; avatarA?: string; avatarB?: string; countdownEndsAt: number; launchStartedAt?: number; launchCountdownAt?: number; launchEndsAt?: number; entry?: number; prize?: number; protectedUntil: number; practice?: boolean; phase?: string; recovered?: boolean; opponentDisconnected?: boolean }
  | { type: 'skyDuelState'; matchId: string; phase: 'countdown' | 'launch' | 'active' | 'overtime'; scoreA: number; scoreB: number; endsAt?: number; countdownEndsAt?: number; launchStartedAt?: number; launchCountdownAt?: number; launchEndsAt?: number }
  | { type: 'skyDuelResult'; matchId: string; outcome: 'WIN_A' | 'WIN_B' | 'DRAW' | 'CANCELLED'; pilotA: string; pilotB: string; pilotNameA?: string; pilotNameB?: string; levelA?: number; levelB?: number; aiOpponent?: boolean; balanceA?: number; balanceB?: number; scoreA: number; scoreB: number; entry?: number; prize?: number; practice?: boolean; rematchAvailable?: boolean }
  | { type: 'skyDuelRematchState'; matchId: string; available: boolean; readyA: boolean; readyB: boolean; reason?: string }
  | { type: 'skyDuelSpawn'; position: NetworkVector; heading: number; speed: number; health: number; protectedUntil: number; active: boolean }
  | { type: 'skyDuelPractice' }
  | { type: 'skyDuelBoundary'; secondsLeft?: number; boundaryMeters?: number }
  | { type: 'skyDuelOpponentDisconnected'; reconnectSeconds: number }
  | { type: 'skyDuelOpponentReconnected' }
  | ({ type: 'state' } & NetworkPlayer)
  | { type: 'remove'; playerId: string }
  | { type: 'leaderboard'; cityId: CityId; players: LeaderboardPlayer[] }
  | {
      type: 'projectileSpawn';
      projectileId: string;
      ownerId: string;
      position: NetworkVector;
      direction: NetworkVector;
      speed: number;
      mode: ProjectileMode;
      clientShotId?: string;
    }
  | {
      type: 'projectileStates';
      projectiles: Array<{
        projectileId: string;
        position: NetworkVector;
        direction: NetworkVector;
        mode: ProjectileMode;
      }>;
    }
  | {
      type: 'assistedShot';
      shotId: string;
      ownerId: string;
      targetId: string;
      origin: NetworkVector;
      targetPosition: NetworkVector;
      speed?: number;
      clientShotId?: string;
      monsterImpact?: {attemptId:string;position:NetworkVector;bodyPosition:NetworkVector;yaw:number;sequence:number};
    }
  | { type: 'lockState'; targetId?: string; candidateId?: string; aimX: number; aimY: number; aimId: number }
  | { type: 'combatThreat'; attackerId: string; locked: boolean }
  | { type: 'incomingFire'; attackerId: string }
  | ({ type: 'heatState' } & NetworkHeatState)
  | { type: 'territoryState'; cityId: CityId; territories: NetworkTerritoryState[] }
  | { type: 'territoryNotice'; territoryId: string; kind: 'enter' | 'exit' | 'captured' | 'underAttack' | 'defenderInbound'; attackerName?: string }
  | { type: 'territoryReward'; territoryId: string; score: number; credits: number; kind: 'capture' | 'control' }
  | { type: 'objectiveComplete'; objectiveId: string; label: string; credits: number }
  | { type: 'objectiveProgress'; label: string; progress: number; target: number }
  | { type: 'masteryLevel'; cityId: CityId; level: number; rewards: string[] }
  | { type: 'challengeComplete'; challengeId: string; score: number; credits: number }
  | { type: 'projectileRemove'; projectileId: string; impactPosition?: NetworkVector; monsterImpact?: {attemptId:string;position:{x:number;y:number;z:number};bodyPosition:{x:number;y:number;z:number};yaw:number;sequence:number} }
  | { type: 'shotRejected'; clientShotId: string }
  | { type: 'damage'; playerId: string; shooterId: string; health: number; maxHealth: number; damage: number; impactId?: string; impactPosition?: NetworkVector; transportImpact?: TransportShotState; monsterFireball?: boolean }
  | { type: 'repair'; playerId: string; sourceId: string; full: boolean; health: number; maxHealth: number; cooldownMs?: number }
  | {
      type: 'destroyed';
      playerId: string;
      position?: NetworkVector;
      aircraftType?: AircraftType;
      killerId: string;
      killerDisplayName: string;
      victimDisplayName: string;
      killerScore: number;
      killerReward?: number;
      cause?: 'combat' | 'collision';
    }
  | { type: 'respawn'; playerId: string; health: number; maxHealth: number; lifeState?: PlayerLifeState; spawnPosition?: NetworkVector; spawnHeading?: number; bonusRecovery?: {speed:number} }
  | ({ type: 'playerState'; health: number; maxHealth: number; lifeState: PlayerLifeState } & NetworkPlayer)
  | { type: 'eventState'; event: NetworkCityEvent }
  | { type: 'eventClear' }
  | { type: 'eventAnnouncement'; eventId: string; name?: string; reward?: number; expiresAt: number }
  | { type: 'eventReward'; eventId: string; score: number; credits: number; reason: string }
  | { type: 'eventProgress'; eventId: string; message: string; progress: number; target?: { x:number; z:number } }
  | { type: 'socialState'; kingPlayerId?: string }
  | { type: 'formationState'; memberIds: string[]; active: boolean }
  | { type: 'socialReward'; score: number; credits: number; reason: string }
  | { type: 'chaosState'; multiplier: number; action: string; score: number; pendingCredits: number }
  | { type: 'chaosReward'; credits: number; reason: string }
  | { type: 'profile'; profile: NetworkProfile; legendaryPilot?: boolean; rewardId?: string; creditReceipt?: CreditReceipt; selectionRevision: number; equipRequestId?: number; creditReason?: string; preserveActiveAircraft?: boolean; serverReset?: boolean };

function createSafeNetworkProfile(): NetworkProfile {
  return {
    pilotId: persistedPlayer.pilotId,
    pilotName: persistedPlayer.displayName,
    credits: persistedPlayer.credits,
    skyTokens: 0,
    creditRevision: 0,
    score: persistedPlayer.bestScore,
    economyVersion: 0,
    aircraftEntitlements: [],
    testerCodeEnabled: false,
    fighterTrial: { status: 'available' },
    selectedAircraft: 'trainer',
    unlockedAircraft: ['trainer'],
    totalDistance: persistedPlayer.totalDistance,
    successfulLandings: persistedPlayer.successfulLandings,
    kills: 0,
    deaths: 0,
    discoveries: persistedPlayer.discoveries,
    challengeCompletions: 0,
    eventCompletions: 0,
    objectives: {},
    mastery: {},
    missions: {},
    pilotProgress: { xp: 0, level: 1, title: 'ROOKIE', nextLevelXp: 125 },
    dailyStreak: { current: 0, longest: 0, cycleDay: 0, nextReward: 50 },
    personalRecords: {},
    referral: { code: '---- ----', status: 'none', rewardedCount: 0 },
    cosmetics: { ownedIds: [fallbackLiveryIds.trainer], equipped: { ...starterLivery } },
    tutorial:{version:'tutorial_v1',status:'new'},
    // This local placeholder is never awarded from. It keeps the profile
    // session structurally safe until a version-validated server welcome.
    legacyImportPending: true,
  };
}

function isNetworkProfile(value: unknown): value is NetworkProfile {
  if (!value || typeof value !== 'object') return false;
  const profile = value as Partial<NetworkProfile>;
  return typeof profile.pilotId === 'string' &&
    typeof profile.pilotName === 'string' &&
    typeof profile.credits === 'number' && Number.isFinite(profile.credits) && profile.credits >= 0 &&
    (profile.skyTokens === undefined || (Number.isSafeInteger(profile.skyTokens) && profile.skyTokens >= 0)) &&
    typeof profile.creditRevision === 'number' && Number.isSafeInteger(profile.creditRevision) && profile.creditRevision >= 0 &&
    typeof profile.score === 'number' && Number.isFinite(profile.score) && profile.score >= 0 &&
    typeof profile.economyVersion === 'number' && Number.isSafeInteger(profile.economyVersion) && profile.economyVersion >= 0 &&
    Array.isArray(profile.aircraftEntitlements) && profile.aircraftEntitlements.every((entry) => typeof entry === 'string') &&
    typeof profile.testerCodeEnabled === 'boolean' &&
    !!profile.fighterTrial && ['available', 'pending', 'active', 'consumed'].includes(profile.fighterTrial.status) &&
    isAircraftType(profile.selectedAircraft) &&
    Array.isArray(profile.unlockedAircraft) && profile.unlockedAircraft.every(isAircraftType) &&
    typeof profile.totalDistance === 'number' && Number.isFinite(profile.totalDistance) && profile.totalDistance >= 0 &&
    typeof profile.successfulLandings === 'number' && Number.isFinite(profile.successfulLandings) && profile.successfulLandings >= 0 &&
    typeof profile.kills === 'number' && Number.isFinite(profile.kills) && profile.kills >= 0 &&
    typeof profile.deaths === 'number' && Number.isFinite(profile.deaths) && profile.deaths >= 0 &&
    !!profile.discoveries && typeof profile.discoveries === 'object' &&
    typeof profile.challengeCompletions === 'number' && Number.isFinite(profile.challengeCompletions) && profile.challengeCompletions >= 0 &&
    typeof profile.eventCompletions === 'number' && Number.isFinite(profile.eventCompletions) && profile.eventCompletions >= 0 &&
    !!profile.objectives && typeof profile.objectives === 'object' &&
    !!profile.mastery && typeof profile.mastery === 'object' &&
    !!profile.missions && typeof profile.missions === 'object' &&
    typeof profile.legacyImportPending === 'boolean';
}

let serverProfile: NetworkProfile = createSafeNetworkProfile();
type ClientAccountState = { state: 'guest' | 'account'; email?: string; avatarUrl?: string; providers?: { password: boolean; google: boolean; apple: boolean } };
let clientProviders: AuthProviders | undefined;
let clientAccount: ClientAccountState = { state: 'guest', providers: { password: false, google: false, apple: false } };
const accountInfoDialog = new HubInfoDialog();

function promptGameplayPurchaseSignIn(): void {
  const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : document.body;
  accountInfoDialog.openPurchaseSignIn(trigger, () => { aircraftGarage.close(); openPilotMenu('PROFILE'); });
}

function updateAuthHudControl(): void {
  const authenticated = clientAccount.state === 'account';
  flightAccountButtonElement.classList.add('is-account');
  flightAccountButtonElement.setAttribute('aria-label', 'Open profile');
  flightAccountButtonElement.title = 'Profile';
  flightAccountAvatarElement.hidden = true;
  flightAccountAvatarElement.removeAttribute('src');
  flightAccountLabelElement.hidden = false;
  flightAccountLabelElement.classList.add('avatar-fallback');
  if (!authenticated || !clientAccount.avatarUrl) return;
  flightAccountAvatarElement.src = clientAccount.avatarUrl;
  flightAccountAvatarElement.hidden = false;
  flightAccountLabelElement.hidden = true;
}

flightAccountAvatarElement.addEventListener('load', () => {
  if (clientAccount.state === 'account' && flightAccountAvatarElement.currentSrc) flightAccountLabelElement.hidden = true;
});
flightAccountAvatarElement.addEventListener('error', () => {
  flightAccountAvatarElement.hidden = true;
  flightAccountAvatarElement.removeAttribute('src');
  flightAccountLabelElement.hidden = false;
});
updateAuthHudControl();

function cacheIdentityTransitionProfile(profile: NetworkProfile): void {
  beginIdentityTransition();
  window.clearTimeout(progressSaveTimer);
  progressSaveTimer = undefined;
  try {
    localStorage.setItem(PLAYER_STORAGE_KEY, JSON.stringify({
      version: 1, serverBacked: true,
      pilotId: profile.pilotId,
      credits: profile.credits,
      selectedAircraft: profile.selectedAircraft,
      displayName: profile.pilotName,
      muted: audioManager.isMuted(),
      bestScore: profile.score,
      discoveries: profile.discoveries,
      totalDistance: profile.totalDistance,
      successfulLandings: profile.successfulLandings,
      hintsEnabled: contextualHints.isEnabled(),
      dismissedHints: contextualHintDismissed,
      navigationMarkersEnabled,
      onboardingSeen: persistedPlayer.onboardingSeen,
    } satisfies PersistedPlayer));
  } catch { /* the secure session still controls the next profile load */ }
}

async function accountRequest(path: 'logout' | 'pilot-name', payload: Record<string, string> = {}): Promise<{ ok: boolean; message: string }> {
  if (identityTransitionInProgress) return { ok: false, message: 'PILOT CHANGED' };
  const rotatesIdentity = path !== 'pilot-name';
  try {
    const pilot = flightPilotGuard();
    if (rotatesIdentity) beginIdentityTransition();
    const response = await apiFetch(apiUrl(`/api/auth/${path}`), {
      method: 'POST', headers: pilot.headers, body: JSON.stringify(payload),
    });
    const result = await response.json() as { error?: string; message?: string; account?: ClientAccountState; profile?: unknown; guestPreserved?: boolean };
    if (!response.ok) {
      if (rotatesIdentity) { identityTransitionInProgress = false; resumeRealtime(); }
      return { ok: false, message: result.error ?? 'ACCOUNT REQUEST FAILED' };
    }
    if (path === 'pilot-name' && (!isNetworkProfile(result.profile) || !pilot.accepts(result.profile)))
      return { ok: false, message: 'PILOT CHANGED' };
    if (result.account) clientAccount = result.account;
    if (path === 'logout') await clearNativeProviderState();
    if (path === 'pilot-name' && result.profile) applyServerProfile(result.profile);
    else if (result.profile && isNetworkProfile(result.profile)) cacheIdentityTransitionProfile(result.profile);
    updateAuthHudControl();
    if (pilotMenu.isOpen()) renderPilotMenu();
    if (rotatesIdentity) returnToHub();
    showProgressMessage(result.message ?? 'ACCOUNT UPDATED');
    return { ok: true, message: result.message ?? 'ACCOUNT UPDATED' };
  } catch {
    if (rotatesIdentity) { identityTransitionInProgress = false; resumeRealtime(); }
    return { ok: false, message: 'ACCOUNT SERVICE UNAVAILABLE' };
  }
}

async function providerAccountRequest(provider: 'google' | 'apple', action: 'login'): Promise<{ ok: boolean; message: string }> {
  if (clientAccount.state === 'account') {
    return { ok: false, message: "You're already signed in. Log out first to use another account." };
  }
  if (!configuredProviders(clientProviders).includes(provider)) return { ok: false, message: 'THIS PROVIDER IS NOT AVAILABLE ON THIS DEVICE' };
  try {
    if (nativeAuthPlatform) {
      const pilot = flightPilotGuard();
      const startResponse = await apiFetch(apiUrl('/api/auth/native/start'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider, action, guestSwitchConfirmed: true }),
      });
      const challenge = await startResponse.json() as Partial<NativeAuthChallenge> & { error?: string };
      if (!startResponse.ok || challenge.provider !== provider || challenge.platform !== nativeAuthPlatform ||
        typeof challenge.state !== 'string' || typeof challenge.nonce !== 'string') {
        return { ok: false, message: challenge.error ?? 'PROVIDER SIGN-IN UNAVAILABLE' };
      }
      const credential = await acquireNativeCredential(challenge as NativeAuthChallenge);
      if (credential.cancelled) return { ok: true, message: 'SIGN-IN CANCELLED' };
      if (appStoreRelease && (!await accountAccessReady() || !pilot.current())) return { ok: false, message: 'SIGN-IN INTERRUPTED' };
      const completionBody = JSON.stringify({
        provider,
        state: challenge.state,
        idToken: credential.idToken,
        ...(credential.displayName ? { displayName: credential.displayName } : {}),
      });
      credential.idToken = '';
      beginIdentityTransition();
      const completeResponse = await apiFetch(apiUrl('/api/auth/native/complete'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: completionBody,
      });
      const result = await completeResponse.json() as { error?: string; message?: string; account?: ClientAccountState; profile?: unknown };
      if (!completeResponse.ok || !result.account || !result.profile || !isNetworkProfile(result.profile)) {
        identityTransitionInProgress = false;
        resumeRealtime();
        audioManager.playSignInResult(false);
        return { ok: false, message: result.error ?? 'PROVIDER SIGN-IN FAILED' };
      }
      clientAccount = result.account;
      audioManager.playSignInResult(true);
      cacheIdentityTransitionProfile(result.profile);
      updateAuthHudControl();
      if (pilotMenu.isOpen()) renderPilotMenu();
      returnToHub();
      showProgressMessage(result.message ?? 'ACCOUNT LOADED');
      return { ok: true, message: result.message ?? 'ACCOUNT LOADED' };
    }
    const returnUrl = new URL(window.location.href);
    returnUrl.searchParams.delete('auth'); returnUrl.searchParams.delete('provider'); returnUrl.searchParams.delete('linked');
    const response = await apiFetch(apiUrl('/api/auth/oauth/start'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider, action, guestSwitchConfirmed: true, returnTo: returnUrl.toString() }),
    });
    const result = await response.json() as { authorizationUrl?: string; error?: string };
    if (!response.ok || !result.authorizationUrl) return { ok: false, message: result.error ?? 'PROVIDER SIGN-IN UNAVAILABLE' };
    window.location.assign(result.authorizationUrl);
    return { ok: true, message: `OPENING ${provider.toUpperCase()}…` };
  } catch {
    if (nativeAuthPlatform) { identityTransitionInProgress = false; resumeRealtime(); }
    return { ok: false, message: 'ACCOUNT SERVICE UNAVAILABLE' };
  }
}

async function refreshAccountStatus(): Promise<void> {
  const generation = realtimeGeneration;
  let bodyTimeout: number | undefined;
  try {
    const response = await apiFetch(apiUrl('/api/auth/status'), { cache: 'no-store' }, REALTIME_WELCOME_TIMEOUT_MS);
    if (!response.ok) return;
    const result = await Promise.race([
      response.json(),
      new Promise<never>((_, reject) => { bodyTimeout = window.setTimeout(reject, REALTIME_WELCOME_TIMEOUT_MS); }),
    ]) as { account?: ClientAccountState; profile?: unknown; authProviders?: AuthProviders; firehawkRecoveryEnabled?: boolean };
    if (!result.account || generation !== realtimeGeneration ||
        identityTransitionInProgress || realtimeStopped || protocolBlocked) return;
    if (isNetworkProfile(result.profile)) sessionPilot = result.profile.pilotId;
    else return blockProtocolConnection();
    if (connectedPilot && (sessionPilot !== connectedPilot || result.account.state !== clientAccount.state)) {
      stopRejectedConnection(clientAccount.state === 'account' && result.account.state === 'guest'
        ? realtimeClose.authExpired : realtimeClose.sessionChanged);
      return;
    }
    clientProviders = result.authProviders;
    aircraftGarage.setPurchaseRecoveryEnabled(!freeIosBuild && result.firehawkRecoveryEnabled === true &&
      (result.account?.state === 'account' || configuredProviders(clientProviders).length > 0));
    clientAccount = result.account;
    updateAuthHudControl();
    if (pilotMenu.isOpen()) renderPilotMenu();
  } catch { /* A failed initial check is retried through the socket backoff. */ }
  finally { window.clearTimeout(bodyTimeout); }
}
let activeMissionAttemptId: string | undefined;
const profileActiveMissionCity = (profile: NetworkProfile): CityId | undefined =>
  profile.missions[cityId]?.active ? cityId : (['dallas', 'milwaukee'] as const).find((id) => profile.missions[id]?.active);
const profileActiveMissionAttempt = (profile: NetworkProfile): NetworkMissionAttempt | undefined =>
  profile.missions[profileActiveMissionCity(profile) ?? cityId]?.active;
let profileHydrated = false;
let selectionRevision = 0;
let authoritativeSelectionApplied = false;
let legacyImportSent = false;

type RemotePlayer = {
  hunterMotion?: HunterMotionBuffer;
  playerId: string;
  cityId: CityId;
  entityType: EntityType;
  isBot: boolean;
  botPersonality?: NetworkTransform['botPersonality'];
  displayName: string;
  altitudeMeters?: number;
  ownershipAccent?: string;
  ownershipSignature?: string;
  identityTag: THREE.Sprite;
  hullTag: THREE.Sprite;
  playerProxy: THREE.Sprite;
  plane: THREE.Group;
  previousPosition: THREE.Vector3;
  previousQuaternion: THREE.Quaternion;
  targetPosition: THREE.Vector3;
  targetQuaternion: THREE.Quaternion;
  velocity: THREE.Vector3;
  interpolationElapsed: number;
  interpolationDuration: number;
  timeSinceUpdate: number;
  nearMissActive: boolean;
  aircraftType: AircraftType;
  lifeState: PlayerLifeState;
  duelSpawnProtectedUntil?: number;
  heatLevel: number;
  boostActive: boolean;
  takeoffFlaps?: boolean;
  health: number;
  maxHealth: number;
  lastHitAt: number;
};

type ClientProjectile = {
  mesh: THREE.Group;
  firingOrigin: THREE.Vector3;
  direction: THREE.Vector3;
  bank: number;
  authoritativePosition: THREE.Vector3;
  predictedTargetId?: string;
  showFullFlight: boolean;
  fadeStartedAt?: number;
  pendingAge: number;
  speed: number;
  local: boolean;
  ownerIsBot: boolean;
  ownerId: string;
  spawnedAt: number;
  lastAuthoritativeAt: number;
  impactTravel?: number;
  renderImpactFrame?: boolean;
  impact?: AircraftProjectileImpact;
  onImpact?: (position?: THREE.Vector3) => void;
};

type ProjectileAimExit = {
  attitude: THREE.Quaternion;
  offset: THREE.Vector3;
  directionDelta: THREE.Vector3;
  active: boolean;
  turning: boolean;
  passedAt?: number;
};

type AssistedShotVisual = {
  shotId: string;
  mesh: THREE.Group;
  predictedProjectile?: ClientProjectile;
  speed: number;
  origin: THREE.Vector3;
  direction: THREE.Vector3;
  ownerId: string;
  bank: number;
  elapsed: number;
  duration: number;
  onImpact?: (position?: THREE.Vector3) => void;
  impact?: AircraftProjectileImpact;
};

type AircraftProjectileImpact = {
  plane: THREE.Object3D;
  velocity?: NetworkVector;
  localPoint?: THREE.Vector3;
  start: THREE.Vector3;
  contact: THREE.Vector3;
  duration: number;
  elapsed: number;
  arrived?: boolean;
  incoming?: boolean;
};

type AircraftImpactShot = {
  mesh: THREE.Object3D;
  speed: number;
  direction?: THREE.Vector3Like;
  impact?: AircraftProjectileImpact;
  onImpact?: (position?: THREE.Vector3) => void;
};

function paintPlayerIdentityTag(label: THREE.Sprite, name: string, type: AircraftType, king: boolean, isBot: boolean,
  ownershipColors: readonly string[], distance = 0, targeted = false, locked = false, missionTarget = false,
  altitudeMeters?: number, missionTargetName = 'HUNTER', showDistance = false): void {
  const canvas = label.userData.canvas as HTMLCanvasElement;
  const band = distance <= 900 ? 'close' : distance <= 3_000 ? 'mid' : 'far';
  const distanceText = distance < 1_000 ? `${Math.round(distance / 10) * 10}m` : `${(distance / 1_000).toFixed(1)} km`;
  const altitudeText = typeof altitudeMeters === 'number' && Number.isFinite(altitudeMeters)
    ? `${formatPilotAltitude(altitudeMeters)} FT` : '';
  const signature = `${name}|${type}|${king}|${isBot}|${ownershipColors.join(',')}|${band}|${distanceText}|${targeted}|${locked}|${missionTarget}|${missionTargetName}|${altitudeText}|${showDistance}`;
  if (label.userData.signature === signature) return;
  label.userData.signature = signature;
  const context = canvas.getContext('2d')!;
  context.clearRect(0, 0, canvas.width, canvas.height);
  const identityColor = airAssaultMode&&isBot?'#ff4141':visualLanguage[isBot ? 'ai' : 'player'].color;
  context.fillStyle = 'rgba(6, 20, 30, 0.84)';
  context.fillRect(2, 2, 316, 76);
  context.strokeStyle = missionTarget ? visualLanguage.mission.color : identityColor;
  context.lineWidth = locked ? 5 : targeted || missionTarget ? 4 : 3;
  context.strokeRect(3, 3, 314, 74);
  for (let index = 0; index < Math.min(3, ownershipColors.length); index += 1) {
    context.beginPath(); context.arc(23 + index * 20, 29, 7, 0, Math.PI * 2);
    context.fillStyle = ownershipColors[index]; context.fill();
    context.strokeStyle = '#06141e'; context.lineWidth = 2; context.stroke();
  }
  context.fillStyle = '#f3fbff';
  context.font = '800 27px ui-sans-serif, system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const prefix = missionTarget ? '🎯 ' : king && !isBot ? '♛ ' : '';
  const title = band === 'close' && !showDistance ? `${prefix}${name}` : `${prefix}${name} · ${distanceText}`;
  context.fillText(title, ownershipColors.length ? 191 : 160, 29, ownershipColors.length ? 238 : 292);
  context.fillStyle = missionTarget ? visualLanguage.mission.color : identityColor;
  context.font = '700 18px ui-sans-serif, system-ui, sans-serif';
  const detail = missionTarget ? `MISSION TARGET · ${missionTargetName}` : band === 'close'
    ? `${isBot ? 'AI · ' : ''}${aircraftDefinitions[type].callsign} · ${distanceText}`
    : isBot ? 'AI PILOT' : locked ? 'LOCKED' : targeted ? 'TARGET' : 'REAL PLAYER';
  context.fillText(altitudeText ? `${detail} · ${altitudeText}` : detail, 160, 59, 292);
  (label.material as THREE.SpriteMaterial).map!.needsUpdate = true;
}

function createPlayerIdentityTag(name: string, type: AircraftType, king = false, isBot = false, ownershipColors: readonly string[] = []): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 80;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false });
  const label = new THREE.Sprite(material);
  label.userData.canvas = canvas;
  label.userData.ownershipColors = ownershipColors;
  label.scale.set(12, 3, 1);
  label.renderOrder = 7;
  paintPlayerIdentityTag(label, name, type, king, isBot, ownershipColors);
  return label;
}

function disposePlayerIdentityTag(label: THREE.Sprite): void {
  const material = label.material as THREE.SpriteMaterial;
  material.map?.dispose();
  material.dispose();
}

function createRemoteHullTag(): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 190;
  canvas.height = 22;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  label.scale.set(9.5, 1.1, 1);
  label.renderOrder = 5;
  label.userData.canvas = canvas;
  return label;
}

function paintRemoteHullTag(label: THREE.Sprite, value: number, maximum: number): void {
  const canvas = label.userData.canvas as HTMLCanvasElement;
  const context = canvas.getContext('2d')!;
  const ratio = THREE.MathUtils.clamp(value / Math.max(1, maximum), 0, 1);
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = 'rgba(6, 15, 18, 0.70)';
  context.fillRect(0, 3, canvas.width, 16);
  context.fillStyle = ratio <= 0.25 ? '#fa6d65' : ratio <= 0.5 ? '#f7c864' : '#79d99c';
  context.fillRect(4, 7, 66 * ratio, 8);
  context.strokeStyle = 'rgba(220, 245, 250, 0.55)';
  context.strokeRect(4, 7, 66, 8);
  context.fillStyle = '#e8f6f8';
  context.font = '700 11px ui-monospace, monospace';
  context.textBaseline = 'middle';
  context.fillText(`PLANE LIFE ${Math.round(value)}/${maximum}`, 77, 11);
  const texture = (label.material as THREE.SpriteMaterial).map;
  if (texture) texture.needsUpdate = true;
}

function disposeRemoteHullTag(label: THREE.Sprite): void {
  const material = label.material as THREE.SpriteMaterial;
  material.map?.dispose();
  material.dispose();
}

function refreshPlayerIdentityTag(remote: RemotePlayer): void {
  scene.remove(remote.identityTag);
  disposePlayerIdentityTag(remote.identityTag);
  const ownershipColors = ownedTerritoriesForPlayer(remote.playerId).map(({ color }) => color);
  remote.ownershipAccent = ownershipColors[0];
  remote.ownershipSignature = ownershipColors.join('|');
  remote.identityTag = createPlayerIdentityTag(remote.displayName, remote.aircraftType, remote.playerId === kingPlayerId, remote.isBot, ownershipColors);
  remote.identityTag.visible = false;
  remote.identityTag.position.copy(remote.plane.position).addScaledVector(cameraWorldUp, 5.2);
  scene.add(remote.identityTag);
}

function refreshAllPlayerIdentityTags(): void {
  for (const remote of remotePlayers.values()) refreshPlayerIdentityTag(remote);
}

// Restore the existing colored aircraft contact icon. It is a billboard HUD
// marker above the true-scale model, not a substitute for the model itself.
function createRemotePlayerProxy(isBot: boolean): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 64;
  const context = canvas.getContext('2d')!;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.moveTo(48, 3);
  context.lineTo(59, 25);
  context.lineTo(91, 37);
  context.lineTo(58, 42);
  context.lineTo(51, 61);
  context.lineTo(45, 61);
  context.lineTo(38, 42);
  context.lineTo(5, 37);
  context.lineTo(37, 25);
  context.closePath();
  context.shadowBlur = 0;
  context.strokeStyle = '#10202b';
  context.lineWidth = 8;
  context.stroke();
  context.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    color: visualLanguage[isBot ? 'ai' : 'player'].color,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    fog: false,
    opacity: 0,
  });
  const proxy = new THREE.Sprite(material);
  proxy.renderOrder = 6;
  proxy.visible = false;
  return proxy;
}

function disposeRemotePlayerProxy(proxy: THREE.Sprite): void {
  const material = proxy.material as THREE.SpriteMaterial;
  material.map?.dispose();
  material.dispose();
}

type FlashEffect = {
  mesh: THREE.Group;
  coreMaterial: THREE.MeshBasicMaterial;
  glowMaterial: THREE.MeshBasicMaterial;
  elapsed: number;
  duration: number;
  expands: boolean;
  follow?: THREE.Object3D;
  followOffset: THREE.Vector3;
};

type DestructionEffect = {
  group: THREE.Group;
  flash: THREE.Mesh;
  flashMaterial: THREE.MeshBasicMaterial;
  fire: THREE.Mesh;
  fireMaterial: THREE.MeshBasicMaterial;
  smoke: THREE.Mesh;
  smokeMaterial: THREE.MeshBasicMaterial;
  debrisMaterial: THREE.MeshBasicMaterial;
  debris: Array<{ mesh: THREE.Mesh; velocity: THREE.Vector3 }>;
  elapsed: number;
  scale: number;
};

const remotePlayers = new Map<string, RemotePlayer>();
const remoteStateStaleSeconds = 3;
const lockingThreatIds = new Set<string>();
const lockingThreatSeenAt = new Map<string, number>();
const threatOffset = new THREE.Vector3();
const threatForward = new THREE.Vector3();
let incomingFireAttackerId: string | null = null;
let incomingFireUntil = -Infinity;

function clearCombatThreats(): void {
  if (lockingThreatIds.size) audioManager.stopDangerWarning();
  lockingThreatIds.clear();
  lockingThreatSeenAt.clear();
  incomingFireAttackerId = null;
  incomingFireUntil = -Infinity;
  combatThreatWarningElement.classList.add('hidden');
  combatThreatWarningElement.classList.remove('incoming');
}

function applyCombatThreat(attackerId: string, locked: boolean): void {
  if (!attackerId || attackerId === localPlayerId) return;
  if (!locked) {
    lockingThreatIds.delete(attackerId);
    lockingThreatSeenAt.delete(attackerId);
    if (!lockingThreatIds.size) audioManager.stopDangerWarning();
    if (incomingFireAttackerId === attackerId) {
      incomingFireAttackerId = null;
      incomingFireUntil = -Infinity;
    }
    return;
  }
  lockingThreatSeenAt.set(attackerId, performance.now());
  if (lockingThreatIds.has(attackerId)) return;
  lockingThreatIds.add(attackerId);
  playLockWarningSound();
}

function applyIncomingFire(attackerId: string): void {
  // WebSocket ordering guarantees the authoritative lock transition arrives
  // first. Reject stale or unrelated fire events on the client as well.
  if (!lockingThreatIds.has(attackerId)) return;
  incomingFireAttackerId = attackerId;
  incomingFireUntil = performance.now() + 1_200;
  playIncomingWarningSound();
}

function threatDirection(attacker: RemotePlayer): string {
  threatOffset.copy(attacker.plane.position).sub(airplane.position);
  threatForward.set(0, 0, -1).applyQuaternion(airplane.quaternion);
  threatForward.y = 0;
  if (threatForward.lengthSq() < 0.0001) threatForward.set(0, 0, -1);
  else threatForward.normalize();
  const right = threatOffset.x * -threatForward.z + threatOffset.z * threatForward.x;
  const ahead = threatOffset.x * threatForward.x + threatOffset.z * threatForward.z;
  return combatThreatDirection(right, ahead);
}

function updateCombatThreatWarning(): void {
  if (crashed || localLifeState !== 'alive') {
    clearCombatThreats();
    return;
  }
  let nearest: RemotePlayer | undefined;
  let nearestDistance = Number.POSITIVE_INFINITY;
  const now = performance.now();
  for (const attackerId of lockingThreatIds) {
    const remote = remotePlayers.get(attackerId);
    if (!remote || !remoteIdentityVisible(remote) || now - (lockingThreatSeenAt.get(attackerId) ?? -Infinity) > 1_000) {
      lockingThreatIds.delete(attackerId);
      lockingThreatSeenAt.delete(attackerId);
      if (incomingFireAttackerId === attackerId) incomingFireAttackerId = null;
      continue;
    }
    const distance = remote.plane.position.distanceToSquared(airplane.position);
    if (distance < nearestDistance) { nearest = remote; nearestDistance = distance; }
  }
  const incoming = incomingFireAttackerId && now < incomingFireUntil
    ? remotePlayers.get(incomingFireAttackerId)
    : undefined;
  const primary = incoming && remoteIdentityVisible(incoming) ? incoming : nearest;
  if (!primary && !combatThreatWarningElement.classList.contains('hidden')) audioManager.stopDangerWarning();
  if (!primary) {
    combatThreatWarningElement.classList.add('hidden');
    combatThreatWarningElement.classList.remove('incoming');
    return;
  }
  const incomingActive = primary === incoming;
  const direction = threatDirection(primary);
  const label = incomingActive ? 'INCOMING FIRE' : 'LOCKED';
  const directionLabel = `⚠ ${direction}`;
  if (combatThreatDirectionElement.textContent !== directionLabel) combatThreatDirectionElement.textContent = directionLabel;
  if (combatThreatLabelElement.textContent !== label) combatThreatLabelElement.textContent = label;
  combatThreatWarningElement.classList.toggle('incoming', incomingActive);
  combatThreatWarningElement.classList.remove('hidden');
}

function remoteIdentityVisible(remote: RemotePlayer): boolean {
  return remote.cityId === cityId && remote.entityType === 'player' && remote.lifeState === 'alive' &&
    remote.timeSinceUpdate <= remoteStateStaleSeconds && remote.plane.visible && remote.plane.parent === scene;
}
const markerQa = import.meta.env.DEV && new URLSearchParams(location.search).get('markerqa') === '1'
  ? document.body.appendChild(document.createElement('pre')) : undefined;
let markerQaAt = 0;
if (markerQa) { markerQa.className = 'stability-qa-panel'; markerQa.id = 'marker-qa'; }
function updateMarkerQa(): void {
  if (!markerQa || performance.now() - markerQaAt < 1000) return;
  markerQaAt = performance.now();
  markerQa.textContent = JSON.stringify([...remotePlayers.values()].map(remote => ({
    markerType: remote.isBot ? 'AI Pilot proxy' : 'Real Player proxy', entityId: remote.playerId,
    sourceState: remote.lifeState, position: remote.plane.position.toArray(), age: remote.timeSinceUpdate.toFixed(2),
    visible: remote.playerProxy.visible, active: remoteIdentityVisible(remote), color: remote.playerProxy.material.color.getStyle(),
  })), null, 1);
}

// A welcome packet is a complete same-city snapshot.  Removing objects absent
// from it prevents a missed remove during a reconnect/backpressure window from
// leaving a red remote proxy or fallback aircraft at an old airport position.
function removeRemotePlayer(playerId: string): void {
  const remote = remotePlayers.get(playerId);
  if (!remote) return;
  scene.remove(remote.plane);
  disposeAirplaneMaterials(remote.plane);
  scene.remove(remote.identityTag);
  disposePlayerIdentityTag(remote.identityTag);
  scene.remove(remote.hullTag);
  disposeRemoteHullTag(remote.hullTag);
  scene.remove(remote.playerProxy);
  disposeRemotePlayerProxy(remote.playerProxy);
  remotePlayers.delete(playerId);
  lockingThreatIds.delete(playerId);
  lockingThreatSeenAt.delete(playerId);
  if (incomingFireAttackerId === playerId) {
    incomingFireAttackerId = null;
    incomingFireUntil = -Infinity;
  }
  if (selectedCombatTarget?.remote === remote) clearCombatTarget();
}

function reconcileRemotePlayers(snapshot: readonly NetworkPlayer[]): void {
  const currentIds = new Set(snapshot.map((player) => player.playerId));
  for (const playerId of [...remotePlayers.keys()]) {
    if (!currentIds.has(playerId)) removeRemotePlayer(playerId);
  }
}

const combatForward = new THREE.Vector3();
const combatOffset = new THREE.Vector3();
const monsterCombatPosition = new THREE.Vector3();
const combatAimForward = new THREE.Vector3();
const combatInverseQuaternion = new THREE.Quaternion();
const visualAim = { x: 0, y: 0 };
const serverAim = { x: 0, y: 0 };
const previousServerAim = { x: 0, y: 0 };
let previousAimId = 0;
let serverAimId = 0;
let visualAimBlend = 1;
let visualAimFromId = 0;
let visualAimToId = 0;
const neutralAim = { x: 0, y: 0 };
let serverAimTargetId: string | null = null;
let serverAimReceivedAt = -Infinity;
let previousAimReceivedAt = -Infinity;
const lockBoresightPoint = new THREE.Vector3();
const transportReticleOrigin = new THREE.Vector3();
const transportReticleDirection = new THREE.Vector3();
const lockCircleEdgePoint = new THREE.Vector3();
const lockCameraRight = new THREE.Vector3();
const lockProjectedCenter = new THREE.Vector3();
const lockProjectedEdge = new THREE.Vector3();
const lockTargetProjected = new THREE.Vector3();
const outOfRangeLocalOffset = new THREE.Vector3();
let lockCircleCenterX = window.innerWidth * 0.5;
let lockCircleCenterY = window.innerHeight * 0.5;
let lockCircleRadius = 90;
type CombatLockState = 'SEARCHING' | 'LOCKED';
let selectedCombatTarget: { remote: RemotePlayer; distance: number; locked: boolean } | null = null;
let rangeFeedbackTargetId: string | null = null;
let rangeFeedbackWasInRange = false;
let rangeFeedbackTransition: 'in' | 'out' | null = null;
let rangeFeedbackTransitionUntil = 0;
let rangeFeedbackRenderedAt = -Infinity;
let lockedTargetId: string | null = null;
let serverLockedTargetId: string | null = null;
let localHeat = 0;
let localHeatMultiplier = 1;
let combatLockState: CombatLockState = 'SEARCHING';
let requestedLockTargetId: string | null = null;
let requestedManualAimX = 0;
let requestedManualAimY = 0;
let lockValidationElapsed = Number.POSITIVE_INFINITY;
let combatQaElement: HTMLPreElement | undefined;
let combatQaDetail = 'awaiting target';

if (combatQaMode) {
  combatQaElement = document.createElement('pre');
  combatQaElement.className = 'stability-qa-panel';
  combatQaElement.style.top = 'auto';
  combatQaElement.style.bottom = '12px';
  combatQaElement.textContent = 'COMBAT QA\nawaiting target';
  document.body.append(combatQaElement);
}

function networkLifeState(lifeState: PlayerLifeState | undefined): PlayerLifeState {
  // An existing dev server can briefly be older than the hot-reloaded client.
  // Its player transforms are live/targetable, so absent lifecycle metadata
  // must retain the legacy visible/alive behavior instead of hiding the mesh.
  return lifeState ?? 'alive';
}
const fallbackMapLayer: WorldMapLayer = {
  bounds: { minX: -WORLD_SIZE / 2, maxX: WORLD_SIZE / 2, minZ: -WORLD_SIZE / 2, maxZ: WORLD_SIZE / 2 },
};
const worldMap = new WorldMap(
  worldMapOverlayElement,
  worldMapCanvas,
  worldMapRecenterElement,
  cityWorld.mapLayer ?? fallbackMapLayer,
  airports,
  (nextWaypoint) => {
    waypoint = nextWaypoint;
    updateCoinObjective();
    updateNavigationHud();
  },
  (challengeId) => {
    if (skyChallenges?.activate(challengeId)) updateSkyChallengeHud();
  },
);

function contractMapTarget(): Waypoint | null {
  if (!activeContract) return null;
  const airport = airportById(activeContract.definition.destinationAirportId);
  return { x: airport.x, z: airport.z, label: airport.name };
}

function updateWorldMap(direction: THREE.Vector3): void {
  const context=worldMapMissionContext(journeyAttempt,journeyMode);
  const worldActivities=!journeyMode&&!skyDuelMode&&!airAssaultMode&&!trainingRequested&&!soloExploreMode;
  const worldDiscoveries=!journeyMode&&!skyDuelMode&&!airAssaultMode&&!trainingRequested;
  const eventObjective = cityEvent ? eventObjectiveForLocal(cityEvent) : undefined;
  const activeMission = serverProfile.missions[cityId]?.active;
  const activeMissionDefinition = activeMission && missionForCity(cityId, activeMission.missionId);
  const missionTerritories = activeMissionDefinition ? missionRequirements(activeMissionDefinition, activeMission) : [];
  const mapPlayers:MapPlayer[]=[];
  if(!journeyMode&&!airAssaultMode&&!soloExploreMode&&!trainingRequested)for (const human of cityHumanRoster.values()) {
    if(human.playerId===localPlayerId||!humanHasActiveAircraft(human)||skyDuelMode&&human.playerId!==skyDuelUi?.opponentEntityId())continue;
    const track=humanRadarTracks.get(human.playerId);if(!track)continue;
    const remote=remotePlayers.get(human.playerId);
    mapPlayers.push({id:human.playerId,x:track.x,z:track.z,label:human.displayName,heading:remote?.plane.rotation.y,
      king:human.playerId===kingPlayerId,heatLevel:remote?.heatLevel??0,isBot:false,
      ownershipAccent:worldActivities?primaryTerritoryColorForPlayer(human.playerId):undefined,
      missionTarget:activeMission?.targetId===human.playerId||skyDuelMode});
  }
  if(!airAssaultMode&&!skyDuelMode&&!soloExploreMode&&!trainingRequested)for(const [id,remote]of remotePlayers){
    if(!remote.isBot||remote.cityId!==cityId||remote.entityType!=='player'||remote.lifeState!=='alive'||remote.health<=0||remote.timeSinceUpdate>remoteStateStaleSeconds||transportEscortInactive(remote))continue;
    if(journeyMode&&remote.plane.userData.rearGuardEscort&&!context.escorts)continue;
    if(journeyMode&&!(context.opponentIds.includes(id)||context.escorts&&remote.plane.userData.rearGuardEscort))continue;
    mapPlayers.push({id,x:remote.plane.position.x,z:remote.plane.position.z,label:remote.displayName,heading:remote.plane.rotation.y,
      king:false,heatLevel:remote.heatLevel,isBot:true,ownershipAccent:primaryTerritoryColorForPlayer(id),missionTarget:journeyMode||activeMission?.targetId===id});
  }
  if(airAssaultMode)for(const enemy of airAssaultUi?.activeEnemies()??[])mapPlayers.push({id:enemy.id,x:enemy.position.x,z:enemy.position.z,heading:enemy.rotation.y,label:'OPPONENT',isBot:true,missionTarget:true});
  const objectives:MapObjective[]=[];
  if(context.active&&journeyAttempt){
    const attempt=journeyAttempt;
    if(journeySharpshooterMission(attempt.missionId))for(const [stage,view]of sharpshooterViews){
      if(view.root.userData.attemptId!==attempt.attemptId||view.root.userData.pendingHit||!attempt.sharpshooter?.targets.some(target=>target.stage===stage))continue;
      objectives.push({id:`target-${stage}`,kind:'target',label:`TARGET ${stage+1}`,x:view.root.position.x,z:view.root.position.z});
    }
    const gate=journeyGates?.target();
    if(gate)objectives.push({id:`gate-${gate.index}`,kind:'gate',label:`${attempt.missionId===journeyDallas01.id?'RING':'GATE'} ${gate.index+1}`,x:gate.x,z:gate.z});
    const hop=airportHopDestination(true);
    if(hop)objectives.push({id:hop.id,kind:'airport',label:hop.name,x:hop.x,z:hop.z});
    if(transportView?.hasState&&transportViewAttemptId===attempt.attemptId&&transportMissionHasLiveTarget(attempt))objectives.push({id:'giant',kind:'giant',label:journeyTransportLabel(attempt.missionId),x:transportView.position.x,z:transportView.position.z,heading:transportView.root.rotation.y});
    if(monsterView&&missionObjective?.id===`${attempt.attemptId}:monster`&&Number(attempt.monsterHealth??attempt.targetHealth)>0){
      const point=monsterView.combatTargetPosition;objectives.push({id:'monster',kind:'monster',label:'MONSTER',x:point.x,z:point.z});
    }
    if(attempt.missionId===journeyDallasCoinHunt01.id&&missionObjective&&attempt.coinHunt&&attempt.coinHunt.collected<journeyDallasCoinHunt01.coinCount)objectives.push({id:'coins',kind:'coins',label:'COIN TRAIL',x:missionObjective.position.x,z:missionObjective.position.z});
    if(attempt.heartPosition)objectives.push({id:'mission-repair',kind:'health',label:'REPAIR',x:attempt.heartPosition.x,z:attempt.heartPosition.z});
  }
  worldMap.update({
    position:airplane.position,forward:{x:direction.x,z:direction.z},king:worldActivities&&kingPlayerId===localPlayerId,
    players:mapPlayers,roster:[],objectives,waypoint,contractTarget:contractMapTarget(),
    challenges:worldActivities?skyChallenges?.getMapMarkers():[],
    events: worldActivities?[
      ...(cityEvent && eventObjective ? [{
        id: cityEvent.id, x: eventObjective.x, z: eventObjective.z,
        label: activeMissionDefinition?.type === 'event' && activeMissionDefinition.requirements.eventType === cityEvent.eventType
          ? cityEvent.eventType === 'aceIntercept' ? 'ACE TARGET' : cityEvent.eventType === 'vipEscort' ? 'VIP' : 'NEXT GOLD GATE'
          : cityEvent.name,
        lifecycle: cityEvent.lifecycle, mostWanted: cityEvent.eventType === 'mostWanted',
        missionTarget: activeMissionDefinition?.type === 'event' && activeMissionDefinition.requirements.eventType === cityEvent.eventType,
      }] : []),
      ...(activeMissionDefinition && activeMission ? (() => {
        const target = missionLocationTarget(activeMissionDefinition, activeMission);
        return target ? [{
          id: `mission-${activeMission.attemptId}-${activeMission.sequenceIndex ?? 0}`,
          x: target.x, z: target.z, label: target.label, lifecycle: 'active' as const, missionTarget: true,
        }] : [];
      })() : []),
    ]:[],
    discoveries:worldDiscoveries?discoverySystem?.getMapMarkers():[],
    discoveryProgress:worldDiscoveries?(()=>{const progress=discoverySystem?.getProgress();return progress?{cityName:cityDisplayNames[cityId],...progress}:undefined;})():undefined,
    territories:!cityRules.territoriesEnabled||skyDuelMode||airAssaultMode||soloExploreMode||trainingRequested?[]:territoryDefinitions.filter(definition=>context.territoryIds===undefined||context.territoryIds.includes(definition.id)).map(definition=>{
      const state=displayedTerritoryState(definition.id);
      return {id:definition.id,label:territoryDisplayName(definition),bounds:definition.bounds,
        color:state?.controllerId?state.ownerColor??definition.fixedColor:neutralTerritoryColor,
        missionTarget:journeyMode||missionTerritories.includes(definition.id),controllerName:state?.controllerName,
        status:state?.contested?'Contested':state?.controllerId===localPlayerId?'Owned by you':state?.controllerName?`Owned by ${state.controllerName}`:'Neutral',
        captureProgress:state?.captureProgress??0,contested:state?.contested??false};
    }),
    repairs:skyDuelMode?[]:airAssaultMode?airAssaultRepairBeacons:repairMapMarkers,
  });
}

const flightMenuMode = journeyMode ? 'single' : trainingRequested ? 'training' : soloExploreMode ? 'explore' : 'multiplayer';
const defaultFlightMenuSection: PilotMenuSection = flightMenuMode === 'single' ? 'MISSION' : 'CONTROLS';
const pilotMenu = new PilotMenu(pilotMenuOverlayElement, (section) => {
  if (section !== 'PROGRESS' || !connectionReady()) return;
  if (!syntheticAnalytics) {
    if (!publicPushDeliveryEnabled || freeIosBuild) return;
    try { if (!localStorage.getItem('push.registered')) return; } catch { return; }
  }
  socket.send(JSON.stringify({ type: 'analyticsEvent', event: 'daily_flight_plan_viewed' }));
}, flightMenuMode ? {
  flightMode: flightMenuMode,
  sections: flightMenuMode === 'single' ? ['MISSION', 'CONTROLS', 'AUDIO', 'HELP'] : ['CONTROLS', 'AUDIO', 'HELP'],
  closeLabel: 'Back to flight',
  showFlightActions: false,
  forfeitMatch: skyDuelMode ? () => requestFlightExit() : undefined,
  showContextStatus: false,
  beforeClose: () => {
    if (flightMenuMode !== 'single' || !journeyPaused) return true;
    resumeJourney();
    return false;
  },
} : {});

function showFlightDialog(title: string, body: string, actions: readonly FlightDialogAction[], onDismiss?: () => void): void {
  clearHeldActions();
  mobileInput.reset();
  resetCameraPointers();
  showSharedFlightDialog(title, body, actions, onDismiss);
}
function cityGuidePreferenceKey(): string { return `airport-chaos-city-guide-v1:${serverProfile.pilotId}:${cityId}`; }
let cityGuideSeenThisSession = false;
function cityGuideSeen(): boolean {
  if (cityGuideSeenThisSession) return true;
  try { return localStorage.getItem(cityGuidePreferenceKey()) === 'seen'; } catch { return false; }
}
function markCityGuideSeen(): void {
  cityGuideSeenThisSession = true;
  try { localStorage.setItem(cityGuidePreferenceKey(), 'seen'); } catch { /* optional preference */ }
}
function openCityGuide(): void {
  if (guidedTutorialActive || trainingRequested) return;
  pilotMenu.close();
  const briefing = cityDefinition(cityId)?.briefing;
  if (!briefing) return;
  const firstVisit = !cityGuideSeen();
  const dismiss = (): void => { markCityGuideSeen(); if (firstVisit) offerDallasPracticeSuggestion(serverProfile); };
  showFlightDialog(briefing.title, briefing.summary, [
    { label: 'START FLYING', run: dismiss },
    { label: 'CITY MISSIONS', secondary: true, run: () => { markCityGuideSeen(); openPilotMenu('MISSIONS'); } },
  ], dismiss);
}
let pendingFirehawkPromotionMission: string | undefined;
let firehawkPromotionSessionShown = false;
let firehawkPromotionRequestSent = false;
let firehawkPromotionRetryTimer: number | undefined;
function requestFirehawkPromotionWhenSafe(): void {
  if (freeIosBuild || !pendingFirehawkPromotionMission || firehawkPromotionSessionShown || firehawkPromotionRequestSent) return;
  window.clearTimeout(firehawkPromotionRetryTimer);
  if (document.hidden || crashed || guidedTutorialActive || flightDialogOpen() || pilotMenu.isOpen() ||
      lockingThreatIds.size > 0 || performance.now() < incomingFireUntil || !connectionReady()) {
    firehawkPromotionRetryTimer = window.setTimeout(requestFirehawkPromotionWhenSafe, 1_000);
    return;
  }
  firehawkPromotionRequestSent = true;
  socket.send(JSON.stringify({ type: 'firehawkPromotionRequest', missionId: pendingFirehawkPromotionMission }));
}
async function showFirehawkPromotion(offer: Extract<ServerMessage, { type: 'firehawkPromotionOffer' }>): Promise<void> {
  if (freeIosBuild || firehawkPromotionSessionShown || serverProfile.aircraftEntitlements.includes(firehawkProduct.entitlement)) return;
  firehawkPromotionSessionShown = true;
  pendingFirehawkPromotionMission = undefined;
  window.clearTimeout(firehawkPromotionRetryTimer);
  const openOffer = (): void => {
    if (onGround && !crashed && openGarage()) { aircraftGarage.focusAircraft('fighter'); return; }
    requestFlightExit(true);
  };
  showFlightDialog('NEED MORE SPEED & AGILITY?', 'Firehawk is our fastest and most agile combat aircraft currently available.', [
    { label: offer.trialEligible ? 'TRY FIREHAWK — 5 MIN FREE' : 'VIEW FIREHAWK — 2,400 SKY TOKENS', run: openOffer },
    { label: 'NOT NOW', secondary: true, run: () => undefined },
  ]);
}

function pilotChallengeSuitability(type: string): string {
  if (type === 'precision' || type === 'lowAltitude') return 'Skyrift Scout friendly';
  if (type === 'corkscrew' || type === 'dive') return 'Redspear Fighter friendly';
  if (type === 'speed' || type === 'climb') return 'Wayfarer Jet or Redspear Fighter';
  return 'Any aircraft';
}

function playerFacingEventDetail(event: NetworkCityEvent): string {
  switch (event.eventType) {
    case 'mostWanted': return 'The marked pilot survives for the reward; destroy them first to claim the bounty.';
    case 'supplyDrop': return /golden/i.test(event.name) ? 'Reach the rare Golden Drop first and hold the pickup zone.' : 'Reach the drop first and hold the pickup zone.';
    case 'skyRush': return 'Fly the temporary gate route fastest for the top reward.';
    case 'riskZone': return 'Build a bonus inside the zone, then leave safely to bank it.';
    case 'emergencyEscort': return 'Fly near the event aircraft until it reaches its destination.';
    case 'cargoConvoy': return `Escort the ${cityDisplayNames.dallas} cargo convoy to build shared progress.`;
    case 'aceIntercept': return 'Track and destroy the elite event aircraft; Score scales with your contribution.';
    case 'vipEscort': return 'Stay near the VIP aircraft until it reaches the city center for a shared reward.';
    case 'goldenSkyRun': return 'Race the rare high-value gate route before time expires.';
    case 'cityEmergency': return 'Survive the temporary emergency corridor, then leave safely to collect your reward.';
    case 'stormLanding': return `Land safely at ${dallasAirportNames.love} before the storm clears.`;
    case 'fogApproach': return `Land safely at ${dallasAirportNames.addison} through the fog.`;
    case 'cargoRush': return `Collect the cargo, then land at ${dallasAirportNames.executive}.`;
    case 'soloAirportSprint': return 'Land at the marked airport before time runs out.';
  }
}

function formatActionDistance(distance: number | undefined): string {
  if (distance === undefined) return '';
  return distance >= 1000 ? `${(distance / 1000).toFixed(1)} km` : `${Math.round(distance)} m`;
}

function setActivityWaypoint(x: number, z: number, label: string): void {
  waypoint = { x, z, label };
  updateNavigationHud();
}

const tutorialPanel = document.createElement('section');
tutorialPanel.className = 'guided-tutorial-panel'; tutorialPanel.hidden = true;
tutorialPanel.innerHTML = `
  <header><small>FLIGHT INSTRUCTOR</small><span data-tutorial-progress></span></header>
  <h2 data-tutorial-title tabindex="-1" aria-live="polite">THROTTLE</h2>
  <p data-tutorial-explanation></p>
  <ul class="tutorial-navigation-details" data-tutorial-navigation hidden>
  <li>You are in the center.</li>
  <li>Radar shows aircraft, airports, and goals near you.</li>
  </ul>
  <div class="tutorial-control-instruction" data-tutorial-control-instruction aria-live="polite"></div>
  <button type="button" class="tutorial-navigation-next" data-tutorial-navigation-next hidden>CONTINUE</button>
  <div class="tutorial-power" data-tutorial-power hidden>
    <span>POWER <b data-tutorial-power-value>0%</b></span>
    <i><b data-tutorial-power-bar></b></i>
  </div>
  <div class="guided-tutorial-actions">
    <button type="button" data-guided-skip>SKIP TRAINING</button>
    <button type="button" data-guided-exit>EXIT TRAINING</button>
  </div>
  <div class="tutorial-completion-actions" data-tutorial-completion-actions hidden>
    <button type="button" data-training-play>CONTINUE</button>
    <button type="button" data-training-replay>Replay Training</button>
    <button type="button" data-training-practice>Free Practice</button>
  </div>`;
gameplayInfoCard.attachTutorial(tutorialPanel);
const tutorialActions=tutorialPanel.querySelector<HTMLElement>('.guided-tutorial-actions')!;
const tutorialCompletionActions=tutorialPanel.querySelector<HTMLElement>('[data-tutorial-completion-actions]')!;
const tutorialMapCoach=document.createElement('aside');
tutorialMapCoach.className='tutorial-map-coach';tutorialMapCoach.hidden=true;
tutorialMapCoach.tabIndex=-1;tutorialMapCoach.setAttribute('role','region');tutorialMapCoach.setAttribute('aria-label','City map training');
tutorialMapCoach.innerHTML=`<small>NAVIGATION 2 / 4</small><strong>CITY MAP</strong><ul>
  <li>Markers show pilots, airports, and places to fly.</li>
  <li>Territory borders show controlled areas in capture zones.</li>
  <li>Choose a marker or tap the map to set a waypoint.</li>
  </ul><button type="button" data-navigation-continue>CONTINUE</button>`;
worldMapOverlayElement.querySelector('.world-map-card')!.append(tutorialMapCoach);
function syncTutorialNavigationMap():void{
  const visible=guidedTutorialActive&&tutorialNavigationCoach==='map'&&worldMap.isOpen();
  tutorialMapCoach.hidden=!visible;
  worldMapOverlayElement.classList.toggle('tutorial-navigation-map',visible);
  const panelStage=tutorialNavigationCoach==='players'||tutorialNavigationCoach==='territories';
  const showInfoCard=panelStage||guidedTutorialActive||journeyMode||launchMode==='free-fly'&&!trainingRequested;
  missionStatusLayer.classList.toggle('journey-status-layer',showInfoCard);
  gameplayInfoElement.classList.toggle('has-tutorial', guidedTutorialActive);
  gameplayInfoCard.setMode(panelStage?'multiplayer':guidedTutorialActive?'tutorial':journeyMode?(journeyAttempt?.missionId===journeyDallasCapture01.id?'mission-territories':'mission'):showInfoCard?'multiplayer':'none');
  if(tutorialNavigationCoach==='players'||tutorialNavigationCoach==='territories')gameplayInfoCard.setTab(tutorialNavigationCoach);
  cityTerritoriesPanel.setEmptyMessage(guidedTutorialActive&&!cityRules.territoriesEnabled?`AVAILABLE IN ${cityDisplayNames.dallas.toUpperCase()}`:'');
}
function setTutorialNavigationCoach(stage:TutorialNavigationCoach):void{
  tutorialNavigationCoach=stage;syncTutorialNavigationMap();renderTutorialPanel();
  tutorialPanel.querySelector<HTMLElement>('[data-tutorial-title]')!.focus();
}
function finishTutorialNavigationCoach():void{
  if(!tutorialNavigationCoach)return;
  tutorialNavigationCoach=undefined;tutorialNavigationCoachSeen=true;
  syncTutorialNavigationMap();
  resetTutorialLessonMetrics();renderTutorialPanel();
  tutorialPanel.querySelector<HTMLElement>('[data-tutorial-title]')!.focus();
}
function advanceTutorialNavigationCoach():void{
  if(tutorialNavigationCoach==='players')setTutorialNavigationCoach('territories');
  else if(tutorialNavigationCoach==='territories')finishTutorialNavigationCoach();
}
tutorialPanel.querySelector<HTMLButtonElement>('[data-tutorial-navigation-next]')!.addEventListener('click',advanceTutorialNavigationCoach);
tutorialMapCoach.querySelector<HTMLButtonElement>('[data-navigation-continue]')!.addEventListener('click',()=>worldMap.setOpen(false));
new MutationObserver(()=>{if(tutorialNavigationCoach==='map'&&!worldMap.isOpen())setTutorialNavigationCoach('players');})
  .observe(worldMapOverlayElement,{attributes:true,attributeFilter:['class']});
const tutorialDimmer=document.createElement('div');
tutorialDimmer.className='tutorial-focus-dimmer';tutorialDimmer.hidden=true;tutorialDimmer.setAttribute('aria-hidden','true');
document.body.append(tutorialDimmer);
const trainingModeLabel=document.createElement('div');
trainingModeLabel.className='training-mode-label';trainingModeLabel.hidden=true;
trainingModeLabel.innerHTML='<strong>TRAINING MODE · NO REWARDS</strong><div><button type="button" data-training-real>PLAY FOR REAL</button><button type="button" data-training-restart>RESTART TRAINING</button><button type="button" data-training-leave>EXIT</button></div>';
document.body.append(trainingModeLabel);
tutorialActions.querySelector('[data-guided-skip]')!.addEventListener('click', () => {void endTrainingAndNavigate('city');});
tutorialActions.querySelector('[data-guided-exit]')!.addEventListener('click', () => {void endTrainingAndNavigate('hub');});
function flightPilotGuard() {
  const pilotId = serverProfile.pilotId;
  return pilotGuard(pilotId, () => !identityTransitionInProgress && pilotId === connectedPilot &&
    pilotId === sessionPilot && pilotId === serverProfile.pilotId);
}

async function updateFlightProfile(body: object, pilot = flightPilotGuard()): Promise<NetworkProfile | undefined> {
  const response = await apiFetch(apiUrl('/api/profile'), {
    method: 'POST', headers: pilot.headers, body: JSON.stringify(body),
  });
  // Mission exit can recheck a changed attempt, never a rejected session.
  if (response.status === 401 || response.status === 403 || response.status === 409) throw new Error('PILOT CHANGED');
  if (!response.ok) return undefined;
  const profile: unknown = await response.json();
  if (!isNetworkProfile(profile) || !pilot.accepts(profile)) throw new Error('PILOT CHANGED');
  return profile;
}

async function postTrainingSlides(action:'start'|'advance',slideIndex?:number,slideId?:string):Promise<boolean>{
  try{
    return !!(await updateFlightProfile({ tutorialSlides: { action, slideIndex, slideId } }));
  }catch{return false;}
}
let screenplayFlightPaused=false;
let screenplayControlStartedAt=0;
let screenplayControlHeading=0;
let screenplayControlAltitude=0;
let screenplayTargetHitPending=false;
let screenplayMapViewed=false;
let screenplayLandingLastInputAt=0;
let screenplayLandingVerified=false;
let trainingCrashFeedback='';
let trainingPaused=false;
let trainingPauseDeadlineAt=0;
let trainingPauseSlideIndex=0;
let trainingResumePending=false;
let trainingPauseTimer:number|undefined;
const trainingPauseOverlay=document.createElement('div');
trainingPauseOverlay.id='training-pause-overlay';
trainingPauseOverlay.hidden=true;
trainingPauseOverlay.innerHTML='<section class="training-pause-card"><h2>RESUME YOUR FLIGHT?</h2><p>Continue within <strong data-training-pause-time>02:00</strong> or restart training.</p><button type="button" data-training-resume>RESUME FLIGHT</button><small data-training-pause-status></small></section>';
flightGameRoot.append(trainingPauseOverlay);
const trainingPauseTime=trainingPauseOverlay.querySelector<HTMLElement>('[data-training-pause-time]')!;
const trainingPauseStatus=trainingPauseOverlay.querySelector<HTMLElement>('[data-training-pause-status]')!;
const trainingResumeButton=trainingPauseOverlay.querySelector<HTMLButtonElement>('[data-training-resume]')!;
function updateTrainingPause():void{
  if(!trainingPaused)return;
  const seconds=Math.max(0,Math.ceil((trainingPauseDeadlineAt-Date.now())/1_000));
  trainingPauseTime.textContent=`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
  trainingResumeButton.disabled=seconds===0||!connectionReady()||trainingResumePending||document.hidden;
  trainingPauseStatus.textContent=seconds===0?'Training paused too long. Restart training.':
    !connectionReady()?'Reconnecting…':'';
}
function pauseTraining():void{
  if(!trainingSlides.isOpen()||trainingPaused)return;
  trainingPaused=true;trainingPauseDeadlineAt=Date.now()+journeyPauseLimitMs;
  trainingPauseSlideIndex=trainingSlides.currentIndex();
  trainingSlides.suspend();screenplayFlightPaused=true;
  clearHeldActions();mobileInput.reset();
  trainingPauseTimer=window.setInterval(updateTrainingPause,1_000);
  trainingPauseOverlay.hidden=false;updateTrainingPause();
}
function clearTrainingPause():void{
  trainingPaused=false;trainingResumePending=false;
  window.clearInterval(trainingPauseTimer);trainingPauseTimer=undefined;
  trainingPauseOverlay.hidden=true;
}
trainingResumeButton.addEventListener('click',()=>{
  if(!trainingPaused||trainingResumePending||Date.now()>=trainingPauseDeadlineAt||!connectionReady())return;
  trainingResumePending=true;updateTrainingPause();
  socket.send(JSON.stringify({type:'trainingResume'}));
});
window.addEventListener('pagehide',pauseTraining);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseTraining();else updateTrainingPause();});
let screenplayZoomTravel = 0;
const trainingSlides=new TrainingSlides({
  host:gameplayInfoElement,
  gameRoot:flightGameRoot,
  getPlaneScreenPosition:()=>{
    camera.updateMatrixWorld();
    const point=airplane.getWorldPosition(new THREE.Vector3()).project(camera);
    if(!Number.isFinite(point.x)||!Number.isFinite(point.y)||Math.abs(point.x)>1||Math.abs(point.y)>1||Math.abs(point.z)>1)return undefined;
    const canvas=renderer.domElement.getBoundingClientRect();
    return{x:canvas.left+(point.x+1)*canvas.width/2,y:canvas.top+(1-point.y)*canvas.height/2};
  },
  onOpen:()=>{
    trainingSlidesOpen=true;screenplayFlightPaused=true;
    screenplayDallasUnlockAt=undefined;
    mobileInput.setDemoActive(true);tutorialPanel.hidden=true;tutorialDimmer.hidden=true;
    flightGameRoot.classList.remove('training-start-pending');
  },
  onClose:()=>{
    clearTrainingPause();
    trainingSlidesOpen=false;screenplayFlightPaused=false;
    mobileInput.setDemoActive(false);clearHeldActions();mobileInput.reset();tutorialPanel.hidden=true;tutorialDimmer.hidden=true;
  },
  onSkip:()=>endTrainingAndNavigate('city'),
  onStage:(step)=>{
    screenplayZoomTravel = 0;
    clearHeldActions();mobileInput.reset();mobileInput.clearDemoSteering();
    screenplayFlightPaused=true;screenplayControlStartedAt=0;screenplayTargetHitPending=false;screenplayMapViewed=false;screenplayLandingLastInputAt=0;screenplayLandingVerified=false;
    if(step==='takeoff')mobileInput.setThrottleState(Math.max(throttle,.8));
    else if(step==='landing'||!onGround)mobileInput.setThrottleState(throttle);
    if(step==='approach')setActivityWaypoint(centralAirport.x,centralAirport.z,centralAirport.name);
  },
  onReady:()=>{screenplayControlStartedAt=0;screenplayMapViewed=false;},
  onStageEnd:()=>{
    screenplayFlightPaused=true;screenplayControlStartedAt=0;clearHeldActions();mobileInput.reset();
  },
  onAdvance:(index,step)=>postTrainingSlides('advance',index,step),
  onComplete:async()=>{
    try{
      const profile = await updateFlightProfile({ tutorialSlides: { action: 'complete' } });
      if (!profile) return false;
      if(!serverProfile.tutorial.completedAt&&profile.tutorial?.dallasUnlocked&&typeof profile.tutorial.completedAt==='number')
        screenplayDallasUnlockAt=profile.tutorial.completedAt;
      return true;
    }catch{return false;}
  },
  onFinished:()=>{
    tutorialIntroPending=false;screenplayFlightPaused=true;
    audioManager.playResult(true, 'milwaukee-training-complete');
    hapticsManager.emit('rewardSuccess','milwaukee-training-complete');
    showTrainingResult();
  },
});
window.addEventListener('online',()=>trainingSlides.retryPendingSave());
function completeTrainingTargetHit():void{
  if(trainingSlides.currentStep()!=='fire')return;
  screenplayTargetHitPending=true;
  if(!trainingSlides.isPlayerTurn('fire'))return;
  screenplayTargetHitPending=false;
  trainingSlides.completeAction('fire');
}
function updateTrainingScreenplay(delta:number):void{
  if(trainingPaused)return;
  const step=trainingSlides.currentStep();
  if(!step||!trainingSlides.isPlayerTurn(step)||crashed)return;
  if(step==='fire'&&screenplayTargetHitPending)completeTrainingTargetHit();
  if(step==='cameraLook'||step==='cameraZoom')
    trainingSlides.updateProgress(step,delta);
  const now=performance.now();
  const steering=mobileInput.getSteeringInput();
  const climb=heldActions.has('pitchUp')||steering.y<-.2;
  const descend=heldActions.has('pitchDown')||steering.y>.2;
  const left=heldActions.has('yawLeft')||steering.x<-.2;
  const right=heldActions.has('yawRight')||steering.x>.2;
  let control=false;
  if(step==='throttle'){
    control=heldActions.has('throttleUp')||(mobileInput.getThrottleTarget()??0)>=.7;
    screenplayFlightPaused=!control;
    if(control)trainingSlides.beginAction(step);
    if(control&&currentSpeed>=currentAircraft.takeoffSpeed&&takeoffRollMeters>=currentAircraft.minimumTakeoffRoll)
      trainingSlides.recordAction(step);
    trainingSlides.updateProgress(step,delta,control);
    return;
  }
  if(step==='takeoff'){
    screenplayFlightPaused=!climb;
    if(climb)trainingSlides.beginAction(step);
    if(climb&&!onGround)trainingSlides.recordAction(step);
    trainingSlides.updateProgress(step,delta,climb);
    return;
  }
  if(step==='turnLeft'||step==='turnRight'||step==='climb'||step==='descend'){
    const turnLesson = step === 'turnLeft' || step === 'turnRight';
    control=step==='turnLeft'?left:step==='turnRight'?right:step==='climb'?climb:descend;
    // After turn practice starts, let the aircraft level out between inputs.
    if (control || !turnLesson) screenplayFlightPaused = !control;
    if(!control){screenplayControlStartedAt=0;return;}
    trainingSlides.beginAction(step);
    if(!screenplayControlStartedAt){
      screenplayControlStartedAt=now;screenplayControlHeading=heading;screenplayControlAltitude=altitudeAboveTerrain();
    }
    const turned=tutorialTurnProgress(step,heading-screenplayControlHeading)>.035;
    const altitudeChange=altitudeAboveTerrain()-screenplayControlAltitude;
    if(now-screenplayControlStartedAt>=800&&(
      ((step==='turnLeft'||step==='turnRight')&&turned)||
      (step==='climb'&&altitudeChange>3)||
      (step==='descend'&&(altitudeChange< -2||pitchControlStrength<-.35))
    ))trainingSlides.recordAction(step);
    trainingSlides.updateProgress(step,delta,control);
    return;
  }
  if(step==='approach'){
    if(screenplayMapViewed&&!worldMap.isOpen())trainingSlides.recordAction(step);
    trainingSlides.updateProgress(step,delta,screenplayMapViewed);
    return;
  }
  if(step==='landing'){
    if(screenplayLandingVerified){trainingSlides.completeAction(step);return;}
    control=heldActions.has('throttleDown')||heldActions.has('throttleUp')||climb||descend||left||right;
    if(control){screenplayLandingLastInputAt=now;trainingSlides.beginAction(step);}
    screenplayFlightPaused=screenplayLandingLastInputAt===0||now-screenplayLandingLastInputAt>8_000;
    if(control)trainingCrashFeedback='';
    trainingSlides.updateProgress(step,delta,control||onGround);
  }
}
let screenplayDallasUnlockAt:number|undefined;
function navigateToDallasUnlock():void{
  realtimeStopped = true;
  closeRealtimeSocket('Exit flight');
  const url=new URL(window.location.href);url.searchParams.delete(CITY_QUERY_PARAM);url.searchParams.delete('time');url.searchParams.delete('training');
  url.searchParams.set('entry','city');
  if(screenplayDallasUnlockAt!==undefined)url.searchParams.set('dallasUnlock',String(screenplayDallasUnlockAt));
  window.location.replace(url.href);
}
tutorialCompletionActions.querySelector('[data-training-play]')!.addEventListener('click',()=>{
  if(screenplayDallasUnlockAt!==undefined)navigateToDallasUnlock();
  else void endTrainingAndNavigate('city');
});
tutorialCompletionActions.querySelector('[data-training-replay]')!.addEventListener('click',restartGuidedTutorial);
tutorialCompletionActions.querySelector('[data-training-practice]')!.addEventListener('click',enterFreePractice);
trainingModeLabel.querySelector('[data-training-real]')!.addEventListener('click',()=>{void endTrainingAndNavigate('city');});
trainingModeLabel.querySelector('[data-training-restart]')!.addEventListener('click',restartGuidedTutorial);
trainingModeLabel.querySelector('[data-training-leave]')!.addEventListener('click',()=>{void endTrainingAndNavigate('hub');});
registerUiBackLayer({
  id: 'flight-recap',
  priority: uiBackPriority.modal,
  isActive: () => !flightRecapElement.hidden,
  close: () => { flightRecapElement.hidden = true; },
});
registerUiBackLayer({
  id: 'practice-city-suggestion',
  priority: uiBackPriority.modal + 10,
  isActive: () => !dallasPracticeSuggestionElement.hidden,
  close: dismissDallasPracticeSuggestion,
});
registerUiBackLayer({
  id: 'training-slides',
  priority: uiBackPriority.modal + 30,
  isActive: () => trainingSlides.isOpen() && !worldMap.isOpen(),
  close: () => { trainingSlides.close(); void endTrainingAndNavigate('hub'); },
});
registerUiBackLayer({
  id: 'training-session',
  // Let temporary tutorial surfaces such as the World Map close first.
  priority: uiBackPriority.surface - 1,
  isActive: () => guidedTutorialActive,
  close: () => {void endTrainingAndNavigate('hub');},
});
registerUiBackLayer({
  id: 'flight-launch-cinematic',
  priority: uiBackPriority.blockingModal + 10,
  isActive: () => flightLaunchState === 'active',
  close: skipNonMissionLaunch,
});
registerUiBackLayer({
  id: 'gameplay-perfect-landing-cinematic',
  priority: uiBackPriority.blockingModal + 5,
  isActive: () => cinematicDirector?.isSkippable() ?? false,
  close: () => { cinematicDirector?.skip(); },
});
registerUiBackLayer({
  id: 'contextual-hint',
  priority: uiBackPriority.transient,
  isActive: () => !contextualHintElement.classList.contains('hidden'),
  close: () => contextualHints.dismiss(),
});
const tutorialRing = new THREE.Mesh(new THREE.TorusGeometry(120, 8, 6, 48), new THREE.MeshBasicMaterial({color:0x5ffff0, toneMapped:false}));
tutorialRing.visible = false; scene.add(tutorialRing);
const tutorialBindings:TutorialBindings={
  throttleUp:actionKeyLabel('throttleUp'),throttleDown:actionKeyLabel('throttleDown'),
  pitchUp:actionKeyLabel('pitchUp'),pitchDown:actionKeyLabel('pitchDown'),
  turnLeft:actionKeyLabel('yawLeft'),turnRight:actionKeyLabel('yawRight'),
  aimLeft:actionKeyLabel('aimLeft'),aimRight:actionKeyLabel('aimRight'),
  aimUp:actionKeyLabel('aimUp'),aimDown:actionKeyLabel('aimDown'),fire:actionKeyLabel('fire'),
  cameraLook:cameraControlLabels.look,cameraZoom:cameraControlLabels.zoom,
};
function tutorialInputMode():'keyboard'|'touch'{return mobileInput.isTouchLayout()?'touch':'keyboard';}
function acknowledgeTutorialInput():void{
  if(!guidedTutorialActive||tutorialIntroPending||tutorialCompletionPending||tutorialStepCompleting||guidedTutorialStep==='freePractice'||guidedTutorialStep==='landing'||tutorialLockPreview)return;
  const feedback=tutorialDetectedInstruction(tutorialTakeoffRecovery?'takeoff':tutorialVisibleStep,tutorialInputMode(),mobileInput.getPitchInverted(),tutorialBindings);
  if(feedback===tutorialInputFeedback)return;
  tutorialInputFeedback=feedback;
  renderTutorialPanel();
}
function noteTutorialActionInput(action:FlightAction):void{
  const step=tutorialVisibleStep;
  const climbAction:FlightAction=mobileInput.getPitchInverted()?'pitchDown':'pitchUp';
  const descendAction:FlightAction=mobileInput.getPitchInverted()?'pitchUp':'pitchDown';
  const matches=tutorialTakeoffRecovery?action===climbAction
    :step==='throttle'?action==='throttleUp'
    :step==='takeoff'||step==='climb'?action===climbAction
    :step==='descend'?action===descendAction
    :step==='turnLeft'?action==='yawLeft'
    :step==='turnRight'?action==='yawRight'
    :step==='approach'?['yawLeft','yawRight','pitchUp','pitchDown'].includes(action)
    :step==='targetLock'?['aimLeft','aimRight','aimUp','aimDown'].includes(action)
    :step==='fire'?action==='fire'
    :false;
  if(matches)acknowledgeTutorialInput();
}
function noteTutorialThrottleInput(_value:number):void{
  if(tutorialVisibleStep==='throttle')acknowledgeTutorialInput();
}
function updateTutorialImmediateFeedback():void{
  if(!guidedTutorialActive||tutorialInputFeedback||tutorialStepCompleting||tutorialLockPreview)return;
  const steering=mobileInput.getSteeringInput();
  const step=tutorialVisibleStep;
  const inverted=mobileInput.getPitchInverted();
  const climbAction:FlightAction=inverted?'pitchDown':'pitchUp';
  const descendAction:FlightAction=inverted?'pitchUp':'pitchDown';
  const touchClimb=inverted?steering.y>.12:steering.y<-.12;
  const touchDescend=inverted?steering.y<-.12:steering.y>.12;
  const detected=tutorialTakeoffRecovery?heldActions.has(climbAction)||touchClimb
    :step==='takeoff'||step==='climb'?heldActions.has(climbAction)||touchClimb
    :step==='descend'?heldActions.has(descendAction)||touchDescend
    :step==='turnLeft'?heldActions.has('yawLeft')||steering.x<-.12
    :step==='turnRight'?heldActions.has('yawRight')||steering.x>.12
    :step==='approach'?heldActions.has('yawLeft')||heldActions.has('yawRight')||heldActions.has('pitchUp')||heldActions.has('pitchDown')||Math.abs(steering.x)>.12||Math.abs(steering.y)>.12
    :step==='cameraLook'?tutorialCameraTravel>0
    :step==='cameraZoom'?tutorialZoomTravel>0
    :step==='targetLock'?heldActions.has('aimLeft')||heldActions.has('aimRight')||heldActions.has('aimUp')||heldActions.has('aimDown')
    :step==='fire'?heldActions.has('fire')
    :step==='throttle'?heldActions.has('throttleUp')
    :false;
  if(detected)acknowledgeTutorialInput();
}
function tutorialMenuOpen(): boolean {
  return pilotMenu.isOpen()||aircraftGarage.isOpen()||worldMap.isOpen()||flightTutorial.isOpen();
}
function renderTutorialPanel(): void {
  const completion=tutorialCompletionPending&&guidedTutorialStep==='freePractice';
  const panelHidden=!guidedTutorialActive||tutorialIntroPending||tutorialExitPending||(!completion&&guidedTutorialStep==='freePractice')||tutorialMenuOpen();
  tutorialPanel.hidden=panelHidden;tutorialDimmer.hidden=panelHidden;
  tutorialActions.hidden=completion;tutorialCompletionActions.hidden=!completion;
  const mode=tutorialInputMode();
  const inverted=mobileInput.getPitchInverted();
  let guidance=tutorialInstruction(completion?'freePractice':guidedTutorialStep,mode,inverted,tutorialBindings);
  let resumeTakeoff=false;
  if(!completion&&guidedTutorialStep!=='freePractice'){
    if(guidedTutorialStep==='landing'&&!onGround)tutorialLandingNeedsTakeoff=false;
    resumeTakeoff=tutorialSteps.indexOf(guidedTutorialStep)>1&&onGround&&(guidedTutorialStep!=='landing'||tutorialLandingNeedsTakeoff);
    if(tutorialVisibleStep!==guidedTutorialStep||tutorialTakeoffRecovery!==resumeTakeoff){tutorialVisibleStep=guidedTutorialStep;tutorialTakeoffRecovery=resumeTakeoff;tutorialInputFeedback='';}
    guidance=resumeTakeoff?tutorialTakeoffRecoveryInstruction(guidedTutorialStep,mode,inverted,tutorialBindings):tutorialInstruction(guidedTutorialStep,mode,inverted,tutorialBindings);
  }
  if(!completion&&guidedTutorialStep==='targetLock'&&tutorialLockPreview&&!resumeTakeoff)guidance=tutorialLockPreviewInstruction();
  if(!completion&&guidedTutorialStep==='landing'&&!resumeTakeoff){
    if(!guidedTutorialTargetAirport){guidedTutorialTargetAirport=centralAirport;setActivityWaypoint(centralAirport.x,centralAirport.z,centralAirport.name);}
    const airport=guidedTutorialTargetAirport;
    const landingStage=tutorialLandingCoachStage({airport,position:airplane.position,heading,speed:currentSpeed,
      verticalSpeed,altitude:altitudeAboveTerrain(),throttle,stallSpeed:currentAircraft.stallSpeed,takeoffSpeed:currentAircraft.takeoffSpeed,
      safeLandingSpeed:currentAircraft.safeLandingSpeed,safeDescentRate:currentAircraft.safeDescentRate,
      landingTilt:currentAircraft.landingTilt,roll,pitch,landingAssistActive});
    const now=performance.now();
    if(tutorialLandingStage===landingStage)tutorialLandingCandidateStage=undefined;
    else{
      if(tutorialLandingCandidateStage!==landingStage){tutorialLandingCandidateStage=landingStage;tutorialLandingCandidateSince=now;}
      if(tutorialLandingStageChangedAt===Number.NEGATIVE_INFINITY||
        (now-tutorialLandingCandidateSince>=350&&now-tutorialLandingStageChangedAt>=600)){
        tutorialLandingStage=landingStage;tutorialLandingStageChangedAt=now;tutorialLandingCandidateStage=undefined;
      }
    }
    guidance=tutorialLandingCoachInstruction(tutorialLandingStage,mode,inverted,tutorialBindings);
  }
  const titleElement=tutorialPanel.querySelector<HTMLElement>('[data-tutorial-title]')!;
  const progressElement=tutorialPanel.querySelector('[data-tutorial-progress]')!;
  const explanation=tutorialPanel.querySelector<HTMLElement>('[data-tutorial-explanation]')!;
  const navigationDetails=tutorialPanel.querySelector<HTMLElement>('[data-tutorial-navigation]')!;
  const controlInstruction=tutorialPanel.querySelector<HTMLElement>('[data-tutorial-control-instruction]')!;
  const power=tutorialPanel.querySelector<HTMLElement>('[data-tutorial-power]')!;
  const powerValue=tutorialPanel.querySelector<HTMLElement>('[data-tutorial-power-value]')!;
  const powerBar=tutorialPanel.querySelector<HTMLElement>('[data-tutorial-power-bar]')!;
  const navigationNext=tutorialPanel.querySelector<HTMLButtonElement>('[data-tutorial-navigation-next]')!;
  const navigationStage=tutorialNavigationCoach;
  const navigationRadar=navigationStage==='radar';
  const navigationCopy:Partial<Record<TutorialNavigationCoach,{title:string;explanation:string;instruction:string;progress:string}>>={
    radar:{title:'NAVIGATION RADAR',explanation:'You are in the center. Radar shows aircraft, airports, and goals near you.',instruction:mode==='touch'?'TAP RADAR TO OPEN THE MAP.':'CLICK RADAR TO OPEN THE MAP.',progress:'NAVIGATION 1 / 4'},
    players:{title:'PLAYERS',explanation:'See the real pilots flying in this city.',instruction:'This list shows who is flying.',progress:'NAVIGATION 3 / 4'},
    territories:{title:'TERRITORIES',explanation:`See who controls territory in ${cityDisplayNames.dallas}.`,instruction:`${cityDisplayNames.milwaukee} training has no territory data.`,progress:'NAVIGATION 4 / 4'},
  };
  const coached=navigationStage?navigationCopy[navigationStage]:undefined;
  const title=coached?.title??guidance.title;
  if(titleElement.textContent!==title)titleElement.textContent=title;
  tutorialPanel.dataset.lesson=guidedTutorialStep;
  progressElement.textContent=completion?'':coached?.progress??`STEP ${guidance.lesson} / ${tutorialSteps.length}`;
  const explanationText=coached?.explanation??(completion||guidedTutorialStep==='landing'?guidance.explanation:'');
  explanation.hidden=!explanationText;
  explanation.textContent=explanationText;
  navigationDetails.hidden=!navigationRadar;
  controlInstruction.hidden=completion;
  const instructionText=completion?'':coached?.instruction??(tutorialStepCompleting?'✓ COMPLETED':guidedTutorialStep==='landing'&&onGround&&!tutorialLandingNeedsTakeoff?'WAITING FOR LANDING CONFIRMATION':tutorialInputFeedback||guidance.controlInstruction);
  if(controlInstruction.textContent!==instructionText)controlInstruction.textContent=instructionText;
  navigationNext.hidden=navigationStage!=='players'&&navigationStage!=='territories';
  power.hidden=completion||Boolean(navigationStage)||guidedTutorialStep!=='throttle'||tutorialStepCompleting;
  if(!power.hidden){const percent=Math.round(throttle*100);powerValue.textContent=`${percent}%`;powerBar.style.width=`${percent}%`;}
  tutorialPanel.classList.toggle('is-complete',completion);
  tutorialPanel.classList.toggle('is-verified',tutorialStepCompleting);
  tutorialPanel.classList.toggle('has-input-feedback',Boolean(tutorialInputFeedback)&&!tutorialStepCompleting);
  let activeControl=navigationStage??guidance.control;
  if(panelHidden||completion||tutorialStepCompleting||guidedTutorialStep==='landing'&&onGround&&!tutorialLandingNeedsTakeoff)activeControl='';
  document.body.dataset.tutorialControl=activeControl;
}

function tutorialEvent(event:string,mode?:string):void{if(syntheticAnalytics && connectionReady())socket.send(JSON.stringify({type:'analyticsEvent',event,mode}));}
function validTutorialStepStates(value:unknown):value is Record<TutorialLessonStep,TutorialStepStatus>{
  if(!value||typeof value!=='object')return false;
  return tutorialSteps.every(step=>['pending','completed','skipped'].includes((value as Record<string,unknown>)[step] as string));
}
function applyTutorialStepStates(states:unknown):void{if(validTutorialStepStates(states))guidedTutorialSteps={...states};}
function nextPendingTutorialLesson():GuidedTutorialStep{return tutorialSteps.find(step=>guidedTutorialSteps[step]==='pending')??'freePractice';}
function restartGuidedTutorial():void{
  requestTutorialRunReset('replay');
}
function requestTutorialRunReset(reason:'crash'|'replay'):void{
  if(!cityRules.tutorialEnabled||!guidedTutorialActive||tutorialRunResetPending||!connectionReady())return;
  tutorialRunResetPending=true;clearHeldActions();mobileInput.reset();
  socket.send(JSON.stringify({type:'tutorialRunReset',tutorialResetReason:reason}));
}
function setGuidedTutorial(active:boolean,resumeSlideIndex?:number):void{
  if(!cityRules.tutorialEnabled)return;
  if(active) cinematicDirector.clearPresentation();
  ambientTraffic?.setTutorialMode(active);
  window.clearTimeout(tutorialAdvanceTimer);window.clearTimeout(tutorialLockPreviewTimer);tutorialStepCompleting=false;tutorialStepRequestPending=false;tutorialStepRequestStep=undefined;tutorialCompletionPresentationStep=undefined;tutorialStepReconciler.reset();
  const resumeNavigationMap=tutorialNavigationCoach==='map'&&worldMap.isOpen();
  guidedTutorialActive=active;guidedTutorialTargetAirport=undefined;tutorialCompletionPending=false;
  flightGameRoot.classList.toggle('multiplayer-flight', launchMode === 'free-fly' && !trainingRequested && !active);
  tutorialLandingIntentPending=undefined;
  tutorialTargetRequested=false;tutorialTargetRequestedAt=Number.NEGATIVE_INFINITY;tutorialTargetId=undefined;
  if(guidedTutorialSteps.cameraZoom!=='completed')tutorialNavigationCoachSeen=false;
  guidedTutorialStep=nextPendingTutorialLesson();
  tutorialNavigationCoach=active&&guidedTutorialStep==='approach'&&guidedTutorialSteps.cameraZoom==='completed'&&!tutorialNavigationCoachSeen?(resumeNavigationMap?'map':'radar'):undefined;
  syncTutorialNavigationMap();
  resetTutorialLessonMetrics();
  tutorialIntroPending=active&&resumeSlideIndex===undefined&&!tutorialIntroShown&&guidedTutorialStep!=='landing';
  if(tutorialIntroPending)tutorialIntroShown=true;
  tutorialPanel.hidden=!active||tutorialIntroPending;
  tutorialCompletionActions.hidden=true;
  tutorialDimmer.hidden=!active||tutorialIntroPending;
  trainingModeLabel.hidden=true;
  document.body.classList.toggle('tutorial-flight-active',active);
  if(active){
    clearHeldActions(); waypoint=null; setLocalTimePreset('day'); cityEvent=null; activeWeatherZone = undefined; document.body.dataset.weather='clear';
    ambientTraffic?.syncEventRoutes([]); ambientTraffic?.setStormEvent(false);
    skyChallenges?.cancel();
    applyServerSelectedAircraft('trainer', false);
    updateDynamicEventHud();
  }
  if(active&&guidedTutorialStep==='freePractice'){enterFreePractice();return;}
  renderTutorialPanel();
  if(active&&resumeSlideIndex!==undefined){
    mobileInput.setPitchInverted(false);
    trainingSlides.open(resumeSlideIndex);
  }else if(tutorialIntroPending){
    mobileInput.setPitchInverted(false);
    void postTrainingSlides('start').then(started=>{
      if(!guidedTutorialActive||!tutorialIntroPending)return;
      if(started)trainingSlides.open();
      else {
        flightGameRoot.classList.remove('training-start-pending');
        showProgressMessage('SERVER REQUIRED TO START TRAINING');
      }
    });
  }
}
function resetTutorialLessonMetrics():void{
  tutorialTurnLast=heading;tutorialMovementAmount=0;
  tutorialAltitudeOrigin=altitudeAboveTerrain();
  tutorialCameraTravel=0;tutorialZoomTravel=0;
  tutorialVisibleStep=guidedTutorialStep;tutorialTakeoffRecovery=false;tutorialLandingNeedsTakeoff=guidedTutorialStep==='landing'&&onGround;tutorialInputFeedback='';tutorialLandingStage='steady';tutorialLandingStageChangedAt=Number.NEGATIVE_INFINITY;tutorialLandingCandidateStage=undefined;
  window.clearTimeout(tutorialLockPreviewTimer);tutorialLockPreview=guidedTutorialStep==='targetLock';
  if(tutorialLockPreview)tutorialLockPreviewTimer=window.setTimeout(()=>{tutorialLockPreview=false;renderTutorialPanel();},1600);
}
async function endTrainingAndNavigate(destination:'city'|'hub',completion:'flight'|'slides'='flight'):Promise<boolean>{
  if(!guidedTutorialActive||tutorialExitPending)return false;
  tutorialExitPending=true;
  clearHeldActions();
  const status=completion==='slides'||guidedTutorialStep==='freePractice'||tutorialCompletionPending?'completed':'skipped';
  let firstDallasUnlockAt: number | undefined;
  try{
    const body=completion==='slides'?{tutorialSlides:{action:'complete'}}:{tutorialState:{version:TUTORIAL_VERSION,status}};
    const profile = await updateFlightProfile(body);
    if (!profile) throw new Error('Training session did not close');
    const completedAt=profile.tutorial?.completedAt;
    if(status==='completed'&&!serverProfile.tutorial.completedAt&&profile.tutorial?.dallasUnlocked===true&&typeof completedAt==='number'&&Number.isFinite(completedAt))firstDallasUnlockAt=completedAt;
  }catch{tutorialExitPending=false;resumeRealtime();if(completion!=='slides')showProgressMessage('SERVER REQUIRED TO EXIT TRAINING');return false;}
  window.clearTimeout(tutorialAdvanceTimer);window.clearTimeout(tutorialLockPreviewTimer);tutorialPanel.hidden=true;tutorialDimmer.hidden=true;trainingModeLabel.hidden=true;document.body.dataset.tutorialControl='';
  if(completion==='flight'&&connectionReady())socket.send(JSON.stringify({type:'tutorialState',tutorialStatus:status}));
  const url=new URL(window.location.href);url.searchParams.delete(CITY_QUERY_PARAM);url.searchParams.delete('time');url.searchParams.delete('training');
  if(firstDallasUnlockAt!==undefined)url.searchParams.set('dallasUnlock',String(firstDallasUnlockAt));
  if(destination==='city')url.searchParams.set('entry','city');else url.searchParams.delete('entry');
  realtimeStopped = true;
  closeRealtimeSocket('Exit flight');
  window.location.replace(url.href);
  return true;
}
function enterFreePractice():void{
  window.clearTimeout(tutorialLockPreviewTimer);
  tutorialCompletionPending=false;guidedTutorialStep='freePractice';waypoint=null;tutorialRing.visible=false;
  tutorialCompletionActions.hidden=true;tutorialPanel.hidden=true;tutorialDimmer.hidden=true;trainingModeLabel.hidden=false;
  document.body.dataset.tutorialControl='';
}
function showTutorialCompletion():void{
  clearHeldActions();mobileInput.reset();
  guidedTutorialStep='freePractice';tutorialCompletionPending=true;waypoint=null;tutorialRing.visible=false;
  tutorialDimmer.hidden=false;trainingModeLabel.hidden=true;
  document.body.dataset.tutorialControl='';
  renderTutorialPanel();
  tutorialCompletionActions.querySelector<HTMLButtonElement>('[data-training-play]')!.focus();
}
function advanceGuidedTutorial(signal:string):void{
  if(!guidedTutorialActive||tutorialNavigationCoach||guidedTutorialStep==='freePractice'||tutorialStepCompleting||tutorialStepRequestPending)return;
  if(nextTutorialStep(guidedTutorialStep,signal)===guidedTutorialStep)return;
  requestTutorialStepStatus('completed');
}
function requestTutorialStepStatus(status:Exclude<TutorialStepStatus,'pending'>):void{
  if(!guidedTutorialActive||tutorialNavigationCoach||guidedTutorialStep==='freePractice'||tutorialStepCompleting||tutorialStepRequestPending)return;
  if(!connectionReady()){showProgressMessage('SERVER REQUIRED TO UPDATE TRAINING');return;}
  tutorialStepRequestPending=true;tutorialStepRequestStep=guidedTutorialStep;renderTutorialPanel();
  socket.send(JSON.stringify({type:'tutorialStepStatus',tutorialStep:guidedTutorialStep,tutorialStepStatus:status}));
}
function transitionToNextPendingTutorialStep():void{
  const next=nextPendingTutorialLesson();
  guidedTutorialStep=next;resetTutorialLessonMetrics();
  tutorialNavigationCoach=next==='approach'&&guidedTutorialSteps.cameraZoom==='completed'&&!tutorialNavigationCoachSeen?'radar':undefined;
  syncTutorialNavigationMap();
  if(next==='landing'){guidedTutorialTargetAirport=centralAirport;setActivityWaypoint(centralAirport.x,centralAirport.z,centralAirport.name);}
  if(next==='approach'){tutorialTargetRequested=false;tutorialTargetRequestedAt=Number.NEGATIVE_INFINITY;tutorialTargetId=undefined;}
  if(next==='freePractice'){showTutorialCompletion();return;}
  renderTutorialPanel();
}
function applyTutorialScreenplayCruise(message:Extract<ServerMessage,{type:'tutorialScreenplayCruise'}>):void{
  if(!trainingSlidesOpen||![message.position.x,message.position.y,message.position.z,message.heading,message.speed].every(Number.isFinite))return;
  cinematicDirector.resetFlight();clearHeldActions();mobileInput.clearDemoSteering();
  heading=message.heading;pitch=0;roll=0;pitchControlStrength=0;yawControlStrength=0;bankControlStrength=0;smoothedTouchSteering={x:0,y:0};
  airplane.position.set(message.position.x,message.position.y,message.position.z);
  airplane.rotation.set(0,heading,0,'YXZ');
  forward.set(0,0,-1).applyQuaternion(airplane.quaternion).normalize();
  currentSpeed=message.speed;verticalSpeed=0;velocity.copy(forward).multiplyScalar(currentSpeed);
  throttle=.35;mobileInput.setThrottleState(throttle);
  boostActive=false;boostVisualStrength=0;speedBrakeStrength=0;landingAssistActive=false;
  onGround=false;takeoffRollMeters=0;landedFeedbackTime=0;crashed=false;runStarted=true;localLifeState='alive';
  crashOverlay.classList.add('hidden');flightRecapElement.hidden=true;setFlightState('FLYING');
  if(cityWorld.updateWorldStreaming)cityWorld.updateWorldStreaming(airplane.position,velocity);
  else updateOsmCityChunks(airplane.position);
  updateFlightHud();updateCamera(1);sendLocalState();
}
function applyTutorialLandingApproach(message:Extract<ServerMessage,{type:'tutorialLandingApproach'}>):void{
  if(!guidedTutorialActive||message.airportId!==centralAirport.id||(!trainingSlidesOpen&&nextPendingTutorialLesson()!=='landing')||
    ![message.position.x,message.position.y,message.position.z,message.heading,message.speed].every(Number.isFinite))return;
  cinematicDirector.resetFlight();clearHeldActions();mobileInput.reset();
  tutorialLandingIntentPending=undefined;
  throttle=.55;mobileInput.setThrottleState(throttle);
  heading=message.heading;pitch=0;roll=0;pitchControlStrength=0;yawControlStrength=0;bankControlStrength=0;smoothedTouchSteering={x:0,y:0};
  airplane.position.set(message.position.x,message.position.y,message.position.z);
  airplane.rotation.set(0,heading,0,'YXZ');
  forward.set(0,0,-1).applyQuaternion(airplane.quaternion).normalize();
  currentSpeed=message.speed;verticalSpeed=0;velocity.copy(forward).multiplyScalar(currentSpeed);
  boostActive=false;boostVisualStrength=0;speedBrakeStrength=0;landingAssistActive=false;
  onGround=false;takeoffRollMeters=0;landedFeedbackTime=0;crashed=false;runStarted=true;localLifeState='alive';
  crashOverlay.classList.add('hidden');flightRecapElement.hidden=true;setFlightState('FLYING');
  guidedTutorialTargetAirport=centralAirport;setActivityWaypoint(centralAirport.x,centralAirport.z,centralAirport.name);
  if(cityWorld.updateWorldStreaming)cityWorld.updateWorldStreaming(airplane.position,velocity);
  else updateOsmCityChunks(airplane.position);
  updateFlightHud();updateCamera(1);sendLocalState();renderTutorialPanel();
}
function presentNextAuthoritativeTutorialCompletion():boolean{
  if(tutorialStepCompleting)return false;
  const step=tutorialStepReconciler.takeReady(guidedTutorialSteps);
  if(!step)return false;
  window.clearTimeout(tutorialAdvanceTimer);
  if(step==='landing'){tutorialLandingIntentPending=undefined;transitionToNextPendingTutorialStep();return true;}
  guidedTutorialStep=step;tutorialVisibleStep=step;tutorialInputFeedback='';tutorialStepCompleting=true;tutorialCompletionPresentationStep=step;
  renderTutorialPanel();
  tutorialAdvanceTimer=window.setTimeout(()=>{
    if(tutorialCompletionPresentationStep!==step)return;
    tutorialStepCompleting=false;tutorialCompletionPresentationStep=undefined;
    if(!presentNextAuthoritativeTutorialCompletion())transitionToNextPendingTutorialStep();
  },600);
  return true;
}
function applyTutorialStepResult(message:Extract<ServerMessage,{type:'tutorialStepResult'}>):void{
  applyTutorialStepStates(message.steps);
  if(message.step==='landing'&&message.ok&&message.status==='completed')tutorialLandingIntentPending=undefined;
  if(tutorialStepRequestStep===message.step){tutorialStepRequestPending=false;tutorialStepRequestStep=undefined;}
  if(!message.ok){
    showProgressMessage(message.reason??'TRAINING STEP COULD NOT UPDATE');
    if(!tutorialStepCompleting)transitionToNextPendingTutorialStep();
    return;
  }
  if(message.status==='completed'){
    tutorialStepReconciler.ingest(message.step,message.status,guidedTutorialSteps);
    if(!tutorialStepCompleting&&!presentNextAuthoritativeTutorialCompletion())renderTutorialPanel();
    return;
  }
  if(!tutorialStepCompleting&&!presentNextAuthoritativeTutorialCompletion())transitionToNextPendingTutorialStep();
}
function updateGuidedTutorial():void{
  if(!guidedTutorialActive||crashed||tutorialIntroPending||tutorialCompletionPending||guidedTutorialStep==='freePractice'){tutorialRing.visible=false;return;}
  renderTutorialPanel();
  if(tutorialNavigationCoach){tutorialRing.visible=false;return;}
  if(tutorialMenuOpen()){tutorialRing.visible=false;return;}
  updateTutorialImmediateFeedback();
  tutorialRing.visible=guidedTutorialStep==='landing'&&Boolean(waypoint);
  if(tutorialRing.visible&&waypoint){tutorialRing.position.set(waypoint.x,getTerrainHeight(waypoint.x,waypoint.z)+18,waypoint.z);tutorialRing.lookAt(airplane.position);}
  if(tutorialStepCompleting)return;
  if(guidedTutorialStep==='throttle'){
    const threshold=THREE.MathUtils.clamp(currentAircraft.takeoffSpeed/currentAircraft.groundMaxSpeed,.65,.9);
    tutorialPanel.style.setProperty('--tutorial-power-target',`${Math.round(threshold*100)}%`);
    if(throttle>=threshold&&(heldActions.has('throttleUp')||mobileInput.getThrottleTarget()!==undefined))advanceGuidedTutorial('takeoffPowerReached');
  }else if((guidedTutorialStep==='turnLeft'||guidedTutorialStep==='turnRight')&&!onGround){
    const delta=THREE.MathUtils.euclideanModulo(heading-tutorialTurnLast+Math.PI,Math.PI*2)-Math.PI;tutorialTurnLast=heading;
    tutorialMovementAmount+=tutorialTurnProgress(guidedTutorialStep,delta);
    if(tutorialMovementAmount>=.3)advanceGuidedTutorial(guidedTutorialStep==='turnLeft'?'leftTurnComplete':'rightTurnComplete');
  }else if(guidedTutorialStep==='climb'&&!onGround){
    const altitude=altitudeAboveTerrain();
    if(altitude>=tutorialAltitudeOrigin+25&&verticalSpeed>0)advanceGuidedTutorial('climbComplete');
  }else if(guidedTutorialStep==='descend'&&!onGround){
    // The lesson teaches the down-pitch control. Waiting for a 20 m altitude
    // loss makes the step lag behind the joystick while climb momentum fades.
    if(pitchControlStrength<=-.35&&altitudeAboveTerrain()>8)advanceGuidedTutorial('descentComplete');
  }else if((!trainingSlidesOpen||trainingSlides.currentStep()==='fire')&&(guidedTutorialStep==='approach'||guidedTutorialStep==='targetLock'||guidedTutorialStep==='fire')&&!onGround&&connectionReady()&&
    (!tutorialTargetId||!remotePlayers.has(tutorialTargetId))&&(!tutorialTargetRequested||performance.now()-tutorialTargetRequestedAt>=1_500)){
    tutorialTargetRequested=true;tutorialTargetRequestedAt=performance.now();socket.send(JSON.stringify({type:'tutorialTargetRequest'}));
  }
}

function setNearestAirportWaypoint(): void {
  const airport = airports
    .map((candidate) => ({ candidate, distance: Math.hypot(candidate.x - airplane.position.x, candidate.z - airplane.position.z) }))
    .sort((left, right) => left.distance - right.distance)[0]?.candidate ?? centralAirport;
  setActivityWaypoint(airport.x, airport.z, airport.name);
}

function remotePilotLifecycle(remote: RemotePlayer): string {
  if (remote.lifeState === 'destroyed') return 'Destroyed';
  if (remote.lifeState === 'respawning') return 'Respawning';
  return remote.plane.position.y - groundPlaneY(remote.plane.position.x, remote.plane.position.z) <= 3.5 ? 'Taxi' : 'Flying';
}

function localPilotLifecycle(): string {
  if (localLifeState === 'destroyed' || crashed) return 'Destroyed';
  if (localLifeState === 'respawning') return 'Respawning';
  return onGround ? 'Taxi' : 'Flying';
}

function currentGrandTourStep(definition: CityMission, attempt?: NetworkMissionAttempt) {
  if (definition.type !== 'sequentialTour' || !attempt) return undefined;
  return definition.requirements.steps?.[attempt.sequenceIndex ?? 0];
}

function missionLocationTarget(definition: CityMission, attempt?: NetworkMissionAttempt): { x: number; z: number; label: string } | undefined {
  const step = currentGrandTourStep(definition, attempt);
  return step && (step.kind === 'area' || step.kind === 'checkpoint') && step.x !== undefined && step.z !== undefined
    ? { x: step.x, z: step.z, label: step.label }
    : undefined;
}

function missionRequirements(definition: CityMission, attempt?: NetworkMissionAttempt): readonly string[] {
  const tourStep = currentGrandTourStep(definition, attempt);
  if (tourStep?.kind === 'area') return [tourStep.id];
  return definition.requirements.allCityTerritories
    ? territoryDefinitions.map((item) => item.id)
    : definition.requirements.requiredTerritoryIds ?? definition.requirements.territoryIds ?? [];
}

function missionProgress(definition: CityMission, attempt: NetworkMissionAttempt): { text: string; value: number; target: number } {
  const requirements = definition.requirements;
  const territoryIds = missionRequirements(definition, attempt);
  const ownedIds = attempt.ownedTerritoryIds ?? territoryIds.filter((id) => territoryState.get(id)?.controllerId === localPlayerId);
  if (definition.type === 'territoryHold') {
    const places = territoryIds.map((id) => `${territoryState.get(id)?.controllerId === localPlayerId ? '✓' : '○'} ${territoryDefinitions.find((item) => item.id === id)?.displayName ?? id}`);
    const duration = requirements.holdDurationSeconds ?? requirements.durationSeconds ?? 0;
    return { text: `${places.join(' · ')}\nOWNED ${ownedIds.length} / ${territoryIds.length}\nHOLD ${Math.floor(attempt.progress / 60)}:${String(attempt.progress % 60).padStart(2, '0')} / ${Math.floor(duration / 60)}:${String(duration % 60).padStart(2, '0')}`, value: attempt.progress, target: duration || 1 };
  }
  if (definition.type === 'airborneHold') return {
    text: `${onGround ? 'NEXT: GET AIRBORNE' : 'STAY AIRBORNE'} · ${Math.floor(attempt.progress)} / ${requirements.durationSeconds ?? 60} seconds`,
    value: attempt.progress, target: requirements.durationSeconds ?? 60,
  };
  if (definition.type === 'destinationLanding') return {
    text: `NEXT: LAND SAFELY AT ${airports.find((airport) => airport.id === requirements.airportId)?.name.toUpperCase() ?? 'THE MARKED AIRPORT'}`,
    value: attempt.progress, target: 1,
  };
  if (definition.type === 'straightDistance') return {
    text: `HOLD YOUR HEADING · ${((attempt.distanceMeters ?? 0) / 1000).toFixed(1)} / ${((requirements.meters ?? 0) / 1000).toFixed(0)} km`,
    value: attempt.progress, target: requirements.meters ?? 1,
  };
  if (definition.type === 'sequentialTour') {
    const steps = requirements.steps ?? [];
    const stepIndex = Math.min(steps.length, attempt.sequenceIndex ?? 0);
    const step = steps[stepIndex];
    const prefix = `${cityDisplayNames.dallas.toUpperCase()} GRAND TOUR — STEP ${Math.min(steps.length, stepIndex + 1)}/${steps.length}`;
    if (!step) return { text: prefix, value: attempt.progress, target: steps.length || 1 };
    if (step.kind === 'altitude') {
      const currentFeet = Math.max(0, Math.round(altitudeAboveTerrain() * METERS_TO_FEET));
      const targetFeet = Math.round((step.minimumAltitudeMeters ?? 0) * METERS_TO_FEET);
      return { text: `${prefix} · HIGH ALTITUDE: ${currentFeet.toLocaleString()} / ${targetFeet.toLocaleString()} FT`, value: attempt.progress, target: steps.length };
    }
    if (step.kind === 'lowDistance') {
      return { text: `${prefix} · LOW FLIGHT: ${((attempt.distanceMeters ?? 0) / 1000).toFixed(1)} / ${((step.meters ?? 0) / 1000).toFixed(1)} KM · STAY BELOW ${Math.round((step.maximumAltitudeMeters ?? 0) / 0.3048).toLocaleString()} FT`, value: attempt.progress, target: steps.length };
    }
    if (step.kind === 'areaHold') {
      const heldSeconds = attempt.holdStartedAt ? Math.min(step.durationSeconds ?? 0, Math.max(0, (Date.now() - attempt.holdStartedAt) / 1000)) : 0;
      return { text: `${prefix} · DOWNTOWN LOW PASS: ${heldSeconds.toFixed(1)} / ${(step.durationSeconds ?? 0).toFixed(1)}S · BELOW ${Math.round((step.maximumAltitudeMeters ?? 0) / 0.3048).toLocaleString()} FT`, value: attempt.progress, target: steps.length };
    }
    const target = missionLocationTarget(definition, attempt);
    const distance = target ? Math.hypot(airplane.position.x - target.x, airplane.position.z - target.z) : 0;
    return { text: `${prefix} · NEXT: ${step.label} · ${(distance / 1000).toFixed(1)} KM`, value: attempt.progress, target: steps.length };
  }
  if (definition.type === 'airportLandings' || definition.type === 'airportEmpire') {
    const names = (requirements.airportIds ?? []).map((id) => `${attempt.completedIds.includes(id) ? '✓' : '○'} ${airports.find((airport) => airport.id === id)?.name ?? id}`);
    const ownership = definition.type === 'airportEmpire' ? `OWNED ${ownedIds.length} / ${territoryIds.length}\n${territoryIds.map((id) => `${territoryState.get(id)?.controllerId === localPlayerId ? '✓' : '○'} ${territoryDefinitions.find((item) => item.id === id)?.displayName ?? id}`).join(' · ')}\n` : '';
    return { text: `${ownership}Land: ${names.join(' · ')}`, value: attempt.progress, target: requirements.airportIds?.length ?? 1 };
  }
  if (definition.type === 'territoryOwn' || definition.type === 'territorySequence') {
    const checklist = territoryIds.map((id) => `${(definition.type === 'territorySequence' ? attempt.completedIds.includes(id) : territoryState.get(id)?.controllerId === localPlayerId) ? '✓' : '○'} ${territoryDefinitions.find((item) => item.id === id)?.displayName ?? id}`);
    return { text: `OWNED ${ownedIds.length} / ${territoryIds.length}\n${checklist.join(' · ')}`, value: attempt.progress, target: territoryIds.length || 1 };
  }
  if (definition.type === 'stuntPair') return { text: 'This retired mission is no longer available. Abandon it and choose another mission.', value: 0, target: 1 };
  if (definition.type === 'event') {
    const event = cityEvent?.eventType === requirements.eventType ? cityEvent : null;
    if (!event || event.lifecycle === 'completed' || event.lifecycle === 'failed' || event.lifecycle === 'cooldown') {
      return { text: `WAIT FOR ${definition.displayName} · then join the marked event`, value: 0, target: 1 };
    }
    const seconds = Math.max(0, Math.ceil((event.expiresAt - Date.now()) / 1000));
    if (event.eventType === 'aceIntercept') {
      return { text: `ACE TARGET · ${event.bossHealth ?? event.bossMaxHealth ?? 0}/${event.bossMaxHealth ?? 300} HP · LAND THE FINAL HIT · ${seconds}s LEFT`, value: 0, target: 1 };
    }
    if (event.eventType === 'vipEscort') {
      const passed = Math.min(event.route.length, Math.floor(event.rankings.find((entry) => entry.playerId === localPlayerId)?.progress ?? 0));
      const next = event.route[Math.min(event.route.length - 1, passed)];
      const distance = next ? Math.hypot(airplane.position.x - next.x, airplane.position.z - next.z) : 0;
      return { text: `VIP · ${event.bossHealth ?? 0}/${event.bossMaxHealth ?? 0} HP · CHECKPOINT ${Math.min(event.route.length, passed + 1)}/${event.route.length} · STAY WITHIN 480M · NEXT ${(distance / 1000).toFixed(1)} KM · ${seconds}s LEFT`, value: passed, target: event.route.length || 1 };
    }
    const gates = event.route.length;
    const passed = Math.min(gates, Math.floor(event.rankings.find((entry) => entry.playerId === localPlayerId)?.progress ?? 0));
    return { text: `GOLD GATES ${passed}/${gates} · ${seconds}s left`, value: passed, target: gates || 1 };
  }
  if (definition.type === 'territoryUniqueKills') return { text: `CENTRAL CONTROLLED: ${ownedIds.length === territoryIds.length ? 'YES' : 'NO'}\nKILLS: ${attempt.completedIds.length}/${requirements.uniqueKills ?? 3}`, value: attempt.progress, target: requirements.uniqueKills ?? 3 };
  if (definition.type === 'precisionLanding') {
    const targetAirport = airports.find((item) => item.id === requirements.airportId)?.name ?? 'the marked airport';
    const guidance = landingAssistActive
      ? ` · SPEED ${landingStatus.speedSafe ? 'GOOD' : 'TOO FAST'} · DESCENT ${landingStatus.descentSafe ? 'GOOD' : 'TOO HARD'} · WINGS ${landingStatus.bankSafe ? 'LEVEL' : 'ADJUST'} · NOSE ${landingStatus.pitchSafe ? 'LEVEL' : 'ADJUST'} · ALIGNMENT ${landingStatus.alignmentSafe ? 'GOOD' : 'ADJUST'}`
      : '';
    const landingResult = lastLandingResult;
    const result = landingResult && landingResult.airportId === requirements.airportId && landingResult.at >= attempt.startedAt
      ? ` · LAST ${landingResult.quality}/1000 (${landingResult.grade})`
      : '';
    return { text: `TARGET 780+ · LAND AT ${targetAirport.toUpperCase()}${guidance}${result}`, value: attempt.progress, target: requirements.minimumScore ?? 1 };
  }
  if (definition.type === 'assignedHunter') {
    const hunter = attempt.targetId ? remotePlayers.get(attempt.targetId) : undefined;
    const distance = hunter ? Math.hypot(hunter.plane.position.x - airplane.position.x, hunter.plane.position.z - airplane.position.z) : undefined;
    return { text: `TARGET: HUNTER${hunter ? ` · ${hunter.displayName}` : ''}${distance === undefined ? '' : ` · ${(distance / 1000).toFixed(1)} KM`}`, value: attempt.progress, target: 1 };
  }
  if (definition.type === 'humanKill') return { text: 'NEXT: DESTROY ONE REAL HUMAN PILOT IN THIS CITY', value: attempt.progress, target: 1 };
  if (definition.type === 'wantedSurvival') {
    const seconds = cityEvent?.eventType === 'mostWanted' && cityEvent.lifecycle === 'active'
      ? Math.max(0, Math.ceil((cityEvent.expiresAt - Date.now()) / 1000)) : undefined;
    return attempt.eventId
      ? { text: `MOST WANTED · SURVIVE${seconds === undefined ? '' : ` ${seconds}s`}`, value: attempt.progress, target: 1 }
      : { text: `DANGER ${localHeat} / 5 · BUILD IT WITH HUMAN TAKEDOWNS, STUNTS, NEAR MISSES, EVENT WINS, RISK BANKS, CONTESTED TERRITORY, OR FAST LOW FLIGHT`, value: localHeat, target: 5 };
  }
  if (definition.type === 'liveScoreRank') {
    const humans = [...cityHumanRoster.values()].sort((a, b) => b.score - a.score || a.displayName.localeCompare(b.displayName));
    const rank = humans.findIndex((entry) => entry.playerId === localPlayerId) + 1;
    const duration = requirements.durationSeconds ?? 300;
    const elapsed = Math.min(duration, Math.max(0, Math.floor(attempt.progress)));
    const timer = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')} / ${Math.floor(duration / 60)}:${String(duration % 60).padStart(2, '0')}`;
    const requirement = requirements.minimumHumanPlayers ?? 2;
    return { text: `LIVE RANK: #${rank || '—'} OF ${humans.length} · ${humans.length < requirement ? `NEED ${requirement} TOTAL CONNECTED HUMAN PILOTS` : `#1 HOLD: ${timer}`}`, value: elapsed, target: duration };
  }
  return { text: definition.description, value: attempt.progress, target: 1 };
}

function missionUnavailableReason(definition: CityMission): string | undefined {
  if (definition.retired) return 'This mission is retired.';
  if (definition.type === 'assignedHunter' && ![...remotePlayers.values()].some((remote) =>
    remote.cityId === cityId && remote.isBot && remote.botPersonality === 'hunter' && remote.lifeState === 'alive')) {
    return 'No AI Hunter is currently available in this city.';
  }
  if (definition.type === 'humanKill' && ![...cityHumanRoster.values()].some((player) =>
    player.playerId !== localPlayerId && player.cityId === cityId)) {
    return 'Requires another human pilot in this city.';
  }
  if (definition.type === 'event') {
    const event = cityEvent;
    const eventReady = Boolean(event && event.eventType === definition.requirements.eventType &&
      (event.lifecycle === 'available' || event.lifecycle === 'active'));
    if (!eventReady) {
      if (definition.requirements.eventType === 'aceIntercept') return 'Ace event is not currently available.';
      if (definition.requirements.eventType === 'vipEscort') return 'VIP event is not currently available.';
      if (definition.requirements.eventType === 'goldenSkyRun') return 'Golden Sky Run is not currently available.';
      return 'Matching event is not currently available.';
    }
  }
  return undefined;
}

function missionWaypoint(definition: CityMission, attempt?: NetworkMissionAttempt): { x: number; z: number; label: string } | undefined {
  const tourTarget = missionLocationTarget(definition, attempt);
  if (tourTarget) return tourTarget;
  const airportId = definition.requirements.airportId ?? definition.requirements.airportIds?.find((id) => !attempt?.completedIds.includes(id));
  const airport = airports.find((item) => item.id === airportId);
  if (airport) return { x: airport.x, z: airport.z, label: airport.name };
  const territoryId = missionRequirements(definition, attempt).find((id) => territoryState.get(id)?.controllerId !== localPlayerId) ?? missionRequirements(definition, attempt)[0];
  const territory = territoryDefinitions.find((item) => item.id === territoryId);
  if (territory) return { x: territory.center.x, z: territory.center.z, label: territory.displayName };
  if (attempt?.targetId) {
    const target = remotePlayers.get(attempt.targetId);
    if (target) return { x: target.plane.position.x, z: target.plane.position.z, label: 'Marked Hunter' };
  }
  if (cityEvent && cityEvent.eventType === definition.requirements.eventType) {
    const point = eventObjectiveForLocal(cityEvent);
    if (point) return { x: point.x, z: point.z, label: cityEvent.name };
  }
  return undefined;
}

let completedMissionUntil = 0;

function updateMissionHud(): void {
  const active = launchMode === 'free-fly' || soloExploreMode || airAssaultMode ? undefined : serverProfile.missions[cityId]?.active;
  const definition = active && missionForCity(cityId, active.missionId);
  if (definition && active) {
    const mobileProgress = missionProgress(definition, active);
    const hudProgress = missionHudProgress(definition, mobileProgress);
    activeMissionTitleElement.textContent = definition.displayName;
    activeMissionObjectiveElement.textContent = missionHudObjective(definition);
    activeMissionProgressElement.textContent = hudProgress.text;
    activeMissionBarElement.hidden = hudProgress.barValue === undefined || hudProgress.barMax === undefined;
    if (!activeMissionBarElement.hidden) {
      activeMissionBarElement.max = hudProgress.barMax!;
      activeMissionBarElement.value = hudProgress.barValue!;
    }
    activeMissionOverlayElement.hidden = false;
  } else {
    activeMissionOverlayElement.hidden = true;
    activeMissionTitleElement.textContent = '';
    activeMissionObjectiveElement.textContent = '';
    activeMissionProgressElement.textContent = '';
    activeMissionBarElement.hidden = true;
    activeMissionBarElement.value = 0;
  }
}

function pausedMissionProgress(attempt: JourneyAttemptState, mission: (typeof journeyMissionDefinitions)[number] | undefined) {
  const count = (label: string, value: number, total: number) => {
    if (total <= 0) return { progress: '', progressFraction: undefined };
    const completed = Math.min(total, Math.max(0, value));
    return { progress: `${label} ${completed} / ${total}`, progressFraction: completed / total };
  };
  // Each set bit represents one confirmed kill, even if the enemy has despawned.
  const kills = (mask: number, total: number) => {
    let cleared = 0;
    for (let i = 0; i < total; i++) if (mask & (1 << i)) cleared++;
    return cleared;
  };
  if (mission && 'gates' in mission && mission.gates.length) return count('RINGS', attempt.gateIndex, mission.gates.length);
  if (mission && 'targetCount' in mission) {
    const destroyed = attempt.sharpshooter?.destroyed ?? 0;
    const total = destroyed + (attempt.sharpshooter?.targets.length ?? 0);
    return count('TARGETS', destroyed, total || mission.targetCount);
  }
  if (mission && 'coinCount' in mission) return count('COINS', attempt.coinHunt?.collected ?? 0, mission.coinCount);
  if (mission && 'territoryIds' in mission) return count('TERRITORIES', attempt.captureStage ?? 0, mission.territoryIds.length);
  if (mission && 'enemies' in mission && mission.id !== journeyDallasMostWantedSurvival01.id) {
    return count('PLANES', kills(attempt.crossfireKills ?? 0, mission.enemies.length), mission.enemies.length);
  }
  if (mission && ('coreHealth' in mission || 'escortCount' in mission)) {
    const escorts = 'escortCount' in mission ? mission.escortCount : 0;
    const armored = 'coreHealth' in mission;
    const wings = armored ? Number(attempt.fortressLeftHealth === 0) + Number(attempt.fortressRightHealth === 0) : 0;
    return count('TARGETS', kills(attempt.rearGuardKills ?? 0, escorts) + wings + Number(attempt.monsterHealth === 0),
      escorts + (armored ? 3 : 1));
  }
  if (mission && ('bossHealth' in mission || 'enemyAircraft' in mission)) {
    const maxHealth = 'bossHealth' in mission ? mission.bossHealth : mission.enemyHealth;
    const remaining = attempt.monsterHealth ?? (attempt.targetHealth > 0 ? attempt.targetHealth : maxHealth);
    return count('DAMAGE', maxHealth - Math.ceil(remaining), maxHealth);
  }
  return { progress: journeyHudProgress?.textContent ?? '', progressFraction: undefined };
}

function pilotMenuData(): PilotMenuData {
  let nearestAirport = centralAirport;
  let nearestDistance = Number.POSITIVE_INFINITY;
  for (const airport of airports) {
    const distance = Math.hypot(airplane.position.x - airport.x, airplane.position.z - airport.z);
    if (distance < nearestDistance) {
      nearestAirport = airport;
      nearestDistance = distance;
    }
  }
  const setWaypoint = (x: number, z: number, label: string): void => {
    waypoint = { x, z, label };
    updateNavigationHud();
  };
  const activities = [] as Array<{
    type: string;
    name: string;
    detail: string;
    meta: string;
    actions?: Array<PilotMenuAction>;
  }>;
  for (const challenge of cityWorld.skyChallenges ?? []) {
    const gate = challenge.gates[0];
    const required = challenge.requiredAircraftType;
    const accessReason = required ? aircraftAccessReason(required) : undefined;
    const unavailableReason = accessReason
      ? accessReason
      : required && aircraftType !== required
        ? `Requires ${aircraftDefinitions[required].name} — equip it in Aircrafts.`
        : undefined;
    activities.push({
      type: challenge.type,
      name: challenge.name,
      detail: unavailableReason ?? challenge.instruction ?? `${challenge.type.replace(/([A-Z])/g, ' $1')} skill route. Fly its gates before time expires.`,
      meta: `${serverProfile.claimedSkyChallenges?.includes(challenge.id) ? 'REWARD CLAIMED' : `+${challengeCreditReward(challenge.reward)} Credits · First completion only`} · ${Math.round(Math.hypot(airplane.position.x - gate.x, airplane.position.z - gate.z))}m · ${pilotChallengeSuitability(challenge.type)}`,
      actions: [
        { label: 'Set Waypoint', run: () => setWaypoint(gate.x, gate.z, challenge.name) },
        { label: 'Start', disabled: Boolean(unavailableReason), title: unavailableReason, run: () => { if (skyChallenges?.activate(challenge.id)) updateSkyChallengeHud(); } },
      ],
    });
  }
  const event = cityEvent && (cityEvent.lifecycle === 'available' || cityEvent.lifecycle === 'active') ? cityEvent : undefined;
  const eventObjective = event ? eventObjectiveForLocal(event) : undefined;
  const liveEvent = event && eventObjective ? {
    name: `${visualLanguage[event.eventType === 'mostWanted' ? 'wanted' : 'event'].icon} ` + event.name.replace(/\s*·\s*.*/, ''),
    detail: playerFacingEventDetail(event),
    meta: `${event.lifecycle === 'active' ? 'ACTIVE' : 'NEXT'} · ${Math.max(0, Math.ceil((event.expiresAt - Date.now()) / 1000))}s · ${Math.round(Math.hypot(airplane.position.x - eventObjective.x, airplane.position.z - eventObjective.z))}m`,
    actions: [
      { label: 'Set Waypoint', run: () => setWaypoint(eventObjective.x, eventObjective.z, event.name) },
      ...(localPlayerId && connectionReady() ? [{ label: joinedEventId === event.id ? 'Joined' : 'Join Event', run: () => {
        if (!joinedEventId && connectionReady()) socket.send(JSON.stringify({ type: 'eventJoin', eventId: event.id }));
        joinedEventId = event.id;
        updateDynamicEventHud();
      } }] : []),
    ],
  } : undefined;
  const wantedPlayerId = cityEvent?.eventType === 'mostWanted' ? cityEvent.wantedPlayerId : undefined;
  const players = [
    {
      id: localPlayerId ?? undefined,
      name: displayName,
      aircraft: aircraftDisplayName(aircraftType),
      distance: 0,
      lifecycle: localPilotLifecycle(),
      score: cityHumanRoster.get(localPlayerId ?? '')?.score ?? score,
      altitudeMeters: altitudeAboveTerrain(),
      kills: profileHydrated ? serverProfile.kills : undefined,
      isLocal: true,
      ownedTerritories: localPlayerId ? ownedTerritoriesForPlayer(localPlayerId) : [],
      mostWanted: wantedPlayerId === localPlayerId,
      king: kingPlayerId === localPlayerId,
    },
    ...[...remotePlayers.values()]
      .filter((remote) => remote.entityType === 'player' && remote.cityId === cityId)
      .map((remote) => ({
        id: remote.playerId,
        name: remote.displayName,
        aircraft: aircraftDisplayName(remote.aircraftType),
        distance: remote.plane.position.distanceTo(airplane.position),
        lifecycle: remotePilotLifecycle(remote),
        score: cityHumanRoster.get(remote.playerId)?.score ?? 0,
        altitudeMeters: humanRadarTracks.get(remote.playerId)?.altitudeMeters,
        isLocal: false,
        isBot: remote.isBot,
        ownedTerritories: ownedTerritoriesForPlayer(remote.playerId),
        mostWanted: wantedPlayerId === remote.playerId,
        king: kingPlayerId === remote.playerId,
        setWaypoint: remote.lifeState === 'alive' ? () => setWaypoint(
          remote.plane.position.x,
          remote.plane.position.z,
          `${remote.displayName} · last reported position`,
        ) : undefined,
        challenge: cityRules.competitiveEnabled && directInvitesAllowed() && !remote.isBot && remote.lifeState === 'alive' ? () => socket.send(JSON.stringify({ type: 'pvpChallengeInvite', opponentId: remote.playerId, mode: 'dogfight' })) : undefined,
        sprint: cityRules.competitiveEnabled && directInvitesAllowed() && !remote.isBot && remote.lifeState === 'alive' ? () => {
          const destination = airports.filter((airport) => airport.id !== lastSuccessfulAirportId)
            .sort((left, right) => Math.hypot(left.x - airplane.position.x, left.z - airplane.position.z) - Math.hypot(right.x - airplane.position.x, right.z - airplane.position.z))[0];
          if (destination) socket.send(JSON.stringify({ type: 'pvpChallengeInvite', opponentId: remote.playerId, mode: 'airportSprint', destinationAirportId: destination.id }));
        } : undefined,
      })),
    // Online presence is not render visibility: background browsers may stop
    // transforms while their socket/profile remains connected.
    ...[...cityHumanRoster.values()].filter(player => player.playerId !== localPlayerId && !remotePlayers.has(player.playerId)).map(player => ({
      id: player.playerId,
      name: player.displayName, aircraft: aircraftDisplayName(player.aircraftType),
      distance: undefined, lifecycle: player.lifeState === 'alive' ? 'Online' : player.lifeState === 'respawning' ? 'Respawning' : 'Destroyed',
      score: player.score, isLocal: false, isBot: false,
      altitudeMeters: player.altitudeMeters,
      ownedTerritories: ownedTerritoriesForPlayer(player.playerId),
      mostWanted: wantedPlayerId === player.playerId, king: kingPlayerId === player.playerId,
      challenge: cityRules.competitiveEnabled && directInvitesAllowed() && player.lifeState === 'alive' ? () => socket.send(JSON.stringify({ type: 'pvpChallengeInvite', opponentId: player.playerId, mode: 'dogfight' })) : undefined,
      sprint: cityRules.competitiveEnabled && directInvitesAllowed() && player.lifeState === 'alive' ? () => {
        const destination = airports.filter((airport) => airport.id !== lastSuccessfulAirportId)
          .sort((left, right) => Math.hypot(left.x - airplane.position.x, left.z - airplane.position.z) - Math.hypot(right.x - airplane.position.x, right.z - airplane.position.z))[0];
        if (destination) socket.send(JSON.stringify({ type: 'pvpChallengeInvite', opponentId: player.playerId, mode: 'airportSprint', destinationAirportId: destination.id }));
      } : undefined,
    })),
  ].sort((left, right) => {
    if (left.mostWanted !== right.mostWanted) return left.mostWanted ? -1 : 1;
    return (left.distance ?? Infinity) - (right.distance ?? Infinity);
  });
  const territories = territoryDefinitions.map((definition) => {
    const state = displayedTerritoryState(definition.id);
    return {
      id: definition.id,
      name: territoryDisplayName(definition),
      controller: state?.controllerName ? `Owned by ${state.controllerName}` : 'NEUTRAL',
      contested: state?.contested ?? false,
      color: state?.controllerId ? state.ownerColor ?? definition.fixedColor : neutralTerritoryColor,
      fixedColor: definition.fixedColor,
      progress: state?.captureProgress ?? 0,
      distance: Math.hypot(airplane.position.x - definition.center.x, airplane.position.z - definition.center.z),
      ownedByYou: Boolean(localPlayerId && state?.controllerId === localPlayerId),
      setWaypoint: () => setWaypoint(definition.center.x, definition.center.z, territoryDisplayName(definition)),
    };
  }).sort((left, right) => left.distance - right.distance);
  const objectiveCycle = serverProfile.objectives[cityId];
  const mastery = serverProfile.mastery[cityId] ?? { xp: 0, level: 1, unlockedRewards: [] };
  const masteryThreshold = (level: number): number => { const step = Math.max(0, Math.min(25, level) - 1); return step * 100 + step * step * 25; };
  const objectiveItems = (items: readonly NetworkObjectiveItem[] | undefined) => (items ?? []).map((item) => ({
    label: item.label,
    progress: item.progress,
    target: item.target,
    reward: item.reward,
    completed: item.completed,
  }));

  const flightMissionDefinition = journeyAttempt ? journeyMissionDefinitions.find(mission => mission.id === journeyAttempt?.missionId) : undefined;
  const flightBonusDetail = journeyAttempt && journeyCategorySlot(journeyAttempt.missionId)?.kind === 'bonus'
    ? missionJourneyDetails.find(mission => mission.id === journeyAttempt?.missionId) : undefined;
  return {
    flightMission: journeyMode && journeyAttempt ? {
      bonus: Boolean(flightBonusDetail),
      name: flightBonusDetail?.title ?? journeyMissionHeading(journeyAttempt.missionId),
      objective: flightBonusDetail ? flightBonusDetail.description : journeyAttempt.missionId === journeyDallas19.id || journeyAttempt.missionId === journeyDallas23.id || journeyAttempt.missionId === journeyDallas12.id || journeyAttempt.missionId === journeyDallasMostWantedSurvival01.id || journeyAttempt.missionId === journeyDallas18.id || journeyAttempt.missionId === journeyDallas11.id || journeyAttempt.missionId === journeyDallas17.id || journeyAttempt.missionId === journeyDallas10.id || journeyCompetitiveCaptureMission(journeyAttempt.missionId) || journeyAttempt.missionId === journeyDallas06.id || journeyAttempt.missionId === journeyDallas09.id || journeyAttempt.missionId === journeyDallas16.id || journeyAttempt.missionId === journeyDallas01.id || journeyAttempt.missionId === journeyDallas02.id || journeyAttempt.missionId === journeyDallas03.id || journeyAttempt.missionId === journeyDallas04.id || journeyAttempt.missionId === journeyDallas05.id || journeyAttempt.missionId === journeyDallas13.id || journeyAttempt.missionId === journeyDallas14.id || journeyAttempt.missionId === journeyDallasCapture01.id || journeyAttempt.missionId === journeyDallasAirportHop01.id || journeySharpshooterMission(journeyAttempt.missionId) || journeyAttempt.missionId === journeyDallas07.id || journeyAttempt.missionId === journeyDallasCoinHunt01.id || journeyAttempt.missionId === journeyDallas08.id || journeyAttempt.missionId === journeyDallasTwinHunters01.id || journeyAttempt.missionId === journeyDallasTerritoryDefense01.id
        ? missionJourneyDetails.find(mission => mission.id === journeyAttempt?.missionId)!.description.split('\n').map(line => `• ${line}`).join('\n')
        : journeyHudObjective?.textContent ?? '',
      ...pausedMissionProgress(journeyAttempt, flightMissionDefinition),
      time: journeyHudHeaderTimer?.hidden ? '' : journeyHudHeaderTimer?.textContent ?? '',
      pauseRemaining: journeyPaused && journeyPauseDeadlineAt !== null
        ? formatJourneyPauseRemaining(journeyPauseDeadlineAt) : undefined,
    } : undefined,
    resumeFlight: () => pilotMenu.close(),
    restartFlight: journeyAttempt?.missionId===journeyDallasCoinHunt01.id ? undefined : () => {
      if (!journeyMode || !journeyAttempt) return;
      showFlightDialog('Restart mission?', 'Progress from this attempt will be lost.', [
        { label: 'STAY', secondary: true, run: () => undefined },
        { label: 'RESTART MISSION', destructive: true, run: () => { pilotMenu.close(false); void retryJourneyMission(); } },
      ]);
    },
    nativeWebPromotion: nativePurchaseProvider !== undefined,
    account: {
      state: clientAccount.state, email: clientAccount.email, pilotName: serverProfile.pilotName,
      providers: clientAccount.providers ?? { password: clientAccount.state === 'account' && Boolean(clientAccount.email), google: false, apple: false },
      availableProviders: configuredProviders(clientProviders),
      level: serverProfile.pilotProgress.level, xp: serverProfile.pilotProgress.xp,
      credits: serverProfile.credits, score: serverProfile.score,
      ownedAircraft: serverProfile.unlockedAircraft.length,
      legendaryPilot: legendaryPilotUnlocked,
      badges: new Set([
        ...Object.values(serverProfile.mastery).flatMap((entry) => entry?.unlockedRewards ?? []).filter((reward) => /badge/i.test(reward)),
        ...(serverProfile.weeklyReward?.badge && serverProfile.weeklyReward.badgeExpiresAt > Date.now() ? [serverProfile.weeklyReward.badge] : []),
      ]).size,
      continueAsGuest: () => pilotMenu.close(),
      logOut: () => accountRequest('logout'),
      changeName: (pilotName) => accountRequest('pilot-name', { pilotName }),
      providerAuth: providerAccountRequest,
    },
    city: { name: cityDisplayNames[cityId], timePreset: worldTimeOfDay.toUpperCase(), changeCity: openWorldSelector },
    intercity:{routes:portalNavigationState?[{routeId:portalNavigationState.gate.routeId,destination:cityDisplayNames[portalNavigationState.gate.destination].toUpperCase(),distanceLabel:'Intercity travel',available:!portalInTransit,start:setPortalWaypoint}]:[]},
    missions: {
      practice: cityRules.practiceMode,
      activeId: profileActiveMissionAttempt(serverProfile)?.missionId,
      activeCity: profileActiveMissionCity(serverProfile),
      entries: missionsForCity(cityId).map((definition) => {
        const active = serverProfile.missions[cityId]?.active?.missionId === definition.id ? serverProfile.missions[cityId]?.active : undefined;
        const completion = serverProfile.missions[cityId]?.completions[definition.id];
        const target = missionWaypoint(definition, active);
        const progress = active ? missionProgress(definition, active) : undefined;
        return {
          id: definition.id, name: definition.displayName, detail: definition.retired ? 'This retired mission is no longer available. Choose another mission.' : definition.description, difficulty: definition.difficulty, retired: definition.retired,
          unavailableReason: journeyMode ? 'Finish or leave your Journey mission first.' : missionUnavailableReason(definition),
          territoryIds: missionRequirements(definition, active),
          credits: definition.creditReward, score: definition.scoreReward,
          completions: completion?.count ?? 0, cooldownUntil: (completion?.lastCompletedAt ?? 0) + definition.replayCooldownMs,
          progressText: progress?.text, progress: progress?.value, target: progress?.target,
          setWaypoint: target ? () => setWaypoint(target.x, target.z, target.label) : undefined,
        };
      }),
      accept: (missionId, replace) => {
        if (journeyMode) return;
        socket.send(JSON.stringify({ type: 'missionAccept', missionId, replaceMission: replace,
          expectedAttemptId: replace ? activeMissionAttemptId : undefined }));
      },
      abandon: () => socket.send(JSON.stringify({ type: 'missionAbandon', missionCityId: profileActiveMissionCity(serverProfile), expectedAttemptId: activeMissionAttemptId })),
    },
    progression: {
      enabled: cityRules.progressionEnabled, credits, score, pilotProgress: serverProfile.pilotProgress, dailyStreak: serverProfile.dailyStreak,
      personalRecords: serverProfile.personalRecords, weeklyReward: serverProfile.weeklyReward, referral: serverProfile.referral,
      pvpChallenge: activePvpChallenge,
      season: serverProfile.season,
      claimSeasonReward: (rewardId:string) => socket.send(JSON.stringify({type:'seasonRewardClaim',rewardId})),
      claimWeeklyEventReward: (weeklyEventId:string) => socket.send(JSON.stringify({type:'weeklyEventRewardClaim',weeklyEventId})),
      aircraft: aircraftDisplayOrder.map((type) => ({
        name: aircraftDefinitions[type].callsign,
        owned: flightTestMode || serverProfile.unlockedAircraft.includes(type),
        premium: aircraftDefinitions[type].access === 'premium',
        price: aircraftDefinitions[type].creditsRequired,
        neededCredits: Math.max(0, aircraftDefinitions[type].creditsRequired - credits),
      })),
    },
    players: { city: cityDisplayNames[cityId], entries: players },
    territories: { enabled: cityRules.territoriesEnabled, city: cityDisplayNames[cityId], entries: territories,
      legend: territoryDefinitions.map(({ displayName, fixedColor, colorName }) => ({ name: displayName, color: fixedColor, colorName })),
      neutralColor: neutralTerritoryColor },
    objectives: { daily: objectiveItems(objectiveCycle?.daily), weekly: objectiveItems(objectiveCycle?.weekly), dailyId: objectiveCycle?.dailyId, weeklyId: objectiveCycle?.weeklyId },
    mastery: { city: cityDisplayNames[cityId], level: mastery.level, xp: mastery.xp,
      levelStartXp: masteryThreshold(mastery.level), nextXp: masteryThreshold(Math.min(25, mastery.level + 1)), rewards: mastery.unlockedRewards },
    leaderboards: weeklyLeaderboards.map((board) => ({ category: board.category, weekId: board.weekId, localRank: board.localRank, entries: board.top.map((entry) => ({ name: entry.pilotName, value: entry.value, you: entry.pilotId === localPlayerId })) })),
    activities: skyChallenges && !airAssaultMode ? activities : [],
    liveEvent,
    stunts: stuntGuide,
    map: {
      mount: (host) => {
        if (!worldMap.isVisible()) updateWorldMap(getNavigationForward());
        worldMap.mountEmbedded(host);
        contextualHints.trigger('firstDestination');
      },
      unmount: () => worldMap.unmountEmbedded(),
    },
    garage: {
      available: onGround && !crashed,
      reason: crashed ? 'Restart on a runway first.' : 'LAND AT AN AIRPORT TO CHANGE AIRCRAFT.',
      open: () => { if (openGarage()) pilotMenu.close(); },
      setAirportWaypoint: setNearestAirportWaypoint,
    },
    hints: {
      enabled: contextualHints.isEnabled(),
      toggle: () => {
        contextualHints.setEnabled(!contextualHints.isEnabled());
        renderPilotMenu(true);
      },
    },
    navigation: {
      enabled: navigationMarkersEnabled,
      toggle: () => {
        navigationMarkersEnabled = !navigationMarkersEnabled;
        persistedPlayer.navigationMarkersEnabled = navigationMarkersEnabled;
  navigationBeacons.setEnabled(!skyDuelMode && navigationMarkersEnabled && (missionFocus?.showUnrelatedAirportLabels ?? true) && (missionFocus?.showUnrelatedLandmarkLabels ?? true));
        savePlayerProgress();
        renderPilotMenu(true);
      },
    },
    preferences:{touchLayout:mobileInput.supportsTouchControls(),graphicsQuality:graphicsQualityMode,setGraphicsQuality:(mode:GraphicsQualityMode)=>{graphicsQualityMode=mode;try{localStorage.setItem('airport-chaos-graphics-quality-v1',mode);}catch{/* optional */}if(syntheticAnalytics && connectionReady())socket.send(JSON.stringify({type:'analyticsEvent',event:'graphics_quality_changed',mode}));renderPilotMenu(true);},mobileLayout:mobileInput.getLayout(),setMobileControl:(control:MobileControlId,placement:Partial<MobileControlPlacement>)=>mobileInput.setPlacement(control,placement),resetMobileLayout:()=>mobileInput.resetLayout()},
    restart:()=>{if(window.confirm(portalEligible ? `Restart at the nearest runway in ${activeCity!.displayName}?` : 'Restart and respawn at the airport?')){pilotMenu.close();restartGame();}},
    exitFlight: requestFlightExit,
    exitFlightLabel: journeyMode ? 'EXIT TO JOURNEY' : 'EXIT TO HUB',
    cityGuide: openCityGuide,
    audio: { muted: audioManager.isMuted(), toggle: toggleAudio, levels: audioManager.getLevels(), setLevel: setAudioLevel },
    haptics: { available: hapticsManager.isAvailable(), enabled: hapticsManager.isEnabled(), toggle: () => {
      hapticsManager.setEnabled(!hapticsManager.isEnabled());
      if (hapticsManager.isEnabled()) hapticsManager.emit('selection');
      renderPilotMenu(true);
    } },
    flightPitch: { inverted: mobileInput.getPitchInverted(), touch: mobileInput.isTouchLayout(), setInverted: (inverted:boolean) => { mobileInput.setPitchInverted(inverted);renderPilotMenu(true); } },
    guide: { enabled: guidedTutorialActive, open: () => { pilotMenu.close(); showFirstRunGuide(); },replay:()=>{pilotMenu.close();restartGuidedTutorial();} },
  };
}

function renderPilotMenu(force = false, section: PilotMenuSection = flightMenuMode ? defaultFlightMenuSection : 'MISSIONS'): void {
  const data = pilotMenuData();
  if (pilotMenu.isOpen()) pilotMenu.refresh(data, force);
  else if (force) pilotMenu.open(data, section);
}

let nextPilotMenuRefreshAt = 0;
function refreshPilotMenu(): void {
  if (!pilotMenu.isOpen() || aircraftGarage.isOpen() || worldMap.isOpen()) return;
  const now = performance.now();
  if (now < nextPilotMenuRefreshAt) return;
  nextPilotMenuRefreshAt = now + 1_000;
  renderPilotMenu();
}

function openPilotMenu(section: PilotMenuSection = flightMenuMode ? defaultFlightMenuSection : 'MISSIONS'): void {
  if (aircraftGarage.isOpen() || flightExitPending || skyDuelMode && !skyDuelUi?.isMatchActive()) return;
  if (flightMenuMode && !['MISSION', 'CONTROLS', 'AUDIO', 'HELP'].includes(section)) section = defaultFlightMenuSection;
  if (flightMenuMode !== 'single' && section === 'MISSION') section = defaultFlightMenuSection;
  if (worldMap.isOpen()) worldMap.setOpen(false);
  clearHeldActions();
  mobileInput.reset();
  resetCameraPointers();
  boostActive = false;
  if (flightMenuMode === 'single' && !journeyAttempt) { showProgressMessage('CONNECTING TO MISSION'); return; }
  if (flightMenuMode === 'single' && journeyAttempt && ['READY', 'APPROACH', 'RACING'].includes(journeyAttempt.status)) {
    if (!journeyPauseSupported || !connectionReady()) { showProgressMessage('MISSION PAUSE UNAVAILABLE'); return; }
    pauseJourney();
  }
  renderPilotMenu(true, section);
}

function openActiveMissionFromHud(): void {
  if (flightMenuMode) { openPilotMenu(); return; }
  const missionId = profileActiveMissionAttempt(serverProfile)?.missionId;
  openPilotMenu('MISSIONS');
  pilotMenu.focusMission(missionId);
}

function togglePilotMenu(): void {
  if (pilotMenu.isOpen()) {
    pilotMenu.close();
    return;
  }
  openPilotMenu();
}

bindGameplayTap(flightMenuButtonElement, togglePilotMenu);
flightAccountButtonElement.hidden = Boolean(flightMenuMode);
bindGameplayTap(flightAccountButtonElement, () => { if (!flightMenuMode) openPilotMenu('PROFILE'); });
activeMissionOverlayElement.tabIndex = 0;
activeMissionOverlayElement.setAttribute('role', 'button');
activeMissionOverlayElement.setAttribute('aria-label', 'Open active mission in Pilot Menu');
bindGameplayTap(activeMissionOverlayElement, openActiveMissionFromHud);
activeMissionOverlayElement.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  openActiveMissionFromHud();
});
const toggleWorldMapFromHud = () => {
  if (pilotMenu.isOpen()) pilotMenu.close();
  contextualHints.dismiss();
  if (!worldMap.isOpen()) {
    mobileInput.reset();
    resetCameraPointers();
    updateWorldMap(getNavigationForward());
  }
  worldMap.toggle();
  if(trainingSlides.isPlayerTurn('approach')&&worldMap.isOpen()){screenplayMapViewed=true;trainingSlides.beginAction('approach');}
  if (worldMap.isOpen()) contextualHints.trigger('firstDestination');
};
const openTutorialMapFromRadar=()=>{
  toggleWorldMapFromHud();
  if(tutorialNavigationCoach==='radar'&&worldMap.isOpen()){
    tutorialNavigationCoach='map';syncTutorialNavigationMap();renderTutorialPanel();tutorialMapCoach.focus();
  }
};
bindGameplayTap(flightMapButtonElement, toggleWorldMapFromHud);
worldMapCloseElement.addEventListener('click', closeTopUiLayer);
bindGameplayTap(radarPanelElement, openTutorialMapFromRadar);
radarPanelElement.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  openTutorialMapFromRadar();
});

window.addEventListener('keydown', (event) => {
  if (shouldIgnoreGameplayKeyboardEvent(event)) return;
  if (launchCinematicBlocksInput()) return;
  if (pilotMenu.isOpen() || aircraftGarage.isOpen()) return;
  if (event.code === menuBindings.map) {
    event.preventDefault();
    toggleWorldMapFromHud();
  }
});

const applyCameraZoom = (zoomFactor: number): void => {
  const previousDistance = cameraDistanceMultiplier;
  setGameplayCameraDistance(previousDistance * zoomFactor);
  const zoomTravel = Math.abs(cameraDistanceMultiplier - previousDistance);
  if (trainingSlides.acceptsInput('cameraZoom')) {
    screenplayZoomTravel += zoomTravel;
    if (screenplayZoomTravel >= 0.04) trainingSlides.recordAction('cameraZoom');
  }
  if(guidedTutorialActive&&!tutorialIntroPending&&guidedTutorialStep==='cameraZoom'){
    tutorialZoomTravel+=zoomTravel;
    if(tutorialZoomTravel>=.12)advanceGuidedTutorial('cameraZoomed');
  }
};

const beginCameraOrbit = (event: PointerEvent): void => {
  // Convert the rendered camera frame to orbit coordinates before changing
  // ownership, so pointer-down itself cannot alter distance or framing.
  cameraAircraftForward.set(0, 0, -1).applyQuaternion(airplane.quaternion);
  cameraAircraftForward.y = 0;
  if (cameraAircraftForward.lengthSq() < 0.0001) cameraAircraftForward.set(0, 0, -1);
  else cameraAircraftForward.normalize();
  const aircraftYaw = Math.atan2(-cameraAircraftForward.x, -cameraAircraftForward.z);
  cameraOrbitReferenceQuaternion.setFromAxisAngle(cameraWorldUp, aircraftYaw);
  cameraOrbitInverseYawQuaternion.copy(cameraOrbitReferenceQuaternion).invert();
  cameraOrbitOffset.copy(camera.position).sub(airplane.position).applyQuaternion(cameraOrbitInverseYawQuaternion);
  cameraOrbitRadius = Math.max(0.01, cameraOrbitOffset.length());
  cameraOrbitRadiusTarget = cameraOrbitRadius;
  cameraOrbitYaw = Math.atan2(cameraOrbitOffset.x, cameraOrbitOffset.z);
  cameraOrbitPitch = Math.asin(THREE.MathUtils.clamp(cameraOrbitOffset.y / cameraOrbitRadius, -1, 1));
  cameraOrbitFocusLocal.copy(lookTarget).sub(airplane.position).applyQuaternion(cameraOrbitInverseYawQuaternion);
  cameraOrbitBlend = 1;
  cameraOrbitDragging = true;
  cameraOrbitRecenterAt = null;
  cameraOrbitPointerId = event.pointerId;
  cameraOrbitPointerX = event.clientX;
  cameraOrbitPointerY = event.clientY;
  try { renderer.domElement.setPointerCapture(event.pointerId); } catch { /* Window release still clears the gesture. */ }
};

renderer.domElement.addEventListener('pointerdown', (event) => {
  if (flightLaunchState === 'active') { event.preventDefault(); skipNonMissionLaunch(); return; }
  if (flightLaunchState === 'pending') { event.preventDefault(); return; }
  const touch = event.pointerType === 'touch';
  if ((!touch && (event.pointerType !== 'mouse' || event.button !== 0)) || worldMap.isOpen() || pilotMenu.isOpen() || aircraftGarage.isOpen() || flightDialogOpen()) return;
  event.preventDefault();
  if (!touch) { beginCameraOrbit(event); return; }
  // Only canvas touches join camera gestures. Stick, throttle, Fire and radar own theirs.
  if (cameraTouchPointers.size >= 2) return;
  cameraTouchPointers.set(event.pointerId, {x:event.clientX,y:event.clientY,startX:event.clientX,startY:event.clientY});
  try { renderer.domElement.setPointerCapture(event.pointerId); } catch { /* Window release still clears the gesture. */ }
  if (cameraTouchPointers.size === 1) {
    cameraPendingPointerId = event.pointerId;
  } else {
    cameraPendingPointerId = null;
    cameraOrbitDragging = false; cameraOrbitPointerId = null;
    cameraOrbitRecenterAt = null;
    const iterator = cameraTouchPointers.values();
    const first = iterator.next().value!, second = iterator.next().value!;
    cameraPinchStartDistance = cameraPinchDistance = Math.hypot(second.x-first.x,second.y-first.y);
    cameraPinchActive = false;
  }
});

renderer.domElement.addEventListener('pointermove', (event) => {
  const touch = cameraTouchPointers.get(event.pointerId);
  if (touch) {
    touch.x = event.clientX; touch.y = event.clientY;
    if (cameraTouchPointers.size === 2) {
      event.preventDefault();
      const iterator = cameraTouchPointers.values();
      const first = iterator.next().value!, second = iterator.next().value!;
      const distance = Math.hypot(second.x-first.x,second.y-first.y);
      if (!cameraPinchActive) {
        if (Math.abs(distance-cameraPinchStartDistance) < 12) return;
        cameraPinchActive = true;
      } else applyCameraZoom(pinchZoomFactor(cameraPinchDistance,distance));
      cameraPinchDistance = distance;
      return;
    }
    if (cameraPendingPointerId === event.pointerId) {
      if (Math.hypot(touch.x-touch.startX,touch.y-touch.startY) < 12) return;
      cameraPendingPointerId = null;
      beginCameraOrbit(event);
      trainingSlides.recordAction('cameraLook');
      return; // Consume the threshold movement; orbit begins from the rendered view.
    }
  }
  if (!cameraOrbitDragging || event.pointerId !== cameraOrbitPointerId) return;
  event.preventDefault();
  const deltaX = event.clientX-cameraOrbitPointerX, deltaY = event.clientY-cameraOrbitPointerY;
  if(guidedTutorialActive&&!tutorialIntroPending&&guidedTutorialStep==='cameraLook'){
    tutorialCameraTravel+=Math.hypot(deltaX,deltaY);
    if(tutorialCameraTravel>=60)advanceGuidedTutorial('cameraMoved');
  }
  if(Math.hypot(deltaX,deltaY)>8)trainingSlides.recordAction('cameraLook');
  cameraOrbitPointerX=event.clientX; cameraOrbitPointerY=event.clientY;
  cameraOrbitYaw -= deltaX * (event.pointerType === 'touch' ? .004 : .008);
  const pitchPerPixel = event.pointerType === 'touch' ? Math.PI / Math.max(320, renderer.domElement.clientHeight) : .006;
  cameraOrbitPitch = THREE.MathUtils.clamp(cameraOrbitPitch - deltaY * pitchPerPixel, -cameraOrbitPitchLimit, cameraOrbitPitchLimit);
});

const stopCameraOrbit = (event: PointerEvent): void => {
  const wasPinching = cameraTouchPointers.size === 2 && cameraTouchPointers.has(event.pointerId);
  const wasTouch = cameraTouchPointers.delete(event.pointerId);
  if (cameraPendingPointerId === event.pointerId) cameraPendingPointerId = null;
  if (wasPinching) {
    cameraPinchDistance=0; cameraPinchStartDistance=0; cameraPinchActive=false;
    cameraOrbitDragging=false; cameraOrbitPointerId=null;
    cameraOrbitRecenterAt = cameraOrbitBlend > 0 ? performance.now()+250 : null;
    for (const [id, touch] of cameraTouchPointers) {
      touch.startX=touch.x; touch.startY=touch.y; cameraPendingPointerId=id;
    }
  } else if (cameraOrbitDragging && event.pointerId === cameraOrbitPointerId) {
    cameraOrbitDragging=false; cameraOrbitPointerId=null;
    cameraOrbitYaw=THREE.MathUtils.euclideanModulo(cameraOrbitYaw+Math.PI,Math.PI*2)-Math.PI;
    cameraOrbitRecenterAt=performance.now()+250;
  } else if (!wasTouch) return;
  if (renderer.domElement.hasPointerCapture(event.pointerId)) renderer.domElement.releasePointerCapture(event.pointerId);
};
window.addEventListener('pointerup', stopCameraOrbit, { capture: true });
window.addEventListener('pointercancel', stopCameraOrbit, { capture: true });
renderer.domElement.addEventListener('lostpointercapture', stopCameraOrbit);
const resetCameraPointers = (): void => {
  for (const pointerId of cameraTouchPointers.keys()) {
    if (renderer.domElement.hasPointerCapture(pointerId)) renderer.domElement.releasePointerCapture(pointerId);
  }
  cameraTouchPointers.clear(); cameraPendingPointerId=null;
  cameraPinchDistance=0; cameraPinchStartDistance=0; cameraPinchActive=false;
  trackpadGestureScale=0; cameraOrbitDragging=false; cameraOrbitPointerId=null;
  cameraOrbitRecenterAt=cameraOrbitBlend>0?performance.now()+250:null;
};
const gameplayCinematicStartPosition = new THREE.Vector3();
const gameplayCinematicStartTarget = new THREE.Vector3();
const gameplayCinematicOrbitPosition = new THREE.Vector3();
const gameplayCinematicOrbitTarget = new THREE.Vector3();
let gameplayCinematicStartFov = CAMERA_CHASE_FOV;

cinematicDirector = new CinematicDirector({
  root: flightGameRoot,
  canStartCamera: (kind) => {
    const combatDanger = lockingThreatIds.size > 0 || performance.now() < incomingFireUntil;
    if (document.hidden || crashed || localLifeState !== 'alive' || guidedTutorialActive || combatDanger) return false;
    if (flightLaunchState === 'pending' || flightLaunchState === 'active') return false;
    if (pilotMenu.isOpen() || aircraftGarage.isOpen() || worldMap.isOpen()) return false;
    // landingScored is authoritative and may arrive after the brief local
    // LANDED label has naturally settled back to TAXI on a real network.
    return kind === 'PERFECT_LANDING' ? onGround && (flightState === 'LANDED' || flightState === 'TAXI') : !onGround;
  },
  onCameraStart: (kind) => {
    if (kind !== 'PERFECT_LANDING') return;
    // The normal landing recap otherwise sits above the canvas and makes the
    // authoritative perfect-landing camera move effectively invisible.
    flightRecapElement.hidden = true;
    gameplayCinematicStartPosition.copy(camera.position);
    gameplayCinematicStartTarget.copy(lookTarget);
    gameplayCinematicStartFov = camera.fov;
    clearHeldActions();
    mobileInput.reset();
    resetCameraPointers();
    cameraOrbitBlend = 0;
    cameraOrbitRecenterAt = null;
    cameraRelativeOffsetInitialized = false;
  },
  onCameraEnd: (kind) => {
    if (kind !== 'PERFECT_LANDING') return;
    resetCameraPointers();
    cameraOrbitBlend = 0;
    cameraOrbitRecenterAt = null;
    cameraRelativeOffsetInitialized = false;
    if (visibleRecap) showFlightRecap(visibleRecap.title, visibleRecap.landing, false);
  },
  onBannerShown: (kind) => {
    if (kind === 'PERFECT_LANDING') audioManager.playCue('20B', {}, 'checkpoint');
  },
});
document.addEventListener('pointerdown', (event) => {
  if (!cinematicDirector.isSkippable()) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  cinematicDirector.skip();
}, true);
window.addEventListener('blur', resetCameraPointers);
window.addEventListener('pagehide', resetCameraPointers);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  resetCameraPointers();
  if (!journeyMode || !journeyAttempt || !['READY', 'APPROACH', 'RACING'].includes(journeyAttempt.status))
    cinematicDirector.clearPresentation();
});
renderer.domElement.addEventListener('dragstart', (event) => event.preventDefault());
renderer.domElement.addEventListener('wheel', (event) => {
  if (launchCinematicBlocksInput()) {
    event.preventDefault();
    return;
  }
  // The map owns its own canvas wheel input. The flight canvas only handles
  // chase/orbit zoom while the map is closed.
  if (worldMap.isOpen() || pilotMenu.isOpen() || aircraftGarage.isOpen()) return;
  event.preventDefault();
  const zoomFactor = Math.exp(event.deltaY * 0.0012);
  applyCameraZoom(zoomFactor);
}, { passive: false });

// Safari reports trackpad pinch as a scale relative to the start of the gesture.
const trackpadZoomBlocked = (): boolean => launchCinematicBlocksInput() ||
  worldMap.isOpen() || pilotMenu.isOpen() || aircraftGarage.isOpen() || cameraTouchPointers.size > 0;
renderer.domElement.addEventListener('gesturestart', (event) => {
  if (!matchMedia('(pointer: fine)').matches || trackpadZoomBlocked()) return;
  event.preventDefault();
  trackpadGestureScale = 1;
}, { passive: false });
renderer.domElement.addEventListener('gesturechange', (event) => {
  if (!trackpadGestureScale) return;
  if (trackpadZoomBlocked()) {
    trackpadGestureScale = 0;
    return;
  }
  event.preventDefault();
  const scale = (event as Event & { scale?: number }).scale;
  if (typeof scale !== 'number' || !Number.isFinite(scale) || scale <= 0) return;
  applyCameraZoom(pinchZoomFactor(trackpadGestureScale, scale));
  trackpadGestureScale = scale;
}, { passive: false });
renderer.domElement.addEventListener('gestureend', () => { trackpadGestureScale = 0; });
const projectileFadeDuration = 0.12;
const projectileFadeMaterials = Array.from({ length: 11 }, (_, index) => {
  const material = projectileMaterial.clone();
  material.transparent = true;
  material.depthWrite = false;
  material.opacity = (11 - index) / 12;
  return material;
});
const projectileAimPassDistance = 120;
const projectileSharpTurnBank = 0.45;
const projectileAimAttitudeTolerance = 0.000001;
const assistedAircraftMaxApproachTime = 0.24;
function projectileRoundDiameter(point: THREE.Vector3): number {
  return roundDiameter(point, camera, window.innerHeight);
}

function fitProjectileRound(mesh: THREE.Group, distance: number): void {
  fitRound(mesh, distance, camera, window.innerHeight);
}
const projectileForward = new THREE.Vector3(0, 0, -1);
const projectileZeroVelocity = new THREE.Vector3();
const projectileImpactPoint = new THREE.Vector3();
const clientProjectiles = new Map<string, ClientProjectile>();
function clearProjectileVisuals(): void {
  for (const id of clientProjectiles.keys()) removeClientProjectile(id);
  for (const [id, projectile] of predictedProjectiles) {
    rememberProjectileId(retiredPredictedShots, id);
    releaseProjectile(projectile);
  }
  predictedProjectiles.clear();
  for (const shot of assistedShotVisuals) releaseAssistedShot(shot);
  assistedShotVisuals.length = 0;
  recentAssistedShotIds.clear();
  confirmedProjectileHits.clear();
}
const projectilePool: ClientProjectile[] = [];
const predictedProjectiles = new Map<string, ClientProjectile>();
const maxClientProjectiles = 256;
const pendingTracerLifetime = 0.65;
const maxAuthoritativeProjectileAgeMs = (COMBAT_RANGE / BASE_PROJECTILE_SPEED + 1) * 1_000;
const assistedShotVisuals: AssistedShotVisual[] = [];
const assistedShotPool: THREE.Group[] = [];
const recentAssistedShotIds = new Map<string, number>();
const retiredPredictedShots = new Set<string>();
const confirmedProjectileHits = new Set<string>();

function rememberProjectileId(ids: Set<string>, id: string): void {
  ids.add(id);
  if (ids.size > 128) ids.delete(ids.values().next().value!);
}
// Full-rate Firehawk fire fits even at the minimum-speed combat-range travel time.
const maxAssistedShotVisuals = 64;
const assistedShotDirection = new THREE.Vector3();
const muzzleFlashGeometry = new THREE.SphereGeometry(1, 8, 6);
const impactFlashGeometry = new THREE.SphereGeometry(1, 9, 7);
const aircraftImpactRay = new THREE.Raycaster();
const aircraftImpactSurfaceHits: THREE.Intersection[] = [];
const aircraftImpactAim = new THREE.Vector3();
const muzzleFlashes: FlashEffect[] = [];
const muzzleFlashPool: FlashEffect[] = [];
const impactFlashes: FlashEffect[] = [];
const impactFlashPool: FlashEffect[] = [];
const maxFlashEffects = 12;
const destructionFlashGeometry = new THREE.SphereGeometry(1, 10, 7);
const destructionDebrisGeometry = new THREE.BoxGeometry(1, 1, 1);
const destructionEffects: DestructionEffect[] = [];
const destructionEffectPool: DestructionEffect[] = [];
const recentDestructionIds = new Map<string, number>();
const destructionPosition = new THREE.Vector3();
const remoteEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const projectileDirection = new THREE.Vector3();
const projectileOrigin = new THREE.Vector3();
const muzzleQuaternion = new THREE.Quaternion();
// One reusable line, only in the existing opt-in development combat view.
const aimQaRay = import.meta.env.DEV && combatQaElement
  ? new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)), new THREE.LineBasicMaterial({ color: 0x63e8ff, depthTest: false })) : undefined;
let aimQaRayUntil = 0;
if (aimQaRay) { aimQaRay.visible = false; aimQaRay.frustumCulled = false; scene.add(aimQaRay); }
function showAimQaRay(origin: THREE.Vector3Like, direction: THREE.Vector3Like): void {
  if (!aimQaRay) return;
  const points = aimQaRay.geometry.getAttribute('position') as THREE.BufferAttribute;
  points.setXYZ(0, origin.x, origin.y, origin.z);
  points.setXYZ(1, origin.x + direction.x * COMBAT_RANGE, origin.y + direction.y * COMBAT_RANGE, origin.z + direction.z * COMBAT_RANGE);
  points.needsUpdate = true;
  aimQaRay.visible = true;
  aimQaRayUntil = performance.now() + 250;
}
let localPlayerId: string | null = null;
let localLifeState: PlayerLifeState = 'respawning';
let navigationTimer = 0;
let progressionHudTimer = 0;
let fireCooldown = 0;
let clientShotSequence = 0;
let clientStateSequence = 0;
type FireBlockedReason = 'menu' | 'cinematic' | 'protection' | 'lifecycle' | 'cooldown' | 'socket' | 'invalid_state';
let lastFireBlockedReason: FireBlockedReason | undefined;
let lastFireBlockedAt = 0;

function reportFireBlocked(reason: FireBlockedReason): void {
  if (!import.meta.env.DEV) return;
  const now = performance.now();
  if (reason === lastFireBlockedReason && now - lastFireBlockedAt < 1_000) return;
  lastFireBlockedReason = reason;
  lastFireBlockedAt = now;
  console.debug(`FIRE_BLOCKED ${reason}`);
  if (combatQaElement) combatQaDetail = `FIRE_BLOCKED ${reason}`;
}

function localFireBlockReason(): FireBlockedReason | undefined {
  if (portalInTransit || launchCinematicBlocksInput()) return 'cinematic';
  if (flightTutorial.isOpen()) return 'menu';
  if (crashed || !runStarted || !localPlayerId) return 'invalid_state';
  if (localLifeState !== 'alive') return localLifeState === 'respawning' ? 'protection' : 'lifecycle';
  if (skyDuelMode && skyDuelUi?.combatProtected()) return 'protection';
  if (!connectionReady()) return 'socket';
  if (fireCooldown > 0) return 'cooldown';
  return undefined;
}
let wasFirstPlace = false;
let leaderMessageTimer: number | undefined;
const playersPanel = new PlayersPanel(gameplayInfoCard.playersRoot, count => gameplayInfoCard.setCount('players', count));
const cityTerritoriesPanel = new CityTerritoriesPanel(gameplayInfoCard.territoriesRoot, count => gameplayInfoCard.setCount('territories', count));
cityTerritoriesPanel.update(cityTerritoryEntries(), null, false);
const leaderMessageElement = document.querySelector<HTMLDivElement>('#leader-message')!;
const cityHumanRoster = new Map<string, LeaderboardPlayer>();
type HumanRadarTrack = { x: number; z: number; altitudeMeters: number };
const humanRadarTracks = new Map<string, HumanRadarTrack>();
let nextPlayersAltitudeRefreshAt = 0;
function refreshPlayersPanelAltitude(now = performance.now()): void {
  if (now < nextPlayersAltitudeRefreshAt) return;
  nextPlayersAltitudeRefreshAt = now + 500;
  for (const player of cityHumanRoster.values()) {
    if (player.playerId === localPlayerId) player.altitudeMeters = altitudeAboveTerrain();
    else {
      const track = humanRadarTracks.get(player.playerId);
      if (track) player.altitudeMeters = track.altitudeMeters;
    }
  }
  playersPanel.update([...cityHumanRoster.values()], localPlayerId, ownedTerritoriesForPlayer);
}
const previousInteractionPosition = new THREE.Vector3();
const interactionSweepStart = new THREE.Vector3();
let interactionSweepReady = false;
let lastCollisionIntentAt = 0;

function interactionSegmentDistanceSquared(point: THREE.Vector3, start: THREE.Vector3, end: THREE.Vector3): number {
  const segmentX = end.x - start.x;
  const segmentY = end.y - start.y;
  const segmentZ = end.z - start.z;
  const lengthSquared = segmentX * segmentX + segmentY * segmentY + segmentZ * segmentZ;
  const projection = lengthSquared <= 0.000001 ? 0 : THREE.MathUtils.clamp(
    ((point.x - start.x) * segmentX + (point.y - start.y) * segmentY + (point.z - start.z) * segmentZ) / lengthSquared,
    0,
    1,
  );
  const dx = point.x - (start.x + segmentX * projection);
  const dy = point.y - (start.y + segmentY * projection);
  const dz = point.z - (start.z + segmentZ * projection);
  return dx * dx + dy * dy + dz * dz;
}

function applyVisualQaPreset(preset: NonNullable<typeof cityWorld.visualQaPresets>[number]): void {
  clearHeldActions();
  crashed = false;
  health = maxHealth;
  throttle = preset.onGround || preset.speed === 0 ? 0 : 0.62;
  mobileInput.setThrottleState(throttle);
  currentSpeed = preset.onGround || preset.speed === 0 ? 0 : preset.speed && aircraftType === 'fighter' && flightTestMode ? preset.speed : Math.min(currentAircraft.maxSpeed * 0.62, 58);
  verticalSpeed = 0;
  heading = preset.heading;
  pitch = preset.pitch ?? 0;
  roll = 0;
  pitchControlStrength = 0;
  yawControlStrength = 0;
  bankControlStrength = 0;
  smoothedTouchSteering = { x: 0, y: 0 };
  airplane.position.set(preset.x, groundPlaneY(preset.x, preset.z) + preset.altitude, preset.z);
  airplane.rotation.set(pitch, heading, roll, 'YXZ');
  forward.set(0, 0, -1).applyQuaternion(airplane.quaternion).normalize();
  velocity.copy(forward).multiplyScalar(currentSpeed);
  onGround = Boolean(preset.onGround);
  takeoffRollMeters = 0;
  landedFeedbackTime = 0;
  cameraShakeTime = 0;
  runStarted = true;
  crashOverlay.classList.add('hidden');
  setFlightState(onGround ? 'TAXI' : 'FLYING');
  updateHealthDisplay();
  updateFlightHud();
  updateNavigationHud();
  if (!portalInTransit && cityWorld.updateWorldStreaming) cityWorld.updateWorldStreaming(airplane.position, velocity);
  else updateOsmCityChunks(airplane.position);
  updateCamera(1);
  if (!visualQaInspectionActive) sendLocalState();

}

let giantTransportAssetPreview: Awaited<ReturnType<typeof import('./giant-transport-dallas-preview').createGiantTransportDallasPreview>> | undefined;
if (import.meta.env.DEV && visualQaMode && ['localhost', '127.0.0.1'].includes(window.location.hostname) &&
  new URLSearchParams(window.location.search).get('assetqa') === 'giant-transport') {
  void import('./giant-transport-dallas-preview').then(async module => {
    giantTransportAssetPreview = await module.createGiantTransportDallasPreview(scene);
  });
}

if (visualQaMode && cityWorld.visualQaPresets) {
  const panel = document.createElement('aside');
  panel.id = panel.className = 'visual-qa-panel';
  const heading = document.createElement('strong');
  heading.textContent = 'VISUAL QA';
  const visualQaPresetsElement = document.createElement('div');
  visualQaPresetsElement.id = 'visual-qa-presets';
  panel.append(heading, visualQaPresetsElement);
  contractPanelElement.before(panel);
  for (const preset of cityWorld.visualQaPresets) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = preset.label;
    button.addEventListener('click', () => applyVisualQaPreset(preset));
    visualQaPresetsElement.append(button);
  }
  for (const airport of airports.filter(airport => airport.id !== centralAirport.id)) {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = `${airport.name} RUNWAY`;
    button.onclick = () => applyVisualQaPreset({ ...cityWorld.visualQaPresets![0], x: airport.x, z: airport.z, heading: airport.heading, altitude: 0, onGround: true });
    visualQaPresetsElement.append(button);
  }
}

function createProjectileMesh(): THREE.Group {
  const mesh = new THREE.Group();
  mesh.add(createProjectileCore());
  return mesh;
}

function colorServerProjectile(mesh: THREE.Group, ownerId: string): void {
  // City-wide traffic can still be visible during a private Journey attempt.
  const opponent = ownerId !== localPlayerId && (!journeyMode ||
    ownerId === journeyAttempt?.targetId || ownerId === journeyAttempt?.secondaryTargetId ||
    ownerId === journeyAttempt?.rearGuardThirdId || ownerId === journeyAttempt?.rearGuardFourthId ||
    focusedBotsAreSafe() && remotePlayers.get(ownerId)?.isBot === true && !unrelatedFocusedBot(ownerId));
  (mesh.children[0] as THREE.Mesh).material = projectileMaterialForOpponent(opponent);
}
function createProjectileVisual(): ClientProjectile {
  const mesh = createProjectileMesh();
  return {
    mesh,
    firingOrigin: new THREE.Vector3(),
    direction: new THREE.Vector3(),
    bank: 0,
    authoritativePosition: new THREE.Vector3(),
    pendingAge: 0,
    showFullFlight: false,
    speed: 520,
    local: false,
    ownerIsBot: false,
    ownerId: '',
    spawnedAt: 0,
    lastAuthoritativeAt: 0,
  };
}

function releaseProjectile(projectile: ClientProjectile): void {
  projectile.impactTravel = undefined;
  projectile.renderImpactFrame = undefined;
  projectile.impact = undefined;
  projectile.onImpact = undefined;
  scene.remove(projectile.mesh);
  projectile.mesh.visible = false;
  const exit = projectile.mesh.userData.aimExit as ProjectileAimExit | undefined;
  if (exit) exit.active = false;
  const core = projectile.mesh.children[0] as THREE.Mesh;
  core.position.set(0, 0, 0);
  core.visible = true;
  core.material = projectileMaterial;
  projectile.fadeStartedAt = undefined;
  projectile.showFullFlight = false;
  projectile.mesh.scale.set(1, 1, 1);
  projectile.predictedTargetId = undefined;
  if (projectilePool.length < maxClientProjectiles) projectilePool.push(projectile);
}

function createFlashEffect(color: number): FlashEffect {
  const mesh = new THREE.Group();
  const coreMaterial = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const glowMaterial = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const glow = new THREE.Mesh(impactFlashGeometry, glowMaterial);
  const core = new THREE.Mesh(muzzleFlashGeometry, coreMaterial);
  mesh.add(glow, core);
  return { mesh, coreMaterial, glowMaterial, elapsed: 0, duration: 0.2, expands: false, followOffset: new THREE.Vector3() };
}

function spawnFlash(
  effects: FlashEffect[],
  pool: FlashEffect[],
  position: THREE.Vector3,
  duration: number,
  startScale: number,
  direction?: THREE.Vector3,
  expands = effects !== muzzleFlashes,
  follow?: THREE.Object3D,
): void {
  if (effects.length >= maxFlashEffects) {
    const oldest = effects.shift();
    if (oldest) {
      scene.remove(oldest.mesh);
      pool.push(oldest);
    }
  }
  const flash = pool.pop() ?? createFlashEffect(0xffa33c);
  flash.elapsed = 0;
  flash.duration = duration;
  flash.expands = expands;
  flash.follow = follow;
  if (follow) follow.worldToLocal(flash.followOffset.copy(position));
  flash.mesh.position.copy(position);
  const muzzle = effects === muzzleFlashes;
  flash.mesh.scale.set(startScale, startScale, muzzle ? startScale * 2.5 : startScale);
  if (direction) flash.mesh.quaternion.setFromUnitVectors(projectileForward, direction);
  else flash.mesh.quaternion.identity();
  flash.coreMaterial.opacity = 1;
  flash.mesh.children[0]!.scale.setScalar(follow ? 1.8 : 1);
  flash.glowMaterial.opacity = muzzle ? 0 : follow ? 0.65 : 0.44;
  flash.mesh.visible = true;
  scene.add(flash.mesh);
  effects.push(flash);
}

function updateFlashEffects(effects: FlashEffect[], pool: FlashEffect[], delta: number): void {
  for (let index = effects.length - 1; index >= 0; index -= 1) {
    const flash = effects[index];
    flash.mesh.visible = true;
    // A compact pulse follows the gun, without growing into a nose-sized bubble.
    const muzzle = effects === muzzleFlashes;
    if (muzzle) getCurrentMuzzlePosition(flash.mesh.position);
    else if (flash.follow?.visible && flash.follow.parent) {
      flash.follow.localToWorld(flash.mesh.position.copy(flash.followOffset));
    }
    flash.elapsed += delta;
    const progress = flash.elapsed / flash.duration;
    if (flash.expands) flash.mesh.scale.multiplyScalar(1 + delta * 13);
    flash.coreMaterial.opacity = Math.max(0, 1 - progress);
    flash.glowMaterial.opacity = muzzle ? 0 : Math.max(0, (flash.follow ? 0.65 : 0.44) * (1 - progress));
    if (flash.elapsed < flash.duration) continue;
    scene.remove(flash.mesh);
    flash.mesh.visible = false;
    flash.follow = undefined;
    effects.splice(index, 1);
    if (pool.length < maxFlashEffects) pool.push(flash);
  }
}

function getCurrentMuzzlePosition(origin: THREE.Vector3): void {
  const anchor = competitiveFlight ? undefined : airplane.userData.muzzleAnchor as THREE.Object3D | undefined;
  if (anchor) {
    anchor.getWorldPosition(origin);
    return;
  }
  const socket = aircraftPresentationMuzzleSockets[gameplayAircraftType()];
  airplane.updateWorldMatrix(true, false);
  origin.copy(socket.position).applyMatrix4(airplane.matrixWorld);
}

function getCurrentFiringRay(origin: THREE.Vector3, direction: THREE.Vector3, lockedPosition?: THREE.Vector3): void {
  getCurrentMuzzlePosition(origin);
  airplane.getWorldQuaternion(muzzleQuaternion);
  localFiringDirection(soloExploreMode ? neutralAim : visualAim, direction).applyQuaternion(muzzleQuaternion);
  if (!lockedPosition || soloExploreMode) return;
  // A confirmed lock can use the displayed target center within the same
  // authorized cone. The server independently validates the issued aim sample.
  transportReticleDirection.subVectors(lockedPosition, origin).normalize();
  if (transportReticleDirection.dot(direction) >= Math.cos(LOCK_ANGLE) &&
      transportReticleDirection.dot(combatForward) >= Math.cos(AIM_ENVELOPE)) {
    direction.copy(transportReticleDirection);
  }
}

function spawnMuzzleFeedback(origin: THREE.Vector3, direction: THREE.Vector3, clientShotId: string,
  targetId?: string, showFullFlight = Boolean(targetId)): void {
  projectileOrigin.copy(origin);
  projectileDirection.copy(direction);
  spawnFlash(muzzleFlashes, muzzleFlashPool, projectileOrigin, 0.04, 0.075, projectileDirection);
  const predicted = projectilePool.pop() ?? createProjectileVisual();
  predicted.direction.copy(projectileDirection);
  predicted.speed = ballisticShotSpeed(velocity, predicted.direction);
  predicted.bank = airplane.rotation.z;
  predicted.predictedTargetId = targetId;
  predicted.showFullFlight = showFullFlight;
  predicted.spawnedAt = performance.now();
  predicted.local = true;
  predicted.ownerId = localPlayerId ?? '';
  // The first visible sphere touches the muzzle at its rear surface.
  const initialTravel = Math.min(projectileRoundDiameter(projectileOrigin) * 0.5, predicted.speed * 0.008);
  predicted.pendingAge = initialTravel / predicted.speed;
  predicted.firingOrigin.copy(projectileOrigin);
  predicted.mesh.position.copy(predicted.firingOrigin).addScaledVector(predicted.direction, initialTravel);
  predicted.mesh.scale.setScalar(initialTravel * 2);
  predicted.mesh.quaternion.setFromUnitVectors(projectileForward, predicted.direction);
  predicted.mesh.rotateZ(predicted.bank);
  const exit: ProjectileAimExit = predicted.mesh.userData.aimExit ??= {
    attitude: new THREE.Quaternion(), offset: new THREE.Vector3(), directionDelta: new THREE.Vector3(),
    active: false, turning: false,
  };
  exit.attitude.copy(airplane.quaternion);
  exit.active = true;
  exit.turning = false;
  exit.passedAt = undefined;
  // The local tracer is immediate in either mode. Only the server confirms a hit.
  predicted.mesh.visible = true;
  scene.add(predicted.mesh);
  if (predictedProjectiles.size >= (soloExploreMode ? maxClientProjectiles : 8)) {
    const oldestShotId = predictedProjectiles.keys().next().value as string | undefined;
    const oldest = oldestShotId ? predictedProjectiles.get(oldestShotId) : undefined;
    if (oldestShotId) {
      rememberProjectileId(retiredPredictedShots, oldestShotId);
      predictedProjectiles.delete(oldestShotId);
    }
    if (oldest) releaseProjectile(oldest);
  }
  predictedProjectiles.set(clientShotId, predicted);
}

function createAssistedShotMesh(): THREE.Group {
  return createProjectileMesh();
}

function releaseAssistedShot(shot: AssistedShotVisual): void {
  if (shot.predictedProjectile) releaseProjectile(shot.predictedProjectile);
  else {
    scene.remove(shot.mesh);
    shot.mesh.visible = false;
    (shot.mesh.children[0] as THREE.Mesh).material = projectileMaterial;
    if (assistedShotPool.length < maxAssistedShotVisuals) assistedShotPool.push(shot.mesh);
  }
}

function addAssistedShot(message: Extract<ServerMessage, { type: 'assistedShot' }>): void {
  if (recentAssistedShotIds.has(message.shotId)) return;
  const now = performance.now();
  recentAssistedShotIds.set(message.shotId, now);
  if (recentAssistedShotIds.size > 128) {
    for (const [shotId, timestamp] of recentAssistedShotIds) {
      if (now - timestamp > 2_000 || recentAssistedShotIds.size > 96) recentAssistedShotIds.delete(shotId);
    }
  }
  const local = message.ownerId === localPlayerId;
  if (local && message.clientShotId && retiredPredictedShots.has(message.clientShotId)) return;
  if (assistedShotVisuals.length >= maxAssistedShotVisuals) {
    const remoteIndex = assistedShotVisuals.findIndex(shot => shot.ownerId !== localPlayerId);
    if (remoteIndex < 0 && !local) return;
    const [oldest] = assistedShotVisuals.splice(Math.max(0, remoteIndex), 1);
    if (oldest) {
      oldest.onImpact?.();
      releaseAssistedShot(oldest);
    }
  }
  const predictedProjectile = local && message.clientShotId ? predictedProjectiles.get(message.clientShotId) : undefined;
  if (local && message.clientShotId) {
    rememberProjectileId(retiredPredictedShots, message.clientShotId);
    predictedProjectiles.delete(message.clientShotId);
  }
  const mesh = predictedProjectile?.mesh ?? assistedShotPool.pop() ?? createAssistedShotMesh();
  const bank = predictedProjectile?.bank ?? remotePlayers.get(message.ownerId)?.plane.rotation.z ?? 0;
  const origin = predictedProjectile?.firingOrigin ?? new THREE.Vector3().copy(message.origin);
  assistedShotDirection.copy(message.targetPosition).sub(origin);
  const direction = predictedProjectile?.direction ?? assistedShotDirection.clone().normalize();
  const distance = Math.max(0, assistedShotDirection.dot(direction));
  const ownerVelocity = local ? velocity : remotePlayers.get(message.ownerId)?.velocity;
  const speed = predictedProjectile?.speed ?? message.speed ?? ballisticShotSpeed(ownerVelocity ?? projectileZeroVelocity, direction);
  const elapsed = predictedProjectile?.pendingAge ?? 0;
  // A delayed acknowledgement can shorten the remaining trail but cannot
  // rewind or rotate the visible round. Impact feedback has its own world point.
  if (!predictedProjectile) {
    colorServerProjectile(mesh, message.ownerId);
    mesh.position.copy(origin);
    mesh.quaternion.setFromUnitVectors(projectileForward, direction);
    mesh.rotateZ(bank);
    fitProjectileRound(mesh, 0);
    mesh.visible = true;
    scene.add(mesh);
  }
  if (local) showAimQaRay(origin, direction);
  assistedShotVisuals.push({
    shotId: message.shotId, mesh, predictedProjectile, speed, origin, direction,
    ownerId: message.ownerId, bank, elapsed, duration: Math.max(elapsed, distance / speed),
  });
}

function attachMonsterAssistedImpact(message:Extract<ServerMessage,{type:'assistedShot'}>):void {
  const hit=message.monsterImpact,view=monsterView,shot=pendingAssistedHit(message.shotId);
  if(!hit||!view||message.ownerId!==localPlayerId||hit.attemptId!==journeyAttempt?.attemptId)return;
  if(!view.queueBulletImpact(hit.sequence))return;
  const contact=view.bulletImpactPosition(hit,message.origin);
  if(!shot){view.showBulletImpact({position:contact,sequence:hit.sequence});return;}
  setAssistedImpact(shot,view.introRoot,undefined,view.introRoot.worldToLocal(contact));
  shot.onImpact=position=>{
    if(monsterView!==view)return;
    view.showBulletImpact({position:position??view.bulletImpactPosition(hit,message.origin),sequence:hit.sequence});
  };
}

function placeAircraftImpactFlash(point: THREE.Vector3, aircraft: THREE.Object3D, radius: number): void {
  const airframe = aircraft.userData.airframeRoot as THREE.Group | undefined;
  const model = airframe?.children.find(child => child.visible &&
    (child.name.startsWith('aircraft-asset-') || child.name.startsWith('aircraft-fallback-')));
  if (!model) return;

  // Resolve contact on the visible side of the hull.
  model.updateWorldMatrix(true, true);
  aircraftImpactAim.copy(point);
  for (let attempt = 0; attempt < 2; attempt++) {
    aircraftImpactAim.sub(camera.position).normalize();
    aircraftImpactRay.set(camera.position, aircraftImpactAim);
    aircraftImpactRay.intersectObject(model, true, aircraftImpactSurfaceHits);
    const surface = aircraftImpactSurfaceHits.find(hit => {
      for (let part: THREE.Object3D | null = hit.object; part && part !== model; part = part.parent) {
        if (!part.visible) return false;
      }
      return true;
    });
    aircraftImpactSurfaceHits.length = 0;
    if (surface) {
      point.copy(surface.point).addScaledVector(aircraftImpactAim, -radius * 0.1);
      return;
    }
    // The collision volume can extend past the visible outline.
    model.getWorldPosition(aircraftImpactAim);
  }
}

function playProjectileHit(position: NetworkVector | undefined, damage: number, localShot: boolean, aircraftContact = false, aircraft?: THREE.Object3D, surfaceResolved = false): void {
  if (position) {
    projectileImpactPoint.copy(position);
    const radius = aircraftContact ? projectileRoundDiameter(projectileImpactPoint) * 0.5 : 0.7;
    if (aircraftContact && aircraft && !surfaceResolved) placeAircraftImpactFlash(projectileImpactPoint, aircraft, radius);
    spawnFlash(impactFlashes, impactFlashPool, projectileImpactPoint, aircraftContact ? 0.22 : 0.28, radius, undefined, !aircraftContact, aircraft);
  }
  if (localShot) {
    showCombatMessage(`HIT +${damage}`, true);
    showHitMarker();
  }
}

function pendingAssistedHit(shotId: string | undefined): AssistedShotVisual | undefined {
  return shotId ? assistedShotVisuals.find(shot => shot.shotId === shotId) : undefined;
}

function setAssistedImpact(shot: AircraftImpactShot, plane: THREE.Object3D, velocity?: NetworkVector, localPoint?: THREE.Vector3, incoming = false): void {
  shot.impact = { plane, velocity, localPoint, incoming, start: new THREE.Vector3(), contact: new THREE.Vector3(), duration: 0, elapsed: 0 };
}

function addProjectile(message: Extract<ServerMessage, { type: 'projectileSpawn' }>): void {
  if (clientProjectiles.has(message.projectileId) || message.ownerId === localPlayerId &&
      message.clientShotId && retiredPredictedShots.has(message.clientShotId)) return;
  const ownerIsBot = remotePlayers.get(message.ownerId)?.isBot === true;
  if (ownerIsBot && unrelatedFocusedBot(message.ownerId)) return;
  if (clientProjectiles.size >= maxClientProjectiles) {
    const oldestProjectileId = clientProjectiles.keys().next().value as string | undefined;
    if (oldestProjectileId) removeClientProjectile(oldestProjectileId);
  }
  const predicted = message.ownerId === localPlayerId && message.clientShotId
    ? predictedProjectiles.get(message.clientShotId)
    : undefined;
  if (message.ownerId === localPlayerId && message.clientShotId) {
    rememberProjectileId(retiredPredictedShots, message.clientShotId);
    predictedProjectiles.delete(message.clientShotId);
  }
  const keepFiringRay = !!predicted;
  const projectile = predicted ?? projectilePool.pop() ?? createProjectileVisual();
  // A predicted ballistic tracer already left the firing muzzle. Its ray must not
  // turn when a delayed acknowledgement arrives after the aircraft has banked.
  if (!keepFiringRay) projectile.direction.set(message.direction.x, message.direction.y, message.direction.z).normalize();
  if (!predicted) projectile.bank = message.ownerId === localPlayerId
    ? airplane.rotation.z : remotePlayers.get(message.ownerId)?.plane.rotation.z ?? 0;
  if (!keepFiringRay) projectile.speed = message.speed;
  projectile.predictedTargetId = undefined;
  projectile.local = message.ownerId === localPlayerId;
  projectile.ownerIsBot = ownerIsBot;
  projectile.ownerId = message.ownerId;
  projectile.authoritativePosition.set(message.position.x, message.position.y, message.position.z);
  if (!keepFiringRay) projectile.pendingAge = 0;
  projectile.lastAuthoritativeAt = performance.now();
  if (!keepFiringRay) projectile.spawnedAt = projectile.lastAuthoritativeAt;
  if (!keepFiringRay) {
    colorServerProjectile(projectile.mesh, message.ownerId);
    projectile.firingOrigin.copy(projectile.authoritativePosition);
    projectile.mesh.position.copy(projectile.authoritativePosition);
    fitProjectileRound(projectile.mesh, 0);
  }
  projectile.mesh.quaternion.setFromUnitVectors(projectileForward, projectile.direction);
  projectile.mesh.rotateZ(projectile.bank);
  if (projectile.local) showAimQaRay(projectile.mesh.position, projectile.direction);
  projectile.mesh.visible = true;
  scene.add(projectile.mesh);
  clientProjectiles.set(message.projectileId, projectile);
}

function updateClientProjectiles(message: Extract<ServerMessage, { type: 'projectileStates' }>): void {
  const now = performance.now();
  for (const state of message.projectiles) {
    const projectile = clientProjectiles.get(state.projectileId);
    if (!projectile) continue;
    projectile.authoritativePosition.set(state.position.x, state.position.y, state.position.z);
    projectile.lastAuthoritativeAt = now;
  }
}

function removeClientProjectile(projectileId: string): void {
  const projectile = clientProjectiles.get(projectileId);
  if (!projectile) return;
  releaseProjectile(projectile);
  clientProjectiles.delete(projectileId);
}

function finishProjectileAtImpact(projectile: ClientProjectile, position: NetworkVector): void {
  projectileImpactPoint.copy(position).sub(projectile.mesh.position);
  // Presentation can lag a server hit. Continue briefly along the launch ray,
  // then play feedback at the exact server point, even if the rays diverged.
  projectile.impactTravel = THREE.MathUtils.clamp(projectileImpactPoint.dot(projectile.direction), 0, projectile.speed * 0.15);
}

function finishMonsterProjectileAtImpact(projectile: ClientProjectile, contact: THREE.Vector3): void {
  const { mesh, direction, speed } = projectile;
  const core = mesh.children[0] as THREE.Mesh;
  const approachDistance = Math.min(speed * 0.12, projectile.firingOrigin.distanceTo(contact));
  if (core.visible) core.getWorldPosition(mesh.position);
  projectileImpactPoint.subVectors(contact, mesh.position);
  if (core.visible && projectileImpactPoint.dot(direction) <= 0) {
    mesh.position.copy(contact);
  } else if (!core.visible || projectileImpactPoint.lengthSq() > approachDistance ** 2) {
    // Recover the end of the round's flight after its short reticle tracer has faded.
    mesh.position.copy(contact).addScaledVector(direction, -approachDistance);
  }
  direction.subVectors(contact, mesh.position).normalize();
  projectile.firingOrigin.copy(mesh.position);
  projectile.impactTravel = mesh.position.distanceTo(contact);
  projectile.showFullFlight = true;
  projectile.renderImpactFrame = true;
  const exit = mesh.userData.aimExit as ProjectileAimExit | undefined;
  if (exit) exit.active = false;
  core.position.set(0, 0, 0);
  core.material = projectileMaterial;
  core.visible = true;
}

function advanceAssistedImpact(shot: AircraftImpactShot, delta: number): boolean {
  const impact = shot.impact!;
  if (impact.arrived) return true;
  const { plane, velocity, localPoint } = impact;
  if (!plane.visible || !plane.parent) {
    shot.onImpact?.();
    return true;
  }
  const starting = impact.elapsed === 0;
  if (starting || impact.elapsed + delta >= impact.duration) {
    if (localPoint) plane.localToWorld(impact.contact.copy(localPoint));
    else impact.contact.copy(plane.position);
  }
  if (starting) {
    const core = shot.mesh.children[0];
    (core ?? shot.mesh).getWorldPosition(impact.start);
    core?.position.set(0, 0, 0);
    // Commit to one intercept after the round clears the reticle. A target
    // turning away cannot extend the flight or make the round chase it.
    impact.duration = Math.min(assistedAircraftMaxApproachTime,
      impact.start.distanceTo(impact.contact) / shot.speed);
    const direction = shot.direction;
    if (impact.incoming && direction &&
      (impact.contact.x - impact.start.x) * direction.x + (impact.contact.y - impact.start.y) * direction.y +
      (impact.contact.z - impact.start.z) * direction.z <= 0) impact.duration = 0;
    if (velocity && impact.duration > delta) {
      const leadTime = impact.duration - delta;
      impact.contact.x += velocity.x * leadTime;
      impact.contact.y += velocity.y * leadTime;
      impact.contact.z += velocity.z * leadTime;
    }
  }
  impact.elapsed += starting && impact.incoming ? Math.min(delta, impact.duration / 2) : delta;
  if (impact.elapsed < impact.duration) {
    shot.mesh.position.lerpVectors(impact.start, impact.contact, impact.elapsed / impact.duration);
    shot.mesh.scale.setScalar(projectileRoundDiameter(shot.mesh.position));
    return false;
  }
  // The confirmed hit and its flash share the current hull contact.
  if (!localPoint) placeAircraftImpactFlash(impact.contact, plane, projectileRoundDiameter(impact.contact) * 0.5);
  shot.mesh.position.copy(impact.contact);
  shot.mesh.scale.setScalar(projectileRoundDiameter(shot.mesh.position));
  // Render the round against the hull before returning it to the pool.
  impact.arrived = true;
  const onImpact = shot.onImpact;
  shot.onImpact = undefined;
  onImpact?.(impact.contact);
  return false;
}

function updateProjectiles(delta: number): void {
  const now = performance.now();
  const positionBlend = 1 - Math.exp(-delta * 34);
  if (aimQaRay && now >= aimQaRayUntil) aimQaRay.visible = false;
  for (const [projectileId, projectile] of clientProjectiles) {
    projectile.mesh.visible = true;
    if (projectile.impact) {
      if (advanceAssistedImpact(projectile, delta)) removeClientProjectile(projectileId);
      continue;
    }
    if (projectile.impactTravel !== undefined) {
      const step = Math.min(projectile.impactTravel, delta * projectile.speed);
      projectile.impactTravel -= step;
      projectile.pendingAge += delta;
      projectile.mesh.position.addScaledVector(projectile.direction, step);
      const traveled = projectileOrigin.subVectors(projectile.mesh.position, projectile.firingOrigin).dot(projectile.direction);
      fitProjectileRound(projectile.mesh, traveled);
      if (projectile.impactTravel === 0) {
        if (projectile.renderImpactFrame) projectile.mesh.scale.setScalar(projectileRoundDiameter(projectile.mesh.position));
        projectile.onImpact?.();
        if (projectile.renderImpactFrame) {
          projectile.renderImpactFrame = false;
          projectile.onImpact = undefined;
          continue;
        }
        removeClientProjectile(projectileId);
      }
      continue;
    }
    // Projectile removals are normally explicit.  This bounded fallback is
    // necessary when a slow socket drops an obsolete remove/state frame: the
    // Bound an unconfirmed visual without expiring a minimum-speed round
    // before it can traverse the shared authoritative combat range.
    if (now - projectile.spawnedAt > maxAuthoritativeProjectileAgeMs || now - projectile.lastAuthoritativeAt > 1_200) {
      removeClientProjectile(projectileId);
      continue;
    }
    const step = projectile.speed * delta;
    projectile.pendingAge += delta;
    // Local rounds retain their launch speed. Server positions smooth remote
    // rounds while the server continues to own local hits and removal.
    const visualStep = projectile.local ? step : projectileForwardStep(step,
      projectileOrigin.subVectors(projectile.authoritativePosition, projectile.mesh.position).dot(projectile.direction), positionBlend);
    projectile.mesh.position.addScaledVector(projectile.direction, visualStep);
    projectile.authoritativePosition.addScaledVector(projectile.direction, step);
    const traveled = projectileOrigin.subVectors(projectile.mesh.position, projectile.firingOrigin).dot(projectile.direction);
    fitProjectileRound(projectile.mesh, traveled);
  }
  for (const [clientShotId, projectile] of predictedProjectiles) {
    const lifetime = projectile.showFullFlight ? 0.8 : pendingTracerLifetime;
    const stepTime = Math.min(delta, Math.max(0, lifetime - projectile.pendingAge));
    projectile.pendingAge += stepTime;
    projectile.mesh.position.addScaledVector(projectile.direction, stepTime * projectile.speed);
    fitProjectileRound(projectile.mesh, projectile.pendingAge * projectile.speed);
    if (projectile.pendingAge < lifetime) continue;
    rememberProjectileId(retiredPredictedShots, clientShotId);
    predictedProjectiles.delete(clientShotId);
    releaseProjectile(projectile);
  }
  for (let index = assistedShotVisuals.length - 1; index >= 0; index -= 1) {
    const shot = assistedShotVisuals[index];
    shot.mesh.visible = true;
    const straightFlightEnd = shot.impact
      ? Math.min(shot.duration, projectileAimPassDistance / shot.speed)
      : shot.duration;
    if (shot.impact && shot.elapsed >= straightFlightEnd) {
      if (!advanceAssistedImpact(shot, delta)) continue;
    } else {
      shot.elapsed = Math.min(straightFlightEnd, shot.elapsed + delta);
      shot.mesh.position.copy(shot.origin).addScaledVector(shot.direction, shot.elapsed * shot.speed);
      fitProjectileRound(shot.mesh, shot.elapsed * shot.speed);
      if (shot.impact || shot.elapsed < shot.duration) continue;
      shot.onImpact?.();
    }
    releaseAssistedShot(shot);
    assistedShotVisuals.splice(index, 1);
  }
}

const projectileAimExitPoint = new THREE.Vector3();
const projectileAimExitInverse = new THREE.Quaternion();

function projectileHasLateralDrift(position: THREE.Vector3): boolean {
  const offsetX = position.x - transportReticleOrigin.x;
  const offsetZ = position.z - transportReticleOrigin.z;
  return Math.abs(offsetX * combatAimForward.z - offsetZ * combatAimForward.x) > 0.5;
}

function updateProjectileAimExit(mesh: THREE.Group, origin: THREE.Vector3, direction: THREE.Vector3, age: number,
  followMuzzleDrift = false): void {
  const exit = mesh.userData.aimExit as ProjectileAimExit | undefined;
  if (!exit?.active || mesh.scale.x === 0 || exit.passedAt !== undefined && !exit.turning) return;
  const distance = projectileAimExitPoint.subVectors(mesh.position, origin).dot(direction);
  if (exit.passedAt === undefined) {
    const ahead = projectileAimExitPoint.subVectors(mesh.position, transportReticleOrigin).dot(combatAimForward);
    // Sideways momentum can move the muzzle even after the airframe levels out.
    exit.turning ||= 1 - Math.abs(exit.attitude.dot(airplane.quaternion)) > projectileAimAttitudeTolerance ||
      followMuzzleDrift && projectileHasLateralDrift(mesh.position);
    if (exit.turning) {
      exit.offset.copy(transportReticleOrigin).addScaledVector(combatAimForward, Math.max(mesh.scale.x * 0.5, ahead)).sub(mesh.position);
    }
    const passDepth = Math.min(projectileAimPassDistance, lockBoresightPoint.distanceTo(transportReticleOrigin));
    if (ahead >= passDepth || age >= 0.45) {
      exit.passedAt = distance;
      exit.directionDelta.subVectors(combatAimForward, direction);
    }
  }
  if (!exit.turning) return;
  // Keep the same world-space heading for the rest of the flight.
  const visible = projectileAimExitPoint.copy(mesh.position).add(exit.offset);
  if (exit.passedAt !== undefined) visible.addScaledVector(exit.directionDelta, distance - exit.passedAt);
  mesh.scale.setScalar(projectileRoundDiameter(visible));
  mesh.children[0]!.position.copy(visible).sub(mesh.position)
    .applyQuaternion(projectileAimExitInverse.copy(mesh.quaternion).invert()).divideScalar(mesh.scale.x);
}

function presentLocalProjectile(shot: ClientProjectile): void {
  const { mesh, pendingAge } = shot;
  const core = mesh.children[0] as THREE.Mesh;
  if (!core.visible) return;
  updateProjectileAimExit(mesh, shot.firingOrigin, shot.direction, pendingAge, !shot.showFullFlight);
  if (shot.showFullFlight) return;

  const exit = mesh.userData.aimExit as ProjectileAimExit | undefined;
  if (shot.fadeStartedAt === undefined) {
    const passedAim = exit?.active ? exit.passedAt !== undefined : pendingAge * shot.speed >= projectileAimPassDistance;
    if (!passedAim) return;
    shot.fadeStartedAt = pendingAge;
  }

  // Retire rounds that have passed the reticle when the aircraft changes
  // attitude, including a turn that starts during the fade.
  if (exit?.active && (exit.turning ||
      1 - Math.abs(exit.attitude.dot(airplane.quaternion)) > projectileAimAttitudeTolerance ||
      Math.max(Math.abs(shot.bank), Math.abs(airplane.rotation.z)) >= projectileSharpTurnBank ||
      chaseCameraHasLateralLag() || projectileHasLateralDrift(mesh.position))) {
    core.visible = false;
    return;
  }

  // Only the local sphere fades. Server projectile travel and hit feedback continue.
  const progress = Math.min(1, (pendingAge - shot.fadeStartedAt) / projectileFadeDuration);
  const step = Math.floor(progress * (projectileFadeMaterials.length + 1));
  core.visible = progress < 1;
  core.material = projectileFadeMaterials[step - 1] ?? projectileMaterial;
}

function chaseCameraHasLateralLag(): boolean {
  if (!cameraRelativeOffsetInitialized || cameraOrbitBlend > 0) return false;
  // The camera can still be sliding sideways after the airframe has leveled.
  const errorX = smoothedCameraRelativeOffset.x - targetCameraRelativeOffset.x;
  const errorZ = smoothedCameraRelativeOffset.z - targetCameraRelativeOffset.z;
  const lateralError = Math.abs(errorX * cameraAircraftForward.z - errorZ * cameraAircraftForward.x);
  return lateralError > smoothedChaseDistance * 0.008;
}

function updateLocalProjectiles(): void {
  for (const shot of predictedProjectiles.values()) presentLocalProjectile(shot);
  for (const shot of clientProjectiles.values()) {
    if (shot.local) presentLocalProjectile(shot);
  }
  for (const shot of assistedShotVisuals) {
    if (shot.ownerId === localPlayerId && !shot.impact?.elapsed) {
      updateProjectileAimExit(shot.mesh, shot.origin, shot.direction, shot.elapsed);
    }
  }
}

function createDestructionEffect(position: THREE.Vector3, type: AircraftType, scaleMultiplier = 1): THREE.Group {
  if (destructionEffects.length >= MAX_DESTRUCTION_EFFECTS) {
    const oldest = destructionEffects.shift();
    if (oldest) recycleDestructionEffect(oldest);
  }
  let effect = destructionEffectPool.pop();
  if (effect) {
    effect.group.position.copy(position);
    // Pooled collision effects must not leak foreground rendering to later combat.
    for(const material of [effect.flashMaterial,effect.fireMaterial,effect.smokeMaterial,effect.debrisMaterial])material.depthTest=true;
    effect.group.traverse(object=>{if(object instanceof THREE.Mesh)object.renderOrder=0;});
    effect.group.visible = true;
    effect.elapsed = 0;
    effect.scale = (type === 'cargo' ? 1.6 : type === 'fighter' ? 1.12 : type === 'privateJet' ? 1.3 : 0.9) * scaleMultiplier;
    effect.flashMaterial.opacity = 0.98;
    effect.fireMaterial.opacity = 0.8;
    effect.fireMaterial.color.setHex(type === 'fighter' ? 0xff4b19 : 0xff7925);
    effect.smokeMaterial.opacity = 0.42;
    effect.debrisMaterial.opacity = 0.9;
    effect.flash.scale.setScalar(1.4 * effect.scale);
    effect.fire.scale.setScalar(2.4 * effect.scale);
    effect.smoke.scale.setScalar(2 * effect.scale);
    for (let index = 0; index < effect.debris.length; index += 1) {
      const piece = effect.debris[index];
      const angle = index / effect.debris.length * Math.PI * 2;
      piece.mesh.position.set(0, 0, 0);
      piece.mesh.rotation.set(0, 0, 0);
      piece.velocity.set(Math.cos(angle) * (5 + index % 3), 2.5 + index % 4, Math.sin(angle) * (5 + index % 3));
    }
    scene.add(effect.group);
    destructionEffects.push(effect);
    return effect.group;
  }
  const group = new THREE.Group();
  group.position.copy(position);
  const flashMaterial = new THREE.MeshBasicMaterial({
    color: 0xffd066,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const debrisMaterial = new THREE.MeshBasicMaterial({ color: 0xff6338, transparent: true, opacity: 0.92 });
  const fireMaterial = new THREE.MeshBasicMaterial({ color: type === 'fighter' ? 0xff4b19 : 0xff7925, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
  const smokeMaterial = new THREE.MeshBasicMaterial({ color: 0x242932, transparent: true, opacity: 0.42, depthWrite: false });
  const flash = new THREE.Mesh(destructionFlashGeometry, flashMaterial);
  const fire = new THREE.Mesh(destructionFlashGeometry, fireMaterial);
  const smoke = new THREE.Mesh(destructionFlashGeometry, smokeMaterial);
  const scale = (type === 'cargo' ? 1.6 : type === 'fighter' ? 1.12 : type === 'privateJet' ? 1.3 : 0.9) * scaleMultiplier;
  flash.scale.setScalar(1.4 * scale);
  fire.scale.setScalar(2.4 * scale);
  smoke.scale.setScalar(2 * scale);
  group.add(flash);
  group.add(fire, smoke);
  const debris: DestructionEffect['debris'] = [];
  for (let index = 0; index < DESTRUCTION_FRAGMENT_COUNT; index += 1) {
    const angle = index / DESTRUCTION_FRAGMENT_COUNT * Math.PI * 2;
    const mesh = new THREE.Mesh(destructionDebrisGeometry, debrisMaterial);
    mesh.scale.set(0.38 + (index % 3) * 0.16, 0.24, 0.65 + (index % 2) * 0.22);
    group.add(mesh);
    debris.push({
      mesh,
      velocity: new THREE.Vector3(Math.cos(angle) * (5 + index % 3), 2.5 + (index % 4), Math.sin(angle) * (5 + index % 3)),
    });
  }
  scene.add(group);
  destructionEffects.push({ group, flash, flashMaterial, fire, fireMaterial, smoke, smokeMaterial, debrisMaterial, debris, elapsed: 0, scale });
  return group;
}

function recycleDestructionEffect(effect: DestructionEffect): void {
  scene.remove(effect.group);
  destructionEffectPool.push(effect);
}

function updateDestructionEffects(delta: number): void {
  for (let effectIndex = destructionEffects.length - 1; effectIndex >= 0; effectIndex -= 1) {
    const effect = destructionEffects[effectIndex];
    effect.group.visible = true;
    effect.elapsed += delta;
    const progress = effect.elapsed / DESTRUCTION_EFFECT_DURATION_SECONDS;
    effect.flash.scale.setScalar(effect.scale * (1.4 + progress * 8));
    effect.fire.scale.setScalar(effect.scale * (2.4 + progress * 13));
    effect.smoke.scale.setScalar(effect.scale * (2 + progress * 17));
    effect.flashMaterial.opacity = Math.max(0, 0.98 * (1 - progress * 3));
    effect.fireMaterial.opacity = Math.max(0, 0.8 * (1 - progress * 1.5));
    effect.smokeMaterial.opacity = Math.max(0, 0.42 * Math.sin(Math.PI * progress));
    effect.debrisMaterial.opacity = Math.max(0, 0.9 * (1 - progress));
    for (const piece of effect.debris) {
      piece.mesh.position.addScaledVector(piece.velocity, delta);
      piece.velocity.y -= delta * 7;
      piece.mesh.rotation.x += delta * 4;
      piece.mesh.rotation.z += delta * 5;
    }
    if (effect.elapsed < DESTRUCTION_EFFECT_DURATION_SECONDS) continue;
    recycleDestructionEffect(effect);
    destructionEffects.splice(effectIndex, 1);
  }
}

function updateLeaderboard(players: LeaderboardPlayer[]): void {
  cityHumanRoster.clear();
  for (const player of players) {
    if (player.cityId !== cityId || player.entityType !== 'player' || player.isBot !== false) continue;
    if (journeyMode && player.playerId !== localPlayerId) continue;
    cityHumanRoster.set(player.playerId, player);
    if ([player.position?.x, player.position?.z].every(Number.isFinite)) {
      const track = humanRadarTracks.get(player.playerId);
      if (track) {
        track.x = player.position.x;
        track.z = player.position.z;
        if (Number.isFinite(player.altitudeMeters)) track.altitudeMeters = player.altitudeMeters!;
      } else {
        humanRadarTracks.set(player.playerId, { x: player.position.x, z: player.position.z, altitudeMeters: Number.isFinite(player.altitudeMeters) ? player.altitudeMeters! : 0 });
      }
    }
  }
  for (const playerId of humanRadarTracks.keys()) {
    if (!cityHumanRoster.has(playerId)) humanRadarTracks.delete(playerId);
  }
  playersPanel.update([...cityHumanRoster.values()], localPlayerId, ownedTerritoriesForPlayer);
  for (const remote of remotePlayers.values()) {
    if (!remote.isBot && !cityHumanRoster.has(remote.playerId)) removeRemotePlayer(remote.playerId);
  }

  const isFirstPlace = !journeyMode && players[0]?.playerId === localPlayerId;
  if (isFirstPlace && !wasFirstPlace) {
    leaderMessageElement.classList.remove('hidden');
    window.clearTimeout(leaderMessageTimer);
    leaderMessageTimer = window.setTimeout(() => leaderMessageElement.classList.add('hidden'), 1800);
    playLeaderSound();
  }
  wasFirstPlace = isFirstPlace;
}

function updateRemotePlayer(player: NetworkPlayer): void {
  if (player.playerId === localPlayerId) return;
  if (journeyMode && player.isBot !== true) {
    removeRemotePlayer(player.playerId);
    return;
  }
  if (player.cityId !== cityId || ![player.position.x, player.position.y, player.position.z, player.rotation.x, player.rotation.y, player.rotation.z].every(Number.isFinite)) {
    removeRemotePlayer(player.playerId);
    return;
  }

  if (player.isBot !== true) {
    const track = humanRadarTracks.get(player.playerId);
    if (track) {
      track.x = player.position.x;
      track.z = player.position.z;
      if (Number.isFinite(player.altitudeMeters)) track.altitudeMeters = player.altitudeMeters!;
    } else {
      humanRadarTracks.set(player.playerId, { x: player.position.x, z: player.position.z, altitudeMeters: Number.isFinite(player.altitudeMeters) ? player.altitudeMeters! : 0 });
    }
  }

  const lifeState = networkLifeState(player.lifeState);
  remoteEuler.set(player.rotation.x, player.rotation.y, player.rotation.z, 'YXZ');
  let remote = remotePlayers.get(player.playerId);
  const duelSpawn = skyDuelMode && lifeState === 'respawning' && remote?.lifeState !== 'respawning';
  const duelSpawnProtectedUntil = duelSpawn ? performance.now() + competitiveModes.skyDuel.protectionMs : remote?.duelSpawnProtectedUntil;

  if (!remote) {
    const targetPosition = new THREE.Vector3(player.position.x, player.position.y, player.position.z);
    const targetQuaternion = new THREE.Quaternion().setFromEuler(remoteEuler);
    const plane = createAirplane(player.aircraftType, true);
    if (player.rearGuardEscort) applyEscortPaint(plane, player);
    else {
      (plane.userData.airframeRoot as THREE.Group).scale.setScalar(remoteAircraftVisualScale(targetPosition.distanceTo(airplane.position)) *
        aircraftPresentationScale[player.aircraftType]);
      if (player.equippedCosmetics) applyEquippedLivery(plane, player.aircraftType, player.equippedCosmetics);
    }
    const ownershipColors = ownedTerritoriesForPlayer(player.playerId).map(({ color }) => color);
    const ownershipAccent = ownershipColors[0];
    const identityTag = createPlayerIdentityTag(player.displayName ?? 'PLAYER', player.aircraftType, player.playerId === kingPlayerId, Boolean(player.isBot), ownershipColors);
    const hullTag = createRemoteHullTag();
    const playerProxy = createRemotePlayerProxy(Boolean(player.isBot));
    plane.position.copy(targetPosition);
    plane.quaternion.copy(targetQuaternion);
    identityTag.position.copy(targetPosition).add(new THREE.Vector3(0, 5.2, 0));
    hullTag.position.copy(targetPosition).add(new THREE.Vector3(0, 6.8, 0));
    const remoteMaxHealth = player.maxHealth ?? maxHealthForAircraft(player.aircraftType, {
      isBot: player.isBot, competitiveFlight: competitiveFlight && (!player.isBot || skyDuelMode),
    });
    paintRemoteHullTag(hullTag, player.health ?? remoteMaxHealth, remoteMaxHealth);
    playerProxy.position.copy(targetPosition);
    scene.add(plane, identityTag, hullTag, playerProxy);
    remote = {
      playerId: player.playerId,
      cityId: player.cityId,
      entityType: 'player',
      isBot: Boolean(player.isBot),
      botPersonality: player.botPersonality,
      displayName: player.displayName ?? 'PLAYER',
      altitudeMeters: Number.isFinite(player.altitudeMeters) && player.altitudeMeters! >= 0 ? player.altitudeMeters : undefined,
      ownershipAccent,
      ownershipSignature: ownershipColors.join('|'),
      identityTag,
      hullTag,
      playerProxy,
      plane,
      previousPosition: targetPosition.clone(),
      previousQuaternion: targetQuaternion.clone(),
      targetPosition,
      targetQuaternion,
      velocity: new THREE.Vector3(),
      interpolationElapsed: player.isBot ? 0.24 : 0.1,
      interpolationDuration: player.isBot ? 0.24 : 0.1,
      timeSinceUpdate: 0,
      nearMissActive: false,
      aircraftType: player.aircraftType,
      lifeState,
      duelSpawnProtectedUntil,
      heatLevel: 0,
      boostActive: Boolean(player.boostActive),
      health: player.health ?? remoteMaxHealth,
      maxHealth: remoteMaxHealth,
      lastHitAt: 0,
    };
    plane.visible = lifeState === 'alive';
    identityTag.visible = false;
    playerProxy.visible = false;
    hullTag.visible = false;
    if (player.hunterFlight && player.velocity && player.serverNow !== undefined) {
      remote.hunterMotion = new HunterMotionBuffer();
      remote.hunterMotion.push(player.position, player.rotation, player.velocity, player.serverNow, performance.now());
    }
    remotePlayers.set(player.playerId, remote);
    prepareAssignedMissionIntro();
    return;
  }

  if (remote.aircraftType !== player.aircraftType) {
    scene.remove(remote.plane);
    disposeAirplaneMaterials(remote.plane);
    const replacement = createAirplane(player.aircraftType, true);
    replacement.position.copy(remote.plane.position);
    replacement.quaternion.copy(remote.plane.quaternion);
    scene.add(replacement);
    remote.plane = replacement;
    remote.aircraftType = player.aircraftType;
    if (player.rearGuardEscort) applyEscortPaint(replacement, player);
    else {
      (replacement.userData.airframeRoot as THREE.Group).scale.setScalar(remoteAircraftVisualScale(replacement.position.distanceTo(airplane.position)) *
        aircraftPresentationScale[player.aircraftType]);
      applyEquippedLivery(replacement, player.aircraftType, player.equippedCosmetics ?? remote.plane.userData.equippedCosmetics ?? {});
    }
    refreshPlayerIdentityTag(remote);
  }

  if (player.rearGuardEscort && (!remote.plane.userData.rearGuardEscort ||
    player.equippedCosmetics && JSON.stringify(remote.plane.userData.equippedCosmetics) !== JSON.stringify(player.equippedCosmetics)))
    applyEscortPaint(remote.plane, player);
  else if (!player.rearGuardEscort && player.equippedCosmetics && JSON.stringify(remote.plane.userData.equippedCosmetics) !== JSON.stringify(player.equippedCosmetics)) applyEquippedLivery(remote.plane, player.aircraftType, player.equippedCosmetics);

  if (player.displayName && player.displayName !== remote.displayName) {
    remote.displayName = player.displayName;
    refreshPlayerIdentityTag(remote);
  }
  if (Number.isFinite(player.altitudeMeters) && player.altitudeMeters! >= 0) remote.altitudeMeters = player.altitudeMeters;

  if (player.hunterFlight && player.velocity && player.serverNow !== undefined) {
    if (lifeState !== remote.lifeState || remote.timeSinceUpdate > remoteStateStaleSeconds) remote.hunterMotion = undefined;
    remote.hunterMotion ??= new HunterMotionBuffer();
    remote.hunterMotion.push(player.position, player.rotation, player.velocity, player.serverNow, performance.now());
  }
  remote.previousPosition.copy(remote.plane.position);
  remote.previousQuaternion.copy(remote.plane.quaternion);
  const stateInterval = Math.max(remote.timeSinceUpdate, 0.08);
  combatOffset.set(player.position.x, player.position.y, player.position.z).sub(remote.targetPosition).multiplyScalar(1 / stateInterval);
  const definition = aircraftDefinitions[remote.aircraftType];
  const plausibleSpeed = definition.maxSpeed * FLIGHT_UNITS_PER_METER * (definition.boostMaxSpeed ?? 1.15) * 1.2;
  if (combatOffset.lengthSq() > plausibleSpeed * plausibleSpeed) remote.velocity.set(0, 0, 0);
  else remote.velocity.lerp(combatOffset, 0.55);
  remote.targetPosition.set(player.position.x, player.position.y, player.position.z);
  remote.targetQuaternion.setFromEuler(remoteEuler);
  // Bots update at 5 Hz. Leave room for packet jitter so they do not stop
  // between snapshots; humans retain their existing 10 Hz blend.
  remote.interpolationDuration = remoteInterpolationDuration(remote.interpolationDuration, remote.timeSinceUpdate, remote.isBot);
  remote.interpolationElapsed = 0;
  remote.timeSinceUpdate = 0;
  const lifeStateChanged = remote.lifeState !== lifeState;
  remote.lifeState = lifeState;
  remote.duelSpawnProtectedUntil = duelSpawnProtectedUntil;
  if (lifeStateChanged && lifeState === 'alive') {
    // The aircraft was hidden while destroyed/respawning. Reveal it at its
    // authoritative spawn, not along a false cross-city interpolation path.
    remote.plane.position.copy(remote.targetPosition);
    remote.plane.quaternion.copy(remote.targetQuaternion);
    remote.previousPosition.copy(remote.targetPosition);
    remote.previousQuaternion.copy(remote.targetQuaternion);
    remote.velocity.set(0, 0, 0);
    remote.interpolationElapsed = remote.interpolationDuration;
  }
  remote.cityId = player.cityId;
  remote.boostActive = Boolean(player.boostActive);
  if (typeof player.maxHealth === 'number') remote.maxHealth = player.maxHealth;
  if (typeof player.health === 'number') remote.health = player.health;
  paintRemoteHullTag(remote.hullTag, remote.health, remote.maxHealth);
  if (typeof player.isBot === 'boolean' && remote.isBot !== player.isBot) {
    remote.isBot = Boolean(player.isBot);
    refreshPlayerIdentityTag(remote);
    (remote.playerProxy.material as THREE.SpriteMaterial).color.set(visualLanguage[remote.isBot ? 'ai' : 'player'].color);
  }
  if (player.botPersonality) remote.botPersonality = player.botPersonality;
  if (lifeStateChanged) remote.nearMissActive = false;
  remote.plane.visible = lifeState === 'alive';
  remote.playerProxy.visible = false;
  if (lifeState !== 'alive') remote.identityTag.visible = remote.hullTag.visible = false;
}

const identityLabelProjection = new THREE.Vector3();

function legendaryLandingObjective(attempt: JourneyAttemptState): MissionObjective | null {
  if (attempt.missionId !== journeyDallas24.id || attempt.legendaryPhase !== 'LANDING') return null;
  const airport = airports.find(item => item.id === journeyDallas24.finishAirportId);
  if (!airport) return null;
  const along = -airport.runwayLength * .5 + 180;
  const x = airport.x + Math.sin(airport.heading) * along;
  const z = airport.z + Math.cos(airport.heading) * along;
  return { id: `${attempt.attemptId}:${attempt.approachCycle}:dfw-legendary`, label: `${dallasAirportNames.dfw} RUNWAY`,
    position: new THREE.Vector3(x, getTerrainHeight(x, z) + 80, z), radius: airport.runwayWidth * .5 };
}
function syncLegendaryObjective(): void {
  if (!missionFocus || journeyAttempt?.missionId !== journeyDallas24.id || journeyAttempt.legendaryPhase !== 'ACE') return;
  const ace = journeyAttempt.targetId ? remotePlayers.get(journeyAttempt.targetId) : undefined;
  const next: MissionObjective | null = ace?.isBot && ace.lifeState === 'alive' && ace.timeSinceUpdate <= remoteStateStaleSeconds
    ? { id: `${journeyAttempt.attemptId}:${ace.playerId}`, label: 'LEGENDARY ACE',
      position: ace.plane.position, radius: 9, onscreenMarker: false } : null;
  if (missionObjective?.id === next?.id && missionObjective?.position === next?.position) return;
  missionObjective = next;
  missionObjectiveGuidance?.setObjective(next);
}
function syncAceObjective(): void {
  if (!missionFocus || !journeyAttempt || (journeyAttempt?.missionId !== journeyDallasTerritoryDefense01.id && journeyAttempt?.missionId !== journeyDallas13.id && journeyAttempt?.missionId !== journeyDallas14.id && journeyAttempt?.missionId !== journeyDallas17.id && journeyAttempt?.missionId !== journeyDallas18.id && !journeyCrossfireMission(journeyAttempt?.missionId))) return;
  const ids=[journeyAttempt.targetId,journeyAttempt.secondaryTargetId,...(journeyAttempt.missionId===journeyDallas17.id||journeyAttempt.missionId===journeyDallas18.id?[journeyAttempt.rearGuardThirdId]:[]),...(journeyAttempt.missionId===journeyDallas18.id?[journeyAttempt.rearGuardFourthId]:[])];
  const selected=selectedCombatTarget?.remote;
  const ace=Boolean(journeyCrossfireMission(journeyAttempt.missionId)) || journeyAttempt.missionId===journeyDallas17.id || journeyAttempt.missionId===journeyDallas18.id
    ? selected&&ids.includes(selected.playerId)&&selected.lifeState==='alive'?selected:ids.map(id=>id?remotePlayers.get(id):undefined).find(remote=>remote?.lifeState==='alive')
    : journeyAttempt.targetId ? remotePlayers.get(journeyAttempt.targetId) : undefined;
  const next: MissionObjective | null = ace?.isBot && ace.lifeState === 'alive' &&
    ace.timeSinceUpdate <= remoteStateStaleSeconds
    ? { id: `${journeyAttempt.attemptId}:${ace.playerId}`, label: journeyAttempt.missionId===journeyDallasMostWantedSurvival01.id ? ace.displayName : journeyAttempt.missionId === journeyDallas18.id ? ace.displayName : journeyAttempt.missionId === journeyDallas17.id ? ace.displayName : journeyAttempt.missionId === journeyDallasTerritoryDefense01.id || journeyAttempt.missionId === journeyDallas13.id ? 'RED NIGHTOWL' : journeyAttempt.missionId === journeyDallas14.id ? 'ATTACKING BLUEJAY' : journeyAttempt.missionId === journeyDallasTwinHunters01.id ? ace.displayName : ace.aircraftType === 'privateJet' ? 'RED NIGHTOWL' : 'BLUEJAY WINGMAN',
      position: ace.plane.position, radius: 9, onscreenMarker: false } : null;
  if (missionObjective?.id === next?.id && missionObjective?.position === next?.position) return;
  missionObjective = next;
  missionObjectiveGuidance?.setObjective(next);
}
function syncTransportEscortObjective(): void {
  if (!missionFocus || journeyAttempt?.status!=='RACING' || !transportLockParts(journeyAttempt.missionId).length || transportMissionHasLiveTarget(journeyAttempt)) return;
  const ids=[journeyAttempt.targetId,journeyAttempt.secondaryTargetId,journeyAttempt.rearGuardThirdId,journeyAttempt.rearGuardFourthId];
  let escort: RemotePlayer | undefined;
  let nearest=Infinity;
  let current: RemotePlayer | undefined;
  const selected=selectedCombatTarget?.remote;
  for (const id of ids) {
    const remote=id ? remotePlayers.get(id) : undefined;
    if (!remote?.isBot || remote.cityId!==cityId || remote.lifeState!=='alive' || remote.health<=0 ||
        remote.timeSinceUpdate>remoteStateStaleSeconds || transportEscortInactive(remote)) continue;
    const distance=remote.plane.position.distanceToSquared(airplane.position);
    if (remote===selected) { escort=remote;current=undefined;break; }
    if (missionObjective?.id===`${journeyAttempt.attemptId}:${remote.playerId}`) current=remote;
    if (distance<nearest) { nearest=distance;escort=remote; }
  }
  escort=current??escort;
  const next: MissionObjective | null=escort ? {id:`${journeyAttempt.attemptId}:${escort.playerId}`,label:`ESCORT · ${aircraftDisplayName(escort.aircraftType).toUpperCase()}`,
    position:escort.plane.position,radius:9} : null;
  if (missionObjective?.id===next?.id && missionObjective?.position===next?.position) return;
  missionObjective=next;
  missionObjectiveGuidance?.setObjective(next);
}

function syncLeaderObjective(): void {
  if (!missionFocus || journeyAttempt?.missionId !== journeyDallas08.id) return;
  const leader = journeyAttempt.targetId ? remotePlayers.get(journeyAttempt.targetId) : undefined;
  const next: MissionObjective | null = leader?.isBot && leader.lifeState === 'alive' &&
    leader.timeSinceUpdate <= remoteStateStaleSeconds
    ? { id: `${journeyAttempt.attemptId}:${leader.playerId}`, label: 'AI LEADER', position: leader.plane.position,
      radius: 9, onscreenMarker: false } : null;
  if (missionObjective?.id === next?.id && missionObjective?.position === next?.position) return;
  missionObjective = next;
  missionObjectiveGuidance?.setObjective(next);
}
/** Only the active capture attempt exposes a mission territory marker. */
function focusedTerritoryTargetId(): string | null {
  if((journeyAttempt && journeyCompetitiveCaptureMission(journeyAttempt.missionId))&&['APPROACH','RACING'].includes(journeyAttempt.status)){
    const intro=missionCaptureIntroPath?.sequence&&flightLaunchState==='active'&&flightLaunchSkipStartedAt===undefined&&missionCaptureIntroPath.showsTerritory(performance.now()-flightLaunchStartedAt)
      ?missionCaptureIntroPath.territoryAt(performance.now()-flightLaunchStartedAt)?.id:undefined;
    if (intro) return intro;
    let nearest: string | null = null, distance = Infinity;
    for (const id of journeyCompetitiveCaptureMission(journeyAttempt.missionId)!.territoryIds) {
      const state = displayedTerritoryState(id);
      if (state?.controllerId && state.controllerId === localPlayerId) continue;
      if (state?.capturingPlayerId === localPlayerId) return id;
      const target = territoryDefinitions.find(item => item.id === id)!;
      const d = (target.center.x-airplane.position.x)**2+(target.center.z-airplane.position.z)**2;
      if (d < distance) { distance=d;nearest=id; }
    }
    return nearest;
  }
  return journeyAttempt?.missionId === journeyDallasCapture01.id &&
    (journeyAttempt.status === 'APPROACH' || journeyAttempt.status === 'RACING') ? journeyDallasCapture01.territoryId : null;
}
function updateRemotePlayers(delta: number): void {
  for (const remote of remotePlayers.values()) {
    remote.timeSinceUpdate += delta;
    // A remove packet can be intentionally dropped for a slow socket.  State
    // packets arrive at the normal multiplayer cadence, so an object without
    // a fresh transform is no longer a real aircraft and must not leave its
    // red proxy/fallback behind at an airport.
    if (remote.timeSinceUpdate > remoteStateStaleSeconds) {
      if (skyDuelMode && skyDuelUi?.blocksFlightInput() && remote.playerId === skyDuelUi.opponentEntityId())
        remote.timeSinceUpdate = remoteStateStaleSeconds;
      else {
        removeRemotePlayer(remote.playerId);
        continue;
      }
    }
    remote.interpolationElapsed = Math.min(remote.interpolationDuration, remote.interpolationElapsed + delta);
    const interpolation = remote.interpolationElapsed / remote.interpolationDuration;
    remote.plane.position.lerpVectors(remote.previousPosition, remote.targetPosition, interpolation);
    if (remote.lifeState === 'alive' && interpolation === 1) {
      remote.plane.position.addScaledVector(remote.velocity,
        remotePredictionSeconds(remote.timeSinceUpdate, remote.interpolationDuration, remote.isBot));
    }
    remote.plane.quaternion.slerpQuaternions(remote.previousQuaternion, remote.targetQuaternion, interpolation);
    const hunterPose = remote.lifeState === 'alive' ? remote.hunterMotion?.sample(performance.now()) : null;
    if (hunterPose) {
      remote.plane.position.set(hunterPose.position.x, hunterPose.position.y, hunterPose.position.z);
      remote.plane.rotation.set(hunterPose.rotation.x, hunterPose.rotation.y, hunterPose.rotation.z, 'YXZ');
    }
    const hiddenBot = remote.isBot && (
      journeyAttempt?.missionId === journeyDallasTerritoryDomination01.id && journeyAttempt.status === 'APPROACH' ||
      Boolean(missionCombatIntroPath && missionCombatIntroPath.missionNumber !== 15 && flightLaunchState === 'active') ||
      transportEscortInactive(remote) ||
      missionFocus?.showAmbientAIAircraft === false && unrelatedFocusedBot(remote.playerId));
    remote.plane.visible = remote.lifeState === 'alive' && !hiddenBot;
    if (hiddenBot) {
      remote.identityTag.visible = false;
      remote.hullTag.visible = false;
      remote.playerProxy.visible = false;
      continue;
    }
    const twinHuntersIntroActor = flightLaunchState === 'active' && missionCombatIntroPath?.missionNumber === 15 &&
      (remote.plane === missionCombatIntroPath.opponent || remote.playerId === journeyAttempt?.secondaryTargetId);
    const identityVisible = !twinHuntersIntroActor && remoteIdentityVisible(remote);
    const distance = remote.plane.position.distanceTo(airplane.position);
    const visualScale = remote.plane.userData.rearGuardEscort ? journeyAttempt?.missionId === journeyDallas12.id ? journeyDallas12.escortScale : journeyAttempt?.missionId === journeyDallas10.id ? journeyDallas10.escortScale : journeyAttempt?.missionId === journeyDallas09.id ? journeyDallas09.escortScale : journeyDallas08.escortScale : remoteAircraftVisualScale(distance);
    const renderedScale = visualScale * (remote.plane.userData.rearGuardEscort ? 1 : aircraftPresentationScale[remote.aircraftType]);
    (remote.plane.userData.airframeRoot as THREE.Group).scale.setScalar(renderedScale);
    const targeted = selectedCombatTarget?.remote === remote;
    const missionTarget = (journeyAttempt && journeyCompetitiveCaptureMission(journeyAttempt.missionId)) && journeyAttempt.captureOpponentIds?.includes(remote.playerId) ||
      (journeyAttempt?.missionId === journeyDallas09.id || journeyAttempt?.missionId === journeyDallas10.id || journeyAttempt?.missionId === journeyDallas12.id && journeyAttempt.finalPhase === 'ESCORTS') && remote.plane.userData.rearGuardEscort || serverProfile.missions[cityId]?.active?.targetId === remote.playerId ||
      (journeyAttempt?.missionId === journeyDallas17.id || journeyAttempt?.missionId === journeyDallas18.id) && [journeyAttempt.targetId,journeyAttempt.secondaryTargetId,journeyAttempt.rearGuardThirdId,...(journeyAttempt.missionId === journeyDallas18.id ? [journeyAttempt.rearGuardFourthId] : [])].includes(remote.playerId) ||
      (journeyAttempt?.missionId === journeyDallas02.id || journeyAttempt?.missionId === journeyDallas08.id || journeyAttempt?.missionId === journeyDallas09.id || journeyAttempt?.missionId === journeyDallas10.id || journeyAttempt?.missionId === journeyDallasTerritoryDefense01.id || journeyAttempt?.missionId === journeyDallas13.id || journeyAttempt?.missionId === journeyDallas23.id || journeyAttempt?.missionId === journeyDallas24.id) && (journeyAttempt.targetId === remote.playerId || journeyAttempt.secondaryTargetId === remote.playerId);
    const worldPerPixel = distance * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) / Math.max(1, window.innerHeight);
    const contactHeight = Math.max(renderedScale * 1.2, worldPerPixel * 12);
    identityLabelProjection.copy(remote.plane.position).project(camera);
    const nearReticle = Math.abs(identityLabelProjection.x) < 0.18 && Math.abs(identityLabelProjection.y) < 0.24;
    remote.identityTag.visible = identityVisible && distance > 35 && distance <= 7_000 &&
      identityLabelProjection.z > -1 && identityLabelProjection.z < 1 && (targeted || missionTarget || !nearReticle);
    if (remote.identityTag.visible) {
      const locked = Boolean(targeted && selectedCombatTarget?.locked);
      const now = performance.now();
      const missionTargetChanged = remote.identityTag.userData.missionTarget !== missionTarget;
      if (missionTargetChanged || now >= (remote.identityTag.userData.nextPaintAt as number ?? 0)) {
        paintPlayerIdentityTag(remote.identityTag, remote.displayName, remote.aircraftType,
          remote.playerId === kingPlayerId, remote.isBot,
          remote.identityTag.userData.ownershipColors as readonly string[] ?? [], distance,
          targeted, locked, missionTarget,
          remote.altitudeMeters ?? humanRadarTracks.get(remote.playerId)?.altitudeMeters,
          (journeyAttempt?.missionId === journeyDallas09.id || journeyAttempt?.missionId === journeyDallas10.id) && remote.plane.userData.rearGuardEscort ? 'ESCORT'
            : journeyAttempt?.missionId === journeyDallas08.id && remote.plane.userData.rearGuardEscort ? 'BLUEJAY ESCORT' : 'HUNTER');
        remote.identityTag.userData.missionTarget = missionTarget;
        remote.identityTag.userData.nextPaintAt = now + 500;
      }
      const widthPixels = locked ? 188 : targeted ? 176 : missionTarget ? 168 : distance <= 900 ? 155 : 140;
      remote.identityTag.scale.set(worldPerPixel * widthPixels, worldPerPixel * widthPixels * 0.25, 1);
      remote.identityTag.position.copy(remote.plane.position).addScaledVector(cameraWorldUp,
        contactHeight + worldPerPixel * (targeted ? 42 : 30));
      identityLabelProjection.copy(remote.identityTag.position).project(camera);
      const labelX = (identityLabelProjection.x + 1) * window.innerWidth * 0.5;
      const labelY = (1 - identityLabelProjection.y) * window.innerHeight * 0.5;
      const halfLabelHeight = widthPixels * 0.125;
      remote.identityTag.visible = identityLabelProjection.z > -1 && identityLabelProjection.z < 1 &&
        labelX >= widthPixels * 0.5 + 4 && labelX <= window.innerWidth - widthPixels * 0.5 - 4 &&
        labelY >= 50 + halfLabelHeight && labelY <= window.innerHeight - halfLabelHeight - 4;
      (remote.identityTag.material as THREE.SpriteMaterial).opacity = targeted || missionTarget ? 1 : distance > 3_000 ? 0.82 : 0.94;
    }
    remote.hullTag.position.copy(remote.plane.position).addScaledVector(cameraWorldUp, contactHeight + worldPerPixel * 14);
    remote.hullTag.visible = identityVisible && (
      distance <= 320 || selectedCombatTarget?.remote === remote || performance.now() - remote.lastHitAt <= 2_000
    );
    const proxyMaterial = remote.playerProxy.material as THREE.SpriteMaterial;
    remote.playerProxy.visible = identityVisible;
    if (remote.playerProxy.visible) {
      const targeted = selectedCombatTarget?.remote === remote;
      const targetPixels = remoteProxyPixelWidth(distance) + (targeted ? selectedCombatTarget?.locked ? 4 : 2 : 0);
      remote.playerProxy.position.copy(remote.plane.position).addScaledVector(cameraWorldUp, contactHeight);
      // This is a HUD contact, not distant scenery. Keep its bearing and pixel
      // size even when the real aircraft lies beyond the scenery clip plane.
      const markerDistance = remote.playerProxy.position.distanceTo(camera.position);
      const markerScale = Math.min(1, camera.far * 0.9 / Math.max(1, markerDistance));
      if (markerScale < 1) remote.playerProxy.position.sub(camera.position).multiplyScalar(markerScale).add(camera.position);
      const width = worldPerPixel * targetPixels * markerScale;
      remote.playerProxy.scale.set(width, width * (2 / 3), 1);
      proxyMaterial.opacity = targeted ? 1 : distance <= COMBAT_RANGE ? 0.96 : 0.82;
    }
  }
}

/** Resolve the physical target selected by the same server aim state as aircraft. */
function sharpshooterAimPosition():THREE.Vector3|undefined {
  if(!journeyAttempt || !journeySharpshooterMission(journeyAttempt.missionId) ||
    !serverAimTargetId?.startsWith(`bullseye:${journeyAttempt.attemptId}:`))return undefined;
  const view=sharpshooterViews.get(Number(serverAimTargetId.split(':').at(-1)));
  return view && !view.root.userData.pendingHit ? view.root.position : undefined;
}

function updateLockCircle(): void {
  // Projection must use this frame's chase/orbit transform, not the matrix
  // cached by the previous renderer.render call.
  camera.updateMatrixWorld(true);
  // Project the same muzzle origin and rotation used by sendFireIntent.
  // Camera orbit never changes weapon authority.
  const transportTarget = (journeyAttempt?.missionId === journeyDallas07.id || journeyAttempt?.missionId === journeyDallas08.id || journeyAttempt?.missionId === journeyDallas09.id || journeyAttempt?.missionId === journeyDallas10.id || journeyAttempt?.missionId === journeyDallas11.id || journeyAttempt?.missionId === journeyDallas12.id) && transportView?.hasState
    ? transportView : undefined;
  const introAim=missionSharpshooterIntro&&flightLaunchState==='active'&&sharpshooterIntroPresentation?.aiming?sharpshooterIntroPresentation:undefined;
  const origin = transportReticleOrigin;
  const bullseyePosition = sharpshooterAimPosition();
  const targetPosition = introAim?.aimPoint ?? selectedCombatTarget?.remote.plane.position ?? bullseyePosition ?? (journeyAttempt?.missionId===journeyDallas11.id || journeyAttempt?.missionId===journeyDallas12.id
    ? transportTarget?.fortressTargetPosition : transportTarget?.position) ?? (isMonsterJourneyMission(journeyAttempt?.missionId) ? monsterAimPosition() : undefined);
  const lockedPosition = introAim?.aimPoint ?? (combatLockState === 'LOCKED' && (selectedCombatTarget?.locked || transportTarget || bullseyePosition)
    ? targetPosition : undefined);
  if(introAim){
    origin.copy(introAim.flightPosition);combatAimForward.subVectors(introAim.aimPoint,origin).normalize();
    acquisitionCircleElement.classList.toggle('locked',introAim.locked);
    acquisitionCircleElement.classList.add('target-near');
  }else getCurrentFiringRay(origin, combatAimForward, lockedPosition);
  // Project along the ray near the fresh rounds in chase view. At combat
  // range the same ray projects much closer to its vanishing point.
  const depth = lockedPosition
    ? Math.max(1, transportReticleDirection.copy(lockedPosition).sub(origin).dot(combatAimForward))
    : projectileAimPassDistance;
  lockBoresightPoint.copy(origin).addScaledVector(combatAimForward, depth);
  lockProjectedCenter.copy(lockBoresightPoint).project(camera);
  lockCameraRight.set(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
  lockCameraRight.addScaledVector(combatAimForward, -lockCameraRight.dot(combatAimForward));
  if (lockCameraRight.lengthSq() < 0.000001) lockCameraRight.set(0, 1, 0).applyQuaternion(airplane.quaternion);
  lockCameraRight.normalize();
  lockCircleEdgePoint.copy(combatAimForward).multiplyScalar(Math.cos(LOCK_ANGLE))
    .addScaledVector(lockCameraRight, Math.sin(LOCK_ANGLE)).normalize()
    .multiplyScalar(depth).add(origin);
  lockProjectedEdge.copy(lockCircleEdgePoint).project(camera);
  const projectedCenterX = (lockProjectedCenter.x * 0.5 + 0.5) * window.innerWidth;
  const projectedCenterY = (-lockProjectedCenter.y * 0.5 + 0.5) * window.innerHeight;
  const derivedRadius = Math.hypot(
    (lockProjectedEdge.x - lockProjectedCenter.x) * window.innerWidth * 0.5,
    (lockProjectedEdge.y - lockProjectedCenter.y) * window.innerHeight * 0.5,
  );
  const edgeMargin = window.innerWidth <= 900 ? 8 : 12;
  const radius = THREE.MathUtils.clamp(
    derivedRadius,
    0.5,
    Math.max(0.5, (Math.min(window.innerWidth, window.innerHeight) - edgeMargin * 2) * 0.5),
  );
  // Keep the ring centered on the true ray, including at viewport edges.
  const centerX = projectedCenterX;
  const centerY = projectedCenterY;
  const diameter = radius * 2;
  lockCircleCenterX = projectedCenterX;
  lockCircleCenterY = projectedCenterY;
  lockCircleRadius = derivedRadius;
  acquisitionCircleElement.style.setProperty('--acquisition-size', `${Math.round(diameter)}px`);
  acquisitionCircleElement.style.left = `${centerX.toFixed(2)}px`;
  acquisitionCircleElement.style.top = `${centerY.toFixed(2)}px`;
  const visibility = lockProjectedCenter.z >= -1 && lockProjectedCenter.z <= 1 ? '' : 'hidden';
  acquisitionCircleElement.style.visibility = visibility;
  const feedbackBelow = centerY + radius + 28;
  const feedbackAbove = feedbackBelow + 42 > window.innerHeight;
  targetFeedbackElement.classList.toggle('above', feedbackAbove);
  targetFeedbackElement.style.left = `${Math.round(THREE.MathUtils.clamp(centerX, 82, Math.max(82, window.innerWidth - 82)))}px`;
  targetFeedbackElement.style.top = `${Math.round(feedbackAbove ? centerY - radius - 28 : feedbackBelow)}px`;
  targetFeedbackElement.style.visibility = visibility;
}

function clearCombatTarget(): void {
  selectedCombatTarget = null;
  lockedTargetId = null;
  serverLockedTargetId = null;
  audioManager.updateTargetLockSound(null);
  serverAimTargetId = null;
  serverAim.x = serverAim.y = 0;
  previousServerAim.x = previousServerAim.y = visualAim.x = visualAim.y = 0;
  previousAimId = serverAimId = visualAimFromId = visualAimToId = 0;
  previousAimReceivedAt = serverAimReceivedAt = -Infinity;
  combatLockState = 'SEARCHING';
  acquisitionCircleElement.classList.remove('target-near', 'locked');
  requestedLockTargetId = null;
  lockValidationElapsed = Number.POSITIVE_INFINITY;
  targetFeedbackElement.classList.add('hidden');
  targetFeedbackElement.classList.remove('locked', 'out-of-range', 'in-range');
  rangeFeedbackTargetId = null;
  rangeFeedbackTransition = null;
}

function showTargetRangeFeedback(remote: Pick<RemotePlayer, 'playerId' | 'displayName' | 'isBot'> | null, distance: number, inRange: boolean, locked: boolean): void {
  if (!remote) {
    rangeFeedbackTargetId = null;
    rangeFeedbackTransition = null;
    targetFeedbackElement.classList.add('hidden');
    targetFeedbackElement.classList.remove('locked', 'out-of-range', 'in-range');
    return;
  }
  const now = performance.now();
  if (remote.playerId === rangeFeedbackTargetId && inRange !== rangeFeedbackWasInRange) {
    rangeFeedbackTransition = inRange ? 'in' : 'out';
    rangeFeedbackTransitionUntil = now + 850;
    rangeFeedbackRenderedAt = -Infinity;
  } else if (remote.playerId !== rangeFeedbackTargetId) {
    rangeFeedbackTransition = null;
    rangeFeedbackRenderedAt = -Infinity;
  }
  rangeFeedbackTargetId = remote.playerId;
  rangeFeedbackWasInRange = inRange;
  const transition = rangeFeedbackTransition && now < rangeFeedbackTransitionUntil ? rangeFeedbackTransition : null;
  if (now - rangeFeedbackRenderedAt < 100 && targetFeedbackElement.classList.contains('locked') === (locked && !transition)) return;
  rangeFeedbackRenderedAt = now;
  const label = remote.displayName?.trim() || (remote.isBot ? 'AI PILOT' : 'PILOT');
  const distanceText = distance < 1_000 ? `${Math.round(distance / 10) * 10} M` : `${(distance / 1_000).toFixed(1)} KM`;
  const status = !inRange ? transition === 'out' ? 'OUT OF RANGE' : 'GET CLOSER'
    : transition === 'in' ? 'IN RANGE' : locked ? 'LOCKED' : '';
  if (targetNameDistanceElement.textContent !== `${distanceText} · ${label}`) targetNameDistanceElement.textContent = `${distanceText} · ${label}`;
  if (targetRangeElement.textContent !== status) targetRangeElement.textContent = status;
  targetFeedbackElement.classList.remove('hidden');
  targetFeedbackElement.classList.toggle('locked', locked && !transition);
  targetFeedbackElement.classList.toggle('out-of-range', !inRange);
  targetFeedbackElement.classList.toggle('in-range', transition === 'in');
}

/** Bullseyes use the battle feedback renderer and its same 6–12 km approach window. */
function showSharpshooterRangeFeedback():boolean {
  if(!journeyAttempt || !journeySharpshooterMission(journeyAttempt.missionId) || journeyAttempt.status!=='RACING')return false;
  let selectedStage:number|undefined,selectedDistance=Infinity,best=Infinity;
  for(const [stage,view]of sharpshooterViews){
    if(view.root.userData.pendingHit)continue;
    outOfRangeLocalOffset.copy(view.root.position).sub(airplane.position).applyQuaternion(combatInverseQuaternion);
    const distance=outOfRangeLocalOffset.length();
    if(distance<=COMBAT_RANGE || distance>COMBAT_RANGE*2 ||
      !insideDynamicLock(outOfRangeLocalOffset.x,outOfRangeLocalOffset.y,outOfRangeLocalOffset.z,visualAim))continue;
    const id=`bullseye:${journeyAttempt.attemptId}:${stage}`;
    const cosine=THREE.MathUtils.clamp((outOfRangeLocalOffset.x*visualAim.x+outOfRangeLocalOffset.y*visualAim.y-outOfRangeLocalOffset.z)/
      (distance*Math.hypot(visualAim.x,visualAim.y,1)),-1,1);
    const score=aimTargetScore(Math.acos(cosine),distance)-(id===rangeFeedbackTargetId?AIM_SWITCH_MARGIN:0);
    if(score<best){best=score;selectedStage=stage;selectedDistance=distance;}
  }
  if(selectedStage===undefined)return false;
  showTargetRangeFeedback({playerId:`bullseye:${journeyAttempt.attemptId}:${selectedStage}`,displayName:`TARGET ${selectedStage+1}`,isBot:true},selectedDistance,false,false);
  return true;
}

function showTransportRangeFeedback(): boolean {
  if (journeyAttempt?.status!=='RACING' || !transportView?.hasState) return false;
  const parts=transportLockParts(journeyAttempt.missionId);
  if (!parts.length) return false;
  const side=parts[0]==='body' ? 'body' : transportView.updateFortressTarget(airplane.position,airplane.rotation.y,airplane.quaternion);
  const health=side==='body'||side==='core' ? journeyAttempt.monsterHealth : side==='left' ? journeyAttempt.fortressLeftHealth : journeyAttempt.fortressRightHealth;
  if (!(Number(health)>0)) return false;
  transportView.fortressComponentPosition(side,transportView.fortressTargetPosition);
  combatOffset.copy(transportView.fortressTargetPosition).sub(airplane.position).applyQuaternion(combatInverseQuaternion);
  const distance=combatOffset.length();
  if (distance<=COMBAT_RANGE || distance>COMBAT_RANGE*2 || !insideDynamicLock(combatOffset.x,combatOffset.y,combatOffset.z,visualAim)) return false;
  showTargetRangeFeedback({playerId:`transport:${journeyAttempt.attemptId}:${side}`,
    displayName:side==='body'?'GIANT PLANE':side==='core'?'ENGINE':`${side.toUpperCase()} WING`,isBot:true},distance,false,false);
  return true;
}

function monsterAimPosition():THREE.Vector3|undefined {
  if(!monsterView)return undefined;
  monsterCombatPosition.copy(monsterView.combatTargetPosition);
  let best=Infinity;
  const points=monsterView.combatTargetPoints;
  for(const key in points){
    if(key!=='gem' && !key.startsWith('volume-'))continue;
    const position=points[key]!;
    combatOffset.set(position.x,position.y,position.z).sub(airplane.position).applyQuaternion(combatInverseQuaternion);
    const distance=combatOffset.length(),angle=Math.atan2(Math.hypot(combatOffset.x,combatOffset.y),-combatOffset.z);
    if(combatOffset.z>=0 || angle>AIM_ENVELOPE)continue;
    const score=aimTargetScore(angle,distance);
    if(score<best){best=score;monsterCombatPosition.set(position.x,position.y,position.z);}
  }
  return monsterCombatPosition;
}

function showMonsterRangeFeedback(locked=false):boolean {
  if(!journeyAttempt || !isMonsterJourneyMission(journeyAttempt.missionId) || journeyAttempt.status!=='RACING' || !monsterView || !(Number(journeyAttempt.monsterHealth??journeyAttempt.targetHealth)>0))return false;
  combatOffset.copy(monsterAimPosition()!).sub(airplane.position).applyQuaternion(combatInverseQuaternion);
  const distance=combatOffset.length();
  if(combatOffset.z>=0 || distance>COMBAT_RANGE*2)return false;
  showTargetRangeFeedback({playerId:`monster:${journeyAttempt.attemptId}`,displayName:'MONSTER',isBot:true},distance,distance<=COMBAT_RANGE,locked);
  if(distance<=COMBAT_RANGE && !locked)targetRangeElement.textContent='AIM AT MONSTER';
  return true;
}

function validateServerLock(targetId: string | null, delta: number): void {
  const manualAimX = Number(heldActions.has('aimRight')) - Number(heldActions.has('aimLeft'));
  const manualAimY = Number(heldActions.has('aimUp')) - Number(heldActions.has('aimDown'));
  if (targetId !== requestedLockTargetId || manualAimX !== requestedManualAimX || manualAimY !== requestedManualAimY) {
    if (targetId !== requestedLockTargetId) serverLockedTargetId = null;
    requestedLockTargetId = targetId;
    requestedManualAimX = manualAimX;
    requestedManualAimY = manualAimY;
    lockValidationElapsed = Number.POSITIVE_INFINITY;
    if (localPlayerId && connectionReady()) {
      socket.send(JSON.stringify({ type: 'lock', targetId, aimHorizontal: manualAimX, aimVertical: manualAimY }));
      lockValidationElapsed = 0;
    }
    return;
  }
  if (!targetId && !serverAimTargetId && manualAimX === 0 && manualAimY === 0 && Math.hypot(visualAim.x, visualAim.y) < 0.0001) return;
  lockValidationElapsed += delta;
  if (lockValidationElapsed < 0.1 || !localPlayerId || !connectionReady()) return;
  lockValidationElapsed = 0;
  socket.send(JSON.stringify({ type: 'lock', targetId, aimHorizontal: manualAimX, aimVertical: manualAimY }));
}

// Like aircraft search, this only wakes server lock validation; it never grants a hit.
function sharpshooterAimCandidate():string|null {
  if(!(journeyAttempt && journeySharpshooterMission(journeyAttempt.missionId))||journeyAttempt.status!=='RACING')return null;
  let selected:string|null=null,best=Infinity;
  for(const target of journeyAttempt.sharpshooter?.targets??[]){
    const view=sharpshooterViews.get(target.stage);if(!view||view.root.userData.pendingHit)continue;
    combatOffset.copy(view.root.position).sub(airplane.position).applyQuaternion(combatInverseQuaternion);
    const distance=combatOffset.length(),angle=Math.atan2(Math.hypot(combatOffset.x,combatOffset.y),-combatOffset.z);
    if(combatOffset.z>=0||distance>COMBAT_RANGE||angle>AIM_ENVELOPE)continue;
    const id=`bullseye:${journeyAttempt.attemptId}:${target.stage}`;
    const score=aimTargetScore(angle,distance)-(id===lockedTargetId?AIM_SWITCH_MARGIN:0);
    if(score<best){selected=id;best=score;}
  }
  return selected;
}

function updateCombatTarget(delta = 0): void {
  if (soloExploreMode || crashed || localLifeState !== 'alive') {
    clearCombatTarget();
    stepAim(visualAim, neutralAim, delta, AIM_ENVELOPE);
    return;
  }
  const minimumForwardDot = Math.cos(AIM_ENVELOPE);
  // This is the same physics-root forward vector and origin used by the
  // server lock predicate. Muzzle sockets are only for projectile visuals.
  combatForward.set(0, 0, -1).applyQuaternion(airplane.quaternion).normalize();
  combatInverseQuaternion.copy(airplane.quaternion).invert();

  let candidate: RemotePlayer | null = null;
  let candidateDistance = Number.POSITIVE_INFINITY;
  let candidateAngle = Number.POSITIVE_INFINITY;
  let candidateScore = Number.POSITIVE_INFINITY;
  let serverCandidate: RemotePlayer | null = null;
  let outOfRangeCandidate: RemotePlayer | null = null;
  let outOfRangeDistance = Number.POSITIVE_INFINITY;
  let outOfRangeScore = Number.POSITIVE_INFINITY;
  for (const remote of remotePlayers.values()) {
    if (journeyAttempt?.missionId===journeyDallas07.id && journeyAttempt.status==='RACING') continue;
    if (remote.cityId !== cityId || remote.entityType !== 'player' || remote.timeSinceUpdate > 0.5 || remote.lifeState !== 'alive' || !remote.plane.visible || !entityCapabilities(remote.entityType).targetable) continue;
    if (assignedFormationLeader(remote.playerId)) continue;
    if (!remote.isBot && cityHumanRoster.get(remote.playerId)?.status === 'spawnSafe') continue;
    combatOffset.copy(remote.plane.position).sub(airplane.position);
    const distance = combatOffset.length();
    if (distance < 0.000001) continue;
    if (distance > COMBAT_RANGE) {
      if (distance > COMBAT_RANGE * 2) continue;
      outOfRangeLocalOffset.copy(combatOffset).applyQuaternion(combatInverseQuaternion);
      if (!insideDynamicLock(outOfRangeLocalOffset.x, outOfRangeLocalOffset.y, outOfRangeLocalOffset.z, visualAim)) continue;
      const aimCosine = THREE.MathUtils.clamp((outOfRangeLocalOffset.x * visualAim.x + outOfRangeLocalOffset.y * visualAim.y - outOfRangeLocalOffset.z) /
        (distance * Math.hypot(visualAim.x, visualAim.y, 1)), -1, 1);
      const score = aimTargetScore(Math.acos(aimCosine), distance) - (remote.playerId === rangeFeedbackTargetId ? AIM_SWITCH_MARGIN : 0);
      if (score < outOfRangeScore) { outOfRangeCandidate = remote; outOfRangeDistance = distance; outOfRangeScore = score; }
      continue;
    }
    combatOffset.multiplyScalar(1 / distance);
    const forwardDot = THREE.MathUtils.clamp(combatForward.dot(combatOffset), -1, 1);
    if (forwardDot < minimumForwardDot) continue;
    const angle = Math.acos(forwardDot);
    const score = aimTargetScore(angle, distance) - (remote.playerId === lockedTargetId ? AIM_SWITCH_MARGIN : 0);
    if (remote.playerId === serverAimTargetId) serverCandidate = remote;
    if (score < candidateScore) {
      candidate = remote;
      candidateDistance = distance;
      candidateAngle = angle;
      candidateScore = score;
    }
  }

  // Server selection wins (including protection and hysteresis). Local search
  // only wakes the existing 10 Hz lock request path; it grants no authority.
  const freshAim = performance.now() - serverAimReceivedAt <= 500;
  if (serverCandidate && freshAim) {
    candidate = serverCandidate;
    combatOffset.copy(candidate.plane.position).sub(airplane.position);
    candidateDistance = combatOffset.length();
    candidateAngle = Math.acos(THREE.MathUtils.clamp(combatForward.dot(combatOffset) / candidateDistance, -1, 1));
  }
  const transportAimTarget = journeyAttempt?.status==='RACING' && transportLockParts(journeyAttempt.missionId).length && transportView?.hasState
    ? `transport:${journeyAttempt.attemptId}` : null;
  const componentTarget = transportAimTarget && freshAim &&
    transportLockParts(journeyAttempt?.missionId).some(side=>serverAimTargetId===`${transportAimTarget}:${side}`) ? serverAimTargetId : null;
  if (componentTarget) candidate=null; // A fresh authoritative transport selection wins over local escort search.
  const monsterTarget = journeyAttempt && isMonsterJourneyMission(journeyAttempt.missionId) && journeyAttempt.status==='RACING' &&
    Number(journeyAttempt.monsterHealth??journeyAttempt.targetHealth)>0 && monsterView ? `monster:${journeyAttempt.attemptId}` : null;
  const monsterSelected = !!monsterTarget && freshAim && serverAimTargetId===monsterTarget;
  if(monsterSelected)candidate=null;
  const bullseyeTarget=(journeyAttempt && journeySharpshooterMission(journeyAttempt.missionId))&&journeyAttempt.status==='RACING'&&freshAim&&
    journeyAttempt.sharpshooter?.targets?.some(t=>serverAimTargetId===`bullseye:${journeyAttempt!.attemptId}:${t.stage}`)?serverAimTargetId:sharpshooterAimCandidate();
  const targetId = bullseyeTarget ?? candidate?.playerId ?? componentTarget ?? transportAimTarget ?? monsterTarget;
  if (targetId !== lockedTargetId) lockedTargetId = targetId;
  validateServerLock(targetId, delta);
  const assisted = Boolean(serverCandidate && freshAim);
  visualAimBlend = combatAimBlend(previousAimReceivedAt, serverAimReceivedAt, performance.now(),
    freshAim && serverAimTargetId !== null && serverAimTargetId === serverLockedTargetId);
  visualAimFromId = freshAim ? previousAimId : 0;
  visualAimToId = freshAim ? serverAimId : 0;
  if (freshAim) interpolateAim(previousServerAim, serverAim, visualAimBlend, visualAim);
  else visualAim.x = visualAim.y = 0;

  if(bullseyeTarget){
    selectedCombatTarget=null;
    const stage=Number(bullseyeTarget.split(':').at(-1)),view=sharpshooterViews.get(stage);
    if(!view || view.root.userData.pendingHit){clearCombatTarget();return;}
    combatOffset.copy(view.root.position).sub(airplane.position).applyQuaternion(combatInverseQuaternion);
    const nearReticle=insideDynamicLock(combatOffset.x,combatOffset.y,combatOffset.z,visualAim);
    const assistedBullseye=freshAim && serverAimTargetId===bullseyeTarget;
    const locked=assistedBullseye && serverLockedTargetId===bullseyeTarget && nearReticle;
    combatLockState=locked?'LOCKED':'SEARCHING';
    acquisitionCircleElement.classList.toggle('target-near',assistedBullseye);
    acquisitionCircleElement.classList.toggle('locked',locked);
    showTargetRangeFeedback(nearReticle?{playerId:bullseyeTarget,displayName:`TARGET ${stage+1}`,isBot:true}:null,
      combatOffset.length(),true,locked);return;
  }

  if(monsterSelected && !candidate){
    selectedCombatTarget=null;
    const locked=serverLockedTargetId===monsterTarget;
    combatLockState=locked?'LOCKED':'SEARCHING';
    acquisitionCircleElement.classList.add('target-near');acquisitionCircleElement.classList.toggle('locked',locked);
    showMonsterRangeFeedback(locked);return;
  }

  if (componentTarget && !candidate && transportView) {
    selectedCombatTarget = null;
    const side = componentTarget.endsWith(':body') ? 'body' : transportView.updateFortressTarget(airplane.position,airplane.rotation.y,airplane.quaternion,componentTarget);
    if (side==='body') transportView.fortressComponentPosition(side,transportView.fortressTargetPosition);
    combatOffset.copy(transportView.fortressTargetPosition).sub(airplane.position).applyQuaternion(combatInverseQuaternion);
    // The server validates component visibility and aim. Firing requests the
    // same assisted-shot path used by opponent planes; hits remain authoritative.
    const locked = serverLockedTargetId === componentTarget;
    combatLockState = locked ? 'LOCKED' : 'SEARCHING';
    acquisitionCircleElement.classList.add('target-near');
    acquisitionCircleElement.classList.toggle('locked',locked);
    showTargetRangeFeedback({playerId:componentTarget,displayName:side==='body'?'GIANT PLANE':side==='core'?'ENGINE':`${side.toUpperCase()} WING`,isBot:true},combatOffset.length(),true,locked);
    return;
  }

  if (!candidate || !assisted) {
    selectedCombatTarget = null;
    combatLockState = 'SEARCHING';
    acquisitionCircleElement.classList.remove('target-near', 'locked');
    if (candidate || !showSharpshooterRangeFeedback() && !showMonsterRangeFeedback() && !showTransportRangeFeedback()) showTargetRangeFeedback(candidate ? null : outOfRangeCandidate, outOfRangeDistance, false, false);
    if (combatQaElement) combatQaElement.textContent = `COMBAT QA\ntarget: none\nlock: ${serverLockedTargetId ?? 'none'}\n${combatQaDetail}`;
    return;
  }

  contextualHints.trigger('combat');

  combatOffset.copy(candidate.plane.position).sub(airplane.position).applyQuaternion(combatInverseQuaternion);
  const nearReticle = insideDynamicLock(combatOffset.x, combatOffset.y, combatOffset.z, visualAim);
  const locked = assisted && serverLockedTargetId === targetId && nearReticle;
  if (selectedCombatTarget) {
    selectedCombatTarget.remote = candidate;
    selectedCombatTarget.distance = candidateDistance;
    selectedCombatTarget.locked = locked;
  } else selectedCombatTarget = { remote: candidate, distance: candidateDistance, locked };
  combatLockState = locked ? 'LOCKED' : 'SEARCHING';
  acquisitionCircleElement.classList.toggle('target-near', assisted);
  acquisitionCircleElement.classList.toggle('locked', locked);
  showTargetRangeFeedback(nearReticle ? candidate : null, candidateDistance, true, locked);
  if (combatQaElement) {
    lockTargetProjected.copy(candidate.plane.position).project(camera);
    const targetScreenX = (lockTargetProjected.x * 0.5 + 0.5) * window.innerWidth;
    const targetScreenY = (-lockTargetProjected.y * 0.5 + 0.5) * window.innerHeight;
    const screenInside = Math.hypot(targetScreenX - lockCircleCenterX, targetScreenY - lockCircleCenterY) <= lockCircleRadius;
    combatQaElement.textContent = [
      'COMBAT QA',
      `target: ${candidate.playerId.slice(0, 8)}`,
      `circle: ${screenInside ? 'inside' : 'edge/outside'} · boresight: ${THREE.MathUtils.radToDeg(candidateAngle).toFixed(2)}° / envelope ${THREE.MathUtils.radToDeg(AIM_ENVELOPE).toFixed(2)}°`,
      `aim offset: ${THREE.MathUtils.radToDeg(Math.atan(Math.hypot(visualAim.x, visualAim.y))).toFixed(2)}° · lock radius ${THREE.MathUtils.radToDeg(LOCK_ANGLE).toFixed(2)}°`,
      `server lock: ${serverLockedTargetId === candidate.playerId ? 'LOCKED' : 'SEARCHING'}`,
      combatQaDetail,
    ].join('\n');
  }
}

function updatePlaneEngineVisuals(plane: THREE.Group, power: number, boostStrength: number, delta: number): void {
  const type = plane.userData.aircraftType as AircraftType;
  const visuals = plane.userData.visuals as AircraftVisuals | undefined;
  if (!visuals) return;
  const assetPropellers = plane.userData.assetPropellers as THREE.Object3D[] | undefined;
  const propellers = assetPropellers?.length ? assetPropellers : visuals.propeller ? [visuals.propeller] : [];
  for (const propeller of propellers) propeller.rotation.z += delta * (7 + power * 34);
  const propellerBlurs = plane.userData.assetPropellerBlurs as THREE.Object3D[] | undefined;
  if (propellerBlurs) for (const blur of propellerBlurs) {
    blur.visible = power > 0.32;
    blur.scale.setScalar(Math.min(1, power * 1.25));
  }
  const isFighter = type === 'fighter';
  const requestedBoost = THREE.MathUtils.clamp(boostStrength, 0, 1);
  // Remote transforms carry only Boost's boolean. Give the same short visual
  // envelope to local and remote Redspears without extra network traffic.
  if (isFighter) visuals.fighterBoostEnvelope += (requestedBoost - visuals.fighterBoostEnvelope) * (1 - Math.exp(-(requestedBoost > visuals.fighterBoostEnvelope ? 15 : 10) * delta));
  const boost = isFighter ? visuals.fighterBoostEnvelope : requestedBoost;
  if (visuals.exhaustMaterial) {
    if (isFighter) {
      visuals.exhaustMaterial.color.lerpColors(fighterExhaustColor, visuals.boostMaterial.color, boost);
      visuals.exhaustMaterial.opacity = THREE.MathUtils.lerp(0.012 + power * 0.12, 0.34, boost);
    } else visuals.exhaustMaterial.opacity = 0.012 + power * 0.085;
    for (const exhaust of visuals.exhausts) {
      exhaust.scale.y = (exhaust.userData.baseLength as number) * (0.72 + power * (isFighter ? 0.35 : 0.42));
    }
  }
  visuals.boostMaterial.opacity = boost * (type === 'trainer' ? 0.16 : 0.42);
  for (const trail of visuals.boostTrails) {
    trail.visible = boost > 0.015;
    trail.scale.y = (trail.userData.baseLength as number) * (0.62 + boost * 0.92);
  }
}

function applyPlaneGroundContact(
  plane: THREE.Group,
  rootClearance: number,
  orientation = plane.quaternion,
  airborneDelta?: number,
): void {
  const airframeRoot = plane.userData.airframeRoot as THREE.Group | undefined;
  if (!airframeRoot) return;
  const type = plane.userData.aircraftType as AircraftType;
  const visualScale = airframeRoot.scale.x;
  const requiredOffset = groundContactVisualOffset(aircraftGroundContacts[type], orientation, rootClearance / visualScale) * visualScale;
  airframeRoot.position.y = airborneDelta === undefined ? requiredOffset
    : smoothAirborneGroundContactOffset(airframeRoot.position.y, requiredOffset, airborneDelta);
}

function updatePlaneVisuals(plane: THREE.Group, power: number, boostStrength: number, delta: number): void {
  if (!plane.userData.visuals) return;
  const rootClearance = plane.position.y - aircraftVisualGroundY(plane.position);
  applyPlaneGroundContact(plane, rootClearance, plane.quaternion, plane === airplane && !onGround ? delta : undefined);
  const assetGear = plane.userData.assetGear as THREE.Object3D | undefined;
  if (assetGear) assetGear.visible = (plane === airplane && onGround) || rootClearance < 5;
  updatePlaneEngineVisuals(plane, power, boostStrength, delta);
}

function updateAircraftVisuals(delta: number): void {
  const localPower = crashed ? 0 : Math.min(1.45, Math.max(throttle, currentSpeed / currentAircraft.maxSpeed * 0.72) + boostVisualStrength * 0.42);
  updatePlaneVisuals(airplane, localPower, boostVisualStrength, delta);
  const takeoffFlaps = onGround ? (takeoffRollMeters > 0 ? 12 : 0) : 12 * (1 - takeoffThrustBlend);
  const flapDegrees = landingAssistActive ? 25 : takeoffFlaps;
  const steering = desktopTurnIntent(heldActions.has('yawLeft'), heldActions.has('yawRight')) || -smoothedTouchSteering.x;
  updateAircraftControlSurfaces(airplane, delta, airplane.visible && !crashed, flapDegrees,
    airplane.quaternion, airplane.position, steering);
  if (missionCombatIntroAircraft) for (const aircraft of missionCombatIntroAircraft.children) {
    updatePlaneEngineVisuals(aircraft as THREE.Group, .7, 0, delta);
    updateAircraftControlSurfaces(aircraft, delta, missionCombatIntroAircraft.visible && aircraft.visible);
  }
  for (const remote of remotePlayers.values()) {
    updatePlaneVisuals(remote.plane, remote.boostActive ? 0.92 : 0.55, remote.boostActive ? 1 : 0, delta);
    const detailVisible = remote.plane.visible &&
      remote.plane.position.distanceToSquared(camera.position) < 1_000 ** 2;
    updateAircraftControlSurfaces(remote.plane, delta, detailVisible, remote.takeoffFlaps ? 12 : 0);
  }
}

function awardNearMiss(): void {
  stuntCombo?.notifyNearMiss(aircraftType);
  nearMissMessageElement.textContent = 'NEAR MISS';
  nearMissMessageElement.classList.remove('hidden');
  window.clearTimeout(nearMissMessageTimer);
  nearMissMessageTimer = window.setTimeout(() => nearMissMessageElement.classList.add('hidden'), 1000);
  playNearMissSound();
}

function updatePlayerInteractions(): void {
  if (guidedTutorialActive || localLifeState !== 'alive') return;
  const localOnRunway = altitudeAboveTerrain() <= 6 && getAirportAtPosition(airplane.position) !== null;
  const maximumFrameTravel = Math.max(12, currentSpeed * 0.06 + 8);
  if (!interactionSweepReady || previousInteractionPosition.distanceToSquared(airplane.position) > maximumFrameTravel * maximumFrameTravel) {
    previousInteractionPosition.copy(airplane.position);
    interactionSweepReady = true;
  }
  interactionSweepStart.copy(previousInteractionPosition);
  previousInteractionPosition.copy(airplane.position);
  for (const remote of remotePlayers.values()) {
    const remoteOnRunway = remote.plane.position.y - groundPlaneY(remote.plane.position.x, remote.plane.position.z) <= 6 && getAirportAtPosition(remote.plane.position) !== null;
    if (localOnRunway || remoteOnRunway || remote.lifeState !== 'alive' || assignedFormationLeader(remote.playerId) || (remote.isBot && missionFocus?.showAmbientAIAircraft === false && unrelatedFocusedBot(remote.playerId)) || !entityCapabilities(remote.entityType).collidable) {
      remote.nearMissActive = false;
      continue;
    }
    const distanceSquared = airplane.position.distanceToSquared(remote.plane.position);
    const sweptDistanceSquared = interactionSegmentDistanceSquared(remote.plane.position, interactionSweepStart, airplane.position);
    const distance = Math.sqrt(distanceSquared);
    const collisionType = competitiveFlight && !remote.isBot ? competitiveAircraftType : remote.aircraftType;
    if (Math.min(distanceSquared, sweptDistanceSquared) <= remoteAircraftCollisionRadius(collisionType, distance) ** 2) {
      // Ordered state + collision intent lets the server validate one shared
      // pair and authoritatively destroy each pilot exactly once.
      const now = performance.now();
      if (connectionReady() && now - lastCollisionIntentAt >= 250) {
        lastCollisionIntentAt = now;
        sendLocalState();
        socket.send(JSON.stringify({ type: 'collision', targetId: remote.playerId }));
      }
      return;
    }

    if (Math.min(distanceSquared, sweptDistanceSquared) <= remoteAircraftNearMissRadius(collisionType, distance) ** 2) {
      if (!remote.nearMissActive) {
        remote.nearMissActive = true;
        awardNearMiss();
      }
    } else {
      remote.nearMissActive = false;
    }
  }
}

function moveToward(value: number, target: number, amount: number): number {
  if (value < target) return Math.min(target, value + amount);
  return Math.max(target, value - amount);
}

function getAirportAtPosition(position: THREE.Vector3): AirportDefinition | null {
  for (const airport of airports) {
    const offsetX = position.x - airport.x;
    const offsetZ = position.z - airport.z;
    const cosine = Math.cos(airport.heading);
    const sine = Math.sin(airport.heading);
    const lateral = offsetX * cosine - offsetZ * sine;
    const longitudinal = offsetX * sine + offsetZ * cosine;
    const onPrimaryRunway = Math.abs(lateral) <= airport.runwayWidth / 2;
    if (onPrimaryRunway && Math.abs(longitudinal) <= airport.runwayLength / 2) {
      return airport;
    }
  }
  return null;
}

function runwayHeadingError(airport: AirportDefinition): number {
  const direct = Math.abs(THREE.MathUtils.euclideanModulo(heading - airport.heading + Math.PI, Math.PI * 2) - Math.PI);
  const reciprocal = Math.abs(THREE.MathUtils.euclideanModulo(heading - airport.heading, Math.PI * 2) - Math.PI);
  return Math.min(direct, reciprocal);
}

function getLandingAssistAirport(position: THREE.Vector3, requireAlignment = true): AirportDefinition | null {
  for (const airport of airports) {
    const offsetX = position.x - airport.x;
    const offsetZ = position.z - airport.z;
    const cosine = Math.cos(airport.heading);
    const sine = Math.sin(airport.heading);
    const lateral = offsetX * cosine - offsetZ * sine;
    const longitudinal = offsetX * sine + offsetZ * cosine;
    if (
      Math.abs(lateral) <= airport.runwayWidth * 2 + 44 &&
      Math.abs(longitudinal) <= airport.runwayLength / 2 + 420 &&
      (!requireAlignment || runwayHeadingError(airport) <= 0.72)
    ) return airport;
  }
  return null;
}

// One touchdown assessment for the HUD and the actual contact decision.
// Preserve the existing assist multipliers and wrapped-bank interpretation.
function evaluateLanding(airport: AirportDefinition | null, result: typeof landingStatus): void {
  result.bankAngle = Math.abs(THREE.MathUtils.euclideanModulo(roll + Math.PI, Math.PI * 2) - Math.PI);
  result.headingError = airport ? runwayHeadingError(airport) : Math.PI;
  result.speedSafe = currentSpeed <= currentAircraft.safeLandingSpeed * (landingAssistActive ? 1.18 : 1);
  result.descentSafe = verticalSpeed >= -currentAircraft.safeDescentRate * (landingAssistActive ? 1.35 : 1);
  result.pitchSafe = Math.abs(pitch) <= currentAircraft.landingTilt + (landingAssistActive ? 0.10 : 0);
  result.bankSafe = result.bankAngle <= currentAircraft.landingTilt + (landingAssistActive ? 0.12 : 0);
  result.alignmentSafe = result.headingError <= (landingAssistActive ? 0.62 : 0.52);
  result.reason = !airport ? 'OFF RUNWAY' : !result.speedSafe ? 'TOO FAST' : !result.descentSafe ? 'CAME DOWN TOO HARD' :
    !result.bankSafe ? 'WINGS NOT LEVEL' : !result.pitchSafe ? 'NOSE NOT LEVEL' : !result.alignmentSafe ? 'NOT LINED UP' : '';
  result.rough = !result.reason && (currentSpeed > currentAircraft.safeLandingSpeed * 0.98 ||
    verticalSpeed < -currentAircraft.safeDescentRate * 0.85 || result.bankAngle > currentAircraft.landingTilt * 0.72 ||
    result.headingError > 0.38);
}

function pointInWorldPolygon(x: number, z: number, polygon: ReadonlyArray<readonly [number, number]>): boolean {
  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index, index += 1) {
    const [x1, z1] = polygon[index];
    const [x2, z2] = polygon[previous];
    if ((z1 > z) !== (z2 > z) && x < (x2 - x1) * (z - z1) / (z2 - z1) + x1) inside = !inside;
  }
  return inside;
}

function hitsWorldObstacle(): boolean {
  if(portalInTransit)return false;
  const planeBottom = airplane.position.y - 0.8;
  const cellKey = collisionCellKey(
    Math.floor(airplane.position.x / COLLISION_CELL_SIZE),
    Math.floor(airplane.position.z / COLLISION_CELL_SIZE),
  );
  // Dallas buildings are intentionally pass-through for aircraft. Projectile
  // occlusion is independent; terrain/runway contact is evaluated in updateFlight.
  if (cityId !== 'dallas') {
    for (const obstacle of obstacleGrid.get(cellKey) ?? noNearbyObstacles) {
      if (
        planeBottom <= (obstacle.baseY ?? 0) + obstacle.height &&
        Math.abs(airplane.position.x - obstacle.x) <= obstacle.halfX + COLLISION_PADDING &&
        Math.abs(airplane.position.z - obstacle.z) <= obstacle.halfZ + COLLISION_PADDING &&
        (!obstacle.polygon || pointInWorldPolygon(airplane.position.x, airplane.position.z, obstacle.polygon))
      ) {
        return true;
      }
    }

  }

  for (const mountain of mountainGrid.get(cellKey) ?? noNearbyMountains) {
    const mountainBase = mountain.baseY ?? 0;
    if (planeBottom > mountainBase + mountain.height) continue;
    const heightRatio = THREE.MathUtils.clamp((planeBottom - mountainBase) / mountain.height, 0, 1);
    const collisionRadius = mountain.radius * (1 - heightRatio) + COLLISION_PADDING;
    const offsetX = airplane.position.x - mountain.x;
    const offsetZ = airplane.position.z - mountain.z;
    if (offsetX * offsetX + offsetZ * offsetZ <= collisionRadius * collisionRadius) return true;
  }

  for (const water of waterBounds) {
    if (
      planeBottom <= water.surfaceY + 0.25 &&
      airplane.position.x >= water.minX &&
      airplane.position.x <= water.maxX &&
      airplane.position.z >= water.minZ &&
      airplane.position.z <= water.maxZ &&
      (!water.polygon || pointInWorldPolygon(airplane.position.x, airplane.position.z, water.polygon))
    ) {
      return true;
    }
  }
  return false;
}

function updateFlight(delta: number): void {
  if(!portalInTransit)updateLocalWeather(performance.now());
  const throttleUp = heldActions.has('throttleUp');
  const throttleDown = heldActions.has('throttleDown');
  const mobileThrottleTarget = !throttleUp && !throttleDown ? mobileInput.getThrottleTarget() : undefined;
  if (mobileThrottleTarget !== undefined) {
    const response = mobileThrottleTarget > throttle
      ? currentAircraft.throttleResponse
      : currentAircraft.throttleResponse * 2.1;
    throttle = moveToward(throttle, mobileThrottleTarget, delta * response);
  } else if (!onGround) {
    if (throttleUp) throttle += delta * currentAircraft.throttleResponse;
    else if (throttleDown) throttle -= delta * currentAircraft.throttleResponse * 2.1;
  } else if (throttleDown || (throttleUp && currentSpeed < 0)) {
    // Braking and reverse use signed ground speed; throttle remains a
    // forward-only air/engine value so aircraft can never reverse in flight.
    throttle = 0;
  } else if (throttleUp) {
    throttle += delta * currentAircraft.throttleResponse;
  }
  // W/S position the same persistent lever as touch input; releasing holds it.
  throttle = THREE.MathUtils.clamp(throttle, 0, 1);

  const landingAssistAirport = onGround ? null : getLandingAssistAirport(airplane.position);
  const approachHeight = airplane.position.y - groundPlaneY(airplane.position.x, airplane.position.z);
  const landingPowerTarget = landingApproachSpeedTarget(throttle, currentAircraft);
  const approachEmergency = cityEvent?.lifecycle === 'active' && cityEvent.eventType === 'cityEmergency';
  landingAssistActive = !portalInTransit && landingAssistAirport !== null &&
    approachHeight <= 160 &&
    velocity.y <= 2 &&
    (combatLockState !== 'LOCKED' || landingPowerTarget !== undefined) &&
    !approachEmergency;
  const landingSpeedTarget = landingAssistActive ? landingPowerTarget : undefined;

  // S first closes the throttle, then deploys a smooth aerodynamic brake.
  // It never supplies reverse thrust while airborne.
  const speedBrakeRequested = !onGround && (landingSpeedTarget !== undefined
    ? currentSpeed > landingSpeedTarget
    : (throttleDown || mobileIdleBrakeRequested(mobileThrottleTarget, heldActions.has('boost'))) && throttle <= 0.08);
  const speedBrakeResponse = currentAircraft.airbrakeResponse ?? 4;
  speedBrakeStrength = THREE.MathUtils.lerp(
    speedBrakeStrength,
    speedBrakeRequested ? 1 : 0,
    1 - Math.exp(-speedBrakeResponse * (speedBrakeRequested ? 1 : 1.45) * delta),
  );

  // Boost is a held airborne reserve: it cannot recharge during a burst and
  // stays entirely inside the existing client flight state/transform stream.
  const boostRequested = !onGround && !crashed && heldActions.has('boost') && !throttleDown && !landingAssistActive;
  boostActive = boostRequested && boostMeter > 0.05;
  // Keep the existing spool for visual feedback. Airborne forces ease it below.
  // Keep explicit braking, landing assist and ground safety immediate.
  boostVisualStrength = !boostActive && (throttleDown || landingAssistActive || onGround)
    ? 0 : stepBoostBlend(boostVisualStrength, boostActive, delta);
  if (boostActive) {
    boostMeter = Math.max(0, boostMeter - delta * (currentAircraft.boostDrain ?? 20));
  } else if (!boostRequested) {
    boostMeter = Math.min(100, boostMeter + delta * (currentAircraft.boostRegen ?? 12));
  }

  const touchSteeringTarget = mobileInput.getSteeringInput();
  smoothedTouchSteering = smoothMobileSteering(smoothedTouchSteering, touchSteeringTarget, delta);
  const touchSteering = smoothedTouchSteering;
  const keyboardTurnInput = desktopTurnIntent(heldActions.has('yawLeft'), heldActions.has('yawRight'));
  const touchTurnInput = -touchSteering.x;
  const turnInput = keyboardTurnInput || touchTurnInput;
  const yawInput = keyboardTurnInput ? Math.sign(keyboardTurnInput) : touchTurnInput * 0.62;
  // Turn is an abstract control command, not an instant heading change.  Its
  // response is derived from the existing yaw/inertia envelope, so Cargo
  // settles deliberately while the Fighter remains crisp without keeping a
  // hidden turn command alive after release.
  const yawResponse = 1.55 + currentAircraft.yawRate / currentAircraft.inertia * 1.8;
  yawControlStrength = THREE.MathUtils.lerp(
    yawControlStrength,
    yawInput,
    1 - Math.exp(-yawResponse * delta),
  );
  const keyboardPitchInput = Number(heldActions.has('pitchUp')) - Number(heldActions.has('pitchDown'));
  const rawPitchInput = keyboardPitchInput || -touchSteering.y;
  const pitchInput = normalizedPitchCommand(rawPitchInput,mobileInput.getPitchInverted());
  // The abstract pitch action is filtered before it reaches attitude/lift.
  // Exponential damping is stable across frame rates and gives release a
  // deliberate neutral glide rather than an immediate level command.
  const pitchInputResponse = pitchInput === 0
    ? (currentAircraft.pitchInputRelease ?? 2)
    : (currentAircraft.pitchInputRise ?? 6);
  pitchControlStrength = THREE.MathUtils.lerp(
    pitchControlStrength,
    pitchInput,
    1 - Math.exp(-pitchInputResponse * delta),
  );

  if (!onGround && activeWeatherZone && activeWeatherZone.gameplayProfile !== 'none' && activeWeatherZone.gameplayProfile !== 'visibility-only') {
    const strength = activeWeatherZone.intensity;
    const phase = performance.now() * 0.001;
    const drift = activeWeatherZone.type === 'storm' ? 3.2 : activeWeatherZone.type === 'turbulence' ? 1.7 : 1.15;
    velocity.x += Math.sin(phase * 0.83) * strength * drift * delta;
    velocity.z += Math.cos(phase * 0.67) * strength * drift * delta;
  }

  if (onGround) {
    bankControlStrength = 0;
    const reverseSpeed = Math.min(10, currentAircraft.groundMaxSpeed * 0.17);
    const brakeRate = currentAircraft.groundDrag * 2.6;
    const runwayPower = runwayPowerScale(throttle);
    let groundTargetSpeed = throttle * currentAircraft.groundMaxSpeed * runwayPower;
    let groundSpeedChange = groundTargetSpeed > currentSpeed
      ? currentAircraft.groundAcceleration * runwayPower
      : currentAircraft.groundDrag;
    if (throttleDown) {
      // S is a strong brake while moving forward, then engages a deliberately
      // slow reverse taxi only after the aircraft has fully stopped.
      groundTargetSpeed = currentSpeed > 0 ? 0 : -reverseSpeed;
      groundSpeedChange = currentSpeed > 0 ? brakeRate : currentAircraft.groundAcceleration * 0.7;
    } else if (throttleUp && currentSpeed < 0) {
      // Holding W out of reverse brakes to a halt first, then builds forward power.
      groundTargetSpeed = 0;
      groundSpeedChange = brakeRate;
    }
    currentSpeed = moveToward(currentSpeed, groundTargetSpeed, delta * groundSpeedChange);
    if (currentSpeed >= currentAircraft.takeoffSpeed * 0.45 && throttle >= 0.6) {
      cameraShakeTime = Math.max(cameraShakeTime, aircraftType === 'cargo' ? 0.045 : aircraftType === 'fighter' ? 0.032 : 0.025);
    }
    if (Math.abs(currentSpeed) < 0.04 && groundTargetSpeed === 0) currentSpeed = 0;
    if (currentSpeed <= 2 || throttleDown) takeoffRollMeters = 0;
    else if (currentSpeed >= currentAircraft.takeoffSpeed * 0.35 && throttle >= 0.5) {
      takeoffRollMeters += currentSpeed * delta;
    }
    const groundSteering = (0.12 + Math.min(1, currentSpeed / 20) * 0.72) * currentAircraft.groundSteering;
    heading += yawControlStrength * delta * groundSteering;
    roll = THREE.MathUtils.lerp(roll, 0, Math.min(1, delta * currentAircraft.rollRate));
    pitch = THREE.MathUtils.clamp(
      pitch + pitchControlStrength * delta * currentAircraft.pitchRate * 0.72,
      -0.08,
      0.2,
    );
    if (Math.abs(pitchControlStrength) < 0.01) {
      pitch = THREE.MathUtils.lerp(pitch, 0, Math.min(1, delta * currentAircraft.stability * 5));
    }

    airplane.rotation.set(pitch, heading, roll, 'YXZ');
    forward.set(-Math.sin(heading), 0, -Math.cos(heading));
    airplane.position.addScaledVector(forward, currentSpeed * delta);
    airplane.position.y = groundPlaneY(airplane.position.x, airplane.position.z);
    velocity.copy(forward).multiplyScalar(currentSpeed);

    if (!getAirportAtPosition(airplane.position)) {
      beginCrashPresentation('runway');
      endRun('CRASHED');
      return;
    }

    if (landedFeedbackTime > 0) {
      landedFeedbackTime = Math.max(0, landedFeedbackTime - delta);
      if (landedFeedbackTime === 0) {
        setFlightState(currentSpeed >= currentAircraft.takeoffSpeed * 0.6 ? 'TAKEOFF' : 'TAXI');
      }
    } else {
      setFlightState(currentSpeed >= currentAircraft.takeoffSpeed * 0.6 ? 'TAKEOFF' : 'TAXI');
    }

    if (currentSpeed >= runwayRotationSpeed(currentAircraft) && takeoffRollMeters >= currentAircraft.minimumTakeoffRoll && pitch >= 0.07 &&
      hasRunwayLiftoffLift(currentSpeed, pitch, throttle, currentAircraft)) {
      if (resetRegionsOnNextTakeoff) {
        visitedRegionsThisFlight.clear();
        resetRegionsOnNextTakeoff = false;
      }
      flightDistanceSinceTakeoff = 0;
      beginFlightRecap();
      handleContractTakeoff(getAirportAtPosition(airplane.position));
      onGround = false;
      audioManager.playRegisteredEvent('22A');
      takeoffThrustBlend = 0;
      contextualHints.trigger('worldMap');
      // Release the wheels without an artificial upward impulse. The next
      // airborne step uses the same attitude and momentum, then lift raises it.
      velocity.y = 0;
      verticalSpeed = 0;
      setFlightState('TAKEOFF');
    }

    return;
  }

  const speedRatio = THREE.MathUtils.clamp(currentSpeed / currentAircraft.maxSpeed, 0, 1);
  const steeringAuthority =
    (0.64 + speedRatio * 0.36) * currentAircraft.yawRate / currentAircraft.inertia;
  // The analog stick already eases its command. Apply the extra ramp to digital keys.
  const keyboardBankActive = keyboardTurnInput !== 0 || (touchTurnInput === 0 && bankControlStrength !== 0);
  if (keyboardBankActive) {
    const bankResponse = keyboardTurnInput === 0 ? currentAircraft.rollInputRelease ?? yawResponse : currentAircraft.rollInputResponse * 2;
    bankControlStrength = THREE.MathUtils.lerp(bankControlStrength, keyboardTurnInput, 1 - Math.exp(-bankResponse * delta));
    if (keyboardTurnInput === 0 && Math.abs(bankControlStrength) < 0.001) bankControlStrength = 0;
  } else {
    bankControlStrength = 0;
  }
  roll = stepCoordinatedBank(roll, keyboardBankActive ? bankControlStrength : turnInput, delta, currentAircraft);
  // The eased control command sets a bounded attitude target. Pitch only rotates the
  // aircraft; lift and gravity below remain the sole source of vertical movement.
  const pitchStageRoll = roll;
  const pitchStageHeading = heading;
  const targetPitch = airbornePitchTarget(pitchControlStrength, currentAircraft);
  const pitchResponse = Math.max(
    currentAircraft.pitchReturnRate * 0.34,
    currentAircraft.pitchRate * (0.35 + Math.abs(pitchControlStrength) * 0.75),
  );
  // A YXZ Euler X edit pitches about the unbanked axis. Apply the pitch
  // command about the actual body X axis instead, including inverted flight.
  // Project existing attitude onto that control axis for release stability.
  // Project world up into the body Y/Z plane. Multiplying by cos(bank)
  // underestimates pitch in turns and repeatedly commands more nose-up rotation.
  const localPitch = Math.atan2(Math.sin(pitch), Math.cos(pitch) * Math.cos(roll));
  let nextLocalPitch = moveToward(localPitch, targetPitch, delta * pitchResponse);
  if (landingAssistActive) {
    nextLocalPitch = THREE.MathUtils.lerp(nextLocalPitch, THREE.MathUtils.clamp(nextLocalPitch, -0.14, 0.18), 1 - Math.exp(-delta * 1.35));
    // Coordinated bank is already bounded before pitch is applied.
  }
  const pitchRollLeak = roll - pitchStageRoll;
  const pitchYawLeak = heading - pitchStageHeading;
  // A reversal passes through wings-level before the nose turns the other way.
  const bankYawLimit = THREE.MathUtils.clamp(roll / COORDINATED_BANK_STRONG_TARGET, -1, 1);
  const coordinatedYaw = keyboardBankActive
    ? THREE.MathUtils.clamp(yawControlStrength, Math.min(0, bankYawLimit), Math.max(0, bankYawLimit))
    : yawControlStrength;
  // A held key always commands full input, so limit its heading rate for finer corrections.
  const turnRateScale = keyboardBankActive ? 0.35 : 1;
  heading += coordinatedYaw * delta * steeringAuthority * turnRateScale;
  heading += Math.sin(roll) * speedRatio * currentAircraft.bankTurn * delta * turnRateScale;

  airplane.rotation.set(pitch, heading, roll, 'YXZ');
  if (import.meta.env.DEV) pitchBeforeQuaternion.copy(airplane.quaternion);
  airplane.rotateX(nextLocalPitch - localPitch);
  if (import.meta.env.DEV && pitchInput !== 0 && turnInput === 0 && yawInput === 0) {
    pitchDeltaQuaternion.copy(pitchBeforeQuaternion).invert().multiply(airplane.quaternion);
    if ((Math.abs(pitchRollLeak) > 0.000001 || Math.abs(pitchYawLeak) > 0.000001 ||
         Math.abs(pitchDeltaQuaternion.y) > 0.000001 || Math.abs(pitchDeltaQuaternion.z) > 0.000001) &&
        performance.now() - lastPitchAxisLeakAt > 1000) {
      lastPitchAxisLeakAt = performance.now();
      console.warn(`PITCH_AXIS_LEAK roll=${pitchRollLeak + 2 * pitchDeltaQuaternion.z} yaw=${pitchYawLeak + 2 * pitchDeltaQuaternion.y} state=${flightState}`);
    }
  }
  pitch = airplane.rotation.x;
  heading += Math.atan2(Math.sin(airplane.rotation.y - heading), Math.cos(airplane.rotation.y - heading));
  roll += Math.atan2(Math.sin(airplane.rotation.z - roll), Math.cos(airplane.rotation.z - roll));
  roll = THREE.MathUtils.clamp(roll, -COORDINATED_BANK_CAP, COORDINATED_BANK_CAP);
  airplane.rotation.set(pitch, heading, roll, 'YXZ');
  forward.set(0, 0, -1).applyQuaternion(airplane.quaternion).normalize();
  liftDirection.set(0, 1, 0).applyQuaternion(airplane.quaternion).normalize();

  turnFlightVelocity(velocity, heading - pitchStageHeading);
  const forwardSpeed = Math.max(0, velocity.dot(forward));
  const airspeed = velocity.length();
  const flightPathAngle = airspeed > 0.01 ? Math.asin(THREE.MathUtils.clamp(velocity.y / airspeed, -1, 1)) : 0;
  const angleOfAttack = THREE.MathUtils.clamp(pitch - flightPathAngle, -0.28, 0.32);
  const stallFactor = THREE.MathUtils.clamp(
    (forwardSpeed - currentAircraft.stallSpeed * 0.48) / (currentAircraft.stallSpeed * 0.52),
    0.18,
    1,
  );
  const liftFactor = airborneLiftFactor(forwardSpeed, angleOfAttack, throttle, stallFactor, currentAircraft);
  // Use one eased blend for all boost forces. Training and Mammoth retain the original spool.
  const boostForceBlend = currentAircraft.boostResponse === undefined ? boostVisualStrength : smoothstep01(boostVisualStrength);
  const boostThrust = currentAircraft.acceleration * ((currentAircraft.boostThrust ?? 1.35) - 1) * boostForceBlend;
  // Keep runway thrust at wheel release, then build airborne power gradually.
  // Heavy aircraft spool up more slowly; an already-airborne spawn stays at 1.
  const takeoffPowerSeconds = Math.max(8, 10 * Math.sqrt(currentAircraft.inertia));
  takeoffThrustBlend = Math.min(1, takeoffThrustBlend + delta / takeoffPowerSeconds);
  // Maintain a small approach-power reserve until the wheels touch. Ground
  // braking still uses the actual lever, so IDLE stops normally on landing.
  const approachThrottle = landingSpeedTarget !== undefined ? Math.max(.12, throttle) : throttle;
  const engineThrust = THREE.MathUtils.lerp(
    approachThrottle * currentAircraft.groundAcceleration * runwayPowerScale(approachThrottle),
    approachThrottle * currentAircraft.acceleration / currentAircraft.inertia,
    smoothstep01(takeoffThrustBlend),
  );
  const availableThrust = engineThrust + boostThrust / currentAircraft.inertia;
  const baseDrag = currentAircraft.drag * (airspeed / currentAircraft.maxSpeed) ** 2;
  const inducedDrag = Math.max(0, angleOfAttack) * currentAircraft.drag * 0.07;
  const airbrakeDrag = airborneAirbrakeDeceleration(forwardSpeed, speedBrakeStrength, currentAircraft);
  const approachDrag = landingAssistActive ? baseDrag * 0.75 : 0;
  const normalDrag = (baseDrag + inducedDrag + approachDrag) / currentAircraft.inertia + airbrakeDrag;
  const cruiseTarget = THREE.MathUtils.lerp(landingSpeedTarget ?? throttleSpeedTarget(throttle, currentAircraft),
    currentAircraft.maxSpeed * (currentAircraft.boostMaxSpeed ?? 1.35), boostForceBlend);
  const leverResponse = throttleDecelerationResponse(throttle, currentAircraft);
  const normalResponse = landingAssistActive ? leverResponse : Math.max(leverResponse, currentAircraft.normalResponse ?? 0);
  const thrust = controlledEngineThrust(forwardSpeed, cruiseTarget, availableThrust, normalDrag,
    THREE.MathUtils.lerp(normalResponse, currentAircraft.boostResponse ?? normalResponse, boostForceBlend));
  const normalSpeedLimit = currentAircraft.maxSpeed + speedBonus;
  const overspeed = Math.max(0, airspeed - normalSpeedLimit);
  // Boost winds down smoothly at release; earned speed remains momentum.
  // Above normal max, aerodynamic drag first cancels any remaining engine
  // surplus, then bleeds excess speed over the aircraft's coasting time.
  // Airbrake/approach drag remains additive and intentionally slows it faster.
  const coastDrag = overspeed > 0
    ? (Math.max(0, thrust - normalDrag) + overspeed / currentAircraft.overspeedDecaySeconds) * (1 - boostForceBlend)
    : 0;
  const speedRequestThrottle = mobileThrottleTarget ?? throttle;
  const requestedDeceleration = (landingSpeedTarget !== undefined
    ? Math.max(0, forwardSpeed - landingSpeedTarget) * leverResponse
    : throttleTargetDeceleration(forwardSpeed, speedRequestThrottle, currentAircraft, landingAssistActive)) * (1 - boostForceBlend);
  // The lever requests a continuous performance target. Above that target,
  // first cancel residual engine surplus and then shed the excess speed at an
  // aircraft-specific rate. Large lever reductions therefore bite at once,
  // while small corrections remain smooth and heavy aircraft retain inertia.
  const throttleTargetDrag = requestedDeceleration > 0
    ? Math.max(0, thrust - normalDrag) * (1 - boostForceBlend) + requestedDeceleration
    : 0;
  const drag = normalDrag + Math.max(coastDrag, throttleTargetDrag);

  velocity.addScaledVector(forward, thrust * delta);
  velocity.addScaledVector(liftDirection, 9.81 * liftFactor * delta);
  velocity.y -= 9.81 * delta;
  // Use the same low-power range for approach speed, braking and flare.
  const flareHeight = landingSpeedTarget !== undefined ? 160 : 14;
  if (landingAssistActive && approachHeight < flareHeight && velocity.y < 0) {
    const groundEffect = 1 - THREE.MathUtils.clamp(approachHeight / flareHeight, 0, 1);
    velocity.y += groundEffect * 2.8 * delta;
    const softenedDescent = -currentAircraft.safeDescentRate * (landingSpeedTarget !== undefined ? 0.75 : 0.9);
    if (velocity.y < softenedDescent) velocity.y = THREE.MathUtils.lerp(velocity.y, softenedDescent, Math.min(1, delta * 2.4));
    if (landingSpeedTarget !== undefined && currentSpeed <= currentAircraft.safeLandingSpeed * 1.18) {
      // A late runway intercept must still flare before contact. Bound descent
      // by the remaining clearance, converging to the same safe touchdown rate.
      const flareDeceleration = currentAircraft.safeDescentRate * 1.5;
      const descentLimit = Math.sqrt(softenedDescent ** 2 + 2 * flareDeceleration * Math.max(0, approachHeight));
      velocity.y = Math.max(velocity.y, -descentLimit);
    }
  }
  if (airspeed > 0.01) velocity.addScaledVector(velocity, -Math.min(0.85, drag * delta / airspeed));

  // Gentle aerodynamic alignment preserves momentum while allowing banked turns to curve the flight path.
  sideSlip.copy(forward).multiplyScalar(velocity.dot(forward)).sub(velocity);
  sideSlip.y *= 0.25;
  velocity.addScaledVector(sideSlip, Math.min(1, delta * currentAircraft.alignmentRate * (0.42 + speedRatio * 0.58)));
  // A normal acceleration still obeys the base cap. An aircraft already above
  // it after Boost release retains the Boost ceiling while drag winds it down.
  const maxAirSpeed = guidedTutorialActive ? Math.max(currentAircraft.takeoffSpeed * 2.5, 180) : boostActive || boostVisualStrength > 0 || overspeed > 0
    ? currentAircraft.maxSpeed * (currentAircraft.boostMaxSpeed ?? 1.15) + speedBonus
    : normalSpeedLimit;
  if (velocity.lengthSq() > maxAirSpeed * maxAirSpeed) velocity.setLength(maxAirSpeed);
  airplane.position.addScaledVector(velocity, delta);
  currentSpeed = velocity.length();
  verticalSpeed = velocity.y;
  if(!portalInTransit)updateAirborneProgress(delta);
  if(portalInTransit)return;

  if (hitsWorldObstacle()) {
    beginCrashPresentation('obstacle');
    endRun('CRASHED');
    return;
  }

  if (flightState === 'TAKEOFF' && airplane.position.y >= groundPlaneY(airplane.position.x, airplane.position.z) + 3) setFlightState('FLYING');

  const terrainY = groundPlaneY(airplane.position.x, airplane.position.z);
  if (airplane.position.y <= terrainY) {
    const landingAirport = getAirportAtPosition(airplane.position);
    evaluateLanding(landingAirport, landingStatus);
    if (!landingAirport || landingStatus.reason) {
      beginCrashPresentation('ground');
      endRun('CRASHED', `CRASH — ${landingStatus.reason}`);
      return;
    }

    const landingQuality: LandingQuality = {
      speed: currentSpeed,
      safeSpeed: currentAircraft.safeLandingSpeed,
      descentRate: verticalSpeed,
      safeDescentRate: currentAircraft.safeDescentRate,
      bankAngle: landingStatus.bankAngle,
      pitch,
      headingError: runwayHeadingError(landingAirport),
      aircraftType,
    };

    airplane.position.y = terrainY;
    verticalSpeed = 0;
    velocity.set(-Math.sin(heading) * currentSpeed, 0, -Math.cos(heading) * currentSpeed);
    pitch = 0;
    roll = 0;
    airplane.rotation.set(0, heading, 0, 'YXZ');
    onGround = true;
    takeoffThrustBlend = 1;
    cameraShakeTime = Math.max(cameraShakeTime, landingStatus.rough ? 0.2 : 0.065);
    takeoffRollMeters = 0;
    landedFeedbackTime = 1.5;
    setFlightState('LANDED');
    audioManager.playRegisteredEvent(landingStatus.rough ? '22C' : '22B');
    if(guidedTutorialActive&&(trainingSlides.currentStep()==='landing'||guidedTutorialStep==='landing')){
      sendLocalState();
      tutorialLandingIntentPending={airport:landingAirport,quality:landingQuality,attempts:0,lastSentAt:0};
      if(sendLandingIntent(landingAirport,landingQuality)){
        tutorialLandingIntentPending.attempts=1;tutorialLandingIntentPending.lastSentAt=performance.now();
      }
    }
    rewardLanding(landingAirport, landingQuality, landingStatus.rough);
    handleContractLanding(landingAirport);
  }

}

function updateRunTimer(delta: number): void {
  remainingTime = Math.max(0, remainingTime - delta);
  audioManager.playFinalTime(Math.ceil(remainingTime), 'checkpoint:' + checkpointsPassed);
  if (remainingTime === 0) endRun('TIME UP');
}

function refreshCameraFraming(): void {
  const assetStatus = airplane.userData.assetStatus ?? 'fallback';
  const modelChanged = airplane.uuid !== cameraFramingKey || assetStatus !== cameraFramingAssetStatus;
  if (!modelChanged && cameraFramingWidth === innerWidth && cameraFramingHeight === innerHeight && cameraFramingAspect === camera.aspect) return;

  if (modelChanged) {
    cameraFramingAirframeY = (airplane.userData.airframeRoot as THREE.Group | undefined)?.position.y ?? 0;
    airplane.updateWorldMatrix(true, true);
    cameraFrameRootInverse.copy(airplane.matrixWorld).invert();
    cameraFrameLocalBounds.makeEmpty();
    cameraFramePoints.length = 0;
    airplane.traverse((object) => {
      const chaseTop = object.userData.aircraftChaseTop;
      if (Array.isArray(chaseTop) && chaseTop.length === 3) {
        cameraFrameVertex.fromArray(chaseTop).applyMatrix4(object.matrixWorld).applyMatrix4(cameraFrameRootInverse);
        cameraFrameLocalBounds.expandByPoint(cameraFrameVertex);
        cameraFramePoints.push(cameraFrameVertex.x, cameraFrameVertex.y, cameraFrameVertex.z);
      }
      if (!(object instanceof THREE.Mesh) || !object.visible) return;
      let ancestor: THREE.Object3D | null = object.parent;
      while (ancestor && ancestor !== airplane) {
        if (!ancestor.visible) return;
        ancestor = ancestor.parent;
      }
      const geometry = object.geometry;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      if (!geometry.boundingBox) return;
      cameraFrameMeshBounds.copy(geometry.boundingBox);
      cameraFrameRelativeMatrix.multiplyMatrices(cameraFrameRootInverse, object.matrixWorld);
      cameraFrameMeshBounds.applyMatrix4(cameraFrameRelativeMatrix);
      cameraFrameLocalBounds.union(cameraFrameMeshBounds);
      const positions = geometry.getAttribute('position');
      if (positions) for (let index = 0; index < positions.count; index++) {
        cameraFrameVertex.fromBufferAttribute(positions, index).applyMatrix4(cameraFrameRelativeMatrix);
        cameraFramePoints.push(cameraFrameVertex.x, cameraFrameVertex.y, cameraFrameVertex.z);
      }
    });
    if (cameraFrameLocalBounds.isEmpty()) return;

    cameraFrameLocalBounds.getSize(cameraFrameSize);
    cameraFrameLocalBounds.getCenter(cameraFrameCenter);
    for (let index = 0; index < cameraFramePoints.length; index += 3) {
      cameraFramePoints[index] -= cameraFrameCenter.x;
      cameraFramePoints[index + 1] -= cameraFrameCenter.y;
      cameraFramePoints[index + 2] -= cameraFrameCenter.z;
    }
    cameraSafetyPoints = cacheAircraftSafetyPoints(cameraFramePoints);
  }
  const frame = fitAircraftChase(cameraFrameSize.x, cameraFrameSize.y, cameraFrameSize.z,
    camera.aspect, cameraFramePoints, normalAircraftCameraProfile(aircraftType));
  defaultChaseDistance = frame.distance;
  defaultChaseHeight = frame.height;
  minCameraDistanceMultiplier = frame.minDistance / frame.distance;
  maxCameraDistanceMultiplier = frame.maxDistance / frame.distance;
  setGameplayCameraDistance(cameraDistanceMultiplier);
  cameraFocusAhead = frame.focusHeight;
  if (!cameraFramingKey) smoothedChaseDistance = defaultChaseDistance * cameraDistanceMultiplier;
  cameraFramingWidth = innerWidth; cameraFramingHeight = innerHeight;
  cameraFramingKey = airplane.uuid;
  cameraFramingAssetStatus = assetStatus; cameraFramingAspect = camera.aspect;
}

function setGameplayCameraDistance(multiplier: number): void {
  cameraDistanceMultiplier = THREE.MathUtils.clamp(multiplier, minCameraDistanceMultiplier, maxCameraDistanceMultiplier);
  if (cameraOrbitBlend > 0) {
    cameraOrbitRadiusTarget = Math.hypot(defaultChaseDistance, defaultChaseHeight) * cameraDistanceMultiplier;
  }
}

function updateCamera(delta: number): void {
  if (aircraftVictory?.hasCamera) {
    camera.fov = CAMERA_CHASE_FOV;
    camera.updateProjectionMatrix();
    aircraftVictory.updateCamera(camera);
    if (aircraftVictoryReplay && aircraftVictory.replaying) {
      camera.updateMatrixWorld(true);
      fitProjectileRound(aircraftVictoryReplay.tracer, aircraftVictory.bulletPosition.distanceTo(aircraftVictory.shotOrigin));
    }
    skyDome.position.copy(camera.position);
    return;
  }
  const airplaneTransformValid =
    Number.isFinite(airplane.position.x) &&
    Number.isFinite(airplane.position.y) &&
    Number.isFinite(airplane.position.z) &&
    Number.isFinite(airplane.quaternion.x) &&
    Number.isFinite(airplane.quaternion.y) &&
    Number.isFinite(airplane.quaternion.z) &&
    Number.isFinite(airplane.quaternion.w);
  if (!airplaneTransformValid) {
    camera.position.copy(lastValidCameraPosition);
    camera.quaternion.copy(lastValidCameraQuaternion);
    camera.fov = lastValidCameraFov;
    camera.far = lastValidCameraFar;
    camera.updateProjectionMatrix();
    return;
  }

  refreshCameraFraming();
  const normalCameraProfile = normalAircraftCameraProfile(aircraftType);
  const cameraFollow = currentAircraft.cameraDamping;
  const targetChaseDistance = defaultChaseDistance * cameraDistanceMultiplier;
  smoothedChaseDistance = THREE.MathUtils.lerp(
    smoothedChaseDistance,
    targetChaseDistance,
    1 - Math.exp(-Math.max(0, delta) * 6),
  );
  smoothedChaseElevation = THREE.MathUtils.lerp(smoothedChaseElevation,
    normalCameraProfile.elevation, 1 - Math.exp(-Math.max(0, delta) * 6));
  smoothedChaseFocusRatio = THREE.MathUtils.lerp(smoothedChaseFocusRatio,
    normalCameraProfile.focusRatio, 1 - Math.exp(-Math.max(0, delta) * 6));
  if (cameraOrbitRadiusTarget > 0) {
    cameraOrbitRadius = THREE.MathUtils.lerp(cameraOrbitRadius, cameraOrbitRadiusTarget, 1 - Math.exp(-Math.max(0, delta) * 8));
  }
  const recentering = !cameraOrbitDragging && cameraOrbitRecenterAt !== null && performance.now() >= cameraOrbitRecenterAt;
  cameraAircraftForward.set(0, 0, -1).applyQuaternion(airplane.quaternion);
  const chasePitch = Math.atan2(cameraAircraftForward.y, Math.hypot(cameraAircraftForward.x, cameraAircraftForward.z));
  cameraAircraftForward.y = 0;
  if (cameraAircraftForward.lengthSq() < 0.0001) cameraAircraftForward.set(0, 0, -1).applyQuaternion(cameraOrbitYawQuaternion);
  else cameraAircraftForward.normalize();
  const aircraftYaw = Math.atan2(-cameraAircraftForward.x, -cameraAircraftForward.z);
  cameraOrbitYawQuaternion.setFromAxisAngle(cameraWorldUp, aircraftYaw);
  // Stay behind the aircraft's flight attitude, including climbs and dives.
  // Exclude its bank so the horizon remains steady; relative-offset smoothing
  // below eases the camera into this pose without trailing behind at speed.
  cameraChasePitchQuaternion.setFromAxisAngle(cameraPitchAxis, chasePitch);
  cameraChaseQuaternion.copy(cameraOrbitYawQuaternion).multiply(cameraChasePitchQuaternion);
  cameraSafetyRotation.copy(cameraChaseQuaternion).invert().multiply(airplane.quaternion);
  const safetyMinimum = cameraOrbitBlend > 0 ? 0 : requiredChaseDistance(cameraSafetyPoints, cameraSafetyRotation,
    camera.aspect, smoothedChaseElevation, THREE.MathUtils.clamp(roll * .08, -Math.PI / 30, Math.PI / 30), smoothedChaseFocusRatio);
  const safetyTarget = Math.max(0, safetyMinimum - smoothedChaseDistance);
  const safetyRate = safetyTarget > smoothedCameraSafetyDistance ? 20 : 4;
  smoothedCameraSafetyDistance += (safetyTarget - smoothedCameraSafetyDistance) * (1 - Math.exp(-Math.max(0, delta) * safetyRate));
  const gameplayChaseDistance = smoothedChaseDistance + smoothedCameraSafetyDistance;
  // Bounds stay cached, but the visual airframe releases its runway lift after takeoff.
  // Track that translation so runway and airborne starts share the same framing.
  cameraFrameWorldCenter.copy(cameraFrameCenter);
  cameraFrameWorldCenter.y += ((airplane.userData.airframeRoot as THREE.Group | undefined)?.position.y ?? 0) - cameraFramingAirframeY;
  cameraFrameWorldCenter.applyQuaternion(airplane.quaternion);
  chaseCameraPosition.copy(cameraOrbitOffset
    .set(
      0,
      gameplayChaseDistance * Math.tan(smoothedChaseElevation),
      gameplayChaseDistance,
    )
    .applyQuaternion(cameraChaseQuaternion))
    .add(airplane.position);
  chaseCameraPosition.add(cameraFrameWorldCenter);
  chaseCameraPosition.y = Math.max(
    chaseCameraPosition.y,
    groundPlaneY(chaseCameraPosition.x, chaseCameraPosition.z) + normalCameraProfile.groundClearance,
  );
  chaseLookTarget
    .set(0, gameplayChaseDistance * smoothedChaseFocusRatio, 0)
    .applyQuaternion(cameraChaseQuaternion)
    .add(airplane.position);
  chaseLookTarget.add(cameraFrameWorldCenter);
  cameraOrbitReferenceQuaternion.copy(cameraOrbitYawQuaternion);
  if (recentering) {
    const weight = 1 - Math.exp(-Math.max(0, delta) * 5);
    cameraOrbitInverseYawQuaternion.copy(cameraOrbitYawQuaternion).invert();
    cameraOrbitOffset.copy(chaseCameraPosition).sub(airplane.position).applyQuaternion(cameraOrbitInverseYawQuaternion);
    const radius = cameraOrbitOffset.length();
    const pitch = Math.asin(THREE.MathUtils.clamp(cameraOrbitOffset.y / Math.max(.01, radius), -1, 1));
    const yaw = Math.atan2(cameraOrbitOffset.x, cameraOrbitOffset.z);
    cameraOrbitYaw += (yaw - cameraOrbitYaw) * weight;
    cameraOrbitPitch += (pitch - cameraOrbitPitch) * weight;
    cameraOrbitRadiusTarget = radius;
    cameraOrbitReturnFocus.copy(chaseLookTarget).sub(airplane.position).applyQuaternion(cameraOrbitInverseYawQuaternion);
    cameraOrbitFocusLocal.lerp(cameraOrbitReturnFocus, weight);
    if (Math.abs(cameraOrbitYaw - yaw) < .002 && Math.abs(cameraOrbitPitch - pitch) < .002 && Math.abs(cameraOrbitRadius - radius) < radius * .002) {
      cameraOrbitBlend = 0; cameraOrbitRecenterAt = null;
    }
  }

  if (cameraOrbitBlend > 0) {
    // Ease the orbit pivot onto the airframe, rather than circling the chase
    // look-ahead point and pushing the aircraft toward the edge of the screen.
    if (!recentering) {
      cameraOrbitInverseYawQuaternion.copy(cameraOrbitYawQuaternion).invert();
      cameraOrbitReturnFocus.copy(cameraFrameWorldCenter).applyQuaternion(cameraOrbitInverseYawQuaternion);
      cameraOrbitFocusLocal.lerp(cameraOrbitReturnFocus, 1 - Math.exp(-Math.max(0, delta) * 6));
    }
    const orbitSinYaw = Math.sin(cameraOrbitYaw);
    const orbitCosYaw = Math.cos(cameraOrbitYaw);
    const horizontalRadius = cameraOrbitRadius * Math.cos(cameraOrbitPitch);
    orbitCameraPosition.set(
      orbitSinYaw * horizontalRadius,
      Math.sin(cameraOrbitPitch) * cameraOrbitRadius,
      orbitCosYaw * horizontalRadius,
    ).applyQuaternion(cameraOrbitReferenceQuaternion).add(airplane.position);
    const orbitGround = cameraOrbitGroundY(orbitCameraPosition);
    if (orbitCameraPosition.y < orbitGround) {
      // Flatten the orbit against the runway instead of pulling it into the plane.
      const pitchAtGround = Math.asin(THREE.MathUtils.clamp((orbitGround - airplane.position.y) / cameraOrbitRadius, -1, 1));
      const safeRadius = Math.max(horizontalRadius, cameraOrbitRadius * Math.cos(pitchAtGround));
      orbitCameraPosition.set(orbitSinYaw * safeRadius, 0, orbitCosYaw * safeRadius)
        .applyQuaternion(cameraOrbitReferenceQuaternion).add(airplane.position);
      orbitCameraPosition.y = Math.max(orbitGround, cameraOrbitGroundY(orbitCameraPosition));
      // A swipe back should respond immediately, even after hitting the ground limit.
      if (cameraOrbitDragging) cameraOrbitPitch = Math.min(pitchAtGround, cameraOrbitPitchLimit);
    }
    orbitLookTarget.copy(cameraOrbitFocusLocal).applyQuaternion(cameraOrbitReferenceQuaternion).add(airplane.position);
    const orbitWeight=cameraOrbitBlend*cameraOrbitBlend*(3-2*cameraOrbitBlend);
    targetCameraPosition.lerpVectors(chaseCameraPosition, orbitCameraPosition, orbitWeight);
    lookTarget.lerpVectors(chaseLookTarget, orbitLookTarget, orbitWeight);
  } else {
    targetCameraPosition.copy(chaseCameraPosition);
    lookTarget.copy(chaseLookTarget);
  }

  // Keep throttle changes from moving the aircraft or aim circle on screen.
  // Boost retains its explicit visual feedback; normal airspeed does not reframe.
  let targetFov = CAMERA_CHASE_FOV + boostVisualStrength * 2.0;
  const cinematicFrame = cinematicDirector.cameraFrame();
  const launchCameraApplied = applyFlightLaunchCamera(chaseCameraPosition, chaseLookTarget, targetFov);
  let gameplayCameraApplied = false;
  if (!launchCameraApplied && cinematicFrame?.kind === 'PERFECT_LANDING') {
    // A deliberate 32-degree front-right showroom sweep. Both endpoints stay
    // forward of the wing so the motion reads clearly without circling behind.
    const orbitAngle = THREE.MathUtils.lerp(2.35, 1.79, cinematicFrame.eased);
    const orbitRadius = Math.max(defaultChaseDistance * 0.78, Math.max(cameraFrameSize.x, cameraFrameSize.z) * 0.64);
    gameplayCinematicOrbitPosition.set(
      Math.sin(orbitAngle) * orbitRadius,
      Math.max(1.35, cameraFrameSize.y * 0.25),
      Math.cos(orbitAngle) * orbitRadius,
    ).applyQuaternion(airplane.quaternion).add(airplane.position);
    gameplayCinematicOrbitPosition.y = Math.max(
      gameplayCinematicOrbitPosition.y,
      groundPlaneY(gameplayCinematicOrbitPosition.x, gameplayCinematicOrbitPosition.z) + 1.45,
    );
    gameplayCinematicOrbitTarget.set(0, Math.max(0.85, cameraFrameSize.y * 0.27), 0)
      .applyQuaternion(airplane.quaternion).add(airplane.position);
    const entryBlend = smoothstep01(cinematicFrame.progress / 0.18);
    const handoffBlend = smoothstep01((cinematicFrame.progress - 0.82) / 0.18);
    camera.position.lerpVectors(gameplayCinematicStartPosition, gameplayCinematicOrbitPosition, entryBlend);
    lookTarget.lerpVectors(gameplayCinematicStartTarget, gameplayCinematicOrbitTarget, entryBlend);
    camera.position.lerp(chaseCameraPosition, handoffBlend);
    lookTarget.lerp(chaseLookTarget, handoffBlend);
    camera.lookAt(lookTarget);
    camera.fov = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(gameplayCinematicStartFov, 52, entryBlend),
      targetFov,
      handoffBlend,
    );
    camera.updateProjectionMatrix();
    gameplayCameraApplied = true;
  }

  if (launchCameraApplied || gameplayCameraApplied) {
    cameraRelativeOffsetInitialized = false;
  } else {
    // Keep smoothing in the aircraft's moving frame. A world-space camera
    // lerp trails farther behind as speed rises, shrinking the aircraft even
    // when its configured chase distance never changes.
    targetCameraRelativeOffset.copy(targetCameraPosition).sub(airplane.position);
    targetCameraLookOffset.copy(lookTarget).sub(airplane.position);
    const followWeight=1-Math.exp(-Math.max(0,delta)*(cameraOrbitDragging?14:Math.max(8,cameraFollow*2)));
    if (!cameraRelativeOffsetInitialized) {
      smoothedCameraRelativeOffset.copy(targetCameraRelativeOffset);
      smoothedCameraLookOffset.copy(targetCameraLookOffset);
      cameraRelativeOffsetInitialized = true;
    } else {
      smoothedCameraRelativeOffset.lerp(targetCameraRelativeOffset, followWeight);
      smoothedCameraLookOffset.lerp(targetCameraLookOffset, followWeight);
    }
    camera.position.copy(airplane.position).add(smoothedCameraRelativeOffset);
    lookTarget.copy(airplane.position).add(smoothedCameraLookOffset);
    camera.position.y = Math.max(
      camera.position.y,
      cameraOrbitBlend > 0 ? cameraOrbitGroundY(camera.position)
        : groundPlaneY(camera.position.x, camera.position.z) + normalCameraProfile.groundClearance,
    );
    camera.lookAt(lookTarget);
    const rollTarget = THREE.MathUtils.clamp(roll * .08, -Math.PI / 30, Math.PI / 30) * (1 - cameraOrbitBlend);
    cameraChaseRoll += (rollTarget - cameraChaseRoll) * (1 - Math.exp(-Math.max(0, delta) * 6));
    camera.rotateZ(cameraChaseRoll);
  }

  const nextFov = launchCameraApplied || gameplayCameraApplied
    ? camera.fov
    : THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-Math.max(0, delta) * 2.5));
  skyDome.position.copy(camera.position);
  const altitudeFactor = THREE.MathUtils.clamp(altitudeAboveTerrain() / 6000, 0, 1);
  const captureOverview = launchCameraApplied && (missionCoinHuntIntro || missionSharpshooterIntro || missionAirportHopIntro || missionCaptureIntroPath &&
    flightLaunchSkipStartedAt === undefined && (journeyAttempt?.missionId === journeyDallasCapture01.id || missionCaptureIntroPath.sequence?.combinedOverview ||
      missionCaptureIntroPath.showsTerritory(performance.now() - flightLaunchStartedAt)));
  const overviewDistance = captureOverview ? camera.position.distanceTo(flightLaunchCurrentTarget) : 0;
  const targetFar = Math.max(THREE.MathUtils.lerp(CAMERA_BASE_FAR, CAMERA_HIGH_FAR, altitudeFactor), overviewDistance * 2);
  if ((!portalInTransit || portalTransition?.revealingAt !== undefined) && scene.fog instanceof THREE.Fog) {
    const targetFogNear = isDallas
      ? THREE.MathUtils.lerp((worldTimeOfDay === 'evening' ? 6_000 : 10_000) * DALLAS_WORLD_SCALE,
          (worldTimeOfDay === 'evening' ? 10_000 : 14_000) * DALLAS_WORLD_SCALE, altitudeFactor)
      : WORLD_SIZE > 20_000
      ? THREE.MathUtils.lerp(worldTimeOfDay === 'evening' ? 3500 : 7000, worldTimeOfDay === 'evening' ? 7500 : 11_000, altitudeFactor)
      : THREE.MathUtils.lerp(4500, 9000, altitudeFactor);
    const targetFogFar = isDallas
      ? THREE.MathUtils.lerp((worldTimeOfDay === 'evening' ? 32_000 : 38_000) * DALLAS_WORLD_SCALE,
          (worldTimeOfDay === 'evening' ? 40_000 : 45_000) * DALLAS_WORLD_SCALE, altitudeFactor)
      : WORLD_SIZE > 20_000
      ? THREE.MathUtils.lerp(worldTimeOfDay === 'evening' ? 19_000 : 28_000, worldTimeOfDay === 'evening' ? 32_000 : 38_000, altitudeFactor)
      : THREE.MathUtils.lerp(15_000, 30_000, altitudeFactor);
    const fogNear = captureOverview ? Math.max(targetFogNear, overviewDistance * 1.5) : targetFogNear;
    const fogFar = captureOverview ? Math.max(targetFogFar, overviewDistance * 2) : targetFogFar;
    if (Math.abs(scene.fog.near - fogNear) >= 10) scene.fog.near = fogNear;
    if (Math.abs(scene.fog.far - fogFar) >= 10) scene.fog.far = fogFar;
    if (worldTimeOfDay === 'dusk') scene.fog.color.setRGB(0.18 + altitudeFactor * 0.055, 0.21 + altitudeFactor * 0.06, 0.32 + altitudeFactor * 0.075);
    else if (worldTimeOfDay === 'evening') scene.fog.color.setRGB(0.23 + altitudeFactor * 0.03, 0.30 + altitudeFactor * 0.035, 0.31 + altitudeFactor * 0.035);
    else if (isDallas) scene.fog.color.setRGB(0.5 + altitudeFactor * 0.14, 0.71 + altitudeFactor * 0.11, 0.8 + altitudeFactor * 0.1);
    else scene.fog.color.setRGB(0.57 + altitudeFactor * 0.13, 0.76 + altitudeFactor * 0.1, 0.84 + altitudeFactor * 0.09);
  }
  const fovChanged = Number.isFinite(nextFov) && Math.abs(camera.fov - nextFov) >= 0.01;
  const farChanged = Number.isFinite(targetFar) && Math.abs(camera.far - targetFar) >= 25;
  if (fovChanged || farChanged) {
    if (fovChanged) camera.fov = nextFov;
    if (farChanged) camera.far = targetFar;
    camera.updateProjectionMatrix();
  }

  if (cameraShakeTime > 0 && !launchCameraApplied && !gameplayCameraApplied) {
    if (!cameraOrbitDragging) {
      const shakeStrength = (cameraShakeTime / 0.35) * 0.38;
      camera.position.x += Math.sin(cameraShakeTime * 95) * shakeStrength;
      camera.position.y += Math.cos(cameraShakeTime * 110) * shakeStrength * 0.65;
    }
    cameraShakeTime = Math.max(0, cameraShakeTime - delta);
  }

  const cameraTransformValid =
    Number.isFinite(camera.position.x) &&
    Number.isFinite(camera.position.y) &&
    Number.isFinite(camera.position.z) &&
    Number.isFinite(camera.quaternion.x) &&
    Number.isFinite(camera.quaternion.y) &&
    Number.isFinite(camera.quaternion.z) &&
    Number.isFinite(camera.quaternion.w) &&
    Number.isFinite(camera.fov) &&
    Number.isFinite(camera.far) &&
    camera.far > camera.near;
  if (cameraTransformValid) {
    lastValidCameraPosition.copy(camera.position);
    lastValidCameraQuaternion.copy(camera.quaternion);
    lastValidCameraFov = camera.fov;
    lastValidCameraFar = camera.far;
  } else {
    camera.position.copy(lastValidCameraPosition);
    camera.quaternion.copy(lastValidCameraQuaternion);
    camera.fov = lastValidCameraFov;
    camera.far = lastValidCameraFar;
    camera.updateProjectionMatrix();
  }
}

function updateWeapons(delta: number): void {
  const previous = fireCooldown;
  fireCooldown = Math.max(0, fireCooldown - delta);
  // The exact frame at a 200 ms boundary can leave a floating-point residue.
  if (fireCooldown < 1e-9) fireCooldown = 0;
  const wantsFire = pendingFirePress || heldActions.has('fire');
  const continuous = previous > 0 && !pendingFirePress;
  pendingFirePress = false;
  if (crashed || !wantsFire || fireCooldown > 0) return;
  if (fireWeaponOnce(continuous ? (delta - previous) * 1_000 : 0)) trainingSlides.beginAction('fire');
}

function fireWeaponOnce(latenessMs = 0): boolean {
  const blocked = localFireBlockReason();
  if (blocked) {
    reportFireBlocked(blocked);
    return false;
  }
  if (!sendFireIntent()) {
    reportFireBlocked('socket');
    return false;
  }
  // Never consume the local cadence for an intent that was not emitted. This
  // prevents a transient lifecycle/socket gate from looking like a stuck gun.
  const interval = guidedTutorialActive ? botFireIntervalMs(aircraftType) : fireIntervalMs(gameplayAircraftType());
  fireCooldown = nextFireDelayMs(interval, latenessMs, 40) / 1_000;
  return true;
}

const portalEligible = portalModeAllowed(launchMode, trainingRequested, journeyMode) && !airAssaultMode && !skyDuelMode;
const portalVisuals = portalEligible ? new IntercityVisuals(scene, flightGameRoot, () => airplane) : undefined;
let portalNavigationState: PortalNavigation | undefined;
let portalGate = portalEligible ? portalForCity(cityId, getTerrainHeight) : undefined;
let portalRequestAt = 0;
let portalPendingUntil = 0;
let portalRetryAt = 0;
let portalPreviousPosition = airplane.position.clone();
let portalPreload: Promise<unknown> | undefined;
let portalTransition: {
    id: string;
    from: CityId;
    to: CityId;
    startedAt: number;
    ready: boolean;
    revealingAt?: number;
} | undefined;
let portalWindStop: (() => void) | undefined;
let portalWorldReady = false;
let portalWorldSwap: Promise<void> | undefined;
let portalSavedFog: THREE.Scene['fog'] = scene.fog;
let portalSavedBackground: THREE.Scene['background'] = scene.background;
const portalTunnelFog = new THREE.Fog(0x030a19,30,300);
const portalTunnelBackground = new THREE.Color(0x030a19);
const portalMapRoute = document.createElement('aside');
portalMapRoute.className = 'intercity-map-route';
portalMapRoute.hidden = true;
const portalMapLabel = document.createElement('span'), portalMapButton = document.createElement('button');
portalMapButton.type = 'button';
portalMapButton.textContent = 'SET WAYPOINT TO GATE';
portalMapButton.addEventListener('click', setPortalWaypoint);
portalMapRoute.append(portalMapLabel, portalMapButton);
worldMapOverlayElement.querySelector('.world-map-view')!.append(portalMapRoute);
portalVisuals?.setGate(portalGate,getTerrainHeight);
function refreshPortalGate(): void {
    portalGate = portalEligible ? (portalNavigationState?.gate ?? portalForCity(cityId, getTerrainHeight)) : undefined;
    portalVisuals?.setGate(portalGate,getTerrainHeight);
    portalMapRoute.hidden = !portalNavigationState;
    if (portalNavigationState) {
        const status = 'Intercity travel';
        portalMapLabel.textContent = `${cityDisplayNames[cityId].toUpperCase()} → ${cityDisplayNames[portalNavigationState.gate.destination].toUpperCase()} · ${status}`;
        portalMapButton.disabled = portalInTransit;
    }
}
function setPortalWaypoint(): void {
    if (!portalGate)
        return;
    waypoint = { x: portalGate.x, z: portalGate.z, label: `${cityDisplayNames[portalGate.destination].toUpperCase()} GATE` };
    updateNavigationHud();
    worldMap.setOpen(false);
    pilotMenu.close();
}
function rebuildCollisionGrids(): void {
    if (portalGate)
        obstacleBounds.push(...(portalVisuals?.obstacles ?? []));
    obstacleGrid = buildCollisionGrid(obstacleBounds, o => o.x, o => o.z, o => o.halfX, o => o.halfZ);
    mountainGrid = buildCollisionGrid(mountainBounds, o => o.x, o => o.z, o => o.radius, o => o.radius);
}
rebuildCollisionGrids();
let cityLifecycle = Promise.resolve();
let worldPreparationAbort:AbortController|undefined;
function replaceCityWorld(destination: CityId): Promise<void> {
    worldPreparationAbort?.abort();
    const controller=new AbortController();worldPreparationAbort=controller;
    const task = cityLifecycle.catch(() => { }).then(() => performCityWorldReplacement(destination,controller.signal));
    cityLifecycle = task;
    return task;
}
async function performCityWorldReplacement(destination: CityId,signal:AbortSignal): Promise<void> {
    const deadline = performance.now() + 30000;
    const definition = getCity(destination);
    if (!definition?.loadWorld)
        throw new Error('Destination is unavailable');
    // Only the lightweight module/data are prefetched. Geometry is created after source disposal.
    if(signal.aborted)throw new DOMException('City preparation cancelled','AbortError');
    const module=await cityPreparationStep(definition.loadWorld(),signal,20000);
    stopWorldSponsorship();
    disposeCityScene(cityScene);
    cityWorld.disposeWorldStreaming?.();
    adPlacementManager.dispose(scene);
    ambientTraffic?.dispose();
    ambientTraffic = undefined;
    navigationBeacons.dispose(scene);
    skyChallenges?.dispose();
    skyChallenges = undefined;
    discoverySystem = undefined;
    stuntCombo = undefined;
    for (const timer of repairHeartTimers.values())
        window.clearTimeout(timer);
    repairHeartTimers.clear();
    repairHeartSprites.clear();
    repairHeartCooldownUntil.clear();
    repairBeaconGroup.clear();
    for (const border of territoryBorders) {
        border.wall.removeFromParent();
        border.wall.geometry.dispose();
        border.label.remove();
    }
    territoryState.clear();
    territoryBorders = [];
    if (isDallas)
        portalDallasTimeOfDay = worldTimeOfDay;
    activeCity = definition;
    cityId = destination;
    cityWorld = module;
    isDallas = cityId === 'dallas';
    ({ airports, centralAirport, createWorld, getTerrainHeight, regionBounds, WORLD_METERS_PER_UNIT, WORLD_SIZE } = module);
    practiceModeCityLabel.textContent = cityDisplayNames[cityId].toUpperCase();
    practiceModeLabel.hidden = soloExploreMode || !cityCapabilities(cityId)!.practiceMode;
    CAMERA_BASE_FAR = isDallas ? 42_000 * DALLAS_WORLD_SCALE : WORLD_SIZE > 20000 ? 30000 : 22000;
    CAMERA_HIGH_FAR = isDallas ? 50_000 * DALLAS_WORLD_SCALE : WORLD_SIZE > 20000 ? 44000 : 32000;
    ({ spawnAirport, adPlacements } = resolveActiveCityAds());
    baseCityRules = cityCapabilities(cityId)!;
    cityRules = soloExploreMode ? { ...baseCityRules, practiceMode: false, progressionEnabled: false, competitiveEnabled: false, territoriesEnabled: false, tutorialEnabled: false } : baseCityRules;
    document.body.classList.toggle('practice-mode',cityRules.practiceMode);
    timeVisuals = createTimeVisuals(isDallas);
    worldTimeOfDay = resolveCityTimePreset(definition, isDallas ? portalDallasTimeOfDay : 'day');
    module.configureWorldVisuals?.({ quality: worldVisualQuality, timeOfDay: worldTimeOfDay });
    cityScene = new THREE.Scene();
    cityScene.visible = !portalInTransit;
    scene.add(cityScene);
    ({ obstacleBounds, mountainBounds, waterBounds } = await createWorld(cityScene, depthOffsetDirection, signal));
    setLocalTimePreset(worldTimeOfDay);
    portalSavedBackground=new THREE.Color(SKY_COLOR);
    configuredWeatherZones = weatherZonesForCity(cityId);
    activeWeatherZone = undefined;
    weatherZoneCheckAt = 0;
    repairMapMarkers = repairsForCity(cityId).map(beacon => ({ ...beacon, cooldownUntil: 0 }));
    repairMapMarkerById = new Map(repairMapMarkers.map(beacon => [beacon.id, beacon]));
    rebuildRepairBeacons();
    adPlacementManager = await AdPlacementManager.create(scene, cityId, adPlacements, adDebugMode, getTerrainHeight, module.hasWorldBuildingDetailAt, worldVisualQuality, depthOffsetDirection, signal);
    if (!soloExploreMode && module.ambientTrafficConfig)
        ambientTraffic = new AmbientTrafficSystem(scene, module.ambientTrafficConfig, getTerrainHeight, worldVisualQuality === 'high');
    navigationBeacons = new NavigationBeaconSystem(scene, module.navigationDestinations ?? airports.map(a => ({ id: a.id, label: a.name, x: a.x, z: a.z, kind: 'airport' as const })), getTerrainHeight);
    navigationBeacons.setEnabled(navigationMarkersEnabled && !portalInTransit);
    discoveredLocationIds.clear();
    for (const id of discoveredLocationsByCity[cityId] ?? [])
        discoveredLocationIds.add(id);
    if (!soloExploreMode)
        rebuildCityActivities();
    territoryDefinitions = soloExploreMode ? [] : navigationTerritories(cityId);
    territoryBorders = createCityTerritoryBorders();
    portalNavigationState = undefined;
    refreshPortalGate();
    rebuildCollisionGrids();
    worldMap.setCity(module.mapLayer ?? { bounds: definition.bounds }, airports);
    document.querySelector<HTMLElement>('#world-map-title')!.textContent = `${definition.displayName.toUpperCase()} MAP`;
    waypoint = null;
    cityEvent = null;
    joinedEventId = null;
    const url = new URL(location.href);
    url.searchParams.set(CITY_QUERY_PARAM, cityPublicSlugs[cityId]);
    url.searchParams.set('time', worldTimeOfDay);
    history.replaceState(null, '', url);
    flightLaunchTitle.textContent = definition.displayName.toUpperCase();
    // Do not reveal empty streamed terrain: prime the destination's actual exit corridor first.
    if (portalGate)
        module.updateWorldStreaming?.(new THREE.Vector3(portalGate.x - portalGate.normal.x * portalRules.arrivalClearance, portalGate.y, portalGate.z - portalGate.normal.z * portalRules.arrivalClearance));
    adPlacementManager.setEnabled(!portalInTransit);
    if (portalInTransit)
        for (const border of territoryBorders)
            border.wall.visible = false;
    if (portalGate && module.updateWorldStreaming) {
        const position = new THREE.Vector3(portalGate.x - portalGate.normal.x * portalRules.arrivalClearance, portalGate.y, portalGate.z - portalGate.normal.z * portalRules.arrivalClearance);
        for (;;) {
            if(signal.aborted)throw new DOMException('City preparation cancelled','AbortError');
            module.updateWorldStreaming(position,velocity);
            const stats = module.getWorldStreamingStats?.();
            if (stats && stats.missingImmediateCells === 0 && stats.loadedChunks > 0 && stats.pending===0 && stats.activeFetches===0 && stats.queuedBuilds===0 && stats.queued===0)
                break;
            if (performance.now() > deadline)
                throw new Error('Destination scenery could not be prepared');
            await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
        }
    }
    const warmCamera = camera.clone();
    if (portalGate) {
        const exitX = portalGate.x - portalGate.normal.x * portalRules.arrivalClearance, exitZ = portalGate.z - portalGate.normal.z * portalRules.arrivalClearance;
        const exitY = getTerrainHeight(exitX, exitZ) + Math.max(60, airplane.position.y - portalTransitGround);
        warmCamera.position.sub(airplane.position).add(new THREE.Vector3(exitX, exitY, exitZ));
    }
    await prepareCityGpu(renderer, cityScene, warmCamera, scene, deadline, portalSavedFog,signal,adPlacementManager.prepareViewResources(warmCamera));
    worldSponsorActive = true;
    void refreshWorldSponsorship();
}
function applyIntercityPose(pose: PortalPose): void {
  updateAircraftControlSurfaces(airplane, 0, false);
    const old = airplane.position.clone(), yawDelta = pose.rotation.y - heading;
    const offset = camera.position.clone().sub(old).applyAxisAngle(cameraWorldUp, yawDelta);
    airplane.position.set(pose.position.x, pose.position.y, pose.position.z);
    portalTransitGround = getTerrainHeight(pose.position.x, pose.position.z);
    heading = pose.rotation.y;
    pitch = pose.rotation.x;
    roll = pose.rotation.z;
    airplane.rotation.set(pitch, heading, roll, 'YXZ');
    velocity.set(pose.velocity.x, pose.velocity.y, pose.velocity.z);
    currentSpeed = velocity.length();
    verticalSpeed = velocity.y;
    onGround = false;
    crashed = false;
    runStarted = true;
    camera.position.copy(airplane.position).add(offset);
    for (const point of [lookTarget, targetCameraPosition, lastValidCameraPosition, chaseCameraPosition, chaseLookTarget, orbitCameraPosition, orbitLookTarget, gameplayCinematicStartPosition, gameplayCinematicStartTarget, gameplayCinematicOrbitPosition, gameplayCinematicOrbitTarget])
        point.sub(old).applyAxisAngle(cameraWorldUp, yawDelta).add(airplane.position);
    const cameraRotation = new THREE.Quaternion().setFromAxisAngle(cameraWorldUp, yawDelta);
    camera.quaternion.premultiply(cameraRotation);
    lastValidCameraQuaternion.premultiply(cameraRotation);
    cameraOrbitReferenceQuaternion.premultiply(cameraRotation);
    smoothedCameraRelativeOffset.applyQuaternion(cameraRotation);
    smoothedCameraLookOffset.applyQuaternion(cameraRotation);
    forward.set(0, 0, -1).applyQuaternion(airplane.quaternion);
    portalPreviousPosition.copy(airplane.position);
    setFlightState('FLYING');
    const nearest = nearestCityAirport(cityId, airplane.position);
    const airport = airports.find(airport => airport.id === nearest?.id);
    if (airport) setRestartAirport(airport);
}
async function handlePortalTransition(message: PortalMessage, currentSocket: () => boolean): Promise<void> {
    if (!portalEligible)
        return;
    if (message.phase === 'APPROVED') {
        if (portalTransition?.id === message.id)
            return;
        audioManager.resetGameplayAudio();
        if (message.to === 'dallas')
            portalDallasTimeOfDay = resolveCityTimePreset(getCity('dallas')!, message.destinationTimePreset);
        portalTransition = { id: message.id, from: message.from, to: message.to, startedAt: performance.now(), ready: false };
        portalTransitGround = getTerrainHeight(airplane.position.x, airplane.position.z);
        portalInTransit = true;
        portalWorldReady = false;
        portalSavedFog = scene.fog;
        portalSavedBackground = scene.background;
        worldMap.setOpen(false);
        pilotMenu.close();
        clearProjectileVisuals();
        clearCombatTarget();
        for (const id of [...remotePlayers.keys()])
            removeRemotePlayer(id);
        cityHumanRoster.clear();humanRadarTracks.clear();
        socket.send(JSON.stringify({ type: 'portalTransit', transitionId: message.id }));
        portalVisuals?.setTransit(true, cityDisplayNames[message.to]);
        portalWindStop?.();
        audioManager.playCue('28A', { scope: 'portal', gain: .6 }, 'portalEntry');
        audioManager.setLoop('portalHum',.12);
        portalWindStop = audioManager.startIntercityWind();
        return;
    }
    if (message.phase === 'COMMITTED') {
        if (!portalTransition || portalTransition.id !== message.id || !portalWorldReady)
            return;
        if (portalTransition.revealingAt !== undefined)
            return;
        applyIntercityPose(message.pose);
        health = message.health;
        portalNavigationState = message.navigation;
        refreshPortalGate();
        portalTransition.revealingAt = performance.now();

        for (const player of message.players)
            updateRemotePlayer(player);
        applyTerritoryState(message.territories);
        if (message.social)
            applySocialState(message.social);
        applyCityEvent(message.event);
    }
    else if (message.phase === 'CANCELLED') {
        if(message.recovered){portalNavigationState=message.navigation;refreshPortalGate();return;}
        worldPreparationAbort?.abort();
        applyIntercityPose(message.pose);
        await portalWorldSwap?.catch(() => { });
        if (!currentSocket()) return;
        if (cityId !== message.from)
            await replaceCityWorld(message.from);
        if (!currentSocket()) return;
        portalNavigationState = message.navigation;
        refreshPortalGate();
        finishPortal();
        if(connectionReady())socket.send(JSON.stringify({type:'portalRecovered',transitionId:message.id}));
        showProgressMessage('GATE TRAVEL INTERRUPTED · RETURNED SAFELY');
    }
}
function finishPortal(): void {
    worldPreparationAbort?.abort();
    const arrived=portalTransition?.revealingAt!==undefined?portalTransition.id:undefined;
    if(arrived&&connectionReady())socket.send(JSON.stringify({type:'portalArrived',transitionId:arrived}));
    portalWindStop?.();
    portalWindStop = undefined;
    audioManager.setLoop('portalHum',0);
    // On arrival the one-shot can finish naturally while the ambience fades.
    if (!arrived) audioManager.cancelAudioScope('portal');
    adPlacementManager.setEnabled(true);
    portalInTransit = false;
    refreshPortalGate();
    portalPendingUntil = 0;
    portalTransition = undefined;
    portalWorldSwap = undefined;
    portalPreload = undefined;
    portalRequestAt = 0;
    skyDome.visible = true;
    duskSky.visible = worldTimeOfDay === 'dusk';
    cityScene.visible = true;
    scene.fog = portalSavedFog;
    scene.background = portalSavedBackground;
    portalVisuals?.setTransit(false);
    portalVisuals?.setDarkness(0);
    setLocalTimePreset(worldTimeOfDay);
    repairBeaconGroup.visible = true;
    navigationBeacons.setEnabled(navigationMarkersEnabled && !portalInTransit);
}
function updateIntercity(delta: number): void {
    if (!portalEligible)
        return;
    const now = performance.now();
    if (portalTransition) {
        const elapsed = now - portalTransition.startedAt;
        if (portalTransition.revealingAt !== undefined) {
            const reveal = Math.min(1, (now - portalTransition.revealingAt) / 1300);
            cityScene.visible = true;
            skyDome.visible = true;
            scene.fog = portalSavedFog;
            scene.background = portalSavedBackground;
            portalVisuals?.setDarkness((1 - reveal) * .65);
            if (reveal >= 1) {
                finishPortal();
                portalVisuals?.showArrival(activeCity!.displayName);
            }
        }
        else {
            const amount = Math.min(1, elapsed / 800);
            portalVisuals?.setDarkness(amount * .65);
            if (elapsed >= 800) {
                cityScene.visible = false;
                skyDome.visible = false;
                duskSky.visible = false;
                repairBeaconGroup.visible = false;
                navigationBeacons.setEnabled(false);
                scene.fog = portalTunnelFog;
                portalTunnelBackground.setHex(0x030a19);
                scene.background = portalTunnelBackground;
                if (!portalWorldSwap) {
                    const transition = portalTransition;
                    const departureSocket = socket;
                    portalWorldSwap = replaceCityWorld(transition.to).then(() => {
                        if (portalTransition !== transition || socket !== departureSocket || !connectionReady())
                            return;
                        portalWorldReady = true;
                        cityScene.visible = false;
                        socket.send(JSON.stringify({ type: 'portalReady', transitionId: transition.id }));
                    }).catch(error => {
                        if(error instanceof DOMException&&error.name==='AbortError')return;
                        console.warn('Intercity destination preparation failed', import.meta.env.DEV ? error : undefined);
                        if(portalTransition===transition&&socket===departureSocket&&connectionReady())socket.send(JSON.stringify({type:'portalCancel',transitionId:transition.id}));
                    });
                }
            }
            if (elapsed > portalRules.timeoutMs + 3000 && connectionReady())
                socket.send(JSON.stringify({ type: 'portalCancel', transitionId: portalTransition.id }));
        }
    }
    else if (portalGate && !onGround && !crashed && connectionReady()) {
        const distance = Math.hypot(airplane.position.x - portalGate.x, airplane.position.z - portalGate.z);
        if (distance < 4500 && !portalPreload) {
            portalPreload = getCity(portalGate.destination)?.loadWorld?.().catch(() => { });
            void audioManager.prepareEvents(['28A']);
        }
        if (now - portalRequestAt > 3000 && sweptPortalCrossing(portalGate, portalPreviousPosition, airplane.position)) {
            sendLocalState();
            socket.send(JSON.stringify({ type: 'portalEnter' }));
            portalRequestAt = now;
            portalPendingUntil = now + 1800;
            portalRetryAt = now + 250;
        }
    }
    if (!portalTransition && now < portalPendingUntil && now >= portalRetryAt && connectionReady()) {
        socket.send(JSON.stringify({ type: 'portalEnter' }));
        portalRetryAt = now + 250;
    }
    portalPreviousPosition.copy(airplane.position);
}

function animate(): void {
  requestAnimationFrame(animate);
  const qaFrameStartedAt = stabilityQaTiming ? performance.now() : 0;
  if (stabilityQaTiming) {
    if (stabilityQaTiming.lastFrameStartedAt > 0) {
      const frameMs = qaFrameStartedAt - stabilityQaTiming.lastFrameStartedAt;
      stabilityQaTiming.samples += 1;
      stabilityQaTiming.frameTotalMs += frameMs;
      stabilityQaTiming.frameMaxMs = Math.max(stabilityQaTiming.frameMaxMs, frameMs);
      stabilityQaTiming.frameSamplesMs.push(frameMs);
      if (frameMs > 50) stabilityQaTiming.over50Ms += 1;
      if (frameMs > 100) stabilityQaTiming.over100Ms += 1;
      if (frameMs > 250) stabilityQaTiming.over250Ms += 1;
    }
    stabilityQaTiming.lastFrameStartedAt = qaFrameStartedAt;
  }
  if (stabilityQaMode) stabilityQaFrames += 1;
  const realDelta = clock.getDelta();
  const delta = Math.min(realDelta, 0.05);
  // A suspended frame must break the hold even when the physics delta is clamped.
  if (realDelta > STEEP_TURN_MAX_GAP_SECONDS || journeyPaused || trainingPaused || dallasFinale?.active) stuntCombo?.interruptTurn();
  audioManager.setScenePaused(journeyPaused||trainingPaused||document.hidden);
  if(dallasFinale?.active){dallasFinale.update(delta);return;}
  if (journeyPaused || trainingPaused || (connectedPilot && !connectionReady())) return;
  updateMissionStartCountdown();
  updateMissionClear(delta);
  updateAircraftVictory(delta);
  mobileInput.syncFlightState(throttle, boostMeter, boostActive, heldActions.has('throttleUp') || heldActions.has('throttleDown'));
  // Local inspection routes move only the renderer/streamer. They do not send
  // transforms, trigger gameplay rewards, or alter production flight physics.
  if (visualQaInspectionActive && visualQaRouteSpeed) airplane.position.addScaledVector(forward, visualQaRouteSpeed * delta);
  // Airborne encounter spawns wait for their clock; M19 instead permits
  // manual runway takeoff after the shared intro/countdown releases controls.
  let flightAdvanced = false;
  if (!crashed && runStarted && !aircraftVictory?.pending && !monsterView?.timeoutCinematicActive && !visualQaInspectionActive && !screenplayFlightPaused && !journeyPreflightActive() &&
    !skyDuelUi?.blocksFlightInput() && !airAssaultUi?.blocked() &&
    !transportView?.defeatActive && !transportView?.arrivalActive && !(journeyMode && ((journeyAttempt?.missionId===journeyDallas20.id||journeyAttempt?.missionId===journeyDallas21.id||journeyAttempt?.missionId===journeyDallas22.id||journeyAttempt?.missionId===journeyDallas23.id||journeyAttempt?.missionId===journeyDallas19.id) || journeyAttempt?.missionId === journeyDallas07.id || journeyAttempt?.missionId === journeyDallas08.id || journeyAttempt?.missionId === journeyDallas09.id || journeyAttempt?.missionId === journeyDallas10.id || journeyAttempt?.missionId === journeyDallas11.id) &&
    journeyAttempt.status === 'APPROACH')) {
    // Keep high-speed travel between the existing terrain/obstacle checks no
    // larger than 8m, including a thrust allowance. No extra render/network ticks.
    const travelSpeed = velocity.length() + currentAircraft.acceleration * (currentAircraft.boostThrust ?? 1) / currentAircraft.inertia * delta;
    // A 50 ms frame at Firehawk's boosted limit needs 39 such checks.
    const flightSteps = Math.min(39, Math.max(1, Math.ceil(travelSpeed * delta / 8)));
    for (let step = 0; step < flightSteps && !crashed; step += 1) updateFlight(delta / flightSteps);
    flightAdvanced = true;
    // Cumulative for this connection so a skipped packet cannot lose a tap.
    if (!onGround && !crashed && heldActions.has('boost') && !heldActions.has('throttleDown') && !landingAssistActive) boostInputMs += delta * 1000;
    if (!portalInTransit && !guidedTutorialActive && !crashed && challengeModeEnabled) {
      checkCheckpoint();
      updateRunTimer(delta);
    }
  }
  updateIntercity(delta);
  updateRemotePlayers(realDelta);
  updateCombatThreatWarning();
  updateGuidedTutorial();
  if (!portalInTransit) {
    updateCombatTarget(delta);
    audioManager.updateTargetLockSound(serverLockedTargetId,
      !journeyPreflightActive() && combatLockState === 'LOCKED' && lockedTargetId === serverLockedTargetId);
  }
  updateTrainingScreenplay(delta);
  updateAircraftVisuals(delta);
  if (sharpshooterViews.size||pendingSharpshooterCompletion) updateSharpshooterTarget();
  updateFlashEffects(muzzleFlashes, muzzleFlashPool, delta);
  updateFlashEffects(impactFlashes, impactFlashPool, delta);
  updateDestructionEffects(delta);
  const monsterEndingView = monsterView?.timeoutCinematicActive || monsterView?.holdsTimeoutCityView ? monsterView : undefined;
  const streamingPosition = missionDirectedStory && !missionCombatIntroPath?.pursuitIntro ? airplane.position
    : missionAirportHopPresentation && flightLaunchState === 'active' && flightLaunchSkipStartedAt === undefined && performance.now() - flightLaunchStartedAt < 10_500
    ? missionAirportHopPresentation.focus
    : missionCaptureIntroPath && flightLaunchState === 'active' && flightLaunchSkipStartedAt === undefined && performance.now() - flightLaunchStartedAt < missionCaptureIntroPath.sweepMs - 1_000
    ? missionCaptureIntroPath.streamingPosition()
    : missionCombatIntroPath && (flightLaunchState === 'active'||flightLaunchState==='pending'&&(missionCombatIntroPath.arrivalIntro||missionCombatIntroPath.strikingIntro||missionCombatIntroPath.huntingIntro))
    ? (missionCombatIntroPath.arrivalIntro||missionCombatIntroPath.strikingIntro||missionCombatIntroPath.huntingIntro)&&flightLaunchSkipStartedAt!==undefined?airplane.position:missionCombatIntroPath.streamingPosition(flightLaunchState==='pending'?0:Math.max(0,performance.now()-flightLaunchStartedAt-m19StoryOffsetMs))
    : aircraftVictory?.hasCamera ? aircraftVictory.replaying ? aircraftVictory.bulletPosition : aircraftVictory.impactPosition
    : monsterEndingView ? monsterEndingView.timeoutStreamingPosition
    : (transportView?.defeatActive || transportView?.arrivalActive) ? transportView.position : airplane.position;
  if (!portalInTransit && cityWorld.updateWorldStreaming) cityWorld.updateWorldStreaming(streamingPosition, monsterEndingView?.holdsTimeoutCityView ? m19IntroSceneryVelocity : velocity);
  else if(!portalInTransit)updateOsmCityChunks(streamingPosition);
  if(!portalInTransit)cityWorld.updateWorldVisuals?.(delta, monsterEndingView?.holdsTimeoutCityView ? streamingPosition : airplane.position);
  journeyGates?.update(delta);
  // The hidden 3D actor must not consume its opening roar beneath the photos.
  const bossIntroCovered = drBossStoryLaunch && (Boolean(missionStoryAudio || missionDirectedStory)
    || flightLaunchSkipStartedAt !== undefined || audioManager.cinematicStatus().suspended);
  if (!bossIntroCovered) monsterView?.update(delta);
  const monsterBlackout=monsterView?.timeoutBlackoutOpacity??0;
  if (monsterBlackout > 0 || renderer.domElement.style.filter) renderer.domElement.style.filter=monsterBlackout>0?`brightness(${1-monsterBlackout})`:'';
  transportView?.update(delta,camera);
  flightGameRoot.classList.toggle('transport-defeat-cinematic',!!(transportView?.defeatActive || transportView?.arrivalActive || monsterView?.timeoutCinematicActive));
  if(transportView?.defeatActive || transportView?.arrivalActive && !transportView.arrivalShowsPlayer){
    if(!transportHidPlayer){transportPlayerWasVisible=airplane.visible;transportHidPlayer=true;}
    airplane.visible=false;
  }else if(transportHidPlayer){airplane.visible=transportPlayerWasVisible;transportHidPlayer=false;}

  updateTerritoryBorderVisibility(performance.now());
  if(!portalInTransit)ambientTraffic?.update(delta, airplane.position, camera);
  const trackFlight = !portalInTransit && !airAssaultMode && !crashed && runStarted && !visualQaInspectionActive;
  const flightAltitude = trackFlight ? altitudeAboveTerrain() : 0;
  if (trackFlight && !guidedTutorialActive) skyChallenges?.update(delta, airplane.position, roll, flightAltitude, verticalSpeed);
  if (!flightAdvanced || document.hidden || portalInTransit || airAssaultMode || !connectionReady()) stuntCombo?.interruptTurn();
  if (trackFlight) {
    stuntFrame.delta = delta;
    stuntFrame.airborne = !onGround;
    stuntFrame.position = airplane.position;
    stuntFrame.altitude = flightAltitude;
    stuntFrame.speed = currentSpeed;
    stuntFrame.maxSpeed = currentAircraft.maxSpeed;
    stuntFrame.stallSpeed = currentAircraft.stallSpeed;
    stuntFrame.verticalSpeed = verticalSpeed;
    stuntFrame.roll = roll;
    stuntFrame.aircraftType = aircraftType;
    stuntCombo?.update(stuntFrame);
    discoverySystem?.update(delta, airplane.position, flightAltitude, worldTimeOfDay);
    flightRecap.topSpeed = Math.max(flightRecap.topSpeed, currentSpeed);
    flightRecap.maxAltitude = Math.max(flightRecap.maxAltitude, flightAltitude);
  }
  if (!portalInTransit && !crashed && runStarted && !monsterView?.timeoutCinematicActive) updatePlayerInteractions();
  if (!portalInTransit && challengeModeEnabled) updateCheckpointFeedback(delta);
  updateEventVisual();
  cinematicDirector.update(performance.now());
  updateCamera(delta);
  airAssaultUi?.update(camera,airplane);
  transportView?.updateDefeatCamera(camera,delta,airplane,chaseCameraPosition,chaseLookTarget);
  if (monsterEndingView && monsterEndingView === monsterView) {
    monsterEndingView.updateTimeoutCamera(camera, scene.fog instanceof THREE.Fog ? scene.fog : undefined);
    skyDome.position.copy(camera.position);
  }
  portalVisuals?.update(delta,camera,airplane.position,portalInTransit);
  if (crashSequence) {
    const sequence = crashSequence;
    const crash = sequence.update(delta);
    skyDome.position.copy(camera.position);
    transportCrashFlash.style.opacity = String(crash.flash);
    if (crash.blast) showCrashBlast(sequence);
    if (crash.complete && (!journeyMode || journeyAttempt?.attemptId === sequence.attemptId && journeyAttempt.status === 'FAILED')) {
      crashSequence = null;
      transportCrashFlash.style.opacity = '0';
      if (journeyMode && journeyAttempt) {
        if (sequence.surface === 'monster' && monsterView) playMonsterEnding(monsterView, journeyAttempt);
        else showJourneyResult(journeyAttempt);
      }
      else if (crashTrainingResetPending) {
        crashTrainingResetPending = false;
        crashOverlay.classList.remove('hidden');
        tutorialCrashResetTimer = window.setTimeout(() => requestTutorialRunReset('crash'), 350);
      } else if (!skyDuelMode) showFlightEndResult(endTitleElement.textContent || 'CRASHED');
    }
  }
  giantTransportAssetPreview?.update(delta, airplane, !journeyMode, camera);
  updateLockCircle();
  updateMissionCombatIntroIdentityTags();
  transportView?.updateProjectileShots(delta, camera, window.innerHeight);
  updateProjectiles(delta);
  updateWeapons(realDelta);
  updateLocalProjectiles();
  syncAceObjective();
  syncLegendaryObjective();
  syncTransportEscortObjective();
  if (crashed) missionObjectiveGuidance?.hide();
  else if (missionObjective) missionObjectiveGuidance?.update(camera, airplane.position, WORLD_METERS_PER_UNIT,
    !onGround && runStarted, contextualHints.isEnabled(), performance.now(), airplane.rotation.y);
  adPlacementManager.update(camera, delta, airplane, selectedCombatTarget !== null, lockCircleCenterX, lockCircleCenterY, lockCircleRadius);
  navigationTimer += delta;
  progressionHudTimer += delta;
  if (progressionHudTimer >= 1) {
    progressionHudTimer %= 1;
    updateProgressHud();
    updateMissionHud();
  }
  if (navigationTimer >= 0.1) {
    navigationTimer %= 0.1;
    updateFlightHud();
    updatePendingAircraftEquip();
    updateSkyChallengeHud();
    updateDynamicEventHud();
    updateNavigationHud();
    updateEngineAudio();
    if (!journeyPaused && !crashed && runStarted && journeyAttempt?.status === 'RACING' && journeyAttempt.deadlineAt !== null)
      audioManager.playFinalTime(Math.ceil((journeyAttempt.deadlineAt - Date.now() - journeyServerTimeOffset) / 1000), journeyAttempt.attemptId);
  }
  coinTrailView?.update(camera,performance.now());
  if (missionDirectedStory) return;
  const qaRenderStartedAt = stabilityQaTiming ? performance.now() : 0;
  if (stabilityQaTiming) {
    const updateMs = qaRenderStartedAt - qaFrameStartedAt;
    stabilityQaTiming.updateTotalMs += updateMs;
    stabilityQaTiming.updateMaxMs = Math.max(stabilityQaTiming.updateMaxMs, updateMs);
  }
  if ((missionOneIntroPath || missionTwoIntroPath || missionThreeIntroPath || missionFourIntroPath || missionFiveIntroPath || missionSixIntroPath) && flightLaunchState === 'active') {
    // Keep the selected aircraft readable during Golden Gates tours, without advancing
    // its authoritative spawn, gate progress, or countdown position.
    missionOneAircraftPreview.begin(airplane, camera, chaseCameraPosition, chaseLookTarget, missionOnePreviewChaseFov);
    try { renderer.render(scene, camera); }
    finally { missionOneAircraftPreview.end(); }
  } else if(missionCoinHuntIntro&&flightLaunchState==='active'&&performance.now()-flightLaunchStartedAt<9000&&flightLaunchSkipStartedAt===undefined){
    const visible=airplane.visible;airplane.visible=false;
    try {renderer.render(scene,camera);}finally{airplane.visible=visible;}
  } else if (missionSharpshooterIntro && sharpshooterIntroPresentation && flightLaunchState==='active') {
    sharpshooterIntroPresentation.begin(airplane,getCurrentMuzzlePosition,performance.now()-flightLaunchStartedAt);
    for(const view of sharpshooterViews.values())view.beginIntro(camera,window.innerHeight,sharpshooterIntroPresentation.overviewOpacity);
    try {
      sharpshooterIntroPresentation.updateLabels(camera);
      renderer.render(scene,camera);
    }
    finally {
      for(const view of sharpshooterViews.values())view.endIntro();
      sharpshooterIntroPresentation.end(airplane);
    }
  } else if (missionCaptureIntroPath && flightLaunchState === 'active') {
    const wasVisible = airplane.visible;
    // Overview shots show the objective, not a miniature or relocated preview aircraft.
    if (!missionCaptureIntroPath.defense && missionCaptureIntroPath.showsTerritory(performance.now() - flightLaunchStartedAt) && flightLaunchSkipStartedAt === undefined) airplane.visible = false;
    try { renderer.render(scene, camera); }
    finally { airplane.visible = wasVisible; }
  } else if (!renderSkyDuelRunwayIntro()) renderer.render(scene, camera);
  if (stabilityQaTiming) {
    const renderMs = performance.now() - qaRenderStartedAt;
    stabilityQaTiming.renderTotalMs += renderMs;
    stabilityQaTiming.renderMaxMs = Math.max(stabilityQaTiming.renderMaxMs, renderMs);
  }
}

if (stabilityQaMode) {
  const panel = document.createElement('pre');
  panel.className = 'stability-qa-panel';
  document.body.append(panel);
  const wallToggle = document.createElement('button');
  wallToggle.className = 'territory-wall-qa-toggle';
  wallToggle.style.cssText = 'position:fixed;z-index:10000;right:8px;bottom:8px;padding:6px 10px';
  const updateWallToggle = (): void => { wallToggle.textContent = `WALLS ${territoryWallsQaDisabled ? 'OFF' : 'ON'}`; };
  wallToggle.addEventListener('click', () => { territoryWallsQaDisabled = !territoryWallsQaDisabled; territoryBorderRefreshAt = 0; updateWallToggle(); });
  updateWallToggle();
  document.body.append(wallToggle);
  let contextEvents = 0;
  let airborneSince: number | undefined;
  let takeoffSampleIndex = 0;
  let lastVisibilityFailureAt = -Infinity;
  let lastSampleAt = performance.now();
  let lastMaterialSampleAt = -Infinity;
  let materialCount = 0;
  let objectCount = 0;
  let meshCount = 0;
  const takeoffSampleSeconds = [0, 2, 5, 10, 20] as const;
  const report = (): void => {
    const sampleAt = performance.now();
    const fps = Math.round(stabilityQaFrames * 1000 / Math.max(1, sampleAt - lastSampleAt));
    stabilityQaFrames = 0;
    lastSampleAt = sampleAt;
    if (sampleAt - lastMaterialSampleAt >= 5_000) {
      lastMaterialSampleAt = sampleAt;
      const materials = new Set<number>();
      objectCount = 0;
      meshCount = 0;
      scene.traverse((object) => {
        objectCount += 1;
        if (!(object instanceof THREE.Mesh)) return;
        meshCount += 1;
        const used = object.material;
        if (Array.isArray(used)) for (const material of used) materials.add(material.id);
        else materials.add(used.id);
      });
      materialCount = materials.size;
    }
    const stream = cityWorld.getWorldStreamingStats?.();
    const visualCells = cityWorld.getWorldStreamingVisualDebug?.(airplane.position, camera) ?? [];
    const visibleCells = visualCells.filter((cell) => cell.attached && cell.groupVisible && cell.meshVisible > 0);
    const visibleBuildings = visibleCells.reduce((total, cell) => total + cell.buildingMeshes, 0);
    const visibleRoads = visibleCells.reduce((total, cell) => total + cell.roadMeshes, 0);
    const featureRichCells = visualCells.filter((cell) => (cell.source?.buildings ?? 0) + (cell.source?.roads ?? 0) > 0);
    const ambient = ambientTraffic?.getStats() ?? { actors: 0, ambientActors: 0, routeCount: 0, ambientEnabled: false, nearestRoute: Infinity, clouds: 0, storms: 0 };
    const challenges = skyChallenges?.getStats() ?? { gates: 0, active: false };
    const ads = adPlacementManager.getStats();
    const heap = (performance as Performance & { memory?: { usedJSHeapSize: number; totalJSHeapSize: number } }).memory;
    const timingSamples = Math.max(1, stabilityQaTiming?.samples ?? 0);
    const sortedFrameSamples = stabilityQaTiming?.frameSamplesMs.slice().sort((a, b) => a - b) ?? [];
    const timing = stabilityQaTiming ? {
      frameMs: { average: stabilityQaTiming.frameTotalMs / timingSamples, p95: sortedFrameSamples[Math.floor(sortedFrameSamples.length * 0.95)] ?? 0, max: stabilityQaTiming.frameMaxMs },
      updateMs: { average: stabilityQaTiming.updateTotalMs / timingSamples, max: stabilityQaTiming.updateMaxMs },
      renderMs: { average: stabilityQaTiming.renderTotalMs / timingSamples, max: stabilityQaTiming.renderMaxMs },
      spikes: { over50Ms: stabilityQaTiming.over50Ms, over100Ms: stabilityQaTiming.over100Ms, over250Ms: stabilityQaTiming.over250Ms },
    } : undefined;
    const paintOf = (root: THREE.Object3D) => { const colors: Record<string,string> = {}; root.traverse(object => { if(object instanceof THREE.Mesh) for(const material of Array.isArray(object.material)?object.material:[object.material]) if(material.name.startsWith('AC_LIVERY') && 'color' in material) colors[material.name] = (material.color as THREE.Color).getHexString(); }); return colors; };
    const visibleTerritoryMeshes = territoryBorders.flatMap(({ wall }) => wall.visible ? [wall] : []);
    const territoryTriangles = visibleTerritoryMeshes.reduce((total, mesh) => total + (mesh.geometry.index
      ? mesh.geometry.index.count / 3
      : (mesh.geometry.getAttribute('position')?.count ?? 0) / 3), 0);
    const snapshot = {
      tutorial: {active:guidedTutorialActive,step:guidedTutorialStep,crashed},
      cosmetics: {local:paintOf(airplane),remote:[...remotePlayers.values()].filter(player=>!player.isBot).map(player=>({id:player.playerId,paint:paintOf(player.plane)}))},
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      fps,
      materials: materialCount,
      objects: objectCount,
      meshes: meshCount,
      timing,
      chunks: stream?.loaded ?? { near: 0, mid: 0, far: 0 },
      visibleLods: stream?.visible ?? { near: 0, mid: 0, far: 0 },
      desired: stream?.desired ?? { near: 0, mid: 0, far: 0 },
      requested: stream?.requested ?? { near: 0, mid: 0, far: 0 },
      geometryCacheMiB: stream ? `${(stream.loadedBytes / 1048576).toFixed(1)}/${(stream.cacheLimitBytes / 1048576).toFixed(0)}` : 'n/a',
      cacheBytesByLod: stream?.bytesByLod,
      cacheProtectedBytes: stream?.protectedBytes,
      cacheEvictionCandidates: stream?.evictionCandidates,
      cacheDuplicateLodBytes: stream?.duplicateLodBytes ?? 0,
      queuedBuildBytes: stream?.queuedBuildBytes ?? 0,
      queued: stream?.queued ?? 0,
      pending: stream?.pending ?? 0,
      activeFetches: stream?.activeFetches ?? 0,
      queuedBuilds: stream?.queuedBuilds ?? 0,
      abortedFetches: stream?.abortedFetches ?? 0,
      protectedCells: stream?.protectedCells ?? { visible: 0, ahead: 0, immediateFallback: 0 },
      loaded: stream?.loadedChunks ?? 0,
      evicted: stream?.evictedChunks ?? 0,
      discarded: stream?.discardedLoads ?? 0,
      failed: stream?.failedFetches ?? 0,
      missingImmediate: stream?.missingImmediateCells ?? 0,
      fetchMs: stream ? `${stream.averageFetchMs.toFixed(1)}/${stream.maxFetchMs.toFixed(1)}` : 'n/a',
      parseMs: stream ? `${stream.averageParseMs.toFixed(1)}/${stream.maxParseMs.toFixed(1)}` : 'n/a',
      buildMs: stream ? `${stream.averageBuildMs.toFixed(1)}/${stream.maxBuildMs.toFixed(1)} ${stream.maxBuildFilename}` : 'n/a',
      streamSpeed: stream?.speed ?? 0,
      preloadDistance: stream?.preloadDistance ?? 0,
      flight: {
        state: flightState,
        altitude: altitudeAboveTerrain(),
        velocity: { x: velocity.x, y: velocity.y, z: velocity.z },
        cameraFar: camera.far,
        fogNear: scene.fog instanceof THREE.Fog ? scene.fog.near : undefined,
        fogFar: scene.fog instanceof THREE.Fog ? scene.fog.far : undefined,
      },
      visualCells: { nearby: visualCells.length, visible: visibleCells.length, buildingMeshes: visibleBuildings, roadMeshes: visibleRoads, nearest: visualCells[0] },
      projectiles: clientProjectiles.size + predictedProjectiles.size,
      flashes: muzzleFlashes.length + impactFlashes.length,
      debris: destructionEffects.length,
      ambient,
      challengeGates: challenges.gates,
      challengeActive: challenges.active,
      eventObjects: chaosGates.filter((gate) => gate.visible).length + Number(eventCrate.visible),
      ads,
      remoteMeshes: remotePlayers.size,
      realtime: {
        state: stabilityQaSocketState,
        created: stabilityQaSocketsCreated,
        opens: stabilityQaSocketOpens,
        closes: stabilityQaSocketCloses,
        reconnectsScheduled: stabilityQaReconnectsScheduled,
      },
      heapMiB: heap ? `${(heap.usedJSHeapSize / 1048576).toFixed(1)}/${(heap.totalJSHeapSize / 1048576).toFixed(1)}` : 'unavailable',
      contextEvents,
      territoryWalls: {
        enabled: !territoryWallsQaDisabled,
        groups: territoryBorders.length,
        visibleGroups: territoryBorders.filter(({ wall }) => wall.visible).length,
        meshes: territoryBorders.length + 1,
        drawCalls: visibleTerritoryMeshes.length + Number(territoryPulseMesh.visible),
        triangles: territoryTriangles,
      },
    };
    if (stabilityQaTiming) {
      stabilityQaTiming.samples = 0;
      stabilityQaTiming.frameTotalMs = 0;
      stabilityQaTiming.frameMaxMs = 0;
      stabilityQaTiming.frameSamplesMs.length = 0;
      stabilityQaTiming.updateTotalMs = 0;
      stabilityQaTiming.updateMaxMs = 0;
      stabilityQaTiming.renderTotalMs = 0;
      stabilityQaTiming.renderMaxMs = 0;
      stabilityQaTiming.over50Ms = 0;
      stabilityQaTiming.over100Ms = 0;
      stabilityQaTiming.over250Ms = 0;
    }
    panel.textContent = [
      'STABILITY QA · LOCAL ONLY',
      `GPU geo ${snapshot.geometries} · tex ${snapshot.textures} · materials ${snapshot.materials} · calls ${snapshot.calls} · tris ${snapshot.triangles} · FPS ${snapshot.fps}`,
      `frame ms avg/p95/max ${snapshot.timing?.frameMs.average.toFixed(1) ?? 'n/a'}/${snapshot.timing?.frameMs.p95.toFixed(1) ?? 'n/a'}/${snapshot.timing?.frameMs.max.toFixed(1) ?? 'n/a'} · update ${snapshot.timing?.updateMs.average.toFixed(1) ?? 'n/a'}/${snapshot.timing?.updateMs.max.toFixed(1) ?? 'n/a'} · render ${snapshot.timing?.renderMs.average.toFixed(1) ?? 'n/a'}/${snapshot.timing?.renderMs.max.toFixed(1) ?? 'n/a'} · spikes 50/100/250 ${snapshot.timing?.spikes.over50Ms ?? 0}/${snapshot.timing?.spikes.over100Ms ?? 0}/${snapshot.timing?.spikes.over250Ms ?? 0}`,
      `scene objects ${snapshot.objects} · meshes ${snapshot.meshes} · realtime state ${snapshot.realtime.state} · sockets created/open/close/reconnect ${snapshot.realtime.created}/${snapshot.realtime.opens}/${snapshot.realtime.closes}/${snapshot.realtime.reconnectsScheduled}`,
      `player ${Math.round(airplane.position.x)},${Math.round(airplane.position.z)} · speed ${Math.round(snapshot.streamSpeed)} · lookahead ${Math.round(snapshot.preloadDistance)}m · desired N/M/F ${snapshot.desired.near}/${snapshot.desired.mid}/${snapshot.desired.far} · requested ${snapshot.requested.near}/${snapshot.requested.mid}/${snapshot.requested.far}`,
      `state ${snapshot.flight.state} · alt ${Math.round(snapshot.flight.altitude)}m · velocity ${Math.round(snapshot.flight.velocity.x)},${Math.round(snapshot.flight.velocity.y)},${Math.round(snapshot.flight.velocity.z)} · camera/fog ${Math.round(snapshot.flight.cameraFar)}/${Math.round(snapshot.flight.fogNear ?? 0)}-${Math.round(snapshot.flight.fogFar ?? 0)}`,
      `Dallas attached N/M/F ${snapshot.chunks.near}/${snapshot.chunks.mid}/${snapshot.chunks.far} · visible ${snapshot.visibleLods.near}/${snapshot.visibleLods.mid}/${snapshot.visibleLods.far} · geometry cache ${snapshot.geometryCacheMiB} MiB`,
      snapshot.cacheBytesByLod && snapshot.cacheProtectedBytes && snapshot.cacheEvictionCandidates
        ? `cache N/M/F ${snapshot.cacheBytesByLod.near >> 20}/${snapshot.cacheBytesByLod.mid >> 20}/${snapshot.cacheBytesByLod.far >> 20} MiB · protected current/visible/ahead/fallback/handoff/overlap ${Object.values(snapshot.cacheProtectedBytes).map(bytes => (bytes / 1048576).toFixed(1)).join('/')} MiB · candidates ${snapshot.cacheEvictionCandidates.cells}/${(snapshot.cacheEvictionCandidates.bytes / 1048576).toFixed(1)} MiB · duplicate ${(snapshot.cacheDuplicateLodBytes / 1048576).toFixed(1)} MiB · builds ${(snapshot.queuedBuildBytes / 1048576).toFixed(1)} MiB`
        : '',
      `queue ${snapshot.queued} · fetch ${snapshot.activeFetches} · build ${snapshot.queuedBuilds} · pending ${snapshot.pending} · aborted ${snapshot.abortedFetches} · protect V/A/F ${snapshot.protectedCells.visible}/${snapshot.protectedCells.ahead}/${snapshot.protectedCells.immediateFallback} · missing near ${snapshot.missingImmediate}`,
      `loaded ${snapshot.loaded} · evicted ${snapshot.evicted} · stale ${snapshot.discarded} · failed ${snapshot.failed} · fetch ms avg/max ${snapshot.fetchMs} · parse ${snapshot.parseMs} · build ${snapshot.buildMs}`,
      `visible cells ${snapshot.visualCells.visible}/${snapshot.visualCells.nearby} · nearby building meshes ${snapshot.visualCells.buildingMeshes} · roads ${snapshot.visualCells.roadMeshes}${snapshot.visualCells.nearest ? ` · nearest ${snapshot.visualCells.nearest.id}/${snapshot.visualCells.nearest.lod} ${snapshot.visualCells.nearest.lifecycle} visible=${snapshot.visualCells.nearest.groupVisible}/${snapshot.visualCells.nearest.meshVisible} frustum=${snapshot.visualCells.nearest.frustumIntersects}` : ''}`,
      `projectiles ${snapshot.projectiles} · flashes ${snapshot.flashes} · debris ${snapshot.debris} · remotes ${snapshot.remoteMeshes}`,
      `clouds ${snapshot.ambient.clouds} · ambient ${snapshot.ambient.ambientActors}/${snapshot.ambient.routeCount} (${snapshot.ambient.actors} total, ${snapshot.ambient.ambientEnabled ? 'on' : 'off'}, near ${Math.round(snapshot.ambient.nearestRoute)}m) · gates ${snapshot.challengeGates}${snapshot.challengeActive ? ' active' : ''} · event ${snapshot.eventObjects}`,
      `ads ${snapshot.ads.meshes} meshes/${snapshot.ads.materials} materials · heap ${snapshot.heapMiB} MiB · context ${snapshot.contextEvents}`,
      `territory walls ${snapshot.territoryWalls.enabled ? 'ON' : 'OFF'} · groups ${snapshot.territoryWalls.visibleGroups}/${snapshot.territoryWalls.groups} · meshes ${snapshot.territoryWalls.meshes} · calls ${snapshot.territoryWalls.drawCalls} · tris ${snapshot.territoryWalls.triangles}`,
    ].join('\n');
    console.debug('[stabilityqa]', snapshot);
    const now = performance.now();
    if (onGround) {
      airborneSince = undefined;
      takeoffSampleIndex = 0;
    } else {
      airborneSince ??= now;
      const airborneSeconds = (now - airborneSince) / 1000;
      while (takeoffSampleIndex < takeoffSampleSeconds.length && airborneSeconds >= takeoffSampleSeconds[takeoffSampleIndex]) {
        console.info('[DALLAS_TAKEOFF_SAMPLE]', { seconds: takeoffSampleSeconds[takeoffSampleIndex], ...snapshot });
        takeoffSampleIndex += 1;
      }
      if (snapshot.flight.altitude <= 1_524 && featureRichCells.length > 0 && visibleBuildings + visibleRoads === 0 && now - lastVisibilityFailureAt > 5_000) {
        lastVisibilityFailureAt = now;
        console.warn('[DALLAS_VISIBILITY_FAILURE]', {
          state: flightState,
          altitude: snapshot.flight.altitude,
          nearby: featureRichCells.map((cell) => ({ id: cell.id, lod: cell.lod, desiredLod: cell.desiredLod, source: cell.source, attached: cell.attached, visible: cell.groupVisible, meshes: cell.meshVisible })),
        });
      }
    }
  };
  renderer.domElement.addEventListener('webglcontextlost', (event) => {
    contextEvents += 1;
    event.preventDefault();
    console.warn('[stabilityqa] WebGL context lost');
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    contextEvents += 1;
    console.info('[stabilityqa] WebGL context restored');
  });
  window.setInterval(report, 1000);
  report();
}

window.addEventListener('resize', () => {
  resizeRenderer();
  worldMap.resize();
});

async function realtimeSocketUrl(): Promise<URL> {
  const url = await realtimeUrl(flightTab);
  url.searchParams.set(CITY_QUERY_PARAM, cityId);
  url.searchParams.set('flightTab', flightTab);
  if (resumeFlightSession) {
    url.searchParams.set('resume', '1');
    url.searchParams.set('pilotId', connectedPilot ?? persistedPlayer.pilotId);
  }
  if (trainingFlight) url.searchParams.set('training', '1');
  url.searchParams.set('protocol', String(PROTOCOL_VERSION));
  if (syntheticAnalytics) url.searchParams.set('analyticsSession', productAnalyticsSessionId());
  if(new URLSearchParams(location.search).get('newFreeFly')==='1')url.searchParams.set('newFreeFly','1');
  url.searchParams.set('time', worldTimeOfDay);
  if (journeyMode) url.searchParams.set('journeyAttempt', journeyAttemptId);
  if ((launchMode === 'free-fly' || soloExploreMode || skyDuelMode || airAssaultMode) && !trainingRequested) url.searchParams.set(LAUNCH_MODE_PARAM, launchMode);
  if (chaosQaMode) url.searchParams.set('chaosqa', '1');
  return url;
}
// Rendering and input must not depend on the first network round trip. On
// iOS the authoritative session/ticket request uses the native transport; a
// transient failure there is recovered by the normal reconnect path instead
// of rejecting this module and leaving the game root hidden.
let socket!: WebSocket;
const airAssaultUi = airAssaultMode ? new AirAssaultUi({root:flightGameRoot,scene,
  template:enemy=>{const type=enemy.aircraftType ?? 'fighter';const plane=createAirplane(type,true);(plane.userData.airframeRoot as THREE.Group).scale.setScalar(aircraftPresentationScale[type]);Promise.resolve(plane.userData.assetReady).then(()=>applyEquippedLivery(plane,type,enemy.equippedCosmetics ?? {'livery:fighter':'firehawk-inferno'}));return plane;},
  disposeTemplate:disposeAirplaneMaterials,
  send:type=>{if(connectionReady())socket.send(JSON.stringify({type}));},back:()=>{void exitFlightToHub();},replay:()=>{void replaceRealtimeSocket('Air Assault replay');},tone:(remaining, key)=>audioManager.playCountdown(remaining, key),
}) : undefined;
const assaultRemoteIds=new Set<string>();
const skyDuelUi = skyDuelMode ? new SkyDuelUi(flightGameRoot,
  (type, matchId) => { if (!connectionReady()) return false; socket.send(JSON.stringify({ type, ...(matchId ? { matchId } : {}) })); return true; },
  () => { void exitFlightToHub(); },
  () => { void exitFlightToHub(false, true); },
  message => showProgressMessage(message, 1_500),
  flightLaunchAircraft(persistedPlayer.pilotId)) : undefined;
const skyDuelIntroCamera = skyDuelMode ? new THREE.PerspectiveCamera(52, 1, CAMERA_NEAR, CAMERA_BASE_FAR) : undefined;
const skyDuelIntroViewportSize = new THREE.Vector2();
const skyDuelIntroSkyPosition = new THREE.Vector3();
const skyDuelIntroOffset = new THREE.Vector3();
const skyDuelIntroTarget = new THREE.Vector3();

function renderSkyDuelRunwayIntro(): boolean {
  const progress = skyDuelUi?.runwayIntroProgress();
  const countdown = skyDuelUi?.runwayCountdownActive() ?? false;
  const opponent = skyDuelUi ? remotePlayers.get(skyDuelUi.opponentEntityId()) : undefined;
  const visible = progress !== undefined || countdown;
  skyDuelUi?.setRunwayIntroVisible(visible, countdown);
  if (!visible || progress === undefined || !opponent || !airplane.visible || !skyDuelIntroCamera) return false;

  // WebGLRenderer viewport/scissor APIs use CSS pixels and apply pixelRatio internally.
  const size = renderer.getSize(skyDuelIntroViewportSize);
  const leftWidth = Math.floor(size.x / 2);
  skyDuelIntroCamera.aspect = leftWidth / size.y;
  skyDuelIntroCamera.far = camera.far;
  skyDuelIntroCamera.updateProjectionMatrix();
  skyDuelIntroSkyPosition.copy(skyDome.position);
  const remoteAirframe = opponent.plane.userData.airframeRoot as THREE.Group;
  const remoteScale = remoteAirframe.scale.x;
  const remoteAirframeY = remoteAirframe.position.y;
  const remoteVisible = opponent.plane.visible;
  const localVisible = airplane.visible;
  opponent.plane.visible = true;
  const introScale = remoteAirframe.userData.presentationScale as number;
  remoteAirframe.scale.setScalar(introScale);
  const rootClearance = opponent.plane.position.y - aircraftVisualGroundY(opponent.plane.position);
  applyPlaneGroundContact(opponent.plane, rootClearance);
  const sweep = smoothstep01(Math.min(1, progress / 0.8));
  const angle = THREE.MathUtils.lerp(1.35, 0, sweep);
  const opponentDimensions = aircraftPresentationDimensions[opponent.aircraftType];
  const introExtent = Math.max(cameraFrameSize.x, opponentDimensions.span, opponentDimensions.length);
  const introHeight = Math.max(cameraFrameSize.y, opponentDimensions.span * 0.3);
  const radius = Math.max(19, introExtent * 1.7);
  renderer.setScissorTest(true);
  for (const [index, plane] of [airplane, opponent.plane].entries()) {
    airplane.visible = index === 0;
    opponent.plane.visible = index === 1;
    const width = index === 0 ? leftWidth : size.x - leftWidth;
    const x = index === 0 ? 0 : leftWidth;
    skyDuelIntroOffset.set(Math.sin(angle) * radius, Math.max(5, introHeight * 1.1), Math.cos(angle) * radius)
      .applyQuaternion(plane.quaternion).add(plane.position);
    skyDuelIntroTarget.set(0, Math.max(1.4, introHeight * 0.3), 0)
      .applyQuaternion(plane.quaternion).add(plane.position);
    skyDuelIntroCamera.position.copy(skyDuelIntroOffset);
    skyDuelIntroCamera.lookAt(skyDuelIntroTarget);
    skyDuelIntroCamera.updateMatrixWorld();
    skyDome.position.copy(skyDuelIntroCamera.position);
    renderer.setViewport(x, 0, width, size.y);
    renderer.setScissor(x, 0, width, size.y);
    renderer.render(scene, skyDuelIntroCamera);
  }
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, size.x, size.y);
  skyDome.position.copy(skyDuelIntroSkyPosition);
  remoteAirframe.scale.setScalar(remoteScale);
  remoteAirframe.position.y = remoteAirframeY;
  opponent.plane.visible = remoteVisible;
  airplane.visible = localVisible;
  return true;
}
let protocolReady = false;
let protocolBlocked = false;
let reconnectAttempt = 0;
let reconnectTimer: number | undefined;
let networkOnline = navigator.onLine;
let realtimePaused = document.hidden;
let realtimeStopped = false;
let realtimeConnectInFlight = false;
let realtimeGeneration = 0;
let stopConnectivityMonitor: () => void = () => undefined;
const REALTIME_WELCOME_TIMEOUT_MS = 10_000;
let waitingForCapacity = false;
const tabOwnerKey = 'airport-chaos-active-flight-tab';
let sessionPilot: string | undefined;
let connectedPilot: string | undefined;
let resumeFlightSession = false;

// Keep just a document nonce. Suspended tabs may never receive the server's
// replacement close frame. This marker cannot authorize a profile or a flight.
function newerTabOwnsFlight(): boolean {
  if (!connectedPilot) return false;
  try {
    const owner = localStorage.getItem(tabOwnerKey);
    return Boolean(owner && owner !== flightTab);
  } catch { return false; }
}

function setConnectionWarning(visible: boolean): void {
  const show = visible && !protocolBlocked && !realtimeStopped && !realtimePaused && !flightExitPending && !tutorialExitPending;
  if (show) {
    const text = !networkOnline ? 'You’re offline. Check your internet connection.'
      : !connectedPilot || reconnectAttempt >= 3 ? 'Unable to connect. Please try again.'
      : 'Connection lost. Reconnecting…';
    if (connectionStatusElement.textContent !== text) connectionStatusElement.textContent = text;
  }
  connectionStatusElement.classList.toggle('hidden', !show);
  if (show) flightGameRoot.dataset.connectionWarning = connectionStatusElement.textContent ?? '';
  else delete flightGameRoot.dataset.connectionWarning;
}

function clearReconnectTimer(): void {
  window.clearTimeout(reconnectTimer);
  reconnectTimer = undefined;
}

function releaseDisconnectedSeat(): void {
  if (!connectedPilot) return;
  if (!socket || socket.readyState === WebSocket.CLOSED) exitDisconnectedFlight();
  else if (socket.readyState === WebSocket.CLOSING)
    socket.addEventListener('close', exitDisconnectedFlight, { once: true });
}

function closeRealtimeSocket(reason: string): void {
  if (reason === 'Exit flight' || reason === 'Return to hub') releaseDisconnectedSeat();
  ++realtimeGeneration;
  clearReconnectTimer();
  const current = socket;
  if (!current || (current.readyState !== WebSocket.OPEN && current.readyState !== WebSocket.CONNECTING)) return;
  skyDuelUi?.stopMatchmakingAudio();
  try { current.close(1000, reason); } catch { /* a connecting socket will close asynchronously */ }
}

function canConnect(): boolean {
  return !waitingForCapacity && !realtimeStopped && !realtimePaused && networkOnline && !protocolBlocked && !flightExitPending && !tutorialExitPending && !identityTransitionInProgress;
}

async function replaceRealtimeSocket(restartReason?: string): Promise<void> {
  if (restartReason) {
    // A new attempt must retire the old socket even if acquiring its ticket fails.
    resumeFlightSession = false;
    closeRealtimeSocket(restartReason);
  }
  if (!canConnect() || realtimeConnectInFlight) return;
  if (newerTabOwnsFlight()) return stopRejectedConnection(realtimeClose.replaced);
  clearReconnectTimer();
  const generation = ++realtimeGeneration;
  realtimeConnectInFlight = true;
  try {
    if (!sessionPilot) {
      await refreshAccountStatus();
      if (!sessionPilot || generation !== realtimeGeneration || !canConnect()) {
        if (generation === realtimeGeneration) setConnectionWarning(true);
        return;
      }
    }
    const nextUrl = await realtimeSocketUrl();
    if (generation !== realtimeGeneration || !canConnect()) return;
    if (newerTabOwnsFlight()) return stopRejectedConnection(realtimeClose.replaced);
    const replacement = new WebSocket(nextUrl);
    if (stabilityQaMode) {
      stabilityQaSocketsCreated += 1;
      stabilityQaSocketState = replacement.readyState;
    }
    socket = replacement;
    protocolReady = false;
    profileHydrated = false;
    bindSocketEvents(replacement);
  } catch (error) {
    if (generation !== realtimeGeneration || !canConnect()) return;
    if (error instanceof RealtimeServerFull) { void waitForCapacity(error.retryAfterMs); return; }
    if (error instanceof RealtimeSessionExpired) return stopRejectedConnection(realtimeClose.authExpired);
    setConnectionWarning(true);
  } finally {
    realtimeConnectInFlight = false;
    scheduleRealtimeReconnect(generation !== realtimeGeneration);
  }
}

// A full server needs a manual retry. Keep the loaded flight and its exact
// attempt intact, including paused checkpoints, while the player decides.
async function waitForCapacity(delay: number): Promise<void> {
  if (waitingForCapacity || realtimeStopped || flightExitPending) return;
  waitingForCapacity = true;
  clearReconnectTimer();
  setConnectionWarning(false);
  admissionClaimed(); // The rejected socket has no reservation.
  const response = await requestGameplay({ reconnectDelayMs: delay, inFlight: true });
  if (realtimeStopped || flightExitPending) return;
  if (!response) {
    realtimeStopped = true;
    // Do not abandon a mission or consume a checkpoint on Back.
    const url = new URL('/', location.href);
    url.searchParams.set('entry', 'flight-back');
    url.searchParams.set('mode', trainingFlight ? 'training' : launchMode);
    url.searchParams.set('fromCity', cityId);
    if (journeyMode && history.state?.flightMission) url.searchParams.set('mission', history.state.flightMission);
    location.replace(url.href);
    return;
  }
  if (response.status === 401) return stopRejectedConnection(realtimeClose.authExpired);
  waitingForCapacity = false;
  scheduleRealtimeReconnect(true);
}

function scheduleRealtimeReconnect(immediate = false): void {
  if (!canConnect() || realtimeConnectInFlight) return;
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) return;
  if (immediate) clearReconnectTimer();
  if (reconnectTimer !== undefined) return;
  const delay = immediate ? 0 : reconnectDelay(reconnectAttempt++);
  if (stabilityQaMode) stabilityQaReconnectsScheduled += 1;
  reconnectTimer = window.setTimeout(() => {
    reconnectTimer = undefined;
    void replaceRealtimeSocket();
  }, delay);
}
const oauthResult = new URLSearchParams(window.location.search);
if (oauthResult.has('auth')) {
  const provider = (oauthResult.get('provider') ?? 'provider').toUpperCase();
  const outcome = oauthResult.get('auth');
  const notice = outcome === 'success'
    ? `${provider} ${oauthResult.get('linked') === '1' ? 'LINKED' : 'ACCOUNT LOADED'}`
    : outcome === 'collision' ? 'SIGN IN TO YOUR EXISTING ACCOUNT, THEN LINK THIS PROVIDER' : `${provider} SIGN-IN FAILED`;
  try { sessionStorage.setItem('airport-chaos-account-notice', notice); } catch { /* transient notice is optional */ }
  const cleanUrl = new URL(window.location.href);
  cleanUrl.searchParams.delete('auth'); cleanUrl.searchParams.delete('provider'); cleanUrl.searchParams.delete('linked');
  window.history.replaceState(null, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
}
const initialAccountStatus = refreshAccountStatus();
if (oauthResult.get('auth') === 'success') {
  void initialAccountStatus.then(() => { if (clientAccount.state === 'account') audioManager.playSignInResult(true); });
} else if (['failed', 'collision'].includes(oauthResult.get('auth') ?? '')) audioManager.playSignInResult(false);
try {
  const accountNotice = sessionStorage.getItem('airport-chaos-account-notice');
  if (accountNotice) { sessionStorage.removeItem('airport-chaos-account-notice'); window.setTimeout(() => showProgressMessage(accountNotice), 400); }
} catch { /* transient notice is optional */ }

function connectionReady(): boolean {
  return protocolReady && !protocolBlocked && socket?.readyState === WebSocket.OPEN;
}

let journeyPauseDeadlineAt: number | null = null;
let journeyPauseCountdownInterval: number | undefined;
let journeyResumePending = false;
let journeyPauseRequestPendingUntil = 0;

function formatJourneyPauseRemaining(deadlineAt: number): string {
  const seconds = Math.max(0, Math.ceil((deadlineAt - Date.now()) / 1_000));
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function updateJourneyPauseCountdown(): void {
  if (!journeyPaused || journeyPauseDeadlineAt === null) return;
  const remaining = formatJourneyPauseRemaining(journeyPauseDeadlineAt);
  const countdown = pilotMenuOverlayElement.querySelector<HTMLElement>('[data-journey-pause-countdown]');
  if (countdown) countdown.textContent = remaining;
  const resume = pilotMenuOverlayElement.querySelector<HTMLButtonElement>('[data-journey-resume]');
  if (resume) resume.disabled = remaining === '00:00' || !connectionReady() || journeyResumePending;
}

function pauseDeadlineFromServer(pausedAt?: number | null, serverNow?: number): number | undefined {
  return pausedAt != null && Number.isFinite(pausedAt) && serverNow != null && Number.isFinite(serverNow)
    ? Date.now() + Math.max(0, pausedAt + journeyPauseLimitMs - serverNow) : undefined;
}

function setJourneyPaused(paused: boolean, deadlineAt?: number, resumeConfirmed = false): void {
  if (!journeyMode) return;
  if (!paused && journeyPaused && !resumeConfirmed && Date.now() < journeyPauseRequestPendingUntil) return;
  if (paused) journeyPauseRequestPendingUntil = 0;
  const wasPaused = journeyPaused;
  journeyPaused = paused;
  if (paused) stuntCombo?.interruptTurn();
  missionDirectedStory?.setPaused(paused);
  audioManager.setScenePaused(paused);
  if (paused) journeyCombatHeader.setOpponentGuidance('');
  journeyPauseButtonElement.hidden = paused || !journeyPauseSupported || !journeyAttempt ||
    !['READY', 'APPROACH', 'RACING'].includes(journeyAttempt.status);
  if (paused) {
    if (missionStartCountdownStartedAt !== null) missionStartCountdownElement.hidden = true;
    journeyPauseDeadlineAt = Math.min(journeyPauseDeadlineAt ?? Infinity, deadlineAt ?? Date.now() + journeyPauseLimitMs);
    if (journeyPauseCountdownInterval === undefined)
      journeyPauseCountdownInterval = window.setInterval(updateJourneyPauseCountdown, 1_000);
    updateJourneyPauseCountdown();
    clearHeldActions();
    mobileInput.reset();
    boostActive = false;
    if (!document.hidden && journeyAttempt && !pilotMenu.isOpen()) renderPilotMenu(true, 'MISSION');
    updateJourneyPauseCountdown();
  } else {
    if (wasPaused && flightMenuMode === 'single' && pilotMenu.isOpen()) pilotMenu.close(false);
    if (journeyPauseCountdownInterval !== undefined) window.clearInterval(journeyPauseCountdownInterval);
    journeyPauseCountdownInterval = undefined;
    journeyPauseDeadlineAt = null;
    journeyResumePending = false;
    if (wasPaused && missionStartCountdownStartedAt !== null) {
      missionStartCountdownStartedAt = performance.now();
      missionStartCountdownLastSecond = 3;
      missionStartCountdownNumber.textContent = '3';
      missionStartCountdownElement.setAttribute('aria-label', 'Mission starts in 3');
      missionStartCountdownElement.hidden = false;
    } else if (wasPaused && missionStartCountdownPending &&
      (flightLaunchState === 'complete' || flightLaunchState === 'disabled') &&
      !airborneIntroAwaiting && !runwayJourneyIntroAwaiting && !missionStartCountdownWaitingForTransport) {
      beginMissionStartCountdown();
    }
  }
}

function pauseJourney(): void {
  if (!journeyMode || !journeyPauseSupported || !connectionReady() || journeyPaused || flightExitPending || !journeyAttempt ||
    !['READY', 'APPROACH', 'RACING'].includes(journeyAttempt.status)) return;
  journeyPauseRequestPendingUntil = Date.now() + 2_000;
  sendLocalState();
  socket.send(JSON.stringify({ type: 'journeyPause', attemptId: journeyAttemptId }));
  setJourneyPaused(true);
}

bindGameplayTap(journeyPauseButtonElement, () => openPilotMenu('MISSION'));
window.addEventListener('blur', pauseJourney);
window.addEventListener('focus', () => {
  if (journeyPaused && journeyAttempt && !pilotMenu.isOpen()) renderPilotMenu(true, 'MISSION');
  updateJourneyPauseCountdown();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stuntCombo?.interruptTurn();
  if (!document.hidden && journeyPaused && journeyAttempt && !pilotMenu.isOpen()) renderPilotMenu(true, 'MISSION');
  updateJourneyPauseCountdown();
});
function resumeJourney(): void {
  if (!journeyPaused || !connectionReady() || journeyResumePending ||
    journeyPauseDeadlineAt === null || Date.now() >= journeyPauseDeadlineAt) return;
  journeyResumePending = true;
  updateJourneyPauseCountdown();
  socket.send(JSON.stringify({ type: 'journeyResume', attemptId: journeyAttemptId }));
  window.setTimeout(() => {
    journeyResumePending = false;
    updateJourneyPauseCountdown();
  }, 5_000);
}

function returnToHub(): void {
  realtimeStopped = true;
  closeRealtimeSocket('Return to hub');
  window.location.replace(new URL('/', location.href));
}

function stopRejectedConnection(code: number): void {
  if (protocolBlocked || realtimeStopped || flightExitPending || tutorialExitPending) return;
  // An inactive page must never overwrite the current pilot's local cache.
  if (code !== realtimeClose.trainingExpired) {
    beginIdentityTransition();
    window.clearTimeout(progressSaveTimer);
  }
  cancelAdmission();
  protocolBlocked = true;
  protocolReady = false;
  profileHydrated = false;
  cancelPendingFlightLaunch();
  clearTrainingPause();
  setJourneyPaused(false, undefined, true);
  if (pilotMenu.isOpen()) pilotMenu.close(false);
  setConnectionWarning(false);
  closeRealtimeSocket('Session ended');
  let message: string;
  const home = { label: 'HOME', run: returnToHub };
  let action: FlightDialogAction = home;
  switch (code) {
    case realtimeClose.version:
      message = 'A new version of Airport Chaos is available. Refresh to continue.';
      action = { label: 'REFRESH GAME', run: () => location.reload() };
      break;
    case realtimeClose.replaced: message = 'Game opened in another tab.'; break;
    case realtimeClose.pausedElsewhere: message = 'Mission opened on another device.'; break;
    case realtimeClose.missionExpired: message = 'Mission pause expired. Try again.'; break;
    case realtimeClose.trainingEnded: message = 'Training ended. Return home to continue.'; break;
    case realtimeClose.trainingExpired:
      message = 'Training paused too long. Restart training.';
      action = { label: 'RESTART TRAINING', run: () => {
        protocolBlocked = false;
        resumeFlightSession = false;
        scheduleRealtimeReconnect(true);
      } };
      break;
    case realtimeClose.authExpired: message = 'Session expired. Sign in again.'; break;
    case realtimeClose.sessionChanged: message = 'Your account changed. Return home to continue.'; break;
    case realtimeClose.trainingRequired: message = 'Complete training to unlock this mission.'; break;
    case realtimeClose.journeyUnavailable: message = 'Mission unavailable. Return to Journey and try again.'; break;
    case realtimeClose.encounterUnavailable: message = 'Air Assault ended. Start a new flight.'; break;
    case realtimeClose.unsupportedMode: message = 'This game mode is unavailable.'; break;
    default: message = 'Unable to connect. Please try again.';
  }
  showFlightDialog('FLIGHT CONNECTION', message, [action], returnToHub);
}

function blockProtocolConnection(): void {
  stopRejectedConnection(realtimeClose.version);
}

if (chaosQaMode) {
  const panel = document.createElement('aside');
  panel.className = 'chaos-qa-panel';
  panel.innerHTML = `
    <strong>LIVE EVENTS QA</strong>
    <select aria-label="Forced chaos event">
      <option value="mostWanted">MOST WANTED</option>
      <option value="supplyDrop">SUPPLY DROP</option>
      <option value="goldenDrop">GOLDEN DROP</option>
      <option value="skyRush">SKY RUSH</option>
      <option value="stormRisk">STORM RISK ZONE</option>
      <option value="lowAltitudeRisk">LOW-ALTITUDE RISK ZONE</option>
      <option value="highAltitudeRisk">HIGH-ALTITUDE RISK ZONE</option>
      <option value="downtownRisk">DOWNTOWN DANGER ZONE</option>
      <option value="aceIntercept">ACE INTERCEPT</option>
      <option value="vipEscort">VIP ESCORT</option>
      <option value="goldenSkyRun">GOLDEN SKY RUN</option>
      <option value="cityEmergency">CITY EMERGENCY</option>
      <option value="stormLanding">STORM LANDING</option>
      <option value="fogApproach">FOG APPROACH</option>
      <option value="cargoRush">CARGO RUSH</option>
      <option value="soloAirportSprint">SOLO AIRPORT SPRINT</option>
    </select>
    <div><button type="button" data-chaos-qa="start">START</button><button type="button" data-chaos-qa="end">FAIL</button><button type="button" data-chaos-qa="reset">RESET</button></div>`;
  const select = panel.querySelector<HTMLSelectElement>('select')!;
  panel.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-chaos-qa]');
    if (!button || !connectionReady()) return;
    socket.send(JSON.stringify({ type: 'chaosQa', action: button.dataset.chaosQa, qaEvent: select.value }));
  });
  document.body.append(panel);
}
let profileProgressTimer: number | undefined;

function queueProfileProgress(): void {
  if (flightTestMode || !cityRules.progressionEnabled || profileProgressTimer !== undefined) return;
  profileProgressTimer = window.setTimeout(() => {
    profileProgressTimer = undefined;
    if (!localPlayerId || !connectionReady()) return;
    socket.send(JSON.stringify({
      type: 'profileProgress',
      progress: {
        totalDistance,
        successfulLandings: totalSuccessfulLandings,
        discoveries: discoveredLocationsByCity,
      },
    }));
  }, 1000);
}

function applyServerProfile(profile: unknown, rewardId?: string, revision = selectionRevision, equipRequestId?: number, _creditReason?: string, preserveActiveAircraft = false, serverReset = false, receipt?: CreditReceipt): boolean {
  if (!isNetworkProfile(profile) || profile.pilotId !== connectedPilot) return false;
  if (!Number.isSafeInteger(revision) || revision < 0) return false;
  const previousRevision = selectionRevision;
  // A delayed pre-equip profile may acknowledge a reward, but must never
  // restore the previous aircraft (or its older progression snapshot).
  if (revision < selectionRevision) return true;
  const creditUpdate = profileHydrated && profile.pilotId === serverProfile.pilotId
    ? reconcileCreditSnapshot(serverProfile.credits, serverProfile.creditRevision, profile.credits, profile.creditRevision, receipt, seenCreditRewardIds)
    : { accepted: true, toastDelta: 0 };
  if (!creditUpdate.accepted) return true;
  const equipConfirmed = pendingEquip && profile.selectedAircraft === pendingEquip.aircraftType &&
    (equipRequestId === pendingEquip.id || revision > selectionRevision);
  const selectionChanged = profile.selectedAircraft !== aircraftType;
  const selectionChangeAuthorized = !authoritativeSelectionApplied || revision > previousRevision || Boolean(equipConfirmed);
  // Routine rewards/progress share the current selection revision. They may
  // update progression, but can never authorize an aircraft replacement and
  // runway restart. Explicit equips and controlled boundaries increment the
  // revision server-side before sending their profile.
  if (!preserveActiveAircraft && selectionChanged && !selectionChangeAuthorized) {
    if (import.meta.env.DEV) console.warn('[profile-selection-rejected]', {
      previousAircraft: aircraftType, incomingAircraft: profile.selectedAircraft,
      previousRevision, incomingRevision: revision, equipRequestId,
      trialStatus: profile.fighterTrial.status,
      trialRemainingMs: profile.fighterTrial.status === 'active' ? (profile.fighterTrial.expiresAt ?? 0) - Date.now() : undefined,
    });
    return true;
  }
  if (equipConfirmed) {
    audioManager.playCue('27D', { scope: 'ui' }, 'select');
    pendingEquip = undefined;
    hapticsManager.emit('confirmation');
  }
  if (profileHydrated && profile.pilotId === serverProfile.pilotId) {
    emitConfirmedProfileRewardFeedback(hapticsManager, serverProfile, profile, _creditReason);
  }
  selectionRevision = revision;
  authoritativeSelectionApplied = true;
  serverProfile = profile;
  paintPlayerAircraft(profile.cosmetics.equipped);
  activeMissionAttemptId = profileActiveMissionAttempt(profile)?.attemptId;
  refreshTerritoryBorders();
  updateMissionHud();
  profileHydrated = true;
  if (clientAccount.state === 'account' || !profile.legacyImportPending || pendingImport?.pilotId !== profile.pilotId) setPendingImport(undefined);
  persistedPlayer.serverBacked = true;
  persistedPlayer.pilotId = profile.pilotId;
  persistedPlayer.selectedAircraft = profile.selectedAircraft;
  credits = profile.credits;
  skyTokens = profile.skyTokens ?? 0;
  updateProgressHud();
  if (creditUpdate.toastDelta > 0 && creditUpdate.rewardId) {
    seenCreditRewardIds.add(creditUpdate.rewardId);
    if (seenCreditRewardIds.size > 256) seenCreditRewardIds.delete(seenCreditRewardIds.values().next().value!);
    queueRewardFeedback(creditUpdate.toastDelta);
    document.querySelector('#hud-credits')!.classList.remove('earned');
    void creditsElement.offsetWidth;
    document.querySelector('#hud-credits')!.classList.add('earned');
  }
  totalDistance = profile.totalDistance;
  totalSuccessfulLandings = profile.successfulLandings;
  displayName = profile.pilotName;
  identityTransitionInProgress = false;
  updateAuthHudControl();
  // Discovery progress is monotonic. A reward response can precede the
  // debounced progress upload; do not erase locally completed discoveries.
  for (const city of ['milwaukee', 'dallas'] as const) {
    discoveredLocationsByCity[city] = [...new Set([...(discoveredLocationsByCity[city] ?? []), ...(profile.discoveries[city] ?? [])])];
  }
  discoveredLocationIds.clear();
  for (const id of discoveredLocationsByCity[cityId] ?? []) discoveredLocationIds.add(id);
  discoverySystem?.hydrate(discoveredLocationIds);
  if (!flightTestMode && !preserveActiveAircraft && profile.selectedAircraft !== aircraftType) applyServerSelectedAircraft(profile.selectedAircraft, true, !serverReset);
  if (waitingForAuthoritativeAircraft) {
    airplane.visible = true;
    waitingForAuthoritativeAircraft = false;
  }
  updatePendingAircraftEquip();
  if (aircraftGarage.isOpen()) aircraftGarage.updateProfile({
    credits: profile.credits,
    skyTokens: profile.skyTokens,
    selectedAircraft: profile.selectedAircraft,
    unlockedAircraft: profile.unlockedAircraft,
    economyVersion: profile.economyVersion,
    aircraftEntitlements: profile.aircraftEntitlements,
    testerCodeEnabled: profile.testerCodeEnabled,
    firehawkTrialEnabled: profile.firehawkTrialEnabled,
    fighterTrial: profile.fighterTrial,
    cosmetics: profile.cosmetics,
  });
  if (visibleRecap && !flightRecapElement.hidden) showFlightRecap(visibleRecap.title, visibleRecap.landing, false);
  if (flightEndResultActive) showFlightEndResult(endTitleElement.textContent || 'CRASHED');
  savePlayerProgress();
  return true;
}

function openWorldSelector(): void {
  pilotMenu.close();
  clearHeldActions();
  boostActive = false;
  window.dispatchEvent(new Event('airport-chaos-open-city-selector'));
}
let flightExitPending = false;
function requestFlightExit(openFirehawkGarage = false): void {
  if (flightExitPending) return;
  if (soloExploreMode) {
    void exitFlightToHub(openFirehawkGarage);
    return;
  }
  if (skyDuelMode) {
    if (skyDuelUi?.hasReservedMatch() || skyDuelUi?.hasPracticeMatch()) {
      showFlightDialog('Forfeit match?', skyDuelUi.hasReservedMatch()
        ? 'Leaving after the battle starts loses your 500-Credit entry.'
        : 'Leave AI practice? No Credits are at stake.', [
        { label: 'STAY', secondary: true, run: () => undefined },
        { label: 'FORFEIT MATCH', destructive: true, run: () => {
          if (connectionReady()) socket.send(JSON.stringify({ type: 'skyDuelSurrender' }));
          void exitFlightToHub();
        } },
      ]);
    } else void exitFlightToHub();
    return;
  }
  if (journeyMode&&journeyAttempt?.missionId===journeyDallasCoinHunt01.id&&['APPROACH','RACING'].includes(journeyAttempt.status)) {
    showFlightDialog('END BONUS ROUND?', 'Collect your earned Credits now and finish this bonus round? This ends your one-time reward, even with 0 Credits.', [
      {label:'KEEP FLYING',secondary:true,run:()=>undefined},
      {label:'COLLECT & EXIT',run:()=>{void exitFlightToHub(false,true);}},
    ]);return;
  }
  if (journeyMode) {
    showFlightDialog('Exit mission?', 'You’ll lose progress from this attempt and return to Mission Journey.', [
      { label: 'STAY', secondary: true, run: () => undefined },
      { label: 'EXIT TO JOURNEY', destructive: true, run: () => { void exitFlightToHub(false, true); } },
    ]);
    return;
  }
  if (guidedTutorialActive) {
    showFlightDialog('Exit training?', 'Return to the Pilot Hub?', [
      { label: 'STAY', secondary: true, run: () => undefined },
      { label: 'EXIT TO HUB', destructive: true, run: () => { void endTrainingAndNavigate('hub'); } },
    ]);
    return;
  }
  const activeMission = soloExploreMode ? undefined : profileActiveMissionAttempt(serverProfile);
  const hasActiveProgress = Boolean(activeMission || activeContract);
  showFlightDialog('Exit flight?', hasActiveProgress ? 'Current mission progress will be abandoned.' : 'Return to the Pilot Hub?', [
    { label: 'STAY', secondary: true, run: () => undefined },
    { label: 'EXIT TO HUB', destructive: true, run: () => { void exitFlightToHub(openFirehawkGarage); } },
  ]);
}
async function exitFlightToHub(openFirehawkGarage = false, returnToJourney = false, continued = false): Promise<void> {
  if (flightExitPending) return;
  flightExitPending = true;
  if (continued) await missionCollection.finished;
  cancelAdmission();
  if (drBossStoryLaunch) abortFlightLaunchCinematic();
  resetCrashPresentation();
  pendingTransportResultId=null;
  flightGameRoot.classList.remove('transport-defeat-cinematic');
  championshipLandingIntentPending = undefined;
  let completedJourneyExit = returnToJourney && journeyMode && journeyAttempt?.status === 'COMPLETED';
  closeFlightDialog();
  if (returnToJourney && journeyMode && journeyAttempt && ['READY', 'APPROACH', 'RACING'].includes(journeyAttempt.status)) {
    try {
      const exitResponse=await apiFetch(apiUrl(`/api/journey/dallas/${journeyAttempt.missionId.replace('journey-dallas-', 'mission-')}/abandon`), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ attemptId: journeyAttemptId }),
      });
      if(!exitResponse.ok)throw new Error('Cash-out unavailable');
      if(journeyAttempt.missionId===journeyDallasCoinHunt01.id){
        const result=await exitResponse.json() as {attempt?:JourneyAttemptState};
        if(result.attempt?.attemptId!==journeyAttemptId||result.attempt.status!=='COMPLETED')throw new Error('Cash-out incomplete');
        missionReward.accept(result.attempt);
        journeyAttempt=result.attempt;completedJourneyExit=true;
      }
    } catch {
      if(journeyAttempt.missionId===journeyDallasCoinHunt01.id){flightExitPending=false;resumeRealtime();showProgressMessage('Unable to finish bonus round. Please try again.');return;}
    }
  }
  const activeMission = soloExploreMode ? undefined : profileActiveMissionAttempt(serverProfile);
  if (activeMission && !flightTestMode) {
    const missionCityId = profileActiveMissionCity(serverProfile);
    try {
      const pilot = flightPilotGuard();
      const updated = await updateFlightProfile({ abandonMission: { cityId: missionCityId, expectedAttemptId: activeMission.attemptId } }, pilot);
      if (!pilot.current()) throw new Error('PILOT CHANGED');
      if (!updated) {
        // The server may have finished/abandoned this attempt between the menu
        // check and the POST. Only leave if the same authenticated profile now
        // confirms that no mission remains active; never assume a failed POST
        // succeeded or accept a replacement guest profile after a session loss.
        const latestResponse = await apiFetch(apiUrl('/api/profile'), { cache: 'no-store' });
        const latest = latestResponse.ok ? await latestResponse.json() : undefined;
        if (!isNetworkProfile(latest) || !pilot.accepts(latest) || profileActiveMissionAttempt(latest)) {
          throw new Error('Mission could not be left');
        }
      }
    } catch {
      flightExitPending = false;
      resumeRealtime();
      showProgressMessage('SERVER REQUIRED TO EXIT ACTIVE MISSION');
      return;
    }
  }
  if (soloExploreMode) { worldPreparationAbort?.abort(); portalWindStop?.(); }
  clearHeldActions();
  mobileInput.reset();
  resetCameraPointers();
  boostActive = false;
  activeContract = null;
  cinematicDirector.dispose();
  if (pilotMenu.isOpen()) pilotMenu.close(false);
  realtimeStopped = true;
  clearReconnectTimer();
  releaseDisconnectedSeat();
  if (socket && socket.readyState !== WebSocket.CLOSED) {
    const closingSocket = socket;
    const closed = completedJourneyExit || soloExploreMode ? undefined : new Promise<boolean>((resolve) => {
      const timeout = window.setTimeout(() => resolve(false), 3_000);
      closingSocket.addEventListener('close', () => { window.clearTimeout(timeout); resolve(true); }, { once: true });
    });
    try { closingSocket.close(1000, 'Exit flight'); } catch { /* close result is checked below */ }
    // Solo exploration has no match/mission settlement to await. Suspended iOS
    // sockets may never deliver close; initiate cleanup without trapping the pilot.
    // Completed Journey results are already committed by the server.
    if (closed && !await closed) {
      realtimeStopped = false;
      flightExitPending = false;
      resumeRealtime();
      showProgressMessage('COULD NOT END FLIGHT SESSION · TRY AGAIN');
      return;
    }
  }
  savePlayerProgress(true);
  if (openFirehawkGarage) {
    try { sessionStorage.setItem('airport-chaos-open-firehawk-garage', '1'); } catch { /* navigation still succeeds */ }
  }
  const url = new URL(window.location.href);
  url.searchParams.delete(CITY_QUERY_PARAM);
  url.searchParams.delete('time');
  url.searchParams.delete('training');
  url.searchParams.delete('journeyAttempt');
  url.searchParams.delete(LAUNCH_MODE_PARAM);
  url.searchParams.delete('newFreeFly');
  if (soloExploreMode) { url.searchParams.delete('entry'); url.searchParams.delete('journeyReceipt'); }
  if (returnToJourney) {
    url.searchParams.set('entry', 'journey');
    if (journeyAttempt?.status === 'COMPLETED') {
      url.searchParams.set('journeyReceipt', journeyAttemptId);
      const reward = missionReward.returning(journeyAttemptId, continued);
      storeJourneyRewardReceipt(journeyAttemptId, persistedPlayer.pilotId, reward.credits,
        journeyAttempt.missionId === journeyDallas19.id ? journeyAttempt.missionId : undefined, reward.aircraft);
    }
  } else if (skyDuelMode) url.searchParams.set('entry', 'multiplayer');
  missionObjectiveGuidance?.dispose();
  skyDuelUi?.dispose();
  airAssaultUi?.dispose();
  audioManager.setGameplayAudio(false);
  audioManager.resetGameplayAudio();
  clearDallasFinale();
  monsterView?.dispose(); monsterView = undefined;
  transportView?.dispose();transportView=undefined;transportViewAttemptId='';
  missionIntroSkip.hidden = true;
  // Capacitor's root has no pathname: a relative empty URL reloads the flight.
  // A completed flight cannot resume. Replace its history entry so WebKit
  // need not keep the entire game document in its back/forward cache.
  window.location.replace(url.href);
}

async function retryJourneyMission(): Promise<void> {
  if(journeyAttempt?.missionId===journeyDallasCoinHunt01.id)return;
  if (!journeyMode || !journeyAttempt || journeyAttempt.status === 'COMPLETED') return;
  const retryButton = journeyResultElement.querySelector<HTMLButtonElement>('[data-journey-primary]')!;
  if (retryButton.disabled) return;
  retryButton.disabled = true;
  try {
    const response = await requestGameplay({
      url: apiUrl(`/api/journey/dallas/${journeyAttempt.missionId.replace('journey-dallas-', 'mission-')}/launch`),
      init: { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }, inFlight: true,
    });
    if (!response) return;
    if (!response.ok) throw new Error('Retry was not authorized');
    const result = await response.json() as { attempt?: { attemptId?: string } };
    if (!result.attempt?.attemptId) throw new Error('Retry attempt was missing');
    audioManager.resetGameplayAudio();
    resetCrashPresentation();
    latestMonsterState = undefined;
    journeyAttemptId = result.attempt.attemptId;
    championshipLandingIntentPending = undefined;
    const url = new URL(window.location.href);
    url.searchParams.set('journeyAttempt', journeyAttemptId);
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    journeyGates?.setProgress(0, journeyAttempt.missionId === journeyDallas01.id || journeyAttempt.missionId === journeyDallas02.id || journeyAttempt.missionId === journeyDallas03.id || journeyAttempt.missionId === journeyDallas04.id || journeyAttempt.missionId === journeyDallas05.id || journeyAttempt.missionId === journeyDallas06.id || journeyAttempt.missionId === journeyDallas20.id || journeyAttempt.missionId === journeyDallas24.id);
    missionObjective = null;
    missionObjectiveGuidance?.setObjective(null);
    journeyGateClearedUntil = 0;
    elevatorDepartureTurnSide = null;
    elevatorDepartureAttemptId = null;
    clearFlightLaunchPresentation();
    monsterView?.dispose(); monsterView = undefined;
    transportView?.dispose();transportView=undefined;transportViewAttemptId='';
    missionIntroSkip.hidden = true;
    monsterBossHud.classList.add('hidden');
    coinTrailView?.dispose();coinTrailView=undefined;coinObjectiveIndex=-1;
    journeyAttempt = null;
    applyMissionFocus(null);
    journeyResultElement.classList.add('hidden');
    cancelMissionStartCountdown();
    missionStartCountdownPending = true;
    flightLaunchWelcomeHandled = false;
    flightLaunchState = 'pending';
    airborneIntroAwaiting = true;
    flightGameRoot.classList.add('launch-cinematic-pending');
    document.body.classList.add('launch-cinematic-pending');
    restartGame(false);
    runStarted = false;
    void audioManager.prepareFlightAudio();
    await replaceRealtimeSocket('Journey retry');
    updateJourneyHud();
  } catch {
    cancelAdmission();
    showProgressMessage('MISSION RETRY UNAVAILABLE · CHECK CONNECTION');
  } finally {
    retryButton.disabled = false;
  }
}
window.addEventListener('airport-chaos-city-exit', (event) => {
  if(soloExploreMode){return;}
  clearProjectileVisuals();
  clearCombatTarget();
  const destination = (event as CustomEvent<{ cityId: CityId; timePreset: CityTimeOfDay;intercity?:boolean;practiceSuggestion?:boolean }>).detail;
  const activeMission = profileActiveMissionAttempt(serverProfile);
  const confirmationRequired = !destination.intercity && (Boolean(activeMission) || !destination.practiceSuggestion);
  if (confirmationRequired&&!window.confirm(activeMission ? 'Change city? Your active mission will end.' : 'Leave this flight and change city?')) return;
  if (activeMission && connectionReady()) socket.send(JSON.stringify({
    type: 'missionAbandon', missionCityId: profileActiveMissionCity(serverProfile), expectedAttemptId: activeMission.attemptId,
  }));
  // Cities is an explicit route transition, never a Garage action. Close any
  // independent overlay first because the Garage is shared with the start UI.
  aircraftGarage.close();
  pilotMenu.close();
  cinematicDirector.dispose();
  if (worldMap.isOpen()) worldMap.setOpen(false);
  skyChallenges?.dispose();
  ambientTraffic?.dispose();
  navigationBeacons.dispose(scene);
  stopWorldSponsorship();
  adPlacementManager.dispose(scene);
  cityWorld.disposeWorldStreaming?.();
  realtimeStopped = true;
  closeRealtimeSocket('Change city');
  const url = new URL(window.location.href);
  url.searchParams.set(CITY_QUERY_PARAM, cityPublicSlugs[destination.cityId]);
  url.searchParams.set('time', resolveCityTimePreset(getCity(destination.cityId)!, destination.timePreset));
  window.location.replace(url.href);
});

function sendLocalState(introHandshake = false): void {
  // Local-only inspection presets are camera routes, not authoritative movement.
  if (visualQaInspectionActive) return;
  if (freeFlyRespawnPending || journeyPaused || trainingPaused || !localPlayerId || !connectionReady()) return;
  if (!introHandshake && (missionStartCountdownPending || missionStartCountdownStartedAt !== null)) return;
  if (!introHandshake && (airborneIntroAwaiting || runwayJourneyIntroAwaiting || (missionOneIntroPath || missionTwoIntroPath || missionThreeIntroPath || missionFourIntroPath || missionFiveIntroPath || missionSixIntroPath || missionCoinHuntIntro || missionSharpshooterIntro || missionAirportHopIntro || missionCaptureIntroPath || missionCombatIntroPath) && flightLaunchState === 'active')) return;
  socket.send(
    JSON.stringify({
      type: 'state',
      stateSequence: ++clientStateSequence,
      trialControlsReady: soloExploreMode && serverProfile.fighterTrial.status === 'pending' &&
        !introHandshake && !launchCinematicBlocksInput() ? true : undefined,
      position: { x: airplane.position.x, y: airplane.position.y, z: airplane.position.z },
      rotation: { x: airplane.rotation.x, y: airplane.rotation.y, z: airplane.rotation.z },
      aircraftType,
      cityId,
      boostActive,
      ...(boostInputMs > 0 ? { boostInputMs: Math.round(boostInputMs) } : {}),
    }),
  );
  const pending=tutorialLandingIntentPending;
  const now=performance.now();
  if(pending&&guidedTutorialActive&&(trainingSlides.currentStep()==='landing'||guidedTutorialStep==='landing')&&onGround&&!crashed&&
    pending.attempts<4&&now-pending.lastSentAt>=150&&sendLandingIntent(pending.airport,pending.quality)){
    pending.attempts+=1;pending.lastSentAt=now;
  }
  const championshipPending = championshipLandingIntentPending;
  if (championshipPending && journeyAttempt?.attemptId === championshipPending.attemptId &&
    (journeyAttempt.missionId === journeyDallasAirportHop01.id || journeyAttempt.phase === 'LANDING' || journeyAttempt.missionId === journeyDallas24.id && journeyAttempt.legendaryPhase === 'LANDING') &&
    onGround && !crashed && championshipPending.attempts < 6 &&
    now - championshipPending.lastSentAt >= 150 && sendLandingIntent(championshipPending.airport, championshipPending.quality)) {
    championshipPending.attempts += 1;
    championshipPending.lastSentAt = now;
  }
}

function sendPlayerUpdate(): void {
  if (!localPlayerId || !connectionReady()) return;
  socket.send(JSON.stringify({ type: 'player', displayName }));
}

function createClientShotId(): string {
  clientShotSequence += 1;
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${localPlayerId ?? 'local'}-${performance.now().toFixed(2)}-${clientShotSequence}`;
}

function sendFireIntent(): boolean {
  if (!localPlayerId || localLifeState !== 'alive' || !connectionReady() || transportView?.defeatActive || transportView?.arrivalActive) return false;
  projectileOrigin.copy(transportReticleOrigin);
  projectileDirection.copy(combatAimForward);
  if (soloExploreMode) {
    // Cosmetic local ballistics only: no network fire intent, collisions, damage or rewards.
    spawnMuzzleFeedback(projectileOrigin, projectileDirection, createClientShotId());
    playFireSound();
    return true;
  }
  const componentAttempt = journeyAttempt;
  const componentLock = componentAttempt?.status==='RACING' &&
    performance.now()-serverAimReceivedAt<=500 && serverLockedTargetId===serverAimTargetId &&
    transportLockParts(componentAttempt.missionId).some(side=>serverLockedTargetId===`transport:${componentAttempt.attemptId}:${side}`);
  const bullseyeLock=(componentAttempt && journeySharpshooterMission(componentAttempt.missionId))&&combatLockState==='LOCKED'&&
    serverLockedTargetId===serverAimTargetId&&performance.now()-serverAimReceivedAt<=500&&serverLockedTargetId?.startsWith(`bullseye:${componentAttempt.attemptId}:`);
  const monsterLock=componentAttempt&&isMonsterJourneyMission(componentAttempt.missionId)&&
    (componentAttempt.missionId===journeyDallas23.id||componentAttempt.missionId===journeyDallas19.id)&&
    componentAttempt.status==='RACING'&&combatLockState==='LOCKED'&&performance.now()-serverAimReceivedAt<=500&&
    serverLockedTargetId===serverAimTargetId&&serverLockedTargetId===`monster:${componentAttempt.attemptId}`;
  const targetId = selectedCombatTarget?.locked ? selectedCombatTarget.remote.playerId : componentLock||bullseyeLock||monsterLock ? serverLockedTargetId ?? undefined : undefined;
  const clientShotId = createClientShotId();
  if (combatQaElement) combatQaDetail = `shot: ${targetId ? `assisted → ${targetId.slice(0, 8)}` : 'ballistic'}`;
  try {
    socket.send(JSON.stringify({
      type: 'fire', targetId, clientShotId,
      aimSample: visualAimToId ? combatShotAimSample(visualAimFromId, visualAimToId, visualAimBlend) : undefined,
      transform: {
        position: { x: airplane.position.x, y: airplane.position.y, z: airplane.position.z },
        rotation: { x: airplane.rotation.x, y: airplane.rotation.y, z: airplane.rotation.z },
        aircraftType,
      },
    }));
  } catch {
    return false;
  }
  firedSinceWelcome = true;
  const showFullFlight = combatLockState === 'LOCKED' && componentAttempt?.missionId !== journeyDallas25.id;
  spawnMuzzleFeedback(projectileOrigin, projectileDirection, clientShotId, targetId, showFullFlight);
  playFireSound();
  return true;
}

function sendRespawn(): void {
  if(airAssaultMode)return;
  if (!localPlayerId || !connectionReady()) return;
  socket.send(JSON.stringify({ type: 'respawn' }));
}

function bindSocketEvents(boundSocket: WebSocket): void {
const currentSocket = () => boundSocket === socket && boundSocket.readyState === WebSocket.OPEN &&
  !protocolBlocked && !realtimeStopped && !identityTransitionInProgress;
const welcomeTimeout = window.setTimeout(() => {
  if (boundSocket !== socket || protocolBlocked || realtimeStopped || realtimePaused || !networkOnline) return;
  protocolReady = false;
  profileHydrated = false;
  setConnectionWarning(true);
  closeRealtimeSocket('Realtime handshake timed out');
  scheduleRealtimeReconnect();
}, REALTIME_WELCOME_TIMEOUT_MS);

boundSocket.addEventListener('open', () => {
  if (stabilityQaMode) {
    stabilityQaSocketOpens += 1;
    if (boundSocket === socket) stabilityQaSocketState = boundSocket.readyState;
  }
  /* Welcome packet completes protocol verification. */
});

let capacityRejected = false;
let messageChain = Promise.resolve();
boundSocket.addEventListener('message', event => {
  if (boundSocket !== socket || capacityRejected || protocolBlocked || realtimeStopped || identityTransitionInProgress) return;
  let message: ServerMessage;
  try {
    message = JSON.parse(event.data) as ServerMessage;
  } catch {
    blockProtocolConnection();
    return;
  }
  // Capture the handshake refusal before a proxied close can race the async queue.
  if (message?.type === 'serverFull') {
    if (!protocolReady && message.code === 'SERVER_FULL') {
      capacityRejected = true;
      window.clearTimeout(welcomeTimeout);
      if (boundSocket.readyState === WebSocket.OPEN) boundSocket.close(realtimeClose.serverFull, message.code);
      void waitForCapacity(Number.isSafeInteger(message.retryAfterMs) ? Math.max(5000, message.retryAfterMs) : 5000);
    }
    return;
  }
  messageChain = messageChain.then(() => handleServerMessage(message)).catch(error => {
    if (import.meta.env.DEV) console.error('Flight message failed', error);
    if (currentSocket() && (!protocolReady || portalInTransit)) {
      closeRealtimeSocket('Flight preparation interrupted');
      setConnectionWarning(true);
      scheduleRealtimeReconnect();
    }
  });
});
async function handleServerMessage(message: ServerMessage): Promise<void> {
  if (!currentSocket()) return;
  if(message.type==='airAssault'){
    if(!airAssaultMode)return;
    if (airAssaultUi?.state?.id !== message.id) {
      for (const heart of message.hearts) {
        setHeartCooldown(heart.id, 0);
        repairHeartCooldownUntil.delete(heart.id);
      }
      repairBeaconGroup.visible = true;
    }
    if (message.phase === 'finished') audioManager.playResult(message.result === 'full' || message.result === 'survival', 'assault:' + message.id);
    airAssaultUi?.handle(message);
    const active=message.phase==='active'?message.enemies.filter(e=>e.phase==='takeoff'||e.phase==='combat'):[];
    const ids=new Set(active.map(e=>e.id));for(const id of assaultRemoteIds)if(!ids.has(id)){removeRemotePlayer(id);assaultRemoteIds.delete(id);}
    for (const enemy of active) {
      updateRemotePlayer({playerId:enemy.id,position:enemy.position,rotation:enemy.rotation,aircraftType:enemy.aircraftType ?? 'fighter',hunterFlight:enemy.phase==='combat',velocity:enemy.velocity,serverNow:message.serverNow,cityId,isBot:true,lifeState:'alive',displayName:`${enemy.tier.toUpperCase()} ENEMY`,health:enemy.health,maxHealth:enemy.maxHealth,equippedCosmetics:enemy.equippedCosmetics ?? {'livery:fighter':'firehawk-inferno'}});
      const remote = remotePlayers.get(enemy.id);
      if (remote) remote.takeoffFlaps = enemy.phase === 'takeoff';
      assaultRemoteIds.add(enemy.id);
    }
    applyLocalHull(message.health,message.maxHealth);updateHealthDisplay();
    for(const heart of message.hearts){const remaining=Math.max(0,heart.cooldownUntil-message.serverNow);if(remaining>0&&!repairHeartCooldownUntil.has(heart.id))setHeartCooldown(heart.id,remaining);}
    if(message.phase==='finished'){clearProjectileVisuals();clearCombatTarget();repairBeaconGroup.visible=false;}
    return;
  }
  if (message.type === 'protocolMismatch') {
    blockProtocolConnection();
    return;
  }
  if (message.type === 'journeyUnavailable') {
    cancelPendingFlightLaunch();
    applyMissionFocus(null);
    journeyGates?.setProgress(0, false);
    missionObjective = null;
    missionObjectiveGuidance?.setObjective(null);
    // The following close code selects the single, actionable dialog.
    return;
  }
  if (message.type === 'monsterState') {
    if (((journeyAttempt?.missionId===journeyDallas19.id||journeyAttempt?.missionId===journeyDallas25.id||journeyAttempt?.missionId===journeyDallas21.id||journeyAttempt?.missionId===journeyDallas22.id||journeyAttempt?.missionId===journeyDallas23.id)||journeyAttempt?.missionId===journeyDallas20.id) && journeyAttempt.attemptId === message.attemptId) {
      latestMonsterState = message;
      if (journeyAttempt.status === 'RACING' && !journeyPreflightActive()) {
        for (const cue of message.fireballAudio ?? []) {
          const options = { ...positionedCue(cue.position), eventKey: cue.id };
          audioManager.playRegisteredEvent(cue.type === 'release' ? '10' : '11', options);
        }
      }
      monsterView?.setState(message);
      if((journeyAttempt.missionId===journeyDallas23.id||journeyAttempt.missionId===journeyDallas19.id)&&journeyHudObjective)
        setMissionInstructions(journeyHudObjective,missionJourneyDetails.find(mission=>mission.id===journeyAttempt?.missionId)!.description.split('\n').map(line=>`• ${line}`).join('\n'));
      else if(journeyAttempt.missionId===journeyDallas25.id&&journeyHudObjective)journeyHudObjective.textContent=m19MissionObjective;
      else if(message.titan?.ability&&['WARNING','WINDUP'].includes(message.titan.ability.stage)&&journeyHudObjective){const names:Record<string,string>={'energy-beam':'CRIMSON CORE BEAM','fireball-barrage':'ENERGY BOLT BARRAGE','hand-strike':'METEOR PUNCH','ground-smash':'GROUND BREAKER','charging-rampage':'TITAN CHARGE','roaring-shockwave':'GORILLA ROAR','two-hand-clap':'TITAN CLAP'};journeyHudObjective.textContent=`DODGE · ${(journeyAttempt.missionId===journeyDallas20.id||journeyAttempt.missionId===journeyDallas21.id||journeyAttempt.missionId===journeyDallas22.id||journeyAttempt.missionId===journeyDallas23.id||journeyAttempt.missionId===journeyDallas19.id)?(message.titan.ability.id==='fireball-barrage'?'ENERGY SHOT':message.titan.ability.id==='charging-rampage'?'TITAN CHARGE':'PUNCH'):names[message.titan.ability.id]??message.titan.ability.id.toUpperCase()}`;}
      else if(journeyHudObjective)journeyHudObjective.textContent=(journeyAttempt.missionId===journeyDallas20.id||journeyAttempt.missionId===journeyDallas21.id||journeyAttempt.missionId===journeyDallas22.id||journeyAttempt.missionId===journeyDallas23.id||journeyAttempt.missionId===journeyDallas19.id)?'DEFEAT THE MONSTER':'DESTROY THE MONSTER';
      if (missionObjective?.id === `${message.attemptId}:monster`)
        missionObjective.position.set(message.x, message.y + ((journeyAttempt?.missionId===journeyDallas19.id||journeyAttempt?.missionId===journeyDallas25.id||journeyAttempt?.missionId===journeyDallas21.id||journeyAttempt?.missionId===journeyDallas22.id||journeyAttempt?.missionId===journeyDallas23.id||journeyAttempt?.missionId===journeyDallas20.id)?ashenWarlordModel.height*(journeyAttempt?.missionId===journeyDallas19.id?pursuitWarlord.finalSizeScale:1):journeyDallas19.monster.height) * .6, message.z);
    }
    return;
  }
  if (message.type === 'monsterFinal') {
    if (((journeyAttempt?.missionId===journeyDallas19.id||journeyAttempt?.missionId===journeyDallas25.id||journeyAttempt?.missionId===journeyDallas21.id||journeyAttempt?.missionId===journeyDallas22.id||journeyAttempt?.missionId===journeyDallas23.id)||journeyAttempt?.missionId===journeyDallas20.id) && journeyAttempt.attemptId === message.attemptId) {
      if(message.kind!=='timeout'||!crashed)monsterView?.finish(message.kind);
      if (message.kind === 'timeout') audioManager.playTone(95, 0.5, 'sawtooth', 0.16, 35, 0, 'impacts');
    }
    return;
  }
  if(message.type==='transportState'){
    if(message.attemptId===journeyAttemptId && (journeyAttempt?.missionId===journeyDallas07.id || journeyAttempt?.missionId===journeyDallas08.id || journeyAttempt?.missionId===journeyDallas09.id || journeyAttempt?.missionId===journeyDallas10.id || journeyAttempt?.missionId===journeyDallas11.id || journeyAttempt?.missionId===journeyDallas12.id)){
      const view = transportView;
      const shot = pendingAssistedHit(message.hitShotId);
      const projectile = message.hitShotId ? clientProjectiles.get(message.hitShotId) : undefined;
      const impact = message.hitPosition;
      view?.setState(message, (shot || projectile && impact) ? () => {
        const onImpact = (contact?: THREE.Vector3) => view.showHit(contact ?? impact);
        if (shot) {
          shot.onImpact = onImpact;
          if (impact) {
            const { x, y, z, yaw, roll, scale, velocity } = message.pose;
            const localPoint = new THREE.Vector3(impact.x - x, impact.y - y, impact.z - z)
              .applyEuler(new THREE.Euler(0, -yaw, -roll, 'ZXY')).divideScalar(scale ?? transportTuning.scale);
            setAssistedImpact(shot, view.root, velocity, localPoint);
          }
        }
        else if (projectile && impact) {
          finishProjectileAtImpact(projectile, impact);
          projectile.onImpact = onImpact;
        }
      } : undefined);
      if (!transportMissionHasLiveTarget(journeyAttempt)) { syncTransportEscortObjective();return; }
      const fortressSide=journeyAttempt?.missionId===journeyDallas11.id || journeyAttempt?.missionId===journeyDallas12.id
        ? transportView?.updateFortressTarget(airplane.position,airplane.rotation.y,airplane.quaternion,serverAimTargetId) : undefined;
      const objectiveId=`${journeyAttemptId}:${fortressSide??'transport'}`;
      missionObjective={id:objectiveId,label:fortressSide?fortressSide==='core'?'ENGINE':`${fortressSide.toUpperCase()} WING`
        :journeyTransportLabel(journeyAttempt?.missionId),dock:skyChallengeElement,
        position:fortressSide?transportView!.fortressTargetPosition:transportView?.position??new THREE.Vector3(message.pose.x,message.pose.y,message.pose.z),
        radius:fortressSide?(fortressSide==='core'?journeyDallas11.coreRadius:2.4)*transportTuning.scale:24*transportScaleForMission(journeyAttempt?.missionId)};
    missionObjectiveGuidance?.setObjective(missionObjective);
    }return;
  }
  if (message.type === 'transportFinal') {
    if (message.attemptId !== journeyAttemptId || !transportView) return;
    const shot = message.finishingShot;
    if (message.kind === 'defeat' && shot && localPlayerId) {
      const targetId = `transport:${message.attemptId}`;
      const ending = new AircraftVictory(message.attemptId, targetId, localPlayerId,
        { enemyAircraft: 'cargo', enemyLivery: '', fromGameplayCamera: true });
      ending.recordProjectile({ projectileId: shot.id, ownerId: localPlayerId, position: shot.origin, speed: shot.speed });
      ending.recordFatalHit({ playerId: targetId, shooterId: localPlayerId, health: 0, impactId: shot.id, impactPosition: shot.impact });
      if (ending.hasReplay && ending.confirmDestruction({ playerId: targetId, killerId: localPlayerId,
        cause: 'combat', position: shot.pose }, shot.pose.yaw, undefined, undefined, true) &&
        transportView.holdForFinishingShot(shot.pose)) {
        playAircraftVictory(ending, undefined, transportView);
        return;
      }
    }
    transportView.finish(message.kind);
    return;
  }
  if (message.type === 'transportCollision') {
    if (message.attemptId !== journeyAttemptId || !(journeyAttempt?.status==='RACING'||journeyAttempt?.status==='FAILED'&&journeyAttempt.failureReason==='CRASHED') || transportCollisionAttemptId === message.attemptId) return;
    transportCollisionAttemptId = message.attemptId;
    beginCrashPresentation('transport');
    if(crashSequence)journeyResultElement.classList.add('hidden');
    localLifeState = 'destroyed';
    health = 0;
    updateHealthDisplay(true);
    endRun('CRASHED', 'AIRCRAFT DESTROYED', false);
    return;
  }
  if (message.type === 'journeyAttempt') {
    if (!journeyMode || message.attempt.attemptId !== journeyAttemptId) return;
    if (message.attempt.missionId === journeyDallas13.id && message.attempt.firstContactSupported !== true) {
      blockProtocolConnection();
      return;
    }
    if (message.attempt.missionId === journeyDallas14.id && message.attempt.surpriseAttackSupported !== true) {
      blockProtocolConnection();
      return;
    }
    const previousAttempt = journeyAttempt;
    if(dallasFinaleAttemptId&&dallasFinaleAttemptId!==message.attempt.attemptId)clearDallasFinale();
    const previousGate = journeyAttempt?.gateIndex ?? 0;
    const preserveSharpshooterImpact=journeySharpshooterMission(message.attempt.missionId)&&
      message.attempt.status==='COMPLETED'&&previousAttempt?.attemptId===message.attempt.attemptId;
    const preserveBossImpact=message.attempt.missionId===journeyDallas23.id&&message.attempt.status==='COMPLETED'&&
      previousAttempt?.attemptId===message.attempt.attemptId&&monsterView;
    if (previousAttempt?.attemptId !== message.attempt.attemptId || ['FAILED','COMPLETED','ABANDONED'].includes(message.attempt.status)) {
      if(!preserveSharpshooterImpact&&!preserveBossImpact)clearProjectileVisuals();
      clearCombatTarget();
    }
    if (previousAttempt?.status === 'FAILED' && message.attempt.status === 'RACING') {
      resetCrashPresentation();
      monsterView?.dispose(); monsterView = undefined;
      transportView?.dispose(); transportView = undefined; transportViewAttemptId = '';
      if (!journeyAdRecoveryPending(message.attempt)) journeyResultElement.classList.add('hidden');
    }
    if (message.attempt.status === 'COMPLETED') missionReward.accept(message.attempt);
    journeyAttempt = message.attempt;
    flightGameRoot.classList.toggle('coin-hunt-active',message.attempt.missionId===journeyDallasCoinHunt01.id);
    if(message.attempt.missionId===journeyDallasCoinHunt01.id && message.attempt.coinHunt && !['FAILED','ABANDONED'].includes(message.attempt.status)){
      coinTrailView??=new CollectibleTrailView(scene,document.querySelector<HTMLElement>('#unified-flight-hud')!);
      coinTrailView.setState(message.attempt.coinHunt,previousAttempt?.attemptId!==message.attempt.attemptId,camera, () => {
        const collected = message.attempt.coinHunt?.collected ?? 0;
        audioManager.playCue('23A', { rate: 1 + Math.min(10, collected) * .025 }, 'checkpoint');
      });
      coinTrailView.mesh.visible=message.attempt.status!=='COMPLETED';
      updateCoinObjective();
    }else {coinTrailView?.dispose();coinTrailView=undefined;coinObjectiveIndex=-1;}

    if ((message.attempt.missionId !== journeyDallas13.id && message.attempt.missionId !== journeyDallas14.id && !journeyCrossfireMission(message.attempt.missionId) && message.attempt.missionId !== journeyDallas17.id && message.attempt.missionId !== journeyDallas18.id && message.attempt.missionId !== journeyDallas08.id && message.attempt.missionId !== journeyDallas09.id && message.attempt.missionId !== journeyDallas10.id && message.attempt.missionId !== journeyDallas12.id && message.attempt.missionId !== journeyDallas07.id && message.attempt.missionId !== journeyDallas11.id) || ['FAILED','ABANDONED'].includes(message.attempt.status) ||
      aircraftVictory && aircraftVictory.attemptId !== message.attempt.attemptId ||
      aircraftVictoryCandidates.length > 0 && aircraftVictoryCandidates[0]!.attemptId !== message.attempt.attemptId) {
      clearAircraftVictoryReplay();
      aircraftVictory = null;
      aircraftVictoryQueue.length = 0;
      aircraftVictoryTransport = undefined;
      aircraftVictoryCandidates.length = 0;
      flightGameRoot.classList.remove('aircraft-victory-active');
      transportCrashFlash.style.opacity = '0';
    }
    if ((message.attempt.missionId === journeyDallas08.id || message.attempt.missionId === journeyDallas09.id || message.attempt.missionId === journeyDallas10.id || message.attempt.missionId === journeyDallas12.id) && localPlayerId && ['APPROACH','RACING'].includes(message.attempt.status)) {
      const mission = message.attempt.missionId === journeyDallas12.id ? journeyDallas12 : message.attempt.missionId === journeyDallas10.id ? journeyDallas10 : message.attempt.missionId === journeyDallas09.id ? journeyDallas09 : journeyDallas08;
      const ids = [message.attempt.targetId,message.attempt.secondaryTargetId,message.attempt.rearGuardThirdId,message.attempt.rearGuardFourthId];
      for (const [index,id] of ids.slice(0,mission.escortAircraft.length).entries()) {
        if (!id || aircraftVictoryCandidates.some(ending=>ending.targetId===id)) continue;
        aircraftVictoryCandidates.push(new AircraftVictory(message.attempt.attemptId,id,localPlayerId,{
          enemyAircraft:mission.escortAircraft[index]!,enemyLivery:mission.escortLiveries[index]!,fromGameplayCamera:true,
        }));
      }
    }
    if ((message.attempt.missionId === journeyDallas08.id || message.attempt.missionId === journeyDallas09.id || message.attempt.missionId === journeyDallas10.id || message.attempt.missionId === journeyDallas12.id) && message.attempt.status === 'COMPLETED' &&
        previousAttempt?.attemptId === message.attempt.attemptId && previousAttempt.monsterHealth === 0 &&
        (message.attempt.missionId !== journeyDallas12.id || previousAttempt.fortressLeftHealth === 0 && previousAttempt.fortressRightHealth === 0)) {
      const requiredKills = message.attempt.missionId === journeyDallas10.id ? 15 : message.attempt.missionId === journeyDallas09.id ? 7 : 3;
      const kills = previousAttempt.rearGuardKills ?? 0;
      const ids = [message.attempt.targetId,message.attempt.secondaryTargetId,message.attempt.rearGuardThirdId,message.attempt.rearGuardFourthId];
      const finalEscort = ids.find((id,index)=>id && !(kills & (1<<index)) && (kills | (1<<index)) === requiredKills);
      const finalEnding = aircraftVictoryCandidates.find(ending => ending.targetId === finalEscort);
      if (finalEnding && aircraftVictory?.pending) finalEnding.confirmSuccess();
      else if (finalEnding) aircraftVictory = finalEnding;
    }
    if ((message.attempt.missionId === journeyDallas13.id || message.attempt.missionId === journeyDallas14.id || Boolean(journeyCrossfireMission(message.attempt.missionId)) || message.attempt.missionId === journeyDallas17.id || message.attempt.missionId === journeyDallas18.id) && message.attempt.missionId!==journeyDallasMostWantedSurvival01.id && message.attempt.targetId && localPlayerId &&
      !['FAILED','ABANDONED'].includes(message.attempt.status) && !aircraftVictory &&
      !aircraftVictoryCandidates.some(ending => ending.targetId === message.attempt.targetId)) {
      const mission = Boolean(journeyCrossfireMission(message.attempt.missionId)) ? {enemyAircraft: journeyCrossfireMission(message.attempt.missionId)!.enemies[0]!.aircraft, enemyLivery: journeyCrossfireMission(message.attempt.missionId)!.enemies[0]!.livery, fromGameplayCamera:message.attempt.missionId===journeyDallasTwinHunters01.id}
        : message.attempt.missionId === journeyDallas18.id ? {...journeyDallas18,fromGameplayCamera:true} : message.attempt.missionId === journeyDallas17.id ? {...journeyDallas17,fromGameplayCamera:true} : message.attempt.missionId === journeyDallas14.id ? journeyDallas14 : journeyDallas13;
      aircraftVictory = new AircraftVictory(message.attempt.attemptId, message.attempt.targetId, localPlayerId, mission);
      aircraftVictoryCandidates.push(aircraftVictory);
    }
    if ((Boolean(journeyCrossfireMission(message.attempt.missionId)) || message.attempt.missionId === journeyDallas17.id || message.attempt.missionId === journeyDallas18.id) && message.attempt.missionId!==journeyDallasMostWantedSurvival01.id && localPlayerId &&
        !['FAILED', 'ABANDONED'].includes(message.attempt.status)) {
      const mission = message.attempt.missionId === journeyDallas18.id ? journeyDallas18 : message.attempt.missionId === journeyDallas17.id ? journeyDallas17 : journeyCrossfireMission(message.attempt.missionId)!;
      const ids = [message.attempt.targetId,message.attempt.secondaryTargetId,...(mission === journeyDallas17 || mission === journeyDallas18 ? [message.attempt.rearGuardThirdId] : []),...(mission === journeyDallas18 ? [message.attempt.rearGuardFourthId] : [])];
      for (const [index, id] of ids.entries()) {
        if (!id || aircraftVictoryCandidates.some(ending => ending.targetId === id)) continue;
        const enemy = mission.enemies[index]!;
        aircraftVictoryCandidates.push(new AircraftVictory(message.attempt.attemptId, id, localPlayerId,
          {enemyAircraft: enemy.aircraft, enemyLivery: enemy.livery, fromGameplayCamera: true}));
      }
      if (message.attempt.status === 'COMPLETED') {
        const kills = previousAttempt?.crossfireKills ?? 0;
        const finalTarget = ids.find((id,index) => id && !(kills & (1 << index)));
        const finalEnding = aircraftVictoryCandidates.find(ending => ending.targetId === finalTarget);
        if (finalEnding && aircraftVictory?.pending) finalEnding.confirmSuccess();
        else if (finalEnding) aircraftVictory = finalEnding;
      }
    }

    if (previousAttempt?.attemptId === message.attempt.attemptId) {
      const attempt = message.attempt;
      const victory = attempt.status === 'COMPLETED';
      const active = attempt.status === 'RACING';
      if (attempt.missionId === journeyDallasCapture01.id) {
        presentSingleTerritoryCaptureAudio(previousAttempt, attempt);
      } else if (active || victory) {
        for (const territory of attempt.captureTerritories ?? [])
          presentTerritoryAudio(previousAttempt.captureTerritories?.find(item => item.id === territory.id),
            territory, attempt.attemptId + ':' + territory.id, victory,
            attempt.missionId === journeyDallasTerritoryDefense01.id || attempt.missionId === journeyDallasCaptureThree01.id ||
            attempt.missionId === journeyDallasTerritoryHold01.id);
      }

      if (active && (attempt.airportHopStage ?? 0) > (previousAttempt.airportHopStage ?? 0))
        audioManager.playCue('20B', { eventKey: attempt.attemptId + ':' + attempt.airportHopStage }, 'checkpoint');
      if (active && attempt.invaderInside && !previousAttempt.invaderInside) audioManager.playWarning('incoming', 'territory-danger');
      if (active && attempt.invaderInside === false && previousAttempt.invaderInside === true)
        audioManager.stopTerritoryWarning();
    }
    if (previousAttempt?.missionId !== message.attempt.missionId) {
      const missionNumber = journeyMissionSlot(message.attempt.missionId);
      setLocalTimePreset(missionTimePreset(missionNumber));
    }
    if (escortHudAttemptId !== message.attempt.attemptId) {
      escortHudAttemptId = message.attempt.attemptId;
      escortHudHealth.fill(null);
      escortHudHitPoints.fill(null);
      escortHudAircraft.fill(null);
    }
    if ((message.attempt.missionId === journeyDallas11.id || message.attempt.missionId === journeyDallas12.id) && message.attempt.status === 'RACING' &&
        message.attempt.fortressLeftHealth === 0 && message.attempt.fortressRightHealth === 0 &&
        previousAttempt?.attemptId === message.attempt.attemptId &&
        (previousAttempt.fortressLeftHealth !== 0 || previousAttempt.fortressRightHealth !== 0)) {
      const key = `${message.attempt.attemptId}:core-exposed`;
      audioManager.playCue('20B', { eventKey: key }, 'checkpoint');
      hapticsManager.emit('checkpoint', key);
    }
    setJourneyPaused(['READY', 'APPROACH', 'RACING'].includes(message.attempt.status) && message.attempt.pausedAt != null,
      pauseDeadlineFromServer(message.attempt.pausedAt, message.serverNow));
    if((message.attempt.missionId===journeyDallas07.id || message.attempt.missionId===journeyDallas08.id || message.attempt.missionId===journeyDallas09.id || message.attempt.missionId===journeyDallas10.id || message.attempt.missionId===journeyDallas11.id || message.attempt.missionId===journeyDallas12.id) && ['APPROACH','RACING'].includes(message.attempt.status)){
      if((!transportView || transportViewAttemptId!==message.attempt.attemptId) &&
        (message.attempt.status==='APPROACH' || transportMissionHasLiveTarget(message.attempt))){
        missionIntroSkip.hidden=true;
        clearMissionCombatIntroAircraft();
        transportView?.dispose();const view=new GiantIncomingView(scene,getTerrainHeight,message.attempt.missionId===journeyDallas10.id || message.attempt.missionId===journeyDallas11.id || message.attempt.missionId===journeyDallas12.id,message.attempt.missionId===journeyDallas11.id || message.attempt.missionId===journeyDallas12.id,message.attempt.missionId);transportView=view;transportViewAttemptId=message.attempt.attemptId;
        const arrivalEscortMission = message.attempt.missionId === journeyDallas12.id ? journeyDallas12 : message.attempt.missionId === journeyDallas10.id ? journeyDallas10
          : message.attempt.missionId === journeyDallas09.id ? journeyDallas09 : null;
        const arrivalEscorts = message.attempt.status !== 'APPROACH' ? [] : arrivalEscortMission
          ? arrivalEscortMission.escortAircraft.slice(0, message.attempt.missionId===journeyDallas10.id?4:message.attempt.missionId===journeyDallas09.id?3:2).map((type, index) => {
            const escort = createAirplane(type, true);
            applyReinforcementEscortPaint(escort, type, arrivalEscortMission.escortScale, { [`livery:${type}`]: arrivalEscortMission.escortLiveries[index]! });
            return escort;
          })
          : message.attempt.missionId === journeyDallas08.id
            ? journeyDallas08.escortAircraft.map((type, index) => {
              const escort = createAirplane(type, true);
              applyReinforcementEscortPaint(escort, type, journeyDallas08.escortScale, { [`livery:${type}`]: journeyDallas08.escortLiveries[index]! });
              return escort;
            }) : [];
        missionStartCountdownWaitingForTransport = missionStartCountdownPending && message.attempt.status === 'APPROACH';
        view.onCrashImpact=()=>audioManager.playEnemyDestroyed();view.onHit=()=>{showHitMarker();audioManager.playEnemyHit();};view.onWarning=()=>{if(!audioManager.playWarning())audioManager.playTone(500,.25,'triangle',.08,300,0,'weapons');};
        Promise.allSettled([view.ready, ...arrivalEscorts.map(escort => escort.userData.assetReady as Promise<unknown>)]).then(async results=>{
          if (results[0]?.status === 'rejected') throw results[0].reason;
          if(transportView!==view||journeyAttempt?.attemptId!==message.attempt.attemptId)return;
          if(journeyAttempt.status==='APPROACH'){
            clearHeldActions();boostActive=false;audioManager.playTone(440,.5,'triangle',.08,220,0,'impacts');
            const escortTypes = arrivalEscortMission?.escortAircraft ?? journeyDallas08.escortAircraft;
            arrivalEscorts.forEach((escort, index) => {
              const type = escortTypes[index]!;
              const name = `${aircraftDisplayName(type).toUpperCase()} ESCORT${message.attempt.missionId === journeyDallas08.id ? ` ${index + 1}` : ''}`;
              addMissionIntroIdentityTag(escort, type, undefined, name,
                message.attempt.missionId === journeyDallas08.id ? 'BLUEJAY ESCORT' : 'ESCORT', Math.floor(index / 2));
            });
            const arrival=view.beginArrival(arrivalEscorts, message.attempt.missionId === journeyDallas12.id ? 'ARMORED GIANT PLANE & TWO ESCORTS' : message.attempt.missionId === journeyDallas11.id ? 'ARMORED GIANT PLANE' : message.attempt.missionId === journeyDallas10.id ? 'GIANT PLANE & FOUR ESCORTS' : message.attempt.missionId === journeyDallas09.id ? 'GIANT PLANE & THREE ESCORTS' : message.attempt.missionId === journeyDallas08.id ? 'GIANT PLANE & TWO ESCORTS' : undefined, message.attempt.missionId);
            missionIntroSkip.hidden=false;
            await arrival;
            if(transportView===view){missionIntroSkip.hidden=true;clearMissionCombatIntroAircraft();}
          }
          if(transportView===view){missionStartCountdownWaitingForTransport=false;beginMissionStartCountdown();}
          if(transportView===view&&journeyAttempt?.attemptId===message.attempt.attemptId&&journeyAttempt.status==='APPROACH'&&connectionReady())socket.send(JSON.stringify({type:'transportReady',attemptId:message.attempt.attemptId}));
        }).catch(error=>{console.error('Transport asset loading failed', import.meta.env.DEV ? error : undefined);showProgressMessage('Transport could not load. Return to Journey and retry.');})
          .finally(() => arrivalEscorts.forEach(escort => { scene.remove(escort); disposeAirplaneMaterials(escort); }));
      }
    }else if(transportView && message.attempt.missionId!==journeyDallas07.id && message.attempt.missionId!==journeyDallas08.id && message.attempt.missionId!==journeyDallas09.id && message.attempt.missionId!==journeyDallas10.id && message.attempt.missionId!==journeyDallas11.id && message.attempt.missionId!==journeyDallas12.id){transportView.dispose();transportView=undefined;transportViewAttemptId='';missionIntroSkip.hidden=true;}
    // A destroyed armored giant ends its own screenplay even while escorts remain.
    // Reapplying authoritative state also restores this after a reconnect.
    if (message.attempt.missionId===journeyDallas12.id && message.attempt.status==='RACING' &&
        message.attempt.monsterHealth===0 && message.attempt.fortressLeftHealth===0 && message.attempt.fortressRightHealth===0)
      transportView?.finish('defeat');
    if((message.attempt.missionId===journeyDallas07.id || message.attempt.missionId===journeyDallas08.id || message.attempt.missionId===journeyDallas09.id || message.attempt.missionId===journeyDallas10.id || message.attempt.missionId===journeyDallas11.id || message.attempt.missionId===journeyDallas12.id) && ['COMPLETED','FAILED','ABANDONED'].includes(message.attempt.status)){
      missionIntroSkip.hidden=true;
      transportView?.finish(message.attempt.status==='COMPLETED'?'defeat':'timeout');
    }

    if (((message.attempt.missionId===journeyDallas19.id||message.attempt.missionId===journeyDallas25.id||message.attempt.missionId===journeyDallas21.id||message.attempt.missionId===journeyDallas22.id||message.attempt.missionId===journeyDallas23.id)||message.attempt.missionId===journeyDallas20.id) &&
      (message.attempt.status === 'APPROACH' || message.attempt.status === 'RACING')) {
      if (!monsterView) {
        monsterView = new MonsterArrivalView(scene,
          getTerrainHeight(journeyDallas19.monster.x, journeyDallas19.monster.z),
          getTerrainHeight(M19_DOWNTOWN.x, M19_DOWNTOWN.z), camera, undefined, getTerrainHeight, () => renderer.domElement.height,ashenWarlordModel,message.attempt.missionId===journeyDallas25.id,(message.attempt.missionId===journeyDallas20.id||message.attempt.missionId===journeyDallas21.id||message.attempt.missionId===journeyDallas22.id||message.attempt.missionId===journeyDallas23.id||message.attempt.missionId===journeyDallas19.id),(message.attempt.missionId===journeyDallas21.id||message.attempt.missionId===journeyDallas22.id||message.attempt.missionId===journeyDallas23.id||message.attempt.missionId===journeyDallas19.id),(message.attempt.missionId===journeyDallas23.id||message.attempt.missionId===journeyDallas19.id),(message.attempt.missionId===journeyDallas19.id||message.attempt.missionId===journeyDallas23.id),message.attempt.missionId===journeyDallas23.id,obstacleBounds);
        titanAssetsReady = false;
        const view = monsterView;
        const id = message.attempt.attemptId;
        void view.ready.then(() => {
          if (monsterView !== view || journeyAttempt?.attemptId !== id || flightExitPending) return;
          titanAssetsReady = true;
          beginMissionStartCountdown();
        }, () => handleMonsterLoadFailure(id, view));
        monsterView.onCasting=()=>audioManager.playMonster('charge');
        const liveMonster = () => journeyAttempt?.status === 'RACING' && !journeyPreflightActive();
        const drBossContinuation = () => drBossStoryLaunch && flightLaunchSkipStartedAt === undefined
          && flightLaunchState === 'active' && !missionStoryAudio && !missionDirectedStory;
        monsterView.onRoar = (gain) => audioManager.playRegisteredEvent('13',
          liveMonster() ? positionedCue(latestMonsterState) : { scope: 'cinematic', gain });
        monsterView.onFootfall = () => {
          const state = latestMonsterState;
          const continuation = drBossContinuation();
          const running = continuation || state?.titan?.locomotion === 'run' || state?.titan?.locomotion === 'charge';
          const options = liveMonster() ? positionedCue(state) : { scope: 'cinematic' };
          audioManager.playRegisteredEvent('14', { ...options, ...(running ? { rate: 1.1, gain: .78 } : {}) });
        };
        monsterView.onLandingSound=()=>audioManager.playMonster('landing');
        const m1Victory = message.attempt.missionId === journeyDallas23.id;
        const drBoss = m1Victory || message.attempt.missionId === journeyDallas19.id;
        monsterView.onDefeatSound = () => {
          if (m1Victory) {
            clearProjectileVisuals();
            clearHeldActions();
            mobileInput.reset();
          }
          audioManager.playRegisteredEvent('15', { eventKey: message.attempt.attemptId, scope: 'result', rate: 1 });
        };
        monsterView.onAbilitySound=(id)=>audioManager.playMonster(id.includes('beam')?'beam':id.includes('clap')?'clap':id.includes('shockwave')?'shockwave':id.includes('smash')?'smash':'attack');
        if (!drBoss) monsterView.onWarning = () => audioManager.playMonster('growl');
        monsterView.onProjectile = position => {
          if (!position || liveMonster())
            audioManager.playRegisteredEvent('10', position ? positionedCue(position) : { scope: 'cinematic', rate: 1 });
        };
        monsterView.onFireballImpact = (eventKey, position) => {
          if (liveMonster()) audioManager.playRegisteredEvent('11', { ...positionedCue(position), eventKey });
        };
        monsterView.onTimeoutVolleyImpact = () => audioManager.playRegisteredEvent('11', { scope: 'cinematic', rate: 1 });
        monsterView.onHit = position => {
          showHitMarker();
          audioManager.playRegisteredEvent('12', positionedCue(position));
        };
        monsterView.onDestruction = () => {
          if (drBossContinuation()) audioManager.playRegisteredEvent('11',
            { scope: 'cinematic', rate: 1, eventKey: message.attempt.attemptId + ':intro-volley' });
          else if (!drBoss) audioManager.playMonster('smash');
        };
      }
    } else if (monsterView && (((message.attempt.missionId!==journeyDallas19.id&&message.attempt.missionId!==journeyDallas25.id&&message.attempt.missionId!==journeyDallas21.id&&message.attempt.missionId!==journeyDallas22.id&&message.attempt.missionId!==journeyDallas23.id)&&message.attempt.missionId!==journeyDallas20.id) ||
      message.attempt.status === 'READY')) { monsterView.dispose(); monsterView = undefined; }
    if (message.attempt.status === 'COMPLETED' || message.attempt.status === 'FAILED' || message.attempt.status === 'ABANDONED' ||
      championshipLandingIntentPending?.attemptId !== message.attempt.attemptId) championshipLandingIntentPending = undefined;
    applyMissionFocus(journeyAttempt);
    if(journeyCompetitiveCaptureMission(message.attempt.missionId)){
      refreshTerritoryBorders();
      const stage=message.attempt.captureStage??0;
      if(previousAttempt?.attemptId!==message.attempt.attemptId||stage!==(previousAttempt.captureStage??0)){
        refreshTerritoryBorders();const target=journeyCaptureTerritoryId(message.attempt.missionId,stage);if(target)pulseTerritoryBoundary(target);
      }
    }
    if (message.attempt.missionId === journeyDallas14.id && message.attempt.ambushWarningAt !== undefined &&
      message.attempt.ambushWarningAt !== previousAttempt?.ambushWarningAt) {
      hapticsManager.emit('confirmation', `${message.attempt.attemptId}:ambush`);
    }
    if (message.attempt.missionId === journeyDallas09.id && previousAttempt?.attemptId === message.attempt.attemptId &&
      previousAttempt.reinforcementWarningUntil && !message.attempt.reinforcementWarningUntil && message.attempt.status === 'RACING') {
      reinforcementArrivedAttemptId = message.attempt.attemptId;
      reinforcementArrivedUntil = performance.now() + 4_000;
      playIncomingWarningSound();
      hapticsManager.emit('checkpoint', `${message.attempt.attemptId}:reinforcements`);
    }
    if (message.attempt.missionId === journeyDallas24.id || message.attempt.missionId === journeyDallas01.id || message.attempt.missionId === journeyDallas02.id || message.attempt.missionId === journeyDallas03.id || message.attempt.missionId === journeyDallas04.id || message.attempt.missionId === journeyDallas05.id || message.attempt.missionId === journeyDallas06.id) {
      if (journeyGateMissionId !== message.attempt.missionId) {
        journeyGates?.dispose();
        journeyGates = new JourneyGateSystem(scene, getTerrainHeight,
          message.attempt.missionId === journeyDallas24.id ? journeyDallas24 : message.attempt.missionId === journeyDallas06.id ? journeyDallas06 : message.attempt.missionId === journeyDallas05.id ? journeyDallas05 : message.attempt.missionId === journeyDallas04.id ? journeyDallas04 : message.attempt.missionId === journeyDallas03.id ? journeyDallas03 : message.attempt.missionId === journeyDallas02.id ? journeyDallas02 : journeyDallas01);
        journeyGateMissionId = message.attempt.missionId;
      }
    } else if (journeyGates) {
      journeyGates.dispose();
      journeyGates = undefined;
      journeyGateMissionId = '';
    }
    emitConfirmedJourneyFeedback(hapticsManager, previousAttempt, message.attempt);
    journeyServerTimeOffset = message.serverNow - Date.now();
    journeyGates?.setProgress(message.attempt.gateIndex, (message.attempt.missionId === journeyDallas24.id || message.attempt.missionId === journeyDallas01.id || message.attempt.missionId === journeyDallas02.id || message.attempt.missionId === journeyDallas03.id || message.attempt.missionId === journeyDallas04.id || message.attempt.missionId === journeyDallas05.id || message.attempt.missionId === journeyDallas06.id) &&
      (message.attempt.status === 'APPROACH' || message.attempt.status === 'RACING') && message.attempt.phase !== 'LANDING' && (message.attempt.missionId !== journeyDallas24.id || message.attempt.legendaryPhase === 'GATES'));
    missionObjective = transportMissionHasLiveTarget(message.attempt) && transportView?.hasState
      ? (()=>{const side=message.attempt.missionId===journeyDallas11.id || message.attempt.missionId===journeyDallas12.id && message.attempt.finalPhase !== 'ESCORTS'
        ? transportView.updateFortressTarget(airplane.position,airplane.rotation.y,airplane.quaternion,serverAimTargetId):undefined;
        return {id:`${journeyAttemptId}:${side??'transport'}`,label:side?side==='core'?'ENGINE':`${side.toUpperCase()} WING`:journeyTransportLabel(message.attempt.missionId),
          dock:skyChallengeElement,position:side?transportView.fortressTargetPosition:transportView.position,
          radius:side?(side==='core'?journeyDallas11.coreRadius:2.4)*transportTuning.scale:24*transportScaleForMission(message.attempt.missionId)};})()
      : message.attempt.missionId === journeyDallas24.id
      ? message.attempt.legendaryPhase === 'GATES' ? confirmedGateObjective(message.attempt, journeyDallas24.gates, getTerrainHeight)
        : message.attempt.legendaryPhase === 'LANDING' ? legendaryLandingObjective(message.attempt) : null
      : (message.attempt.missionId === journeyDallas01.id || message.attempt.missionId === journeyDallas02.id)
      ? confirmedGateObjective(message.attempt, message.attempt.missionId === journeyDallas02.id ? journeyDallas02.gates : journeyDallas01.gates, getTerrainHeight)
      : ((message.attempt.missionId===journeyDallas19.id||message.attempt.missionId===journeyDallas25.id||message.attempt.missionId===journeyDallas21.id||message.attempt.missionId===journeyDallas22.id||message.attempt.missionId===journeyDallas23.id)||message.attempt.missionId===journeyDallas20.id) && (message.attempt.status === 'APPROACH' || message.attempt.status === 'RACING')
        ? { id: `${message.attempt.attemptId}:monster`, label: 'MONSTER', dock: monsterBossHud,
            position: new THREE.Vector3(journeyDallas19.monster.x,
              getTerrainHeight(journeyDallas19.monster.x, journeyDallas19.monster.z) + ((journeyAttempt?.missionId===journeyDallas19.id||journeyAttempt?.missionId===journeyDallas25.id||journeyAttempt?.missionId===journeyDallas21.id||journeyAttempt?.missionId===journeyDallas22.id||journeyAttempt?.missionId===journeyDallas23.id||journeyAttempt?.missionId===journeyDallas20.id)?ashenWarlordModel.height*(journeyAttempt?.missionId===journeyDallas19.id?pursuitWarlord.finalSizeScale:1):journeyDallas19.monster.height) * .6,
              journeyDallas19.monster.z), radius: 180 }
      : message.attempt.missionId === journeyDallas04.id
        ? (() => { const gate = confirmedGateObjective(message.attempt, journeyDallas04.gates, getTerrainHeight);
          return gate ? { ...gate, fixedTop: true } : null; })()
      : message.attempt.missionId === journeyDallas03.id
        ? confirmedGateObjective(message.attempt, journeyDallas03.gates, getTerrainHeight)
        : message.attempt.missionId === journeyDallas05.id
          ? confirmedGateObjective(message.attempt, journeyDallas05.gates, getTerrainHeight)
          : message.attempt.missionId === journeyDallas06.id
            ? confirmedGateObjective(message.attempt, journeyDallas06.gates, getTerrainHeight)
            : message.attempt.missionId === journeyDallas07.id
              ? confirmedGateObjective(message.attempt, journeyDallas07.gates, getTerrainHeight)
              : null;
    if (missionObjective && [journeyDallas01,journeyDallas02,journeyDallas03,journeyDallas04,journeyDallas05,journeyDallas06].some(mission => mission.id === message.attempt.missionId))
      missionObjective = { ...missionObjective, fixedTop: false, peripheralCue: true };
    if (focusedTerritoryTargetId()) {
      const target = territoryDefinitions.find(item => item.id === focusedTerritoryTargetId())!;
      missionObjective = {id: `${message.attempt.attemptId}:territory`, label:territoryDisplayName(target).toUpperCase(),
        position:new THREE.Vector3(target.center.x,getTerrainHeight(target.center.x,target.center.z)+800,target.center.z),radius:1000, peripheralCue:true};
    }
    updateSharpshooterTarget();
    if(journeySharpshooterMission(message.attempt.missionId)){
      const stage=sharpshooterSelectedStage;
      missionObjective=stage!==undefined?{id:`${message.attempt.attemptId}:bullseye`,label:`TARGET ${stage+1}`,
        position:sharpshooterPosition.clone(),radius:journeyDallasSharpshooter01.targetRadius,peripheralCue:true}:null;
      if(previousAttempt?.attemptId===message.attempt.attemptId&&(message.attempt.sharpshooter?.destroyed??0)>(previousAttempt.sharpshooter?.destroyed??0)){
        audioManager.playEnemyDestroyed();
      }
    }
    const hopAirport = airportHopDestination();
    if (hopAirport) {
      waypoint = {x:hopAirport.x,z:hopAirport.z,label:hopAirport.name};
      missionObjective = {id:`${message.attempt.attemptId}:${hopAirport.id}`,label:hopAirport.name.toUpperCase(),
        position:new THREE.Vector3(hopAirport.x,getTerrainHeight(hopAirport.x,hopAirport.z),hopAirport.z),radius:100,peripheralCue:true};
    } else if (previousAttempt?.missionId === journeyDallasAirportHop01.id) waypoint = null;
    updateCoinObjective();
    missionObjectiveGuidance?.setObjective(missionObjective);

    syncTransportEscortObjective();
    if (message.attempt.missionId === journeyDallas13.id || message.attempt.missionId === journeyDallas14.id || message.attempt.missionId === journeyDallas17.id || message.attempt.missionId === journeyDallas18.id || message.attempt.missionId===journeyDallas16.id) syncAceObjective();

    if (message.attempt.missionId === journeyDallas24.id) {
      syncLegendaryObjective();
    }
    if ((message.attempt.missionId === journeyDallas01.id || message.attempt.missionId === journeyDallas02.id || message.attempt.missionId === journeyDallas03.id || message.attempt.missionId === journeyDallas04.id || message.attempt.missionId === journeyDallas05.id || message.attempt.missionId === journeyDallas06.id || message.attempt.missionId === journeyDallas20.id || message.attempt.missionId === journeyDallas24.id) &&
      previousAttempt?.attemptId === message.attempt.attemptId &&
      message.attempt.gateIndex > previousGate && message.attempt.gateIndex < (message.attempt.missionId === journeyDallas01.id || message.attempt.missionId === journeyDallas02.id || message.attempt.missionId === journeyDallas03.id || message.attempt.missionId === journeyDallas04.id || message.attempt.missionId === journeyDallas05.id || message.attempt.missionId === journeyDallas06.id ? 10 : message.attempt.missionId === journeyDallas20.id ? 6 : 4)) journeyGateClearedUntil = performance.now() + 1_400;
    if (previousAttempt?.attemptId === message.attempt.attemptId && message.attempt.gateIndex > previousGate
        && message.attempt.missionId !== journeyDallas11.id) {
      playRingSound(message.attempt.gateIndex);
    }
    updateJourneyHud();
    if (airborneIntroAwaiting || runwayJourneyIntroAwaiting) {
      const runwayIntro = runwayJourneyIntroAwaiting;
      airborneIntroAwaiting = false;
      runwayJourneyIntroAwaiting = false;
      if(message.attempt.missionId===journeyDallasCoinHunt01.id&&message.attempt.status==='APPROACH'){
        missionCoinHuntIntro=true;flightGameRoot.classList.add('coin-hunt-intro');beginFlightLaunchCinematic();
      } else if(journeySharpshooterMission(message.attempt.missionId)&&message.attempt.status==='APPROACH'){
        missionSharpshooterIntro=true;beginFlightLaunchCinematic();
      } else if (message.attempt.missionId === journeyDallasAirportHop01.id && message.attempt.status === 'APPROACH') {
        missionAirportHopIntro = true;
        missionAirportHopPresentation?.dispose();
        missionAirportHopPresentation = new AirportHopIntro(airports, getTerrainHeight, flightGameRoot);
        flightGameRoot.classList.add('airport-hop-intro');
        beginFlightLaunchCinematic();
      } else if (message.attempt.missionId === journeyDallasCapture01.id && message.attempt.status === 'APPROACH') {
        const territory = territoriesForCity(cityId).find(item => item.id === journeyDallasCapture01.territoryId)!;
        missionCaptureIntroPath = new MissionCaptureIntroPath(territory, journeyDallasCapture01.captureDurationMs, getTerrainHeight);
        beginFlightLaunchCinematic();
      } else if (journeyCompetitiveCaptureMission(message.attempt.missionId) && message.attempt.status === 'APPROACH') {
        const mission = journeyCompetitiveCaptureMission(message.attempt.missionId)!;
        const territories = mission.territoryIds.map(id => territoriesForCity(cityId).find(item => item.id === id)!);
        missionCaptureIntroPath = new MissionCaptureIntroPath(territories[0]!, mission.captureDurationMs, getTerrainHeight, undefined,
          {player: airplane, territories, instructions: mission.objective.split('\n'), combinedOverview: true});
        beginFlightLaunchCinematic();
      } else if (message.attempt.missionId === journeyDallas01.id && message.attempt.status === 'APPROACH' && message.attempt.gateIndex === 0) {
        missionOneIntroPath = new MissionOneIntroPath(airplane.position, journeyDallas01.gates, getTerrainHeight);
        journeyGates?.setCoursePreview(true);
        beginFlightLaunchCinematic();
      } else if (message.attempt.missionId === journeyDallas02.id && message.attempt.status === 'APPROACH' && message.attempt.gateIndex === 0) {
        missionTwoIntroPath = new MissionTwoIntroPath(airplane.position, journeyDallas02.gates, getTerrainHeight);
        journeyGates?.setCoursePreview(true);
        beginFlightLaunchCinematic();
      } else if (message.attempt.missionId === journeyDallas03.id && message.attempt.status === 'APPROACH' && message.attempt.gateIndex === 0) {
        missionThreeIntroPath = new MissionThreeIntroPath(airplane.position, journeyDallas03.gates, getTerrainHeight);
        journeyGates?.setCoursePreview(true);
        beginFlightLaunchCinematic();
      } else if (message.attempt.missionId === journeyDallas04.id && message.attempt.status === 'APPROACH' && message.attempt.gateIndex === 0) {
        missionFourIntroPath = new MissionFourIntroPath(airplane.position, journeyDallas04.gates, getTerrainHeight);
        journeyGates?.setCoursePreview(true);
        beginFlightLaunchCinematic();
      } else if (message.attempt.missionId === journeyDallas05.id && message.attempt.status === 'APPROACH' && message.attempt.gateIndex === 0) {
        missionFiveIntroPath = new MissionFiveIntroPath(airplane.position, journeyDallas05.gates, getTerrainHeight);
        journeyGates?.setCoursePreview(true);
        beginFlightLaunchCinematic();
      } else if (message.attempt.missionId === journeyDallas06.id && message.attempt.status === 'APPROACH' && message.attempt.gateIndex === 0) {
        missionSixIntroPath = new MissionSixIntroPath(airplane.position, journeyDallas06.gates, getTerrainHeight);
        journeyGates?.setCoursePreview(true);
        beginFlightLaunchCinematic();
      } else if ((message.attempt.missionId === journeyDallas13.id || message.attempt.missionId === journeyDallas14.id || Boolean(journeyCrossfireMission(message.attempt.missionId)) || message.attempt.missionId === journeyDallas17.id || message.attempt.missionId === journeyDallas18.id) && message.attempt.status === 'APPROACH') {
        void prepareMissionCombatIntro(message.attempt.attemptId, message.attempt.missionId);
      } else if([journeyDallas25.id,journeyDallas20.id,journeyDallas21.id,journeyDallas22.id,journeyDallas23.id,journeyDallas19.id].includes(message.attempt.missionId as typeof journeyDallas19.id)&&message.attempt.status==='APPROACH'){
        const view = monsterView;
        void prepareMonsterMissionIntro(message.attempt.attemptId).catch(() => {
          // Model rejection already cancels the launch. This covers other required intro assets.
          if (flightLaunchState === 'pending') handleMonsterLoadFailure(message.attempt.attemptId, view);
        });
      } else if (runwayIntro) {
        beginFlightLaunchCinematic();
      } else {
        cancelPendingFlightLaunch();
        runStarted = !missionStartCountdownPending;
        sendLocalState();
      }
    }
    prepareAssignedMissionIntro();
    if (missionStartCountdownPending && (flightLaunchState === 'complete' || flightLaunchState === 'disabled') &&
      !airborneIntroAwaiting && !runwayJourneyIntroAwaiting && !missionStartCountdownWaitingForTransport) beginMissionStartCountdown();

    if (message.attempt.status === 'COMPLETED' || message.attempt.status === 'FAILED' || message.attempt.status === 'ABANDONED') {
      cancelMissionStartCountdown();
      abortFlightLaunchCinematic();
      missionObjectiveGuidance?.hide();
      const monsterKnockout = message.attempt.missionId === journeyDallas23.id &&
        message.attempt.status === 'FAILED' && message.attempt.failureReason === 'MONSTER_KILLED';
      if (monsterKnockout && crashSequence?.attemptId === message.attempt.attemptId) return;
      if (monsterKnockout && previousAttempt?.attemptId === message.attempt.attemptId && previousAttempt.status === 'RACING' && monsterView && !crashed) {
        beginCrashPresentation('monster');
      } else if((message.attempt.missionId===journeyDallas25.id||message.attempt.missionId===journeyDallas20.id||message.attempt.missionId===journeyDallas21.id||message.attempt.missionId===journeyDallas22.id||message.attempt.missionId===journeyDallas23.id||message.attempt.missionId===journeyDallas19.id)&&monsterView&&!crashed&&['COMPLETED','FAILED'].includes(message.attempt.status)){
        playMonsterEnding(monsterView, message.attempt);
      } else if (preserveSharpshooterImpact && (previousAttempt?.status==='RACING'||pendingSharpshooterCompletion?.attemptId===message.attempt.attemptId)) {
        if(missionClearAttemptId!==message.attempt.attemptId)pendingSharpshooterCompletion=message.attempt;
      } else if (missionClearMissionIds.has(message.attempt.missionId) && message.attempt.status === 'COMPLETED' &&
        previousAttempt?.attemptId === message.attempt.attemptId &&
        (previousAttempt.status === 'APPROACH' || previousAttempt.status === 'RACING')) {
        beginMissionClear(message.attempt);
      } else if (missionClearAttemptId !== message.attempt.attemptId) showJourneyResult(message.attempt);
    }
    return;
  }
  if (message.type === 'journeyPauseState') {
    if (journeyMode && message.attemptId === journeyAttemptId)
      setJourneyPaused(message.paused, pauseDeadlineFromServer(message.pausedAt, message.serverNow), !message.paused);
    return;
  }
  if (message.type === 'trainingPauseState') {
    if (!message.paused && trainingPaused && !document.hidden) {
      clearTrainingPause();
      trainingSlides.resume(trainingPauseSlideIndex);
      if(screenplayTargetHitPending)completeTrainingTargetHit();
      mobileInput.setThrottleState(throttle);
    }
    return;
  }
  if(message.type==='portalTransition'){await handlePortalTransition(message, currentSocket);return;}
  if (message.type === 'welcome') {
    if(soloExploreMode&&message.soloExploreSupported!==true){blockProtocolConnection();return;}
    if(airAssaultMode&&message.airAssaultSupported!==true){blockProtocolConnection();return;}
    if (message.protocolVersion !== PROTOCOL_VERSION || typeof message.competitiveFlight !== 'boolean') {
      blockProtocolConnection();
      return;
    }
    if (!isNetworkProfile(message.profile) || !Number.isSafeInteger(message.selectionRevision) || message.selectionRevision < 0) {
      blockProtocolConnection();
      return;
    }
    if (message.pilotId !== message.profile.pilotId || message.pilotId !== sessionPilot) {
      stopRejectedConnection(realtimeClose.sessionChanged);
      return;
    }
    if (newerTabOwnsFlight()) return stopRejectedConnection(realtimeClose.replaced);
    // World streaming has its own deadlines. Do not time out a valid handshake
    // while preparing the authoritative city after a portal interruption.
    window.clearTimeout(welcomeTimeout);
    admissionClaimed();
    connectedPilot = message.pilotId;
    resumeFlightSession = true;
    try { localStorage.setItem(tabOwnerKey, flightTab); } catch { /* server still checks the active tab */ }
    void audioManager.prepareFlightAudio();
    void audioManager.prepareGameplay();
    freeFlyRespawnPending = false;
    if (portalEligible) {
      worldPreparationAbort?.abort();
      await cityLifecycle.catch(() => {});
      if (!currentSocket()) return;
    }
    if(message.portalDallasTimePreset)portalDallasTimeOfDay=resolveCityTimePreset(getCity('dallas')!,message.portalDallasTimePreset);
    if (message.cityId && message.cityId !== cityId && portalEligible) {
      portalInTransit = true;
      await replaceCityWorld(message.cityId);
      if (!currentSocket()) return;
      finishPortal();
    }
    if(portalTransition)finishPortal();
    portalNavigationState=message.portalNavigation;refreshPortalGate();
    competitiveFlight = message.competitiveFlight;
    trainingFlight = message.tutorialMode;
    currentAircraft = flightDefinition();
    if(portalEligible){const url=new URL(location.href);url.searchParams.delete('newFreeFly');history.replaceState(null,'',url);if(isDallas&&message.portalDallasTimePreset)setLocalTimePreset(portalDallasTimeOfDay);}
    journeyPauseSupported = message.journeyPauseSupported === true;
    if (!journeyPauseSupported) setJourneyPaused(false);
    const shouldBeginFlightLaunch = !airAssaultMode && !flightLaunchWelcomeHandled && !trainingRequested && !message.tutorialMode && !message.resumeFlight && !skyDuelMode;
    // A backgrounded transport intro is still in APPROACH. Its pending
    // countdown must survive reconnect so the arrival can hand off to flight.
    if (message.resumeFlight && !(journeyAttempt?.status === 'APPROACH' && missionStartCountdownPending))
      cancelMissionStartCountdown();
    else if (shouldBeginFlightLaunch && journeyMode) missionStartCountdownPending = true;
    airborneIntroAwaiting = shouldBeginFlightLaunch && journeyMode && Boolean(message.airborneSpawn);
    runwayJourneyIntroAwaiting = shouldBeginFlightLaunch && journeyMode && !message.airborneSpawn;
    flightLaunchWelcomeHandled = true;
    protocolReady = true;
    reconnectAttempt = 0;
    clearReconnectTimer();
    setConnectionWarning(false);
    pendingEquip = undefined;
    selectionRevision = message.selectionRevision;
    clearProjectileVisuals();
    clearCombatTarget();
    clientStateSequence = 0;
    const previousPlayerId=localPlayerId;
    localPlayerId = message.playerId;
    if (skyDuelMode) {
      skyDuelUi?.setWelcome(message.pilotId, message.profile.credits, message.profile.skyTokens ?? 0,
        message.skyDuelStakesEnabled === true, message.skyDuelAiPracticeEnabled === true,
        { name: message.profile.pilotName, level: message.profile.pilotProgress.level,
          aircraft: message.profile.selectedAircraft, avatar: clientAccount.avatarUrl }, message.skyDuelRecovery);
      if (typeof message.skyDuelStakesEnabled !== 'boolean' || typeof message.skyDuelAiPracticeEnabled !== 'boolean')
        skyDuelUi?.showServerUnavailable();
    }
    gameplayInfoCard.reset();
    firedSinceWelcome = false;
    window.clearTimeout(hitMarkerTimer);
    hitMarkerElement.classList.remove('visible');
    for (const id of repairHeartSprites.keys()) setHeartCooldown(id, 0);
    for (const cooldown of message.repairCooldowns ?? []) setHeartCooldown(cooldown.id, cooldown.remainingMs);
    fireCooldown = 0;
    applyLocalHull(message.health, message.maxHealth, message.activeAircraftType);
    localLifeState = networkLifeState(message.lifeState);
    updateHealthDisplay();
    if (journeyMode && message.airborneSpawn) {
      spawnPosition.set(message.airborneSpawn.position.x, message.airborneSpawn.position.y, message.airborneSpawn.position.z);
      spawnHeading = message.airborneSpawn.heading;
    } else if (journeyMode && message.runwaySpawn) {
      spawnPosition.set(message.runwaySpawn.position.x, message.runwaySpawn.position.y, message.runwaySpawn.position.z);
      spawnHeading = message.runwaySpawn.heading;
      heading = spawnHeading; pitch = 0; roll = 0;
      airplane.rotation.set(0, heading, 0, 'YXZ');
    } else if (cityId === 'milwaukee') {
      spawnPosition.set(message.spawnPosition.x, message.spawnPosition.y, message.spawnPosition.z);
    } else {
      const airport = journeyMode && message.spawnAirportId
        ? airports.find((candidate) => candidate.id === message.spawnAirportId) ?? spawnAirport : spawnAirport;
      const slotOffset = airport.spawnOffset + message.spawnPosition.z - 45;
      spawnPosition.set(
        airport.x + Math.sin(airport.heading) * slotOffset,
        message.spawnPosition.y,
        airport.z + Math.cos(airport.heading) * slotOffset,
      );
      spawnHeading = airport.heading;
    }
    if (!message.airborneSpawn) spawnPosition.y = groundPlaneY(spawnPosition.x, spawnPosition.z);
    airplane.position.copy(spawnPosition);
    altitudeElement.textContent = Math.round(altitudeAboveTerrain() * METERS_TO_FEET).toLocaleString();
    if (syntheticAnalytics && (matchMedia('(pointer: coarse)').matches || innerWidth <= 900)) socket.send(JSON.stringify({ type:'analyticsEvent', event:'mobile_layout_used', mode:innerWidth <= 600 ? 'narrow' : 'wide' }));
    serverProfile = message.profile;
    applyTutorialStepStates(message.tutorialSteps);

    activeMissionAttemptId = profileActiveMissionAttempt(message.profile)?.attemptId;
    refreshTerritoryBorders();
    updateMissionHud();
    // The airborne attempt is already server-authorized. Equip its selected
    // aircraft without the ordinary runway reset/respawn message.
    if (journeyMode && message.airborneSpawn || message.activeAircraftType === 'fighter' && message.profile.legacyImportPending)
      applyServerSelectedAircraft(message.activeAircraftType, false, false);
    profileHydrated = true;
    if (clientAccount.state === 'guest' && message.profile.legacyImportPending && !legacyImportSent && !identityTransitionInProgress &&
        pendingImport && pendingImport.pilotId === message.pilotId && message.pilotId === sessionPilot) {
      legacyImportSent = true;
      socket.send(JSON.stringify({ type: 'profileImport', legacy: pendingImport.legacy }));
    } else {
      // The welcome already supplies the authoritative spawn and aircraft.
      // Replacing the temporary model here must not request a respawn: that
      // would fail a fresh Journey attempt before its intro starts.
      applyServerProfile(message.profile, undefined, message.selectionRevision, undefined, undefined, false, true);
    }
    if ((airAssaultMode || portalEligible) && !message.resumeFlight) {
      // A fresh authoritative runway spawn cannot retain an airborne velocity
      // from the previous connection. Real recovered flights are restored below.
      restartGame(false);
      localLifeState = networkLifeState(message.lifeState);
      applyLocalHull(message.health, message.maxHealth, message.activeAircraftType);
    }
    if (journeyMode && message.airborneSpawn) {
      runStarted = !missionStartCountdownPending && !airborneIntroAwaiting && !(flightLaunchState === 'active' && (missionOneIntroPath || missionTwoIntroPath || missionThreeIntroPath || missionFourIntroPath || missionFiveIntroPath || missionSixIntroPath || missionCoinHuntIntro || missionSharpshooterIntro || missionAirportHopIntro || missionCaptureIntroPath || missionCombatIntroPath));
      onGround = false;
      crashed = false;
      heading = message.airborneSpawn.heading; pitch = 0; roll = 0;
      airplane.position.copy(spawnPosition);
      airplane.rotation.set(0, heading, 0, 'YXZ');
      currentSpeed = message.airborneSpawn.speed; verticalSpeed = 0;
      velocity.set(-Math.sin(heading) * currentSpeed, 0, -Math.cos(heading) * currentSpeed);
      throttle = ((journeyAttempt?.missionId===journeyDallas19.id||journeyAttempt?.missionId===journeyDallas25.id||journeyAttempt?.missionId===journeyDallas21.id||journeyAttempt?.missionId===journeyDallas22.id||journeyAttempt?.missionId===journeyDallas23.id)||journeyAttempt?.missionId===journeyDallas20.id) ? .32 : journeyAttempt?.missionId===journeyDallas07.id || journeyAttempt?.missionId===journeyDallas08.id || journeyAttempt?.missionId===journeyDallas09.id || journeyAttempt?.missionId===journeyDallas10.id || journeyAttempt?.missionId===journeyDallas11.id ? .5 : .55;
      mobileInput.setThrottleState(throttle);
      setFlightState('FLYING');
      updateCamera(1);
    }
    if(!message.tutorialMode){
      flightGameRoot.classList.remove('training-start-pending');
      if(trainingSlidesOpen)trainingSlides.close();
    }
    if(message.tutorialMode&&cityRules.tutorialEnabled){
      const resumedTraining=Boolean(message.resumeFlight&&message.trainingPausedAt!==undefined);
      if(!resumedTraining||!trainingSlidesOpen||previousPlayerId!==message.playerId){
        if(trainingSlidesOpen){trainingSlides.close();tutorialIntroShown=false;}
        cancelPendingFlightLaunch();
        applyServerSelectedAircraft(message.activeAircraftType,false,false);
        setGuidedTutorial(true,resumedTraining?message.trainingSlideIndex??0:undefined);
      }
      if(resumedTraining){
        trainingPauseSlideIndex=message.trainingSlideIndex??0;
        trainingPaused=true;trainingResumePending=false;
        trainingPauseDeadlineAt=Date.now()+Math.max(0,message.trainingPausedAt!+journeyPauseLimitMs-(message.serverNow??Date.now()));
        trainingSlides.suspend();screenplayFlightPaused=true;
        trainingPauseOverlay.hidden=false;
        if(trainingPauseTimer===undefined)trainingPauseTimer=window.setInterval(updateTrainingPause,1_000);
        updateTrainingPause();
      }
    }
    if(trainingSlidesOpen&&!trainingPaused)trainingSlides.retryPendingSave();
    if ((journeyMode||message.tutorialMode||airAssaultMode||skyDuelMode||portalEligible) && message.resumeFlight) {
      const flight = message.resumeFlight;
      if(portalEligible){
        applyIntercityPose(flight);onGround=flight.onGround;setFlightState(onGround?'TAXI':'FLYING');
        if(!previousPlayerId){
          updateCamera(1);camera.position.copy(targetCameraPosition);lookTarget.copy(chaseLookTarget);camera.lookAt(lookTarget);
          smoothedCameraRelativeOffset.copy(camera.position).sub(airplane.position);lastValidCameraPosition.copy(camera.position);lastValidCameraQuaternion.copy(camera.quaternion);
        }
      }else{
      crashed = skyDuelMode && localLifeState === 'destroyed';
      if (skyDuelMode && !crashed) {
        resetCrashPresentation();
        airplane.visible = true;
      }
      runStarted = !crashed;
      onGround = flight.onGround;
      airplane.position.set(flight.position.x, flight.position.y, flight.position.z);
      airplane.rotation.set(flight.rotation.x, flight.rotation.y, flight.rotation.z, 'YXZ');
      heading = flight.rotation.y;
      pitch = flight.rotation.x;
      roll = flight.rotation.z;
      velocity.set(flight.velocity.x, flight.velocity.y, flight.velocity.z);
      currentSpeed = Math.hypot(flight.velocity.x, flight.velocity.z);
      verticalSpeed = flight.velocity.y;
      if(!portalEligible)boostActive = false;
      setFlightState(onGround ? 'TAXI' : 'FLYING');
      updateCamera(1);
      }
      if(journeyMode&&(journeyAttempt?.missionId!==journeyDallasCoinHunt01.id||journeyAttempt.pausedAt!==null))setJourneyPaused(true);
    }
    applySocialState(message.social);
    reconcileRemotePlayers(message.players);
    for (const player of message.players) updateRemotePlayer(player);
    for (const heat of message.heatStates ?? []) applyHeatState(heat);
    applyTerritoryState(message.territories ?? []);
    weeklyLeaderboards = message.weeklyLeaderboards ?? [];
    applyCityEvent(message.event);
    if (shouldBeginFlightLaunch && !message.airborneSpawn && !runwayJourneyIntroAwaiting) beginFlightLaunchCinematic();
    else if (!airborneIntroAwaiting && !runwayJourneyIntroAwaiting) { cancelPendingFlightLaunch(); offerDallasPracticeSuggestion(serverProfile); }
    if (typeof message.boostCharge === 'number') boostMeter = THREE.MathUtils.clamp(message.boostCharge, 0, 100);
    boostInputMs = 0;
    sendLocalState(airborneIntroAwaiting || runwayJourneyIntroAwaiting || Boolean(missionOneIntroPath || missionTwoIntroPath || missionThreeIntroPath || missionFourIntroPath || missionFiveIntroPath || missionSixIntroPath || missionCoinHuntIntro || missionSharpshooterIntro || missionAirportHopIntro || missionCaptureIntroPath || missionCombatIntroPath));
    sendPlayerUpdate();
  } else if (!protocolReady || !profileHydrated) {
    // A profile/state message from an earlier connection generation must not
    // hydrate partial client state before a versioned welcome arrives.
    return;
  } else if (message.type === 'takeoffConfirmed') {
    if(!guidedTutorialActive&&!trainingRequested) {
      if(!airAssaultMode)cinematicDirector.requestTakeoff(`${message.airportId ?? 'runway'}:${message.confirmedAt}`);
    }
  } else if(message.type==='tutorialStepResult'){
    if(guidedTutorialActive)applyTutorialStepResult(message);
  } else if(message.type==='tutorialScreenplayCruise'){
    applyTutorialScreenplayCruise(message);
  } else if(message.type==='tutorialLandingApproach'){
    applyTutorialLandingApproach(message);
  } else if(message.type==='tutorialRunReset'){
    tutorialRunResetPending=false;window.clearTimeout(tutorialCrashResetTimer);applyTutorialStepStates(message.steps);
    tutorialNavigationCoach=undefined;tutorialNavigationCoachSeen=false;syncTutorialNavigationMap();
    guidedTutorialStep=message.nextStep;tutorialCompletionPending=false;tutorialIntroPending=trainingSlidesOpen;tutorialIntroShown=true;tutorialStepCompleting=false;tutorialStepRequestPending=false;tutorialStepRequestStep=undefined;tutorialCompletionPresentationStep=undefined;tutorialStepReconciler.reset();
    tutorialCompletionActions.hidden=true;trainingModeLabel.hidden=true;tutorialTargetRequested=false;tutorialTargetRequestedAt=Number.NEGATIVE_INFINITY;tutorialTargetId=undefined;resetTutorialLessonMetrics();restartGame(false);
    if(trainingSlidesOpen){
      if(message.reason==='crash'&&message.trainingSlideIndex!==undefined){
        trainingSlides.retryStage(message.trainingSlideIndex);
        if(trainingCrashFeedback)trainingSlides.setGuidance(trainingCrashFeedback);
      }
      else void postTrainingSlides('start').then(started=>{
        if(!currentSocket()||!trainingSlidesOpen)return;
        if(started)trainingSlides.restart();
        else showProgressMessage('SERVER REQUIRED TO RESTART TRAINING');
      });
    }
    renderTutorialPanel();
  } else if(message.type==='tutorialTarget'){
    tutorialTargetId=message.targetId;tutorialTargetRequested=true;
  } else if(message.type==='tutorialSignal'){
    if(message.signal==='targetHit')completeTrainingTargetHit();
  } else if (message.type === 'state') {
    updateRemotePlayer(message);
  } else if (message.type === 'remove') {
    if(message.playerId===tutorialTargetId){tutorialTargetId=undefined;tutorialTargetRequested=false;tutorialTargetRequestedAt=Number.NEGATIVE_INFINITY;}
    removeRemotePlayer(message.playerId);
    cityHumanRoster.delete(message.playerId);
    humanRadarTracks.delete(message.playerId);
    playersPanel.update([...cityHumanRoster.values()], localPlayerId, ownedTerritoriesForPlayer);
  } else if (message.type === 'leaderboard') {
    if (message.cityId === cityId) updateLeaderboard(message.players);
  } else if (message.type === 'weeklyLeaderboards') {
    weeklyLeaderboards = message.weeklyLeaderboards;
  } else if (message.type === 'missionState') {
    if (message.cityId === cityId) {
      serverProfile.missions[cityId] = message.state;
      activeMissionAttemptId = profileActiveMissionAttempt(serverProfile)?.attemptId;
      refreshTerritoryBorders();
      updateMissionHud();
    }
  } else if (message.type === 'missionResult') {
    if (message.ok && message.attemptId) {
      activeMissionAttemptId = message.attemptId;
      completedMissionUntil = 0;
      if (message.missionId === 'precision-landing') lastLandingResult = undefined;
    }
    if (!message.ok) showProgressMessage(message.reason ?? 'MISSION UNAVAILABLE');
    if (message.ok && pilotMenu.isOpen()) pilotMenu.close();
    else if (pilotMenu.isOpen()) renderPilotMenu();
  } else if (message.type === 'missionCompleted') {
    if (activeMissionAttemptId) {
      hapticsManager.emit('missionSuccess', activeMissionAttemptId);
      audioManager.playResult(true, activeMissionAttemptId);
    }
    activeMissionAttemptId = undefined;
    completedMissionUntil = Date.now() + 12_000;
    score += message.score;
    recordBestScore(score);
    const missionName = missionForCity(cityId, message.missionId)?.displayName ?? 'MISSION';
    cinematicDirector.requestMissionComplete(
      `${message.missionId}:${completedMissionUntil}`,
      cityRules.practiceMode ? 'PRACTICE COMPLETE' : 'MISSION COMPLETE',
      cityRules.practiceMode ? `${missionName.toUpperCase()} · NO REWARDS` : `${missionName.toUpperCase()} · ${message.score.toLocaleString()} SCORE`,
    );
    updateMissionHud();
    sendPlayerUpdate();
  } else if (message.type === 'missionFailed') {
    if (activeMissionAttemptId) {
      hapticsManager.emit('failure', activeMissionAttemptId);
      audioManager.playResult(false, activeMissionAttemptId);
    }
    activeMissionAttemptId = undefined;
    completedMissionUntil = 0;
    updateMissionHud();
  } else if (message.type === 'firehawkPromotionReady') {
    if (!firehawkPromotionSessionShown && missionForCity(cityId, message.missionId)) {
      pendingFirehawkPromotionMission = message.missionId;
      requestFirehawkPromotionWhenSafe();
    }
  } else if (message.type === 'firehawkPromotionOffer') {
    if (missionForCity(cityId, message.missionId)) void showFirehawkPromotion(message);
  } else if (message.type === 'eventState') {
    applyCityEvent(message.event);
  } else if (message.type === 'eventClear') {
    applyCityEvent(undefined);
  } else if (message.type === 'eventReward') {
    audioManager.playCue('20B', {}, 'checkpoint');
    score += message.score;
    queueRewardFeedback(0, message.score);
    recordBestScore(score);
    flightRecap.eventResults.push(message.reason);
    sendPlayerUpdate();
  } else if (message.type === 'eventProgress') {
    if (message.target) setActivityWaypoint(message.target.x, message.target.z, 'CARGO DELIVERY');
  } else if (message.type === 'socialState') {
    applySocialState(message);
  } else if (message.type === 'formationState') {
    if (localPlayerId && message.memberIds.includes(localPlayerId)) {
      formationMembers.clear();
      if (message.active) for (const playerId of message.memberIds) formationMembers.add(playerId);
    }
    updateSocialHud();
    if (message.active && localPlayerId && message.memberIds.includes(localPlayerId)) contextualHints.trigger('formation');
  } else if (message.type === 'socialReward') {
    score += message.score;
    queueRewardFeedback(0, message.score);
    recordBestScore(score);
    sendPlayerUpdate();
  } else if (message.type === 'chaosState') {
    score += message.score;
    queueRewardFeedback(0, message.score);
    recordBestScore(score);
  } else if (message.type === 'pvpChallengeInvite') {
    if(guidedTutorialActive || !directInvitesAllowed()){socket.send(JSON.stringify({type:'pvpChallengeResponse',challengeId:message.challenge.id,accept:false}));return;}
    const accepted = window.confirm(`${message.challenge.mode === 'dogfight' ? 'DOGFIGHT' : 'AIRPORT SPRINT'} CHALLENGE\nAccept?`);
    socket.send(JSON.stringify({ type: 'pvpChallengeResponse', challengeId: message.challenge.id, accept: accepted }));
  } else if (message.type === 'pvpChallengeState') {
    activePvpChallenge = message.challenge;
  } else if (message.type === 'pvpChallengeCancelled') {
    activePvpChallenge = null;
  } else if (message.type === 'pvpChallengeResult') {
    activePvpChallenge = null;
  } else if (message.type === 'skyDuelSpawn') {
    if (!skyDuelMode) return;
    if (skyDuelUi?.hasAbandonedSearch() || document.hidden) return;
    audioManager.resetGameplayAudio();
    if (message.active) audioManager.playCue('21C', {
      eventKey: String(message.protectedUntil), scope: 'duel-respawn',
    }, 'activation');
    skyDuelUi?.handle(message);
    resetCrashPresentation();
    resetFlightLaunchInput();
    pitchControlStrength = 0;
    yawControlStrength = 0;
    bankControlStrength = 0;
    clearProjectileVisuals();
    clearCombatTarget();
    smoothedTouchSteering = { x: 0, y: 0 };
    speedBrakeStrength = 0;
    landingAssistActive = false;
    boostMeter = 100;
    takeoffThrustBlend = 1;
    landedFeedbackTime = 0;
    cameraShakeTime = 0;
    airplane.visible = true;
    runStarted = message.active;
    crashed = false;
    onGround = message.speed === 0;
    localLifeState = 'respawning';
    heading = message.heading; pitch = 0; roll = 0;
    airplane.position.set(message.position.x, message.position.y, message.position.z);
    airplane.rotation.set(0, heading, 0, 'YXZ');
    currentSpeed = message.speed; verticalSpeed = 0;
    velocity.set(-Math.sin(heading) * currentSpeed, 0, -Math.cos(heading) * currentSpeed);
    throttle = onGround ? 0 : .55;
    takeoffRollMeters = 0;
    mobileInput.setThrottleState(throttle);
    applyLocalHull(message.health, 100);
    setFlightState(onGround ? 'TAXI' : 'FLYING');
    updateCamera(1);
    sendLocalState();
    if (connectionReady()) socket.send(JSON.stringify({ type: 'skyDuelReady' }));
  } else if (message.type === 'skyDuelWaiting' || message.type === 'skyDuelCancelled' ||
    message.type === 'skyDuelError' || message.type === 'skyDuelLoading' || message.type === 'skyDuelFound' ||
    message.type === 'skyDuelState' || message.type === 'skyDuelResult' || message.type === 'skyDuelRematchState' ||
    message.type === 'skyDuelPractice' ||
    message.type === 'skyDuelOpponentDisconnected' || message.type === 'skyDuelOpponentReconnected') {
    skyDuelUi?.handle(message);
    if (!skyDuelUi?.hasAbandonedSearch() && message.type === 'skyDuelState' &&
      message.phase === 'active') runStarted = true;
    if (message.type === 'skyDuelState' && message.phase === 'launch') {
      runStarted = false;
      resetFlightLaunchInput();
    }
    if (message.type === 'skyDuelResult' && !skyDuelUi?.isMatchActive()) {
      // The server clock continues while the multiplayer flight menu is open.
      // Results own the screen; never leave a live-flight action over them.
      pilotMenu.close(false);
      closeFlightDialog();
      clearHeldActions();
      mobileInput.reset();
      runStarted = false;
      airplane.visible = true;
    }
  } else if (message.type === 'profile') {
    if (identityTransitionInProgress) return;
    if (message.profile.pilotId !== connectedPilot) return stopRejectedConnection(realtimeClose.sessionChanged);
    legendaryPilotUnlocked = message.legendaryPilot === true;
    if (!applyServerProfile(message.profile, message.rewardId, message.selectionRevision, message.equipRequestId, message.creditReason, message.preserveActiveAircraft === true, message.serverReset === true, message.creditReceipt)) {
      blockProtocolConnection();
    }
    if (skyDuelMode) skyDuelUi?.setBalance(serverProfile.credits);
  } else if (message.type === 'equipRejected') {
    if (pendingEquip?.id === message.equipRequestId) {
      pendingEquip = undefined;
      updatePendingAircraftEquip();
      showProgressMessage(message.reason);audioManager.playEffect('minorError');
    }
  } else if (message.type === 'aircraftPurchaseResult') {
    aircraftGarage.showActionResult(message.ok ? 'AIRCRAFT PURCHASED — NOW OWNED' : (message.reason ?? 'PURCHASE FAILED'));
    if (!message.ok) audioManager.playCue('26E', { scope: 'ui' }, 'error');
    if (message.ok) { audioManager.playCue('27A', { eventKey: 'aircraft:' + (message.purchaseRequestId ?? message.aircraftType) }, 'purchase'); hapticsManager.emit('rewardSuccess', `aircraft:${message.aircraftType ?? message.purchaseRequestId}`); }
  } else if (message.type === 'testerCodeResult') {
    aircraftGarage.showActionResult(message.reason);
    if (message.ok) audioManager.playCue('27A', { scope: 'ui' }, 'reward');
  } else if (message.type === 'fighterTrialResult') {
    aircraftGarage.showActionResult(message.reason ?? (message.ok ? 'FIREHAWK TEST FLIGHT STARTED' : 'TEST FLIGHT UNAVAILABLE'));
    if (message.ok){audioManager.playEffect('confirm');aircraftGarage.close();}else audioManager.playEffect('minorError');
  } else if (message.type === 'projectileSpawn') {
    for (const ending of aircraftVictoryCandidates) ending.recordProjectile(message);
    addProjectile(message);
  } else if (message.type === 'projectileStates') {
    updateClientProjectiles(message);
  } else if (message.type === 'shotRejected') {
    const predicted = predictedProjectiles.get(message.clientShotId);
    if (predicted) {
      rememberProjectileId(retiredPredictedShots, message.clientShotId);
      predictedProjectiles.delete(message.clientShotId);
      releaseProjectile(predicted);
    }
  } else if (message.type === 'assistedShot') {
    for (const ending of aircraftVictoryCandidates) ending.recordAssistedShot(message);
    addAssistedShot(message);
    attachMonsterAssistedImpact(message);
    if(message.ownerId===localPlayerId&&message.targetId.startsWith(`bullseye:${journeyAttempt?.attemptId}:`)){
      const view=sharpshooterViews.get(Number(message.targetId.split(':').at(-1))),shot=pendingAssistedHit(message.shotId);
      if(view&&shot){
        view.root.userData.pendingHit=true;
        // Keep the actual bullseye visible until the shared assisted round arrives.
        const contact=new THREE.Vector3().copy(message.targetPosition);
        setAssistedImpact(shot,view.root,undefined,view.root.worldToLocal(contact.clone()));
        shot.onImpact=(point)=>{playProjectileHit(point??contact,25,true,false);audioManager.playEnemyHit();view.root.userData.pendingHit=false;};
      }
    }
    if (combatQaElement && message.ownerId === localPlayerId) combatQaDetail = `shot: assisted → ${message.targetId.slice(0, 8)}`;
  } else if (message.type === 'lockState') {
    if (!Number.isFinite(message.aimX) || !Number.isFinite(message.aimY) || !Number.isSafeInteger(message.aimId)) return;
    previousServerAim.x = serverAim.x;
    previousServerAim.y = serverAim.y;
    previousAimId = serverAimId || message.aimId;
    if (!serverAimId) { previousServerAim.x = message.aimX; previousServerAim.y = message.aimY; }
    serverAimId = message.aimId;
    serverAim.x = message.aimX;
    serverAim.y = message.aimY;
    serverAimTargetId = message.candidateId ?? null;
    previousAimReceivedAt = serverAimReceivedAt;
    serverAimReceivedAt = performance.now();
    serverLockedTargetId = message.targetId ?? null;
    audioManager.updateTargetLockSound(serverLockedTargetId);
  } else if (message.type === 'combatThreat') {
    applyCombatThreat(message.attackerId, message.locked === true);
  } else if (message.type === 'incomingFire') {
    applyIncomingFire(message.attackerId);
  } else if (message.type === 'heatState') {
    applyHeatState(message);
  } else if (message.type === 'territoryState') {
    if (message.cityId === cityId) applyTerritoryState(message.territories, true);
    updateMissionHud();
  } else if (message.type === 'territoryNotice') {
    if (missionFocus) return;
    const territory = territoryDefinition(message.territoryId);
    if (territory && (message.kind === 'enter' || message.kind === 'exit')) pulseTerritoryBoundary(territory.id);
    if (territory && message.kind === 'underAttack') {
      audioManager.playWarning('incoming', 'territory-danger');
      territoryDefenseAlertId = territory.id;
      territoryDefenseTextElement.textContent = `⚠ ${territory.displayName.toUpperCase()} UNDER ATTACK${message.attackerName ? ` · ${message.attackerName}` : ''}`;
      territoryDefenseAlertElement.classList.remove('hidden');
    } else if (territory) {
      if (message.kind === 'captured') flightRecap.territories += 1;
    }
  } else if (message.type === 'landingScored') {
    if (journeyAttempt?.missionId === journeyDallas24.id || journeyAttempt?.missionId === journeyDallasAirportHop01.id)
      championshipLandingIntentPending = undefined;
    lastLandingResult = { airportId: message.airportId, quality: message.quality, grade: message.grade, at: Date.now() };
    if(guidedTutorialActive&&trainingSlides.currentStep()==='landing'&&message.airportId===centralAirport.id){
      screenplayLandingVerified=true;
      trainingSlides.completeAction('landing');
    }
    if (journeyAttempt?.missionId === journeyDallas06.id || journeyAttempt?.missionId === journeyDallasAirportHop01.id) return;
    if (journeyAttempt?.missionId === journeyDallas24.id) {
      return;
    }
    if (visibleRecap) visibleRecap.landing = `${message.grade} LANDING`;
    updateMissionHud();
    // Tutorial completion arrives separately after the server verifies its full evidence chain.
    const grade = `${message.grade} LANDING`;
    const perfectLanding = isPerfectLandingGrade(message.grade);
    if (perfectLanding && !guidedTutorialActive) {
      const rewardText = `${message.score.toLocaleString()} / 1,000`;
      cinematicDirector.requestPerfectLanding(`${message.airportId}:${message.quality}:${lastLandingResult.at}`, rewardText);
    }
    if (visibleRecap && !trainingSlidesOpen && (!perfectLanding || guidedTutorialActive)) showFlightRecap(visibleRecap.title, grade, false);
  } else if (message.type === 'pilotLevelUp') {
    queueVerifiedRankHelmetUnlock(serverProfile.pilotId, message.previousLevel, message.level);
    audioManager.playCue('24C', { eventKey: serverProfile.pilotId + ':' + message.level }, 'reward');
  } else if (message.type === 'weeklyRewardClaimed') {
    audioManager.playCue('24B', { eventKey: message.reward.category + ':' + message.reward.badge }, 'reward');
    hapticsManager.emit('rewardSuccess', `weekly:${message.reward.category}:${message.reward.badge}`);
  } else if (message.type === 'cosmeticResult') {
    aircraftGarage.showActionResult(message.ok ? `${message.action.toUpperCase()} COMPLETE` : (message.reason ?? 'COSMETIC UNAVAILABLE'));
    if (!message.ok) audioManager.playCue('26E', { scope: 'ui' }, 'error');
    if (message.ok && message.action === 'purchase') { audioManager.playCue('27C', { eventKey: 'cosmetic:' + message.cosmeticId }, 'purchase'); hapticsManager.emit('rewardSuccess', `cosmetic:${message.cosmeticId}`); }
    else if (message.ok && message.action === 'equip') hapticsManager.emit('confirmation');
  } else if (message.type === 'cosmeticChanged') {
    const remote = remotePlayers.get(message.playerId);
    if (remote) applyEquippedLivery(remote.plane, remote.aircraftType, message.equipped);
  } else if(message.type==='intercityRouteResult'){
    audioManager.playEffect('activation',{gain:.55});
  } else if (message.type === 'challengeComplete') {
    score += message.score;
    queueRewardFeedback(0, message.score);
    recordBestScore(score);
  } else if (message.type === 'projectileRemove') {
    const projectile = clientProjectiles.get(message.projectileId);
    const monsterImpact = message.monsterImpact;
    if (monsterImpact && monsterImpact.attemptId === journeyAttempt?.attemptId && isMonsterJourneyMission(journeyAttempt?.missionId)) {
      const view = monsterView;
      if (view) {
        if (!view.queueBulletImpact(monsterImpact.sequence)) {
          removeClientProjectile(message.projectileId);
          return;
        }
        const stationaryImpact = journeyAttempt?.missionId === journeyDallas25.id;
        const contact = view.bulletImpactPosition(monsterImpact);
        const onImpact = () => {
          if (monsterView !== view) return;
          const surface = view.bulletImpactPosition(monsterImpact);
          if (projectile) {
            projectile.mesh.position.copy(surface);
            projectile.mesh.children[0]!.position.set(0, 0, 0);
          }
          if (stationaryImpact) playProjectileHit(surface, 0, false, true, view.introRoot, true);
          view.showBulletImpact({ position: surface, sequence: monsterImpact.sequence }, !stationaryImpact);
        };
        if (projectile) {
          finishMonsterProjectileAtImpact(projectile, contact);
          projectile.onImpact = onImpact;
        } else onImpact();
      } else removeClientProjectile(message.projectileId);
    } else if (message.impactPosition && (journeyAttempt && journeySharpshooterMission(journeyAttempt.missionId))) {
      const onImpact=()=>{playProjectileHit(message.impactPosition,25,true,false);audioManager.playEnemyHit();};
      if(projectile){finishProjectileAtImpact(projectile,message.impactPosition);projectile.onImpact=onImpact;}else onImpact();
    } else if (projectile && message.impactPosition) {
      finishProjectileAtImpact(projectile, message.impactPosition);
    } else if (projectile?.impactTravel === undefined) removeClientProjectile(message.projectileId);
  } else if (message.type === 'damage') {
    for (const ending of aircraftVictoryCandidates) ending.recordFatalHit(message);
    const incoming = message.playerId === localPlayerId;
    const localShot = message.shooterId === localPlayerId && !incoming;
    const impactId = message.impactId;
    let feedbackDeferred = false;
    const firstImpact = !impactId || !confirmedProjectileHits.has(impactId);
    if (firstImpact) {
      if (impactId) rememberProjectileId(confirmedProjectileHits, impactId);
      // A confirmed hit must sound even if the tracer is recycled before contact is rendered.
      if (localShot) audioManager.playEnemyHit();
      // The authoritative final hit is sufficient even if the later signal is lost.
      if (localShot && message.playerId === tutorialTargetId && message.health === 0) completeTrainingTargetHit();
      const position = message.impactPosition ?? (incoming
        ? airplane.position : remotePlayers.get(message.playerId)?.plane.position);
      const shot = pendingAssistedHit(impactId);
      const projectile = impactId ? clientProjectiles.get(impactId) : undefined;
      const target = localShot && message.health > 0 ? remotePlayers.get(message.playerId) : undefined;
      const onImpact = (contact?: THREE.Vector3) => {
        const plane = incoming && impactId ? airplane : (shot || projectile?.showFullFlight) ? target?.plane : undefined;
        const aircraft = plane?.visible && plane.parent ? plane : undefined;
        playProjectileHit(contact ?? aircraft?.position ?? position, message.damage, localShot, !!aircraft, aircraft, contact !== undefined);
        if (feedbackDeferred) showLocalProjectileDamage(message.damage, message.health);
      };
      if (incoming && message.transportImpact && message.shooterId === `transport:${transportViewAttemptId}`) {
        const { speed, direction } = message.transportImpact;
        feedbackDeferred = transportView?.presentProjectileImpact(message.transportImpact, mesh => {
          const round: AircraftImpactShot = { mesh, speed, direction, onImpact };
          setAssistedImpact(round, airplane, velocity, undefined, true);
          return delta => advanceAssistedImpact(round, delta);
        }) ?? false;
        if (!feedbackDeferred) onImpact();
      } else if (incoming) {
        const round = shot ?? projectile;
        if (round && message.health > 0) {
          feedbackDeferred = true;
          round.onImpact = onImpact;
          setAssistedImpact(round, airplane, velocity, undefined, true);
        } else onImpact();
      } else if (shot) {
        shot.onImpact = onImpact;
        if (target) setAssistedImpact(shot, target.plane, target.velocity);
      }
      else if (projectile?.impactTravel !== undefined) projectile.onImpact = onImpact;
      else onImpact();
    }
    if (localShot && combatQaElement) combatQaDetail = 'shot: assisted/ballistic · HIT';
    if (incoming) {
      applyLocalHull(message.health, message.maxHealth);
      if (firstImpact && !feedbackDeferred) {
        if (message.monsterFireball) audioManager.playRegisteredEvent('11', { ...positionedCue(message.impactPosition), eventKey: impactId });
        showLocalProjectileDamage(message.damage, message.health);
      }
      else updateHealthDisplay();
    } else {
      const remote = remotePlayers.get(message.playerId);
      if (remote) {
        remote.maxHealth = message.maxHealth;
        remote.health = message.health;
        recordEscortHudHealth(remote);
        remote.lastHitAt = performance.now();
        paintRemoteHullTag(remote.hullTag, remote.health, remote.maxHealth);
      }
    }
  } else if (message.type === 'repair') {
    if (message.playerId === localPlayerId) {
      const isHeart = repairHeartSprites.has(message.sourceId);
      if (message.health > health) audioManager.playCue(isHeart ? '23B' : '23C', {}, 'reward');
      if (isHeart) healthRowElement.classList.add('repaired');
      applyLocalHull(message.health, message.maxHealth);
      updateHealthDisplay();
      if (isHeart) {
        repairFeedbackElement.textContent='♥ FULL REPAIR · 100%';
        setHeartCooldown(message.sourceId,message.cooldownMs??60_000);
        repairFeedbackElement.classList.add('visible');
        window.clearTimeout(repairFeedbackTimer);
        repairFeedbackTimer = window.setTimeout(() => {
          repairFeedbackElement.classList.remove('visible');
          healthRowElement.classList.remove('repaired');
        }, 2_000);
      } else {
      }
    } else {
      const remote = remotePlayers.get(message.playerId);
      if (remote) {
        remote.maxHealth = message.maxHealth;
        remote.health = message.health;
        paintRemoteHullTag(remote.hullTag, remote.health, remote.maxHealth);
      }
    }
  } else if (message.type === 'destroyed') {
    const lastDestructionAt = recentDestructionIds.get(message.playerId) ?? -Infinity;
    if (performance.now() - lastDestructionAt < 1_500) return;
    recentDestructionIds.set(message.playerId, performance.now());
    if (recentDestructionIds.size > 32) recentDestructionIds.delete(recentDestructionIds.keys().next().value!);
    updateHumanRosterStatus(message.playerId, 'destroyed');
    const destroyedPlane = message.playerId === localPlayerId
      ? airplane
      : remotePlayers.get(message.playerId)?.plane;
    const destroyedType = message.aircraftType ?? (message.playerId === localPlayerId ? aircraftType : remotePlayers.get(message.playerId)?.aircraftType);
    const missionId = journeyAttempt?.missionId;
    const individualReplay = Boolean(journeyCrossfireMission(missionId)) && missionId!==journeyDallasMostWantedSurvival01.id || missionId === journeyDallas17.id || missionId === journeyDallas18.id || missionId === journeyDallas08.id ||
      missionId === journeyDallas09.id || missionId === journeyDallas10.id || missionId === journeyDallas12.id;
    const ending = individualReplay
      ? aircraftVictoryCandidates.find(candidate => candidate.attemptId === journeyAttempt?.attemptId && candidate.targetId === message.playerId)
      : (missionId === journeyDallas13.id || missionId === journeyDallas14.id ||
        missionId === journeyDallas17.id || missionId === journeyDallas18.id) ? aircraftVictory : null;
    const aircraftVictoryDestruction = ending?.confirmDestruction(message, destroyedPlane?.rotation.y ?? 0, destroyedPlane?.rotation, remotePlayers.get(message.playerId)?.velocity) === true;
    if (aircraftVictoryDestruction && ending) {
      if (individualReplay) playAircraftVictory(ending, destroyedPlane);
      else prepareAircraftVictoryReplay(ending, destroyedPlane);
    }

    const localKill = message.playerId !== localPlayerId && message.killerId === localPlayerId && message.cause === 'combat';
    if (localKill && !aircraftVictoryDestruction)
      audioManager.playEnemyDestroyed();

    if (destroyedType) {
      const sourcePosition = message.position && [message.position.x, message.position.y, message.position.z].every(Number.isFinite)
        ? message.position
        : destroyedPlane?.position;
      if (sourcePosition) {
        destructionPosition.set(sourcePosition.x, sourcePosition.y, sourcePosition.z);
        if (!aircraftVictoryDestruction && (message.playerId !== localPlayerId || !crashSequence))
          createDestructionEffect(destructionPosition, destroyedType);
        if (!aircraftVictoryDestruction && !localKill && message.playerId !== localPlayerId) {
          const distance=destructionPosition.distanceTo(airplane.position);
          if (distance < 2500) audioManager.playRegisteredEvent('04', positionedCue(destructionPosition));
        }
      }
    }
    if (message.playerId === localPlayerId) {
      if (!journeyMode) hapticsManager.emit('failure', `crash:${message.playerId}:${lastDestructionAt}`);
      if (!crashSequence) playCrashSound();
      clearProjectileVisuals();
      clearCombatTarget();
      localLifeState = 'destroyed';
      health = 0;
      updateHealthDisplay(true);
      if (skyDuelMode) {
        runStarted = false;
        airplane.visible = false;
      } else endRun(message.cause === 'collision' ? 'MID-AIR COLLISION' : 'DESTROYED',
        message.cause === 'collision' ? 'MID-AIR COLLISION' : killNotice(message, localPlayerId));
    } else {
      const remote = remotePlayers.get(message.playerId);
      if (remote) {
        remote.lifeState = 'destroyed';
        recordEscortHudHealth(remote, 0);
        remote.nearMissActive = false;
        remote.plane.visible = false;
        remote.identityTag.visible = false;
        remote.hullTag.visible = false;
        remote.playerProxy.visible = false;
        if (selectedCombatTarget?.remote === remote) clearCombatTarget();
      }
    }
    if (message.killerId === localPlayerId && message.cause !== 'collision') {
      // This reward cue is driven only by the server-confirmed destruction
      // event, after duplicate destruction messages have been rejected.
      if (!(journeyMode && journeyAttempt?.status === 'COMPLETED' && journeyAttempt.targetId === message.playerId)) {
        hapticsManager.emit('destruction', message.playerId);
      }
      if(airAssaultMode)showCombatMessage('ENEMY DESTROYED',true);
      if (!skyDuelMode && !airAssaultMode) {
        flightRecap.kills += 1;
        score = Math.max(score, message.killerScore);
        recordBestScore(score);
        handleContractKill();
        showCombatMessage(killNotice(message, localPlayerId), true);
      }
    }
  } else if (message.type === 'respawn') {
    const lifeState = networkLifeState(message.lifeState);
    updateHumanRosterStatus(message.playerId, 'respawning');
    if (message.playerId === localPlayerId) {
      audioManager.resetGameplayAudio();
      cinematicDirector.resetFlight();
      if (message.spawnPosition && [message.spawnPosition.x, message.spawnPosition.y, message.spawnPosition.z, message.spawnHeading].every(Number.isFinite)) {
        spawnPosition.set(message.spawnPosition.x, message.spawnPosition.y, message.spawnPosition.z);
        if(!message.bonusRecovery)spawnPosition.y = groundPlaneY(spawnPosition.x, spawnPosition.z);
        spawnHeading = message.spawnHeading!;
        airplane.position.copy(spawnPosition);
        airplane.rotation.set(0, spawnHeading, 0, 'YXZ');
        heading = spawnHeading;
        if(message.bonusRecovery&&journeyAttempt?.missionId===journeyDallasCoinHunt01.id){
          resetCrashPresentation();crashed=false;runStarted=true;onGround=false;pitch=0;roll=0;verticalSpeed=0;
          currentSpeed=message.bonusRecovery.speed;velocity.set(-Math.sin(heading)*currentSpeed,0,-Math.cos(heading)*currentSpeed);
          boostActive=false;setFlightState('FLYING');cameraRelativeOffsetInitialized=false;updateCamera(1);sendLocalState();
        }else if (portalEligible) {
          restartGame(false);
          cameraRelativeOffsetInitialized = false;
          updateCamera(1);
        } else sendLocalState();
      }
      localLifeState = lifeState;
      fireCooldown = 0;
      applyLocalHull(message.health, message.maxHealth);
      updateHealthDisplay();
    } else {
      const remote = remotePlayers.get(message.playerId);
      if (remote) {
        remote.lifeState = lifeState;
        remote.nearMissActive = false;
        remote.plane.visible = lifeState === 'alive';
        remote.identityTag.visible = lifeState === 'alive';
        remote.hullTag.visible = false;
        remote.playerProxy.visible = lifeState === 'alive';
      }
    }
  } else if (message.type === 'playerState') {
    if (message.playerId === localPlayerId) {
      localLifeState = networkLifeState(message.lifeState);
      if (localLifeState !== 'alive') fireCooldown = 0;
      applyLocalHull(message.health, message.maxHealth);
      updateHealthDisplay();
    } else {
      // Completion carries a full authoritative transform so an absent or
      // hidden remote is recreated before it becomes targetable server-side.
      updateRemotePlayer(message);
    }
  }
}

boundSocket.addEventListener('close', (event) => {
  if (stabilityQaMode) {
    stabilityQaSocketCloses += 1;
    if (boundSocket === socket) stabilityQaSocketState = boundSocket.readyState;
  }
  window.clearTimeout(welcomeTimeout);
  if (boundSocket !== socket) return;
  skyDuelUi?.stopMatchmakingAudio();
  if (missionStartCountdownPending || missionStartCountdownStartedAt !== null) {
    if (flightLaunchState === 'pending' || flightLaunchState === 'active') flightLaunchWelcomeHandled = false;
    const waitingForTransport = missionStartCountdownWaitingForTransport;
    cancelMissionStartCountdown();
    missionStartCountdownPending = true;
    missionStartCountdownWaitingForTransport = waitingForTransport;
    runStarted = false;
  }
  if (missionFocus) {
    missionObjective = null;
    missionObjectiveGuidance?.hide();
  }
  clearHeldActions();
  mobileInput.reset();
  boostActive = false;
  clearCombatTarget();
  clearProjectileVisuals();
  activePvpChallenge = null;
  worldPreparationAbort?.abort();
  clearCombatThreats();
  cityHumanRoster.clear();
  applyMissionFocus(null);
  humanRadarTracks.clear();
  gameplayInfoCard.reset();
  playersPanel.update([], null);
  cityTerritoriesPanel.update(cityTerritoryEntries(), null, false);
  for (const playerId of [...remotePlayers.keys()]) removeRemotePlayer(playerId);
  pendingEquip = undefined;
  protocolReady = false;
  profileHydrated = false;
  if (protocolBlocked || realtimeStopped || flightExitPending) return;
  if (tutorialExitPending || capacityRejected) return;
  if (event.code === realtimeClose.serverFull) { void waitForCapacity(5000); return; }
  if (event.code === realtimeClose.sessionChanged && identityTransitionInProgress) return;
  if ((event.code >= 4000 && event.code < 5000) || [1002, 1003, 1007, 1008, 1009].includes(event.code)) {
    stopRejectedConnection(event.code);
    return;
  }
  if (journeyPauseSupported && journeyMode && journeyAttempt && ['READY', 'APPROACH', 'RACING'].includes(journeyAttempt.status))
    setJourneyPaused(true);
  if (realtimePaused) return;
  if (event.code !== 1000) setConnectionWarning(true);
  scheduleRealtimeReconnect();
});
}

// Prime only the first view, before a server welcome can start the launch clock.
updateCamera(1);
await yieldLaunch();
await prepareLaunchGpu(renderer, scene, camera, yieldLaunch);
if (!networkOnline) setConnectionWarning(true);
void initialAccountStatus.finally(() => scheduleRealtimeReconnect(true));

const stateSendTimer = window.setInterval(sendLocalState, 100);
const accountStatusTimer = window.setInterval(() => {
  if (connectionReady() && !identityTransitionInProgress) void refreshAccountStatus();
}, 60_000);

function resumeRealtime(): void {
  if (realtimeStopped || protocolBlocked || realtimePaused) return;
  if (newerTabOwnsFlight()) return stopRejectedConnection(realtimeClose.replaced);
  if (!networkOnline) return setConnectionWarning(true);
  void initialAccountStatus.finally(() => scheduleRealtimeReconnect(true));
}

void monitorConnectivity((connected) => {
  networkOnline = connected;
  if (!connected) {
    pauseJourney();
    setConnectionWarning(true);
    closeRealtimeSocket('Offline');
    return;
  }
  resumeRealtime();
}, async () => {
  try {
    return (await apiFetch(apiUrl('/api/auth/status'), { cache: 'no-store' })).ok;
  } catch {
    return false;
  }
}).then((stop) => {
  if (realtimeStopped) stop();
  else stopConnectivityMonitor = stop;
});

window.addEventListener('pagehide', (event) => {
  pauseJourney();
  realtimePaused = true;
  if (!event.persisted) {
    stopMissionStory();
    realtimeStopped = true;
    stopConnectivityMonitor();
    window.clearInterval(stateSendTimer);
    window.clearInterval(accountStatusTimer);
  }
  closeRealtimeSocket(event.persisted ? 'Page cached' : 'Page hidden');
});
window.addEventListener('pageshow', (event) => {
  if (!event.persisted) return;
  realtimePaused = document.hidden;
  resumeRealtime();
});
document.addEventListener('visibilitychange', () => {
  realtimePaused = document.hidden;
  if (document.hidden) {
    pauseJourney();
    closeRealtimeSocket('Backgrounded');
    return;
  }
  resumeRealtime();
});

showActiveCheckpoint();
updateProgressHud();
updateHealthDisplay();
updatePendingAircraftEquip();
updateNavigationHud();
// The legacy Contracts UI is retired; Missions are profile-owned on the server.
savePlayerProgress(true);
animate();
