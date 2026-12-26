import { readFileSync } from 'node:fs';
import { Socket } from 'node:net';
import Stripe from 'stripe';

// Preload in the disposable webhook server only. Keep the SDK's real signature
// verification and prevent even an unexpected request from leaving the process.
if (process.env.NODE_ENV !== 'test' || !process.env.STRIPE_FIXTURE) throw new Error('Missing test fixture');
Socket.prototype.connect = () => { throw new Error('Outbound network disabled'); };
Stripe.StripeResource.prototype._makeRequest = async (method, path, params) => {
  const { session, lines, intent, refunds } = JSON.parse(readFileSync(process.env.STRIPE_FIXTURE, 'utf8'));
  if (method !== 'GET') throw new Error('Read-only fixture');
  if (path === '/v1/checkout/sessions/' + session.id) return session;
  if (path === '/v1/checkout/sessions/' + session.id + '/line_items') return { data: lines, has_more: false };
  if (path === '/v1/payment_intents/' + intent.id) return intent;
  if (path === '/v1/refunds' && params.charge === intent.latest_charge.id) return { data: refunds, has_more: false };
  throw new Error('Unexpected Stripe request');
};
