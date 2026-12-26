import * as THREE from 'three';
import { firehawkPaintReflection } from './firehawk-paint-lighting';
import { crimsonRedGold, royalBlueGold, type FirehawkQaPaint } from './firehawk-qa-paints';

const [, pearl, gold, black] = royalBlueGold.colors;
function skyDuelSlots(base: number): Readonly<Record<string, number>> {
  return {
    AC_LIVERY_BASE: base,
    AC_LIVERY_PRIMARY: base,
    AC_LIVERY_ACCENT: pearl,
    AC_FIREHAWK_FIN: base,
    AC_FIREHAWK_MARK: gold,
    AC_DARK: black,
    AC_FIREHAWK_RADOME: gold,
    AC_MISSILE_NOSE: black,
  };
}

const previewSlots = import.meta.env?.PROD ? undefined : {
  [royalBlueGold.id]: skyDuelSlots(royalBlueGold.colors[0]),
  [crimsonRedGold.id]: skyDuelSlots(crimsonRedGold.colors[0]),
};

type FirehawkTexturedPaint = FirehawkQaPaint['id'];

type Finish = Pick<THREE.MeshStandardMaterial, 'map' | 'color' | 'roughnessMap' | 'metalnessMap' | 'alphaTest' |
  'roughness' | 'metalness' | 'envMap' | 'envMapIntensity' | 'vertexColors'> & { clearcoatRoughness?: number };
type Surface = { color: THREE.Texture; finish: THREE.Texture };
const originalFinishes = new WeakMap<THREE.MeshStandardMaterial, { paint: FirehawkTexturedPaint; finish: Finish }>();
const loadedSurfaces = new Map<FirehawkTexturedPaint, Surface>();
const surfaces = new Map<FirehawkTexturedPaint, Promise<Surface | undefined>>();
let skyDuelFinish: Promise<THREE.Texture> | undefined;

function loadSurface(paint: FirehawkTexturedPaint): Promise<Surface | undefined> {
  const pending = surfaces.get(paint);
  if (pending) return pending;

  const loader = new THREE.TextureLoader();
  const root = `/assets/models/aircraft/${paint}`;
  const version = 4;
  // Both Sky Duel paints use the same roughness and metalness on every texel.
  const finishMap = skyDuelFinish ??= loader.loadAsync(`/assets/models/aircraft/${royalBlueGold.id}-finish.png?v=${version}`)
    .catch(error => { skyDuelFinish = undefined; throw error; });
  const request = Promise.all([loader.loadAsync(`${root}.png?v=${version}`), finishMap])
    .then(([color, finish]) => {
      for (const texture of [color, finish]) {
        texture.channel = 2;
        texture.flipY = false;
        texture.anisotropy = 2;
      }
      color.colorSpace = THREE.SRGBColorSpace;
      const surface = { color, finish };
      loadedSurfaces.set(paint, surface);
      return surface;
    }, () => { surfaces.delete(paint); return undefined; });
  surfaces.set(paint, request);
  return request;
}

export function applyFirehawkTexturedPaint(
  material: THREE.Material, paint: FirehawkTexturedPaint | undefined, paintUVs: boolean,
): boolean {
  if (!(material instanceof THREE.MeshStandardMaterial)) return false;
  const previous = originalFinishes.get(material);
  const { name } = material;
  const slots = paint && previewSlots?.[paint];
  const glazing = name === 'AC_GLASS';
  const panel = name === 'AC_PANEL_LINES';
  const intake = name === 'AC_INLET_VOID';
  const applies = slots && (glazing || panel || intake || Object.hasOwn(slots, name));
  if (applies && previous?.paint === paint) return true;

  if (previous) {
    const saved = previous.finish;
    material.color.copy(saved.color);
    material.map = saved.map;
    material.roughnessMap = saved.roughnessMap;
    material.metalnessMap = saved.metalnessMap;
    material.alphaTest = saved.alphaTest;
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
  if (!paint || !applies) return false;

  const original: Finish = {
    color: material.color.clone(), map: material.map, roughnessMap: material.roughnessMap, alphaTest: material.alphaTest,
    metalnessMap: material.metalnessMap, roughness: material.roughness, metalness: material.metalness,
    envMap: material.envMap, envMapIntensity: material.envMapIntensity, vertexColors: material.vertexColors,
    clearcoatRoughness: material instanceof THREE.MeshPhysicalMaterial ? material.clearcoatRoughness : undefined,
  };
  const activePaint = { paint, finish: original };
  originalFinishes.set(material, activePaint);
  material.vertexColors = false;
  material.color.setHex(glazing || intake ? black : panel ? slots.AC_LIVERY_BASE : slots[name]);
  material.needsUpdate = true;
  if (panel) {
    // Tint the modeled seams with the body color to avoid black outlines.
    material.color.lerp(new THREE.Color(black), 0.30);
    material.roughness = 0.48;
    material.metalness = 0.18;
  }
  if (panel || intake) return true;
  material.envMap = firehawkPaintReflection();
  material.envMapIntensity = glazing ? 1.04 : 0.99;
  if (glazing) {
    material.roughness = 0.17;
    if (material instanceof THREE.MeshPhysicalMaterial) material.clearcoatRoughness = 0.13;
    return true;
  }

  // Show the base swatch while the shared textures finish loading.
  material.map = null;
  material.roughnessMap = null;
  material.metalnessMap = null;
  material.roughness = 0.26;
  material.metalness = slots[name] === gold ? 0.62 : 0.48;
  if (!paintUVs) return true;
  const target = new WeakRef(material);
  const applySurface = (textures: Surface | undefined): void => {
    const active = target.deref();
    if (!textures || !active || originalFinishes.get(active) !== activePaint) return;
    active.color.setHex(0xffffff);
    active.map = textures.color;
    active.roughnessMap = active.metalnessMap = textures.finish;
    active.roughness = active.metalness = 1;
    // The opaque shell carries the new paint. Mask the old raised paint
    // patches in these slots while keeping the solid tip and emblem swatches.
    if (name === 'AC_LIVERY_PRIMARY' || name === 'AC_FIREHAWK_MARK') active.alphaTest = 0.90;
    active.needsUpdate = true;
  };
  const loaded = loadedSurfaces.get(paint);
  if (loaded) applySurface(loaded);
  else void loadSurface(paint).then(applySurface);
  return true;
}
