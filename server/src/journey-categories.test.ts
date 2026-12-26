import { seedJourneyPrerequisites } from '../test-support/journey.js';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { categoryMissionAccess, journeyCategories, journeyDisplayGroups, journeyCategorySlots, journeyMainMissionIds, journeyPlayableMainIds } from '../../shared/journey-categories.mjs';
import { journeyMissionOrder, journeyDallas01 } from '../../shared/journey-mission.mjs';
import { JourneyAttemptStore } from './journey-attempts.js';

function fixture(run: (store: JourneyAttemptStore, db: DatabaseSync, path: string) => void): void {
  const directory = mkdtempSync(join(tmpdir(), 'journey-categories-'));
  const path = join(directory, 'profiles.sqlite');
  const db = new DatabaseSync(path);
  db.exec("CREATE TABLE player_profiles (pilot_id TEXT PRIMARY KEY, credits INTEGER NOT NULL, sky_tokens INTEGER NOT NULL); INSERT INTO player_profiles VALUES ('pilot',700,0),('other',0,0)");
  try { run(new JourneyAttemptStore(path), db, path); }
  finally { db.close(); rmSync(directory, { recursive: true, force: true }); }
}
function clear(db: DatabaseSync, id: string, pilot = 'pilot'): void {
  db.prepare('INSERT INTO journey_completions(pilot_id,mission_id,first_attempt_id,completed_at,best_time_ms) VALUES(?,?,?,?,?)')
    .run(pilot, id, `receipt-${id}`, 1000, 1234);
}

test('the six chapters contain only the 27 numbered missions and five Coin Hunts', () => {
  assert.deepEqual(journeyDisplayGroups.map(group => group.label), [
    'ROOKIE PILOT', 'RISING STAR', 'SKILLED PILOT', 'SKY COMMANDER', 'LEGENDARY PILOT', 'DR. BOSS',
  ]);
  assert.deepEqual(journeyDisplayGroups.map((group, index) => {
    const slots = journeyCategorySlots.filter(slot => slot.groupId === group.id);
    assert.ok(slots.every(slot => slot.chapterNumber === index + 1));
    return slots.map(slot => slot.title);
  }), [
    ['Rookie Rush', 'Sky Sharpshooter', 'Golden Ascent', 'Moving Targets', 'Giant Plane', 'Coin Hunt'],
    ['Downtown Slalom', 'Surprise Attack', 'Double Trouble', 'Twin Hunters', 'Capture 1 Territory', 'Coin Hunt'],
    ['Giant Plane & Two Escorts', 'Target Master', 'Capture 2 Territories', 'Precision Fire', 'Armored Giant Plane', 'Coin Hunt'],
    ['Double Threat', 'Capture 3 Territories', 'Needle Rush', 'Giant Plane & Four Escorts', 'Iron Hunter', 'Coin Hunt'],
    ['Capture 4 Territories', 'Golden Championship', 'Armored Giant & Two Escorts', 'Capture 6 Territories', 'Final Showdown', 'Coin Hunt'],
    ['Monster Pursuit', 'Final Monster Battle'],
  ]);
  assert.equal(journeyCategorySlots.length, 32);
  assert.deepEqual(journeyCategorySlots.map(slot => slot.missionNumber), [
    1, 2, 3, 4, 5, null, 6, 7, 8, 9, 10, null, 11, 12, 13, 14, 15, null,
    16, 17, 18, 19, 20, null, 21, 22, 23, 24, 25, null, 26, 27,
  ]);
  assert.equal(journeyMainMissionIds.length, 27);
  assert.equal(journeyPlayableMainIds.length, 27);
  assert.deepEqual(journeyCategories.map(group => group.missionIds.length), [6,6,6,6,6]);
  const all = journeyCategorySlots;
  assert.equal(new Set(all.map(slot => slot.id)).size, 32);
  assert.deepEqual([...new Set(all.filter(slot => slot.implementation === 'playable').map(slot => slot.missionId))].sort(), [...journeyMissionOrder].sort());
  assert.ok(!all.some(slot => slot.id.includes('survival')));
  assert.equal(journeyCategorySlots[5]!.id, 'journey-dallas-coin-hunt-01');
  assert.equal(journeyCategorySlots[11]!.id, 'journey-dallas-coin-hunt-02');
  assert.equal(journeyCategorySlots[11]!.missionId, 'journey-dallas-coin-hunt-01');
  assert.equal(journeyCategorySlots[11]!.implementation, 'playable');
  assert.deepEqual(journeyCategorySlots.slice(-2).map(slot => slot.id), ['journey-dallas-23', 'journey-dallas-19']);
});

test('Rising Star ends with a separately tracked Coin Hunt', () => {
  const bonus = journeyCategorySlots.find(slot => slot.chapterNumber === 2 && slot.kind === 'bonus')!;
  assert.equal(bonus.kind, 'bonus');
  assert.equal(bonus.implementation, 'playable');
  assert.equal(bonus.id, 'journey-dallas-coin-hunt-02');
  assert.equal(bonus.missionId, 'journey-dallas-coin-hunt-01');
  assert.equal(categoryMissionAccess(bonus.id, new Set(journeyMainMissionIds)), false, 'the first bonus is required');
  assert.ok(!journeyCategorySlots.some(slot=>slot.categoryId==='bonus-2'));

});

test('retired missions cannot launch even with historical clears or QA access', () => fixture((store, db, path) => {
  const removed = ['journey-dallas-15', 'journey-dallas-ace-intercept-01', 'journey-dallas-09', 'journey-dallas-13', 'journey-dallas-02', 'journey-dallas-airport-hop-01', ...Array.from({length:5}, (_, i) => `placeholder-dallas-airport-cargo-${i + 2}`)];
  for (const id of removed) clear(db, id);
  db.prepare('INSERT INTO journey_access_grants(pilot_id,mission_id) VALUES(?,?)').run('pilot', removed[0]!);
  const qaStore = new JourneyAttemptStore(path, true);
  for (const id of removed) {
    assert.equal(categoryMissionAccess(id, new Set(removed)), false);
    assert.equal(store.canAccessMission('pilot', id), false);
    assert.equal(qaStore.canAccessMission('pilot', id), false);
    assert.throws(() => store.launch('pilot', 'trainer', 2000, id));
    assert.throws(() => qaStore.launch('pilot', 'trainer', 2000, id));
  }
  assert.ok(!journeyCategories.some(group => group.id === 'airport-cargo'));
}));

test('retiring the two pursuits closes old sessions without deleting earned rewards', () => fixture((_store, db, path) => {
  const records = [['pilot', 'journey-dallas-15'], ['other', 'journey-dallas-ace-intercept-01']] as const;
  for (const [pilot, id] of records) {
    clear(db, id, pilot);
    db.prepare(`INSERT INTO journey_attempts(attempt_id,pilot_id,mission_id,city_id,aircraft_type,status,created_at,paused_at)
      VALUES(?,?,?,'dallas','trainer','RACING',1000,2000)`).run(id, pilot, id);
    db.prepare('INSERT INTO journey_continuations(attempt_id,pilot_id,failed_at,expires_at,payload) VALUES(?,?,1000,?,?)')
      .run(id, pilot, Date.now() + 60_000, '{}');
  }
  const reopened = new JourneyAttemptStore(path, true);
  for (const [pilot, id] of records) {
    assert.equal(reopened.get(pilot, id)?.status, 'ABANDONED');
    assert.equal(reopened.resume(pilot, id), undefined);
    assert.equal(reopened.continuation(pilot, id), undefined);
    assert.equal(reopened.progress(pilot, id).firstAttemptId, 'receipt-' + id);
    assert.equal(reopened.launch(pilot, 'trainer', 3000, journeyDallas01.id).missionId, journeyDallas01.id);
  }
  // Migration retains historical checkpoints until expiry. They must remain inaccessible above.
  assert.deepEqual(db.prepare('SELECT pilot_id,attempt_id FROM journey_continuations ORDER BY pilot_id DESC')
    .all().map(row => [row.pilot_id, row.attempt_id]), records);
  assert.equal(db.prepare('SELECT SUM(credits) AS n FROM player_profiles').get()?.n, 700);
}));

test('Golden Ascent follows Sky Sharpshooter while Golden Rings keeps its gameplay indices', () => fixture((store, db) => {
  const group = journeyCategories.find(group => group.id === 'golden-rings')!;
  assert.deepEqual(group.missionIds, ['journey-dallas-01','journey-dallas-03','journey-dallas-04','journey-dallas-05','journey-dallas-06','journey-dallas-coin-hunt-01']);
  for (const category of journeyCategories) {
    for (const [index, id] of category.missionIds.entries()) {
      const slot = journeyCategorySlots.find(slot => slot.id === id)!;
      assert.equal(slot.categoryId, category.id);
      assert.equal(slot.categoryNumber, index + 1);
    }
  }
  assert.equal(store.canAccessMission('pilot', 'journey-dallas-03'), false);
  clear(db, 'journey-dallas-01');
  assert.equal(store.canAccessMission('pilot', 'journey-dallas-03'), false);
  clear(db, 'journey-dallas-sharpshooter-01');
  assert.equal(store.canAccessMission('pilot', 'journey-dallas-03'), true);
  assert.equal(store.launch('pilot','trainer',2000,'journey-dallas-03').missionId,'journey-dallas-03');
}));

test('each clear unlocks exactly one step, with an independent bonus required at every boundary', () => fixture((store, db, path) => {
  let current = store;
  for (const [index, slot] of journeyCategorySlots.entries()) {
    const playable = journeyCategorySlots.filter(step => current.canAccessMission('pilot', step.id));
    assert.deepEqual(playable, journeyCategorySlots.slice(0, index + 1), slot.id);
    const next = journeyCategorySlots[index + 1];
    if (next) {
      assert.throws(() => current.launch('pilot', 'trainer', 2000, next.missionId, next.kind === 'bonus' ? next.id : undefined), /locked/);
    }
    if (slot.kind === 'bonus') {
      const bonus = current.launch('pilot', 'trainer', 2000, slot.missionId, slot.id);
      assert.equal(current.canAccessMission('pilot', next!.id), false);
      current.settleCoinHunt('pilot', bonus.attemptId, 3000);
      current = new JourneyAttemptStore(path);
      assert.equal(current.progress('pilot', slot.id).completed, true);
    } else {
      assert.equal(current.launch('pilot', 'trainer', 2000, slot.id).missionId, slot.id);
      clear(db, slot.id);
    }
  }
  assert.deepEqual(journeyCategorySlots.filter(slot => current.canAccessMission('other', slot.id)), [journeyCategorySlots[0]]);
}));

test('out-of-order historical clears remain replayable without unlocking later steps across gaps', () => fixture((store, db) => {
  const [six, seven] = journeyDisplayGroups[1]!.missionIds;
  clear(db, six!);
  assert.equal(store.canAccessMission('pilot', six!), true);
  assert.equal(store.canAccessMission('pilot', seven!), false);
  assert.equal(store.launch('pilot', 'trainer', 2000, six!).missionId, six);
  seedJourneyPrerequisites(db, 'pilot', six!);
  assert.equal(store.canAccessMission('pilot', seven!), true);
}));

test('the boss pair follows the last bonus', () => {
  const completed = new Set(journeyMainMissionIds.slice(0, 25));
  const access = (id: string) => categoryMissionAccess(id, completed);
  assert.equal(access('journey-dallas-23'), false);
  for (const group of journeyDisplayGroups.slice(0, 5)) {
    const bonus = group.missionIds.at(-1)!;
    assert.equal(access(bonus), true);
    completed.add(bonus);
  }
  assert.equal(access('journey-dallas-23'), true);
  assert.equal(access('journey-dallas-19'), false);
  completed.add('journey-dallas-23');
  assert.equal(access('journey-dallas-19'), true);
  assert.equal(access('journey-dallas-coin-hunt-02'), true);
});

test('old grants cannot skip the sequence and migration preserves attempts, checkpoints, rewards and balances', () => fixture((store, db, path) => {
  const attempt = store.launch('pilot', 'trainer', 1000, 'journey-dallas-01');
  store.approach('pilot', attempt.attemptId, 1100);
  store.startRookieRush('pilot', attempt.attemptId, 1200);
  store.acceptGate('pilot', attempt.attemptId, 0, 1300);
  clear(db, 'journey-dallas-13');
  db.prepare('INSERT INTO journey_access_grants VALUES(?,?)').run('pilot', 'journey-dallas-ace-intercept-01');
  db.prepare('DELETE FROM journey_catalog_versions WHERE version=?').run('dallas-category-journey-40-v1');
  const snapshot = () => ({
    attempts: db.prepare('SELECT * FROM journey_attempts').all(),
    clears: db.prepare('SELECT * FROM journey_completions').all(),
    credits: db.prepare('SELECT * FROM player_profiles').all(),
  });
  const before = snapshot();
  const upgraded = new JourneyAttemptStore(path);
  assert.deepEqual(snapshot(), before);
  assert.equal(upgraded.canAccessMission('pilot', 'journey-dallas-03'), false, 'retired clears do not bypass the current route');
  assert.equal(upgraded.canAccessMission('pilot', 'journey-dallas-ace-intercept-01'), false);
  assert.equal(upgraded.get('pilot', attempt.attemptId)?.gateIndex, 1);
  assert.equal(upgraded.progress('pilot', 'journey-dallas-13').firstAttemptId, 'receipt-journey-dallas-13');
  clear(db, 'journey-dallas-13', 'other');
  assert.equal(new JourneyAttemptStore(path).canAccessMission('other', 'journey-dallas-03'), false, 'migration must not repeat for later clears');
}));

test('placeholders cannot create attempts or wallet activity, including under local QA overrides', () => fixture((store, db, path) => {
  const qa = new JourneyAttemptStore(path, true);
  const before = db.prepare('SELECT COUNT(*) AS count FROM journey_attempts').get();
  for (const slot of journeyCategorySlots.filter(slot => slot.implementation === 'placeholder')) {
    assert.equal(store.canAccessMission('pilot', slot.id), false);
    assert.equal(qa.canAccessMission('pilot', slot.id), false);
    assert.throws(() => qa.launch('pilot', 'trainer', 1000, slot.id), /Unknown Journey mission/);
  }
  assert.deepEqual(db.prepare('SELECT COUNT(*) AS count FROM journey_attempts').get(), before);
  assert.equal(db.prepare('SELECT credits FROM player_profiles WHERE pilot_id=?').get('pilot')!.credits, 700);
}));

test('final required clear durably earns Boss access and replay never duplicates Credits', () => fixture((store, db, path) => {
  for (const slot of journeyCategorySlots) {
    if (slot.kind !== 'boss' && slot.id !== journeyDallas01.id) clear(db, slot.id);
  }
  assert.equal(store.canAccessMission('pilot', 'journey-dallas-23'), false);
  const finish = (now: number) => {
    const attempt = store.launch('pilot', 'trainer', now, journeyDallas01.id);
    store.approach('pilot', attempt.attemptId, now + 10);
    store.startRookieRush('pilot', attempt.attemptId, now + 20);
    for (let gate = 0; gate < 10; gate++) store.acceptGate('pilot', attempt.attemptId, gate, now + 1000 + gate * 1000);
    assert.equal(store.get('pilot', attempt.attemptId)?.status, 'COMPLETED');
    return attempt;
  };
  const first = finish(2000);
  assert.equal(store.canAccessMission('pilot', 'journey-dallas-23'), true);
  assert.equal(store.get('pilot', first.attemptId)?.firstClearCredits, journeyDallas01.firstClearCredits);
  const replay = finish(200000);
  assert.equal(store.get('pilot', replay.attemptId)?.firstClearCredits, 0);
  assert.equal(db.prepare('SELECT credits FROM player_profiles WHERE pilot_id=?').get('pilot')!.credits, 700 + journeyDallas01.firstClearCredits);
  assert.equal(new JourneyAttemptStore(path).canAccessMission('pilot', 'journey-dallas-23'), true);
}));


test('the five Plane Battles retain takeoff identities across mixed chapters',()=>fixture((store,db)=>{
 const group=journeyCategories.find(group=>group.id==='plane-battles');
 const ids=['journey-dallas-14','journey-dallas-twin-hunters-01','journey-dallas-16','journey-dallas-17','journey-dallas-18','journey-dallas-coin-hunt-03'];
 assert.deepEqual(group.missionIds,ids);
 const slots=ids.map(id=>journeyCategorySlots.find(slot=>slot.id===id)!);
 assert.deepEqual(slots.map(slot=>slot.categoryNumber),[1,2,3,4,5,6]);
 assert.equal(slots[5].kind,'bonus');assert.equal(slots[5].missionId,'journey-dallas-coin-hunt-01');
 assert.equal(store.canAccessMission('pilot',ids[0]),false);
 for(const id of journeyCategorySlots.filter(slot=>slot.categoryId===group.id && slot.kind==='main').map(slot=>slot.id)){
  seedJourneyPrerequisites(db,'pilot',id);
  assert.equal(store.canAccessMission('pilot',id),true);
  assert.equal(store.launch('pilot','trainer',2000,id).missionId,id);
  clear(db,id);
 }
 assert.ok(!journeyCategorySlots.some(slot=>slot.id==='journey-dallas-13'));
}));


test('retiring First Contact abandons unfinished attempts without changing completed history or credits',()=>fixture((store,db,path)=>{
 seedJourneyPrerequisites(db,'pilot','journey-dallas-14');
 const a=store.launch('pilot','trainer',1000,'journey-dallas-14');
 db.prepare('UPDATE journey_attempts SET mission_id=? WHERE attempt_id=?').run('journey-dallas-13',a.attemptId);
 clear(db,'journey-dallas-13');
 const before=db.prepare('SELECT credits FROM player_profiles WHERE pilot_id=?').get('pilot');
 const reopened=new JourneyAttemptStore(path);
 const retired=reopened.get('pilot',a.attemptId);
 assert.equal(retired.status,'ABANDONED');assert.equal(retired.failureReason,'MISSION_RETIRED');
 assert.equal(reopened.activeSnapshot('pilot',a.attemptId),undefined);
 assert.equal(reopened.progress('pilot','journey-dallas-13').completed,true);
 assert.deepEqual(db.prepare('SELECT credits FROM player_profiles WHERE pilot_id=?').get('pilot'),before);
}));


test('the five Giant Battles keep their gameplay order independent of chapter placement',()=>fixture((store,db,path)=>{
 const ids=['journey-dallas-07','journey-dallas-08','journey-dallas-10','journey-dallas-11','journey-dallas-12','journey-dallas-coin-hunt-04'];
 const group=journeyCategories.find(group=>group.id==='giant-battles');
 assert.deepEqual(group.missionIds,ids);
 const slots=ids.map(id=>journeyCategorySlots.find(slot=>slot.id===id)!);
 assert.deepEqual(slots.map(slot=>slot.categoryNumber),[1,2,3,4,5,6]);
 assert.equal(slots[5].kind,'bonus');assert.equal(slots[5].missionId,'journey-dallas-coin-hunt-01');
 for(const id of journeyCategorySlots.filter(slot=>slot.categoryId===group.id && slot.kind==='main').map(slot=>slot.id)){
  seedJourneyPrerequisites(db,'pilot',id);
  assert.equal(store.canAccessMission('pilot',id),true);
  assert.equal(store.launch('pilot','trainer',2000,id).missionId,id);
  clear(db,id);
 }
 assert.ok(!journeyMissionOrder.includes('journey-dallas-09'));
 assert.ok(!journeyCategorySlots.some(slot=>slot.id==='journey-dallas-09'));
 const a=store.launch('pilot','trainer',3000,ids[0]);
 db.prepare('UPDATE journey_attempts SET mission_id=? WHERE attempt_id=?').run('journey-dallas-09',a.attemptId);
 clear(db,'journey-dallas-09');
 const before=db.prepare('SELECT credits FROM player_profiles WHERE pilot_id=?').get('pilot');
 const reopened=new JourneyAttemptStore(path);
 assert.equal(reopened.get('pilot',a.attemptId).failureReason,'MISSION_RETIRED');
 assert.equal(reopened.get('pilot',a.attemptId).status,'ABANDONED');
 assert.equal(reopened.activeSnapshot('pilot',a.attemptId),undefined);
 assert.equal(reopened.progress('pilot','journey-dallas-09').completed,true);
 assert.deepEqual(db.prepare('SELECT credits FROM player_profiles WHERE pilot_id=?').get('pilot'),before);
}));


test('Legendary Pilot ends with the fifth unnumbered bonus',()=>{
 const group=journeyCategories.find(group=>group.id==='territory-missions');
 assert.equal(group.missionIds.length,6);assert.equal(group.missionIds[5],'journey-dallas-coin-hunt-05');
 const bonus=journeyCategorySlots.find(slot=>slot.id===group.missionIds[5]);
 assert.equal(bonus.categoryNumber,6);assert.equal(bonus.kind,'bonus');
 assert.equal(bonus.implementation,'playable');assert.equal(bonus.missionId,'journey-dallas-coin-hunt-01');
 assert.equal(bonus.missionNumber,null);
 assert.ok(!journeyCategorySlots.some(slot=>slot.id==='placeholder-dallas-territory-missions-6'));
});
