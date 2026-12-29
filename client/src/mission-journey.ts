import { cityDisplayNames } from '../../shared/city-display-names.mjs';
import { audioManager } from './audio-manager';
import {showDallasJourneyCelebration} from './dallas-journey-celebration';
import { bonusRibbonMarkup } from './bonus-badge';
import { observeMissionCopyFit } from './fit-mission-copy';
import './mission-journey.css';
import './context-page-shell.css';
import { hapticsManager } from './haptics-manager';
import { createLockIcon } from './lock-icon';
import { journeyCategorySlots, journeyDisplayGroups, type JourneyChapter } from '../../shared/journey-categories.mjs';
import { missionJourneyStages, missionJourneyStatuses } from './mission-journey-model';
import { missionJourneyDetails } from './mission-journey-content';
export { missionJourneyStages } from './mission-journey-model';
export type { MissionJourneyStage } from './mission-journey-model';
type Progress = Readonly<Record<string, {
  eligible?: boolean;
  completed?: boolean;
  coinsCollected?: number;
}>>;
// Bonuses occupy a full step on the slope, even though they have no mission number.
const pathIntervals = journeyCategorySlots.length - 1;

const chapterIcons: Record<JourneyChapter['icon'], string> = {
  helmet: `<path d="M7 36V27C7-5 57-5 57 27V36L49 53 39 60H25L15 53Z" fill="url(#gold)" stroke="#fff2a6" stroke-width="2"/>
    <path d="M28 4H36V22H28Z" fill="url(#blue)"/>
    <path d="M10 24Q32 16 54 24L51 37Q48 45 38 40L32 36 26 40Q16 45 13 37Z" fill="url(#blue)" stroke="#071e3a" stroke-width="3"/>
    <path d="M17 28L30 25" stroke="white" stroke-width="3" stroke-linecap="round"/>
    <path d="M2 30H10L14 46H5ZM62 30H54L50 46H59Z" fill="url(#steel)"/>
    <path d="M23 49H41L37 56H27Z" fill="#173456"/>`,
  star: `<path d="M32 3 41 22 62 25 47 40 51 60 32 50 13 60 17 40 2 25 23 22Z" fill="url(#gold)" stroke="#fff2a6" stroke-width="3" stroke-linejoin="round"/>
    <path d="M32 33V3L41 22ZM32 33 62 25 47 40ZM32 33 51 60 32 50Z" fill="#af5300" opacity=".65"/>
    <path d="M32 33 2 25 23 22ZM32 33 13 60 17 40Z" fill="#fff8c0"/>`,
  wings: `<path d="M1 13H63L59 23H5ZM6 27H58L53 35H11ZM13 39H51L44 47H20Z" fill="url(#gold)" stroke="#ffe58a"/>
    <path d="M32 10 46 17V32Q46 46 32 55Q18 46 18 32V17Z" fill="url(#blue)" stroke="url(#gold)" stroke-width="5"/>
    <path d="M32 19 35 27 43 28 37 33 39 41 32 37 25 41 27 33 21 28 29 27Z" fill="#fff9d5"/>`,
  chevrons: `<path d="M32 1 36 9 45 10 38 16 40 24 32 20 24 24 26 16 19 10 28 9Z" fill="url(#gold)" stroke="#fff2a6"/>
    <path d="M5 39 32 25 59 39V49L32 35 5 49ZM5 54 32 40 59 54V63L32 49 5 63Z" fill="url(#gold)" stroke="#ffe58a" stroke-linejoin="round"/>`,
  crown: `<path d="M3 15 20 29 32 5 44 29 61 15 54 46H10ZM10 51H54V59H10Z" fill="url(#gold)" stroke="#fff2a6" stroke-width="2" stroke-linejoin="round"/>
    <path d="M32 21 40 32 32 43 24 32Z" fill="url(#blue)" stroke="#fff2a6" stroke-width="2"/>`,
  boss: '<path d="M5 64v-9c0-17 54-17 54 0v9" fill="url(#blue)" stroke="#d3dbe5" stroke-width="2"/><path d="m19 46 13 12 13-12-5 18H24Z" fill="url(#steel)"/><path d="m30 54 4 0 3 10H27Z" fill="url(#red)"/><path d="M17 23c-4-24 38-24 32 0l-4 22-13 9-13-9Z" fill="#dca98d" stroke="#825c50" stroke-width="1.5"/><path d="m15 23 2-15L28 2l7 5 11-2 6 12-4 9-4-12-10 3-12-5-3 14Z" fill="url(#steel)" stroke="#697c91" stroke-width="1.5"/><path d="M15 25h16v12H16ZM35 25h16l-1 12H35Z" fill="#13253e" stroke="#e9b54c" stroke-width="2"/><path d="m18 27 8 0-7 6m19-6h8l-7 6" stroke="#7bd4f6" stroke-width="2"/><path d="M31 29h4M25 44h15" stroke="#533429" stroke-width="2"/>',
};

function chapterIcon(group: JourneyChapter): string {
  const prefix = `journey-icon-${group.id}`;
  const body = chapterIcons[group.icon].replaceAll('url(#', `url(#${prefix}-`);
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><defs>
    <linearGradient id="${prefix}-gold" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="#fff9cf"/><stop offset=".22" stop-color="#ffe36c"/><stop offset=".48" stop-color="#f3b01f"/><stop offset=".64" stop-color="#fff19a"/><stop offset="1" stop-color="#a85a08"/></linearGradient>
    <linearGradient id="${prefix}-steel" x1="0" y1="0" x2=".5" y2="1"><stop stop-color="#fffdf0"/><stop offset=".28" stop-color="#d8edfa"/><stop offset=".55" stop-color="#8da9c2"/><stop offset=".7" stop-color="#edfaff"/><stop offset="1" stop-color="#486783"/></linearGradient>
    <linearGradient id="${prefix}-blue" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="#9beeff"/><stop offset=".3" stop-color="#2ba7ee"/><stop offset=".55" stop-color="#1263aa"/><stop offset="1" stop-color="#082744"/></linearGradient>
    <linearGradient id="${prefix}-red" x1="0" y1="0" x2=".6" y2="1"><stop stop-color="#ffb196"/><stop offset=".3" stop-color="#f64443"/><stop offset=".7" stop-color="#c6162e"/><stop offset="1" stop-color="#750b20"/></linearGradient>
  </defs>${body}</svg>`;
}

export class MissionJourney {
  readonly headerContent: HTMLElement;
  private readonly detail: HTMLElement;
  private readonly viewport: HTMLElement;
  private readonly scrollPosition: HTMLInputElement;
  private readonly stageButtons = new Map<number, HTMLButtonElement>();
  private readonly groups = new Map<string, HTMLElement>();
  private progress: Progress = {};
  private selectedStage = 1;
  private currentMission = 1;
  private signInRequired = false;
  private cityLocked = false;
  private userSelected = false;
  private drag: {
    id: number;
    x: number;
    scroll: number;
    moved: boolean;
  } | null = null;
  private suppressTap = false;
  private celebrationTimer = 0;
  private guidance?: AbortController;
  private stopDallasCelebration:(()=>void)|undefined;
  constructor(private readonly element: HTMLElement, onPlayMission: () => void, _onPanelOpen: () => void, _onPanelClose: () => void) {
    element.classList.add('mission-journey');
    element.setAttribute('aria-label', `${cityDisplayNames.dallas} Mission Journey`);
    element.innerHTML = `<div class="mission-journey-viewport" tabindex="0" aria-label="${cityDisplayNames.dallas} missions, swipe or use arrow keys"><div class="mission-journey-track"></div></div>
    <input type="range" class="mission-journey-scroll-position" aria-label="Scroll missions" min="0" max="1000" step="1" value="0">
    <div class="mission-journey-detail" aria-label="Selected mission details" aria-live="polite">
    <div class="mission-journey-detail-copy"><span class="mission-journey-detail-heading"><span data-mission-index>MISSION 01</span><span data-mission-bonus hidden>${bonusRibbonMarkup}</span></span><strong data-mission-title></strong><p data-mission-objective></p></div>
    <div class="mission-journey-detail-facts">
     <div class="mission-journey-reward" data-mission-reward><img src="/media/hub/credits.avif" alt="" aria-hidden="true"><span data-mission-reward-label>REWARD</span><strong data-mission-reward-amount></strong></div>
     <div class="mission-journey-time" data-mission-time><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/></svg><span>TIME LIMIT</span><strong data-mission-time-value></strong></div>
    </div>
    <button type="button" class="context-action context-action--gold mission-journey-play" data-mission-play disabled>PLAY MISSION ▶</button>
   </div>`;
    this.headerContent = document.createElement('span');
    this.headerContent.className = 'mission-journey-header-copy';
    this.headerContent.textContent = `${cityDisplayNames.dallas.toUpperCase()}·MISSION`;
    this.detail = element.querySelector('.mission-journey-detail')!;
    this.viewport = element.querySelector('.mission-journey-viewport')!;
    this.scrollPosition = element.querySelector('.mission-journey-scroll-position')!;
    this.scrollPosition.addEventListener('input', () => {
      this.viewport.scrollLeft = Number(this.scrollPosition.value) / 1000 * Math.max(0, this.viewport.scrollWidth - this.viewport.clientWidth);
    });
    this.viewport.addEventListener('scroll', () => this.updateScrollPosition(), { passive: true });
    observeMissionCopyFit(this.detail.querySelector<HTMLElement>('.mission-journey-detail-copy')!, '[data-mission-title]', '[data-mission-objective]');
    const track = element.querySelector<HTMLElement>('.mission-journey-track')!;
    for (const group of journeyDisplayGroups)
      this.renderGroup(track, group);
    const resize = new ResizeObserver(() => this.updateScrollPosition());
    resize.observe(this.viewport);
    resize.observe(track);
    this.viewport.addEventListener('wheel', event => {
      if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY))
        return;
      const multiplier = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? this.viewport.clientWidth : 1;
      const before = this.viewport.scrollLeft;
      this.viewport.scrollLeft += event.deltaY * multiplier;
      if (this.viewport.scrollLeft !== before)
        event.preventDefault();
    }, { passive: false });
    this.viewport.addEventListener('pointerdown', event => {
      if (event.pointerType !== 'mouse' || event.button !== 0)
        return;
      this.drag = { id: event.pointerId, x: event.clientX, scroll: this.viewport.scrollLeft, moved: false };
    });
    this.viewport.addEventListener('pointermove', event => {
      const drag = this.drag;
      if (!drag || drag.id !== event.pointerId)
        return;
      if (Math.abs(event.clientX - drag.x) > 8)
        drag.moved = true;
      if (drag.moved) {
        this.viewport.setPointerCapture(event.pointerId);
        this.viewport.scrollLeft = drag.scroll - (event.clientX - drag.x);
        event.preventDefault();
      }
    });
    this.viewport.addEventListener('pointerup', () => { this.suppressTap = Boolean(this.drag?.moved); this.drag = null; window.setTimeout(() => { this.suppressTap = false; }, 0); });
    this.viewport.addEventListener('pointercancel', () => { this.drag = null; });
    this.viewport.addEventListener('click', event => { if (this.suppressTap) {
      event.preventDefault();
      event.stopPropagation();
    } }, true);
    this.viewport.addEventListener('keydown', event => {
      if (event.target === this.viewport)
        this.handleNodeKeydown(event, this.selectedStage);
    });
    element.querySelector<HTMLButtonElement>('[data-mission-play]')!.addEventListener('click', () => {
      const stage = missionJourneyStages[this.selectedStage - 1];
      if (element.querySelector<HTMLButtonElement>('[data-mission-play]')!.disabled || stage?.implementation !== 'playable')
        return;
      hapticsManager.emit('confirmation');
      onPlayMission();
    });
    this.renderProgress();
  }
  private renderGroup(track: HTMLElement, group: JourneyChapter): void {
    const section = document.createElement('section');
    section.className = 'mission-journey-category';
    section.dataset.category = group.id;
    section.style.setProperty('--category-color', group.color);
    section.setAttribute('aria-label', group.label);
    const stages = missionJourneyStages.filter(stage => stage.groupId === group.id);
    const first = stages[0]!;
    const pathPosition = (index: number) => String((first.number - 1 + index) / pathIntervals);
    section.style.setProperty('--journey-position', pathPosition((stages.length - 1) / 2));
    const row = document.createElement('div');
    row.className = 'mission-journey-category-nodes';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', group.label);
    for (const [index, stage] of stages.entries()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.style.setProperty('--journey-position', pathPosition(index));
      button.className = 'mission-journey-node is-locked';
      button.dataset.stage = String(stage.number);
      button.dataset.missionId = stage.id;
      const marker = stage.kind === 'bonus' ? '<img class="mission-journey-credit-coin" src="/media/missions/credit-coin.webp" alt="" aria-hidden="true">' : stage.missionNumber;
      button.innerHTML = `<span class="mission-journey-number">${marker}</span><span class="mission-journey-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m4.5 12 5 5 10-10" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`;
      if (stage.kind === 'bonus')
        button.classList.add('is-bonus');
      const lock = document.createElement('span');
      lock.className = 'mission-journey-lock';
      lock.setAttribute('aria-hidden', 'true');
      lock.append(createLockIcon());
      button.append(lock);
      button.dataset.audioManual = '';
      button.addEventListener('click', () => this.select(stage.number, true));
      button.addEventListener('keydown', event => this.handleNodeKeydown(event, stage.number));
      row.append(button);
      this.stageButtons.set(stage.number, button);
    }
    const label = document.createElement('div');
    label.className = 'mission-journey-category-label';
    label.innerHTML = `<span class="mission-journey-category-icon">${chapterIcon(group)}</span><strong>${group.label}</strong>`;
    section.classList.toggle('is-bonus-group', stages.every(stage => stage.kind === 'bonus'));
    section.classList.toggle('is-boss-group', stages[0]?.kind === 'boss');
    label.addEventListener('click', event => {
      if ((event.target as HTMLElement).closest('button')) return;
      const stage = stages.find(stage => this.progress[stage.id]?.eligible && !this.progress[stage.id]?.completed) ?? stages[0];
      if (stage) this.select(stage.number, true);
    });
    section.append(label, row);
    track.append(section);
    this.groups.set(group.id, section);
  }
  private updateScrollPosition(): void {
    const width = this.viewport.scrollWidth;
    const visible = this.viewport.clientWidth;
    const overflow = Math.max(0, width - visible);
    this.scrollPosition.disabled = overflow === 0;
    this.scrollPosition.value = String(overflow ? Math.round(this.viewport.scrollLeft / overflow * 1000) : 0);
    this.scrollPosition.style.setProperty('--journey-scroll-thumb', `${width ? Math.max(8, Math.min(100, visible / width * 100)) : 100}%`);
  }
  get isOpen(): boolean { return !this.element.hidden; }
  get isPanelOpen(): boolean { return false; }
  get selectedMissionNumber(): number | null { return missionJourneyStages[this.selectedStage - 1]!.missionNumber; }
  get selectedMissionId(): string | undefined { return missionJourneyStages[this.selectedStage - 1]?.id; }
  get isBonusReplay(): boolean {
    const stage = missionJourneyStages[this.selectedStage - 1];
    return stage?.kind === 'bonus' && this.progress[stage.id]?.completed === true;
  }
  setSignInRequired(required: boolean): void { this.signInRequired = required; this.renderProgress(); }
  setCityLocked(locked: boolean): void { this.cityLocked = locked; this.renderProgress(); }
  setProgress(progress: Progress): void {
    const previousStage = this.selectedStage;
    this.progress = progress;
    this.renderProgress();
    if (this.isOpen && previousStage !== this.selectedStage)
      this.revealMission(this.selectedStage, false);
  }
  private completedStages(): readonly boolean[] { return missionJourneyStages.map(stage => !this.cityLocked && this.progress[stage.id]?.completed === true); }
  private renderProgress(): void {
    const completed = this.completedStages();
    const state = missionJourneyStatuses(completed, missionJourneyStages.map(stage => !this.cityLocked && this.progress[stage.id]?.eligible === true), !this.cityLocked && this.signInRequired);
    this.currentMission = state.currentMission;
    if (!this.userSelected)
      this.selectedStage = this.currentMission || 1;
    const selected = missionJourneyStages[this.selectedStage - 1]!;
    for (const stage of missionJourneyStages) {
      const button = this.stageButtons.get(stage.number)!;
      const status = state.statuses[stage.number - 1]!;
      for (const name of ['locked', 'completed', 'current', 'available'] as const)
        button.classList.toggle(`is-${name}`, status === name);
      button.classList.toggle('is-placeholder', stage.implementation === 'placeholder');
      button.classList.toggle('is-selected', stage.number === this.selectedStage);
      button.setAttribute('aria-pressed', String(stage.number === this.selectedStage));
      const label = this.groups.get(stage.groupId)!.getAttribute('aria-label');
      const name = stage.kind === 'bonus' ? 'bonus round' : `mission ${stage.missionNumber}`;
      button.setAttribute('aria-label', `${label}, ${name}, ${stage.title}, ${stage.implementation === 'placeholder' ? 'Coming Soon' : status === 'completed' ? 'completed, select to replay' : status === 'locked' ? 'locked, view details' : status}`);
    }
    for (const [id, group] of this.groups) {
      group.classList.toggle('is-selected', selected.groupId === id);
    }
    this.renderDetails();
    this.updateScrollPosition();
  }
  private handleNodeKeydown(event: KeyboardEvent, number: number): void {
    const index = number - 1;
    const direction = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (!direction && event.key !== 'Home' && event.key !== 'End')
      return;
    event.preventDefault();
    const next = event.key === 'Home' ? missionJourneyStages[0] : event.key === 'End' ? missionJourneyStages.at(-1) : missionJourneyStages[index + direction];
    if (next) {
      this.select(next.number, true);
      this.stageButtons.get(next.number)?.focus({ preventScroll: true });
    }
  }
  private revealMission(number: number, smooth: boolean): void {
    const button = this.stageButtons.get(number);
    if (!button)
      return;
    const target = button.getBoundingClientRect(), view = this.viewport.getBoundingClientRect();
    this.viewport.scrollTo({ left: this.viewport.scrollLeft + target.left - view.left - view.width * .5 + target.width * .5, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' });
  }
  restoreSelection(id: string | null): void {
    const stage = missionJourneyStages.find(item => item.id === id);
    if (!stage) return;
    this.userSelected = true;
    this.select(stage.number);
    this.revealMission(stage.number, false);
  }
  private select(number: number, userSelected = false): void {
    if (!missionJourneyStages[number - 1])
      return;
    this.selectedStage = number;
    if (userSelected) {
      audioManager.playUiClick();
      this.userSelected = true;
      hapticsManager.emit('selection');
    }
    this.renderProgress();
    if (userSelected)
      this.revealMission(number, true);
  }
  show(_panelOpen = false): void {
    if (!this.isOpen) {
      this.userSelected = false;
    }
    this.element.hidden = false;
    this.renderProgress();
    this.revealMission(this.selectedStage, false);
  }
  hide(): void {
    this.guidance?.abort();
    this.stopDallasCelebration?.();this.stopDallasCelebration=undefined;
    this.element.hidden = true;
    if (this.celebrationTimer) window.clearTimeout(this.celebrationTimer);
    this.celebrationTimer = 0;
    for (const button of this.stageButtons.values()) button.classList.remove('is-newly-completed');
  }
  closePanel(): void { }
  celebrateCompletion(number: number, collectCredits?: (source: DOMRect) => number, guide?: (signal: AbortSignal) => Promise<void>): void {
    const stage = missionJourneyStages[number - 1];
    if (!stage || !this.progress[stage.id]?.completed || !this.isOpen)
      return;
    this.userSelected = true;
    this.selectedStage = number;
    this.renderProgress();
    this.revealMission(number, false);
    const creditFlightMs = collectCredits?.(this.detail.querySelector<HTMLElement>('[data-mission-reward]')!.getBoundingClientRect()) ?? 0;
    const button = this.stageButtons.get(number)!;
    button.classList.add('is-newly-completed');
    if (this.celebrationTimer)
      window.clearTimeout(this.celebrationTimer);
    this.guidance?.abort();
    let afterCelebration: (() => void) | undefined;
    if (guide) {
      const controller = this.guidance = new AbortController();
      const { signal } = controller;
      const cancel = () => controller.abort();
      for (const event of ['pointerdown', 'keydown', 'popstate', 'pagehide'])
        window.addEventListener(event, cancel, { capture: true, signal });
      afterCelebration = () => { if (!signal.aborted) void guide(signal).finally(cancel); };
    }
    this.celebrationTimer = window.setTimeout(() => {
      button.classList.remove('is-newly-completed');
      if (stage.id === journeyCategorySlots.at(-1)?.id && journeyCategorySlots.every(step => this.progress[step.id]?.completed)) {
        this.stopDallasCelebration?.();
        this.stopDallasCelebration = showDallasJourneyCelebration(afterCelebration);
        afterCelebration = undefined;
      }
      const next = missionJourneyStages[this.currentMission - 1];
      if (next && this.selectedStage === number) {
        this.select(next.number);
        this.revealMission(next.number, true);
      }
      this.celebrationTimer = 0;
      afterCelebration?.();
    }, Math.max(650, creditFlightMs));
  }

  private renderDetails(): void {
    const stage = missionJourneyStages[this.selectedStage - 1]!;
    const card = missionJourneyDetails.find(card => card.id === stage.missionId);
    const completed = !this.cityLocked && this.progress[stage.id]?.completed === true;
    const eligible = !this.cityLocked && this.progress[stage.id]?.eligible === true;
    const signInRequired = !this.cityLocked && this.signInRequired && stage.kind === 'main' && stage.missionNumber === 1;
    const placeholder = stage.implementation === 'placeholder';
    this.detail.classList.remove('is-placeholder');
    this.detail.querySelector<HTMLElement>('[data-mission-bonus]')!.hidden = stage.kind !== 'bonus';
    this.detail.querySelector<HTMLElement>('[data-mission-index]')!.textContent = stage.kind === 'bonus' ? 'BONUS ROUND' : `MISSION ${String(stage.missionNumber).padStart(2, '0')}`;
    this.detail.querySelector<HTMLElement>('[data-mission-title]')!.textContent = placeholder ? 'COMING SOON' : card!.title;
    const objective = this.detail.querySelector<HTMLElement>('[data-mission-objective]')!;
    objective.replaceChildren();
    if (card) {
      const list = document.createElement('span');
      list.className = 'mission-journey-instructions';
      list.setAttribute('role', 'list');
      for (const line of card.description.split('\n')) {
        const item = document.createElement('span');
        item.setAttribute('role', 'listitem');
        item.textContent = line;
        list.append(item);
      }
      objective.append(list);
    }
    this.detail.querySelector<HTMLElement>('.mission-journey-detail-facts')!.hidden = false;
    const reward = this.detail.querySelector<HTMLElement>('[data-mission-reward]')!;
    reward.hidden = false;
    this.detail.querySelector<HTMLElement>('[data-mission-time]')!.hidden = false;
    const coinHunt = stage.kind === 'bonus';
    const collected = completed && coinHunt ? this.progress[stage.id]?.coinsCollected : undefined;
    const rewardLabel = placeholder ? 'REWARD' : coinHunt ? completed ? collected === undefined ? 'REPLAY REWARD' : 'CREDITS COLLECTED' : 'UP TO' : completed ? 'REWARD CLAIMED' : 'REWARD';
    const rewardAmount = placeholder ? '—' : (coinHunt && completed ? collected ?? 0 : card!.rewardCredits).toLocaleString();
    this.detail.querySelector<HTMLElement>('[data-mission-reward-label]')!.textContent = rewardLabel;
    this.detail.querySelector<HTMLElement>('[data-mission-reward-amount]')!.textContent = rewardAmount;
    reward.setAttribute('aria-label', placeholder ? 'Reward not announced' : `${rewardAmount} Credits${completed ? ', claimed; replay reward: 0 Credits' : ''}`);
    this.detail.querySelector<HTMLElement>('[data-mission-time-value]')!.textContent = placeholder ? '—' : card!.timeLimit;
    const play = this.detail.querySelector<HTMLButtonElement>('[data-mission-play]')!;
    play.disabled = placeholder || this.cityLocked || (!completed && !eligible && !signInRequired);
    play.hidden = false;
    play.textContent = placeholder ? 'COMING SOON' : play.disabled ? 'LOCKED' : completed ? 'REPLAY MISSION ▶' : signInRequired ? 'SIGN IN TO PLAY ▶' : 'PLAY MISSION ▶';
    this.detail.classList.toggle('is-locked', play.disabled && !placeholder);
  }
}
