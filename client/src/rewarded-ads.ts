import { internalTestFlight, iosCommercialAccess } from './transport';
import { audioManager } from './audio-manager';
import { Capacitor, registerPlugin } from '@capacitor/core';

export type RewardedAdPlatform = 'ios' | 'android';
export type RewardedAdAttempt = {
  attemptId: string;
  provider: 'ADMOB';
  platform: RewardedAdPlatform;
  adUnitId: string;
  customData: string;
  expiresAt: number;
  rewardCredits: number;
};

type VideoPrivacyStatus = { required: boolean; canRequestAds: boolean };
type NativeAdResult = { state: 'qualified' | 'closed' | 'failed' };
const NativeRewardedAd = registerPlugin<{
  loadAd(options: { adUnitId: string; customData: string }): Promise<void>;
  showAd(options?: { customData: string }): Promise<NativeAdResult>;
  discardAd(): Promise<void>;
  getPrivacyStatus(): Promise<VideoPrivacyStatus>;
  preparePrivacy(): Promise<VideoPrivacyStatus>;
  showPrivacyOptions(): Promise<VideoPrivacyStatus>;
}>('NativeRewardedAd');

const platform = Capacitor.getPlatform();
export const rewardedAdPlatform: RewardedAdPlatform | undefined =
  !internalTestFlight && Capacitor.isNativePlatform() && (platform === 'ios' || platform === 'android') ? platform : undefined;

async function eligible(): Promise<boolean> {
  return rewardedAdPlatform === 'android' || (rewardedAdPlatform === 'ios' && await iosCommercialAccess('ads'));
}

// A failed SDK load must not leave a mission result or the menu waiting forever.
// Never time out an ad that is already on screen.
async function bounded<T>(operation: Promise<T>, milliseconds: number): Promise<T> {
  let timer: number | undefined;
  try {
    return await Promise.race([operation, new Promise<never>((_, reject) => {
      timer = window.setTimeout(() => reject(new Error('Video unavailable. Please try again later.')), milliseconds);
    })]);
  } finally { window.clearTimeout(timer); }
}

// An account change can happen during consent, loading or the gap before
// presentation. A newly eligible pilot cannot inherit an earlier attempt.
let generation = 0;
let loaded: RewardedAdAttempt | undefined;
function discard(): Promise<void> {
  generation++;
  loaded = undefined;
  return bounded(NativeRewardedAd.discardAd(), 2_000);
}

export const rewardedAdProvider = rewardedAdPlatform ? {
  platform: rewardedAdPlatform,
  eligible,
  async load(attempt: RewardedAdAttempt): Promise<void> {
    const current = generation;
    if (!Number.isFinite(attempt.expiresAt) || attempt.expiresAt <= Date.now() || attempt.platform !== rewardedAdPlatform ||
        attempt.provider !== 'ADMOB' || attempt.customData !== attempt.attemptId || !await eligible() || current !== generation) {
      throw new Error('Rewarded video is unavailable.');
    }
    const status = await bounded(NativeRewardedAd.preparePrivacy(), 120_000);
    if (!status.canRequestAds || !await eligible() || current !== generation || attempt.expiresAt <= Date.now()) throw new Error('Rewarded video is unavailable.');
    await bounded(NativeRewardedAd.loadAd({ adUnitId: attempt.adUnitId, customData: attempt.customData }), 45_000);
    if (!await eligible() || current !== generation || attempt.expiresAt <= Date.now()) throw new Error('Rewarded video is unavailable.');
    loaded = attempt;
  },
  discard,
  async show(): Promise<NativeAdResult> {
    const ad = loaded;
    loaded = undefined;
    const current = generation;
    if (!ad || !await eligible() || current !== generation || ad.expiresAt <= Date.now()) throw new Error('Rewarded video is unavailable.');
    audioManager.setAdActive(true);
    try {
      return await NativeRewardedAd.showAd(rewardedAdPlatform === 'ios' ? { customData: ad.customData } : undefined);
    } finally { audioManager.setAdActive(false); }
  },
} : undefined;

// Only a user-initiated load prepares UMP. Keep prior choices accessible even
// when the player is no longer eligible for additional offers.
export const rewardedAdPrivacy = rewardedAdPlatform ? {
  current(): Promise<VideoPrivacyStatus> { return NativeRewardedAd.getPrivacyStatus(); },
  async open(): Promise<VideoPrivacyStatus> {
    if (rewardedAdPlatform === 'ios') await discard();
    return NativeRewardedAd.showPrivacyOptions();
  },
} : undefined;
