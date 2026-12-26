import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import * as catalog from '../../shared/journey-mission.mjs';
import {JourneyAttemptStore} from './journey-attempts.js';
import { seedJourneyPrerequisites } from '../test-support/journey.js';
import {newCaptureCompetition} from './capture-competition.ts';
const mission=catalog.journeyDallasTerritoryDefense01;
function fixture(){const dir=mkdtempSync(join(tmpdir(),'territory-defense-')),path=join(dir,'p.sqlite'),db=new DatabaseSync(path);db.exec("CREATE TABLE player_profiles(pilot_id TEXT PRIMARY KEY,credits INTEGER NOT NULL,sky_tokens INTEGER NOT NULL);INSERT INTO player_profiles VALUES('pilot',0,0)");const store=new JourneyAttemptStore(path,true);return{dir,path,db,store,close(){db.close();rmSync(dir,{recursive:true,force:true});}};}

test('historical clears survive and Capture 2 Territories unlocks Precision Fire',()=>{
 const f=fixture();try{const completion=f.db.prepare('INSERT INTO journey_completions(pilot_id,mission_id,first_attempt_id,completed_at,best_time_ms) VALUES(?,?,?,?,0)');completion.run('pilot',catalog.journeyDallasTwinHunters01.id,'old-m15',1);f.db.prepare('DELETE FROM journey_catalog_versions WHERE version=?').run('dallas-territory-defense-01');
 const store=new JourneyAttemptStore(f.path);assert.equal(store.canAccessMission('pilot',catalog.journeyDallas16.id),false);
 f.db.prepare('INSERT INTO player_profiles VALUES(?,?,?)').run('new',0,0);
 seedJourneyPrerequisites(f.db,'new',mission.id,2);assert.equal(store.canAccessMission('new',mission.id),true);assert.equal(store.canAccessMission('new',catalog.journeyDallasCaptureThree01.id),false);
 const a=store.launch('new','trainer',1000,mission.id);
 store.approach('new',a.attemptId);
 store.startTerritoryCapture('new',a.attemptId,2000);
 const competition=newCaptureCompetition([],2000,mission.territoryIds);
 competition.territories.forEach(t=>t.ownerId='pilot');
 assert.equal(store.advanceTerritoryCapture('new',a.attemptId,true,2400,false,competition)?.status,'COMPLETED');
 assert.equal(store.canAccessMission('new',catalog.journeyDallasSharpshooter04.id),true);
 assert.equal(store.canAccessMission('new',catalog.journeyDallasCaptureThree01.id),false);
 assert.equal(store.progress('pilot',catalog.journeyDallasTwinHunters01.id).firstAttemptId,'old-m15');
 }finally{f.close();}
});
