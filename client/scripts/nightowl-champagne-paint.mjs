import { writeFileSync } from 'node:fs';
import { cosmeticCatalog, nightowlChampagneLuxuryId } from '../../shared/cosmetics.mjs';
import { buildPaintAtlas } from './bluejay-royal-sky-paint.mjs';
import layout from './nightowl-paint-layout.json' with { type: 'json' };

const { visualConfig } = cosmeticCatalog.find(item => item.id === nightowlChampagneLuxuryId);
function paint(hex, metalness, roughness) {
  return {
    color: [hex >> 16, (hex >> 8) & 255, hex & 255],
    finish: [255, Math.round(255 * roughness), Math.round(255 * metalness)],
  };
}

// Match Bluejay's diffuse balance between the bright studio highlights.
const champagne = paint(visualConfig.base, .62, .15);
const teal = paint(visualConfig.primary, .30, .18);
const bronze = paint(visualConfig.accent, .78, .12);

function smoothStep(start, end, t) {
  const x = Math.min(1, Math.max(0, (t - start) / (end - start)));
  return x * x * (3 - 2 * x);
}

const shapes = {
  body(u, v) {
    // Keep the wordmark clear and join both tapers with a continuous tangent.
    const t = (u - .062) / .89;
    const rise = smoothStep(.31, .88, t);
    const taper = Math.min(1, t / .245, (1 - t) / .36);
    const width = (1.23 + .31 * rise) * taper * (2 - taper);
    const drop = -.47 + .94 * rise - (4 * v - 2);
    if (drop < 0 || drop > width) return champagne;
    return drop < .854 * width ? teal : bronze;
  },
  wing(u, v) {
    if (u > .86) return bronze;
    // Straight atlas rows follow the leading edge right out to the tip.
    if (u < .15 || u > .83 || v < .16 || v > .64) return champagne;
    return v < .205 ? bronze : teal;
  },
  winglet: u => u < .16 || u > .78 ? bronze : champagne,
  tail: u => u > .87 ? bronze : champagne,
  fin(u, v) {
    if (v > .86) return bronze;
    const sweep = .195 + .155 * u - v;
    return sweep > 0 && sweep < .095 ? teal : champagne;
  },
  engine(u) {
    if (u < .13 || (u > .79 && u < .84)) return bronze;
    return u > .15 && u < .21 ? teal : champagne;
  },
  champagne: () => champagne,
  primary: () => teal,
  bronze: () => bronze,
};

for (const channel of ['color', 'finish']) {
  const paints = Object.fromEntries(Object.entries(shapes).map(([name, sample]) =>
    [name, (u, v) => sample(u, v)[channel]]));
  const file = nightowlChampagneLuxuryId + (channel === 'finish' ? '-finish' : '') + '.png';
  writeFileSync(new URL('../public/assets/models/aircraft/' + file, import.meta.url), buildPaintAtlas(paints, layout, 512, 256, 6));
}
