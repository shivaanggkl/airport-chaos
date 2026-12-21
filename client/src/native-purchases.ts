import { Capacitor, registerPlugin } from '@capacitor/core';
import { firehawkProduct } from '../../shared/aircraft-economy.mjs';
import { skyTokenPacks, type SkyTokenPackId } from '../../shared/sky-token-economy.mjs';
import { apiFetch, apiUrl, internalTestFlight, iosCommercialAccess, nativeStoreKitBuild, testingBackend } from './transport';

export type NativePurchaseProvider = 'apple' | 'google';
export type NativeStoreOffer = { productId: string; localizedPrice: string; displayName?: string };
type NativeStoreResult = {
  state: 'purchased' | 'pending' | 'cancelled' | 'notFound';
  productId: string;
  transactionId?: string;
  signedTransaction?: string;
  purchaseToken?: string;
};
type PurchaseContext = { contextId: string; storeAccountId: string; productId: string };
type StoreOfferCheck = { usdCents?: number; sandboxOnly?: boolean };

const NativePurchase = registerPlugin<{
  consentStatusKey(): Promise<{ transactionDigest?: string; unsupported?: true }>;
  getProduct(options: { productId: string } & StoreOfferCheck): Promise<NativeStoreOffer>;
  purchase(options: { productId: string; accountToken: string; storeAccountId: string } & StoreOfferCheck): Promise<NativeStoreResult>;
  restore(options: { productId: string; excluding?: string[] }): Promise<NativeStoreResult>;
  addListener(event: 'unfinishedPurchase', callback: () => void): Promise<unknown>;
  finish(options: { transactionId?: string; productId?: string; purchaseToken?: string }): Promise<void>;
}>('NativePurchase');

const platform = Capacitor.getPlatform();
export const nativePurchaseProvider: NativePurchaseProvider | undefined = !internalTestFlight && Capacitor.isNativePlatform()
  ? platform === 'ios' ? 'apple' : platform === 'android' ? 'google' : undefined
  : undefined;

// Keep only the currently approved app transaction in memory. If the device
// account changes, require a fresh launch and eligibility check.
let checkedTransaction: string | undefined;
// Only a native iOS 15 response indicates a missing API. A failed query,
// changed account or invalid proof can never trigger the older-OS path.
export async function appleConsentStatus(): Promise<'permitted' | 'denied' | 'unsupported' | 'unavailable'> {
  if (!nativeStoreKitBuild || nativePurchaseProvider !== 'apple') return 'unavailable';
  try {
    const { transactionDigest, unsupported } = await NativePurchase.consentStatusKey();
    if (unsupported === true && transactionDigest === undefined && !checkedTransaction) return 'unsupported';
    if (unsupported !== undefined || typeof transactionDigest !== 'string' || !/^[0-9a-f]{64}$/.test(transactionDigest) ||
        (checkedTransaction && checkedTransaction !== transactionDigest)) return 'unavailable';
    const response = await apiFetch(apiUrl('/api/store/apple/consent'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ transactionDigest }),
    });
    if (!response.ok) return 'unavailable';
    const { permitted } = await response.json();
    if (permitted !== true) return permitted === false ? 'denied' : 'unavailable';
    checkedTransaction = transactionDigest;
    return 'permitted';
  } catch { return 'unavailable'; }
}

export function watchNativeSkyTokenUpdates(recover: () => void): void {
  if (nativeStoreKitBuild && nativePurchaseProvider === 'apple') {
    // The event only requests a sweep. It never carries a financial decision.
    void NativePurchase.addListener('unfinishedPurchase', recover).catch(() => { /* Resume still checks unfinished transactions. */ });
  }
}

function productId(): string {
  return nativePurchaseProvider === 'apple' ? firehawkProduct.appleProductId : firehawkProduct.googleProductId;
}

async function purchaseContext(action: 'purchase' | 'restore', pilotId?: string): Promise<PurchaseContext> {
  if (!nativePurchaseProvider) throw new Error('Native store is unavailable.');
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (pilotId) headers.set('X-Expected-Pilot', pilotId);
  const response = await apiFetch(apiUrl('/api/firehawk/native/context'), {
    method: 'POST', headers, body: JSON.stringify({ provider: nativePurchaseProvider, action }),
  });
  const result = await response.json() as Partial<PurchaseContext> & { error?: string };
  if (!response.ok || !result.contextId || !result.storeAccountId || result.productId !== productId()) {
    throw new Error(result.error ?? 'Native store is unavailable.');
  }
  return result as PurchaseContext;
}

async function verify(result: NativeStoreResult, context: PurchaseContext): Promise<{ profile: unknown; transactionId: string }> {
  if (!nativePurchaseProvider || result.state !== 'purchased') throw new Error('Unable to verify purchase. Try again.');
  const response = await apiFetch(apiUrl('/api/firehawk/native/verify'), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
      provider: nativePurchaseProvider,
      contextId: context.contextId,
      signedTransaction: result.signedTransaction,
      purchaseToken: result.purchaseToken,
    }),
  }, 20_000);
  const payload = await response.json() as { profile?: unknown; transactionId?: string; error?: string };
  if (!response.ok || !payload.profile || !payload.transactionId) throw new Error(payload.error ?? 'Unable to verify purchase. Try again.');
  if (nativePurchaseProvider === 'apple' && result.transactionId) {
    await NativePurchase.finish({ transactionId: result.transactionId });
  }
  return { profile: payload.profile, transactionId: payload.transactionId };
}

export async function loadNativeFirehawkOffer(): Promise<NativeStoreOffer | undefined> {
  if (!nativePurchaseProvider) return undefined;
  const offer = await NativePurchase.getProduct({ productId: productId() });
  if (offer.productId !== productId() || !offer.localizedPrice?.trim()) throw new Error('Native store returned an invalid product.');
  return offer;
}

export async function purchaseNativeFirehawk(pilotId?: string): Promise<{ state: 'cancelled' | 'pending' | 'completed'; profile?: unknown }> {
  if (!nativePurchaseProvider || nativeStoreKitBuild) throw new Error('Native store is unavailable.');
  const context = await purchaseContext('purchase', pilotId);
  const result = await NativePurchase.purchase({ productId: context.productId, accountToken: context.contextId, storeAccountId: context.storeAccountId });
  if (result.state === 'cancelled') return { state: 'cancelled' };
  if (result.state === 'pending') return { state: 'pending' };
  const verified = await verify(result, context);
  return { state: 'completed', profile: verified.profile };
}

export async function restoreNativeFirehawk(pilotId?: string): Promise<{ state: 'notFound' | 'completed'; profile?: unknown }> {
  if (!nativePurchaseProvider) throw new Error('Native store is unavailable.');
  const context = await purchaseContext('restore', pilotId);
  const result = await NativePurchase.restore({ productId: context.productId });
  if (result.state === 'notFound') return { state: 'notFound' };
  const verified = await verify(result, context);
  return { state: 'completed', profile: verified.profile };
}

function skyTokenProductId(packId: SkyTokenPackId): string {
  const pack = skyTokenPacks[packId];
  return nativePurchaseProvider === 'apple' ? pack.appleProductId : pack.googleProductId;
}

function storeOfferCheck(packId: SkyTokenPackId): StoreOfferCheck {
  return nativeStoreKitBuild ? { usdCents: skyTokenPacks[packId].usdCents, sandboxOnly: testingBackend } : {};
}

export async function loadNativeSkyTokenOffers(): Promise<Partial<Record<SkyTokenPackId, NativeStoreOffer>>> {
  if (!nativePurchaseProvider || (nativeStoreKitBuild && !await iosCommercialAccess('purchases'))) return {};
  const offers: Partial<Record<SkyTokenPackId, NativeStoreOffer>> = {};
  for (const packId of Object.keys(skyTokenPacks) as SkyTokenPackId[]) {
    const productId = skyTokenProductId(packId);
    try {
      const offer = await NativePurchase.getProduct({ productId, ...storeOfferCheck(packId) });
      if (offer.productId === productId && offer.localizedPrice?.trim()) offers[packId] = offer;
    } catch { /* A missing storefront product stays unavailable. */ }
  }
  return nativeStoreKitBuild && !await iosCommercialAccess('purchases') ? {} : offers;
}

async function verifySkyTokenPurchase(result: NativeStoreResult, pilotId: string, contextId?: string): Promise<{ profile: unknown; reference: string; applied: boolean }> {
  if (!nativePurchaseProvider || result.state !== 'purchased') throw new Error('Unable to verify purchase. Please try again.');
  const response = await apiFetch(apiUrl('/api/sky-tokens/native/verify'), {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Expected-Pilot': pilotId }, body: JSON.stringify({
      contextId, productId: result.productId, signedTransaction: result.signedTransaction, purchaseToken: result.purchaseToken,
    }),
  }, 20_000);
  const payload = await response.json() as { profile?: { pilotId?: string }; reference?: string; applied?: boolean; error?: string };
  if (!response.ok || payload.profile?.pilotId !== pilotId || !payload.reference ||
      (nativePurchaseProvider === 'apple' && result.transactionId?.slice(-12) !== payload.reference)) {
    throw new Error(payload.error ?? 'Unable to verify purchase. Please try again.');
  }
  try {
    if (nativePurchaseProvider === 'apple' && result.transactionId) await NativePurchase.finish({ transactionId: result.transactionId });
    if (nativePurchaseProvider === 'google' && result.purchaseToken) await NativePurchase.finish({ productId: result.productId, purchaseToken: result.purchaseToken });
  } catch { /* The verified wallet grant is durable; unfinished provider purchases can be recovered. */ }
  return { profile: payload.profile, reference: payload.reference, applied: payload.applied === true };
}

export async function purchaseNativeSkyTokenPack(packId: SkyTokenPackId, pilotId: string, pilotCurrent: () => boolean): Promise<{ state: 'cancelled' | 'pending' | 'completed'; profile?: unknown; reference?: string; applied?: boolean }> {
  if (!nativePurchaseProvider || (nativeStoreKitBuild && (!await iosCommercialAccess('purchases') || !pilotCurrent()))) throw new Error('Native store is unavailable.');
  const response = await apiFetch(apiUrl('/api/sky-tokens/native/context'), {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Expected-Pilot': pilotId }, body: JSON.stringify({ packId }),
  });
  const context = await response.json() as Partial<PurchaseContext> & { error?: string };
  if (!response.ok || !context.contextId || !context.storeAccountId || context.productId !== skyTokenProductId(packId))
    throw new Error(context.error ?? 'Native store is unavailable.');
  if (nativeStoreKitBuild && (!await iosCommercialAccess('purchases') || !pilotCurrent())) throw new Error('Native store is unavailable.');
  const result = await NativePurchase.purchase({ productId: context.productId, accountToken: context.contextId,
    storeAccountId: context.storeAccountId, ...storeOfferCheck(packId) });
  if (result.state === 'cancelled' || result.state === 'pending') return { state: result.state };
  if (result.productId !== context.productId) throw new Error('Unexpected store product.');
  // Leave the signed transaction unfinished for the original pilot to recover.
  if (nativeStoreKitBuild && !pilotCurrent()) throw new Error('Sign back into the original pilot to verify the purchase.');
  return { state: 'completed', ...await verifySkyTokenPurchase(result, pilotId, context.contextId) };
}

export async function recoverNativeSkyTokenPurchases(pilotId: string): Promise<unknown | undefined> {
  if (!nativePurchaseProvider || !pilotId) return undefined;
  let profile: unknown;
  for (const packId of Object.keys(skyTokenPacks) as SkyTokenPackId[]) {
    const seen = new Set<string>();
    for (let attempt = 0; attempt < 10; attempt += 1) {
      try {
        const result = await NativePurchase.restore({ productId: skyTokenProductId(packId),
          ...(nativePurchaseProvider === 'apple' && seen.size ? { excluding: [...seen] } : {}) });
        const reference = result.transactionId ?? result.purchaseToken;
        if (result.state !== 'purchased' || !reference || seen.has(reference)) break;
        seen.add(reference);
        try { profile = (await verifySkyTokenPurchase(result, pilotId)).profile; }
        catch {
          // An unfinished purchase for a different account must never be
          // finished here or hide another transaction for this account.
          if (nativePurchaseProvider !== 'apple') break;
        }
      } catch { break; /* A failed recovery remains available on the next app launch. */ }
    }
  }
  return profile;
}
