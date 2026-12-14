import { aircraftDefinitions, type AircraftType } from './aircraft';
import { aircraftDisplayOrder, firehawkProduct } from '../../shared/aircraft-economy.mjs';
import { bluejayEmeraldStormId, bluejayRoyalSkyId, cosmeticCatalog, defaultCosmeticIds, defaultFirehawkAppearanceId, firehawkCrimsonRoyaleId, firehawkNeonVenomId, isStandaloneFirehawkPaint } from '../../shared/cosmetics.mjs';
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
  'bluejay-classic', bluejayRoyalSkyId, bluejayEmeraldStormId,
  'nightowl-sunset-red',
  'mammoth-sand',
  'firehawk-inferno', firehawkNeonVenomId, firehawkCrimsonRoyaleId,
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
        : isStandaloneFirehawkPaint(paint.id) ? 'FIREHAWK APPEARANCE'
          : aircraftType === 'fighter' ? 'FIREHAWK + STEALTH GRAY'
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
  const includedPaintId = item.aircraftType === 'cargo' ? 'mammoth-sand'
    : item.aircraftType === 'privateJet' ? 'nightowl-sunset-red' : undefined;
  return storePaints.find(paint => paint.id === includedPaintId) ?? item;
}

// The aircraft card already sells its bundled paint as part of the same offer.
const bundledPaintIds = new Set(storeAircraft.map(storePurchaseTarget).filter(item => item.kind === 'paint').map(item => item.id));
export const storeAircraftTab = storeItems.filter(item =>
  item.id !== 'trainer' && (!bundledPaintIds.has(item.id) || storeFeatured.includes(item)),
);

export function ownsStoreAircraft(profile: GarageProfile, type: AircraftType): boolean {
  return type === 'fighter'
    ? profile.aircraftEntitlements?.includes(firehawkProduct.entitlement) === true
    : type === 'trainer' || profile.unlockedAircraft.includes(type);
}

/** Aircraft offers keep their current paint, except the Firehawk offer shown in Featured. */
export function storeEquipAppearanceId(item: StoreItem): string | undefined {
  return item.kind === 'paint' ? item.id : item.aircraftType === 'fighter' ? defaultFirehawkAppearanceId : undefined;
}

export function isStoreItemEquipped(item: StoreItem, profile: GarageProfile): boolean {
  if (profile.selectedAircraft !== item.aircraftType) return false;
  const appearance = storeEquipAppearanceId(item);
  return !appearance || profile.cosmetics?.equipped?.[`livery:${item.aircraftType}`] === appearance;
}

export function storeItemState(item: StoreItem, profile: GarageProfile): 'FREE' | 'OWNED' | 'EQUIPPED' | 'INCLUDED' | 'LOCKED' | 'REQUIRES AIRCRAFT' {
  if (item.kind === 'aircraft') {
    if (item.aircraftType === 'trainer') return isStoreItemEquipped(item, profile) ? 'EQUIPPED' : 'FREE';
    if (!ownsStoreAircraft(profile, item.aircraftType)) return 'LOCKED';
    return isStoreItemEquipped(item, profile) ? 'EQUIPPED' : 'OWNED';
  }
  if (item.included) return ownsStoreAircraft(profile, item.aircraftType) ? 'INCLUDED' : 'REQUIRES AIRCRAFT';
  if (isStandaloneFirehawkPaint(item.id) && !ownsStoreAircraft(profile, item.aircraftType)) return 'REQUIRES AIRCRAFT';
  const owned = item.aircraftType === 'trainer' && defaultCosmeticIds.includes(item.id)
    || profile.cosmetics?.ownedIds.includes(item.id) === true;
  if (!ownsStoreAircraft(profile, item.aircraftType)) return 'LOCKED';
  if (!owned) return 'LOCKED';
  return isStoreItemEquipped(item, profile) ? 'EQUIPPED' : 'OWNED';
}

export function storeItemById(id: string): StoreItem | undefined { return storeItems.find(item => item.id === id); }
