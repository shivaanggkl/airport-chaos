import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { missionJourneyStages, missionJourneyStatuses, journeyMainCompleted, journeyCompletionSummary } from '../../client/src/mission-journey-model.js';
import { missionJourneyDetails } from '../../client/src/mission-journey-content.js';
import { categoryMissionAccess, journeyDisplayGroups } from '../../shared/journey-categories.mjs';
import * as missions from '../../shared/journey-mission.mjs';

const view = readFileSync(new URL('../../client/src/mission-journey.ts', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../../client/src/mission-journey.css', import.meta.url), 'utf8');
const bootstrap = readFileSync(new URL('../../client/src/bootstrap.ts', import.meta.url), 'utf8');

test('one continuous path numbers missions globally and leaves each bonus unnumbered', () => {
  assert.equal(missionJourneyStages.length, 34);
  for (const [index, group] of journeyDisplayGroups.slice(0, 5).entries()) {
    const stages = missionJourneyStages.filter(stage => stage.groupId === group.id);
    assert.deepEqual(stages.map(stage => stage.missionNumber), [1,2,3,4,5].map(n => n + index * 5).concat(null));
    assert.equal(stages.at(-1).kind, 'bonus');
  }
  assert.deepEqual(missionJourneyStages.filter(stage => stage.kind === 'boss').map(stage => stage.missionNumber), [26, 27]);
  assert.doesNotMatch(view, /journey-chapter|journey-map|journey-segment/);
  assert.match(styles, /\.mission-journey-category-nodes \{[^\n]+grid-auto-columns: var\(--journey-step\)/);
  assert.match(styles, /\.mission-journey-track::before \{[^}]*height: var\(--journey-rise\)/);
  assert.doesNotMatch(styles, /\.mission-journey-category-nodes::before/);
});

test('server eligibility drives nodes, while placeholders stay locked even with QA progress', () => {
  const none = Array(34).fill(false);
  assert.ok(missionJourneyStatuses(none, none, false).statuses.every(status => status === 'locked'));
  const eligible = missionJourneyStages.map(stage => categoryMissionAccess(stage.id, new Set()));
  const state = missionJourneyStatuses(none, eligible, false);
  assert.equal(state.currentMission, 1);
  assert.equal(state.statuses.filter(status => status === 'current' || status === 'available').length, 1);
  assert.deepEqual(missionJourneyStatuses(none, none, true), state);
  const all = missionJourneyStatuses(Array(34).fill(true), Array(34).fill(true), false);
  assert.equal(all.currentMission, 0);
  missionJourneyStages.forEach((stage, index) => assert.equal(all.statuses[index], stage.implementation === 'playable' ? 'completed' : 'locked'));
  const allCleared = Object.fromEntries(missionJourneyStages.map(stage => [stage.id, {completed:true}]));
  allCleared['journey-dallas-02'] = {completed:true}; // Historical Lake Racer clears no longer count.
  assert.equal(journeyMainCompleted(allCleared), 27);
  assert.deepEqual(journeyCompletionSummary(allCleared), {completed:34,total:34});
  assert.match(view, /play.disabled = placeholder \|\| this.cityLocked/);
  assert.match(view, /placeholder \? 'COMING SOON'/);
  assert.match(bootstrap, /missionJourney.setCityLocked\(!dallasUnlocked\(\)\)/);
  assert.match(bootstrap, /stage.id === missionJourney.selectedMissionId/);
});

test('live detail definitions show each playable reward, clock and the current Territory M4 objective', () => {
  for (const stage of missionJourneyStages.filter(stage => stage.implementation === 'playable')) {
    const card = missionJourneyDetails.find(card => card.id === stage.missionId);
    const definition = Object.values(missions).find(value => value?.id === stage.missionId);
    assert.ok(card?.description, stage.id);
    assert.equal(card.rewardCredits, definition.firstClearCredits);
    const time = definition.timeLimitMs;
    assert.equal(card.timeLimit, time === undefined ? 'NO LIMIT' : `${Math.floor(time/60000)}:${String(Math.floor(time/1000)%60).padStart(2,'0')}`);
  }
  assert.equal(missionJourneyDetails.find(card => card.id === 'journey-dallas-territory-hold-01').description,
    missions.journeyDallasTerritoryHold01.objective);
  assert.match(view, /placeholder \? '—'/);
  assert.match(view, /card.description.split/);
  assert.doesNotMatch(styles, /\.mission-journey-detail.is-placeholder/);
});

test('only the track scrolls, with touch, wheel, keyboard and Special Pursuits return navigation', () => {
  assert.match(styles, /\.mission-journey \{[^\n]+position: fixed;[^\n]+overflow: hidden/);
  assert.match(styles, /\.mission-journey-viewport \{[^\n]+overflow-x: auto; overflow-y: hidden;[^\n]+touch-action: pan-x/);
  assert.match(styles, /\.mission-journey-detail \{[^\n]+position: absolute/);
  assert.match(styles, /@media \(max-height: 480px\) and \(orientation: landscape\)/);
  assert.match(view, /addEventListener\('wheel'/);
  assert.match(view, /ArrowRight/);
  assert.match(view, /Home/);
  assert.match(view, /focus\(\{ preventScroll: true \}\)/);
  assert.match(view, /data-journey-special/);
  assert.match(view, /this.mainScroll = this.viewport.scrollLeft/);
  assert.match(view, /this.viewport.scrollLeft = open \? 0 : this.mainScroll/);
  assert.doesNotMatch(view, /data-extra-pursuits|2 EXTRA/);
});
