import { aircraftCreditPrice, aircraftDisplayOrder } from './aircraft-economy.mjs';
import { aircraftSkyTokenPrice } from './sky-token-economy.mjs';
import { cosmeticCatalog, cosmeticUnlockPrice } from './cosmetics.mjs';

// Public display prices only. Purchase handlers independently validate the
// product, entitlement, balance, and current server-side price.
export function publicStoreCatalog() {
  const paints = cosmeticCatalog.filter(item => !item.retired && aircraftDisplayOrder.includes(item.aircraftRestriction)).map(item => {
    const priced = item.unlockType === 'credits' || item.unlockType === 'tokens';
    return {
      id: item.id,
      kind: 'paint',
      free: item.unlockType === 'free',
      included: item.unlockType === 'included',
      ...(priced ? {
        ...(item.unlockType === 'credits' ? { credits: cosmeticUnlockPrice(item) } : {}),
        tokens: cosmeticUnlockPrice(item, 'SKY_TOKENS'),
      } : {}),
    };
  });
  const aircraft = aircraftDisplayOrder.map(type => ({
    id: type,
    kind: 'aircraft',
    ...(type === 'trainer' ? { free: true } : {}),
    ...(aircraftCreditPrice(type) !== undefined ? { credits: aircraftCreditPrice(type) } : {}),
    ...(aircraftSkyTokenPrice(type) !== undefined ? { tokens: aircraftSkyTokenPrice(type) } : {}),
  }));
  return [...aircraft, ...paints];
}

// The listing sells this bundle, not the unpainted aircraft.
export function aircraftBundleId(type) {
  return type === 'cargo' ? 'mammoth-sand' : type === 'privateJet' ? 'nightowl-sunset-red' : undefined;
}

export function creditAircraftOffers(catalog = publicStoreCatalog()) {
  return aircraftDisplayOrder.flatMap(id => {
    const aircraft = catalog.find(item => item.kind === 'aircraft' && item.id === id);
    if (!aircraft || aircraft.free || aircraft.included || !aircraft.credits || !aircraftCreditPrice(id)) return [];
    const bundle = aircraftBundleId(id);
    const offer = bundle ? catalog.find(item => item.kind === 'paint' && item.id === bundle) : aircraft;
    return offer && !offer.free && !offer.included && Number.isSafeInteger(offer.credits) && offer.credits > 0
      ? [{ id, price: offer.credits }] : [];
  }).sort((a, b) => b.price - a.price);
}

export function newlyAffordableAircraft(offers, before, after, owned) {
  if (!Number.isSafeInteger(before) || before < 0 || !Number.isSafeInteger(after)) return [];
  return offers.filter(({ id, price }) => before < price && price <= after && !owned.includes(id));
}
