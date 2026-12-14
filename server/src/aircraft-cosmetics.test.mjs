import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { applyAircraftCosmetics, applyReinforcementEscortPaint } from '../../client/src/aircraft-cosmetics.js';
import { firehawkPaintReflection } from '../../client/src/firehawk-paint-lighting.js';
import { bluejayCrimsonRedGoldId, bluejayRoyalBlueGoldId, bluejayRoyalSkyId, cosmeticCatalog, fallbackLiveryIds } from '../../shared/cosmetics.mjs';
import { journeyDallas08, journeyDallas09 } from '../../shared/journey-mission.mjs';

const expected = [
  ['bluejay-royal-sky', 'ROYAL SKY', 'trainer', 'free', 0, 0, 0xf1f3f5, 0x112d58, 0xffd028],
  [bluejayRoyalBlueGoldId, 'ROYAL BLUE & GOLD', 'trainer', 'credits', 1_500, 125, 0x0052d9, 0xf4f7fb, 0xffc125],
  [bluejayCrimsonRedGoldId, 'CRIMSON RED & GOLD', 'trainer', 'credits', 1_500, 125, 0xe50920, 0xf4f7fb, 0xffc125],
  ['mammoth-sand', 'LEGACY GOLD', 'cargo', 'credits', 15_000, 600, 0xd8b76a, 0xc7ccd2, 0xa9783e],
  ['mammoth-arctic-rescue', 'ARCTIC RESCUE', 'cargo', 'credits', 15_000, 600, 0xd9e1e8, 0xf39a5a, 0x5b7fa3],
  ['mammoth-desert-sand', 'FOREST TITAN', 'cargo', 'credits', 15_000, 600, 0x8fae73, 0xc7b88c, 0x626b73],
  ['nightowl-sunset-red', 'SUNSET RED', 'privateJet', 'credits', 15_000, 600, 0xe8f2fa, 0xb92832, 0x5c2027],
  ['nightowl-champagne-luxury', 'CHAMPAGNE LUXURY', 'privateJet', 'credits', 15_000, 600, 0xf0d9ad, 0x286b70, 0xc6a477],
  ['firehawk-inferno', 'FIREHAWK INFERNO', 'fighter', 'tokens', 0, 2_400, 0x929da7, 0xd52030, 0x84919d],
  ['firehawk-midnight-black', 'MIDNIGHT BLACK', 'fighter', 'tokens', 0, 2_400, 0x35404c, 0xf0c764, 0x87929c],
  ['firehawk-stealth-gray', 'STEALTH GRAY', 'fighter', 'tokens', 0, 2_400, 0x81878a, 0x7d8386, 0x969a99],
];

test('catalog contains Royal Sky as the default Bluejay paint and preserves other paint prices', () => {
  assert.deepEqual(cosmeticCatalog.map(item => [
    item.id, item.displayName, item.aircraftRestriction, item.unlockType, item.creditPrice, item.skyTokenPrice,
    item.visualConfig.base, item.visualConfig.primary, item.visualConfig.accent,
  ]), expected);
  assert.deepEqual(Object.fromEntries(['trainer', 'cargo', 'privateJet', 'fighter'].map(type => [type, cosmeticCatalog.filter(item => item.aircraftRestriction === type && !item.retired).length])), { trainer: 3, cargo: 3, privateJet: 2, fighter: 1 });
  assert.deepEqual(cosmeticCatalog.filter(item => item.retired).map(item => item.id), ['firehawk-inferno', 'firehawk-midnight-black']);
  assert.deepEqual(fallbackLiveryIds, { trainer: bluejayRoyalSkyId, cargo: undefined, privateJet: undefined, fighter: 'firehawk-stealth-gray' });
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
    const skyDuel = id === bluejayRoyalBlueGoldId || id === bluejayCrimsonRedGoldId;
    // The fallback mesh has no paint atlas. Its primary surfaces use the body color.
    assert.equal(primaryMesh.material.color.getHex(), skyDuel ? base : primary);
    assert.equal(accentMesh.material.color.getHex(), accent);
    const uniformFinish = id === 'firehawk-stealth-gray' ? [0.21, 0.50]
      : skyDuel ? [0.15, 0.62] : undefined;
    assert.deepEqual([baseMesh.material.roughness, baseMesh.material.metalness],
      uniformFinish ?? (id === 'firehawk-midnight-black' ? [0.28, 0.18] : aircraft === 'fighter' ? [0.48, 0.44] : [0.24, 0.16]));
    assert.deepEqual([primaryMesh.material.roughness, primaryMesh.material.metalness],
      uniformFinish ?? (id === 'firehawk-midnight-black' ? [0.24, 0.22] : aircraft === 'fighter' ? [0.46, 0.14] : [0.20, 0.28]));
    assert.deepEqual([accentMesh.material.roughness, accentMesh.material.metalness],
      uniformFinish ?? (id === 'firehawk-midnight-black' ? [0.28, 0.28] : aircraft === 'fighter' ? [0.39, 0.48] : [0.18, 0.42]));
  }
});

test('Royal Blue & Gold and Royal Sky keep independent shared maps when Bluejay changes paint', async t => {
  const requests = new Map();
  const load = t.mock.method(THREE.TextureLoader.prototype, 'loadAsync', path =>
    new Promise(resolve => { requests.set(path, resolve); }));
  const geometry = new THREE.BoxGeometry();
  const base = new THREE.MeshStandardMaterial({ color: 0xbfc6cc });
  base.name = 'AC_LIVERY_BASE';
  const preview = new THREE.Mesh(geometry, base);
  const remote = new THREE.Mesh(geometry, base);
  preview.userData.sharedAsset = remote.userData.sharedAsset = true;
  const blue = { 'livery:trainer': bluejayRoyalBlueGoldId };
  const royal = { 'livery:trainer': bluejayRoyalSkyId };
  applyAircraftCosmetics(preview, 'trainer', blue);
  applyAircraftCosmetics(remote, 'trainer', blue);
  applyAircraftCosmetics(preview, 'trainer', royal);
  assert.equal(load.mock.callCount(), 3);
  const finish = new THREE.Texture();
  requests.get('/assets/models/aircraft/bluejay-royal-blue-gold-finish.png?v=1')(finish);
  const blueMap = new THREE.Texture();
  const royalMap = new THREE.Texture();
  requests.get('/assets/models/aircraft/bluejay-royal-sky.png?v=1')(royalMap);
  requests.get('/assets/models/aircraft/bluejay-royal-blue-gold.png?v=1')(blueMap);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(preview.material.map, royalMap);
  assert.equal(remote.material.map, blueMap);
  assert.equal(remote.material.metalnessMap, finish);
  assert.equal(blueMap.colorSpace, THREE.SRGBColorSpace);
  applyAircraftCosmetics(remote, 'trainer', {});
  assert.equal(remote.material.map, null);
  assert.equal(remote.material.color.getHex(), 0xbfc6cc);
  assert.equal(remote.material.metalness, .16);
  assert.equal(preview.material.map, royalMap);
  assert.equal(base.map, null);
});

test('Stealth Gray shares polished reflections and panel details without leaking them to other Firehawk paints', async t => {
  const bytes = readFileSync(new URL('../../client/public/assets/models/aircraft/fighter.glb', import.meta.url));
  const { scene } = await new GLTFLoader().register(() => ({
    name: 'geometry-test', loadTexture: () => Promise.resolve(null),
  })).parseAsync(Uint8Array.from(bytes).buffer, '');
  const surface = new THREE.Texture({ width: 512, height: 512 });
  const loadSurface = t.mock.method(THREE.TextureLoader.prototype, 'load', () => surface);
  const preview = scene.clone();
  const remote = scene.clone();
  const gray = { 'livery:fighter': 'firehawk-stealth-gray' };
  applyAircraftCosmetics(remote, 'fighter', gray);
  applyAircraftCosmetics(preview, 'fighter', gray);
  const polishedSlots = ['AC_LIVERY_BASE', 'AC_LIVERY_PRIMARY', 'AC_LIVERY_ACCENT', 'AC_FIREHAWK_MARK', 'AC_FIREHAWK_FIN', 'AC_FIREHAWK_RADOME'];
  const coatings = polishedSlots.map(slot => preview.getObjectByName(slot).material);
  applyAircraftCosmetics(preview, 'fighter', gray);
  for (const [index, slot] of polishedSlots.entries()) {
    const material = preview.getObjectByName(slot).material;
    assert.equal(material, coatings[index]);
    assert.ok(material instanceof THREE.MeshPhysicalMaterial);
    assert.equal(material.envMap, firehawkPaintReflection());
    assert.equal(material.envMap, remote.getObjectByName(slot).material.envMap);
    assert.deepEqual([material.clearcoat, material.clearcoatRoughness, material.envMapIntensity], [1, .10, 1.18]);
    assert.deepEqual([material.roughness, material.metalness], [.21, .50]);
  }
  for (const slot of ['AC_PANEL_LINES', 'AC_GLASS', 'AC_METAL', 'Gear_AC_TIRE']) {
    assert.equal(preview.getObjectByName(slot).material.envMap, null);
  }
  assert.equal(loadSurface.mock.callCount(), 1);
  const primary = plane => plane.getObjectByName('AC_LIVERY_PRIMARY').material;
  assert.equal(primary(preview).map, surface);
  assert.equal(surface.channel, 1);
  assert.equal(surface.flipY, false);
  applyAircraftCosmetics(preview, 'fighter', { 'livery:fighter': 'firehawk-inferno' });
  assert.equal(primary(preview).map, null);
  assert.equal(primary(preview).color.getHex(), 0xd52030);
  assert.equal(primary(remote).map, surface);
  assert.equal(primary(remote).color.getHex(), 0x7d8386);
  assert.equal(primary(remote).envMap, firehawkPaintReflection());
  assert.equal(primary(preview).envMap, null);
  assert.equal(primary(scene).envMap, null);
  assert.equal(primary(scene).map, null);
  for (const slot of ['AC_LIVERY_PRIMARY', 'AC_FIREHAWK_MARK']) {
    const full = scene.getObjectByName(slot).geometry;
    const clean = remote.getObjectByName(slot).geometry;
    assert.equal(preview.getObjectByName(slot).geometry, full);
    assert.equal(clean.index, full.index);
    assert.equal(clean.drawRange.count, full.userData.paintIndexCount);
    assert.ok(clean.drawRange.count > 0 && clean.drawRange.count < full.index.count);
  }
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
  assert.deepEqual([fin.material.roughness, fin.material.metalness], [0.21, 0.50]);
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

test('unpainted Bluejay, Mammoth and Nightowl render neutral internal finishes instead of locked catalog paints', () => {
  for (const [aircraft, expectedBase] of [['trainer', 0xbfc6cc], ['cargo', 0x8d9da9], ['privateJet', 0xb7c6d1]]) {
    const material = new THREE.MeshStandardMaterial({ color: 0 });
    material.name = 'AC_LIVERY_BASE';
    const root = new THREE.Mesh(new THREE.BoxGeometry(), material);
    applyAircraftCosmetics(root, aircraft, {});
    assert.equal(root.material.color.getHex(), expectedBase);
  }
});

test('Rear Guard uses distinct Bluejay paints without changing remote scale', () => {
  assert.deepEqual(journeyDallas08.escortAircraft, ['trainer', 'trainer']);
  assert.deepEqual(journeyDallas08.escortLiveries, [bluejayRoyalSkyId, bluejayRoyalBlueGoldId]);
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

test('Reinforcements uses its catalog paint per escort without recoloring the player', () => {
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
