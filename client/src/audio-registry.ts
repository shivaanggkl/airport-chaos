import { audioClips } from './audio-clips';
import production from './production-audio-data.json';

export interface AudioAsset {
  seconds: number;
  channels: number;
  files: { m4a: AudioFile; ogg?: AudioFile };
  loop?: readonly number[];
  narration?: boolean;
}

interface AudioFile {
  url: string;
  bytes: number;
  sha256: string;
}

interface RegisteredEvent {
  assets: readonly string[];
  bus: string;
  mode: string;
  pitch: number;
  cooldown: number;
  priority: number;
}

export type AudioEventId = keyof typeof production.events;
export type ProductionAudioAssetId = keyof typeof production.assets;
export const audioEvents: Readonly<Record<AudioEventId, RegisteredEvent>> = production.events;
export const audioTimelines = production.stories;

// These UI fallbacks already use production encodes, even before full flight audio loads.
const ui = { category: 'ui' } as const;
const productionFallbacks = {
  back: ui, error: ui, swipe: ui, reward: ui, purchase: ui,
} satisfies Partial<Record<ProductionAudioAssetId, typeof ui>>;
export const effectClips = { ...audioClips, ...productionFallbacks };
export type AudioClip = keyof typeof effectClips;

const legacyAssets = Object.fromEntries(Object.entries(audioClips).map(([key, clip]) => [
  key, { seconds: clip.duration, channels: 1, files: { m4a: { url: clip.file, bytes: clip.bytes, sha256: clip.sha256 } } },
]));
export const audioAssets: Readonly<Record<string, AudioAsset>> = { ...legacyAssets, ...production.assets };

export function preferredAudioFormats(media?: Pick<HTMLAudioElement, 'canPlayType'>): readonly ('m4a' | 'ogg')[] {
  const aac = media?.canPlayType('audio/mp4; codecs="mp4a.40.2"');
  const ogg = media?.canPlayType('audio/ogg; codecs="vorbis"');
  return (ogg && !aac) || (ogg === 'probably' && aac === 'maybe') ? ['ogg', 'm4a'] : ['m4a', 'ogg'];
}
