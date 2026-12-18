import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
import * as controls from '../../shared/flight-control-rules.mjs';
import {mobileIdleBrakeRequested} from '../../shared/mobile-input-rules.mjs';
import {aircraftDefinitions} from '../../client/src/aircraft.js';
import {MPH_PER_METER_PER_SECOND as mph} from '../../shared/aircraft-flight-envelope.mjs';
import {validateClientTransform} from './transform-validation.js';
import {boostJitterAllowance, validateBoost} from './boost-validation.js';
const source=readFileSync(new URL('../../client/src/main.ts',import.meta.url),'utf8');
const ast=ts.createSourceFile('main.ts',source,ts.ScriptTarget.Latest,true),fn=ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='updateFlight');
const code=ts.transpileModule(fn.getText(ast).replaceAll('import.meta.env.DEV','false'),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
export function flight(type,mobile=false){
 const airplane=new THREE.Group(),currentAircraft=aircraftDefinitions[type],heldActions=new Set(mobile?[]:['throttleUp']);airplane.position.set(0,527,3900);
 const no=()=>{},fail=()=>assert.fail(`${type}: unexpected takeoff crash/landing`);
 const ctx=vm.createContext({...controls,THREE,mobileIdleBrakeRequested,audioManager:{playRegisteredEvent:no},airplane,currentAircraft,aircraftType:type,velocity:new THREE.Vector3(),forward:new THREE.Vector3(),liftDirection:new THREE.Vector3(),sideSlip:new THREE.Vector3(),heldActions,throttle:0,currentSpeed:0,verticalSpeed:0,heading:0,pitch:0,roll:0,onGround:true,crashed:false,portalInTransit:false,guidedTutorialActive:false,activeWeatherZone:undefined,cityEvent:undefined,combatLockState:'NONE',speedBrakeStrength:0,boostActive:false,boostMeter:100,boostInputMs:0,boostVisualStrength:0,smoothedTouchSteering:{x:0,y:0},yawControlStrength:0,bankControlStrength:0,pitchControlStrength:0,takeoffThrustBlend:1,takeoffRollMeters:0,resetRegionsOnNextTakeoff:false,cameraShakeTime:0,landedFeedbackTime:0,speedBonus:0,flightState:'TAXI',landingStatus:{},performance:{now:()=>0},groundPlaneY:()=>527,getLandingAssistAirport:()=>null,getAirportAtPosition:()=>({id:'dfw',heading:0}),updateLocalWeather:no,updateAirborneProgress:no,hitsWorldObstacle:()=>false,beginCrashPresentation:fail,endRun:fail,evaluateLanding:fail,setFlightState:no,beginFlightRecap:no,handleContractTakeoff:no,contextualHints:{trigger:no},mobileInput:{getThrottleTarget:()=>mobile?1:undefined,getSteeringInput:()=>({x:0,y:mobile&&ctx.currentSpeed>=currentAircraft.takeoffSpeed*.8?-1:0}),getPitchInverted:()=>false},moveToward:(x,y,d)=>x<y?Math.min(y,x+d):Math.max(y,x-d),smoothstep01:x=>x*x*(3-2*x)});
 vm.runInContext(code,ctx);return ctx;
}

test('the server accepts real boost holds, taps and coasting through jitter and skipped packets', () => {
 const start = source.indexOf('    const travelSpeed = velocity.length()');
 const end = source.indexOf('    if (!portalInTransit && !guidedTutorialActive', start);
 const step = new vm.Script(`function frame(delta) { ${source.slice(start, end)} }`);
 for (const type of ['trainer','privateJet','fighter']) {
  const c = flight(type, true), e = c.currentAircraft;
  c.onGround = false;
  c.airplane.position.set(0, 4000, 0);
  c.currentSpeed = e.maxSpeed;
  c.velocity.z = -c.currentSpeed;
  c.throttle = 1;
  c.mobileInput.getSteeringInput = () => ({ x: 0, y: 0 });
  step.runInContext(c);
  let reserve, lastAt = 0, lastInput = 0;
  const last = c.airplane.position.clone(), jitter = [15,-15,0,10,-5,5,-10];
  for (let i = 0; i < 150; i++) {
   for (let frame = 0; frame < 3; frame++) {
    if (i < 47 || (i >= 80 && i < 120 && frame === 0) || i >= 130) c.heldActions.add('boost');
    else c.heldActions.delete('boost');
    c.frame(1 / 30);
   }
   const at = (i + 1) * 100 + jitter[i % jitter.length], dt = at - lastAt;
   const position = c.airplane.position;
   // Skip one packet intentionally. The next accepted sample must cover
   // all elapsed flight and all taps since then.
   if (i === 98) continue;
   assert.ok(validateClientTransform(last, position, dt, e, boostJitterAllowance(e, dt)).accepted,
     type + ' transform skipped at packet ' + i);
   const input = Math.round(c.boostInputMs);
   reserve = validateBoost(reserve, e, dt, position.distanceTo(last), c.boostActive, input - lastInput);
   assert.ok(reserve, type + ' legal movement rejected at packet ' + i);
   assert.ok(Math.abs(c.boostMeter - reserve.charge) < 2, type + ' charge drift at packet ' + i);
   lastAt = at;
   lastInput = input;
   last.copy(position);
  }
  assert.ok(lastAt > 14_700, type + ' movement stalled');
 }
});

test('the actual airborne update delivers distinct FAST, boost and Cruise transitions', () => {
 const start = source.indexOf('    const travelSpeed = velocity.length()');
 const end = source.indexOf('    if (!portalInTransit && !guidedTutorialActive', start);
 const step = new vm.Script(`function frame(delta) { ${source.slice(start, end)} return flightSteps; }`);
 const cruise = controls.cruiseThrottleStops[2];
 for (const [type, fast5, burst2, brakeTime] of [
  ['trainer', 3291, 3718, 4.06], ['privateJet', 4287, 4598, 3.33], ['fighter', 7203, 8422, 2.72],
 ]) {
  const launch = (gear, speed = 650) => {
   const c = flight(type, true);
   c.onGround = false;
   c.airplane.position.set(0, 4000, 0);
   c.currentSpeed = speed;
   c.velocity.z = -speed;
   c.throttle = speed === 650 ? cruise : 1;
   c.mobileInput.getThrottleTarget = () => gear;
   c.mobileInput.getSteeringInput = () => ({ x: 0, y: 0 });
   step.runInContext(c);
   return c;
  };
  const fast = launch(1), burst = launch(cruise), brake = launch(cruise, aircraftDefinitions[type].maxSpeed);
  burst.heldActions.add('boost');
  for (let i = 0; i < 5 * 60; i++) {
   fast.frame(1 / 60);
   if (i < 2 * 60) burst.frame(1 / 60);
  }
  assert.ok(Math.abs(fast.currentSpeed * mph - fast5) < 2, type + ' five seconds at FAST');
  assert.ok(Math.abs(burst.currentSpeed * mph - burst2) < 2, type + ' two seconds of boost');
  const threshold = 1.1 * controls.throttleSpeedTarget(cruise, brake.currentAircraft);
  let frames = 0;
  while (brake.currentSpeed > threshold && frames < 5 * 60) { brake.frame(1 / 60); frames++; }
  assert.ok(Math.abs(frames / 60 - brakeTime) < 0.04, type + ' FAST to Cruise');
  if (type !== 'fighter') continue;
  for (const [fps, steps] of [[20,39],[30,26],[60,13]]) {
   const e = aircraftDefinitions.fighter;
   const peak = launch(1, e.maxSpeed * e.boostMaxSpeed);
   peak.heldActions.add('boost');
   peak.boostVisualStrength = 1;
   const previous = peak.airplane.position.clone();
   peak.hitsWorldObstacle = () => {
    assert.ok(peak.airplane.position.distanceTo(previous) <= 8);
    previous.copy(peak.airplane.position);
    return false;
   };
   assert.equal(peak.frame(1 / fps), steps);
  }
 }
});

test('all four aircraft accelerate, rotate and lift off without an injected velocity jump at 30/60/120 FPS',t=>{
 for(const type of Object.keys(aircraftDefinitions))for(const fps of [30,60,120])for(const mobile of [false,true]){
  const c=flight(type,mobile),dt=1/fps;let time=0,liftoff,previousSpeed=0,maxEarlyAcceleration=0;
  while(time<30&&(liftoff===undefined||time<liftoff+6)){
   if(!mobile&&c.currentSpeed>=c.currentAircraft.takeoffSpeed*.8)c.heldActions.add('pitchUp');
   const before=c.airplane.position.clone(),wasGround=c.onGround;
   c.updateFlight(dt);time+=dt;
   assert.equal(validateClientTransform(before,c.airplane.position,dt*1000,c.currentAircraft).accepted,true);
   if(wasGround&&!c.onGround){
    liftoff=time;assert.equal(c.velocity.y,0,'wheel release must not inject vertical speed');
    assert(Math.abs(c.velocity.length()-c.currentSpeed)<1e-8,'wheel release retains the runway speed');
    assert.equal(c.airplane.position.y,527);assert(c.takeoffRollMeters>=c.currentAircraft.minimumTakeoffRoll);
    assert(c.currentSpeed>=controls.runwayRotationSpeed(c.currentAircraft),'rotation needs a developed runway roll');
   }
   if(liftoff!==undefined&&time-liftoff<.5)maxEarlyAcceleration=Math.max(maxEarlyAcceleration,(c.currentSpeed-previousSpeed)/dt);
   previousSpeed=c.currentSpeed;
  }
  assert(liftoff!==undefined&&liftoff<20,`${type}: timely liftoff`);assert(c.airplane.position.y>532,`${type}: lift raises the aircraft`);
  assert(maxEarlyAcceleration<c.currentAircraft.groundAcceleration*controls.runwayPowerScale(1)*1.5,`${type}: smooth first half-second`);
  if(fps===60&&!mobile)t.diagnostic(`${type}: liftoff ${liftoff.toFixed(2)}s; rotation minimum ${controls.runwayRotationSpeed(c.currentAircraft).toFixed(1)}m/s; height after 6s ${(c.airplane.position.y-527).toFixed(1)}m`);
 }
});

test('full runway power continues accelerating above the old ground cap, while braking and no-input taxi remain controlled',()=>{
 for(const [type,oldCap]of Object.entries({trainer:75,privateJet:95,cargo:90,fighter:125})){
  const c=flight(type),dt=1/60;
  for(let i=0;i<15/dt;i++)c.updateFlight(dt);
  assert(c.onGround);assert(c.currentSpeed>oldCap);assert(c.currentSpeed<=c.currentAircraft.groundMaxSpeed*controls.runwayPowerScale(1));
  assert(c.currentSpeed>c.currentAircraft.groundMaxSpeed,'full power must build beyond the previous flat runway cap');
  c.heldActions.delete('throttleUp');c.heldActions.add('throttleDown');
  const stopSeconds=c.currentSpeed/(c.currentAircraft.groundDrag*2.6)+1;
  for(let i=0;i<stopSeconds/dt;i++)c.updateFlight(dt);
  assert(Math.abs(c.currentSpeed)<=10,'braking stops forward motion before slow reverse');
  c.heldActions.clear();for(let i=0;i<2/dt;i++)c.updateFlight(dt);assert.equal(c.currentSpeed,0);
 }
});

test('airborne turns ease in, reverse through level, and settle symmetrically', () => {
 for (const type of Object.keys(aircraftDefinitions)) for (const hz of [30, 60, 120]) for (const touch of [false, true]) {
  const dt = 1 / hz;
  function simulate(direction) {
   const c = flight(type);
   c.heldActions.clear();
   c.onGround = false;
   c.airplane.position.y += 4000;
   c.throttle = 0.6;
   c.currentSpeed = c.currentAircraft.maxSpeed * 0.5;
   c.velocity.z = -c.currentSpeed;
   let input = 0;
   c.mobileInput.getSteeringInput = () => ({ x: touch ? -input : 0, y: 0 });
   function command(value) {
    input = value;
    c.heldActions.clear();
    if (!touch && value !== 0) c.heldActions.add(value > 0 ? 'yawLeft' : 'yawRight');
   }
   const trace = [];
   function step() {
    const previousHeading = c.heading;
    c.updateFlight(dt);
    const yaw = c.heading - previousHeading;
    if (!touch) {
     assert.ok(yaw * c.roll >= -1e-9, `${type}: nose turned against the bank`);
     assert.ok(Math.abs(yaw) / dt < 75 * Math.PI / 180, `${type}: keyboard turn too sharp`);
    }
    trace.push([c.roll, yaw]);
   }
   command(direction);
   step();
   const firstBank = Math.abs(c.roll);
   for (let frame = 1; frame < 3 * hz; frame++) step();
   const immediateBank = controls.stepCoordinatedBank(0, 0.9, dt, c.currentAircraft);
   if (!touch) assert.ok(firstBank < immediateBank * 0.9, `${type}: bank snapped in`);
   assert.ok(c.roll * direction > 0.6, `${type}: turn never established`);
   command(-direction);
   for (let frame = 0; frame < 5 * hz; frame++) step();
   assert.ok(c.roll * direction < -0.6, `${type}: reversal never established`);
   command(0);
   for (let frame = 0; frame < 6 * hz; frame++) step();
   assert.ok(Math.abs(c.roll) < 0.01, `${type}: turn did not level out`);
   return trace;
  }
  const left = simulate(1), right = simulate(-1);
  for (let frame = 0; frame < left.length; frame++) {
   assert.ok(Math.abs(left[frame][0] + right[frame][0]) < 1e-8, `${type}: left and right bank diverged`);
   assert.ok(Math.abs(left[frame][1] + right[frame][1]) < 1e-8, `${type}: left and right yaw diverged`);
  }
 }
});


test('runway lever retains slow taxi, builds high-power speed, and keeps no-pitch rolls grounded',()=>{
 for(const type of Object.keys(aircraftDefinitions)){
  for(const throttle of [0,.08,controls.cruiseThrottleStops[1],controls.cruiseThrottleStops[2],controls.cruiseThrottleStops[3],1]){
   const c=flight(type);c.heldActions.clear();c.throttle=throttle;
   for(let i=0;i<1800;i++)c.updateFlight(1/60);
   assert(c.onGround,'speed alone must never auto-launch');
   const scale=controls.runwayPowerScale(throttle);
   assert(Math.abs(c.currentSpeed-throttle*c.currentAircraft.groundMaxSpeed*scale)<1e-6);
   if(throttle<=controls.cruiseThrottleStops[1])assert.equal(scale,1,'taxi and landing rollout target unchanged');
  }
 }
});
