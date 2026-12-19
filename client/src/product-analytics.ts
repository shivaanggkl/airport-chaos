import { Capacitor } from '@capacitor/core';
import { apiFetch, apiOrigin, apiUrl } from './transport';

export type ProductIntent =
  | 'hub_viewed' | 'fly_clicked' | 'city_selected' | 'rewards_viewed' | 'daily_reward_claim_clicked'
  | 'rewarded_ad_offer_viewed' | 'rewarded_ad_no_fill' | 'referral_screen_viewed' | 'referral_share_started' | 'referral_link_copied'
  | 'garage_opened' | 'aircraft_viewed' | 'aircraft_selected' | 'cosmetic_viewed' | 'cosmetic_previewed' | 'cosmetic_unlock_started'
  | 'firehawk_purchase_clicked' | 'sky_token_store_viewed'
  | 'store_opened' | 'store_category_viewed' | 'store_item_viewed' | 'store_unlock_started' | 'store_view_in_garage' | 'store_get_tokens_opened';

// No collection consent has been approved. Only a loopback test harness may opt in.
export const syntheticAnalytics = import.meta.env?.DEV === true && import.meta.env.MODE === 'test' &&
  !Capacitor.isNativePlatform() && ['localhost', '127.0.0.1'].includes(new URL(apiOrigin).hostname);

const sessionKey = 'airport-chaos-analytics-session-v1';
let memorySessionId: string | undefined;

export function productAnalyticsSessionId(): string {
  if (!syntheticAnalytics) return '';
  if (memorySessionId) return memorySessionId;
  try {
    const stored = sessionStorage.getItem(sessionKey);
    if (stored && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(stored)) return memorySessionId = stored;
  } catch { /* in-memory session still correlates this page */ }
  try { memorySessionId = crypto.randomUUID(); }
  catch { return ''; }
  try { sessionStorage.setItem(sessionKey, memorySessionId); } catch { /* optional */ }
  return memorySessionId;
}

/** Intent-only telemetry; failure never blocks the player's action. */
export function recordProductIntent(event: ProductIntent, dimension?: { cityId?: string; aircraftType?: string; cosmeticId?: string; currency?: string; itemId?: string; itemType?: string; category?: string }): void {
  const sessionId = productAnalyticsSessionId();
  if (!sessionId) return;
  const payload = { event, sessionId, ...dimension };
  void apiFetch(apiUrl('/api/analytics/intent'), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }).catch(() => undefined);
}
