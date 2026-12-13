"""Paint a small grayscale surface map in Firehawk's secondary UV layout."""
import math
import struct
import zlib


SIZE = 512
CHARTS = {
    'fuselage': (8, 8, 496, 155),
    'wing_top': (8, 174, 240, 144),
    'wing_bottom': (264, 174, 240, 144),
    'tank': (8, 330, 240, 82),
    'intake': (264, 330, 240, 82),
}


def atlas_uv(chart, u, v):
    x, y, width, height = CHARTS[chart]
    return ((x + .5 + u * (width - 1)) / SIZE, 1 - (y + .5 + v * (height - 1)) / SIZE)


def write_stealth_surface(path):
    pixels = bytearray([255]) * (SIZE * SIZE)

    def point(chart, u, v):
        x, y, width, height = CHARTS[chart]
        return x + round(u * (width - 1)), y + round(v * (height - 1))

    def stroke(chart, points, tone):
        start = point(chart, *points[0])
        pixels[start[1] * SIZE + start[0]] = tone
        for end in (point(chart, *p) for p in points[1:]):
            steps = max(1, abs(end[0] - start[0]), abs(end[1] - start[1]))
            for step in range(steps + 1):
                mix = step / steps
                x = round(start[0] + (end[0] - start[0]) * mix)
                y = round(start[1] + (end[1] - start[1]) * mix)
                pixels[y * SIZE + x] = tone
            start = end

    def hatch(chart, u, v, width, height):
        corner = min(width, height) * .18
        stroke(chart, [(u + corner, v), (u + width - corner, v), (u + width, v + corner),
                       (u + width, v + height - corner), (u + width - corner, v + height),
                       (u + corner, v + height), (u, v + height - corner), (u, v + corner),
                       (u + corner, v)], 187)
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
                elif chart == 'wing_top':
                    tone = 228 + 12 * u
                elif chart == 'wing_bottom':
                    tone = 247 - 5 * u
                else:
                    tone = 245 - 12 * math.exp(-((u - .13) / .17) ** 2)
                grain = 2 * math.sin(65 * u + 6 * math.cos(math.tau * v)) + (ix * 7 + iy * 11) % 3 - 1
                pixels[(y + iy) * SIZE + x + ix] = min(255, round(tone + grain))

    # Fuselage hatches wrap symmetrically across the spine and flat belly.
    for u, v, w, h in [(.13, .095, .055, .075), (.28, .055, .09, .052), (.54, .148, .096, .058),
                       (.67, .145, .065, .055), (.76, .13, .075, .062), (.87, .09, .052, .074),
                       (.08, .61, .075, .086), (.34, .64, .116, .072), (.58, .635, .104, .066),
                       (.76, .638, .079, .055)]:
        hatch('fuselage', u, v, w, h)
        hatch('fuselage', u, (.5 - v - h) % 1, w, h)

    for chart in ('wing_top', 'wing_bottom'):
        stroke(chart, [(.36, .37), (.56, .391), (.75, .409), (.97, .43)], 192)
        stroke(chart, [(.56, .184), (.56, .391), (.58, .58)], 190)
        stroke(chart, [(.81, .281), (.78, .479), (.76, .57)], 190)
        stroke(chart, [(.37, .477), (.62, .47), (.88, .466), (.98, .46)], 198)
        hatch(chart, .37, .18, .09, .051)
        hatch(chart, .63, .337, .081, .045)
        hatch(chart, .3, .831, .13, .055)

    for chart in ('tank', 'intake'):
        for u in (.16, .64, .81):
            stroke(chart, [(u, 0), (u, 1)], 197)
        hatch(chart, .29, .62, .25, .15)
        hatch(chart, .32, .18, .2, .106)

    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))

    rows = b''.join(b'\0' + pixels[i:i + SIZE] for i in range(0, len(pixels), SIZE))
    path.write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', SIZE, SIZE, 8, 0, 0, 0, 0))
                     + chunk(b'IDAT', zlib.compress(rows, 9)) + chunk(b'IEND', b''))
