import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { cityDisplayNames } from '../../shared/city-display-names.mjs';
import { categoryMissionAccess, journeyCategorySlots, journeyDisplayGroups, journeySpecialPursuits } from '../../shared/journey-categories.mjs';
import { missionJourneyStages, missionJourneyStatuses, journeyCompletionSummary } from '../../client/src/mission-journey-model.js';
import { missionJourneyDetails } from '../../client/src/mission-journey-content.js';

// Minimal DOM adapter: execute the real component and its handlers without browser automation.
class Element {
  children = []; attributes = new Map(); listeners = new Map(); dataset = {};
  style = {setProperty(name, value) { this[name] = value; }};
  hidden = false; disabled = false; scrollLeft = 0; clientWidth = 850; text = '';
  constructor(tag = 'div') { this.tag = tag; }
  get className() { return this.attributes.get('class') ?? ''; }
  set className(value) { this.attributes.set('class', value); }
  classList = {
    contains: name => this.className.split(' ').includes(name),
    add: name => this.classList.toggle(name, true),
    remove: name => this.classList.toggle(name, false),
    toggle: (name, enabled) => {
      const names = new Set(this.className.split(' ').filter(Boolean));
      const add = enabled ?? !names.has(name);
      if (add) names.add(name); else names.delete(name);
      this.className = [...names].join(' '); return add;
    },
  };
  append(...nodes) { for (const node of nodes) { node.parent = this; this.children.push(node); } }
  replaceChildren(...nodes) { this.children = []; this.text = ''; this.append(...nodes); }
  set textContent(value) { this.replaceChildren(); this.text = value; }
  get textContent() { return this.text + this.children.map(child => child.textContent).join(''); }
  setAttribute(key, value) { this.attributes.set(key, value); if (key === 'hidden') this.hidden = true; if (key === 'disabled') this.disabled = true; }
  getAttribute(key) { return this.attributes.get(key); }
  matches(selector) {
    if (selector.startsWith('.')) return this.classList.contains(selector.slice(1));
    if (selector.startsWith('[')) return this.attributes.has(selector.slice(1, -1));
    return this.tag === selector;
  }
  querySelectorAll(selector) { return this.children.flatMap(child => [...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector)]); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  closest(selector) { return this.matches(selector) ? this : this.parent?.closest(selector); }
  set innerHTML(html) {
    this.replaceChildren(); const stack = [this];
    for (const token of html.match(/<[^>]*>|[^<]+/g) ?? []) {
      if (token.startsWith('</')) { stack.pop(); continue; }
      if (token.startsWith('<')) {
        const tag = token.match(/^<([\w-]+)/)[1]; const node = new Element(tag);
        for (const attr of token.slice(tag.length + 1).matchAll(/([\w-]+)(?:="([^"]*)")?/g)) node.setAttribute(attr[1], attr[2] ?? '');
        stack.at(-1).append(node);
        if (!token.endsWith('/>') && !['img', 'br', 'input'].includes(tag)) stack.push(node);
      } else stack.at(-1).text += token;
    }
  }
  addEventListener(type, handler) { const handlers = this.listeners.get(type) ?? []; handlers.push(handler); this.listeners.set(type, handlers); }
  emit(type, values = {}) { const event = {target:this, preventDefault() {}, stopPropagation() {}, ...values}; for (const handler of this.listeners.get(type) ?? []) handler(event); return event; }
  focus() { this.focused = true; }
  scrollTo({left}) { this.scrollLeft = Math.max(0, left); }
  setPointerCapture() {}
  getBoundingClientRect() { return {left:0, top:0, width:40, height:40}; }
}
const source = readFileSync(new URL('../../client/src/mission-journey.ts', import.meta.url), 'utf8');
const tree = ts.createSourceFile('mission-journey.ts', source, ts.ScriptTarget.Latest, true);
const runtime = tree.statements.filter(node => !ts.isImportDeclaration(node) && !ts.isExportDeclaration(node)).map(node => node.getText(tree).replace(/^export /, '')).join('\n');
const code = ts.transpileModule(runtime, {compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
function fixture(timers = {setTimeout, clearTimeout}) {
  const document = {createElement:tag => new Element(tag), createElementNS:(_, tag) => new Element(tag)};
  const root = new Element(); let launches = 0; let panelOpens = 0;
  const context = vm.createContext({document, ResizeObserver:class { observe() {} }, window:timers, cityDisplayNames, journeyCategorySlots, audioManager:{playUiClick() {}}, matchMedia:() => ({matches:true}),
    bonusRibbonMarkup: '<span class="bonus-badge">BONUS</span>', journeyDisplayGroups, journeySpecialPursuits, missionJourneyStages, missionJourneyStatuses, journeyCompletionSummary, missionJourneyDetails,
    observeMissionCopyFit() {}, hapticsManager:{emit() {}}, createLockIcon:() => new Element('svg')});
  vm.runInContext(`${code}\nglobalThis.Component = MissionJourney;`, context);
  const journey = new context.Component(root, () => launches++, () => panelOpens++, () => {});
  const button = id => root.querySelectorAll('button').find(button => button.dataset.missionId === id);
  const play = root.querySelector('[data-mission-play]');
  return {root, journey, button, play, get launches() { return launches; }, get panelOpens() { return panelOpens; }};
}

test('chapter rendering, node selection and launch guards use live stable identities', () => {
  const f = fixture();
  f.journey.show(); assert.equal(f.panelOpens, 0, 'show does not add an obsolete detail-panel history entry');
  assert.equal(f.root.querySelectorAll('.mission-journey-node').length, 34);
  assert.equal(f.root.querySelectorAll('.mission-journey-category').filter(group => !group.hidden).length, 6);
  const groups = f.root.querySelectorAll('.mission-journey-category');
  const chapters = groups.filter(group => !group.hidden);
  assert.deepEqual(chapters.map(group => group.querySelector('strong').textContent),
    ['ROOKIE PILOT', 'RISING STAR', 'SKILLED PILOT', 'SKY COMMANDER', 'LEGENDARY PILOT', 'DR. BOSS']);
  assert.deepEqual(chapters.map(group => group.style['--category-color']),
    ['#ffd239', '#60ef45', '#ff683e', '#b76aff', '#35f2e4', '#e05dff']);
  for (const [index, chapter] of chapters.slice(0, 5).entries()) {
    const nodes = chapter.querySelectorAll('.mission-journey-node');
    assert.equal(nodes.length, 6);
    assert.equal(nodes[5].dataset.missionId, `journey-dallas-coin-hunt-0${index + 1}`);
    assert.ok(nodes[5].classList.contains('is-bonus'));
    assert.equal(nodes[5].querySelector('.mission-journey-credit-coin').getAttribute('src'), '/media/missions/credit-coin.webp');
    nodes[5].emit('click');
    assert.equal(f.journey.selectedMissionNumber, null);
  }
  assert.equal(f.root.querySelector('[data-mission-index]').textContent, 'BONUS ROUND');
  assert.equal(f.root.querySelector('[data-mission-title]').textContent, 'COIN HUNT');

  assert.ok(!groups.some(group=>group.dataset.category==='bonus-2'));
  const bosses = groups.find(group => group.dataset.category === 'dr-boss');
  assert.equal(bosses.querySelector('.mission-journey-category-route'), null);
  const bossButtons = bosses.querySelectorAll('.mission-journey-node');
  assert.deepEqual(bossButtons.map(button => button.querySelector('.mission-journey-number').textContent), ['26', '27']);
  const path = groups.filter(group => !group.hidden).flatMap(group => group.querySelectorAll('.mission-journey-node'));
  assert.equal(path.length, 32);
  assert.equal(new Set(path.map(node => node.dataset.missionId)).size, path.length);
  path.forEach((node, index) => assert.equal(Number(node.style['--journey-position']), index / (path.length - 1)));
  const numbers = path.filter(node => !node.classList.contains('is-bonus')).map(node => node.querySelector('.mission-journey-number').textContent);
  assert.deepEqual(numbers, Array.from({length: 27}, (_, index) => String(index + 1)));

  for (const stage of missionJourneyStages.filter(stage => stage.implementation === 'playable')) {
    f.journey.setProgress({[stage.id]:{eligible:true}});
    if (stage.kind === 'special' && !f.root.querySelector('[data-journey-special]').hidden)
      f.root.querySelector('[data-journey-special]').emit('click');
    f.button(stage.id).emit('click');
    const card = missionJourneyDetails.find(card => card.id === stage.missionId);
    assert.equal(f.root.querySelector('[data-mission-bonus]').hidden, stage.kind !== 'bonus');
    assert.equal(f.journey.selectedMissionId, stage.id);
    assert.equal(f.root.querySelector('[data-mission-index]').textContent, stage.kind === 'bonus' ? 'BONUS ROUND' : stage.kind === 'special' ? 'SPECIAL MISSION' : `MISSION ${String(stage.missionNumber).padStart(2, '0')}`);
    assert.equal(f.root.querySelector('[data-mission-title]').textContent, card.title);
    assert.equal(card.title, stage.title.toUpperCase());
    assert.equal(f.root.querySelector('[data-mission-time-value]').textContent, card.timeLimit);
    assert.equal(f.root.querySelector('[data-mission-reward-amount]').textContent, card.rewardCredits.toLocaleString());
    assert.equal(f.play.disabled, false);
  }
  f.play.emit('click'); assert.equal(f.launches, 1);
  f.root.querySelector('[data-journey-back]').emit('click');
  f.journey.setProgress({});f.button('journey-dallas-territory-domination-01').emit('click');
  assert.equal(f.play.disabled, true);
  assert.equal(f.root.querySelector('[data-mission-title]').textContent, 'CAPTURE 6 TERRITORIES');
  f.play.emit('click'); assert.equal(f.launches, 1);
  f.journey.setCityLocked(true); f.button('journey-dallas-01').emit('click');
  assert.equal(f.play.disabled, true);
});

test('the visible path requires the first bonus before mission 6 and resumes at the first gap', () => {
  let advance;
  const f = fixture({setTimeout(fn) { advance = fn; return 1; }, clearTimeout() {}});
  f.journey.setSignInRequired(true);
  f.journey.show();
  assert.equal(f.play.textContent, 'SIGN IN TO PLAY ▶');
  const mission6 = f.button('journey-dallas-04');
  mission6.emit('click');
  assert.equal(f.play.disabled, true);
  assert.equal(f.play.textContent, 'LOCKED');
  f.journey.setSignInRequired(false);
  const completed = new Set(missionJourneyStages.slice(0, 5).map(stage => stage.id));
  const refresh = () => f.journey.setProgress(Object.fromEntries(missionJourneyStages.map(stage => [
    stage.id, {completed: completed.has(stage.id), eligible: categoryMissionAccess(stage.id, completed)},
  ])));
  refresh();
  f.journey.celebrateCompletion(5);
  advance();
  assert.equal(f.journey.selectedMissionId, 'journey-dallas-coin-hunt-01');
  assert.equal(f.root.querySelector('[data-mission-index]').textContent, 'BONUS ROUND');
  assert.ok(mission6.classList.contains('is-locked'));
  completed.add(f.journey.selectedMissionId);
  refresh();
  f.journey.celebrateCompletion(6);
  advance();
  assert.equal(f.journey.selectedMissionId, mission6.dataset.missionId);
  assert.equal(mission6.querySelector('.mission-journey-number').textContent, '6');
  assert.match(mission6.getAttribute('aria-label'), /mission 6, Downtown Slalom, current/);
  assert.equal(f.root.querySelector('[data-mission-index]').textContent, 'MISSION 06');
  assert.equal(f.play.disabled, false);
  completed.add('journey-dallas-14');
  refresh();
  f.button('journey-dallas-14').emit('click');
  assert.equal(f.play.textContent, 'REPLAY MISSION ▶');
  f.journey.hide();
  f.journey.show();
  assert.equal(f.journey.selectedMissionId, mission6.dataset.missionId);
  assert.ok(f.button('journey-dallas-twin-hunters-01').classList.contains('is-locked'));
});

test('Special Missions reuse the detail box; Back restores selection and scroll; keyboard and wheel work', () => {
  const f = fixture(); f.journey.show();
  f.button('journey-dallas-twin-hunters-01').emit('click');
  const detail = f.root.querySelector('.mission-journey-detail');
  const viewport = f.root.querySelector('.mission-journey-viewport'); viewport.scrollLeft = 920;
  const open = f.root.querySelector('[data-journey-special]');
  assert.equal(open.hidden, false);
  assert.match(open.textContent, /SPECIAL MISSIONS/);
  open.emit('click');
  assert.equal(open.hidden, true);
  assert.equal(f.root.querySelector('[data-journey-back]').hidden, false);
  assert.equal(f.journey.selectedMissionNumber, null);
  assert.equal(f.journey.selectedMissionId, 'journey-dallas-15');
  assert.equal(f.play.disabled, true);
  assert.match(detail.textContent, /Complete MISSION 09 to unlock/);
  const special = f.root.querySelectorAll('.mission-journey-category').filter(group => !group.hidden);
  assert.equal(special.length, 1);
  assert.equal(special[0].querySelector('strong').textContent, 'SPECIAL MISSIONS');
  assert.deepEqual(special[0].querySelectorAll('.mission-journey-number').map(item => item.textContent), ['Hot Pursuit', 'Ace Intercept']);
  f.button('journey-dallas-15').emit('keydown', {key:'ArrowRight'});
  assert.equal(f.journey.selectedMissionId, 'journey-dallas-ace-intercept-01');
  assert.equal(f.play.disabled, true);
  assert.match(detail.textContent, /Complete Hot Pursuit to unlock/);
  f.root.querySelector('[data-journey-back]').emit('click');
  assert.equal(f.journey.selectedMissionId, 'journey-dallas-twin-hunters-01');
  assert.equal(viewport.scrollLeft, 920);
  assert.equal(f.root.querySelector('.mission-journey-detail'), detail);
  const category = f.root.querySelector('.mission-journey-category');
  assert.equal(category.children[0].className, 'mission-journey-category-label');
  viewport.emit('keydown', {key:'End'}); assert.equal(f.journey.selectedMissionId, 'journey-dallas-19');
  viewport.scrollWidth = 3000;
  const scroll = f.root.querySelector('.mission-journey-scroll-position');
  scroll.value = '500'; scroll.emit('input');
  assert.equal(viewport.scrollLeft, (3000 - viewport.clientWidth) / 2);
  viewport.emit('scroll'); assert.equal(scroll.value, '500');
  const before = viewport.scrollLeft; viewport.emit('wheel', {deltaY:100,deltaX:0,deltaMode:0}); assert.equal(viewport.scrollLeft, before + 100);
  assert.equal(f.root.querySelector('[data-journey-progress]'), null);
  assert.equal(f.journey.headerContent.textContent, 'SKY PLAINS·MISSION');
});

test('Mission 09 continues to 10, while optional clears lead to Ace Intercept then return to 10', () => {
  let advance;
  const f = fixture({ setTimeout(fn) { advance = fn; return 1; }, clearTimeout() {} });
  const ninth = missionJourneyStages.find(stage => stage.missionNumber === 9);
  const [hot, ace] = missionJourneyStages.filter(stage => stage.kind === 'special');
  const completed = new Set(missionJourneyStages.slice(0, ninth.number - 1).map(stage => stage.id));
  const refresh = () => f.journey.setProgress(Object.fromEntries(missionJourneyStages.map(stage => [
    stage.id, {completed: completed.has(stage.id), eligible: categoryMissionAccess(stage.id, completed)},
  ])));
  const finish = stage => {
    assert.equal(f.journey.selectedMissionId, stage.id);
    assert.equal(f.play.disabled, false);
    completed.add(stage.id);
    refresh();
    f.journey.celebrateCompletion(stage.number);
    advance();
  };
  f.journey.show();
  refresh();
  finish(ninth);
  assert.equal(f.journey.selectedMissionNumber, 10);
  const open = f.root.querySelector('[data-journey-special]');
  open.emit('click');
  assert.ok(f.button(ace.id).classList.contains('is-locked'));
  finish(hot);
  assert.equal(f.journey.selectedMissionId, ace.id);
  f.root.querySelector('[data-journey-back]').emit('click');
  assert.equal(f.journey.selectedMissionNumber, 10);
  open.emit('click');
  finish(ace);
  assert.equal(f.journey.selectedMissionNumber, 10);
  assert.equal(open.hidden, false);
  open.emit('click');
  for (const stage of [hot, ace]) {
    f.button(stage.id).emit('click');
    assert.equal(f.play.textContent, 'REPLAY MISSION ▶');
  }
});

test('the shared header keeps the Dallas mission title when progress changes', () => {
  const f = fixture();
  const header = new Element('header'); header.append(f.journey.headerContent);
  assert.equal(header.querySelector('[data-journey-progress]'), null);
  assert.equal(f.journey.headerContent.textContent, 'SKY PLAINS·MISSION');
  f.journey.setProgress({'journey-dallas-01':{completed:true}, 'journey-dallas-coin-hunt-01':{completed:true}});
  assert.equal(f.journey.headerContent.textContent, 'SKY PLAINS·MISSION');
  assert.equal(header.querySelector('[data-journey-progress]'), null);
});

test('all five bonus entries share gameplay while retaining individual completion and launch identity', async () => {
  const bonuses = missionJourneyStages.filter(stage => stage.kind === 'bonus' && stage.implementation === 'playable');
  assert.equal(bonuses.length, 5);
  assert.equal(new Set(bonuses.map(stage => stage.id)).size, 5);
  assert.ok(bonuses.every(stage => stage.implementation === 'playable' && stage.missionId === 'journey-dallas-coin-hunt-01'));
  const f = fixture();
  f.journey.setProgress(Object.fromEntries(bonuses.map((stage,index)=>[stage.id,{eligible:true,completed:index===0,coinsCollected:index===0?25:undefined}])));
  for (const stage of bonuses) {
    f.button(stage.id).emit('click');
    assert.equal(f.play.disabled, false);
    assert.equal(f.button(stage.id).classList.contains('is-completed'),stage.id===bonuses[0].id);
    assert.equal(f.root.querySelector('[data-mission-title]').textContent, 'COIN HUNT');
  }
  assert.deepEqual(journeyCompletionSummary({'journey-dallas-coin-hunt-01':{completed:true}}),{completed:1,total:34});
  const source = readFileSync(new URL('../../client/src/bootstrap.ts',import.meta.url),'utf8');
  const ast = ts.createSourceFile('bootstrap.ts',source,ts.ScriptTarget.Latest,true);
  const launch = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'playJourneyMission').getText(ast);
  const compiled = ts.transpileModule(launch,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  f.journey.show();
  for (const stage of bonuses) {
    const requests=[];
    const prompts=[];
    f.journey.setProgress({[stage.id]:{eligible:true}});
    f.button(stage.id).emit('click');
    const context=vm.createContext({journeyLaunchPending:false,dallasUnlocked:()=>true,missionJourneyStages,
      missionJourney:f.journey,missionJourneyElement:f.root,pendingAircraftSelection:undefined,journeyAttemptMission:'mission-01',
      hubInfoDialog:{openBonusReplay(trigger,confirm){assert.equal(trigger,f.play);prompts.push(confirm);}},
      apiUrl:path=>path,apiFetch:async (path,options)=>{requests.push([path,JSON.parse(options.body)]);return {ok:true,json:async()=>({attempt:{attemptId:'same-bonus'}})};},
      cities:[{id:'dallas',status:'available'}],citySelector:{hidden:false},enterCity:async()=>{},
      journeyMissionSlot:id=>{assert.equal(id,'journey-dallas-coin-hunt-01');return {};},missionTimePreset:()=> 'Day',
    });
    vm.runInContext(compiled,context);await context.playJourneyMission();
    assert.equal(prompts.length,0,'a first play needs no warning');
    assert.deepEqual(requests,[['/api/journey/dallas/mission-coin-hunt-01/launch',{bonusSlotId:stage.id}]]);
    assert.equal(context.journeyAttemptMission,'mission-coin-hunt-01');
    requests.length=0;
    f.journey.setProgress({[stage.id]:{eligible:true,completed:true,coinsCollected:0}});
    await context.playJourneyMission();
    assert.equal(prompts.length,1,'warn even after a zero-credit first play');
    assert.equal(requests.length,0,'dismissing the warning cannot start a round');
    await context.playJourneyMission();
    assert.equal(prompts.length,2);
    prompts[1]();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(prompts.length,2,'confirmation does not prompt again');
    assert.deepEqual(requests,[['/api/journey/dallas/mission-coin-hunt-01/launch',{bonusSlotId:stage.id}]]);
  }
});

test('Plane Battles, every playable Territory mission, and every bonus intro share the bottom summary',()=>{
  const source=readFileSync(new URL('../../client/src/main.ts',import.meta.url),'utf8');
  const styles=readFileSync(new URL('../../client/src/style.css',import.meta.url),'utf8');
  const ast=ts.createSourceFile('main.ts',source,ts.ScriptTarget.Latest,true);
  const render=ast.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==='renderMissionIntroSummary');
  const title=new Element();
  const context=vm.createContext({journeyAttempt:null,journeyCategorySlot:id=>missionJourneyStages.find(stage=>stage.id===id),
    missionJourneyDetails,flightLaunchTitle:title,document:{createElement:tag=>new Element(tag)}});
  vm.runInContext(ts.transpileModule(render.getText(ast),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,context);
  const battles=missionJourneyStages.filter(stage=>stage.categoryId==='plane-battles'&&stage.kind==='main');
  assert.equal(battles.length,5);
  for(const stage of battles){
    context.journeyAttempt={missionId:stage.missionId};context.renderMissionIntroSummary();
    const detail=missionJourneyDetails.find(mission=>mission.id===stage.missionId);
    assert.ok(title.classList.contains('is-mission-intro-summary'));
    assert.equal(title.children[0].tag,'strong');assert.equal(title.children[0].textContent,detail.title);
    assert.deepEqual(title.children.slice(1).map(line=>line.textContent),detail.description.split('\n'));
  }
  const territories=missionJourneyStages.filter(stage=>stage.categoryId==='territory-missions'&&stage.kind==='main'&&stage.implementation==='playable');
  assert.equal(territories.length,5);
  for(const stage of territories){
    context.journeyAttempt={missionId:stage.missionId};context.renderMissionIntroSummary();
    const detail=missionJourneyDetails.find(mission=>mission.id===stage.missionId);
    assert.ok(title.classList.contains('is-mission-intro-summary'));
    assert.equal(title.children[0].textContent,detail.title);
    assert.deepEqual(title.children.slice(1).map(line=>line.textContent),detail.description.split('\n'));
    const heading=title.children[0];context.renderMissionIntroSummary();assert.equal(title.children[0],heading,'unchanged frames reuse the summary');
  }
  context.journeyAttempt={missionId:'journey-dallas-territory-hold-01'};
  const briefing='LAS COLINAS · BLUEJAY GUARDIAN\nCapture all 3 TERRITORIES\nHold all 3 together for 30 seconds';
  context.renderMissionIntroSummary(briefing);
  assert.deepEqual(title.children.slice(1).map(line=>line.textContent),briefing.split('\n'));
  assert.match(source,/renderMissionIntroSummary\(missionCaptureIntroPath.sequence \? text : undefined\)/,'capture frames keep the shared summary');
  for(const missionId of ['journey-dallas-sharpshooter-01']){
    title.textContent='original intro';context.journeyAttempt={missionId};context.renderMissionIntroSummary();
    assert.equal(title.textContent,'original intro');assert.ok(!title.classList.contains('is-mission-intro-summary'));
  }
  const bonuses=missionJourneyStages.filter(stage=>stage.kind==='bonus');
  assert.equal(bonuses.length,5);
  let expected;
  for(const stage of bonuses){
    context.journeyAttempt={missionId:stage.id};context.renderMissionIntroSummary();
    assert.ok(title.classList.contains('is-mission-intro-summary'));
    const rendered=title.children.map(node=>[node.tag,node.textContent]);
    assert.equal(rendered[0][1],'COIN HUNT');
    assert.equal(rendered[1][1],'Collect as many COINS as possible before time ends');
    if(expected)assert.deepEqual(rendered,expected);else expected=rendered;
    assert.equal(stage.missionId,'journey-dallas-coin-hunt-01');
  }
  const coinFrame=source.slice(source.indexOf('  if(missionCoinHuntIntro && journeyAttempt?.coinHunt){'),source.indexOf('  if (missionSharpshooterIntro) {',source.indexOf('  if(missionCoinHuntIntro && journeyAttempt?.coinHunt){')));
  assert.doesNotMatch(coinFrame,/replaceChildren|textContent/,'bonus frames cannot replace the shared heading with legacy text');
  assert.match(styles,/\.sharpshooter-overview-heading,\s*#game-root \.flight-launch-title\.is-mission-intro-summary\s*\{/);
  assert.match(source,/missionNumber === 15 && !flightLaunchTitle.classList.contains\('is-mission-intro-summary'\)/);
});
