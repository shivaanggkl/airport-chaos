import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Raycaster, SRGBColorSpace, Texture, TextureLoader, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { applyAircraftCosmetics } from '../../client/src/aircraft-cosmetics.js';
import { cloneAircraftWithRig, cloneNeutralAircraft } from '../../client/src/aircraft-control-surfaces.js';
import { aircraftDefinitions } from '../../client/src/aircraft.js';
import { firehawkPaintReflection } from '../../client/src/firehawk-paint-lighting.js';
import { nightowlChampagneLuxuryId } from '../../shared/cosmetics.mjs';
import { aircraftMuzzleSockets } from '../../shared/aircraft-muzzles.mjs';
import { aircraftVisualConfig } from '../../shared/aircraft-visual-rules.mjs';
import { aircraftHitRadii } from '../../shared/remote-aircraft-visual-rules.mjs';
import { aircraftPresentationScale } from '../../shared/aircraft-presentation-scale.mjs';

const nightowlPath = '../../client/public/assets/models/aircraft/private-jet.glb';
const exhaustSockets = ['ExhaustSocket_Left', 'ExhaustSocket_Right', 'ExhaustSocket_Left_Outer', 'ExhaustSocket_Right_Outer'];

function readGlb(path) {
  const binary = readFileSync(new URL(path, import.meta.url));
  const jsonLength = binary.readUInt32LE(12);
  const model = JSON.parse(binary.subarray(20, 20 + jsonLength).toString('utf8'));
  return { binary, model };
}

function renderedDimensions(type, path) {
  const { model } = readGlb(path);
  const positions = model.meshes.flatMap(mesh => mesh.primitives.map(primitive => model.accessors[primitive.attributes.POSITION]));
  const min = [0, 1, 2].map(axis => Math.min(...positions.map(accessor => accessor.min[axis])));
  const max = [0, 1, 2].map(axis => Math.max(...positions.map(accessor => accessor.max[axis])));
  const source = max.map((value, axis) => value - min[axis]);
  const definition = aircraftDefinitions[type];
  const scale = Math.min(definition.wingSpan / source[0], (definition.bodyLength + definition.noseLength) / source[2]);
  // Anchors use local units. Compare the aircraft in their displayed world scale.
  const [span, height, length] = source.map(value => value * scale * aircraftPresentationScale[type]);
  return { model, min, max, scale, span, height, length };
}

test('active Nightowl is the compact airliner with authored flight anchors', () => {
  const { binary, model } = readGlb(nightowlPath);
  const primitives = model.meshes.flatMap(mesh => mesh.primitives);
  const triangles = primitives.reduce((sum, primitive) => sum +
    model.accessors[primitive.indices].count / 3, 0);
  const bounds = primitives.reduce((result, primitive) => {
    const position = model.accessors[primitive.attributes.POSITION];
    for (let axis = 0; axis < 3; axis += 1) {
      result.min[axis] = Math.min(result.min[axis], position.min[axis]);
      result.max[axis] = Math.max(result.max[axis], position.max[axis]);
    }
    return result;
  }, { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] });
  const span = bounds.max[0] - bounds.min[0];
  const length = bounds.max[2] - bounds.min[2];

  assert.ok(binary.length < 1_000_000);
  assert.ok(triangles >= 15_000 && triangles <= 30_000);
  assert.ok(primitives.length <= 14);
  assert.ok(length / span > 0.98 && length / span < 1.13);
  assert.equal(model.images?.length ?? 0, 0);
  for (const name of [
    ...exhaustSockets,
    'GroundContact_Main_Left', 'GroundContact_Main_Right',
    'GroundContact_Nose_Left', 'GroundContact_Nose_Right',
    'NoseReference', 'CameraFrameCenter',
  ]) {
    assert.equal(model.nodes.filter(node => node.name === name).length, 1, `missing ${name}`);
  }
});

test('all four Nightowl engines have separate intake lips and recessed hubs', async () => {
  const { binary } = readGlb(nightowlPath);
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(binary).buffer, '');
  scene.updateMatrixWorld(true);
  const forward = new Vector3(0, 0, 1);
  for (const name of exhaustSockets) {
    const { x, y, z } = scene.getObjectByName(name).position;
    const trace = offset => new Raycaster(new Vector3(x + offset, y, z - 6), forward).intersectObject(scene)[0];
    const lip = trace(0.84);
    const hub = trace(0);
    assert.equal(lip?.object.material.name, 'N2_BRUSHED_METAL', name);
    assert.equal(hub?.object.material.name, 'N2_DARK_METAL', name);
    assert.ok(hub.distance - lip.distance > 0.75, `${name} must have a recessed intake`);
    assert.equal(trace(Math.sign(x) * 1.3), undefined, `${name} must have clearance to the next engine or wingtip`);
  }
});

test('Nightowl preview and rigged aircraft switch between Sunset Red and neutral independently', async () => {
  const { binary } = readGlb(nightowlPath);
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(binary).buffer, '');
  const preview = cloneNeutralAircraft(scene);
  const aircraft = cloneAircraftWithRig(scene);
  const equipped = { 'livery:privateJet': 'nightowl-sunset-red' };
  applyAircraftCosmetics(preview, 'privateJet', equipped);
  applyAircraftCosmetics(aircraft, 'privateJet', equipped);
  const finishes = {
    N2_PEARL_WHITE: [0xe8f2fa, .30, .18],
    N2_PAINT_PRIMARY: [0xb92832, .62, .15],
    N2_PAINT_ACCENT: [0x5c2027, .62, .15],
  };
  for (const plane of [preview, aircraft]) {
    plane.traverse(mesh => {
      if (!mesh.isMesh) return;
      const original = scene.getObjectByName(mesh.name);
      assert.equal(mesh.geometry, original.geometry);
      const material = mesh.material;
      const finish = finishes[original.material.name];
      if (!finish) return assert.equal(material, original.material);
      assert.deepEqual([material.color.getHex(), material.metalness, material.roughness], finish);
      assert.deepEqual([material.clearcoat, material.clearcoatRoughness, material.envMapIntensity], [1, .1, 1.5]);
      assert.equal(material.envMap, firehawkPaintReflection());
      assert.equal(material.map, null);
    });
  }
  const stripe = plane => plane.getObjectByName('NIGHTOWL2_N2_PAINT_PRIMARY');
  assert.equal(stripe(preview).geometry, stripe(aircraft).geometry);
  assert.equal(stripe(preview).material.color.getHex(), 0xb92832);
  applyAircraftCosmetics(preview, 'privateJet', {});
  assert.equal(stripe(preview).material.color.getHex(), 0xe0e8ed);
  assert.equal(stripe(preview).material.envMap, null);
  assert.equal(stripe(aircraft).material.color.getHex(), 0xb92832);
  assert.equal(stripe(aircraft).material.map, null);
  assert.equal(stripe(aircraft).geometry.hasAttribute('uv3'), false);
});

test('Champagne Luxury shares maps across Nightowls and restores Sunset Red even during loading', async t => {
  const { binary } = readGlb(nightowlPath);
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(binary).buffer, '');
  scene.traverse(node => { if (node.isMesh) node.userData.sharedAsset = true; });
  const preview = cloneNeutralAircraft(scene);
  const aircraft = cloneAircraftWithRig(scene);
  const champagne = { 'livery:privateJet': nightowlChampagneLuxuryId };
  const sunset = { 'livery:privateJet': 'nightowl-sunset-red' };
  const color = new Texture(), finish = new Texture();
  const maps = new Map([
    ['/assets/models/aircraft/nightowl-champagne-luxury.png', color],
    ['/assets/models/aircraft/nightowl-champagne-luxury-finish.png', finish],
  ]);
  const load = t.mock.method(TextureLoader.prototype, 'loadAsync', async path => maps.get(path.split('?')[0]));
  applyAircraftCosmetics(preview, 'privateJet', sunset);
  applyAircraftCosmetics(preview, 'privateJet', champagne);
  applyAircraftCosmetics(aircraft, 'privateJet', champagne);
  applyAircraftCosmetics(preview, 'privateJet', sunset);
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(color.colorSpace, SRGBColorSpace);
  assert.notEqual(finish.colorSpace, SRGBColorSpace);
  const primary = 'NIGHTOWL2_N2_PAINT_PRIMARY';
  aircraft.traverse(mesh => {
    if (!mesh.isMesh) return;
    const { material, geometry, name } = mesh;
    const original = scene.getObjectByName(name);
    if (name === primary) {
      // Only the raised legacy decals are skipped. The rig and buffers stay shared.
      const { index, attributes, userData } = original.geometry;
      assert.equal(geometry.index, index);
      for (const [key, value] of Object.entries(attributes)) assert.equal(geometry.attributes[key], value);
      assert.equal(geometry.drawRange.count, userData.paintIndexCount);
      assert.ok(geometry.drawRange.count > 0 && geometry.drawRange.count < index.count);
      for (let i = 0; i < index.count; i++) {
        assert.equal(attributes.uv.getX(index.getX(i)) === 0, i >= geometry.drawRange.count);
      }
      assert.equal(preview.getObjectByName(name).geometry, original.geometry);
      assert.equal(original.geometry.drawRange.count, Infinity);
    } else assert.equal(geometry, original.geometry);
    if (!['N2_PEARL_WHITE', 'N2_PAINT_PRIMARY', 'N2_PAINT_ACCENT'].includes(original.material.name)) {
      assert.equal(material, original.material, name);
      return;
    }
    assert.equal(material.envMap, firehawkPaintReflection());
    assert.deepEqual([material.clearcoat, material.clearcoatRoughness, material.envMapIntensity], [1, .1, 1.5]);
    if (original.material.name === 'N2_PAINT_ACCENT') {
      assert.equal(material.color.getHex(), 0xc6a477);
    } else {
      assert.ok(geometry.hasAttribute('uv'), name);
      assert.equal(material.map, color);
      assert.equal(material.roughnessMap, finish);
      assert.equal(material.metalnessMap, finish);
    }
    const restored = preview.getObjectByName(name).material;
    assert.equal(restored.map, null);
    assert.equal(restored.envMap, firehawkPaintReflection());
    if (original.material.name === 'N2_PAINT_PRIMARY') assert.equal(restored.color.getHex(), 0xb92832);
  });
  applyAircraftCosmetics(preview, 'privateJet', champagne);
  assert.equal(preview.getObjectByName(primary).geometry, aircraft.getObjectByName(primary).geometry);
  applyAircraftCosmetics(aircraft, 'privateJet', sunset);
  assert.equal(aircraft.getObjectByName(primary).geometry, scene.getObjectByName(primary).geometry);
  assert.equal(load.mock.callCount(), 2);
  assert.equal(preview.getObjectByName('NIGHTOWL2_N2_PEARL_WHITE').material.map, color);
  assert.equal(aircraft.getObjectByName('NIGHTOWL2_N2_PEARL_WHITE').material.map, null);
});

test('original aircraft models remain outside the game asset path for future reuse', () => {
  for (const [name, hash] of [
    ['bluejay', 'ea25e35766cef0b974150abc2cace621ad78de7b71cbe538827a720ea8b75bcc'],
    ['nightowl', 'bc625cb08ea963d75050172079e9d809cf228b76593916ac94d6d77463161056'],
    ['firehawk', '18945753bbc8a5b3fe65bdb71a5b6a4497f6eb2da537c4bba995078c1e56cc8b'],
  ]) {
    const { binary } = readGlb(`../../client/qa-assets/${name}-backup1.glb`);
    assert.equal(createHash('sha256').update(binary).digest('hex'), hash, `${name} backup changed`);
  }
});

test('Bluejay, Nightowl and Firehawk keep distinct, consistent game-scale proportions', () => {
  const bluejay = renderedDimensions('trainer', '../../client/public/assets/models/aircraft/trainer.glb');
  const nightowl = renderedDimensions('privateJet', nightowlPath);
  const firehawk = renderedDimensions('fighter', '../../client/public/assets/models/aircraft/fighter.glb');
  const mammoth = renderedDimensions('cargo', '../../client/public/assets/models/aircraft/cargo.glb');
  assert.ok(bluejay.length < firehawk.length && firehawk.length < nightowl.length);
  assert.ok(firehawk.span < bluejay.span && bluejay.span < nightowl.span);
  assert.ok(firehawk.height < nightowl.height);
  assert.ok(nightowl.span < mammoth.span, 'cargo remains the widest aircraft');
  assert.ok(nightowl.length > firehawk.length * 1.3, 'airliner must look clearly larger than fighter');
  assert.equal(aircraftHitRadii.privateJet, 3.4 * aircraftPresentationScale.privateJet);
});

test('resized Nightowl wheels, exhausts and muzzle match authored model anchors', () => {
  const { model, scale } = renderedDimensions('privateJet', nightowlPath);
  const center = model.scenes[model.scene ?? 0].extras.aircraftNormalizationCenter;
  const at = name => model.nodes.find(node => node.name === name).translation.map((value, axis) => (value - center[axis]) * scale);
  const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.02, `${actual} misses ${expected}`);
  const effects = aircraftVisualConfig.privateJet.effectAnchors;
  assert.equal(effects.length, exhaustSockets.length);
  for (const [index, name] of exhaustSockets.entries()) {
    const [x, y, z] = at(name);
    close(effects[index].x, x);
    close(effects[index].y, y);
    close(effects[index].z, z);
  }
  const main = at('GroundContact_Main_Left');
  const noseWheel = at('GroundContact_Nose_Left');
  const contacts = aircraftVisualConfig.privateJet.groundContacts;
  close(contacts[0].x, main[0]); close(contacts[0].y, main[1]); close(contacts[0].z, main[2]);
  close(contacts[2].y, noseWheel[1]); close(contacts[2].z, noseWheel[2]);
  const nose = at('NoseReference');
  close(aircraftMuzzleSockets.privateJet.position.y, nose[1]);
  close(aircraftMuzzleSockets.privateJet.position.z, nose[2] - 0.12);
});

test('Nightowl vertical stabilizer is half size without shifting its authored origin', () => {
  const { model, max } = renderedDimensions('privateJet', nightowlPath);
  assert.deepEqual(model.scenes[model.scene ?? 0].extras.aircraftNormalizationCenter, [0, 2.325, 0]);
  assert.ok(Math.abs(max[1] - (.9 + (8.6 - .9) / 2)) < .0001);
  const tail = model.nodes.find(node => node.name === 'TailReference').translation;
  assert.ok(Math.abs(tail[1] - 4.75) < .0001);
  assert.ok(Math.abs(tail[2] - 16.2125) < .0001);
});
