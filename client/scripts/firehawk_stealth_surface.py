"""Paint a small grayscale surface map in Firehawk's secondary UV layout."""
import math
import struct
import zlib


SIZE = 512
CHARTS = {
    'fuselage': (8, 8, 496, 155),
    'wing_top': (8, 174, 240, 238),
    'wing_bottom': (264, 174, 240, 238),
    'tank': (8, 422, 212, 82),
    'intake': (232, 422, 196, 82),
    'tail': (440, 422, 64, 82),
}


def atlas_uv(chart, u, v):
    x, y, width, height = CHARTS[chart]
    return ((x + .5 + u * (width - 1)) / SIZE, 1 - (y + .5 + v * (height - 1)) / SIZE)


def wing_uv(x, z, tailplane=False):
    # Planar coordinates keep the joints straight across the wing taper.
    if tailplane:
        return (abs(x) - .38) / 1.13, (z - 2.26) / 1.77
    return (abs(x) - .44) / 2.62, (z + 1.32) / 3.18


def write_stealth_surface(path, wing_hinge, tail_hinge):
    pixels = bytearray([255]) * (SIZE * SIZE)

    def point(chart, u, v):
        x, y, width, height = CHARTS[chart]
        return x + u * (width - 1), y + v * (height - 1)

    def stroke(chart, points, tone):
        # Bake subpixel coverage. Take the strongest sample at a join so
        # overlapping segments never leave a dark dot at their corners.
        ax, ay = point(chart, *points[0])
        for bx, by in (point(chart, *p) for p in points[1:] or points):
            dx, dy = bx - ax, by - ay
            length_sq = dx * dx + dy * dy or 1
            for y in range(math.floor(min(ay, by)), math.ceil(max(ay, by)) + 1):
                for x in range(math.floor(min(ax, bx)), math.ceil(max(ax, bx)) + 1):
                    t = max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / length_sq))
                    coverage = 1 - math.hypot(x - ax - t * dx, y - ay - t * dy)
                    if coverage > 0:
                        i = y * SIZE + x
                        pixels[i] = min(pixels[i], round(base[i] * (1 - coverage) + tone * coverage))
            ax, ay = bx, by

    def hatch(chart, u, v, width, height):
        corner = min(width, height) * .18
        stroke(chart, [(u + corner, v), (u + width - corner, v), (u + width, v + corner),
                       (u + width, v + height - corner), (u + width - corner, v + height),
                       (u + corner, v + height), (u, v + height - corner), (u, v + corner),
                       (u + corner, v)], 192)
        for offset in (.18, .82):
            stroke(chart, [(u + width * offset, v + height * .23)], 171)
            stroke(chart, [(u + width * offset, v + height * .77)], 171)

    for chart, (x, y, width, height) in CHARTS.items():
        for iy in range(height):
            v = iy / (height - 1)
            for ix in range(width):
                u = ix / (width - 1)
                if chart == 'fuselage':
                    tone = 242 - 14 * math.sin(math.tau * v)
                elif chart in ('wing_top', 'tail'):
                    tone = 228 + 12 * u
                elif chart == 'wing_bottom':
                    tone = 247 - 5 * u
                else:
                    tone = 245 - 12 * math.exp(-((u - .13) / .17) ** 2)
                pixels[(y + iy) * SIZE + x + ix] = min(255, round(tone))

    base = bytes(pixels)
    # Leave clearance for the modeled canopy, skin joints and service panels.
    for u, v, w, h in [(.47, .16, .062, .046), (.715, .16, .078, .046), (.88, .147, .056, .05),
                       (.106, .61, .065, .072), (.325, .64, .067, .063), (.58, .635, .08, .062),
                       (.764, .638, .064, .05)]:
        hatch('fuselage', u, v, w, h)
        hatch('fuselage', u, (.5 - v - h) % 1, w, h)

    # The top's aft seam is already modeled. Meet it at the rig endpoints.
    (_, split, _), (start, end) = wing_hinge
    a, b = wing_uv(start[0], start[2]), wing_uv(end[0], end[2])
    for chart in ('wing_top', 'wing_bottom'):
        stroke(chart, [a, (a[0], .351), (b[0], .755), b], 186)
        hatch(chart, .287, .545, .082, .064)
        hatch(chart, .49, .716, .092, .065)
    split_u = wing_uv(split, 0)[0]
    split_v = a[1] + (b[1] - a[1]) * (split_u - a[0]) / (b[0] - a[0])
    stroke('wing_bottom', [(a[0], 1), a, b, (b[0], 1)], 186)
    stroke('wing_bottom', [(split_u, split_v), (split_u, 1)], 186)

    a, b = (wing_uv(x, z, True) for x, _, z in tail_hinge[1])
    stroke('tail', [(a[0], 1), a, b, (b[0], 1)], 194)

    for chart in ('tank', 'intake'):
        for u in (.16, .64, .81):
            stroke(chart, [(u, 0), (u, 1)], 197)
        hatch(chart, .29, .62, .25, .15)
        hatch(chart, .32, .18, .2, .106)

    # Extend each chart under the mip filter instead of sampling white edges.
    for x, y, width, height in CHARTS.values():
        for row in range(y - 4, y + height + 4):
            src = max(y, min(row, y + height - 1)) * SIZE + x
            dst = row * SIZE + x
            pixels[dst - 4:dst + width + 4] = (pixels[src:src + 1] * 4 + pixels[src:src + width]
                                              + pixels[src + width - 1:src + width] * 4)

    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))

    rows = b''.join(b'\0' + pixels[i:i + SIZE] for i in range(0, len(pixels), SIZE))
    path.write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', SIZE, SIZE, 8, 0, 0, 0, 0))
                     + chunk(b'IDAT', zlib.compress(rows, 9)) + chunk(b'IEND', b''))
