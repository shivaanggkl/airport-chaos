import { registerPlugin } from '@capacitor/core';
import { compatibleDialog, installIosCompatibility } from './ios-compatibility';
import { appleConsentStatus } from './native-purchases';
import { prepareStoreCache } from './player-storage';
import { type IosFeatures, setIosAccess } from './transport';

type Access = 'eligible' | 'child' | 'unavailable' | 'pending' | 'denied' | 'restricted'
  | 'declined' | 'required';
const access = registerPlugin<{
  check(): Promise<{ access: Access }>;
  setAccess(options: { consent?: 'permitted' | 'unsupported' }): Promise<{ features: IosFeatures }>;
}>('AirportChaosAge');

// Never create a guest or start profile migration before the App Store checks.
// No dates, ages, family details or region signals are sent to the backend.
export async function launchIos(start: () => Promise<unknown>): Promise<void> {
  installIosCompatibility();
  const panel = compatibleDialog(document.createElement('dialog'));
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
  let approved: IosFeatures | undefined;
  let checking = false;
  let offerRefresh = false;
  let backgrounded = false;
  let generation = 0;
  const suspend = (rechecking = false) => {
    setIosAccess(undefined, rechecking);
    void access.setAccess({}).catch(() => {});
  };
  const hold = (text: string) => {
    message.textContent = text;
    if (!panel.open) panel.showModal();
  };
  const verify = async (refresh = false) => {
    if (checking || document.hidden) return;
    checking = true;
    offerRefresh = false;
    const attempt = generation;
    retry.disabled = true;
    retry.hidden = false;
    retry.textContent = 'TRY AGAIN';
    setIosAccess(undefined, !!approved);
    try {
      // Ask once at launch. A foreground transition only checks the
      // transaction and withdrawal status, never re-prompts for age.
      const result = approved ? 'eligible' : (await access.check()).access;
      if (document.hidden || attempt !== generation) return;
      if (result !== 'eligible') {
        retry.hidden = result === 'child' || result === 'denied';
        hold(result === 'child' ? 'Airport Chaos is for players aged 13 and older.' :
          result === 'declined' ? 'Choose an age range on this device to continue.' :
          result === 'required' ? 'An Apple age range check is required here before you can play.' :
          result === 'pending' ? 'Waiting for a parent or guardian to approve this update.' :
          result === 'restricted' || result === 'denied' ? 'Family settings restrict access. Please check with a parent or guardian.' :
          'Apple’s age range check is unavailable. Please try again later.');
        return;
      }
      const consent = await appleConsentStatus(refresh);
      if (document.hidden || attempt !== generation) return;
      if (consent === 'denied' || consent === 'unavailable' || consent === 'verify') {
        suspend();
        if (approved) { location.reload(); return; }
        if (consent === 'verify') {
          offerRefresh = true;
          retry.textContent = 'VERIFY WITH APPLE';
          hold('The App Store could not verify this installation. Apple may ask you to sign in. No purchase is required.');
          return;
        }
        retry.hidden = consent === 'denied';
        hold(consent === 'denied' ? 'Permission was withdrawn. Check with your parent or guardian.' :
          'App access could not be verified. Check your connection and Apple Account permissions.');
        return;
      }
      // Only the native iOS 15 path may accept an unsupported AppTransaction.
      const { features } = await access.setAccess({ consent });
      if (document.hidden || attempt !== generation) { suspend(); return; }
      if (features?.gameplay !== true || features.accounts !== true || features.optionalData !== false)
        throw new Error('App access changed');
      setIosAccess(features);
      panel.close();
      const previous = approved;
      approved = features;
      if (previous && previous.purchases !== features.purchases) {
        document.dispatchEvent(new Event('airport-store-eligibility'));
      }
      if (!previous) {
        prepareStoreCache();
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
  retry.onclick = () => void verify(offerRefresh);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      backgrounded = true;
      generation++;
      suspend(!!approved);
      if (approved) hold('Checking app access…');
      else if (checking) hold('The access check was interrupted. Please try again.');
    } else if (backgrounded) {
      backgrounded = false;
      if (approved) void verify();
    }
  });
  await verify();
}
