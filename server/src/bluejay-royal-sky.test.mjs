import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { bluejayCrimsonRedGoldId, bluejayRoyalBlueGoldId, bluejayRoyalSkyId } from '../../shared/cosmetics.mjs';
import { applyAircraftCosmetics } from '../../client/src/aircraft-cosmetics.ts';

test('Bluejay clearcoat and pending finish maps stay isolated when switching paints', async t => {
  const requests = new Map();
  const load = t.mock.method(THREE.TextureLoader.prototype, 'loadAsync', url =>
    new Promise(resolve => requests.set(url.split('?')[0].split('/').pop(), resolve)));
  const source = new THREE.MeshStandardMaterial();
  source.name = 'AC_LIVERY_BASE';
  const first = new THREE.Mesh(new THREE.BoxGeometry(), source);
  first.userData.sharedAsset = true;
  const second = first.clone();
  const reset = first.clone();
  const blue = { 'livery:trainer': bluejayRoyalBlueGoldId };
  const red = { 'livery:trainer': bluejayCrimsonRedGoldId };
  for (const mesh of [first, second, reset]) applyAircraftCosmetics(mesh, 'trainer', blue);
  assert.equal(load.mock.callCount(), 2);
  applyAircraftCosmetics(second, 'trainer', red);
  applyAircraftCosmetics(reset, 'trainer', {});
  assert.equal(load.mock.callCount(), 3);
  const blueMap = new THREE.Texture(), redMap = new THREE.Texture(), finish = new THREE.Texture();
  requests.get('bluejay-crimson-red-gold.png')(redMap);
  requests.get('bluejay-royal-blue-gold-finish.png')(finish);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(second.material.map, redMap);
  requests.get('bluejay-royal-blue-gold.png')(blueMap);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(first.material.map, blueMap);
  assert.equal(second.material.map, redMap, 'a late blue texture cannot repaint the red aircraft');
  for (const { material } of [first, second]) {
    assert.ok(material.isMeshPhysicalMaterial);
    assert.equal(material.clearcoat, 1);
    assert.equal(material.clearcoatRoughness, .1);
    assert.equal(material.envMapIntensity, 1.5);
    assert.equal(material.metalnessMap, finish);
    assert.equal(material.roughnessMap, finish);
  }
  assert.equal(first.material.envMap, second.material.envMap);
  assert.equal(finish.colorSpace, THREE.NoColorSpace);
  assert.equal(reset.material.map, null);
  assert.equal(reset.material.envMap, null);
  assert.equal(source.map, null);
  applyAircraftCosmetics(second, 'trainer', blue);
  assert.equal(second.material.map, blueMap);
  assert.equal(load.mock.callCount(), 3);
  applyAircraftCosmetics(first, 'trainer', {});
  assert.equal(first.material.type, 'MeshStandardMaterial');
  assert.equal(first.material.metalnessMap, null);
});

test('Royal Sky lazily shares its paint texture and switches without altering other Bluejay appearances', async t => {
  let finishLoading;
  const load = t.mock.method(THREE.TextureLoader.prototype, 'loadAsync', () =>
    new Promise(resolve => { finishLoading = resolve; }));
  const geometry = new THREE.BoxGeometry();
  const base = new THREE.MeshStandardMaterial({ color: 0xbfc6cc });
  base.name = 'AC_LIVERY_BASE';
  const glaze = new THREE.MeshStandardMaterial({ color: 0x10283e, roughness: .26, metalness: .08 });
  glaze.name = 'AC_GLASS';
  const hardware = new THREE.MeshStandardMaterial({ color: 0x87959c, roughness: .34, metalness: .5 });
  hardware.name = 'AC_METAL';

  function bluejay() {
    const aircraft = new THREE.Group();
    for (const material of [base, glaze, hardware]) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.userData.sharedAsset = true;
      aircraft.add(mesh);
    }
    return aircraft;
  }

  const storePreview = bluejay();
  const remoteAircraft = bluejay();
  const switchedPreview = bluejay();
  const royal = { 'livery:trainer': bluejayRoyalSkyId };
  for (const aircraft of [storePreview, remoteAircraft, switchedPreview]) applyAircraftCosmetics(aircraft, 'trainer', royal);
  assert.equal(load.mock.callCount(), 1);
  assert.equal(storePreview.children[0].material.color.getHex(), 0xf1f3f5, 'preview falls back to its palette while the texture loads');
  assert.equal(storePreview.children[1].material.color.getHex(), 0x151c2a);
  assert.equal(storePreview.children[2].material, hardware);

  applyAircraftCosmetics(switchedPreview, 'trainer', {});
  const map = new THREE.Texture();
  finishLoading(map);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(storePreview.children[0].material.map, map);
  assert.equal(remoteAircraft.children[0].material.map, map);
  assert.equal(storePreview.children[0].material.color.getHex(), 0xffffff);
  assert.equal(map.flipY, false);
  assert.equal(map.colorSpace, THREE.SRGBColorSpace);
  assert.equal(switchedPreview.children[0].material.map, null, 'finishing a stale request cannot repaint the selected livery');
  assert.equal(switchedPreview.children[0].material.color.getHex(), 0xbfc6cc);
  assert.equal(switchedPreview.children[1].material.color.getHex(), 0x10283e);
  assert.equal(switchedPreview.children[1].material.roughness, .26);
  assert.equal(base.map, null);
  assert.equal(glaze.color.getHex(), 0x10283e);

  applyAircraftCosmetics(storePreview, 'trainer', {});
  assert.equal(storePreview.children[0].material.map, null);
  assert.equal(storePreview.children[0].material.color.getHex(), 0xbfc6cc);
  assert.equal(remoteAircraft.children[0].material.map, map);
});
