import type { CityTimeOfDay } from './city-visuals';
import { DALLAS_WORLD_SCALE } from '../../shared/dallas-world-scale.mjs';
import { cityDisplayNames } from '../../shared/city-display-names.mjs';
import { normalizeCityId } from '../../shared/city-registry.mjs';

export type CityId = 'milwaukee' | 'dallas';
export type CityStatus = 'available' | 'coming-soon';
export type VisualQaPreset = {
  id: string;
  label: string;
  x: number;
  z: number;
  altitude: number;
  heading: number;
  pitch?: number;
  speed?: number;
  onGround?: boolean;
};
export type CityWorldModule = Omit<typeof import('./world'), 'WORLD_SIZE'> & {
  WORLD_SIZE: number;
  visualQaPresets?: ReadonlyArray<VisualQaPreset>;
  mapLayer?: import('./world-map').WorldMapLayer;
  adPlacements?: ReadonlyArray<import('./ad-placement').AdPlacement>;
  ambientTrafficConfig?: import('./ambient-traffic').AmbientTrafficConfig;
  skyChallenges?: ReadonlyArray<import('./sky-challenges').SkyChallengeDefinition>;
  stuntZones?: ReadonlyArray<import('./stunt-combo').StuntZone>;
  discoveries?: ReadonlyArray<import('./discoveries').DiscoveryDefinition>;
  navigationDestinations?: ReadonlyArray<import('./navigation-beacons').NavigationDestination>;
  updateWorldStreaming?: (position: import('three').Vector3, velocity?: import('three').Vector3) => void;
  hasWorldBuildingDetailAt?: (x: number, z: number) => boolean;
  getWorldStreamingStats?: () => import('./dallas-streamer').DallasStreamingStats | undefined;
  getWorldStreamingVisualDebug?: (position: import('three').Vector3, camera: import('three').Camera) => import('./dallas-streamer').DallasChunkVisualDebug[] | undefined;
  configureWorldVisuals?: (options: { quality: import('./city-visuals').CityVisualQuality; timeOfDay: import('./city-visuals').CityTimeOfDay }) => void;
  setTimeOfDay?: (preset: import('./city-visuals').CityTimeOfDay) => void;
  updateWorldVisuals?: (delta: number, playerPosition?: import('three').Vector3) => void;
  disposeWorldStreaming?: () => void;
};

export type CityDefinition = {
  id: CityId;
  displayName: string;
  status: CityStatus;
  spawn: { airportId: string };
  spawnBrandPlacement?: { forwardDistance: number; clearanceAgl: number; width: number; height: number; campaignId: import('./ad-placement').SponsorCampaignId };
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  timePresets: readonly CityTimeOfDay[];
  loadWorld?: () => Promise<CityWorldModule>;
};

export const CITY_QUERY_PARAM = 'city';

export const cities: readonly CityDefinition[] = [
  {
    id: 'milwaukee',
    displayName: cityDisplayNames.milwaukee,
    status: 'available',
    spawn: { airportId: 'central' },
    bounds: { minX: -6000, maxX: 6000, minZ: -6000, maxZ: 6000 },
    timePresets: ['day'],
    loadWorld: () => import('./world'),
  },
  {
    id: 'dallas',
    displayName: cityDisplayNames.dallas,
    status: 'available',
    spawn: { airportId: 'dfw' },
    spawnBrandPlacement: { forwardDistance: 3000 * DALLAS_WORLD_SCALE, clearanceAgl: 50 * DALLAS_WORLD_SCALE, width: 420 * DALLAS_WORLD_SCALE, height: 144 * DALLAS_WORLD_SCALE, campaignId: 'airport-chaos' },
    bounds: { minX: -25_000 * DALLAS_WORLD_SCALE, maxX: 25_000 * DALLAS_WORLD_SCALE, minZ: -25_000 * DALLAS_WORLD_SCALE, maxZ: 25_000 * DALLAS_WORLD_SCALE },
    timePresets: ['evening'],
    loadWorld: async () => (await import('./dallas-scaled-world')).scaledDallasWorld,
  },
];

export function getCity(cityId: string | null): CityDefinition | undefined {
  const id = cityId && normalizeCityId(cityId);
  return cities.find((city) => city.id === id);
}

export function resolveCityTimePreset(city: CityDefinition, value: unknown): CityTimeOfDay {
  return typeof value === 'string' && city.timePresets.includes(value as CityTimeOfDay)
    ? value as CityTimeOfDay : city.timePresets[0] ?? 'day';
}

export function activeCityFromUrl(): CityDefinition | undefined {
  return getCity(new URLSearchParams(window.location.search).get(CITY_QUERY_PARAM));
}
