import './context-page-shell.css';
import './aircraft-detail-panel.css';
import { createContextPageTitle } from './context-page-shell';
import { aircraftDefinitions, aircraftSpeedCapsMph, type AircraftType } from './aircraft';
import { FIRE_RATE_PER_SECOND } from '../../shared/protocol.mjs';
import { maxHealthForAircraft } from '../../shared/aircraft-health.mjs';

function icon(path: string): string {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
}

export function createAircraftDetailPanel(onClose?: () => void, onOpenStore?: () => void): HTMLElement {
  const panel = document.createElement('section');
  panel.className = 'store-detail-panel';
  panel.innerHTML = `
    <div class="store-detail-hangar">
      <div class="store-detail-heading">
        <span class="store-detail-rotate-hint">${icon('M20 10a8 8 0 1 0-2 8M20 4v6h-6')}Drag to rotate</span>
      </div>
      <div class="store-detail-preview"></div>
      <div class="aircraft-mode-note">
        <strong hidden>Firehawk’s normal top speed beats Nightowl’s full boost.</strong>
        All planes have equal stats in Sky Duel and multiplayer Free Fly.
      </div>
    </div>
    <div class="store-detail-specs"><div class="store-detail-stats"></div></div>`;
  const heading = panel.querySelector('.store-detail-heading')!;
  const title = createContextPageTitle('', 2);
  title.classList.add('store-detail-title');
  heading.append(title);
  panel.querySelector('.store-detail-preview')!.addEventListener('pointerdown', () => panel.classList.add('has-rotated'));
  if (onOpenStore) {
    const store = document.createElement('button');
    store.type = 'button';
    store.className = 'context-action context-action--gold store-detail-store';
    store.setAttribute('aria-label', 'Open aircraft store');
    store.textContent = 'STORE';
    store.addEventListener('click', onOpenStore);
    panel.querySelector('.store-detail-specs')!.append(store);
  }
  if (onClose) {
    const close = document.createElement('button');
    close.type = 'button'; close.className = 'store-detail-close';
    close.setAttribute('aria-label', 'Close aircraft details');
    close.innerHTML = icon('M6 6l12 12M6 18L18 6');
    close.addEventListener('click', onClose);
    heading.append(close);
  }
  return panel;
}

export function renderAircraftDetailPanel(panel: HTMLElement, type: AircraftType): void {
  panel.querySelector<HTMLElement>('.store-detail-title')!.textContent = aircraftDefinitions[type].callsign;
  panel.querySelector<HTMLElement>('.aircraft-mode-note strong')!.hidden = type !== 'fighter';
  const speed = aircraftSpeedCapsMph(aircraftDefinitions[type]);
  const stats = [
    ['MAX SPEED', speed.normal.toLocaleString('en-US'), 'MPH', 'M3 18a10 10 0 1 1 18 0H3ZM12 14l5-6M6 13h1M12 7v1'],
    ['BOOST SPEED', speed.boost.toLocaleString('en-US'), 'MPH', 'M4 12l8-8 8 8M4 20l8-8 8 8'],
    ['FIRE RATE', FIRE_RATE_PER_SECOND[type], 'shots/sec', 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM2 12h5m10 0h5M12 2v5m0 10v5'],
    ['HEALTH', maxHealthForAircraft(type), 'HP', 'M12 21L4 13C-2 7 6 0 12 7 18 0 26 7 20 13Z'],
  ] as const;
  panel.querySelector('.store-detail-stats')!.innerHTML = stats.map(([label, value, unit, path]) =>
    `<div><span>${icon(path)}${label}</span><strong>${value} <small>${unit}</small></strong></div>`,
  ).join('');
}
