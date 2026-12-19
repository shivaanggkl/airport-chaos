import { Capacitor } from '@capacitor/core';
import { cityDisplayNames } from '../../shared/city-display-names.mjs';
import { bonusRoundLabelMarkup } from './bonus-badge';
import { setMissionInstructions } from './mission-instructions';
import { observeMissionCopyFit } from './fit-mission-copy';
import { openControlLayoutEditor } from './control-layout-editor';
import { rewardedAdPrivacy } from './rewarded-ads';
import { identityText, visualLanguage, playerFacingText } from './visual-language';
import { actionKeyLabel, cameraControlLabels, controlGroups, controlKeyLabel, menuKeyLabel } from './flight-input';
import { mountAirportChaosLogo } from './brand';
import { companyContact, contactLinks, sponsorLocations } from './company-contact';
import { type MobileControlId, type MobileControlLayout, type MobileControlPlacement } from './mobile-input';
import { closeTopUiLayer, registerUiBackLayer, uiBackPriority } from './ui-back-navigation';
import { createContextBackButton, createContextPageTitle } from './context-page-shell';
import { formatPilotAltitude } from '../../shared/multiplayer-altitude.mjs';
import { pilotXpForLevel } from '../../shared/pilot-progression.mjs';
import { createRankHelmet, rankHelmetForLevel } from './rank-helmets';
import { legalConfig } from '../../shared/legal-config.mjs';
import { legalPolicyHref } from './brand';
import { recordProductIntent } from './product-analytics';
import { hapticsManager } from './haptics-manager';
import { apiUrl } from './transport';
export type PilotMenuAction = { label: string; run: () => void; disabled?: boolean; title?: string; intent?: 'primary' | 'danger' };
export type PilotMenuSection = 'MISSION' | 'PROFILE' | 'ACCOUNT' | 'MISSIONS' | 'REWARDS' | 'MAP' | 'PLAYERS' | 'TERRITORIES' | 'PROGRESS' | 'GARAGE' | 'CONTROLS' | 'AUDIO' | 'NOTIFICATIONS' | 'HELP' | 'WORLD / CITIES' | 'LEGAL / SUPPORT' | 'DATA LICENSES';
const hubSettingsSections: readonly PilotMenuSection[] = ['CONTROLS', 'AUDIO', 'HELP', 'ACCOUNT', 'NOTIFICATIONS'];
export type PilotMenuOptions = {
  sections?: readonly PilotMenuSection[];
  title?: string;
  closeLabel?: string | (() => string);
  showFlightActions?: boolean;
  forfeitMatch?: () => void;
  appShell?: boolean;
  flightMode?: 'single' | 'training' | 'multiplayer' | 'explore';
  showContextStatus?: boolean;
  beforeClose?: () => boolean;
  onClose?: () => void;
};

export type PilotMenuActivity = {
  type?: string;
  name: string;
  detail: string;
  meta: string;
  actions?: readonly PilotMenuAction[];
};

export type PilotMenuEvent = {
  name: string;
  detail: string;
  meta: string;
  actions?: readonly PilotMenuAction[];
};

export type PilotMenuStunt = { type: string; name: string; how: string; where: string; reward: number };

export type PilotMenuPlayer = {
  id?: string;
  name: string;
  aircraft: string;
  distance: number | undefined;
  lifecycle: string;
  score: number;
  altitudeMeters?: number;
  kills?: number;
  isLocal: boolean;
  isBot?: boolean;
  ownedTerritories?: readonly { name: string; color: string }[];
  mostWanted: boolean;
  king: boolean;
  setWaypoint?: () => void;
  challenge?: () => void;
  sprint?: () => void;
};
export type PilotMenuTerritory = {
  id: string;
  name: string;
  controller: string;
  contested: boolean;
  color: string;
  fixedColor: string;
  progress: number;
  distance: number;
  ownedByYou: boolean;
  setWaypoint: () => void;
};
export type PilotMenuObjective = { label: string; progress: number; target: number; reward: number; completed: boolean };
export type PilotMenuMission = { id: string; name: string; detail: string; difficulty: string; credits: number; score: number; completions: number; cooldownUntil: number; territoryIds: readonly string[]; retired?: boolean; unavailableReason?: string; progressText?: string; progress?: number; target?: number; setWaypoint?: () => void };
export type PilotMenuAircraftProgress = { name: string; owned: boolean; premium: boolean; price: number; neededCredits: number };
export type PilotMenuAccountResult = { ok: boolean; message: string; pilotName?: string };
export type PilotProfileSummary = {
  publicPilotId: string; lifetimeCreditsEarned: number;
  singlePlayer: { missionsCompleted: number; missionsTotal: number; chaptersCompleted: number; chaptersTotal: number;
    bonusRoundsCompleted: number; bonusRoundsTotal: number;
    citiesCompleted: number; citiesTotal: number; overallProgress: number; totalScore: number;
    aircraftOwned: number; aircraftTotal: number };
  latestAchievements: readonly { key: string; title: string; description: string; category: 'MISSION'; earnedAt: number }[];
  serverWeekStartsAt: number; serverNow: number;
};

export type PilotMenuData = {
  notificationSection?: 'daily' | 'weekly' | 'leaderboard' | 'referral';
  notifications?: {
    notice: string;
    openSettings?: () => void;
    rows: {label:string; on:boolean; disabled:boolean; change:(value:boolean)=>void}[];
  };
  flightMission?: { bonus?: boolean; name: string; objective: string; progress: string; progressFraction?: number; time: string; pauseRemaining?: string };
  resumeFlight?: () => void;
  restartFlight?: () => void;
  profileSummary?: PilotProfileSummary;
  account: {
    state: 'guest' | 'account'; email?: string; pilotName: string;
    notice?: PilotMenuAccountResult;
    pilotId?: string;
    requestDeletion?: (trigger: HTMLElement) => void;
    providers: { password: boolean; google: boolean; apple: boolean };
    availableProviders: readonly ('google' | 'apple')[];
    level: number; xp: number; credits: number; score: number; ownedAircraft: number; badges: number; legendaryPilot?: boolean;
    continueAsGuest: () => void;
    logOut: () => Promise<PilotMenuAccountResult>;
    changeName: (pilotName: string) => Promise<PilotMenuAccountResult>;
    providerAuth: (provider: 'google' | 'apple', action: 'login') => Promise<PilotMenuAccountResult>;
  };
  city: { name: string; timePreset: string; changeCity: () => void };
  intercity: { routes: readonly {routeId:string;destination:string;distanceLabel:string;available:boolean;reason?:string;start:()=>void}[] };
  progression: { enabled: boolean; credits: number; score: number; aircraft: readonly PilotMenuAircraftProgress[];
    pilotProgress: { xp: number; level: number; title: string; nextLevelXp: number };
    dailyStreak: { current: number; longest: number; cycleDay: number; nextReward: number };
    personalRecords: Record<string, { value: number; cityId?: string; achievedAt: number }>;
    weeklyReward?: { weekId: string; rank: number; category: string; credits: number; badge: string; badgeExpiresAt: number };
    referral: { code: string; status: string; rewardedCount: number };
    pvpChallenge?: { id: string; mode: 'dogfight' | 'airportSprint'; status: string; expiresAt: number } | null;
    claimSeasonReward?: (rewardId:string)=>void;
    claimWeeklyEventReward?: (weeklyEventId:string)=>void;
    season?: { seasonId:string;name:string;theme:string;startsAt:number;endsAt:number;points:number;
      rewards:readonly {id:string;points:number;label:string;state:'locked'|'claimable'|'claimed'}[];
      missions:readonly {id:string;label:string;progress:number;target:number;completed:boolean}[];
      weeklyEvent?:{weeklyEventId:string;title:string;description:string;progress:number;target:number;completed:boolean;rewarded:boolean;weekEnd:number} };
  };
  rewards?: {
    canClaim: boolean;
    serverTime: () => number;
    notice?: string;
    state: { schedule: readonly number[]; nextDay: number; nextAmount: number; claimable: boolean; claimedDays: readonly number[]; claimCount: number; lastClaimedAt?: number; nextEligibleAt: number; serverNow: number };
    claim: (source: DOMRect) => Promise<PilotMenuAccountResult>;
    watchAndEarn?: {
      notice?: string;
      phase: 'idle' | 'loading' | 'playing' | 'verifying';
      state: { supported: boolean; rewardCredits: number; rewardCreditsByStep: readonly number[]; maxRewards: number; remaining: number; windowStartedAt?: number; windowEndsAt?: number; serverNow: number; activeAttempt?: { attemptId: string; status: string; expiresAt: number } };
      watch: (source: DOMRect) => Promise<void>;
    };
    invite?: {
      code: string; url: string; joinedCount: number; qualifiedCount: number; earnedCredits: number;
      inviterRewardsInWindow: number; inviterRewardsRemaining: number; nextInviterRewardAt?: number;
      share: () => Promise<PilotMenuAccountResult>;
      copy: () => Promise<PilotMenuAccountResult>;
    };
  };
  missions: { practice: boolean; activeId?: string; activeCity?: string; entries: readonly PilotMenuMission[]; accept: (id: string, replace: boolean) => void; abandon: () => void };
  players: { city: string; entries: readonly PilotMenuPlayer[] };
  territories: { enabled: boolean; city: string; entries: readonly PilotMenuTerritory[]; legend: readonly { name: string; color: string; colorName?: string }[]; neutralColor: string };
  objectives: { daily: readonly PilotMenuObjective[]; weekly: readonly PilotMenuObjective[]; dailyId?: string; weeklyId?: string };
  mastery: { city: string; level: number; xp: number; levelStartXp: number; nextXp: number; rewards: readonly string[] };
  leaderboards: readonly { category: string; weekId: string; entries: readonly { name: string; value: number; you: boolean }[]; localRank?: number }[];
  activities: readonly PilotMenuActivity[];
  liveEvent?: PilotMenuEvent;
  stunts: readonly PilotMenuStunt[];
  map: { mount: (host: HTMLElement) => void; unmount: () => void };
  garage: { available: boolean; reason?: string; open: () => void; setAirportWaypoint: () => void };
  hints: { enabled: boolean; toggle: () => void };
  navigation: { enabled: boolean; toggle: () => void };
  preferences:{touchLayout:boolean;graphicsQuality:'auto'|'high'|'balanced'|'low';setGraphicsQuality:(mode:'auto'|'high'|'balanced'|'low')=>void;mobileLayout:MobileControlLayout;setMobileControl:(control:MobileControlId,placement:Partial<MobileControlPlacement>)=>void;resetMobileLayout:()=>MobileControlLayout};
  flightPitch: { inverted: boolean; touch: boolean; setInverted: (inverted: boolean) => void };
  restart: () => void;
  exitFlight?: () => void;
  exitFlightLabel?: string;
  cityGuide?: () => void;
  nativeWebPromotion?: boolean;
  audio: { muted: boolean; toggle: () => void; levels: { master: number; music: number; engine: number; combat: number; ui: number }; setLevel: (category: 'master' | 'music' | 'engine' | 'combat' | 'ui', value: number) => void };
  haptics: { available: boolean; enabled: boolean; toggle: () => void };
  guide: { enabled: boolean; open: () => void; replay:()=>void };
};

function textElement<K extends keyof HTMLElementTagNameMap>(tag: K, text: string, className?: string): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.textContent = playerFacingText(text);
  if (className) element.className = className;
  return element;
}

type ProfileArt = 'progress' | 'missions' | 'chapters' | 'cities' | 'score' | 'aircraft' | 'combat' | 'landing';

function profileArt(kind: ProfileArt): HTMLSpanElement {
  const art = document.createElement('span');
  art.className = 'pilot-profile-art';
  art.setAttribute('aria-hidden', 'true');
  const image = kind === 'missions' || kind === 'chapters' ? '/media/hub/mission-medal.png'
    : kind === 'aircraft' || kind === 'landing' ? '/media/hub/aircraft.png' : undefined;
  if (image) {
    const img = document.createElement('img'); img.src = image; img.alt = ''; art.append(img);
    return art;
  }
  const shapes: Record<Exclude<ProfileArt, 'missions' | 'chapters' | 'aircraft' | 'landing'>, string> = {
    progress: '<path d="M8 38h8V25H8zm12 0h8V17h-8zm12 0h8V9h-8z" fill="#39bf5e" stroke="#16894a" stroke-width="2"/><path d="M7 42h35" stroke="#196f87" stroke-width="2"/>',
    cities: '<path d="M5 40V22h8v18m3 0V12h11v28m3 0V19h12v21" fill="#299bd3" stroke="#0d4b80" stroke-width="2"/><path d="M8 27h3m-3 5h3m11-14h3m-3 6h3m-3 6h3m12-5h3m-3 6h3" stroke="#f8d369" stroke-width="2"/><path d="M3 41h42" stroke="#a66e18" stroke-width="2"/>',
    score: '<circle cx="24" cy="24" r="17" fill="#f6e7c3" stroke="#b86c18" stroke-width="3"/><circle cx="24" cy="24" r="10" fill="#fff8e6" stroke="#e49426" stroke-width="2"/><circle cx="24" cy="24" r="4" fill="#e65d28"/><path d="M24 2v11m0 22v11M2 24h11m22 0h11" stroke="#bf541a" stroke-width="3"/>',
    combat: '<path d="M8 7l8 6 19 21-5 5L11 17z" fill="#c8d9ed" stroke="#526f9a" stroke-width="2"/><path d="M40 7l-8 6-19 21 5 5 19-22z" fill="#dbe8f5" stroke="#526f9a" stroke-width="2"/><path d="M8 38l6-6m20 0 6 6" stroke="#b98027" stroke-width="4" stroke-linecap="round"/>',
  };
  art.innerHTML = `<svg viewBox="0 0 48 48" focusable="false" aria-hidden="true">${shapes[kind as keyof typeof shapes]}</svg>`;
  return art;
}

function achievementArt(key: string): HTMLSpanElement {
  return profileArt(key === 'first_combat' ? 'combat' : key === 'smooth_landing' ? 'landing'
    : key.startsWith('city-v3:') ? 'cities' : 'missions');
}

function section(title: string): HTMLElement {
  const sectionElement = document.createElement('section');
  sectionElement.className = 'pilot-menu-section';
  const heading = textElement('h2', title);
  sectionElement.append(heading);
  return sectionElement;
}

function rewardImage(src: string, className: string): HTMLImageElement {
  const image = document.createElement('img');
  image.src = src;
  image.alt = '';
  image.className = className;
  image.setAttribute('aria-hidden', 'true');
  return image;
}

function rewardSection(title: string, description: string, icon: string): HTMLElement {
  const card = section(title);
  card.classList.add('game-card-frame');
  const copy = document.createElement('div'); copy.className = 'pilot-rewards-heading-copy';
  copy.append(card.querySelector('h2')!, textElement('p', description));
  const heading = document.createElement('header'); heading.className = 'pilot-rewards-card-heading';
  heading.append(rewardImage(icon, 'pilot-rewards-card-icon'), copy);
  card.append(heading);
  return card;
}

function actionButton(action: PilotMenuAction): HTMLButtonElement {
  const button = textElement('button', action.label) as HTMLButtonElement;
  button.type = 'button';
  button.disabled = action.disabled ?? false;
  if (action.intent) button.classList.add(`pilot-menu-${action.intent}`);
  if (action.title) button.title = action.title;
  button.addEventListener('click', action.run);
  return button;
}

const settingsIcons = {
  MISSION: 'M5 21V3m0 1c5-5 9 5 15 0v10c-6 5-10-5-15 0',
  CONTROLS: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 4h4v6H7zM13 14h4v6h-4z',
  AUDIO: 'M3 9h4l5-5v16l-5-5H3zM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14',
  NOTIFICATIONS: 'M5 10a7 7 0 0 1 14 0c0 4 1 5 2 7H3c1-2 2-3 2-7M10 20q2 3 4 0',
  HELP: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4 2.8q-1 .4-1 2M12 17h.01',
  ACCOUNT: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-2c0-7 16-7 16 0v2Z',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
  play: 'M6 4v16l13-8z',
  restart: 'M4 5v6h6M4 11a8 8 0 1 1 2 7',
  exit: 'M10 4H4v16h6M9 12h12m-5-5 5 5-5 5',
};

function settingsIcon(name: keyof typeof settingsIcons): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('pilot-setting-icon');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', settingsIcons[name]);
  svg.append(path);
  return svg;
}

function settingsSwitch(label: string, on: boolean, change: (value: boolean) => void, disabled = false): HTMLButtonElement {
  const button = actionButton({ label, disabled, run: () => change(!on) });
  button.className = 'pilot-setting-switch';
  button.setAttribute('role', 'switch');
  button.setAttribute('aria-checked', String(on));
  const state = textElement('span', on ? 'ON' : 'OFF');
  state.setAttribute('aria-hidden', 'true');
  button.append(state);
  return button;
}

function updateFlightMission(panel: Element, mission: NonNullable<PilotMenuData['flightMission']>): void {
  const text = (selector: string, value: string) => {
    const element = panel.querySelector<HTMLElement>(selector)!;
    if (element.textContent !== value) element.textContent = value;
    element.hidden = !value;
  };
  const number = /^M(\d+):\s*/.exec(mission.name);
  text('.pilot-flight-number', number ? `Mission ${number[1].padStart(2, '0')}` : '');
  text('h2', mission.name.slice(number?.[0].length ?? 0));
  setMissionInstructions(panel.querySelector<HTMLElement>('.pilot-flight-mission-objective')!, mission.objective);
  text('.pilot-flight-progress-value', mission.progress);
  text('.pilot-flight-time', mission.time ? `Time left  ${mission.time}` : '');
  const meter = panel.querySelector<HTMLProgressElement>('progress')!;
  meter.hidden = mission.progressFraction == null;
  if (!meter.hidden) {
    meter.value = mission.progressFraction ?? 0;
    meter.setAttribute('aria-label', mission.progress || 'Mission progress');
  }
  panel.querySelector<HTMLElement>('.pilot-flight-mission-progress')!.hidden = !mission.progress && !mission.time && meter.hidden;
}

function providerIcon(provider: 'google' | 'apple'): SVGSVGElement {
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.classList.add('pilot-provider-icon');
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('focusable', 'false');
  if (provider === 'google') {
    icon.setAttribute('viewBox', '0 0 18 18');
    icon.innerHTML = '<path fill="#EA4335" d="M17.64 9.205c0-.638-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.797 2.715v2.259h2.909c1.703-1.568 2.684-3.878 2.684-6.614z"/><path fill="#4285F4" d="M9 18c2.43 0 4.468-.806 5.956-2.181l-2.909-2.259c-.806.54-1.836.86-3.047.86-2.344 0-4.328-1.584-5.037-3.71H.956v2.332A9 9 0 0 0 9 18z"/><path fill="#FBBC05" d="M3.963 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.281-1.71V4.958H.956A9 9 0 0 0 0 9c0 1.452.347 2.827.956 4.042l3.007-2.332z"/><path fill="#34A853" d="M9 3.58c1.321 0 2.507.454 3.441 1.345l2.581-2.582C13.464.891 11.426 0 9 0A9 9 0 0 0 .956 4.958L3.963 7.29C4.672 5.164 6.656 3.58 9 3.58z"/>';
  } else {
    icon.setAttribute('viewBox', '0 0 384 512');
    icon.innerHTML = '<path fill="currentColor" d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-77.5-19.7C63.3 141.2 4 183.7 4 270.2 4 295.8 8.7 322.2 18.1 349c12.5 36.7 57.7 126.7 104.9 125.2 24.7-.6 42.2-17.5 74.4-17.5 31.2 0 47.3 17.5 74.8 17.5 47.6-.7 88.4-82.5 100.3-119.3-63.8-30.1-53.8-84.1-53.8-86.2zM260.7 104.5c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z"/>';
  }
  return icon;
}

function externalLink(label: string, href: string): HTMLAnchorElement {
  const link = textElement('a', label);
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function territoryDot(name: string, color: string): HTMLElement {
  const dot = document.createElement('i');
  dot.className = 'territory-color-dot';
  dot.style.backgroundColor = color;
  dot.title = name;
  dot.setAttribute('aria-label', name);
  return dot;
}

export class PilotMenu {
  private openState = false;
  private content: HTMLDivElement | undefined;
  private backButton: HTMLButtonElement | undefined;
  private readonly sections: readonly PilotMenuSection[];
  private activeSection: PilotMenuSection = 'MISSIONS';
  private readonly sectionHistory: PilotMenuSection[] = [];
  private navigation: HTMLElement | undefined;
  private lastData: PilotMenuData | undefined;
  private lastSnapshot = '';
  private lastScrollInteractionAt = 0;
  private pointerActive = false;
  private profileNameEditing = false;
  private profileFeedback?: PilotMenuAccountResult;
  private profileStatsTab: 'single' | 'multiplayer' = 'single';
  private advertisingOpen = false;
  private rewardsTimer?: number;
  private rewardCountdownTimer?: number;
  private rewardsReturnFocus?: HTMLElement;
  private rewardsBackground: HTMLElement[] = [];
  private settingsMoreOpen = false;
  private territoryLegendOpen = this.readLegendPreference();

  constructor(
    private readonly element: HTMLElement,
    private readonly onSectionViewed?: (section: string) => void,
    private readonly options: PilotMenuOptions = {},
  ) {
    this.sections = options.sections ?? ['PROFILE', 'MISSIONS', 'MAP', 'PLAYERS', 'TERRITORIES', 'PROGRESS', 'GARAGE', 'CONTROLS', 'AUDIO', 'HELP'];
    registerUiBackLayer({
      id: `pilot-menu-${++PilotMenu.instanceCount}`,
      priority: uiBackPriority.menu,
      isActive: () => this.isOpen(),
      close: () => this.backOrClose(),
    });
  }

  private static instanceCount = 0;

  private readLegendPreference(): boolean {
    try { return localStorage.getItem('airport-chaos-tab-territory-legend-collapsed-v1') !== '1'; }
    catch { return true; }
  }

  private setLegendPreference(open: boolean): void {
    this.territoryLegendOpen = open;
    try { localStorage.setItem('airport-chaos-tab-territory-legend-collapsed-v1', open ? '0' : '1'); }
    catch { /* optional UI preference */ }
  }

  private switchTo(name: PilotMenuSection): void {
    if (this.activeSection === name || !this.lastData) return;
    this.profileNameEditing = false;
    this.profileFeedback = undefined;
    if (name === 'PROFILE') this.profileStatsTab = 'single';
    this.sectionHistory.push(this.activeSection);
    this.activeSection = name;
    this.onSectionViewed?.(name);
    this.render(this.lastData, true);
  }

  private createTerritoryLegend(data: PilotMenuData): HTMLDetailsElement {
    const legend = document.createElement('details');
    legend.className = 'territory-color-legend';
    legend.open = this.territoryLegendOpen;
    legend.addEventListener('toggle', () => {
      if (legend.isConnected && legend.open !== this.territoryLegendOpen) this.setLegendPreference(legend.open);
    });
    legend.append(textElement('summary', 'TERRITORY COLORS'));
    const items = document.createElement('div'); items.className = 'territory-color-legend-items';
    for (const territory of data.territories.legend) {
      const item = document.createElement('span');
      item.append(territoryDot(territory.name, territory.color), textElement('span', `${territory.colorName ? `${territory.colorName} — ` : ''}${territory.name}`));
      items.append(item);
    }
    const neutral = document.createElement('span');
    neutral.append(territoryDot('Neutral', data.territories.neutralColor), textElement('span', 'Silver / White — Neutral'));
    items.append(neutral);
    legend.append(items);
    return legend;
  }

  private progressCard(kind: string, title: string, value: string, explanation: string): HTMLElement {
    const card = document.createElement('section');
    card.className = `pilot-progress-card pilot-progress-${kind}`;
    card.append(textElement('h3', title), textElement('strong', value, 'pilot-progress-value'), textElement('p', explanation));
    return card;
  }

  private customizeControls(data: PilotMenuData): HTMLButtonElement {
    const button = actionButton({label:'CUSTOMIZE',run:()=>openControlLayoutEditor(data.preferences.mobileLayout,layout=>{
      for(const control of Object.keys(layout) as MobileControlId[]) data.preferences.setMobileControl(control,layout[control]);
      data.preferences.mobileLayout=layout;
      this.render(data,true);
    })});
    button.classList.add('pilot-menu-primary');
    return button;
  }

  private dataLicenses(): HTMLElement {
    const licenses = section('DATA LICENSES');
    licenses.append(
      textElement('p', `The maps for ${cityDisplayNames.dallas} and ${cityDisplayNames.milwaukee} use data from © OpenStreetMap contributors.`),
      textElement('p', 'OpenStreetMap data is licensed under the Open Database License (ODbL) 1.0.', 'pilot-menu-muted'),
    );
    const links = document.createElement('div');
    links.className = 'pilot-menu-license-links';
    const dataLink = (label: string, path: string) =>
      externalLink(label, Capacitor.isNativePlatform() ? apiUrl(path).href : path);
    links.append(
      externalLink('OpenStreetMap copyright', 'https://www.openstreetmap.org/copyright'),
      externalLink('ODbL 1.0 license', 'https://opendatacommons.org/licenses/odbl/1-0/'),
      dataLink('Art and audio credits', '/assets/ASSET-LICENSES.txt'),
      dataLink('Software notices', '/assets/SOFTWARE-NOTICES.txt'),
      dataLink('Data sources and downloads', '/osm-data-license.txt'),
      dataLink(`${cityDisplayNames.dallas} world data`, '/data/dallas/manifest.json'),
      dataLink(`${cityDisplayNames.dallas} overview map`, '/data/dallas/map.json'),
      dataLink(`${cityDisplayNames.milwaukee} world data`, '/data/milwaukee/city-osm.json'),
    );
    licenses.append(links);
    return licenses;
  }

  private legalSupportSections(): HTMLElement[] {
    const legal = section('LEGAL / SUPPORT');
    const links = document.createElement('div'); links.className = 'pilot-menu-license-links';
    links.append(
      externalLink('Terms of Use', legalPolicyHref(legalConfig.policyRoutes.terms)),
      externalLink('Privacy Notice', legalPolicyHref(legalConfig.policyRoutes.privacy)),
      externalLink('Refund Policy', legalPolicyHref(legalConfig.policyRoutes.refund)),
      externalLink('Support', legalPolicyHref(legalConfig.policyRoutes.support)),
    );
    legal.append(links);
    const moreSupport = document.createElement('details'); moreSupport.className = 'pilot-settings-support-details';
    const moreSupportLabel = textElement('summary', 'MORE SUPPORT'); moreSupport.append(moreSupportLabel);
    const supportContent = this.options.appShell ? moreSupport : legal;
    const privacyManager = rewardedAdPrivacy;
    if (privacyManager) {
      const privacy = actionButton({ label: 'Video Ad Privacy Options', run: () => {
        privacy.disabled = true;
        void privacyManager.open().then(status => { privacy.hidden = !status.required; })
          .catch(() => { status.textContent = 'Video privacy options are unavailable. Please try again later.'; })
          .finally(() => { privacy.disabled = false; });
      } });
      const status = textElement('p', '', 'pilot-menu-muted'); status.setAttribute('role', 'status');
      privacy.hidden = true;
      void privacyManager.current().then(value => { privacy.hidden = !value.required; }).catch(() => undefined);
      supportContent.append(privacy, status, externalLink('Report a video ad', `mailto:${legalConfig.supportEmail}?subject=Rewarded%20video%20ad%20concern`),
        textElement('p', 'Describe the ad and concern. Do not include account secrets or personal information. This does not automatically identify the video.', 'pilot-menu-muted'));
    }

    const advertising = section('BUSINESS CONTACT');
    const sponsorInfo = document.createElement('div'); sponsorInfo.className = 'pilot-menu-sponsor-info';
    sponsorInfo.append(textElement('p', 'Interested in advertising in Airport Chaos?'),
      textElement('p', `Sponsor: ${sponsorLocations}`), textElement('p', companyContact.companyName));
    const sponsorLinks = document.createElement('div'); sponsorLinks.innerHTML = contactLinks(); sponsorInfo.append(sponsorLinks);
    sponsorInfo.hidden = !this.advertisingOpen;
    advertising.append(actionButton({ label: 'Advertise in Airport Chaos', run: () => {
      this.advertisingOpen = !this.advertisingOpen;
      sponsorInfo.hidden = !this.advertisingOpen;
    } }), sponsorInfo);
    supportContent.append(this.dataLicenses());
    if (this.options.appShell) { moreSupport.append(advertising); legal.append(moreSupport); return [legal]; }
    return [legal, advertising];
  }

  isOpen(): boolean { return this.openState; }
  isSectionOpen(section: PilotMenuSection): boolean { return this.openState && this.activeSection === section; }
  isHubSettingsOpen(): boolean { return this.openState && this.options.appShell === true && hubSettingsSections.includes(this.activeSection); }
  isActivelyScrolling(now = performance.now()): boolean { return now - this.lastScrollInteractionAt < 260; }

  open(data: PilotMenuData, section: PilotMenuSection = 'MISSIONS'): void {
    if (!this.openState) {
      this.sectionHistory.length = 0;
      this.rewardsReturnFocus = this.options.appShell && section === 'REWARDS' && document.activeElement instanceof HTMLElement
        ? document.activeElement : undefined;
    }
    this.openState = true;
    this.activeSection = section;
    this.profileNameEditing = false;
    this.profileFeedback = undefined;
    if (section === 'PROFILE') this.profileStatsTab = 'single';
    this.lastSnapshot = '';
    this.element.hidden = false;
    if (this.backButton) this.backButton.textContent = typeof this.options.closeLabel === 'function' ? this.options.closeLabel() : this.options.closeLabel ?? 'BACK TO GAME';
    this.render(data);
    if (this.isHubSettingsOpen() || this.options.flightMode) this.backButton?.focus({ preventScroll: true });
    if (this.options.appShell && section === 'REWARDS') {
      this.rewardsBackground = [...document.querySelectorAll<HTMLElement>('.home-hangar')];
      this.rewardsBackground.forEach(element => { element.inert = true; });
    }
  }

  focusMission(missionId?: string): void {
    if (!this.openState || this.activeSection !== 'MISSIONS') return;
    const selector = missionId ? `[data-mission-id="${CSS.escape(missionId)}"]` : '.pilot-menu-mission-active';
    const card = this.content?.querySelector<HTMLElement>(selector) ?? this.content?.querySelector<HTMLElement>('.pilot-menu-mission-active, .pilot-menu-mission-option');
    if (!card) return;
    card.classList.remove('pilot-menu-mission-focus');
    void card.offsetWidth;
    card.classList.add('pilot-menu-mission-focus');
    card.scrollIntoView({ block: 'center', behavior: 'smooth' });
    window.setTimeout(() => card.classList.remove('pilot-menu-mission-focus'), 1_600);
  }

  refresh(data: PilotMenuData, force = false): void {
    if (!this.openState || (!force && (this.pointerActive || this.isActivelyScrolling()))) return;
    if (!force && this.activeSection === 'PROFILE' && this.profileNameEditing) { this.lastData = data; return; }
    const snapshot = this.snapshot(data);
    if (this.options.flightMode === 'single') {
      const previous = this.lastData?.flightMission;
      const mission = data.flightMission;
      this.lastData = data;
      if (Boolean(previous?.pauseRemaining) !== Boolean(mission?.pauseRemaining) || previous?.bonus !== mission?.bonus) {
        this.render(data);
        return;
      }
      if (this.activeSection === 'MISSION' && mission && this.content) {
        if (snapshot !== this.lastSnapshot) updateFlightMission(this.content, mission);
        this.lastSnapshot = snapshot;
        return;
      }
    }
    if (snapshot === this.lastSnapshot) {
      if (this.activeSection === 'MISSIONS') this.updateActiveMission(data);
      if (this.activeSection === 'PROGRESS') this.updateLiveProgress(data);
      if (this.activeSection === 'TERRITORIES') this.updateLiveTerritories(data);
      return;
    }
    this.render(data);
  }

  private snapshot(data: PilotMenuData): string {
    switch (this.activeSection) {
      case 'NOTIFICATIONS': return JSON.stringify([this.activeSection, data.notifications]);
      case 'MISSION': return JSON.stringify([this.activeSection, data.flightMission]);
      case 'PROFILE': return JSON.stringify([this.activeSection, data.account.state, data.account.pilotName, data.account.level, data.account.availableProviders, data.account.xp, data.profileSummary, data.account.notice]);
      case 'ACCOUNT': return JSON.stringify([this.activeSection, data.account.pilotId, data.account.state, data.account.pilotName, data.account.level, data.account.email, data.account.providers, data.account.availableProviders, data.account.notice]);
      case 'MISSIONS': return JSON.stringify([this.activeSection, data.missions.activeId,
        data.missions.activeCity, data.missions.entries.map(({ id, name, detail, difficulty, credits, score, completions, cooldownUntil, territoryIds }) =>
          [id, name, detail, difficulty, credits, score, completions, cooldownUntil, territoryIds]),
        data.territories.entries.map(({ id, controller, contested, progress }) => [id, controller, contested, progress]),
        data.missions.entries.some((entry) => entry.cooldownUntil > Date.now()) ? Math.floor(Date.now() / 60_000) : 0]);
      case 'REWARDS': return JSON.stringify([this.activeSection, data.rewards?.canClaim, data.rewards?.state, data.rewards?.watchAndEarn,
        data.rewards?.invite && { ...data.rewards.invite, share: undefined, copy: undefined }, Math.floor(Date.now() / 60_000)]);
      case 'MAP': return this.activeSection;
      case 'PLAYERS': return JSON.stringify([this.activeSection, data.players.entries.map(({ name, aircraft, distance, lifecycle, score, altitudeMeters, kills, isLocal, isBot, ownedTerritories, mostWanted, king }) =>
        [name, aircraft, distance && Math.round(distance / 100), lifecycle, score, altitudeMeters === undefined ? undefined : Math.round(altitudeMeters / 30), kills, isLocal, isBot, ownedTerritories, mostWanted, king])]);
      case 'TERRITORIES': return JSON.stringify([this.activeSection, data.territories.entries.map(({ id, name, controller, contested, color, ownedByYou }) =>
        [id, name, controller, contested, color, ownedByYou])]);
      case 'PROGRESS': return JSON.stringify([this.activeSection,
        data.progression.aircraft.map(({ name, owned, premium, price }) => [name, owned, premium, price]),
        data.mastery.city, data.mastery.level, data.mastery.levelStartXp, data.mastery.nextXp, data.missions.activeId,
        data.objectives.dailyId, data.objectives.daily.map(({ label, progress, target, completed }) => [label, progress, target, completed]),
        data.missions.entries.map(({ id, completions }) => [id, completions]),
        data.territories.entries.map(({ id, ownedByYou }) => [id, ownedByYou]), data.leaderboards]);
      case 'GARAGE': return JSON.stringify([this.activeSection, data.garage.available, data.garage.reason]);
      case 'CONTROLS': return JSON.stringify([this.activeSection, data.flightPitch.inverted, data.flightPitch.touch, data.preferences.touchLayout, data.preferences.mobileLayout, data.navigation.enabled, data.preferences.graphicsQuality]);
      case 'AUDIO': return JSON.stringify([this.activeSection, data.audio.muted, data.audio.levels, data.haptics.available, data.haptics.enabled]);
      case 'HELP': return JSON.stringify([this.activeSection, data.hints.enabled, data.city.name]);
      case 'WORLD / CITIES': return JSON.stringify([this.activeSection, data.city.name, data.intercity.routes]);
      case 'LEGAL / SUPPORT': return this.activeSection;
      case 'DATA LICENSES': return this.activeSection;
    }
  }

  private updateActiveMission(data: PilotMenuData): void {
    const current = data.missions.entries.find((entry) => entry.id === data.missions.activeId);
    const card = this.content?.querySelector<HTMLElement>('.pilot-menu-mission-active');
    if (!current || !card) return;
    const detail = card.querySelector('p');
    const text = playerFacingText(current.progressText ?? current.detail);
    if (detail && detail.textContent !== text) detail.textContent = text;
    const meter = card.querySelector('progress');
    if (meter && current.target && current.progress !== undefined) meter.value = Math.min(current.target, current.progress);
  }

  private updateLiveProgress(data: PilotMenuData): void {
    const set = (slot: string, value: string) => {
      const element = this.content?.querySelector<HTMLElement>(`[data-progress-slot="${slot}"]`);
      if (element && element.textContent !== value) element.textContent = value;
    };
    set('credits', data.progression.credits.toLocaleString());
    set('score', data.progression.score.toLocaleString());
    const active = data.missions.entries.find((entry) => entry.id === data.missions.activeId);
    set('mission', active?.progressText ? playerFacingText(active.progressText) : '');
    const bar = this.content?.querySelector<HTMLProgressElement>('.pilot-progress-level-bar');
    if (bar) bar.value = data.mastery.level >= 25 ? bar.max : Math.max(0, Math.min(bar.max, data.mastery.xp - data.mastery.levelStartXp));
    const missionBar = this.content?.querySelector<HTMLProgressElement>('.pilot-progress-mission-bar');
    if (missionBar && active?.progress !== undefined) missionBar.value = Math.max(0, Math.min(missionBar.max, active.progress));
    for (const [index, plane] of data.progression.aircraft.entries()) {
      set(`aircraft-${index}`, plane.owned ? '✓ OWNED' : plane.premium ? '2,400 Sky Tokens' : `From ${plane.price.toLocaleString()} Credits with appearance`);
    }
  }

  private updateLiveTerritories(data: PilotMenuData): void {
    for (const territory of data.territories.entries) {
      const card = this.content?.querySelector<HTMLElement>(`[data-territory-id="${territory.id}"]`);
      const detail = card?.querySelector<HTMLElement>('.pilot-territory-detail');
      const text = this.territoryDetail(territory);
      if (detail && detail.textContent !== text) detail.textContent = text;
    }
  }

  private territoryDetail(territory: PilotMenuTerritory): string {
    const distance = territory.distance >= 1000
      ? `${(territory.distance / 1000).toFixed(1).replace(/\.0$/, '')} km away`
      : `${Math.round(territory.distance)} m away`;
    return territory.contested
      ? `Contested • Capture paused • ${distance}`
      : `${territory.controller} • ${territory.progress > 0 ? `Capture ${territory.progress}% • ` : ''}${distance}`;
  }

  private ensureContent(): HTMLDivElement {
    if (this.content) return this.content;
    const card = document.createElement('article');
    card.className = 'pilot-menu-card app-shell-panel';
    const settingsLayout = this.options.appShell === true || this.options.flightMode !== undefined;
    card.classList.toggle('is-app-shell-screen', settingsLayout);
    const header = document.createElement('header');
    const heading = document.createElement('div');
    const kicker = textElement('span', this.options.title ?? 'PILOT MENU', 'pilot-menu-kicker');
    const title = settingsLayout ? createContextPageTitle('What do you want to do?') : textElement('h1', 'What do you want to do?');
    title.dataset.pilotMenuTitle = '';
    const brand = textElement('span', 'AIRPORT CHAOS', 'pilot-menu-kicker');
    heading.append(brand, kicker, title);
    void mountAirportChaosLogo(brand, 'brand-logo-menu');
    const cityStatus = document.createElement('span'); cityStatus.className = 'pilot-menu-city-status'; cityStatus.dataset.cityStatus = '';
    const closeLabel = typeof this.options.closeLabel === 'function' ? this.options.closeLabel() : this.options.closeLabel ?? 'BACK TO GAME';
    const closeAction = this.options.flightMode ? () => this.close() : closeTopUiLayer;
    const close = settingsLayout ? createContextBackButton(closeLabel, closeAction) : actionButton({ label: closeLabel, run: closeAction });
    if (!settingsLayout) close.classList.add('context-back');
    this.backButton = close;
    if (settingsLayout) close.classList.add('page-back');
    const actions = document.createElement('div'); actions.className = 'pilot-menu-header-actions';
    if (this.options.showContextStatus !== false) actions.append(cityStatus);
    if (!settingsLayout) actions.append(close);
    if (settingsLayout) header.classList.add('context-page-heading');
    header.append(heading, actions);
    const content = document.createElement('div');
    content.className = 'pilot-menu-content';
    // Preserve native wheel/trackpad scrolling here while preventing future
    // overlay-level input from treating this UI gesture as flight-camera input.
    content.addEventListener('wheel', (event) => event.stopPropagation(), { passive: true });
    content.addEventListener('scroll', () => { this.lastScrollInteractionAt = performance.now(); }, { passive: true });
    content.addEventListener('pointerdown', () => {
      this.pointerActive = true;
      this.lastScrollInteractionAt = performance.now();
    }, { passive: true });
    const releasePointer = () => {
      if (!this.pointerActive) return;
      this.pointerActive = false;
      this.lastScrollInteractionAt = performance.now();
    };
    window.addEventListener('pointerup', releasePointer, { passive: true });
    window.addEventListener('pointercancel', releasePointer, { passive: true });
    const navigation = document.createElement('nav');
    navigation.className = 'pilot-menu-navigation';
    navigation.setAttribute('aria-label', this.options.flightMode ? 'Flight menu sections' : this.options.appShell ? 'Settings sections' : 'Pilot Menu sections');
    if (settingsLayout) navigation.classList.add('store-tabs', 'pilot-settings-tabs');
    for (const name of this.sections) {
      const button = actionButton({ label: name === 'GARAGE' ? 'AIRCRAFTS' : name, run: () => this.switchTo(name) });
      if (settingsLayout) button.classList.add('store-tab');
      if (settingsLayout && (name === 'MISSION' || name === 'CONTROLS' || name === 'AUDIO' || name === 'NOTIFICATIONS' || name === 'HELP' || name === 'ACCOUNT')) {
        button.prepend(settingsIcon(name));
      }
      button.dataset.section = name;
      navigation.append(button);
    }
    if (this.options.showFlightActions !== false) {
      const restart = actionButton({ label: 'RESTART / RESPAWN', run: () => this.lastData?.restart(), intent: 'danger' });
      restart.classList.add('pilot-menu-navigation-action');
      navigation.append(restart);
      const exit = actionButton({ label: 'EXIT TO HUB', run: () => this.lastData?.exitFlight?.(), intent: 'danger' });
      exit.classList.add('pilot-menu-navigation-action');
      exit.dataset.flightExit = '';
      navigation.prepend(exit);
    }
    card.append(header, navigation, content);
    this.element.replaceChildren(card);
    if (settingsLayout) this.element.append(close);
    this.content = content;
    this.navigation = navigation;
    return content;
  }

  private flightActions(data: PilotMenuData): HTMLDivElement {
    const actions = document.createElement('div');
    actions.className = 'pilot-flight-actions';
    const resume = actionButton({
      label: this.options.flightMode === 'single' ? 'RESUME MISSION' : this.options.flightMode === 'training' ? 'RETURN TO TRAINING' : 'RETURN TO FLIGHT',
      run: () => data.resumeFlight?.(), intent: 'primary',
    });
    if (this.options.flightMode === 'single') resume.dataset.journeyResume = '';
    actions.append(resume);
    if (this.options.flightMode === 'single' && data.restartFlight) {
      actions.append(actionButton({ label: 'RESTART MISSION', run: () => data.restartFlight?.() }));
    } else if (this.options.flightMode === 'explore') {
      actions.append(actionButton({ label: 'RESTART FLIGHT', run: () => data.restart() }));
    }
    actions.append(actionButton({
      label: this.options.forfeitMatch ? 'FORFEIT MATCH' : this.options.flightMode === 'single' ? 'EXIT TO JOURNEY' : this.options.flightMode === 'training' ? 'EXIT TRAINING' : this.options.flightMode === 'explore' ? 'BACK TO HUB' : 'LEAVE SESSION',
      run: () => this.options.forfeitMatch ? this.options.forfeitMatch() : data.exitFlight?.(), intent: 'danger',
    }));
    for (const button of actions.querySelectorAll('button')) {
      button.prepend(settingsIcon(button === resume ? 'play' : button.classList.contains('pilot-menu-danger') ? 'exit' : 'restart'));
    }
    return actions;
  }

  private render(data: PilotMenuData, switched = false): void {
    if (this.rewardsTimer !== undefined) window.clearTimeout(this.rewardsTimer);
    this.rewardsTimer = undefined;
    if (this.rewardCountdownTimer !== undefined) window.clearInterval(this.rewardCountdownTimer);
    this.rewardCountdownTimer = undefined;
    this.lastData?.map.unmount();
    this.lastData = data;
    this.lastSnapshot = this.snapshot(data);
    const content = this.ensureContent();
    const card = this.element.querySelector<HTMLElement>('.pilot-menu-card');
    const hubRewards = this.options.appShell === true && this.activeSection === 'REWARDS';
    const hubSettings = this.isHubSettingsOpen();
    const flightMenu = this.options.flightMode !== undefined;
    // The live countdown is updated separately, so switching tabs must not reset it.
    const existingLimit = card?.querySelector('.pilot-flight-pause-limit');
    if (!data.flightMission?.pauseRemaining) existingLimit?.remove();
    else if (this.options.flightMode === 'single' && !existingLimit) {
      const pauseLimit = textElement('p', '', 'pilot-flight-pause-limit');
      const countdown = textElement('strong', data.flightMission.pauseRemaining);
      countdown.dataset.journeyPauseCountdown = '';
      pauseLimit.append(settingsIcon('clock'), textElement('span', 'Resume within'), countdown);
      card?.querySelector('header')?.append(pauseLimit);
    }

    this.element.classList.toggle('is-rewards-overlay', hubRewards);
    this.element.classList.toggle('is-hub-profile', this.options.appShell === true && this.activeSection === 'PROFILE');
    this.element.classList.toggle('is-hub-settings', hubSettings);
    card?.classList.toggle('is-hub-rewards', hubRewards);
    this.element.classList.toggle('is-flight-menu-overlay', flightMenu);
    card?.classList.toggle('is-settings', hubSettings || flightMenu);
    card?.classList.toggle('is-flight-menu', flightMenu);
    if (this.backButton && (this.options.appShell || flightMenu)) {
      this.backButton.textContent = typeof this.options.closeLabel === 'function' ? this.options.closeLabel() : this.options.closeLabel ?? 'BACK TO GAME';
      this.backButton.setAttribute('aria-label', this.backButton.textContent);
      if (this.backButton.parentElement !== this.element) this.element.append(this.backButton);
    }
    const exit = this.navigation?.querySelector<HTMLButtonElement>('[data-flight-exit]');
    if (exit) exit.textContent = data.exitFlightLabel ?? 'EXIT TO HUB';
    const cityStatus = this.element.querySelector<HTMLElement>('[data-city-status]');
    if (cityStatus) cityStatus.textContent = `${data.city.name} · ${data.city.timePreset}`;
    const title = this.element.querySelector<HTMLElement>('[data-pilot-menu-title]');
    if (title) title.textContent = flightMenu ? this.options.flightMode === 'single' ? 'MISSION PAUSED' : this.options.flightMode === 'training' ? 'TRAINING MENU' : 'FLIGHT MENU'
      : this.activeSection === 'PROFILE' ? 'PILOT PROFILE'
      : hubSettings ? 'SETTINGS'
        : this.activeSection === 'PROGRESS' ? 'PILOT PROGRESS' : this.activeSection === 'GARAGE' ? 'AIRCRAFTS' : this.activeSection;
    const scrollTop = switched ? 0 : content.scrollTop;
    content.replaceChildren();
    if (this.options.flightMode === 'multiplayer' || this.options.flightMode === 'training' || this.options.flightMode === 'explore') content.append(textElement('p', this.options.flightMode === 'training' ? '⚠ TRAINING CONTINUES WHILE THIS MENU IS OPEN' : '⚠ FLIGHT CONTINUES WHILE THIS MENU IS OPEN', 'pilot-flight-live-warning'));
    content.classList.toggle('pilot-menu-content-map', this.activeSection === 'MAP');
    const authenticationScreen = this.activeSection === 'PROFILE' && data.account.state === 'guest';
    content.classList.toggle('pilot-menu-content-authentication', authenticationScreen);
    this.element.querySelector('.pilot-menu-card')?.classList.toggle('is-authentication', authenticationScreen);
    this.element.querySelector('.pilot-menu-card')?.classList.toggle('is-pilot-profile', this.options.appShell === true && this.activeSection === 'PROFILE' && !authenticationScreen);
    card?.classList.toggle('is-hub-standalone', hubRewards || (this.options.appShell === true && this.activeSection === 'PROGRESS'));
    for (const button of this.navigation?.querySelectorAll<HTMLButtonElement>('button') ?? []) {
      const sectionName = button.dataset.section;
      button.hidden = sectionName === 'TERRITORIES' && !data.territories.enabled;
      button.classList.toggle('active', button.dataset.section === this.activeSection);
      button.classList.toggle('is-active', button.dataset.section === this.activeSection);
      if (this.options.appShell || flightMenu) button.setAttribute('aria-pressed', String(button.dataset.section === this.activeSection));
      button.setAttribute('aria-current', button.dataset.section === this.activeSection ? 'page' : 'false');
    }

    if (this.activeSection === 'MISSION' && this.options.flightMode === 'single') {
      const mission = data.flightMission;
      const layout = document.createElement('section'); layout.className = 'pilot-flight-mission-layout';
      const details = document.createElement('div'); details.className = 'pilot-flight-mission-details';
      const objective = textElement('p', '', 'pilot-flight-mission-objective');
      if (mission?.bonus) {
        const label = document.createElement('div'); label.className = 'bonus-round-label';
        label.innerHTML = bonusRoundLabelMarkup;
        details.append(label);
      }
      details.append(textElement('span', '', 'pilot-flight-number'), textElement('h2', 'CONNECTING TO MISSION'), objective);
      const progress = document.createElement('div'); progress.className = 'pilot-flight-mission-progress';
      progress.hidden = !mission;
      progress.append(textElement('strong', '', 'pilot-flight-progress-value'), document.createElement('progress'),
        textElement('span', '', 'pilot-flight-time'));
      layout.append(details, progress);
      if (mission) updateFlightMission(layout, mission);
      observeMissionCopyFit(details,'h2','.pilot-flight-mission-objective');
      content.append(layout, this.flightActions(data));
    }

    if (this.activeSection === 'PROFILE') {
      const account = data.account;
      const profile = account.state === 'guest' ? document.createElement('section') : section('PROFILE');
      profile.classList.add(account.state === 'guest' ? 'pilot-auth-card' : 'pilot-account-card');
      const initialNotice = account.notice?.message === 'CHOOSE HOW TO PLAY' ? undefined : account.notice;
      const message = textElement('p', initialNotice?.message ?? '', 'pilot-account-message'); message.setAttribute('role', 'status'); message.hidden = !initialNotice; message.classList.toggle('error', initialNotice?.ok === false);
      message.setAttribute('aria-live', 'polite');
      let actionPending = false;
      const run = async (
        button: HTMLButtonElement,
        action: () => Promise<PilotMenuAccountResult>,
        pendingMessage = 'Please wait…',
        failureMessage = 'Account service unavailable. Please try again.',
      ) => {
        if (actionPending) return;
        actionPending = true;
        profile.setAttribute('aria-busy', 'true');
        const label = button.querySelector<HTMLElement>('.pilot-provider-label') ?? button;
        const originalLabel = label.textContent ?? '';
        for (const control of profile.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button, input')) control.disabled = true;
        label.textContent = 'PLEASE WAIT…';
        message.hidden = false; message.textContent = pendingMessage; message.classList.remove('error');
        try {
          const result = await action();
          message.textContent = result.message; message.classList.toggle('error', !result.ok);
          return result;
        }
        catch {
          message.textContent = failureMessage; message.classList.add('error');
          return { ok: false, message: failureMessage };
        }
        finally {
          actionPending = false;
          if (profile.isConnected) {
            profile.removeAttribute('aria-busy');
            label.textContent = originalLabel;
            for (const control of profile.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button, input')) control.disabled = false;
          }
        }
      };
      if (account.state === 'guest') {
        profile.append(
          textElement('span', 'AIRPORT CHAOS', 'pilot-auth-brand'),
          textElement('h2', 'CHOOSE HOW TO PLAY'),
          textElement('p', account.availableProviders.length ? 'Sign in to protect your progress across devices' : 'Sign-in is currently unavailable.', 'pilot-auth-subtitle'),
        );
        const providers = document.createElement('div'); providers.className = 'pilot-account-providers';
        for (const provider of account.availableProviders) {
          const label = `Continue with ${provider === 'google' ? 'Google' : 'Apple'}`;
          const button = actionButton({ label: '', run: () => void run(button, () => account.providerAuth(provider, 'login'), 'Signing in…', 'Unable to sign in. Please try again.') });
          button.classList.add('pilot-provider-button', `pilot-provider-${provider}`);
          button.setAttribute('aria-label', label);
          button.append(providerIcon(provider), textElement('span', label, 'pilot-provider-label'), document.createElement('i'));
          providers.append(button);
        }
        const divider = document.createElement('div'); divider.className = 'pilot-auth-divider'; divider.append(document.createElement('span'), textElement('b', 'OR'), document.createElement('span'));
        const guest = actionButton({ label: 'PLAY AS GUEST', run: account.continueAsGuest });
        guest.classList.add('pilot-auth-guest');
        const guestNote = textElement('p', 'Playing as Guest — access depends on this device’s session. Sign in to protect progress.', 'pilot-auth-guest-note');
        const legal = document.createElement('p'); legal.className = 'pilot-auth-legal';
        legal.append(
          document.createTextNode('By continuing, you agree to our '), externalLink('Terms of Use', legalPolicyHref(legalConfig.policyRoutes.terms)),
          document.createTextNode(' and acknowledge our '), externalLink('Privacy Notice', legalPolicyHref(legalConfig.policyRoutes.privacy)), document.createTextNode('.'),
        );
        if (account.availableProviders.length) profile.append(providers, divider);
        else guestNote.textContent = 'Guest access depends on this device’s session.';
        profile.append(guest, guestNote, message, legal);
      } else {
        profile.classList.add('pilot-profile-panel');
        const pilot = data.progression.pilotProgress;
        const summary = data.profileSummary;
        const levelStartXp = pilotXpForLevel(pilot.level);
        const levelRange = Math.max(1, pilot.nextLevelXp - levelStartXp);
        const levelProgress = pilot.level >= 50 ? levelRange : Math.max(0, Math.min(levelRange, pilot.xp - levelStartXp));
        const identity = document.createElement('div'); identity.className = 'game-card-frame pilot-profile-hero';
        const emblem = createRankHelmet(rankHelmetForLevel(pilot.level), 'large'); emblem.classList.add('pilot-profile-avatar');
        const identityCopy = document.createElement('div'); identityCopy.className = 'pilot-profile-identity-copy';
        identityCopy.append(textElement('strong', account.pilotName), textElement('span', summary ? `PILOT ID  ${summary.publicPilotId}` : 'LOADING PILOT ID'), textElement('b', `LEVEL ${pilot.level} · ${rankHelmetForLevel(pilot.level).title}`));
        const xp = document.createElement('div'); xp.className = 'pilot-profile-xp';
        const xpBar = document.createElement('progress'); xpBar.max = levelRange; xpBar.value = levelProgress; xpBar.setAttribute('aria-label', `Level ${pilot.level} progress`);
        xp.append(xpBar, textElement('span', pilot.level >= 50 ? `${pilot.xp.toLocaleString()} XP · MAX LEVEL` : `${pilot.xp.toLocaleString()} / ${pilot.nextLevelXp.toLocaleString()} XP`));
        identityCopy.append(xp);
        const edit = document.createElement('div'); edit.className = 'pilot-profile-edit';
        if (this.profileNameEditing) {
          const form = document.createElement('form'); form.className = 'pilot-profile-name-form';
          const input = document.createElement('input'); input.name = 'pilotName'; input.value = account.pilotName;
          input.minLength = 3; input.maxLength = 20; input.required = true; input.dataset.pilotNameEditor = '';
          input.id = 'pilot-profile-name-input'; input.setAttribute('autocomplete', 'nickname');
          const label = textElement('label', 'PILOT NAME', 'pilot-profile-name-label'); label.htmlFor = input.id;
          const cancel = actionButton({ label: 'CANCEL', run: () => { this.profileNameEditing = false; this.render(data, true); } });
          const save = actionButton({ label: 'SAVE', run: () => undefined }); save.type = 'submit';
          cancel.classList.add('context-action', 'context-action--blue');
          save.classList.add('context-action', 'context-action--blue');
          form.append(label, input, cancel, save);
          form.addEventListener('submit', event => {
            event.preventDefault();
            if (!input.reportValidity()) return;
            void (async () => {
              const result = await run(save, () => account.changeName(input.value), 'Saving…', 'Unable to update your pilot name.');
              if (!result?.ok) return;
              this.profileFeedback = result;
              this.profileNameEditing = false;
              const updatedName = result.pilotName ?? input.value.trim().replace(/\s+/g, ' ');
              account.pilotName = updatedName;
              identityCopy.querySelector('strong')!.textContent = updatedName;
              const editName = actionButton({ label: 'EDIT NAME', run: () => {
                this.profileFeedback = undefined; this.profileNameEditing = true; this.render(this.lastData ?? data, true);
              } });
              editName.classList.add('context-action', 'context-action--blue');
              edit.replaceChildren(editName);
            })();
          });
          edit.append(form);
        } else {
          const editName = actionButton({ label: 'EDIT NAME', run: () => { this.profileFeedback = undefined; this.profileNameEditing = true; this.render(data, true); } });
          editName.classList.add('context-action', 'context-action--blue');
          edit.append(editName);
        }
        const lifetime = document.createElement('div'); lifetime.className = 'pilot-profile-lifetime';
        const creditsIcon = document.createElement('img'); creditsIcon.src = '/media/hub/credits.avif'; creditsIcon.alt = '';
        lifetime.append(creditsIcon, textElement('strong', summary ? summary.lifetimeCreditsEarned.toLocaleString() : 'LOADING'),
          textElement('span', 'LIFETIME CREDITS EARNED'));
        identity.append(emblem, identityCopy, edit, lifetime);
        const feedback = this.profileFeedback ?? account.notice;
        message.textContent = feedback?.message ?? ''; message.hidden = !feedback; message.classList.toggle('error', feedback?.ok === false);
        profile.append(identity, message);

        const statistics = document.createElement('section'); statistics.className = 'pilot-profile-section';
        const statisticsHeading = document.createElement('div'); statisticsHeading.className = 'pilot-profile-section-heading';
        const tabs = document.createElement('div'); tabs.className = 'pilot-profile-tabs'; tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Player statistics');
        for (const [tab, label] of [['single', 'SINGLE PLAYER'], ['multiplayer', 'MULTIPLAYER']] as const) {
          const button = textElement('button', label, 'pilot-profile-mode context-action--blue'); button.type = 'button';
          button.id = `pilot-profile-${tab}-tab`; button.dataset.profileTab = tab;
          button.setAttribute('role', 'tab'); button.setAttribute('aria-selected', String(this.profileStatsTab === tab));
          button.setAttribute('aria-controls', 'pilot-profile-stat-content');
          button.addEventListener('click', () => {
            if (this.profileStatsTab === tab) return;
            this.profileStatsTab = tab;
            this.render(this.lastData ?? data, true);
            this.content?.querySelector<HTMLButtonElement>(`[data-profile-tab="${tab}"]`)?.focus({ preventScroll: true });
          });
          tabs.append(button);
        }
        statisticsHeading.append(textElement('h2', 'PLAYER STATISTICS'), tabs);
        statistics.append(statisticsHeading);
        const statsContent = document.createElement('div'); statsContent.id = 'pilot-profile-stat-content';
        statsContent.setAttribute('role', 'tabpanel'); statsContent.setAttribute('aria-labelledby', `pilot-profile-${this.profileStatsTab}-tab`);
        if (this.profileStatsTab === 'multiplayer') {
          statsContent.append(textElement('p', 'Multiplayer battles are not available yet.', 'pilot-profile-multiplayer-empty'));
        } else if (summary) {
          const values = summary.singlePlayer;
          const stats = document.createElement('div'); stats.className = 'pilot-profile-stat-grid';
          for (const [kind, label, value] of [
            ['progress', 'OVERALL PROGRESS', `${values.overallProgress}%`],
            ['missions', 'MISSIONS COMPLETED', `${values.missionsCompleted} / ${values.missionsTotal}`],
            ['missions', 'BONUS ROUNDS', `${values.bonusRoundsCompleted} / ${values.bonusRoundsTotal}`],
            ['chapters', 'CHAPTERS COMPLETED', `${values.chaptersCompleted} / ${values.chaptersTotal}`],
            ['cities', 'CITIES COMPLETED', `${values.citiesCompleted} / ${values.citiesTotal}`],
            ['score', 'TOTAL SCORE', values.totalScore.toLocaleString()],
            ['aircraft', 'AIRCRAFT OWNED', `${values.aircraftOwned} / ${values.aircraftTotal}`],
          ] as const) {
            const stat = document.createElement('div'); stat.className = 'pilot-profile-stat-tile';
            const copy = document.createElement('div'); copy.className = 'pilot-profile-stat-copy';
            copy.append(textElement('strong', value), textElement('span', label));
            stat.append(profileArt(kind), copy); stats.append(stat);
          }
          statsContent.append(stats);
        } else statsContent.append(textElement('p', 'Loading player statistics…'));
        statistics.append(statsContent);
        profile.append(statistics);

        const achievements = document.createElement('section'); achievements.className = 'pilot-profile-section';
        achievements.append(textElement('h2', 'LATEST ACHIEVEMENTS'));
        if (summary) {
          if (summary.latestAchievements.length === 0) achievements.append(textElement('p', 'Complete missions to unlock achievements.'));
          else {
            const list = document.createElement('div'); list.className = 'pilot-profile-achievements';
            for (const item of summary.latestAchievements.slice(0, 3)) {
              const card = document.createElement('div'); card.className = 'pilot-profile-achievement';
              const icon = achievementArt(item.key); icon.classList.add('pilot-profile-achievement-icon');
              const copy = document.createElement('div');
              copy.append(textElement('strong', item.title), textElement('span', item.description));
              const date = item.earnedAt >= summary.serverWeekStartsAt && item.earnedAt <= summary.serverNow
                ? 'THIS WEEK' : new Date(item.earnedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
              copy.append(textElement('small', `MISSION · ${date}`));
              card.append(icon, copy); list.append(card);
            }
            achievements.append(list);
          }
        } else achievements.append(textElement('p', 'Loading achievements…'));
        profile.append(achievements);
      }
      content.append(profile);
    }

    if (this.activeSection === 'ACCOUNT') {
      const state = data.account;
      const account = document.createElement('div'); account.className = 'pilot-settings-account';
      const identity = section('');
      identity.querySelector('h2')!.textContent = state.pilotName || 'Guest pilot';
      identity.prepend(createRankHelmet(rankHelmetForLevel(state.level), 'medium'));
      const actions = document.createElement('div'); actions.className = 'pilot-account-actions';
      if (state.state === 'account') {
        const methods = [state.providers.password && 'Email', state.providers.google && 'Google', state.providers.apple && 'Apple'].filter(Boolean).join(', ');
        const email = document.createElement('p');
        email.textContent = state.email ?? 'Email unavailable';
        identity.append(textElement('span', methods ? `Signed in with ${methods}` : 'Signed in', 'pilot-settings-account-status'), email);
        const notice = textElement('p', '', 'pilot-account-message'); notice.setAttribute('role', 'status'); notice.setAttribute('aria-live', 'polite'); notice.hidden = true;
        const logout = actionButton({ label: 'LOG OUT', intent: 'danger', run: () => {
          if (logout.disabled) return;
          logout.disabled = true;
          void state.logOut().then(result => {
            if (result.ok) this.close();
            else { notice.textContent = result.message; notice.hidden = false; notice.classList.add('error'); }
          })
            .finally(() => { if (logout.isConnected) logout.disabled = false; });
        } });
        actions.append(logout, notice);
      } else identity.append(textElement('p', state.availableProviders.length
        ? 'Guest access depends on this device’s session. Sign in to protect progress.'
        : 'Guest access depends on this device’s session. Sign-in is currently unavailable.'));
      if (this.options.appShell && (state.state === 'account' || state.availableProviders.length)) {
        actions.prepend(actionButton({ label: state.state === 'account' ? 'OPEN PILOT PROFILE' : 'SIGN IN', intent: 'primary', run: () => this.switchTo('PROFILE') }));
      }
      if (state.requestDeletion) {
        const request = actionButton({ label: 'REQUEST ACCOUNT DELETION', run: () => state.requestDeletion?.(request) });
        actions.append(request);
      }
      account.append(identity, actions);
      content.append(account);
    }

    if (this.activeSection === 'MISSIONS') {
    const missions = section(identityText('mission').toUpperCase() + 'S');
    missions.append(textElement('p', data.missions.practice ? 'Practice tasks build flight skills and give no permanent rewards.' : 'Choose one mission. Complete it to earn Score and XP.', 'pilot-menu-muted'));
    const current = data.missions.entries.find((entry) => entry.id === data.missions.activeId);
    if (current) {
      const activeSection = document.createElement('div');
      activeSection.className = 'pilot-menu-mission-active-section';
      activeSection.append(textElement('h3', 'ACTIVE MISSION', 'pilot-menu-subheading'));
      const active = this.createCard({
        name: `ACTIVE · ${current.name}`,
        detail: current.progressText ?? current.detail,
        meta: data.missions.practice ? 'PRACTICE — NO REWARDS' : `REWARD · ${visualLanguage.score.icon} ${current.score.toLocaleString()} Score`,
        actions: [
          ...(current.setWaypoint ? [{ label: 'Set Waypoint', run: current.setWaypoint }] : []),
          { label: 'Abandon Mission', run: data.missions.abandon, intent: 'danger' },
        ],
      });
      active.classList.add('pilot-menu-mission-card', 'pilot-menu-mission-active');
      active.dataset.missionId = current.id;
      this.addMissionTerritories(active, current, data.territories.entries);
      if (current.target && current.progress !== undefined) {
        const bar = document.createElement('progress'); bar.max = current.target; bar.value = Math.min(current.target, current.progress);
        active.append(bar);
      }
      activeSection.append(active);
      missions.append(activeSection);
    } else if (data.missions.activeId) {
      const activeSection = document.createElement('div');
      activeSection.className = 'pilot-menu-mission-active-section';
      activeSection.append(textElement('h3', 'ACTIVE MISSION', 'pilot-menu-subheading'));
      const active = this.createCard({
        name: `ACTIVE IN ${(data.missions.activeCity ?? 'ANOTHER CITY').toUpperCase()}`,
        detail: 'Return to that city to continue, or choose another mission and lose its progress.',
        meta: 'Only one mission can be active.',
        actions: [{ label: 'Abandon Mission', run: data.missions.abandon, intent: 'danger' }],
      });
      active.classList.add('pilot-menu-mission-card', 'pilot-menu-mission-active');
      activeSection.append(active);
      missions.append(activeSection);
    }

    const availableMissions = data.missions.entries.filter((item) => item.id !== data.missions.activeId);
    if (availableMissions.length) missions.append(textElement('h3', 'AVAILABLE MISSIONS', 'pilot-menu-subheading'));
    for (const item of availableMissions) {
      const now = Date.now();
      const cooling = item.cooldownUntil > now;
      const anotherMissionActive = Boolean(data.missions.activeId);
      const unavailableReason = anotherMissionActive ? 'Abandon the active mission first.' : item.unavailableReason;
      const card = this.createCard({
        name: `${item.name}${item.completions ? ` · COMPLETED ×${item.completions}` : ''}`,
        detail: item.detail,
        meta: `${item.difficulty} · ${data.missions.practice ? 'PRACTICE — NO REWARDS' : `${visualLanguage.score.icon} ${item.score.toLocaleString()} Score`}${cooling ? ` · Replay in ${Math.ceil((item.cooldownUntil - now) / 60_000)} min` : ''}${unavailableReason ? ` · ${unavailableReason}` : ''}`,
        actions: [{
          label: item.retired ? 'RETIRED' : cooling ? 'COOLDOWN' : unavailableReason ? 'UNAVAILABLE' : item.completions ? 'REPLAY' : 'ACCEPT',
          disabled: item.retired || cooling || Boolean(unavailableReason),
          title: unavailableReason,
          run: () => data.missions.accept(item.id, false),
          intent: 'primary',
        }],
      });
      card.classList.add('pilot-menu-mission-card', 'pilot-menu-mission-option');
      card.dataset.missionId = item.id;
      this.addMissionTerritories(card, item, data.territories.entries);
      missions.append(card);
    }
    content.append(missions);
    }

    if (this.activeSection === 'MAP') {
      const map = section('MAP');
      map.classList.add('pilot-menu-map-section');
      const host = document.createElement('div');
      host.className = 'pilot-menu-map-host';
      map.append(host);
      content.append(map);
      data.map.mount(host);
    }

    if (this.activeSection === 'PLAYERS') {
    const humanPlayers = data.players.entries.filter((player) => !player.isBot);
    const players = section(`● Players · ${data.players.city} — ${humanPlayers.length} Online`);
    if (!humanPlayers.length) {
      players.append(textElement('p', 'No pilots are currently connected to this city.', 'pilot-menu-muted'));
    }
    for (const player of humanPlayers) {
      const badges = [
        player.mostWanted ? identityText('wanted').toUpperCase() : '',
        player.king ? '♛ KING' : '',
      ].filter(Boolean).join(' · ');
      const meta = [
        player.distance === undefined ? player.lifecycle : `${player.lifecycle} · ${Math.round(player.distance)}m`,
        player.altitudeMeters === undefined ? '' : `Altitude ${formatPilotAltitude(player.altitudeMeters)} ft`,
        `Live Score ${player.score}`,
        player.kills === undefined ? '' : `Kills ${player.kills}`,
        badges,
      ].filter(Boolean).join(' · ');
      const playerCard = this.createCard({
        name: `${player.name}${player.isLocal ? ' (You)' : ''} · ${player.aircraft}`,
        detail: meta,
        meta: player.isLocal
          ? 'Your plane.'
          : 'Another player. Set Waypoint marks where they are now.',
        actions: [
          ...(player.setWaypoint ? [{ label: 'Set Waypoint', run: player.setWaypoint }] : []),
          ...(player.challenge ? [{ label: 'Challenge', run: player.challenge }] : []),
          ...(player.sprint ? [{ label: 'Airport Sprint', run: player.sprint }] : []),
        ],
      });
      playerCard.querySelector<HTMLElement>('strong')!.style.color = player.isLocal ? 'var(--ui-text)' : visualLanguage.player.color;
      if (player.ownedTerritories?.length) {
        const dots = document.createElement('span'); dots.className = 'pilot-player-ownership';
        for (const territory of player.ownedTerritories.slice(0, 3)) dots.append(territoryDot(territory.name, territory.color));
        dots.setAttribute('aria-label', `Owns ${player.ownedTerritories.map(({ name }) => name).join(', ')}`);
        playerCard.querySelector<HTMLElement>('strong')!.append(dots);
      }
      players.append(playerCard);
    }
    content.append(players);
    }

    if (this.activeSection === 'TERRITORIES') {
    const territories = section(identityText('territory'));
    territories.append(this.createTerritoryLegend(data));
    if (!data.territories.entries.length) territories.append(textElement('p', 'No territory control is active in this city.', 'pilot-menu-muted'));
    for (const territory of data.territories.entries) {
      const card = this.createCard({
        name: `${territory.name}${territory.contested ? ' · CONTESTED' : ''}`,
        detail: this.territoryDetail(territory),
        meta: 'Keep flying inside this territory to claim it. Parking does not count.',
        actions: [{ label: 'Set Waypoint', run: territory.setWaypoint }],
      });
      card.classList.add('pilot-territory-card');
      card.dataset.territoryId = territory.id;
      card.querySelector('p')!.classList.add('pilot-territory-detail');
      card.style.setProperty('--territory-color', territory.color);
      card.querySelector<HTMLElement>('strong')!.prepend(territoryDot(territory.name, territory.color));
      territories.append(card);
    }
    content.append(territories);
    }

    if (this.activeSection === 'REWARDS' && data.rewards) {
      const rewards = rewardSection('HOURLY REWARD', 'Claim free Credits every hour.', '/media/hub/rewards.png');
      rewards.classList.add('pilot-rewards');
      const state = data.rewards.state;
      const remaining = Math.max(0, state.nextEligibleAt - data.rewards.serverTime());
      const available = state.claimable || remaining === 0;
      const claimArea = document.createElement('div'); claimArea.className = 'pilot-reward-claim';
      claimArea.append(rewardImage('/media/hub/credits.avif', 'pilot-reward-claim-art'));
      const claimDetails = document.createElement('div'); claimDetails.className = 'pilot-reward-claim-details';
      const claimAmount = document.createElement('strong'); claimAmount.className = 'pilot-reward-amount';
      claimAmount.append(textElement('span', state.nextAmount.toLocaleString(), 'pilot-reward-amount-value'),
        document.createTextNode(' '), textElement('span', 'CREDITS', 'pilot-reward-amount-unit'));
      claimDetails.append(claimAmount);
      claimArea.append(claimDetails);
      const countdown = (milliseconds: number): string => {
        const seconds = Math.ceil(milliseconds / 1000);
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor(seconds % 3600 / 60);
        return `Next free claim in ${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
      };
      const notice = data.rewards.notice?.startsWith('+') ? undefined : data.rewards.notice;
      const status = textElement('p', available ? notice ?? 'READY NOW' : countdown(remaining), 'pilot-reward-status');
      status.classList.toggle('is-countdown', !available);
      const claim = actionButton({ label: `CLAIM ${state.nextAmount.toLocaleString()}`, disabled: !available || !data.rewards.canClaim, run: () => undefined });
      claim.classList.add('context-action', 'context-action--gold', 'pilot-reward-claim-button');
      claim.addEventListener('click', () => {
        if (claim.disabled) return;
        recordProductIntent('daily_reward_claim_clicked');
        claim.disabled = true;
        const label = claim.textContent;
        claim.textContent = 'CLAIMING…';
        void data.rewards!.claim(claim.getBoundingClientRect()).then((result) => {
          status.textContent = result.message;
          if (!result.ok) { claim.disabled = false; claim.textContent = label; }
        }).catch(() => {
          status.textContent = 'Unable to claim reward. Please try again.';
          claim.disabled = false;
          claim.textContent = label;
        });
      });
      claimDetails.append(status);
      rewards.append(claimArea, claim);
      if (!available) {
        const deadline = performance.now() + remaining;
        this.rewardCountdownTimer = window.setInterval(() => {
          const left = Math.max(0, deadline - performance.now());
          status.textContent = left > 0 ? countdown(left) : 'READY NOW';
          status.classList.toggle('is-countdown', left > 0);
          if (left === 0) {
            window.clearInterval(this.rewardCountdownTimer);
            this.rewardCountdownTimer = undefined;
            if (this.openState && this.activeSection === 'REWARDS' && this.lastData) this.render(this.lastData);
          }
        }, 1000);
      }
      const rewardsLayout = document.createElement('div');
      rewardsLayout.className = 'pilot-rewards-layout';
      rewardsLayout.append(rewards);
      const watchData = data.rewards.watchAndEarn;
      let watchRemaining = Number.POSITIVE_INFINITY;
      if (watchData) {
        const watch = rewardSection('WATCH & EARN', 'Watch videos and earn extra Credits.', '/media/hub/watch-and-earn.jpg');
        watch.classList.add('pilot-watch-earn');
        const state = watchData.state;
        watchRemaining = state.windowEndsAt === undefined ? Number.POSITIVE_INFINITY
          : Math.max(0, state.windowEndsAt - data.rewards.serverTime());
        const hasCycle = state.windowStartedAt !== undefined && watchRemaining > 0;
        const completed = hasCycle ? state.maxRewards - state.remaining : 0;
        const capped = hasCycle && state.remaining <= 0;
        const pending = watchData.phase === 'verifying' || ['AD_STARTED', 'PENDING_VERIFICATION'].includes(state.activeAttempt?.status ?? '');
        const awaitingPrevious = state.activeAttempt?.status === 'CREATED' && watchData.phase === 'idle';
        const steps = document.createElement('div');
        steps.className = 'pilot-ad-steps';
        steps.style.setProperty('--reward-card-count', String(state.rewardCreditsByStep.length));
        state.rewardCreditsByStep.forEach((amount, index) => {
          const step = document.createElement('div');
          step.className = 'pilot-ad-step';
          step.classList.toggle('is-complete', index < completed);
          step.classList.toggle('is-next', hasCycle && index === completed);
          const ready = state.supported && hasCycle && !capped && index === completed;
          const buttonLabel = index < completed ? 'CLAIMED'
            : !ready ? 'LOCKED'
              : watchData.phase === 'loading' ? 'LOADING…'
                : pending ? 'VERIFYING…'
                  : awaitingPrevious ? 'PENDING…'
                  : watchData.phase === 'playing' ? 'PLAYING…' : 'WATCH';
          const watchButton = actionButton({
            label: buttonLabel,
            disabled: !ready || watchData.phase !== 'idle' || Boolean(state.activeAttempt),
            run: () => { void watchData.watch(watchButton.getBoundingClientRect()); },
          });
          watchButton.classList.add('context-action', 'context-action--gold');
          watchButton.setAttribute('aria-label', ready ? `Watch ad ${index + 1} for ${amount} Credits` : `Ad ${index + 1} ${buttonLabel}`);
          const amountCopy = document.createElement('strong'); amountCopy.className = 'pilot-ad-step-amount';
          amountCopy.append(textElement('span', amount.toLocaleString()), textElement('span', 'CREDITS', 'pilot-ad-step-unit'));
          step.append(rewardImage('/media/hub/credits.avif', 'pilot-ad-step-art'), amountCopy, watchButton);
          steps.append(step);
        });
        watch.append(steps);
        const availability = !state.supported ? 'Rewarded videos are unavailable right now.'
          : !hasCycle ? data.rewards.state.claimable ? 'Claim your hourly reward to unlock videos.' : 'Reward time has ended.'
            : capped ? 'All available video rewards claimed.' : `Ad ${completed + 1} of ${state.maxRewards} is ready`;
        if (!hasCycle || !state.supported || capped) watch.append(textElement('p', availability, 'pilot-watch-availability'));
        if (watchData.notice) watch.append(textElement('p', watchData.notice, 'pilot-watch-status'));
        else if (awaitingPrevious) watch.append(textElement('p', 'A previous video attempt is pending. It will become available again after the server clears or expires it.', 'pilot-watch-status'));
        rewardsLayout.append(watch);
      }
      const invite = data.rewards.invite;
      if (invite && data.notificationSection === 'referral') {
        const referral = section('REFERRALS');
        referral.classList.add('pilot-invite');
        referral.append(textElement('h3', 'INVITE A FRIEND'),
          textElement('p', invite.code), textElement('p', data.progression.referral.rewardedCount.toLocaleString() + ' rewarded referrals · ' + invite.earnedCredits.toLocaleString() + ' Credits'));
        const feedback = textElement('p', '');
        const actions = document.createElement('div');
        actions.className = 'pilot-invite-actions';
        for (const [label, run] of [['SHARE', invite.share], ['COPY LINK', invite.copy]] as const)
          actions.append(actionButton({ label, run: () => { void run().then(result => { feedback.textContent = result.message; }); } }));
        referral.append(actions, feedback);
        rewardsLayout.replaceChildren(referral);
      }
      content.append(rewardsLayout);
      if (Number.isFinite(watchRemaining) && watchRemaining > 0) {
        this.rewardsTimer = window.setTimeout(() => {
          if (this.openState && this.activeSection === 'REWARDS' && this.lastData) this.render(this.lastData);
        }, Math.min(watchRemaining, 60_000));
      }
    }

    if (this.activeSection === 'PROGRESS') {
    const progress = section('PROGRESS');
    const cards = document.createElement('div'); cards.className = 'pilot-progress-grid';
    const creditsCard = this.progressCard('credits', `${visualLanguage.credits.icon} CREDITS`, data.progression.credits.toLocaleString(), 'Use Credits to unlock aircraft.');
    creditsCard.querySelector('.pilot-progress-value')!.setAttribute('data-progress-slot', 'credits');
    const scoreCard = this.progressCard('score', `${visualLanguage.score.icon} SESSION SCORE`, data.progression.score.toLocaleString(), 'Earned this session. Resets when the session ends.');
    scoreCard.querySelector('.pilot-progress-value')!.setAttribute('data-progress-slot', 'score');
    cards.append(creditsCard, scoreCard);
    const pilot = data.progression.pilotProgress;
    const pilotCard = this.progressCard('pilot-level', '✦ PILOT LEVEL', `Level ${pilot.level} · ${pilot.title}`, pilot.level >= 50 ? `${pilot.xp.toLocaleString()} XP · MAX LEVEL` : `${pilot.xp.toLocaleString()} XP`);
    const pilotBar = document.createElement('progress'); pilotBar.max = Math.max(1, pilot.nextLevelXp); pilotBar.value = Math.min(pilot.xp, pilot.nextLevelXp); pilotCard.append(pilotBar); cards.append(pilotCard);
    const dailyPlan = this.progressCard('daily-plan', '☀ DAILY FLIGHT PLAN', `${data.objectives.daily.filter(item => item.completed).length} / ${data.objectives.daily.length} COMPLETE`, 'Finish today’s short flight goals. Resets at UTC midnight.');
    for (const item of data.objectives.daily) {
      const row = document.createElement('div'); row.className = 'pilot-progress-detail';
      row.append(textElement('span', `${item.completed ? '✓' : '○'} ${item.label} · ${Math.min(item.progress, item.target).toLocaleString()} / ${item.target.toLocaleString()}`));
      const bar = document.createElement('progress'); bar.max = Math.max(1, item.target); bar.value = Math.min(item.target, item.progress); row.append(bar); dailyPlan.append(row);
    }
    cards.append(dailyPlan);
    const seasonState=data.progression.season;
    if(seasonState){
      const next=seasonState.rewards.find(item=>item.state!=='claimed');
      const days=Math.max(0,Math.ceil((seasonState.endsAt-Date.now())/86_400_000));
      const seasonCard=this.progressCard('season','✦ SEASON',`${seasonState.name} · ${seasonState.points.toLocaleString()} POINTS`,`${seasonState.theme} · ${days} days left${next?` · Next: ${next.label} at ${next.points}`:''}`);
      for(const mission of seasonState.missions){const row=document.createElement('div');row.className='pilot-progress-detail';row.append(textElement('span',`${mission.completed?'✓':'○'} ${mission.label} · ${mission.progress} / ${mission.target}`));const bar=document.createElement('progress');bar.max=mission.target;bar.value=mission.progress;row.append(bar);seasonCard.append(row);}
      for(const reward of seasonState.rewards){const row=textElement('div',`${reward.state==='claimed'?'✓':reward.state==='claimable'?'◆':'○'} ${reward.points.toLocaleString()} · ${reward.label}${reward.state==='claimable'?' · READY':''}`,'pilot-progress-detail');if(reward.state==='claimable'&&data.progression.claimSeasonReward)row.append(actionButton({label:'CLAIM',run:()=>data.progression.claimSeasonReward?.(reward.id)}));seasonCard.append(row);}
      cards.append(seasonCard);
      if(seasonState.weeklyEvent){const weekly=seasonState.weeklyEvent;const weeklyCard=this.progressCard('season-weekly','◷ WEEKLY EVENT',weekly.title,weekly.description);const row=document.createElement('div');row.className='pilot-progress-detail';row.append(textElement('span',`${weekly.completed?'✓':'○'} ${weekly.progress} / ${weekly.target}`));const bar=document.createElement('progress');bar.max=weekly.target;bar.value=weekly.progress;row.append(bar);weeklyCard.append(row);if(weekly.completed&&!weekly.rewarded&&data.progression.claimWeeklyEventReward)weeklyCard.append(actionButton({label:'CLAIM WEEKLY REWARD',run:()=>data.progression.claimWeeklyEventReward?.(weekly.weeklyEventId)}));cards.append(weeklyCard);}
    }
    const recordLabels: Record<string, string> = { top_speed: 'TOP SPEED', highest_altitude: 'HIGHEST ALTITUDE', longest_flight: 'LONGEST FLIGHT', best_landing: 'BEST LANDING', longest_kill: 'LONGEST KILL', most_territories: 'MOST TERRITORIES' };
    const recordsCard = this.progressCard('records', '★ PERSONAL RECORDS', Object.keys(data.progression.personalRecords).length ? '' : 'No records yet', 'Your best verified flights.');
    for (const [key, record] of Object.entries(data.progression.personalRecords)) recordsCard.append(textElement('div', `${recordLabels[key] ?? key.toUpperCase()} · ${Math.round(record.value).toLocaleString()}`, 'pilot-progress-detail'));
    cards.append(recordsCard);
    if (data.progression.pvpChallenge) cards.append(this.progressCard('pvp', '⚔ PvP CHALLENGE', data.progression.pvpChallenge.mode === 'dogfight' ? 'DOGFIGHT' : 'AIRPORT SPRINT', data.progression.pvpChallenge.status.toUpperCase()));
    const cityLevel = this.progressCard('level', `🏙 CITY LEVEL`, `Level ${data.mastery.level}`, `Your ${data.mastery.city} progress.`);
    const levelBar = document.createElement('progress'); levelBar.className = 'pilot-progress-level-bar';
    levelBar.max = Math.max(1, data.mastery.nextXp - data.mastery.levelStartXp);
    levelBar.value = data.mastery.level >= 25 ? levelBar.max : Math.max(0, Math.min(levelBar.max, data.mastery.xp - data.mastery.levelStartXp));
    cityLevel.querySelector('p')!.before(levelBar);
    cards.append(cityLevel);

    const completed = data.missions.entries.filter((entry) => entry.completions > 0).length;
    const active = data.missions.entries.find((entry) => entry.id === data.missions.activeId);
    const missionCard = this.progressCard('missions', `${visualLanguage.mission.icon} MISSIONS`, `Completed ${completed} / ${data.missions.entries.length}`, 'Finish missions to earn rewards.');
    missionCard.append(textElement('div', active ? `Active: ${active.name}` : 'Choose your next mission.', 'pilot-progress-detail'));
    if (active) {
      const missionDetail = textElement('div', active.progressText ?? '', 'pilot-progress-detail');
      missionDetail.dataset.progressSlot = 'mission';
      missionCard.append(missionDetail);
      if (active.target && active.progress !== undefined) {
        const missionBar = document.createElement('progress'); missionBar.className = 'pilot-progress-mission-bar';
        missionBar.max = active.target; missionBar.value = Math.max(0, Math.min(active.target, active.progress));
        missionCard.append(missionBar);
      }
    }
    if (this.sections.includes('MISSIONS')) missionCard.append(actionButton({ label: 'VIEW MISSIONS', run: () => this.switchTo('MISSIONS') }));
    cards.append(missionCard);

    const owned = data.territories.entries.filter((entry) => entry.ownedByYou);
    const territoryCard = this.progressCard('territories', `${visualLanguage.territory.icon} TERRITORIES`, `Owned ${owned.length} / ${data.territories.entries.length}`, 'Areas you control.');
    const ownedList = document.createElement('div'); ownedList.className = 'pilot-progress-owned';
    if (owned.length) for (const item of owned) {
      const row = textElement('span', item.name); row.prepend(territoryDot(item.name, item.fixedColor)); ownedList.append(row);
    } else ownedList.append(textElement('span', 'None yet.'));
    territoryCard.append(ownedList, actionButton({ label: 'VIEW TERRITORIES', run: () => this.switchTo('TERRITORIES') }));
    cards.append(territoryCard);

    const weeklyBoard = data.leaderboards.find((board) => board.category === 'mastery') ?? data.leaderboards.find((board) => board.localRank);
    const lastWeekly = data.progression.weeklyReward;
    const weekly = this.progressCard('weekly', '🏆 WEEKLY', weeklyBoard?.localRank ? `Your rank #${weeklyBoard.localRank}` : 'No rank yet', lastWeekly ? `Last week: #${lastWeekly.rank} ${lastWeekly.category} · +${lastWeekly.credits} Credits · ${lastWeekly.badge}` : 'Your rank this week.');
    weekly.append(textElement('div', weeklyBoard?.category === 'mastery' ? 'City Level earned this week' : weeklyBoard ? weeklyBoard.category.replace(/([a-z])([A-Z])/g, '$1 $2') : 'Play to join the weekly competition.', 'pilot-progress-detail'));
    const leaderboardDetails = document.createElement('details'); leaderboardDetails.className = 'pilot-progress-leaderboards';
    leaderboardDetails.append(textElement('summary', 'VIEW LEADERBOARDS'));
    for (const board of data.leaderboards) leaderboardDetails.append(this.createCard({
      name: board.category === 'mastery' ? 'CITY LEVEL EARNED' : board.category.replace(/([a-z])([A-Z])/g, '$1 $2').toUpperCase(),
      detail: board.entries.slice(0, 3).map((entry, index) => `${index + 1}. ${entry.name}${entry.you ? ' (You)' : ''} · ${Math.round(entry.value)}`).join(' · ') || 'No results yet.',
      meta: board.localRank ? `Your rank #${board.localRank}` : 'Play to get ranked.',
    }));
    weekly.append(leaderboardDetails); cards.append(weekly);

    const aircraft = this.progressCard('aircraft', '✈ AIRCRAFT', `Owned ${data.progression.aircraft.filter((entry) => entry.owned).length} / ${data.progression.aircraft.length}`, 'Planes you own.');
    const aircraftList = document.createElement('div'); aircraftList.className = 'pilot-progress-aircraft-list';
    for (const [index, plane] of data.progression.aircraft.entries()) {
      const row = document.createElement('div');
      const state = textElement('span', plane.owned ? '✓ OWNED' : plane.premium ? '2,400 Sky Tokens' : `From ${plane.price.toLocaleString()} Credits with appearance`);
      state.dataset.progressSlot = `aircraft-${index}`;
      row.append(textElement('span', plane.name), state);
      if (plane.owned) row.classList.add('owned');
      aircraftList.append(row);
    }
    aircraft.append(aircraftList, actionButton({ label: 'OPEN AIRCRAFTS', run: data.garage.open, disabled: !data.garage.available, title: data.garage.reason }));
    if (!data.garage.available) aircraft.append(textElement('small', 'Land and stop at an airport to open Aircrafts.', 'pilot-progress-detail'));
    cards.append(aircraft);
    const target = data.notificationSection === 'daily' ? dailyPlan : data.notificationSection === 'weekly'
      ? cards.querySelector('.pilot-progress-season-weekly') : data.notificationSection === 'leaderboard' ? weekly : undefined;
    if (target) {
      if (target === weekly) leaderboardDetails.open = true;
      cards.replaceChildren(target);
    }
    progress.append(cards); content.append(progress);
    }

    if (this.activeSection === 'GARAGE') {
    const garageSection = section('Aircrafts');
    garageSection.append(textElement('p', 'Choose, compare and equip aircraft. Land at an airport and stop safely to change aircraft.', 'pilot-menu-muted'));
    garageSection.append(actionButton({ label: data.garage.available ? 'Open Aircrafts' : 'Aircrafts unavailable in flight', run: data.garage.open, disabled: !data.garage.available, title: data.garage.reason }));
    if (!data.garage.available) garageSection.append(actionButton({ label: 'Set Airport Waypoint', run: data.garage.setAirportWaypoint }));
    if (!data.garage.available && data.garage.reason) garageSection.append(textElement('small', data.garage.reason, 'pilot-menu-muted'));
    content.append(garageSection);
    if(data.intercity.routes.length){const routes=section('INTERCITY FLIGHTS');routes.append(textElement('p','Fly through the glowing gate to explore the connected city. Travel is free and unlimited.','pilot-menu-muted'));for(const route of data.intercity.routes)routes.append(this.createCard({name:`FLY TO ${route.destination.toUpperCase()}`,detail:route.distanceLabel,meta:'ANY OWNED AIRCRAFT · FREE TRAVEL',actions:[{label:'SET WAYPOINT TO GATE',run:route.start,disabled:!route.available,title:route.reason}]}));content.append(routes);}
    }

    if (this.activeSection === 'CONTROLS' && (this.options.appShell || flightMenu)) {
      const settings = document.createElement('div'); settings.className = 'pilot-settings-controls';
      const columns = document.createElement('div'); columns.className = 'pilot-settings-columns';
      const flight = section('Flight pitch');
      const pitch = document.createElement('div'); pitch.className = 'pilot-settings-choice-options';
      pitch.setAttribute('role', 'group'); pitch.setAttribute('aria-label', 'Flight pitch');
      for (const inverted of [false, true]) {
        const button = actionButton({ label: inverted ? 'INVERTED' : 'NORMAL', run: () => {
          data.flightPitch.setInverted(inverted);
          hapticsManager.emit('selection');
        } });
        button.setAttribute('aria-pressed', String(inverted === data.flightPitch.inverted));
        pitch.append(button);
      }
      const direction = data.flightPitch.inverted ? 'down' : 'up';
      flight.append(textElement('p', data.flightPitch.touch ? `Move the joystick ${direction} to climb.` : `Press the ${direction} arrow to climb.`), pitch);
      const position = section('Control layout');
      position.append(textElement('p', 'Move the joystick, speed lever, Fire button and radar.'), this.customizeControls(data));
      columns.append(flight, position);
      const other = document.createElement('div'); other.className = 'pilot-settings-more-content';
      const touchOptions = section(data.preferences.touchLayout ? 'TOUCH CONTROLS' : 'KEYBOARD & MOUSE');
      if (data.preferences.touchLayout) touchOptions.append(textElement('p',
        'Steer with the joystick. Choose a speed with the lever. Hold Boost for extra speed.', 'pilot-menu-muted'));
      else {
        touchOptions.append(textElement('p', 'Keyboard and mouse reference for desktop flight.', 'pilot-menu-muted'));
        for (const group of controlGroups) {
          const reference = document.createElement('div'); reference.className = 'pilot-menu-control-group';
          reference.append(textElement('h3', group.label));
          for (const row of group.rows) reference.append(textElement('div', `${row.keyLabel ?? controlKeyLabel(row.actions)}   ${row.label}`, 'pilot-menu-controls'));
          other.append(reference);
        }
        const camera = document.createElement('div'); camera.className = 'pilot-menu-control-group'; camera.append(textElement('h3', 'CAMERA & GAME'));
        camera.append(
          textElement('div', `${cameraControlLabels.look}   Camera Look`, 'pilot-menu-controls'),
          textElement('div', `${cameraControlLabels.zoom}   Camera Zoom`, 'pilot-menu-controls'),
          textElement('div', `${menuKeyLabel('map')}   Map`, 'pilot-menu-controls'),
          textElement('div', `${menuKeyLabel('menu')}   Menu`, 'pilot-menu-controls'),
          textElement('div', `${menuKeyLabel('restart')}   Restart / Respawn`, 'pilot-menu-controls'),
          textElement('div', 'H   Show / Hide Controls Help', 'pilot-menu-controls'),
        );
        other.append(camera);
      }
      other.prepend(touchOptions);
      const nav = section('NAVIGATION');
      nav.append(settingsSwitch('Nav markers', data.navigation.enabled, () => {
        data.navigation.toggle(); hapticsManager.emit('selection');
      }));
      const graphics = section('GRAPHICS');
      const quality = document.createElement('select'); quality.setAttribute('aria-label', 'Graphics quality');
      for (const value of ['auto', 'high', 'balanced', 'low'] as const) {
        const option = document.createElement('option'); option.value = value; option.textContent = value.toUpperCase(); quality.append(option);
      }
      quality.value = data.preferences.graphicsQuality;
      quality.addEventListener('change', () => { data.preferences.setGraphicsQuality(quality.value as 'auto' | 'high' | 'balanced' | 'low'); hapticsManager.emit('selection'); });
      graphics.append(quality, textElement('small', 'Graphics changes apply next time the city loads.', 'pilot-menu-muted'));
      other.append(nav, graphics);
      const footer = document.createElement('div'); footer.className = 'pilot-settings-footer';
      const moreButton = actionButton({ label: this.settingsMoreOpen ? 'BACK TO FLIGHT CONTROLS' : 'MORE CONTROL OPTIONS', run: () => {
        this.settingsMoreOpen = !this.settingsMoreOpen;
        this.render(data, true);
        this.content?.querySelector<HTMLButtonElement>('.pilot-settings-more-toggle')?.focus({ preventScroll: true });
      } });
      moreButton.classList.add('pilot-settings-more-toggle');
      moreButton.setAttribute('aria-pressed', String(this.settingsMoreOpen));
      footer.append(moreButton);
      if (flightMenu) settings.append(columns);
      else settings.append(this.settingsMoreOpen ? other : columns, footer);
      content.append(settings);
    }

    if (this.activeSection === 'CONTROLS' && !this.options.appShell && !flightMenu) {
    const controls = section('CONTROLS');
    const selectRow=(label:string,value:string,values:readonly string[],change:(value:string)=>void)=>{const row=document.createElement('label');row.className='pilot-menu-audio-row';row.append(textElement('span',label));const select=document.createElement('select');for(const optionValue of values){const option=document.createElement('option');option.value=optionValue;option.textContent=optionValue.toUpperCase();option.selected=optionValue===value;select.append(option);}select.addEventListener('change',()=>{change(select.value);hapticsManager.emit('selection');});row.append(select);return row;};
    controls.append(
      textElement('p',data.flightPitch.touch
        ? 'NORMAL: joystick UP = + ALT and DOWN = − ALT. INVERTED: joystick DOWN = + ALT and UP = − ALT.'
        : `NORMAL: ${actionKeyLabel('pitchUp')} = + ALT and ${actionKeyLabel('pitchDown')} = − ALT. INVERTED: ${actionKeyLabel('pitchDown')} = + ALT and ${actionKeyLabel('pitchUp')} = − ALT.`,'pilot-menu-muted'),
      selectRow('FLIGHT PITCH',data.flightPitch.inverted?'inverted':'normal',['normal','inverted'],value=>data.flightPitch.setInverted(value==='inverted')),
    );
    if(data.preferences.touchLayout){
      const touchDescription=textElement('p','', 'pilot-menu-muted');touchDescription.textContent='The left stick controls turning and altitude. The right speed lever holds IDLE, SLOW, CRUISE or FAST. Hold the separate BOOST button for extra speed.';
      controls.append(
        touchDescription,
      );
      controls.append(this.customizeControls(data));
    }else{
      controls.append(textElement('p','Keyboard and mouse reference for desktop flight.','pilot-menu-muted'));
      for(const group of controlGroups){
        const reference=document.createElement('div');reference.className='pilot-menu-control-group';reference.append(textElement('h3',group.label));
        for(const row of group.rows)reference.append(textElement('div',`${row.keyLabel ?? controlKeyLabel(row.actions)}   ${row.label}`,'pilot-menu-controls'));
        controls.append(reference);
      }
      const camera=document.createElement('div');camera.className='pilot-menu-control-group';camera.append(textElement('h3','CAMERA & GAME'));
      camera.append(
        textElement('div',`${cameraControlLabels.look}   Camera Look`,'pilot-menu-controls'),
        textElement('div',`${cameraControlLabels.zoom}   Camera Zoom`,'pilot-menu-controls'),
        textElement('div',`${menuKeyLabel('map')}   Map`,'pilot-menu-controls'),
        textElement('div',`${menuKeyLabel('menu')}   Menu`,'pilot-menu-controls'),
        textElement('div',`${menuKeyLabel('restart')}   Restart / Respawn`,'pilot-menu-controls'),
        textElement('div','H   Show / Hide Controls Help','pilot-menu-controls'),
      );
      controls.append(camera);
    }
    const navigation = section('NAVIGATION');
    navigation.append(actionButton({ label: data.navigation.enabled ? 'Nav Markers On' : 'Nav Markers Off', run: () => { data.navigation.toggle(); hapticsManager.emit('selection'); } }));
    const graphics = section('GRAPHICS');
    graphics.append(selectRow('GRAPHICS QUALITY',data.preferences.graphicsQuality,['auto','high','balanced','low'],value=>data.preferences.setGraphicsQuality(value as 'auto'|'high'|'balanced'|'low')),textElement('small','Graphics changes apply next time the city loads.','pilot-menu-muted'));
    content.append(controls,navigation,graphics);
    }

    if (this.activeSection === 'NOTIFICATIONS') {
      const settings = data.notifications;
      const panel = document.createElement('div'); panel.className = 'pilot-settings-notifications';
      const notice = settings?.notice ?? 'Loading notification settings…';
      if (notice || settings?.openSettings) {
        const status = textElement('div', '', 'pilot-notification-status');
        status.setAttribute('role', 'status');
        status.append(settingsIcon('NOTIFICATIONS'), textElement('p', notice));
        if (settings?.openSettings) status.append(actionButton({ label: 'OPEN SETTINGS', intent: 'primary', run: settings.openSettings }));
        panel.append(status);
      }
      if (settings && (!notice || settings.rows.some(row => !row.disabled))) {
        const switches = document.createElement('div'); switches.className = 'pilot-push-switches';
        for (const row of settings.rows) switches.append(settingsSwitch(row.label, row.on, row.change, row.disabled));
        panel.append(switches);
      }
      content.append(panel);
    }

    if (this.activeSection === 'AUDIO') {
      const audio = section('Audio');
      const volume = section('Volume');
      if (this.options.appShell || flightMenu) {
        audio.classList.add('pilot-settings-audio');
        const switches = section('Feedback');
        switches.append(settingsSwitch('Sound', !data.audio.muted, () => { data.audio.toggle(); hapticsManager.emit('selection'); }));
        if (data.haptics.available) switches.append(settingsSwitch('Haptics', data.haptics.enabled, () => data.haptics.toggle()));
        else switches.append(textElement('p', 'Haptics unavailable on this device.'));
        volume.classList.add('pilot-settings-volume');
        audio.replaceChildren(switches, volume);
      } else {
        audio.append(actionButton({ label: data.audio.muted ? 'Sound Off · Turn On' : 'Sound On · Turn Off', run: () => { data.audio.toggle(); hapticsManager.emit('selection'); } }));
        audio.append(actionButton({ label: data.haptics.available ? `HAPTICS: ${data.haptics.enabled ? 'ON' : 'OFF'}` : 'HAPTICS: UNAVAILABLE ON WEB', run: data.haptics.toggle, disabled: !data.haptics.available }));
      }
      for (const category of ['master', 'music', 'engine', 'combat', 'ui'] as const) {
        const row = document.createElement('label');
        row.className = 'pilot-menu-audio-row';
        const title = textElement('span', category.toUpperCase());
        const value = textElement('output', `${data.audio.levels[category]}%`);
        const slider = document.createElement('input');
        slider.type = 'range'; slider.min = '0'; slider.max = '100'; slider.step = '1';
        slider.value = String(data.audio.levels[category]);
        slider.style.setProperty('--level', value.textContent);
        slider.setAttribute('aria-label', `${category} volume`);
        slider.addEventListener('input', () => {
          const level = Number(slider.value);
          value.textContent = `${level}%`;
          slider.style.setProperty('--level', value.textContent);
          if (this.lastData) this.lastData.audio.levels[category] = level;
          data.audio.setLevel(category, level);
        });
        slider.addEventListener('change', () => hapticsManager.emit('selection'));
        row.append(title, slider, value);
        (this.options.appShell || flightMenu ? volume : audio).append(row);
      }
      content.append(audio);
    }

    if (this.activeSection === 'HELP') {
      const help = section(this.options.appShell || flightMenu ? 'FLIGHT GUIDE' : 'HELP');
      if (flightMenu || this.options.appShell) help.append(textElement('p', data.preferences.touchLayout
        ? 'Steer with the joystick. Set speed with the lever or hold Boost.'
        : 'Use the arrow keys to steer and W or S to adjust speed.', 'pilot-menu-muted'));
      else {
        help.append(textElement('p', 'See the visual guide or open Controls for the current input reference.', 'pilot-menu-muted'));
        help.append(textElement('p', 'Day and Dusk change the view, not the pilots in your city.', 'pilot-menu-muted'));
      }
      const controlGuide = actionButton({ label: 'OPEN CONTROLS', run: () => this.switchTo('CONTROLS') });
      help.append(controlGuide);
      if(data.guide.enabled && !flightMenu){
        help.append(actionButton({ label: 'OPEN VISUAL GUIDE', run: data.guide.open }));
        help.append(actionButton({ label: 'REPLAY TUTORIAL FLIGHT', run: data.guide.replay }));
      }
      if (!flightMenu && !this.options.appShell) {
        if(data.preferences.touchLayout){const touchHelp=textElement('p','', 'pilot-menu-controls');touchHelp.textContent='TOUCH: Left stick turns and changes altitude. The right lever holds IDLE, SLOW, CRUISE or FAST. Hold the separate BOOST button; release to return to your selected speed. Fire and the aim circle remain independent.';help.append(touchHelp);}
        else help.append(textElement('p','Open Controls for the full keyboard and mouse reference.','pilot-menu-controls'));
      }
      const hints = section('Gameplay hints');
      const bankRun = this.options.flightMode === 'multiplayer' && data.activities.find(item => item.type === 'bank');
      const steepTurn = data.stunts.find(item => item.type === 'invertedFlight');
      if (bankRun && steepTurn) {
        const tips = textElement('p', '', 'pilot-menu-muted');
        tips.append(textElement('strong', bankRun.name), ' · ', bankRun.detail, document.createElement('br'),
          textElement('strong', steepTurn.name), ' · ', steepTurn.how);
        hints.append(tips);
      } else hints.append(textElement('p', 'Show a tip when you first use a feature. Tips never pause your flight.', 'pilot-menu-muted'));
      if (this.options.appShell || flightMenu) hints.append(settingsSwitch('Show hints', data.hints.enabled, () => {
        data.hints.toggle(); hapticsManager.emit('selection');
      }));
      else hints.append(actionButton({ label: data.hints.enabled ? 'Hints On' : 'Hints Off', run: () => { data.hints.toggle(); hapticsManager.emit('selection'); } }));
      if (this.options.appShell || flightMenu) {
        const columns = document.createElement('div'); columns.className = 'pilot-settings-columns pilot-settings-help';
        columns.append(help, hints);
        if (this.options.appShell) columns.append(...this.legalSupportSections());
        content.append(columns);
      } else content.append(help, hints);
    }

    if (this.activeSection === 'WORLD / CITIES') {
      const world = section('WORLD / CITIES');
      world.append(
        textElement('p', `Current city: ${data.city.name}`, 'pilot-menu-muted'),
        textElement('p', 'Choose an available destination and prepare your next flight.'),
        actionButton({ label: 'CHOOSE CITY', run: data.city.changeCity, intent: 'primary' }),
      );
      if (data.intercity.routes.length) {
        for (const route of data.intercity.routes) world.append(this.createCard({
          name: route.destination,
          detail: route.distanceLabel,
          meta: 'ANY OWNED AIRCRAFT · FREE TRAVEL',
          actions: [{ label: 'SET WAYPOINT TO GATE', run: route.start, disabled: !route.available, title: route.reason }],
        }));
      }
      content.append(world);
    }

    if (this.activeSection === 'LEGAL / SUPPORT') {
      content.append(...this.legalSupportSections());
    }

    if (this.activeSection === 'DATA LICENSES') content.append(this.dataLicenses());
    if (flightMenu && this.activeSection !== 'MISSION') content.append(this.flightActions(data));
    content.scrollTop = scrollTop;
  }

  close(notify = true): void {
    if (notify && this.openState && this.options.beforeClose?.() === false) return;
    const wasOpen = this.openState;
    this.lastData?.map.unmount();
    if (this.rewardsTimer !== undefined) window.clearTimeout(this.rewardsTimer);
    this.rewardsTimer = undefined;
    if (this.rewardCountdownTimer !== undefined) window.clearInterval(this.rewardCountdownTimer);
    this.rewardCountdownTimer = undefined;
    this.openState = false;
    this.pointerActive = false;
    this.element.querySelector('.pilot-flight-pause-limit')?.remove();
    this.element.hidden = true;
    this.sectionHistory.length = 0;
    this.rewardsBackground.forEach(element => { element.inert = false; });
    this.rewardsBackground = [];
    if (notify && (wasOpen || !this.options.flightMode)) this.options.onClose?.();
    if (notify && this.rewardsReturnFocus?.isConnected) this.rewardsReturnFocus.focus({ preventScroll: true });
    this.rewardsReturnFocus = undefined;
  }

  private backOrClose(): void {
    if (this.options.appShell || this.options.flightMode) { this.close(); return; }
    const previous = this.sectionHistory.pop();
    if (!previous || !this.lastData) {
      this.close();
      return;
    }
    this.activeSection = previous;
    this.onSectionViewed?.(previous);
    this.render(this.lastData, true);
  }

  toggle(data: PilotMenuData): void {
    if (this.openState) this.close(); else this.open(data);
  }

  private createCard(item: PilotMenuActivity | PilotMenuEvent): HTMLElement {
    const card = document.createElement('div');
    card.className = 'pilot-menu-item';
    card.append(textElement('strong', item.name), textElement('p', item.detail), textElement('small', item.meta));
    if (item.actions?.length) {
      const actions = document.createElement('div');
      actions.className = 'pilot-menu-actions';
      actions.append(...item.actions.map(actionButton));
      card.append(actions);
    }
    return card;
  }

  private addMissionTerritories(card: HTMLElement, mission: PilotMenuMission, territories: readonly PilotMenuTerritory[]): void {
    if (!mission.territoryIds.length) return;
    const chips = document.createElement('div'); chips.className = 'pilot-mission-territories';
    for (const id of mission.territoryIds) {
      const territory = territories.find((entry) => entry.id === id);
      if (!territory) continue;
      const chip = document.createElement('span');
      chip.append(territoryDot(territory.name, territory.color),
        textElement('span', `${territory.name} · ${territory.contested ? 'CONTESTED' : territory.controller}`));
      chip.classList.toggle('contested', territory.contested);
      chips.append(chip);
    }
    if (chips.childElementCount) card.insertBefore(chips, card.querySelector('.pilot-menu-actions'));
  }
}
