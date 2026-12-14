import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Raycaster, Triangle, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { applyAircraftCosmetics } from '../../client/src/aircraft-cosmetics.js';
import { cloneAircraftWithRig, cloneNeutralAircraft } from '../../client/src/aircraft-control-surfaces.js';
import { aircraftDefinitions } from '../../client/src/aircraft.js';
import { nightowlSapphireGoldId } from '../../shared/cosmetics.mjs';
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
  return { model, min, max, scale, span: source[0] * scale, height: source[1] * scale, length: source[2] * scale };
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

test('Sapphire Gold reuses the rig and applies the three-color split on the actual Nightowl skin', async () => {
  const { binary } = readGlb(nightowlPath);
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(binary).buffer, '');
  const preview = cloneNeutralAircraft(scene);
  const aircraft = cloneAircraftWithRig(scene);
  const equipped = { 'livery:privateJet': nightowlSapphireGoldId };
  applyAircraftCosmetics(preview, 'privateJet', equipped);
  applyAircraftCosmetics(aircraft, 'privateJet', equipped);

  const paintAreas = new Map([[0x2458c6, 0], [0xe8c36a, 0], [0x173580, 0]]);
  const triangle = new Triangle();
  const samples = 12;
  const atlases = new Set();
  aircraft.traverse(mesh => {
    if (!mesh.isMesh || !['N2_PEARL_WHITE', 'N2_PAINT_PRIMARY', 'N2_PAINT_ACCENT'].includes(mesh.material.name)) return;
    assert.equal(mesh.material.roughness, .21);
    assert.equal(mesh.material.metalness, .47);
    const { index, attributes } = mesh.geometry;
    const map = mesh.material.map;
    if (map) atlases.add(map);
    for (let offset = 0; offset < index.count; offset += 3) {
      const a = index.getX(offset), b = index.getX(offset + 1), c = index.getX(offset + 2);
      triangle.a.fromBufferAttribute(attributes.position, a);
      triangle.b.fromBufferAttribute(attributes.position, b);
      triangle.c.fromBufferAttribute(attributes.position, c);
      const area = triangle.getArea();
      if (!map) {
        const color = mesh.material.color.getHex();
        paintAreas.set(color, paintAreas.get(color) + area);
        continue;
      }
      const uv = attributes.uv3;
      const row = uv.getY(a) < .5 ? 0 : 1;
      const start = uv.getX(a), du = uv.getX(b) - start, dv = uv.getX(c) - start;
      let right = 0;
      for (let i = 0; i < samples; i++) for (let j = 0; j < samples - i; j++) {
        if (start + ((i + 1/3) * du + (j + 1/3) * dv) / samples >= .5) right++;
        if (i + j < samples - 1 && start + ((i + 2/3) * du + (j + 2/3) * dv) / samples >= .5) right++;
      }
      for (const [column, share] of [[0, 1 - right / samples**2], [1, right / samples**2]]) {
        const [red, green, blue] = map.image.data.subarray(4 * (row * 2 + column));
        const color = red * 65_536 + green * 256 + blue;
        paintAreas.set(color, paintAreas.get(color) + area * share);
      }
    }
  });
  const total = [...paintAreas.values()].reduce((sum, area) => sum + area, 0);
  assert.deepEqual([...paintAreas.values()].map(area => Math.round(100 * area / total)), [75, 15, 10]);
  assert.equal(atlases.size, 1);

  const skinName = 'NIGHTOWL2_N2_PEARL_WHITE';
  const sharedAtlas = aircraft.getObjectByName(skinName).material.map;
  assert.equal(preview.getObjectByName(skinName).material.map, sharedAtlas);
  assert.equal(aircraft.getObjectByName(skinName).geometry, preview.getObjectByName(skinName).geometry);
  applyAircraftCosmetics(preview, 'privateJet', { 'livery:privateJet': 'nightowl-sunset-red' });
  assert.equal(preview.getObjectByName(skinName).material.map, null);
  assert.equal(preview.getObjectByName(skinName).material.color.getHex(), scene.getObjectByName(skinName).material.color.getHex());
  assert.equal(aircraft.getObjectByName(skinName).material.map, sharedAtlas);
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
