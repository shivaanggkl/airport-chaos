"""Bake the Firehawk Crimson Royale paint and finish into one shared UV layout."""
import struct
import zlib


SIZE = 512
CHARTS = {
    'fuselage': (8, 8, 496, 130),
    'wing': (8, 150, 496, 164),
    'tailplane': (8, 328, 236, 112),
    'tank': (262, 328, 242, 44),
    'burgundy': (262, 388, 50, 34),
    'ivory': (326, 388, 50, 34),
    'gold': (390, 388, 50, 34),
    'engine': (454, 388, 50, 34),
    'missile': (262, 444, 50, 34),
    'hardware': (326, 444, 50, 34),
}
PAINTS = {
    'burgundy': ((0x80, 0x0D, 0x2D), .29, .56),
    'ivory': ((0xF5, 0xF0, 0xE6), .36, .14),
    'gold': ((0xE9, 0xAA, 0x32), .24, .77),
    'engine': ((0x28, 0x2E, 0x34), .51, .16),
    'missile': ((0x30, 0x39, 0x45), .38, .18),
    'hardware': ((0x84, 0x91, 0x9D), .39, .48),
}
FUSELAGE_SCALE = (-3.24, 3.90, -.53, .56)
WING_SCALE = (.28, 3.07, -2.55, 1.89)
TAILPLANE_SCALE = (.35, 1.74, 2.18, 3.69)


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


# Separate swept strokes carry the gold from the forward fuselage into the
# wing roots and along the rear shoulder. These are coordinates on the skin.
FUSELAGE_LIGHTNING = (
    ((-2.47, -.195), (-.95, .255), (-1.28, .065), (.13, .35),
     (-.71, .020), (-.52, .155), (-1.65, -.102), (-1.40, .027)),
    ((.18, .205), (1.74, .376), (1.55, .270), (2.67, .348),
     (1.84, .177), (2.02, .280), (.89, .198), (1.08, .260)),
)
WING_LIGHTNING = ((.69, -1.73), (1.62, -1.12), (1.37, -1.13),
                  (2.15, -.62), (1.14, -.98), (1.34, -.98), (.67, -1.40))


def fuselage_paint(z, y):
    return 'gold' if any(contains(streak, z, y) for streak in FUSELAGE_LIGHTNING) else 'burgundy'


def interpolate_edges(x, stations):
    for (inner, lead_inner, trail_inner, *_), (outer, lead_outer, trail_outer, *_) in zip(stations, stations[1:]):
        if x <= outer:
            fraction = clamp((x - inner) / (outer - inner))
            return (lead_inner + fraction * (lead_outer - lead_inner),
                    trail_inner + fraction * (trail_outer - trail_inner))
    return stations[-1][1:3]


def wing_paint(x, z, stations, tailplane=False):
    leading, trailing = interpolate_edges(x, stations)
    chord = (z - leading) / (trailing - leading)
    if x >= (1.55 if tailplane else 2.88):
        return 'gold'
    if not tailplane and contains(WING_LIGHTNING, x, z):
        return 'gold'
    if ((0 <= chord <= .035 and x > 1.1) or
            (.955 <= chord <= 1.01 and (x > .66 if tailplane else 1.12 < x < 2.42))):
        return 'gold'
    if chord < .125 or chord > .91:
        return 'burgundy'
    if not tailplane:
        span = clamp((x - .76) / 2.1)
        if .54 - .20 * span <= chord <= .73 - .30 * span:
            return 'burgundy'
    return 'ivory'


def tank_paint(u):
    if u < .205:
        return 'burgundy'
    return 'gold' if u < .24 else 'ivory'


def write_rgb_png(path, pixels):
    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))

    stride = SIZE * 3
    rows = b''.join(b'\0' + pixels[i:i + stride] for i in range(0, len(pixels), stride))
    path.write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', SIZE, SIZE, 8, 2, 0, 0, 0))
                     + chunk(b'IDAT', zlib.compress(rows, 9)) + chunk(b'IEND', b''))


def write_crimson_maps(paint_path, finish_path, wing_stations, tail_stations):
    def planar_sample(paint, scale):
        left, right, bottom, top = scale
        return lambda u, v: paint(left + u * (right - left), bottom + v * (top - bottom))

    patterns = {
        'fuselage': planar_sample(fuselage_paint, FUSELAGE_SCALE),
        'wing': planar_sample(lambda x, z: wing_paint(x, z, wing_stations), WING_SCALE),
        'tailplane': planar_sample(lambda x, z: wing_paint(x, z, tail_stations, True), TAILPLANE_SCALE),
        'tank': lambda u, _: tank_paint(u),
    }
    diffuse = {name: bytes(rgb) for name, (rgb, _, __) in PAINTS.items()}
    packed = {name: bytes((255, round(roughness * 255), round(metalness * 255)))
              for name, (_, roughness, metalness) in PAINTS.items()}
    paint_pixels = bytearray(diffuse['burgundy'] * (SIZE * SIZE))
    finish_pixels = bytearray(packed['burgundy'] * (SIZE * SIZE))
    subpixels = (-.375, -.125, .125, .375)
    for chart, (left, top, width, height) in CHARTS.items():
        pattern = patterns.get(chart)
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
                offset = ((py + top) * SIZE + px + left) * 3
                paint_pixels[offset:offset + 3] = paint
                finish_pixels[offset:offset + 3] = finish

    write_rgb_png(paint_path, paint_pixels)
    write_rgb_png(finish_path, finish_pixels)
