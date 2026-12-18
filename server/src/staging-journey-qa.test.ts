import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { aircraftDisplayOrder } from '../../shared/aircraft-economy.mjs';
import { bluejayCrimsonRedGoldId, bluejayRoyalBlueGoldId, bluejayRoyalSkyId, defaultFirehawkAppearanceId, nightowlChampagneLuxuryId } from '../../shared/cosmetics.mjs';
import { journeyCategorySlots } from '../../shared/journey-categories.mjs';
import { JourneyAttemptStore } from './journey-attempts.js';
import { PlayerProfileStore } from './player-profiles.js';
import { localJourneyQaUnlockEnabled, stagingJourneyQaPilotUnlockEnabled, stagingJourneyQaUnlockEnabled } from './staging-journey-qa.js';

test('local QA unlock requires a disposable database and cannot activate in production or Render', () => {
  const local = {
    NODE_ENV: 'test',
    AIRPORT_CHAOS_LOCAL_QA_UNLOCK_ALL: 'true', AIRPORT_CHAOS_DEV_QA: '1',
    AIRPORT_CHAOS_PROFILE_DB: '/private/tmp/airport-chaos-monster-qa.sqlite',
  };
  assert.equal(localJourneyQaUnlockEnabled(local), true);
  assert.equal(localJourneyQaUnlockEnabled({ ...local, NODE_ENV: 'production' }), false);
  assert.equal(localJourneyQaUnlockEnabled({ ...local, RENDER_SERVICE_ID: 'srv-production' }), false);
  assert.equal(localJourneyQaUnlockEnabled({ ...local, AIRPORT_CHAOS_PROFILE_DB: '/srv/profiles.sqlite' }), false);
  assert.equal(localJourneyQaUnlockEnabled({ ...local, AIRPORT_CHAOS_DEV_QA: '0' }), false);
});

test('QA unlock requires the explicit switch on the exact staging service and branch', () => {
  const staging = {
    NODE_ENV: 'production', RENDER: 'true', AIRPORT_CHAOS_WEB_ORIGIN: 'https://airport-chaos-staging.onrender.com',
    JOURNEY_STAGING_UNLOCK_ALL: 'true',
    RENDER_SERVICE_ID: 'srv-db246fflot8c73dp2p40',
    RENDER_GIT_BRANCH: 'staging',
  };
  assert.equal(stagingJourneyQaUnlockEnabled(staging), true);
  assert.equal(stagingJourneyQaUnlockEnabled({ ...staging, JOURNEY_STAGING_UNLOCK_ALL: 'false' }), false);
  assert.equal(stagingJourneyQaUnlockEnabled({ ...staging, RENDER_SERVICE_ID: 'production-service' }), false);
  assert.equal(stagingJourneyQaUnlockEnabled({ ...staging, RENDER_GIT_BRANCH: 'main' }), false);
  assert.equal(stagingJourneyQaPilotUnlockEnabled({ ...staging, JOURNEY_STAGING_UNLOCK_ALL: 'false' }), true);
  assert.equal(stagingJourneyQaPilotUnlockEnabled({ ...staging, RENDER_SERVICE_ID: 'production-service' }), false);
  assert.equal(stagingJourneyQaPilotUnlockEnabled({ ...staging, RENDER_GIT_BRANCH: 'main' }), false);
});

test('staging per-pilot QA access unlocks missions only for the granted pilot without false clears or rewards', () => {
  const directory = mkdtempSync(join(tmpdir(), 'airport-journey-pilot-qa-'));
  const path = join(directory, 'profiles.sqlite');
  const setup = new DatabaseSync(path);
  setup.exec("CREATE TABLE player_profiles (pilot_id TEXT PRIMARY KEY, credits INTEGER NOT NULL, sky_tokens INTEGER NOT NULL); INSERT INTO player_profiles VALUES ('qa-pilot', 100, 50), ('other-pilot', 100, 50)");
  setup.close();
  try {
    const normal = new JourneyAttemptStore(path);
    const database = new DatabaseSync(path);
    database.prepare('INSERT INTO journey_qa_unlocked_pilots (pilot_id, granted_at) VALUES (?, ?)').run('qa-pilot', 1_000);
    database.close();
    assert.equal(normal.qaMissionAccess('qa-pilot'), false);
    assert.throws(() => normal.launch('qa-pilot', 'trainer', 1_000, 'journey-dallas-19'), /locked/);

    const staging = new JourneyAttemptStore(path, false, true);
    assert.equal(staging.qaMissionAccess('qa-pilot'), true);
    assert.equal(staging.qaMissionAccess('other-pilot'), false);
    assert.equal(staging.launch('qa-pilot', 'trainer', 1_000, 'journey-dallas-19').missionId, 'journey-dallas-19');
    assert.throws(() => staging.launch('other-pilot', 'trainer', 1_000, 'journey-dallas-19'), /locked/);
    assert.equal(staging.progress('qa-pilot', 'journey-dallas-19').completed, false);
    const verify = new DatabaseSync(path);
    assert.equal((verify.prepare('SELECT COUNT(*) AS count FROM journey_completions').get() as { count: number }).count, 0);
    assert.deepEqual(verify.prepare('SELECT pilot_id, credits, sky_tokens FROM player_profiles ORDER BY pilot_id').all().map(row => ({ ...row })), [
      { pilot_id: 'other-pilot', credits: 100, sky_tokens: 50 },
      { pilot_id: 'qa-pilot', credits: 100, sky_tokens: 50 },
    ]);
    verify.close();
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('QA unlock allows every Dallas mission without recording false completion or credits', () => {
  const directory = mkdtempSync(join(tmpdir(), 'airport-journey-qa-'));
  const path = join(directory, 'profiles.sqlite');
  const setup = new DatabaseSync(path);
  setup.exec("CREATE TABLE player_profiles (pilot_id TEXT PRIMARY KEY, credits INTEGER NOT NULL, sky_tokens INTEGER NOT NULL); INSERT INTO player_profiles VALUES ('qa-pilot', 0, 0)");
  setup.close();
  try {
    const normal = new JourneyAttemptStore(path);
    assert.throws(() => normal.launch('qa-pilot', 'trainer', 1_000, 'journey-dallas-19'), /locked/);
    const qa = new JourneyAttemptStore(path, true);
    const slots = journeyCategorySlots;
    assert.equal(slots.length, 32);
    for (const [index, slot] of slots.entries()) {
      assert.equal(qa.canAccessMission('qa-pilot', slot.id), true);
      // Bonus rounds persist until settlement, which would count as a clear.
      if (slot.kind !== 'bonus') assert.equal(qa.launch('qa-pilot', 'trainer', 1_000 + index, slot.id).missionId, slot.missionId);
      assert.equal(qa.progress('qa-pilot', slot.id).completed, false);
    }
    const bonus = slots.find(slot => slot.kind === 'bonus')!;
    assert.equal(qa.launch('qa-pilot', 'trainer', 1_100, bonus.missionId, bonus.id).bonusSlotId, bonus.id);
    assert.throws(() => qa.launch('qa-pilot', 'trainer', 2_000, 'journey-dallas-24'), /locked/);
    assert.throws(() => qa.launch('qa-pilot', 'trainer', 2_001, 'journey-dallas-26'), /Unknown/);
    const verify = new DatabaseSync(path);
    assert.equal((verify.prepare('SELECT COUNT(*) AS count FROM journey_completions').get() as { count: number }).count, 0);
    assert.equal((verify.prepare("SELECT credits FROM player_profiles WHERE pilot_id = 'qa-pilot'").get() as { credits: number }).credits, 0);
    verify.close();
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('local QA grants every available aircraft and its Store appearances without changing balances', () => {
  const directory = mkdtempSync(join(tmpdir(), 'airport-aircraft-qa-'));
  const path = join(directory, 'profiles.sqlite');
  try {
    const regular = new PlayerProfileStore(path);
    const existing = regular.getOrCreate('existing-pilot', 'Pilot');
    const startingCredits = existing.credits;
    assert.deepEqual(existing.unlockedAircraft, ['trainer']);
    assert.deepEqual(existing.cosmetics.ownedIds, [bluejayRoyalSkyId]);
    assert.equal(existing.cosmetics.equipped['livery:trainer'], bluejayRoyalSkyId);

    const qa = new PlayerProfileStore(path, true, true);
    for (const pilotId of ['existing-pilot', 'new-pilot']) {
      const profile = qa.getOrCreate(pilotId, 'Pilot');
      assert.deepEqual(profile.unlockedAircraft, aircraftDisplayOrder);
      assert.equal(profile.tutorial.dallasUnlocked, true);
      assert.equal(profile.cosmetics.equipped['livery:privateJet'], 'nightowl-sunset-red');
      for (const id of [bluejayRoyalSkyId, bluejayRoyalBlueGoldId, bluejayCrimsonRedGoldId, 'nightowl-sunset-red', nightowlChampagneLuxuryId, defaultFirehawkAppearanceId]) {
        assert.ok(profile.cosmetics.ownedIds.includes(id));
      }
      assert.equal(profile.cosmetics.equipped['livery:fighter'], defaultFirehawkAppearanceId);
      assert.equal(profile.credits, startingCredits);
      assert.equal(profile.skyTokens, 0);
      assert.equal(qa.equipAircraft(pilotId, 'fighter')?.selectedAircraft, 'fighter');
      assert.equal(qa.equipCosmetic(pilotId, bluejayCrimsonRedGoldId).profile?.cosmetics.equipped['livery:trainer'], bluejayCrimsonRedGoldId);
    }
    const reopened = new PlayerProfileStore(path);
    assert.deepEqual(reopened.getOrCreate('existing-pilot', 'Pilot').unlockedAircraft, aircraftDisplayOrder);
    assert.equal(reopened.getOrCreate('existing-pilot', 'Pilot').tutorial.dallasUnlocked, false);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
