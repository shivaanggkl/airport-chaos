const firehawkPreview = { kind: 'paint', aircraftType: 'fighter', subtitle: 'FIREHAWK' } as const;
const trim = [0xf4f7fb, 0xffc125, 0x081525] as const;
export const royalBlueGold = {
  ...firehawkPreview, id: 'firehawk-royal-blue-gold', name: 'ROYAL BLUE & GOLD', colors: [0x0052d9, ...trim],
} as const;
export const crimsonRedGold = {
  ...firehawkPreview, id: 'firehawk-crimson-red-gold', name: 'CRIMSON RED & GOLD', colors: [0xe50920, ...trim],
} as const;
export type FirehawkQaPaint = typeof royalBlueGold | typeof crimsonRedGold;

export function firehawkQaPaintById(id: string | undefined): FirehawkQaPaint | undefined {
  if (import.meta.env?.PROD) return;
  if (id === royalBlueGold.id) return royalBlueGold;
  if (id === crimsonRedGold.id) return crimsonRedGold;
}

export function localQaPaintParameter(key: string, location = globalThis.location): string | undefined {
  if (import.meta.env?.PROD) return;
  if (location?.hostname !== 'localhost' && location?.hostname !== '127.0.0.1') return;
  return new URLSearchParams(location.search).get(key) ?? undefined;
}

export function selectedFirehawkQaPaint(location = globalThis.location): FirehawkQaPaint | undefined {
  return firehawkQaPaintById(`firehawk-${localQaPaintParameter('firehawkPaint', location)}`);
}
