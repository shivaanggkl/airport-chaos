import type { DatabaseSync } from 'node:sqlite';

const day = 86_400_000;
type Metric = [string, number | string];
type Section = [string, Metric[]];

// Run only on a private report request. Each deployment owns its account, wallet and receipt database.
// Use final ledger states rather than counting clicks, callbacks, transitions or retries as outcomes.
export function outcomeSections(db: DatabaseSync, now: number, environment?: string, includeOptional = false): Section[] {
  const since = now - 30 * day;
  const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row => row.name));
  const sections: Section[] = [];
  if (includeOptional) {
    const modes = db.prepare(`SELECT json_extract(metadata,'$.mode') mode,COUNT(*) starts FROM analytics_events
      WHERE event_name='session_started' AND created_at BETWEEN ? AND ? AND json_valid(metadata)
        AND json_extract(metadata,'$.mode') IS NOT NULL ${environment ? 'AND environment=?' : ''}
      GROUP BY mode ORDER BY starts DESC`).all(since, now, ...(environment ? [environment] : []));
    sections.push(['Gameplay sessions by mode · 30 days', modes.map(row => [String(row.mode), Number(row.starts)])]);
  }
  if (tables.has('pilot_tutorial_state')) {
    const training = db.prepare(`SELECT COUNT(*) FILTER (WHERE status='completed') completed,
      COUNT(*) FILTER (WHERE status='skipped') skipped,
      COUNT(*) FILTER (WHERE status='started' AND updated_at<=?) inactive,
      COUNT(*) FILTER (WHERE status='started' AND updated_at>?) recent FROM pilot_tutorial_state`)
      .get(now - day, now - day)!;
    sections.push(['Training · current pilot states', [
      ['Completed', Number(training.completed)], ['Skipped', Number(training.skipped)],
      ['Started · updated within 24h', Number(training.recent)], ['Unfinished ≥24h (possible drop-off)', Number(training.inactive)],
    ]]);
  }
  if (tables.has('journey_attempts')) {
    // Restarting a mission creates an attempt. Resuming the same attempt does not.
    const missions = db.prepare(`SELECT COALESCE(j.bonus_slot_id,j.mission_id) mission,COUNT(*) starts,
        COUNT(*) FILTER (WHERE j.status='COMPLETED') completed, COUNT(*) FILTER (WHERE j.status='FAILED') failed,
        COUNT(*) FILTER (WHERE j.status='ABANDONED') abandoned,
        COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM journey_attempts prev
          WHERE prev.pilot_id=j.pilot_id AND prev.mission_id=j.mission_id AND prev.bonus_slot_id IS j.bonus_slot_id
            AND prev.started_at IS NOT NULL AND prev.rowid<j.rowid)) retries
      FROM journey_attempts j WHERE j.started_at BETWEEN ? AND ? GROUP BY 1 ORDER BY 1`).all(since, now);
    sections.push(['Journey · started in 30 days · starts / cleared / failed / left / retries',
      missions.map(row => [String(row.mission), [row.starts, row.completed, row.failed, row.abandoned, row.retries].join(' / ')])]);
  }
  if (tables.has('pilot_equipped_cosmetics')) {
    const paints = db.prepare(`SELECT cosmetic_id,COUNT(DISTINCT pilot_id) pilots FROM pilot_equipped_cosmetics
      GROUP BY cosmetic_id ORDER BY pilots DESC`).all();
    sections.push(['Equipped cosmetics · saved selections', paints.map(row => [String(row.cosmetic_id), Number(row.pilots)])]);
  }
  const tokens = db.prepare(`SELECT direction,SUM(amount) amount FROM wallet_transactions
    WHERE currency='SKY_TOKENS' AND created_at BETWEEN ? AND ? GROUP BY direction`).all(since, now);
  sections.push(['Sky Token ledger · 30 days', ['CREDIT', 'DEBIT'].map(direction =>
    [direction === 'CREDIT' ? 'Credited' : 'Debited (including reversals)', Number(tokens.find(row => row.direction === direction)?.amount ?? 0)])]);

  // Stripe direct Firehawk sales are mirrored in the native ledger. Read only native rows from that mirror.
  const sources: string[] = [];
  if (tables.has('sky_token_purchases')) sources.push(`SELECT pilot_id,provider,environment,purchased_at paid_at,
    'Tokens' product,amount_cents amount,currency,status!='paid' reversed,
    CASE WHEN refunded_quantity=0 THEN 0 WHEN quantity=refunded_quantity THEN amount_cents
      WHEN provider='stripe' AND quantity=amount_cents THEN refunded_quantity END refund FROM sky_token_purchases`);
  if (tables.has('firehawk_purchases')) sources.push(`SELECT pilot_id,'stripe',stripe_mode,paid_at,'Firehawk',amount,currency,
    refunded_amount>0,refunded_amount FROM firehawk_purchases`);
  if (tables.has('firehawk_purchase_ledger')) sources.push(`SELECT pilot_id,provider,environment,verified_at,'Firehawk',
    amount,currency,revoked_at IS NOT NULL,CASE WHEN revoked_at IS NULL THEN 0 END
    FROM firehawk_purchase_ledger WHERE provider IN ('apple','google')`);
  if (sources.length) {
    const purchases = db.prepare(`WITH receipts(pilot_id,provider,environment,paid_at,product,amount,currency,reversed,refund)
      AS (${sources.join(' UNION ALL ')}), scoped AS (
        SELECT *, CASE WHEN (provider='stripe' AND environment='live') OR (provider IN ('apple','google') AND environment='production')
          THEN 'Live' ELSE 'Test / unclassified' END scope FROM receipts WHERE paid_at BETWEEN ? AND ?
      ) SELECT scope,provider,product,COUNT(*) sales,SUM(reversed) reversals,
        SUM(amount) FILTER (WHERE lower(currency)='usd') gross, SUM(refund) FILTER (WHERE lower(currency)='usd') refunds,
        COUNT(*) FILTER (WHERE lower(currency) IS NOT 'usd' OR amount IS NULL OR refund IS NULL) incomplete
      FROM scoped GROUP BY scope,provider,product ORDER BY 1,2,3`).all(since, now);
    const usd = (cents: unknown) => cents === null ? '—' : '$' + (Number(cents) / 100).toFixed(2);
    for (const row of purchases) sections.push([`${row.scope} · ${row.provider} ${row.product} · 30-day sales`, [
      ['Receipts / reversed or partial', `${row.sales} / ${row.reversals}`],
      ['Known USD gross / refunds to date', `${usd(row.gross)} / ${usd(row.refunds)}`],
      ['Incomplete USD amounts', Number(row.incomplete)],
    ]]);
    const conversion = db.prepare(`WITH receipts(pilot_id,provider,environment,paid_at,product,amount,currency,reversed,refund)
      AS (${sources.join(' UNION ALL ')}), signups AS (
        SELECT a.account_id,l.pilot_id,a.created_at FROM accounts a JOIN account_profile_links l USING(account_id)
        WHERE a.created_at BETWEEN ? AND ?
      ) SELECT COUNT(DISTINCT s.account_id) eligible, COUNT(DISTINCT s.account_id) FILTER (WHERE
        (r.provider='stripe' AND r.environment='live') OR (r.provider IN ('apple','google') AND r.environment='production')) buyers
        FROM signups s LEFT JOIN receipts r ON r.pilot_id=s.pilot_id AND r.paid_at BETWEEN s.created_at AND ?`).get(since, now, now)!;
    sections.push(['Live purchase conversion · 30-day signups', [['Paid at least once / signups',
      `${conversion.buyers} / ${conversion.eligible}`]]]);
  }
  if (tables.has('rewarded_ad_attempts')) {
    const ads = db.prepare(`SELECT COUNT(*) attempts,COUNT(*) FILTER (WHERE status='REWARDED' AND verified_at IS NOT NULL
      AND wallet_transaction_id IS NOT NULL AND continuation_key IS NULL) credits,
      COUNT(*) FILTER (WHERE status='REWARDED' AND verified_at IS NOT NULL AND continuation_key IS NOT NULL) continues
      FROM rewarded_ad_attempts WHERE created_at BETWEEN ? AND ?`).get(since, now)!;
    sections.push(['Rewarded ads · attempts created in 30 days', [
      ['Attempts', Number(ads.attempts)], ['Verified Credit grants', Number(ads.credits)], ['Verified continuations', Number(ads.continues)],
    ]]);
  }
  if (includeOptional && tables.has('sponsor_daily_measurement')) {
    const totals = db.prepare(`SELECT type,SUM(count) total FROM sponsor_daily_measurement
      WHERE date BETWEEN ? AND ? GROUP BY type ORDER BY type`).all(new Date(now - 29 * day).toISOString().slice(0, 10), new Date(now).toISOString().slice(0, 10));
    sections.push(['Sponsorship · estimated activity · 30 UTC dates', totals.map(row => [String(row.type), Number(row.total)])]);
  }
  if (tables.has('account_deletion_requests')) {
    const queue = db.prepare('SELECT COUNT(*) pending,MIN(requested_at) oldest FROM account_deletion_requests').get()!;
    sections.push(['Deletion requests', [['Pending', Number(queue.pending)],
      ['Oldest (days)', queue.oldest === null ? '—' : Math.floor((now - Number(queue.oldest)) / day)]]]);
  }
  return sections;
}
