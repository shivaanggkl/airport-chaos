import { addColumn, withSavepoint } from './database-schema.js';
import { createHash, randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import Stripe from 'stripe';
import { firehawkProduct } from '../../shared/aircraft-economy.mjs';
import { releaseEnvironment } from './release-config.js';

export type StripeMode = 'test' | 'live';
export type PurchaseMetrics = {
  purchases: number; grossRevenue: number; refundedPurchases: number; refundedAmount: number; netRevenue: number;
  rows: Array<{ pilotId: string; reference: string; amount: number; refundedAmount: number; status: string; paidAt: number; email?: string }>;
};
export type PurchaseMetricsByMode = Record<StripeMode, PurchaseMetrics>;

// Historic recovery stays in the correct ledger even when checkout is disabled.
function configuredStripeMode(env: NodeJS.ProcessEnv): StripeMode | undefined {
  const release = releaseEnvironment(env);
  return release === 'production' ? 'live' : release === 'local' || release === 'staging' ? 'test' : undefined;
}

// Shared by both checkout and signed webhooks. A checkout switch must never
// prevent a verified refund or settlement of a previously initiated purchase.
export function stripeConfiguration(mode: StripeMode, env: NodeJS.ProcessEnv) {
  const key = env.STRIPE_SECRET_KEY;
  const webhookSecret = env.STRIPE_WEBHOOK_SECRET;
  const origin = env.AIRPORT_CHAOS_WEB_ORIGIN?.trim();
  if (configuredStripeMode(env) !== mode ||
      env.STRIPE_MODE !== mode || !origin || !key || !webhookSecret ||
      !(mode === 'live' ? /^sk_live_[A-Za-z0-9]+$/ : /^sk_test_[A-Za-z0-9]+$/).test(key) ||
      !/^whsec_[A-Za-z0-9]+$/.test(webhookSecret)) return undefined;
  return { key, webhookSecret, origin };
}
export function stripeModeForLivemode(livemode: boolean): StripeMode { return livemode ? 'live' : 'test'; }
export function stripeModeAcceptsEvent(mode: StripeMode, livemode: boolean): boolean { return livemode === (mode === 'live'); }

export async function verifiedStripePayment(stripe: Stripe, id: string, live: boolean) {
  const intent = await stripe.paymentIntents.retrieve(id, { expand: ['latest_charge'] });
  const charge = intent.latest_charge;
  if (!id || intent.id !== id || intent.livemode !== live || intent.status !== 'succeeded' ||
      intent.currency !== 'usd' || !Number.isSafeInteger(intent.amount) || intent.amount <= 0 || intent.amount_received !== intent.amount ||
      !charge || typeof charge === 'string' || !charge.id || charge.livemode !== live || !charge.paid || !charge.captured ||
      charge.currency !== intent.currency || charge.amount !== intent.amount ||
      (typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.payment_intent?.id) !== id ||
      !Number.isSafeInteger(charge.amount_refunded) || charge.amount_refunded < 0 || charge.amount_refunded > charge.amount)
    throw new Error('STRIPE_PAYMENT_INVALID');
  // A charge total can include pending refunds. Reconcile only successful
  // provider rows, even for an old event or a refund sent before fulfillment.
  let refundedAmount = 0;
  if (charge.amount_refunded > 0) {
    const seen = new Set<string>();
    let after: string | undefined;
    let reported = 0;
    for (;;) {
      const page = await stripe.refunds.list({ charge: charge.id, limit: 100, starting_after: after });
      for (const refund of page.data) {
        if (!refund.id || seen.has(refund.id) || refund.currency !== charge.currency ||
            (typeof refund.charge === 'string' ? refund.charge : refund.charge?.id) !== charge.id ||
            (typeof refund.payment_intent === 'string' ? refund.payment_intent : refund.payment_intent?.id) !== id ||
            !Number.isSafeInteger(refund.amount) || refund.amount <= 0) throw new Error('STRIPE_REFUND_INVALID');
        seen.add(refund.id);
        reported += refund.amount;
        if (refund.status === 'succeeded') refundedAmount += refund.amount;
      }
      if (!page.has_more) break;
      if (!page.data.length) throw new Error('STRIPE_REFUND_PAGE_INVALID');
      after = page.data[page.data.length - 1].id;
    }
    if (reported < charge.amount_refunded || refundedAmount > charge.amount_refunded) throw new Error('STRIPE_REFUND_INCONSISTENT');
  }
  return { intent, charge, refundedAmount };
}

type VerifiedStripeRefund = {
  id: string; created: number; livemode: boolean; paymentIntentId: string; amount: number;
  currency: string; refundedAmount: number; metadata: Stripe.Metadata;
};

export type CompletedFirehawkPurchase = {
  pilotId: string; accountId?: string; sessionId: string; paymentIntentId?: string; reference: string; stripeMode: StripeMode; customerEmail?: string; refundedAmount: number;
};
export type FirehawkRefund = {
  pilotId: string; stripeMode: StripeMode; sessionId: string; reference: string; refundedAmount: number; refundDelta: number; fullRefund: boolean;
};

function recoveryHash(code: string): string {
  return createHash('sha256').update(code.replace(/-/g, '').trim().toUpperCase()).digest('hex');
}

function newRecoveryCode(): string {
  return randomBytes(15).toString('base64url').toUpperCase().replace(/[^A-Z0-9]/g, '').padEnd(20, 'X').slice(0, 20).match(/.{1,4}/g)!.join('-');
}

export class FirehawkPayments {
  readonly enabled = false; // Historical settlement and recovery only.
  readonly mode: StripeMode;
  private readonly stripe?: Stripe;
  private readonly webhookSecret?: string;
  private readonly priceId?: string;
  private readonly ledgerEnabled: boolean;
  private readonly database: DatabaseSync;

  constructor(databasePath: string, mode?: StripeMode, env: NodeJS.ProcessEnv = process.env, sharedDb?: DatabaseSync) {
    const expected = configuredStripeMode(env);
    this.mode = mode ?? expected ?? 'test';
    this.ledgerEnabled = expected === this.mode;
    const config = stripeConfiguration(this.mode, env);
    this.webhookSecret = config?.webhookSecret;
    this.priceId = env.STRIPE_FIREHAWK_PRICE_ID;
    if (config) this.stripe = new Stripe(config.key);
    this.database = sharedDb ?? new DatabaseSync(databasePath);
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS firehawk_purchases (
        stripe_event_id TEXT NOT NULL UNIQUE,
        checkout_session_id TEXT NOT NULL UNIQUE,
        payment_intent_id TEXT,
        pilot_id TEXT NOT NULL,
        entitlement TEXT NOT NULL,
        product TEXT NOT NULL,
        amount INTEGER NOT NULL,
        currency TEXT NOT NULL,
        status TEXT NOT NULL,
        stripe_mode TEXT NOT NULL DEFAULT 'test',
        customer_email TEXT,
        created_at INTEGER NOT NULL,
        paid_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS firehawk_purchases_pilot_status ON firehawk_purchases(pilot_id,status);
    `);
    addColumn(this.database, 'firehawk_purchases', 'recovery_hash TEXT');
    addColumn(this.database, 'firehawk_purchases', 'recovery_created_at INTEGER');
    // Every pre-mode row was created by the sandbox-only build. SQLite applies
    // this DEFAULT to existing rows, retaining QA history without treating it
    // as commercial revenue or a future LIVE entitlement.
    addColumn(this.database, 'firehawk_purchases', "stripe_mode TEXT NOT NULL DEFAULT 'test'");
    addColumn(this.database, 'firehawk_purchases', 'entitled_pilot_id TEXT');
    addColumn(this.database, 'firehawk_purchases', 'refunded_amount INTEGER NOT NULL DEFAULT 0');
    addColumn(this.database, 'firehawk_purchases', 'refund_updated_at INTEGER');
    addColumn(this.database, 'firehawk_purchases', 'refunded_at INTEGER');
    addColumn(this.database, 'firehawk_purchases', 'last_refund_event_id TEXT');
    addColumn(this.database, 'firehawk_purchases', 'account_id TEXT');
    this.database.exec('UPDATE firehawk_purchases SET entitled_pilot_id=pilot_id WHERE entitled_pilot_id IS NULL');
    this.database.exec('CREATE UNIQUE INDEX IF NOT EXISTS firehawk_purchase_recovery_hash ON firehawk_purchases(recovery_hash) WHERE recovery_hash IS NOT NULL');
    this.database.exec('CREATE INDEX IF NOT EXISTS firehawk_purchases_mode_status ON firehawk_purchases(stripe_mode,status)');
    this.database.exec('CREATE INDEX IF NOT EXISTS firehawk_purchases_payment_mode ON firehawk_purchases(payment_intent_id,stripe_mode)');
  }

  verifyEvent(rawBody: Buffer, signature: string | undefined): Stripe.Event {
    if (!this.stripe || !this.webhookSecret || !signature) throw new Error('INVALID_SIGNATURE');
    const event = this.stripe.webhooks.constructEvent(rawBody, signature, this.webhookSecret);
    if (!stripeModeAcceptsEvent(this.mode, event.livemode)) throw new Error('STRIPE_MODE_MISMATCH');
    return event;
  }

  async recordPaidCheckout(event: Stripe.Event, apply: (purchase: CompletedFirehawkPurchase) => void): Promise<CompletedFirehawkPurchase | undefined> {
    if (!this.stripe || (event.type !== 'checkout.session.completed' && event.type !== 'checkout.session.async_payment_succeeded') ||
        !stripeModeAcceptsEvent(this.mode, event.livemode)) return undefined;
    const supplied = event.data.object;
    if (supplied.metadata?.product !== firehawkProduct.productId || supplied.metadata.entitlement !== firehawkProduct.entitlement) return undefined;
    if (!this.priceId) throw new Error('FIREHAWK_PRICE_MISSING');
    const session = await this.stripe.checkout.sessions.retrieve(supplied.id);
    if (session.payment_status !== 'paid') return undefined;
    const lines = await this.stripe.checkout.sessions.listLineItems(supplied.id, { limit: 10 });
    const pilotId = session.metadata?.pilotId;
    const accountId = session.metadata?.accountId;
    const stripeMode = stripeModeForLivemode(session.livemode);
    if (stripeMode !== this.mode || session.id !== supplied.id || session.mode !== 'payment' || session.status !== 'complete' || session.amount_total !== firehawkProduct.amountCents || session.currency !== firehawkProduct.currency ||
      session.metadata?.entitlement !== firehawkProduct.entitlement || session.metadata?.product !== firehawkProduct.productId ||
      typeof pilotId !== 'string' || !/^[a-zA-Z0-9-]{16,80}$/.test(pilotId) ||
      typeof accountId !== 'string' || !/^[a-f0-9-]{36}$/i.test(accountId) ||
      supplied.metadata.pilotId !== pilotId || supplied.metadata.accountId !== accountId ||
      lines.has_more || lines.data.length !== 1 || lines.data[0]?.price?.id !== this.priceId || lines.data[0]?.quantity !== 1)
      throw new Error('FIREHAWK_CHECKOUT_INVALID');
    const paymentIntentId = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id;
    if (!paymentIntentId) throw new Error('FIREHAWK_PAYMENT_MISSING');
    const { intent, refundedAmount } = await verifiedStripePayment(this.stripe, paymentIntentId, event.livemode);
    if (intent.amount !== firehawkProduct.amountCents || intent.metadata.product !== firehawkProduct.productId ||
        intent.metadata.entitlement !== firehawkProduct.entitlement || intent.metadata.pilotId !== pilotId || intent.metadata.accountId !== accountId)
      throw new Error('FIREHAWK_PAYMENT_MISMATCH');
    const email = session.customer_details?.email?.trim().slice(0, 254) || undefined;
    // Remote verification finishes before the first local write.
    return withSavepoint(this.database, () => {
      if (!this.database.prepare('SELECT 1 FROM account_profile_links WHERE pilot_id=? AND account_id=?').get(pilotId, accountId))
        throw new Error('FIREHAWK_ACCOUNT_MISMATCH');
      if (this.database.prepare('SELECT 1 FROM firehawk_purchases WHERE payment_intent_id=? AND checkout_session_id<>?').get(paymentIntentId, session.id))
        throw new Error('FIREHAWK_PAYMENT_REUSED');
      const inserted = this.database.prepare(`INSERT OR IGNORE INTO firehawk_purchases
        (stripe_event_id,checkout_session_id,payment_intent_id,pilot_id,entitled_pilot_id,account_id,entitlement,product,amount,currency,status,stripe_mode,customer_email,created_at,paid_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(event.id, session.id, paymentIntentId ?? null, pilotId, pilotId, accountId ?? null, firehawkProduct.entitlement, firehawkProduct.productId, firehawkProduct.amountCents,
          firehawkProduct.currency, 'paid', stripeMode, email ?? null, event.created * 1000, Date.now());
      if (inserted.changes === 0) return undefined;
      if (refundedAmount > 0) this.recordRefund({ id: event.id, created: event.created, livemode: event.livemode,
        paymentIntentId, amount: intent.amount, currency: intent.currency, refundedAmount, metadata: intent.metadata });
      const purchase = { pilotId, accountId, sessionId: session.id, paymentIntentId, reference: session.id.slice(-12), stripeMode, customerEmail: email, refundedAmount };
      apply(purchase);
      return purchase;
    });
  }

  async verifiedRefund(event: Stripe.Event): Promise<VerifiedStripeRefund | undefined> {
    if (!this.stripe || !stripeModeAcceptsEvent(this.mode, event.livemode) ||
        (event.type !== 'charge.refunded' && event.type !== 'refund.created' &&
         event.type !== 'refund.updated' && event.type !== 'charge.refund.updated')) return undefined;
    if (event.type !== 'charge.refunded' && event.data.object.status !== 'succeeded') return undefined;
    const supplied = event.data.object;
    const paymentIntentId = typeof supplied.payment_intent === 'string' ? supplied.payment_intent : supplied.payment_intent?.id;
    if (!paymentIntentId) return undefined;
    const chargeId = event.type === 'charge.refunded' ? event.data.object.id :
      typeof event.data.object.charge === 'string' ? event.data.object.charge : event.data.object.charge?.id;
    const { intent, charge, refundedAmount } = await verifiedStripePayment(this.stripe, paymentIntentId, event.livemode);
    if (chargeId !== charge.id || supplied.currency !== charge.currency ||
        (event.type === 'charge.refunded' && (event.data.object.livemode !== event.livemode || event.data.object.amount !== charge.amount)))
      throw new Error('STRIPE_REFUND_MISMATCH');
    if (!refundedAmount) return undefined;
    return { id: event.id, created: event.created, livemode: event.livemode, paymentIntentId, amount: charge.amount,
      currency: charge.currency, refundedAmount, metadata: intent.metadata };
  }

  recordRefund(event: VerifiedStripeRefund): FirehawkRefund | undefined {
    if (!this.ledgerEnabled || !stripeModeAcceptsEvent(this.mode, event.livemode)) return undefined;
    const { paymentIntentId, refundedAmount } = event;
    const stripeMode = this.mode;
    if (!paymentIntentId || event.currency !== firehawkProduct.currency || !Number.isSafeInteger(refundedAmount) ||
        refundedAmount < 0 || refundedAmount > event.amount) return undefined;
    const row = this.database.prepare(`SELECT checkout_session_id,COALESCE(entitled_pilot_id,pilot_id) entitled_pilot_id,amount,refunded_amount,status
      FROM firehawk_purchases WHERE payment_intent_id=? AND stripe_mode=? AND entitlement=? AND product=? LIMIT 1`)
      .get(paymentIntentId, stripeMode, firehawkProduct.entitlement, firehawkProduct.productId) as {
        checkout_session_id: string; entitled_pilot_id: string; amount: number; refunded_amount: number; status: string;
      } | undefined;
    if (!row && event.metadata.product === firehawkProduct.productId) throw new Error('FIREHAWK_REFUND_PURCHASE_PENDING');
    if (!row || event.amount !== row.amount || row.amount !== firehawkProduct.amountCents) return undefined;
    if (refundedAmount <= row.refunded_amount) return undefined;
    const fullRefund = refundedAmount >= row.amount;
    const updated = this.database.prepare(`UPDATE firehawk_purchases SET refunded_amount=?,refund_updated_at=?,refunded_at=CASE WHEN ? THEN ? ELSE refunded_at END,
      status=CASE WHEN ? THEN 'refunded' ELSE status END,recovery_hash=CASE WHEN ? THEN NULL ELSE recovery_hash END,
      recovery_created_at=CASE WHEN ? THEN NULL ELSE recovery_created_at END,last_refund_event_id=?
      WHERE checkout_session_id=? AND stripe_mode=? AND refunded_amount<?`)
      .run(refundedAmount, event.created * 1000, fullRefund ? 1 : 0, fullRefund ? event.created * 1000 : null,
        fullRefund ? 1 : 0, fullRefund ? 1 : 0, fullRefund ? 1 : 0, event.id, row.checkout_session_id, stripeMode, refundedAmount);
    if (updated.changes === 0) return undefined;
    return { pilotId: row.entitled_pilot_id, stripeMode, sessionId: row.checkout_session_id, reference: row.checkout_session_id.slice(-12), refundedAmount,
      refundDelta: refundedAmount - row.refunded_amount, fullRefund };
  }

  completedForPilot(pilotId: string): boolean {
    return this.ledgerEnabled && Boolean(this.database.prepare(`SELECT 1 FROM firehawk_purchases WHERE COALESCE(entitled_pilot_id,pilot_id)=? AND entitlement=? AND status='paid' AND stripe_mode=? LIMIT 1`).get(pilotId, firehawkProduct.entitlement, this.mode));
  }

  activeEntitlementOwners(): Array<{ pilotId: string; stripeMode: StripeMode }> {
    if (!this.ledgerEnabled) return [];
    return this.database.prepare(`SELECT DISTINCT COALESCE(entitled_pilot_id,pilot_id) AS pilotId,stripe_mode AS stripeMode
      FROM firehawk_purchases WHERE entitlement=? AND status='paid' AND stripe_mode=?`).all(firehawkProduct.entitlement, this.mode) as Array<{ pilotId: string; stripeMode: StripeMode }>;
  }

  status(pilotId: string, sessionId: string): { status: 'completed' | 'pending'; reference?: string; recoveryCode?: string } {
    if (!this.ledgerEnabled) return { status: 'pending' };
    const row = this.database.prepare(`SELECT checkout_session_id FROM firehawk_purchases WHERE pilot_id=? AND checkout_session_id=? AND status='paid' AND stripe_mode=?`).get(pilotId, sessionId, this.mode) as { checkout_session_id: string } | undefined;
    if (!row) return { status: 'pending' };
    const code = newRecoveryCode();
    const created = this.database.prepare('UPDATE firehawk_purchases SET recovery_hash=?,recovery_created_at=? WHERE pilot_id=? AND checkout_session_id=? AND recovery_hash IS NULL')
      .run(recoveryHash(code), Date.now(), pilotId, sessionId);
    return { status: 'completed', reference: row.checkout_session_id.slice(-12), recoveryCode: created.changes > 0 ? code : undefined };
  }

  restore(code: string, pilotId: string): { ok: boolean; recoveryCode?: string; reference?: string; previousPilotId?: string; sessionId?: string; stripeMode?: StripeMode } {
    if (!this.ledgerEnabled) return { ok: false };
    const normalized = code.replace(/-/g, '').trim().toUpperCase();
    if (!/^[A-Z0-9]{20}$/.test(normalized)) return { ok: false };
    const row = this.database.prepare("SELECT checkout_session_id,COALESCE(entitled_pilot_id,pilot_id) entitled_pilot_id,stripe_mode FROM firehawk_purchases WHERE recovery_hash=? AND status='paid' AND stripe_mode=?").get(recoveryHash(normalized), this.mode) as { checkout_session_id: string; entitled_pilot_id: string; stripe_mode: StripeMode } | undefined;
    if (!row) return { ok: false };
    const replacement = newRecoveryCode();
    const rotated = this.database.prepare("UPDATE firehawk_purchases SET recovery_hash=?,recovery_created_at=?,entitled_pilot_id=? WHERE checkout_session_id=? AND recovery_hash=? AND status='paid' AND stripe_mode=?")
      .run(recoveryHash(replacement), Date.now(), pilotId, row.checkout_session_id, recoveryHash(normalized), this.mode);
    return rotated.changes > 0 ? { ok: true, recoveryCode: replacement, reference: row.checkout_session_id.slice(-12), previousPilotId: row.entitled_pilot_id, sessionId: row.checkout_session_id, stripeMode: row.stripe_mode } : { ok: false };
  }

  metrics(): PurchaseMetricsByMode {
    const forMode = (mode: StripeMode): PurchaseMetrics => {
      const rows = this.database.prepare(`SELECT COALESCE(entitled_pilot_id,pilot_id) pilot_id,checkout_session_id,amount,refunded_amount,status,paid_at,customer_email FROM firehawk_purchases WHERE stripe_mode=? ORDER BY paid_at DESC LIMIT 30`).all(mode) as Array<{ pilot_id: string; checkout_session_id: string; amount: number; refunded_amount: number; status: string; paid_at: number; customer_email?: string }>;
      const summary = this.database.prepare(`SELECT COALESCE(SUM(CASE WHEN status='paid' THEN 1 ELSE 0 END),0) purchases,COALESCE(SUM(amount),0) gross_revenue,
        COALESCE(SUM(CASE WHEN refunded_amount>0 THEN 1 ELSE 0 END),0) refunded_purchases,COALESCE(SUM(refunded_amount),0) refunded_amount,
        COALESCE(SUM(amount-refunded_amount),0) net_revenue FROM firehawk_purchases WHERE stripe_mode=?`).get(mode) as { purchases: number; gross_revenue: number; refunded_purchases: number; refunded_amount: number; net_revenue: number };
      return { purchases: summary.purchases, grossRevenue: summary.gross_revenue, refundedPurchases: summary.refunded_purchases,
        refundedAmount: summary.refunded_amount, netRevenue: summary.net_revenue,
        rows: rows.map(row => ({ pilotId: row.pilot_id, reference: row.checkout_session_id.slice(-12), amount: row.amount,
          refundedAmount: row.refunded_amount, status: row.status, paidAt: row.paid_at, email: row.customer_email })) };
    };
    return { live: forMode('live'), test: forMode('test') };
  }
}
