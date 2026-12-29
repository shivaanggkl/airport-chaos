import { cityDisplayNames } from '../../shared/city-display-names.mjs';
import { competitiveModes } from '../../shared/competitive-modes.mjs';
import { journeyCategorySlot, journeyCategorySlots } from '../../shared/journey-categories.mjs';
import { journeyMissionSlot } from '../../shared/journey-mission.mjs';
import { createMenuCarouselCard, createMenuCarouselArtwork, setMenuCarouselArtwork, positionMenuCarouselCard, installMenuCarouselSwipe } from './menu-card-carousel';
import { missionTimePreset } from './mission-time-presets';
import './style.css';
import { CITY_QUERY_PARAM, getCity, activeCityFromUrl, cities, resolveCityTimePreset, type CityDefinition } from './cities';
import type { CityTimeOfDay } from './city-visuals';
import { AircraftGarage, type GarageProfile } from './garage';
import { aircraftDefinitions, aircraftDisplayName, type AircraftType } from './aircraft';
import { HomeHangar, homeMultiplayerModes, type HomeMultiplayerMode, type HomeHangarData } from './home-hangar';
import { getSponsorCatalog, type PublicSponsor } from './sponsorship-catalog';
import { publicSponsorshipEnabled } from '../../shared/advertising-packages.mjs';
import { setSponsorMeasurementCatalog, flushSponsorMeasurements } from './sponsorship-measurement';
import type { BusinessRoute } from './advertise-page';
import { isFreeFlyLaunchMode, LAUNCH_MODE_PARAM, type LaunchMode } from './launch-mode';
import { AppShellHeader, type AppShellActive } from './app-shell';
import { showPendingRankHelmetUnlock } from './rank-helmet-unlock';
import { createLockIcon } from './lock-icon';
import { HubInfoDialog } from './hub-info-dialog';
import { closeFlightDialog } from './flight-dialog';
import { GameStore } from './game-store';
import { localQaPaintParameter, selectedFirehawkQaPaint } from './firehawk-qa-paints';
import { creditAircraftOffers, publicStoreCatalog, type PublicStoreCatalogItem } from '../../shared/store-catalog.mjs';
import { MissionJourney, missionJourneyStages } from './mission-journey';
import { ownsStoreAircraft, storeAircraftTab, storeFeatured, storeItemState, storeEquipAppearanceId, isStoreItemEquipped, type StoreItem, type StoreCategory } from './store-catalog';
import { PilotMenu, type PilotMenuAccountResult, type PilotMenuData, type PilotMenuSection, type PilotProfileSummary } from './pilot-menu';
import { BrandLoadingScreen } from './startup-loading';
import { loadAirportChaosLogo } from './brand';
import { aircraftDisplayOrder } from '../../shared/aircraft-economy.mjs';
import { cosmeticCatalog, isBluejaySkyDuelPaint, isStandaloneBluejayPaint } from '../../shared/cosmetics.mjs';
import { skyTokenPacks, type SkyTokenPackId } from '../../shared/sky-token-economy.mjs';
import { SkyTokenStore, type SkyTokenOffer } from './sky-token-store';
import { PLAYER_STORAGE_KEY, pendingImport, setPendingImport } from './player-storage';
import { legacyProfile, pilotGuard, validPilotId } from './profile-sync';
import { takeJourneyCompletionReceipt } from './journey-reward-receipt';
import { setFlightLaunchAircraft } from './flight-launch-aircraft';
import { dallasDisplayNames as place } from '../../shared/dallas-display-names.mjs';
import { cityCapabilities, cityPublicSlugs } from '../../shared/city-registry.mjs';
import { beginFirehawkCheckout, restoreFirehawkPurchase, verifyCheckoutReturn } from './firehawk-checkout';
import { requestGameplay, cancelAdmission } from './gameplay-admission';
import { apiFetch, apiUrl, accountAccessReady, iosSponsorVisible, multiplayerAllowed, appStoreRelease, freeIosBuild, internalTestFlight, nativeStoreKitBuild, referralUrl, testingBackend, reviewSandbox } from './transport';
import { publicPushDeliveryEnabled } from '../../shared/push.mjs';
import { loadNativeSkyTokenOffers, nativePurchaseProvider, purchaseNativeFirehawk, purchaseNativeSkyTokenPack, recoverNativeSkyTokenPurchases, restoreNativeFirehawk, watchNativeSkyTokenUpdates } from './native-purchases';
import { missionsForCity } from '../../shared/city-missions.mjs';
import { territoriesForCity } from '../../shared/city-territories.mjs';
import { acquireNativeCredential, configuredProviders, type AuthProviders, clearNativeProviderState, nativeAuthPlatform, type NativeAuthChallenge } from './native-auth';
import { closeTopUiLayer, registerUiBackLayer, uiBackPriority } from './ui-back-navigation';
import { audioManager, type AudioLevels } from './audio-manager';
import { bindGameplayTap } from './gameplay-tap';
import { hapticsManager } from './haptics-manager';
import { rewardedAdProvider, type RewardedAdAttempt } from './rewarded-ads';
import { Share } from '@capacitor/share';
import { Capacitor } from '@capacitor/core';
import { recordProductIntent, syntheticAnalytics } from './product-analytics';
import { persistMobileControlPlacement, persistPitchInverted, preferredGraphicsQuality, preferredMobileControlLayout, preferredPitchInverted, resetPreferredMobileControlLayout } from './mobile-input';
import milwaukeeJourneyImage from './help-assets/runway.avif';

audioManager.install();
audioManager.setMenuMusicDesired(true);

const hubMusicToggle = document.querySelector<HTMLButtonElement>('#hub-music-toggle')!;
const flightMusicToggle = document.querySelector<HTMLButtonElement>('#flight-music-toggle')!;
const musicToggleIcon = document.querySelector<HTMLTemplateElement>('#music-toggle-icon')!;
const musicToggles = [hubMusicToggle, flightMusicToggle];
for (const button of musicToggles) button.append(musicToggleIcon.content.cloneNode(true));
audioManager.onPlaylistMuteChange(muted => {
  for (const button of musicToggles) {
    button.setAttribute('aria-pressed', String(muted));
    button.title = muted ? 'Unmute background music' : 'Mute background music';
  }
});
const togglePlaylistMusic = () => audioManager.togglePlaylistMuted();
hubMusicToggle.addEventListener('click', togglePlaylistMusic);
bindGameplayTap(flightMusicToggle, togglePlaylistMusic);

const gameRoot = document.querySelector<HTMLElement>('#game-root')!;
const brandLoadingElement = document.querySelector<HTMLElement>('#brand-loading')!;
const homeHangarElement = document.querySelector<HTMLElement>('#home-hangar')!;
const gameStoreElement = document.querySelector<HTMLElement>('#game-store')!;
const missionJourneyElement = document.querySelector<HTMLElement>('#mission-journey')!;
const citySelector = document.querySelector<HTMLElement>('#city-selector')!;
const cityOptions = document.querySelector<HTMLElement>('#city-options')!;
const cityJourneyTrack = cityOptions.querySelector<HTMLElement>('[data-city-journey-track]')!;
const cityJourneyPrevious = cityOptions.querySelector<HTMLButtonElement>('[data-city-previous]')!;
const cityJourneyNext = cityOptions.querySelector<HTMLButtonElement>('[data-city-next]')!;
const cityHelp = document.querySelector<HTMLButtonElement>('#city-help')!;
const cityHelpDialog = document.querySelector<HTMLElement>('#city-help-dialog')!;
const cityHelpCopy = document.querySelector<HTMLElement>('#city-help-copy')!;
const timeOptions = document.querySelector<HTMLElement>('#time-options')!;
const multiplayerFreeFly = document.querySelector<HTMLButtonElement>('#multiplayer-free-fly')!;
const cityBack = document.querySelector<HTMLButtonElement>('#city-back')!;
const citySelectTitle = document.querySelector<HTMLElement>('#city-select-title')!;
const citySelectDescription = document.querySelector<HTMLElement>('#city-select-description')!;
const citySelectionError = document.querySelector<HTMLElement>('#city-selection-error')!;
const garageOverlay = document.querySelector<HTMLElement>('#garage-overlay')!;
const pilotMenuOverlay = document.querySelector<HTMLElement>('#pilot-menu-overlay')!;
const startupLoading = new BrandLoadingScreen(brandLoadingElement);
const menuHeader = document.querySelector<HTMLElement>('#app-shell-header')!;
let menuEntrancesEnabled = false;
let menuEntranceCleanup: number | undefined;
let menuEntranceRoot: HTMLElement | undefined;
let menuEntranceItems: HTMLElement[] = [];

function menuContentFor(root: HTMLElement): HTMLElement[] {
  const selectors = root === homeHangarElement ? ['.home-hangar-missions', '.home-hangar-free-fly', '.home-hangar-store', '.home-hangar-sponsor', '.home-hangar-utilities']
    : root === citySelector ? [citySelector.dataset.view === 'time' || citySelector.dataset.view === 'multiplayer' ? '.city-options' : '.city-journey', '.city-help']
    : root === missionJourneyElement ? ['.mission-journey-map', '.mission-journey-detail']
    : root === gameStoreElement ? ['.store-category-rail', '.store-content', '.store-notice']
    : root === garageOverlay ? ['.garage-card']
    : root === pilotMenuOverlay ? ['.pilot-menu-card']
    : root.classList.contains('sky-token-overlay') ? ['.sky-token-panel'] : [];
  return selectors.flatMap(selector => {
    const item = root.querySelector<HTMLElement>(selector);
    return item && !item.hidden ? [item] : [];
  });
}

function clearMenuEntrance(): void {
  if (menuEntranceCleanup !== undefined) window.clearTimeout(menuEntranceCleanup);
  menuEntranceCleanup = undefined;
  menuHeader.classList.remove('menu-entrance-ready', 'menu-entrance');
  for (const item of menuEntranceItems) {
    item.classList.remove('menu-entrance-ready', 'menu-entrance');
    item.style.removeProperty('--menu-entrance-delay');
  }
  menuEntranceItems = [];
  menuEntranceRoot = undefined;
}

function prepareMenuEntrance(root: HTMLElement): void {
  clearMenuEntrance();
  menuEntranceRoot = root;
  if (!menuHeader.hidden) menuHeader.classList.add('menu-entrance-ready');
  menuEntranceItems = menuContentFor(root);
  menuEntranceItems.forEach((item, index) => {
    item.style.setProperty('--menu-entrance-delay', `${130 + index * 90}ms`);
    item.classList.add('menu-entrance-ready');
  });
}

function playMenuEntrance(root: HTMLElement): void {
  if (!menuEntrancesEnabled) return;
  prepareMenuEntrance(root);
  // Force the prepared state before starting a repeat visit to the same page.
  void root.offsetWidth;
  revealMenuEntrance();
}

function revealMenuEntrance(): void {
  if (!menuEntranceRoot) return;
  menuHeader.classList.replace('menu-entrance-ready', 'menu-entrance');
  for (const item of menuEntranceItems) item.classList.replace('menu-entrance-ready', 'menu-entrance');
  menuEntranceCleanup = window.setTimeout(clearMenuEntrance, 1_200);
}
const missionJourney = new MissionJourney(missionJourneyElement, playJourneyMission, openMissionDetails, closeMissionDetails);
let journeyAttemptId: string | undefined;
let journeyLaunchPending = false;
let pendingAircraftSelection: Promise<boolean> | undefined;

function trackAircraftSelection<T>(operation: Promise<T>, confirmed: (value: T) => boolean): Promise<T> {
  const completion = operation.then(confirmed, () => false);
  pendingAircraftSelection = completion;
  void completion.then(() => { if (pendingAircraftSelection === completion) pendingAircraftSelection = undefined; });
  return operation;
}
let journeyAttemptMission: 'mission-most-wanted-survival-01' | 'mission-capture-three-01' | 'mission-territory-hold-01' | 'mission-territory-domination-01' | 'mission-territory-defense-01' | 'mission-twin-hunters-01' | 'mission-coin-hunt-01' | 'mission-sharpshooter-01' | 'mission-sharpshooter-02' | 'mission-sharpshooter-03' | 'mission-sharpshooter-04' | 'mission-sharpshooter-05' | 'mission-airport-hop-01' | 'mission-capture-01' | 'mission-01' | 'mission-02' | 'mission-03' | 'mission-04' | 'mission-05' | 'mission-06' | 'mission-07' | 'mission-08' | 'mission-09' | 'mission-10' | 'mission-11' | 'mission-12' | 'mission-13' | 'mission-14' | 'mission-16' | 'mission-17' | 'mission-18' | 'mission-19' | 'mission-20' | 'mission-21' | 'mission-22' | 'mission-23' | 'mission-24' = 'mission-01';

function abandonPendingJourneyLaunch(): void {
  const attemptId = journeyAttemptId;
  journeyAttemptId = undefined;
  if (!attemptId) return;
  void apiFetch(apiUrl(`/api/journey/dallas/${journeyAttemptMission}/abandon`), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ attemptId }),
  }).catch(() => undefined);
}

type JourneyProgressEntry = { eligible?: boolean; completed?: boolean; coinsCollected?: number; firstAttemptId?: string };
type JourneyProgressResponse = JourneyProgressEntry & { bonusRounds?: Record<string,JourneyProgressEntry>; } & { [key: `mission${string}`]: JourneyProgressEntry | undefined };
function missionProgress(progress: JourneyProgressResponse, id: string): JourneyProgressEntry | undefined {
  if(journeyCategorySlot(id)?.kind==='bonus')return progress.bonusRounds?.[id]??(id==='journey-dallas-coin-hunt-01'?progress.missionCoinHunt01:undefined);
  return id === 'journey-dallas-most-wanted-survival-01' ? progress.missionMostWantedSurvival01 : id === 'journey-dallas-territory-domination-01' ? progress.missionTerritoryDomination01 : id === 'journey-dallas-territory-hold-01' ? progress.missionTerritoryHold01 : id === 'journey-dallas-capture-three-01' ? progress.missionCaptureThree01 : id === 'journey-dallas-territory-defense-01' ? progress.missionTerritoryDefense01 : id === 'journey-dallas-twin-hunters-01' ? progress.missionTwinHunters01 : id === 'journey-dallas-coin-hunt-01' ? progress.missionCoinHunt01 : id === 'journey-dallas-sharpshooter-05' ? progress.missionSharpshooter05 : id === 'journey-dallas-sharpshooter-04' ? progress.missionSharpshooter04 : id === 'journey-dallas-sharpshooter-03' ? progress.missionSharpshooter03 : id === 'journey-dallas-sharpshooter-02' ? progress.missionSharpshooter02 : id === 'journey-dallas-sharpshooter-01' ? progress.missionSharpshooter01 : id === 'journey-dallas-airport-hop-01' ? progress.missionAirportHop01 : id === 'journey-dallas-capture-01' ? progress.missionCapture01 : id === 'journey-dallas-01' ? progress : progress[`mission${id.slice(-2)}`];
}
let journeyProgressRevision = 0;
let journeyProgressOwner: string | undefined;
async function refreshJourneyProgress(): Promise<JourneyProgressResponse | undefined> {
  const revision = ++journeyProgressRevision;
  const pilotId = garageIdentity.pilotId;
  if (journeyProgressOwner !== pilotId) {
    journeyProgressOwner = pilotId;
    missionJourney.setProgress({});
  }
  const current = (): boolean => revision === journeyProgressRevision && garageIdentity.pilotId === pilotId;
  try {
    const response = await apiFetch(apiUrl('/api/journey/dallas'), { cache: 'no-store' });
    if (!current()) return undefined;
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        missionJourney.setSignInRequired(false);
        missionJourney.setProgress({});
      }
      if (response.status === 403 && hubAccount.state === 'account') await refreshHubPilotData();
      return undefined;
    }
    const progress = await response.json() as JourneyProgressResponse;
    if (!current()) return undefined;
    missionJourney.setSignInRequired(false);
    missionJourney.setProgress(Object.fromEntries(missionJourneyStages.map(({ id }) => [id, missionProgress(progress, id) ?? {}])));
    return progress;
  } catch {
    // A temporary network failure must not replace this pilot's last confirmed progress with zero.
    return undefined;
  }
}

async function playJourneyMission(confirmedBonusId?: string): Promise<void> {
  if (journeyLaunchPending) return;
  if (!dallasUnlocked()) return;
  cityJourneyMode = 'missions';
  const stage = missionJourneyStages.find(stage => stage.id === missionJourney.selectedMissionId);
  if (stage?.implementation !== 'playable') return;
  if (missionJourney.isBonusReplay && confirmedBonusId !== stage.id) {
    const trigger = missionJourneyElement.querySelector<HTMLButtonElement>('[data-mission-play]')!;
    hubInfoDialog.openBonusReplay(trigger, () => {
      if (missionJourney.isOpen && missionJourney.selectedMissionId === stage.id) void playJourneyMission(stage.id);
    });
    return;
  }
  const mission = stage.missionId.replace('journey-dallas-', 'mission-') as typeof journeyAttemptMission;
  journeyLaunchPending = true;
  try {
    if (pendingAircraftSelection && !await pendingAircraftSelection) throw new Error('Aircraft change was not confirmed');
    if (mission === 'mission-13') {
      const readiness = await apiFetch(apiUrl('/api/journey/dallas'), { cache: 'no-store' });
      const progress = readiness.ok ? await readiness.json() as { mission13?: { definitionVersion?: number } } : undefined;
      if (progress?.mission13?.definitionVersion !== 1) throw new Error('First Contact needs a server update. Please try again later.');
    }
    if (mission === 'mission-14') {
      const readiness = await apiFetch(apiUrl('/api/journey/dallas'), { cache: 'no-store' });
      const progress = readiness.ok ? await readiness.json() as { mission14?: { definitionVersion?: number } } : undefined;
      if (progress?.mission14?.definitionVersion !== 1) throw new Error('This mission needs a server update. Please try again later.');
    }
    const response = await requestGameplay({
      url: apiUrl(`/api/journey/dallas/${mission}/launch`),
      init: { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(stage.kind === 'bonus' ? { bonusSlotId: stage.id } : {}) },
    });
    if (!response) return;
    if (!response.ok) {
      const failure = await response.json().catch(() => undefined) as { error?: unknown } | undefined;
      throw new Error(typeof failure?.error === 'string' ? failure.error : 'Unable to start this mission. Please try again.');
    }
    const result = await response.json() as { attempt?: { attemptId?: string } };
    if (!result.attempt?.attemptId) throw new Error('Mission attempt was missing');
    journeyAttemptId = result.attempt.attemptId;
    journeyAttemptMission = mission;
    const dallas = cities.find(city => city.id === 'dallas' && city.status === 'available');
    if (!dallas) throw new Error('Dallas is unavailable');
    citySelector.hidden = true;
    await enterCity(dallas, missionTimePreset(journeyMissionSlot(stage.missionId)!));
  } catch (error) {
    cancelAdmission();
    console.error('[journey] Mission launch failed', import.meta.env.DEV ? error : undefined);
    if (entryState === 'FLIGHT' && gameRoot.hidden) showMissionJourney(false, false);
    await refreshJourneyProgress();
    missionJourneyElement.querySelector<HTMLElement>('[data-mission-objective]')!.textContent =
      error instanceof Error ? error.message : 'Unable to start this mission. Please try again.';
  } finally {
    journeyLaunchPending = false;
  }
}
const reviewKeySuffix = reviewSandbox ? ':app-review' : '';
const PENDING_FLY_STORAGE_KEY = 'airport-chaos-pending-fly-v1' + reviewKeySuffix;
const PENDING_STORE_STORAGE_KEY = 'airport-chaos-pending-store-v1' + reviewKeySuffix;
const PENDING_REFERRAL_STORAGE_KEY = 'airport-chaos-pending-referral-v1' + reviewKeySuffix;
const referralCodePattern = /^(?:[A-Z0-9]{4}-[A-Z0-9]{4}|[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5})$/i;
let activeReferralCode: string | undefined;
function pendingReferralCode(): string | undefined {
  try {
    const code = sessionStorage.getItem(PENDING_REFERRAL_STORAGE_KEY);
    return code && referralCodePattern.test(code) ? code.toUpperCase() : activeReferralCode;
  } catch { return activeReferralCode; }
}
function setPendingReferralCode(code?: string): void {
  activeReferralCode = code;
  try {
    if (code) sessionStorage.setItem(PENDING_REFERRAL_STORAGE_KEY, code.toUpperCase());
    else sessionStorage.removeItem(PENDING_REFERRAL_STORAGE_KEY);
  } catch { /* the current invite URL still works in this page session */ }
}

async function copyReferralInvite(code: string): Promise<{ ok: boolean; message: string }> {
  const url = referralUrl(code);
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url);
    else {
      const field = document.createElement('textarea');
      field.value = url; field.style.position = 'fixed'; field.style.opacity = '0';
      document.body.append(field); field.select();
      const copied = document.execCommand('copy'); field.remove();
      if (!copied) throw new Error('Clipboard unavailable');
    }
    return { ok: true, message: 'Invite link copied' };
  } catch { return { ok: false, message: 'Unable to copy link. Select the link above to share it.' }; }
}

async function shareReferralInvite(code: string): Promise<{ ok: boolean; message: string }> {
  const url = referralUrl(code);
  const title = 'Fly Airport Chaos with me';
  const text = 'Create a new pilot account with my invite and earn 500 Credits after your first real flight.';
  try {
    if (nativeAuthPlatform) await Share.share({ title, text, url, dialogTitle: 'Invite a pilot' });
    else if (navigator.share) await navigator.share({ title, text, url });
    else return copyReferralInvite(code);
    return { ok: true, message: 'Invite ready to share' };
  } catch (error) {
    if (error instanceof Error && /cancel|abort/i.test(error.message)) return { ok: false, message: 'Sharing cancelled' };
    return copyReferralInvite(code);
  }
}

type GarageIdentity = {
  pilotId: string; displayName: string; credits: number; selectedAircraft: AircraftType;
};
type RemoteGarageProfile = GarageProfile & {
  creditRevision?: number;
  season?: PilotMenuData['progression']['season'];
  profileSummary?: PilotProfileSummary;
  pilotId?: string; pilotName?: string; score?: number; skyTokens?: number;
  totalDistance?: number; successfulLandings?: number;
  discoveries?: Record<string, string[]>;
  legacyImportPending?: boolean; legendaryPilot?: boolean;
  tutorial?: { version: 'tutorial_v1'; status: 'new' | 'started' | 'completed' | 'skipped'; completedAt?: number; dallasUnlocked: boolean };
  kills?: number; deaths?: number;
  pilotProgress?: { xp: number; level: number; title: string; rankId?: string; nextLevelXp: number };
  profileCosmetics?: { ownedPremiumBadges: string[]; ownedAvatarFrames: string[]; equippedPremiumBadge: string | null; equippedAvatarFrame: string };
  missions?: Partial<Record<string, { active?: { missionId: string; attemptId?: string; progress: number }; completions: Record<string, { count: number; lastCompletedAt: number }> }>>;
  objectives?: Partial<Record<string, {
    dailyId?: string; weeklyId?: string;
    daily?: Array<{ label: string; progress: number; target: number; completed: boolean; reward: number }>;
    weekly?: Array<{ label: string; progress: number; target: number; completed: boolean; reward: number }>;
  }>>;
  mastery?: Partial<Record<string, { xp: number; level: number; unlockedRewards: string[] }>>;
  dailyStreak?: { current: number; longest: number; cycleDay: number; nextReward: number };
  dailyReward?: { schedule: number[]; nextDay: number; nextAmount: number; claimable: boolean; claimedDays: number[]; claimCount: number; lastClaimedAt?: number; nextEligibleAt: number };
  personalRecords?: Record<string, { value: number; cityId?: string; achievedAt: number }>;
  weeklyReward?: { weekId: string; rank: number; category: string; credits: number; badge: string; badgeExpiresAt: number };
  referral?: {
    code: string; status: string; joinedCount: number; qualifiedCount: number; rewardedCount: number; earnedCredits: number;
    inviterRewardsInWindow: number; inviterRewardsRemaining: number; nextInviterRewardAt?: number;
  };
};
type HubAccountStatus = Pick<PilotMenuData['account'], 'state' | 'email' | 'providers'> & { avatarUrl?: string };
function identity(): GarageIdentity {
  let value: Partial<GarageIdentity> = {};
  try { value = JSON.parse(localStorage.getItem(PLAYER_STORAGE_KEY) ?? '{}') ?? {}; } catch { /* use defaults */ }
  legacy = reviewSandbox ? undefined : legacyProfile(value);
  const pilotId = validPilotId(value.pilotId)
    ? value.pilotId : (typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `pilot-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const displayName = typeof value.displayName === 'string' && value.displayName.trim() ? value.displayName.slice(0, 20) : 'Pilot';
  return {
    pilotId, displayName,
    credits: typeof value.credits === 'number' ? value.credits : 0,
    selectedAircraft: value.selectedAircraft ?? 'trainer',
  };
}
let legacy: ReturnType<typeof legacyProfile>;
const garageIdentity = identity();
let pilotRevision = 0;
function homePilotGuard(target = garageIdentity.pilotId) {
  const revision = pilotRevision;
  const initial = garageIdentity.pilotId;
  const state = hubAccount.state;
  return pilotGuard(target, () => revision === pilotRevision && initial === garageIdentity.pilotId && state === hubAccount.state);
}
function pilotHeaders(pilotId = garageIdentity.pilotId) {
  return { 'Content-Type': 'application/json', 'X-Expected-Pilot': pilotId };
}
function recordGarageBusinessEvent(event: 'fighter_modal_viewed' | 'fighter_purchase_clicked'): void {
  if (!syntheticAnalytics) return;
  const url = apiUrl('/api/profile');
  void apiFetch(url, { method: 'POST', headers: pilotHeaders(), body: JSON.stringify({ analyticsEvent: event }) }).catch(() => undefined);
}
let garageProfile: GarageProfile = { credits: garageIdentity.credits, skyTokens: 0, selectedAircraft: garageIdentity.selectedAircraft, unlockedAircraft: ['trainer'] };
let skyTokenCheckoutEnabled = false;
let skyTokenSpendingEnabled = false;
let skyTokenRecoveryEnabled = false;
let skyTokenOffers: SkyTokenOffer[] = [];
const stagingTokenStorePreview = import.meta.env.MODE === 'staging' && nativePurchaseProvider === 'apple' && testingBackend && import.meta.env.VITE_STAGING_TOKEN_STORE_PREVIEW === 'true';
let skyTokenCatalogKey: string | undefined;
let nativeSkyTokenRecoveryPilotId: string | undefined;
let nativeSkyTokenPurchasePending = false;
let nativeSkyTokenRecoveryInFlight = false;
let nativeSkyTokenRecoveryQueued = false;
let authoritativeHomeProfile: RemoteGarageProfile | undefined;
let hubProviders: AuthProviders | undefined;
let hubAccount: HubAccountStatus = { state: 'guest', providers: { password: false, google: false, apple: false } };
let hubAccountNotice: PilotMenuData['account']['notice'];
let hubRewardNotice: string | undefined;
// Anchor countdowns to verified server time, independent of device clock changes.
let serverTimeOffset = Date.now() - performance.now();
const hubServerTime = () => serverTimeOffset + performance.now();
function syncRewardClock(serverNow?: number): void {
  if (Number.isFinite(serverNow)) serverTimeOffset = serverNow! - performance.now();
}
type RewardedAdAttemptStatus = 'CREATED' | 'AD_STARTED' | 'PENDING_VERIFICATION' | 'REWARDED' | 'CLOSED_WITHOUT_REWARD' | 'FAILED' | 'EXPIRED';
type RewardedAdStatus = {
  creditRewardsEnabled: boolean;
  supported: boolean; provider?: 'ADMOB'; platform?: 'ios' | 'android'; rewardCredits: number; rewardCreditsByStep: readonly number[]; maxRewards: number; remaining: number;
  windowStartedAt?: number; windowEndsAt?: number;
  activeAttempt?: { attemptId: string; status: RewardedAdAttemptStatus; expiresAt: number; continuation: boolean };
  serverNow: number;
};
let hubRewardedAdStatus: RewardedAdStatus | undefined;
let hubRewardedAdNotice: string | undefined;
let hubRewardedAdPhase: 'idle' | 'loading' | 'playing' | 'verifying' = 'idle';
let rewardedAdPollGeneration = 0;
let hubFlyIntent = false;
let hubFlyMode: CityJourneyMode = 'missions';
let hubFlyGateActive = false;
const hubInfoDialog = new HubInfoDialog();
let nativePush: import('./native-push').NativePush | undefined;
let notificationSection: PilotMenuData['notificationSection'];
let notificationBoards: PilotMenuData['leaderboards'] = [];
let advertiseOverlay: HTMLElement | undefined;
let advertiseController: { setRoute: (route: BusinessRoute, sponsorId?: string) => void; destroy: () => void } | undefined;
let advertiseReturnFocus: HTMLElement | undefined;
async function openAdvertisePage(trigger: HTMLElement, restoredRoute?: BusinessRoute, sponsorId?: string, detailIntentSource?: 'HUB'): Promise<void> {
  if (!(publicSponsorshipEnabled || iosSponsorVisible()) || advertiseOverlay) return;
  const { mountAdvertiseExperience } = await import('./advertise-page');
  advertiseReturnFocus = trigger;
  advertiseOverlay = document.createElement('div');
  advertiseOverlay.className = 'advertise-overlay';
  document.body.append(advertiseOverlay);
  const openRoute = (route: BusinessRoute, id?: string) => {
    window.history.pushState({ airportChaosBusiness: route, sponsorId: id }, '', route === 'details' ? `/sponsors/${id}` : `/${route}`);
    advertiseController?.setRoute(route, id);
  };
  advertiseController = mountAdvertiseExperience(advertiseOverlay, {
    route: restoredRoute ?? 'advertise', sponsorId, detailIntentSource, embeddedHeader: true,
    onRouteChange: route => { if (advertiseOverlay) advertiseOverlay.dataset.businessRoute = route; showAppHeader(undefined); },
    onNavigate: openRoute, onClose: () => window.history.back(),
  });
  if (!restoredRoute || (restoredRoute === 'details' && window.history.state?.airportChaosBusiness !== 'details')) openRoute(restoredRoute ?? 'advertise', sponsorId);
  appHeader.focusBack();
}
registerUiBackLayer({
  id: 'advertise-page', priority: uiBackPriority.blockingModal,
  isActive: () => Boolean(advertiseOverlay),
  close: () => { if (skyTokenStore.isOpen()) skyTokenStore.close(); else window.history.back(); },
});
const appHeader = new AppShellHeader(document.querySelector<HTMLElement>('#app-shell-header')!, {
  home: () => { void showHome(); },
  back: () => { hapticsManager.emit('selection'); closeTopUiLayer(); },
  advertise: trigger => { hapticsManager.emit('selection'); void openAdvertisePage(trigger); },
  friends: trigger => { hapticsManager.emit('selection'); hubInfoDialog.openFriends(trigger); },
  store: () => { hapticsManager.emit('selection'); void openGameStore(); },
  garage: () => { hapticsManager.emit('selection'); void openStartGarage(entryState === 'STORE' || (entryState === 'PILOT_MENU' && hubPilotMenuReturnState === 'STORE') ? 'STORE' : missionJourneyReturnPending ? 'MISSION_JOURNEY' : 'HANGAR'); },
  rewards: () => { hapticsManager.emit('selection'); void openHubRewards(); },
  profile: () => { hapticsManager.emit('selection'); void openHubPilotMenu('PROFILE', true, !missionJourneyReturnPending); },
  skyTokens: () => {
    hapticsManager.emit('selection');
    void openSkyTokenStore();
  },
});
const skyTokenStore = new SkyTokenStore(async packId => {
  if (internalTestFlight) return;
  if (!skyTokenCheckoutEnabled || stagingTokenStorePreview) return;
  if (hubAccount.state !== 'account') {
    skyTokenStore.setMessage('');
    promptPurchaseSignIn(undefined, () => { skyTokenStore.close(); void openHubPilotMenu('PROFILE'); });
    return;
  }
  const pilotId = garageIdentity.pilotId;
  const pilot = homePilotGuard();
  try {
    if (nativePurchaseProvider) {
      const result = await purchaseNativeSkyTokenPack(packId, pilotId, pilot.current);
      if (!pilot.current() || (result.state === 'completed' && !pilot.accepts(result.profile))) return;
      if (result.state === 'cancelled') { skyTokenStore.setMessage('Purchase cancelled.'); return; }
      if (result.state === 'pending') { nativeSkyTokenPurchasePending = true; skyTokenStore.setMessage('Purchase pending. Sky Tokens will arrive after verification.'); return; }
      applyAuthoritativeHomeProfile(result.profile as RemoteGarageProfile);
      garage.updateProfile(garageProfile);
      if (gameStore.isOpen()) gameStore.update(garageProfile, true);
      skyTokenStore.updateBalance(garageProfile.skyTokens ?? 0);
      skyTokenStore.setMessage(nativeStoreKitBuild
        ? `Purchase verified · REF ${result.reference}`
        : result.applied
        ? `+${skyTokenPacks[packId].tokens.toLocaleString()} SKY TOKENS · REF ${result.reference ?? 'AVAILABLE'}`
        : `Purchase already verified · REF ${result.reference ?? 'AVAILABLE'}`);
      if (result.applied) { audioManager.playPurchaseSuccess(); hapticsManager.emit('rewardSuccess', result.reference ? `tokens:${result.reference}` : undefined); }
      return;
    }
    if (nativeStoreKitBuild) return;
    const response = await apiFetch(apiUrl('/api/sky-tokens/checkout'), { method: 'POST', headers: pilotHeaders(pilotId), body: JSON.stringify({ packId }) });
    const result = await response.json() as { url?: string; error?: string };
    if (pilotId !== garageIdentity.pilotId) return;
    if (!response.ok || !result.url) throw new Error(result.error ?? 'Checkout unavailable.');
    const checkout = new URL(result.url);
    if (checkout.protocol !== 'https:' || checkout.host !== 'checkout.stripe.com' || checkout.username || checkout.password) throw new Error('Invalid checkout destination.');
    if (entryState === 'STORE') {
      try { sessionStorage.setItem(PENDING_STORE_STORAGE_KEY, JSON.stringify(gameStore.getContext())); } catch { /* Checkout still works without return context. */ }
    }
    window.location.assign(checkout.href);
  } catch (error) {
    if (!pilot.current()) return;
    if (nativeStoreKitBuild) nativeSkyTokenPurchasePending = true;
    skyTokenStore.setMessage(error instanceof Error ? error.message : 'Unable to start purchase. Please try again.');
  }
}, () => showAppHeader(entryState === 'AIRCRAFT' ? 'GARAGE' : entryState === 'STORE' ? 'STORE' : undefined));

let catalogEpoch = 0;
if (nativeStoreKitBuild) document.addEventListener('airport-store-eligibility', () => {
  catalogEpoch++;
  skyTokenCatalogKey = undefined;
  skyTokenCheckoutEnabled = false;
  skyTokenOffers = [];
  if (skyTokenStore.isOpen()) skyTokenStore.close(true);
  garage.setTokenCommerce(skyTokenSpendingEnabled, false);
  gameStore.setTokenAvailability(skyTokenSpendingEnabled, false);
  void refreshSkyTokenCatalog().catch(() => { /* Keep existing balances and hide unavailable offers. */ });
});

async function refreshSkyTokenCatalog(): Promise<void> {
  if (internalTestFlight || (nativeStoreKitBuild && nativePurchaseProvider !== 'apple')) return;
  const pilot = homePilotGuard();
  const epoch = catalogEpoch;
  const catalogKey = [garageIdentity.pilotId, hubAccount.state].join(':');
  if (skyTokenCatalogKey === catalogKey) return;
  const response = await apiFetch(apiUrl('/api/sky-tokens/catalog'), { cache: 'no-store' });
  if (!response.ok) throw new Error('Store configuration unavailable');
  const result = await response.json() as {
    checkoutEnabled?: boolean; spendingEnabled?: boolean; recoveryEnabled?: boolean;
    packs?: Array<{ id: string; tokens: number; usdCents: number }>;
  };
  const signedIn = hubAccount.state === 'account';
  const checkout = result.checkoutEnabled === true && !stagingTokenStorePreview &&
    (signedIn || configuredProviders(hubProviders).length > 0);
  const useNativePrices = Boolean(nativePurchaseProvider && checkout);
  const nativeOffers = useNativePrices ? await loadNativeSkyTokenOffers() : {};
  if (epoch !== catalogEpoch || !pilot.current()) return;
  const showOffers = checkout || stagingTokenStorePreview;
  skyTokenOffers = showOffers ? (result.packs ?? []).flatMap(pack => {
    const id = pack.id as SkyTokenPackId;
    if (!Object.hasOwn(skyTokenPacks, id) || pack.tokens !== skyTokenPacks[id].tokens || pack.usdCents !== skyTokenPacks[id].usdCents) return [];
    const price = useNativePrices ? nativeOffers[id]?.localizedPrice : `$${(pack.usdCents / 100).toFixed(2)}`;
    return price ? [{ id, tokens: pack.tokens, price }] : [];
  }) : [];
  const completeCatalog = skyTokenOffers.length === Object.keys(skyTokenPacks).length &&
    new Set(skyTokenOffers.map(offer => offer.id)).size === skyTokenOffers.length;
  skyTokenCatalogKey = !showOffers || completeCatalog ? catalogKey : undefined;
  skyTokenCheckoutEnabled = checkout && completeCatalog;
  skyTokenSpendingEnabled = signedIn && result.spendingEnabled === true;
  skyTokenRecoveryEnabled = signedIn && result.recoveryEnabled === true;
  garage.setTokenCommerce(skyTokenSpendingEnabled, skyTokenCheckoutEnabled);
  gameStore.setTokenAvailability(skyTokenSpendingEnabled, skyTokenCheckoutEnabled);
  showAppHeader(entryState === 'AIRCRAFT' ? 'GARAGE' : entryState === 'STORE' ? 'STORE' : undefined);
  if (skyTokenRecoveryEnabled && nativePurchaseProvider && nativeSkyTokenRecoveryPilotId !== garageIdentity.pilotId) {
    nativeSkyTokenRecoveryPilotId = garageIdentity.pilotId;
    void recoverPendingNativeSkyTokens();
  }
}

async function recoverPendingNativeSkyTokens(): Promise<void> {
  if (!nativePurchaseProvider || !skyTokenRecoveryEnabled || hubAccount.state !== 'account') return;
  if (nativeSkyTokenRecoveryInFlight) { nativeSkyTokenRecoveryQueued = true; return; }
  const pilot = homePilotGuard();
  const pilotId = garageIdentity.pilotId;
  nativeSkyTokenRecoveryInFlight = true;
  try {
    const profile = await recoverNativeSkyTokenPurchases(pilotId);
    if (pilot.accepts(profile)) {
      applyAuthoritativeHomeProfile(profile as RemoteGarageProfile);
      garage.updateProfile(garageProfile);
      if (gameStore.isOpen()) gameStore.update(garageProfile, true);
      skyTokenStore.updateBalance(garageProfile.skyTokens ?? 0);
      if (skyTokenStore.isOpen() && nativeSkyTokenPurchasePending) skyTokenStore.setMessage('Purchase verified.');
      nativeSkyTokenPurchasePending = false;
    }
  } catch { /* An unfinished store purchase remains recoverable on the next resume. */ }
  finally {
    nativeSkyTokenRecoveryInFlight = false;
    if (nativeSkyTokenRecoveryQueued) {
      nativeSkyTokenRecoveryQueued = false;
      void recoverPendingNativeSkyTokens();
    }
  }
}

watchNativeSkyTokenUpdates(() => { void recoverPendingNativeSkyTokens(); });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && (nativeSkyTokenPurchasePending || nativeStoreKitBuild)) void recoverPendingNativeSkyTokens();
});

async function openSkyTokenStore(missing = 0): Promise<void> {
  if (skyTokenOffers.length !== Object.keys(skyTokenPacks).length) {
    try { await refreshSkyTokenCatalog(); } catch { /* Surface the existing store-unavailable message below. */ }
  }
  if (!skyTokenCheckoutEnabled && !stagingTokenStorePreview) {
    if (entryState === 'STORE') gameStore.setNotice('SKY TOKEN PURCHASES ARE NOT AVAILABLE HERE YET');
    return;
  }
  if (skyTokenOffers.length !== Object.keys(skyTokenPacks).length) {
    if (entryState === 'STORE') gameStore.setNotice('SKY TOKEN PURCHASES ARE UNAVAILABLE — TRY AGAIN LATER');
    else garage.showActionResult('STORE UNAVAILABLE — PLEASE TRY AGAIN LATER');
    return;
  }
  recordProductIntent('sky_token_store_viewed');
  skyTokenStore.open(garageProfile.skyTokens ?? 0, skyTokenOffers, missing, stagingTokenStorePreview);
  showAppHeader(undefined);
  const tokenPage = document.querySelector<HTMLElement>('.sky-token-overlay');
  if (tokenPage) playMenuEntrance(tokenPage);
  appHeader.focusBack();
  if (nativeSkyTokenPurchasePending) void recoverPendingNativeSkyTokens();
}
function tokenStoreAvailable(): boolean {
  return skyTokenOffers.length === Object.keys(skyTokenPacks).length &&
    (skyTokenCheckoutEnabled || stagingTokenStorePreview);
}

function citySelectionPageTitle(): string {
  const mode = cityJourneyMode === 'missions' ? 'MISSIONS'
    : cityJourneyMode === 'multiplayer'
      ? selectedHomeMultiplayerMode === 'sky' ? 'SKYDUEL'
        : homeMultiplayerModes.find(mode => mode.id === selectedHomeMultiplayerMode)!.title
      : 'FREE FLY';
  return `${mode}·CITY`;
}

function showAppHeader(active: AppShellActive): void {
  if (!advertiseOverlay && entryState === 'PILOT_MENU' && !skyTokenStore.isOpen() && hubPilotMenu.isHubSettingsOpen()) {
    appHeader.hide();
    return;
  }
  if (entryState === 'STARTUP' || entryState === 'TUTORIAL' || entryState === 'FLIGHT') {
    appHeader.hide();
    return;
  }
  const pageTitle = skyTokenStore.isOpen() ? 'GET SKY TOKENS'
    : advertiseOverlay ? (advertiseOverlay.dataset.businessRoute === 'sponsors' ? 'SPONSORS' : advertiseOverlay.dataset.businessRoute === 'details' ? 'SPONSOR DETAILS' : 'ADVERTISE')
    : !citySelector.hidden && citySelector.dataset.view === 'multiplayer' ? `${cityDisplayNames.dallas.toUpperCase()} MULTIPLAYER`
    : !citySelector.hidden && citySelector.dataset.view === 'time' ? 'CHOOSE TIME'
    : entryState === 'CITY_SELECTION' ? citySelectionPageTitle()
    : entryState === 'MISSION_JOURNEY' ? `${missionJourneyCity.displayName.toUpperCase()} JOURNEY`
    : entryState === 'STORE' ? 'STORE'
    : entryState === 'AIRCRAFT' ? 'AIRCRAFT HANGAR'
    : entryState === 'PILOT_MENU' && hubPilotMenu.isSectionOpen('REWARDS') ? 'REWARDS'
    : entryState === 'PILOT_MENU' && hubPilotMenu.isSectionOpen('PROFILE') ? 'PILOT PROFILE'
    : undefined;
  const homeData = homeHangarData();
  appHeader.show({
    active,
    hubActions: !pageTitle && (entryState === 'HANGAR' || entryState === 'PILOT_MENU'),
    pageTitle,
    pageTitleContent: entryState === 'MISSION_JOURNEY' && pageTitle === `${missionJourneyCity.displayName.toUpperCase()} JOURNEY` ? missionJourney.headerContent : undefined,
    advertiseVisible: publicSponsorshipEnabled || iosSponsorVisible(),
    pilotName: authoritativeHomeProfile?.pilotName ?? garageIdentity.displayName,
    credits: garageProfile.credits,
    skyTokens: Math.max(0, authoritativeHomeProfile?.skyTokens ?? 0),
    storeHasOffers: storeFeatured.some(item => storeItemState(item, garageProfile) === 'LOCKED'),
    tokenStoreAvailable: tokenStoreAvailable(),
    rewardsAvailable: homeData.rewardsAvailable,
    rewardsAvailableInMs: homeData.rewardsAvailableInMs,
    pilotLevel: authoritativeHomeProfile?.pilotProgress?.level,
  });
}
function refreshAppHeaderIdentity(): void {
  appHeader.updateIdentity(
    authoritativeHomeProfile?.pilotName ?? garageIdentity.displayName,
    garageProfile.credits,
    Math.max(0, authoritativeHomeProfile?.skyTokens ?? 0),
    authoritativeHomeProfile?.pilotProgress?.level,
  );
  const homeData = homeHangarData();
  appHeader.updateRewards(homeData.rewardsAvailable, homeData.rewardsAvailableInMs);
}
function cacheAuthoritativeProfile(profile: RemoteGarageProfile): void {
  try {
    const cached = JSON.parse(localStorage.getItem(PLAYER_STORAGE_KEY) ?? '{}') as Record<string, unknown>;
    localStorage.setItem(PLAYER_STORAGE_KEY, JSON.stringify({
      ...cached,
      version: 1, serverBacked: true,
      pilotId: profile.pilotId ?? garageIdentity.pilotId,
      displayName: profile.pilotName ?? garageIdentity.displayName,
      credits: Number.isFinite(profile.credits) ? profile.credits : 0,
      bestScore: Number.isFinite(profile.score) ? profile.score : 0,
      selectedAircraft: profile.selectedAircraft,
      discoveries: profile.discoveries && typeof profile.discoveries === 'object' ? profile.discoveries : {},
      totalDistance: Number.isFinite(profile.totalDistance) ? profile.totalDistance : 0,
      successfulLandings: Number.isFinite(profile.successfulLandings) ? profile.successfulLandings : 0,
    }));
  } catch { /* secure server session remains authoritative */ }
}
// Phase 1 entry flow. Future phases can replace CITY_SELECTION without
// coupling Home Hangar to any one city or world implementation.
type EntryState = 'STARTUP' | 'HANGAR' | 'CITY_SELECTION' | 'MISSION_JOURNEY' | 'AIRCRAFT' | 'STORE' | 'PILOT_MENU' | 'TUTORIAL' | 'FLIGHT';
let entryState: EntryState = 'STARTUP';
let garageReturnState: 'HANGAR' | 'CITY_SELECTION' | 'MISSION_JOURNEY' | 'STORE' = 'HANGAR';
let hubPilotMenuReturnState: 'HANGAR' | 'CITY_SELECTION' | 'MISSION_JOURNEY' | 'STORE' = 'HANGAR';
let missionJourneyReturnPending = false;
let timeSelectionReturnState: 'CITY_SELECTION' | 'MISSION_JOURNEY' | 'MULTIPLAYER_MODES' = 'CITY_SELECTION';
let hubMissionPreferredCity: CityDefinition['id'] | undefined;
let garageOpenRequest = 0;
let hubRefreshGeneration = 0;
function setHubAccount(account: HubAccountStatus, profile?: RemoteGarageProfile): void {
  // Linking a guest can change authorization without changing pilot ID.
  // A new pilot is handled by applyAuthoritativeHomeProfile instead.
  if (appStoreRelease && account.state !== hubAccount.state &&
      (!profile || profile.pilotId === authoritativeHomeProfile?.pilotId)) {
    pilotRevision++;
    clearPilotVideo();
  }
  hubAccount = account;
}

function clearPilotVideo(): void {
  if (appStoreRelease) void rewardedAdProvider?.discard().catch(() => undefined);
  hubRewardedAdNotice = undefined;
  hubRewardedAdStatus = undefined;
  hubRewardedAdPhase = 'idle';
  rewardedAdPollGeneration++;
}

function applyAuthoritativeHomeProfile(profile: RemoteGarageProfile, fromAuth = false): void {
  if (!validPilotId(profile?.pilotId)) return;
  const prior = authoritativeHomeProfile;
  if (prior && profile.pilotId !== prior.pilotId) {
    // Only an authenticated session response can replace the displayed pilot.
    if (!fromAuth) return;
    pilotRevision++;
    clearPilotVideo();
    if (gameStore.isOpen() || garage.isOpen()) closeFlightDialog();
    skyTokenStore.close(true);
    skyTokenCheckoutEnabled = skyTokenSpendingEnabled = skyTokenRecoveryEnabled = false;
    skyTokenCatalogKey = undefined;
    skyTokenOffers = [];
    gameStore.setTokenAvailability(false, false);
    garage.setTokenCommerce(false, false);
    hubRewardNotice = undefined;
    setPendingReferralCode();
  }
  if (prior && profile.pilotId === prior.pilotId && (profile.creditRevision ?? 0) < (prior.creditRevision ?? 0)) return;
  authoritativeHomeProfile = { ...profile,
    profileSummary: profile.profileSummary ?? (profile.pilotId === prior?.pilotId ? prior?.profileSummary : undefined) };
  garageProfile = normalizeGarageProfile(profile);
  garageIdentity.pilotId = profile.pilotId ?? garageIdentity.pilotId;
  garageIdentity.displayName = profile.pilotName ?? garageIdentity.displayName;
  if (hubAccount.state === 'account' || !profile.legacyImportPending || pendingImport?.pilotId !== profile.pilotId) {
    legacy = undefined;
    setPendingImport(undefined);
    cacheAuthoritativeProfile(profile);
  }
  nativePush?.account(profile.pilotId);
  refreshAppHeaderIdentity();
  if (entryState === 'HANGAR') showPendingRankHelmetUnlock(profile.pilotId, profile.pilotProgress?.level);
}
function initialProfileRequest(): RequestInit {
  // A generated UI ID is never evidence of an old profile. Pre-ID saves
  // need a one-time hint, but the server alone chooses the import target.
  return legacy && !authoritativeHomeProfile && !pendingImport
    ? { cache: 'no-store', headers: { 'X-Expected-Pilot': garageIdentity.pilotId } }
    : { cache: 'no-store' };
}
async function loadGarageProfile(): Promise<GarageProfile> {
  const url = apiUrl('/api/profile');
  const initial = homePilotGuard();
  const response = await apiFetch(url, initialProfileRequest());
  if (!response.ok) throw new Error('Profile unavailable');
  let profile = await response.json() as RemoteGarageProfile & { skyDuelStakesEnabled?: boolean };
  if (!initial.current()) return garageProfile;
  if (!validPilotId(profile.pilotId)) throw new Error('Profile unavailable');
  if (authoritativeHomeProfile && !initial.accepts(profile)) {
    await refreshHubPilotData();
    return garageProfile;
  }
  const stakesEnabled = profile.skyDuelStakesEnabled === true;
  if (legacy && hubAccount.state === 'guest' && profile.legacyImportPending === true &&
      (!pendingImport || pendingImport.pilotId === profile.pilotId)) {
    const target = homePilotGuard(profile.pilotId);
    setPendingImport({ pilotId: profile.pilotId, legacy });
    const imported = await apiFetch(url, { method: 'POST', headers: target.headers, body: JSON.stringify({ legacy }) });
    if (!imported.ok) throw new Error('Profile migration unavailable');
    profile = await imported.json() as RemoteGarageProfile;
    if (!target.accepts(profile)) throw new Error('Pilot changed during migration');
  }
  homeHangar.setSkyDuelEnabled(stakesEnabled);
  applyAuthoritativeHomeProfile(profile);
  return garageProfile;
}
function normalizeGarageProfile(profile: GarageProfile): GarageProfile {
  const aircraftTypes = aircraftDisplayOrder;
  const selectedAircraft = aircraftTypes.includes(profile.selectedAircraft) ? profile.selectedAircraft : 'trainer';
  const unlockedAircraft = Array.isArray(profile.unlockedAircraft)
    ? [...new Set(profile.unlockedAircraft.filter((type): type is AircraftType => aircraftTypes.includes(type)))]
    : [];
  if (!unlockedAircraft.includes('trainer')) unlockedAircraft.unshift('trainer');
  return {
    credits: Number.isFinite(profile.credits) ? Math.max(0, profile.credits) : 0,
    skyTokens: Number.isSafeInteger(profile.skyTokens) ? Math.max(0, profile.skyTokens!) : 0,
    selectedAircraft,
    unlockedAircraft,
    economyVersion: profile.economyVersion,
    aircraftEntitlements: profile.aircraftEntitlements,
    testerCodeEnabled: testingBackend && profile.testerCodeEnabled === true,
    firehawkTrialEnabled: profile.firehawkTrialEnabled === true,
    cosmetics: profile.cosmetics,
    fighterTrial: profile.fighterTrial ?? { status: 'available' },
  };
}

function homeHangarData(): HomeHangarData {
  const profile = authoritativeHomeProfile;
  const reward = profile?.dailyReward;
  const rewardsAvailableInMs = reward ? Math.max(0, reward.nextEligibleAt - hubServerTime()) : undefined;
  return {
    pilotName: profile?.pilotName ?? garageIdentity.displayName,
    credits: garageProfile.credits,
    aircraftName: aircraftDisplayName(garageProfile.selectedAircraft),
    rewardsAvailable: Boolean(reward && (reward.claimable || rewardsAvailableInMs === 0)),
    rewardsAvailableInMs: reward && !reward.claimable ? rewardsAvailableInMs : undefined,
  };
}

type CityJourneyId = CityDefinition['id'] | 'california' | 'new-york';
type CityJourneyEntry = Readonly<{
  id: CityJourneyId;
  title: string;
  subtitle: string;
  artImage: string;
  artPosition: string;
  cityId?: CityDefinition['id'];
}>;
const CITY_JOURNEY_SELECTION_KEY = 'airport-chaos-city-journey-selection-v1';
const CITY_JOURNEY_MODE_KEY = 'airport-chaos-city-journey-mode-v1';
let selectedHomeMultiplayerMode: HomeMultiplayerMode = 'sky';
type CityJourneyMode = 'missions' | 'free-fly' | 'multiplayer' | 'solo-free-fly';
let cityJourneyMode: CityJourneyMode = (() => {
  try { const stored = sessionStorage.getItem(CITY_JOURNEY_MODE_KEY); return stored === 'free-fly' || stored === 'multiplayer' || stored === 'solo-free-fly' ? stored : 'missions'; }
  catch { return 'missions'; }
})();
const numberedMissionCount = journeyCategorySlots.filter(slot => slot.missionNumber !== null).length;
const bonusRoundCount = journeyCategorySlots.filter(slot => slot.kind === 'bonus').length;
const cityJourneyEntries: readonly CityJourneyEntry[] = Object.freeze(([
  ...cities.map((city, index) => ({ id: city.id, title: city.displayName.toUpperCase(), subtitle: city.id === 'milwaukee' ? 'TRAINING CITY' : `CITY ${String(index).padStart(2, '0')}`, artImage: city.id === 'milwaukee' ? milwaukeeJourneyImage : `/media/city-journey/${city.id}.jpg`, artPosition: city.id === 'milwaukee' ? 'center 46%' : 'center', cityId: city.id })),
  { id: 'california', title: cityDisplayNames.california.toUpperCase(), subtitle: 'COMING SOON', artImage: '/media/cities/california-coming-soon.svg', artPosition: 'center' },
  { id: 'new-york', title: cityDisplayNames['new-york'].toUpperCase(), subtitle: 'COMING SOON', artImage: '/media/cities/new-york-coming-soon.svg', artPosition: 'center' },
] satisfies CityJourneyEntry[]).filter(entry => !appStoreRelease || Boolean(journeyCity(entry))));
let cityJourneyIndex = 0;
let missionJourneyCity = getCity('dallas')!;
let cityJourneyLaunching = false;
let cityJourneyPointer: { id: number; x: number; y: number; dragging: boolean } | undefined;
let cityJourneyClickBlockedUntil = 0;
let cityJourneyTransitionUntil = 0;
let cityJourneyWheelAt = Number.NEGATIVE_INFINITY;
let pendingDallasUnlock = false;
let dallasUnlockAnimating = false;
type CityJourneyView = { card: HTMLElement; detail: HTMLElement; status: HTMLElement; lock: HTMLElement; cta: HTMLButtonElement };
const cityJourneyViews: CityJourneyView[] = [];

function journeyCity(entry: CityJourneyEntry): CityDefinition | undefined {
  return entry.cityId ? cities.find(city => city.id === entry.cityId && city.status === 'available' && Boolean(city.loadWorld)) : undefined;
}

function dallasUnlocked(): boolean {
  return authoritativeHomeProfile?.tutorial?.dallasUnlocked === true;
}

function cityJourneyState(entry: CityJourneyEntry): { detail: string; status: string; cta: string; city?: CityDefinition; training?: boolean; locked?: boolean; disabled?: boolean } {
  const city = journeyCity(entry);
  if (!city) return { detail: 'COMING SOON', status: 'CITY LOCKED', cta: 'LOCKED', disabled: true };
  if (cityJourneyMode === 'solo-free-fly') return city.id === 'dallas'
    ? {city,detail:'SOLO EXPLORATION',status:'NO MISSIONS · NO COMBAT',cta:`EXPLORE ${cityDisplayNames.dallas.toUpperCase()}`}
    : city.id === 'milwaukee'
      ? {city,detail:'PRACTICE FREE FLY',status:'TRAINING CITY',cta:'EXPLORE TRAINING CITY'}
      : {city,detail:'FREE FLY',status:'UNAVAILABLE IN THIS CITY',cta:'UNAVAILABLE',disabled:true};
  if (cityJourneyMode === 'multiplayer') {
    const mode = homeMultiplayerModes.find(mode => mode.id === selectedHomeMultiplayerMode)!;
    if (!mode.playable) return { city, detail: mode.title, status: 'COMING SOON', cta: 'COMING SOON', disabled: true };
    if (city.id !== 'dallas') return { city, detail: mode.title, status: 'UNAVAILABLE IN THIS CITY', cta: 'UNAVAILABLE', disabled: true };
  }
  if (entry.id === 'milwaukee') {
    const completed = Boolean(authoritativeHomeProfile?.tutorial?.completedAt);
    if (cityJourneyMode === 'missions') return { city, detail: 'TRAINING', status: completed ? 'TRAINING COMPLETED' : 'TRAINING AVAILABLE', cta: completed ? 'PRACTICE AGAIN' : 'START TRAINING', training: true };
    return { city, detail: 'PRACTICE FREE FLY', status: 'TRAINING CITY', cta: 'CONTINUE' };
  }
  if (cityJourneyMode === 'missions' && city.id !== 'dallas') return { detail: 'COMING SOON', status: 'MISSIONS UNAVAILABLE', cta: 'LOCKED', disabled: true };
  const capabilities = cityCapabilities(city.id);
  if (cityJourneyMode === 'free-fly' && !capabilities?.competitiveEnabled && !capabilities?.practiceMode) {
    return { detail: 'COMING SOON', status: 'FREE FLY UNAVAILABLE', cta: 'LOCKED', disabled: true };
  }
  const unlocked = cityJourneyMode !== 'missions' || entry.id !== 'dallas' || dallasUnlocked();
  const detail = cityJourneyMode === 'missions'
    ? `${numberedMissionCount} MISSIONS`
    : cityJourneyMode === 'multiplayer' ? homeMultiplayerModes.find(mode=>mode.id===selectedHomeMultiplayerMode)!.title : capabilities?.competitiveEnabled ? 'MULTIPLAYER FREE FLY' : 'PRACTICE FREE FLY';
  return { city, detail, status: unlocked ? 'AVAILABLE' : `COMPLETE ${cityDisplayNames.milwaukee.toUpperCase()} TRAINING FIRST`, cta: unlocked ? cityJourneyMode === 'missions' ? 'VIEW MISSIONS' : 'CONTINUE' : 'LOCKED', locked: !unlocked, disabled: !unlocked && cityJourneyMode !== 'missions' };
}

function preferredCityJourneyIndex(preferDallas = false): number {
  const dallasIndex = cityJourneyEntries.findIndex(entry => entry.id === 'dallas');
  try {
    const stored = localStorage.getItem(CITY_JOURNEY_SELECTION_KEY);
    const storedIndex = cityJourneyEntries.findIndex(entry => entry.id === stored);
    if (storedIndex >= 0) return storedIndex;
  } catch { /* use the current authoritative city availability */ }
  if (cityJourneyMode === 'missions' && !dallasUnlocked()) return Math.max(0, cityJourneyEntries.findIndex(entry => entry.id === 'milwaukee'));
  if (preferDallas && dallasIndex >= 0 && journeyCity(cityJourneyEntries[dallasIndex]!)) return dallasIndex;
  if (dallasIndex >= 0 && journeyCity(cityJourneyEntries[dallasIndex]!)) return dallasIndex;
  return Math.max(0, cityJourneyEntries.findIndex(entry => entry.id === 'milwaukee'));
}

function activateCityJourneyCard(index: number): void {
  const state = cityJourneyState(cityJourneyEntries[index]!);
  if (cityJourneyLaunching || pendingDallasUnlock && cityJourneyMode === 'missions' || performance.now() < cityJourneyClickBlockedUntil || index !== cityJourneyIndex || state.disabled || !state.city) return;
  cityJourneyLaunching = true;
  audioManager.playUiClick();
  hapticsManager.emit('selection');
  if (state.training) void startTrainingFromHub();
  else chooseCity(state.city);
}


function cityJourneyFullCardSrc(entry: CityJourneyEntry): string {
  return `/media/city-journey/${entry.title.toLowerCase().replaceAll(' ', '-')}-card.jpg`;
}

function createCityJourneyCards(): void {
  if (cityJourneyViews.length) return;
  cityJourneyTrack.replaceChildren();
  cityJourneyEntries.forEach((entry, index) => {
    const { card, art, copy } = createMenuCarouselCard('city-journey-card', 'city-journey-art', 'city-journey-copy');
    card.classList.add(`city-journey-${entry.id}`);
    card.dataset.cityJourneyId = entry.id;
    card.setAttribute('role', 'option');

    card.style.setProperty('--journey-art-image', `url("${entry.artImage}")`);
    card.style.setProperty('--journey-art-position', entry.artPosition);
    if (entry.id === 'dallas' || entry.id === 'milwaukee' || entry.id === 'california' || entry.id === 'new-york') {
      const artwork = createMenuCarouselArtwork(cityJourneyFullCardSrc(entry), 'city-journey-full-card-image', 'SINGLE PLAYER');
      const statusTag = document.createElement('span');
      statusTag.className = 'home-mode-flag city-mission-count';
      const comingSoon = entry.id === 'california' || entry.id === 'new-york';
      artwork.querySelector('.home-mode-flag')!.classList.toggle('is-unavailable', comingSoon);
      statusTag.classList.toggle('is-unavailable', comingSoon);
      statusTag.textContent = comingSoon ? 'COMING SOON'
        : entry.id === 'milwaukee' ? 'PRACTICE' : `${numberedMissionCount} MISSIONS`;
      artwork.querySelector('.menu-card-artwork')!.append(statusTag);
      card.append(artwork);
    }
    const subtitle = document.createElement('small');
    subtitle.textContent = entry.subtitle;
    const title = document.createElement('h2');
    title.textContent = entry.title;
    const detail = document.createElement('span');
    detail.className = 'city-journey-detail';
    const status = document.createElement('strong');
    status.className = 'city-journey-status';
    const lock = document.createElement('span');
    lock.className = 'city-journey-lock';
    lock.append(createLockIcon());
    lock.setAttribute('aria-hidden', 'true');
    copy.append(title, subtitle, detail, status, lock);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'entry-button entry-button-primary city-journey-cta';
    card.dataset.audioManual = '';
    button.addEventListener('click', event => {
      event.stopPropagation();
      activateCityJourneyCard(index);
    });
    copy.append(button);

    card.addEventListener('click', () => {
      if (index === cityJourneyIndex) { activateCityJourneyCard(index); return; }
      if (performance.now() < cityJourneyClickBlockedUntil || Math.abs(index - cityJourneyIndex) !== 1) return;
      hapticsManager.emit('selection');
      const before = cityJourneyIndex;
      setCityJourneyIndex(index);
      if (cityJourneyIndex !== before) audioManager.playUiClick();
    });
    if (entry.id === 'dallas' || entry.id === 'milwaukee') card.addEventListener('keydown', event => {
      if (event.target !== card || (event.key !== 'Enter' && event.key !== ' ')) return;
      event.preventDefault();
      activateCityJourneyCard(index);
    });
    cityJourneyTrack.append(card);

    cityJourneyViews.push({ card, detail, status, lock, cta: button });
  });
  cityJourneyTrack.append(cityJourneyPrevious, cityJourneyNext);
}

function renderCityJourney(): void {
  createCityJourneyCards();
  cityOptions.classList.toggle('is-unlock-pending', pendingDallasUnlock && cityJourneyMode === 'missions');
  cityJourneyViews.forEach((view, index) => {
    const offset = index - cityJourneyIndex;
    const entry = cityJourneyEntries[index]!;
    const state = cityJourneyState(entry);
    const dallasFullCard = entry.id === 'dallas';
    const newYorkFullCard = entry.id === 'new-york';
    const fullCardDisplay = entry.id === 'milwaukee' || entry.id === 'california' || dallasFullCard || newYorkFullCard;
    const unlocking = pendingDallasUnlock && cityJourneyMode === 'missions' && entry.id === 'dallas';
    view.card.setAttribute('aria-selected', offset === 0 ? 'true' : 'false');
    positionMenuCarouselCard(view.card, offset);
    view.card.classList.toggle('is-full-card-display', fullCardDisplay);
    view.card.querySelectorAll<HTMLElement>('.home-mode-flag').forEach(tag => {
      const freeFlyComingSoon = (cityJourneyMode === 'solo-free-fly' || cityJourneyMode === 'free-fly')
        && (entry.id === 'california' || newYorkFullCard) && tag.classList.contains('city-mission-count');
      tag.hidden = cityJourneyMode !== 'missions' && !freeFlyComingSoon;
    });
    view.card.classList.toggle('is-california-single-player', entry.id === 'california' && cityJourneyMode === 'missions');
    if (dallasFullCard || entry.id === 'california' || newYorkFullCard) {
      const image = view.card.querySelector<HTMLImageElement>('.city-journey-full-card-image');
      const src = cityJourneyFullCardSrc(entry);
      if (image && image.getAttribute('src') !== src) setMenuCarouselArtwork(image, src);
    }
    view.card.tabIndex = fullCardDisplay && offset === 0 && !state.disabled ? 0 : -1;
    const cityName = cityDisplayNames[entry.id];
    if (dallasFullCard) view.card.setAttribute('aria-label', cityJourneyMode === 'missions'
      ? `${cityName}, Single Player, ${numberedMissionCount} missions and ${bonusRoundCount} bonus rounds`
      : `${cityName}, ${cityJourneyMode === 'solo-free-fly' || selectedHomeMultiplayerMode === 'assault' ? 'Single Player' : 'Multiplayer'}`);
    else if (entry.id === 'milwaukee') view.card.setAttribute('aria-label', `${cityName}, Training City`);
    else view.card.setAttribute('aria-label', `${cityName}, ${cityJourneyMode === 'missions' ? 'Single Player' : 'Multiplayer'}, Coming Soon`);
    view.card.classList.toggle('is-locked', unlocking || state.locked === true || state.disabled === true);
    view.detail.textContent = state.detail === cityJourneyEntries[index]!.subtitle ? '' : state.detail;
    view.status.textContent = unlocking ? 'TRAINING COMPLETE' : state.status;
    view.lock.hidden = !unlocking && state.locked !== true && state.disabled !== true;
    view.cta.textContent = unlocking ? 'UNLOCKING…' : state.cta;
    view.cta.disabled = unlocking || state.disabled === true;
    view.cta.setAttribute('aria-disabled', unlocking || state.disabled === true ? 'true' : 'false');
    view.cta.tabIndex = offset === 0 && !fullCardDisplay ? 0 : -1;
    view.card.classList.toggle('is-enterable', offset === 0 && !unlocking && !state.disabled && Boolean(state.city));
  });
  cityJourneyPrevious.disabled = pendingDallasUnlock && cityJourneyMode === 'missions' || cityJourneyIndex === 0;
  cityJourneyNext.disabled = pendingDallasUnlock && cityJourneyMode === 'missions' || cityJourneyIndex === cityJourneyEntries.length - 1;
  cityJourneyPrevious.hidden = cityJourneyIndex === 0;
  cityJourneyNext.hidden = cityJourneyIndex === cityJourneyEntries.length - 1;
}

function setCityJourneyIndex(index: number, remember = true): void {
  const next = Math.max(0, Math.min(cityJourneyEntries.length - 1, index));
  if ((next === cityJourneyIndex && cityJourneyTrack.childElementCount) || performance.now() < cityJourneyTransitionUntil) return;
  cityJourneyIndex = next;
  cityJourneyTransitionUntil = performance.now() + 320;
  if (remember) try { localStorage.setItem(CITY_JOURNEY_SELECTION_KEY, cityJourneyEntries[next]!.id); } catch { /* session selection still works */ }
  renderCityJourney();
}

function celebrateDallasUnlock(): void {
  if (!pendingDallasUnlock || dallasUnlockAnimating || cityJourneyMode !== 'missions' || citySelector.hidden) return;
  const dallasIndex = cityJourneyEntries.findIndex(entry => entry.id === 'dallas');
  const milwaukeeIndex = cityJourneyEntries.findIndex(entry => entry.id === 'milwaukee');
  if (dallasIndex < 0 || milwaukeeIndex < 0) return;
  const cancel = () => {
    dallasUnlockAnimating = false;
    cityOptions.classList.remove('is-unlock-traveling');
    cityJourneyViews[milwaukeeIndex]?.card.classList.remove('is-unlock-source');
    cityJourneyViews[dallasIndex]?.card.classList.remove('is-unlocking');
  };
  const finish = () => {
    if (citySelector.hidden) { cancel(); return; }
    pendingDallasUnlock = false;
    cancel();
    const dallas = cityJourneyViews[dallasIndex]?.card;
    renderCityJourney();
    dallas?.classList.add('is-just-unlocked');
    window.setTimeout(() => dallas?.classList.remove('is-just-unlocked'), 1200);
    const key = `dallas-unlock:${authoritativeHomeProfile?.tutorial?.completedAt}`;
    audioManager.playCue('24C', { eventKey: key, scope: 'ui' }, 'reward');
    hapticsManager.emit('rewardSuccess', key);
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    setCityJourneyIndex(dallasIndex);
    finish();
    return;
  }
  dallasUnlockAnimating = true;
  cityJourneyViews[milwaukeeIndex]?.card.classList.add('is-unlock-source');
  window.setTimeout(() => {
    if (citySelector.hidden) { cancel(); return; }
    cityOptions.classList.add('is-unlock-traveling');
    setCityJourneyIndex(dallasIndex);
    window.setTimeout(() => {
      if (citySelector.hidden) { cancel(); return; }
      cityJourneyViews[dallasIndex]?.card.classList.add('is-unlocking');
      window.setTimeout(finish, 650);
    }, 1050);
  }, 500);
}

function stepCityJourney(direction: -1 | 1): void {
  if (pendingDallasUnlock && cityJourneyMode === 'missions') return;
  setCityJourneyIndex(cityJourneyIndex + direction);
}
cityJourneyPrevious.addEventListener('click', () => stepCityJourney(-1));
cityJourneyNext.addEventListener('click', () => stepCityJourney(1));

cityOptions.addEventListener('keydown', event => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  stepCityJourney(event.key === 'ArrowLeft' ? -1 : 1);
});
cityOptions.addEventListener('wheel', event => {
  if (Math.abs(event.deltaX) < 18 || Math.abs(event.deltaX) <= Math.abs(event.deltaY) || performance.now() - cityJourneyWheelAt < 360) return;
  event.preventDefault();
  cityJourneyWheelAt = performance.now();
  stepCityJourney(event.deltaX > 0 ? 1 : -1);
}, { passive: false });
function setCityJourneyDrag(dx: number): void {
  const limit = Math.max(70, cityOptions.clientWidth * .28);
  const bounded = Math.max(-limit, Math.min(limit, dx));
  cityOptions.style.setProperty('--journey-drag-x', `${bounded}px`);
  cityOptions.style.setProperty('--journey-side-drag-x', `${bounded * .55}px`);
}
function clearCityJourneyDrag(): void {
  cityOptions.classList.remove('is-dragging');
  void cityJourneyTrack.offsetWidth;
  cityOptions.style.removeProperty('--journey-drag-x');
  cityOptions.style.removeProperty('--journey-side-drag-x');
}
cityOptions.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  cityJourneyPointer = { id: event.pointerId, x: event.clientX, y: event.clientY, dragging: false };
});
cityOptions.addEventListener('pointermove', event => {
  if (!cityJourneyPointer || cityJourneyPointer.id !== event.pointerId) return;
  const dx = event.clientX - cityJourneyPointer.x;
  const dy = event.clientY - cityJourneyPointer.y;
  if (!cityJourneyPointer.dragging && Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
    cityJourneyPointer = undefined;
    return;
  }
  if (!cityJourneyPointer.dragging && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
    cityJourneyPointer.dragging = true;
    cityOptions.classList.add('is-dragging');
    cityOptions.setPointerCapture(event.pointerId);
  }
  if (!cityJourneyPointer.dragging) return;
  event.preventDefault();
  setCityJourneyDrag(dx);
});
function finishCityJourneyPointer(event: PointerEvent): void {
  if (!cityJourneyPointer || cityJourneyPointer.id !== event.pointerId) return;
  const dx = event.clientX - cityJourneyPointer.x;
  const dy = event.clientY - cityJourneyPointer.y;
  const wasDragging = cityJourneyPointer.dragging;
  const passedThreshold = wasDragging && Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy);
  cityJourneyPointer = undefined;
  if (!wasDragging) return;
  cityJourneyClickBlockedUntil = performance.now() + 350;
  clearCityJourneyDrag();
  if (passedThreshold) {
    const before = cityJourneyIndex;
    stepCityJourney(dx < 0 ? 1 : -1);
    if (cityJourneyIndex !== before) audioManager.playCue('26D', { scope: 'ui' }, 'swipe');
  }
}
cityOptions.addEventListener('pointerup', finishCityJourneyPointer);
cityOptions.addEventListener('pointercancel', event => {
  if (cityJourneyPointer?.id !== event.pointerId) return;
  const wasDragging = cityJourneyPointer.dragging;
  cityJourneyPointer = undefined;
  if (wasDragging) {
    cityJourneyClickBlockedUntil = performance.now() + 350;
    clearCityJourneyDrag();
  }
});

let currentHubSponsor: PublicSponsor | null = null;
let hubSponsorExpiresAt = 0;
let hubSponsorTimer: ReturnType<typeof setTimeout> | undefined;
let hubSponsorRequest = 0;
const deferHubCards = isFreeFlyLaunchMode(new URLSearchParams(location.search).get(LAUNCH_MODE_PARAM) ?? '') && Boolean(activeCityFromUrl());
const homeHangar = new HomeHangar(homeHangarElement, {
  explore: () => { hapticsManager.emit('selection'); void requestHubFly('solo-free-fly'); },
  missions: () => { hapticsManager.emit('selection'); recordProductIntent('fly_clicked'); void requestHubFly('missions'); },
  multiplayer: mode => { selectedHomeMultiplayerMode = mode; hapticsManager.emit('selection'); recordProductIntent('fly_clicked'); showSelector('', { mode: 'multiplayer', preferDallas: true }); },
  store: () => { hapticsManager.emit('selection'); void openGameStore(); },
  sponsor: trigger => { hapticsManager.emit('selection'); void openAdvertisePage(trigger,
    currentHubSponsor && performance.now() < hubSponsorExpiresAt && trigger.classList.contains('is-sponsored') ? 'details' : undefined,
    currentHubSponsor?.advertiserId, currentHubSponsor ? 'HUB' : undefined); },
  settings: () => { if (entryState !== 'HANGAR') return; hapticsManager.emit('selection'); void openHubPilotMenu('CONTROLS', false); },
}, homeHangarData(), deferHubCards ? 'lazy' : 'eager');

async function refreshHubSponsor(): Promise<void> {
  if (!(publicSponsorshipEnabled || iosSponsorVisible())) return;
  const request = ++hubSponsorRequest;
  if (hubSponsorTimer) clearTimeout(hubSponsorTimer);
  homeHangar.setSponsor(null);
  currentHubSponsor = null;
  const catalog = await getSponsorCatalog(true);
  if (request !== hubSponsorRequest || !homeHangar.isVisible()) return;
  setSponsorMeasurementCatalog(catalog);
  currentHubSponsor = catalog.hub;
  homeHangar.setSponsor(catalog.hub, catalog.measurementEnabled);
  hubSponsorExpiresAt = performance.now() + catalog.maxAgeMs;
  if (catalog.hub) hubSponsorTimer = setTimeout(() => {
    currentHubSponsor = null;
    homeHangar.setSponsor(null);
    void flushSponsorMeasurements();
  }, catalog.maxAgeMs);
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && homeHangar.isVisible()) void refreshHubSponsor();
  if (!document.hidden && (homeHangar.isVisible() || hubPilotMenu.isOpen() || gameStore.isOpen() ||
    garage.isOpen() || skyTokenStore.isOpen())) void refreshHubPilotData();
  if (!document.hidden && entryState === 'MISSION_JOURNEY') void refreshJourneyProgress();
});

let hubStoredPreferences: Record<string, unknown> = {};
try { hubStoredPreferences = JSON.parse(localStorage.getItem(PLAYER_STORAGE_KEY) ?? '{}') as Record<string, unknown>; } catch { /* use defaults */ }
let hubHintsEnabled = typeof hubStoredPreferences.hintsEnabled === 'boolean' ? hubStoredPreferences.hintsEnabled : true;
let hubNavigationEnabled = typeof hubStoredPreferences.navigationMarkersEnabled === 'boolean' ? hubStoredPreferences.navigationMarkersEnabled : true;
let hubAudioMuted = typeof hubStoredPreferences.muted === 'boolean' ? hubStoredPreferences.muted : false;
audioManager.setMuted(hubAudioMuted);
let hubGraphicsQuality: PilotMenuData['preferences']['graphicsQuality'] = preferredGraphicsQuality();
let hubPitchInverted=preferredPitchInverted();
let hubAudioLevels: AudioLevels = audioManager.getLevels();
let hubMobileLayout = preferredMobileControlLayout();
function saveHubPlayerPreferences(): void {
  try {
    hubStoredPreferences = { ...JSON.parse(localStorage.getItem(PLAYER_STORAGE_KEY) ?? '{}') as Record<string, unknown>,
      muted: hubAudioMuted, hintsEnabled: hubHintsEnabled, navigationMarkersEnabled: hubNavigationEnabled };
    localStorage.setItem(PLAYER_STORAGE_KEY, JSON.stringify(hubStoredPreferences));
  } catch { /* preferences remain active for this session */ }
}

function syncHubMenuPreferences(): void {
  try {
    hubStoredPreferences = JSON.parse(localStorage.getItem(PLAYER_STORAGE_KEY) ?? '{}') as Record<string, unknown>;
    hubHintsEnabled = typeof hubStoredPreferences.hintsEnabled === 'boolean' ? hubStoredPreferences.hintsEnabled : true;
    hubNavigationEnabled = typeof hubStoredPreferences.navigationMarkersEnabled === 'boolean' ? hubStoredPreferences.navigationMarkersEnabled : true;
  } catch { /* retain the current session values */ }
  hubAudioMuted = audioManager.isMuted();
  hubAudioLevels = audioManager.getLevels();
  hubGraphicsQuality = preferredGraphicsQuality();
  hubPitchInverted = preferredPitchInverted();
  hubMobileLayout = preferredMobileControlLayout();
}

function notifySharedMenuPreferences(): void {
  window.dispatchEvent(new Event('airport-chaos-menu-preferences-changed'));
}

const hubPilotMenu = new PilotMenu(pilotMenuOverlay, (section) => {
  entryState = 'PILOT_MENU';
  showAppHeader(section === 'REWARDS' ? 'REWARDS' : section === 'PROFILE' ? 'PROFILE' : undefined);
  if (section === 'NOTIFICATIONS') nativePush?.sync(true);
  if (section === 'REWARDS') recordProductIntent('rewards_viewed');
  if (section !== 'REWARDS') rewardedAdPollGeneration += 1;
}, {
  sections: nativeAuthPlatform && publicPushDeliveryEnabled && !freeIosBuild ? ['CONTROLS', 'AUDIO', 'NOTIFICATIONS', 'HELP', 'ACCOUNT'] : ['CONTROLS', 'AUDIO', 'HELP', 'ACCOUNT'],
  title: 'PILOT MENU',
  appShell: true,
  closeLabel: () => hubPilotMenuReturnState === 'CITY_SELECTION' ? 'BACK TO CITY SELECTION' : hubPilotMenuReturnState === 'MISSION_JOURNEY' ? 'BACK TO MISSIONS' : hubPilotMenuReturnState === 'STORE' ? 'BACK TO STORE' : 'BACK TO PILOT HUB',
  showFlightActions: false,
  showContextStatus: false,
  onClose: () => {
    rewardedAdPollGeneration += 1;
    if (hasPendingHubFly()) clearPendingHubFly();
    hubAccountNotice = undefined;
    if (hubPilotMenuReturnState === 'CITY_SELECTION') {
      showSelector();
      return;
    }
    if (hubPilotMenuReturnState === 'MISSION_JOURNEY') {
      if (window.history.state?.airportChaosEntryView === 'PILOT_MENU') window.history.back();
      else showMissionJourney(false);
      return;
    }
    if (hubPilotMenuReturnState === 'STORE') {
      if (missionJourneyReturnPending && window.history.state?.airportChaosEntryView === 'PILOT_MENU') window.history.back();
      else void openGameStore(false);
      return;
    }
    void showHome();
  },
});

function hubMissionContext(): { city: CityDefinition; activeCity?: string; active?: { missionId: string; attemptId?: string; progress: number } } {
  const profile = authoritativeHomeProfile;
  const activeEntry = Object.entries(profile?.missions ?? {}).find(([, state]) => Boolean(state?.active));
  const preferred = activeEntry?.[0] ?? hubMissionPreferredCity ?? activeCityFromUrl()?.id;
  const city = cities.find(item => item.id === preferred)
    ?? cities.find(item => item.status === 'available' && cityCapabilities(item.id)?.practiceMode !== true)
    ?? cities.find(item => item.status === 'available')!;
  return { city, activeCity: activeEntry?.[0], active: activeEntry?.[1]?.active };
}

function hubPilotMenuData(): PilotMenuData {
  const profile = authoritativeHomeProfile;
  const expectedPilotId = profile?.pilotId;
  const pilotName = profile?.pilotName ?? garageIdentity.displayName;
  const { city, activeCity, active } = hubMissionContext();
  const missionState = profile?.missions?.[city.id];
  const objectiveCycle = profile?.objectives?.[notificationSection === 'daily' ? 'dallas' : city.id];
  const mastery = profile?.mastery?.[city.id] ?? { xp: 0, level: 1, unlockedRewards: [] };
  const masteryStep = Math.max(0, Math.min(25, mastery.level) - 1);
  const levelStartXp = masteryStep * 100 + masteryStep * masteryStep * 25;
  const nextStep = Math.max(0, Math.min(25, mastery.level + 1) - 1);
  const nextXp = nextStep * 100 + nextStep * nextStep * 25;
  const territoryDefinitions = territoriesForCity(city.id);
  const territories = territoryDefinitions.map((territory) => ({
    id: territory.id,
    name: territory.displayName,
    controller: 'NEUTRAL',
    contested: false,
    color: territory.fixedColor,
    fixedColor: territory.fixedColor,
    progress: 0,
    distance: 0,
    ownedByYou: false,
    setWaypoint: () => { void requestHubFly(); },
  }));
  const objectives = (items: Array<{ label: string; progress: number; target: number; completed: boolean; reward: number }> | undefined) => (items ?? []).map(item => ({
    label: item.label, progress: item.progress, target: item.target, completed: item.completed, reward: item.reward,
  }));
  const missions = missionsForCity(city.id).map((definition) => {
    const completion = missionState?.completions[definition.id];
    const requirements = definition.requirements as { territoryIds?: string[]; requiredTerritoryIds?: string[]; allCityTerritories?: boolean };
    return {
      id: definition.id,
      name: definition.displayName,
      detail: definition.retired ? 'This retired mission is no longer available. Choose another mission.' : definition.description,
      difficulty: definition.difficulty,
      credits: definition.creditReward,
      score: definition.scoreReward,
      completions: completion?.count ?? 0,
      cooldownUntil: (completion?.lastCompletedAt ?? 0) + definition.replayCooldownMs,
      territoryIds: requirements.allCityTerritories
        ? territoryDefinitions.map(territory => territory.id)
        : requirements.requiredTerritoryIds ?? requirements.territoryIds ?? [],
      retired: definition.retired,
      unavailableReason: definition.id === active?.missionId ? undefined : `Choose ${city.displayName} with FLY to accept this mission.`,
      progress: definition.id === active?.missionId ? active.progress : undefined,
      progressText: definition.id === active?.missionId ? `${active.progress.toLocaleString()} progress` : undefined,
    };
  });
  const pilotProgress = profile?.pilotProgress ?? { xp: 0, level: 1, title: 'ROOKIE', nextLevelXp: 100 };
  const dailyStreak = profile?.dailyStreak ?? { current: 0, longest: 0, cycleDay: 0, nextReward: 0 };
  const referral = profile?.referral;
  const accountResult = (path: 'logout' | 'pilot-name', payload: Record<string, string> = {}) => hubAccountRequest(path, payload);
  return {
    notificationSection,
    notifications: nativePush?.settings(),
    profileSummary: profile?.profileSummary,
    nativeWebPromotion: nativePurchaseProvider !== undefined,
    account: {
      state: hubAccount.state,
      email: hubAccount.email,
      notice: hubAccountNotice,
      providers: hubAccount.providers,
      availableProviders: configuredProviders(hubProviders),
      pilotName,
      pilotId: expectedPilotId,
      requestDeletion: trigger => hubInfoDialog.openDeletionRequest(trigger, pilotName,
        expectedPilotId ? () => requestAccountDeletion(expectedPilotId) : undefined),
      level: pilotProgress.level,
      xp: pilotProgress.xp,
      credits: garageProfile.credits,
      score: profile?.score ?? 0,
      ownedAircraft: garageProfile.unlockedAircraft.length,
      badges: authoritativeHomeProfile?.legendaryPilot ? 1 : 0,
      legendaryPilot: authoritativeHomeProfile?.legendaryPilot === true,
      continueAsGuest: continueHubAsGuest,
      logOut: () => accountResult('logout'),
      changeName: (pilotName) => accountResult('pilot-name', { pilotName }),
      providerAuth: hubProviderAccountRequest,
    },
    city: { name: city.displayName, timePreset: 'PRE-FLIGHT', changeCity: () => { void requestHubFly(); } },
    intercity: { routes: [] },
    progression: {
      enabled: cityCapabilities(city.id)?.progressionEnabled === true,
      credits: garageProfile.credits,
      score: profile?.score ?? 0,
      pilotProgress,
      dailyStreak,
      personalRecords: profile?.personalRecords ?? {},
      season: profile?.season,
      weeklyReward: profile?.weeklyReward,
      referral: referral ?? { code: '', status: 'none', joinedCount: 0, qualifiedCount: 0, rewardedCount: 0, earnedCredits: 0, inviterRewardsInWindow: 0, inviterRewardsRemaining: 10 },
      aircraft: aircraftDisplayOrder.map(type => ({
        name: aircraftDefinitions[type].callsign,
        owned: garageProfile.unlockedAircraft.includes(type),
        premium: aircraftDefinitions[type].access === 'premium',
        price: aircraftDefinitions[type].creditsRequired,
        neededCredits: Math.max(0, aircraftDefinitions[type].creditsRequired - garageProfile.credits),
      })),
    },
    rewards: {
      canClaim: Boolean(profile),
      serverTime: hubServerTime,
      notice: hubRewardNotice,
      state: profile?.dailyReward
        ? { ...profile.dailyReward, serverNow: hubServerTime() }
        : { schedule: [], nextDay: 1, nextAmount: 0, claimable: false, claimedDays: [], claimCount: 0, nextEligibleAt: Number.MAX_SAFE_INTEGER, serverNow: hubServerTime() },
      claim: claimDailyReward,
      watchAndEarn: hubRewardedAdStatus?.supported === true && rewardedAdProvider && hubRewardedAdStatus.creditRewardsEnabled ? {
        state: hubRewardedAdStatus,
        phase: hubRewardedAdPhase,
        notice: hubRewardedAdNotice,
        watch: watchRewardedAd,
      } : undefined,
      invite: hubAccount.state === 'account' && referral?.code ? {
        ...referral,
        url: referralUrl(referral.code),
        share: () => shareReferralInvite(referral.code),
        copy: () => copyReferralInvite(referral.code),
      } : undefined,
    },
    missions: {
      practice: cityCapabilities(city.id)?.practiceMode === true,
      activeId: active?.missionId,
      activeCity,
      entries: missions,
      accept: () => { void requestHubFly(); },
      abandon: () => { void abandonHubMission(activeCity, active?.attemptId); },
    },
    players: { city: city.displayName, entries: [] },
    territories: { enabled: territoryDefinitions.length > 0, city: city.displayName, entries: territories,
      legend: territoryDefinitions.map(territory => ({ name: territory.displayName, color: territory.fixedColor, colorName: territory.colorName })), neutralColor: '#eaf8ff' },
    objectives: { daily: objectives(objectiveCycle?.daily), weekly: objectives(objectiveCycle?.weekly), dailyId: objectiveCycle?.dailyId, weeklyId: objectiveCycle?.weeklyId },
    mastery: { city: city.displayName, level: mastery.level, xp: mastery.xp, levelStartXp, nextXp, rewards: mastery.unlockedRewards },
    leaderboards: notificationBoards, activities: [], stunts: [],
    map: { mount: () => undefined, unmount: () => undefined },
    garage: {
      available: true,
      open: () => { hubPilotMenu.close(false); void openStartGarage('HANGAR'); },
      setAirportWaypoint: () => { void requestHubFly(); },
    },
    hints: { enabled: hubHintsEnabled, toggle: () => { hubHintsEnabled = !hubHintsEnabled; saveHubPlayerPreferences(); notifySharedMenuPreferences(); hubPilotMenu.refresh(hubPilotMenuData(), true); } },
    navigation: { enabled: hubNavigationEnabled, toggle: () => { hubNavigationEnabled = !hubNavigationEnabled; saveHubPlayerPreferences(); notifySharedMenuPreferences(); hubPilotMenu.refresh(hubPilotMenuData(), true); } },
    preferences: {
      touchLayout: matchMedia('(pointer: coarse)').matches || innerWidth <= 900,
      graphicsQuality: hubGraphicsQuality,
      setGraphicsQuality: (quality) => { hubGraphicsQuality = quality; try { localStorage.setItem('airport-chaos-graphics-quality-v1', quality); } catch { /* optional */ } notifySharedMenuPreferences(); hubPilotMenu.refresh(hubPilotMenuData(), true); },
      mobileLayout: hubMobileLayout,
      setMobileControl: (control, placement) => { hubMobileLayout = persistMobileControlPlacement(control, hubMobileLayout, placement); notifySharedMenuPreferences(); },
      resetMobileLayout: () => { hubMobileLayout = resetPreferredMobileControlLayout(); notifySharedMenuPreferences(); return hubMobileLayout; },
    },
    flightPitch:{inverted:hubPitchInverted,touch:matchMedia('(pointer: coarse)').matches || innerWidth <= 900,setInverted:(inverted)=>{hubPitchInverted=inverted;persistPitchInverted(inverted);notifySharedMenuPreferences();hubPilotMenu.refresh(hubPilotMenuData(),true);}},
    restart: () => undefined,
    audio: {
      muted: hubAudioMuted,
      toggle: () => { hubAudioMuted = audioManager.toggleMuted(); saveHubPlayerPreferences(); notifySharedMenuPreferences(); hubPilotMenu.refresh(hubPilotMenuData(), true); },
      levels: hubAudioLevels,
      setLevel: (category, value) => {
        hubAudioLevels = { ...hubAudioLevels, [category]: Math.max(0, Math.min(100, Math.round(value))) };
        audioManager.setLevel(category, value);
        notifySharedMenuPreferences();
      },
    },
    haptics: { available: hapticsManager.isAvailable(), enabled: hapticsManager.isEnabled(), toggle: () => {
      hapticsManager.setEnabled(!hapticsManager.isEnabled());
      if (hapticsManager.isEnabled()) hapticsManager.emit('selection');
      hubPilotMenu.refresh(hubPilotMenuData(), true);
    } },
    guide: { enabled: false, open: () => undefined, replay: () => undefined },
  };
}

async function requestAccountDeletion(expectedPilotId: string): Promise<string> {
  const current = () => expectedPilotId === authoritativeHomeProfile?.pilotId && expectedPilotId === garageIdentity.pilotId;
  if (!current()) return '';
  const response = await apiFetch(apiUrl('/api/account/deletion-request'), {
    method: 'POST', headers: pilotHeaders(expectedPilotId), body: JSON.stringify({ expectedPilotId }),
  });
  const result = await response.json() as { requested?: boolean; reauthenticate?: boolean; authorizationUrl?: string; challenge?: NativeAuthChallenge };
  if (!current()) return '';
  if (result.reauthenticate) return 'Log out, sign in to this same account and send the request within five minutes.';
  if (response.status === 202 && result.requested === true) return 'Request received. Your pilot stays active during review.';
  if (!response.ok) return '';
  if (result.authorizationUrl && !nativeAuthPlatform) {
    window.location.assign(result.authorizationUrl);
    return 'Confirm your identity with your sign-in provider.';
  }
  const challenge = result.challenge;
  if (!challenge || !nativeAuthPlatform || challenge.platform !== nativeAuthPlatform) return '';
  const credential = await acquireNativeCredential(challenge);
  if (credential.cancelled || !await accountAccessReady() || !current()) return 'Request cancelled.';
  const body = JSON.stringify({ provider: challenge.provider, state: challenge.state, idToken: credential.idToken });
  credential.idToken = '';
  const complete = await apiFetch(apiUrl('/api/auth/native/complete'), { method: 'POST', headers: pilotHeaders(expectedPilotId), body });
  if (complete.status !== 202 || !(await complete.json()).requested) return '';
  await clearNativeProviderState();
  return challenge.provider === 'apple'
    ? 'Request received. To disconnect, open iPhone Settings → your name → Sign in with Apple → Airport Chaos → Delete.'
    : 'Request received. Check Google Account → Third-party connections. Only remove an entry you recognize as Airport Chaos alone. If unsure, contact support.';
}

async function hubAccountRequest(path: 'logout' | 'pilot-name', payload: Record<string, string> = {}): Promise<PilotMenuAccountResult> {
  try {
    const pilot = homePilotGuard();
    const response = await apiFetch(apiUrl(`/api/auth/${path}`), { method: 'POST', headers: pilot.headers, body: JSON.stringify(payload) });
    const result = await response.json() as { error?: string; message?: string; account?: HubAccountStatus; profile?: RemoteGarageProfile };
    if (!response.ok) return { ok: false, message: result.error ?? 'ACCOUNT REQUEST FAILED' };
    if (!pilot.current() || (path === 'pilot-name' && !pilot.accepts(result.profile))) return { ok: false, message: 'PILOT CHANGED' };
    hubRefreshGeneration++;
    if (result.account) {
      setHubAccount(result.account, result.profile);
      refreshAppHeaderIdentity();
    }
    if (result.profile) applyAuthoritativeHomeProfile(result.profile, path === 'logout');
    if (path === 'logout') {
      nativeSkyTokenRecoveryPilotId = undefined; nativeSkyTokenPurchasePending = false;
      clearPendingHubFly();
      hubAccountNotice = undefined;
      await clearNativeProviderState();
    }
    if (path !== 'pilot-name' || !hubPilotMenu.isSectionOpen('PROFILE')) hubPilotMenu.refresh(hubPilotMenuData(), true);
    return { ok: true, message: result.message ?? 'ACCOUNT UPDATED', pilotName: result.profile?.pilotName };
  } catch { return { ok: false, message: 'ACCOUNT SERVICE UNAVAILABLE' }; }
}

async function hubProviderAccountRequest(provider: 'google' | 'apple', action: 'login'): Promise<{ ok: boolean; message: string }> {
  if (hubAccount.state === 'account') {
    return { ok: false, message: "You're already signed in. Log out first to use another account." };
  }
  if (!configuredProviders(hubProviders).includes(provider)) return { ok: false, message: 'SIGN-IN UNAVAILABLE' };
  try {
    if (nativeAuthPlatform) {
      const pilot = homePilotGuard();
      const start = await apiFetch(apiUrl('/api/auth/native/start'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider, action, guestSwitchConfirmed: true, referralCode: pendingReferralCode() }) });
      const challenge = await start.json() as Partial<NativeAuthChallenge> & { error?: string };
      if (!start.ok || challenge.provider !== provider || challenge.platform !== nativeAuthPlatform || !challenge.state || !challenge.nonce) return { ok: false, message: challenge.error ?? 'PROVIDER SIGN-IN UNAVAILABLE' };
      const credential = await acquireNativeCredential(challenge as NativeAuthChallenge);
      if (credential.cancelled) {
        return { ok: true, message: 'SIGN-IN CANCELLED' };
      }
      if (!await accountAccessReady() || !pilot.current()) return { ok: false, message: 'SIGN-IN INTERRUPTED' };
      const body = JSON.stringify({ provider, state: challenge.state, idToken: credential.idToken, ...(credential.displayName ? { displayName: credential.displayName } : {}) });
      credential.idToken = '';
      const complete = await apiFetch(apiUrl('/api/auth/native/complete'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
      const result = await complete.json() as { error?: string; message?: string; account?: HubAccountStatus; profile?: RemoteGarageProfile };
      if (!complete.ok || !pilot.current() || !result.account || !result.profile) {
        audioManager.playSignInResult(false);
        return { ok: false, message: result.error ?? 'PROVIDER SIGN-IN FAILED' };
      }
      audioManager.playSignInResult(true);
      hubRefreshGeneration++;
      setHubAccount(result.account, result.profile); setPendingReferralCode(); applyAuthoritativeHomeProfile(result.profile, true);
      try { await refreshSkyTokenCatalog(); } catch { /* Unavailable until a verified catalog loads. */ }
      showAppHeader(entryState === 'AIRCRAFT' ? 'GARAGE' : undefined);
      if (hubPilotMenu.isSectionOpen('PROFILE')) await refreshHubProfileSummary();
      hubPilotMenu.refresh(hubPilotMenuData(), true);
      resumePendingHubFly();
      const storeContext = pendingStoreContext();
      if (storeContext) {
        clearPendingStoreContext();
        gameStore.restoreContext(storeContext.category, storeContext.itemId);
        void openGameStore();
      }
      return { ok: true, message: result.message ?? 'ACCOUNT LOADED' };
    }
    const returnUrl = new URL(window.location.href);
    const response = await apiFetch(apiUrl('/api/auth/oauth/start'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider, action, guestSwitchConfirmed: true, returnTo: returnUrl.toString(), referralCode: pendingReferralCode() }) });
    const result = await response.json() as { authorizationUrl?: string; error?: string };
    if (!response.ok || !result.authorizationUrl) return { ok: false, message: result.error ?? 'PROVIDER SIGN-IN UNAVAILABLE' };
    window.location.assign(result.authorizationUrl);
    return { ok: true, message: `OPENING ${provider.toUpperCase()}…` };
  } catch { return { ok: false, message: 'ACCOUNT SERVICE UNAVAILABLE' }; }
}

async function abandonHubMission(cityId: string | undefined, attemptId: string | undefined): Promise<void> {
  if (!cityId || !attemptId) return;
  const pilot = homePilotGuard();
  const url = apiUrl('/api/profile');
  const response = await apiFetch(url, { method: 'POST', headers: pilot.headers, body: JSON.stringify({ abandonMission: { cityId, expectedAttemptId: attemptId } }) });
  const result = await response.json() as RemoteGarageProfile & { error?: string };
  if (!response.ok || !pilot.accepts(result)) return;
  applyAuthoritativeHomeProfile(result);
  hubPilotMenu.refresh(hubPilotMenuData());
}

async function refreshHubPilotData(): Promise<void> {
  const generation = ++hubRefreshGeneration;
  try {
    const response = await apiFetch(apiUrl('/api/auth/status'), initialProfileRequest());
    const result = await response.json() as { account?: HubAccountStatus; profile?: RemoteGarageProfile; serverNow?: number; authProviders?: AuthProviders; firehawkRecoveryEnabled?: boolean };
    if (!response.ok || generation !== hubRefreshGeneration || !result.profile || !validPilotId(result.profile.pilotId)) return;
    hubProviders = result.authProviders;
    garage.setPurchaseRecoveryEnabled(!freeIosBuild && result.firehawkRecoveryEnabled === true &&
      (result.account?.state === 'account' || configuredProviders(hubProviders).length > 0));
    if (result.account) {
      setHubAccount(result.account, result.profile);
      refreshAppHeaderIdentity();
    }
    // The first profile response may have been lost after setting the cookie.
    if (!authoritativeHomeProfile && !pendingImport && legacy && result.account?.state === 'guest' &&
        result.profile.legacyImportPending === true)
      setPendingImport({ pilotId: result.profile.pilotId, legacy });
    applyAuthoritativeHomeProfile(result.profile, true);
    if (garage.isOpen()) garage.updateProfile(garageProfile);
    if (gameStore.isOpen()) gameStore.update(garageProfile, hubAccount.state === 'account');
    if (skyTokenStore.isOpen()) skyTokenStore.updateBalance(garageProfile.skyTokens ?? 0);
    syncRewardClock(result.serverNow);
    try { await refreshSkyTokenCatalog(); } catch { /* Unavailable until a verified catalog loads. */ }
    refreshAppHeaderIdentity();
    await refreshRewardedAdStatus();
    homeHangar.update(homeHangarData());
    if (hubPilotMenu.isOpen()) hubPilotMenu.refresh(hubPilotMenuData());
  } catch { /* cached authoritative profile keeps navigation usable */ }
}

async function refreshRewardedAdStatus(): Promise<void> {
  if (!rewardedAdProvider || (appStoreRelease && hubAccount.state !== 'account')) {
    hubRewardedAdStatus = undefined;
    return;
  }
  const pilot = homePilotGuard();
  try {
    if (!await rewardedAdProvider.eligible()) {
      if (pilot.current()) hubRewardedAdStatus = undefined;
      return;
    }
    const response = await apiFetch(apiUrl('/api/rewarded-ads/status'), { cache: 'no-store' });
    const result = await response.json() as { rewardedAds?: RewardedAdStatus };
    if (!pilot.current()) return;
    hubRewardedAdStatus = response.ok ? result.rewardedAds : undefined;
    if (response.ok && result.rewardedAds && !result.rewardedAds.activeAttempt && hubRewardedAdPhase === 'verifying') {
      // A callback may settle while Rewards is closed. Do not leave the next action locked.
      rewardedAdPollGeneration += 1;
      hubRewardedAdPhase = 'idle'; hubRewardedAdNotice = undefined;
      const profileResponse = await apiFetch(apiUrl('/api/auth/status'), { cache: 'no-store' });
      const profileResult = await profileResponse.json() as { profile?: RemoteGarageProfile };
      if (profileResponse.ok && profileResult.profile && pilot.accepts(profileResult.profile)) applyAuthoritativeHomeProfile(profileResult.profile);
    }
  } catch { if (pilot.current()) hubRewardedAdStatus = undefined; }
}

async function recordRewardedAdEvent(pilotId: string, attemptId: string, event: 'started' | 'qualified' | 'closed' | 'failed'): Promise<void> {
  const response = await apiFetch(apiUrl('/api/rewarded-ads/event'), {
    method: 'POST', headers: pilotHeaders(pilotId), body: JSON.stringify({ attemptId, event }),
  });
  const result = await response.json() as { rewardedAds?: RewardedAdStatus };
  if (!response.ok) throw new Error('Unable to update video status.');
  if (pilotId === garageIdentity.pilotId && result.rewardedAds) hubRewardedAdStatus = result.rewardedAds;
}

async function waitForRewardedAdVerification(attemptId: string, expectedCredits: number, source: DOMRect): Promise<void> {
  const pilot = homePilotGuard();
  const generation = ++rewardedAdPollGeneration;
  for (let check = 0; check < 15; check += 1) {
    if (generation !== rewardedAdPollGeneration || !hubPilotMenu.isSectionOpen('REWARDS')) return;
    if (check > 0) await new Promise(resolve => window.setTimeout(resolve, 2_000));
    const url = apiUrl('/api/rewarded-ads/attempt-status'); url.searchParams.set('attemptId', attemptId);
    try {
      const response = await apiFetch(url, { cache: 'no-store' });
      const result = await response.json() as { attemptStatus?: RewardedAdAttemptStatus; rewardCredits?: number; status?: RewardedAdStatus; profile?: RemoteGarageProfile };
      if (generation !== rewardedAdPollGeneration || !pilot.current()) return;
      if (!response.ok || !result.attemptStatus || !result.status) continue;
      if (result.profile && !pilot.accepts(result.profile)) return;
      hubRewardedAdStatus = result.status;
      if (result.attemptStatus === 'REWARDED') {
        const previousCredits = garageProfile.credits;
        if (result.profile) applyAuthoritativeHomeProfile(result.profile);
        if (result.profile && result.rewardCredits && result.profile.credits - previousCredits === result.rewardCredits)
          appHeader.animateCreditsEarned(source, previousCredits, result.profile.credits);
        hubRewardedAdPhase = 'idle';
        hubRewardedAdNotice = `+${(result.rewardCredits ?? expectedCredits).toLocaleString()} CREDITS`;
        audioManager.playCue('24B', { eventKey: 'ad:' + attemptId, scope: 'ui' }, 'reward');
        hapticsManager.emit('rewardSuccess', `ad:${attemptId}`);
        homeHangar.update(homeHangarData());
        hubPilotMenu.refresh(hubPilotMenuData(), true);
        return;
      }
      if (['FAILED', 'EXPIRED', 'CLOSED_WITHOUT_REWARD'].includes(result.attemptStatus)) {
        hubRewardedAdPhase = 'idle';
        hubRewardedAdNotice = result.attemptStatus === 'CLOSED_WITHOUT_REWARD' ? 'No reward earned.' : 'Unable to verify reward. Please try again.';
        hubPilotMenu.refresh(hubPilotMenuData(), true);
        return;
      }
    } catch { /* keep this bounded verification check recoverable */ }
  }
  if (generation === rewardedAdPollGeneration) {
    hubRewardedAdPhase = 'idle';
    hubRewardedAdNotice = "We're still verifying your reward. Your Credits will update after verification.";
    hubPilotMenu.refresh(hubPilotMenuData(), true);
  }
}

async function watchRewardedAd(source: DOMRect): Promise<void> {
  if (!rewardedAdProvider || !hubRewardedAdStatus?.creditRewardsEnabled || !hubRewardedAdStatus.supported || hubRewardedAdPhase !== 'idle') return;
  const pilotId = garageIdentity.pilotId;
  const pilot = homePilotGuard();
  let attempt: RewardedAdAttempt | undefined;
  hubRewardedAdPhase = 'loading'; hubRewardedAdNotice = 'Loading video...';
  hubPilotMenu.refresh(hubPilotMenuData(), true);
  try {
    if (!await rewardedAdProvider.eligible() || !pilot.current()) throw new Error('Video unavailable.');
    const response = await apiFetch(apiUrl('/api/rewarded-ads/attempt'), {
      method: 'POST', headers: pilotHeaders(pilotId), body: '{}',
    });
    const result = await response.json() as { error?: string; attempt?: RewardedAdAttempt; rewardedAds?: RewardedAdStatus };
    if (!pilot.current()) return;
    if (result.rewardedAds) hubRewardedAdStatus = result.rewardedAds;
    if (!response.ok || !result.attempt || result.attempt.rewardCredits <= 0) throw new Error(result.error ?? 'Unable to start video. Please try again.');
    attempt = result.attempt;
    await rewardedAdProvider.load(attempt);
    if (!pilot.current()) return;
    await recordRewardedAdEvent(pilotId, attempt.attemptId, 'started');
    if (!pilot.current() || !hubPilotMenu.isSectionOpen('REWARDS') || attempt.expiresAt <= Date.now()) throw new Error('Video request cancelled.');
    hubRewardedAdPhase = 'playing';
    if (entryState !== 'FLIGHT') audioManager.setMenuMusicDesired(false);
    const shown = await rewardedAdProvider.show();
    if (!pilot.current()) return;
    if (entryState !== 'FLIGHT') audioManager.setMenuMusicDesired(true);
    if (shown.state === 'qualified') {
      // Advisory transport failure must not terminally fail a completed video. SSV remains authoritative.
      await recordRewardedAdEvent(pilotId, attempt.attemptId, 'qualified').catch(() => undefined);
      if (!pilot.current()) return;
      hubRewardedAdPhase = 'verifying'; hubRewardedAdNotice = 'Verifying your reward...';
      hubPilotMenu.refresh(hubPilotMenuData(), true);
      await waitForRewardedAdVerification(attempt.attemptId, attempt.rewardCredits, source);
      return;
    }
    await recordRewardedAdEvent(pilotId, attempt.attemptId, shown.state === 'closed' ? 'closed' : 'failed');
    if (!pilot.current()) return;
    hubRewardedAdPhase = 'idle';
    hubRewardedAdNotice = shown.state === 'closed' ? 'No reward earned.' : 'Unable to start video. Please try again.';
  } catch (error) {
    if (!pilot.current()) return;
    if (entryState !== 'FLIGHT') audioManager.setMenuMusicDesired(true);
    await rewardedAdProvider.discard().catch(() => undefined);
    if (attempt && pilot.current()) await recordRewardedAdEvent(pilotId, attempt.attemptId, 'failed').catch(() => undefined);
    if (!pilot.current()) return;
    hubRewardedAdPhase = 'idle';
    if (error instanceof Error && error.message.includes('No video')) recordProductIntent('rewarded_ad_no_fill');
    hubRewardedAdNotice = error instanceof Error && error.message.includes('No video')
      ? 'No video available right now.' : error instanceof Error ? error.message : 'Unable to start video. Please try again.';
  }
  hubPilotMenu.refresh(hubPilotMenuData(), true);
}

async function openHubRewards(): Promise<void> {
  recordProductIntent('rewards_viewed');
  await openHubPilotMenu('REWARDS', true, true);
  if (hubRewardedAdStatus?.creditRewardsEnabled) recordProductIntent('rewarded_ad_offer_viewed');
  const pending = hubRewardedAdStatus?.activeAttempt;
  if (pending && !pending.continuation && ['AD_STARTED', 'PENDING_VERIFICATION'].includes(pending.status) && !['loading', 'playing'].includes(hubRewardedAdPhase)) {
    hubRewardedAdPhase = 'verifying';
    hubRewardedAdNotice = 'Verifying your reward...';
    void waitForRewardedAdVerification(pending.attemptId, hubRewardedAdStatus!.rewardCredits,
      document.querySelector('.pilot-watch-earn')?.getBoundingClientRect() ?? new DOMRect());
  }
}

async function claimDailyReward(source: DOMRect): Promise<{ ok: boolean; message: string }> {
  const pilotId = garageIdentity.pilotId;
  try {
    const response = await apiFetch(apiUrl('/api/daily-reward'), {
      method: 'POST', headers: pilotHeaders(pilotId), body: '{}',
    });
    const result = await response.json() as { error?: string; credits?: number; profile?: RemoteGarageProfile; dailyReward?: RemoteGarageProfile['dailyReward']; serverNow?: number };
    if (pilotId !== garageIdentity.pilotId) return { ok: false, message: 'PILOT CHANGED' };
    syncRewardClock(result.serverNow);
    if (!response.ok) {
      if (result.profile) applyAuthoritativeHomeProfile(result.profile);
      else if (result.dailyReward && authoritativeHomeProfile) authoritativeHomeProfile = { ...authoritativeHomeProfile, dailyReward: result.dailyReward };
      hubRewardNotice = result.error ?? 'Unable to claim reward. Please try again.';
      hubPilotMenu.refresh(hubPilotMenuData(), true);
      homeHangar.update(homeHangarData());
      refreshAppHeaderIdentity();
      return { ok: false, message: hubRewardNotice };
    }
    if (!result.profile || !Number.isFinite(result.credits)) return { ok: false, message: 'Unable to claim reward. Please try again.' };
    const previousCredits = garageProfile.credits;
    applyAuthoritativeHomeProfile(result.profile);
    const animationMs = result.credits && result.profile.credits - previousCredits === result.credits
      ? appHeader.animateCreditsEarned(source, previousCredits, result.profile.credits) : 0;
    nativePush?.collected(animationMs);
    await refreshRewardedAdStatus();
    if (pilotId !== garageIdentity.pilotId) return { ok: false, message: 'PILOT CHANGED' };
    hubRewardNotice = `+${result.credits!.toLocaleString()} CREDITS`;
    const rewardKey = `daily:${result.profile.dailyReward?.lastClaimedAt ?? result.serverNow ?? hubServerTime()}`;
    audioManager.playCue('24B', { eventKey: rewardKey, scope: 'ui' }, 'reward');
    hapticsManager.emit('rewardSuccess', rewardKey);
    homeHangar.update(homeHangarData());
    hubPilotMenu.refresh(hubPilotMenuData(), true);
    return { ok: true, message: hubRewardNotice };
  } catch {
    return { ok: false, message: 'Unable to claim reward. Please try again.' };
  }
}

function hasPendingHubFly(): boolean {
  if (hubFlyIntent) return true;
  try { return ['1', 'missions', 'free-fly', 'multiplayer', 'solo-free-fly'].includes(sessionStorage.getItem(PENDING_FLY_STORAGE_KEY) ?? ''); }
  catch { return false; }
}

function pendingHubFlyMode(): CityJourneyMode {
  try { const stored = sessionStorage.getItem(PENDING_FLY_STORAGE_KEY); return stored === 'free-fly' || stored === 'multiplayer' || stored === 'solo-free-fly' ? stored : hubFlyMode; }
  catch { return hubFlyMode; }
}

function rememberPendingHubFly(mode: CityJourneyMode): void {
  hubFlyIntent = true;
  hubFlyMode = mode;
  try { sessionStorage.setItem(PENDING_FLY_STORAGE_KEY, mode); } catch { /* in-memory intent still works */ }
}

function clearPendingHubFly(): void {
  hubFlyIntent = false;
  try { sessionStorage.removeItem(PENDING_FLY_STORAGE_KEY); } catch { /* in-memory intent is already cleared */ }
}

function resumePendingHubFly(): boolean {
  if (hubAccount.state !== 'account' || !hasPendingHubFly()) return false;
  const mode = pendingHubFlyMode();
  clearPendingHubFly();
  hubAccountNotice = undefined;
  hubPilotMenu.close(false);
  showSelector('', { mode, preferDallas: authoritativeHomeProfile?.tutorial?.status === 'completed' });
  return true;
}

function continueHubAsGuest(): void {
  hubAccountNotice = undefined;
  if (!hasPendingHubFly()) {
    hubPilotMenu.close();
    if (configuredProviders(hubProviders).length) hubInfoDialog.openGuestProgress(document.body, () => { void openHubPilotMenu('PROFILE'); });
    return;
  }
  const mode = pendingHubFlyMode();
  clearPendingHubFly();
  hubPilotMenu.close(false);
  showSelector('', { mode, preferDallas: authoritativeHomeProfile?.tutorial?.status === 'completed' });
  if (configuredProviders(hubProviders).length) hubInfoDialog.openGuestProgress(document.body, () => { void openHubPilotMenu('PROFILE'); });
}

async function requestHubFly(mode: CityJourneyMode = cityJourneyMode): Promise<void> {
  if (hubFlyGateActive || (hasPendingHubFly() && hubPilotMenu.isOpen())) return;
  hubFlyGateActive = true;
  try {
    await refreshHubPilotData();
    if (hubAccount.state === 'account') {
      clearPendingHubFly();
      showSelector('', { mode, preferDallas: authoritativeHomeProfile?.tutorial?.status === 'completed' });
      return;
    }
    rememberPendingHubFly(mode);
    hubAccountNotice = { ok: true, message: 'CHOOSE HOW TO PLAY' };
    await openHubPilotMenu('PROFILE', false);
  } finally {
    hubFlyGateActive = false;
  }
}

async function openHubPilotMenu(section: PilotMenuSection, refresh = true, returnToHub = false): Promise<void> {
  const hubSection = section === 'MISSIONS' ? 'PROFILE' : section;
  if (returnToHub) hubPilotMenuReturnState = 'HANGAR';
  else if (!hubPilotMenu.isOpen()) hubPilotMenuReturnState = entryState === 'CITY_SELECTION' ? 'CITY_SELECTION' : entryState === 'MISSION_JOURNEY' ? 'MISSION_JOURNEY' : entryState === 'STORE' ? 'STORE' : entryState === 'AIRCRAFT' && missionJourneyReturnPending ? garageReturnState === 'STORE' ? 'STORE' : 'MISSION_JOURNEY' : 'HANGAR';
  if (entryState === 'MISSION_JOURNEY' || (missionJourneyReturnPending && entryState === 'STORE')) window.history.pushState({ airportChaosEntryView: 'PILOT_MENU' }, '', window.location.href);
  else if (entryState === 'AIRCRAFT' && missionJourneyReturnPending) window.history.replaceState({ airportChaosEntryView: 'PILOT_MENU' }, '', window.location.href);
  entryState = 'PILOT_MENU';
  syncHubMenuPreferences();
  if (garage.isOpen()) garage.close();
  if (hubSection === 'REWARDS') homeHangar.show(homeHangarData());
  else homeHangar.hide();
  gameStore.hide();
  citySelector.hidden = true;
  missionJourney.hide();
  hubPilotMenu.open(hubPilotMenuData(), hubSection);
  showAppHeader(hubSection === 'REWARDS' ? 'REWARDS' : hubSection === 'PROFILE' ? 'PROFILE' : undefined);
  playMenuEntrance(pilotMenuOverlay);
  if (hubSection === 'REWARDS') appHeader.focusBack();
  if (refresh) await refreshHubPilotData();
  if (hubSection === 'PROFILE') await refreshHubProfileSummary();
  if (entryState === 'PILOT_MENU') await garage.showcase(appHeader.aircraftPreviewHost, garageProfile);
}

async function refreshHubProfileSummary(): Promise<void> {
  if (hubAccount.state !== 'account') return;
  try {
    const pilot = homePilotGuard();
    const response = await apiFetch(apiUrl('/api/profile'), { cache: 'no-store' });
    const profile = response.ok ? await response.json() as RemoteGarageProfile : undefined;
    if (!profile || !pilot.accepts(profile)) return;
    applyAuthoritativeHomeProfile(profile);
    if (hubPilotMenu.isSectionOpen('PROFILE')) hubPilotMenu.refresh(hubPilotMenuData(), true);
  } catch { /* Keep the last authoritative values if offline. */ }
}

const garage = new AircraftGarage(garageOverlay, (selectedAircraft) => trackAircraftSelection((async () => {
  const pilot = homePilotGuard();
  const previouslySelected = garageProfile.selectedAircraft;
  const url = apiUrl('/api/profile');
  const response = await apiFetch(url, { method: 'POST', headers: pilot.headers, body: JSON.stringify({ equipAircraft: selectedAircraft }) });
  if (!response.ok) return false;
  const profile = await response.json() as RemoteGarageProfile;
  if (!pilot.accepts(profile)) return false;
  applyAuthoritativeHomeProfile(profile);
  if (profile.selectedAircraft !== previouslySelected) {audioManager.playCue('27D', { scope: 'ui' }, 'select');hapticsManager.emit('confirmation');}
  if (garage.isOpen()) garage.open(garageProfile);
  return profile.selectedAircraft === selectedAircraft;
})(), confirmed => confirmed), undefined, () => {
  garageOverlay.classList.remove('hub-aircraft');
  if (entryState === 'AIRCRAFT') {
    if (garageReturnState === 'CITY_SELECTION') showSelector();
    else if (garageReturnState === 'MISSION_JOURNEY') {
      if (window.history.state?.airportChaosEntryView === 'AIRCRAFT') window.history.back();
      else showMissionJourney(false);
    }
    else if (garageReturnState === 'STORE') {
      if (window.history.state?.airportChaosStoreView === 'GARAGE') window.history.back();
      else void openGameStore(false);
    }
    else void showHome();
  }
  garageOpenRequest += 1;
}, async (code) => {
  try {
    const pilot = homePilotGuard();
    const url = apiUrl('/api/profile');
    const response = await apiFetch(url, { method: 'POST', headers: pilot.headers, body: JSON.stringify({ testerCode: code }) });
    const result = await response.json() as RemoteGarageProfile & { error?: string };
    if (!pilot.current() || (response.ok && !pilot.accepts(result))) return;
    if (!response.ok) { garage.showActionResult(result.error ?? 'CODE REJECTED'); return; }
    applyAuthoritativeHomeProfile(result); garage.updateProfile(garageProfile); garage.showActionResult('Redspear Fighter Unlocked');
    audioManager.playCue('27A', { scope: 'ui' }, 'reward');
    hapticsManager.emit('rewardSuccess', 'aircraft:fighter');
  } catch { garage.showActionResult('SERVER UNAVAILABLE — CODE NOT REDEEMED'); }
}, async () => {
  try {
    const url = apiUrl('/api/profile');
    const pilot = homePilotGuard();
    const response = await requestGameplay({ url, trial: true,
      init: { method: 'POST', headers: pilot.headers, body: JSON.stringify({ startFighterTrial: true }) } });
    if (!response) return;
    const result = await response.json() as RemoteGarageProfile & { error?: string };
    if (!pilot.current() || (response.ok && !pilot.accepts(result))) return;
    if (!response.ok) { garage.showActionResult(result.error ?? 'TEST FLIGHT UNAVAILABLE'); return; }
    applyAuthoritativeHomeProfile(result); garage.updateProfile(garageProfile); garage.showActionResult('TEST FLIGHT READY — START A MISSION, SOLO FREE FLY OR AIR ASSAULT');
  } catch { garage.showActionResult('SERVER UNAVAILABLE — TEST FLIGHT NOT STARTED'); }
}, async () => {
  if (freeIosBuild) return;
  if (hubAccount.state !== 'account') { promptPurchaseSignIn(); return; }
  recordProductIntent('firehawk_purchase_clicked');
  if (nativePurchaseProvider) {
    try {
      const pilotId = garageIdentity.pilotId;
      const pilot = homePilotGuard();
      const result = await purchaseNativeFirehawk(pilotId);
      if (!pilot.current() || (result.state === 'completed' && !pilot.accepts(result.profile))) return;
      if (result.state === 'cancelled') { garage.showActionResult('PURCHASE CANCELLED'); return; }
      if (result.state === 'pending') { garage.showActionResult('PURCHASE PENDING'); return; }
      applyAuthoritativeHomeProfile(result.profile as RemoteGarageProfile); garage.updateProfile(garageProfile);
      garage.showActionResult('FIREHAWK UNLOCKED · PURCHASE CONFIRMED');
      audioManager.playCue('27A', { scope: 'ui' }, 'purchase');
      hapticsManager.emit('rewardSuccess', 'aircraft:fighter');
    } catch (error) { garage.showActionResult(error instanceof Error ? error.message.toUpperCase() : 'UNABLE TO VERIFY PURCHASE. TRY AGAIN.'); }
    return;
  }
  void beginFirehawkCheckout({ pilotId: garageIdentity.pilotId, pilotName: garageIdentity.displayName })
    .catch((error: unknown) => garage.showActionResult(error instanceof Error ? error.message.toUpperCase() : 'CHECKOUT UNAVAILABLE'));
}, () => recordGarageBusinessEvent('fighter_modal_viewed'), async (code) => {
  if (freeIosBuild) return;
  if (hubAccount.state !== 'account') { promptPurchaseSignIn(); return; }
  const pilotId = garageIdentity.pilotId;
  const pilot = homePilotGuard();
  try {
    if (nativePurchaseProvider) {
      const result = await restoreNativeFirehawk(pilotId);
      if (!pilot.current() || (result.state === 'completed' && !pilot.accepts(result.profile))) return;
      if (result.state === 'notFound') { garage.showActionResult('NO FIREHAWK PURCHASE FOUND'); return; }
      applyAuthoritativeHomeProfile(result.profile as RemoteGarageProfile); garage.updateProfile(garageProfile);
      garage.showActionResult('FIREHAWK RESTORED'); audioManager.playReward(); return;
    }
    if (!code) { garage.showActionResult('PURCHASE RESTORE FAILED'); return; }
    const result = await restoreFirehawkPurchase(code, pilotId);
    if (!pilot.accepts(result.profile)) return;
    applyAuthoritativeHomeProfile(result.profile as RemoteGarageProfile); garage.updateProfile(garageProfile);
    garage.showActionResult(`FIREHAWK RESTORED · NEW RECOVERY CODE: ${result.recoveryCode ?? 'CONTACT SUPPORT'}`);
  } catch (error) { garage.showActionResult(error instanceof Error ? error.message.toUpperCase() : 'PURCHASE RESTORE FAILED'); }
}, (id, currency) => { void changeGarageCosmetic('purchaseCosmetic', id, currency); }, id => { void changeGarageCosmetic('equipCosmetic', id); }, async type => {
  if (internalTestFlight) return;
  if (hubAccount.state !== 'account') { promptPurchaseSignIn(); return; }
  try {
    const pilot = homePilotGuard();
    if (!await pricingBackendReady() || !pilot.current()) return;
    const response = await apiFetch(apiUrl('/api/profile'), { method: 'POST', headers: pilot.headers,
      body: JSON.stringify({ purchaseAircraftWithSkyTokens: type }) });
    const result = await response.json() as RemoteGarageProfile & { error?: string };
    if (!pilot.current() || (response.ok && !pilot.accepts(result))) return;
    if (!response.ok) { garage.showActionResult(result.error ?? 'UNLOCK FAILED'); return; }
    applyAuthoritativeHomeProfile(result); garage.updateProfile(garageProfile);
    garage.showActionResult(`${aircraftDisplayName(type)} UNLOCKED`); audioManager.playCue('27A', { scope: 'ui' }, 'purchase'); hapticsManager.emit('rewardSuccess', `aircraft:${type}`);
  } catch { garage.showActionResult('SERVER UNAVAILABLE — SKY TOKENS NOT SPENT'); }
}, missing => { void openSkyTokenStore(missing); }, () => {
  hapticsManager.emit('selection');
  void openGameStore();
  gameStore.setCategory('AIRCRAFT');
});

if (nativePurchaseProvider) {
  garage.setNativeStorePrice();
}

const gameStore = new GameStore(gameStoreElement, {
  close: closeGameStore,
  unlock: unlockStoreItem,
  trial: startStoreFirehawkTrial,
  getTokens: missing => { recordProductIntent('store_get_tokens_opened'); void openSkyTokenStore(missing); },
  viewGarage: item => { recordProductIntent('store_view_in_garage', { itemId: item.id, itemType: item.kind }); void openStoreItemInGarage(item); },
  equip: item => trackAircraftSelection(equipStoreItem(item), result => result.ok),
  login: () => { requestStoreLogin(); },
  retry: () => { void openGameStore(false); },
});

async function matchingPricingCatalog(): Promise<PublicStoreCatalogItem[]> {
  const response = await apiFetch(apiUrl('/api/store/catalog'), { cache: 'no-store' });
  if (!response.ok) throw new Error('Catalog unavailable');
  const body = await response.json() as { items?: PublicStoreCatalogItem[] };
  if (!Array.isArray(body.items)) throw new Error('Invalid catalog');
  const expected = publicStoreCatalog();
  const actual = new Map(body.items.map(item => [item.id, item]));
  if (actual.size !== expected.length || expected.some(item => {
    const serverItem = actual.get(item.id);
    return !serverItem || serverItem.kind !== item.kind || serverItem.credits !== item.credits || serverItem.tokens !== item.tokens
      || Boolean(serverItem.free) !== Boolean(item.free) || Boolean(serverItem.included) !== Boolean(item.included);
  })) throw new Error('STORE UPDATE REQUIRED');
  return body.items;
}

async function pricingBackendReady(): Promise<boolean> {
  try { await matchingPricingCatalog(); return true; }
  catch { garage.showActionResult('STORE UPDATE REQUIRED — NO PURCHASE MADE'); return false; }
}

type StoreGuide = { aircraft: string[]; catalog: PublicStoreCatalogItem[]; profile: GarageProfile };

async function guideToAircraft(ids: string[], pilotId: string, signal: AbortSignal): Promise<void> {
  if (internalTestFlight || garageIdentity.pilotId !== pilotId || entryState !== 'MISSION_JOURNEY') return;
  const pilot = homePilotGuard();
  try {
    const [catalog, profile] = await Promise.all([matchingPricingCatalog(), loadGarageProfile()]);
    if (signal.aborted || !pilot.current() || entryState !== 'MISSION_JOURNEY' || !missionJourney.isOpen) return;
    const aircraft = creditAircraftOffers(catalog).filter(({ id, price }) =>
      ids.includes(id) && profile.credits >= price && !ownsStoreAircraft(profile, id) &&
      storeAircraftTab.some(item => item.kind === 'aircraft' && item.id === id)).map(offer => offer.id);
    if (!aircraft.length) return;
    window.history.replaceState({ airportChaosEntryView: 'MISSION_JOURNEY' }, '', window.location.href);
    await openGameStore(true, { aircraft, catalog, profile });
  } catch { /* Leave the player in Journey if eligibility cannot be confirmed. */ }
}

function closeGameStore(): void {
  if (window.history.state?.guidedJourney) { window.history.back(); return; }
  if (window.history.state?.airportChaosStoreView) window.history.replaceState(null, '', window.location.href);
  gameStore.close(); void showHome();
}

async function openGameStore(recordOpen = true, guide?: StoreGuide): Promise<void> {
  if (entryState === 'FLIGHT' || entryState === 'TUTORIAL') return;
  if (recordOpen && entryState === 'STORE' && gameStore.isOpen()) return;
  const fromState = entryState;
  entryState = 'STORE';
  if (recordOpen && fromState !== 'STORE') {
    if (window.history.state?.airportChaosStoreView || (missionJourneyReturnPending && fromState !== 'MISSION_JOURNEY' && window.history.state?.airportChaosEntryView)) window.history.replaceState({ airportChaosStoreView: 'STORE' }, '', window.location.href);
    else window.history.pushState({ airportChaosStoreView: 'STORE', guidedJourney: !!guide }, '', window.location.href);
  }
  if (hubPilotMenu.isOpen()) hubPilotMenu.close(false);
  if (garage.isOpen()) garage.close();
  homeHangar.hide(); citySelector.hidden = true; missionJourney.hide();
  showAppHeader('STORE');
  gameStore.setBackLabel(window.history.state?.guidedJourney ? 'BACK TO JOURNEY' : 'BACK TO HUB');
  gameStore.open(authoritativeHomeProfile ? garageProfile : undefined, hubAccount.state === 'account', true);
  gameStore.setTokenAvailability(skyTokenSpendingEnabled, skyTokenCheckoutEnabled);
  playMenuEntrance(gameStoreElement);
  try {
    const [catalog, profile] = guide ? [guide.catalog, guide.profile] as const : await Promise.all([
      matchingPricingCatalog(),
      loadGarageProfile(),
    ]);
    if (entryState === 'STORE') {
      gameStore.setCatalog(catalog);
      gameStore.setPurchaseAvailable(!internalTestFlight);
      gameStore.update(profile, hubAccount.state === 'account', guide?.aircraft);
    }
  } catch (error) {
    if (entryState !== 'STORE') return;
    if (error instanceof Error && error.message === 'STORE UPDATE REQUIRED') {
      gameStore.setCatalog(publicStoreCatalog());
      gameStore.setPurchaseAvailable(false);
      gameStore.update(garageProfile, hubAccount.state === 'account');
    } else gameStore.fail(error instanceof Error ? error.message : 'STORE UNAVAILABLE');
  }
}

async function openStoreItemInGarage(item: StoreItem): Promise<void> {
  window.history.pushState({ airportChaosStoreView: 'GARAGE' }, '', window.location.href);
  gameStore.hide();
  await openStartGarage('STORE');
  if (entryState !== 'AIRCRAFT') return;
  if (item.kind === 'paint') garage.focusCosmetic(item.id);
  else garage.focusAircraft(item.aircraftType);
}

window.addEventListener('popstate', () => {
  if (gameRoot.hidden) cancelAdmission();
  if (advertiseOverlay) {
    const route = window.history.state?.airportChaosBusiness;
    if (route === 'advertise' || route === 'sponsors' || route === 'details') advertiseController?.setRoute(route, window.history.state?.sponsorId);
    else {
      advertiseController?.destroy();
      advertiseOverlay.remove();
      advertiseController = undefined;
      advertiseOverlay = undefined;
      showAppHeader(entryState === 'AIRCRAFT' ? 'GARAGE' : entryState === 'STORE' ? 'STORE' : entryState === 'PILOT_MENU' && hubPilotMenu.isSectionOpen('REWARDS') ? 'REWARDS' : entryState === 'PILOT_MENU' && hubPilotMenu.isSectionOpen('PROFILE') ? 'PROFILE' : undefined);
      advertiseReturnFocus?.focus();
      advertiseReturnFocus = undefined;
    }
    return;
  }
  const businessRoute = window.history.state?.airportChaosBusiness;
  if (businessRoute === 'advertise' || businessRoute === 'sponsors' || businessRoute === 'details') {
    void openAdvertisePage(menuHeader.querySelector<HTMLElement>('.app-shell-advertise') ?? menuHeader, businessRoute, window.history.state?.sponsorId);
    return;
  }
  if (entryState === 'CITY_SELECTION' && citySelector.dataset.view === 'multiplayer') {
    showSelector('', { mode: 'multiplayer', preferDallas: true });
    return;
  }
  if (entryState === 'CITY_SELECTION' && citySelector.dataset.view === 'time') {
    if (window.history.state?.airportChaosEntryView === 'MULTIPLAYER_MODES') {
      const dallas = cities.find(city => city.id === 'dallas' && city.status === 'available');
      if (dallas) showSelector('', { mode: 'multiplayer', preferDallas: true });
    } else if (window.history.state?.airportChaosEntryView === 'MISSION_JOURNEY') showMissionJourney(false);
    else showSelector();
    return;
  }
  if (entryState === 'CITY_SELECTION' && citySelector.dataset.view === 'cities' && window.history.state?.airportChaosEntryView !== 'CITY_SELECTION') {
    void showHome();
    return;
  }
  if (entryState === 'MISSION_JOURNEY' && missionJourney.isPanelOpen && window.history.state?.airportChaosEntryView === 'MISSION_JOURNEY' && !window.history.state?.missionDetailsOpen) {
    missionJourney.closePanel();
    return;
  }
  if (entryState !== 'STORE' && missionJourneyReturnPending && window.history.state?.airportChaosEntryView === 'MISSION_JOURNEY') {
    showMissionJourney(false);
    return;
  }
  if (entryState === 'MISSION_JOURNEY' && (window.history.state?.airportChaosEntryView === 'CITY_SELECTION' || !window.history.state?.airportChaosEntryView)) {
    showSelector();
    return;
  }
  if (entryState === 'PILOT_MENU' && hubPilotMenuReturnState === 'STORE' && window.history.state?.airportChaosStoreView === 'STORE') {
    hubPilotMenu.close(false);
    void openGameStore(false);
    return;
  }
  if (entryState === 'AIRCRAFT' && garageReturnState === 'STORE') {
    if (garage.isOpen()) garage.close();
    else void openGameStore(false);
  } else if (entryState === 'STORE' && !window.history.state?.airportChaosStoreView) {
    if (missionJourneyReturnPending && window.history.state?.airportChaosEntryView === 'MISSION_JOURNEY') showMissionJourney(false);
    else { gameStore.close(); void showHome(); }
  }
});

function requestStoreLogin(): void {
  promptPurchaseSignIn(undefined, () => {
    try { sessionStorage.setItem(PENDING_STORE_STORAGE_KEY, JSON.stringify(gameStore.getContext())); } catch { /* Native sign-in still returns within this page. */ }
    void openHubPilotMenu('PROFILE');
  });
}

function promptPurchaseSignIn(trigger?: HTMLElement, signIn: () => void = () => { void openHubPilotMenu('PROFILE'); }): void {
  hubInfoDialog.openPurchaseSignIn(trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : document.body), signIn);
}

function pendingStoreContext(): { category: StoreCategory; itemId?: string } | undefined {
  try {
    const raw = sessionStorage.getItem(PENDING_STORE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as { category?: StoreCategory | 'PAINTS'; itemId?: string };
    const category = parsed.category === 'PAINTS' ? 'AIRCRAFT' : parsed.category;
    if (category && ['FEATURED', 'AIRCRAFT', 'EFFECTS', 'CITIES'].includes(category)) return { category, itemId: parsed.itemId };
  } catch { /* Optional return context. */ }
}

function clearPendingStoreContext(): void { try { sessionStorage.removeItem(PENDING_STORE_STORAGE_KEY); } catch { /* Optional. */ } }

async function unlockStoreItem(item: StoreItem, currency: 'CREDITS' | 'SKY_TOKENS'): Promise<{ ok: boolean; message: string }> {
  if (internalTestFlight) return { ok: false, message: 'PURCHASES DISABLED IN TESTFLIGHT' };
  const pilot = homePilotGuard();
  if (currency === 'SKY_TOKENS' && hubAccount.state !== 'account') return { ok: false, message: 'SIGN IN TO UNLOCK WITH SKY TOKENS' };
  if (item.kind === 'aircraft' && (item.aircraftType === 'cargo' || item.aircraftType === 'privateJet'))
    return { ok: false, message: 'CHOOSE AN APPEARANCE FIRST' };
  try { await matchingPricingCatalog(); }
  catch { return { ok: false, message: 'STORE UPDATE REQUIRED — NO PURCHASE MADE' }; }
  if (!pilot.current()) return { ok: false, message: 'PILOT CHANGED' };
  const payload = item.kind === 'paint'
    ? { purchaseCosmetic: item.id, cosmeticCurrency: currency }
    : currency === 'CREDITS' ? { purchaseAircraft: item.aircraftType } : { purchaseAircraftWithSkyTokens: item.aircraftType };
  try {
    const response = await apiFetch(apiUrl('/api/profile'), { method: 'POST', headers: pilot.headers, body: JSON.stringify({ ...payload, storeSource: true }) });
    const result = await response.json() as RemoteGarageProfile & { error?: string };
    if (!pilot.current() || (response.ok && !pilot.accepts(result))) return { ok: false, message: 'PILOT CHANGED' };
    if (!response.ok) return { ok: false, message: result.error ?? 'UNLOCK FAILED' };
    const newlyUnlocked = !garageProfile.unlockedAircraft.includes(item.aircraftType) && result.unlockedAircraft.includes(item.aircraftType);
    applyAuthoritativeHomeProfile(result);
    garage.updateProfile(garageProfile);
    gameStore.update(garageProfile, hubAccount.state === 'account');
    if (newlyUnlocked) audioManager.playCue('27A', { scope: 'ui' }, 'purchase');
    else audioManager.playPurchaseSuccess();
    hapticsManager.emit('rewardSuccess', `store:${item.id}`);
    const unlockedName = item.aircraftType === 'fighter' ? 'FIREHAWK + STEALTH GRAY'
      : item.kind === 'paint' && item.aircraftType !== 'trainer'
        ? `${aircraftDefinitions[item.aircraftType].callsign} + ${item.name}` : item.name;
    return { ok: true, message: `${unlockedName} UNLOCKED` };
  } catch { return { ok: false, message: 'SERVER UNAVAILABLE — NO CURRENCY SPENT' }; }
}

async function equipStoreItem(item: StoreItem): Promise<{ ok: boolean; message: string }> {
  const pilot = homePilotGuard();
  const update = async (payload: Record<string, string>): Promise<RemoteGarageProfile> => {
    if (!pilot.current()) throw new Error('PILOT CHANGED');
    const url = apiUrl('/api/profile');
    const response = await apiFetch(url, { method: 'POST', headers: pilot.headers, body: JSON.stringify(payload) });
    const profile = await response.json() as RemoteGarageProfile & { error?: string };
    if (!pilot.current() || (response.ok && !pilot.accepts(profile))) throw new Error('PILOT CHANGED');
    if (!response.ok) throw new Error(profile.error ?? 'AIRCRAFT CHANGE UNAVAILABLE');
    applyAuthoritativeHomeProfile(profile);
    return profile;
  };
  try {
    const appearance = storeEquipAppearanceId(item);
    if (appearance && garageProfile.cosmetics?.equipped?.[`livery:${item.aircraftType}`] !== appearance)
      await update({ equipCosmetic: appearance });
    if (garageProfile.selectedAircraft !== item.aircraftType)
      await update({ equipAircraft: item.aircraftType });
    if (!pilot.current()) throw new Error('PILOT CHANGED');
    if (!isStoreItemEquipped(item, garageProfile)) throw new Error('AIRCRAFT CHANGE NOT CONFIRMED');
    audioManager.playCue('27D', { scope: 'ui' }, 'select');
    garage.updateProfile(garageProfile);
    gameStore.update(garageProfile, hubAccount.state === 'account');
    hapticsManager.emit('confirmation');
    recordProductIntent('aircraft_selected', { aircraftType: item.aircraftType });
    return { ok: true, message: `${aircraftDisplayName(item.aircraftType)} EQUIPPED` };
  } catch (error) {
    gameStore.update(garageProfile, hubAccount.state === 'account');
    return { ok: false, message: error instanceof Error ? error.message.toUpperCase() : 'AIRCRAFT CHANGE UNAVAILABLE' };
  }
}

async function startStoreFirehawkTrial(): Promise<{ ok: boolean; message: string }> {
  try {
    const pilot = homePilotGuard();
    const response = await requestGameplay({ url: apiUrl('/api/profile'), trial: true,
      init: { method: 'POST', headers: pilot.headers, body: JSON.stringify({ startFighterTrial: true }) } });
    if (!response) return { ok: false, message: '' };
    const result = await response.json() as RemoteGarageProfile & { error?: string };
    if (!response.ok) return { ok: false, message: result.error ?? 'TEST FLIGHT UNAVAILABLE' };
    if (!pilot.accepts(result)) return { ok: false, message: 'PILOT CHANGED' };
    applyAuthoritativeHomeProfile(result); garage.updateProfile(garageProfile); gameStore.update(garageProfile, hubAccount.state === 'account');
    return { ok: true, message: 'FIREHAWK READY · START A MISSION, SOLO FREE FLY OR AIR ASSAULT' };
  } catch { return { ok: false, message: 'SERVER UNAVAILABLE — TEST FLIGHT NOT STARTED' }; }
}

async function changeGarageCosmetic(action: 'purchaseCosmetic' | 'equipCosmetic', id: string, currency: 'CREDITS' | 'SKY_TOKENS' = 'CREDITS'): Promise<void> {
  const pilot = homePilotGuard();
  if (internalTestFlight && action === 'purchaseCosmetic') return;
  if (action === 'purchaseCosmetic' && currency === 'SKY_TOKENS' && hubAccount.state !== 'account') { promptPurchaseSignIn(); return; }
  try {
    if (action === 'purchaseCosmetic' && !await pricingBackendReady()) return;
    if (!pilot.current()) return;
    const url = apiUrl('/api/profile');
    const response = await apiFetch(url, { method: 'POST', headers: pilot.headers, body: JSON.stringify({ [action]: id, ...(action === 'purchaseCosmetic' ? { cosmeticCurrency: currency } : {}) }) });
    const result = await response.json();
    if (!pilot.current() || (response.ok && !pilot.accepts(result))) return;
    if (!response.ok) throw new Error(result.error ?? 'COSMETIC UPDATE FAILED');
    applyAuthoritativeHomeProfile(result as RemoteGarageProfile); garage.updateProfile(garageProfile);
    garage.showActionResult(action === 'equipCosmetic' ? 'COSMETIC EQUIPPED'
      : isStandaloneBluejayPaint(id) ? 'PAINT UNLOCKED' : 'PAINT UNLOCKED AND EQUIPPED');
    if (action === 'purchaseCosmetic') { audioManager.playPurchaseSuccess(); hapticsManager.emit('rewardSuccess', `cosmetic:${id}`); }
    else hapticsManager.emit('confirmation');
  } catch (error) { garage.showActionResult(error instanceof Error ? error.message : 'SERVER UNAVAILABLE'); }
}

if (!freeIosBuild) void verifyCheckoutReturn().then(async result => {
  if (result.state === 'none') return;
  entryState = 'AIRCRAFT';
  garageReturnState = 'HANGAR';
  garageOverlay.classList.add('hub-aircraft');
  if (hubPilotMenu.isOpen()) hubPilotMenu.close(false);
  homeHangar.hide();
  garage.hideShowcase();
  citySelector.hidden = true;
  showAppHeader('GARAGE');
  garage.open(garageProfile, true);
  if (result.state === 'cancelled') garage.showActionResult('CHECKOUT CANCELLED');
  else if (result.state === 'completed') {
    const profile = await loadGarageProfile(); garage.updateProfile(profile);
    garage.showActionResult(`FIREHAWK UNLOCKED · PURCHASE CONFIRMED · REF ${result.reference ?? 'AVAILABLE'}${result.recoveryCode ? ` · SAVE RECOVERY CODE: ${result.recoveryCode}` : ''}`);
    audioManager.playCue('27A', { scope: 'ui', eventKey: 'checkout:' + (result.reference ?? 'firehawk') }, 'purchase');
    hapticsManager.emit('rewardSuccess', `checkout:${result.reference ?? 'firehawk'}`);
  } else garage.showActionResult('PURCHASE NOT CONFIRMED · CONTACT SUPPORT IF CHARGED');
  const clean = new URL(window.location.href); clean.searchParams.delete('checkout'); clean.searchParams.delete('session_id');
  window.history.replaceState(null, '', `${clean.pathname}${clean.search}${clean.hash}`);
}).catch(() => garage.showActionResult('PURCHASE VERIFICATION UNAVAILABLE'));

async function openStartGarage(returnState: 'HANGAR' | 'CITY_SELECTION' | 'MISSION_JOURNEY' | 'STORE'): Promise<void> {
  if (entryState === 'AIRCRAFT') return;
  if (returnState === 'MISSION_JOURNEY') {
    if (entryState === 'MISSION_JOURNEY') window.history.pushState({ airportChaosEntryView: 'AIRCRAFT' }, '', window.location.href);
    else if (window.history.state?.airportChaosEntryView === 'PILOT_MENU') window.history.replaceState({ airportChaosEntryView: 'AIRCRAFT' }, '', window.location.href);
  } else if (returnState === 'STORE' && window.history.state?.airportChaosStoreView === 'STORE') {
    window.history.pushState({ airportChaosStoreView: 'GARAGE' }, '', window.location.href);
  } else if (returnState === 'STORE' && window.history.state?.airportChaosEntryView === 'PILOT_MENU') {
    window.history.replaceState({ airportChaosStoreView: 'GARAGE' }, '', window.location.href);
  }
  recordProductIntent('garage_opened');
  recordProductIntent('aircraft_viewed', { aircraftType: garageProfile.selectedAircraft });
  entryState = 'AIRCRAFT';
  garageReturnState = returnState;
  garageOverlay.classList.add('hub-aircraft');
  garageOverlay.classList.toggle('return-to-store', returnState === 'STORE');
  if (hubPilotMenu.isOpen()) hubPilotMenu.close(false);
  homeHangar.hide();
  gameStore.hide();
  garage.hideShowcase();
  citySelector.hidden = true;
  missionJourney.hide();
  showAppHeader('GARAGE');
  const request = ++garageOpenRequest;
  garage.open(garageProfile, true);
  playMenuEntrance(garageOverlay);
  try {
    const profile = await loadGarageProfile();
    if (entryState !== 'AIRCRAFT' || request !== garageOpenRequest) return;
    garage.open(profile);
  } catch {
    if (entryState !== 'AIRCRAFT' || request !== garageOpenRequest) return;
    if (authoritativeHomeProfile) {
      garage.open(garageProfile);
      garage.showActionResult('SHOWING LAST SYNCED AIRCRAFT');
    } else {
      garage.showProfileUnavailable();
    }
  }
}

let hubViewRecorded = false;
function showHome(): Promise<void> {
  notificationSection = undefined;
  notificationBoards = [];
  if (!hubViewRecorded || entryState !== 'HANGAR') { recordProductIntent('hub_viewed'); hubViewRecorded = true; }
  if (window.history.state?.airportChaosStoreView || window.history.state?.airportChaosEntryView) window.history.replaceState(null, '', window.location.href);
  audioManager.setMenuMusicDesired(true);
  entryState = 'HANGAR';
  abandonPendingJourneyLaunch();
  missionJourneyReturnPending = false;
  garageReturnState = 'HANGAR';
  garageOpenRequest += 1;
  if (hubPilotMenu.isOpen()) hubPilotMenu.close(false);
  if (garage.isOpen()) garage.close();
  gameStore.close();
  citySelector.hidden = true;
  missionJourney.hide();
  homeHangar.show(homeHangarData());
  void refreshHubSponsor();
  showAppHeader(undefined);
  showPendingRankHelmetUnlock(authoritativeHomeProfile?.pilotId, authoritativeHomeProfile?.pilotProgress?.level);
  playMenuEntrance(homeHangarElement);
  if (nativePush && document.querySelector('.rank-helmet-unlock')) window.setTimeout(()=>nativePush?.menu(),4300);
  else nativePush?.menu();
  appHeader.aircraftPreviewHost.title = homeHangarData().aircraftName;
  return garage.showcase(appHeader.aircraftPreviewHost, garageProfile);
}

function closeCityHelp(restoreFocus = false): void {
  cityHelpDialog.hidden = true;
  if (restoreFocus) cityHelp.focus();
}

function selectJourneyMode(mode: CityJourneyMode): void {
  cityJourneyMode = mode;
  abandonPendingJourneyLaunch();
  try { sessionStorage.setItem(CITY_JOURNEY_MODE_KEY, cityJourneyMode); } catch { /* in-memory mode remains available */ }
}

let checkingSkyDuelCredits = false;
async function requestSkyDuel(): Promise<void> {
  if (checkingSkyDuelCredits) return;
  const origin = entryState;
  const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : document.body;
  checkingSkyDuelCredits = true;
  const profile = await loadGarageProfile().catch(() => undefined);
  checkingSkyDuelCredits = false;
  if (entryState !== origin || selectedHomeMultiplayerMode !== 'sky' ||
      (origin === 'HANGAR' && !homeHangar.isSkyDuelSelected())) return;

  if (!homeHangar.isSkyDuelEnabled()) {
    if (origin !== 'HANGAR') await showHome();
    return;
  }
  const { entryCredits } = competitiveModes.skyDuel;
  if (!profile || profile.credits < entryCredits) {
    hubInfoDialog.openSkyDuelCredits(trigger, entryCredits, profile?.credits);
    return;
  }
  selectJourneyMode('multiplayer');
  chooseCity(getCity('dallas')!);
}

function showSelector(message = '', options: { preferDallas?: boolean; mode?: CityJourneyMode } = {}): void {
  const mode = options.mode ?? cityJourneyMode;
  if (mode === 'multiplayer' && selectedHomeMultiplayerMode === 'sky') {
    void requestSkyDuel();
    return;
  }
  selectJourneyMode(mode);
  cityJourneyLaunching = false;
  cityJourneyTransitionUntil = 0;
  closeCityHelp();
  if (entryState === 'HANGAR' && window.history.state?.airportChaosEntryView !== 'CITY_SELECTION') {
    window.history.pushState({ airportChaosEntryView: 'CITY_SELECTION' }, '', window.location.href);
  }
  if (window.history.state?.airportChaosEntryView === 'MISSION_JOURNEY') window.history.replaceState(null, '', window.location.href);
  audioManager.setMenuMusicDesired(true);
  entryState = 'CITY_SELECTION';
  missionJourneyReturnPending = false;
  if (hubPilotMenu.isOpen()) hubPilotMenu.close(false);
  homeHangar.hide();
  gameStore.hide();
  garage.hideShowcase();
  missionJourney.hide();
  citySelector.dataset.view = 'cities';
  garage.close();
  citySelector.hidden = false;
  cityOptions.hidden = false;
  timeOptions.hidden = true;
  timeOptions.classList.remove('menu-card-carousel', 'multiplayer-mode-cards', 'time-selection-cards');
  timeOptions.removeAttribute('role');
  timeOptions.onwheel = null;
  multiplayerFreeFly.hidden = true;
  cityBack.textContent = 'BACK TO PILOT HUB';
  citySelectTitle.textContent = citySelectionPageTitle();
  showAppHeader(undefined);
  citySelectDescription.textContent = 'Choose your city.';
  cityOptions.setAttribute('aria-label', cityJourneyMode === 'missions' ? 'Mission cities' : cityJourneyMode === 'multiplayer' ? 'Multiplayer cities' : 'Free Fly cities');
  cityHelp.setAttribute('aria-label', `${cityJourneyMode === 'missions' ? 'Missions' : cityJourneyMode === 'multiplayer' ? 'Multiplayer' : 'Free Fly'} help`);
  cityHelpCopy.textContent = cityJourneyMode === 'missions'
    ? `Use the arrows, swipe, or tap a nearby city. View ${cityDisplayNames.dallas}’s journey at any time. Complete ${cityDisplayNames.milwaukee} training to unlock its missions.`
    : cityJourneyMode === 'solo-free-fly' ? `Explore ${cityDisplayNames.dallas} on your own. Start at ${place.dfw}. No missions or combat.`
    : cityJourneyMode === 'multiplayer' ? selectedHomeMultiplayerMode==='assault'?`Choose ${cityDisplayNames.dallas} for Air Assault. Destroy 30 enemies or survive eight minutes. Free entry.`:`Choose ${cityDisplayNames.dallas} for Sky Duel. Other battle modes are coming soon.`
      : `Use the arrows, swipe, or tap a nearby city. Choose Continue, pick a time, and fly freely. ${cityDisplayNames.milwaukee} is a training city. ${cityDisplayNames.dallas} supports multiplayer. Locked cities cannot launch.`;
  cityJourneyIndex = pendingDallasUnlock && cityJourneyMode === 'missions'
    ? Math.max(0, cityJourneyEntries.findIndex(entry => entry.id === 'milwaukee'))
    : preferredCityJourneyIndex(options.preferDallas === true);
  renderCityJourney();
  citySelectionError.textContent = message;
  citySelectionError.hidden = !message;
  playMenuEntrance(citySelector);
  if (menuEntrancesEnabled) celebrateDallasUnlock();
}

function showMissionJourney(pushHistory = true, refreshProgress = true, city?: CityDefinition): void {
  if (city) missionJourneyCity = city;
  cityJourneyMode = 'missions';
  try { sessionStorage.setItem(CITY_JOURNEY_MODE_KEY, cityJourneyMode); } catch { /* current mode remains available */ }
  abandonPendingJourneyLaunch();
  if (pushHistory && window.history.state?.airportChaosEntryView !== 'MISSION_JOURNEY') {
    window.history.pushState({ airportChaosEntryView: 'MISSION_JOURNEY' }, '', window.location.href);
  }
  audioManager.setMenuMusicDesired(true);
  entryState = 'MISSION_JOURNEY';
  missionJourneyReturnPending = true;
  if (hubPilotMenu.isOpen()) hubPilotMenu.close(false);
  if (garage.isOpen()) garage.close();
  gameStore.close();
  homeHangar.hide();
  garage.hideShowcase();
  citySelector.hidden = true;
  missionJourney.setCityLocked(!dallasUnlocked());
  missionJourney.setSignInRequired(false);
  missionJourney.show(window.history.state?.missionDetailsOpen === true);
  if (refreshProgress) void refreshJourneyProgress();
  showAppHeader(undefined);
  playMenuEntrance(missionJourneyElement);
}

function leaveMissionJourney(): void {
  if (missionJourney.isPanelOpen && window.history.state?.missionDetailsOpen) {
    window.history.go(-2);
    return;
  }
  if (window.history.state?.airportChaosEntryView === 'MISSION_JOURNEY') window.history.back();
  else showSelector('', { mode: 'missions' });
}

function openMissionDetails(): void {
  if (entryState === 'MISSION_JOURNEY') window.history.pushState({ airportChaosEntryView: 'MISSION_JOURNEY', missionDetailsOpen: true }, '', window.location.href);
}

function closeMissionDetails(): void {
  if (window.history.state?.missionDetailsOpen) window.history.back();
  else missionJourney.closePanel();
}

registerUiBackLayer({
  id: 'mission-journey-details',
  priority: uiBackPriority.menu,
  isActive: () => missionJourney.isOpen && missionJourney.isPanelOpen,
  close: closeMissionDetails,
});

registerUiBackLayer({
  id: 'mission-journey',
  priority: uiBackPriority.surface,
  isActive: () => missionJourney.isOpen,
  close: leaveMissionJourney,
});

function returnFromCitySelection(): void {
  if (!cityHelpDialog.hidden) { closeCityHelp(true); return; }
  if (citySelector.dataset.view === 'multiplayer') {
    if (window.history.state?.airportChaosEntryView === 'MULTIPLAYER_MODES') window.history.back();
    else showSelector('', { mode: 'multiplayer', preferDallas: true });
    return;
  }
  if (citySelector.dataset.view === 'time') {
    returnFromTimeSelection();
    return;
  }
  if (gameRoot.hidden) {
    if (window.history.state?.airportChaosEntryView === 'CITY_SELECTION') window.history.back();
    else void showHome();
    return;
  }
  // A running city owns long-lived render/network resources. Reloading the
  // entry route tears those down cleanly before returning to the Pilot Hub.
  const url = new URL(window.location.href);
  url.searchParams.delete(CITY_QUERY_PARAM);
  url.searchParams.delete('time');
  window.location.replace(url.href);
}

cityHelp.addEventListener('click', () => {
  cityHelpDialog.hidden = false;
  cityHelpDialog.querySelector<HTMLButtonElement>('[data-city-help-close]')!.focus();
});
cityHelpDialog.querySelector<HTMLButtonElement>('[data-city-help-close]')!.addEventListener('click', () => closeCityHelp(true));
registerUiBackLayer({
  id: 'city-journey-help',
  priority: uiBackPriority.blockingModal,
  isActive: () => !cityHelpDialog.hidden,
  close: () => closeCityHelp(true),
});

registerUiBackLayer({
  id: 'city-selection',
  priority: uiBackPriority.surface,
  isActive: () => !citySelector.hidden,
  close: returnFromCitySelection,
});

async function startTrainingFromHub(replayConfirmed = false): Promise<void> {
  if (authoritativeHomeProfile?.tutorial?.completedAt && !replayConfirmed) {
    cityJourneyLaunching = false;
    hubInfoDialog.openTrainingReplay(document.activeElement instanceof HTMLElement ? document.activeElement : document.body,
      () => { void startTrainingFromHub(true); });
    return;
  }
  if (entryState === 'TUTORIAL' || entryState === 'FLIGHT') return;
  const city = cities.find((candidate) => candidate.id === 'milwaukee' && candidate.status === 'available');
  if (!city || !cityCapabilities(city.id)?.tutorialEnabled) return;
  recordProductIntent('city_selected', { cityId: city.id });
  cityJourneyLaunching = true;
  const url = apiUrl('/api/profile');
  try {
    const pilot = homePilotGuard();
    const response = await requestGameplay({ url, init: {
      method: 'POST', headers: pilot.headers,
      body: JSON.stringify({ tutorialState: { version: 'tutorial_v1', status: 'started', freshRun: true } }),
    } });
    if (!response) { cityJourneyLaunching = false; return; }
    if (!response.ok) throw new Error('Training session unavailable');
    const profile = await response.json() as RemoteGarageProfile;
    if (!pilot.accepts(profile)) {
      cancelAdmission();
      cityJourneyLaunching = false;
      return;
    }
    entryState = 'TUTORIAL';
    if (hubPilotMenu.isOpen()) hubPilotMenu.close(false);
    if (garage.isOpen()) garage.close();
    showAppHeader(undefined);
    applyAuthoritativeHomeProfile(profile);
    // An intentional Tutorial launch is always a clean run. The server owns
    // lesson state for the active session; old local tutorial caches are not resumed.
    try {
      localStorage.removeItem(`airport-chaos-training-progress-v3:${garageIdentity.pilotId}`);
      localStorage.removeItem(`airport-chaos-training-progress-v5:${garageIdentity.pilotId}`);
    } catch { /* Optional legacy cache cleanup. */ }
    await enterCity(city, 'day', true);
  } catch (error) {
    cancelAdmission();
    console.error('[tutorial-entry] Unable to create training session.', import.meta.env.DEV ? error : undefined);
    showSelector(`Unable to start ${cityDisplayNames.milwaukee} training. Please try again.`, { mode: 'missions' });
  }
}

async function enterCity(city: CityDefinition, requestedTimePreset: CityTimeOfDay = 'day', trainingSession = false, modeOverride?: LaunchMode, resumeExistingFlight=false): Promise<void> {
  if (pendingAircraftSelection && !await pendingAircraftSelection) throw new Error('Aircraft change was not confirmed');
  if (city.status !== 'available' || !city.loadWorld) return;
  const resolvedLaunchMode = modeOverride ?? (cityJourneyMode === 'multiplayer' ? 'free-fly' : cityJourneyMode);
  if ((resolvedLaunchMode === 'free-fly' || resolvedLaunchMode === 'sky-duel') && !multiplayerAllowed()) {
    cancelAdmission();
    showSelector('Multiplayer is unavailable.');
    return;
  }
  const timePreset = resolveCityTimePreset(city, modeOverride === 'air-assault' ? 'day' : modeOverride === 'sky-duel' ? 'evening' : requestedTimePreset);
  if (cityJourneyMode === 'missions' && city.id === 'dallas' && !dallasUnlocked()) { showSelector(`Complete ${cityDisplayNames.milwaukee} training to unlock ${cityDisplayNames.dallas}.`); return; }
  if (gameRoot.hidden && !trainingSession && !(resolvedLaunchMode === 'missions' && journeyAttemptId)) {
    const response = await requestGameplay();
    if (!response) {
      cityJourneyLaunching = false;
      if (resumeExistingFlight) {
        const url = new URL(location.href);
        for (const name of [CITY_QUERY_PARAM, 'time', LAUNCH_MODE_PARAM, 'newFreeFly']) url.searchParams.delete(name);
        history.replaceState(null, '', url);
        showSelector('', { mode: cityJourneyMode, preferDallas: city.id === 'dallas' });
      }
      return;
    }
    if (!response.ok) throw new Error('Flight admission failed');
  }
  const launchProgress = authoritativeHomeProfile?.pilotProgress;
  setFlightLaunchAircraft(authoritativeHomeProfile ? {
    pilotId: garageIdentity.pilotId,
    type: garageProfile.selectedAircraft,
    equippedCosmetics: { ...garageProfile.cosmetics?.equipped },
    pilotPreview: modeOverride === 'sky-duel' && authoritativeHomeProfile.pilotName &&
      launchProgress && Number.isSafeInteger(launchProgress.level) && launchProgress.level > 0
      ? { name: authoritativeHomeProfile.pilotName, level: launchProgress.level,
          credits: authoritativeHomeProfile.credits, skyTokens: authoritativeHomeProfile.skyTokens ?? 0 }
      : undefined,
  } : null);
  missionJourneyReturnPending = false;

  const flightMusicEnabled = !trainingSession && isFreeFlyLaunchMode(resolvedLaunchMode);
  flightMusicToggle.hidden = !flightMusicEnabled;
  audioManager.setFlightMusicEnabled(flightMusicEnabled);

  if (!gameRoot.hidden) {
    missionJourney.hide();
    appHeader.hide();
    if (activeCityFromUrl()?.id !== city.id) {
      window.dispatchEvent(new CustomEvent('airport-chaos-city-exit', { detail: { cityId: city.id, timePreset } }));
      return;
    }
    const currentUrl = new URL(window.location.href);
    currentUrl.searchParams.set('time', timePreset);
    window.history.replaceState(null, '', `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`);
    citySelector.hidden = true;
    entryState = 'FLIGHT';
    window.dispatchEvent(new CustomEvent('airport-chaos-time-change', { detail: timePreset }));
    return;
  }

  entryState = 'FLIGHT';
  garage.close();
  garage.hideShowcase();
  homeHangar.hide();
  citySelectionError.hidden = true;
  const url = new URL(window.location.href);
  url.searchParams.set(CITY_QUERY_PARAM, cityPublicSlugs[city.id]);
  url.searchParams.set('time', timePreset);
  url.searchParams.set(LAUNCH_MODE_PARAM,resolvedLaunchMode);
  if(isFreeFlyLaunchMode(resolvedLaunchMode)){if(!resumeExistingFlight)url.searchParams.set('newFreeFly','1');}
  else url.searchParams.delete('newFreeFly');
  if (trainingSession) url.searchParams.set('training', '1');
  else url.searchParams.delete('training');
  if (cityJourneyMode === 'missions' && city.id === 'dallas' && journeyAttemptId) url.searchParams.set('journeyAttempt', journeyAttemptId);
  else url.searchParams.delete('journeyAttempt');
  window.history.replaceState(journeyAttemptId ? { flightMission: missionJourney.selectedMissionId } : null, '', `${url.pathname}${url.search}${url.hash}`);

  // Fetch the hidden instruments alongside the selected world, before the first flight frame.
  for (const icon of gameRoot.querySelectorAll<HTMLImageElement>('img.flight-hud-gauge-art')) icon.loading = 'eager';
  try {
    await city.loadWorld();
    await import('./main');
  } catch (error) {
    cancelAdmission();
    throw error;
  }
  // Flight has taken over #garage-overlay with its own controls. Retire the
  // displaced menu view only after the game imports have succeeded.
  garage.dispose();
  gameStore.releasePreviewsForFlight();
  notifySharedMenuPreferences();
  gameRoot.hidden = false;
  missionJourney.hide();
  appHeader.hide();
  citySelector.hidden = true;
}

function chooseCity(city: CityDefinition): void {
  if (city.status !== 'available') return;
  recordProductIntent('city_selected', { cityId: city.id });
  if(cityJourneyMode === 'solo-free-fly'){
    if(city.id!=='dallas' && city.id!=='milwaukee')return;
    abandonPendingJourneyLaunch();
    void enterCity(city, city.timePresets[0], false, city.id === 'milwaukee' ? 'free-fly' : 'solo-free-fly').catch(()=>showSelector('Unable to load Free Fly.',{mode:'solo-free-fly',preferDallas:true}));
    return;
  }
  if (cityJourneyMode === 'multiplayer') {
    if (selectedHomeMultiplayerMode !== 'sky' && selectedHomeMultiplayerMode !== 'assault' || city.id !== 'dallas') return;
    cityJourneyLaunching = true;
    void enterCity(city, selectedHomeMultiplayerMode === 'assault' ? 'day' : 'evening', false, selectedHomeMultiplayerMode === 'assault' ? 'air-assault' : 'sky-duel').catch((error: unknown) => {
      console.error('[battle] Unable to initialize gameplay.', import.meta.env.DEV ? error : undefined);
      if (selectedHomeMultiplayerMode === 'sky') {
        hubAccountNotice = { ok: false, message: 'Unable to load Sky Duel. Please try again.' };
        void showHome();
        return;
      }
      showSelector(selectedHomeMultiplayerMode === 'assault' ? 'Unable to load Air Assault.' : 'Unable to load Sky Duel.', { mode: 'multiplayer', preferDallas: true });
    });
    return;
  }
  if (cityJourneyMode === 'free-fly') {
    abandonPendingJourneyLaunch();
    showTimeSelection(city);
    return;
  }
  if (city.id === 'dallas') {
    if (cityJourneyMode === 'missions' && !dallasUnlocked()) {
      cityJourneyLaunching = false;
      hubInfoDialog.openDallasLocked(document.activeElement instanceof HTMLElement ? document.activeElement : document.body,
        () => showMissionJourney(true, true, city),
        () => {
          cityJourneyTransitionUntil = 0;
          setCityJourneyIndex(cityJourneyEntries.findIndex(entry => entry.id === 'milwaukee'));
          cityJourneyViews[cityJourneyIndex]?.card.focus();
        });
      return;
    }
    showMissionJourney(true, true, city);
    return;
  }
  if (cityJourneyMode === 'missions' && city.timePresets.length === 1) {
    const preset = city.timePresets[0]!;
    try { localStorage.setItem(`airport-chaos-time-${city.id}`, preset); } catch { /* launch with the configured time */ }
    void enterCity(city, preset).catch((error: unknown) => {
      console.error('[city-entry] Unable to initialize gameplay.', import.meta.env.DEV ? error : undefined);
      showSelector('Unable to load this city.');
    });
    return;
  }
  showTimeSelection(city, 'CITY_SELECTION');
}

multiplayerFreeFly.addEventListener('click', () => {
  const dallas = cities.find(city => city.id === 'dallas' && city.status === 'available');
  if (dallas) showTimeSelection(dallas, 'MULTIPLAYER_MODES');
});

function showTimeSelection(city: CityDefinition, returnTo: 'CITY_SELECTION' | 'MISSION_JOURNEY' | 'MULTIPLAYER_MODES' = 'CITY_SELECTION'): void {
  closeCityHelp();
  timeSelectionReturnState = returnTo;
  if (window.history.state?.airportChaosEntryView !== 'TIME_SELECTION') {
    window.history.pushState({ airportChaosEntryView: 'TIME_SELECTION' }, '', window.location.href);
  }
  citySelector.dataset.view = 'time';
  cityOptions.hidden = true;
  multiplayerFreeFly.hidden = true;
  timeOptions.classList.remove('multiplayer-mode-cards');
  timeOptions.classList.add('menu-card-carousel', 'time-selection-cards');
  timeOptions.setAttribute('role', 'listbox');
  timeOptions.setAttribute('aria-label', 'Time of day');
  timeOptions.tabIndex = 0;
  timeOptions.replaceChildren();
  timeOptions.hidden = false;
  cityBack.textContent = returnTo === 'MISSION_JOURNEY' ? 'BACK TO MISSION JOURNEY' : returnTo === 'MULTIPLAYER_MODES' ? 'BACK TO MULTIPLAYER' : 'BACK TO CITIES';
  citySelectTitle.textContent = 'CHOOSE TIME';
  showAppHeader(undefined);
  citySelectDescription.textContent = `${city.displayName} · Choose a time to fly.`;
  let preferred = 'dusk';
  try { preferred = localStorage.getItem(`airport-chaos-time-${city.id}`) ?? 'dusk'; } catch { /* default dusk */ }
  const mode = cityJourneyMode === 'multiplayer' ? 'free-fly' : cityJourneyMode;
  preferred = resolveCityTimePreset(city, preferred);
  const track = document.createElement('div');
  track.className = 'menu-card-carousel-track';
  const cards: HTMLElement[] = [];
  let selectedIndex = Math.max(0, city.timePresets.findIndex(preset => preset === preferred));
  let launching = false;
  let ignoreCardClickUntil = 0;
  const launchPreset = (index: number): void => {
    if (index !== selectedIndex || launching || performance.now() < ignoreCardClickUntil) return;
    const preset = city.timePresets[index];
    if (!preset) return;
    launching = true;
    audioManager.playUiClick();
    hapticsManager.emit('selection');
    try { localStorage.setItem(`airport-chaos-time-${city.id}`, preset); } catch { /* no persistence available */ }
    void enterCity(city, preset, false, mode).then(() => {
      if (gameRoot.hidden) launching = false;
    }).catch((error: unknown) => {
      console.error('[city-entry] Unable to initialize gameplay.', import.meta.env.DEV ? error : undefined);
      launching = false;
      showSelector('Unable to load this city.');
    });
  };
  for (const [index, preset] of city.timePresets.entries()) {
    const option = document.createElement('article');
    option.className = 'game-card-frame menu-selection-card menu-card-carousel-card city-option city-time-option';
    option.classList.add(`city-${city.id}`);
    option.classList.add(`city-time-${preset}`);
    if (preset === preferred) option.classList.add('is-preferred');
    option.setAttribute('role', 'option');
    option.setAttribute('aria-label', preset === 'day' ? 'Day, daytime flying'
      : preset === 'dusk' ? 'Night, dusk flying'
      : 'Evening, golden-hour flying');
    option.addEventListener('click', () => {
      if (performance.now() < ignoreCardClickUntil) return;
      if (index !== selectedIndex) {
        selectTime(index);
        audioManager.playUiClick();
      }
      else launchPreset(index);
    });
    option.addEventListener('keydown', event => {
      if (event.target !== option || (event.key !== 'Enter' && event.key !== ' ')) return;
      event.preventDefault();
      launchPreset(index);
    });
    option.classList.add('is-full-artwork');
    const image = document.createElement('img');
    image.className = 'city-time-full-card-image';
    image.src = `/media/city-journey/${preset}-card.png`;
    image.alt = '';
    image.setAttribute('aria-hidden', 'true');
    option.append(image);
    track.append(option);
    cards.push(option);
  }
  const previous = document.createElement('button');
  previous.type = 'button';
  previous.className = 'city-journey-arrow city-journey-arrow-previous';
  previous.setAttribute('aria-label', 'Previous time');
  previous.textContent = '‹';
  const next = document.createElement('button');
  next.type = 'button';
  next.className = 'city-journey-arrow city-journey-arrow-next';
  next.setAttribute('aria-label', 'Next time');
  next.textContent = '›';
  function selectTime(index: number): void {
    selectedIndex = Math.max(0, Math.min(index, cards.length - 1));
    cards.forEach((card, cardIndex) => {
      const selected = cardIndex === selectedIndex;
      positionMenuCarouselCard(card, cardIndex - selectedIndex);
      card.setAttribute('aria-selected', selected ? 'true' : 'false');
      card.tabIndex = selected ? 0 : -1;
    });
    previous.hidden = previous.disabled = selectedIndex === 0;
    next.hidden = next.disabled = selectedIndex === cards.length - 1;
  }
  previous.addEventListener('click', () => selectTime(selectedIndex - 1));
  next.addEventListener('click', () => selectTime(selectedIndex + 1));
  track.append(previous, next);
  timeOptions.append(track);
  timeOptions.onkeydown = event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    selectTime(selectedIndex + (event.key === 'ArrowRight' ? 1 : -1));
  };
  let wheelAt = 0;
  timeOptions.onwheel = event => {
    if (Math.abs(event.deltaX) < 18 || Math.abs(event.deltaX) <= Math.abs(event.deltaY) || performance.now() - wheelAt < 360) return;
    event.preventDefault();
    wheelAt = performance.now();
    selectTime(selectedIndex + (event.deltaX > 0 ? 1 : -1));
  };
  installMenuCarouselSwipe(timeOptions, direction => {
    ignoreCardClickUntil = performance.now() + 350;
    if (!direction) return;
    const before = selectedIndex;
    selectTime(selectedIndex + direction);
    if (selectedIndex !== before) audioManager.playCue('26D', { scope: 'ui' }, 'swipe');
  });
  selectTime(selectedIndex);
  playMenuEntrance(citySelector);
}
function returnFromTimeSelection(): void {
  if (window.history.state?.airportChaosEntryView === 'TIME_SELECTION') window.history.back();
  else if (timeSelectionReturnState === 'MISSION_JOURNEY') showMissionJourney(false);
  else if (timeSelectionReturnState === 'MULTIPLAYER_MODES') {
    const dallas = cities.find(city => city.id === 'dallas' && city.status === 'available');
    if (dallas) showSelector('', { mode: 'multiplayer', preferDallas: true });
  }
  else showSelector();
}
cityBack.addEventListener('click', returnFromCitySelection);
window.addEventListener('airport-chaos-open-city-selector', () => showSelector());

async function start(): Promise<void> {
  startupLoading.update(0.12);
  let brandReady = false;
  let profileReady = false;
  const reportStartupProgress = (): void => {
    startupLoading.update(0.12 + (brandReady ? 0.16 : 0) + (profileReady ? 0.42 : 0));
  };
  const brandTask = loadAirportChaosLogo().finally(() => {
    brandReady = true;
    reportStartupProgress();
  });
  const profileTask = loadGarageProfile().catch(() => {
    // Cached local identity keeps the hub usable; all later mutations still
    // require the authoritative server endpoints.
  }).then(() => refreshHubPilotData()).finally(() => {
    profileReady = true;
    reportStartupProgress();
  });
  await Promise.all([brandTask, profileTask]);
  homeHangar.update(homeHangarData());
  const url = new URL(window.location.href);
  const linkedCity = getCity(url.searchParams.get(CITY_QUERY_PARAM));
  if (linkedCity && url.searchParams.get(CITY_QUERY_PARAM) !== cityPublicSlugs[linkedCity.id]) {
    url.searchParams.set(CITY_QUERY_PARAM, cityPublicSlugs[linkedCity.id]);
    history.replaceState(history.state, '', url);
  }
  const authResult = url.searchParams.get('auth');
  const invitePathCode = /^\/invite\/([^/]+)\/?$/.exec(url.pathname)?.[1];
  const incomingInviteCode = invitePathCode ?? url.searchParams.get('ref');
  let inviteLanding = false;
  if (authResult === 'success' && hubAccount.state === 'account') audioManager.playSignInResult(true);
  else if (authResult === 'failed' || authResult === 'collision') audioManager.playSignInResult(false);
  if (authResult === 'success' || hubAccount.state === 'account') setPendingReferralCode();
  else if (incomingInviteCode) {
    inviteLanding = true;
    if (referralCodePattern.test(incomingInviteCode)) {
      try {
        const lookup = await apiFetch(apiUrl(`/api/referrals/validate?code=${encodeURIComponent(incomingInviteCode)}`));
        const result = await lookup.json() as { valid?: boolean };
        if (lookup.ok && result.valid) {
          setPendingReferralCode(incomingInviteCode.toUpperCase());
          hubAccountNotice = { ok: true, message: 'Create a new pilot account to use this invite.' };
        } else {
          setPendingReferralCode();
          hubAccountNotice = { ok: false, message: 'This invite is no longer valid.' };
        }
      } catch { hubAccountNotice = { ok: false, message: 'Unable to load invite. Please try again.' }; }
    } else {
      setPendingReferralCode();
      hubAccountNotice = { ok: false, message: 'This invite is no longer valid.' };
    }
  }
  const flightBack = url.searchParams.get('entry') === 'flight-back' ? new URLSearchParams(url.search) : undefined;
  const directCityEntry = url.searchParams.get('entry') === 'city';
  const directMultiplayerEntry = url.searchParams.get('entry') === 'multiplayer';
  const dallasUnlockReceipt = Number(url.searchParams.get('dallasUnlock'));
  pendingDallasUnlock = dallasUnlockReceipt > 0 && authoritativeHomeProfile?.tutorial?.dallasUnlocked === true &&
    authoritativeHomeProfile.tutorial.completedAt === dallasUnlockReceipt;
  if (pendingDallasUnlock) cityJourneyMode = 'missions';
  const directJourneyEntry = url.searchParams.get('entry') === 'journey';
  const journeyReceipt = url.searchParams.get('journeyReceipt');
  let pendingJourneyCelebration: { mission: number; credits: number; aircraft?: string[]; pilotId: string } | undefined;
  if (flightBack) for (const key of ['mode', 'fromCity', 'mission']) url.searchParams.delete(key);
  if (flightBack || authResult || directCityEntry || directMultiplayerEntry || directJourneyEntry || url.searchParams.has('dallasUnlock')) {
    url.searchParams.delete('auth');
    url.searchParams.delete('provider');
    url.searchParams.delete('linked');
    url.searchParams.delete('entry');
    url.searchParams.delete('journeyReceipt');
    url.searchParams.delete('dallasUnlock');
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  }
  if (authResult === 'success' && resumePendingHubFly()) {
    // The original FLY action continues without requiring another click.
  } else if ((authResult === 'failed' || authResult === 'collision') && hasPendingHubFly()) {
    hubAccountNotice = { ok: false, message: authResult === 'collision' ? 'THIS SIGN-IN BELONGS TO ANOTHER ACCOUNT' : 'SIGN-IN FAILED. TRY AGAIN.' };
    await showHome();
    await openHubPilotMenu('PROFILE', false);
  } else if (hasPendingHubFly()) {
    if (!resumePendingHubFly()) {
      hubAccountNotice = { ok: true, message: 'CHOOSE HOW TO PLAY' };
      await showHome();
      await openHubPilotMenu('PROFILE', false);
    }
  } else if (flightBack) {
    // A late rejection can arrive after the world has loaded. Restore only
    // the selection, never create or abandon an attempt from this route.
    const mode = flightBack.get('mode');
    const city = getCity(flightBack.get('fromCity'));
    await showHome();
    if (mode === 'sky-duel') homeHangar.selectSkyDuel();
    else if (mode === 'missions') {
      showMissionJourney(false, false);
      missionJourney.restoreSelection(flightBack.get('mission'));
      await refreshJourneyProgress();
    } else if (city) {
      if (mode === 'air-assault') selectedHomeMultiplayerMode = 'assault';
      showSelector('', { mode: mode === 'air-assault' ? 'multiplayer' :
        mode === 'free-fly' || mode === 'solo-free-fly' ? mode : 'missions' });
      setCityJourneyIndex(cityJourneyEntries.findIndex(entry => entry.cityId === city.id));
      if (mode === 'free-fly') showTimeSelection(city);
    }
  } else if (directJourneyEntry) {
    await showHome();
    showMissionJourney(false, false);
    const progress = await refreshJourneyProgress();
    const completionReceipt = journeyReceipt ? takeJourneyCompletionReceipt(journeyReceipt, garageIdentity.pilotId) : undefined;
    if (journeyReceipt && progress) {
      const completed = missionJourneyStages.find(slot => slot.implementation === 'playable' &&
        missionProgress(progress, slot.id)?.completed && missionProgress(progress, slot.id)?.firstAttemptId === journeyReceipt)
        ?? (completionReceipt?.missionId === journeyCategorySlots.at(-1)?.id
          ? missionJourneyStages.find(slot => slot.id === completionReceipt?.missionId && missionProgress(progress, slot.id)?.completed)
          : undefined);
      if (completed) {
        const first = missionProgress(progress, completed.id)?.firstAttemptId === journeyReceipt;
        pendingJourneyCelebration = { mission: completed.number, pilotId: garageIdentity.pilotId,
          credits: first ? completionReceipt?.credits ?? 0 : 0, aircraft: first ? completionReceipt?.aircraft : undefined };
      }
    }
  } else if (directMultiplayerEntry) {
    // Returning from Sky Duel must stop at the mode cards. Opening its city
    // selector auto-enters Dallas and would immediately restart matchmaking.
    await showHome();
  } else if ((url.searchParams.get('launchMode')==='solo-free-fly'||url.searchParams.get('launchMode')==='free-fly')&&getCity(url.searchParams.get('city'))){
    const mode=url.searchParams.get('launchMode') as 'solo-free-fly'|'free-fly';
    const city = getCity(url.searchParams.get('city'))!;
    cityJourneyMode = mode;
    await enterCity(city, resolveCityTimePreset(city, url.searchParams.get('time')), false, mode, true);
  } else if (directCityEntry) {
    await showHome();
    if (pendingDallasUnlock) showSelector('', { mode: 'missions' });
    else await requestHubFly();
  } else {
    await showHome();
    const nightowlPaint = import.meta.env.DEV && localQaPaintParameter('nightowlPaint');
    const previewCard = (nightowlPaint && storeAircraftTab.find(item =>
      item.aircraftType === 'privateJet' && storeEquipAppearanceId(item) === `nightowl-${nightowlPaint}`)) || selectedFirehawkQaPaint();
    if (import.meta.env.DEV && (previewCard || isBluejaySkyDuelPaint(`bluejay-${localQaPaintParameter('bluejayPaint')}`))) {
      gameStore.restoreContext('AIRCRAFT');
      await openGameStore();
      if (previewCard && gameStore.isOpen()) gameStore.showAircraftCard(previewCard.id);
    } else if (inviteLanding && hubAccount.state === 'guest') await openHubPilotMenu('PROFILE', false);
  }
  const storeContext = pendingStoreContext();
  if (storeContext && hubAccount.state === 'account') {
    clearPendingStoreContext();
    gameStore.restoreContext(storeContext.category, storeContext.itemId);
    await openGameStore();
  } else if (storeContext && authResult === 'failed') clearPendingStoreContext();
  const startupMenuRoot = skyTokenStore.isOpen() ? document.querySelector<HTMLElement>('.sky-token-overlay')
    : entryState === 'PILOT_MENU' ? pilotMenuOverlay
    : entryState === 'AIRCRAFT' ? garageOverlay
    : entryState === 'STORE' ? gameStoreElement
    : entryState === 'CITY_SELECTION' ? citySelector
    : entryState === 'MISSION_JOURNEY' ? missionJourneyElement
    : entryState === 'HANGAR' && homeHangar.isVisible() ? homeHangarElement : null;
  if (startupMenuRoot) prepareMenuEntrance(startupMenuRoot);
  if (startupMenuRoot === homeHangarElement) {
    // The mode artwork contains the button labels. On slow links the rest of
    // the hub can be ready first. A stalled image must never block entry.
    const cards = homeHangarElement.querySelectorAll<HTMLImageElement>('.home-hangar-card-image');
    const ready = Promise.allSettled(Array.from(cards, card => card.decode()));
    let timeout: number | undefined;
    const limit = new Promise<void>(resolve => { timeout = window.setTimeout(resolve, 2_000); });
    await Promise.race([ready, limit]);
    window.clearTimeout(timeout);
  }
  startupLoading.update(1);
  await startupLoading.finish();
  menuEntrancesEnabled = true;
  revealMenuEntrance();
  if (pendingJourneyCelebration) {
    const { mission, credits, aircraft, pilotId } = pendingJourneyCelebration;
    const balance = garageProfile.credits;
    missionJourney.celebrateCompletion(mission, credits > 0 && balance >= credits
      ? source => {
        audioManager.playCue('24B', { eventKey: 'journey:' + journeyReceipt, scope: 'ui' }, 'reward');
        return appHeader.animateCreditsEarned(source, balance - credits, balance);
      } : undefined, aircraft?.length ? signal => guideToAircraft(aircraft, pilotId, signal) : undefined);
  }
  if (entryState === 'CITY_SELECTION') celebrateDallasUnlock();
  if (Capacitor.getPlatform() === 'ios' && entryState !== 'FLIGHT' && entryState !== 'TUTORIAL') {
    void audioManager.unlock();
  }
  const tokenCheckout = url.searchParams.get('token_checkout');
  if (!freeIosBuild && (tokenCheckout === 'success' || tokenCheckout === 'cancel')) {
    const sessionId = url.searchParams.get('session_id') ?? '';
    url.searchParams.delete('token_checkout'); url.searchParams.delete('session_id');
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    if (hubAccount.state === 'account') {
      if (skyTokenCheckoutEnabled) await openSkyTokenStore();
      if (tokenCheckout === 'cancel') skyTokenStore.setMessage('Purchase cancelled.');
      else if (/^cs_[A-Za-z0-9_]{8,256}$/.test(sessionId)) {
        let paid = false;
        for (let attempt = 0; attempt < 8; attempt += 1) {
          const statusUrl = apiUrl('/api/sky-tokens/purchase-status'); statusUrl.searchParams.set('sessionId', sessionId);
          const statusResponse = await apiFetch(statusUrl, { cache: 'no-store' });
          if (statusResponse.ok) {
            const status = await statusResponse.json() as { status: string; profile?: RemoteGarageProfile };
            if (status.status === 'paid' && status.profile) {
              applyAuthoritativeHomeProfile(status.profile); garage.updateProfile(garageProfile);
              if (gameStore.isOpen()) gameStore.update(garageProfile, true);
              skyTokenStore.updateBalance(garageProfile.skyTokens ?? 0);
              skyTokenStore.setMessage(`Purchase confirmed · REF ${sessionId.slice(-12)}`);
              audioManager.playPurchaseSuccess(); hapticsManager.emit('rewardSuccess', `tokens:${sessionId}`); paid = true; break;
            }
            if ((status.status === 'refunded' || status.status === 'partially_refunded') && status.profile) {
              applyAuthoritativeHomeProfile(status.profile); garage.updateProfile(garageProfile);
              if (gameStore.isOpen()) gameStore.update(garageProfile, true);
              skyTokenStore.updateBalance(garageProfile.skyTokens ?? 0);
              skyTokenStore.setMessage(status.status === 'refunded' ? 'Purchase was refunded.' : 'Purchase partially refunded.');
              paid = true; break;
            }
          }
          if (attempt < 7) await new Promise(resolve => window.setTimeout(resolve, 1_500));
        }
        if (!paid) skyTokenStore.setMessage('We are verifying your purchase. Your balance will update when confirmed.');
      }
    }
  }
  try {
    if (sessionStorage.getItem('airport-chaos-open-firehawk-garage') === '1') {
      sessionStorage.removeItem('airport-chaos-open-firehawk-garage');
      await openStartGarage('HANGAR');
      garage.focusAircraft('fighter');
    }
  } catch { /* the Pilot Hub remains usable if session storage is unavailable */ }
}
async function initializePush(): Promise<void> {
  const { NativePush } = await import('./native-push');
  let promptedFor: string | undefined;
  nativePush = new NativePush({
    cities: cities.filter(city => city.status === 'available').map(city => city.id),
    signIn: () => {
      const pilot = authoritativeHomeProfile?.pilotId;
      if (hubAccount.state !== 'account' && pilot && promptedFor !== pilot) {
        promptedFor = pilot;
        void openHubPilotMenu('PROFILE',false,true);
      }
    },
    safe: () => entryState === 'HANGAR' && homeHangar.isVisible() && !document.hidden && !advertiseOverlay &&
      !skyTokenStore.isOpen() && !hubPilotMenu.isOpen() && !garage.isOpen() && !gameStore.isOpen() &&
      !hasPendingHubFly() && !checkingSkyDuelCredits && !hubFlyGateActive && hubRewardedAdPhase === 'idle' &&
      !document.querySelector('dialog[open], .app-shell-credit-flight, .rank-helmet-unlock'),
    reconnect: refreshHubPilotData,
    refresh: () => {
      if (hubPilotMenu.isSectionOpen('NOTIFICATIONS')) hubPilotMenu.refresh(hubPilotMenuData(), true);
    },
    prompt: (enable,dismiss) => hubInfoDialog.openNotifications(enable,dismiss),
    navigate: async (destination,boards) => {
      switch (destination) {
        case 'home': return;
        case 'rewards': return openHubRewards();
        case 'referral':
          if (hubAccount.state === 'account' && authoritativeHomeProfile?.referral) notificationSection = 'referral';
          return openHubRewards();
        case 'daily': case 'weekly': case 'leaderboard':
          notificationSection = destination;
          notificationBoards = boards;
          return openHubPilotMenu('PROGRESS',true,true);
        case 'cities': return showSelector('',{mode:'free-fly'});
        case 'aircraft': return openStartGarage('HANGAR');
        case 'missions': return dallasUnlocked() ? showMissionJourney() : showSelector('',{mode:'missions'});
        case 'cosmetics': gameStore.restoreContext('EFFECTS'); return openGameStore();
      }
    },
  },apiFetch);
  nativePush.account(authoritativeHomeProfile?.pilotId);
  if (!authoritativeHomeProfile?.pilotId) nativePush.menu();
}

void start().then(() => {
  if (nativeAuthPlatform && publicPushDeliveryEnabled && !freeIosBuild) void initializePush().catch(() => { /* Optional native capability. */ });
});
