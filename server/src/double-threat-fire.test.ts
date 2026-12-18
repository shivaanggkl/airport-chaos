import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { enemyAiLevels } from '../../shared/enemy-ai.mjs';
import { botFireIntervalMs, fireIntervalMs } from '../../shared/protocol.mjs';
import { journeyDallas16, journeyDallas08, journeyDallas09, journeyDallas10, journeyDallasTwinHunters01 } from '../../shared/journey-mission.mjs';
import { opponentAim } from './opponent.js';

test('M16 uses the standard Hard firing interval and angular error', () => {
  const profile = enemyAiLevels[journeyDallas16.difficulty];
  assert.equal(profile, enemyAiLevels.HARD);
  for (const axis of ['x', 'y'] as const) {
    const aim = opponentAim(profile, 0, 0, () => 1);
    assert.ok(Math.abs(Math.atan(aim[axis]) - enemyAiLevels.HARD.aimError) < 1e-12);
  }
  assert.equal(enemyAiLevels.HARD.shotIntervalMs, 400);
});

test('projectile cooldown permits M16 rate for both enemies without changing M09 or ordinary aircraft', () => {
  const source = readFileSync(new URL('./index.ts', import.meta.url), 'utf8');
  const ast = ts.createSourceFile('index.ts', source, ts.ScriptTarget.Latest, true);
  const fn = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === 'fireBlockReason')!;
  const code = ts.transpileModule(fn.getText(ast), {compilerOptions: {target: ts.ScriptTarget.ES2022}}).outputText;
  const ctx = vm.createContext({enemyAiLevels, journeyDallas16, journeyDallas08, journeyDallas09, journeyDallas10, botFireIntervalMs, runwayCombatProtected: () => false});
  vm.runInContext(code, ctx);
  for (const enemy of journeyDallas16.enemies) {
    const player = {entityType: 'player', isBot: true, lifeState: 'alive', lastFireAt: 1000, aircraftType: enemy.aircraft, bot: {journeyCrossfireMissionId: journeyDallas16.id}};
    assert.equal(ctx.fireBlockReason(player, 1399), 'cooldown');
    assert.equal(ctx.fireBlockReason(player, 1400), undefined);
    player.bot.journeyCrossfireMissionId = journeyDallasTwinHunters01.id;
    assert.equal(ctx.fireBlockReason(player, 1100), 'cooldown');
    assert.equal(ctx.fireBlockReason({...player, isBot: false, bot: undefined, nextPlayerFireAt: 1000 + fireIntervalMs(enemy.aircraft)}, 1100), 'cooldown');
  }
  assert.ok(source.includes('const firingProfile = bot.opponent?.profile ?? enemyAiLevels.MEDIUM;'));
  assert.ok(source.includes('opponentAim(firingProfile,solution.aimX,solution.aimY)'));
  assert.ok(source.includes('player.lastFireAt + firingProfile.shotIntervalMs'));
  assert.ok(source.includes('canShoot ? firingProfile.shotIntervalMs : 200'));
});
