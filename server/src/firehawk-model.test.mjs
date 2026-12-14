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

function readVectors(accessor) {
  const view = model.bufferViews[accessor.bufferView];
  const start = 28 + binary.readUInt32LE(12) + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  return Array.from({ length: accessor.count }, (_, i) =>
    [0, 1, 2].map(axis => binary.readFloatLE(start + i * (view.byteStride ?? 12) + axis * 4)));
}

test('Firehawk wings sweep back to a straight trailing edge with separate rear stabilizers', () => {
  const shell = primitives.find(part => model.materials[part.material].name === 'AC_LIVERY_BASE');
  const positions = readVectors(model.accessors[shell.attributes.POSITION]);
  for (const side of [-1, 1]) {
    // Check the actual skin on both sides, independent of the hanging details.
    for (const [span, front, rear] of [[1.07, -.38, 1.86], [3.0537, 1.138, 1.84], [1.51, 3.44, 3.82]]) {
      const section = positions.filter(([x]) => Math.abs(x - side * span) < .0001).map(([, , z]) => z);
      assert.ok(Math.abs(Math.min(...section) - front) < .001, `leading edge at ${side * span}`);
      assert.ok(Math.abs(Math.max(...section) - rear) < .001, `trailing edge at ${side * span}`);
    }
  }
});

test('Firehawk has a lower tapered fin and retains its original chase framing', () => {
  assert.deepEqual(authoredCenter, [0, .34, -.425]);
  assert.deepEqual(model.scenes[model.scene ?? 0].extras.aircraftChaseTop, [0, 1.90, 4.12]);
  assert.ok(Math.abs(bounds.max[1] - 1.665) < .0001, 'tip cap and markings align with the shortened fin');
  const fin = primitives.filter(primitive => model.materials[primitive.material].name === 'AC_FIREHAWK_FIN')
    .map(primitive => model.accessors[primitive.attributes.POSITION]);
  const min = [0, 1, 2].map(axis => Math.min(...fin.map(accessor => accessor.min[axis])));
  const max = [0, 1, 2].map(axis => Math.max(...fin.map(accessor => accessor.max[axis])));
  for (const [actual, expected] of [[min[0], -.115], [max[0], .115],
    [min[1], .24], [max[1], 1.62625], [min[2], 1.03], [max[2], 4.07]]) {
    assert.ok(Math.abs(actual - expected) < .0001, `fin bound ${actual} should be ${expected}`);
  }
  const skin = fin.flatMap(readVectors);
  const widthAt = y => Math.max(...skin.filter(p => Math.abs(p[1] - y) < .0001).map(p => Math.abs(p[0])));
  assert.ok(widthAt(.62) > widthAt(1.62625));
});

test('Firehawk keeps a compact chin inlet tucked under the fuselage with a recessed backing', () => {
  const inlet = primitives.find(primitive => model.materials[primitive.material].name === 'AC_INLET_VOID');
  const { min, max } = model.accessors[inlet.attributes.POSITION];
  const width = max[0] - min[0], height = max[1] - min[1];
  assert.ok(min[2] > -1.8 && min[2] < -1.6);
  assert.ok(max[2] - min[2] > 0.35);
  assert.ok(width > 0.55 && width < 0.60);
  assert.ok(height > 0.15 && height < 0.18);
  assert.ok(min[1] > -0.60 && max[1] < -0.40);
});

test('Firehawk bubble canopy sits ahead of the swept wings', () => {
  const canopy = primitives.find(primitive => model.materials[primitive.material].name === 'AC_GLASS');
  const { min, max } = model.accessors[canopy.attributes.POSITION];
  assert.ok(min[2] > -3.22 && min[2] < -3.15);
  assert.ok(max[2] > -1.12 && max[2] < -1.06);
  assert.ok(max[1] > .80 && max[1] < .82);
  assert.ok(max[0] - min[0] > .50 && max[0] - min[0] < .53);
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

test('Firehawk keeps shared paint UVs without carrying alternate vertex colors', () => {
  for (const { attributes } of primitives) {
    assert.ok(Object.keys(attributes).every(name => !name.includes('COLOR')));
    if (attributes.TEXCOORD_1 !== undefined) {
      assert.equal(model.accessors[attributes.TEXCOORD_2].count, model.accessors[attributes.POSITION].count);
    }
  }
});

test('Stealth Gray adds one small texture and uses the secondary coordinates on the same aircraft', () => {
  const surface = readFileSync(new URL('../../client/public/assets/models/aircraft/firehawk-stealth-surface.png', import.meta.url));
  assert.equal(surface.subarray(1, 4).toString(), 'PNG');
  assert.equal(surface.readUInt32BE(16), 512);
  assert.equal(surface.readUInt32BE(20), 512);
  assert.ok(surface.length < 40_000);
  for (const slot of ['AC_LIVERY_BASE', 'AC_LIVERY_PRIMARY', 'AC_LIVERY_ACCENT', 'AC_FIREHAWK_MARK']) {
    const { attributes } = primitives.find(part => model.materials[part.material].name === slot);
    assert.equal(model.accessors[attributes.TEXCOORD_1].count, model.accessors[attributes.POSITION].count);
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
