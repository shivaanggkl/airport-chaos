export type PublicStoreCatalogItem = {
  id: string;
  kind: 'aircraft' | 'paint';
  free?: boolean;
  included?: boolean;
  credits?: number;
  tokens?: number;
};

export function publicStoreCatalog(): PublicStoreCatalogItem[];

type AircraftOffer = { id: import('./aircraft-economy.mjs').StableAircraftType; price: number };
export function aircraftBundleId(type: string): string | undefined;
export function creditAircraftOffers(catalog?: PublicStoreCatalogItem[]): AircraftOffer[];
export function newlyAffordableAircraft(offers: readonly AircraftOffer[], before: number, after: number, owned: readonly string[]): AircraftOffer[];
