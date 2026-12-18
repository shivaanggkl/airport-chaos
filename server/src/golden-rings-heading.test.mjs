import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import { journeyCategorySlot, journeyCategorySlots, journeyPursuitSlots } from '../../shared/journey-categories.mjs';
import { missionJourneyDetails } from '../../client/src/mission-journey-content.ts';

test('Golden Rings gameplay and pause headings use mixed chapter numbers and names', () => {
  const source = readFileSync(new URL('../../client/src/main.ts', import.meta.url), 'utf8');
  const ast = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
  const heading = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'journeyMissionHeading');
  const context = vm.createContext({ journeyCategorySlot, missionJourneyDetails });
  vm.runInContext(ts.transpileModule(heading.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, context);
  const rings = journeyCategorySlots.filter(slot => slot.categoryId === 'golden-rings' && slot.kind === 'main');
  assert.deepEqual(rings.map(slot => slot.missionNumber), [1, 3, 6, 18, 22]);
  assert.deepEqual(rings.map(slot => slot.id), [1,3,4,5,6].map(n => `journey-dallas-${String(n).padStart(2,'0')}`));
  assert.match(source, /journeyHudHeading\.textContent = journeyMissionHeading\(journeyAttempt.missionId\)/);
  for (const slot of journeyCategorySlots.filter(slot => slot.kind === 'bonus')) {
    assert.equal(context.journeyMissionHeading(slot.id), 'BONUS ROUND');
  }
  for (const slot of journeyPursuitSlots) {
    assert.equal(context.journeyMissionHeading(slot.id), slot.title.toUpperCase());
  }
});


test('mission headings keep counting through shooting, battles, territories and bosses without numbering bonuses', () => {
  const source = readFileSync(new URL('../../client/src/main.ts', import.meta.url), 'utf8');
  const ast = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
  const heading = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'journeyMissionHeading');
  const context = vm.createContext({ journeyCategorySlot, missionJourneyDetails });
  vm.runInContext(ts.transpileModule(heading.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, context);
  let number = 0;
  for (const slot of journeyCategorySlots) {
    const detail = missionJourneyDetails.find(mission => mission.id === slot.missionId);
    assert.equal(detail.title, slot.title.toUpperCase());
    assert.equal(context.journeyMissionHeading(slot.id), slot.kind === 'bonus' ? 'BONUS ROUND' : `M${++number}: ${detail.title}`);
  }
  assert.equal(number, 27);
  assert.match(source, /name: flightBonusDetail\?\.title \?\? journeyMissionHeading\(journeyAttempt.missionId\)/);
});
