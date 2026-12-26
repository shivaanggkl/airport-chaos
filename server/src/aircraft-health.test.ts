import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { aircraftMaxHealth, maxHealthForAircraft } from '../../shared/aircraft-health.mjs';
import { projectileImpactFraction } from '../../shared/projectile-collision.mjs';
import { projectileDamageForAircraft } from '../../shared/protocol.mjs';
import { aircraftHitRadii, remoteAircraftScale, remoteAircraftVisualScale } from '../../shared/remote-aircraft-visual-rules.mjs';

const server = readFileSync(new URL('./index.ts', import.meta.url), 'utf8');

test('player aircraft share the requested authoritative hull values', () => {
  assert.deepEqual(aircraftMaxHealth, {
    trainer: 100,
    privateJet: 150,
    cargo: 200,
    fighter: 200,
  });
  for (const [aircraftType, hits, npcHealth] of [
    ['trainer', 4, 100], ['privateJet', 6, 100], ['cargo', 8, 200], ['fighter', 8, 200],
  ] as const) {
    assert.equal(maxHealthForAircraft(aircraftType), aircraftMaxHealth[aircraftType]);
    assert.equal(Math.ceil(maxHealthForAircraft(aircraftType) / projectileDamageForAircraft('trainer')), hits);
    assert.equal(maxHealthForAircraft(aircraftType, { isBot: true }), npcHealth);
    assert.equal(maxHealthForAircraft(aircraftType, { competitiveFlight: true }), 100);
  }
});

test('Ace and VIP event hull values remain independent and unchanged', () => {
  assert.match(server, /eventAircraftType: 'fighter',[^\n]*bossHealth: 300/);
  assert.match(server, /eventAircraftType: 'privateJet',[^\n]*bossHealth: 200/);
});

test('ordinary AI bullets share a 4.49 m swept hit radius only for mission and Air Assault pilots', () => {
  const constants = server.match(/const projectile(?:HitRadiusMultiplier|VisualRadius) = [\d.]+;/g);
  const calculation = server.match(/const targetScale = owner\.isBot[\s\S]*?const radius = [^;]+;/);
  assert.ok(constants && calculation);
  const radius = runInNewContext(`${constants.join('\n')}
    (owner, playerId, player, distance) => { ${calculation[0]} return radius; }`, {
    aircraftHitRadii, remoteAircraftScale, remoteAircraftVisualScale,
    playerJourneyAttempts: new Map([['mission', 'attempt']]),
    gameplayAircraftType: (player: { aircraftType: string }) => player.aircraftType,
  });
  const ai = { isBot: true };
  const zero = { x: 0, y: 0, z: 0 };
  const impact = (y: number, r: number) => projectileImpactFraction(
    { x: -10, y, z: 0 }, { x: 10, y, z: 0 }, zero, zero, 0.05, r,
  );
  for (const aircraftType of ['trainer', 'privateJet', 'fighter'] as const) {
    const pilot = { aircraftType, isBot: false };
    for (const distance of [600, 1200, 2400]) {
      for (const r of [
        radius(ai, 'mission', pilot, distance),
        radius(ai, 'survival', { ...pilot, airAssaultId: 'assault' }, distance),
      ]) {
        assert.ok(Math.abs(r - 4.49) < 1e-9);
        assert.notEqual(impact(4.48, r), null);
        assert.equal(impact(4.50, r), null);
      }
      const physical = aircraftHitRadii[aircraftType];
      assert.equal(radius(ai, 'training', pilot, distance), physical * 1.6 + 0.65);
      assert.equal(radius(pilot, 'enemy', { aircraftType, isBot: true }, distance),
        physical * remoteAircraftVisualScale(distance) * 1.6 + 0.65);
    }
  }
  assert.equal(radius(ai, 'mission', { aircraftType: 'cargo' }, 600), aircraftHitRadii.cargo * 1.6 + 0.65);
});
