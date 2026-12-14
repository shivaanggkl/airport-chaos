import { bluejayEmeraldStormId, cosmeticCatalog } from '../../shared/cosmetics.mjs';
import { buildBluejayPaintAtlas } from './bluejay-royal-sky-paint.mjs';

const { visualConfig } = cosmeticCatalog.find(item => item.id === bluejayEmeraldStormId);
const rgb = color => [color >> 16, (color >> 8) & 255, color & 255];
const emerald = rgb(visualConfig.base);
const gold = rgb(visualConfig.primary);
const teal = rgb(visualConfig.accent);

export function buildEmeraldStormAtlas() {
  return buildBluejayPaintAtlas({
    fuselage: (u, v) => {
      // The stripe sweeps toward the tail and tapers to a point.
      const lowerEdge = .30 + .25 * u;
      const stripeWidth = Math.min(.145, (u - .065) * 1.3, (1 - u) * .39);
      if (v > lowerEdge && v < lowerEdge + stripeWidth) return gold;
      return v < .118 - .11 * u ? teal : emerald;
    },
    wing: u => u >= .955 ? teal : u >= .715 ? gold : emerald,
    tailplane: u => u >= .945 ? teal : u >= .78 ? gold : emerald,
    fin: (u, v) => {
      const stripe = .32 + .36 * v;
      if (u >= stripe && u < stripe + .16) return gold;
      return u >= stripe + .16 ? teal : emerald;
    },
    wheelCover: (u, v) => {
      const slope = .32 + .17 * (1 - u);
      if (v >= slope && v < slope + .10) return gold;
      return v < slope ? teal : emerald;
    },
    pearl: () => emerald,
    navy: () => teal,
    gold: () => gold,
    propeller: () => teal,
    charcoal: () => teal,
  });
}
