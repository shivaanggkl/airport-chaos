import * as THREE from 'three';
import { bluejayRoyalSkyId, cosmeticCatalog, firehawkNeonVenomId } from '../../shared/cosmetics.mjs';
import { aircraftDefinitions, type AircraftType } from './aircraft';
import { applyRoyalSkyMaterial, isRoyalSkyMaterial } from './bluejay-royal-sky';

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
const firehawkVenomMetal = Object.freeze({ roughness: 0.36, metalness: 0.46 });
const firehawkVenomMarking = Object.freeze({ roughness: 0.42, metalness: 0.22 });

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
  const base = type === 'trainer' ? definition.livery : unpaintedAppearance[type];
  const palette = {
    AC_LIVERY_BASE: item?.visualConfig.base ?? ('base' in base ? base.base : base.baseColor),
    AC_LIVERY_PRIMARY: item?.visualConfig.primary ?? ('primary' in base ? base.primary : base.primaryColor),
    AC_LIVERY_ACCENT: item?.visualConfig.accent ?? ('accent' in base ? base.accent : base.accentColor),
    AC_FIREHAWK_FIN: neonVenom || midnightBlack ? item?.visualConfig.base : item?.visualConfig.primary ?? definition.livery.primaryColor,
    AC_FIREHAWK_MARK: midnightBlack ? item?.visualConfig.primary
      : stealthGray ? item?.visualConfig.accent : 0xb2bec6,
    AC_MISSILE_NOSE: neonVenom ? item?.visualConfig.accent : midnightBlack ? 0x35404c : stealthGray ? 0x27323d : 0x303945,
    AC_PANEL_LINES: neonVenom ? item?.visualConfig.accent : midnightBlack ? 0x667280 : stealthGray ? 0x8496a4 : 0x65717c,
    ...(type === 'fighter' ? { AC_DARK: 0x282e34 } : {}),
    N2_PAINT_PRIMARY: item?.visualConfig.primary ?? 0x215eac,
    N2_PAINT_ACCENT: item?.visualConfig.accent ?? 0x14365d,
  };
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const source = Array.isArray(object.material) ? object.material : [object.material];
    if (!source.some(material => material.name in palette ||
      (type === 'trainer' && (royalSky || object.userData.cosmeticMaterialsCloned) && isRoyalSkyMaterial(material.name)))) return;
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
      if (type === 'trainer' && isRoyalSkyMaterial(slot)) {
        const paintUVs = object.userData.sharedAsset === true && object.geometry.hasAttribute('uv');
        if (applyRoyalSkyMaterial(material, royalSky, paintUVs) || !(slot in palette)) continue;
      }
      const finish = neonVenom && (slot === 'AC_LIVERY_BASE' || slot === 'AC_FIREHAWK_FIN' || slot === 'AC_LIVERY_ACCENT') ? firehawkVenomMetal
        : neonVenom && (slot === 'AC_LIVERY_PRIMARY' || slot === 'AC_FIREHAWK_MARK') ? firehawkVenomMarking
        : midnightBlack && (slot === 'AC_LIVERY_PRIMARY' || slot === 'AC_FIREHAWK_MARK') ? firehawkGoldFinish
        : midnightBlack && (slot === 'AC_LIVERY_BASE' || slot === 'AC_FIREHAWK_FIN') ? firehawkMidnightFinish
        : midnightBlack && slot === 'AC_LIVERY_ACCENT' ? firehawkMidnightAccentFinish
        : stealthGray && slot === 'AC_FIREHAWK_FIN' ? firehawkMidnightFinish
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
      if (finish && material instanceof THREE.MeshStandardMaterial) {
        material.roughness = finish.roughness;
        material.metalness = finish.metalness;
        material.needsUpdate = true;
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
