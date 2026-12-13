import * as THREE from 'three';
import { firehawkPaintReflection } from './firehawk-paint-lighting';

const paintSlots: Readonly<Record<string, number>> = Object.freeze({
  AC_LIVERY_BASE: 0x800d2d,
  AC_LIVERY_PRIMARY: 0x800d2d,
  AC_LIVERY_ACCENT: 0xf5f0e6,
  AC_FIREHAWK_FIN: 0x800d2d,
  AC_FIREHAWK_MARK: 0xe9aa32,
  AC_DARK: 0x282e34,
  AC_FIREHAWK_RADOME: 0xe9aa32,
  AC_MISSILE_NOSE: 0x303945,
});

export function isCrimsonRoyaleMaterial(name: string): boolean {
  return Object.hasOwn(paintSlots, name) || name === 'AC_GLASS' || name === 'AC_PANEL_LINES';
}

type Finish = Pick<THREE.MeshStandardMaterial, 'map' | 'color' | 'roughnessMap' | 'metalnessMap' |
  'roughness' | 'metalness' | 'envMap' | 'envMapIntensity' | 'vertexColors'> & { clearcoatRoughness?: number };
type Surface = { color: THREE.Texture; finish: THREE.Texture };
const originalFinishes = new WeakMap<THREE.MeshStandardMaterial, Finish>();
let surface: Surface | undefined;
let surfaceRequest: Promise<Surface | undefined> | undefined;

function loadSurface(): Promise<Surface | undefined> {
  if (!surfaceRequest) {
    const loader = new THREE.TextureLoader();
    const root = '/assets/models/aircraft/firehawk-crimson-royale';
    surfaceRequest = Promise.all([loader.loadAsync(`${root}.png?v=1`), loader.loadAsync(`${root}-finish.png?v=1`)])
      .then(([color, finish]) => {
        for (const texture of [color, finish]) {
          texture.channel = 2;
          texture.flipY = false;
          texture.anisotropy = 2;
        }
        color.colorSpace = THREE.SRGBColorSpace;
        surface = { color, finish };
        return surface;
      }, () => { surfaceRequest = undefined; return undefined; });
  }
  return surfaceRequest;
}

export function applyCrimsonRoyaleMaterial(material: THREE.Material, enabled: boolean, paintUVs: boolean): boolean {
  if (!(material instanceof THREE.MeshStandardMaterial) || !isCrimsonRoyaleMaterial(material.name)) return false;
  const saved = originalFinishes.get(material);
  const { name } = material;
  const glazing = name === 'AC_GLASS';
  const panel = name === 'AC_PANEL_LINES';
  if (!enabled || (!glazing && !panel && !paintUVs)) {
    if (saved) {
      material.color.copy(saved.color);
      material.map = saved.map;
      material.roughnessMap = saved.roughnessMap;
      material.metalnessMap = saved.metalnessMap;
      material.roughness = saved.roughness;
      material.metalness = saved.metalness;
      material.envMap = saved.envMap;
      material.envMapIntensity = saved.envMapIntensity;
      material.vertexColors = saved.vertexColors;
      if (material instanceof THREE.MeshPhysicalMaterial && saved.clearcoatRoughness !== undefined) {
        material.clearcoatRoughness = saved.clearcoatRoughness;
      }
      material.needsUpdate = true;
      originalFinishes.delete(material);
    }
    return false;
  }
  if (saved) return true;

  const original: Finish = {
    color: material.color.clone(), map: material.map, roughnessMap: material.roughnessMap,
    metalnessMap: material.metalnessMap, roughness: material.roughness, metalness: material.metalness,
    envMap: material.envMap, envMapIntensity: material.envMapIntensity, vertexColors: material.vertexColors,
    clearcoatRoughness: material instanceof THREE.MeshPhysicalMaterial ? material.clearcoatRoughness : undefined,
  };
  originalFinishes.set(material, original);
  material.vertexColors = false;
  material.color.setHex(glazing ? 0x101e38 : panel ? 0x68444a : paintSlots[name]);
  material.needsUpdate = true;
  if (panel) return true;
  material.envMap = firehawkPaintReflection();
  material.envMapIntensity = glazing ? 1.04 : 0.85;
  if (glazing) {
    material.roughness = 0.17;
    if (material instanceof THREE.MeshPhysicalMaterial) material.clearcoatRoughness = 0.13;
    return true;
  }

  // Show the base swatch while the shared textures finish loading.
  material.map = null;
  material.roughnessMap = null;
  material.metalnessMap = null;
  material.roughness = name === 'AC_DARK' ? 0.51 : name === 'AC_MISSILE_NOSE' ? 0.38 : 0.29;
  material.metalness = name === 'AC_DARK' ? 0.16 : name === 'AC_MISSILE_NOSE' ? 0.18 : 0.48;
  const target = new WeakRef(material);
  const applySurface = (textures: Surface | undefined): void => {
    const active = target.deref();
    if (!textures || !active || originalFinishes.get(active) !== original) return;
    active.color.setHex(0xffffff);
    active.map = textures.color;
    active.roughnessMap = active.metalnessMap = textures.finish;
    active.roughness = active.metalness = 1;
    active.needsUpdate = true;
  };
  if (surface) applySurface(surface);
  else void loadSurface().then(applySurface);
  return true;
}
