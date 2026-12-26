import { compatibleDialog } from './ios-compatibility';
import { legalConfig } from '../../shared/legal-config.mjs';
import { cityDisplayNames } from '../../shared/city-display-names.mjs';
import { SPONSOR_CONTACT_EMAIL } from './company-contact';
import { createContextPageTitle } from './context-page-shell';
import { registerUiBackLayer, uiBackPriority } from './ui-back-navigation';

export class HubInfoDialog {
  private readonly dialog = compatibleDialog(document.createElement('dialog'));
  private readonly heading = createContextPageTitle('', 2);
  private readonly lead = document.createElement('strong');
  private readonly description = document.createElement('p');
  private readonly balance = document.createElement('p');
  private readonly contact = document.createElement('a');
  private readonly copy = document.createElement('button');
  private readonly actionClose = document.createElement('button');
  private readonly primary = document.createElement('button');
  private readonly status = document.createElement('p');
  private readonly closeButton = document.createElement('button');
  private returnFocus?: HTMLElement;
  private onDismiss?: () => void;

  constructor() {
    this.dialog.className = 'hub-info-dialog';
    this.dialog.setAttribute('aria-labelledby', 'hub-info-title');
    this.dialog.setAttribute('aria-describedby', 'hub-info-message');
    this.heading.id = 'hub-info-title';
    const header = document.createElement('header');
    this.closeButton.type = 'button';
    this.closeButton.className = 'hub-info-close';
    this.closeButton.setAttribute('aria-label', 'Close');
    this.closeButton.textContent = '×';
    this.closeButton.addEventListener('click', () => this.close());
    header.append(this.heading, this.closeButton);
    const message = document.createElement('div');
    message.id = 'hub-info-message';
    message.append(this.lead, this.description, this.balance);
    this.balance.className = 'hub-info-balance';
    this.contact.className = 'context-action context-action--gold hub-info-contact';
    this.contact.textContent = 'CONTACT US';
    this.contact.href = `mailto:${SPONSOR_CONTACT_EMAIL}?subject=${encodeURIComponent('Airport Chaos Advertising')}`;
    this.copy.type = 'button';
    this.copy.className = 'context-action hub-info-copy';
    this.copy.textContent = 'COPY EMAIL';
    this.copy.addEventListener('click', () => { void this.copyEmail(); });
    this.actionClose.type = 'button';
    this.actionClose.className = 'context-action context-action--gold hub-info-action-close';
    this.actionClose.textContent = 'CLOSE';
    this.actionClose.addEventListener('click', () => this.close());
    this.primary.type = 'button';
    this.primary.className = 'context-action context-action--gold';
    this.primary.hidden = true;
    const actions = document.createElement('div');
    actions.className = 'hub-info-actions';
    actions.append(this.contact, this.copy, this.primary, this.actionClose);
    this.status.className = 'hub-info-status';
    this.status.setAttribute('role', 'status');
    this.dialog.append(header, message, actions, this.status);
    document.body.append(this.dialog);
    registerUiBackLayer({
      id: 'hub-info-dialog', priority: uiBackPriority.modal,
      isActive: () => this.dialog.open,
      close: () => this.close(),
    });
    this.dialog.addEventListener('cancel', event => { event.preventDefault(); this.close(); });
  }

  openAdvertise(trigger: HTMLElement): void {
    this.primary.hidden = true;
    this.heading.textContent = 'ADVERTISE';
    this.lead.textContent = 'Put your brand in our skies.';
    this.description.textContent = 'Reach players through in-game city banners. Contact us to discuss available placements.';
    this.balance.hidden = true;
    this.contact.hidden = false;
    this.copy.hidden = false;
    this.status.textContent = `If your email app does not open, copy ${SPONSOR_CONTACT_EMAIL}.`;
    this.open(trigger);
  }

  openSkyTokens(balance: number, trigger: HTMLElement): void {
    this.primary.hidden = true;
    this.heading.textContent = 'Sky Tokens';
    this.lead.textContent = '';
    this.description.textContent = 'Sky Token purchases are coming soon.';
    this.balance.textContent = `Your balance: ${balance.toLocaleString()} Sky Tokens`;
    this.balance.hidden = false;
    this.contact.hidden = true;
    this.copy.hidden = true;
    this.status.textContent = '';
    this.open(trigger);
  }

  openSkyDuelCredits(trigger: HTMLElement, entryCredits: number, balance?: number): void {
    this.primary.hidden = true;
    this.heading.textContent = 'SKY DUEL';
    const coin = document.createElement('img');
    coin.src = '/media/hub/credits.avif';
    coin.alt = '';
    this.lead.replaceChildren(coin, `${entryCredits.toLocaleString()} Credits to enter`);
    this.description.textContent = balance === undefined
      ? 'We couldn’t check your balance. Please try again.'
      : `You have ${balance.toLocaleString()} ${balance === 1 ? 'Credit' : 'Credits'}. Earn ${(entryCredits - balance).toLocaleString()} more to play.`;
    this.balance.hidden = true;
    this.contact.hidden = true;
    this.copy.hidden = true;
    this.status.textContent = '';
    this.open(trigger);
  }

  openNotifications(enable: () => void, dismiss: () => void): void {
    this.heading.textContent = 'Stay Ready for Takeoff!';
    this.lead.textContent = '';
    this.description.textContent = 'Get notified when your free Credits are ready, new events begin and exciting updates arrive.';
    this.showAction(document.body, 'ENABLE NOTIFICATIONS', enable);
    this.actionClose.textContent = 'NOT NOW';
    this.onDismiss = dismiss;
  }

  openFriends(trigger: HTMLElement): void {
    this.primary.hidden = true;
    this.heading.textContent = 'Friends';
    this.lead.textContent = 'Coming soon';
    this.description.textContent = 'Add friends and fly together in Free Fly.';
    this.balance.hidden = true;
    this.contact.hidden = true;
    this.copy.hidden = true;
    this.status.textContent = '';
    this.open(trigger);
  }

  openGuestProgress(trigger: HTMLElement, protect: () => void): void {
    this.heading.textContent = 'PLAYING AS GUEST';
    this.lead.textContent = 'Guest access depends on this device’s session.';
    this.description.textContent = 'Sign in to protect your progress.';
    this.showAction(trigger, 'SIGN IN', protect);
    this.actionClose.textContent = 'CONTINUE AS GUEST';
  }

  openDeletionRequest(trigger: HTMLElement, pilotName: string, submit?: () => Promise<string>): void {
    const help = `You can also request removal by email at ${legalConfig.supportEmail}.`;
    this.heading.textContent = 'ACCOUNT DELETION';
    this.lead.textContent = submit ? `Request deletion for ${pilotName}?` : 'Pilot session unavailable';
    this.description.textContent = submit
      ? 'Deletion removes progress and access to unlocks. Payment records may remain. Confirm with the same sign-in if asked.'
      : 'Reconnect to your pilot or sign in to send a request.';
    this.balance.hidden = this.contact.hidden = this.copy.hidden = true;
    this.primary.hidden = !submit;
    this.primary.textContent = 'SEND REQUEST';
    this.actionClose.textContent = submit ? 'CANCEL' : 'CLOSE';
    this.status.textContent = submit ? '' : help;
    const confirm = async () => {
      if (!submit || this.primary.hidden) return;
      this.primary.hidden = true;
      this.actionClose.textContent = 'CLOSE';
      this.actionClose.focus();
      this.status.textContent = 'Sending request…';
      const message = await submit().catch(() => '');
      if (!this.dialog.open || this.primary.onclick !== confirm) return;
      this.lead.textContent = pilotName;
      this.description.textContent = message || 'Could not confirm your request. Check your connection and original sign-in, then try again.';
      this.status.textContent = message ? '' : help;
    };
    this.primary.onclick = confirm;
    this.open(trigger);
    this.actionClose.focus();
  }

  openPurchaseSignIn(trigger: HTMLElement, signIn: () => void): void {
    this.heading.textContent = 'SIGN IN REQUIRED';
    this.lead.textContent = '';
    this.description.textContent = 'Sign in to protect your purchase and continue.';
    this.showAction(trigger, 'SIGN IN', signIn);
  }

  openTrainingReplay(trigger: HTMLElement, replay: () => void): void {
    this.heading.textContent = 'Replay Training?';
    this.lead.textContent = '';
    this.description.textContent = `You’ve already completed training in ${cityDisplayNames.milwaukee}.`;
    this.showAction(trigger, 'REPLAY', replay);
    this.actionClose.textContent = 'CANCEL';
  }

  openBonusReplay(trigger: HTMLElement, replay: () => void): void {
    this.heading.textContent = 'Replay Bonus Round?';
    this.lead.textContent = '';
    this.description.textContent = 'You’ve already completed this bonus round. You won’t earn any Credits by replaying it.';
    this.showAction(trigger, 'REPLAY', replay);
    this.actionClose.textContent = 'CANCEL';
  }

  openDallasLocked(trigger: HTMLElement, explore: () => void, goBack: () => void): void {
    this.heading.textContent = 'MISSIONS LOCKED';
    this.lead.textContent = '';
    this.description.textContent = `Complete training in ${cityDisplayNames.milwaukee} to unlock missions in ${cityDisplayNames.dallas}.`;
    this.showAction(trigger, `EXPLORE ${cityDisplayNames.dallas.toUpperCase()}`, explore);
    this.actionClose.textContent = 'GO BACK';
    this.onDismiss = goBack;
  }

  private showAction(trigger: HTMLElement, label: string, action: () => void): void {
    this.balance.hidden = true;
    this.contact.hidden = true;
    this.copy.hidden = true;
    this.status.textContent = '';
    this.primary.textContent = label;
    this.primary.hidden = false;
    this.primary.onclick = () => { this.onDismiss = undefined; this.close(); action(); };
    this.open(trigger);
    this.primary.focus();
  }

  close(): void {
    if (!this.dialog.open) return;
    this.dialog.close();
    this.primary.onclick = null;
    this.returnFocus?.focus();
    this.returnFocus = undefined;
    this.actionClose.textContent = 'CLOSE';
    const onDismiss = this.onDismiss;
    this.onDismiss = undefined;
    onDismiss?.();
  }

  private open(trigger: HTMLElement): void {
    this.returnFocus = trigger;
    if (!this.dialog.open) this.dialog.showModal();
    this.closeButton.focus();
  }

  private async copyEmail(): Promise<void> {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable');
      await navigator.clipboard.writeText(SPONSOR_CONTACT_EMAIL);
    } catch {
      const input = document.createElement('textarea');
      input.value = SPONSOR_CONTACT_EMAIL;
      input.setAttribute('aria-hidden', 'true');
      input.style.cssText = 'position:absolute;left:-9999px';
      this.dialog.append(input);
      input.select();
      const copied = document.execCommand('copy');
      input.remove();
      if (!copied) {
        this.status.textContent = `Copy unavailable. Email us at ${SPONSOR_CONTACT_EMAIL}.`;
        this.copy.focus();
        return;
      }
    }
    this.status.textContent = `${SPONSOR_CONTACT_EMAIL} copied.`;
    this.copy.focus();
  }
}
