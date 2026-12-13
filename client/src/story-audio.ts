import { audioAssets, audioEvents, audioTimelines, type AudioEventId, type ProductionAudioAssetId } from './audio-registry';

export type StoryId = keyof typeof audioTimelines;
export type StoryGainPoint = readonly [seconds: number, gain: number];
export interface StoryCue {
  event: AudioEventId;
  asset: ProductionAudioAssetId;
  start: number;
  end: number;
  gain: readonly StoryGainPoint[];
  rate?: number;
  latestStart?: number;
}
export const STORY_AUDIO_SCOPE = 'cinematic-story';
const LOOKAHEAD = .045;
export const STORY_NARRATION_LOOKAHEAD = .25;
const MAX_NARRATION_DELAY = .35;

type Effect = readonly [asset: ProductionAudioAssetId, offset: number, gain: number, fadeIn?: number, fadeOut?: number, rate?: number];
const effects: Readonly<Record<string, readonly Effect[]>> = {
  '31': [['lab-pour', .3, .32, .06, .18], ['lab-glass-clink', 2.72, .36]],
  '32': [['lab-bubbles', .45, .42, .7, .35], ['red-mixture-riser', 3, .40, .25, .14]],
  '33': [['lab-swallow', 1.02, .39, .04, .07]],
  '34': [['transformation-groan', 2.15, .49, .05, .25], ['lab-fall', 4.05, .52]],
  '35': [['heartbeat-m1', .35, .47, .2, .4], ['body-stretch-m1', 2.7, .50, .12, .23], ['transformation-riser', 4, .57, .18, .12]],
  '36': [['reveal-boom-m1', .33, .64, 0, .35], ['monster-roar', 5.15, .67, .06, .22]],
  '37': [['escape-stomps-m1', .65, .64, .02, .4], ['distant-sirens-m1', 2.55, .42, 1.1, .45]],
  '38': [['exhausted-breathing', .28, .50, .13, .38]],
  '39': [['lab-swallow', .63, .65, .025, .07], ['lab-swallow', 2.04, .72, .025, .07]],
  '40': [['heartbeat-m2', .3, .52, .16, .36], ['power-surge-electric', 1.87, .53, .26, .25], ['power-surge-riser', 4, .64, .16, .13]],
  '41': [['body-stretch-m2', 0, 1.08, .012, .32, .78], ['reveal-boom-m2', 0, .63, 0, .53], ['reveal-roar-m2', 3.16, .76, .06, .23]],
  '42': [['return-stomps-m2', .45, .67, .02, .32], ['rising-sirens-m2', 2.32, .48, .95, .43], ['final-roar-m2', 5, .72, .05, .12]],
};

export function storyDuration(story: StoryId): number {
  const last = audioTimelines[story].scenes.at(-1)!;
  return last.start + last.seconds;
}

export function storyCues(story: StoryId): StoryCue[] {
  const timeline = audioTimelines[story];
  const duration = storyDuration(story);
  const score = timeline.score as ProductionAudioAssetId;
  const first = story === 'M1';
  const scoreGain: StoryGainPoint[] = first
    ? [[0, 0], [1.1, .31], [15.5, .43], [29, .55], [34.76, .62], [35, .02], [35.30, .02], [35.85, .64], [49.65, .68], [duration, 0]]
    : [[0, 0], [.85, .38], [6, .45], [11, .54], [16.85, .6375], [17, .40],
      [18.3, .40], [19.13, .6551], [29.7, .73], [duration, 0]];
  const cues: StoryCue[] = [
    { event: first ? '43' : '44', asset: score, start: 0, end: duration, gain: scoreGain, rate: audioAssets[score].seconds / duration },
    { event: first ? '30' : '38', asset: 'lab-ambience', start: 0, end: first ? 35 : 17,
      gain: first ? [[0, 0], [.45, .19], [22.75, .19], [23.35, .12], [34.65, .12], [35, 0]]
        : [[0, 0], [.55, .18], [16.7, .18], [17, 0]] },
  ];
  if (first) cues.push({ event: '33', asset: 'ominous-drone', start: 19.55, end: 29,
    gain: [[0, 0], [.5, .31], [8.9, .39], [9.45, 0]] });
  for (const scene of timeline.scenes) {
    if (first) {
      const asset = scene.narration as ProductionAudioAssetId;
      const start = scene.start + scene.narrationOffset;
      const end = start + audioAssets[asset].seconds;
      cues.push({ event: '45', asset, start, end, gain: [[0, .94]],
        latestStart: Math.min(start + MAX_NARRATION_DELAY, scene.start + scene.seconds - (end - start) - .075) });
    }
    for (const [effect, offset, gain, fadeIn = 0, fadeOut = 0, rate] of effects[scene.event] ?? []) {
      const seconds = audioAssets[effect].seconds / (rate ?? 1);
      const envelope: StoryGainPoint[] = [[0, fadeIn ? 0 : gain]];
      if (fadeIn) envelope.push([fadeIn, gain]);
      if (fadeOut) envelope.push([seconds - fadeOut, gain], [seconds, 0]);
      cues.push({ event: scene.event as AudioEventId, asset: effect, start: scene.start + offset,
        end: scene.start + offset + seconds, gain: envelope, rate });
    }
  }
  // Only the change into the transformation gets an editorial whoosh.
  const cut = first ? 29 : 11;
  cues.push({ event: '46', asset: 'scene-transition', start: cut, end: cut + audioAssets['scene-transition'].seconds, gain: [[0, .32]] });
  if (cues.some(cue => !audioEvents[cue.event].assets.includes(cue.asset))) throw Error('Unregistered screenplay audio');
  return cues.sort((a, b) => a.start - b.start);
}

export function gameplayStoryHandoff(remaining: number): StoryCue {
  return {
    event: '47', asset: 'gameplay-transition', start: 0,
    end: Math.min(audioAssets['gameplay-transition'].seconds, remaining), gain: [[0, .65]],
  };
}

export interface StoryAudioOutput {
  cinematicStatus(): { suspended: boolean; audible: boolean; revision: number };
  prepareAssets(assets: readonly ProductionAudioAssetId[], scope: string): Promise<void>;
  cancelAudioScope(scope: string): void;
  startCinematicCue(cue: StoryCue, elapsed: number, scope: string): boolean;
}

/** Advances the photograph, caption and Web Audio schedule from the same elapsed time. */
export class StoryPlayback {
  readonly durationMs: number;
  private readonly cues: StoryCue[];
  private readonly assets: ProductionAudioAssetId[];
  private readonly started = new Map<StoryCue, StoryCue>();
  private readonly scheduled = new Set<StoryCue>();
  private elapsed = 0;
  private sampledAt?: number;
  private revision?: number;
  private suspended = false;
  private readyForAudio = false;
  private disposed = false;

  constructor(story: StoryId, private readonly output: StoryAudioOutput) {
    this.cues = storyCues(story);
    this.durationMs = Math.round(storyDuration(story) * 1000);
    // Score and the first line get decoder slots ahead of later scene assets.
    const narration = this.cues.filter(cue => cue.event === '45').map(cue => cue.asset);
    this.assets = [...new Set([this.cues[0]!.asset, ...narration,
      ...this.cues.map(cue => cue.asset), 'gameplay-transition' as const,
      'monster-step-1' as const, 'monster-step-2' as const, 'monster-step-3' as const, 'monster-roar' as const])];
  }

  preload(): Promise<void> { return this.output.prepareAssets(this.assets, STORY_AUDIO_SCOPE); }

  advance(now: number): number {
    if (this.disposed) return this.elapsed * 1000;
    const { suspended, audible, revision } = this.output.cinematicStatus();
    const gap = this.sampledAt === undefined ? 0 : Math.max(0, now - this.sampledAt);
    this.sampledAt = now;
    const interrupted = this.revision !== undefined && this.revision !== revision;
    const wasSuspended = this.suspended;
    this.revision = revision;
    this.suspended = suspended;
    if (interrupted) {
      this.scheduled.clear();
      this.readyForAudio = false;
    }
    if (suspended) return this.elapsed * 1000;
    // Web Audio keeps running through a slow render frame. Catch visuals up
    // to that clock; only an actual lifecycle interruption reanchors sources.
    if (!interrupted && !wasSuspended)
      this.elapsed = Math.min(this.durationMs / 1000, this.elapsed + gap / 1000);
    if (audible && !this.readyForAudio) {
      this.readyForAudio = true;
      void this.preload();
    }
    const end = this.durationMs / 1000;
    if (this.elapsed >= end) return this.durationMs;
    if (!audible) return this.elapsed * 1000;

    for (const cue of this.cues) {
      if (cue.start > this.elapsed + STORY_NARRATION_LOOKAHEAD) break;
      const line = cue.event === '45';
      if (cue.start > this.elapsed + (line ? STORY_NARRATION_LOOKAHEAD : LOOKAHEAD)
        || this.scheduled.has(cue)) continue;
      const previous = this.started.get(cue);
      let scheduled = previous ?? cue;
      if (scheduled.end <= this.elapsed) continue;
      // Give a ready line one full-length start after a short render hitch.
      // An unavailable line beyond that window stays caption-only.
      if (line && !previous && this.elapsed > cue.start) {
        if (this.elapsed > cue.latestStart!) continue;
        const delay = this.elapsed - cue.start;
        scheduled = { ...cue, start: this.elapsed, end: cue.end + delay };
      }
      if (!this.output.startCinematicCue(scheduled, this.elapsed, STORY_AUDIO_SCOPE)) continue;
      this.started.set(cue, scheduled);
      this.scheduled.add(cue);
    }
    return this.elapsed * 1000;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.output.cancelAudioScope(STORY_AUDIO_SCOPE);
  }
}
