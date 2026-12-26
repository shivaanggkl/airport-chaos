import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { DAILY_REWARD_COOLDOWN_MS, dailyRewardForDay } from '../../shared/daily-rewards.mjs';
import { activeWeeklyEventAt, seasonCatalog } from '../../shared/seasons.mjs';
import { cityCapabilities, cityDefinition, cityRegistry } from '../../shared/city-registry.mjs';
import { contentScreens, pushSettings, type PushPreferences, type PushSetting, type PushType, type PushDestination } from '../../shared/push.mjs';
import { clock, copy, day, hour, priority, screens, setting, transactional } from './push-policy.js';
import type { Delivery, Provider, ProviderResult } from './push-provider.js';
import type { SessionIdentity } from './session-auth.js';

type Account = {
  pilot: string; prefs: string; consent: number; prompted: number; active: number; zone: string;
  visited: string; seen: string; last_alert: number; enrolled: number;
};
type Device = { token: string; binding: string; foreground: number; updated: number; zone: string; cities: string };
type Job = {
  id: string; pilot: string; kind: PushType; cycle: string; due: number; expires: number;
  attempts: number; waiting: number; state: string; opened: number; sent: number;
};
type Release = { id: string; kind: 'N07'|'N08'; city: string; message: string; screen: PushDestination; starts: number; expires: number; cursor: number };
type Claim = { job: Job; delivery: Delivery };
export type PushMetric = (pilot: string, action: string, kind: string, event: string) => void;
const defaults = Object.fromEntries(Object.keys(pushSettings).map(key => [key, true])) as PushPreferences;
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const utcDay = (time: number) => new Date(time).toISOString().slice(0,10);
const preferences = (account: Account): PushPreferences => ({ ...defaults, ...JSON.parse(account.prefs) });
const idle = 72 * hour;
const maxAge = 7 * day;

export class PushStore {
  readonly db: DatabaseSync;
  constructor(path: string, private metric: PushMetric = () => {}, migrationDb?: DatabaseSync) {
    this.db = migrationDb ?? new DatabaseSync(path);
    this.db.exec(`
      PRAGMA busy_timeout=250;
      CREATE TABLE IF NOT EXISTS push_accounts(
        pilot TEXT PRIMARY KEY, prefs TEXT DEFAULT '{}', consent INTEGER DEFAULT 0, prompted INTEGER DEFAULT 0,
        active INTEGER, zone TEXT, visited TEXT DEFAULT '', seen TEXT DEFAULT '', last_alert INTEGER DEFAULT 0, enrolled INTEGER);
      CREATE TABLE IF NOT EXISTS push_devices(
        installation TEXT PRIMARY KEY, pilot TEXT, session TEXT UNIQUE, token TEXT UNIQUE, binding TEXT UNIQUE,
        zone TEXT, updated INTEGER, foreground INTEGER, cities TEXT);
      CREATE INDEX IF NOT EXISTS push_recent ON push_devices(pilot,updated DESC);
      CREATE TABLE IF NOT EXISTS push_jobs(
        id TEXT PRIMARY KEY, pilot TEXT, kind TEXT, cycle TEXT, due INTEGER, expires INTEGER,
        attempts INTEGER DEFAULT 0, waiting INTEGER DEFAULT 0, state TEXT DEFAULT 'pending', sent INTEGER, opened INTEGER, attributed INTEGER,
        UNIQUE(pilot,kind,cycle));
      CREATE INDEX IF NOT EXISTS push_due ON push_jobs(due) WHERE state='pending';
      CREATE INDEX IF NOT EXISTS push_pending ON push_jobs(pilot,due) WHERE state='pending';
      CREATE INDEX IF NOT EXISTS push_history ON push_jobs(pilot,sent);
      CREATE INDEX IF NOT EXISTS push_sending ON push_jobs(sent) WHERE state='sending';
      CREATE INDEX IF NOT EXISTS push_expired ON push_jobs(expires);
      CREATE TABLE IF NOT EXISTS push_rules(kind TEXT PRIMARY KEY, enabled INTEGER);
      CREATE TABLE IF NOT EXISTS push_releases(id TEXT PRIMARY KEY,kind TEXT,city TEXT,message TEXT,
        screen TEXT,starts INTEGER,expires INTEGER,cursor INTEGER DEFAULT 0);
      CREATE INDEX IF NOT EXISTS push_launch ON push_releases(starts) WHERE cursor>=0;
      CREATE TABLE IF NOT EXISTS push_cursor(id INTEGER PRIMARY KEY, ledger INTEGER);
      INSERT OR IGNORE INTO push_cursor SELECT 1,COALESCE(MAX(rowid),0) FROM wallet_transactions;
      INSERT OR IGNORE INTO push_cursor VALUES(2,0);
      CREATE TABLE IF NOT EXISTS push_flights(socket TEXT PRIMARY KEY, pilot TEXT, instance TEXT);
      CREATE INDEX IF NOT EXISTS push_playing ON push_flights(pilot);
      CREATE INDEX IF NOT EXISTS push_instance_flights ON push_flights(instance);
      CREATE TABLE IF NOT EXISTS push_instances(instance TEXT PRIMARY KEY, alive INTEGER);
    `);
  }

  private atomic<T>(run: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = run();
      this.db.exec('COMMIT');
      return result;
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }

  private account(pilot: string) {
    return this.db.prepare('SELECT * FROM push_accounts WHERE pilot=?').get(pilot) as Account | undefined;
  }

  private devices(pilot: string, now: number) {
    return this.db.prepare(`SELECT d.* FROM push_devices d JOIN pilot_sessions s ON d.session=s.token_hash AND d.pilot=s.pilot_id
      WHERE d.pilot=? AND s.revoked_at IS NULL AND s.expires_at>? ORDER BY d.updated DESC LIMIT 20`).all(pilot,now) as Device[];
  }

  private enabled(account: Account, type: PushType) {
    const prefs = preferences(account);
    return account.consent && prefs.enabled && prefs[setting(type)] &&
      !this.db.prepare("SELECT 1 FROM push_rules WHERE kind IN ('all',?) AND enabled=0").get(type);
  }

  private schedule(a: Account, kind: PushType, cycle: string, due: number, expires: number) {
    if (!this.enabled(a,kind) || due >= expires) return;
    const id = randomUUID();
    const result = this.db.prepare('INSERT OR IGNORE INTO push_jobs(id,pilot,kind,cycle,due,expires) VALUES(?,?,?,?,?,?)')
      .run(id,a.pilot,kind,cycle,due,expires);
    if (result.changes) this.metric(a.pilot,'scheduled',kind,id);
  }

  private finish(job: Job, state = 'suppressed') {
    this.db.prepare('UPDATE push_jobs SET state=? WHERE id=?').run(state,job.id);
    this.metric(job.pilot,state,job.kind,job.id);
  }

  private cancel(pilot: string, kinds: PushType[]) {
    const jobs = this.db.prepare("SELECT * FROM push_jobs WHERE pilot=? AND state='pending'").all(pilot) as Job[];
    for (const job of jobs) if (kinds.includes(job.kind)) this.finish(job);
  }

  private daily(a: Account, now: number) {
    if (now >= a.active + idle) return;
    const local = clock(a.zone,now);
    const due = local.at(10) < now ? local.at(34) : local.at(10);
    if (due < a.active + idle) this.schedule(a,'N02',utcDay(due),due,(Math.floor(due/day)+1)*day);
  }

  private weekly(a: Account, now: number) {
    const season = seasonCatalog.filter(s => s.enabled && s.endsAt > now).sort((x,y) => x.startsAt-y.startsAt)[0];
    if (!season) return;
    const weekly = activeWeeklyEventAt(season, Math.max(now,season.startsAt));
    if (weekly) this.schedule(a,'N03',weekly.weeklyEventId,weekly.weekStart,weekly.weekEnd);
  }

  private reward(a: Account, now: number) {
    const row = this.db.prepare('SELECT claim_count,last_claimed_at FROM pilot_daily_rewards WHERE pilot_id=?').get(a.pilot);
    if (!row?.claim_count || !row.last_claimed_at) return;
    const due = Number(row.last_claimed_at) + DAILY_REWARD_COOLDOWN_MS;
    if (due + day > now) this.schedule(a,'N01',String(row.claim_count),due,due+day);
  }

  private activity(a: Account, now: number) {
    if (now <= a.active) return;
    if (now >= a.active + idle) {
      const reminder = this.db.prepare(`UPDATE push_jobs SET attributed=? WHERE pilot=? AND kind='N06'
        AND state='sent' AND sent>=? AND attributed IS NULL RETURNING id`).get(now,a.pilot,a.active);
      if (reminder) this.metric(a.pilot,'returned','N06',String(reminder.id));
    }
    a.active = now;
    this.db.prepare('UPDATE push_accounts SET active=? WHERE pilot=?').run(now,a.pilot);
    // Move the same timer while active. Only a return after a send begins a new period.
    const changed = this.db.prepare(`UPDATE push_jobs SET waiting=0,due=?,expires=?,cycle=? WHERE pilot=? AND kind='N06' AND state='pending'`)
      .run(now+idle,now+idle+day,String(now),a.pilot);
    if (!changed.changes) this.schedule(a,'N06',String(now),now+idle,now+idle+day);
    this.daily(a,now);
  }

  flight(instance: string, socket: string, pilot: string, connected: boolean, now = Date.now()) {
    this.atomic(() => {
      if (connected) {
        this.db.prepare('INSERT OR REPLACE INTO push_instances VALUES(?,?)').run(instance,now);
        this.db.prepare('INSERT OR REPLACE INTO push_flights VALUES(?,?,?)').run(socket,pilot,instance);
      } else this.db.prepare('DELETE FROM push_flights WHERE socket=?').run(socket);
      const a = this.account(pilot);
      if (a) {
        this.activity(a,now);
        if (!connected) this.resume(pilot,now);
      }
    });
  }

  private resume(pilot: string, now: number) {
    this.db.prepare("UPDATE push_jobs SET due=? WHERE pilot=? AND state='pending' AND waiting=1").run(now,pilot);
  }

  viewed(pilot: string, daily: boolean, award: boolean, now = Date.now()) {
    if (daily) this.db.prepare('UPDATE push_accounts SET visited=? WHERE pilot=?').run(utcDay(now),pilot);
    if (award) this.db.prepare(`UPDATE push_accounts SET seen=COALESCE((SELECT week_id FROM weekly_reward_claims
      WHERE pilot_id=? ORDER BY awarded_at DESC LIMIT 1),'') WHERE pilot=?`).run(pilot,pilot);
  }

  request(session: SessionIdentity, data: Record<string,unknown>, now = Date.now(), ready = true) {
    const {pilotId: pilot,tokenHash} = session;
    const {action,key,value,event} = data;
    if (pilot !== data.pilot || typeof action !== 'string' ||
        !['status','revoke','sync','enroll','change','shown','dismissed','denied','open','view'].includes(action)) return;
    const revoke = action === 'revoke' || data.revoked === true;
    let device: { installation:string; zone:string; foreground:boolean; token?:string } | undefined;
    if (ready && !revoke && (action === 'sync' || action === 'enroll')) {
      const {installation,zone,foreground,token} = data;
      if (typeof installation !== 'string' || !uuid.test(installation) ||
        typeof zone !== 'string' || zone.length > 64 || !/^[A-Za-z_]+(?:\/[\w+_-]+){0,2}$/.test(zone) ||
        typeof foreground !== 'boolean' ||
        (token !== undefined && (typeof token !== 'string' || !/^[\w:.-]{20,4096}$/.test(token)))) return;
      try { clock(zone,now); } catch { return; }
      device = {installation,zone,foreground,token};
    }
    return this.atomic(() => {
      if (!this.db.prepare('SELECT 1 FROM pilot_sessions WHERE pilot_id=? AND token_hash=? AND revoked_at IS NULL AND expires_at>?')
        .get(pilot,tokenHash,now)) return;
      // Old clients can still send full sync payloads. A paused service or revoked
      // device must never create an account, update activity or rebind a token.
      const current = this.account(pilot);
      const prefs = current ? preferences(current) : {...defaults};
      const disabled = !current?.consent || !prefs.enabled;
      const optOut = action === 'change' && key === 'enabled' && value === false && current;
      if ((!ready && !optOut) || revoke || action === 'status' || (action === 'sync' && disabled)) {
        if (revoke || !ready || disabled) this.db.prepare('DELETE FROM push_devices WHERE session=? AND pilot=?').run(tokenHash,pilot);
        return { prefs, consent: Boolean(current?.consent),
          prompted: Boolean(current?.prompted), binding: '' };
      }
      if (!current) {
        if (action !== 'enroll' && action !== 'shown') return { unavailable: true };
        this.db.prepare('INSERT INTO push_accounts(pilot,active,zone,enrolled) VALUES(?,0,?,?)').run(pilot,device?.zone ?? 'UTC',now);
      }
      const a = current ?? this.account(pilot)!;
      let destination: PushDestination | undefined;
      if (action === 'view') this.viewed(pilot,data.section === 'daily',data.section === 'leaderboard',now);
      if (action === 'open') {
        if (typeof event !== 'string' || !uuid.test(event)) return;
        const job = this.db.prepare("SELECT * FROM push_jobs WHERE id=? AND pilot=? AND state IN ('sent','sending','unknown')").get(event,pilot) as Job | undefined;
        if (!job) return { unavailable: true };
        destination = job.expires <= now ? 'home' : this.resolve(a,job,now,true)?.screen ?? 'home';
        if (!job.opened) {
          this.db.prepare('UPDATE push_jobs SET opened=? WHERE id=?').run(now,event);
          this.metric(pilot,'opened',job.kind,event);
        }
      }
      if (action === 'change' || action === 'enroll') {
        if (action === 'change') {
          if (typeof key !== 'string' || !Object.hasOwn(pushSettings,key) || typeof value !== 'boolean') return;
          if (prefs[key as PushSetting] && !value) this.metric(pilot,'disabled',key,randomUUID());
          prefs[key as PushSetting] = value;
        } else {
          if (typeof event !== 'string' || !uuid.test(event)) return;
          if (!a.consent) this.db.prepare('UPDATE push_accounts SET enrolled=? WHERE pilot=?').run(now,pilot);
          prefs.enabled = true;
          a.consent = 1;
          a.prompted = 1;
          this.metric(pilot,'accepted','permission',event);
        }
        a.prefs = JSON.stringify(prefs);
        this.db.prepare('UPDATE push_accounts SET consent=?,prefs=?,prompted=? WHERE pilot=?').run(a.consent,a.prefs,a.prompted,pilot);
        this.cancel(pilot,priority.filter(kind => !prefs.enabled || !prefs[setting(kind)]));
      }
      if (['shown','dismissed','denied'].includes(action)) {
        if (typeof event !== 'string' || !uuid.test(event)) return;
        if (action === 'shown' && (a.prompted || !this.db.prepare(
          'SELECT 1 FROM pilot_daily_rewards WHERE pilot_id=? AND claim_count>0').get(pilot))) return { unavailable: true };
        this.db.prepare('UPDATE push_accounts SET prompted=1 WHERE pilot=?').run(pilot);
        a.prompted = 1;
        this.metric(pilot,action,'permission',event);
      }
      if (!prefs.enabled) this.db.prepare('DELETE FROM push_devices WHERE session=?').run(tokenHash);
      if (!device || !prefs.enabled || !a.consent) {
        if (action === 'open' && prefs.enabled && a.consent) this.activity(a,now);
        return { prefs, consent: Boolean(a.consent), prompted: Boolean(a.prompted), destination, binding: '' };
      }
      const {installation,zone,foreground,token} = device;
      const before = this.devices(pilot,now)[0];
      const old = this.db.prepare('SELECT binding,token,cities FROM push_devices WHERE installation=? AND pilot=? AND session=?')
        .get(installation,pilot,tokenHash);
      const binding = String(old?.binding ?? randomUUID());
      // An installed build may lack a newly released city. Its catalog can only narrow server availability.
      const cities = Array.isArray(data.cities) ? JSON.stringify(data.cities.filter(id =>
        typeof id === 'string' && Object.hasOwn(cityRegistry,id))) : String(old?.cities ?? '[]');
      // Only a consented registration can replace the previous device binding.
      this.db.prepare('DELETE FROM push_devices WHERE installation=? AND session!=?').run(installation,tokenHash);
      if (token || old?.token) {
        this.db.prepare('INSERT OR REPLACE INTO push_devices VALUES(?,?,?,?,?,?,?,?,?)')
          .run(installation,pilot,tokenHash,token ?? old!.token,binding,zone,now,+foreground,cities);
        if (!foreground) this.resume(pilot,now);
      }
      if (a.zone !== zone) {
        a.zone = zone;
        this.db.prepare('UPDATE push_accounts SET zone=? WHERE pilot=?').run(zone,pilot);
        this.db.prepare("DELETE FROM push_jobs WHERE pilot=? AND kind='N02' AND state='pending'").run(pilot);
        this.db.prepare("UPDATE push_jobs SET due=MIN(due,?) WHERE pilot=? AND state='pending' AND kind!='N06'").run(now,pilot);
      }
      this.activity(a,now);
      if (before || token) {
        if ((!before && token) || action === 'enroll') this.reward(a,now);
        this.weekly(a,now);
      }
      return { prefs, consent: true, prompted: Boolean(a.prompted), destination,
        binding: token || old?.token ? binding : '' };
    });
  }

  // Consume only newly committed credits. The cursor advances in the same transaction as the jobs.
  private ledger(now: number) {
    const rows = this.db.prepare(`SELECT rowid,pilot_id,transaction_id,reason,reference_id,created_at,idempotency_key
      FROM wallet_transactions WHERE rowid>(SELECT ledger FROM push_cursor WHERE id=1) ORDER BY rowid LIMIT 256`).all();
    for (const row of rows) {
      const at = Number(row.created_at);
      if (at + maxAge <= now || !['REFERRAL_INVITER','DAILY_REWARD','WEEKLY_REWARD'].includes(String(row.reason))) continue;
      const a = this.account(String(row.pilot_id));
      if (!a || !a.consent || at < a.enrolled) continue;
      if (row.reason === 'DAILY_REWARD') {
        const cycle = String(row.reference_id).replace('daily-reward:','');
        const previous = this.db.prepare(`SELECT * FROM push_jobs WHERE pilot=? AND kind='N01'
          AND cycle=?`).get(a.pilot,String(Number(cycle)-1)) as Job | undefined;
        if (previous?.state === 'pending') this.finish(previous);
        if (previous?.state === 'sent' && previous.sent <= at && previous.expires > at) {
          this.db.prepare('UPDATE push_jobs SET attributed=? WHERE id=?').run(at,previous.id);
          this.metric(a.pilot,'collected','N01',previous.id);
        }
        this.reward(a,now);
      } else if (row.reason === 'REFERRAL_INVITER') {
        this.schedule(a,'N05',String(row.transaction_id),at+60_000,at+maxAge);
      } else if (String(row.idempotency_key).startsWith('weekly-rank:')) {
        this.schedule(a,'N04',String(row.reference_id),at,at+maxAge);
      }
    }
    if (rows.length) this.db.prepare('UPDATE push_cursor SET ledger=? WHERE id=1').run(rows.at(-1)!.rowid);
    return rows.length;
  }

  // Only the local operations CLI writes releases and kill switches.
  control(kind: string, enabled: boolean) {
    if (kind !== 'all' && !priority.includes(kind as PushType)) throw new Error('Unknown notification type');
    this.db.prepare('INSERT OR REPLACE INTO push_rules VALUES(?,?)').run(kind,+enabled);
  }

  announce(release: Omit<Release,'cursor'>) {
    const {id,kind,city,message,screen,starts,expires} = release;
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id) || !Number.isSafeInteger(starts) || !Number.isSafeInteger(expires) ||
        expires <= starts || expires > starts+maxAge ||
        !(kind === 'N07' ? Object.hasOwn(cityRegistry,city) && screen === 'cities' :
          kind === 'N08' && contentScreens.includes(screen as typeof contentScreens[number]) &&
          typeof message === 'string' && message.trim() && message.length <= 180 && !/[<>\x00-\x1f]/.test(message)))
      throw new Error('Invalid release');
    this.db.prepare('INSERT INTO push_releases(id,kind,city,message,screen,starts,expires) VALUES(?,?,?,?,?,?,?)')
      .run(id,kind,city ?? '',message ?? '',screen,starts,expires);
  }

  private releases(now: number) {
    // A catalog added while pilots are offline still activates at the event's actual start.
    // Only N03 is derived from the catalog. City and content launches are always explicit.
    for (const season of seasonCatalog) {
      const event = season.enabled && activeWeeklyEventAt(season,now);
      if (event) this.db.prepare(`INSERT OR IGNORE INTO push_releases(id,kind,starts,expires)
        VALUES(?,'N03',?,?)`).run(event.weeklyEventId,event.weekStart,event.weekEnd);
    }
    const releases = this.db.prepare('SELECT * FROM push_releases WHERE cursor>=0 AND starts<=? ORDER BY starts LIMIT 4').all(now) as (Omit<Release,'kind'> & {kind:'N03'|'N07'|'N08'})[];
    let more = false;
    for (const r of releases) {
      const page = r.expires <= now ? [] : this.db.prepare('SELECT rowid,* FROM push_accounts WHERE rowid>? ORDER BY rowid LIMIT 100')
        .all(r.cursor) as (Account & {rowid:number})[];
      if (page.length === 100) more = true;
      for (const a of page) if (a.consent && a.enrolled <= r.starts) this.schedule(a,r.kind,r.id,r.starts,r.expires);
      this.db.prepare('UPDATE push_releases SET cursor=? WHERE id=?').run(page.length < 100 ? -1 : page[99].rowid,r.id);
    }
    return more;
  }

  private resolve(a: Account, j: Job, now: number, opening = false) {
    let credits = 0, city = '', approved = '';
    let screen = screens[j.kind];
    switch (j.kind) {
      case 'N01': {
        const state = this.db.prepare('SELECT * FROM pilot_daily_rewards WHERE pilot_id=? AND claim_count=?').get(a.pilot,j.cycle);
        if (!state || Number(state.last_claimed_at)+DAILY_REWARD_COOLDOWN_MS > now) return;
        credits = dailyRewardForDay(Number(state.next_day)) ?? 0;
        if (!credits) return;
        break;
      }
      case 'N02': {
        if (utcDay(now) !== j.cycle || (!opening && a.visited === j.cycle)) return;
        const row = this.db.prepare('SELECT objectives FROM player_profiles WHERE pilot_id=?').get(a.pilot);
        const states: Record<string,{dailyId:string; daily?:{completed:boolean}[]; dailyBonusAwarded?:boolean}> = JSON.parse(String(row?.objectives ?? '{}'));
        if (Object.values(states).some(s => s.dailyId === j.cycle && (s.dailyBonusAwarded || (s.daily?.length && s.daily.every(i => i.completed))))) return;
        break;
      }
      case 'N03': {
        if (!seasonCatalog.some(s => s.enabled && activeWeeklyEventAt(s,now)?.weeklyEventId === j.cycle)) return;
        if (!opening && this.db.prepare('SELECT 1 FROM pilot_weekly_events WHERE pilot_id=? AND weekly_event_id=? AND progress>0').get(a.pilot,j.cycle)) return;
        break;
      }
      case 'N04': {
        if (!opening && a.seen === j.cycle) return;
        const award = this.db.prepare(`SELECT w.amount FROM weekly_reward_claims c JOIN wallet_transactions w ON c.pilot_id=w.pilot_id
          AND w.idempotency_key='weekly-rank:'||c.week_id WHERE c.pilot_id=? AND c.week_id=? AND c.badge_expires_at>?
          AND w.reason='WEEKLY_REWARD' AND w.currency='CREDITS' AND w.direction='CREDIT'`).get(a.pilot,j.cycle,now);
        if (!award) return;
        credits = Number(award.amount);
        break;
      }
      case 'N05': {
        const result = this.db.prepare(`SELECT SUM(w.amount) total FROM push_jobs p JOIN wallet_transactions w ON w.transaction_id=p.cycle
          JOIN pilot_referrals r ON r.referred_pilot_id=w.reference_id AND r.inviter_wallet_transaction_id=w.transaction_id
          WHERE p.pilot=? AND p.kind='N05' AND p.expires>? AND (p.state='pending' OR p.id=?)
          AND w.pilot_id=p.pilot AND r.referrer_pilot_id=p.pilot AND r.status='rewarded' AND r.inviter_rewarded_at IS NOT NULL
          AND w.reason='REFERRAL_INVITER' AND w.direction='CREDIT' AND w.currency='CREDITS'`).get(a.pilot,now,j.id);
        credits = Number(result?.total);
        if (!credits) return;
        break;
      }
      case 'N06': if (!opening && (a.active+idle > now || String(a.active) !== j.cycle)) return; break;
      case 'N07':
      case 'N08': {
        const r = this.db.prepare('SELECT * FROM push_releases WHERE id=? AND starts<=? AND expires>?').get(j.cycle,now,now) as Release | undefined;
        if (!r) return;
        if (j.kind === 'N07') {
          const definition = cityDefinition(r.city);
          const capabilities = cityCapabilities(r.city);
          if (!definition?.enabled || !(capabilities?.practiceMode || capabilities?.competitiveEnabled) ||
            !JSON.parse(this.devices(a.pilot,now)[0]?.cities ?? '[]').includes(r.city)) return;
          city = String(definition.displayName);
        } else {
          approved = r.message;
          screen = r.screen;
        }
        break;
      }
    }
    const [title,body] = copy(j.kind,credits,city,approved);
    return { title,body,screen };
  }

  private defer(j: Job, until: number, morningQueue = false) {
    if (until >= j.expires) this.finish(j);
    else this.db.prepare("UPDATE push_jobs SET due=?,waiting=?,state='pending' WHERE id=?").run(until,morningQueue ? 2 : 0,j.id);
  }

  private claim(now: number): Claim | undefined {
    const first = this.db.prepare("SELECT pilot FROM push_jobs WHERE state='pending' AND due<=? ORDER BY due LIMIT 1").get(now);
    if (!first) return;
    const pilot = String(first.pilot);
    const a = this.account(pilot)!;
    const devices = this.devices(pilot,now);
    const device = devices[0];
    const active = Number(this.db.prepare('SELECT MAX(last_seen_at) t FROM pilot_sessions WHERE pilot_id=?').get(pilot)?.t);
    if (active > a.active) this.activity(a,active);
    const playing = this.db.prepare(`SELECT 1 FROM push_flights f JOIN push_instances i ON i.instance=f.instance
      WHERE f.pilot=? AND i.alive>? LIMIT 1`).get(pilot,now-90_000);
    const busy = playing || devices.some(d => d.foreground && d.updated > now-6*hour);
    const local = clock(device?.zone ?? a.zone,now);
    const jobs = this.db.prepare("SELECT * FROM push_jobs WHERE pilot=? AND state='pending' AND due<=? ORDER BY due LIMIT 32")
      .all(pilot,now) as Job[];
    jobs.sort((x,y) => priority.indexOf(x.kind)-priority.indexOf(y.kind) || y.due-x.due);
    for (const j of jobs) {
      if (device && j.kind === 'N02') this.daily(a,now+1000);
      if (device && j.kind === 'N03') this.weekly(a,Math.max(now,j.expires));
      if (!device || !this.enabled(a,j.kind) || now >= j.expires ||
          ((j.kind === 'N01' || j.kind === 'N02') && now >= a.active + idle)) {
        this.finish(j);
        continue;
      }
      if (j.kind === 'N01') {
        const row = this.db.prepare('SELECT last_claimed_at,claim_count FROM pilot_daily_rewards WHERE pilot_id=?').get(pilot);
        const due = Number(row?.last_claimed_at)+DAILY_REWARD_COOLDOWN_MS;
        if (String(row?.claim_count) === j.cycle && due > now) { this.defer(j,due); continue; }
      }
      const content = this.resolve(a,j,now);
      if (!content) { this.finish(j); continue; }
      if (busy) {
        this.db.prepare("UPDATE push_jobs SET waiting=1,due=? WHERE id=?").run(Math.min(j.expires,now+(playing ? hour : 6*hour)),j.id);
        continue;
      }
      // Stagger the morning queue without imposing routine spacing on fresh awards.
      const morning = local.at(9);
      const waking = now >= morning && now < morning + hour && (j.due <= morning || j.waiting === 2);
      let earliest = waking ? Math.max(now,a.last_alert+5*60_000) : local.quietUntil;
      if (!transactional(j.kind)) {
        const recent = this.db.prepare(`SELECT sent FROM push_jobs WHERE pilot=? AND sent>=? AND kind NOT IN ('N04','N05')
          AND state IN ('sent','sending','unknown') ORDER BY sent DESC LIMIT 2`).all(pilot,Math.min(now-6*hour,local.at(0)));
        if (recent.length) earliest = Math.max(earliest,Number(recent[0].sent)+6*hour);
        if (recent.length >= 2 && Number(recent[1].sent) >= local.at(0)) earliest = Math.max(earliest,local.at(33));
      }
      if (earliest > now) { this.defer(j,earliest,waking); continue; }
      // Commit a durable reservation before I/O. Never replay an ambiguous provider outcome.
      this.db.prepare("UPDATE push_jobs SET state='sending',waiting=0,sent=?,attempts=attempts+1 WHERE id=?").run(now,j.id);
      this.db.prepare('UPDATE push_accounts SET last_alert=? WHERE pilot=?').run(now,pilot);
      if (j.kind === 'N05') this.db.prepare(`UPDATE push_jobs SET state=? WHERE pilot=? AND kind='N05' AND state='pending' AND expires>?`)
        .run(j.id,pilot,now);
      return { job:j, delivery: { event:j.id,token:device.token,binding:device.binding,type:j.kind,
        title:content.title,body:content.body,expires:Math.min(j.expires,local.at(21),now+15*60_000),
        collapse:transactional(j.kind) ? j.kind : 'routine' } };
    }
  }

  private complete({job:j,delivery}: Claim, result: ProviderResult|'unknown', now: number) {
    if (result === 'invalid') this.db.prepare('DELETE FROM push_devices WHERE binding=? AND token=?').run(delivery.binding,delivery.token);
    if ((result === 'retry' || result === 'invalid') && j.attempts < 3) {
      const due = now+5*60_000*2**j.attempts;
      this.db.prepare("UPDATE push_jobs SET state='pending',sent=NULL,due=? WHERE id=? OR (pilot=? AND state=?)")
        .run(due,j.id,j.pilot,j.id);
      return;
    }
    if (result !== 'accepted') this.db.prepare("UPDATE push_jobs SET state='failed' WHERE pilot=? AND state=?").run(j.pilot,j.id);
    this.finish(j,result === 'accepted' ? 'sent' : result === 'unknown' ? 'unknown' : 'failed');
  }

  async run(provider: Provider, time = Date.now) {
    const now = time();
    const caughtUp = this.atomic(() => {
      const moreReleases = this.releases(now);
      this.db.prepare('DELETE FROM push_jobs WHERE rowid IN (SELECT rowid FROM push_jobs WHERE expires<? LIMIT 100)').run(now-maxAge);
      // Check a bounded rowid page instead of scanning the device table for revoked sessions.
      const page = this.db.prepare(`SELECT d.rowid,s.revoked_at,s.expires_at FROM push_devices d
        LEFT JOIN pilot_sessions s ON s.token_hash=d.session WHERE d.rowid>(SELECT ledger FROM push_cursor WHERE id=2)
        ORDER BY d.rowid LIMIT 50`).all();
      for (const d of page) if (d.revoked_at !== null || Number(d.expires_at) <= now)
        this.db.prepare('DELETE FROM push_devices WHERE rowid=?').run(d.rowid);
      this.db.prepare('UPDATE push_cursor SET ledger=? WHERE id=2').run(page.length === 50 ? page[49].rowid : 0);
      this.db.prepare('DELETE FROM push_flights WHERE socket IN (SELECT socket FROM push_flights WHERE instance IN (SELECT instance FROM push_instances WHERE alive<?) LIMIT 50)').run(now-day);
      this.db.prepare('DELETE FROM push_instances WHERE alive<? AND NOT EXISTS (SELECT 1 FROM push_flights WHERE instance=push_instances.instance)').run(now-day);
      const uncertain = this.db.prepare("SELECT * FROM push_jobs WHERE state='sending' AND sent<? LIMIT 32").all(now-60_000) as Job[];
      for (const job of uncertain) this.finish(job,'unknown');
      return this.ledger(now)<256 && !moreReleases;
    });
    if (!caughtUp) return true;
    if (!this.db.prepare("SELECT 1 FROM push_jobs WHERE state='pending' AND due<=? LIMIT 1").get(now)) return;
    const send = await provider.prepare();
    for (let i=0;i<32;i++) {
      if (!this.db.prepare("SELECT 1 FROM push_jobs WHERE state='pending' AND due<=? LIMIT 1").get(time())) break;
      const claim = this.atomic(() => {
        // OAuth and previous deliveries may have allowed new referral credits to settle.
        if (this.ledger(time()) === 256) return;
        return this.claim(time());
      });
      if (!claim) continue;
      let result: ProviderResult|'unknown';
      try { result = await send(claim.delivery); }
      catch { result = 'unknown'; }
      this.atomic(() => this.complete(claim,result,time()));
    }
    return Boolean(this.db.prepare("SELECT 1 FROM push_jobs WHERE state='pending' AND due<=? LIMIT 1").get(time()));
  }
}
