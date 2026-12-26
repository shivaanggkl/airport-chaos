import { registerPlugin } from '@capacitor/core';

export type NativeStoreOffer = { productId: string; localizedPrice: string; displayName?: string };
export type NativeStoreResult = {
  state: 'purchased' | 'pending' | 'cancelled' | 'notFound';
  productId: string;
  transactionId?: string;
  signedTransaction?: string;
  purchaseToken?: string;
};
export type StoreOfferCheck = { usdCents?: number; sandboxOnly?: boolean };

export const NativePurchase = registerPlugin<{
  consentStatusKey(options?: { refresh: boolean }): Promise<{ transactionDigest?: string; unsupported?: true; reviewSandbox?: true }>;
  getProduct(options: { productId: string } & StoreOfferCheck): Promise<NativeStoreOffer>;
  purchase(options: { productId: string; accountToken: string; storeAccountId: string } & StoreOfferCheck): Promise<NativeStoreResult>;
  restore(options: { productId: string; excluding?: string[] }): Promise<NativeStoreResult>;
  addListener(event: 'unfinishedPurchase', callback: () => void): Promise<unknown>;
  finish(options: { transactionId?: string; productId?: string; purchaseToken?: string }): Promise<void>;
}>('NativePurchase');
