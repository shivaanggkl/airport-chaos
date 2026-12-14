import * as THREE from 'three';
import { bluejayRoyalSkyId, cosmeticCatalog, firehawkCrimsonRoyaleId, firehawkNeonVenomId, nightowlSapphireGoldId } from '../../shared/cosmetics.mjs';
import { aircraftDefinitions, type AircraftType } from './aircraft';
import { applyBluejayPaintMaterial, isBluejayPaintMaterial } from './bluejay-paint-material';
import { firehawkPaintReflection } from './firehawk-paint-lighting';
import { applyCrimsonRoyaleMaterial, isCrimsonRoyaleMaterial } from './firehawk-crimson-royale';
import { applySapphireGoldMaterial, isNightowlPaintMaterial } from './nightowl-sapphire-gold';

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
const firehawkVenomMetal = Object.freeze({ roughness: 0.30, metalness: 0.68 });
const firehawkVenomMarking = Object.freeze({ roughness: 0.52, metalness: 0.10 });
const firehawkGraySatin = Object.freeze({ roughness: 0.63, metalness: 0.16 });
const firehawkGrayRadome = Object.freeze({ roughness: 0.73, metalness: 0.06 });
const firehawkGraySurfaceSlots = new Set(['AC_LIVERY_BASE', 'AC_LIVERY_PRIMARY', 'AC_LIVERY_ACCENT', 'AC_FIREHAWK_MARK']);
const firehawkVenomReflections: Partial<Record<string, number>> = {
  AC_LIVERY_BASE: 0.92, AC_LIVERY_ACCENT: 0.85, AC_FIREHAWK_FIN: 0.82,
  AC_LIVERY_PRIMARY: 0.32, AC_FIREHAWK_MARK: 0.32, AC_DARK: 0.62,
  AC_GLASS: 1.04, AC_METAL: 0.92, AC_MISSILE_NOSE: 0.56, AC_FIREHAWK_RADOME: 0.62,
};

let stealthSurface: THREE.Texture | undefined;
function firehawkStealthSurface(): THREE.Texture {
  if (!stealthSurface) {
    stealthSurface = new THREE.TextureLoader().load('/assets/models/aircraft/firehawk-stealth-surface.png?v=1');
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
  const royalSky = item?.id === bluejayRoyalSkyId;
  const midnightBlack = item?.id === 'firehawk-midnight-black';
  const stealthGray = item?.id === 'firehawk-stealth-gray';
  const neonVenom = item?.id === firehawkNeonVenomId;
  const crimsonRoyale = item?.id === firehawkCrimsonRoyaleId;
  const sapphireGoldPaint = item?.id === nightowlSapphireGoldId ? item.visualConfig : undefined;
  const base = type === 'trainer' ? definition.livery : unpaintedAppearance[type];
  const palette = {
    AC_LIVERY_BASE: item?.visualConfig.base ?? ('base' in base ? base.base : base.baseColor),
    AC_LIVERY_PRIMARY: item?.visualConfig.primary ?? ('primary' in base ? base.primary : base.primaryColor),
    AC_LIVERY_ACCENT: item?.visualConfig.accent ?? ('accent' in base ? base.accent : base.accentColor),
    AC_FIREHAWK_FIN: stealthGray ? 0x70787b : neonVenom || midnightBlack ? item?.visualConfig.base : item?.visualConfig.primary ?? definition.livery.primaryColor,
    AC_FIREHAWK_MARK: midnightBlack ? item?.visualConfig.primary
      : stealthGray ? 0x8a9092 : 0xb2bec6,
    AC_MISSILE_NOSE: neonVenom ? item?.visualConfig.accent : midnightBlack ? 0x35404c : stealthGray ? 0xb2b7b7 : 0x303945,
    AC_PANEL_LINES: neonVenom ? item?.visualConfig.accent : midnightBlack ? 0x667280 : stealthGray ? 0x555d61 : 0x65717c,
    ...(type === 'fighter' ? { AC_DARK: 0x282e34, AC_FIREHAWK_RADOME: stealthGray ? 0x666c70 : 0x282e34 } : {}),
    N2_PAINT_PRIMARY: item?.visualConfig.primary ?? unpaintedAppearance.privateJet.primary,
    N2_PAINT_ACCENT: item?.visualConfig.accent ?? unpaintedAppearance.privateJet.accent,
  };
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const source = Array.isArray(object.material) ? object.material : [object.material];
    if (!source.some(material => material.name in palette ||
      (type === 'trainer' && (royalSky || object.userData.cosmeticMaterialsCloned) && isBluejayPaintMaterial(material.name)) ||
      (type === 'privateJet' && (sapphireGoldPaint || object.userData.cosmeticMaterialsCloned) && isNightowlPaintMaterial(material.name)) ||
      (type === 'fighter' && (neonVenom || stealthGray || crimsonRoyale || object.userData.cosmeticMaterialsCloned) &&
        material.name in firehawkVenomReflections))) return;
    const venomPaint = type === 'fighter' ? object.geometry.getAttribute('_venom_color') : undefined;
    if (neonVenom && venomPaint && object.geometry.getAttribute('color') !== venomPaint) {
      object.geometry.setAttribute('color', venomPaint);
    }
    if (!object.userData.cosmeticMaterialsCloned) {
      object.material = Array.isArray(object.material) ? source.map(material => material.clone()) : source[0].clone();
      object.userData.cosmeticMaterialsCloned = true;
    }
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      const slot = material.name as keyof typeof palette;
      if (type === 'trainer' && isBluejayPaintMaterial(slot)) {
        const paintUVs = object.userData.sharedAsset === true && object.geometry.hasAttribute('uv');
        if (applyBluejayPaintMaterial(material, item?.id, paintUVs, palette[slot]) || !(slot in palette)) continue;
      }
      if (type === 'fighter' && isCrimsonRoyaleMaterial(slot) &&
        applyCrimsonRoyaleMaterial(material, crimsonRoyale, object.geometry.hasAttribute('uv2'))) continue;
      if (type === 'privateJet' && applySapphireGoldMaterial(material, object.geometry, sapphireGoldPaint)) continue;
      const finish = neonVenom && (slot === 'AC_LIVERY_BASE' || slot === 'AC_FIREHAWK_FIN' || slot === 'AC_LIVERY_ACCENT') ? firehawkVenomMetal
        : neonVenom && (slot === 'AC_LIVERY_PRIMARY' || slot === 'AC_FIREHAWK_MARK') ? firehawkVenomMarking
        : midnightBlack && (slot === 'AC_LIVERY_PRIMARY' || slot === 'AC_FIREHAWK_MARK') ? firehawkGoldFinish
        : midnightBlack && (slot === 'AC_LIVERY_BASE' || slot === 'AC_FIREHAWK_FIN') ? firehawkMidnightFinish
        : midnightBlack && slot === 'AC_LIVERY_ACCENT' ? firehawkMidnightAccentFinish
        : stealthGray && slot === 'AC_FIREHAWK_RADOME' ? firehawkGrayRadome
        : stealthGray && (firehawkGraySurfaceSlots.has(slot) || slot === 'AC_FIREHAWK_FIN') ? firehawkGraySatin
        : slot === 'AC_FIREHAWK_RADOME' ? paintFinish.AC_DARK
        : type === 'fighter' && !stealthGray && slot === 'AC_LIVERY_PRIMARY' ? paintFinish.AC_FIREHAWK_FIN
        : type === 'fighter' && slot === 'AC_LIVERY_BASE' ? firehawkSilverFinish
        : type === 'fighter' && slot === 'AC_LIVERY_ACCENT' ? firehawkAccentFinish
          : paintFinish[slot];
      if (material instanceof THREE.MeshStandardMaterial || material instanceof THREE.MeshPhongMaterial) {
        const color = palette[slot];
        if (venomPaint) material.vertexColors = neonVenom;
        if (neonVenom && venomPaint) material.color.setHex(0xffffff);
        else if (color !== undefined) material.color.setHex(color);
      }
      if (material instanceof THREE.MeshStandardMaterial) {
        if (finish) {
          material.roughness = finish.roughness;
          material.metalness = finish.metalness;
        }
        if (stealthGray && firehawkGraySurfaceSlots.has(slot) && object.geometry.hasAttribute('uv1')) {
          material.map = firehawkStealthSurface();
        } else if (stealthSurface && material.map === stealthSurface) {
          material.map = null;
        }
        if (type === 'fighter' && material.name === 'AC_GLASS' && material instanceof THREE.MeshPhysicalMaterial) {
          material.color.setHex(stealthGray ? 0x20272a : 0x101820);
          material.roughness = stealthGray ? 0.25 : 0.19;
          material.clearcoatRoughness = stealthGray ? 0.23 : 0.12;
        }
        const intensity = type === 'fighter' ? firehawkVenomReflections[slot] : undefined;
        if (neonVenom && intensity !== undefined) {
          material.envMap = firehawkPaintReflection();
          material.envMapIntensity = intensity;
        } else if (intensity !== undefined && material.envMap?.name === 'Firehawk studio reflection') {
          material.envMap = null;
          material.envMapIntensity = 1;
        }
        if (finish || intensity !== undefined) material.needsUpdate = true;
      } else if (finish && material instanceof THREE.MeshPhongMaterial) {
        material.shininess = 82;
        material.specular.setHex(0x9aa8b3);
        material.needsUpdate = true;
      }
    }
  });
  const visuals = root.userData.visuals;
  if (visuals?.boostMaterial) visuals.boostMaterial.color.setHex(type === 'fighter' ? 0xff4d1f : type === 'trainer' ? 0xd8f4ff : 0x9eeaff);
}

export function applyReinforcementEscortPaint(root: THREE.Object3D, type: AircraftType, scale: number, equipped: Record<string, string>): void {
  root.userData.rearGuardEscort = true;
  (root.userData.airframeRoot as THREE.Object3D | undefined)?.scale.setScalar(scale);
  applyAircraftCosmetics(root, type, equipped);
}
