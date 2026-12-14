import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { applyAircraftCosmetics, applyReinforcementEscortPaint } from '../../client/src/aircraft-cosmetics.js';
import { bluejayEmeraldStormId, bluejayRoyalSkyId, cosmeticCatalog, defaultCosmeticIds, fallbackLiveryIds } from '../../shared/cosmetics.mjs';
import { journeyDallas08, journeyDallas09 } from '../../shared/journey-mission.mjs';

const expected = [
  ['bluejay-classic', 'LEGACY WHITE', 'trainer', 'credits', 750, 75, 0xf4f7fb, 0x3d7be0, 0x7fd8f6],
  ['bluejay-skybolt', 'SKYWAVE BLUE', 'trainer', 'included', 0, 0, 0x5aa9f4, 0x77d8f2, 0xc8d2dc],
  ['bluejay-aurora', 'AURORA ROSE', 'trainer', 'credits', 1_500, 125, 0x9b7bea, 0xf07cb4, 0x67d6c7],
  ['bluejay-royal-sky', 'ROYAL SKY', 'trainer', 'credits', 1_500, 125, 0xf1f3f5, 0x112d58, 0xffd028],
  [bluejayEmeraldStormId, 'EMERALD STORM', 'trainer', 'credits', 1_500, 125, 0x009b77, 0xe8c77b, 0x005b52],
  ['mammoth-sand', 'LEGACY GOLD', 'cargo', 'credits', 15_000, 600, 0xd8b76a, 0xc7ccd2, 0xa9783e],
  ['mammoth-arctic-rescue', 'ARCTIC RESCUE', 'cargo', 'credits', 15_000, 600, 0xd9e1e8, 0xf39a5a, 0x5b7fa3],
  ['mammoth-desert-sand', 'FOREST TITAN', 'cargo', 'credits', 15_000, 600, 0x8fae73, 0xc7b88c, 0x626b73],
  ['nightowl-sky-blue', 'SKY BLUE', 'privateJet', 'credits', 15_000, 600, 0xe8f2fa, 0x215eac, 0x14365d],
  ['nightowl-sunset-red', 'SUNSET RED', 'privateJet', 'credits', 15_000, 600, 0xe8f2fa, 0xb92832, 0x5c2027],
  ['nightowl-forest-green', 'FOREST GREEN', 'privateJet', 'credits', 15_000, 600, 0xe8f2fa, 0x24805c, 0x153e35],
  ['nightowl-premium-gold', 'PREMIUM GOLD', 'privateJet', 'credits', 15_000, 600, 0xe8f2fa, 0xb5892f, 0x493a1a],
  ['nightowl-forest', 'LEGACY GREEN', 'privateJet', 'credits', 31_000, 1_300, 0x4f9b71, 0x8fd8b5, 0xc6cfd5],
  ['nightowl-midnight-executive', 'AZURE EXECUTIVE', 'privateJet', 'credits', 32_000, 1_350, 0x5b9fe3, 0x9edcf6, 0xc5cdd6],
  ['nightowl-royal-violet', 'ROYAL VIOLET', 'privateJet', 'credits', 33_000, 1_450, 0x8f73d9, 0xa8b0ba, 0xd6b86a],
  ['firehawk-inferno', 'FIREHAWK INFERNO', 'fighter', 'tokens', 0, 2_400, 0x929da7, 0xd52030, 0x84919d],
  ['firehawk-midnight-black', 'MIDNIGHT BLACK', 'fighter', 'tokens', 0, 2_400, 0x35404c, 0xf0c764, 0x87929c],
  ['firehawk-stealth-gray', 'STEALTH GRAY', 'fighter', 'tokens', 0, 2_400, 0x81878a, 0x7d8386, 0x969a99],
  ['firehawk-neon-venom', 'FIREHAWK', 'fighter', 'tokens', 0, 2_400, 0x7139d5, 0xb9f12e, 0x261a53],
  ['firehawk-crimson-royale', 'FIREHAWK', 'fighter', 'tokens', 0, 2_400, 0x800d2d, 0xf5f0e6, 0xe9aa32],
];

test('catalog contains four purchasable Nightowl airliner paints and retained legacy entitlements', () => {
  assert.deepEqual(cosmeticCatalog.map(item => [
    item.id, item.displayName, item.aircraftRestriction, item.unlockType, item.creditPrice, item.skyTokenPrice,
    item.visualConfig.base, item.visualConfig.primary, item.visualConfig.accent,
  ]), expected);
  assert.deepEqual(Object.fromEntries(['trainer', 'cargo', 'privateJet', 'fighter'].map(type => [type, cosmeticCatalog.filter(item => item.aircraftRestriction === type && !item.retired).length])), { trainer: 4, cargo: 3, privateJet: 4, fighter: 3 });
  assert.deepEqual(cosmeticCatalog.filter(item => item.retired).map(item => item.id), ['bluejay-classic', 'nightowl-forest', 'nightowl-midnight-executive', 'nightowl-royal-violet', 'firehawk-inferno', 'firehawk-midnight-black']);
  assert.deepEqual(defaultCosmeticIds, ['bluejay-skybolt']);
  assert.deepEqual(fallbackLiveryIds, { trainer: 'bluejay-skybolt', cargo: undefined, privateJet: undefined, fighter: 'firehawk-stealth-gray' });
});

test('all palettes and premium finishes apply through the shared local, preview, and remote material path', () => {
  for (const [id, , aircraft, , , , base, primary, accent] of expected) {
    const root = new THREE.Group();
    const materialFor = (name) => { const material = new THREE.MeshStandardMaterial({ color: 0 }); material.name = name; return material; };
    const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(), materialFor('AC_LIVERY_BASE'));
    const primaryMesh = new THREE.Mesh(new THREE.BoxGeometry(), materialFor('AC_LIVERY_PRIMARY'));
    const accentMesh = new THREE.Mesh(new THREE.BoxGeometry(), materialFor('AC_LIVERY_ACCENT'));
    root.add(baseMesh, primaryMesh, accentMesh);
    applyAircraftCosmetics(root, aircraft, { [`livery:${aircraft}`]: id });
    assert.equal(baseMesh.material.color.getHex(), base);
    assert.equal(primaryMesh.material.color.getHex(), primary);
    assert.equal(accentMesh.material.color.getHex(), accent);
    const uniformFinish = id === 'firehawk-stealth-gray' ? [0.63, 0.16]
      : id === bluejayEmeraldStormId ? [0.23, 0.46] : undefined;
    assert.deepEqual([baseMesh.material.roughness, baseMesh.material.metalness],
      uniformFinish ?? (id === 'firehawk-neon-venom' ? [0.30, 0.68] : id === 'firehawk-midnight-black' ? [0.28, 0.18] : aircraft === 'fighter' ? [0.48, 0.44] : [0.24, 0.16]));
    assert.deepEqual([primaryMesh.material.roughness, primaryMesh.material.metalness],
      uniformFinish ?? (id === 'firehawk-neon-venom' ? [0.52, 0.10] : id === 'firehawk-midnight-black' ? [0.24, 0.22] : aircraft === 'fighter' ? [0.46, 0.14] : [0.20, 0.28]));
    assert.deepEqual([accentMesh.material.roughness, accentMesh.material.metalness],
      uniformFinish ?? (id === 'firehawk-neon-venom' ? [0.30, 0.68] : id === 'firehawk-midnight-black' ? [0.28, 0.28] : aircraft === 'fighter' ? [0.39, 0.48] : [0.18, 0.42]));
  }
});

test('Emerald Storm and Royal Sky keep independent shared maps when Bluejay changes paint', async t => {
  const requests = new Map();
  const load = t.mock.method(THREE.TextureLoader.prototype, 'loadAsync', path =>
    new Promise(resolve => { requests.set(path, resolve); }));
  const geometry = new THREE.BoxGeometry();
  const base = new THREE.MeshStandardMaterial({ color: 0x5aa9f4 });
  base.name = 'AC_LIVERY_BASE';
  const preview = new THREE.Mesh(geometry, base);
  const remote = new THREE.Mesh(geometry, base);
  preview.userData.sharedAsset = remote.userData.sharedAsset = true;
  const emerald = { 'livery:trainer': bluejayEmeraldStormId };
  const royal = { 'livery:trainer': bluejayRoyalSkyId };
  applyAircraftCosmetics(preview, 'trainer', emerald);
  applyAircraftCosmetics(remote, 'trainer', emerald);
  applyAircraftCosmetics(preview, 'trainer', royal);
  assert.equal(load.mock.callCount(), 2);
  const emeraldMap = new THREE.Texture();
  const royalMap = new THREE.Texture();
  requests.get('/assets/models/aircraft/bluejay-royal-sky.png?v=1')(royalMap);
  requests.get('/assets/models/aircraft/bluejay-emerald-storm.png?v=1')(emeraldMap);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(preview.material.map, royalMap);
  assert.equal(remote.material.map, emeraldMap);
  assert.equal(remote.material.metalness, .46);
  assert.equal(emeraldMap.colorSpace, THREE.SRGBColorSpace);
  applyAircraftCosmetics(remote, 'trainer', { 'livery:trainer': 'bluejay-skybolt' });
  assert.equal(remote.material.map, null);
  assert.equal(remote.material.color.getHex(), 0x5aa9f4);
  assert.equal(remote.material.metalness, .16);
  assert.equal(preview.material.map, royalMap);
  assert.equal(base.map, null);
});

test('Stealth Gray surface and Neon Venom colors switch independently across Firehawk instances', t => {
  const surface = new THREE.Texture({ width: 512, height: 512 });
  const loadSurface = t.mock.method(THREE.TextureLoader.prototype, 'load', () => surface);
  const geometry = new THREE.BoxGeometry();
  geometry.setAttribute('uv1', geometry.getAttribute('uv').clone());
  const alternatePaint = new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count * 3), 3);
  geometry.setAttribute('_venom_color', alternatePaint);
  const material = new THREE.MeshStandardMaterial();
  material.name = 'AC_LIVERY_PRIMARY';
  const preview = new THREE.Mesh(geometry, material);
  const remote = new THREE.Mesh(geometry, material);
  applyAircraftCosmetics(remote, 'fighter', { 'livery:fighter': 'firehawk-stealth-gray' });
  applyAircraftCosmetics(preview, 'fighter', { 'livery:fighter': 'firehawk-neon-venom' });
  assert.equal(preview.material.vertexColors, true);
  assert.equal(preview.material.color.getHex(), 0xffffff);
  const reflection = preview.material.envMap;
  assert.equal(reflection.mapping, THREE.EquirectangularReflectionMapping);
  assert.equal(reflection.image.data.byteLength, 65_536);
  assert.equal(geometry.getAttribute('color'), alternatePaint);
  assert.equal(remote.material.vertexColors, false);
  assert.equal(remote.material.color.getHex(), 0x7d8386);
  assert.equal(remote.material.envMap, null);
  assert.equal(remote.material.map, surface);
  assert.equal(remote.material.map.channel, 1);
  assert.equal(remote.material.map.flipY, false);
  assert.equal(preview.material.map, null);
  assert.equal(loadSurface.mock.callCount(), 1);
  const glass = new THREE.Mesh(geometry, new THREE.MeshPhysicalMaterial({ clearcoat: 0.85 }));
  glass.material.name = 'AC_GLASS';
  applyAircraftCosmetics(glass, 'fighter', { 'livery:fighter': 'firehawk-neon-venom' });
  assert.equal(glass.material.envMap, reflection);
  assert.equal(glass.material.clearcoat, 0.85);
  applyAircraftCosmetics(glass, 'fighter', { 'livery:fighter': 'firehawk-stealth-gray' });
  assert.equal(glass.material.envMap, null);
  assert.equal(glass.material.clearcoat, 0.85);
  assert.equal(glass.material.clearcoatRoughness, 0.23);
  applyAircraftCosmetics(remote, 'fighter', { 'livery:fighter': 'firehawk-neon-venom' });
  assert.equal(remote.material.map, null);
  assert.equal(remote.material.vertexColors, true);
  applyAircraftCosmetics(preview, 'fighter', { 'livery:fighter': 'firehawk-inferno' });
  assert.equal(preview.material.vertexColors, false);
  assert.equal(preview.material.color.getHex(), 0xd52030);
  assert.equal(preview.material.envMap, null);
});

test('Firehawk fin, emblem, and wing field use independent Midnight Black colors', () => {
  const root = new THREE.Group();
  const add = name => {
    const material = new THREE.MeshStandardMaterial({ color: 0 });
    material.name = name;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), material);
    root.add(mesh);
    return mesh;
  };
  const fin = add('AC_FIREHAWK_FIN');
  const mark = add('AC_FIREHAWK_MARK');
  const missileNose = add('AC_MISSILE_NOSE');
  const radome = add('AC_FIREHAWK_RADOME');
  const panels = add('AC_PANEL_LINES');
  applyAircraftCosmetics(root, 'fighter', { 'livery:fighter': 'firehawk-midnight-black' });
  assert.equal(fin.material.color.getHex(), 0x35404c);
  assert.deepEqual([fin.material.roughness, fin.material.metalness], [0.28, 0.18]);
  assert.equal(mark.material.color.getHex(), 0xf0c764);
  assert.equal(missileNose.material.color.getHex(), 0x35404c);
  assert.equal(panels.material.color.getHex(), 0x667280);
  applyAircraftCosmetics(root, 'fighter', { 'livery:fighter': 'firehawk-inferno' });
  assert.equal(fin.material.color.getHex(), 0xd52030);
  assert.deepEqual([fin.material.roughness, fin.material.metalness], [0.46, 0.14]);
  assert.equal(mark.material.color.getHex(), 0xb2bec6);
  assert.equal(missileNose.material.color.getHex(), 0x303945);
  assert.equal(panels.material.color.getHex(), 0x65717c);
  applyAircraftCosmetics(root, 'fighter', { 'livery:fighter': 'firehawk-stealth-gray' });
  assert.equal(fin.material.color.getHex(), 0x70787b);
  assert.deepEqual([fin.material.roughness, fin.material.metalness], [0.63, 0.16]);
  assert.equal(mark.material.color.getHex(), 0x8a9092);
  assert.equal(missileNose.material.color.getHex(), 0xb2b7b7);
  assert.equal(radome.material.color.getHex(), 0x666c70);
  applyAircraftCosmetics(root, 'fighter', { 'livery:fighter': 'firehawk-inferno' });
  assert.equal(radome.material.color.getHex(), 0x282e34);
});

test('Nightowl airliner repaint changes its authored stripe materials without tinting glass', () => {
  const root = new THREE.Group();
  const add = name => {
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff });
    material.name = name;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), material);
    root.add(mesh);
    return mesh;
  };
  const primary = add('N2_PAINT_PRIMARY');
  const accent = add('N2_PAINT_ACCENT');
  const glass = add('N2_CABIN_GLASS');
  applyAircraftCosmetics(root, 'privateJet', { 'livery:privateJet': 'nightowl-sunset-red' });
  assert.equal(primary.material.color.getHex(), 0xb92832);
  assert.equal(accent.material.color.getHex(), 0x5c2027);
  assert.equal(glass.material.color.getHex(), 0xffffff);
});

test('unpainted Mammoth and Nightowl render neutral internal finishes instead of locked catalog paints', () => {
  for (const [aircraft, expectedBase] of [['cargo', 0x8d9da9], ['privateJet', 0xb7c6d1]]) {
    const material = new THREE.MeshStandardMaterial({ color: 0 });
    material.name = 'AC_LIVERY_BASE';
    const root = new THREE.Mesh(new THREE.BoxGeometry(), material);
    applyAircraftCosmetics(root, aircraft, {});
    assert.equal(root.material.color.getHex(), expectedBase);
  }
});

test('Rear Guard uses separate blue and purple Bluejay paints without changing remote scale', () => {
  assert.deepEqual(journeyDallas08.escortAircraft, ['trainer', 'trainer']);
  assert.deepEqual(journeyDallas08.escortLiveries, ['bluejay-skybolt', 'bluejay-aurora']);
  journeyDallas08.escortAircraft.forEach((type, index) => {
    const root = new THREE.Group();
    const airframe = new THREE.Group();
    const material = new THREE.MeshStandardMaterial();
    material.name = 'AC_LIVERY_BASE';
    const body = new THREE.Mesh(new THREE.BoxGeometry(), material);
    airframe.add(body);
    root.add(airframe);
    root.userData.airframeRoot = airframe;
    applyReinforcementEscortPaint(root, type, journeyDallas08.escortScale,
      { [`livery:${type}`]: journeyDallas08.escortLiveries[index] });
    assert.equal(root.scale.x, 1, 'remote position and UI anchors keep their world scale');
    assert.equal(airframe.scale.x, journeyDallas08.escortScale);
    assert.equal(body.material.color.getHex(), cosmeticCatalog.find(item => item.id === journeyDallas08.escortLiveries[index]).visualConfig.base);
  });
});

test('Reinforcements uses four catalog paints per escort without recoloring the player', () => {
  journeyDallas09.escortAircraft.forEach((type, index) => {
    const root = new THREE.Group();
    const airframe = new THREE.Group();
    const material = new THREE.MeshStandardMaterial();
    material.name = 'AC_LIVERY_BASE';
    const body = new THREE.Mesh(new THREE.BoxGeometry(), material);
    airframe.add(body);
    root.add(airframe);
    root.userData.airframeRoot = airframe;
    applyReinforcementEscortPaint(root, type, journeyDallas09.escortScale,
      { [`livery:${type}`]: journeyDallas09.escortLiveries[index] });
    assert.equal(root.scale.x, 1);
    assert.equal(airframe.scale.x, journeyDallas09.escortScale);
    assert.equal(body.material.color.getHex(), cosmeticCatalog.find(item => item.id === journeyDallas09.escortLiveries[index]).visualConfig.base);
  });
});

test('Garage is aircraft-filtered and multiplayer reuses the same equipped cosmetic payload', () => {
  const garage = readFileSync(new URL('../../client/src/garage.ts', import.meta.url), 'utf8');
  const client = readFileSync(new URL('../../client/src/main.ts', import.meta.url), 'utf8');
  const server = readFileSync(new URL('./index.ts', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../../client/src/style.css', import.meta.url), 'utf8');
  assert.match(garage, /cosmeticCatalog\.filter\(entry => entry\.aircraftRestriction === this\.selected &&[\s\S]*!entry\.retired/);
  assert.match(garage, /UNLOCK \$\{aircraftDefinitions\[this\.selected\]\.callsign\} \+ \$\{lockedAppearance!\.displayName\}/);
  assert.match(garage, /cosmeticUnlockPrice\(lockedAppearance/);
  assert.doesNotMatch(garage, /data-garage-premium hidden><b>REDSPEAR FIGHTER/);
  assert.match(garage, /data-garage-trial-summary>Trial: 5 minutes/);
  assert.match(garage, /aircraftRoles\[this\.selected\]/);
  assert.match(garage, /premium\.hidden = !profileReady \|\| this\.selected !== 'fighter' \|\| owned/);
  assert.match(garage, /buy\.hidden = owned/);
  assert.match(garage, /trialSummary\.hidden = !profileReady \|\| owned/);
  assert.match(garage, /usableFrame = equippedFirehawk \? 0\.78/);
  assert.match(garage, /exactHangarFrame && this\.selected === 'fighter' && !equippedFirehawk \? 0\.9/);
  assert.match(client, /player\.equippedCosmetics[^\n]*applyEquippedLivery/);
  assert.match(server, /equippedCosmetics: player\.profile\?\.cosmetics\?\.equipped \?\? \{\}/);
  assert.match(server, /type: 'cosmeticChanged'[\s\S]*equipped: result\.profile\.cosmetics\.equipped/);
  assert.match(css, /@media \(max-width:680px\)[\s\S]*\.garage-cosmetic-list/);
  assert.match(css, /\.garage-premium \{ display:grid; gap:6px; margin:0 0 6px; \}/);
});
