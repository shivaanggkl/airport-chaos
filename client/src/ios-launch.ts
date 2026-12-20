import { registerPlugin } from '@capacitor/core';
import { appleConsentPermitted } from './native-purchases';
import { setCommercialAccess } from './transport';

type Access = 'adult' | 'teen' | 'child' | 'unavailable' | 'pending' | 'denied' | 'restricted'
  | 'declined' | 'required' | 'unsupported';
const access = registerPlugin<{
  check(): Promise<{ access: Access }>;
  setAccess(options: { permitted: boolean }): Promise<{ enabled: boolean }>;
}>('AirportChaosAge');

// Never create a guest or start profile migration before the App Store checks.
// No dates, ages, family details or region signals are sent to the backend.
export async function launchIos(start: () => Promise<unknown>): Promise<void> {
  const panel = document.createElement('dialog');
  panel.style.cssText = 'max-width: min(85vw,460px);color:#102746;border:3px solid #ffdb42;border-radius:18px;padding:22px;font:600 16px system-ui';
  panel.addEventListener('cancel', e => e.preventDefault());
  const message = document.createElement('p');
  const retry = document.createElement('button');
  retry.textContent = 'TRY AGAIN';
  retry.style.cssText = 'padding:12px;background:#ffdb42;color:#102746;border-radius:10px;font-weight:bold;margin-right:16px';
  const help = document.createElement('a');
  help.textContent = 'Support';
  help.href = 'mailto:support@vadensoftware.com';
  panel.append(message, retry, help);
  document.body.append(panel);
  let approved: 'teen' | 'adult' | undefined;
  let checking = false;
  let backgrounded = false;
  let generation = 0;
  const suspend = () => {
    setCommercialAccess(false);
    void access.setAccess({permitted:false}).catch(() => {});
  };
  const hold = (text: string) => {
    message.textContent = text;
    if (!panel.open) panel.showModal();
  };
  const verify = async () => {
    if (checking || document.hidden) return;
    checking = true;
    const attempt = generation;
    retry.disabled = true;
    retry.hidden = false;
    retry.textContent = 'TRY AGAIN';
    setCommercialAccess(false);
    try {
      // Ask once at launch. A foreground transition only checks the
      // transaction and withdrawal status, never re-prompts for age.
      const result = approved ?? (await access.check()).access;
      if (result !== 'adult' && result !== 'teen') {
        retry.hidden = result === 'unsupported' || result === 'child' || result === 'denied';
        if (result === 'declined') retry.textContent = 'CHECK SHARING AGAIN';
        hold(result === 'child' ? 'Airport Chaos is for players aged 13 and older.' :
          result === 'unsupported' ? 'This device does not support Apple’s age range check. It needs iOS or iPadOS 26 or later.' :
          result === 'declined' ? 'Sharing is optional. Without an age range, Airport Chaos cannot open a player account or start a flight.' :
          result === 'required' ? 'An Apple age range check is required here before you can play.' :
          result === 'pending' ? 'Waiting for a parent or guardian to approve this update.' :
          result === 'restricted' || result === 'denied' ? 'Family settings restrict access. Please check with a parent or guardian.' :
          'Apple’s age range check is unavailable. Please try again later.');
        return;
      }
      if (document.hidden || attempt !== generation) return;
      if (!await appleConsentPermitted()) {
        if (approved) { location.reload(); return; }
        hold('App access could not be verified. Check your connection and Apple Account permissions.');
        return;
      }
      if (document.hidden || attempt !== generation) return;
      const { enabled } = await access.setAccess({permitted: result === 'adult'});
      if (document.hidden || attempt !== generation) { suspend(); return; }
      if (enabled !== (result === 'adult')) throw new Error('App access changed');
      setCommercialAccess(result === 'adult');
      panel.close();
      if (!approved) {
        approved = result;
        try { await start(); }
        catch {
          approved = undefined;
          suspend();
          hold('Airport Chaos could not start. Reopen the app to try again.');
        }
      }
    } catch {
      suspend();
      if (approved) { location.reload(); return; }
      hold('We could not verify app access. Check your connection and try again.');
    } finally {
      checking = false;
      retry.disabled = false;
      if (!document.hidden && approved && generation !== attempt) void verify();
    }
  };
  retry.onclick = () => void verify();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      backgrounded = true;
      generation++;
      suspend();
      if (approved) hold('Checking app access…');
      else if (checking) hold('The access check was interrupted. Please try again.');
    } else if (backgrounded) {
      backgrounded = false;
      if (approved) void verify();
    }
  });
  await verify();
}
