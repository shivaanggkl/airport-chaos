export const firehawkNeonVenomId = 'firehawk-neon-venom';
export const firehawkCrimsonRoyaleId = 'firehawk-crimson-royale';
export const bluejayRoyalSkyId = 'bluejay-royal-sky';
export const bluejayEmeraldStormId = 'bluejay-emerald-storm';
export const nightowlSapphireGoldId = 'nightowl-sapphire-gold';

export const defaultFirehawkAppearanceId = 'firehawk-stealth-gray';

export function isWithdrawnAppearance(id) {
  return id === 'firehawk-inferno' || id === 'firehawk-midnight-black';
}

export const cosmeticCatalog = [
  [bluejayRoyalSkyId, 'livery', 'ROYAL SKY', 'trainer', 'credits', 1_500, 125, { base: 0xf1f3f5, primary: 0x112d58, accent: 0xffd028 }],
  [bluejayEmeraldStormId, 'livery', 'EMERALD STORM', 'trainer', 'credits', 1_500, 125, { base: 0x009b77, primary: 0xe8c77b, accent: 0x005b52 }],
  ['mammoth-sand', 'livery', 'LEGACY GOLD', 'cargo', 'credits', 15_000, 600, { base: 0xd8b76a, primary: 0xc7ccd2, accent: 0xa9783e }],
  ['mammoth-arctic-rescue', 'livery', 'ARCTIC RESCUE', 'cargo', 'credits', 15_000, 600, { base: 0xd9e1e8, primary: 0xf39a5a, accent: 0x5b7fa3 }],
  ['mammoth-desert-sand', 'livery', 'FOREST TITAN', 'cargo', 'credits', 15_000, 600, { base: 0x8fae73, primary: 0xc7b88c, accent: 0x626b73 }],
  ['nightowl-sunset-red', 'livery', 'SUNSET RED', 'privateJet', 'credits', 15_000, 600, { base: 0xe8f2fa, primary: 0xb92832, accent: 0x5c2027 }],
  [nightowlSapphireGoldId, 'livery', 'SAPPHIRE GOLD', 'privateJet', 'credits', 15_000, 600, { base: 0x2458c6, primary: 0xe8c36a, accent: 0x173580 }],
  ['firehawk-inferno', 'livery', 'FIREHAWK INFERNO', 'fighter', 'tokens', 0, 2_400, { base: 0x929da7, primary: 0xd52030, accent: 0x84919d }],
  ['firehawk-midnight-black', 'livery', 'MIDNIGHT BLACK', 'fighter', 'tokens', 0, 2_400, { base: 0x35404c, primary: 0xf0c764, accent: 0x87929c }],
  ['firehawk-stealth-gray', 'livery', 'STEALTH GRAY', 'fighter', 'tokens', 0, 2_400, { base: 0x81878a, primary: 0x7d8386, accent: 0x969a99 }],
  [firehawkNeonVenomId, 'livery', 'FIREHAWK', 'fighter', 'tokens', 0, 2_400, { base: 0x7139d5, primary: 0xb9f12e, accent: 0x261a53 }],
  [firehawkCrimsonRoyaleId, 'livery', 'FIREHAWK', 'fighter', 'tokens', 0, 2_400, { base: 0x800d2d, primary: 0xf5f0e6, accent: 0xe9aa32 }],
].map(([id, category, displayName, aircraftRestriction, unlockType, creditPrice, skyTokenPrice, visualConfig]) => ({
  id, category, displayName, description: displayName, aircraftRestriction, unlockType, creditPrice, skyTokenPrice, requiredLevel: 0, visualConfig, retired: isWithdrawnAppearance(id),
}));

export function isStandaloneFirehawkPaint(cosmeticId) {
  return cosmeticId === firehawkNeonVenomId || cosmeticId === firehawkCrimsonRoyaleId;
}

export function isStandaloneBluejayPaint(cosmeticId) {
  return cosmeticId === bluejayRoyalSkyId || cosmeticId === bluejayEmeraldStormId;
}

export const fallbackLiveryIds = Object.freeze({
  trainer: undefined,
  cargo: undefined,
  privateJet: undefined,
  fighter: defaultFirehawkAppearanceId,
});

export function cosmeticUnlockPrice(item, currency = 'CREDITS') {
  if (item.retired) return undefined;
  if (item.unlockType !== 'credits' && item.unlockType !== 'tokens') return undefined;
  if (currency === 'CREDITS' && item.unlockType === 'tokens') return undefined;
  return currency === 'SKY_TOKENS' ? item.skyTokenPrice : item.creditPrice;
}
