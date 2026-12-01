import { audioClips, type AudioClip } from './audio-clips';
import { STORY_AUDIO_SCOPE, type StoryCue } from './story-audio';
import { registeredGain } from './audio-mix';
import { AudioBufferCache } from './audio-buffer-cache';
import { audioAssets, audioEvents, audioTimelines, type AudioEventId, type ProductionAudioAssetId } from './audio-registry';

export type AudioLevelKey = 'master' | 'music' | 'engine' | 'combat' | 'ui';

export type AudioLevels = Record<AudioLevelKey, number>;

export interface StorySoundtrack {
  play(offsetMs: number): boolean;
  position(): number | undefined;
  stop(): void;
  dispose(): void;
}

type AudioCategory = 'music' | 'ui' | 'engine' | 'weapons' | 'impacts' | 'narration';
const hubEvents = ['26A', '26B', '26D', '26E', '24B', '24C', '27A', '27C', '27D', '28C', '28D'] as const;
const flightEvents = (Object.keys(audioEvents) as AudioEventId[]).filter(id =>
  Number(id.slice(0, 2)) <= 29 && !['21D', '26C', '27B', '28B', '29A', '29B', '29D'].includes(id)
  && !(hubEvents as readonly AudioEventId[]).includes(id),
);
const DUEL_SEARCH_SCOPE = 'duel-search';
const VOICE_LIMIT = 16;
const MUTE_KEY = 'airport-chaos-audio-muted-v1';
const bounded = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;

interface Voice {
  scope: string;
  priority: number;
  duck: number;
  members: Set<() => void>;
  onStop?: () => void;
}
interface EventOptions {
  scope?: string;
  asset?: ProductionAudioAssetId;
  eventKey?: string;
  gain?: number;
  pan?: number;
  distance?: number;
  referenceDistance?: number;
  rate?: number;
}
interface ClipLoop {
  source: AudioBufferSourceNode;
  gain: GainNode;
  voice: Voice;
  stopping?: boolean;
  volume?: number;
  rate?: number;
  handle?: { update(volume: number, rate: number): void; stop(): void };
}
type ExtendedAudioContextState = AudioContextState | 'interrupted';
type EnginePresentationState = {
  frequency: number;
  gain: number;
  frequencyTimeConstant: number;
  gainTimeConstant: number;
};

const FOREGROUND_RESUME_DELAYS_MS = [0, 90, 220] as const;
const lifecycleDelay = (milliseconds: number) => new Promise<void>((resolve) => window.setTimeout(resolve, milliseconds));

const AUDIO_LEVELS_KEY = 'airport-chaos-audio-levels-v1';
const DEFAULT_LEVELS: AudioLevels = {
  master: 100,
  music: 72,
  engine: 95,
  combat: 100,
  ui: 80,
};

const clampPercent = (value: number) => bounded(Math.round(value), 0, 100);

const readStoredLevels = (): AudioLevels => {
  if (typeof window === 'undefined') return { ...DEFAULT_LEVELS };
  try {
    const stored = JSON.parse(window.localStorage.getItem(AUDIO_LEVELS_KEY) ?? '{}') as Partial<AudioLevels>;
    return {
      master: clampPercent(stored.master ?? DEFAULT_LEVELS.master),
      music: clampPercent(stored.music ?? DEFAULT_LEVELS.music),
      engine: clampPercent(stored.engine ?? DEFAULT_LEVELS.engine),
      combat: clampPercent(stored.combat ?? DEFAULT_LEVELS.combat),
      ui: clampPercent(stored.ui ?? DEFAULT_LEVELS.ui),
    };
  } catch {
    return { ...DEFAULT_LEVELS };
  }
};

const isDisabledControl = (element: Element) => {
  if ((element instanceof HTMLButtonElement || element instanceof HTMLInputElement) && element.disabled) return true;
  return element.getAttribute('aria-disabled') === 'true';
};

const isEditableTarget = (target: EventTarget | null) => {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]'));
};

export class AudioManager {
  private context: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private limiter: WaveShaperNode | null = null;
  private masterGain: GainNode | null = null;
  private categoryGains = new Map<AudioCategory, GainNode>();
  private routedLevels = new WeakMap<GainNode, number>();
  private musicMix: GainNode | null = null;
  private engineOscillator: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineVoice: Voice | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private levels = readStoredLevels();
  private muted = (() => {
    try { return typeof window !== 'undefined' && window.localStorage.getItem(MUTE_KEY) === 'true'; }
    catch { return false; }
  })();
  private unlocked = false;
  private menuMusicDesired = true;
  private musicTimer: number | null = null;
  private musicStopTimer: number | null = null;
  private musicStep = 0;
  private nextMusicStepTime = 0;
  private uiListenerInstalled = false;
  private lifecycleInstalled = false;
  private resumeFallbackArmed = false;
  private lifecycleResume: Promise<void> | null = null;
  private lifecycleRecoveryTimer: number | null = null;
  private contextGeneration = 0;
  private contextStateListener: (() => void) | null = null;
  private backgrounded = false;
  private graphInvalidated = false;
  private enginePresentation: EnginePresentationState | null = null;
  private confirmActiveUntil = 0;
  private uiClickActiveUntil = 0;
  private hitActiveUntil = 0;
  private rewardActiveUntil = 0;
  private purchaseActiveUntil = 0;
  private priorityImpactUntil = 0;

  private voices = new Set<Voice>();
  private pinned = new Map<AudioBuffer, number>();
  private storyAssets = new Set<string>();
  private pinStoryHandoff = false;
  private cache = new AudioBufferCache(() => this.context,
    (buffer, key) => this.pinned.has(buffer) || this.storyAssets.has(key)
      || (this.pinStoryHandoff && key === 'gameplay-transition'));
  private nodeReferences = new Map<AudioNode, number>();
  private musicVoice: Voice | null = null;
  private schedulingMenu = false;
  private synthGroup: Voice | undefined;
  private registeredLoops = new Map<string, ClipLoop>();
  private loops = new Map<AudioClip, ClipLoop>();
  private desiredLoops = new Map<AudioClip, number>();
  private gameplayAudio = false;
  private cinematicRevision = 0;
  private flightPresentation: Promise<void> | null = null;
  private menuPresentation: Promise<void> | null = null;
  private flightMusicDesired = false;
  private flightMusicLoad: Promise<void> | null = null;
  private engineAsset?: ProductionAudioAssetId;
  private openingAttempted = false;
  private signInResult?: { success: boolean; expires: number };
  private scenePaused = false;
  private adActive = false;
  private audioEvents = new Map<string, string>();
  private lastPlayed = new Map<string, number>();
  private variations = new Map<AudioEventId, number>();
  private preparingGameplay: Promise<void> | null = null;
  private duelSearchLoad: Promise<void> | null = null;

  private canPlay(): boolean {
    return this.context?.state === 'running' && !this.muted && !this.adActive && !this.scenePaused
      && !this.backgrounded && (typeof document === 'undefined' || !document.hidden);
  }

  private reserveVoice(scope: string, priority: number, duck = 0): Voice | undefined {
    if (!this.canPlay()) return;
    if (this.voices.size >= VOICE_LIMIT) {
      let weakest: Voice | undefined;
      for (const candidate of this.voices) {
        if (candidate.priority < priority && (!weakest || candidate.priority < weakest.priority)) weakest = candidate;
      }
      if (!weakest) return;
      this.stopVoice(weakest);
    }
    const voice = { scope, priority, duck, members: new Set<() => void>() };
    this.voices.add(voice);
    if (duck) this.applyLevels();
    return voice;
  }

  private stopVoice(voice: Voice): void {
    if (!this.voices.delete(voice)) return;
    for (const stop of voice.members) stop();
    voice.onStop?.();
    if (voice.duck) this.applyLevels();
  }

  private startTracked(
    source: AudioScheduledSourceNode, nodes: AudioNode[], time = 0, end?: number,
    buffer?: AudioBuffer, offset?: number, duration?: number, group?: Voice,
  ): Voice | undefined {
    const voice = group ?? this.synthGroup ?? (this.schedulingMenu ? this.musicVoice : undefined)
      ?? this.reserveVoice(this.gameplayAudio ? 'gameplay' : 'ui', 30);
    if (!voice || !this.voices.has(voice) || !this.canPlay()) {
      source.disconnect();
      for (const node of nodes) if (!this.nodeReferences.has(node)) node.disconnect();
      return;
    }
    if (buffer) this.pinned.set(buffer, (this.pinned.get(buffer) ?? 0) + 1);
    for (const node of nodes) this.nodeReferences.set(node, (this.nodeReferences.get(node) ?? 0) + 1);
    const release = () => {
      if (!voice.members.delete(stop)) return;
      source.onended = null;
      source.disconnect();
      for (const node of nodes) {
        const uses = this.nodeReferences.get(node)! - 1;
        if (uses) this.nodeReferences.set(node, uses);
        else { this.nodeReferences.delete(node); node.disconnect(); }
      }
      if (buffer) {
        const uses = this.pinned.get(buffer)! - 1;
        if (uses) this.pinned.set(buffer, uses);
        else this.pinned.delete(buffer);
      }
      if (!voice.members.size && voice !== this.musicVoice) this.stopVoice(voice);
    };
    const stop = () => {
      try { source.stop(); } catch { /* an interrupted or ended node is already silent */ }
      release();
    };
    voice.members.add(stop);
    source.onended = release;
    try {
      if (buffer && offset !== undefined) (source as AudioBufferSourceNode).start(time, offset, duration);
      else source.start(time);
      if (end !== undefined) source.stop(end);
    } catch {
      release();
      return;
    }
    return voice;
  }

  /** Cancel a presentation and its pending loads without touching server event state. */
  cancelAudioScope(scope: string): void {
    this.cache.cancel(scope);
    if (scope === STORY_AUDIO_SCOPE) this.storyAssets.clear();
    if (scope === 'cinematic') this.pinStoryHandoff = false;
    for (const voice of this.voices) if (voice.scope === scope) this.stopVoice(voice);
    for (const [key, owner] of this.audioEvents) if (owner === scope) this.audioEvents.delete(key);
    for (const key of this.lastPlayed.keys()) if (key.startsWith(scope + ':')) this.lastPlayed.delete(key);
  }

  resetGameplayAudio(): void {
    this.cancelAudioScope('gameplay');
    this.cancelAudioScope('cinematic');
    this.cancelAudioScope(STORY_AUDIO_SCOPE);
    this.cancelAudioScope('portal');
    this.cancelAudioScope('flight-loops');
    this.cancelAudioScope('danger');
    this.cancelAudioScope('threat');
    this.cancelAudioScope('territory-danger');
    this.stopAudioScopeVoices('timer');
    this.stopAudioScopeVoices('result');
    this.flightPresentation = null;
    this.stopEngineSource();
    this.enginePresentation = null;
    this.desiredLoops.clear();
    this.preparingGameplay = null;
    this.resetFallbackCooldowns();
  }

  private stopPresentation(): void {
    this.cinematicRevision++;
    this.cache.cancel();
    this.menuPresentation = this.flightPresentation = this.flightMusicLoad = null;
    this.preparingGameplay = null;
    this.stopMenuScheduler(false);
    this.stopEngineSource();
    this.stopClipLoops();
    for (const voice of this.voices) this.stopVoice(voice);
    this.lastPlayed.clear();
    this.resetFallbackCooldowns();
  }

  private resetFallbackCooldowns(): void {
    this.confirmActiveUntil = this.uiClickActiveUntil = this.hitActiveUntil = 0;
    this.rewardActiveUntil = this.purchaseActiveUntil = this.priorityImpactUntil = 0;
  }

  private cueReady(key: string, scope: string, cooldown: number): boolean {
    const stamp = scope + ':' + key;
    const now = this.context!.currentTime;
    if (now - (this.lastPlayed.get(stamp) ?? -Infinity) < cooldown) return false;
    this.lastPlayed.delete(stamp);
    this.lastPlayed.set(stamp, now);
    if (this.lastPlayed.size > 256) this.lastPlayed.delete(this.lastPlayed.keys().next().value!);
    return true;
  }

  private rememberEvent(id: string, scope: string): boolean {
    if (this.audioEvents.has(id)) return false;
    this.audioEvents.set(id, scope);
    if (this.audioEvents.size > 256) this.audioEvents.delete(this.audioEvents.keys().next().value!);
    return true;
  }

  private playBuffer(key: string, category: AudioCategory, options: EventOptions, priority: number, cooldown: number, duck: number): boolean {
    const context = this.context;
    const buffer = this.cache.get(key);
    const output = this.categoryGains.get(category);
    if (!context || !this.canPlay() || !buffer || !output) return false;
    const scope = options.scope ?? (category !== 'ui' || this.gameplayAudio ? 'gameplay' : 'ui');
    if (cooldown > 0 && !this.cueReady(key, scope, cooldown)) return true;
    const voice = this.reserveVoice(scope, priority, duck);
    if (!voice) return true; // suppression is intentional; a fallback would stack
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = bounded(options.rate ?? 1, .5, 2);
    const distance = bounded(options.distance ?? 0, 0, Number.MAX_SAFE_INTEGER);
    const reference = bounded(options.referenceDistance ?? 300, 1, Number.MAX_SAFE_INTEGER);
    gain.gain.value = bounded(options.gain ?? .65, 0, 1) / (1 + distance / reference);
    source.connect(gain);
    const pan = options.pan !== undefined && typeof context.createStereoPanner === 'function'
      ? context.createStereoPanner() : undefined;
    if (pan) {
      pan.pan.value = bounded(options.pan!, -1, 1);
      gain.connect(pan);
      pan.connect(output);
    } else gain.connect(output);
    return Boolean(this.startTracked(source, pan ? [gain, pan] : [gain], 0, undefined, buffer, undefined, undefined, voice));
  }

  /** Prepare registered sounds ahead of playback. Combat triggers only read the cache. */
  prepareEvents(ids: readonly AudioEventId[], scope = 'gameplay'): Promise<void> {
    if (!this.canPlay()) return Promise.resolve();
    const keys = new Set(ids.flatMap((id) => [...audioEvents[id].assets]));
    return this.prepareAssets([...keys] as ProductionAudioAssetId[], scope);
  }

  prepareAssets(keys: readonly ProductionAudioAssetId[], scope = 'gameplay'): Promise<void> {
    if (!this.canPlay()) return Promise.resolve();
    if (scope === STORY_AUDIO_SCOPE) this.storyAssets = new Set(keys);
    return Promise.all(keys.map((key) => this.cache.load(key, scope))).then(() => {});
  }

  getStoryTimeline(story: keyof typeof audioTimelines) { return audioTimelines[story]; }

  prepareStoryHandoff(): Promise<void> {
    if (!this.canPlay()) return Promise.resolve();
    this.pinStoryHandoff = true;
    return this.prepareEvents(['47'], 'cinematic');
  }

  cinematicStatus() {
    const suspended = this.scenePaused || this.backgrounded || this.adActive
      || (typeof document !== 'undefined' && document.hidden)
      || this.lifecycleResume !== null || this.lifecycleRecoveryTimer !== null
      || Boolean(this.context && this.contextState(this.context) === 'interrupted');
    return { suspended, audible: !suspended && this.canPlay(), revision: this.cinematicRevision };
  }

  /** Cached, offset-capable playback on the same buses and voice pool as flight audio. */
  startCinematicCue(cue: StoryCue, elapsed: number, scope: string): boolean {
    const context = this.context;
    if (!context || !this.canPlay() || !audioEvents[cue.event].assets.includes(cue.asset)) return false;
    const buffer = this.cache.get(cue.asset);
    if (!buffer || elapsed >= cue.end) return false;
    const asset = audioAssets[cue.asset];
    const narration = Boolean(asset.narration);
    const category: AudioCategory = narration ? 'narration' : audioEvents[cue.event].bus === 'music' ? 'music' : 'impacts';
    const output = this.categoryGains.get(category);
    if (!output) return false;
    const rate = cue.rate ?? 1;
    const progress = Math.max(0, elapsed - cue.start);
    const startsAt = context.currentTime + Math.max(0, cue.start - elapsed);
    const timeLeft = cue.end - Math.max(elapsed, cue.start);
    const offset = asset.loop
      ? asset.loop[0]! + progress * rate % (asset.loop[1]! - asset.loop[0]!)
      : progress * rate;
    if (offset >= buffer.duration) return false;

    const voice = this.reserveVoice(scope, narration ? 100 : audioEvents[cue.event].priority,
      narration ? .73 : cue.event === '47' ? .48 : 0);
    if (!voice) return true;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    if (asset.loop) {
      source.loop = true;
      source.loopStart = asset.loop[0]!;
      source.loopEnd = Math.min(asset.loop[1]!, buffer.duration);
    }
    const gain = context.createGain();
    const nextIndex = cue.gain.findIndex(point => point[0] > progress);
    const previous = cue.gain[nextIndex < 0 ? cue.gain.length - 1 : Math.max(0, nextIndex - 1)]!;
    const next = cue.gain[nextIndex];
    const fraction = next ? (progress - previous[0]) / (next[0] - previous[0]) : 0;
    const initial = next ? previous[1] + (next[1] - previous[1]) * fraction : previous[1];
    const resumeRamp = progress > 0 && !narration ? .025 : 0;
    gain.gain.setValueAtTime(resumeRamp ? 0 : initial, startsAt);
    if (resumeRamp) gain.gain.linearRampToValueAtTime(initial, startsAt + resumeRamp);
    if (nextIndex >= 0) for (const [time, value] of cue.gain.slice(nextIndex)) {
      const cueTime = startsAt + time - progress;
      if (cueTime > startsAt + resumeRamp) gain.gain.linearRampToValueAtTime(value, cueTime);
    }
    source.connect(gain);
    gain.connect(output);
    // Narration plays the entire decoded line, including codec padding.
    // Other cues have an explicit timeline end and may cover more than one image.
    return Boolean(this.startTracked(source, [gain], startsAt, narration ? undefined : startsAt + timeLeft,
      buffer, offset, undefined, voice));
  }

  playRegisteredEvent(id: AudioEventId, options: EventOptions = {}): boolean {
    const cue = audioEvents[id];
    let variation = (this.variations.get(id) ?? 0) % cue.assets.length;
    let selected = options.asset ?? cue.assets[variation]!;
    // A failed decode of one variation should not silence the remaining takes.
    if (!options.asset && cue.mode === 'one_shot' && cue.assets.length > 1) {
      for (let tried = 1; tried < cue.assets.length && !this.cache.get(selected); tried++) {
        variation = (variation + 1) % cue.assets.length;
        selected = cue.assets[variation]!;
      }
    }
    if (!cue.assets.includes(selected) || audioAssets[selected].loop) return false;
    // Scenes, aircraft profiles and timed warnings require an explicit cue choice.
    if ((cue.mode === 'scene_timeline' || id === '45' || id === '20C') && !options.asset) return false;
    const narration = audioAssets[selected].narration;
    const category = narration ? 'narration' : cue.bus === 'combat' ? 'impacts'
      : cue.bus === 'music' || cue.bus === 'engine' ? cue.bus : 'ui';
    const scope = options.scope ?? (narration || cue.mode === 'scene_timeline' || cue.mode === 'story_score' ? 'cinematic' : 'gameplay');
    const idKey = options.eventKey === undefined ? undefined
      : JSON.stringify([scope, id, options.asset ?? '', options.eventKey]);
    if (idKey && !this.rememberEvent(idKey, scope)) return true;
    if (!this.canPlay()) return false;
    const priority = narration ? 100 : cue.priority;
    const duck = narration ? .73 : priority >= 80 ? .65 : id === '16' ? .48
      : ['25', '29D', '36', '41', '42', '47'].includes(id) ? .48 : 0;
    if (!this.cache.get(selected)) return false;
    if (!this.cueReady('event-' + id + (options.asset ? ':' + selected : ''), scope, cue.cooldown)) return true;
    this.variations.set(id, (variation + 1) % cue.assets.length);
    const rate = options.rate ?? (cue.pitch ? 1 + (Math.random() * 2 - 1) * cue.pitch : 1);
    return this.playBuffer(selected, category,
      { ...options, scope, rate, gain: registeredGain(id, selected as ProductionAudioAssetId, options.gain) },
      priority, 0, duck);
  }

  playCue(id: AudioEventId, options: EventOptions = {}, fallback?: AudioClip): boolean {
    if (this.playRegisteredEvent(id, options)) return true;
    return fallback !== undefined && this.playBuffer(fallback, audioClips[fallback].category, options,
      audioEvents[id].priority, audioEvents[id].cooldown, audioEvents[id].priority >= 80 ? .65 : 0);
  }

  private stopAudioScopeVoices(scope: string): void {
    for (const voice of this.voices) if (voice.scope === scope) this.stopVoice(voice);
  }

  stopDangerWarning(): void { this.stopAudioScopeVoices('threat'); }
  stopTerritoryWarning(): void { this.stopAudioScopeVoices('territory-danger'); }

  playCountdown(remaining: number, key: string): void {
    this.playCue(remaining === 0 ? '18B' : '18A', { eventKey: key }, remaining === 0 ? 'confirm' : 'checkpoint');
  }

  playResult(success: boolean, key: string): void {
    this.stopAudioScopeVoices('timer');
    this.playCue(success ? '16' : '17', { eventKey: key, scope: 'result' }, success ? 'victory' : 'error');
  }

  playFinalTime(seconds: number, key: string): void {
    if (!this.canPlay() || seconds !== 10 && (seconds < 1 || seconds > 5)) return;
    this.playCue('20C', {
      asset: seconds === 10 ? 'final-time-warning' : 'final-time-pulse',
      eventKey: key + ':' + seconds, scope: 'timer',
    }, 'checkpoint');
  }

  playSignInResult(success: boolean): void {
    this.signInResult = { success, expires: Date.now() + 4000 };
    void this.prepareUiAudio().then(() => this.flushSignInResult());
  }

  private flushSignInResult(): void {
    const result = this.signInResult;
    if (!this.canPlay() || !result) return;
    this.signInResult = undefined;
    if (Date.now() <= result.expires)
      this.playCue(result.success ? '28C' : '28D', { scope: 'ui' }, result.success ? 'confirm' : 'error');
  }

  prepareFlightAudio(): Promise<void> {
    if (!this.canPlay()) return Promise.resolve();
    if (this.flightPresentation) return this.flightPresentation;
    const request = this.prepareEvents(flightEvents);
    this.flightPresentation = request;
    void request.then(() => { if (this.flightPresentation === request) this.flightPresentation = null; });
    return request;
  }

  setFreeFlyMusic(desired: boolean): void {
    if (this.flightMusicDesired === desired) return;
    this.flightMusicDesired = desired;
    this.refreshFlightMusic();
  }

  private refreshFlightMusic(): void {
    if (!this.flightMusicDesired || !this.canPlay()) {
      const loop = this.registeredLoops.get('flight-music:free-fly-music');
      if (loop) this.fadeLoop(loop);
      this.cache.cancel('flight-music');
      this.flightMusicLoad = null;
      return;
    }
    if (this.startRegisteredLoop('29B', 'free-fly-music', { scope: 'flight-music', gain: .42 })) return;
    if (this.flightMusicLoad) return;
    const request = this.prepareFlightAudio().then(() => {
      if (this.flightMusicLoad === request)
        return this.prepareEvents(['29B'], 'flight-music');
    });
    this.flightMusicLoad = request;
    void request.then(() => {
      if (this.flightMusicLoad !== request) return;
      this.flightMusicLoad = null;
      if (this.flightMusicDesired) this.startRegisteredLoop('29B', 'free-fly-music', { scope: 'flight-music', gain: .42 });
    });
  }

  updateFlightLoops(asset: ProductionAudioAssetId | undefined, amount: number, airflow: number): boolean {
    if (this.engineAsset && this.engineAsset !== asset) {
      const loop = this.registeredLoops.get('flight-loops:' + this.engineAsset);
      if (loop) this.fadeLoop(loop);
    }
    this.engineAsset = asset;
    const wind = this.registeredLoops.get('flight-loops:airflow');
    if (!airflow && wind) this.fadeLoop(wind);
    if (asset && airflow > 0) {
      const hasAirflow = this.startRegisteredLoop('29C', 'airflow', { scope: 'flight-loops', gain: airflow });
      hasAirflow?.update(airflow, .86 + .22 * amount);
      this.setLoop('wind', hasAirflow ? 0 : airflow);
    } else this.setLoop('wind', 0);
    if (!asset) return false;
    const loop = this.startRegisteredLoop('07', asset, { scope: 'flight-loops', gain: .14 + amount * .20, rate: .76 + amount * .59 });
    if (!loop) return false;
    this.enginePresentation = null;
    this.stopEngineSource();
    loop.update(.14 + amount * .20, .76 + amount * .59);
    return true;
  }

  /** Legacy playback never fetches, decodes or queues a stale sound. */
  playEffect(key: AudioClip, options: { gain?: number; pan?: number; priority?: boolean; cooldown?: number } = {}): boolean {
    const cooldown = options.cooldown ?? (key === 'hit' || key === 'heavyHit' ? .075 : .12);
    return this.playBuffer(key, audioClips[key].category, options, options.priority ? 75 : 40, cooldown, options.priority ? .65 : 0);
  }

  playOnce(id: string, key: AudioClip, options: Parameters<AudioManager['playEffect']>[1] = {}): boolean {
    if (!this.rememberEvent(id, audioClips[key].category === 'ui' ? 'ui' : 'gameplay') || !this.canPlay()) return true;
    if (!this.playEffect(key, options)) {
      if (key === 'purchase') this.playPurchaseSuccess();
      else if (key === 'victory' || key === 'reward') this.playReward();
      else if (key === 'error' || key === 'minorError') this.playTone(180, .12, 'triangle', .05, 90);
      else this.playUiClick();
    }
    return true;
  }

  setAdActive(active: boolean): void {
    if (active === this.adActive) return;
    this.adActive = active;
    if (active) this.stopPresentation();
    this.applyLevels();
    if (!active) this.restoreLogicalAudioState();
  }

  private prepareUiAudio(): Promise<void> {
    if (!this.canPlay()) return Promise.resolve();
    return Promise.all([this.prepareEvents(hubEvents, 'ui'), ...(Object.keys(audioClips) as AudioClip[])
      .filter((key) => audioClips[key].category === 'ui').map((key) => this.cache.load(key, 'ui'))]).then(() => {});
  }

  prepareGameplay(): Promise<void> {
    if (!this.canPlay()) return Promise.resolve();
    if (this.preparingGameplay) return this.preparingGameplay;
    const pending = Promise.all((Object.keys(audioClips) as AudioClip[])
      .map((key) => this.cache.load(key, audioClips[key].category === 'ui' ? 'ui' : 'gameplay')))
      .then(() => {});
    this.preparingGameplay = pending;
    void pending.finally(() => {
      if (this.preparingGameplay === pending) this.preparingGameplay = null;
    });
    return pending;
  }

  setGameplayAudio(active: boolean): void {
    if (this.gameplayAudio === active) return;
    this.gameplayAudio = active;
    if (active) { void this.prepareFlightAudio(); void this.prepareGameplay(); return; }
    // Crash changes the flight flag too. Let its already-started impact finish.
    this.cache.cancel('gameplay');
    this.cancelAudioScope('flight-loops');
    this.cancelAudioScope('danger');
    this.cancelAudioScope('timer');
    this.flightPresentation = null;
    this.preparingGameplay = null;
    this.desiredLoops.clear();
    this.stopClipLoops();
    this.stopEngineSource();
    this.enginePresentation = null;
    for (const key of ['wind','portalHum','outdoor','lake']) this.cache.drop(key);
  }

  setScenePaused(paused: boolean): void {
    if (this.scenePaused === paused) return;
    this.scenePaused = paused;
    if (paused) this.stopPresentation();
    else this.restoreLogicalAudioState();
  }

  updateDuelSearchAudio(active: boolean): void {
    if (!active) {
      this.duelSearchLoad = null;
      this.cancelAudioScope(DUEL_SEARCH_SCOPE);
      return;
    }
    if (!this.canPlay() || this.startRegisteredLoop('21D', 'duel-search-radar', { scope: DUEL_SEARCH_SCOPE })
      || this.duelSearchLoad || this.cache.get('duel-search-radar')) return;
    const load = this.prepareEvents(['21D'], DUEL_SEARCH_SCOPE);
    this.duelSearchLoad = load;
    void load.then(() => {
      if (this.duelSearchLoad !== load) return;
      this.duelSearchLoad = null;
      this.startRegisteredLoop('21D', 'duel-search-radar', { scope: DUEL_SEARCH_SCOPE });
    });
  }

  private startLoop(
    key: string, category: AudioCategory, scope: string, volume: number, rate: number, priority = 45,
  ): ClipLoop | undefined {
    const context = this.context;
    const buffer = this.cache.get(key);
    const output = this.categoryGains.get(category);
    if (!context || !buffer || !output || !this.canPlay()) return;
    const voice = this.reserveVoice(scope, priority);
    if (!voice) return;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = bounded(rate, .5, 2);
    const loop = audioAssets[key].loop;
    if (loop) {
      source.loopStart = loop[0];
      source.loopEnd = Math.min(loop[1], buffer.duration);
    }
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(bounded(volume, 0, 1), context.currentTime, .08);
    source.connect(gain);
    gain.connect(output);
    if (this.startTracked(source, [gain], 0, undefined, buffer, undefined, undefined, voice)) return { source, gain, voice };
  }

  /** Update a prepared loop at frame rate without allocating audio nodes. */
  startRegisteredLoop(id: AudioEventId, asset: ProductionAudioAssetId, options: EventOptions = {}) {
    const cue = audioEvents[id];
    if (!cue.assets.includes(asset) || !audioAssets[asset].loop) return;
    const category = asset === 'lab-ambience' ? 'engine'
      : cue.bus === 'music' || cue.bus === 'engine' || cue.bus === 'ui' ? cue.bus : 'impacts';
    const scope = options.scope ?? (cue.mode === 'scene_timeline' ? 'cinematic' : 'gameplay');
    const key = scope + ':' + asset;
    let existing = this.registeredLoops.get(key);
    if (existing?.stopping) {
      // One-shot menu/Free Fly state changes may return before a fade ends.
      this.stopVoice(existing.voice);
      existing = undefined;
    }
    if (existing) return existing.handle;
    const volume = registeredGain(id, asset, options.gain);
    const rate = options.rate ?? 1;
    const loop = this.startLoop(asset, category, scope, volume, rate, id === '21D' ? cue.priority : undefined);
    if (!loop) return;
    loop.volume = volume;
    loop.rate = rate;
    this.registeredLoops.set(key, loop);
    loop.voice.onStop = () => this.registeredLoops.delete(key);
    loop.handle = {
      update: (targetVolume, targetRate) => {
        if (!this.voices.has(loop.voice) || loop.stopping || !this.context) return;
        const updateVolume = registeredGain(id, asset, targetVolume);
        const now = this.context.currentTime;
        if (Math.abs(loop.volume! - updateVolume) >= .002) {
          loop.volume = updateVolume;
          loop.gain.gain.setTargetAtTime(bounded(updateVolume, 0, 1), now, .065);
        }
        if (Math.abs(loop.rate! - targetRate) >= .003) {
          loop.rate = targetRate;
          loop.source.playbackRate.setTargetAtTime(bounded(targetRate, .5, 2), now, .065);
        }
      },
      stop: () => this.fadeLoop(loop),
    };
    return loop.handle;
  }

  private fadeLoop(loop: ClipLoop): void {
    if (!this.context || !this.voices.has(loop.voice) || loop.stopping) return;
    loop.stopping = true;
    loop.gain.gain.setTargetAtTime(0, this.context.currentTime, .035);
    loop.source.stop(this.context.currentTime + .14);
  }

  setLoop(key: AudioClip, volume: number): void {
    if (volume > 0) this.desiredLoops.set(key, volume);
    else this.desiredLoops.delete(key);
    const context = this.context;
    const existing = this.loops.get(key);
    if (!context || !this.canPlay()) return;
    if (existing && this.voices.has(existing.voice)) {
      if (volume <= 0) this.fadeLoop(existing);
      else if (!existing.stopping) existing.gain.gain.setTargetAtTime(bounded(volume, 0, 1), context.currentTime, .15);
      return;
    }
    this.loops.delete(key);
    if (volume > 0) {
      const loop = this.startLoop(key, audioClips[key].category, key === 'portalHum' ? 'portal' : 'gameplay', volume, 1);
      if (loop) this.loops.set(key, loop);
    }
  }

  private stopClipLoops(): void {
    for (const loop of this.loops.values()) this.stopVoice(loop.voice);
    this.loops.clear();
  }

  private restoreClipLoops(): void { for (const [key, volume] of this.desiredLoops) this.setLoop(key, volume); }

  /** Group layers of a synthesized cue under the same logical voice. */
  playSynthesizedCue(play: () => void, priority = 30, duck = 0, scope = this.gameplayAudio ? 'gameplay' : 'ui'): void {
    const voice = this.reserveVoice(scope, priority, duck);
    if (!voice) return;
    const previous = this.synthGroup;
    this.synthGroup = voice;
    try { play(); }
    finally {
      this.synthGroup = previous;
      if (!voice.members.size) this.stopVoice(voice);
    }
  }

  playWarning(kind: 'lock' | 'incoming' = 'incoming', scope = 'danger'): boolean {
    if (!this.canPlay() || !this.cueReady('warning', 'danger', 3)) return true;
    if (this.playCue('06', { scope, gain: .7 }, kind)) return true;
    this.playSynthesizedCue(() => {
      if (kind === 'lock') {
        this.playTone(620, .11, 'triangle', .038, 520, 0, 'weapons');
        this.playTone(520, .11, 'triangle', .032, 440, .12, 'weapons');
      } else {
        this.playTone(880, .08, 'square', .05, 620, 0, 'weapons');
        this.playTone(760, .08, 'square', .045, 520, .1, 'weapons');
      }
    }, 75, .65, scope);
    return true;
  }
  playExplosion(kind:'normal'|'heavy'|'giant'|'crash'='normal',pan?:number,gain=.8):boolean {
    const played=this.playEffect(kind==='normal'?'explosion':kind==='heavy'?'heavyExplosion':kind==='giant'?'giantExplosion':'crash',{priority:true,gain,pan,cooldown:.2});
    if(played&&kind==='giant')this.playEffect('debris',{gain:.35,cooldown:.5});return played;
  }
  playMonster(kind:'growl'|'roar'|'attack'|'footstep'|'landing'|'charge'|'fireball'|'beam'|'clap'|'shockwave'|'smash'):void {
    if(kind==='growl'||kind==='roar'){if(!this.playEffect(kind,{gain:.7,cooldown:2,priority:true}))this.playTitanRoar();return;}
    const clip:AudioClip=kind==='footstep'?'heavyHit':kind==='landing'||kind==='smash'?'heavyExplosion':kind==='charge'?'activation':kind==='fireball'?'boost':kind==='beam'?'transit':kind==='clap'?'cut':kind==='shockwave'?'giantExplosion':'attack';
    if(!this.playEffect(clip,{gain:kind==='footstep' ? 0.3:.55,cooldown:kind==='footstep' ? 0.4:.8}))this.playTone(80,.25,'triangle',.06,35,0,'impacts');
    if(kind==='attack'||kind==='smash'||kind==='clap')this.playEffect('heavyHit',{gain:.3,cooldown:.8});
  }

  /** The directed M1 mix uses left for dialogue/effects and right for score. */
  async prepareStorySoundtrack(url: string, durationSeconds: number, signal: AbortSignal): Promise<StorySoundtrack | undefined> {
    const initial = this.context;
    if (!initial || initial.state === 'closed') return;
    const budget = Math.ceil((durationSeconds + .08) * initial.sampleRate) * 2 * Float32Array.BYTES_PER_ELEMENT;
    const releaseBudget = this.cache.reserveExternal(budget);
    if (!releaseBudget) return;
    let retained = false;
    try {
      const response = await fetch(url, { signal });
      if (!response.ok && !(location.protocol === 'capacitor:' && location.hostname === 'localhost' && response.status === 0)) return;
      const encoded = await response.arrayBuffer();
      if (signal.aborted || encoded.byteLength > 2 * 1024 * 1024) return;
      const buffer = await initial.decodeAudioData(encoded);
      if (signal.aborted || buffer.numberOfChannels !== 2 || Math.abs(buffer.duration - durationSeconds) > .08) return;
      let voice: Voice | undefined;
      let anchor = 0;
      let offset = 0;
      const stop = () => { if (voice) this.stopVoice(voice); };
      retained = true;
      return {
        play: (offsetMs) => {
          const context = this.context;
          const effects = this.categoryGains.get('impacts');
          const score = this.categoryGains.get('music');
          if (!context || !effects || !score || offsetMs / 1000 >= buffer.duration) return false;
          const group = this.reserveVoice('cinematic', 100);
          if (!group) return false;
          const source = context.createBufferSource();
          const splitter = context.createChannelSplitter(2);
          source.buffer = buffer;
          source.connect(splitter);
          splitter.connect(effects, 0);
          splitter.connect(score, 1);
          anchor = context.currentTime;
          offset = offsetMs;
          voice = this.startTracked(source, [splitter], anchor, undefined, buffer, offset / 1000, undefined, group);
          group.onStop = () => { voice = undefined; };
          return Boolean(voice);
        },
        position: () => voice && this.context?.state === 'running'
          ? offset + (this.context.currentTime - anchor) * 1000
          : undefined,
        stop,
        dispose: () => { stop(); releaseBudget(); },
      };
    } catch {
      return;
    } finally {
      if (!retained) releaseBudget();
    }
  }

  getLevels() {
    return { ...this.levels };
  }

  isMuted() {
    return this.muted;
  }

  setMuted(muted: boolean) {
    if (muted === this.muted) return;
    this.muted = muted;
    try { if (typeof window !== 'undefined') window.localStorage.setItem(MUTE_KEY, String(muted)); }
    catch { /* settings remain usable when storage is unavailable */ }
    if (muted) this.stopPresentation();
    this.applyLevels();
    if (!muted) this.restoreLogicalAudioState();
  }

  toggleMuted() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setLevel(category: AudioLevelKey, value: number, persist = true) {
    this.levels[category] = clampPercent(value);
    if (persist && typeof window !== 'undefined') {
      try { window.localStorage.setItem(AUDIO_LEVELS_KEY, JSON.stringify(this.levels)); }
      catch { /* the live mix still updates */ }
    }
    this.applyLevels();
  }

  install() {
    if (typeof document === 'undefined' || this.uiListenerInstalled) return;
    this.uiListenerInstalled = true;
    const unlockFromGesture = () => {
      if (!this.unlocked || this.resumeFallbackArmed || this.context?.state !== 'running') void this.unlock();
    };
    document.addEventListener('pointerdown', unlockFromGesture, { capture: true });
    document.addEventListener('keydown', (event) => {
      if (!event.metaKey && !event.ctrlKey && !event.altKey && !isEditableTarget(event.target)) {
        void this.unlock();
      }
    }, { capture: true });
    const clickCues = new WeakMap<MouseEvent, 'back' | 'tap'>();
    document.addEventListener('click', (event) => {
      if (!event.isTrusted) return;
      const target = event.target instanceof Element
        ? event.target.closest('button, [role="button"], [role="tab"], [role="switch"], input[type="button"], input[type="submit"], input[type="checkbox"], input[type="radio"]')
        : null;
      if (!target || isDisabledControl(target) || target.closest('[data-audio-manual]')) return;
      const label = `${target.getAttribute('aria-label') ?? ''} ${target.textContent ?? ''}`.trim();
      // Button handlers can disable the control or redraw it before the click bubbles.
      clickCues.set(event, /\b(back|close|cancel|return)\b/i.test(label) ? 'back' : 'tap');
    }, { capture: true });
    document.addEventListener('click', (event) => {
      const cue = clickCues.get(event);
      if (!cue || event.defaultPrevented) return;
      if (cue === 'back') this.playBack();
      else this.playUiClick();
    });
    window.addEventListener('airport-chaos-ui-back', () => this.playBack());
    this.installLifecycleHandling();
  }

  async unlock() {
    if (this.lifecycleResume) await this.lifecycleResume;
    if (this.unlocked && !this.resumeFallbackArmed && !this.graphInvalidated && this.context?.state === 'running') {
      return true;
    }
    let context = this.ensureContext();
    if (!context) return false;
    let running = await this.resumeContext(context, 'gesture', [0]);
    if (!running && this.context === context && this.contextState(context) !== 'closed') {
      context = this.rebuildContext('gesture-rebuild');
      running = Boolean(context && await this.resumeContext(context, 'gesture-rebuild', [0]));
    }
    this.unlocked = running;
    if (!running) {
      this.resumeFallbackArmed = true;
      return false;
    }
    this.resumeFallbackArmed = false;
    this.graphInvalidated = false;
    if (!this.openingAttempted) {
      this.openingAttempted = true;
      const started = Date.now();
      let alreadyOpened = false;
      try { alreadyOpened = window.sessionStorage.getItem('airport-chaos-opening-audio') === 'yes'; } catch { /* storage is optional */ }
      if (!alreadyOpened) void this.prepareEvents(['29D'], 'opening').then(() => {
        if (Date.now() - started > 1500 || !this.playRegisteredEvent('29D', { scope: 'opening' })) return;
        try { window.sessionStorage.setItem('airport-chaos-opening-audio', 'yes'); } catch { /* storage is optional */ }
      });
    }
    this.restoreLogicalAudioState();
    return true;
  }

  setMenuMusicDesired(desired: boolean) {
    if (desired) { this.setFreeFlyMusic(false); this.setGameplayAudio(false); this.resetGameplayAudio(); }
    this.menuMusicDesired = desired;
    if (!desired) {
      const loop = this.registeredLoops.get('menu:menu-music');
      if (loop) this.fadeLoop(loop);
      this.cache.cancel('menu');
      this.menuPresentation = null;
    }
    if (!this.context || !this.musicMix) return;
    const now = this.context.currentTime;
    this.musicMix.gain.cancelScheduledValues(now);
    this.musicMix.gain.setValueAtTime(Math.max(0.0001, this.musicMix.gain.value), now);
    this.musicMix.gain.exponentialRampToValueAtTime(desired ? 1 : 0.0001, now + (desired ? 0.45 : 0.8));
    if (desired && this.unlocked && !this.muted && !document.hidden) {
      this.startMenuMusic();
      return;
    }
    if (this.musicStopTimer !== null) window.clearTimeout(this.musicStopTimer);
    this.musicStopTimer = window.setTimeout(() => {
      if (!this.menuMusicDesired) this.stopMenuScheduler();
    }, 850);
  }

  /** Short synthesized creature growl; reuses the existing noise buffer and impact bus. */
  playTitanRoar(): void {
    if(this.playEffect('growl',{priority:true,cooldown:2}))return;
    const context=this.context;
    if (!context || !this.canPlay()) return;
    this.playSynthesizedCue(() => {
      this.playNoise('impacts',context.currentTime,.95,.13,'bandpass',290);
      this.playTone(86,1.05,'sawtooth',.085,32,0,'impacts');
      this.playTone(137,.65,'triangle',.055,52,.12,'impacts');
    }, 75, 0.65);
  }

  playTone(
    frequency: number,
    duration: number,
    type: OscillatorType,
    gain: number,
    endFrequency?: number,
    delay = 0,
    category: Exclude<AudioCategory, 'music'> = 'ui',
    scope?: string,
  ) {
    const context = this.context;
    const output = this.categoryGains.get(category);
    if (!context || !output || context.state !== 'running' || this.muted) return;
    if(this.scenePaused||this.backgrounded||this.adActive)return;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const toneGain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
    toneGain.gain.setValueAtTime(0.0001, start);
    toneGain.gain.exponentialRampToValueAtTime(gain, start + Math.min(0.015, duration * 0.4));
    toneGain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(toneGain);
    toneGain.connect(output);
    const scopedVoice = scope ? this.reserveVoice(scope, 30) : undefined;
    if (scope && !scopedVoice) { oscillator.disconnect(); toneGain.disconnect(); return; }
    this.startTracked(oscillator, [toneGain], start, start + duration + .02, undefined, undefined, undefined, scopedVoice);
  }

  updateEngine(frequency: number, gain: number, frequencyTimeConstant = 0.05, gainTimeConstant = frequencyTimeConstant) {
    this.enginePresentation = { frequency, gain, frequencyTimeConstant, gainTimeConstant };
    const context = this.context;
    const output = this.categoryGains.get('engine');
    if (!context || !output || context.state !== 'running' || !this.canPlay()) return;
    this.applyEnginePresentation(context, output, this.enginePresentation);
  }

  startIntercityWind():()=>void {
    const loop = this.startLoop('wind', 'engine', 'portal', .12, 1);
    if (loop) return () => this.fadeLoop(loop);
    const context=this.context,output=this.categoryGains.get('engine');
    if(!context||!output||!this.canPlay())return ()=>{};
    const source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain();
    source.buffer=this.getNoiseBuffer();source.loop=true;filter.type='lowpass';filter.frequency.value=780;
    gain.gain.setValueAtTime(.0001,context.currentTime);gain.gain.linearRampToValueAtTime(.08,context.currentTime+.8);
    source.connect(filter);filter.connect(gain);gain.connect(output);
    const voice = this.reserveVoice('portal', 45);
    if (!voice) { source.disconnect(); filter.disconnect(); gain.disconnect(); return () => {}; }
    this.startTracked(source, [filter, gain], 0, undefined, source.buffer ?? undefined, undefined, undefined, voice);
    return () => this.stopVoice(voice);
  }

  playUiClick() {
    if (this.playCue('26A', { scope: 'ui' })) return;
    if(this.playEffect('click',{cooldown:.09}))return;
    const context = this.context;
    if (!context || !this.canPlay()) return;
    const now = context.currentTime;
    if (now < this.uiClickActiveUntil) return;
    this.uiClickActiveUntil = now + 0.055;
    this.playSynthesizedCue(() => {
      this.playPitchDrop('ui', 145, 78, 0.075, 0.1, now);
      this.playPitchDrop('ui', 92, 58, 0.09, 0.04, now + 0.012, 'triangle');
      this.playNoise('ui', now, 0.045, 0.026, 'bandpass', 920);
    }, 30, 0);
  }

  playConfirm() {
    if(this.playEffect('confirm',{cooldown:.09}))return;
    const context = this.context;
    if (!context || !this.canPlay()) return;
    const now = context.currentTime;
    if (now < this.confirmActiveUntil) return;
    this.confirmActiveUntil = now + 1;
    if (this.musicMix && this.menuMusicDesired) {
      this.musicMix.gain.cancelScheduledValues(now);
      this.musicMix.gain.setValueAtTime(Math.max(0.0001, this.musicMix.gain.value), now);
      this.musicMix.gain.linearRampToValueAtTime(0.72, now + 0.055);
      this.musicMix.gain.setValueAtTime(0.72, now + 0.68);
      this.musicMix.gain.linearRampToValueAtTime(1, now + 1.05);
    }
    this.playSynthesizedCue(() => {
      this.scheduleConfirmMechanicalLock(now);
      this.playPitchDrop('ui', 86, 30, 0.58, 0.34, now + 0.045);
      this.playNoise('ui', now + 0.045, 0.28, 0.12, 'lowpass', 720);
      this.scheduleConfirmPowerRise(now + 0.105);
      this.scheduleConfirmHeroicSting(now + 0.54);
    }, 55, 0);
  }

  private scheduleConfirmMechanicalLock(startTime: number) {
    const context = this.context;
    const output = this.categoryGains.get('ui');
    if (!context || !output) return;
    [186, 112].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.type = index === 0 ? 'square' : 'triangle';
      oscillator.frequency.setValueAtTime(frequency, startTime + index * 0.028);
      oscillator.frequency.exponentialRampToValueAtTime(frequency * 0.58, startTime + 0.075 + index * 0.028);
      envelope.gain.setValueAtTime(index === 0 ? 0.075 : 0.105, startTime + index * 0.028);
      envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.085 + index * 0.028);
      oscillator.connect(envelope);
      envelope.connect(output);
      this.startTracked(oscillator, [envelope], startTime + index * .028, startTime + .1 + index * .028);
    });
    this.playNoise('ui', startTime, 0.075, 0.055, 'bandpass', 1120);
  }

  private scheduleConfirmPowerRise(startTime: number) {
    const context = this.context;
    const output = this.categoryGains.get('ui');
    const noise = this.getNoiseBuffer();
    if (!context || !output || !noise) return;
    const noiseSource = context.createBufferSource();
    const noiseFilter = context.createBiquadFilter();
    const noiseEnvelope = context.createGain();
    noiseSource.buffer = noise;
    noiseFilter.type = 'bandpass';
    noiseFilter.Q.value = 0.75;
    noiseFilter.frequency.setValueAtTime(420, startTime);
    noiseFilter.frequency.exponentialRampToValueAtTime(2_800, startTime + 0.58);
    noiseEnvelope.gain.setValueAtTime(0.0001, startTime);
    noiseEnvelope.gain.linearRampToValueAtTime(0.105, startTime + 0.46);
    noiseEnvelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.66);
    noiseSource.connect(noiseFilter);
    noiseFilter.connect(noiseEnvelope);
    noiseEnvelope.connect(output);
    this.startTracked(noiseSource, [noiseFilter, noiseEnvelope], startTime, undefined, noise, 0, .65);
    [92, 138].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const filter = context.createBiquadFilter();
      const envelope = context.createGain();
      oscillator.type = index === 0 ? 'sawtooth' : 'triangle';
      oscillator.frequency.setValueAtTime(frequency, startTime);
      oscillator.frequency.exponentialRampToValueAtTime(frequency * 2.35, startTime + 0.58);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(390, startTime);
      filter.frequency.exponentialRampToValueAtTime(1_850, startTime + 0.58);
      envelope.gain.setValueAtTime(0.0001, startTime);
      envelope.gain.linearRampToValueAtTime(index === 0 ? 0.04 : 0.027, startTime + 0.42);
      envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.68);
      oscillator.connect(filter);
      filter.connect(envelope);
      envelope.connect(output);
      this.startTracked(oscillator, [filter, envelope], startTime, startTime + .7);
    });
  }

  private scheduleConfirmHeroicSting(startTime: number) {
    const context = this.context;
    const output = this.categoryGains.get('ui');
    if (!context || !output) return;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1_050, startTime);
    filter.frequency.linearRampToValueAtTime(1_750, startTime + 0.16);
    filter.connect(output);
    [220, 293.66, 369.99].forEach((frequency, index) => {
      for (const detune of [-5, 5]) {
        const oscillator = context.createOscillator();
        const envelope = context.createGain();
        oscillator.type = detune < 0 ? 'sawtooth' : 'triangle';
        oscillator.frequency.setValueAtTime(frequency, startTime);
        oscillator.frequency.exponentialRampToValueAtTime(frequency * 1.1225, startTime + 0.24);
        oscillator.detune.value = detune;
        envelope.gain.setValueAtTime(0.0001, startTime);
        envelope.gain.linearRampToValueAtTime(0.025 - index * 0.003, startTime + 0.045);
        envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.38);
        oscillator.connect(envelope);
        envelope.connect(filter);
        this.startTracked(oscillator, [envelope, filter], startTime, startTime + .4);
      }
    });
    this.playNoise('ui', startTime, 0.2, 0.045, 'bandpass', 1_650);
  }

  playBack() {
    if (this.playCue('26B', { scope: 'ui' })) return;
    if(this.playEffect('back',{cooldown:.09}))return;
    const context = this.context;
    if (!context || !this.canPlay()) return;
    const now = context.currentTime;
    this.playSynthesizedCue(() => {
      this.playPitchDrop('ui', 185, 88, 0.11, 0.085, now, 'triangle');
      this.playNoise('ui', now, 0.06, 0.03, 'bandpass', 650);
    }, 30, 0);
  }

  playDestroyConfirm() {
    if(this.playExplosion())return;
    const context = this.context;
    if (!context || !this.canPlay()) return;
    const now = context.currentTime;
    this.priorityImpactUntil = now + 1.05;
    this.playSynthesizedCue(() => {
      this.playPitchDrop('impacts', 82, 29, 0.52, 0.42, now);
      this.playPitchDrop('impacts', 168, 48, 0.34, 0.22, now + 0.015, 'sawtooth');
      this.playNoise('impacts', now, 0.42, 0.25, 'lowpass', 780);
      this.playMetalTail(now + 0.04);
      this.playChord('impacts', [196, 246.94, 293.66], now + 0.21, 0.42, 0.045);
    }, 75, 0.65);
  }

  playReward() {
    if(this.playEffect('reward',{priority:true,cooldown:1}))return;
    const context = this.context;
    if (!context || !this.canPlay()) return;
    const now = context.currentTime;
    if (now < this.rewardActiveUntil || now < this.priorityImpactUntil) return;
    this.rewardActiveUntil = now + 0.9;
    this.playSynthesizedCue(() => {
      this.scheduleRewardRise(now);
      this.playPitchDrop('impacts', 92, 44, 0.26, 0.17, now + 0.16);
      this.playChord('impacts', [293.66, 369.99, 440], now + 0.28, 0.44, 0.038);
      this.playNoise('impacts', now + 0.16, 0.18, 0.055, 'bandpass', 1_750);
    }, 55, 0.35);
  }

  playHitConfirm() {
    if(this.playEffect('hit',{cooldown:.08}))return;
    const context = this.context;
    if (!context || !this.canPlay()) return;
    const now = context.currentTime;
    if (now < this.hitActiveUntil) return;
    this.hitActiveUntil = now + 0.075;
    this.playSynthesizedCue(() => {
      this.playPitchDrop('impacts', 1_100, 640, 0.085, 0.055, now, 'square');
      this.playPitchDrop('impacts', 235, 118, 0.09, 0.032, now, 'sawtooth');
      this.playNoise('impacts', now, 0.07, 0.046, 'bandpass', 2_350);
    }, 35, 0);
  }

  playPurchaseSuccess() {
    if (this.playCue('27C', { scope: 'ui' })) return;
    if(this.playEffect('purchase',{priority:true,cooldown:1}))return;
    const context = this.context;
    if (!context || !this.canPlay()) return;
    const now = context.currentTime;
    if (now < this.purchaseActiveUntil) return;
    this.purchaseActiveUntil = now + 1.2;
    this.priorityImpactUntil = now + 1.2;
    this.playSynthesizedCue(() => {
      this.scheduleConfirmMechanicalLock(now);
      this.playPitchDrop('impacts', 78, 28, 0.62, 0.38, now + 0.045);
      this.playNoise('impacts', now + 0.05, 0.32, 0.14, 'lowpass', 690);
      this.schedulePurchaseFinish(now + 0.34);
    }, 65, 0.35);
  }

  private scheduleRewardRise(startTime: number) {
    const context = this.context;
    const output = this.categoryGains.get('impacts');
    if (!context || !output) return;
    [196, 293.66].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const filter = context.createBiquadFilter();
      const envelope = context.createGain();
      oscillator.type = index === 0 ? 'triangle' : 'sawtooth';
      oscillator.frequency.setValueAtTime(frequency, startTime);
      oscillator.frequency.exponentialRampToValueAtTime(frequency * 1.5, startTime + 0.34);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(780, startTime);
      filter.frequency.linearRampToValueAtTime(2_100, startTime + 0.34);
      envelope.gain.setValueAtTime(0.0001, startTime);
      envelope.gain.linearRampToValueAtTime(index === 0 ? 0.037 : 0.023, startTime + 0.2);
      envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.42);
      oscillator.connect(filter);
      filter.connect(envelope);
      envelope.connect(output);
      this.startTracked(oscillator, [filter, envelope], startTime, startTime + .44);
    });
  }

  private schedulePurchaseFinish(startTime: number) {
    const context = this.context;
    const output = this.categoryGains.get('impacts');
    const noise = this.getNoiseBuffer();
    if (!context || !output || !noise) return;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.Q.value = 0.8;
    filter.frequency.setValueAtTime(650, startTime);
    filter.frequency.exponentialRampToValueAtTime(3_200, startTime + 0.52);
    envelope.gain.setValueAtTime(0.0001, startTime);
    envelope.gain.linearRampToValueAtTime(0.085, startTime + 0.36);
    envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.62);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(output);
    this.startTracked(source, [filter, envelope], startTime, undefined, noise, 0, .63);
    [220, 277.18, 369.99].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const toneEnvelope = context.createGain();
      oscillator.type = index === 0 ? 'triangle' : 'sawtooth';
      oscillator.frequency.setValueAtTime(frequency, startTime + 0.18);
      oscillator.frequency.exponentialRampToValueAtTime(frequency * 1.1892, startTime + 0.48);
      toneEnvelope.gain.setValueAtTime(0.0001, startTime + 0.18);
      toneEnvelope.gain.linearRampToValueAtTime(0.033 - index * 0.004, startTime + 0.3);
      toneEnvelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.72);
      oscillator.connect(toneEnvelope);
      toneEnvelope.connect(output);
      this.startTracked(oscillator, [toneEnvelope], startTime + .18, startTime + .74);
    });
  }

  private ensureContext() {
    if (this.context && this.contextState(this.context) !== 'closed') return this.context;
    if (this.context) this.clearGraphReferences();
    if (typeof window === 'undefined') return null;
    const AudioContextCtor = window.AudioContext
      ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return null;
    const context = new AudioContextCtor();
    const generation = ++this.contextGeneration;
    const master = context.createGain();
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -11;
    compressor.knee.value = 8;
    compressor.ratio.value = 8;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.16;
    master.connect(compressor);
    // The compressor shapes the mix; this final ceiling catches attack transients.
    const limiter = context.createWaveShaper();
    limiter.curve = Float32Array.from({ length: 1025 }, (_, i) => bounded(i / 512 - 1, -.84, .84));
    compressor.connect(limiter);
    limiter.connect(context.destination);
    limiter.oversample = '2x';
    this.limiter = limiter;
    this.context = context;
    this.masterGain = master;
    this.compressor = compressor;
    for (const category of ['music', 'ui', 'engine', 'weapons', 'impacts', 'narration'] as const) {
      const gain = context.createGain();
      gain.connect(master);
      this.categoryGains.set(category, gain);
    }
    this.musicMix = context.createGain();
    this.musicMix.gain.value = this.menuMusicDesired ? 1 : 0.0001;
    this.musicMix.connect(this.categoryGains.get('music')!);
    this.contextStateListener = () => {
      this.logLifecycle('context-statechange', context, generation);
      if (this.context !== context || this.backgrounded || !this.unlocked) return;
      const state = this.contextState(context);
      if (state === 'interrupted' || state === 'suspended') {
        this.graphInvalidated = true;
        this.stopPresentation();
        this.resumeFallbackArmed = true;
      } else if (state === 'running' && this.graphInvalidated) {
        this.requestForegroundRecovery('device-resumed');
      }
    };
    context.addEventListener('statechange', this.contextStateListener);
    this.applyLevels();
    this.logLifecycle('context-created', context, generation);
    return context;
  }

  private contextState(context: AudioContext): ExtendedAudioContextState {
    return context.state as ExtendedAudioContextState;
  }

  private logLifecycle(event: string, context = this.context, generation = this.contextGeneration, detail = '') {
    const state = context ? this.contextState(context) : 'none';
    console.info('[AirportChaosAudio]', JSON.stringify({ event, state, generation, detail }));
  }

  private clearGraphReferences() {
    this.stopPresentation();
    this.musicMix?.disconnect();
    for (const gain of this.categoryGains.values()) gain.disconnect();
    this.categoryGains.clear();
    this.masterGain?.disconnect();
    this.compressor?.disconnect();
    this.limiter?.disconnect();
    this.limiter = null;
    this.musicMix = null;
    this.masterGain = null;
    this.compressor = null;
    this.noiseBuffer = null;
    this.cache.reserveSynthesized(0);
    this.context = null;
    this.contextStateListener = null;
    this.confirmActiveUntil = 0;
    this.uiClickActiveUntil = 0;
    this.hitActiveUntil = 0;
    this.rewardActiveUntil = 0;
    this.purchaseActiveUntil = 0;
    this.priorityImpactUntil = 0;
  }

  private rebuildContext(reason: string) {
    const previous = this.context;
    const previousGeneration = this.contextGeneration;
    const previousStateListener = this.contextStateListener;
    this.stopMenuScheduler(false);
    if (this.musicStopTimer !== null) window.clearTimeout(this.musicStopTimer);
    this.musicStopTimer = null;
    if (previous && previousStateListener) previous.removeEventListener('statechange', previousStateListener);
    this.logLifecycle('context-rebuild', previous, this.contextGeneration, reason);
    this.clearGraphReferences();
    if (previous && this.contextState(previous) !== 'closed') {
      void previous.close().then(
        () => this.logLifecycle('old-context-closed', previous, previousGeneration, reason),
        () => this.logLifecycle('old-context-close-failed', previous, previousGeneration, reason),
      );
    }
    return this.ensureContext();
  }

  private stopEngineSource() {
    if (this.engineVoice) this.stopVoice(this.engineVoice);
    this.engineVoice = null;
    this.engineOscillator = null;
    this.engineGain = null;
  }

  private applyEnginePresentation(context: AudioContext, output: GainNode, state: EnginePresentationState) {
    if (!this.canPlay()) return;
    if (!this.engineVoice || !this.voices.has(this.engineVoice)) {
      this.stopEngineSource();
      const voice = this.reserveVoice('gameplay', 50);
      if (!voice) return;
      const oscillator = context.createOscillator();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();
      oscillator.type = 'sawtooth';
      filter.type = 'lowpass';
      filter.frequency.value = 180;
      gain.gain.value = 0;
      oscillator.connect(filter);
      filter.connect(gain);
      gain.connect(output);
      if (!this.startTracked(oscillator, [filter, gain], 0, undefined, undefined, undefined, undefined, voice)) return;
      this.engineVoice = voice;
      this.engineOscillator = oscillator;
      this.engineGain = gain;
    }
    this.engineOscillator!.frequency.setTargetAtTime(state.frequency, context.currentTime, state.frequencyTimeConstant);
    this.engineGain!.gain.setTargetAtTime(state.gain, context.currentTime, state.gainTimeConstant);
  }

  private applyLevels() {
    if (!this.context || !this.masterGain) return;
    const now = this.context.currentTime;
    const setGain = (gain: GainNode | undefined | null, value: number, release = .025) => {
      if (!gain || this.routedLevels.get(gain) === value) return;
      const previous = this.routedLevels.get(gain) ?? gain.gain.value;
      this.routedLevels.set(gain, value);
      gain.gain.setTargetAtTime(value, now, value > previous ? release : .025);
    };
    setGain(this.masterGain, this.muted || this.adActive ? 0 : this.levels.master / 100);
    let duck = 0, narrationDuck = 0;
    for (const voice of this.voices) {
      duck = Math.max(duck, voice.duck);
      if (voice.priority === 100) narrationDuck = Math.max(narrationDuck, voice.duck);
    }
    setGain(this.categoryGains.get('music'), (this.levels.music / 100) * .62 * (1 - duck), .15);
    setGain(this.categoryGains.get('ui'), this.levels.ui / 100);
    setGain(this.categoryGains.get('narration'), this.levels.ui / 100);
    setGain(this.categoryGains.get('engine'), (this.levels.engine / 100) * (1 - duck), .15);
    setGain(this.categoryGains.get('weapons'), (this.levels.combat / 100) * 1.05 * (1 - narrationDuck), .15);
    setGain(this.categoryGains.get('impacts'), (this.levels.combat / 100) * 1.05 * (1 - narrationDuck), .15);
  }

  private playPitchDrop(
    category: Exclude<AudioCategory, 'music'>,
    startFrequency: number,
    endFrequency: number,
    duration: number,
    gain: number,
    startTime: number,
    type: OscillatorType = 'sine',
  ) {
    const context = this.context;
    const output = this.categoryGains.get(category);
    if (!context || !output) return;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    const saturator = context.createWaveShaper();
    saturator.curve = new Float32Array(Array.from({ length: 256 }, (_, index) => {
      const x = (index / 255) * 2 - 1;
      return Math.tanh(x * 2.2);
    }));
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(startFrequency, startTime);
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, startTime + duration);
    envelope.gain.setValueAtTime(Math.max(0.0001, gain), startTime);
    envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    oscillator.connect(envelope);
    envelope.connect(saturator);
    saturator.connect(output);
    this.startTracked(oscillator, [envelope, saturator], startTime, startTime + duration + .01);
  }

  private getNoiseBuffer() {
    if (!this.context) return null;
    if (this.noiseBuffer) return this.noiseBuffer;
    const length = Math.ceil(this.context.sampleRate * 0.65);
    if (!this.cache.reserveSynthesized(length * 4)) return null;
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) {
      const envelope = 1 - index / length;
      channel[index] = (Math.random() * 2 - 1) * envelope;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private playNoise(
    category: Exclude<AudioCategory, 'music'>,
    startTime: number,
    duration: number,
    gain: number,
    filterType: BiquadFilterType,
    frequency: number,
  ) {
    const context = this.context;
    const output = this.categoryGains.get(category);
    const buffer = this.getNoiseBuffer();
    if (!context || !output || !buffer) return;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    source.buffer = buffer;
    filter.type = filterType;
    filter.frequency.value = frequency;
    filter.Q.value = filterType === 'bandpass' ? 1.2 : 0.6;
    envelope.gain.setValueAtTime(Math.max(0.0001, gain), startTime);
    envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(output);
    this.startTracked(source, [filter, envelope], startTime, undefined, buffer, 0, Math.min(duration, buffer.duration));
  }

  private playChord(category: Exclude<AudioCategory, 'music'>, frequencies: number[], startTime: number, duration: number, gain: number) {
    const context = this.context;
    const output = this.categoryGains.get(category);
    if (!context || !output) return;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1150;
    filter.Q.value = 0.7;
    filter.connect(output);
    frequencies.forEach((frequency) => {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.type = 'sawtooth';
      oscillator.frequency.value = frequency;
      envelope.gain.setValueAtTime(Math.max(0.0001, gain), startTime);
      envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
      oscillator.connect(envelope);
      envelope.connect(filter);
      this.startTracked(oscillator, [envelope, filter], startTime, startTime + duration + .01);
    });
  }

  private playMetalTail(startTime: number) {
    const context = this.context;
    const output = this.categoryGains.get('impacts');
    if (!context || !output) return;
    [620, 913, 1280].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.type = index === 1 ? 'square' : 'triangle';
      oscillator.frequency.value = frequency;
      envelope.gain.setValueAtTime(0.022, startTime);
      envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.34 + index * 0.05);
      oscillator.connect(envelope);
      envelope.connect(output);
      this.startTracked(oscillator, [envelope], startTime, startTime + .56);
    });
  }

  private startMenuMusic() {
    const context = this.context;
    if (!context || context.state !== 'running' || !this.musicMix || !this.menuMusicDesired || !this.canPlay()) return;
    if (this.musicStopTimer !== null) {
      window.clearTimeout(this.musicStopTimer);
      this.musicStopTimer = null;
    }
    if (this.startRegisteredLoop('29A', 'menu-music', { scope: 'menu', gain: .55 })) {
      this.stopMenuScheduler(false);
      return;
    }
    if (!this.menuPresentation) {
      const request = this.prepareEvents(['29A'], 'menu');
      this.menuPresentation = request;
      void request.then(() => {
        if (this.menuPresentation !== request) return;
        this.menuPresentation = null;
        if (this.menuMusicDesired && this.startRegisteredLoop('29A', 'menu-music', { scope: 'menu', gain: .55 }))
          this.stopMenuScheduler(false);
      });
    }
    if (this.musicTimer !== null) return;
    this.nextMusicStepTime = context.currentTime + 0.05;
    this.scheduleMusic();
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 100);
  }

  private stopMenuScheduler(resetStep = true) {
    if (this.musicTimer !== null) window.clearInterval(this.musicTimer);
    this.musicTimer = null;
    if (this.musicVoice) this.stopVoice(this.musicVoice);
    this.musicVoice = null;
    if (resetStep) this.musicStep = 0;
  }

  private scheduleMusic() {
    const context = this.context;
    if (!context || !this.musicMix || !this.menuMusicDesired || !this.canPlay()) return;
    if (!this.musicVoice || !this.voices.has(this.musicVoice)) {
      this.musicVoice = this.reserveVoice('menu-music', 25) ?? null;
      if (!this.musicVoice) return;
    }
    this.nextMusicStepTime = Math.max(this.nextMusicStepTime, context.currentTime);
    const stepDuration = 60 / 100 / 4;
    while (this.nextMusicStepTime < context.currentTime + 0.42) {
      this.schedulingMenu = true;
      try { this.scheduleMusicStep(this.musicStep, this.nextMusicStepTime); }
      finally { this.schedulingMenu = false; }
      this.musicStep = (this.musicStep + 1) % 128;
      this.nextMusicStepTime += stepDuration;
    }
  }

  private scheduleMusicStep(step: number, startTime: number) {
    const musicOutput = this.musicMix;
    const context = this.context;
    if (!context || !musicOutput) return;
    const bar = Math.floor(step / 16);
    const localStep = step % 16;
    const intro = step < 16;
    const breakdown = step >= 96 && step < 112;
    const kickSteps = intro ? [0, 10] : breakdown ? [0, 10, 14] : [0, 3, 7, 10, 14];
    if (kickSteps.includes(localStep)) this.scheduleMusicKick(startTime, musicOutput, intro ? 0.78 : 1);
    if ([4, 12].includes(localStep)) this.scheduleMusicSnare(startTime, musicOutput, intro ? 0.72 : 1);
    const hatHit = intro ? [3, 7, 11, 15].includes(localStep) : localStep % 2 === 1 || (!breakdown && [14].includes(localStep));
    if (hatHit) this.scheduleMusicHat(startTime, musicOutput, localStep >= 13 && !intro ? 0.027 : 0.018);

    const roots = [36.71, 36.71, 41.2, 32.7, 36.71, 43.65, 41.2, 32.7];
    const root = roots[bar];
    const bassSteps = intro ? [0, 10] : breakdown ? [0, 7, 10] : [0, 3, 7, 10, 14];
    if (bassSteps.includes(localStep)) {
      const movement = localStep === 7 ? 1.1225 : localStep === 14 ? 1.1892 : 1;
      this.scheduleMusicBass(startTime, root * movement, musicOutput, intro ? 0.72 : 1);
    }
    if ([0, 4, 8, 12].includes(localStep)) {
      this.scheduleMusicPulse(startTime, root * 3, musicOutput, intro || breakdown ? 0.72 : 1.08);
    }

    const motifs: Record<number, number[]> = {
      16: [146.83, 174.61, 220],
      24: [164.81, 196, 246.94],
      32: [174.61, 220, 293.66],
      40: [196, 246.94, 329.63],
      48: [146.83, 220, 293.66],
      56: [174.61, 261.63, 349.23],
      64: [174.61, 233.08, 293.66],
      72: [196, 246.94, 329.63],
      80: [174.61, 220, 293.66],
      88: [164.81, 220, 277.18],
      112: [146.83, 220, 293.66],
      120: [174.61, 233.08, 349.23],
    };
    if (motifs[step]) this.scheduleMusicMotif(startTime, motifs[step], musicOutput, step >= 112 ? 1.28 : 1.16);
    if ([0, 32, 64, 96].includes(step)) this.scheduleMusicImpact(startTime, musicOutput, step === 0 ? 0.78 : 1);
    if ([12, 60, 124].includes(step)) this.scheduleMusicRiser(startTime, musicOutput);
  }

  private scheduleMusicKick(startTime: number, output: AudioNode, strength: number) {
    const context = this.context!;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(148, startTime);
    oscillator.frequency.exponentialRampToValueAtTime(41, startTime + 0.17);
    envelope.gain.setValueAtTime(0.36 * strength, startTime);
    envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.25);
    oscillator.connect(envelope);
    envelope.connect(output);
    this.startTracked(oscillator, [envelope], startTime, startTime + .26);
    const clickBuffer = this.getNoiseBuffer();
    if (clickBuffer) {
      const click = context.createBufferSource();
      const highpass = context.createBiquadFilter();
      const clickEnvelope = context.createGain();
      click.buffer = clickBuffer;
      highpass.type = 'highpass';
      highpass.frequency.value = 1_900;
      clickEnvelope.gain.setValueAtTime(0.045 * strength, startTime);
      clickEnvelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.026);
      click.connect(highpass);
      highpass.connect(clickEnvelope);
      clickEnvelope.connect(output);
      this.startTracked(click, [highpass, clickEnvelope], startTime, undefined, clickBuffer, 0, .03);
    }
  }

  private scheduleMusicSnare(startTime: number, output: AudioNode, strength: number) {
    const context = this.context!;
    const buffer = this.getNoiseBuffer();
    if (!buffer) return;
    [0, 0.018, 0.037].forEach((offset, index) => {
      const source = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const envelope = context.createGain();
      source.buffer = buffer;
      filter.type = 'bandpass';
      filter.frequency.value = 1_500 + index * 500;
      filter.Q.value = 0.72;
      envelope.gain.setValueAtTime((index === 0 ? 0.105 : 0.048) * strength, startTime + offset);
      envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + offset + 0.13);
      source.connect(filter);
      filter.connect(envelope);
      envelope.connect(output);
      this.startTracked(source, [filter, envelope], startTime + offset, undefined, buffer, 0, .14);
    });
    const body = context.createOscillator();
    const bodyEnvelope = context.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(190, startTime);
    body.frequency.exponentialRampToValueAtTime(118, startTime + 0.1);
    bodyEnvelope.gain.setValueAtTime(0.05 * strength, startTime);
    bodyEnvelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.12);
    body.connect(bodyEnvelope);
    bodyEnvelope.connect(output);
    this.startTracked(body, [bodyEnvelope], startTime, startTime + .13);
  }

  private scheduleMusicHat(startTime: number, output: AudioNode, gain: number) {
    const context = this.context!;
    const buffer = this.getNoiseBuffer();
    if (!buffer) return;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    source.buffer = buffer;
    filter.type = 'highpass';
    filter.frequency.value = 5_900;
    envelope.gain.setValueAtTime(gain, startTime);
    envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.042);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(output);
    this.startTracked(source, [filter, envelope], startTime, undefined, buffer, 0, .04);
  }

  private scheduleMusicBass(startTime: number, frequency: number, output: AudioNode, strength: number) {
    const context = this.context!;
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    filter.type = 'lowpass';
    filter.frequency.value = 255;
    filter.Q.value = 0.95;
    envelope.gain.setValueAtTime(0.102 * strength, startTime);
    envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.52);
    filter.connect(envelope);
    envelope.connect(output);
    (['sine', 'triangle', 'sawtooth'] as const).forEach((type, index) => {
      const oscillator = context.createOscillator();
      oscillator.type = type;
      const harmonic = index === 0 ? 1 : index === 1 ? 2 : 4;
      oscillator.frequency.setValueAtTime(frequency * (index === 0 ? 1.7 : harmonic), startTime);
      oscillator.frequency.exponentialRampToValueAtTime(frequency * harmonic, startTime + 0.08);
      const layerGain = context.createGain();
      layerGain.gain.value = index === 0 ? 1 : index === 1 ? 0.2 : 0.075;
      oscillator.connect(layerGain);
      layerGain.connect(filter);
      this.startTracked(oscillator, [layerGain, filter, envelope], startTime, startTime + .54);
    });
  }

  private scheduleMusicPulse(startTime: number, frequency: number, output: AudioNode, strength: number) {
    const context = this.context!;
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    filter.type = 'lowpass';
    filter.frequency.value = 560;
    filter.Q.value = 1.2;
    envelope.gain.setValueAtTime(0.0001, startTime);
    envelope.gain.linearRampToValueAtTime(0.025 * strength, startTime + 0.025);
    envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.28);
    filter.connect(envelope);
    envelope.connect(output);
    [-7, 7].forEach((detune) => {
      const oscillator = context.createOscillator();
      oscillator.type = 'sawtooth';
      oscillator.frequency.value = frequency;
      oscillator.detune.value = detune;
      oscillator.connect(filter);
      this.startTracked(oscillator, [filter, envelope], startTime, startTime + .3);
    });
  }

  private scheduleMusicMotif(startTime: number, frequencies: number[], output: AudioNode, strength: number) {
    const context = this.context!;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1_050, startTime);
    filter.frequency.linearRampToValueAtTime(2_450, startTime + 0.12);
    filter.Q.value = 1.05;
    filter.connect(output);
    frequencies.forEach((frequency, noteIndex) => {
      [-6, 6].forEach((detune) => {
        const oscillator = context.createOscillator();
        const envelope = context.createGain();
        oscillator.type = detune < 0 ? 'sawtooth' : 'triangle';
        oscillator.frequency.value = detune < 0 ? frequency : frequency * 2;
        oscillator.detune.value = detune;
        envelope.gain.setValueAtTime(0.0001, startTime);
        envelope.gain.linearRampToValueAtTime((0.017 - noteIndex * 0.0015) * strength, startTime + 0.045);
        envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.62);
        oscillator.connect(envelope);
        envelope.connect(filter);
        this.startTracked(oscillator, [envelope, filter], startTime, startTime + .64);
      });
    });
  }

  private scheduleMusicImpact(startTime: number, output: AudioNode, strength: number) {
    const context = this.context!;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(74, startTime);
    oscillator.frequency.exponentialRampToValueAtTime(27, startTime + 0.52);
    envelope.gain.setValueAtTime(0.19 * strength, startTime);
    envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.58);
    oscillator.connect(envelope);
    envelope.connect(output);
    this.startTracked(oscillator, [envelope], startTime, startTime + .6);
    const buffer = this.getNoiseBuffer();
    if (!buffer) return;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const noiseEnvelope = context.createGain();
    source.buffer = buffer;
    filter.type = 'lowpass';
    filter.frequency.value = 680;
    noiseEnvelope.gain.setValueAtTime(0.11 * strength, startTime);
    noiseEnvelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.34);
    source.connect(filter);
    filter.connect(noiseEnvelope);
    noiseEnvelope.connect(output);
    this.startTracked(source, [filter, noiseEnvelope], startTime, undefined, buffer, 0, .36);
  }

  private scheduleMusicRiser(startTime: number, output: AudioNode) {
    const context = this.context!;
    const buffer = this.getNoiseBuffer();
    if (!buffer) return;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    source.buffer = buffer;
    filter.type = 'bandpass';
    filter.Q.value = 0.8;
    filter.frequency.setValueAtTime(420, startTime);
    filter.frequency.exponentialRampToValueAtTime(3_100, startTime + 0.58);
    envelope.gain.setValueAtTime(0.0001, startTime);
    envelope.gain.linearRampToValueAtTime(0.052, startTime + 0.5);
    envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.62);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(output);
    this.startTracked(source, [filter, envelope], startTime, undefined, buffer, 0, .63);
  }

  private installLifecycleHandling() {
    if (this.lifecycleInstalled || typeof document === 'undefined') return;
    this.lifecycleInstalled = true;
    window.addEventListener('airport-chaos-native-app-state', (event) => {
      const state = (event as CustomEvent<{ state?: string }>).detail?.state;
      if (state === 'inactive' || state === 'background') {
        this.enterBackground(`native:${state}`);
      } else if (state === 'active') {
        this.requestForegroundRecovery('native:active');
      } else if (state) {
        this.logLifecycle('native-lifecycle', this.context, this.contextGeneration, state);
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.enterBackground('visibility:hidden');
      } else if (this.unlocked) {
        this.requestForegroundRecovery('visibility:visible');
      }
    });
    window.addEventListener('pagehide', () => this.enterBackground('pagehide'));
    window.addEventListener('pageshow', () => {
      if (this.context && this.unlocked) this.requestForegroundRecovery('pageshow');
    });
    window.addEventListener('focus', () => {
      if (this.context && this.unlocked && !document.hidden) this.requestForegroundRecovery('focus');
    });
  }

  private enterBackground(source: string) {
    if (this.backgrounded) return;
    this.backgrounded = true;
    this.graphInvalidated = true;
    if (this.lifecycleRecoveryTimer !== null) window.clearTimeout(this.lifecycleRecoveryTimer);
    this.lifecycleRecoveryTimer = null;
    this.stopMenuScheduler(false);
    if (this.musicStopTimer !== null) window.clearTimeout(this.musicStopTimer);
    this.musicStopTimer = null;
    this.stopPresentation();
    const context = this.context;
    this.logLifecycle('background', context, this.contextGeneration, source);
    if (context && this.contextState(context) !== 'closed') {
      void context.suspend().then(
        () => this.logLifecycle('background-suspended', context, this.contextGeneration, source),
        () => this.logLifecycle('background-suspend-failed', context, this.contextGeneration, source),
      );
    }
  }

  private requestForegroundRecovery(source: string): void {
    if (!this.context || !this.unlocked || document.hidden) return;
    this.backgrounded = false;
    this.logLifecycle('foreground-signal', this.context, this.contextGeneration, source);
    if (this.lifecycleResume || this.lifecycleRecoveryTimer !== null) return;
    this.lifecycleRecoveryTimer = window.setTimeout(() => {
      this.lifecycleRecoveryTimer = null;
      if (this.lifecycleResume || document.hidden) return;
      this.lifecycleResume = this.recoverAfterForeground(source).finally(() => {
        this.lifecycleResume = null;
      });
    }, 45);
  }

  private async resumeContext(context: AudioContext, source: string, delays: readonly number[] = FOREGROUND_RESUME_DELAYS_MS): Promise<boolean> {
    for (let attempt = 0; attempt < delays.length; attempt += 1) {
      if (this.context !== context || this.contextState(context) === 'closed') return false;
      const delay = delays[attempt];
      if (delay > 0) await lifecycleDelay(delay);
      if (this.context !== context || document.hidden) return false;
      if (this.contextState(context) === 'running') {
        this.logLifecycle('resume-verified', context, this.contextGeneration, `${source}:${attempt + 1}`);
        return true;
      }
      try {
        await Promise.race([context.resume(), lifecycleDelay(350)]);
      } catch {
        this.logLifecycle('resume-rejected', context, this.contextGeneration, `${source}:${attempt + 1}`);
      }
      await lifecycleDelay(35);
      this.logLifecycle('resume-attempt', context, this.contextGeneration, `${source}:${attempt + 1}`);
      if (this.contextState(context) === 'running') return true;
    }
    return false;
  }

  private async recoverAfterForeground(source: string) {
    let context = this.context;
    if (!context) return;
    const resumed = await this.resumeContext(context, source);
    if (!resumed || this.graphInvalidated) {
      context = this.rebuildContext(!resumed ? `${source}:not-running` : `${source}:continuous-sources-invalidated`);
      if (!context || !await this.resumeContext(context, `${source}:fresh-context`)) {
        this.unlocked = false;
        this.resumeFallbackArmed = true;
        this.logLifecycle('foreground-needs-gesture', context, this.contextGeneration, source);
        return;
      }
    }
    this.unlocked = true;
    this.resumeFallbackArmed = false;
    this.graphInvalidated = false;
    this.restoreLogicalAudioState();
    this.logLifecycle('foreground-recovered', this.context, this.contextGeneration, source);
  }

  private restoreLogicalAudioState() {
    this.applyLevels();
    if (!this.canPlay() || !this.context) return;
    this.restoreClipLoops();
    void this.prepareUiAudio().then(() => this.flushSignInResult());
    if (this.gameplayAudio) {
      void this.prepareFlightAudio();
      void this.prepareGameplay().then(() => this.restoreClipLoops());
      this.refreshFlightMusic();
    }
    if (this.menuMusicDesired) {
      this.startMenuMusic();
      return;
    }
    const output = this.categoryGains.get('engine');
    if (this.enginePresentation && output) this.applyEnginePresentation(this.context, output, this.enginePresentation);
  }

}

export const audioManager = new AudioManager();
