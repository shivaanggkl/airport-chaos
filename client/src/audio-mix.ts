import type { AudioEventId, ProductionAudioAssetId } from './audio-registry';

/** Playback gains relative to the approved masters. Scene envelopes supply their own gains. */
export const gameplayMix = {
  '01': .44, '02': .49, '03': .68, '04': .61, '05': .60, '06': .43,
  '07': .83, '08': .61, '09': .69, '10': .64, '11': .43, '12': .50,
  '13': .67, '14': .48, '15': .70, '16': .65, '17': .65,
  '18A': .47, '18B': .59, '19A': .65, '19B': .66, '19C': .52, '19D': .64,
  '20A': .58, '20B': .65, '20C': .49, '21A': .71, '21B': .60, '21C': .54, '21D': .18,
  '22A': .56, '22B': .48, '22C': .53,
  '23A': .49, '23B': .59, '23C': .59, '24B': .63, '24C': .64,
  '25': .70, '26A': .66, '26B': .65, '26C': .81, '26D': .69, '26E': .61,
  '27A': .62, '27B': .65, '27C': .66, '27D': .54,
  '28A': .67, '28B': .44, '28C': .68, '28D': .61,
  '29A': .88, '29B': .93, '29C': .88, '29D': .54,
} as const satisfies Partial<Record<AudioEventId, number>>;

// Decoded AAC measurements from the production manifest. Limit correction
// to a few dB so each performance retains its character and dynamics.
const takes: Partial<Record<ProductionAudioAssetId, number>> = {
  'target-lock-1': .77, 'target-lock-2': .86, 'target-lock-3': .93, 'target-lock-4': 1.08, 'target-lock-5': 1.27,
  'engine-bluejay': 1, 'engine-nightowl': 1.06, 'engine-mammoth': .96, 'engine-firehawk': 1,
  'monster-step-1': .93, 'monster-step-2': 1.03, 'monster-step-3': 1.06,
};

export function registeredGain(id: AudioEventId, asset: ProductionAudioAssetId, requested?: number): number {
  const nominal = (gameplayMix as Partial<Record<AudioEventId, number>>)[id] ?? .65;
  return nominal * (takes[asset] ?? 1) * (requested === undefined ? 1 : requested / .65);
}
