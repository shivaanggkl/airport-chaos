import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { AudioManager } from '../../client/src/audio-manager.js';
import { gameplayMix, registeredGain } from '../../client/src/audio-mix.js';
import { storyCues, gameplayStoryHandoff } from '../../client/src/story-audio.js';
import { AudioBufferCache } from '../../client/src/audio-buffer-cache.js';
import { audioClips } from '../../client/src/audio-clips.js';
import { audioAssets, audioEvents, audioTimelines, preferredAudioFormats } from '../../client/src/audio-registry.js';

function fixture(t: TestContext, options: {
  status?: number;
  location?: {protocol:string;hostname:string};
  empty?: boolean;
  rejectDecode?: (codec: number) => boolean;
  oggOnly?: boolean;
} = {}) {
  const urls: string[] = [];
  const payloads = new WeakMap<ArrayBuffer, (typeof audioAssets)[string]>();
  let decodes = 0, concurrent = 0, maximum = 0;
  const sources: any[] = [];
  const param = () => ({
    value: 0, setValueAtTime(value: number) { this.value = value; },
    setTargetAtTime(value: number) { this.value = value; },
    exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {},
  });
  const node = () => ({ connect() {}, disconnect() {} });
  const gain = () => ({ ...node(), gain: param() });
  const nextSource = () => {
    const source = { ...node(), started: false, ended: false, playbackRate: param(), frequency: param(),
      onended: undefined as (() => void) | undefined,
      start() { this.started = true; },
      stop(when?: number) { if (when === undefined) this.finish(); },
      finish() { this.ended = true; this.onended?.(); } };
    sources.push(source);
    return source;
  };
  const context = {
    state: 'running', currentTime: 1, sampleRate: 48_000, createGain: gain,
    createStereoPanner: () => ({ ...node(), pan: param() }),
    createBufferSource: nextSource, createOscillator: nextSource, createBiquadFilter: node,
    decodeAudioData: async (buffer: ArrayBuffer) => {
      concurrent++;
      maximum = Math.max(maximum, concurrent);
      decodes++;
      await Promise.resolve();
      concurrent--;
      if (options.rejectDecode?.(new Uint8Array(buffer)[0])) throw Error('unsupported codec');
      const asset = payloads.get(buffer)!;
      return { duration: asset.seconds, length: Math.round(asset.seconds * 48000), numberOfChannels: asset.channels };
    },
  };
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    urls.push(url);
    const asset = Object.values(audioAssets).find((a) => Object.values(a.files).some((file) => file.url === url))!;
    const file = Object.values(asset.files).find(value => value.url === url)!;
    const buffer = new ArrayBuffer(options.empty ? 0 : file.bytes);
    payloads.set(buffer, asset);
    if (buffer.byteLength) new Uint8Array(buffer)[0] = url.endsWith('.ogg') ? 2 : 1;
    const status = options.status ?? 200;
    return { ok:status === 200,status,arrayBuffer:async()=>buffer } as Response;
  });
  if (options.location) {
    Object.defineProperty(globalThis, 'location', { configurable:true, value:options.location });
    t.after(() => { Reflect.deleteProperty(globalThis,'location'); });
  }
  if (options.oggOnly) {
    Object.defineProperty(globalThis, 'document', {configurable:true,value:{
      createElement: () => ({canPlayType: (mime: string) => mime.includes('ogg') ? 'probably' : ''}),
    }});
    t.after(() => { Reflect.deleteProperty(globalThis,'document'); });
  }
  const manager = new AudioManager();
  const internals = manager as any;
  internals.context = context;
  internals.menuMusicDesired = false;
  internals.categoryGains = new Map(['ui','engine','weapons','impacts','music','narration'].map((key) => [key, gain()]));
  internals.masterGain = gain();
  return { manager,internals,context,sources,urls,counts:()=>({decodes,maximum}) };
}

test('the registry covers 74 registry entries and exactly 212 verified compressed exports', () => {
  assert.equal(Object.keys(audioEvents).length,74);
  assert.equal(Object.keys(audioClips).length,38);
  const linked = new Set(Object.values(audioEvents).flatMap((event) => [...event.assets]));
  assert.equal(linked.size,105);
  assert(!linked.has('boost'));
  // Cinematic fireballs still use the existing legacy boost fallback.
  assert.equal(audioAssets.boost.files.m4a.sha256, '173e99fce98853cf4cbca11fff34a76bf8dddb47a02e05275503466fd8db5ac3');
  linked.add('boost');
  let bytes=0;
  for (const key of linked) {
    const asset=audioAssets[key];
    assert(asset && asset.seconds>0);
    for (const file of Object.values(asset.files)) {
      const content=readFileSync(new URL(`../../client/public${file.url}`,import.meta.url));
      assert.equal(content.length,file.bytes);
      assert.equal(createHash('sha256').update(content).digest('hex'),file.sha256);
      bytes+=content.length;
    }
  }
  assert.equal(bytes,13_562_731);
  assert.equal(readdirSync(new URL('../../client/public/audio/production/',import.meta.url)).length,212);
  assert.deepEqual(audioEvents['12'].assets, ['monster-impact-combined']);
  assert.equal(audioEvents['12'].pitch, 0);
  assert.equal(audioAssets['monster-impact-combined'].seconds, .383);
  assert.deepEqual(audioEvents['19A'].assets, ['territory-task-complete-pop']);
  assert.deepEqual(audioEvents['28C'].assets, ['territory-captured']);
  assert.deepEqual(audioEvents['23C'].assets, audioEvents['23B'].assets);
  assert.deepEqual(audioEvents['08'].assets, ['boost-jet-startup']);
  assert.equal(audioAssets['boost-jet-startup'].seconds, 3);
  assert.deepEqual(audioEvents['16'].assets, ['victory-success-fanfare']);
  assert.deepEqual(audioEvents['21B'].assets, audioEvents['16'].assets);
  assert.deepEqual(audioEvents['04'].assets, audioEvents['09'].assets);
  assert.equal(audioAssets['aircraft-destruction-massive'].seconds, 4);
  assert.equal(audioAssets['monster-fireball-blast'].seconds, 4);
  assert.equal(audioEvents['21D'].bus, 'ui');
  assert.equal(audioEvents['21D'].mode, 'loop');
  assert.deepEqual(audioAssets['duel-search-radar'].loop, [0, 2.6]);
  assert.deepEqual(audioEvents['22C'].assets, ['hard-touchdown']);
  assert(!Object.hasOwn(audioEvents, '22D') && !Object.hasOwn(audioEvents, '24A'));
  assert.equal(audioTimelines.M1.scenes.length,8);
  assert.equal(audioTimelines.M2.scenes.length,5);
  for (const scene of [...audioTimelines.M1.scenes,...audioTimelines.M2.scenes]) {
    assert(audioAssets[scene.narration].narration);
    assert(scene.narrationOffset+audioAssets[scene.narration].seconds <= scene.seconds);
  }
});

test('preparation coalesces shared assets; rapid playback never fetches or decodes', async (t) => {
  const f=fixture(t);
  assert.equal(f.manager.playEffect('hit'),false);
  assert.equal(f.manager.playRegisteredEvent('01'),false);
  assert.equal(f.urls.length,0);
  await Promise.all([f.manager.prepareGameplay(),f.manager.prepareGameplay()]);
  assert.equal(f.urls.length,38);
  assert(f.counts().maximum<=2);
  await Promise.all([f.manager.prepareEvents(['23B']),f.manager.prepareEvents(['23C'])]);
  assert.equal(f.urls.length,39);
  const before=f.counts().decodes;
  for(let i=0;i<30;i++){
    f.context.currentTime+=.16;
    f.manager.playEffect('hit');
    f.manager.playRegisteredEvent('23B');
  }
  assert.equal(f.urls.length,39);
  assert.equal(f.counts().decodes,before);
});

test('codec selection falls back only on failure and reuses the decoded result', async (t) => {
  assert.deepEqual(preferredAudioFormats({canPlayType:(mime) => mime.includes('ogg')?'probably':''}),['ogg','m4a']);
  const f=fixture(t,{oggOnly:true,rejectDecode:(codec)=>codec===2});
  await f.manager.prepareEvents(['23B','23C']);
  await f.manager.prepareEvents(['23B']);
  assert.deepEqual(f.urls.map((url)=>url.split('.').at(-1)),['ogg','m4a']);
  assert(f.manager.playRegisteredEvent('23B'));
});

test('successful AAC decode does not request OGG, and only Capacitor localhost accepts status 0', async (t) => {
  await t.test('AAC path',async (child)=>{
    const f=fixture(child);
    await f.manager.prepareEvents(['01']);
    assert.deepEqual(f.urls,['/audio/production/player-fire-sci-fi.m4a']);
  });
  await t.test('native status',async (child)=>{
    const f=fixture(child,{status:0,location:{protocol:'capacitor:',hostname:'localhost'}});
    await f.manager.prepareEvents(['01']);
    assert.equal(f.counts().decodes,1);
  });
  for (const options of [{status:0},{status:0,location:{protocol:'capacitor:',hostname:'untrusted'}},{empty:true}]) {
    await t.test('invalid response',async (child)=>{
      const f=fixture(child,options);
      await f.manager.prepareEvents(['01']);
      assert.equal(f.counts().decodes,0);
    });
  }
});

test('logical voice cap includes a layered fallback and loops, with narration taking priority', async (t) => {
  const f=fixture(t);
  await f.manager.prepareEvents(['07','36']);
  const engine=f.manager.startRegisteredLoop('07','engine-bluejay');
  assert(engine);
  assert(f.manager.startRegisteredLoop('07','engine-bluejay'));
  f.manager.playSynthesizedCue(()=>{
    f.manager.playTone(600,.1,'sine',.2);
    f.manager.playTone(300,.1,'sine',.2);
  });
  assert.equal(f.internals.voices.size,2);
  for(let i=0;i<20;i++)f.manager.playTone(200,.1,'triangle',.1);
  assert.equal(f.internals.voices.size,16);
  const music=f.internals.categoryGains.get('music');
  const original=music.gain.value;
  f.internals.applyLevels();
  const musicLevel=music.gain.value;
  assert.notEqual(original,musicLevel);
  assert(f.manager.playRegisteredEvent('36',{asset:'narration-36',eventKey:'scene7'}));
  assert.equal(f.internals.voices.size,16);
  assert(music.gain.value<musicLevel);
  const playing=f.sources.at(-1);
  assert(f.manager.playRegisteredEvent('36',{asset:'narration-36',eventKey:'scene7'}));
  assert.equal(f.sources.at(-1),playing);
  f.manager.cancelAudioScope('cinematic');
  assert(playing.ended);
  assert.equal(music.gain.value,musicLevel);
  f.manager.setAdActive(true);
  assert.equal(f.internals.voices.size,0);
  assert.equal(f.internals.pinned.size,0);
});

test('pause and ad release playing sources; legacy wind restores and crash tails can finish', async (t) => {
  const f=fixture(t);
  f.manager.setGameplayAudio(true);
  await f.manager.prepareGameplay();
  f.manager.setLoop('wind',.1);
  assert.equal(f.internals.loops.size,1);
  f.manager.setScenePaused(true);
  assert.equal(f.internals.voices.size,0);
  assert.equal(f.manager.playEffect('hit'),false);
  f.manager.setScenePaused(false);
  assert.equal(f.internals.loops.size,1);
  assert(f.manager.playEffect('crash',{priority:true}));
  const crash=f.sources.at(-1);
  f.manager.setGameplayAudio(false);
  assert.equal(f.internals.loops.size,0);
  assert(!crash.ended);
  f.manager.resetGameplayAudio();
  assert(crash.ended);
  assert(!f.internals.cache.get('wind'));
});

test('matchmaking owns one quiet loop and cancels pending audio before the whistle', async (t) => {
  const f = fixture(t);
  await f.manager.prepareFlightAudio();
  assert(!f.urls.some(url => url.includes('duel-search-radar')));

  f.manager.updateDuelSearchAudio(true);
  const pending = f.internals.duelSearchLoad;
  f.manager.updateDuelSearchAudio(false);
  await pending;
  assert(!f.internals.registeredLoops.size, 'a cancelled preparation cannot start late');

  f.manager.updateDuelSearchAudio(true);
  await f.internals.duelSearchLoad;
  const radar = f.internals.registeredLoops.get('duel-search:duel-search-radar');
  assert(radar.source.loop);
  assert.equal(radar.gain.gain.value, .18);
  assert.equal(radar.voice.priority, 22);
  const count = f.sources.length;
  f.manager.updateDuelSearchAudio(true);
  assert.equal(f.sources.length, count);

  f.manager.updateDuelSearchAudio(false);
  assert(radar.source.ended);
  assert(!f.internals.registeredLoops.size);
  await f.manager.prepareEvents(['21A']);
  assert(f.manager.playRegisteredEvent('21A', { eventKey: 'confirmed-match' }));
  assert.equal(f.internals.voices.size, 1);
});

test('scope cancellation aborts loading only when the last owner leaves', async (t) => {
  let signal: AbortSignal | undefined;
  t.mock.method(globalThis,'fetch',(_url: string, options: RequestInit) => new Promise((_resolve,reject) => {
    signal=options.signal!;
    signal.addEventListener('abort',()=>reject(signal!.reason),{once:true});
  }));
  const context={sampleRate:48000} as AudioContext;
  const cache=new AudioBufferCache(()=>context,()=>false);
  const first=cache.load('player-fire-sci-fi','gameplay');
  const second=cache.load('player-fire-sci-fi','cinematic');
  cache.cancel('gameplay');
  assert.equal(signal?.aborted,false);
  cache.cancel('cinematic');
  await Promise.all([first,second]);
  assert.equal(signal?.aborted,true);
  assert.equal(cache.bytesUsed,0);
});

test('decoded budget retains pinned voices and evicts unused entries', async (t) => {
  const f=fixture(t);
  let pinned: AudioBuffer | undefined;
  const cache=new AudioBufferCache(()=>f.context as unknown as AudioContext,buffer=>buffer===pinned,100000);
  await cache.load('player-fire-sci-fi','gameplay');
  pinned=cache.get('player-fire-sci-fi');
  await cache.load('click','gameplay');
  assert.equal(f.urls.length,1);
  assert.equal(cache.get('player-fire-sci-fi'),pinned);
  assert.equal(cache.get('click'),undefined);
  pinned=undefined;
  await cache.load('click','gameplay');
  assert(cache.get('click'));
  assert.equal(cache.get('player-fire-sci-fi'),undefined);
  assert(cache.bytesUsed<=100000);
});

test('confirmed event IDs suppress replays across variations and later preparation', async (t) => {
  const f=fixture(t);
  assert.equal(f.manager.playRegisteredEvent('02',{eventKey:'impact-a'}),false);
  await f.manager.prepareEvents(['02']);
  assert(f.manager.playRegisteredEvent('02',{eventKey:'impact-a'}));
  assert.equal(f.sources.length,0);
  assert(f.manager.playRegisteredEvent('02',{eventKey:'impact-b'}));
  assert.equal(f.sources.length,1);
  f.context.currentTime+=1;
  assert(f.manager.playRegisteredEvent('02',{eventKey:'impact-b'}));
  assert.equal(f.sources.length,1);
  assert(f.manager.playRegisteredEvent('02',{eventKey:'impact-c'}));
  assert.equal(f.sources.length,2);
});

test('timed-out decodes release waiting callers without exceeding two native workers', async (t) => {
  t.mock.timers.enable({apis:['setTimeout','Date']});
  const pendingDecodes: Array<(buffer: AudioBuffer) => void> = [];
  t.mock.method(globalThis,'fetch',async (url: string) => {
    const asset=Object.values(audioAssets).find((item)=>item.files.m4a.url===url)!;
    return {ok:true,arrayBuffer: async()=>new ArrayBuffer(asset.files.m4a.bytes)} as Response;
  });
  const context={sampleRate:48000,decodeAudioData:()=>new Promise<AudioBuffer>((resolve)=>pendingDecodes.push(resolve))};
  const cache=new AudioBufferCache(()=>context as unknown as AudioContext,()=>false);
  const loads=['player-fire-sci-fi','click','aircraft-destruction-massive'].map((key)=>cache.load(key,'gameplay'));
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(pendingDecodes.length,2);
  t.mock.timers.tick(14_000);
  await Promise.all(loads);
  assert.equal(pendingDecodes.length,2);
  assert.equal(cache.bytesUsed,0);
  for(const finish of pendingDecodes)finish({length:48000,numberOfChannels:1} as AudioBuffer);
  await Promise.resolve();
  assert.equal(cache.bytesUsed,0);
});

test('failed loads back off and stop after three preparation attempts', async (t) => {
  t.mock.timers.enable({apis:['setTimeout','Date']});
  const f=fixture(t,{status:503});
  await f.manager.prepareEvents(['01']);
  await f.manager.prepareEvents(['01']);
  assert.equal(f.urls.length,2);
  t.mock.timers.tick(2000);
  await f.manager.prepareEvents(['01']);
  assert.equal(f.urls.length,4);
  t.mock.timers.tick(10000);
  await f.manager.prepareEvents(['01']);
  assert.equal(f.urls.length,6);
  t.mock.timers.tick(60000);
  await f.manager.prepareEvents(['01']);
  assert.equal(f.urls.length,6);
});

test('Phase 07 replaces one-shot fallbacks when ready and does not fetch in combat', async (t) => {
  const { manager, context, sources, urls, counts } = fixture(t);
  await manager.prepareGameplay();
  assert.equal(manager.playCue('03', { eventKey: 'damage-1' }, 'damage'), true);
  await manager.prepareFlightAudio();
  const before = counts().decodes;
  const fetched = urls.length;
  for (let frame = 0; frame < 12; frame++) {
    context.currentTime += .08;
    manager.playRegisteredEvent('01');
    manager.playRegisteredEvent('02');
  }
  assert.equal(counts().decodes, before);
  assert.equal(urls.length, fetched);
  context.currentTime += 1;
  const started = sources.length;
  manager.playCue('03', { eventKey: 'damage-1' }, 'damage');
  assert.equal(sources.length, started);
  manager.playCue('03', { eventKey: 'damage-2' }, 'damage');
  assert.equal(sources.length, started + 1);
});

test('Phase 07 warning clears without bypassing the three-second cooldown', async (t) => {
  const { manager, context, sources } = fixture(t);
  await manager.prepareEvents(['06']);
  manager.playWarning('lock', 'threat');
  const warning = sources.at(-1);
  assert.equal(warning.started, true);
  manager.stopDangerWarning();
  assert.equal(warning.ended, true);
  manager.playWarning('incoming');
  assert.equal(sources.at(-1), warning);
  context.currentTime += 3.01;
  manager.playWarning('incoming');
  assert.notEqual(sources.at(-1), warning);
});

test('Phase 07 timer cues are once per visible marker, with no replay after pause', async (t) => {
  const { manager, context, sources, urls } = fixture(t);
  await manager.prepareEvents(['20C', '16', '21B']);
  assert.equal(urls.filter(url => url.endsWith('/victory-success-fanfare.m4a')).length, 1);
  manager.playFinalTime(10, 'attempt-1');
  const opening = sources.at(-1);
  assert.equal(opening.started, true);
  manager.playFinalTime(9, 'attempt-1');
  assert.equal(sources.at(-1), opening);
  manager.setScenePaused(true);
  assert.equal(opening.ended, true);
  manager.setScenePaused(false);
  manager.playFinalTime(10, 'attempt-1');
  assert.equal(sources.at(-1), opening);
  context.currentTime += 5;
  manager.playFinalTime(5, 'attempt-1');
  const pulse = sources.at(-1);
  assert.notEqual(pulse, opening);
  manager.playResult(true, 'attempt-1');
  assert.equal(pulse.ended, true);
  const result = sources.at(-1);
  manager.playResult(true, 'attempt-1');
  assert.equal(sources.at(-1), result);
});

test('Phase 07 adapts each aircraft loop, retires the old profile and clears ambience on pause', async (t) => {
  const { manager, internals, sources, counts } = fixture(t);
  await manager.prepareEvents(['07', '29C']);
  const decodes = counts().decodes;
  for (const engine of ['engine-bluejay', 'engine-nightowl', 'engine-mammoth', 'engine-firehawk'] as const) {
    assert.equal(manager.updateFlightLoops(engine, .2, .12), true);
    const engineSource = sources.at(-1);
    const lowerRate = engineSource.playbackRate.value;
    manager.updateFlightLoops(engine, .9, .2);
    assert.equal(sources.at(-1), engineSource);
    assert(engineSource.playbackRate.value > lowerRate);
    for (const source of sources) {
      if (source !== engineSource && source !== sources[0]) source.finish();
    }
    assert.equal(internals.registeredLoops.size, 2);
  }
  manager.setScenePaused(true);
  assert.equal(internals.registeredLoops.size, 0);
  assert.equal(counts().decodes, decodes);
});

test('cinematic playback schedules against the Web Audio clock, resumes from offset, and ducks via AudioManager', async (t) => {
  const f = fixture(t);
  const created: any[] = [];
  const createSource = f.context.createBufferSource;
  f.context.createBufferSource = () => {
    const source = createSource();
    Object.assign(source, {
      start(time: number, offset: number, length?: number) { created.push({ time, offset, length }); },
      stop(time?: number) { if (time === undefined) source.finish(); },
    });
    return source;
  };
  await f.manager.prepareAssets(['narration-30', 'm1-score'], 'cinematic-story');
  const story = { event: '45', asset: 'narration-30', start: .2, end: 5.65, gain: [[0, .94]] } as const;
  assert(f.manager.startCinematicCue(story, .17, 'cinematic-story'));
  assert.deepEqual(created[0], { time: 1.03, offset: 0, length: undefined });
  const music = f.internals.categoryGains.get('music');
  const ducked = music.gain.value;
  const revision = f.manager.cinematicStatus().revision;
  f.manager.setAdActive(true);
  assert.equal(f.manager.cinematicStatus().suspended, true);
  assert(f.manager.cinematicStatus().revision > revision);
  assert.equal(f.internals.voices.size, 0);
  f.manager.setAdActive(false);
  assert(music.gain.value > ducked);
  assert(f.manager.startCinematicCue(story, .6, 'cinematic-story'));
  assert(Math.abs(created[1].offset - .4) < 1e-9);
  f.manager.cancelAudioScope('cinematic-story');
  assert.equal(f.internals.voices.size, 0);
  assert.equal(f.internals.storyAssets.size, 0);
});

test('the measured balance covers every production cue and keeps quiet variants and rapid fire in range', () => {
  const stories = [...storyCues('M1'), ...storyCues('M2'), gameplayStoryHandoff(4)];
  const calibrated = new Set<string>(stories.map(cue => cue.asset));
  for (const [id, cue] of Object.entries(audioEvents)) {
    if (Number(id.slice(0, 2)) <= 29) {
      assert(Object.hasOwn(gameplayMix, id), `missing event gain ${id}`);
      for (const asset of cue.assets) calibrated.add(asset);
    }
  }
  assert.equal(calibrated.size, 105);
  assert(registeredGain('01', 'player-fire-sci-fi') < .55);
  assert(registeredGain('05', 'target-lock-5') > registeredGain('05', 'target-lock-1'));
  assert(registeredGain('06', 'incoming-warning') < registeredGain('03', 'player-damage'));
});

test('the runway handoff stays cached when the photo story releases its audio for flight preparation', async (t) => {
  const f = fixture(t);
  await f.manager.prepareAssets(['gameplay-transition'], 'cinematic-story');
  await f.manager.prepareStoryHandoff();
  f.manager.cancelAudioScope('cinematic-story');
  f.internals.cache.drop('gameplay-transition');
  assert(f.internals.cache.get('gameplay-transition'));
  f.manager.cancelAudioScope('cinematic');
  f.internals.cache.drop('gameplay-transition');
  assert.equal(f.internals.cache.get('gameplay-transition'), undefined);
});

test('decode reservations and synthesized PCM share the same budget, including while jobs are pending', async (t) => {
  const f = fixture(t);
  const cache = new AudioBufferCache(() => f.context as unknown as AudioContext, () => false, 150_000);
  assert(cache.reserveSynthesized(60_000));
  const prepared = cache.load('player-fire-sci-fi', 'gameplay');
  assert.equal(cache.pendingBytes, 72_960);
  assert.equal(cache.committedBytes, 132_960);
  assert.equal(cache.reserveSynthesized(100_000), false);
  await prepared;
  assert.equal(cache.pendingBytes, 0);
  assert.equal(cache.committedBytes, 123_360);
  assert(cache.reserveSynthesized(0));
  assert.equal(cache.committedBytes, 63_360);
});

test('active continuous loops keep one handle and restart if requested during a fade', async (t) => {
  const f = fixture(t);
  await f.manager.prepareEvents(['29C']);
  const a = f.manager.startRegisteredLoop('29C','airflow',{scope:'flight-loops',gain:.18})!;
  const source = f.sources.at(-1);
  assert.equal(f.manager.startRegisteredLoop('29C','airflow',{scope:'flight-loops',gain:.18}),a);
  a.stop();
  const b = f.manager.startRegisteredLoop('29C','airflow',{scope:'flight-loops',gain:.18});
  assert(b && b !== a);
  assert(source.ended);
  assert.equal(f.internals.voices.size,1);
});


test('Button Tap plays once per accepted tap, respects silence states, and never fetches at tap time', async (t) => {
  const f = fixture(t);
  await f.manager.prepareEvents(['26A'], 'ui');
  const fetched = f.urls.length;
  f.manager.playUiClick();
  f.manager.playUiClick();
  assert.equal(f.sources.length, 1);
  for (const flag of ['muted', 'scenePaused', 'backgrounded', 'adActive']) {
    f.context.currentTime += 1;
    f.internals[flag] = true;
    f.manager.playUiClick();
    f.internals[flag] = false;
  }
  assert.equal(f.sources.length, 1);
  assert.equal(f.urls.length, fetched);
  f.context.currentTime += 1;
  f.manager.playUiClick();
  assert.equal(f.sources.length, 2);
});
