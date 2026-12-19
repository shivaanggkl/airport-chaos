import cityDataJson from './data/city1-osm.json';
import type * as THREE from 'three';
import { addOsmCityData, type CompactCityData } from './osm-city';

const cityData = cityDataJson as unknown as CompactCityData;

export { type ImportedRoadSegment, type ImportedObstacle, type ImportedWater } from './osm-city';

export async function addOsmCity(
  scene: THREE.Scene,
  options: Parameters<typeof addOsmCityData>[2],
  checkpoint: () => Promise<void>,
) {
  const result: ReturnType<typeof addOsmCityData> = { obstacleBounds: [], waterBounds: [], roadSegments: [], groups: [] };
  // Keep the authored order and the exact same geometry. Each map tile is independent.
  for (const chunk of cityData.chunks) {
    await checkpoint();
    const tile = addOsmCityData(scene, { ...cityData, chunks: [chunk] }, options);
    result.obstacleBounds.push(...tile.obstacleBounds);
    result.waterBounds.push(...tile.waterBounds);
    result.roadSegments.push(...tile.roadSegments);
    result.groups.push(...tile.groups);
  }
  return result;
}
