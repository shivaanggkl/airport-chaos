import * as THREE from 'three';
import { bluejayEmeraldStormId, bluejayRoyalSkyId } from '../../shared/cosmetics.mjs';

const royalSkyColors: Readonly<Record<string, number>> = Object.freeze({
  AC_LIVERY_BASE: 0xf1f3f5,
  AC_LIVERY_PRIMARY: 0x112d58,
  AC_LIVERY_ACCENT: 0xffd028,
  AC_DARK: 0x151c2a,
});

export function isBluejayPaintMaterial(name: string): boolean {
  return Object.hasOwn(royalSkyColors, name) || name === 'AC_GLASS';
}

type PaintId = typeof bluejayRoyalSkyId | typeof bluejayEmeraldStormId;
type Finish = Pick<THREE.MeshStandardMaterial, 'map' | 'color' | 'roughness' | 'metalness'>;
const originalFinish = new WeakMap<THREE.MeshStandardMaterial, Finish & { paintId: PaintId }>();
const surfaces = new Map<PaintId, THREE.Texture>();
const surfaceRequests = new Map<PaintId, Promise<THREE.Texture | undefined>>();

function loadSurface(paintId: PaintId): Promise<THREE.Texture | undefined> {
  const pending = surfaceRequests.get(paintId);
  if (pending) return pending;
  const request = new THREE.TextureLoader().loadAsync(`/assets/models/aircraft/${paintId}.png?v=1`)
    .then(texture => {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.flipY = false;
      texture.anisotropy = 2;
      surfaces.set(paintId, texture);
      return texture;
    }, () => undefined);
  surfaceRequests.set(paintId, request);
  return request;
}

export function applyBluejayPaintMaterial(
  material: THREE.Material, paintId: string | undefined, paintUVs: boolean, paletteColor: number | undefined,
): boolean {
  if (!(material instanceof THREE.MeshStandardMaterial) || !isBluejayPaintMaterial(material.name)) return false;
  const saved = originalFinish.get(material);
  const glazing = material.name === 'AC_GLASS';
  const hardware = material.name === 'AC_DARK';
  const royalSky = paintId === bluejayRoyalSkyId && (glazing || paintUVs);
  const emeraldStorm = paintId === bluejayEmeraldStormId && !glazing && !hardware;
  if (saved && saved.paintId === paintId && (royalSky || emeraldStorm)) return true;
  if (saved) {
    material.color.copy(saved.color);
    material.map = saved.map;
    material.roughness = saved.roughness;
    material.metalness = saved.metalness;
    material.needsUpdate = true;
    originalFinish.delete(material);
  }
  if (!royalSky && !emeraldStorm) return false;
  const activePaint = emeraldStorm ? bluejayEmeraldStormId : bluejayRoyalSkyId;

  const original = {
    paintId: activePaint,
    color: material.color.clone(), map: material.map,
    roughness: material.roughness, metalness: material.metalness,
  };
  originalFinish.set(material, original);
  material.roughness = emeraldStorm ? 0.23 : glazing ? 0.15 : hardware ? 0.44 : 0.29;
  material.metalness = emeraldStorm ? 0.46 : glazing ? 0.08 : 0.14;
  if (emeraldStorm && paletteColor !== undefined) material.color.setHex(paletteColor);
  else if (royalSky) material.color.setHex(glazing ? 0x151c2a : royalSkyColors[material.name]);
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
    const surface = surfaces.get(activePaint);
    if (surface) applySurface(surface);
    else void loadSurface(activePaint).then(applySurface);
  }
  return true;
}
