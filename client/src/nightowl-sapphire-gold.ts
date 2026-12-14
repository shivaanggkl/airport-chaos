import * as THREE from 'three';
import type { CosmeticDefinition } from '../../shared/cosmetics.mjs';

type Paint = CosmeticDefinition['visualConfig'];
type Finish = Pick<THREE.MeshStandardMaterial, 'map' | 'color' | 'metalness' | 'roughness'>;
const originalFinish = new WeakMap<THREE.MeshStandardMaterial, Finish>();
let sapphireGoldMap: THREE.DataTexture | undefined;

export function isNightowlPaintMaterial(name: string): boolean {
  return name === 'N2_PEARL_WHITE' || name === 'N2_PAINT_PRIMARY' || name === 'N2_PAINT_ACCENT';
}

function paintMap(paint: Paint): THREE.DataTexture {
  if (!sapphireGoldMap) {
    // Nearest sampling makes two crisp color bands per row on the existing meshes.
    const rgba = (color: number) => [color >> 16, (color >> 8) & 255, color & 255, 255];
    sapphireGoldMap = new THREE.DataTexture(new Uint8Array([
      ...rgba(paint.base), ...rgba(paint.accent),
      ...rgba(paint.primary), ...rgba(paint.base),
    ]), 2, 2);
    sapphireGoldMap.channel = 3;
    sapphireGoldMap.colorSpace = THREE.SRGBColorSpace;
    sapphireGoldMap.needsUpdate = true;
  }
  return sapphireGoldMap;
}

export function applySapphireGoldMaterial(
  material: THREE.Material, geometry: THREE.BufferGeometry, paint: Paint | undefined,
): boolean {
  if (!(material instanceof THREE.MeshStandardMaterial) || !isNightowlPaintMaterial(material.name)) return false;
  const original = originalFinish.get(material);
  if (!paint) {
    if (original) {
      material.color.copy(original.color);
      material.map = original.map;
      material.metalness = original.metalness;
      material.roughness = original.roughness;
      material.needsUpdate = true;
      originalFinish.delete(material);
    }
    return false;
  }
  if (original) return true;

  originalFinish.set(material, {
    color: material.color.clone(), map: material.map, metalness: material.metalness, roughness: material.roughness,
  });
  if (material.name === 'N2_PAINT_ACCENT') {
    material.color.setHex(paint.accent);
  } else {
    const mainSkin = material.name === 'N2_PEARL_WHITE';
    if (!geometry.hasAttribute('uv3')) {
      const positions = geometry.getAttribute('position');
      const coords = new Float32Array(positions.count * 2);
      for (let index = 0; index < positions.count; index++) {
        // Project in Nightowl's rest pose. The paint follows the rigged surfaces.
        const distance = mainSkin
          ? Math.abs(positions.getX(index)) + .28 * positions.getZ(index) - 11.90
          : positions.getY(index) - 1.98;
        coords[index * 2] = .5 + distance / 44;
        coords[index * 2 + 1] = mainSkin ? .25 : .75;
      }
      geometry.setAttribute('uv3', new THREE.BufferAttribute(coords, 2));
    }
    material.color.setHex(0xffffff);
    material.map = paintMap(paint);
  }
  material.metalness = 0.47;
  material.roughness = 0.21;
  material.needsUpdate = true;
  return true;
}
