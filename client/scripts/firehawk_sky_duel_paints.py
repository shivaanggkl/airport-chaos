"""Bake both Sky Duel colorways on the same Firehawk UVs with one shared finish."""
from pathlib import Path
import struct
import zlib


SIZE = 512
CHARTS = {
    'fuselage': (8, 8, 496, 130),
    'wing': (8, 150, 496, 164),
    'tailplane': (8, 328, 236, 112),
    'tank': (262, 328, 242, 44),
    'body': (262, 388, 50, 34),
    'intake': (326, 388, 50, 34),
    'gold': (390, 388, 50, 34),
    'engine': (454, 388, 50, 34),
    'missile': (262, 444, 50, 34),
    'hardware': (326, 444, 50, 34),
}
FUSELAGE_SCALE = (-3.24, 3.90, -.53, .56)
WING_SCALE = (.28, 3.07, -2.55, 1.89)
TAILPLANE_SCALE = (.35, 1.74, 2.18, 3.69)

wing_span_factor = .87
wing_stations = [
    # The leading-edge shoulder and outer wing share one closed airfoil.
    (.30, -2.51, .91, .235, .14),
    (.48, -2.34, 1.39, .203, .18),
    (.65, -2.15, 1.71, .147, .20),
    (.86, -1.84, 1.85, .082, .215),
    (1.07, -1.66, 1.81, .052, .178),
    (1.42 * wing_span_factor, -1.53, 1.76, .041, .148),
    (1.88 * wing_span_factor, -1.24, 1.67, .031, .122),
    (2.35 * wing_span_factor, -.95, 1.57, .030, .095),
    (2.83 * wing_span_factor, -.65, 1.45, .034, .072),
    (3.25 * wing_span_factor, -.39, 1.35, .040, .052),
    (3.51 * wing_span_factor, -.22, 1.24, .044, .039),
]
tail_stations = [(.38, 2.23, 3.65, .16, .12), (.81, 2.42, 3.58, .18, .10),
                 (1.32, 2.70, 3.43, .22, .067), (1.69, 2.84, 3.36, .25, .035)]


def clamp(value):
    return max(0, min(1, value))


def uv(chart, u=.5, v=.5):
    x, y, width, height = CHARTS[chart]
    return ((x + .5 + clamp(u) * (width - 1)) / SIZE,
            1 - (y + .5 + clamp(v) * (height - 1)) / SIZE)


def planar_uv(chart, x, y, scale):
    left, right, bottom, top = scale
    return uv(chart, (x - left) / (right - left), (y - bottom) / (top - bottom))


def contains(points, x, y):
    inside = False
    for index, (ax, ay) in enumerate(points):
        bx, by = points[(index + 1) % len(points)]
        if (ay > y) != (by > y) and x < ax + (bx - ax) * (y - ay) / (by - ay):
            inside = not inside
    return inside


def interpolate_edges(x, stations):
    for (inner, lead_inner, trail_inner, *_), (outer, lead_outer, trail_outer, *_) in zip(stations, stations[1:]):
        if x <= outer:
            fraction = clamp((x - inner) / (outer - inner))
            return (lead_inner + fraction * (lead_outer - lead_inner),
                    trail_inner + fraction * (trail_outer - trail_inner))
    return stations[-1][1:3]


BODY_COLORS = {
    'royal-blue-gold': (0x00, 0x52, 0xD9),
    'crimson-red-gold': (0xE5, 0x09, 0x20),
}
PEARL = ((0xF4, 0xF7, 0xFB), .29, .30)
GOLD = ((0xFF, 0xC1, 0x25), .24, .62)
BLACK = ((0x08, 0x15, 0x25), .38, .20)

# The flat swatches use the existing atlas positions for the fin, radome,
# tips, intake fairing, and equipment. Both wings share mirrored coordinates.
SWATCHES = {
    'pearl': PEARL,
    'gold': GOLD, 'engine': BLACK, 'missile': BLACK, 'hardware': BLACK,
}

# Draw the pearl panels in airframe coordinates. Straight swept edges stay
# straight across sections with different chord lengths.
MAIN_PANEL = ((.77, -1.40), (2.73, -.17), (2.73, .20), (.91, .64))
TAIL_PANEL = ((.65, 2.64), (1.46, 2.99), (1.46, 3.12), (.75, 3.22))
# Taper beneath the shoulder so the end never peeks through above the wing root.
SIDE_STRIPE = ((-2.57, -.08), (.71, .075), (2.57, .025), (.98, -.07), (-2.02, -.22))


def fuselage_paint(z, y):
    return 'pearl' if contains(SIDE_STRIPE, z, y) else 'body'


def wing_paint(x, z, stations, tail=False):
    leading, trailing = interpolate_edges(x, stations)
    chord = (z - leading) / (trailing - leading)
    tip_start = (1.51 if tail else 2.82) + .065 * (chord - .5)
    edge_start = 1.02 if tail else 1.48
    edge_width = (.10 if tail else .13) * max(0, min(1, (x - edge_start) / (tip_start - edge_start)))
    # A tapered leading-edge strip joins the gold tip as a single piece.
    if x >= tip_start or (edge_width > 0 and z - leading < edge_width):
        return 'gold'
    return 'pearl' if contains(TAIL_PANEL if tail else MAIN_PANEL, x, z) else 'body'


def tank_paint(u, _):
    if u < .29 or u > .85:
        return 'body'
    return 'gold' if u < .35 else 'pearl'


def write_png(path, pixels, rgba=False):
    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))

    stride = SIZE * (4 if rgba else 3)
    rows = b''.join(b'\0' + pixels[i:i + stride] for i in range(0, len(pixels), stride))
    path.write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', SIZE, SIZE, 8, 6 if rgba else 2, 0, 0, 0))
                     + chunk(b'IDAT', zlib.compress(rows, 9)) + chunk(b'IEND', b''))


def planar_sample(paint, scale):
    left, right, bottom, top = scale
    return lambda u, v: paint(left + u * (right - left), bottom + v * (top - bottom))


def write_paint_maps(paint_path, finish_path, paints, patterns, masked_charts):
    diffuse = {name: bytes(rgb) for name, (rgb, _, __) in paints.items()}
    packed = {name: bytes((255, round(roughness * 255), round(metalness * 255)))
              for name, (_, roughness, metalness) in paints.items()}
    paint_pixels = bytearray((diffuse['body'] + b'\xff') * (SIZE * SIZE))
    finish_pixels = bytearray(packed['body'] * (SIZE * SIZE))
    subpixels = (-.375, -.125, .125, .375)
    for chart, (left, top, width, height) in CHARTS.items():
        pattern = patterns.get(chart)
        # Keep masked texels partly opaque so the base mesh retains its RGB
        # values through browsers that decode PNGs using premultiplied alpha.
        alpha = bytes((192 if chart in masked_charts else 255,))
        # Bleed each chart into its own gutter so distant mip levels remain clean.
        for py in range(-4, height + 4):
            rows = [clamp((py + delta) / (height - 1)) for delta in subpixels]
            for px in range(-4, width + 4):
                # Bake coverage into the source images to smooth diagonal
                # graphics without increasing the runtime texture resolution.
                if pattern:
                    columns = [clamp((px + delta) / (width - 1)) for delta in subpixels]
                    swatches = [pattern(u, v) for v in rows for u in columns]
                    paint = bytes(round(sum(diffuse[s][c] for s in swatches) / 16) for c in range(3))
                    finish = bytes(round(sum(packed[s][c] for s in swatches) / 16) for c in range(3))
                else:
                    paint, finish = diffuse[chart], packed[chart]
                pixel = (py + top) * SIZE + px + left
                paint_offset = pixel * 4
                paint_pixels[paint_offset:paint_offset + 4] = paint + alpha
                finish_pixels[pixel * 3:pixel * 3 + 3] = finish

    write_png(paint_path, paint_pixels, rgba=True)
    if finish_path is not None:
        write_png(finish_path, finish_pixels)


def write_sky_duel_maps(root):
    patterns = {
        'fuselage': planar_sample(fuselage_paint, FUSELAGE_SCALE),
        'wing': planar_sample(lambda x, z: wing_paint(x, z, wing_stations), WING_SCALE),
        'tailplane': planar_sample(lambda x, z: wing_paint(x, z, tail_stations, True), TAILPLANE_SCALE),
        'tank': tank_paint,
    }
    for name, rgb in BODY_COLORS.items():
        body = (rgb, .26, .48)
        swatches = {**SWATCHES, 'body': body, 'intake': body}
        finish = root / 'firehawk-royal-blue-gold-finish.png' if name == 'royal-blue-gold' else None
        write_paint_maps(root / f'firehawk-{name}.png', finish, swatches, patterns,
                         masked_charts=('fuselage', 'wing', 'tailplane'))


if __name__ == '__main__':
    write_sky_duel_maps(Path(__file__).resolve().parents[1] / 'public/assets/models/aircraft')
