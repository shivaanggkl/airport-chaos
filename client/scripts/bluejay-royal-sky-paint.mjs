import { deflateSync } from 'node:zlib';

const size = 512;
const pearl = [241, 243, 245], navy = [17, 45, 88], gold = [255, 208, 40], black = [21, 28, 42];
const charcoal = [32, 42, 49];
const charts = {
  fuselage: [8, 8, 496, 182],
  wing: [8, 206, 496, 44],
  tailplane: [8, 266, 496, 40],
  fin: [8, 322, 216, 182],
  wheelCover: [240, 322, 148, 108],
  propeller: [404, 322, 100, 108],
  pearl: [240, 452, 48, 48],
  navy: [312, 452, 48, 48],
  gold: [384, 452, 48, 48],
  charcoal: [456, 452, 48, 48],
};

function contains(points, x, y) {
  let inside = false;
  for (let i = 0; i < points.length; i++) {
    const [ax, ay] = points[i], [bx, by] = points[(i + 1) % points.length];
    if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) inside = !inside;
  }
  return inside;
}

function uv(chart, u = .5, v = .5) {
  const [x, y, width, height] = charts[chart];
  return [(x + .5 + Math.max(0, Math.min(1, u)) * (width - 1)) / size,
    (y + .5 + Math.max(0, Math.min(1, v)) * (height - 1)) / size];
}

// Existing paints use span alone. The second coordinate follows the chord
// so edge trim stays flush through the taper and on both control surfaces.
function airfoilUV(chart, span, rootLead, tipLead, rootChord, tipChord) {
  return (x, _, z) => {
    const u = Math.abs(x) / span;
    const lead = rootLead + u * (tipLead - rootLead);
    const chord = rootChord + u * (tipChord - rootChord);
    return uv(chart, u, (z - lead) / chord);
  };
}

export const royalSkyPaint = {
  fuselage: (_, y, z) => uv('fuselage', (z + 2.94) / 6.11, (y + .53) / 1.54),
  wing: airfoilUV('wing', 4.2, -.78, -.48, 1.42, .73),
  tailplane: airfoilUV('tailplane', 1.66, 2.23, 2.42, .83, .47),
  fin: (_, y, z) => uv('fin', (z - 1.8) / 1.34, (y - .18) / 1.22),
  wheelCover: (centerY, centerZ) => (_, y, z) => uv('wheelCover', (z - centerZ + .4) / .8, (y - centerY + .15) / .31),
  propeller: (_, y) => uv('propeller', Math.abs(y) / .84),
  pearl: () => uv('pearl'),
  navy: () => uv('navy'),
  gold: () => uv('gold'),
  charcoal: () => uv('charcoal'),
};

const cowling = [[-2.96, -.52], [-2.96, .57], [-2.27, .54], [-2.02, .37], [-1.84, .26],
  [-1.77, .19], [-1.84, .115], [-2.02, -.05], [-2.17, -.25], [-2.38, -.39], [-2.67, -.46]];
const navyStripe = [[-2.27, -.02], [-1.05, .005], [.03, .08], [1.35, .16], [2.65, .29],
  [2.79, .31], [2.48, .32], [1.44, .25], [.16, .205], [-1.10, .145], [-2.28, .125]];
const goldenStripe = [[-2.10, -.22], [-1.07, -.176], [.03, -.092], [1.35, .063], [2.58, .245],
  [2.65, .265], [1.38, .142], [.01, .035], [-1.06, -.05], [-2.12, -.10]];

// Original falcon profile with three swept flight feathers. The longitudinal
// projection keeps it facing the nose on both sides of the tail.
const falcon = [
  [[.49, .48], [.54, .53], [.59, .54], [.65, .51], [.69, .46], [.79, .43], [.86, .38], [.76, .38],
   [.71, .41], [.65, .4], [.61, .345], [.55, .316], [.57, .38], [.52, .42], [.47, .415], [.43, .446]],
  [[.62, .46], [.64, .54], [.703, .60], [.77, .655], [.82, .75], [.845, .805], [.842, .716],
   [.818, .645], [.775, .59], [.72, .505], [.69, .46]],
  [[.661, .443], [.712, .534], [.789, .583], [.858, .656], [.842, .595], [.801, .541], [.742, .485], [.714, .445]],
  [[.685, .427], [.746, .474], [.811, .52], [.865, .569], [.852, .514], [.816, .465], [.764, .429]],
];

function fuselagePaint(u, v) {
  const z = 6.11 * u - 2.94, y = 1.54 * v - .53;
  if (contains(cowling, z, y) || contains(navyStripe, z, y)) return navy;
  return contains(goldenStripe, z, y) ? gold : pearl;
}

function wheelCoverPaint(u, v) {
  const slope = .58 - .32 * u;
  if (u > .13 && u < .94) {
    if (v > slope && v < slope + .052) return navy;
    if (v > slope - .11 && v < slope - .024) return gold;
  }
  return pearl;
}

const paints = {
  fuselage: fuselagePaint,
  wing: u => u >= .953 ? gold : u >= .867 ? navy : pearl,
  tailplane: u => u >= .95 ? gold : u >= .84 ? navy : pearl,
  fin: (u, v) => v > .874 || falcon.some(shape => contains(shape, u, v)) ? gold : navy,
  wheelCover: wheelCoverPaint,
  propeller: u => u >= .91 || (u >= .834 && u < .87) ? gold : black,
  pearl: () => pearl,
  navy: () => navy,
  gold: () => gold,
  charcoal: () => charcoal,
};

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(name, data) {
  const body = Buffer.concat([Buffer.from(name), data]);
  const chunk = Buffer.alloc(body.length + 8);
  chunk.writeUInt32BE(data.length);
  body.copy(chunk, 4);
  chunk.writeUInt32BE(crc32(body), chunk.length - 4);
  return chunk;
}

export function buildBluejayPaintAtlas(chartPaints) {
  return buildPaintAtlas(chartPaints, charts, size, size);
}

export function buildPaintAtlas(chartPaints, layout, atlasWidth, atlasHeight, samplesPerAxis = 2) {
  const bytesPerRow = 1 + atlasWidth * 3;
  const scanlines = Buffer.alloc(bytesPerRow * atlasHeight, 255);
  for (let row = 0; row < atlasHeight; row++) scanlines[row * bytesPerRow] = 0;
  const padding = 4;
  const offsets = Array.from({ length: samplesPerAxis }, (_, i) => (i + .5) / samplesPerAxis);
  for (const [name, [left, top, width, height]] of Object.entries(layout)) {
    const paint = chartPaints[name];
    for (let y = -padding; y < height + padding; y++) for (let x = -padding; x < width + padding; x++) {
      const samples = offsets.flatMap(dy => offsets.map(dx => paint(
        Math.max(0, Math.min(1, (x + dx) / width)), Math.max(0, Math.min(1, (y + dy) / height)))));
      const offset = (y + top) * bytesPerRow + 1 + (x + left) * 3;
      for (let channel = 0; channel < 3; channel++) {
        scanlines[offset + channel] = Math.round(samples.reduce((sum, rgb) => sum + rgb[channel], 0) / samples.length);
      }
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(atlasWidth, 0);
  header.writeUInt32BE(atlasHeight, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(scanlines, { level: 9 })), pngChunk('IEND', Buffer.alloc(0))]);
}

export function buildRoyalSkyAtlas() {
  return buildBluejayPaintAtlas(paints);
}
