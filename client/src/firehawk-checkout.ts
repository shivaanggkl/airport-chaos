import { apiFetch, apiUrl } from './transport';

export type CheckoutIdentity = { pilotId: string; pilotName: string };

function endpoint(path: string): URL {
  return apiUrl(path);
}

export async function beginFirehawkCheckout(identity: CheckoutIdentity): Promise<never> {
  const url = endpoint('/api/firehawk/checkout');
  url.searchParams.set('pilotId', identity.pilotId); url.searchParams.set('pilotName', identity.pilotName);
  const response = await apiFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  const result = await response.json() as { url?: string; error?: string };
  if (!response.ok || !result.url) throw new Error(result.error ?? 'Checkout unavailable');
  const checkout = new URL(result.url);
  if (checkout.protocol !== 'https:' || checkout.host !== 'checkout.stripe.com' || checkout.username || checkout.password) throw new Error('Invalid checkout destination');
  window.location.assign(checkout.href);
  return new Promise<never>(() => undefined);
}

export async function verifyCheckoutReturn(identity: CheckoutIdentity): Promise<{ state: 'none' | 'cancelled' | 'completed' | 'pending'; reference?: string; recoveryCode?: string }> {
  const page = new URL(window.location.href); const checkout = page.searchParams.get('checkout');
  if (checkout === 'cancel') return { state: 'cancelled' };
  const sessionId = page.searchParams.get('session_id');
  if (checkout !== 'success' || !sessionId || !/^cs_[a-zA-Z0-9_]+$/.test(sessionId)) return { state: 'none' };
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const url = endpoint('/api/firehawk/purchase-status');
    url.searchParams.set('pilotId', identity.pilotId); url.searchParams.set('pilotName', identity.pilotName); url.searchParams.set('sessionId', sessionId);
    const response = await apiFetch(url, { cache: 'no-store' });
    if (response.ok) {
      const result = await response.json() as { status?: string; reference?: string; recoveryCode?: string };
      if (result.status === 'completed') return { state: 'completed', reference: result.reference, recoveryCode: result.recoveryCode };
    }
    if (attempt < 7) await new Promise(resolve => window.setTimeout(resolve, 1_500));
  }
  return { state: 'pending' };
}

export async function restoreFirehawkPurchase(recoveryCode: string, pilotId?: string): Promise<{ profile?: unknown; recoveryCode?: string; reference?: string }> {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (pilotId) headers.set('X-Expected-Pilot', pilotId);
  const response = await apiFetch(endpoint('/api/firehawk/restore'), {
    method: 'POST', headers, body: JSON.stringify({ recoveryCode }),
  });
  const result = await response.json() as { profile?: unknown; recoveryCode?: string; reference?: string; error?: string };
  if (!response.ok) throw new Error(result.error ?? 'Purchase restore failed');
  return result;
}
