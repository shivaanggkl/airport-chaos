import * as THREE from 'three';

const paintedSlots: Readonly<Record<string, number>> = Object.freeze({
  AC_LIVERY_BASE: 0xf1f3f5,
  AC_LIVERY_PRIMARY: 0x112d58,
  AC_LIVERY_ACCENT: 0xffd028,
  AC_DARK: 0x151c2a,
});

export function isRoyalSkyMaterial(name: string): boolean {
  return Object.hasOwn(paintedSlots, name) || name === 'AC_GLASS';
}

type Finish = Pick<THREE.MeshStandardMaterial, 'map' | 'color' | 'roughness' | 'metalness'>;
const originalFinish = new WeakMap<THREE.MeshStandardMaterial, Finish>();
let surface: THREE.Texture | undefined;
let surfaceRequest: Promise<THREE.Texture | undefined> | undefined;

function loadSurface(): Promise<THREE.Texture | undefined> {
  surfaceRequest ??= new THREE.TextureLoader().loadAsync('/assets/models/aircraft/bluejay-royal-sky.png?v=1')
    .then(texture => {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.flipY = false;
      texture.anisotropy = 2;
      surface = texture;
      return texture;
    }, () => undefined);
  return surfaceRequest;
}

export function applyRoyalSkyMaterial(material: THREE.Material, enabled: boolean, paintUVs: boolean): boolean {
  if (!(material instanceof THREE.MeshStandardMaterial) || !isRoyalSkyMaterial(material.name)) return false;
  const saved = originalFinish.get(material);
  const glazing = material.name === 'AC_GLASS';
  if (!enabled || (!glazing && !paintUVs)) {
    if (saved) {
      material.color.copy(saved.color);
      material.map = saved.map;
      material.roughness = saved.roughness;
      material.metalness = saved.metalness;
      material.needsUpdate = true;
      originalFinish.delete(material);
    }
    return false;
  }
  if (saved) return true;

  const original = {
    color: material.color.clone(), map: material.map,
    roughness: material.roughness, metalness: material.metalness,
  };
  originalFinish.set(material, original);
  const propellerOrTire = material.name === 'AC_DARK';
  material.roughness = glazing ? 0.15 : propellerOrTire ? 0.44 : 0.29;
  material.metalness = glazing ? 0.08 : 0.14;
  material.color.setHex(glazing ? 0x151c2a : paintedSlots[material.name]);
  material.needsUpdate = true;

  if (!glazing) {
    const target = new WeakRef(material);
    const applySurface = (texture: THREE.Texture | undefined): void => {
      const active = target.deref();
      if (!texture || !active || originalFinish.get(active) !== original) return;
      active.map = texture;
      active.color.setHex(0xffffff);
      active.needsUpdate = true;
    };
    if (surface) applySurface(surface);
    else void loadSurface().then(applySurface);
  }
  return true;
}
