import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { applyAircraftCosmetics } from '../../client/src/aircraft-cosmetics.ts';
import { firehawkCrimsonRoyaleId } from '../../shared/cosmetics.mjs';

test('Crimson Royale shares paint textures and switching restores every previously supported finish', async t => {
  const brushed = new THREE.Texture();
  const gray = new THREE.Texture({ width: 512, height: 512 });
  const color = new THREE.Texture();
  const finish = new THREE.Texture();
  const awaitingTexture = new Map();
  const load = t.mock.method(THREE.TextureLoader.prototype, 'loadAsync', path =>
    new Promise(resolve => awaitingTexture.set(path.includes('-finish.png') ? finish : color, resolve)));
  t.mock.method(THREE.TextureLoader.prototype, 'load', () => gray);
  const geometry = new THREE.BoxGeometry();
  geometry.setAttribute('uv1', geometry.getAttribute('uv').clone());
  geometry.setAttribute('uv2', geometry.getAttribute('uv').clone());
  geometry.setAttribute('_venom_color', new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count * 3), 3));
  const hull = new THREE.MeshStandardMaterial({ color: 0x929da7, roughnessMap: brushed, metalnessMap: brushed });
  hull.name = 'AC_LIVERY_BASE';
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x101820, roughness: 0.19, clearcoat: 0.85, clearcoatRoughness: 0.12 });
  glass.name = 'AC_GLASS';
  const mechanical = new THREE.MeshStandardMaterial({ color: 0x626b74, roughness: 0.35, metalness: 0.62 });
  mechanical.name = 'AC_METAL';
  const make = () => new THREE.Group().add(...[hull, glass, mechanical].map(material => new THREE.Mesh(geometry, material)));
  const paint = (plane, id) => applyAircraftCosmetics(plane, 'fighter', { 'livery:fighter': id });
  const preview = make(), remote = make(), switched = make();
  paint(preview, 'firehawk-stealth-gray');
  for (const plane of [preview, remote, switched]) paint(plane, firehawkCrimsonRoyaleId);
  assert.equal(load.mock.callCount(), 2);
  assert.equal(preview.children[0].material.color.getHex(), 0x800d2d);
  assert.equal(preview.children[1].material.color.getHex(), 0x101e38);
  assert.equal(preview.children[2].material.color.getHex(), 0x626b74);
  assert.equal(preview.children[2].material.metalness, 0.62);

  paint(switched, 'firehawk-inferno');
  for (const [texture, resolve] of awaitingTexture) resolve(texture);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(color.channel, 2);
  assert.equal(finish.channel, 2);
  assert.equal(color.colorSpace, THREE.SRGBColorSpace);
  assert.equal(finish.colorSpace, THREE.NoColorSpace);
  assert.equal(switched.children[0].material.map, null, 'a deferred texture cannot repaint a previous selection');
  assert.equal(switched.children[0].material.roughnessMap, brushed);

  const visualState = plane => plane.children.map(({ material: m }) => [
    m.color.getHex(), m.map, m.roughnessMap, m.metalnessMap, m.roughness, m.metalness,
    m.envMap, m.envMapIntensity, m.vertexColors, m.clearcoatRoughness,
  ]);
  for (const id of ['firehawk-inferno', 'firehawk-stealth-gray', 'firehawk-midnight-black', 'firehawk-neon-venom']) {
    paint(preview, firehawkCrimsonRoyaleId);
    assert.equal(preview.children[0].material.map, color);
    assert.equal(preview.children[0].material.roughnessMap, finish);
    assert.equal(preview.children[0].material.metalnessMap, finish);
    assert.equal(preview.children[0].material.vertexColors, false);
    paint(preview, id);
    const control = make();
    paint(control, id);
    assert.deepEqual(visualState(preview), visualState(control), `switching must fully restore ${id}`);
    assert.equal(remote.children[0].material.map, color);
  }
  assert.equal(hull.map, null);
  assert.equal(hull.roughnessMap, brushed);
  assert.equal(glass.color.getHex(), 0x101820);
});

test('Crimson Royale maps both compact textures onto the existing shared Firehawk primitives', () => {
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
  const diffuse = asset('firehawk-crimson-royale.png'), finish = asset('firehawk-crimson-royale-finish.png');
  assert.equal(diffuse.subarray(1, 4).toString(), 'PNG');
  assert.ok(diffuse.subarray(16, 24).equals(finish.subarray(16, 24)));
  assert.ok(bytes.length + diffuse.length + finish.length < 1_500_000);
});
