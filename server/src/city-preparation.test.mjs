import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { addSceneryAsset, replaceTreesWithInstancedAsset } from '../../client/src/assets.js';
import { cityPreparationBudget, terrainGridIndices } from '../../client/src/city-preparation.js';
import { scaledDallasWorld } from '../../client/src/dallas-scaled-world.js';
import { createDallasTerrain } from '../../client/src/dallas-terrain.js';
import { disposeCityScene } from '../../client/src/intercity-visuals.js';
import { createTerrainMesh } from '../../client/src/terrain.js';

test('cancelled city loads stop before creating scenery or finishing another terrain pass', async () => {
  const scene = new THREE.Scene();
  await assert.rejects(scaledDallasWorld.createWorld(scene, -1, AbortSignal.abort()), { name: 'AbortError' });
  assert.equal(scene.children.length, 0);
  const controller = new AbortController();
  let samples = 0;
  await assert.rejects(createTerrainMesh(() => {
    if (++samples === 100) controller.abort();
    return 0;
  }, new THREE.MeshBasicMaterial(), cityPreparationBudget(controller.signal)), { name: 'AbortError' });
  assert.ok(samples >= 100 && samples < 161 * 161);
});

test('terrain grids preserve triangle order and handle the Dallas 16-bit index boundary', () => {
  assert.deepEqual(terrainGridIndices(3, 2, 'topRight'), Uint16Array.of(0, 3, 1, 1, 3, 4, 1, 4, 2, 2, 4, 5));
  const original = new THREE.PlaneGeometry(50_000, 50_000, 256, 256);
  assert.deepEqual(terrainGridIndices(257, 257, 'bottomLeft'), original.index.array);
  original.dispose();
});

test('Dallas runway flattening retains the original blend, tie order and unaffected ground', () => {
  const raw = createDallasTerrain([]);
  const airport = { id: 'love', x: 0, z: 0, runwayLength: 2000, heading: 0 };
  const other = { ...airport, id: 'addison', x: 500 };
  const terrain = createDallasTerrain([airport]);
  assert.equal(terrain(700, 0), raw(0, 0));
  assert.equal(terrain(950, 0), (raw(0, 0) + raw(950, 0)) / 2);
  assert.equal(terrain(1200, 0), raw(1200, 0));
  assert.equal(createDallasTerrain([airport, other])(100, 0), raw(500, 0));
});

test('late scenery skips retired worlds and only private tree buffers are released', async t => {
  const asset = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  const source = new THREE.Group().add(asset);
  const loader = t.mock.method(GLTFLoader.prototype, 'loadAsync', async () => ({ scene: source }));
  const retired = new THREE.Scene(), active = new THREE.Scene();
  for (const scene of [retired, active]) {
    addSceneryAsset(scene, 'airportTower', { position: new THREE.Vector3(), size: new THREE.Vector3(1, 1, 1), maxDistance: 100 });
    replaceTreesWithInstancedAsset(scene, [{ x: 0, y: 0, z: 0, height: 2, rotationY: 0 }], []);
  }
  disposeCityScene(retired);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(loader.mock.callCount(), 2);
  assert.equal(retired.children.length, 0);
  assert.ok(active.getObjectByName('detail-airportTower'));
  const trees = active.getObjectByName('instanced-tree-assets').children[0];
  assert.notEqual(trees.geometry, asset.geometry);
  assert.equal(trees.material, asset.material);
  const releases = [asset.geometry, asset.material, trees, trees.geometry].map(resource => t.mock.method(resource, 'dispose'));
  disposeCityScene(active);
  assert.deepEqual(releases.map(release => release.mock.callCount()), [0, 0, 1, 1]);
});
