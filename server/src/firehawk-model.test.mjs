import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { aircraftMuzzleSockets } from '../../shared/aircraft-muzzles.mjs';
import { aircraftVisualConfig } from '../../shared/aircraft-visual-rules.mjs';
import { cosmeticCatalog } from '../../shared/cosmetics.mjs';

const binary = readFileSync(new URL('../../client/public/assets/models/aircraft/fighter.glb', import.meta.url));
const model = JSON.parse(binary.subarray(20, 20 + binary.readUInt32LE(12)).toString('utf8'));
const primitives = model.meshes.flatMap(mesh => mesh.primitives);
const bounds = primitives.map(primitive => model.accessors[primitive.attributes.POSITION]).reduce((result, accessor) => {
  for (let axis = 0; axis < 3; axis += 1) {
    result.min[axis] = Math.min(result.min[axis], accessor.min[axis]);
    result.max[axis] = Math.max(result.max[axis], accessor.max[axis]);
  }
  return result;
}, { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] });
const span = bounds.max[0] - bounds.min[0];
const length = bounds.max[2] - bounds.min[2];
const scale = Math.min(6.8 / span, 8.5 / length);
const authoredCenter = model.scenes[model.scene ?? 0].extras.aircraftNormalizationCenter;
const centerY = authoredCenter[1];
const centerZ = authoredCenter[2];

test('Firehawk stabilizer is half size with its original airframe alignment', () => {
  assert.deepEqual(authoredCenter, [0, .34, -.425]);
  const fin = primitives.filter(primitive => model.materials[primitive.material].name === 'AC_FIREHAWK_FIN')
    .map(primitive => model.accessors[primitive.attributes.POSITION]);
  const min = [0, 1, 2].map(axis => Math.min(...fin.map(accessor => accessor.min[axis])));
  const max = [0, 1, 2].map(axis => Math.max(...fin.map(accessor => accessor.max[axis])));
  for (const [actual, expected] of [[min[0], -.065], [max[0], .065],
    [min[1], .24], [max[1], .995], [min[2], 1.97], [max[2], 3.05]]) {
    assert.ok(Math.abs(actual - expected) < .0001, `fin bound ${actual} should be ${expected}`);
  }
});

test('Firehawk has a compact single-engine model and unchanged purchase identity', () => {
  const triangles = primitives.reduce((total, primitive) => total +
    (primitive.indices === undefined ? model.accessors[primitive.attributes.POSITION].count : model.accessors[primitive.indices].count) / 3, 0);
  assert.ok(binary.length < 1_500_000);
  assert.ok(triangles < 12_000);
  assert.ok(primitives.length <= 14);
  assert.ok(length / span > 1.45 && length / span < 1.52);
  for (const slot of ['AC_LIVERY_BASE', 'AC_LIVERY_PRIMARY', 'AC_LIVERY_ACCENT', 'AC_FIREHAWK_FIN', 'AC_FIREHAWK_MARK', 'AC_PANEL_LINES', 'AC_INLET_VOID', 'AC_GLASS', 'AC_DARK', 'AC_METAL', 'AC_TIRE']) {
    assert.ok(model.materials.some(material => material.name === slot), `missing ${slot}`);
  }
  const sockets = model.nodes.filter(node => node.name === 'ExhaustSocket_Main');
  assert.equal(sockets.length, 1);
  assert.ok(Math.abs(sockets[0].translation[1] - -0.02) < 0.001);
  assert.ok(Math.abs(sockets[0].translation[2] - 4.18) < 0.001);
  const gear = model.nodes.find(node => node.name === 'FighterLandingGear');
  assert.ok(gear, 'visual landing gear must be grouped for airborne stowage');
  assert.ok(gear.children?.length > 0);
  assert.ok(gear.children.every(index => model.nodes[index].mesh !== undefined));
  const inferno = cosmeticCatalog.find(item => item.id === 'firehawk-inferno');
  assert.equal(inferno.aircraftRestriction, 'fighter');
  assert.equal(inferno.skyTokenPrice, 2_400);
  assert.deepEqual(inferno.visualConfig, { base: 0x929da7, primary: 0xd52030, accent: 0x84919d });
});

test('Firehawk embeds one shared brushed finish and opaque clear-coated canopy glass', () => {
  const material = name => model.materials.find(entry => entry.name === name);
  const airframe = material('AC_LIVERY_BASE').pbrMetallicRoughness;
  const equipment = material('AC_LIVERY_ACCENT').pbrMetallicRoughness;
  assert.equal(model.textures[airframe.metallicRoughnessTexture.index].source,
    model.textures[equipment.metallicRoughnessTexture.index].source);
  assert.equal(model.images.length, 1);
  assert.ok(model.images[0].bufferView !== undefined);
  assert.ok(airframe.metallicFactor >= 0.4 && airframe.roughnessFactor >= 0.35);
  const canopy = material('AC_GLASS');
  assert.equal(canopy.alphaMode ?? 'OPAQUE', 'OPAQUE');
  assert.ok(canopy.extensions.KHR_materials_clearcoat.clearcoatFactor > 0.8);
  assert.ok(canopy.extensions.KHR_materials_clearcoat.clearcoatRoughnessFactor < 0.15);
});

test('Neon Venom uses an alternate color stream on the original Firehawk primitives', () => {
  const dataStart = 28 + binary.readUInt32LE(12);
  const linear = value => {
    const channel = value / 255;
    return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
  };
  for (const [slot, swatches] of [
    ['AC_LIVERY_PRIMARY', [0xb9f12e, 0x261a53]], ['AC_FIREHAWK_MARK', [0xb9f12e, 0x7139d5]],
    ['AC_LIVERY_ACCENT', [0x7139d5]], ['AC_DARK', [0x261a53]],
  ]) {
    const primitive = primitives.find(part => model.materials[part.material].name === slot);
    const accessor = model.accessors[primitive.attributes._VENOM_COLOR];
    assert.equal(accessor.count, model.accessors[primitive.attributes.POSITION].count);
    const view = model.bufferViews[accessor.bufferView];
    const start = dataStart + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    const colors = Array.from({ length: accessor.count }, (_, i) =>
      [0, 1, 2].map(axis => binary.readFloatLE(start + i * (view.byteStride ?? 12) + axis * 4)));
    for (const swatch of swatches) {
      const expected = [16, 8, 0].map(shift => linear((swatch >> shift) & 255));
      assert.ok(colors.some(rgb => rgb.every((value, axis) => Math.abs(value - expected[axis]) < .0001)), slot);
    }
    assert.equal(primitive.attributes.COLOR_0, undefined, 'legacy paints must not opt into the alternate stream');
  }
});

test('Firehawk muzzle, wheel contacts, and exhaust align with the normalized model', () => {
  const normalizedNoseZ = (bounds.min[2] - centerZ) * scale;
  assert.ok(Math.abs(aircraftMuzzleSockets.fighter.position.z - (normalizedNoseZ - 0.12)) < 0.025);
  assert.ok(Math.abs(aircraftMuzzleSockets.fighter.position.y - (-0.12 - centerY) * scale) < 0.025);
  const contacts = aircraftVisualConfig.fighter.groundContacts;
  for (const contact of contacts) {
    assert.ok(Math.abs(contact.y - (bounds.min[1] - centerY) * scale) < 0.025);
  }
  assert.deepEqual(contacts.map(contact => contact.x), [-0.795, 0.795, 0]);
  assert.ok(Math.abs(contacts[0].z - (0.81 - centerZ) * scale) < 0.025);
  assert.ok(Math.abs(contacts[2].z - (-2.68 - centerZ) * scale) < 0.025);
  const exhaust = aircraftVisualConfig.fighter.effectAnchors[0];
  assert.ok(Math.abs(exhaust.y - (-0.02 - centerY) * scale) < 0.025);
  assert.ok(Math.abs(exhaust.z - (4.18 - centerZ) * scale) < 0.025);
});
