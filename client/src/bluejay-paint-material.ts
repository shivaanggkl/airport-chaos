import * as THREE from 'three';
import { bluejayRoyalBlueGoldId, bluejayRoyalSkyId, isBluejaySkyDuelPaint, type BluejaySkyDuelPaintId, type CosmeticDefinition } from '../../shared/cosmetics.mjs';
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
const finishId = `${bluejayRoyalBlueGoldId}-finish` as const;
type AtlasId = typeof bluejayRoyalSkyId | BluejaySkyDuelPaintId | typeof finishId;
const surfaces = new Map<AtlasId, THREE.Texture>();
const surfaceRequests = new Map<AtlasId, Promise<THREE.Texture | undefined>>();

function loadSurface(paintId: AtlasId): Promise<THREE.Texture | undefined> {
  const pending = surfaceRequests.get(paintId);
  if (pending) return pending;
  const request = new THREE.TextureLoader().loadAsync(`/assets/models/aircraft/${paintId}.png?v=1`)
    .then(texture => {
      if (paintId !== finishId) texture.colorSpace = THREE.SRGBColorSpace;
      texture.flipY = false;
      texture.anisotropy = 2;
      surfaces.set(paintId, texture);
      return texture;
    }, () => { surfaceRequests.delete(paintId); return undefined; });
  surfaceRequests.set(paintId, request);
  return request;
}

// Only the Sky Duel paints need clearcoat. Restore the original GLB material
// on a switch and invalidate any in-flight texture requests for the old paint.
const undercoat = new WeakMap<THREE.MeshStandardMaterial, { original: THREE.MeshStandardMaterial; paintId: BluejaySkyDuelPaintId }>();

export function applyBluejaySkyDuelPaint(mesh: THREE.Mesh, paint: CosmeticDefinition | undefined): boolean {
  const source = mesh.material;
  if (!(source instanceof THREE.MeshStandardMaterial) || !isBluejayPaintMaterial(source.name)) return false;
  const saved = undercoat.get(source);
  if (saved) {
    if (saved.paintId === paint?.id) return true;
    mesh.material = saved.original;
    undercoat.delete(source);
    source.dispose();
  }
  if (!paint || !isBluejaySkyDuelPaint(paint.id)) return false;

  const { base: body, accent: gold } = paint.visualConfig;
  const glass = source.name === 'AC_GLASS';
  const dark = source.name === 'AC_DARK';
  const material = glass || dark
    ? new THREE.MeshStandardMaterial({ color: 0x081525, roughness: glass ? .15 : .55, metalness: .08 })
    : new THREE.MeshPhysicalMaterial({
      color: source.name === 'AC_LIVERY_ACCENT' ? gold : body, roughness: .15, metalness: .62,
      clearcoat: 1, clearcoatRoughness: .10,
    });
  material.name = source.name;
  material.side = source.side;
  if (!dark) {
    material.envMap = firehawkPaintReflection();
    material.envMapIntensity = glass ? .85 : 1.5;
  }
  // The caller has already isolated the source from other aircraft.
  if (!saved) source.dispose();
  undercoat.set(material, { original: saved?.original ?? source, paintId: paint.id });
  mesh.material = material;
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
  const color = surfaces.get(paint.id), finish = surfaces.get(finishId);
  if (color && finish) apply(color, finish);
  else void Promise.all([loadSurface(paint.id), loadSurface(finishId)]).then(([c, f]) => apply(c, f));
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
