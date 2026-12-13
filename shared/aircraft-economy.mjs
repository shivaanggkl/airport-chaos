// Shared presentation data; the server remains the only authority allowed to
// spend Credits or grant aircraft entitlements.
export const ECONOMY_VERSION = 5;
export const firehawkProduct = Object.freeze({
  productId: 'firehawk',
  appleProductId: 'com.vadensoftware.airportchaos.firehawk',
  googleProductId: 'firehawk',
  displayPrice: '$24.00',
  amountCents: 2400,
  currency: 'usd',
  entitlement: 'REDSPEAR_FIGHTER_PREMIUM',
});
export const REDSPEAR_TRIAL_DURATION_MS = 5 * 60 * 1000;
export const aircraftCatalogOrder = Object.freeze(['trainer', 'privateJet', 'cargo', 'fighter']);
export const aircraftDisplayOrder = Object.freeze(aircraftCatalogOrder.filter(type => type !== 'cargo'));
export const aircraftEconomy = Object.freeze({
  trainer: Object.freeze({ access: 'free', credits: 0 }),
  cargo: Object.freeze({ access: 'credits', credits: 15_000 }),
  privateJet: Object.freeze({ access: 'credits', credits: 15_000 }),
  fighter: Object.freeze({ access: 'premium', credits: 0, usdPrice: firehawkProduct.displayPrice, entitlement: firehawkProduct.entitlement }),
});
export function aircraftCreditPrice(type) {
  const entry = aircraftEconomy[type];
  return entry?.access === 'credits' ? entry.credits : undefined;
}
export function aircraftEntitlement(type) {
  const entry = aircraftEconomy[type];
  return entry?.access === 'premium' ? entry.entitlement : undefined;
}
