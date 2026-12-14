import * as THREE from 'three';
import { bluejayRoyalBlueGoldId, bluejayRoyalSkyId, isBluejaySkyDuelPaint, nightowlChampagneLuxuryId, type BluejaySkyDuelPaintId, type CosmeticDefinition } from '../../shared/cosmetics.mjs';
import { firehawkPaintReflection } from './firehawk-paint-lighting';

const royalSkyColors: Readonly<Record<string, number>> = Object.freeze({
  AC_LIVERY_BASE: 0xf1f3f5,
  AC_LIVERY_PRIMARY: 0x112d58,
  AC_LIVERY_ACCENT: 0xffd028,
  AC_DARK: 0x151c2a,
});

export function isBluejayPaintMaterial(name: string): boolean {
  return Object.hasOwn(royalSkyColors, name) || name === 'AC_GLASS';
}

type Finish = Pick<THREE.MeshStandardMaterial, 'map' | 'color' | 'roughness' | 'metalness'>;
const originalFinish = new WeakMap<THREE.MeshStandardMaterial, Finish>();
const bluejayFinish = `${bluejayRoyalBlueGoldId}-finish` as const;
const nightowlFinish = `${nightowlChampagneLuxuryId}-finish` as const;
const nightowlSunsetRedId = 'nightowl-sunset-red';
type NightowlPaintId = typeof nightowlChampagneLuxuryId | typeof nightowlSunsetRedId;
type MetallicPaintId = BluejaySkyDuelPaintId | NightowlPaintId;
type AtlasId = typeof bluejayRoyalSkyId | BluejaySkyDuelPaintId | typeof nightowlChampagneLuxuryId | typeof bluejayFinish | typeof nightowlFinish;
const surfaces = new Map<AtlasId, THREE.Texture>();
const surfaceRequests = new Map<AtlasId, Promise<THREE.Texture | undefined>>();

export function isMetallicNightowlPaint(id: string | undefined): id is NightowlPaintId {
  return id === nightowlChampagneLuxuryId || id === nightowlSunsetRedId;
}

function loadSurface(paintId: AtlasId): Promise<THREE.Texture | undefined> {
  const pending = surfaceRequests.get(paintId);
  if (pending) return pending;
  const version = paintId === nightowlChampagneLuxuryId || paintId === nightowlFinish ? 3 : 1;
  const request = new THREE.TextureLoader().loadAsync(`/assets/models/aircraft/${paintId}.png?v=${version}`)
    .then(texture => {
      if (paintId !== bluejayFinish && paintId !== nightowlFinish) texture.colorSpace = THREE.SRGBColorSpace;
      texture.flipY = false;
      texture.anisotropy = 2;
      surfaces.set(paintId, texture);
      return texture;
    }, () => { surfaceRequests.delete(paintId); return undefined; });
  surfaceRequests.set(paintId, request);
  return request;
}

// Skip raised decals without copying buffers or changing another plane's paint.
const paintedRanges = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
const originalRanges = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
export function paintedRange(source: THREE.BufferGeometry, enabled = true): THREE.BufferGeometry {
  if (!enabled) return originalRanges.get(source) ?? source;
  const count = source.userData.paintIndexCount;
  if (!count || !source.index) return source;
  let range = paintedRanges.get(source);
  if (!range) {
    range = new THREE.BufferGeometry();
    range.setIndex(source.index);
    for (const [name, attribute] of Object.entries(source.attributes)) range.setAttribute(name, attribute);
    range.boundingBox = source.boundingBox;
    range.boundingSphere = source.boundingSphere;
    range.setDrawRange(0, count);
    paintedRanges.set(source, range);
    originalRanges.set(range, source);
  }
  return range;
}

// Restore the original GLB on a switch and invalidate in-flight loads.
const undercoat = new WeakMap<THREE.MeshStandardMaterial, {
  original: THREE.MeshStandardMaterial; geometry: THREE.BufferGeometry; paintId: MetallicPaintId;
}>();

export function metallicPaintMaterial(color: number, roughness: number, metalness: number, envMapIntensity = 1.5): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color, roughness, metalness, clearcoat: 1, clearcoatRoughness: .10,
    envMap: firehawkPaintReflection(), envMapIntensity,
  });
}

export function applyMetallicPaint(mesh: THREE.Mesh, paint: CosmeticDefinition | undefined): boolean {
  const source = mesh.material;
  if (!(source instanceof THREE.MeshStandardMaterial)) return false;
  const saved = undercoat.get(source);
  if (saved) {
    if (saved.paintId === paint?.id) return true;
    mesh.material = saved.original;
    mesh.geometry = saved.geometry;
    undercoat.delete(source);
    source.dispose();
  }
  if (!paint) return false;
  const { id, visualConfig } = paint;
  const nightowl = isMetallicNightowlPaint(id);
  if (nightowl) {
    if (source.name !== 'N2_PEARL_WHITE' && source.name !== 'N2_PAINT_PRIMARY' && source.name !== 'N2_PAINT_ACCENT') return false;
  } else if (!isBluejaySkyDuelPaint(id) || !isBluejayPaintMaterial(source.name)) return false;

  const sunset = id === nightowlSunsetRedId;
  const pearl = sunset && source.name === 'N2_PEARL_WHITE';
  const bronze = id === nightowlChampagneLuxuryId && source.name === 'N2_PAINT_ACCENT';
  const color = source.name === 'N2_PAINT_ACCENT' || source.name === 'AC_LIVERY_ACCENT' ? visualConfig.accent
    : sunset && source.name === 'N2_PAINT_PRIMARY' ? visualConfig.primary : visualConfig.base;
  const glass = source.name === 'AC_GLASS';
  const dark = source.name === 'AC_DARK';
  const material = glass || dark
    ? new THREE.MeshStandardMaterial({ color: 0x081525, roughness: glass ? .15 : .55, metalness: .08 })
    : metallicPaintMaterial(color, pearl ? .18 : bronze ? .12 : .15, pearl ? .30 : bronze ? .78 : .62);
  material.name = source.name;
  material.side = source.side;
  if (glass) {
    material.envMap = firehawkPaintReflection();
    material.envMapIntensity = .85;
  }
  // The caller has already isolated the source from other aircraft.
  if (!saved) source.dispose();
  undercoat.set(material, { original: saved?.original ?? source, geometry: mesh.geometry, paintId: id });
  mesh.material = material;
  // Sunset Red uses the original solid-color panels and raised stripes in full.
  if (sunset) return true;
  if (nightowl) mesh.geometry = paintedRange(mesh.geometry);
  if (glass || dark || !mesh.userData.sharedAsset || !mesh.geometry.hasAttribute('uv')) return true;

  const target = new WeakRef(material);
  const apply = (color?: THREE.Texture, finish?: THREE.Texture): void => {
    const active = target.deref();
    if (!active || !undercoat.has(active) || !color || !finish) return;
    active.color.setHex(0xffffff);
    active.map = color;
    active.roughnessMap = active.metalnessMap = finish;
    active.roughness = active.metalness = 1;
    active.needsUpdate = true;
  };
  const finishId = nightowl ? nightowlFinish : bluejayFinish;
  const colorMap = surfaces.get(id), finish = surfaces.get(finishId);
  if (colorMap && finish) apply(colorMap, finish);
  else void Promise.all([loadSurface(id), loadSurface(finishId)]).then(([c, f]) => apply(c, f));
  return true;
}

export function applyBluejayPaintMaterial(
  material: THREE.Material, paintId: string | undefined, paintUVs: boolean,
): boolean {
  if (!(material instanceof THREE.MeshStandardMaterial) || !isBluejayPaintMaterial(material.name)) return false;
  const saved = originalFinish.get(material);
  const glazing = material.name === 'AC_GLASS';
  const hardware = material.name === 'AC_DARK';
  const royalSky = paintId === bluejayRoyalSkyId && (glazing || paintUVs);
  if (saved && royalSky) return true;
  if (saved) {
    material.color.copy(saved.color);
    material.map = saved.map;
    material.roughness = saved.roughness;
    material.metalness = saved.metalness;
    material.needsUpdate = true;
    originalFinish.delete(material);
  }
  if (!royalSky) return false;

  const original = {
    color: material.color.clone(), map: material.map,
    roughness: material.roughness, metalness: material.metalness,
  };
  originalFinish.set(material, original);
  material.roughness = glazing ? 0.15 : hardware ? 0.44 : 0.29;
  material.metalness = glazing ? 0.08 : 0.14;
  material.color.setHex(glazing ? 0x151c2a : royalSkyColors[material.name]);
  material.needsUpdate = true;

  if (!glazing && paintUVs) {
    const target = new WeakRef(material);
    const applySurface = (texture: THREE.Texture | undefined): void => {
      const active = target.deref();
      if (!texture || !active || originalFinish.get(active) !== original) return;
      active.map = texture;
      active.color.setHex(0xffffff);
      active.needsUpdate = true;
    };
    const surface = surfaces.get(bluejayRoyalSkyId);
    if (surface) applySurface(surface);
    else void loadSurface(bluejayRoyalSkyId).then(applySurface);
  }
  return true;
}
