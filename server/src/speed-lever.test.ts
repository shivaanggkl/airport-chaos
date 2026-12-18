import assert from 'node:assert/strict';
import test from 'node:test';
import { bindGameplayTap } from '../../client/src/gameplay-tap.ts';
import { MobileInputControls } from '../../client/src/mobile-input.ts';
import { mobileThrottleStops } from '../../shared/mobile-input-rules.mjs';

class ControlElement {
  dataset: Record<string,string> = {};
  textContent = '';
  handlers = new Map<string, ((event: any) => void)[]>();
  captures = new Set<number>();
  classes = new Set<string>();
  classList = {
    contains: (name: string) => this.classes.has(name),
    add: (...names: string[]) => names.forEach(name => this.classes.add(name)),
    remove: (...names: string[]) => names.forEach(name => this.classes.delete(name)),
    toggle: (name: string, active: boolean) => active ? this.classes.add(name) : this.classes.delete(name),
  };
  style = { setProperty() {}, removeProperty() {} };
  addEventListener(type: string, handler: (event: any) => void) {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), handler]);
  }
  setAttribute() {}
  setPointerCapture(id: number) { this.captures.add(id); }
  hasPointerCapture(id: number) { return this.captures.has(id); }
  releasePointerCapture(id: number) { this.captures.delete(id); }
  getBoundingClientRect() { return {top:100,height:120,bottom:220,left:100,right:220,width:120}; }
  matches() { return false; }
  closest() { return null; }
  fire(type: string, values = {}) {
    const event = {pointerId:1,clientX:140,clientY:140,target:this,preventDefault() {},...values};
    for (const handler of this.handlers.get(type) ?? []) handler(event);
  }
}

function fixture(t: any) {
  const previousWindow = globalThis.window;
  const windowEvents = new ControlElement();
  Object.defineProperty(globalThis, 'window', {configurable:true,value:windowEvents});
  t.after(() => Object.defineProperty(globalThis, 'window', {configurable:true,value:previousWindow}));
  const lever = new ControlElement(), boost = new ControlElement(), fire = new ControlElement(), stick = new ControlElement();
  const actions: [string,boolean][] = [], selections: number[] = [];
  // Exercise the production event handlers without starting unrelated flight/render systems.
  const controls = Object.create(MobileInputControls.prototype) as any;
  Object.assign(controls, {
    root: {hidden:false,querySelector:(selector: string) => selector==='[data-touch-throttle]' ? lever : null,
      querySelectorAll:() => [boost]},
    aimTarget:new ControlElement(),boostButton:boost,active:new Set(),holdPointers:new Map(),steeringInput:{x:0,y:0},
    throttleTarget:mobileThrottleStops[2],setAction:(action: string,active: boolean) => actions.push([action,active]),
    onThrottleInput:(value: number) => selections.push(value),
  });
  controls.renderThrottle(controls.throttleTarget);
  controls.bindThrottle(lever); controls.bindBoost(boost);
  controls.bindHold(fire, 'fire'); controls.bindStick(stick);
  return {controls,lever,boost,fire,stick,actions,selections,windowEvents};
}

test('grabbing the handle preserves speed, dragging selects a stop, and release holds it', t => {
  const f=fixture(t);
  f.lever.fire('pointerdown',{clientY:145});
  assert.deepEqual(f.selections,[]);
  f.lever.fire('pointermove',{clientY:146});
  assert.equal(f.controls.getThrottleTarget(),mobileThrottleStops[2]);
  f.lever.fire('pointermove',{clientY:105});
  assert.equal(f.controls.getThrottleTarget(),1);
  f.windowEvents.fire('pointerup');
  assert.equal(f.controls.getThrottleTarget(),1);
  assert.equal(f.controls.throttlePointer,undefined);
  assert.deepEqual(f.actions,[],'the speed track never activates Boost');
});

test('Boost preserves the selected setting on release, depletion and cancellation', t => {
  const f=fixture(t), selected=f.controls.getThrottleTarget();
  f.boost.fire('pointerdown',{pointerId:2});
  assert.deepEqual(f.actions.at(-1),['boost',true]);
  assert.equal(f.controls.getThrottleTarget(),selected);
  f.boost.fire('pointerup',{pointerId:3});
  assert.equal(f.controls.active.has('boost'),true,'a second finger cannot release the held button');
  f.controls.syncFlightState(selected,0,false);
  assert.equal(f.controls.active.has('boost'),false);
  assert.equal(f.controls.getThrottleTarget(),selected);
  f.controls.syncFlightState(selected,20,false);
  assert.equal(f.controls.active.has('boost'),false,'recharging cannot restart a depleted held burst');
  f.windowEvents.fire('pointerup',{pointerId:2});
  f.boost.fire('pointerdown',{pointerId:4});
  assert.equal(f.controls.active.has('boost'),true);
  f.boost.fire('pointercancel',{pointerId:4});
  assert.equal(f.controls.active.has('boost'),false);
  assert.equal(f.controls.getThrottleTarget(),selected);
  assert.deepEqual(f.selections,[],'Boost never submits a different throttle target');
});

test('lever and Boost support independent fingers and reset clears a held burst', t => {
  const f=fixture(t);
  f.boost.fire('pointerdown',{pointerId:2});
  f.lever.fire('pointerdown',{pointerId:1,clientY:220});
  assert.equal(f.controls.getThrottleTarget(),0);
  assert.equal(f.controls.active.has('boost'),true);
  f.lever.fire('pointerup',{pointerId:1});
  assert.equal(f.controls.active.has('boost'),true);
  f.controls.reset();
  assert.equal(f.controls.active.has('boost'),false);
  assert.equal(f.controls.boostPointer,undefined);
  assert.equal(f.boost.captures.size,0);
  assert.equal(f.controls.getThrottleTarget(),0,'pause/reset preserves the selected speed setting');
});

test('steering, Fire, speed, Boost, and a nonprimary HUD tap keep independent touches', t => {
  const f = fixture(t);
  const hud = new ControlElement();
  let activations = 0;
  bindGameplayTap(hud as unknown as HTMLElement, () => { activations++; });
  f.stick.fire('pointerdown', { pointerId: 1, clientX: 185, clientY: 130 });
  f.fire.fire('pointerdown', { pointerId: 2 });
  f.boost.fire('pointerdown', { pointerId: 3 });
  f.lever.fire('pointerdown', { pointerId: 4, clientY: 103 });
  hud.fire('pointerdown', { pointerId: 5, pointerType: 'touch', isPrimary: false, clientX: 140 });
  hud.fire('pointerup', { pointerId: 5, pointerType: 'touch', isPrimary: false, clientX: 140 });
  hud.fire('click', { detail: 1, pointerType: 'touch' });
  assert.equal(activations, 1);
  assert.notEqual(f.controls.getSteeringInput().x, 0);
  assert.equal(f.controls.getThrottleTarget(), 1);
  assert.ok(f.controls.isActionHeld('fire'));
  assert.ok(f.controls.isActionHeld('boost'));
  f.windowEvents.fire('pointerup', { pointerId: 4 });
  f.fire.fire('pointerdown', { pointerId: 6 });
  f.windowEvents.fire('pointerup', { pointerId: 2 });
  assert.ok(f.controls.isActionHeld('fire'), 'the remaining Fire touch keeps firing');
  f.windowEvents.fire('pointercancel', { pointerId: 6 });
  assert.equal(f.controls.isActionHeld('fire'), false);
  assert.ok(f.controls.isActionHeld('boost'));
  f.controls.reset();
  assert.equal(f.controls.isActionHeld('boost'), false);
  assert.deepEqual(f.controls.getSteeringInput(), { x: 0, y: 0 });
});

test('a HUD tap opens a menu without also clicking Back under the finger, including repeated taps', t => {
  fixture(t);
  const hud = new ControlElement();
  let opens = 0;
  bindGameplayTap(hud as unknown as HTMLElement, () => { opens++; });
  for (const pointerId of [1, 2]) {
    hud.fire('pointerdown', { pointerId, pointerType: 'touch' });
    hud.fire('pointerup', { pointerId, pointerType: 'touch' });
    let cancelled = false;
    hud.fire('touchend', { cancelable: true, preventDefault() { cancelled = true; } });
    assert.ok(cancelled, 'prevent the browser from synthesizing a click on the newly opened overlay');
    assert.equal(opens, pointerId, 'each real tap must still open the menu once');
  }
});

test('HUD taps ignore drags and cancellations and preserve keyboard and mouse clicks', t => {
  fixture(t);
  const hud = new ControlElement();
  let activations = 0;
  bindGameplayTap(hud as unknown as HTMLElement, () => { activations++; });
  hud.fire('pointerdown', { pointerId: 1, pointerType: 'touch' });
  hud.fire('pointerup', { pointerId: 2, pointerType: 'touch', clientX: 140 });
  hud.fire('pointerup', { pointerId: 1, pointerType: 'touch', clientX: 175 });
  hud.fire('click', { detail: 1, pointerType: 'touch' });
  assert.equal(activations, 0);
  hud.fire('pointerdown', { pointerId: 3, pointerType: 'touch' });
  hud.fire('pointercancel', { pointerId: 3 });
  hud.fire('pointerup', { pointerId: 3, pointerType: 'touch', clientX: 140 });
  assert.equal(activations, 0);
  hud.fire('click', { detail: 0 });
  hud.fire('pointerdown', { pointerId: 4, pointerType: 'mouse' });
  hud.fire('click', { detail: 1 });
  assert.equal(activations, 2);
});
