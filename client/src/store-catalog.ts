import { aircraftBundleId, creditAircraftOffers, type PublicStoreCatalogItem } from '../../shared/store-catalog.mjs';
import { aircraftDefinitions, type AircraftType } from './aircraft';
import { aircraftDisplayOrder, firehawkProduct } from '../../shared/aircraft-economy.mjs';
import { bluejayCrimsonRedGoldId, bluejayRoyalBlueGoldId, bluejayRoyalSkyId, cosmeticCatalog, defaultFirehawkAppearanceId, fallbackLiveryIds, nightowlChampagneLuxuryId } from '../../shared/cosmetics.mjs';
import type { GarageProfile } from './garage';

export type StoreCategory = 'FEATURED' | 'AIRCRAFT' | 'EFFECTS' | 'CITIES';
export type StoreItem = {
  id: string;
  kind: 'aircraft' | 'paint';
  aircraftType: AircraftType;
  name: string;
  subtitle: string;
  colors: readonly number[];
  included?: boolean;
};

// Store visibility only: all cosmetics and existing entitlements remain registered.
const paintOrder = [
  bluejayRoyalSkyId, bluejayRoyalBlueGoldId, bluejayCrimsonRedGoldId,
  'nightowl-sunset-red', nightowlChampagneLuxuryId,
  'mammoth-sand',
];

export const storeAircraft = aircraftDisplayOrder.map((type): StoreItem => {
  const aircraftType = type as AircraftType;
  const definition = aircraftDefinitions[aircraftType];
  return {
    id: aircraftType, kind: 'aircraft', aircraftType,
    name: definition.callsign, subtitle: definition.name,
    colors: [definition.bodyColor, definition.accentColor, definition.livery.accentColor],
  };
});

export const storePaints = paintOrder
  .map(id => cosmeticCatalog.find(item => item.id === id)!)
  .filter(paint => !paint.retired && aircraftDisplayOrder.includes(paint.aircraftRestriction as AircraftType))
  .map((paint): StoreItem => {
    const aircraftType = paint.aircraftRestriction as AircraftType;
    return {
      id: paint.id, kind: 'paint', aircraftType, name: paint.displayName,
      subtitle: aircraftType === 'trainer' ? 'BLUEJAY PAINT'
        : `${aircraftDefinitions[aircraftType].callsign} + APPEARANCE`,
      colors: [paint.visualConfig.base, paint.visualConfig.primary, paint.visualConfig.accent],
      included: paint.unlockType === 'included',
    };
  });

const featuredIds = ['fighter'];
export const storeItems = [...storeAircraft, ...storePaints];
export const storeFeatured = featuredIds.map(id => storeItems.find(item => item.id === id)!);

// These aircraft are sold with a livery. The server unlocks the aircraft when
// the matching cosmetic is purchased; the Store card shows that exact offer.
export function storePurchaseTarget(item: StoreItem): StoreItem {
  if (item.kind !== 'aircraft') return item;
  const includedPaintId = aircraftBundleId(item.aircraftType);
  return storePaints.find(paint => paint.id === includedPaintId) ?? item;
}

// The aircraft card already sells its bundled paint as part of the same offer.
const bundledPaintIds = new Set(storeAircraft.map(storePurchaseTarget).filter(item => item.kind === 'paint').map(item => item.id));
export const storeAircraftTab = aircraftDisplayOrder.flatMap(type =>
  storeItems.filter(item => item.aircraftType === type && item.id !== 'trainer' &&
    (!bundledPaintIds.has(item.id) || storeFeatured.includes(item))),
);

export function ownsStoreAircraft(profile: GarageProfile, type: AircraftType): boolean {
  return type === 'fighter'
    ? profile.aircraftEntitlements?.includes(firehawkProduct.entitlement) === true
    : type === 'trainer' || profile.unlockedAircraft.includes(type);
}

// Several cards can grant the same aircraft. Only guide to actual, affordable
// unlocks while the pilot lacks the aircraft, never to standalone paint upgrades.
export function affordableAircraftListings(ids: readonly string[], catalog: PublicStoreCatalogItem[], profile: GarageProfile): string[] {
  const offers = creditAircraftOffers(catalog);
  return offers.flatMap(({ id, price }) => {
    if (!ids.includes(id) || profile.credits < price || ownsStoreAircraft(profile, id)) return [];
    return storeAircraftTab.filter(item => {
      if (item.aircraftType !== id || storeItemState(item, profile) !== 'LOCKED') return false;
      const target = storePurchaseTarget(item);
      const offer = catalog.find(entry => entry.id === target.id && entry.kind === target.kind);
      return offer && !offer.free && !offer.included && offer.credits !== undefined &&
        offer.credits > 0 && offer.credits <= profile.credits;
    }).map(item => item.id);
  });
}

/** An aircraft bundle equips the same paint that its card previews and sells. */
export function storeEquipAppearanceId(item: StoreItem): string | undefined {
  const target = storePurchaseTarget(item);
  return target.kind === 'paint' ? target.id : target.aircraftType === 'fighter' ? defaultFirehawkAppearanceId : undefined;
}

export function isStoreItemEquipped(item: StoreItem, profile: GarageProfile): boolean {
  if (profile.selectedAircraft !== item.aircraftType) return false;
  const appearance = storeEquipAppearanceId(item);
  const equipped = profile.cosmetics?.equipped?.[`livery:${item.aircraftType}`]
    ?? (item.aircraftType === 'trainer' ? fallbackLiveryIds.trainer : undefined);
  return !appearance || equipped === appearance;
}

export function storeItemState(listing: StoreItem, profile: GarageProfile): 'FREE' | 'OWNED' | 'EQUIPPED' | 'INCLUDED' | 'LOCKED' | 'REQUIRES AIRCRAFT' {
  const item = storePurchaseTarget(listing);
  if (item.kind === 'aircraft') {
    if (item.aircraftType === 'trainer') return isStoreItemEquipped(item, profile) ? 'EQUIPPED' : 'FREE';
    if (!ownsStoreAircraft(profile, item.aircraftType)) return 'LOCKED';
    return isStoreItemEquipped(item, profile) ? 'EQUIPPED' : 'OWNED';
  }
  if (item.included) return ownsStoreAircraft(profile, item.aircraftType) ? 'INCLUDED' : 'REQUIRES AIRCRAFT';
  const owned = item.id === fallbackLiveryIds.trainer || profile.cosmetics?.ownedIds.includes(item.id) === true;
  if (!ownsStoreAircraft(profile, item.aircraftType)) return 'LOCKED';
  if (!owned) return 'LOCKED';
  return isStoreItemEquipped(item, profile) ? 'EQUIPPED' : 'OWNED';
}

export function storeItemById(id: string): StoreItem | undefined { return storeItems.find(item => item.id === id); }
