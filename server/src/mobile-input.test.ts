import assert from'node:assert/strict';import{readFileSync}from'node:fs';import test from'node:test';
import{joystickInput,joystickKnobPosition,joystickTenEdgeInput,mobileControlStyle,mobileIdleBrakeRequested,normalizeGraphicsQuality,normalizeTouchMode,pinchZoomFactor,resolvedGraphicsQuality,mobileThrottleSelection,mobileThrottleStops,throttleLeverState,touchControlsEnabled}from'../../shared/mobile-input-rules.mjs';
import{MOBILE_BANK_CAP,MOBILE_BANK_STRONG_TARGET,MOBILE_STICK_X_SMOOTH_SECONDS,MOBILE_STICK_Y_SMOOTH_SECONDS,mobileBankTarget,smoothMobileSteering,stepMobileBank,throttleSpeedTarget,throttleTargetDeceleration}from'../../shared/flight-control-rules.mjs';
import{playerFlightEnvelope}from'../../shared/aircraft-flight-envelope.mjs';
import{AIM_ENVELOPE,stepAim}from'../../shared/protocol.mjs';
test('touch joystick keeps analog center, cardinal directions, dead zone, and smooth diagonals',()=>{assert.deepEqual(joystickInput(0,0),{x:0,y:0});assert.deepEqual(joystickInput(.1,-.1),{x:0,y:0});assert.deepEqual(joystickInput(.18,0),{x:0,y:0});assert.deepEqual(joystickInput(-1,0),{x:-1,y:0});assert.deepEqual(joystickInput(1,0),{x:1,y:0});assert.deepEqual(joystickInput(0,-1),{x:0,y:-1});assert.deepEqual(joystickInput(0,1),{x:0,y:1});const gentle=joystickInput(.3,0);const medium=joystickInput(.6,0);assert.ok(gentle.x>0&&gentle.x<medium.x&&medium.x<1);assert.ok(gentle.x<.08);const diagonal=joystickInput(1,-1);assert.ok(diagonal.x>0&&diagonal.y<0);assert.ok(diagonal.x<joystickInput(1,0).x*.65);assert.ok(Math.abs(diagonal.y)>.7);assert.ok(Math.hypot(diagonal.x,diagonal.y)<=1);});
test('joystick maps every ten-edge boundary face to full analog travel without direction snapping',()=>{const vertices=[[0,-1],[.5,-.8],[.9,-.36],[.9,.36],[.5,.8],[0,1],[-.5,.8],[-.9,.36],[-.9,-.36],[-.5,-.8]];for(let index=0;index<vertices.length;index+=1){const current=vertices[index],next=vertices[(index+1)%vertices.length],edgeMidpoint={x:(current[0]+next[0])/2,y:(current[1]+next[1])/2},input=joystickTenEdgeInput(edgeMidpoint.x,edgeMidpoint.y);assert.ok(Math.abs(Math.hypot(input.x,input.y)-1)<1e-12,`edge ${index+1} did not reach full travel`);assert.ok(Math.sign(input.x)===Math.sign(edgeMidpoint.x)&&Math.sign(input.y)===Math.sign(edgeMidpoint.y),`edge ${index+1} changed direction`);}assert.deepEqual(joystickTenEdgeInput(0,0),{x:0,y:0});assert.deepEqual(joystickTenEdgeInput(0,-2),{x:0,y:-1});assert.deepEqual(joystickTenEdgeInput(2,0),{x:1,y:0});const source=readFileSync(new URL('../../client/src/mobile-input.ts',import.meta.url),'utf8');assert.match(source,/rect\.width \* 0\.48[\s\S]*rect\.height \* 0\.48[\s\S]*joystickTenEdgeInput\(x, y\)[\s\S]*joystickInput\(tenEdgeInput\.x, tenEdgeInput\.y\)/);});
test('joystick knob stays centered and clamps smoothly to the matching ten-edge plate',()=>{assert.deepEqual(joystickKnobPosition(0,0),{x:0,y:0});assert.deepEqual(joystickKnobPosition(1,0),{x:27,y:0});assert.deepEqual(joystickKnobPosition(0,-1),{x:0,y:-30});const upperShoulder=joystickKnobPosition(.5,-.8);assert.ok(Math.abs(upperShoulder.x-15)<1e-12&&Math.abs(upperShoulder.y+24)<1e-12);const diagonal=joystickKnobPosition(1,1);assert.ok(Math.abs(diagonal.x-diagonal.y)<1e-12);assert.ok(diagonal.x<30&&diagonal.x>19);const partial=joystickKnobPosition(.25,-.5);assert.deepEqual(partial,{x:7.5,y:-15});});
test('mobile steering smooths horizontal input over 330ms and pitch over 240ms',()=>{
 assert.equal(MOBILE_STICK_X_SMOOTH_SECONDS,.33);assert.equal(MOBILE_STICK_Y_SMOOTH_SECONDS,.24);
 let current=smoothMobileSteering({x:0,y:0},{x:1,y:-1},.025);
 assert.ok(Math.abs(current.x-.025/.33)<1e-12&&Math.abs(current.y+.025/.24)<1e-12);
 for(let index=1;index<10;index++)current=smoothMobileSteering(current,{x:1,y:-1},.025);
 assert.equal(current.y,-1);assert.ok(current.x<1);
 for(let index=0;index<4;index++)current=smoothMobileSteering(current,{x:1,y:-1},.025);
 assert.equal(current.x,1);
});
test('mobile turn intent uses a 48-degree normal target, settles at the 70-degree cap, and levels on release',()=>{for(const type of ['trainer','privateJet','cargo','fighter']as const){const envelope=playerFlightEnvelope[type];let bank=0;for(let index=0;index<600;index+=1){bank=stepMobileBank(bank,1,1/60,envelope);assert.ok(Math.abs(bank)<=MOBILE_BANK_CAP+1e-12);}assert.ok(Math.abs(bank-MOBILE_BANK_CAP)<1e-6);const turnAuthority=Math.sin(bank)*envelope.bankTurn;assert.ok(turnAuthority>0);for(let index=0;index<600;index+=1)bank=stepMobileBank(bank,0,1/60,envelope);assert.ok(Math.abs(bank)<1e-6);}assert.ok(Math.abs(mobileBankTarget(.9)-MOBILE_BANK_STRONG_TARGET)<1e-12);assert.ok(Math.abs(MOBILE_BANK_STRONG_TARGET-48*Math.PI/180)<1e-12);});
test('aircraft retain distinct mobile bank response',()=>{const bankAfter=(type:'trainer'|'cargo'|'fighter')=>{let bank=0;for(let index=0;index<30;index+=1)bank=stepMobileBank(bank,1,1/60,playerFlightEnvelope[type]);return bank;};assert.ok(bankAfter('fighter')>bankAfter('trainer'));assert.ok(bankAfter('trainer')>bankAfter('cargo'));});
test('continuous throttle targets make medium and slow meaningful without an instant clamp',()=>{for(const type of ['trainer','privateJet','cargo','fighter']as const){const envelope=playerFlightEnvelope[type];const idle=throttleSpeedTarget(0,envelope),slow=throttleSpeedTarget(.2,envelope),medium=throttleSpeedTarget(.5,envelope),fast=throttleSpeedTarget(.8,envelope),maximum=throttleSpeedTarget(1,envelope);assert.ok(idle<slow&&slow<medium&&medium<fast&&fast<maximum);assert.ok(throttleSpeedTarget(.08,envelope)<=envelope.safeLandingSpeed*1.051);const start=envelope.maxSpeed*.9;const mediumDeceleration=throttleTargetDeceleration(start,.5,envelope);const slowDeceleration=throttleTargetDeceleration(start,.2,envelope);assert.ok(mediumDeceleration>0);assert.ok(slowDeceleration>=mediumDeceleration);
  // Both lever positions may first shed excess speed at the Cruise correction rate.
  const atCruise=throttleSpeedTarget(mobileThrottleStops[2],envelope);
  assert.ok(throttleTargetDeceleration(atCruise,.2,envelope)>throttleTargetDeceleration(atCruise,.5,envelope));
  const oneFrame=start-mediumDeceleration/60;assert.ok(oneFrame<start&&oneFrame>throttleSpeedTarget(.5,envelope));}});
test('FAST to MEDIUM produces measurable deceleration within 250ms for every aircraft',()=>{for(const type of ['trainer','privateJet','cargo','fighter']as const){const envelope=playerFlightEnvelope[type];const start=envelope.maxSpeed*.9;let speed=start;let elapsed=0;while(elapsed<.25&&speed>start-envelope.maxSpeed*.01){speed-=throttleTargetDeceleration(speed,.5,envelope)/60;elapsed+=1/60;}assert.ok(speed<=start-envelope.maxSpeed*.01,`${type} did not slow perceptibly in ${elapsed}s`);assert.ok(speed>throttleSpeedTarget(.5,envelope));}});
test('Mammoth decelerates more heavily than Bluejay while Firehawk remains quickest',()=>{const ratio=.9;const medium=(type:'trainer'|'cargo'|'fighter')=>{const envelope=playerFlightEnvelope[type];return throttleTargetDeceleration(envelope.maxSpeed*ratio,.5,envelope)/envelope.maxSpeed;};assert.ok(medium('fighter')>medium('trainer'));assert.ok(medium('trainer')>medium('cargo'));});
test('speed lever has four fixed stops, reaches normal maximum and never activates Boost',()=>{
  for(const [position,index] of [[100,0],[200/3,1],[100/3,2],[0,3]]){
    const state=throttleLeverState(position,0,100);
    assert.equal(state.throttle,mobileThrottleStops[index]);assert.equal(state.boost,false);
    assert.ok(Math.abs(state.handlePercent-position)<1e-10);
  }
  assert.equal(throttleLeverState(-50,0,100).throttle,1);
  assert.equal(throttleLeverState(150,0,100).throttle,0);
  for(const envelope of Object.values(playerFlightEnvelope)){
    const speeds=mobileThrottleStops.map(throttle=>throttleSpeedTarget(throttle,envelope));
    assert.ok(speeds.every((speed,index)=>index===0||speed>speeds[index-1]));
    assert.equal(speeds[3],envelope.maxSpeed);
  }
});
test('speed detents resist boundary jitter and remain stable when selected again',()=>{
  const cruise=mobileThrottleStops[2];
  assert.equal(throttleLeverState(49,0,100,cruise).throttle,cruise);
  assert.equal(throttleLeverState(51,0,100,cruise).throttle,cruise);
  assert.equal(throttleLeverState(55,0,100,cruise).throttle,mobileThrottleStops[1]);
  for(const stop of mobileThrottleStops)assert.equal(mobileThrottleSelection(stop),stop);
  assert.equal(mobileThrottleSelection(Number.NaN),0);
});
test('mobile IDLE requests the existing airborne brake without affecting SLOW',()=>{assert.equal(mobileIdleBrakeRequested(undefined),false);assert.equal(mobileIdleBrakeRequested(.25),false);assert.equal(mobileIdleBrakeRequested(.081),false);assert.equal(mobileIdleBrakeRequested(.08),true);assert.equal(mobileIdleBrakeRequested(0),true);assert.equal(mobileIdleBrakeRequested(0,true),false);assert.equal(mobileIdleBrakeRequested(0,false),true);});
test('mobile markup contains one throttle lever and no obsolete speed or altitude buttons',()=>{const html=readFileSync(new URL('../../client/index.html',import.meta.url),'utf8');assert.equal(html.match(/data-touch-throttle/g)?.length,1);assert.match(html,/data-touch-control="throttle"/);assert.doesNotMatch(html,/data-hold="(?:throttleUp|throttleDown)"|data-touch-control="altitude"/);});
test('touch speed control separates Boost and exposes four clear settings',()=>{
 const html=readFileSync(new URL('../../client/index.html',import.meta.url),'utf8');
 assert.equal(html.match(/data-touch-boost/g)?.length,1);
 assert.match(html,/touch-throttle-medium" data-throttle-stop="2">CRUISE</);
 assert.match(html,/touch-throttle-idle" data-throttle-stop="0">IDLE</);
 assert.doesNotMatch(html,/touch-boost-zone|touch-boost-ready|VERY SLOW/);
 const css=readFileSync(new URL('../../client/src/style.css',import.meta.url),'utf8');
 assert.doesNotMatch(css,/touch-boost-ready-wave/);
});
test('touch aim continues to use the existing bounded aim step',()=>{const aim={x:0,y:0};for(let index=0;index<100;index+=1)stepAim(aim,{x:10,y:-10},1,AIM_ENVELOPE);assert.ok(Math.hypot(aim.x,aim.y)<=Math.tan(AIM_ENVELOPE)+Number.EPSILON);assert.ok(aim.x>0);assert.ok(aim.y<0);});
test('pinch zoom follows finger distance and clamps each update',()=>{assert.equal(pinchZoomFactor(100,0),1);assert.equal(pinchZoomFactor(100,200),.84);assert.equal(pinchZoomFactor(200,100),1.16);assert.equal(pinchZoomFactor(100,110),100/110);assert.equal(pinchZoomFactor(100,80),1.16);});
test('touch and quality settings reject unknown persisted values safely',()=>{assert.equal(normalizeTouchMode('on'),'on');assert.equal(normalizeTouchMode('bad'),'auto');assert.equal(normalizeGraphicsQuality('low'),'low');assert.equal(normalizeGraphicsQuality('bad'),'auto');});
test('every mobile Controls preference changes its supported behavior',()=>{
  assert.equal(touchControlsEnabled('off',true,true),false);
  assert.equal(touchControlsEnabled('on',false,false),true);
  assert.equal(touchControlsEnabled('auto',true,false),true);
  assert.equal(touchControlsEnabled('auto',false,true),true);
  assert.equal(touchControlsEnabled('auto',false,false),false);
  assert.deepEqual(mobileControlStyle(14,72,1),{left:'14%',top:'72%',scale:'1'});
  assert.deepEqual(mobileControlStyle(25,61,.85),{left:'25%',top:'61%',scale:'0.85'});
  const input=readFileSync(new URL('../../client/src/mobile-input.ts',import.meta.url),'utf8');
  const menu=readFileSync(new URL('../../client/src/pilot-menu.ts',import.meta.url),'utf8');
  assert.match(input,/supportsTouchControls\(\) \{ return matchMedia\('\(pointer: coarse\)'\)\.matches \|\| innerWidth <= 900; \}/);
  assert.match(input,/localStorage\.setItem\(LAYOUT_KEY, JSON\.stringify\(this\.layout\)\)/);
  assert.match(input,/mobileControlStyle\(fitted\.x, fitted\.y, fitted\.scale\)[\s\S]*--touch-left[\s\S]*--touch-top[\s\S]*--touch-scale/);
  assert.match(menu,/openControlLayoutEditor\(data.preferences.mobileLayout/);
  assert.doesNotMatch(menu,/JOYSTICK SENSITIVITY|JOYSTICK DEAD.?ZONE|INVERT (?:X|Y|PITCH|TURN)/i);
  const main=readFileSync(new URL('../../client/src/main.ts',import.meta.url),'utf8');
});
test('auto quality is balanced on coarse or narrow screens and high on desktop',()=>{assert.equal(resolvedGraphicsQuality('auto',false,false),'high');assert.equal(resolvedGraphicsQuality('auto',true,false),'balanced');assert.equal(resolvedGraphicsQuality('auto',false,true),'balanced');assert.equal(resolvedGraphicsQuality('low',false,false),'low');});

test('mobile radar stays available and shares the existing map action',()=>{
  const html=readFileSync(new URL('../../client/index.html',import.meta.url),'utf8');
  const main=readFileSync(new URL('../../client/src/main.ts',import.meta.url),'utf8');
  const css=readFileSync(new URL('../../client/src/style.css',import.meta.url),'utf8');
  assert.match(html,/id="radar-panel" role="button" tabindex="0"/);
  assert.match(main,/bindGameplayTap\(flightMapButtonElement, toggleWorldMapFromHud\);/);
  assert.match(main,/bindGameplayTap\(radarPanelElement, openTutorialMapFromRadar\);/);
  assert.match(main,/const toggleWorldMapFromHud = \(\) => \{[\s\S]*?if \(!worldMap\.isOpen\(\)\) \{\s*mobileInput\.reset\(\);\s*resetCameraPointers\(\);\s*\}\s*worldMap\.toggle\(\);/);
  assert.match(main,/if \(event\.code === menuBindings\.map\) \{\s*event\.preventDefault\(\);\s*toggleWorldMapFromHud\(\);/);
  assert.doesNotMatch(css,/\.touch-controls-active :is\([^)]*#radar-panel/);
  assert.match(css,/\.touch-controls-active #right-flight-stack\{[^}]*top:[^;}]+;right:max\(8px,env\(safe-area-inset-right\)\);width:124px;/);
  assert.match(css,/\.touch-controls-active #radar-panel\{[^}]*width:88px;/);
});

test('a captured joystick touch stays finite when the map hides the control', async () => {
  const { MobileInputControls } = await import('../../client/src/mobile-input.ts');
  const handlers = new Map<string, (event: PointerEvent) => void>();
  const captured = new Set<number>();
  let size = 100;
  const stick = {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: size, height: size }),
    addEventListener: (type: string, handler: (event: PointerEvent) => void) => handlers.set(type, handler),
    setPointerCapture: (id: number) => captured.add(id),
    hasPointerCapture: (id: number) => captured.has(id),
    releasePointerCapture: (id: number) => captured.delete(id),
    classList: { add() {}, remove() {} },
    style: { setProperty() {}, removeProperty() {} },
  };
  const controls = Object.assign(Object.create(MobileInputControls.prototype), {
    root: { hidden: false },
    steeringInput: { x: 0, y: 0 },
  }) as MobileInputControls;
  const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: new EventTarget() });
  try {
    (controls as unknown as { bindStick(element: typeof stick): void }).bindStick(stick);
    const move = (type: string, pointerId: number) => handlers.get(type)!({
      pointerId, clientX: 80, clientY: 35, preventDefault() {},
    } as PointerEvent);
    move('pointerdown', 1);
    assert.ok(controls.getSteeringInput().x > 0);
    assert.ok(captured.has(1));

    size = 0;
    move('pointermove', 1);
    const steering = controls.getSteeringInput();
    assert.deepEqual(steering, { x: 0, y: 0 });
    assert.deepEqual(smoothMobileSteering({ x: 0, y: 0 }, steering, 1 / 60), { x: 0, y: 0 });
    assert.equal(captured.size, 0);

    size = 100;
    move('pointerdown', 2);
    assert.ok(controls.getSteeringInput().x > 0);
  } finally {
    if (windowDescriptor) Object.defineProperty(globalThis, 'window', windowDescriptor);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});

test('default mobile controls fit the compact lower-right cluster in landscape', async () => {
  const { defaultLayout } = await import('../../client/src/mobile-input.ts');
  const { arrangeControls, controlsOverlap } = await import('../../client/src/control-layout-geometry.ts');
  const ids = Object.keys(defaultLayout) as Array<keyof typeof defaultLayout>;
  const area = { width: 852, height: 393, left: 55, right: 55, top: 60, bottom: 18 };
  const boxes = {
    stick: { width: 119, height: 119 }, throttle: { width: 82, height: 222 },
    fire: { width: 120, height: 120 }, radar: { width: 108, height: 108 },
  };
  const layout = arrangeControls(ids, defaultLayout, boxes, area);
  assert.ok(layout);
  assert.ok(Math.abs(layout.stick.x - 14.5) < 1e-9);
  assert.equal(layout.throttle.scale, 0.65);
  assert.equal(layout.radar.scale, 0.8);
  assert.ok(layout.throttle.x < layout.fire.x && layout.throttle.y > 70);
  for (const [index, control] of ids.entries()) {
    for (const other of ids.slice(index + 1)) {
      assert.equal(controlsOverlap(layout[control], boxes[control], layout[other], boxes[other], area), false);
    }
  }
});

test('untouched layouts adopt the new defaults while saved custom controls retain their positions', async () => {
  const { defaultLayout, preferredMobileControlLayout, resetPreferredMobileControlLayout } = await import('../../client/src/mobile-input.ts');
  const storage = new Map<string, string>();
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    },
  });
  try {
    const saved = { ...defaultLayout, throttle: { x: 75, y: 40, scale: 0.95 }, fire: { x: 72, y: 82, scale: 1 } };
    storage.set('airport-chaos-mobile-layout-v1', JSON.stringify(saved));
    assert.deepEqual(preferredMobileControlLayout(), defaultLayout);
    storage.set('airport-chaos-custom-controls-v1', 'true');
    assert.deepEqual(preferredMobileControlLayout(), saved);
    assert.deepEqual(resetPreferredMobileControlLayout(), defaultLayout);
    assert.deepEqual(preferredMobileControlLayout(), defaultLayout);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('mobile joystick renders one rounded ten-edge SVG base with distinct top and bottom sections',()=>{
  const html=readFileSync(new URL('../../client/index.html',import.meta.url),'utf8');
  const css=readFileSync(new URL('../../client/src/style.css',import.meta.url),'utf8');
  assert.match(html,/class="touch-stick-frame" viewBox="0 0 116 116"/);
  assert.match(html,/class="touch-stick-frame-outer" d="M60 2L84 11Q87 12 89 15L106 35Q108 37 108 41V75Q108 79 106 81L89 101Q87 104 84 105L60 114Q58 115 56 114L32 105Q29 104 27 101L10 81Q8 79 8 75V41Q8 37 10 35L27 15Q29 12 32 11L56 2Q58 1 60 2Z"/);
  assert.match(html,/class="touch-stick-frame-inner" d="M60 9L79 16Q82 17 84 20L98 38Q100 40 100 44V72Q100 76 98 78L84 96Q82 99 79 100L60 107Q58 108 56 107L37 100Q34 99 32 96L18 78Q16 76 16 72V44Q16 40 18 38L32 20Q34 17 37 16L56 9Q58 8 60 9Z"/);
  assert.match(css,/\.touch-stick-frame-outer\{[^}]*stroke:rgb\(173 237 255 \/ 72%\)/);
  assert.match(css,/\.touch-stick-frame-inner\{[^}]*fill:url\(#touch-stick-inset\)/);
  for(const direction of['up','right','down','left']){
    assert.match(html,new RegExp(`class="touch-stick-marker touch-stick-${direction}" aria-hidden="true"><\\/span>`));
    assert.match(css,new RegExp(`\\.touch-stick-${direction}\\{`));
  }
  assert.doesNotMatch(html,/touch-stick-(?:up-right|down-right|down-left|up-left)|>UP<|>RIGHT<|>DOWN<|>LEFT</);
  assert.doesNotMatch(css,/\.touch-stick(?:\{|::before|::after)[^}]*clip-path/);
  assert.match(css,/\.touch-stick i\{[^}]*width:44px;height:44px;[^}]*border-radius:50%/);
});

test('mobile joystick keeps independent multitouch ownership and resets on interruption or viewport change',()=>{
  const input=readFileSync(new URL('../../client/src/mobile-input.ts',import.meta.url),'utf8');
  assert.match(input,/private joystickPointer:[\s\S]*private throttlePointer:[\s\S]*private aimPointer:/);
  assert.match(input,/if \(this\.joystickPointer !== undefined\) return;[\s\S]*this\.joystickPointer = event\.pointerId;[\s\S]*setPointerCapture\(event\.pointerId\)/);
  assert.match(input,/private resetJoystick[\s\S]*this\.joystickPointer = undefined;[\s\S]*this\.steeringInput = \{ x: 0, y: 0 \};[\s\S]*removeProperty\('--touch-x'\);[\s\S]*removeProperty\('--touch-y'\)/);
  assert.match(input,/stick\.addEventListener\('pointerup', stop\)[\s\S]*pointercancel', stop[\s\S]*lostpointercapture[\s\S]*window\.addEventListener\('pointerup', stop, \{ capture: true \}\)/);
  assert.match(input,/window\.addEventListener\('blur', \(\) => this\.reset\(\)\)/);
  assert.match(input,/window\.addEventListener\('pagehide', \(\) => this\.reset\(\)\)/);
  assert.match(input,/window\.addEventListener\('resize', \(\) => \{\s*this\.reset\(\);\s*this\.refresh\(\)/);
  assert.match(input,/window\.addEventListener\('orientationchange',[\s\S]*this\.reset\(\);[\s\S]*this\.refresh\(\)/);
  assert.match(input,/if \(this\.joystickPointer !== event\.pointerId\) return;[\s\S]*this\.resetJoystick\(stick, event\.pointerId\)/);
});

test('mobile pilot menu protects active taps and uses a vertical content layout',()=>{
  const menu=readFileSync(new URL('../../client/src/pilot-menu.ts',import.meta.url),'utf8');
  const main=readFileSync(new URL('../../client/src/main.ts',import.meta.url),'utf8');
  const css=readFileSync(new URL('../../client/src/style.css',import.meta.url),'utf8');
  assert.match(menu,/this\.pointerActive = true;[\s\S]*window\.addEventListener\('pointerup', releasePointer/);
  assert.match(menu,/!this\.openState \|\| \(!force && \(this\.pointerActive \|\| this\.isActivelyScrolling\(\)\)\)/);
  assert.match(main,/message\.ok && pilotMenu\.isOpen\(\)\) pilotMenu\.close\(\)/);
  assert.match(css,/\.pilot-menu-navigation\{grid-area:navigation;display:flex;flex-direction:column;/);
});

test('all menus use automatic touch detection without a user mode override',()=>{
 const input=readFileSync(new URL('../../client/src/mobile-input.ts',import.meta.url),'utf8');
 const menu=readFileSync(new URL('../../client/src/pilot-menu.ts',import.meta.url),'utf8');
 const hub=readFileSync(new URL('../../client/src/bootstrap.ts',import.meta.url),'utf8');
 assert.match(input,/touchControlsEnabled\('auto', matchMedia/);
 assert.doesNotMatch(input,/TOUCH_KEY|preferredTouchMode|persistTouchMode|this\.mode/);
 assert.doesNotMatch(menu,/setTouchMode|touchMode|TURN TOUCH CONTROLS OFF|settingsChoice\('TOUCH CONTROLS'|selectRow\('TOUCH CONTROLS'/);
 assert.doesNotMatch(hub,/setTouchMode|hubTouchMode/);
 assert.match(menu,/CUSTOMIZE/);
});
