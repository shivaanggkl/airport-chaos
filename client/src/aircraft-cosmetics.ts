import * as THREE from 'three';
import { cosmeticCatalog } from '../../shared/cosmetics.mjs';
import { aircraftDefinitions, type AircraftType } from './aircraft';
import { applyBluejayPaintMaterial, applyMetallicPaint, isBluejayPaintMaterial, isMetallicNightowlPaint, metallicPaintMaterial, paintedRange } from './aircraft-paint-material';
import { applyFirehawkTexturedPaint } from './firehawk-textured-paint';
import { firehawkQaPaintById } from './firehawk-qa-paints';

const paintFinish = Object.freeze({
  AC_LIVERY_BASE: Object.freeze({ roughness: 0.24, metalness: 0.16 }),
  AC_LIVERY_PRIMARY: Object.freeze({ roughness: 0.20, metalness: 0.28 }),
  AC_LIVERY_ACCENT: Object.freeze({ roughness: 0.18, metalness: 0.42 }),
  AC_FIREHAWK_FIN: Object.freeze({ roughness: 0.46, metalness: 0.14 }),
  AC_FIREHAWK_MARK: Object.freeze({ roughness: 0.48, metalness: 0.44 }),
  AC_MISSILE_NOSE: Object.freeze({ roughness: 0.38, metalness: 0.18 }),
  AC_PANEL_LINES: Object.freeze({ roughness: 0.56, metalness: 0.10 }),
  AC_DARK: Object.freeze({ roughness: 0.51, metalness: 0.16 }),
  N2_PAINT_PRIMARY: Object.freeze({ roughness: 0.25, metalness: 0.12 }),
  N2_PAINT_ACCENT: Object.freeze({ roughness: 0.28, metalness: 0.12 }),
});
const firehawkSilverFinish = Object.freeze({ roughness: 0.48, metalness: 0.44 });
const firehawkAccentFinish = Object.freeze({ roughness: 0.39, metalness: 0.48 });
const firehawkMidnightFinish = Object.freeze({ roughness: 0.28, metalness: 0.18 });
const firehawkMidnightAccentFinish = Object.freeze({ roughness: 0.28, metalness: 0.28 });
const firehawkGoldFinish = Object.freeze({ roughness: 0.24, metalness: 0.22 });
const firehawkGraySurfaceSlots = new Set(['AC_LIVERY_BASE', 'AC_LIVERY_PRIMARY', 'AC_LIVERY_ACCENT', 'AC_FIREHAWK_MARK']);
const stealthOriginals = new WeakMap<THREE.Material, THREE.MeshStandardMaterial>();
let stealthSurface: THREE.Texture | undefined;
function firehawkStealthSurface(): THREE.Texture {
  if (!stealthSurface) {
    stealthSurface = new THREE.TextureLoader().load('/assets/models/aircraft/firehawk-stealth-surface.png?v=2');
    stealthSurface.colorSpace = THREE.SRGBColorSpace;
    stealthSurface.flipY = false;
    stealthSurface.channel = 1;
    stealthSurface.anisotropy = 2;
    // Keep the selected gray visible while the detail map loads on mobile.
    if (!stealthSurface.image) {
      const pixel = document.createElement('canvas');
      pixel.width = pixel.height = 1;
      const context = pixel.getContext('2d');
      if (context) {
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, 1, 1);
        stealthSurface.image = pixel;
        stealthSurface.needsUpdate = true;
      }
    }
  }
  return stealthSurface;
}

// An owned Mammoth or Nightowl still needs a visible base finish before any
// catalog paint is unlocked. These neutral colors are internal, not products.
const unpaintedAppearance = {
  cargo: { base: 0x8d9da9, primary: 0xd2dce3, accent: 0x526b7d },
  privateJet: { base: 0xb7c6d1, primary: 0xe0e8ed, accent: 0x60798b },
  fighter: { base: 0x929da7, primary: 0xd52030, accent: 0x84919d },
} as const;

// Retain the selection on the root so asynchronously loaded GLBs use the same
// palette as the fallback, Garage, and replicated aircraft.
export function applyAircraftCosmetics(root: THREE.Object3D, type: AircraftType, equipped: Record<string, string>): void {
  root.userData.equippedCosmetics = { ...equipped };
  const definition = aircraftDefinitions[type];
  const item = cosmeticCatalog.find(entry => entry.id === equipped[`livery:${type}`] && entry.aircraftRestriction === type);
  const midnightBlack = item?.id === 'firehawk-midnight-black';
  const stealthGray = item?.id === 'firehawk-stealth-gray';
  const qaPaint = type === 'fighter' ? firehawkQaPaintById(equipped['livery:fighter']) : undefined;
  const base = type === 'trainer' ? definition.livery : unpaintedAppearance[type];
  const palette = {
    AC_LIVERY_BASE: item?.visualConfig.base ?? ('base' in base ? base.base : base.baseColor),
    AC_LIVERY_PRIMARY: item?.visualConfig.primary ?? ('primary' in base ? base.primary : base.primaryColor),
    AC_LIVERY_ACCENT: item?.visualConfig.accent ?? ('accent' in base ? base.accent : base.accentColor),
    AC_FIREHAWK_FIN: stealthGray ? 0x70787b : midnightBlack ? item?.visualConfig.base : item?.visualConfig.primary ?? definition.livery.primaryColor,
    AC_FIREHAWK_MARK: midnightBlack ? item?.visualConfig.primary
      : stealthGray ? 0x8a9092 : 0xb2bec6,
    AC_MISSILE_NOSE: midnightBlack ? 0x35404c : stealthGray ? 0xb2b7b7 : 0x303945,
    AC_PANEL_LINES: midnightBlack ? 0x667280 : stealthGray ? 0x555d61 : 0x65717c,
    ...(type === 'fighter' ? { AC_DARK: 0x282e34, AC_FIREHAWK_RADOME: stealthGray ? 0x666c70 : 0x282e34 } : {}),
    N2_PAINT_PRIMARY: item?.visualConfig.primary ?? unpaintedAppearance.privateJet.primary,
    N2_PAINT_ACCENT: item?.visualConfig.accent ?? unpaintedAppearance.privateJet.accent,
  };
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const source = Array.isArray(object.material) ? object.material : [object.material];
    if (!source.some(material => material.name in palette ||
      (type === 'privateJet' && material.name === 'N2_PEARL_WHITE' && (isMetallicNightowlPaint(item?.id) || object.userData.cosmeticMaterialsCloned)) ||
      (type === 'trainer' && (item || object.userData.cosmeticMaterialsCloned) && isBluejayPaintMaterial(material.name)) ||
      (type === 'fighter' && (
        (stealthGray || qaPaint || object.userData.cosmeticMaterialsCloned) && material.name === 'AC_GLASS' ||
        (qaPaint || object.userData.cosmeticMaterialsCloned) && material.name === 'AC_INLET_VOID'
      )))) return;
    if (!object.userData.cosmeticMaterialsCloned) {
      object.material = Array.isArray(object.material) ? source.map(material => material.clone()) : source[0].clone();
      object.userData.cosmeticMaterialsCloned = true;
    }
    if ((type === 'trainer' || type === 'privateJet') && applyMetallicPaint(object, item)) return;
    if (type === 'fighter') object.geometry = paintedRange(object.geometry, stealthGray || !!qaPaint);
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (let i = 0; i < materials.length; i++) {
      let material = materials[i];
      const slot = material.name as keyof typeof palette;
      const color = palette[slot];
      if (type === 'trainer' && isBluejayPaintMaterial(slot)) {
        const paintUVs = object.userData.sharedAsset === true && object.geometry.hasAttribute('uv');
        if (applyBluejayPaintMaterial(material, item?.id, paintUVs) || !(slot in palette)) continue;
      }
      if (type === 'fighter') {
        const original = stealthOriginals.get(material);
        if (original) {
          if (stealthGray) continue;
          material.dispose();
          materials[i] = original;
          material = original;
        }
        // Restore any pending Sky Duel paint before reusing the original brushed maps.
        if (applyFirehawkTexturedPaint(material, qaPaint?.id, object.geometry.hasAttribute('uv2'))) continue;
        const detailed = firehawkGraySurfaceSlots.has(slot);
        if (stealthGray && color !== undefined && material instanceof THREE.MeshStandardMaterial &&
          (detailed || slot === 'AC_FIREHAWK_FIN' || slot === 'AC_FIREHAWK_RADOME')) {
          // Broaden the studio highlights on neutral gray to keep the panel lines visible.
          const polished = metallicPaintMaterial(color, .21, .50, 1.18);
          polished.name = slot;
          polished.side = material.side;
          polished.roughnessMap = material.roughnessMap;
          polished.metalnessMap = material.metalnessMap;
          if (detailed && object.geometry.hasAttribute('uv1')) polished.map = firehawkStealthSurface();
          stealthOriginals.set(polished, material);
          material.dispose();
          materials[i] = polished;
          continue;
        }
      }
      const finish = midnightBlack && (slot === 'AC_LIVERY_PRIMARY' || slot === 'AC_FIREHAWK_MARK') ? firehawkGoldFinish
        : midnightBlack && (slot === 'AC_LIVERY_BASE' || slot === 'AC_FIREHAWK_FIN') ? firehawkMidnightFinish
        : midnightBlack && slot === 'AC_LIVERY_ACCENT' ? firehawkMidnightAccentFinish
        : slot === 'AC_FIREHAWK_RADOME' ? paintFinish.AC_DARK
        : type === 'fighter' && !stealthGray && slot === 'AC_LIVERY_PRIMARY' ? paintFinish.AC_FIREHAWK_FIN
        : type === 'fighter' && slot === 'AC_LIVERY_BASE' ? firehawkSilverFinish
        : type === 'fighter' && slot === 'AC_LIVERY_ACCENT' ? firehawkAccentFinish
          : paintFinish[slot];
      if (color !== undefined && (material instanceof THREE.MeshStandardMaterial || material instanceof THREE.MeshPhongMaterial)) material.color.setHex(color);
      if (material instanceof THREE.MeshStandardMaterial) {
        if (finish) {
          material.roughness = finish.roughness;
          material.metalness = finish.metalness;
        }
        if (type === 'fighter' && material.name === 'AC_GLASS' && material instanceof THREE.MeshPhysicalMaterial) {
          material.color.setHex(stealthGray ? 0x20272a : 0x101820);
          material.roughness = stealthGray ? 0.25 : 0.19;
          material.clearcoatRoughness = stealthGray ? 0.23 : 0.12;
        }
        if (finish) material.needsUpdate = true;
      } else if (finish && material instanceof THREE.MeshPhongMaterial) {
        material.shininess = 82;
        material.specular.setHex(0x9aa8b3);
        material.needsUpdate = true;
      }
    }
    if (!Array.isArray(object.material)) object.material = materials[0];
  });
  const visuals = root.userData.visuals;
  if (visuals?.boostMaterial) visuals.boostMaterial.color.setHex(type === 'fighter' ? 0xff4d1f : type === 'trainer' ? 0xd8f4ff : 0x9eeaff);
}

export function applyReinforcementEscortPaint(root: THREE.Object3D, type: AircraftType, scale: number, equipped: Record<string, string>): void {
  root.userData.rearGuardEscort = true;
  (root.userData.airframeRoot as THREE.Object3D | undefined)?.scale.setScalar(scale);
  applyAircraftCosmetics(root, type, equipped);
}
