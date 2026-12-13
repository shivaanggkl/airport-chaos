import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { bluejayRoyalSkyId } from '../../shared/cosmetics.mjs';
import { applyAircraftCosmetics } from '../../client/src/aircraft-cosmetics.ts';

test('Royal Sky lazily shares its paint texture and switches without altering other Bluejay appearances', async t => {
  let finishLoading;
  const load = t.mock.method(THREE.TextureLoader.prototype, 'loadAsync', () =>
    new Promise(resolve => { finishLoading = resolve; }));
  const geometry = new THREE.BoxGeometry();
  const base = new THREE.MeshStandardMaterial({ color: 0x5aa9f4 });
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
  const rose = { 'livery:trainer': 'bluejay-aurora' };
  for (const aircraft of [storePreview, remoteAircraft, switchedPreview]) applyAircraftCosmetics(aircraft, 'trainer', royal);
  assert.equal(load.mock.callCount(), 1);
  assert.equal(storePreview.children[0].material.color.getHex(), 0xf1f3f5, 'preview falls back to its palette while the texture loads');
  assert.equal(storePreview.children[1].material.color.getHex(), 0x151c2a);
  assert.equal(storePreview.children[2].material, hardware);

  applyAircraftCosmetics(switchedPreview, 'trainer', rose);
  const map = new THREE.Texture();
  finishLoading(map);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(storePreview.children[0].material.map, map);
  assert.equal(remoteAircraft.children[0].material.map, map);
  assert.equal(storePreview.children[0].material.color.getHex(), 0xffffff);
  assert.equal(map.flipY, false);
  assert.equal(map.colorSpace, THREE.SRGBColorSpace);
  assert.equal(switchedPreview.children[0].material.map, null, 'finishing a stale request cannot repaint the selected livery');
  assert.equal(switchedPreview.children[0].material.color.getHex(), 0x9b7bea);
  assert.equal(switchedPreview.children[1].material.color.getHex(), 0x10283e);
  assert.equal(switchedPreview.children[1].material.roughness, .26);
  assert.equal(base.map, null);
  assert.equal(glaze.color.getHex(), 0x10283e);

  applyAircraftCosmetics(storePreview, 'trainer', { 'livery:trainer': 'bluejay-classic' });
  assert.equal(storePreview.children[0].material.map, null);
  assert.equal(storePreview.children[0].material.color.getHex(), 0xf4f7fb);
  assert.equal(remoteAircraft.children[0].material.map, map);
});
