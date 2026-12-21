import { addColumn, withSavepoint } from './database-schema.js';
import { createHash, createPrivateKey, randomUUID, X509Certificate } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import {
  Environment,
  InAppOwnershipType,
  SignedDataVerifier,
  Type,
  type JWSTransactionDecodedPayload,
} from '@apple/app-store-server-library';
import { GoogleAuth, OAuth2Client } from 'google-auth-library';
import { firehawkProduct } from '../../shared/aircraft-economy.mjs';
import { skyTokenPacks, type SkyTokenPackId } from '../../shared/sky-token-economy.mjs';
import { releaseEnvironment, type ReleaseEnvironment } from './release-config.js';
import type { PlayerProfileStore } from './player-profiles.js';

export type NativePurchaseProvider = 'apple' | 'google';
export type PurchaseAccount = { accountId?: string; pilotId: string };
export type VerifiedNativePurchase = {
  provider: NativePurchaseProvider;
  providerTransactionId: string;
  providerOriginalId?: string;
  productId: string;
  environment: 'sandbox' | 'production';
  purchasedAt: number;
  amountCents?: number;
  currency?: string;
  accountBinding?: string;
  active: boolean;
  revoked?: boolean;
  acknowledged?: boolean;
};
export type NativePurchaseGrant = {
  ok: boolean;
  reason?: 'ACCOUNT_REQUIRED' | 'INVALID_CONTEXT' | 'ACCOUNT_MISMATCH' | 'PURCHASE_INACTIVE';
  pilotId?: string;
  source?: string;
  duplicate?: boolean;
};

type AppleTokenPurchase = VerifiedNativePurchase & { packId: SkyTokenPackId; refundedQuantity: number };
type AppleNotice = {
  notificationId: string;
  withdrawalDigest?: string;
  purchase?: VerifiedNativePurchase;
  tokenEvent?: {
    type: 'ONE_TIME_CHARGE' | 'REFUND' | 'REVOKE' | 'REFUND_REVERSED';
    signedAt: number;
    transaction: AppleTokenPurchase;
  };
};

type PurchaseContextRow = {
  context_id: string; store_account_id: string; account_id: string; pilot_id: string;
  provider: NativePurchaseProvider; intent: 'purchase' | 'restore'; expires_at: number; consumed_at: number | null;
};
type LedgerRow = {
  provider: NativePurchaseProvider; provider_transaction_id: string; account_id: string | null;
  pilot_id: string; source: string; status: string; environment: string;
};

function nativeEnvironment(release: ReleaseEnvironment): VerifiedNativePurchase['environment'] | undefined {
  return release === 'production' ? 'production' : release === 'local' || release === 'staging' ? 'sandbox' : undefined;
}

const contextLifetimeMs = 30 * 60_000;
const productIds: Record<NativePurchaseProvider, string> = {
  apple: firehawkProduct.appleProductId,
  google: firehawkProduct.googleProductId,
};

function digest(value: string): string { return createHash('sha256').update(value).digest('base64url'); }
function safeIdentifier(value: string | undefined, max = 512): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= max && /^[A-Za-z0-9._:-]+$/.test(value);
}

function consentDigest(appTransactionId: string): string {
  return createHash('sha256').update(`airport-chaos:consent:${appTransactionId}`).digest('hex');
}

export class NativePurchaseLedger {
  private readonly database: DatabaseSync;
  private readonly environment?: VerifiedNativePurchase['environment'];

  constructor(databasePath: string, env: NodeJS.ProcessEnv = process.env, sharedDb?: DatabaseSync) {
    this.environment = nativeEnvironment(releaseEnvironment(env));
    this.database = sharedDb ?? new DatabaseSync(databasePath);
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS firehawk_purchase_contexts (
        context_id TEXT PRIMARY KEY,
        store_account_id TEXT NOT NULL UNIQUE,
        account_id TEXT NOT NULL,
        pilot_id TEXT NOT NULL,
        provider TEXT NOT NULL,
        intent TEXT NOT NULL DEFAULT 'purchase',
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        consumed_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS firehawk_purchase_contexts_expiry ON firehawk_purchase_contexts(expires_at);
      CREATE TABLE IF NOT EXISTS firehawk_purchase_ledger (
        provider TEXT NOT NULL,
        provider_transaction_id TEXT NOT NULL,
        provider_original_id TEXT,
        account_id TEXT,
        pilot_id TEXT NOT NULL,
        entitlement TEXT NOT NULL,
        product_id TEXT NOT NULL,
        amount INTEGER,
        currency TEXT,
        environment TEXT NOT NULL,
        source TEXT NOT NULL,
        status TEXT NOT NULL,
        verified_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        revoked_at INTEGER,
        PRIMARY KEY(provider,provider_transaction_id)
      );
      CREATE INDEX IF NOT EXISTS firehawk_purchase_ledger_account ON firehawk_purchase_ledger(account_id,status);
      CREATE INDEX IF NOT EXISTS firehawk_purchase_ledger_pilot ON firehawk_purchase_ledger(pilot_id,status);
      CREATE UNIQUE INDEX IF NOT EXISTS firehawk_purchase_ledger_original
        ON firehawk_purchase_ledger(provider,provider_original_id)
        WHERE provider_original_id IS NOT NULL AND provider IN ('apple','google');
      CREATE TABLE IF NOT EXISTS firehawk_purchase_notifications (
        provider TEXT NOT NULL,
        notification_id TEXT NOT NULL,
        received_at INTEGER NOT NULL,
        PRIMARY KEY(provider,notification_id)
      );
      CREATE TABLE IF NOT EXISTS firehawk_purchase_revocations (
        provider TEXT NOT NULL,
        provider_transaction_id TEXT NOT NULL,
        recorded_at INTEGER NOT NULL,
        PRIMARY KEY(provider,provider_transaction_id)
      );
    `);
    addColumn(this.database, 'firehawk_purchase_contexts', "intent TEXT NOT NULL DEFAULT 'purchase'");
    this.importStripeHistory();
  }

  private importStripeHistory(): void {
    const exists = this.database.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='firehawk_purchases'").get();
    if (!exists) return;
    this.database.exec(`INSERT OR IGNORE INTO firehawk_purchase_ledger(
      provider,provider_transaction_id,provider_original_id,account_id,pilot_id,entitlement,product_id,amount,currency,environment,source,status,verified_at,updated_at,revoked_at
    ) SELECT 'stripe',checkout_session_id,payment_intent_id,account_id,COALESCE(entitled_pilot_id,pilot_id),entitlement,product,amount,currency,
      stripe_mode,'stripe:' || stripe_mode,CASE WHEN status='paid' THEN 'active' ELSE status END,paid_at,
      COALESCE(refund_updated_at,paid_at),refunded_at FROM firehawk_purchases`);
  }

  createContext(identity: PurchaseAccount, provider: NativePurchaseProvider, nowOrIntent: number | 'purchase' | 'restore' = Date.now(), intent: 'purchase' | 'restore' = 'purchase'): { contextId: string; storeAccountId: string; productId: string } | undefined {
    if (!identity.accountId) return undefined;
    const now = typeof nowOrIntent === 'number' ? nowOrIntent : Date.now();
    const resolvedIntent = typeof nowOrIntent === 'string' ? nowOrIntent : intent;
    const contextId = randomUUID();
    const storeAccountId = digest(`airport-chaos:${contextId}`);
    this.database.prepare(`INSERT INTO firehawk_purchase_contexts
      (context_id,store_account_id,account_id,pilot_id,provider,intent,created_at,expires_at,consumed_at)
      VALUES(?,?,?,?,?,?,?,?,NULL)`).run(contextId, storeAccountId, identity.accountId, identity.pilotId, provider, resolvedIntent, now, now + contextLifetimeMs);
    return { contextId, storeAccountId, productId: productIds[provider] };
  }

  contextIntent(identity: PurchaseAccount, contextId: string, provider: NativePurchaseProvider, now = Date.now()): 'purchase' | 'restore' | undefined {
    if (!identity.accountId) return undefined;
    const row = this.database.prepare(`SELECT intent FROM firehawk_purchase_contexts WHERE context_id=? AND account_id=?
      AND pilot_id=? AND provider=? AND expires_at>?`).get(contextId, identity.accountId, identity.pilotId, provider, now) as
      { intent: 'purchase' | 'restore' } | undefined;
    return row?.intent;
  }

  recordVerified(identity: PurchaseAccount, contextId: string, purchase: VerifiedNativePurchase, now = Date.now()): NativePurchaseGrant {
    if (!identity.accountId) return { ok: false, reason: 'ACCOUNT_REQUIRED' };
    if (!this.environment || purchase.environment !== this.environment) return { ok: false, reason: 'INVALID_CONTEXT' };
    if (!purchase.active || purchase.revoked) return { ok: false, reason: 'PURCHASE_INACTIVE' };
    if (purchase.productId !== productIds[purchase.provider] || !safeIdentifier(purchase.providerTransactionId)) return { ok: false, reason: 'INVALID_CONTEXT' };
    try {
      return withSavepoint(this.database, () => this.recordActive(identity, contextId, purchase, now));
    } catch (error) {
      if (String(error).includes('UNIQUE constraint failed')) return { ok: false, reason: 'ACCOUNT_MISMATCH' };
      throw error;
    }
  }

  private recordActive(identity: PurchaseAccount, contextId: string, purchase: VerifiedNativePurchase, now: number): NativePurchaseGrant {
    // StoreKit restore transactions may have a different ID for the same original purchase.
    const original = purchase.provider === 'apple' ? purchase.providerOriginalId ?? purchase.providerTransactionId : null;
    const existing = this.database.prepare(`SELECT provider,provider_transaction_id,account_id,pilot_id,source,status,environment
      FROM firehawk_purchase_ledger WHERE provider=? AND (provider_transaction_id=? OR provider_original_id=?)`)
      .get(purchase.provider, purchase.providerTransactionId, original) as LedgerRow | undefined;
    if (existing) {
      if (existing.account_id !== identity.accountId || existing.pilot_id !== identity.pilotId) {
        return { ok: false, reason: 'ACCOUNT_MISMATCH' };
      }
      if (existing.provider_transaction_id !== purchase.providerTransactionId &&
          (this.contextIntent(identity, contextId, purchase.provider, now) !== 'restore' || purchase.accountBinding === contextId))
        return { ok: false, reason: 'INVALID_CONTEXT' };
      if (existing.status !== 'active' || existing.environment !== this.environment) {
        return { ok: false, reason: 'PURCHASE_INACTIVE' };
      }
      return { ok: true, pilotId: existing.pilot_id, source: existing.source, duplicate: true };
    }
    if (this.database.prepare('SELECT 1 FROM firehawk_purchase_revocations WHERE provider=? AND provider_transaction_id IN (?,?)')
      .get(purchase.provider, purchase.providerTransactionId, original)) {
      return { ok: false, reason: 'PURCHASE_INACTIVE' };
    }
    const context = this.database.prepare(`SELECT context_id,store_account_id,account_id,pilot_id,provider,intent,expires_at,consumed_at
      FROM firehawk_purchase_contexts WHERE context_id=?`).get(contextId) as PurchaseContextRow | undefined;
    if (!context || context.consumed_at !== null || context.expires_at <= now || context.provider !== purchase.provider ||
        context.account_id !== identity.accountId || context.pilot_id !== identity.pilotId) {
      return { ok: false, reason: 'INVALID_CONTEXT' };
    }
    let purchaseContext: PurchaseContextRow | undefined = context;
    if (context.intent === 'restore') {
      const bindingColumn = purchase.provider === 'apple' ? 'context_id' : 'store_account_id';
      purchaseContext = this.database.prepare(`SELECT context_id,store_account_id,account_id,pilot_id,provider,intent,expires_at,consumed_at
        FROM firehawk_purchase_contexts WHERE ${bindingColumn}=?`).get(purchase.accountBinding ?? '') as PurchaseContextRow | undefined;
    }
    const expectedBinding = purchase.provider === 'apple' ? purchaseContext?.context_id : purchaseContext?.store_account_id;
    if (!purchaseContext || purchaseContext.intent !== 'purchase' || purchaseContext.consumed_at !== null ||
        purchaseContext.provider !== purchase.provider || purchaseContext.account_id !== identity.accountId ||
        purchaseContext.pilot_id !== identity.pilotId || purchase.accountBinding !== expectedBinding) {
      return { ok: false, reason: 'INVALID_CONTEXT' };
    }
    const source = `${purchase.provider}:${digest(purchase.providerTransactionId).slice(0, 48)}`;
    this.database.prepare(`INSERT INTO firehawk_purchase_ledger(
      provider,provider_transaction_id,provider_original_id,account_id,pilot_id,entitlement,product_id,amount,currency,environment,source,status,verified_at,updated_at,revoked_at
    ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,NULL)`).run(
      purchase.provider, purchase.providerTransactionId, purchase.providerOriginalId ?? null, context.account_id, identity.pilotId,
      firehawkProduct.entitlement, purchase.productId, purchase.amountCents ?? null, purchase.currency ?? null,
      purchase.environment, source, 'active', now, now,
    );
    const consumed = this.database.prepare('UPDATE firehawk_purchase_contexts SET consumed_at=? WHERE context_id=? AND consumed_at IS NULL AND expires_at>?')
      .run(now, contextId, now);
    if (!consumed.changes) throw new Error('PURCHASE_CONTEXT_RACE');
    if (purchaseContext.context_id !== contextId) {
      const purchaseConsumed = this.database.prepare('UPDATE firehawk_purchase_contexts SET consumed_at=? WHERE context_id=? AND consumed_at IS NULL')
        .run(now, purchaseContext.context_id);
      if (!purchaseConsumed.changes) throw new Error('PURCHASE_CONTEXT_RACE');
    }
    return { ok: true, pilotId: identity.pilotId, source, duplicate: false };
  }

  recordStripePurchase(input: { transactionId: string; originalId?: string; accountId?: string; pilotId: string; mode: 'test' | 'live'; verifiedAt?: number }): void {
    const now = input.verifiedAt ?? Date.now();
    this.database.prepare(`INSERT INTO firehawk_purchase_ledger(
      provider,provider_transaction_id,provider_original_id,account_id,pilot_id,entitlement,product_id,amount,currency,environment,source,status,verified_at,updated_at,revoked_at
    ) VALUES('stripe',?,?,?,?,?,?,?,?,?,?,'active',?,?,NULL)`).run(
      input.transactionId, input.originalId ?? null, input.accountId ?? null, input.pilotId, firehawkProduct.entitlement,
      firehawkProduct.productId, firehawkProduct.amountCents, firehawkProduct.currency, input.mode, `stripe:${input.mode}`, now, now,
    );
  }

  transferStripePurchase(sessionId: string, mode: 'test' | 'live', pilotId: string, accountId: string): void {
    const update = this.database.prepare(`UPDATE firehawk_purchase_ledger SET pilot_id=?,account_id=?,updated_at=?
      WHERE provider='stripe' AND provider_transaction_id=? AND environment=? AND status='active'`)
      .run(pilotId, accountId, Date.now(), sessionId, mode);
    if (update.changes !== 1) throw new Error('STRIPE_RECOVERY_LEDGER_MISMATCH');
  }

  recordStripeRefund(transactionId: string, refundedAt = Date.now()): void {
    const update = this.database.prepare("UPDATE firehawk_purchase_ledger SET status='refunded',revoked_at=?,updated_at=? WHERE provider='stripe' AND provider_transaction_id=?")
      .run(refundedAt, refundedAt, transactionId);
    if (update.changes !== 1) throw new Error('STRIPE_REFUND_LEDGER_MISMATCH');
  }

  recordNotification(provider: NativePurchaseProvider, notificationId: string, now = Date.now()): boolean {
    if (!safeIdentifier(notificationId, 256)) return false;
    return this.database.prepare('INSERT OR IGNORE INTO firehawk_purchase_notifications(provider,notification_id,received_at) VALUES(?,?,?)')
      .run(provider, notificationId, now).changes > 0;
  }

  recordAppleWithdrawal(notificationId: string, transactionDigest: string): void {
    if (!safeIdentifier(notificationId, 128) || !/^[a-f0-9]{64}$/.test(transactionDigest))
      throw new Error('APPLE_WITHDRAWAL_INVALID');
    withSavepoint(this.database, () => {
      this.recordNotification('apple', notificationId);
      this.recordNotification('apple', `withdrawn:${transactionDigest}`);
    });
  }

  appleConsentWithdrawn(transactionDigest: string): boolean {
    return Boolean(this.database.prepare(`SELECT 1 FROM firehawk_purchase_notifications
      WHERE provider='apple' AND notification_id=?`).get(`withdrawn:${transactionDigest}`));
  }

  // Apply the same ledger and environment boundary as server notifications
  // before a device receipt can reach a wallet, including unfinished orders.
  recordVerifiedTokens(profiles: PlayerProfileStore, identity: PurchaseAccount, provider: NativePurchaseProvider,
                       contextId: string, tx: VerifiedNativePurchase & { packId: SkyTokenPackId }) {
    if (!this.environment || tx.environment !== this.environment || profiles.purchaseDatabase !== this.database ||
        !identity.accountId || tx.provider !== provider || !tx.active || tx.revoked) throw new Error('NATIVE_SETTLEMENT_INVALID');
    return profiles.recordVerifiedSkyTokenPurchase({
      pilotId: identity.pilotId, accountId: identity.accountId, provider, contextId,
      transactionId: tx.providerTransactionId, packId: tx.packId, productId: tx.productId,
      amountCents: tx.amountCents, currency: tx.currency, environment: tx.environment,
      purchasedAt: tx.purchasedAt, accountBinding: tx.accountBinding,
    });
  }

  // The Apple-signed appAccountToken names the original checkout. A device
  // doesn't need to be online for the same durable, account-bound grant.
  settleAppleTokens(profiles: PlayerProfileStore, id: string, event: NonNullable<AppleNotice['tokenEvent']>) {
    const { type, signedAt, transaction: tx } = event;
    if (profiles.purchaseDatabase !== this.database || tx.provider !== 'apple' || tx.environment !== this.environment ||
        !safeIdentifier(id, 128)) throw new Error('APPLE_SETTLEMENT_INVALID');
    return profiles.purchaseTransaction(() => {
      if (!this.recordNotification('apple', id)) return;
      const existing = this.database.prepare(`SELECT pilot_id,account_id,pack_id,environment,product_id FROM sky_token_purchases
        WHERE provider='apple' AND provider_transaction_id=?`).get(tx.providerTransactionId);
      if (existing && (existing.environment !== this.environment || existing.pack_id !== tx.packId || existing.product_id !== tx.productId))
        throw new Error('APPLE_RECEIPT_MISMATCH');
      const owner = this.database.prepare(`SELECT pilot_id,account_id FROM sky_token_purchase_contexts
        WHERE provider='apple' AND context_id=? AND pack_id=?`).get(tx.accountBinding ?? '', tx.packId) as
        { pilot_id: string; account_id: string } | undefined;
      // Never transfer an existing receipt, even if Apple returns a modified
      // account token. A refund with no token still uses the exact receipt.
      if (existing && owner && (existing.pilot_id !== owner.pilot_id || existing.account_id !== owner.account_id))
        throw new Error('APPLE_RECEIPT_OWNER_MISMATCH');

      if (type !== 'ONE_TIME_CHARGE') {
        // Notifications retry and can arrive out of order. Store Apple's most
        // recent signed adjustment in the existing provider receipt index.
        const latest = this.database.prepare(`INSERT INTO firehawk_purchase_notifications(provider,notification_id,received_at)
          VALUES ('apple',?,?) ON CONFLICT(provider,notification_id) DO UPDATE SET received_at=excluded.received_at
          WHERE received_at<excluded.received_at`).run(`adjustment:${tx.providerTransactionId}`, signedAt);
        if (!latest.changes) return;
      }
      if (existing) {
        if (type === 'ONE_TIME_CHARGE') return;
        if (type === 'REFUND_REVERSED') return profiles.reverseAppleTokenRefund(tx.providerTransactionId, signedAt);
        const refund = profiles.refundVerifiedSkyTokenPurchase('apple', tx.providerTransactionId, tx.refundedQuantity, signedAt);
        return refund.applied ? refund.profile?.pilotId : undefined;
      }
      if (!tx.accountBinding) throw new Error('APPLE_TOKEN_BINDING_REQUIRED');
      if (!owner) throw new Error('APPLE_TOKEN_CONTEXT_UNKNOWN');
      const grant = profiles.recordVerifiedSkyTokenPurchase({
        pilotId: owner.pilot_id, accountId: owner.account_id, provider: 'apple', transactionId: tx.providerTransactionId,
        packId: tx.packId, productId: tx.productId, accountBinding: tx.accountBinding, environment: tx.environment,
        purchasedAt: tx.purchasedAt, amountCents: tx.amountCents, currency: tx.currency, initialRefundedQuantity: tx.refundedQuantity,
      });
      if (grant.applied) return owner.pilot_id;
    });
  }

  revoke(provider: NativePurchaseProvider, providerTransactionId: string, now = Date.now(), originalId?: string): { pilotId: string; source: string } | undefined {
    if (!this.environment || !safeIdentifier(providerTransactionId)) return undefined;
    // A refund can arrive before the device sends its first proof. Use the
    // stable original StoreKit ID for both the marker and later restorations.
    const original = provider === 'apple' && safeIdentifier(originalId) ? originalId : providerTransactionId;
    this.database.prepare(`INSERT OR IGNORE INTO firehawk_purchase_revocations(provider,provider_transaction_id,recorded_at)
      SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM firehawk_purchase_ledger WHERE provider=? AND
        (provider_transaction_id IN (?,?) OR provider_original_id=?))`)
      .run(provider, original, now, provider, providerTransactionId, original, provider === 'apple' ? original : null);
    const row = this.database.prepare(`UPDATE firehawk_purchase_ledger SET status='revoked',revoked_at=?,updated_at=?
      WHERE provider=? AND (provider_transaction_id IN (?,?) OR provider_original_id=?) AND environment=? AND status='active'
      RETURNING pilot_id,source`)
      .get(now, now, provider, providerTransactionId, original, provider === 'apple' ? original : null, this.environment) as { pilot_id: string; source: string } | undefined;
    return row && { pilotId: row.pilot_id, source: row.source };
  }

  activeEntitlementOwners(): Array<{ pilotId: string; source: string }> {
    if (!this.environment) return [];
    return this.database.prepare(`SELECT DISTINCT pilot_id AS pilotId,source FROM firehawk_purchase_ledger
      WHERE entitlement=? AND status='active' AND environment=CASE WHEN provider='stripe' THEN ? ELSE ? END`)
      .all(firehawkProduct.entitlement, this.environment === 'production' ? 'live' : 'test', this.environment) as Array<{ pilotId: string; source: string }>;
  }

  activeNativeSourcesForPilot(pilotId: string): string[] {
    if (!this.environment) return [];
    return (this.database.prepare(`SELECT DISTINCT source FROM firehawk_purchase_ledger
      WHERE pilot_id=? AND provider IN ('apple','google') AND entitlement=? AND status='active' AND environment=?`)
      .all(pilotId, firehawkProduct.entitlement, this.environment) as Array<{ source: string }>)
      .map(row => row.source);
  }

  hasActiveSource(pilotId: string, source: string): boolean {
    if (!this.environment) return false;
    return Boolean(this.database.prepare(`SELECT 1 FROM firehawk_purchase_ledger WHERE pilot_id=? AND source=? AND status='active'
      AND environment=CASE WHEN provider='stripe' THEN ? ELSE ? END LIMIT 1`)
      .get(pilotId, source, this.environment === 'production' ? 'live' : 'test', this.environment));
  }

  prune(now = Date.now()): void {
    this.database.prepare("DELETE FROM firehawk_purchase_contexts WHERE expires_at<=? AND (consumed_at IS NOT NULL OR intent='restore')").run(now - 24 * 60 * 60_000);
  }
}

type GoogleProductPurchase = {
  purchaseTimeMillis?: string; purchaseState?: number; consumptionState?: number; orderId?: string;
  acknowledgementState?: number; purchaseType?: number; productId?: string; quantity?: number;
  obfuscatedExternalAccountId?: string; refundableQuantity?: number;
};

export function googlePurchaseStatus({ purchaseState, refundableQuantity }: GoogleProductPurchase): { active: boolean; revoked: boolean } {
  // Pending or unknown states must neither grant an item nor permanently revoke it.
  return {
    active: purchaseState === 0 && (refundableQuantity === undefined || refundableQuantity === 1),
    revoked: purchaseState === 1 || (purchaseState === 0 && refundableQuantity === 0),
  };
}

export class NativePurchaseVerifier {
  readonly appleEnabled: boolean;
  readonly googleEnabled: boolean;
  readonly googleRefundNotificationsEnabled: boolean;
  private readonly expectedEnvironment?: VerifiedNativePurchase['environment'];
  private readonly checkout: Readonly<Record<NativePurchaseProvider, boolean>>;
  private readonly appleVerifier?: SignedDataVerifier;
  private readonly appleEnvironment?: Environment;
  private readonly staging: boolean;
  private readonly googleAuth?: GoogleAuth;
  private readonly googlePushVerifier = new OAuth2Client();
  private readonly googlePushAudience?: string;
  private readonly googlePushServiceAccount?: string;

  constructor(env: NodeJS.ProcessEnv = process.env) {
    const release = releaseEnvironment(env);
    this.staging = release === 'staging';
    this.expectedEnvironment = nativeEnvironment(release);
    const environmentValue = env.AIRPORT_CHAOS_APPLE_IAP_ENVIRONMENT;
    const environment = environmentValue === 'production' ? Environment.PRODUCTION : environmentValue === 'sandbox' ? Environment.SANDBOX : undefined;
    const roots = (env.AIRPORT_CHAOS_APPLE_IAP_ROOT_CERTIFICATES_BASE64 ?? '').split(',').map(value => value.trim()).filter(Boolean).flatMap(value => {
      try { const root = Buffer.from(value, 'base64'); new X509Certificate(root); return [root]; }
      catch { return []; }
    });
    const appleId = env.AIRPORT_CHAOS_APPLE_IAP_APP_APPLE_ID ?? '';
    const appAppleId = /^[1-9]\d*$/.test(appleId) && Number.isSafeInteger(Number(appleId)) ? Number(appleId) : undefined;
    if (environment && environmentValue === this.expectedEnvironment && roots.length > 0 && (environment === Environment.SANDBOX || appAppleId)) {
      this.appleEnvironment = environment;
      this.appleVerifier = new SignedDataVerifier(roots, true, environment, 'com.vadensoftware.airportchaos', appAppleId);
    }
    this.appleEnabled = Boolean(this.appleVerifier);

    const serviceAccountEmail = /^[\w.-]+@[a-z0-9.-]+\.gserviceaccount\.com$/;
    const serviceAccountValue = env.AIRPORT_CHAOS_GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
    if (this.expectedEnvironment && serviceAccountValue) {
      try {
        const { type, client_email, private_key } = JSON.parse(serviceAccountValue);
        if (type === 'service_account' && typeof client_email === 'string' && serviceAccountEmail.test(client_email) &&
            typeof private_key === 'string' && createPrivateKey(private_key).asymmetricKeyType === 'rsa') {
          this.googleAuth = new GoogleAuth({ credentials: { client_email, private_key }, scopes: ['https://www.googleapis.com/auth/androidpublisher'] });
        }
      } catch { /* disabled rather than accepting malformed credentials */ }
    }
    this.googleEnabled = Boolean(this.googleAuth);
    const audience = env.AIRPORT_CHAOS_GOOGLE_PLAY_PUBSUB_AUDIENCE;
    const account = env.AIRPORT_CHAOS_GOOGLE_PLAY_PUBSUB_SERVICE_ACCOUNT;
    if (this.expectedEnvironment && env.AIRPORT_CHAOS_WEB_ORIGIN &&
        audience === `${env.AIRPORT_CHAOS_WEB_ORIGIN}/api/store/google/notifications` && account && serviceAccountEmail.test(account)) {
      this.googlePushAudience = audience;
      this.googlePushServiceAccount = account;
    }
    this.googleRefundNotificationsEnabled = this.googleEnabled && Boolean(this.googlePushAudience && this.googlePushServiceAccount);

    // Legacy master-off installations stay off unless the independent iOS
    // launch has been explicitly selected with both web switches disabled.
    const commerce = release === 'production' && env.AIRPORT_CHAOS_SKY_TOKEN_COMMERCE_ENABLED === 'true';
    const independent = env.AIRPORT_CHAOS_SKY_TOKEN_IOS_INDEPENDENT === 'true' &&
      env.AIRPORT_CHAOS_SKY_TOKEN_COMMERCE_ENABLED === 'false' && env.AIRPORT_CHAOS_SKY_TOKEN_LIVE_ENABLED === 'false';
    const iosEnabled = env.AIRPORT_CHAOS_SKY_TOKEN_IOS_ENABLED === 'true';
    const sandboxEnabled = env.AIRPORT_CHAOS_SKY_TOKEN_IOS_SANDBOX_ENABLED === 'true';
    this.checkout = {
      apple: this.appleEnabled && (
        (release === 'production' && iosEnabled && !sandboxEnabled && (commerce || independent)) ||
        (release === 'staging' && sandboxEnabled && !iosEnabled)),
      google: commerce && env.AIRPORT_CHAOS_SKY_TOKEN_ANDROID_ENABLED === 'true' && this.googleRefundNotificationsEnabled,
    };
  }

  skyTokenCheckoutEnabled(provider: NativePurchaseProvider): boolean {
    return this.checkout[provider] === true;
  }

  private googleEnvironment({ purchaseType }: GoogleProductPurchase): VerifiedNativePurchase['environment'] {
    // Standard Play purchases omit purchaseType. Type 0 is a license tester.
    const environment = purchaseType === 0 ? 'sandbox' : 'production';
    if (environment !== this.expectedEnvironment || (purchaseType !== undefined && ![0, 1, 2].includes(purchaseType)))
      throw new Error('GOOGLE_PURCHASE_ENVIRONMENT_INVALID');
    return environment;
  }

  async verifyApple(signedTransaction: string): Promise<VerifiedNativePurchase> {
    if (!this.appleVerifier || !this.appleEnvironment || signedTransaction.length < 100 || signedTransaction.length > 32_000) throw new Error('APPLE_PURCHASE_UNAVAILABLE');
    const transaction = await this.appleVerifier.verifyAndDecodeTransaction(signedTransaction);
    return this.appleFirehawkProof(transaction);
  }

  private appleFirehawkProof(transaction: JWSTransactionDecodedPayload): VerifiedNativePurchase {
    const expectedEnvironment = this.appleEnvironment === Environment.PRODUCTION ? 'production' : 'sandbox';
    const active = transaction.revocationDate === undefined;
    if (!safeIdentifier(transaction.transactionId, 128) || transaction.productId !== firehawkProduct.appleProductId ||
        transaction.bundleId !== 'com.vadensoftware.airportchaos' || transaction.environment !== this.appleEnvironment ||
        transaction.type !== Type.NON_CONSUMABLE || transaction.inAppOwnershipType !== InAppOwnershipType.PURCHASED ||
        transaction.quantity !== 1 || !Number.isFinite(transaction.purchaseDate)) throw new Error('APPLE_PURCHASE_INVALID');
    const currency = typeof transaction.currency === 'string' ? transaction.currency.toLowerCase() : undefined;
    const amountCents = Number.isSafeInteger(transaction.price) ? Math.round(transaction.price! / 10) : undefined;
    if (currency === firehawkProduct.currency && amountCents !== firehawkProduct.amountCents) throw new Error('APPLE_PURCHASE_PRICE_MISMATCH');
    return {
      provider: 'apple', providerTransactionId: transaction.transactionId,
      providerOriginalId: safeIdentifier(transaction.originalTransactionId, 128) ? transaction.originalTransactionId : transaction.transactionId,
      productId: transaction.productId, environment: expectedEnvironment, purchasedAt: transaction.purchaseDate!,
      amountCents, currency, accountBinding: transaction.appAccountToken, active,
    };
  }

  async verifySkyTokenApple(signedTransaction: string): Promise<AppleTokenPurchase> {
    if (!this.appleVerifier || !this.appleEnvironment || signedTransaction.length < 100 || signedTransaction.length > 32_000) throw new Error('APPLE_PURCHASE_UNAVAILABLE');
    const transaction = await this.appleVerifier.verifyAndDecodeTransaction(signedTransaction);
    return this.appleTokenProof(transaction);
  }

  private appleTokenProof(transaction: JWSTransactionDecodedPayload): AppleTokenPurchase {
    const packId = (Object.keys(skyTokenPacks) as SkyTokenPackId[]).find(id => skyTokenPacks[id].appleProductId === transaction.productId);
    if (!packId || !safeIdentifier(transaction.transactionId, 128) || transaction.bundleId !== 'com.vadensoftware.airportchaos' ||
        transaction.environment !== this.appleEnvironment || transaction.type !== Type.CONSUMABLE ||
        transaction.inAppOwnershipType !== InAppOwnershipType.PURCHASED || transaction.quantity !== 1 ||
        !Number.isFinite(transaction.purchaseDate)) throw new Error('APPLE_TOKEN_PURCHASE_INVALID');
    const currency = typeof transaction.currency === 'string' ? transaction.currency.toLowerCase() : undefined;
    const amountCents = Number.isSafeInteger(transaction.price) ? Math.round(transaction.price! / 10) : undefined;
    if (transaction.storefront === 'USA' && (currency !== 'usd' || transaction.price !== skyTokenPacks[packId].usdCents * 10))
      throw new Error('APPLE_TOKEN_PRICE_MISMATCH');
    const revoked = transaction.revocationDate !== undefined;
    const percentage = transaction.revocationPercentage ?? (revoked ? 100_000 : 0);
    if (!Number.isSafeInteger(percentage) || percentage < 0 || percentage > 100_000 ||
        (!revoked && percentage !== 0) || (revoked && !Number.isSafeInteger(transaction.revocationDate)) ||
        (transaction.revocationType === 'REFUND_PRORATED' && transaction.revocationPercentage === undefined))
      throw new Error('APPLE_TOKEN_REVOCATION_INVALID');
    return { provider: 'apple', providerTransactionId: transaction.transactionId,
      productId: transaction.productId!, environment: this.appleEnvironment === Environment.PRODUCTION ? 'production' : 'sandbox',
      purchasedAt: transaction.purchaseDate!, amountCents, currency, accountBinding: transaction.appAccountToken?.toLowerCase(),
      active: !revoked, packId, refundedQuantity: Math.floor(skyTokenPacks[packId].tokens * percentage / 100_000) };
  }

  // A sandbox AppTransaction proves only which store signed this installation.
  // It cannot authenticate a pilot, choose a wallet or authorize a grant.
  async verifyAppleReview(signed: unknown, digest: unknown): Promise<string> {
    if (!this.staging || !this.appleVerifier || this.appleEnvironment !== Environment.SANDBOX ||
        typeof signed !== 'string' || signed.length < 100 || signed.length > 32_000 ||
        typeof digest !== 'string' || !/^[0-9a-f]{64}$/.test(digest)) throw new Error('APPLE_REVIEW_UNAVAILABLE');
    const app = await this.appleVerifier.verifyAndDecodeAppTransaction(signed);
    if (app.bundleId !== 'com.vadensoftware.airportchaos' || app.receiptType !== Environment.SANDBOX ||
        !safeIdentifier(app.appTransactionId, 128) || consentDigest(app.appTransactionId) !== digest)
      throw new Error('APPLE_REVIEW_INVALID');
    return digest;
  }

  async decodeAppleNotification(signedPayload: string): Promise<AppleNotice> {
    if (!this.appleVerifier || signedPayload.length < 100 || signedPayload.length > 64_000) throw new Error('APPLE_NOTIFICATION_INVALID');
    const notification = await this.appleVerifier.verifyAndDecodeNotification(signedPayload);
    if (!safeIdentifier(notification.notificationUUID, 128)) throw new Error('APPLE_NOTIFICATION_INVALID');
    const notificationId = notification.notificationUUID;
    const type = notification.notificationType;
    if (type === 'RESCIND_CONSENT') {
      const signed = notification.appData?.signedAppTransactionInfo;
      if (!signed || notification.data || !this.appleEnvironment) throw new Error('APPLE_WITHDRAWAL_INVALID');
      const app = await this.appleVerifier.verifyAndDecodeAppTransaction(signed);
      if (app.bundleId !== 'com.vadensoftware.airportchaos' || app.receiptType !== this.appleEnvironment ||
          !safeIdentifier(app.appTransactionId, 128)) throw new Error('APPLE_WITHDRAWAL_INVALID');
      return { notificationId, withdrawalDigest: consentDigest(app.appTransactionId) };
    }
    if (type === 'TEST' || type === 'REFUND_DECLINED' || type === 'CONSUMPTION_REQUEST') return { notificationId };
    const signedTransaction = notification.data?.signedTransactionInfo;
    if (!signedTransaction || !Number.isSafeInteger(notification.signedDate) ||
        (type !== 'ONE_TIME_CHARGE' && type !== 'REFUND' && type !== 'REFUND_REVERSED' && type !== 'REVOKE'))
      throw new Error('APPLE_NOTIFICATION_UNSUPPORTED');
    const transaction = await this.appleVerifier.verifyAndDecodeTransaction(signedTransaction);
    if ((type === 'REFUND' || type === 'REVOKE') !== (transaction.revocationDate !== undefined))
      throw new Error('APPLE_NOTIFICATION_STATUS_INVALID');
    if (transaction.productId === firehawkProduct.appleProductId)
      return { notificationId, purchase: this.appleFirehawkProof(transaction) };
    return { notificationId, tokenEvent: { type, signedAt: notification.signedDate!, transaction: this.appleTokenProof(transaction) } };
  }

  async verifyGoogle(purchaseToken: string): Promise<VerifiedNativePurchase> {
    const purchase = await this.googlePurchase(purchaseToken);
    if (purchase.productId !== firehawkProduct.googleProductId || (purchase.quantity ?? 1) !== 1 || purchase.consumptionState !== 0 ||
        !safeIdentifier(purchase.orderId, 256) || !Number.isFinite(Number(purchase.purchaseTimeMillis))) throw new Error('GOOGLE_PURCHASE_INVALID');
    return {
      provider: 'google', providerTransactionId: digest(purchaseToken), providerOriginalId: purchase.orderId,
      productId: purchase.productId, environment: this.googleEnvironment(purchase),
      purchasedAt: Number(purchase.purchaseTimeMillis), accountBinding: purchase.obfuscatedExternalAccountId,
      ...googlePurchaseStatus(purchase),
      acknowledged: purchase.acknowledgementState === 1,
    };
  }

  async verifySkyTokenGoogle(purchaseToken: string, productId: string): Promise<VerifiedNativePurchase & { packId: SkyTokenPackId }> {
    const packId = (Object.keys(skyTokenPacks) as SkyTokenPackId[]).find(id => skyTokenPacks[id].googleProductId === productId);
    if (!packId) throw new Error('GOOGLE_TOKEN_PRODUCT_INVALID');
    const purchase = await this.googlePurchase(purchaseToken, productId);
    if (purchase.productId !== productId || (purchase.quantity ?? 1) !== 1 || ![0, 1].includes(purchase.consumptionState ?? -1) ||
        !safeIdentifier(purchase.orderId, 256) || !Number.isFinite(Number(purchase.purchaseTimeMillis))) throw new Error('GOOGLE_TOKEN_PURCHASE_INVALID');
    return { provider: 'google', providerTransactionId: digest(purchaseToken), productId,
      environment: this.googleEnvironment(purchase), purchasedAt: Number(purchase.purchaseTimeMillis),
      accountBinding: purchase.obfuscatedExternalAccountId,
      ...googlePurchaseStatus(purchase), packId };
  }

  async acknowledgeGoogle(purchaseToken: string): Promise<void> {
    if (!this.googleAuth) throw new Error('GOOGLE_PURCHASE_UNAVAILABLE');
    const client = await this.googleAuth.getClient();
    const token = await client.getAccessToken();
    if (!token.token) throw new Error('GOOGLE_PURCHASE_UNAVAILABLE');
    const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.vadensoftware.airportchaos/purchases/products/${encodeURIComponent(firehawkProduct.googleProductId)}/tokens/${encodeURIComponent(purchaseToken)}:acknowledge`;
    const response = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token.token}`, 'Content-Type': 'application/json' }, body: '{}' });
    if (!response.ok && response.status !== 409) throw new Error('GOOGLE_ACKNOWLEDGEMENT_FAILED');
  }

  async verifyGooglePushAuthorization(authorization: string | undefined): Promise<boolean> {
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';
    if (!token || !this.googlePushAudience || !this.googlePushServiceAccount) return false;
    try {
      const ticket = await this.googlePushVerifier.verifyIdToken({ idToken: token, audience: this.googlePushAudience });
      const payload = ticket.getPayload();
      return payload?.email === this.googlePushServiceAccount && payload.email_verified === true;
    } catch { return false; }
  }

  private async googlePurchase(purchaseToken: string, productId: string = firehawkProduct.googleProductId): Promise<GoogleProductPurchase> {
    if (!this.googleAuth || purchaseToken.length < 20 || purchaseToken.length > 4_096) throw new Error('GOOGLE_PURCHASE_UNAVAILABLE');
    const client = await this.googleAuth.getClient();
    const token = await client.getAccessToken();
    if (!token.token) throw new Error('GOOGLE_PURCHASE_UNAVAILABLE');
    const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.vadensoftware.airportchaos/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(purchaseToken)}`;
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token.token}`, Accept: 'application/json' } });
    if (!response.ok) throw new Error('GOOGLE_PURCHASE_INVALID');
    return await response.json() as GoogleProductPurchase;
  }
}

function googleOneTimeProduct(body: unknown): { purchaseToken: string; productId: string } | undefined {
  const message = body && typeof body === 'object' ? (body as { message?: { data?: unknown } }).message : undefined;
  if (!message || typeof message.data !== 'string' || message.data.length > 32_000) return undefined;
  try {
    const decoded = JSON.parse(Buffer.from(message.data, 'base64').toString('utf8')) as {
      packageName?: unknown; oneTimeProductNotification?: { purchaseToken?: unknown; sku?: unknown };
    };
    const notification = decoded.oneTimeProductNotification;
    if (decoded.packageName !== 'com.vadensoftware.airportchaos' || typeof notification?.sku !== 'string' ||
        typeof notification.purchaseToken !== 'string' || notification.purchaseToken.length < 20 || notification.purchaseToken.length > 4096) return undefined;
    return { purchaseToken: notification.purchaseToken, productId: notification.sku };
  } catch { return undefined; }
}

export function googleNotificationToken(body: unknown): string | undefined {
  const notice = googleOneTimeProduct(body);
  return notice?.productId === firehawkProduct.googleProductId ? notice.purchaseToken : undefined;
}

export function googleSkyTokenNotification(body: unknown): { purchaseToken: string; productId: string } | undefined {
  const notice = googleOneTimeProduct(body);
  return notice && Object.values(skyTokenPacks).some(pack => pack.googleProductId === notice.productId) ? notice : undefined;
}

export function googleVoidedPurchaseNotification(body: unknown): string | undefined {
  const message = body && typeof body === 'object' ? (body as { message?: { data?: unknown } }).message : undefined;
  if (!message || typeof message.data !== 'string' || message.data.length > 32_000) return undefined;
  try {
    const decoded = JSON.parse(Buffer.from(message.data, 'base64').toString('utf8')) as {
      packageName?: unknown;
      voidedPurchaseNotification?: { productType?: unknown; refundType?: unknown; purchaseToken?: unknown };
    };
    const notice = decoded.voidedPurchaseNotification;
    return decoded.packageName === 'com.vadensoftware.airportchaos' && notice?.productType === 2 &&
      (notice.refundType === 1 || notice.refundType === undefined) &&
      typeof notice.purchaseToken === 'string' && notice.purchaseToken.length >= 20 && notice.purchaseToken.length <= 4096
      ? notice.purchaseToken : undefined;
  } catch { return undefined; }
}
