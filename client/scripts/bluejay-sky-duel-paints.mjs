import { buildBluejayPaintAtlas } from './bluejay-royal-sky-paint.mjs';

// Use the same sample for color and packed glTF roughness (G) / metalness (B).
function paint(color, metalness, roughness) {
  return { color, finish: [255, Math.round(255 * roughness), Math.round(255 * metalness)] };
}

// Keep enough diffuse color between the narrow studio reflections.
const body = paint([0, 82, 217], .62, .15);
const crimson = [229, 9, 32];
const pearl = paint([244, 247, 251], .30, .18);
const gold = paint([255, 193, 37], .78, .12);
const black = paint([8, 21, 37], .08, .55);

function wing(u, v) {
  if (u >= .896 || v < .16) return gold;
  // Leave a body-color border around the tapered pearl panel and gold tip.
  return u > .135 && u < .855 && v > .20 && v < .365 + .54 * u ? pearl : body;
}

const shapes = {
  fuselage(u, v) {
    // A low, broad pearl sweep under the windows converges with its gold
    // trim just below the tail. The spinner collar uses the same gold.
    if (u < .018) return gold;
    const top = .407 + .112 * u + .043 * u * u;
    const width = Math.min(2.2 * (u - .061), .257, .45 * (.955 - u));
    const offset = top - v;
    if (offset < 0 || offset > width) return body;
    return offset < .70 * width ? pearl : gold;
  },
  wing,
  tailplane: wing,
  fin(u, v) {
    if (v > .865) return gold;
    const sweep = .205 + .405 * u - v;
    return sweep > 0 && sweep < .115 ? pearl : body;
  },
  wheelCover(u, v) {
    const sweep = .365 + .22 * u - v;
    return sweep > 0 && sweep < .12 ? gold : body;
  },
  pearl: () => pearl,
  navy: () => body,
  gold: () => gold,
  propeller: () => black,
  charcoal: () => black,
};

export function buildBluejaySkyDuelAtlases() {
  // Choose the body color before antialiasing so edges never pick up the other hue.
  const atlas = select => buildBluejayPaintAtlas(Object.fromEntries(
    Object.entries(shapes).map(([name, sample]) => [name, (u, v) => select(sample(u, v))]),
  ));
  return {
    royalBlue: atlas(region => region.color),
    crimsonRed: atlas(region => region === body ? crimson : region.color),
    finish: atlas(region => region.finish),
  };
}
