import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { applyAircraftCosmetics } from '../../client/src/aircraft-cosmetics.ts';
import { cosmeticCatalog } from '../../shared/cosmetics.mjs';
import { publicStoreCatalog } from '../../shared/store-catalog.mjs';
import { crimsonRedGold, royalBlueGold, selectedFirehawkQaPaint } from '../../client/src/firehawk-qa-paints.ts';

test('Sky Duel paints map compact textures onto the existing shared Firehawk primitives', () => {
  const asset = name => readFileSync(new URL(`../../client/public/assets/models/aircraft/${name}`, import.meta.url));
  const bytes = asset('fighter.glb');
  const model = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
  const paintSlots = new Set(['AC_LIVERY_BASE', 'AC_LIVERY_PRIMARY', 'AC_LIVERY_ACCENT', 'AC_FIREHAWK_FIN',
    'AC_FIREHAWK_MARK', 'AC_DARK', 'AC_FIREHAWK_RADOME', 'AC_MISSILE_NOSE']);
  const painted = model.meshes.flatMap(mesh => mesh.primitives)
    .filter(part => paintSlots.has(model.materials[part.material].name));
  assert.equal(painted.length, paintSlots.size);
  for (const { attributes } of painted) {
    assert.equal(model.accessors[attributes.TEXCOORD_2].count, model.accessors[attributes.POSITION].count);
  }
  const finish = asset(royalBlueGold.id + '-finish.png');
  for (const { id } of [royalBlueGold, crimsonRedGold]) {
    const diffuse = asset(id + '.png');
    assert.ok(diffuse.subarray(16, 24).equals(finish.subarray(16, 24)));
    assert.ok(bytes.length + diffuse.length + finish.length < 1_500_000);
  }
});

test('Sky Duel Firehawk previews require a local link and never become offers', () => {
  for (const paint of [royalBlueGold, crimsonRedGold]) {
    const query = '?firehawkPaint=' + paint.id.slice('firehawk-'.length);
    assert.equal(selectedFirehawkQaPaint(new URL('http://127.0.0.1:5190/' + query)), paint);
    assert.equal(selectedFirehawkQaPaint(new URL('http://localhost/' + query)), paint);
    assert.equal(selectedFirehawkQaPaint(new URL('https://qa.example.com/' + query)), undefined);
    assert.equal(cosmeticCatalog.some(item => item.id === paint.id), false);
    assert.equal(publicStoreCatalog().some(item => item.id === paint.id), false);
  }
  assert.equal(selectedFirehawkQaPaint(new URL('http://localhost/')), undefined);
  assert.equal(selectedFirehawkQaPaint(new URL('http://localhost/?firehawkPaint=unknown')), undefined);
});

test('Sky Duel Firehawks share UVs and finish while switching paints independently', async t => {
  const { id: royalBlueGoldId, colors: royalBlueGoldColors } = royalBlueGold;
  const textures = new Map();
  const load = t.mock.method(THREE.TextureLoader.prototype, 'loadAsync', path => {
    const texture = new THREE.Texture();
    textures.set(path, texture);
    return Promise.resolve(texture);
  });
  const gray = new THREE.Texture({ width: 512, height: 512 });
  t.mock.method(THREE.TextureLoader.prototype, 'load', () => gray);
  const brushed = new THREE.Texture();
  const geometry = new THREE.BoxGeometry();
  geometry.setAttribute('uv1', geometry.getAttribute('uv').clone());
  geometry.setAttribute('uv2', geometry.getAttribute('uv').clone());
  const slots = ['AC_LIVERY_BASE', 'AC_FIREHAWK_RADOME', 'AC_GLASS', 'AC_INLET_VOID', 'AC_METAL', 'AC_PANEL_LINES', 'AC_LIVERY_PRIMARY'];
  const materials = slots.map(name => new THREE.MeshPhysicalMaterial(name === 'AC_GLASS'
    ? { name, color: 0x101820, roughness: 0.19, clearcoat: 0.85, clearcoatRoughness: 0.12 }
    : { name, color: 0x626b74, roughnessMap: brushed, metalnessMap: brushed }));
  const make = () => new THREE.Group().add(...materials.map(material => new THREE.Mesh(geometry, material)));
  const paint = (plane, id) => applyAircraftCosmetics(plane, 'fighter', { 'livery:fighter': id });
  const preview = make(), other = make();
  paint(preview, royalBlueGoldId);
  paint(other, royalBlueGoldId);
  const [blue, , gold, black] = royalBlueGoldColors;
  assert.deepEqual(preview.children.slice(0, 4).map(mesh => mesh.material.color.getHex()), [blue, gold, black, black]);
  assert.equal(preview.children[4].material.color.getHex(), 0x626b74);
  assert.ok(preview.children[5].material.color.equals(new THREE.Color(blue).lerp(new THREE.Color(black), 0.30)));
  const reflection = preview.children[0].material.envMap;
  assert.equal(reflection.mapping, THREE.EquirectangularReflectionMapping);
  assert.equal(reflection.image.data.byteLength, 65_536);
  assert.equal(preview.children[2].material.envMap, reflection);
  paint(preview, 'firehawk-stealth-gray');
  const red = make();
  paint(red, crimsonRedGold.id);
  assert.deepEqual(crimsonRedGold.colors, [0xe50920, 0xf4f7fb, 0xffc125, 0x081525]);
  assert.deepEqual(red.children.slice(0, 4).map(mesh => mesh.material.color.getHex()), [0xe50920, gold, black, black]);
  assert.ok(red.children[5].material.color.equals(new THREE.Color(0xe50920).lerp(new THREE.Color(black), 0.30)));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(load.mock.calls.filter(call => call.arguments[0].includes(royalBlueGoldId)).length, 2);
  assert.equal(load.mock.calls.filter(call => call.arguments[0].includes(crimsonRedGold.id)).length, 1);
  for (const asset of [royalBlueGoldId, crimsonRedGold.id, royalBlueGoldId + '-finish']) {
    const png = readFileSync(new URL(`../../client/public/assets/models/aircraft/${asset}.png`, import.meta.url));
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [512, 512]);
    assert.equal(png[25], asset.endsWith('-finish') ? 2 : 6);
  }
  const royalTexture = textures.get(`/assets/models/aircraft/${royalBlueGoldId}.png?v=3`);
  const royalFinish = textures.get(`/assets/models/aircraft/${royalBlueGoldId}-finish.png?v=3`);
  const redTexture = textures.get(`/assets/models/aircraft/${crimsonRedGold.id}.png?v=1`);
  assert.equal(redTexture.channel, 2);
  assert.equal(red.children[0].material.map, redTexture);
  assert.equal(red.children[0].material.roughnessMap, royalFinish);
  assert.equal(red.children[1].material.metalnessMap, royalFinish);
  assert.equal(red.children[6].material.alphaTest, 0.90);
  assert.equal(royalTexture.colorSpace, THREE.SRGBColorSpace);
  assert.equal(royalFinish.channel, 2);
  assert.equal(royalFinish.colorSpace, THREE.NoColorSpace);
  assert.equal(preview.children[0].material.map, gray, 'a deferred texture cannot repaint a previous selection');
  assert.equal(preview.children[0].material.roughnessMap, brushed);
  assert.equal(preview.children[2].material.envMap, null);
  assert.equal(preview.children[2].material.clearcoat, 0.85);
  assert.equal(preview.children[2].material.clearcoatRoughness, 0.23);
  assert.equal(other.children[0].material.map, royalTexture);
  assert.equal(other.children[0].material.alphaTest, 0);
  assert.equal(other.children[6].material.alphaTest, 0.90);
  assert.equal(royalTexture.channel, 2);
  assert.equal(other.children[1].material.metalnessMap, royalFinish);
  assert.equal(other.children[1].geometry, geometry);
  assert.equal(preview.children[3].material.color.getHex(), 0x626b74);
  paint(preview, royalBlueGoldId);
  assert.equal(preview.children[0].material.map, royalTexture);
  paint(preview, crimsonRedGold.id);
  assert.equal(preview.children[0].material.map, redTexture);
  const visualState = plane => plane.children.map(({ material: m }) => [
    m.color.getHex(), m.map, m.roughnessMap, m.metalnessMap, m.roughness, m.metalness,
    m.envMap, m.envMapIntensity, m.alphaTest, m.clearcoatRoughness,
  ]);
  for (const id of ['firehawk-stealth-gray', 'firehawk-inferno', 'firehawk-midnight-black']) {
    const control = make();
    paint(control, id);
    for (const qa of [crimsonRedGold, royalBlueGold]) {
      paint(preview, qa.id);
      assert.equal(preview.children[0].material.roughnessMap, royalFinish);
      assert.equal(preview.children[6].material.alphaTest, 0.90);
      paint(preview, id);
      assert.deepEqual(visualState(preview), visualState(control), 'switching must fully restore ' + id);
    }
  }
  assert.equal(other.children[0].material.map, royalTexture);
  assert.equal(red.children[0].material.map, redTexture);
  assert.equal(materials[0].map, null);
  assert.equal(materials[0].roughnessMap, brushed);
  assert.equal(materials[2].color.getHex(), 0x101820);
});
