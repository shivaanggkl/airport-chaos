import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { MissionCaptureIntroPath } from '../../client/src/mission-capture-intro.js';
import { journeyDallasCapture01 as mission } from '../../shared/journey-mission.mjs';
import { territoriesForCity } from '../../shared/city-territories.mjs';
import { dallasElevationAt } from './dallas-elevation.js';

const territory = territoriesForCity('dallas').find(item => item.id === mission.territoryId)!;

test('Territory M1 opens over Las Colinas and eases continuously into the DFW chase camera', () => {
  const intro = new MissionCaptureIntroPath(territory, mission.captureDurationMs, dallasElevationAt);
  const runwayHeight = dallasElevationAt(-68400, -36900);
  const chase = new THREE.Vector3(-68400, runwayHeight + 8, -36875);
  const aim = new THREE.Vector3(-68400, runwayHeight + 3, -36910);
  const position = new THREE.Vector3(), target = new THREE.Vector3();
  const originalChase = chase.clone(), originalAim = aim.clone();
  for (let elapsed = 0; elapsed < 10000; elapsed += 100) {
    intro.sample(elapsed, position, target, chase, aim);
    assert(intro.showsTerritory(elapsed));
    assert.ok(position.toArray().every(Number.isFinite));
    assert.ok(position.y - dallasElevationAt(position.x, position.z) > 4000);
    assert.equal(target.x, territory.center.x);
    assert.equal(target.z, territory.center.z);
    assert.equal(intro.fov(elapsed, 67), 58);
  }
  let remaining = Infinity;
  const previousDirection = target.clone().sub(position).normalize();
  for (let elapsed = 10000; elapsed <= intro.durationMs; elapsed += 100) {
    intro.sample(elapsed, position, target, chase, aim);
    assert(!intro.showsTerritory(elapsed));
    assert(position.y > dallasElevationAt(position.x, position.z));
    assert(position.distanceTo(chase) < remaining);
    remaining = position.distanceTo(chase);
    const direction = target.clone().sub(position).normalize();
    assert(direction.angleTo(previousDirection) < .06, 'look direction never snaps');
    previousDirection.copy(direction);
  }
  assert.deepEqual(position, chase);
  assert.deepEqual(target, aim);
  assert.equal(intro.fov(intro.durationMs, 67), 67);
  assert.deepEqual(intro.streamingPosition(), aim);
  assert.deepEqual(chase, originalChase);
  assert.deepEqual(aim, originalAim);
  assert.equal(intro.text(0), 'Capture 1 TERRITORY before time ends');
  for (const elapsed of [0, 2999, 10000, 15000]) {
    assert.equal(intro.showsCaptureRow(elapsed), false);
    assert.equal(intro.demonstrationPercent(elapsed), undefined);
  }
  for (const elapsed of [3000, 7000, 9500, 9999]) assert.equal(intro.showsCaptureRow(elapsed), true);
  assert.equal(intro.demonstrationPercent(3000), 45);
  assert.equal(intro.demonstrationPercent(7850), 45);
  assert.equal(intro.demonstrationPercent(8840), 78);
  assert.equal(intro.demonstrationPercent(9500), 100);
});

test('M05 uses shared intro lifecycle, skip, retry and countdown protections without Golden Gates aircraft previews', () => {
  const source = readFileSync(new URL('../../client/src/main.ts', import.meta.url), 'utf8');
  assert.match(source, /flightLaunchWelcomeHandled = false;\s+flightLaunchState = 'pending';\s+airborneIntroAwaiting = true/);
  assert.match(source, /missionCaptureIntroPath = new MissionCaptureIntroPath\(territory, journeyDallasCapture01.captureDurationMs, getTerrainHeight\)/);
  assert.match(source, /missionSixIntroPath \?\? missionCaptureIntroPath \?\? missionCombatIntroPath/);
  const reset = source.slice(source.indexOf('function clearFlightLaunchPresentation'), source.indexOf('function completeFlightLaunchCinematic'));
  assert.match(reset, /missionCaptureIntroPath = undefined/);
  assert.match(reset, /classList.remove\([^;]*'golden-gates-intro'[^;]*'capture-intro-row'[^;]*'territory-defense-intro'\)/);
  assert.match(reset, /updateTerritoryPanel\(\)/);
  assert.match(source, /classList.toggle\('capture-intro-row', Boolean\(missionCaptureIntroPath && !skipped && missionCaptureIntroPath.showsCaptureRow\(elapsed\)\)\)/);
  assert.match(source, /if \(missionCaptureIntroPath\) updateTerritoryPanel\(false\)/);
  const styles = readFileSync(new URL('../../client/src/style.css', import.meta.url), 'utf8');
  assert.match(styles, /#game-root.launch-cinematic-active.capture-intro-row > #mission-status-layer\s*\{\s*--launch-hud-opacity: 1;\s*opacity: 1 !important;/);
  const network = source.slice(source.indexOf('function sendLocalState('), source.indexOf('function sendLocalState(') + 1200);
  assert.match(network, /missionStartCountdownPending/); assert.match(network, /missionCaptureIntroPath/);
  assert.match(source, /missionCaptureIntroPath \|\| missionCombatIntroPath\) && matchMedia\('\(prefers-reduced-motion: reduce\)'\)/);
});

 test('M05 overview frames all four real boundaries on wide and narrow viewports throughout its orbit', () => {
  const intro = new MissionCaptureIntroPath(territory, mission.captureDurationMs, dallasElevationAt);
  const { minX, maxX, minZ, maxZ } = territory.bounds;
  const position = new THREE.Vector3(), target = new THREE.Vector3();
  for (const aspect of [0.5, 0.75, 1, 16 / 9, 2.4]) {
    const camera = new THREE.PerspectiveCamera(58, aspect, 0.1, 300000);
    for (const elapsed of [0, 2500, 7000, 9999]) {
      intro.sample(elapsed, position, target, position, target, aspect);
      camera.position.copy(position); camera.lookAt(target); camera.updateMatrixWorld();
      for (const x of [minX, maxX]) for (const z of [minZ, maxZ]) for (const height of [0, 914.4]) {
        const projected = new THREE.Vector3(x, dallasElevationAt(x, z) + height, z).project(camera);
        assert.ok(Math.abs(projected.x) < 0.85 && Math.abs(projected.y) < 0.85,
          `boundary must fit with title/safe-area margin at aspect ${aspect}, time ${elapsed}`);
        assert.ok(projected.z > -1 && projected.z < 1);
      }
    }
  }
  const main = readFileSync(new URL('../../client/src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /mix\(1.0 - smoothstep\(fadeStart, fadeEnd, vDistance\), 1.0, overview\)/);
  assert.match(main, /fullBoundaryOpacity > 0 && focusedTerritory \|\| distanceSquared/);
  assert.match(main, /territoryWallMaterial.uniforms.overview.value = 0/);
});
