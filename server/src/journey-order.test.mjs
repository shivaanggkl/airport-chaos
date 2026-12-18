import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {JourneyAttemptStore} from './journey-attempts.js';
import {PlayerProfileStore} from './player-profiles.js';
import {PilotProfileSummaryStore} from './pilot-profile-summary.js';
const temporary=()=>{const dir=mkdtempSync(join(tmpdir(),'journey-order-'));return {dir,path:join(dir,'profiles.sqlite')};};
import assert from 'node:assert/strict';
import test from 'node:test';
import { journeyDallas23, journeyDallas19, journeyCatalog, journeyMissionOrder, journeyMissionSlot, isMonsterJourneyMission } from '../../shared/journey-mission.mjs';
import { journeyCategorySlots } from '../../shared/journey-categories.mjs';
import { missionJourneyStages, missionJourneyStatuses } from '../../client/src/mission-journey-model.js';
import { missionJourneyDetails } from '../../client/src/mission-journey-content.js';

test('continuous display numbers do not change legacy mission identities or gameplay slots', () => {
  assert.equal(journeyCatalog.length, 30);
  assert.equal(journeyMissionOrder.length, 28);
  for (const slot of journeyCatalog) assert.equal(journeyMissionSlot(slot.id), slot.number);
  for (const retired of ['journey-dallas-15', 'journey-dallas-ace-intercept-01']) {
    assert.equal(journeyMissionSlot(retired), 0);
    assert.ok(!missionJourneyDetails.some(card => card.id === retired));
  }
  assert.equal(journeyMissionSlot('journey-dallas-coin-hunt-01'), 12);
  assert.equal(journeyMissionSlot('journey-dallas-capture-three-01'), 21);
  assert.equal(journeyMissionSlot('journey-dallas-23'), 29);
  assert.equal(journeyMissionSlot('journey-dallas-19'), 30);
  assert.deepEqual(journeyMissionOrder.filter(isMonsterJourneyMission), ['journey-dallas-23','journey-dallas-19']);
  assert.deepEqual([...new Set(missionJourneyStages.filter(stage => stage.implementation === 'playable').map(stage => stage.missionId))].sort(), [...journeyMissionOrder].sort());
  for (const id of journeyMissionOrder) assert.ok(missionJourneyDetails.some(card => card.id === id));
  assert.ok(missionJourneyDetails.some(card => card.id.includes('survival')), 'disabled Survival definition is retained');
  assert.ok(!missionJourneyStages.some(stage => stage.id.includes('survival')), 'disabled Survival is not displayed');
});

test('rollout prevents legacy grants from skipping steps, keeps history and wallets intact, and retires paused attempts',()=>{
 const {dir,path}=temporary();const profiles=new PlayerProfileStore(path);profiles.getOrCreate('historical','Pilot');
 new JourneyAttemptStore(path);const db=new DatabaseSync(path);
 try{
  // Simulate the durable database immediately before this catalog version existed.
  db.exec("DELETE FROM journey_catalog_versions; DELETE FROM journey_access_grants;");
  const now=Date.now();
  db.prepare('INSERT INTO journey_completions VALUES(?,?,?,?,?,?)').run('historical','journey-dallas-13','original-13',now-5000,1234,1);
  db.prepare('INSERT INTO journey_completions VALUES(?,?,?,?,?,?)').run('historical','journey-dallas-25','retired-clear',now-4000,4321,1);
  db.prepare(`INSERT INTO journey_attempts(attempt_id,pilot_id,mission_id,city_id,aircraft_type,status,created_at,paused_at,definition_revision)
    VALUES('retired-active','historical','journey-dallas-22','dallas','trainer','RACING',?,?,2)`).run(now-1000,now-100);
  const before=profiles.getOrCreate('historical','Pilot').credits;
  const store=new JourneyAttemptStore(path);
  assert.equal(store.canAccessMission('historical','journey-dallas-03'),false,'a legacy grant cannot bypass an earlier gap');
  assert.equal(store.progress('historical','journey-dallas-13').firstAttemptId,'original-13');
  assert.equal(store.progress('historical','journey-dallas-25').bestTimeMs,4321);
  assert.equal(store.get('historical','retired-active').status,'ABANDONED');
  assert.equal(store.activeSnapshot('historical','retired-active'),undefined);
  assert.equal(store.resume('historical','retired-active'),undefined);
  assert.equal(store.continuation('historical','retired-active'),undefined);
  assert.equal(store.continueAfterAd('historical','retired-active','fake'),undefined);
  assert.equal(profiles.getOrCreate('historical','Pilot').credits,before);
  profiles.getOrCreate('new','Pilot');
  db.prepare('INSERT INTO journey_completions VALUES(?,?,?,?,?,?)').run('new','journey-dallas-13','later',now,1000,1);
  const reopened=new JourneyAttemptStore(path);
  assert.equal(reopened.canAccessMission('new','journey-dallas-03'),false,'restart must not grandfather new-order clears');
  assert.equal(reopened.canAccessMission('historical','journey-dallas-03'),false);
  assert.equal(new PilotProfileSummaryStore(path).summary('historical').singlePlayer.missionsTotal,27);
 }finally{db.close();rmSync(dir,{recursive:true,force:true});}
});

test('remaining monster encounters display as missions 26 and 27 and all completed slots skip placeholders',()=>{
 const {dir,path}=temporary();const profiles=new PlayerProfileStore(path);profiles.getOrCreate('qa','Pilot');const store=new JourneyAttemptStore(path,true);
 try{
  assert.deepEqual(missionJourneyStages.filter(stage => stage.kind === 'boss').map(stage => stage.missionNumber), [26, 27]);
  assert.equal(store.launch('qa','trainer',1000,'journey-dallas-23').monsterHealth,journeyDallas23.bossHealth);
  assert.equal(store.launch('qa','trainer',2000,'journey-dallas-19').monsterHealth,journeyDallas19.bossHealth);
  const db=new DatabaseSync(path),now=Date.now();
  const clear = db.prepare('INSERT INTO journey_completions VALUES(?,?,?,?,?,?)');
  for (const {id} of journeyCategorySlots.slice(0,-1)) clear.run('qa',id,`clear-${id}`,now-1000,1000,1);
  const summaries = new PilotProfileSummaryStore(path);
  assert.equal(summaries.summary('qa',now).singlePlayer.citiesCompleted,0);
  clear.run('qa',journeyDallas19.id,'final',now,1000,1);
  db.prepare('INSERT INTO journey_completions VALUES(?,?,?,?,?,?)').run('qa','journey-dallas-25','retired',now-2000,1000,1);
  const summary=summaries.summary('qa',now);
  assert.equal(summary.singlePlayer.missionsCompleted,27);
  assert.equal(summary.singlePlayer.bonusRoundsCompleted,5);
  assert.ok(!('specialMissionsCompleted' in summary.singlePlayer) && !('specialMissionsTotal' in summary.singlePlayer));
  assert.equal(summary.singlePlayer.chaptersCompleted,6);
  assert.equal(summary.singlePlayer.citiesCompleted,1);
  assert.equal(store.chapterOneComplete('qa'),true);
  db.close();
  const state=missionJourneyStatuses(Array(missionJourneyStages.length).fill(true),Array(missionJourneyStages.length).fill(true),false);
  assert.equal(state.currentMission,0);
  missionJourneyStages.forEach((slot,index)=>assert.equal(state.statuses[index],slot.implementation==='playable'?'completed':'locked'));
 }finally{rmSync(dir,{recursive:true,force:true});}
});
