import { cityDisplayNames } from '../../shared/city-display-names.mjs';
import { appStoreRelease } from './transport';
import { publicSponsorshipEnabled } from '../../shared/advertising-packages.mjs';
import {SkyDuelPresenceBadge} from './sky-duel-presence';
import { audioManager } from './audio-manager';
import { createContextPageTitle } from './context-page-shell';
import { createMenuCarouselCard, createMenuCarouselArtwork, positionMenuCarouselCard, installMenuCarouselSwipe } from './menu-card-carousel';
import { sponsorshipApi, type PublicSponsor } from './sponsorship-catalog';
import { createLockIcon } from './lock-icon';
import { flushSponsorMeasurements, recordSponsorMeasurement, SponsorExposureEpisode } from './sponsorship-measurement';

export type HomeHangarData = {
  pilotName: string;
  credits: number;
  aircraftName: string;
  rewardsAvailable: boolean;
  rewardsAvailableInMs?: number;
};

const skyDuelCard = '/media/multiplayer/sky-duel-card.webp';

const modeInfo = {
  Missions: [
    'Play exciting missions across cities.',
    'Complete different challenges.',
    'Improve your flying and combat skills.',
    'Unlock new missions as you progress.',
    'Earn Credits and rewards.',
    'Replay missions and beat your best.',
  ],
  'Free Fly': [
    'Fly freely at your own pace.',
    'Explore cities and landmarks.',
    'Practice takeoffs and landings.',
    'Travel between cities through portals.',
    'No enemies or missions.',
    'No time limits.',
  ],
} as const;

export const homeMultiplayerModes = [
  { id: 'sky', title: 'SKY DUEL', artwork: 'sky-duel', playable: true },
  { id: 'assault', title: 'AIR ASSAULT', artwork: 'air-assault', playable: false },
  { id: 'squad', title: 'SQUAD BATTLE', artwork: 'squad-battle', playable: false },
  { id: 'fleet', title: 'FLEET WAR', artwork: 'fleet-war', playable: false },
  { id: 'city', title: 'CITY CONTROL', artwork: 'city-control', playable: false },
] as const;
export type HomeMultiplayerMode = typeof homeMultiplayerModes[number]['id'];

type HomeHangarHandlers = {
  missions: () => void;
  explore: () => void;
  multiplayer: (mode: HomeMultiplayerMode) => void;
  store: () => void;
  sponsor: (trigger: HTMLButtonElement) => void;
  settings: () => void;
};

export class HomeHangar {
  readonly stage: HTMLElement;
  private modeIndex = 0;
  private openInfo?: { button: HTMLButtonElement; close: () => void };
  private duelPresence:SkyDuelPresenceBadge|undefined;
  private duelCard:HTMLElement|undefined;
  private duelLock?: HTMLElement;
  private modeClickBlockedUntil = 0;
  private readonly refreshModes: () => void;
  private readonly aircraft: HTMLElement;
  private readonly sponsor: HTMLButtonElement;
  private readonly houseSponsor: Node[];
  private readonly airportChaosPromo: Node[];
  private showingAirportChaosPromo = false;
  private sponsorRotationTimer: ReturnType<typeof setInterval> | undefined;
  private readonly sponsorEpisode = new SponsorExposureEpisode();
  private sponsorObserver: IntersectionObserver;
  private sponsorVisible = false;
  private sponsorImageLoaded = false;
  private measuredSponsor: PublicSponsor | null = null;
  private measurementAllowed = false;
  private measureTimer: ReturnType<typeof setTimeout> | undefined;
  private data: HomeHangarData;

  constructor(private readonly element: HTMLElement, handlers: HomeHangarHandlers, initialData: HomeHangarData,
    cardLoading: HTMLImageElement['loading'] = 'eager') {
    this.data = initialData;
    this.stage = element.querySelector<HTMLElement>('[data-home-hangar-stage]')!;
    this.aircraft = element.querySelector<HTMLElement>('[data-home-aircraft-name]')!;
    const modes = element.querySelector<HTMLElement>('[data-home-modes]')!;
    const carousel = element.querySelector<HTMLElement>('.home-hangar-contextual')!;
    carousel.classList.add('menu-card-carousel');
    carousel.tabIndex = 0;
    modes.classList.add('menu-card-carousel-track');
    const cards: HTMLElement[] = [];
    const addMode = (
      label: string, image: string, run: () => void,
      { infoTitle, multiplayer = false, locked = false }: { infoTitle?: keyof typeof modeInfo; multiplayer?: boolean; locked?: boolean },
    ): void => {
      const {card,art,copy} = createMenuCarouselCard('home-hangar-mode', '', '');
      const action = document.createElement('button');
      action.type = 'button';
      action.className = 'home-mode-action';
      art.remove();copy.remove();
      const index=cards.length;cards.push(card);
      action.setAttribute('aria-label', multiplayer ? `${label}, Multiplayer` : label);
      const visual = createMenuCarouselArtwork(image, 'home-hangar-card-image', multiplayer ? 'MULTIPLAYER' : 'SINGLE PLAYER', cardLoading);
      card.append(visual);
      if (image === skyDuelCard) {
        visual.classList.add('sky-duel-presence-host');
        this.duelPresence=new SkyDuelPresenceBadge();this.duelCard=card;
        visual.append(this.duelPresence.element);action.setAttribute('aria-describedby',this.duelPresence.element.id);
      }
      if (locked || image === skyDuelCard) {
        card.classList.add('is-locked');
        action.setAttribute('aria-disabled', 'true');
        const badge = document.createElement('span');
        badge.className = 'home-mode-lock';
        badge.setAttribute('aria-hidden', 'true');
        badge.append(createLockIcon(), ' COMING SOON');
        if (image === skyDuelCard) this.duelLock = badge;
        visual.append(badge);
      }
      card.dataset.audioManual = '';
      (infoTitle ? visual : card).append(action);
      action.addEventListener('click', () => {
        if(performance.now()<this.modeClickBlockedUntil)return;
        if (index !== this.modeIndex) {
          audioManager.playUiClick();
          this.modeIndex = index;
          this.refreshModes();
          return;
        }
        if (!card.classList.contains('is-locked')) { audioManager.playUiClick(); run(); }
      });
      if (infoTitle) {
        const back = document.createElement('div');
        back.className = 'home-mode-back';
        back.id = `home-mode-description-${index}`;
        back.inert = true;
        const heading = createContextPageTitle(infoTitle, 2);
        const list = document.createElement('ul');
        list.setAttribute('role', 'list');
        for (const line of modeInfo[infoTitle]) {
          const item = document.createElement('li');
          item.textContent = line;
          list.append(item);
        }
        back.append(heading, list);
        const info = document.createElement('button');
        info.type = 'button';
        info.className = 'home-mode-info';
        info.setAttribute('aria-label', `${infoTitle} information`);
        info.setAttribute('aria-controls', back.id);
        info.setAttribute('aria-pressed', 'false');
        info.textContent = 'i';
        const backInfo = info.cloneNode(true) as HTMLButtonElement;
        backInfo.setAttribute('aria-pressed', 'true');
        visual.append(info);
        back.append(backInfo);
        card.append(back);

        const flip = (showBack: boolean): void => {
          const transferFocus = document.activeElement === (showBack ? info : backInfo);
          visual.inert = showBack;
          back.inert = !showBack;
          card.classList.toggle('is-flipped', showBack);
          if (transferFocus) (showBack ? backInfo : info).focus({ preventScroll: true });
        };
        const toggleInfo = (): void => {
          if (performance.now() < this.modeClickBlockedUntil) return;
          audioManager.playUiClick();
          if (this.openInfo?.button === backInfo) {
            this.closeInfo();
            return;
          }
          if (this.modeIndex !== index) {
            this.modeIndex = index;
            this.refreshModes();
          }
          this.openInfo = { button: backInfo, close: () => flip(false) };
          flip(true);
          document.addEventListener('click', this.dismissInfo, true);
          document.addEventListener('focusin', this.dismissInfo, true);
        };
        info.addEventListener('click', toggleInfo);
        backInfo.addEventListener('click', toggleInfo);
      }
      modes.append(card);
    };
    addMode('Single Player', '/media/hub/missions-card.webp', handlers.missions, { infoTitle: 'Missions' });
    for (const mode of homeMultiplayerModes.filter((mode): boolean => mode.playable)) addMode(
      `${mode.title}${mode.playable ? ', 1 versus 1' : ', coming soon'}`,
      mode.id === 'sky' ? skyDuelCard : `/media/multiplayer/${mode.artwork}-card.${mode.id === 'assault' ? 'jpg' : 'png'}`,
      () => handlers.multiplayer(mode.id), { multiplayer: mode.id !== 'assault', locked: !mode.playable },
    );
    addMode(`Free Fly, Single Player, Explore ${cityDisplayNames.dallas}`, '/media/hub/free-fly-card.webp', handlers.explore, { infoTitle: 'Free Fly' });
    const previous=element.querySelector<HTMLButtonElement>('[data-home-mode-previous]')!;
    const next=element.querySelector<HTMLButtonElement>('[data-home-mode-next]')!;
    const visibleModes = () => appStoreRelease && !this.isSkyDuelEnabled() ? cards.filter(card => card !== this.duelCard) : cards;
    this.refreshModes=()=>{
      this.closeInfo();
      const visible = visibleModes();
      if (!visible.includes(cards[this.modeIndex]!)) this.modeIndex = 0;
      const selected = visible.indexOf(cards[this.modeIndex]!);
      if (appStoreRelease && this.duelCard) this.duelCard.style.display = this.isSkyDuelEnabled() ? '' : 'none';
      visible.forEach((card, index) => {
        positionMenuCarouselCard(card, index - selected);
        card.inert = Math.abs(index - selected) > 1;
      });
      previous.hidden=selected===0;next.hidden=selected===visible.length-1;
      this.syncDuelPresence();
    };
    const move = (direction: number, swiped = false) => {
      const visible = visibleModes();
      const target = visible[visible.indexOf(cards[this.modeIndex]!) + direction];
      const index = target ? cards.indexOf(target) : this.modeIndex;
      if (index === this.modeIndex) return this.closeInfo();
      this.modeIndex = index;
      this.refreshModes();
      if (swiped) audioManager.playCue('26D', { scope: 'ui' }, 'swipe');
    };
    previous.addEventListener('click',()=>move(-1));next.addEventListener('click',()=>move(1));
    installMenuCarouselSwipe(carousel,direction=>{this.modeClickBlockedUntil=performance.now()+250;move(direction, true);});
    carousel.addEventListener('keydown', event => {
      if (event.key === 'Escape') this.closeInfo();
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        move(event.key === 'ArrowLeft' ? -1 : 1);
      }
    });
    carousel.addEventListener('wheel',event=>{if(Math.abs(event.deltaX)<15&&Math.abs(event.deltaY)<15)return;event.preventDefault();if(performance.now()<this.modeClickBlockedUntil)return;this.modeClickBlockedUntil=performance.now()+250;move((Math.abs(event.deltaX)>Math.abs(event.deltaY)?event.deltaX:event.deltaY)>0?1:-1);},{passive:false});
    this.refreshModes();
    const store = element.querySelector<HTMLButtonElement>('[data-home-store]')!;
    if (appStoreRelease) {
      store.querySelector('span')!.textContent = 'COLLECTION';
      store.setAttribute('aria-label', 'Open aircraft collection');
    }
    store.addEventListener('click', handlers.store);
    const promotion = element.querySelector<HTMLTemplateElement>('[data-home-promotion]')!;
    this.sponsor = promotion.content.querySelector<HTMLButtonElement>('[data-home-sponsor]')!;
    if (!appStoreRelease && publicSponsorshipEnabled) carousel.append(this.sponsor);
    const links = document.querySelector('.brand-loading .web-policy-links');
    if (links) carousel.append(links.cloneNode(true));
    this.houseSponsor = Array.from(this.sponsor.children);
    const promoImage = document.createElement('img');
    promoImage.src = '/brand/airport-chaos-logo-transparent.avif';
    promoImage.alt = '';
    promoImage.onerror = () => { promoImage.hidden = true; };
    const promoCopy = document.createElement('span');
    promoCopy.innerHTML = '<strong>AIRPORT CHAOS</strong><small>FLY • FIGHT • EXPLORE</small>';
    this.airportChaosPromo = [promoImage, promoCopy];
    this.sponsor.addEventListener('click', () => {
      if (this.showingAirportChaosPromo) handlers.explore();
      else handlers.sponsor(this.sponsor);
    });
    element.querySelector('[data-home-settings]')!.addEventListener('click', handlers.settings);
    this.sponsorObserver = new IntersectionObserver(entries => {
      this.sponsorVisible = (entries[0]?.intersectionRatio ?? 0) >= 0.5;
      this.measureSponsor();
      this.syncSponsorRotation();
    }, { threshold: [0, 0.5, 1] });
    if (!appStoreRelease && publicSponsorshipEnabled) this.sponsorObserver.observe(this.sponsor);
    const syncVisibility = (): void => {
      if (document.hidden) this.closeInfo();
      element.classList.toggle('is-backgrounded', document.hidden);
      this.measureSponsor();this.syncDuelPresence(); this.syncSponsorRotation();
    };
    document.addEventListener('visibilitychange', syncVisibility);
    syncVisibility();
    this.renderIdentity();
  }

  isVisible(): boolean { return !this.element.hidden; }

  setSkyDuelEnabled(enabled: boolean): void {
    if (!this.duelCard || !this.duelLock) return;
    const changed = this.duelLock.hidden !== enabled;
    this.duelLock.hidden = enabled;
    this.duelCard.classList.toggle('is-locked', !enabled);
    this.duelCard.querySelector('.home-mode-action')?.setAttribute('aria-disabled', String(!enabled));
    if (appStoreRelease && changed) this.refreshModes();
    else this.syncDuelPresence();
  }

  isSkyDuelEnabled(): boolean { return this.duelLock?.hidden === true; }

  selectSkyDuel(): void {
    if (!this.duelCard?.parentElement) return;
    this.modeIndex = Array.from(this.duelCard.parentElement.children).indexOf(this.duelCard);
    this.refreshModes();
  }

  isSkyDuelSelected(): boolean {
    return this.isVisible() && (!appStoreRelease || this.isSkyDuelEnabled()) && this.duelCard?.classList.contains('is-selected') === true;
  }

  show(data: HomeHangarData): void {
    this.data = data;
    this.renderIdentity();
    this.element.hidden = false;
    this.refreshModes();
    this.measureSponsor();
    this.syncSponsorRotation();
  }

  hide(): void { this.element.hidden = true;this.closeInfo();this.syncDuelPresence(); this.measureSponsor(); this.syncSponsorRotation(); void flushSponsorMeasurements(); }

  private readonly dismissInfo = (event: Event): void => {
    if (event.target !== this.openInfo?.button) this.closeInfo();
  };

  private closeInfo(): void {
    if (!this.openInfo) return;
    document.removeEventListener('click', this.dismissInfo, true);
    document.removeEventListener('focusin', this.dismissInfo, true);
    this.openInfo.close();
    this.openInfo = undefined;
  }

  setSponsor(value: PublicSponsor | null, measurementAllowed = false): void {
    if (!publicSponsorshipEnabled) return;
    this.measuredSponsor = value;
    this.measurementAllowed = measurementAllowed;
    this.sponsorImageLoaded = false;
    this.measureSponsor();
    this.showingAirportChaosPromo = false;
    this.sponsor.classList.remove('is-sliding', 'is-airport-chaos-promo');
    this.syncSponsorRotation();
    if (!value) {
      this.sponsor.replaceChildren(...this.houseSponsor);
      this.sponsor.setAttribute('aria-label', 'Advertise in Airport Chaos');
      this.sponsor.classList.remove('is-sponsored');
      return;
    }
    const image = document.createElement('img');
    image.src = sponsorshipApi(value.logoUrl);
    image.alt = '';
    image.onload = () => { if (this.measuredSponsor === value) { this.sponsorImageLoaded = true; this.measureSponsor(); } };
    image.onerror = () => { if (this.measuredSponsor === value) this.setSponsor(null); };
    const copy = document.createElement('span');
    const label = document.createElement('small'); label.textContent = 'SPONSORED';
    const name = document.createElement('strong'); name.textContent = value.name;
    copy.append(label, name);
    if (value.tagline) { const tagline = document.createElement('em'); tagline.textContent = value.tagline; copy.append(tagline); }
    this.sponsor.replaceChildren(image, copy);
    this.sponsor.setAttribute('aria-label', `View sponsor details for ${value.name}`);
    this.sponsor.classList.add('is-sponsored');
  }

  private syncSponsorRotation(): void {
    if (this.measuredSponsor || !this.sponsorVisible || this.element.hidden || document.hidden) {
      clearInterval(this.sponsorRotationTimer);
      this.sponsorRotationTimer = undefined;
      return;
    }
    this.sponsorRotationTimer ??= setInterval(() => {
      if (this.sponsor.matches(':focus-visible, :active') ||
        (matchMedia('(hover: hover)').matches && this.sponsor.matches(':hover'))) return;
      this.showingAirportChaosPromo = !this.showingAirportChaosPromo;
      this.sponsor.classList.add('is-sliding');
      this.sponsor.classList.toggle('is-airport-chaos-promo', this.showingAirportChaosPromo);
      this.sponsor.replaceChildren(...(this.showingAirportChaosPromo ? this.airportChaosPromo : this.houseSponsor));
      this.sponsor.setAttribute('aria-label', this.showingAirportChaosPromo ? 'Play Airport Chaos Free Fly' : 'Advertise in Airport Chaos');
    }, 6000);
  }

  update(data: HomeHangarData): void {
    this.data = data;
    this.renderIdentity();
  }

  private syncDuelPresence():void {
    this.duelPresence?.setVisible(this.isSkyDuelEnabled()&&!this.element.hidden&&!document.hidden&&Boolean(this.duelCard&&!this.duelCard.classList.contains('is-hidden')));
  }

  private renderIdentity(): void {
    this.aircraft.textContent = this.data.aircraftName;
  }

  private measureSponsor(): void {
    if (this.measureTimer) clearTimeout(this.measureTimer);
    this.measureTimer = undefined;
    const sponsor = this.measuredSponsor;
    const qualifies = Boolean(sponsor && this.measurementAllowed && this.sponsorImageLoaded && this.sponsorVisible &&
      !document.hidden && !this.element.hidden);
    if (this.sponsorEpisode.update(qualifies) && sponsor) recordSponsorMeasurement({
      type: 'HUB_ESTIMATED_EXPOSURE', campaignId: sponsor.campaignId, creativeId: sponsor.creativeId,
      placementId: 'global-hub-spotlight', cityId: 'global',
    });
    if (qualifies) this.measureTimer = setTimeout(() => this.measureSponsor(), 1100);
  }
}
