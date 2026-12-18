import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import * as catalog from '../../shared/journey-mission.mjs';
import { journeyCategorySlots, journeyPursuitSlots } from '../../shared/journey-categories.mjs';
import { JourneyAttemptStore } from './journey-attempts.js';

test('sequential launch and reward totals include every required step and exclude special missions', () => {
  const directory = mkdtempSync(join(tmpdir(), 'airport-journey-chain-'));
  const path = join(directory, 'profiles.sqlite');
  const db = new DatabaseSync(path);
  try {
    db.exec("CREATE TABLE player_profiles (pilot_id TEXT PRIMARY KEY, credits INTEGER NOT NULL, sky_tokens INTEGER NOT NULL); INSERT INTO player_profiles VALUES ('pilot',0,0),('other',0,0)");
    const store = new JourneyAttemptStore(path);
    const recordClear = db.prepare('INSERT INTO journey_completions(pilot_id,mission_id,first_attempt_id,completed_at,best_time_ms) VALUES (?,?,?,?,0)');
    let credits = 0;
    const [pursuit, intercept] = journeyPursuitSlots;
    // Historical access grants are never a substitute for the new prerequisites.
    for (const slot of journeyPursuitSlots) db.prepare('INSERT INTO journey_access_grants VALUES(?,?)').run('pilot', slot.id);
    for (const [index, slot] of journeyCategorySlots.entries()) {
      const now = 1000 * (index + 1);
      const attempt = store.launch('pilot', 'trainer', now, slot.missionId, slot.kind === 'bonus' ? slot.id : undefined);
      assert.equal(attempt.missionId, slot.missionId);
      const next = journeyCategorySlots[index + 1];
      if (next) assert.throws(() => store.launch('pilot', 'trainer', now, next.missionId, next.kind === 'bonus' ? next.id : undefined), /locked/);
      if (slot.kind === 'bonus') {
        assert.equal(attempt.bonusSlotId, slot.id);
        store.settleCoinHunt('pilot', attempt.attemptId, now + 1);
      } else {
        const mission = Object.values(catalog).find(definition => definition?.id === slot.id);
        credits += mission.firstClearCredits;
        if (slot.missionNumber === 15) assert.equal(credits, 15_350);
        if (slot.missionNumber === 27) assert.equal(credits, 41_000);
        recordClear.run('pilot', slot.id, attempt.attemptId, now + 1);
      }
      assert.equal(store.chapterOneComplete('pilot'), index >= 5);
      assert.equal(store.canAccessMission('pilot', pursuit.id), index >= 9);
      assert.equal(store.canAccessMission('pilot', intercept.id), false);
      assert.equal(store.progress('other', slot.id).completed, false);
    }
    const reopened = new JourneyAttemptStore(path);
    assert.equal(journeyCategorySlots.filter(slot => reopened.progress('pilot', slot.id).completed).length, 32);
    assert.equal(reopened.launch('pilot', 'trainer', 33000, catalog.journeyDallas03.id).missionId, catalog.journeyDallas03.id);
    assert.throws(() => reopened.launch('pilot', 'trainer', 34000, 'journey-dallas-25'), /locked/);
    assert.throws(() => reopened.launch('pilot', 'trainer', 34001, 'journey-dallas-26'), /Unknown Journey mission/);
    assert.throws(() => reopened.launch('pilot', 'trainer', 34002, 'journey-dallas-24'), /locked/);
    for (const now of [35000, 36000]) {
      const { attemptId } = reopened.launch('pilot', 'trainer', now, pursuit.id);
      reopened.approach('pilot', attemptId, now + 1);
      reopened.assignHunter('pilot', attemptId, 'target');
      reopened.startPursuit('pilot', attemptId, now + 2);
      const clear = reopened.completeHunter('pilot', attemptId, 'target', now + 3);
      assert.equal(clear.firstClearCredits, now === 35000 ? catalog.journeyDallas15.firstClearCredits : 0);
    }
    assert.equal(reopened.launch('pilot', 'trainer', 37000, intercept.id).missionId, intercept.id);
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('staging-era Journey rows and progress survive the additive mission schema upgrade', () => {
  const directory = mkdtempSync(join(tmpdir(), 'airport-journey-upgrade-'));
  const path = join(directory, 'profiles.sqlite');
  try {
    const legacy = new DatabaseSync(path);
    legacy.exec(`
      CREATE TABLE player_profiles (pilot_id TEXT PRIMARY KEY, credits INTEGER NOT NULL, sky_tokens INTEGER NOT NULL);
      INSERT INTO player_profiles VALUES ('existing-pilot',700,0);
      CREATE TABLE journey_attempts (
        attempt_id TEXT PRIMARY KEY, pilot_id TEXT NOT NULL, mission_id TEXT NOT NULL,
        city_id TEXT NOT NULL, aircraft_type TEXT NOT NULL, target_id TEXT,
        status TEXT NOT NULL CHECK(status IN ('READY','APPROACH','RACING','COMPLETED','FAILED','ABANDONED')),
        gate_index INTEGER NOT NULL DEFAULT 0 CHECK(gate_index BETWEEN 0 AND 4),
        created_at INTEGER NOT NULL, started_at INTEGER, deadline_at INTEGER,
        last_gate_at INTEGER, finished_at INTEGER, finish_time_ms INTEGER,
        first_clear_credits INTEGER NOT NULL DEFAULT 0, failure_reason TEXT,
        FOREIGN KEY(pilot_id) REFERENCES player_profiles(pilot_id) ON DELETE RESTRICT
      );
      CREATE UNIQUE INDEX journey_one_active_attempt ON journey_attempts(pilot_id)
        WHERE status IN ('READY','APPROACH','RACING');
      CREATE INDEX journey_attempts_pilot_created ON journey_attempts(pilot_id, created_at DESC);
      INSERT INTO journey_attempts(attempt_id,pilot_id,mission_id,city_id,aircraft_type,status,created_at)
        VALUES ('old-attempt','existing-pilot','journey-dallas-13','dallas','trainer','COMPLETED',100);
      INSERT INTO journey_attempts(attempt_id,pilot_id,mission_id,city_id,aircraft_type,status,gate_index,created_at)
        VALUES ('old-rookie','existing-pilot','journey-dallas-01','dallas','trainer','COMPLETED',4,90);
      INSERT INTO journey_attempts(attempt_id,pilot_id,mission_id,city_id,aircraft_type,status,created_at)
        VALUES ('old-championship-flight','existing-pilot','journey-dallas-06','dallas','trainer','RACING',110);
      CREATE TABLE journey_completions (
        pilot_id TEXT NOT NULL, mission_id TEXT NOT NULL, first_attempt_id TEXT NOT NULL,
        completed_at INTEGER NOT NULL, best_time_ms INTEGER NOT NULL,
        clear_count INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(pilot_id, mission_id),
        FOREIGN KEY(pilot_id) REFERENCES player_profiles(pilot_id) ON DELETE RESTRICT
      );
      INSERT INTO journey_completions VALUES ('existing-pilot','journey-dallas-13','old-attempt',200,100,1);
      INSERT INTO journey_completions VALUES ('existing-pilot','journey-dallas-01','old-rookie',180,49000,1);
      INSERT INTO journey_completions VALUES ('existing-pilot','journey-dallas-06','old-championship',190,88000,1);
    `);
    legacy.close();
    const store = new JourneyAttemptStore(path);
    assert.equal(store.progress('existing-pilot', catalog.journeyDallas13.id).completed, true);
    assert.equal(store.get('existing-pilot', 'old-attempt')?.missionId, catalog.journeyDallas13.id);
    assert.equal(store.get('existing-pilot', 'old-rookie')?.gateIndex, 4);
    assert.equal(store.progress('existing-pilot', catalog.journeyDallas01.id).bestTimeMs, undefined);
    const history = new DatabaseSync(path, { readOnly: true });
    assert.equal(history.prepare('SELECT best_time_ms FROM journey_completions WHERE first_attempt_id=?').get('old-rookie').best_time_ms, 49000);
    history.close();
    assert.equal(store.progress('existing-pilot', catalog.journeyDallas06.id).completed, true);
    assert.equal(store.progress('existing-pilot', catalog.journeyDallas06.id).bestTimeMs, undefined);
    assert.equal(store.get('existing-pilot', 'old-championship-flight')?.status, 'ABANDONED');
    assert.equal(store.rookieRushBestTime('existing-pilot'), undefined, 'four-gate history is not a ten-gate best');
    assert.throws(() => store.launch('existing-pilot', 'trainer', 300, catalog.journeyDallas14.id), /locked/);
    assert.equal(store.launch('existing-pilot', 'trainer', 300, catalog.journeyDallasSharpshooter01.id).missionId, catalog.journeyDallasSharpshooter01.id);
    const reopened = new JourneyAttemptStore(path);
    assert.equal(reopened.progress('existing-pilot', catalog.journeyDallas13.id).firstAttemptId, 'old-attempt');
    const check = new DatabaseSync(path);
    assert.equal(check.prepare("SELECT credits FROM player_profiles WHERE pilot_id = 'existing-pilot'").get().credits, 700);
    const columns = new Set(check.prepare('PRAGMA table_info(journey_attempts)').all().map(column => column.name));
    for (const name of ['rookie_gate_index', 'needle_gate_index', 'golden_championship_gate_index', 'championship_gate_index', 'capture_ms', 'approach_cycle', 'double_phase', 'legendary_phase', 'heart_x', 'heart_y', 'heart_z'])
      assert.equal(columns.has(name), true, name);
    check.close();
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
