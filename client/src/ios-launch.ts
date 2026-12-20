import { registerPlugin } from '@capacitor/core';
import { appleConsentPermitted } from './native-purchases';
import { setCommercialAccess } from './transport';

type Access = 'adult' | 'teen' | 'child' | 'unavailable' | 'pending' | 'denied' | 'restricted';
const access = registerPlugin<{
  check(): Promise<{ access: Access }>;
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
  const hold = (text: string) => {
    message.textContent = text;
    if (!panel.open) panel.showModal();
  };
  const verify = async () => {
    if (checking || document.hidden) return;
    checking = true;
    retry.disabled = true;
    setCommercialAccess(false);
    try {
      // Ask once at launch. A foreground transition only checks the
      // transaction and withdrawal status, never re-prompts for age.
      const result = approved ?? (await access.check()).access;
      if (result !== 'adult' && result !== 'teen') {
        hold(result === 'child' ? 'Airport Chaos is for players aged 13 and older.' :
          result === 'pending' ? 'Waiting for a parent or guardian to approve this update.' :
          result === 'restricted' || result === 'denied' ? 'Family settings restrict access. Please check with a parent or guardian.' :
          'Your age range could not be confirmed. Check your Apple Account and iOS version, then try again.');
        return;
      }
      if (!await appleConsentPermitted()) {
        if (approved) { location.reload(); return; }
        hold('App access could not be verified. Check your connection and Apple Account permissions.');
        return;
      }
      if (document.hidden) return;
      setCommercialAccess(result === 'adult');
      panel.close();
      if (!approved) {
        approved = result;
        try { await start(); }
        catch {
          approved = undefined;
          setCommercialAccess(false);
          hold('Airport Chaos could not start. Reopen the app to try again.');
        }
      }
    } catch {
      setCommercialAccess(false);
      if (approved) { location.reload(); return; }
      hold('We could not verify app access. Check your connection and try again.');
    } finally {
      checking = false;
      retry.disabled = false;
    }
  };
  retry.onclick = () => void verify();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      backgrounded = true;
      setCommercialAccess(false);
    } else if (backgrounded) {
      backgrounded = false;
      if (approved) hold('Checking app access…');
      void verify();
    }
  });
  await verify();
}
