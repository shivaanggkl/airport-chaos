import { compatibleDialog } from './ios-compatibility';
import { apiFetch, appStoreRelease, iosEnrollmentAllowed } from './transport';
import { legalConfig } from '../../shared/legal-config.mjs';
import { cityDisplayNames } from '../../shared/city-display-names.mjs';
import './advertise-page.css';
import { advertisingPackages, advertisingPackage, advertisingEmailWaitlistConsent, type AdvertisingPackage } from '../../shared/advertising-packages.mjs';
import { legalPolicyHref } from './brand';
import { registerUiBackLayer, uiBackPriority } from './ui-back-navigation';
import { createContextPageTitle } from './context-page-shell';
import { getSponsorCatalog, sponsorshipApi, type PublicSponsor } from './sponsorship-catalog';
import { recordSponsorMeasurement, setSponsorMeasurementCatalog } from './sponsorship-measurement';

export type BusinessRoute = 'advertise' | 'sponsors' | 'details';
type Options = { route: BusinessRoute; sponsorId?: string; detailIntentSource?: 'HUB'; onNavigate: (route: BusinessRoute, sponsorId?: string) => void; onClose: () => void; embeddedHeader?: boolean; onRouteChange?: (route: BusinessRoute) => void };
const email = legalConfig.supportEmail;
const packageName = (item: AdvertisingPackage) =>
  appStoreRelease && item.id === 'DALLAS_NETWORK' ? 'Dallas Network' : item.name;

function waitlist(init: RequestInit) {
  const url = sponsorshipApi('/api/sponsorship/waitlist');
  if (!appStoreRelease) return fetch(url, init);
  if (!iosEnrollmentAllowed()) return Promise.reject(new Error('Waitlist unavailable'));
  return apiFetch(url, init);
}

export function mountAdvertiseExperience(root: HTMLElement, options: Options): { setRoute: (route: BusinessRoute, sponsorId?: string) => void; destroy: () => void } {
  const originalTitle = document.title;
  root.classList.add('advertise-app');
  root.innerHTML = `
    <header class="adp-topbar" ${options.embeddedHeader ? 'hidden' : ''}>
      <button class="adp-back" type="button" data-back aria-label="Go back"></button>
      <div data-page-title></div>
      <a class="adp-brand" href="/" aria-label="Airport Chaos home">AIRPORT CHAOS</a>
    </header>
    <main class="adp-main" data-advertise-view>
      <section class="adp-cards" aria-label="Advertising packages">
        ${advertisingPackages.map(item => {
          const hub = item.id === 'HUB_SPOTLIGHT';
          return `<article class="adp-card adp-panel" aria-labelledby="adp-${item.id}">
            <div class="adp-preview">
              ${hub
                ? '<img class="adp-hub-banner" src="/media/advertise/hub-current.jpg" alt="Sponsor banner below the Pilot Hub game cards" />'
                : `<img src="/media/advertise/firehawk-rooftop.jpg" alt="Rooftop billboard in ${cityDisplayNames.dallas}" />`}
              <span class="adp-package-status">COMING SOON</span>
              <button class="adp-info" type="button" data-info="${item.id}" aria-label="${packageName(item)} information" aria-haspopup="dialog"><span>i</span></button>
            </div>
            <div class="adp-summary">
              <div>
                <h2 id="adp-${item.id}">${packageName(item)}</h2>
                <p>${hub ? 'Exclusive Pilot Hub banner' : 'Multiple city placements'}</p>
              </div>
              <p class="adp-price"><strong>$${item.plannedUsd}</strong> ${item.durationDays} days</p>
            </div>
            <button class="adp-button context-action context-action--gold" type="button" data-package="${item.id}"
              aria-label="Join the ${packageName(item)} waitlist" aria-haspopup="dialog">JOIN WAITLIST</button>
          </article>`;
        }).join('')}
      </section>
      <footer class="adp-footer">
        <small>${legalConfig.legalEntityName} · Introductory prices may change.</small>
        <nav aria-label="Advertising links">
          <button type="button" data-sponsors hidden>Sponsors</button>
          <a href="mailto:${email}?subject=Airport%20Chaos%20Sponsorship">Contact Us</a>
          <a href="${legalPolicyHref(legalConfig.policyRoutes.privacy)}" target="_blank" rel="noopener noreferrer">Privacy</a>
          <a href="${legalPolicyHref(legalConfig.policyRoutes.terms)}" target="_blank" rel="noopener noreferrer">Terms</a>
        </nav>
      </footer>
    </main>
    <dialog class="adp-dialog adp-panel" aria-labelledby="adp-dialog-title">
      <header><button type="button" class="adp-close" data-close aria-label="Close">×</button></header>
      <section class="adp-content" data-package-details hidden>
        <p data-pricing></p>
        <p data-coverage></p>
        <p>Join the free waitlist to hear when advertising opens. Joining does not reserve a spot.</p>
        <button class="adp-button context-action context-action--gold" type="button" data-to-form>JOIN WAITLIST</button>
      </section>
      <form class="adp-content" data-form novalidate hidden>
        <input type="hidden" name="packageId" value="" />
        <p data-package-context></p>
        <label class="adp-email-label">Email<input name="workEmail" type="email" autocomplete="email" required maxlength="254" placeholder="you@example.com" /></label>
        ${appStoreRelease ? '<label class="adp-email-consent"><input type="checkbox" required /> I agree to receive the requested availability email.</label>' : ''}
        <p class="adp-privacy-note">${advertisingEmailWaitlistConsent} <a href="${legalPolicyHref(legalConfig.policyRoutes.privacy)}" target="_blank" rel="noopener noreferrer">Privacy Notice</a></p>
        <p class="adp-form-status" role="status" aria-live="polite" data-status></p>
        <button class="adp-button context-action context-action--gold" type="submit" disabled data-submit>JOIN WAITLIST</button>
        <div class="adp-fallback" data-fallback hidden>
          <a href="mailto:${email}?subject=Airport%20Chaos%20Sponsorship">Email us</a>
          <button type="button" data-copy>Copy email</button>
          <span role="status" data-copy-status></span>
        </div>
      </form>
    </dialog>
    <main class="adp-directory" data-sponsors-view hidden><section class="adp-directory-panel"><span class="adp-eyebrow">AIRPORT CHAOS · ${legalConfig.legalEntityName}</span><h1>OUR SPONSORS</h1><div data-sponsor-list><p>Sponsors will appear here soon.</p></div><button class="adp-button context-action context-action--gold" type="button" data-become>JOIN WAITLIST</button></section></main>
    <main class="adp-directory" data-details-view hidden><section class="adp-directory-panel adp-sponsor-details"><span class="adp-eyebrow">SPONSORED · AIRPORT CHAOS · ${legalConfig.legalEntityName}</span><img data-detail-logo alt="" hidden /><h1 data-detail-name>Checking sponsor…</h1><small>Visiting this sponsor opens an external site.</small><p data-detail-description></p><a class="adp-button context-action context-action--blue" data-detail-website hidden target="_blank" rel="noopener noreferrer">VISIT WEBSITE</a><button class="adp-button context-action context-action--blue" type="button" data-report-toggle hidden>REPORT SPONSOR AD</button><form data-report-form hidden><label>Reason<select name="reason" required><option value="INAPPROPRIATE">Inappropriate content</option><option value="MISLEADING">Misleading advertisement</option><option value="OFFENSIVE">Offensive content</option><option value="SUSPICIOUS_WEBSITE">Broken or suspicious website</option><option value="OTHER">Other concern</option></select></label><label>Optional details<textarea name="description" maxlength="300" rows="3"></textarea></label><button class="adp-button context-action context-action--gold" type="submit">SEND REPORT</button><p data-report-status role="status" aria-live="polite"></p></form><button class="adp-button context-action context-action--blue" type="button" data-detail-back>CLOSE DETAILS</button></section></main>`;

  root.dataset.header = options.embeddedHeader ? 'shared' : 'public';
  const pageTitle = createContextPageTitle('ADVERTISE', 2);
  root.querySelector('[data-page-title]')!.append(pageTitle);
  const sponsorsButton = root.querySelector<HTMLButtonElement>('[data-sponsors]')!;
  const advertiseView = root.querySelector<HTMLElement>('[data-advertise-view]')!;
  const sponsorsView = root.querySelector<HTMLElement>('[data-sponsors-view]')!;
  const detailsView = root.querySelector<HTMLElement>('[data-details-view]')!;
  const list = root.querySelector<HTMLElement>('[data-sponsor-list]')!;
  const detailLogo = root.querySelector<HTMLImageElement>('[data-detail-logo]')!;
  const detailName = root.querySelector<HTMLElement>('[data-detail-name]')!;
  const detailDescription = root.querySelector<HTMLElement>('[data-detail-description]')!;
  const detailWebsite = root.querySelector<HTMLAnchorElement>('[data-detail-website]')!;
  const reportToggle = root.querySelector<HTMLButtonElement>('[data-report-toggle]')!;
  const reportForm = root.querySelector<HTMLFormElement>('[data-report-form]')!;
  const reportStatus = root.querySelector<HTMLElement>('[data-report-status]')!;
  const form = root.querySelector<HTMLFormElement>('[data-form]')!;
  const status = root.querySelector<HTMLElement>('[data-status]')!;
  const submit = root.querySelector<HTMLButtonElement>('[data-submit]')!;
  const dialog = compatibleDialog(root.querySelector<HTMLDialogElement>('.adp-dialog')!);
  const dialogTitle = createContextPageTitle('', 2);
  dialogTitle.id = 'adp-dialog-title';
  dialog.querySelector('header')!.prepend(dialogTitle);
  const closeButton = dialog.querySelector<HTMLButtonElement>('[data-close]')!;
  const details = dialog.querySelector<HTMLElement>('[data-package-details]')!;
  const coverage = details.querySelector<HTMLElement>('[data-coverage]')!;
  const pricing = details.querySelector<HTMLElement>('[data-pricing]')!;
  const fallback = form.querySelector<HTMLElement>('[data-fallback]')!;
  const copyStatus = fallback.querySelector<HTMLElement>('[data-copy-status]')!;
  const unregisterBack = registerUiBackLayer({
    id: 'advertise-dialog', priority: uiBackPriority.blockingModal,
    isActive: () => dialog.open, close: () => dialog.close(),
  });
  const packageSelect = form.elements.namedItem('packageId') as HTMLInputElement;
  const packageContext = root.querySelector<HTMLElement>('[data-package-context]')!;
  let route = options.route;
  let selectedSponsor: PublicSponsor | undefined;
  let detailReturnSponsorId: string | undefined;
  let pendingDetailIntent: 'HUB' | 'DIRECTORY' | undefined = options.detailIntentSource;
  let routeGeneration = 0;
  let validityTimer: ReturnType<typeof setTimeout> | undefined;
  let activeSponsorId = options.sponsorId;
  let available: boolean | undefined;
  let selectedPackage: AdvertisingPackage | undefined;
  let signupVersion = 0;
  const setStatus = (message: string, state = 'ready') => {
    status.textContent = message;
    status.dataset.state = state;
    submit.disabled = !available || state === 'submitting';
    if (state === 'success') submit.textContent = 'DONE';
    else if (state === 'submitting') submit.textContent = 'SENDING…';
    else submit.textContent = state === 'error' && available ? 'TRY AGAIN' : 'JOIN WAITLIST';
    fallback.hidden = state !== 'error' && state !== 'rate-limited';
  };
  const showAvailability = () => {
    if (available === undefined) setStatus('Checking waitlist availability…');
    else if (available) setStatus('');
    else setStatus('Online waitlist signup is currently unavailable. Please email us.', 'error');
  };
  const showPackage = (item?: AdvertisingPackage, view: 'info' | 'join' = 'join') => {
    if (route !== 'advertise') options.onNavigate('advertise');
    signupVersion++;
    selectedPackage = item;
    details.hidden = view !== 'info';
    form.hidden = view !== 'join';
    if (view === 'info' && item) {
      dialogTitle.textContent = packageName(item);
      coverage.textContent = item.id === 'HUB_SPOTLIGHT'
        ? 'Show your brand on one exclusive banner below the game cards in the Pilot Hub.'
        : `Your ad could appear on airport signs, billboards, buildings, sky banners and blimps in ${cityDisplayNames.dallas}. Locations are subject to approval.`;
      pricing.textContent = `$${item.plannedUsd} for ${item.durationDays} days · Planned introductory price`;
    } else {
      dialogTitle.textContent = 'Join waitlist';
      form.reset();
      packageSelect.value = item?.id ?? '';
      packageContext.textContent = item ? `We’ll email you when ${packageName(item)} opens.` : 'We’ll email you when advertising opens.';
      copyStatus.textContent = '';
      showAvailability();
    }
    if (!dialog.open) dialog.showModal();
    else closeButton.focus({ preventScroll: true });
    dialog.scrollTop = 0;
  };
  const showApprovedSponsors = async (generation: number) => {
    sponsorsButton.hidden = true;
    const catalog = await getSponsorCatalog(true);
    if (generation !== routeGeneration || route !== 'advertise') return;
    setSponsorMeasurementCatalog(catalog);
    if (!catalog.sponsors.length) return;
    sponsorsButton.hidden = false;
    validityTimer = setTimeout(() => { sponsorsButton.hidden = true; }, catalog.maxAgeMs);
  };
  const showDirectory = async (generation: number) => {
    const catalog = await getSponsorCatalog(true);
    if (generation !== routeGeneration || route !== 'sponsors') return;
    setSponsorMeasurementCatalog(catalog);
    list.replaceChildren();
    if (!catalog.sponsors.length) { const p = document.createElement('p'); p.textContent = 'Sponsors will appear here soon.'; list.append(p); return; }
    for (const sponsor of [...catalog.sponsors].sort((a, b) => a.name.localeCompare(b.name))) {
      const card = document.createElement('article'); card.className = 'adp-sponsor-card';
      const image = document.createElement('img'); image.src = sponsorshipApi(sponsor.logoUrl); image.alt = '';
      image.onerror = () => { card.remove(); if (!list.children.length) { const p = document.createElement('p'); p.textContent = 'Sponsors will appear here soon.'; list.append(p); } };
      const body = document.createElement('div');
      const label = document.createElement('small'); label.textContent = 'SPONSORED';
      const name = document.createElement('h2'); name.textContent = sponsor.name;
      const description = document.createElement('p'); description.textContent = sponsor.description;
      const button = document.createElement('button'); button.type = 'button'; button.className = 'adp-button context-action context-action--blue'; button.textContent = 'VIEW DETAILS';
      button.dataset.sponsorId = sponsor.advertiserId;
      button.addEventListener('click', () => { detailReturnSponsorId = sponsor.advertiserId; pendingDetailIntent = 'DIRECTORY'; options.onNavigate('details', sponsor.advertiserId); });
      body.append(label, name, description, button); card.append(image, body); list.append(card);
    }
    if (detailReturnSponsorId) {
      list.querySelector<HTMLButtonElement>(`[data-sponsor-id="${detailReturnSponsorId}"]`)?.focus();
      detailReturnSponsorId = undefined;
    }
    validityTimer = setTimeout(() => { if (route === 'sponsors') { list.replaceChildren(); const p = document.createElement('p'); p.textContent = 'Sponsors will appear here soon.'; list.append(p); } }, catalog.maxAgeMs);
  };
  const showDetails = async (sponsorId: string | undefined, generation: number) => {
    selectedSponsor = undefined;
    detailLogo.hidden = true; detailWebsite.hidden = true; detailWebsite.removeAttribute('href'); reportToggle.hidden = true; reportForm.hidden = true;
    detailName.textContent = 'Checking sponsor…'; detailDescription.textContent = ''; reportStatus.textContent = '';
    const catalog = await getSponsorCatalog(true);
    if (generation !== routeGeneration || route !== 'details') return;
    setSponsorMeasurementCatalog(catalog);
    const sponsor = catalog.sponsors.find(item => item.advertiserId === sponsorId) ?? (catalog.hub?.advertiserId === sponsorId ? catalog.hub : undefined);
    if (!sponsor) { detailName.textContent = 'Sponsor unavailable'; detailDescription.textContent = 'There is no active sponsor to show.'; return; }
    selectedSponsor = sponsor;
    if (pendingDetailIntent) {
      const source = pendingDetailIntent; pendingDetailIntent = undefined;
      recordSponsorMeasurement({ type: 'SPONSOR_DETAILS_OPEN', campaignId: sponsor.campaignId, creativeId: sponsor.creativeId,
        placementId: source === 'HUB' ? 'global-hub-spotlight' : 'global-sponsors-directory', cityId: 'global', source });
    }
    detailLogo.src = sponsorshipApi(sponsor.logoUrl); detailLogo.hidden = false;
    detailLogo.onerror = () => { selectedSponsor = undefined; detailLogo.hidden = true; detailWebsite.hidden = true; detailWebsite.removeAttribute('href'); reportToggle.hidden = true; reportForm.hidden = true; detailName.textContent = 'Sponsor unavailable'; detailDescription.textContent = 'This sponsorship is no longer available.'; };
    detailName.textContent = sponsor.name; detailDescription.textContent = sponsor.description || sponsor.tagline || '';
    if (sponsor.website) { detailWebsite.href = sponsor.website; detailWebsite.hidden = false; }
    reportToggle.hidden = false;
    validityTimer = setTimeout(() => { if (route === 'details') {
      selectedSponsor = undefined; detailLogo.hidden = true; detailWebsite.hidden = true; detailWebsite.removeAttribute('href'); reportToggle.hidden = true; reportForm.hidden = true;
      detailName.textContent = 'Sponsor unavailable'; detailDescription.textContent = 'This sponsorship is no longer available.';
    } }, catalog.maxAgeMs);
  };
  const setRoute = (next: BusinessRoute, sponsorId?: string) => {
    dialog.close();
    route = next;
    activeSponsorId = sponsorId;
    if (validityTimer) clearTimeout(validityTimer);
    const generation = ++routeGeneration;
    advertiseView.hidden = next !== 'advertise';
    sponsorsView.hidden = next !== 'sponsors';
    detailsView.hidden = next !== 'details';
    pageTitle.textContent = next === 'sponsors' ? 'SPONSORS' : next === 'details' ? 'SPONSOR DETAILS' : 'ADVERTISE';
    options.onRouteChange?.(next);
    document.title = next === 'sponsors' ? 'Our Sponsors — Airport Chaos' : next === 'details' ? 'Sponsor Details — Airport Chaos' : 'Advertise in Airport Chaos';
    root.scrollTop = 0;
    window.scrollTo(0, 0);
    if (next === 'advertise') void showApprovedSponsors(generation);
    if (next === 'sponsors') void showDirectory(generation);
    if (next === 'details') void showDetails(sponsorId, generation);
  };
  closeButton.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  root.querySelectorAll<HTMLButtonElement>('[data-info], [data-package]').forEach(button => {
    const item = advertisingPackage(button.dataset.info ?? button.dataset.package);
    button.addEventListener('click', () => showPackage(item, button.hasAttribute('data-info') ? 'info' : 'join'));
  });
  details.querySelector('[data-to-form]')!.addEventListener('click', () => showPackage(selectedPackage));
  sponsorsButton.addEventListener('click', () => options.onNavigate('sponsors'));
  root.querySelector<HTMLElement>('[data-become]')!.addEventListener('click', () => showPackage());
  root.querySelector<HTMLElement>('[data-detail-back]')!.addEventListener('click', () => options.onClose());
  reportToggle.addEventListener('click', () => { reportForm.hidden = false; reportForm.querySelector<HTMLSelectElement>('select')?.focus(); });
  detailWebsite.addEventListener('click', () => {
    if (!selectedSponsor?.website || detailWebsite.hidden) return;
    const source = detailReturnSponsorId ? 'DIRECTORY' : 'HUB';
    recordSponsorMeasurement({ type: 'SPONSOR_WEBSITE_ACTION', campaignId: selectedSponsor.campaignId,
      creativeId: selectedSponsor.creativeId, placementId: source === 'HUB' ? 'global-hub-spotlight' : 'global-sponsors-directory', cityId: 'global', source });
  });
  reportForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (!selectedSponsor || !reportForm.checkValidity()) return;
    const button = reportForm.querySelector<HTMLButtonElement>('button[type=submit]')!;
    button.disabled = true; reportStatus.textContent = 'Sending report…';
    const fields = new FormData(reportForm);
    try {
      const response = await fetch(sponsorshipApi('/api/sponsorship/reports'), { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ campaignId: selectedSponsor.campaignId, creativeId: selectedSponsor.creativeId, reason: fields.get('reason'), description: fields.get('description') }), signal: AbortSignal.timeout(10_000) });
      if (!response.ok || (await response.json() as { status?: string }).status !== 'RECEIVED') throw new Error('Report not confirmed');
      reportStatus.textContent = 'Report received. Thank you for helping keep Airport Chaos safe.'; reportForm.reset();
    } catch { reportStatus.textContent = `Report could not be sent. Please try again or contact ${email}.`; }
    finally { button.disabled = false; }
  });
  root.querySelector<HTMLElement>('[data-back]')!.addEventListener('click', () => options.onClose());
  const onForeground = () => {
    if (document.hidden) return;
    if (route !== 'advertise') { setRoute(route, activeSponsorId); return; }
    if (validityTimer) clearTimeout(validityTimer);
    void showApprovedSponsors(++routeGeneration);
  };
  document.addEventListener('visibilitychange', onForeground);
  root.querySelector<HTMLAnchorElement>('.adp-brand')!.addEventListener('click', event => {
    if (!root.classList.contains('advertise-overlay')) return;
    event.preventDefault(); options.onClose();
  });
  fallback.querySelector('[data-copy]')!.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(email); copyStatus.textContent = 'Email copied.'; }
    catch {
      const field = document.createElement('textarea');
      field.value = email; field.style.position = 'fixed'; field.style.opacity = '0';
      dialog.append(field); field.select();
      const copied = document.execCommand('copy'); field.remove();
      copyStatus.textContent = copied ? 'Email copied.' : email;
    }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (status.dataset.state === 'success') { dialog.close(); return; }
    if (submit.disabled || !available) return;
    if (!form.checkValidity()) {
      setStatus(form.querySelector('.adp-email-consent input:invalid') ?
        'Confirm you want the availability email before joining.' : 'Please enter a valid email address.', 'invalid');
      form.reportValidity(); return;
    }
    const fields = new FormData(form);
    setStatus('Joining the waitlist…', 'submitting');
    const body = JSON.stringify({ workEmail: fields.get('workEmail'), packageId: packageSelect.value || null, requestKind: 'WAITLIST', emailOnly: true, emailConsent: true });
    // A reply for a dismissed package must never replace another package's form.
    const version = signupVersion;
    try {
      const response = await waitlist({
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body,
        signal: AbortSignal.timeout(12_000),
      });
      const result = response.status === 201 ? await response.json() as { requestId?: string; status?: string } : null;
      if (!dialog.open || version !== signupVersion) return;
      if (response.status === 201) {
        if (result?.status !== 'RECEIVED' || !result.requestId) throw new Error('Unconfirmed inquiry response');
        setStatus('You’re on the waitlist. We’ll contact you when advertising opens.', 'success');
        form.reset();
      } else if (response.status === 429) setStatus('Too many requests right now. Please try later or email us.', 'rate-limited');
      else if (response.status === 503) { available = false; showAvailability(); }
      else setStatus('Your signup was not received. Please try again or email us.', 'error');
    } catch {
      if (dialog.open && version === signupVersion) setStatus('We couldn’t confirm your signup. Please try again or email us.', 'error');
    }
  });

  void waitlist({ credentials: 'include', signal: AbortSignal.timeout(10_000) })
    .then(async response => response.ok && (await response.json() as { available?: boolean }).available === true)
    .catch(() => false)
    .then(enabled => { available = enabled; showAvailability(); });
  setRoute(route, options.sponsorId);
  return { setRoute, destroy: () => {
    dialog.close();
    unregisterBack();
    if (validityTimer) clearTimeout(validityTimer);
    document.removeEventListener('visibilitychange', onForeground);
    routeGeneration += 1;
    document.title = originalTitle;
    root.replaceChildren();
    delete root.dataset.header;
    root.classList.remove('advertise-app');
  } };
}
