"""Author the Firehawk mesh offline with Blender, then export its game-ready GLB.

Run from client/: blender -b --python scripts/build-firehawk-blender.py
Geometry is authored in game coordinates (+Y up, -Z forward) and converted to
Blender's Z-up space only at the mesh boundary. Blender is not a runtime need.
"""
import math
import random
import sys
from pathlib import Path

from runpy import run_path

import bpy
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

sys.path.insert(0, str(Path(__file__).resolve().parent))
from firehawk_stealth_surface import atlas_uv, write_stealth_surface
from firehawk_crimson_royale import (
    FUSELAGE_SCALE, TAILPLANE_SCALE, WING_SCALE, planar_uv, uv as crimson_atlas_uv, write_crimson_maps,
)


bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)


def color(hex_value):
    # Blender shader colors are linear; convert authored sRGB swatches before
    # glTF export so the deep red livery does not wash out to pink.
    channels = [int(hex_value[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(channel / 12.92 if channel <= .04045 else
                 ((channel + .055) / 1.055) ** 2.4 for channel in channels)


def material(name, rgb, roughness, metalness):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color(rgb), 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color(rgb), 1)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metalness
    return mat


BASE = material('AC_LIVERY_BASE', '929da7', .48, .44)
RED = material('AC_LIVERY_PRIMARY', 'd52030', .46, .14)
FIN = material('AC_FIREHAWK_FIN', 'd52030', .46, .14)
MARK = material('AC_FIREHAWK_MARK', 'b2bec6', .48, .44)
MISSILE_NOSE = material('AC_MISSILE_NOSE', '303945', .38, .18)
SILVER = material('AC_LIVERY_ACCENT', '84919d', .39, .48)
PANEL = material('AC_PANEL_LINES', '65717c', .56, .10)
GLASS = material('AC_GLASS', '101820', .19, .0)
DARK = material('AC_DARK', '282e34', .51, .16)
RADOME = material('AC_FIREHAWK_RADOME', '282e34', .51, .16)
METAL = material('AC_METAL', '626b74', .35, .62)
TIRE = material('AC_TIRE', '101417', .82, .02)
INLET = material('AC_INLET_VOID', '030507', .96, .0)
glass_shader = GLASS.node_tree.nodes.get('Principled BSDF')
glass_shader.inputs['Coat Weight'].default_value = .85
glass_shader.inputs['Coat Roughness'].default_value = .12


def brushed_finish(materials):
    # One repeatable roughness map for the airframe and equipment. The faint
    # grain changes highlights only, so it works with every existing livery.
    size = 64
    rng = random.Random(412)
    pixels = []
    for _ in range(size):
        average = rng.uniform(.84, .97)
        for _ in range(size):
            roughness = average + rng.uniform(-.025, .025)
            pixels.extend((1, roughness, 1, 1))
    image = bpy.data.images.new('Firehawk brushed finish', width=size, height=size, alpha=False)
    image.colorspace_settings.name = 'Non-Color'
    image.pixels.foreach_set(pixels)
    image.pack()
    for mat in materials:
        nodes = mat.node_tree.nodes
        links = mat.node_tree.links
        shader = nodes.get('Principled BSDF')
        roughness = shader.inputs['Roughness'].default_value
        texture = nodes.new('ShaderNodeTexImage')
        texture.image = image
        channels = nodes.new('ShaderNodeSeparateColor')
        links.new(texture.outputs['Color'], channels.inputs['Color'])
        scale = nodes.new('ShaderNodeMath')
        scale.operation = 'MULTIPLY'
        scale.inputs[1].default_value = roughness
        links.new(channels.outputs['Green'], scale.inputs[0])
        links.new(scale.outputs[0], shader.inputs['Roughness'])


brushed_materials = (BASE, SILVER, METAL, DARK, RADOME)
brushed_finish(brushed_materials)

# The alternate color stream lets Neon Venom separate paint regions that
# share a legacy material. It adds no draw calls, texture, or shader pass.
VENOM_PURPLE, VENOM_LIME, VENOM_VIOLET = '7139d5', 'b9f12e', '261a53'
VENOM_COLOR = '_venom_color'
venom_defaults = {BASE: VENOM_PURPLE, RED: VENOM_LIME, MARK: VENOM_LIME,
                  SILVER: '84919d', DARK: '282e34'}


def venom_color(obj, rgb):
    data = obj.data
    attribute = data.attributes.get(VENOM_COLOR)
    if attribute is None:
        attribute = data.attributes.new(VENOM_COLOR, 'FLOAT_VECTOR', 'POINT')
    attribute.data.foreach_set('vector', color(rgb) * len(data.vertices))
    return obj


def game_to_blender(point):
    x, y, z = point
    return (x, -z, y)


def mesh(name, vertices, faces, mat, smooth=True):
    data = bpy.data.meshes.new(name)
    data.from_pydata([game_to_blender(vertex) for vertex in vertices], [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    data.materials.append(mat)
    if mat in brushed_materials:
        uvs = data.uv_layers.new()
        for loop in data.loops:
            x, y, z = vertices[loop.vertex_index]
            uvs.data[loop.index].uv = (z * .85, (x + y * .73) * 1.7)
    if mat in venom_defaults:
        venom_color(obj, venom_defaults[mat])
    for polygon in data.polygons:
        polygon.use_smooth = smooth
    return obj


def stealth_uvs(obj, project):
    data = obj.data
    if not data.uv_layers:
        data.uv_layers.new(name='UVMap')
    surface = data.uv_layers.new(name='StealthSurface')
    for polygon in data.polygons:
        for index in polygon.loop_indices:
            vertex_index = data.loops[index].vertex_index
            x, neg_z, y = data.vertices[vertex_index].co
            surface.data[index].uv = project(polygon, vertex_index, x, y, -neg_z)
    return obj


def stealth_wrap(obj, chart, front, rear, radial):
    def project(polygon, vertex_index, x, y, z):
        ring_point = vertex_index % radial
        # Wrap the face at the seam without interpolating across the atlas.
        if ring_point == 0 and any(index % radial == radial - 1 for index in polygon.vertices):
            ring_point = radial
        return atlas_uv(chart, (z - front) / (rear - front), ring_point / radial)
    return stealth_uvs(obj, project)


def stealth_wing(obj, perimeter=0):
    def project(polygon, vertex_index, x, y, z):
        underside = perimeter and any(index % perimeter >= len(profile) for index in polygon.vertices)
        return atlas_uv('wing_bottom' if underside else 'wing_top', abs(x) / 3.12, (z + 2.56) / 6.25)
    return stealth_uvs(obj, project)


crimson_defaults = {BASE: 'burgundy', RED: 'burgundy', FIN: 'burgundy', MARK: 'burgundy',
                    SILVER: 'hardware', DARK: 'engine', RADOME: 'gold', MISSILE_NOSE: 'missile'}


def crimson_uvs(obj, chart, project=None):
    data = obj.data
    # Keep the brushed and Stealth Gray coordinates in their existing slots.
    if not data.uv_layers:
        data.uv_layers.new(name='UVMap', do_init=False)
    if not data.uv_layers.get('StealthSurface'):
        data.uv_layers.new(name='StealthSurface', do_init=False)
    surface = data.uv_layers.new(name='CrimsonSurface', do_init=False)
    flat = crimson_atlas_uv(chart)
    for loop in data.loops:
        x, neg_z, y = data.vertices[loop.vertex_index].co
        surface.data[loop.index].uv = project(x, y, -neg_z) if project else flat
    return obj


def crimson_wing(obj, tailplane=False):
    chart, scale = ('tailplane', TAILPLANE_SCALE) if tailplane else ('wing', WING_SCALE)
    return crimson_uvs(obj, chart, lambda x, _, z: planar_uv(chart, abs(x), z, scale))


def crimson_fuselage(obj):
    return crimson_uvs(obj, 'fuselage', lambda _, y, z: planar_uv('fuselage', z, y, FUSELAGE_SCALE))


def loft(name, sections, mat, radial=32, square=.96, inward=False):
    """Cross-section loft: (Z, width, height, Y-center)."""
    vertices, faces = [], []
    for z, width, height, cy in sections:
        for j in range(radial):
            angle = math.tau * j / radial
            c, s = math.cos(angle), math.sin(angle)
            x = width * math.copysign(abs(c) ** square, c)
            y = cy + height * math.copysign(abs(s) ** square, s)
            vertices.append((x, y, z))
    for i in range(len(sections) - 1):
        for j in range(radial):
            a = i * radial + j
            b = i * radial + (j + 1) % radial
            c = (i + 1) * radial + j
            d = (i + 1) * radial + (j + 1) % radial
            face = (a, b, d, c)
            faces.append(tuple(reversed(face)) if inward else face)
    return mesh(name, vertices, faces, mat)


def beam(name, start, end, radius_start, radius_end, mat, sides=12):
    a, b = Vector(start), Vector(end)
    axis = (b - a).normalized()
    tangent = axis.cross(Vector((1, 0, 0)))
    if tangent.length < .01:
        tangent = axis.cross(Vector((0, 1, 0)))
    tangent.normalize()
    bitangent = axis.cross(tangent).normalized()
    vertices = []
    for center, radius in ((a, radius_start), (b, radius_end)):
        for j in range(sides):
            direction = tangent * math.cos(math.tau * j / sides) + bitangent * math.sin(math.tau * j / sides)
            vertices.append(tuple(center + radius * direction))
    faces = []
    for j in range(sides):
        n = (j + 1) % sides
        faces.append((j, n, sides + n, sides + j))
    faces.extend([tuple(reversed(range(sides))), tuple(range(sides, sides * 2))])
    return mesh(name, vertices, faces, mat)


def tube_polyline(name, points, radius, mat, sides=8):
    vertices, faces = [], []
    positions = [Vector(point) for point in points]
    for i, point in enumerate(positions):
        tangent = (positions[min(i + 1, len(positions) - 1)] -
                   positions[max(i - 1, 0)]).normalized()
        across = tangent.cross(Vector((0, 0, 1)))
        if across.length < .01:
            across = tangent.cross(Vector((1, 0, 0)))
        across.normalize()
        up = tangent.cross(across).normalized()
        for j in range(sides):
            v = point + radius * (across * math.cos(math.tau * j / sides) +
                                  up * math.sin(math.tau * j / sides))
            vertices.append(tuple(v))
    for i in range(len(positions) - 1):
        for j in range(sides):
            n = (j + 1) % sides
            a = i * sides + j
            faces.append((a, i * sides + n, (i + 1) * sides + n, a + sides))
    return mesh(name, vertices, faces, mat)


def ribbon(name, points, mat, smooth=False):
    # Points are already draped onto a target surface. Split into triangles so
    # the color remains crisp and never depends on alpha or texture filtering.
    faces = [tuple(range(len(points)))]
    return mesh(name, points, faces, mat, smooth)


def fin_plate(name, outline, half_thickness, mat):
    # A closed thin plate gives the missile fins a visible edge from any angle.
    points = [Vector(point) for point in outline]
    offset = Vector(half_thickness)
    if (points[1] - points[0]).cross(points[2] - points[0]).dot(offset) < 0:
        points.reverse()
    count = len(points)
    vertices = [tuple(point - offset) for point in points]
    vertices += [tuple(point + offset) for point in points]
    faces = [tuple(reversed(range(count))), tuple(range(count, 2 * count))]
    faces.extend((i, (i + 1) % count, (i + 1) % count + count, i + count)
                 for i in range(count))
    return mesh(name, vertices, faces, mat, False)


body_sections = [
    (-3.22, .31, .27, -.02), (-2.99, .36, .30, -.01),
    (-2.73, .41, .33, .006), (-2.44, .47, .37, .02),
    (-2.00, .54, .41, .03), (-1.52, .61, .43, .035),
    (-1.04, .67, .45, .03), (-.55, .73, .465, .015),
    (0, .78, .48, .015), (.63, .80, .47, .015),
    (1.25, .75, .445, .01), (1.91, .66, .41, .005),
    (2.55, .56, .38, -.008), (3.16, .49, .365, -.02),
    (3.64, .45, .36, -.02), (3.88, .42, .34, -.02),
]
crimson_fuselage(stealth_wrap(loft('Fuselage painted metal shell', body_sections, BASE, radial=48, square=.83),
                            'fuselage', body_sections[0][0], body_sections[-1][0], 48))
radome_sections = [
    (-5.02, .002, .002, -.123), (-4.88, .018, .014, -.114),
    (-4.71, .050, .042, -.105), (-4.49, .094, .08, -.093),
    (-4.20, .16, .136, -.075), (-3.90, .22, .196, -.053),
    (-3.55, .274, .241, -.031),
    body_sections[0],
]
crimson_uvs(venom_color(loft('Radome metallic tip', radome_sections[:2], DARK, radial=48, square=.83),
                       '84919d'), 'hardware')
venom_color(loft('Long charcoal radome', radome_sections[1:], RADOME, radial=48, square=.83), VENOM_VIOLET)


# Main wing stations specify an actual airfoil volume instead of a flat
# extruded triangle. The near-root leading-edge extension flows into the
# fuselage; spanwise curvature and taper continue into a thin clipped tip.
# The fighter's source silhouette is roughly one-and-a-half times as long as
# it is wide. Keep that proportion in the authored mesh, not in camera zoom.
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
profile = [0, .025, .085, .18, .32, .50, .68, .82, .92, .975, 1]


def station_at(x):
    for i in range(len(wing_stations) - 1):
        a, b = wing_stations[i:i + 2]
        if x <= b[0]:
            t = max(0, min(1, (x - a[0]) / (b[0] - a[0])))
            return tuple(a[j] + (b[j] - a[j]) * t for j in range(5))
    return wing_stations[-1]


def wing_top(station, fraction):
    x, lead, trail, cy, thickness = station
    camber = .016 * math.sin(math.pi * fraction)
    section = math.sin(math.pi * fraction) ** .72
    return x, cy + camber + thickness * section * .62, lead + (trail - lead) * fraction


def wing_underside_y(x, z):
    _, lead, trail, cy, thickness = station_at(abs(x))
    fraction = max(0, min(1, (z - lead) / (trail - lead)))
    section = math.sin(math.pi * fraction)
    return cy + .016 * section - thickness * section ** .72 * .38


def wing_surface(name, stations, side, mat, thickness_factor=1):
    vertices, faces = [], []
    perimeter = len(profile) * 2 - 2
    for x, lead, trail, cy, thickness in stations:
        for fraction in profile:
            px, py, pz = wing_top((x, lead, trail, cy, thickness * thickness_factor), fraction)
            vertices.append((side * px, py, pz))
        for fraction in reversed(profile[1:-1]):
            section = math.sin(math.pi * fraction) ** .72
            y = cy + .016 * math.sin(math.pi * fraction) - thickness * thickness_factor * section * .38
            vertices.append((side * x, y, lead + (trail - lead) * fraction))
    for i in range(len(stations) - 1):
        for j in range(perimeter):
            a = i * perimeter + j
            b = i * perimeter + (j + 1) % perimeter
            c = (i + 1) * perimeter + j
            d = (i + 1) * perimeter + (j + 1) % perimeter
            # The paint overlay uses these same upper-surface triangles.
            patch = ((a, b, d), (a, d, c)) if j < len(profile) - 1 else ((a, b, d, c),)
            faces.extend(face if side > 0 else face[::-1] for face in patch)
    root_cap = tuple(range(perimeter))
    tip_cap = tuple(range((len(stations) - 1) * perimeter, len(stations) * perimeter))
    faces.append(tuple(reversed(root_cap)) if side > 0 else root_cap)
    faces.append(tip_cap if side > 0 else tuple(reversed(tip_cap)))
    return crimson_wing(stealth_wing(mesh(name, vertices, faces, mat), perimeter), stations is tail_stations)


def signed_area(a, b, p):
    return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])


def clip_to_edge(polygon, a, b):
    clipped = []
    for index, end in enumerate(polygon):
        start = polygon[index - 1]
        ds, de = signed_area(a, b, start), signed_area(a, b, end)
        if (ds > 0) != (de > 0):
            t = ds / (ds - de)
            clipped.append(start.lerp(end, t))
        if de > 0:
            clipped.append(end)
    return clipped


def wing_paint_surfaces():
    for inner, outer in zip(wing_stations, wing_stations[1:]):
        for front, back in zip(profile, profile[1:]):
            a, b = wing_top(inner, front), wing_top(inner, back)
            c, d = wing_top(outer, front), wing_top(outer, back)
            for triangle in ((a, d, b), (a, c, d)):
                yield [(x, z) for x, _, z in triangle], [y for _, y, _ in triangle]


paint_surfaces = tuple(wing_paint_surfaces())


def upper_mark(name, side, coordinates, mat, lift=.004):
    # Trim each paint patch to the actual wing facets so a stripe cannot
    # disappear into the airfoil or float above it during rotation.
    outline = []
    for x, fraction in coordinates:
        x *= wing_span_factor
        _, lead, trail, _, _ = station_at(x)
        outline.append(Vector((x, lead + (trail - lead) * fraction)))
    vertices, faces = [], []
    for paint in tessellate_polygon([outline]):
        paint = [outline[index] if isinstance(index, int) else index for index in paint]
        for surface, heights in paint_surfaces:
            polygon = list(paint)
            for a, b in zip(surface, surface[1:] + surface[:1]):
                polygon = clip_to_edge(polygon, a, b)
            if len(polygon) < 3:
                continue
            winding = sum(signed_area(polygon[0], p, q) for p, q in zip(polygon[1:], polygon[2:]))
            if abs(winding) <= 1e-9:
                continue
            a, b, c = surface
            area = signed_area(a, b, c)
            start = len(vertices)
            for point in polygon:
                u = signed_area(c, a, point) / area
                v = signed_area(a, b, point) / area
                y = heights[0] * (1 - u - v) + heights[1] * u + heights[2] * v
                vertices.append((side * point.x, y + lift, point.y))
            face = tuple(range(start, len(vertices)))
            faces.append(face if winding * side < 0 else face[::-1])
    patch = mesh(name, vertices, faces, mat)
    return crimson_wing(stealth_wing(patch)) if mat in (RED, MARK) else patch


for side in (-1, 1):
    wing_surface('Shaped swept main wing', wing_stations, side, BASE)
    # This inset matches the hull on Inferno and becomes a broad gold wing
    # field on Midnight Black, below the existing raised feather markings.
    field_stations = [
        (1.38, .31, .51), (1.83, .23, .64), (2.57, .18, .69),
        (3.18, .19, .61), (3.24, .19, .25),
    ]
    venom_color(upper_mark('Firehawk wing color field', side, [(x, front) for x, front, _ in field_stations]
                           + [(x, rear) for x, _, rear in reversed(field_stations)], MARK, .002), VENOM_PURPLE)
    # Two tapered stripes follow the sweep and leave a clean metal break.
    upper_mark('Forward red wing stripe', side, [
        (.96, .26), (3.28, .13), (3.34, .20), (1.03, .43),
    ], RED)
    upper_mark('Aft red wing stripe', side, [
        (1.15, .55), (3.17, .43), (3.10, .49), (1.22, .69),
    ], RED)
    upper_mark('Aileron hinge', side, [
        (1.22, .83), (3.36, .83), (3.36, .845), (1.22, .845),
    ], PANEL, .0055)
    upper_mark('Leading edge panel break', side, [
        (.98, .13), (2.91, .12), (2.92, .127), (.98, .138),
    ], PANEL, .0055)
    upper_mark('Outer wing panel seam', side, [
        (3.19, .08), (3.20, .08), (3.20, .92), (3.19, .92),
    ], PANEL, .0055)
    upper_mark('Inner wing control seam', side, [
        (1.75, .78), (1.77, .78), (1.78, .94), (1.76, .94),
    ], PANEL, .0055)
    # Visual-only stores follow the wing on both sides.
    tip_x = side * 3.51 * wing_span_factor
    store_x = side * 2.26 * wing_span_factor
    store_y = -.38
    missile_x = tip_x - side * .08
    missile_y = -.19
    # Divide the existing taper at the two colored bands. The default red
    # material stays continuous across these sections on the older paints.
    missile_stations = (-.75, -.63, -.51, -.37, -.25, .76)
    for index, (front, rear) in enumerate(zip(missile_stations, missile_stations[1:])):
        sections = [(z, radius, radius, missile_y) for z in (front, rear)
                    for radius in (.068 - .005 * (z + .75) / 1.51,)]
        segment = loft('Wingtip missile sleeve', sections, RED, radial=16, square=1)
        segment.location.x = missile_x
        crimson_uvs(segment, 'gold' if index in (1, 3) else 'missile')
        if index not in (1, 3):
            venom_color(segment, VENOM_VIOLET)
    beam('Wingtip missile seeker', (missile_x, missile_y, -1.04),
         (missile_x, missile_y, -.75), .025, .068, MISSILE_NOSE, 16)
    crimson_uvs(venom_color(beam('Wingtip missile nose', (missile_x, missile_y, -1.13),
                                 (missile_x, missile_y, -1.04), .002, .025, BASE, 12), '84919d'), 'missile')
    crimson_uvs(venom_color(beam('Wingtip missile aft taper', (missile_x, missile_y, .76),
                                 (missile_x, missile_y, .87), .063, .025, RED, 12), VENOM_VIOLET), 'missile')
    for direction, fin_mat in ((1, RED), (-1, SILVER)):
        vertical_fin = fin_plate('Wingtip missile vertical fin', [
            (missile_x, missile_y + direction * .04, .43),
            (missile_x, missile_y + direction * .22, .64),
            (missile_x, missile_y + direction * .22, .82),
            (missile_x, missile_y + direction * .04, .77),
        ], (.012, 0, 0), fin_mat)
        horizontal_fin = fin_plate('Wingtip missile horizontal fin', [
            (missile_x + side * direction * .04, missile_y, .43),
            (missile_x + side * direction * .18, missile_y, .64),
            (missile_x + side * direction * .18, missile_y, .82),
            (missile_x + side * direction * .04, missile_y, .77),
        ], (0, .012, 0), fin_mat)
        venom_color(vertical_fin, VENOM_VIOLET)
        venom_color(horizontal_fin, VENOM_VIOLET)
        crimson_uvs(vertical_fin, 'missile')
        crimson_uvs(horizontal_fin, 'missile')
    # A launch rail overlaps both the wing airfoil and the missile body.
    rail_top = wing_underside_y(missile_x, .23) + .018
    rail_bottom = missile_y + .03
    fin_plate('Wingtip missile launch rail', [
        (missile_x, rail_top, .02),
        (missile_x, rail_top, .62),
        (missile_x, rail_bottom, .56),
        (missile_x, rail_bottom, .08),
    ], (.026, 0, 0), SILVER)
    # The inboard store is a larger drop-tank shape than the outer missile.
    # Keep its nose just ahead of the wing and its tapered rear below the wing.
    store_sections = [
        (-1.34, .005, .005, store_y), (-1.27, .055, .055, store_y),
        (-1.10, .115, .11, store_y), (-.85, .145, .135, store_y),
        (-.46, .155, .14, store_y), (.35, .155, .14, store_y),
        (.91, .14, .125, store_y), (1.17, .09, .085, store_y),
        (1.31, .005, .005, store_y),
    ]
    store = loft('Large underwing store', store_sections, SILVER, radial=20)
    stealth_wrap(store, 'tank', store_sections[0][0], store_sections[-1][0], 20)
    crimson_uvs(store, 'tank', lambda _, __, z: crimson_atlas_uv('tank', (z + 1.34) / 2.65))
    store.location.x = store_x
    venom_color(store, VENOM_PURPLE)
    # The pylon begins inside the airfoil and ends inside the store body, so
    # neither side can show a gap as the wing tapers across its span.
    pylon_profile = [
        (-.32, wing_underside_y(store_x, -.32) + .06),
        (.58, wing_underside_y(store_x, .58) + .06),
        (.43, store_y + .06), (-.16, store_y + .06),
    ]
    pylon_vertices = [(store_x + offset, y, z)
                      for offset in (-.045, .045)
                      for z, y in pylon_profile]
    pylon_faces = [(3, 2, 1, 0), (4, 5, 6, 7)]
    pylon_faces.extend((i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4)
                       for i in range(4))
    mesh('Store pylon', pylon_vertices, pylon_faces, SILVER, False)


def tail_wing(side):
    wing_surface('Swept horizontal stabilizer', tail_stations, side, BASE, .80)
    crimson_wing(stealth_wing(ribbon('Red tailplane sweep', [
        (side * .65, .255, 2.62), (side * 1.49, .275, 2.96),
        (side * 1.54, .275, 3.03), (side * .73, .255, 2.78),
    ], RED)), tailplane=True)
    crimson_uvs(beam('Red tailplane tip', (side * 1.69, .25, 2.88),
                     (side * 1.69, .25, 3.33), .038, .030, RED, 8), 'gold')


for side in (-1, 1):
    tail_wing(side)


def fin():
    def shell(name, outline, half_width):
        vertices = [(side * half_width(y), y, z)
                    for side in (-1, 1) for z, y in outline]
        count = len(outline)
        faces = [tuple(range(count - 1, -1, -1)),
                 tuple(range(count, count * 2))]
        for i in range(count):
            n = (i + 1) % count
            faces.append((i, n, count + n, count + i))
        mesh(name, vertices, faces, FIN, False)

    # The broad root fairing blends into the fuselage. The thinner swept fin
    # sits inside its top, leaving a real step rather than a painted divider.
    def fairing_width(y):
        return .13 - .055 * max(0, min(1, (y - .24) / .36))

    shell('Tapered lower fin fairing', [
        (1.43, .24), (3.59, .25), (3.48, .54),
        (3.42, .60), (1.93, .60),
    ], fairing_width)
    shell('Swept upper vertical stabilizer', [
        (1.86, .50), (3.48, .50), (3.38, .93),
        (3.18, 1.58), (3.1314, 1.75), (2.66, 1.75),
        (2.61, 1.65), (2.43, 1.27),
    ], lambda y: .06)
    # The three-panel tip belongs inside the original fin silhouette. Its
    # sides share the fin's thickness and its lower edge meets the red shell.
    cap_edges = ((2.66, 2.75), (2.8171, 2.86),
                 (2.9271, 2.937), (3.1314, 3.08))
    for index, cap_material in enumerate((DARK, MARK, DARK)):
        lower_front, upper_front = cap_edges[index]
        lower_rear, upper_rear = cap_edges[index + 1]
        crimson_uvs(fin_plate('Integrated stabilizer tip panel', [
            (0, 1.75, lower_front), (0, 1.75, lower_rear),
            (0, 1.93, upper_rear), (0, 1.93, upper_front),
        ], (.06, 0, 0), cap_material), 'gold')
    # A mirrored, original falcon-wing silhouette, deliberately without text.
    graphic = [
        [(1.98, .62), (2.41, .79), (2.76, 1.08), (3.06, 1.20),
         (2.82, 1.18), (2.57, 1.00), (2.26, .80)],
        [(2.36, .83), (2.69, 1.16), (2.90, 1.57), (2.79, 1.66),
         (2.58, 1.26)],
        [(2.60, 1.05), (2.90, 1.19), (3.19, 1.35),
         (2.98, 1.39), (2.73, 1.25)],
        [(2.26, .80), (2.57, .99), (2.91, 1.05),
         (2.70, 1.09), (2.38, .94)],
    ]
    for side in (-1, 1):
        for points in graphic:
            crimson_uvs(ribbon('Original white falcon fin mark',
                               [(side * .067, y + .03, z) for z, y in points], MARK), 'gold')
        ribbon('Fin rudder hinge', [
            (side * .067, .70, 3.40), (side * .067, 1.55, 3.19),
            (side * .067, 1.55, 3.204), (side * .067, .70, 3.414),
        ], PANEL)
        venom_color(ribbon('Lower fin aft registration band', [
            (side * (fairing_width(.42) + .007), .42, 3.36),
            (side * (fairing_width(.42) + .007), .42, 3.52),
            (side * (fairing_width(.54) + .007), .54, 3.48),
            (side * (fairing_width(.54) + .007), .54, 3.36),
        ], MARK), VENOM_PURPLE)
        # The aircraft designation is flat fin paint, like the reference tail
        # code. Separate, non-overlapping bars keep its two letters crisp.
        bars = (
            (.04, .13, 0, 1), (.13, .41, .84, 1), (.13, .36, .47, .63),
            (.56, .65, 0, 1), (.87, .96, 0, 1), (.65, .87, .47, .63),
        )
        letters, faces = [], []
        for left, right, bottom, top in bars:
            first = len(letters)
            for u, v in ((left, bottom), (right, bottom),
                         (right, top), (left, top)):
                # Slant the lettering slightly and mirror its reading order.
                along = u + .035 * v
                z = 2.70 + .42 * (along if side < 0 else 1 - along)
                y = .43 + .14 * v
                letters.append((side * (fairing_width(y) + .007), y, z))
            faces.append(tuple(range(first, first + 4)))
        venom_color(mesh('Painted FH fin code', letters, faces, MARK, False), VENOM_PURPLE)


fin_objects_before = set(bpy.data.objects)
fin()
# Keep the root footprint and sweep, raising the fin and its markings for
# a readable silhouette behind the canopy.
fin_root = Vector(game_to_blender((0, .24, 2.51)))
for obj in set(bpy.data.objects) - fin_objects_before:
    if obj.type == 'MESH':
        for vertex in obj.data.vertices:
            offset = vertex.co - fin_root
            vertex.co = fin_root + Vector((offset.x * .5, offset.y * .5, offset.z * .73))
        obj.data.update()


def body_section(z):
    for first, second in zip(body_sections, body_sections[1:]):
        if z <= second[0]:
            t = (z - first[0]) / (second[0] - first[0])
            return tuple(first[i] + t * (second[i] - first[i]) for i in (1, 2, 3))
    return body_sections[-1][1:]


def canopy_surface():
    # The windscreen begins on the foredeck and the rear glazing tapers
    # back into the same fuselage shell. Each rail follows that shell.
    sections = [
        (-3.12, .012, .270), (-2.92, .115, .343),
        (-2.70, .215, .444), (-2.45, .304, .549),
        (-2.18, .374, .629), (-1.90, .420, .678),
        (-1.59, .450, .701), (-1.27, .454, .700),
        (-.94, .427, .678), (-.61, .370, .626),
        (-.30, .275, .557), (-.06, .141, .507),
        (.11, .025, .489),
    ]
    frames = []
    for z, width, crown in sections:
        body_width, body_height, center_y = body_section(z)
        vertical = (1 - (width / body_width) ** (2 / .83)) ** (.83 / 2)
        rail_y = center_y + body_height * vertical
        frames.append((z, width, crown, rail_y))

    def canopy_point(frame, angle, offset=0):
        z, width, crown, rail_y = frame
        return width * math.cos(angle), rail_y + (crown - rail_y) * math.sin(angle) + offset, z

    steps = 32
    vertices = [canopy_point(frame, math.pi * j / steps, -.003)
                for frame in frames for j in range(steps + 1)]
    faces = []
    for i in range(len(frames) - 1):
        for j in range(steps):
            a = i * (steps + 1) + j
            c = a + steps + 1
            faces.append((a, a + 1, c + 1, c))
    mesh('Low integrated canopy and windshield', vertices, faces, GLASS)
    for angle in (0, math.pi):
        rail = [canopy_point(frame, angle, .005) for frame in frames]
        tube_polyline('Canopy lower rail', rail, .010, METAL, 8)
    arch = [canopy_point(frames[5], math.pi * j / steps, .005) for j in range(steps + 1)]
    tube_polyline('Canopy transverse frame', arch, .010, METAL, 8)


canopy_surface()


def body_surface_x(z, y):
    width, height, cy = body_section(z)
    vertical = min(1, abs((y - cy) / height)) ** (2 / .83)
    return width * max(0, 1 - vertical) ** (.83 / 2)


def body_band(name, z, start, end, width=.013):
    # Match the shell's radial samples, allowing these seams to sit flush
    # even across the shoulder of the fuselage.
    vertices = []
    for offset in (-width / 2, width / 2):
        radius_x, radius_y, cy = body_section(z + offset)
        for step in range(start, end + 1):
            angle = math.tau * step / 48
            c, s = math.cos(angle), math.sin(angle)
            vertices.append(((radius_x + .003) * math.copysign(abs(c) ** .83, c),
                             cy + (radius_y + .003) * math.copysign(abs(s) ** .83, s), z + offset))
    count = end - start + 1
    mesh(name, vertices, [(i, i + 1, count + i + 1, count + i) for i in range(count - 1)], PANEL, False)


for z in (-3.204, -2.66, -.36, 1.55, 2.76, 3.57):
    body_band('Fuselage skin joint', z, 0, 24)
    body_band('Fuselage lower skin joint', z, 24, 48)


def service_hatch(side, z, y, length, height):
    outline = [(-.5, -.25), (-.38, -.5), (.38, -.5), (.5, -.25),
               (.5, .25), (.38, .5), (-.38, .5), (-.5, .25)]
    vertices = []
    for inset in (1, .84):
        for u, v in outline:
            pz, py = z + u * length * inset, y + v * height * inset
            vertices.append((side * (body_surface_x(pz, py) + .004), py, pz))
    faces = [(i, (i + 1) % 8, 8 + (i + 1) % 8, 8 + i) for i in range(8)]
    mesh('Flush service panel outline', vertices, faces if side < 0 else [face[::-1] for face in faces], PANEL, False)


for side in (-1, 1):
    for z, y, length, height in ((-2.91, .085, .21, .11), (-2.42, -.035, .26, .13),
                                  (.82, .355, .37, .105), (2.24, .19, .28, .12)):
        service_hatch(side, z, y, length, height)
    path = [(-2.21, .245, .215), (-1.52, .325, .270),
            (-.72, .370, .315), (.32, .380, .325),
            (1.33, .340, .290), (2.15, .260, .220),
            (2.73, .150, .135)]
    vertices = []
    for z, upper, lower in path:
        for y in (upper, lower):
            x = side * (body_surface_x(z, y) + .012)
            vertices.append((x, y, z))
    faces = []
    for i in range(len(path) - 1):
        a = i * 2
        face = (a, a + 1, a + 3, a + 2)
        faces.append(face if side > 0 else tuple(reversed(face)))
    crimson_fuselage(mesh('Sweeping red fuselage ribbon', vertices, faces, RED))


def intake():
    # The real chin duct is flattened across its crown and belly, with cut
    # shoulders rather than a circular pipe. Carry that section aft into the
    # ventral fairing; its crown remains buried inside the fuselage.
    section_profile = [
        (1, .42), (.98, .68), (.88, .89), (.72, .98), (.51, 1),
        (-.51, 1), (-.72, .98), (-.88, .89), (-.98, .68), (-1, .42),
        (-1, -.40), (-.95, -.74), (-.78, -.94), (-.55, -1),
        (.55, -1), (.78, -.94), (.95, -.74), (1, -.40),
    ]

    def duct_ring(section):
        z, width, height, cy = section
        return [(width * x, cy + height * y, z) for x, y in section_profile]

    def duct_loft(name, sections, mat, inward=False):
        count = len(section_profile)
        vertices = [vertex for section in sections for vertex in duct_ring(section)]
        faces = []
        for i in range(len(sections) - 1):
            for j in range(count):
                a, b = i * count + j, i * count + (j + 1) % count
                c, d = a + count, b + count
                face = (a, b, d, c)
                faces.append(tuple(reversed(face)) if inward else face)
        return mesh(name, vertices, faces, mat)

    rings = [(-2.18, .43, .215, -.61), (-2.01, .46, .23, -.605),
             (-1.69, .48, .25, -.58), (-1.17, .50, .24, -.55),
             (-.48, .53, .20, -.505), (.25, .56, .17, -.465),
             (.89, .55, .14, -.42), (1.58, .47, .115, -.345),
             (2.27, .32, .09, -.31), (2.91, .20, .065, -.267),
             (3.43, .08, .041, -.245)]
    duct = duct_loft('Integrated shallow chin duct', rings, SILVER)
    stealth_wrap(duct, 'intake', rings[0][0], rings[-1][0], len(section_profile))
    crimson_uvs(duct, 'ivory')
    venom_color(duct, VENOM_PURPLE)
    lip_outer = rings[0]
    lip_inner = (-2.196, .378, .173, -.615)
    count = len(section_profile)
    vertices = duct_ring(lip_outer) + duct_ring(lip_inner)
    faces = []
    for j in range(count):
        n = (j + 1) % count
        faces.append((j, count + j, count + n, n))
    mesh('Thin metallic intake lip', vertices, faces, METAL)
    duct_back = (-1.79, .31, .13, -.61)
    duct_loft('Recessed single inlet throat',
              [lip_inner, (-2.02, .351, .154, -.615), duct_back],
              INLET, inward=True)
    mesh('Closed dark intake backing', duct_ring(duct_back),
         [tuple(reversed(range(count)))], INLET, False)


intake()


def centerline_tank():
    # One compact centerline store meets the duct along its upper surface.
    crimson_uvs(venom_color(loft('Contoured centerline store', [
        (-1.83, .014, .018, -.815), (-1.65, .09, .04, -.805),
        (-1.34, .14, .063, -.775), (-.85, .156, .076, -.745),
        (-.25, .152, .079, -.698), (.31, .125, .066, -.644),
        (.76, .071, .042, -.586), (1.02, .009, .01, -.534),
    ], SILVER, radial=24, square=.72), VENOM_PURPLE), 'burgundy')
    # Short swept strakes blend into the aft belly instead of hanging below
    # the underwing stores.
    plate_profile = [(-.37, 1.22), (-.32, 2.30),
                     (-.63, 2.19), (-.65, 1.64)]
    for side, name in ((-1, 'Left'), (1, 'Right')):
        venom_color(fin_plate(f'{name} red ventral plate', [
            (side * (.27 + .30 * (-.37 - y)), y, z)
            for y, z in plate_profile
        ], (.035, 0, 0), RED), VENOM_PURPLE)


centerline_tank()


def nozzle():
    loft('Single jet nozzle sleeve', [(3.73, .43, .38, -.02),
                                      (3.96, .42, .39, -.02),
                                      (4.17, .39, .37, -.02)], DARK, radial=32)
    loft('Deep dark engine interior', [(3.84, .32, .30, -.02),
                                       (4.15, .32, .30, -.02)], DARK, radial=32, inward=True)
    mesh('Engine tunnel depth',
         [(0, -.02, 3.84)] + [(math.cos(math.tau * j / 32) * .32,
                              -.02 + math.sin(math.tau * j / 32) * .30, 3.84) for j in range(32)],
         [(0, 1 + j, 1 + (j + 1) % 32) for j in range(32)], DARK, False)
    for j in range(16):
        a = math.tau * j / 16
        b = math.tau * (j + .82) / 16
        ribbon('Individual metallic nozzle petal', [
            (.433 * math.cos(a), -.02 + .385 * math.sin(a), 3.83),
            (.433 * math.cos(b), -.02 + .385 * math.sin(b), 3.83),
            (.397 * math.cos(b), -.02 + .377 * math.sin(b), 4.16),
            (.397 * math.cos(a), -.02 + .377 * math.sin(a), 4.16),
        ], METAL)
    vertices, faces = [], []
    for radius in (.39, .32):
        for j in range(32):
            a = math.tau * j / 32
            vertices.append((radius * math.cos(a), -.02 + radius * math.sin(a), 4.17))
    for j in range(32):
        n = (j + 1) % 32
        faces.append((j, n, 32 + n, 32 + j))
    mesh('Concentric nozzle exit ring', vertices, faces, METAL)
    for j in range(16):
        angle = math.tau * j / 16
        ribbon('Recessed turbine vane', [
            (radius * math.cos(angle + sweep), -.02 + radius * math.sin(angle + sweep), z)
            for radius, sweep, z in ((.10, .23, 3.90), (.265, .01, 3.87),
                                     (.265, .10, 3.87), (.10, .39, 3.90))
        ], METAL)
    beam('Recessed turbine hub', (0, -.02, 3.88), (0, -.02, 3.99), .11, .073, DARK, 16)


nozzle()


def wheel(name, x, y, z, radius, width):
    # Rounded tire cross-section wrapped about its horizontal axle.
    profiles = [(-width / 2, radius * .78), (-width * .35, radius),
                (width * .35, radius), (width / 2, radius * .78)]
    vertices, faces = [], []
    radial = 16
    for dx, ring_radius in profiles:
        for j in range(radial):
            angle = math.tau * j / radial
            vertices.append((x + dx, y + ring_radius * math.cos(angle),
                             z + ring_radius * math.sin(angle)))
    for i in range(len(profiles) - 1):
        for j in range(radial):
            n = (j + 1) % radial
            a = i * radial + j
            faces.append((a, i * radial + n, (i + 1) * radial + n, a + radial))
    for end, ring in ((-1, 0), (1, (len(profiles) - 1) * radial)):
        center_index = len(vertices)
        vertices.append((x + end * width / 2, y, z))
        for j in range(radial):
            n = (j + 1) % radial
            face = (center_index, ring + j, ring + n)
            faces.append(face if end > 0 else tuple(reversed(face)))
    mesh(name + ' rubber tire', vertices, faces, TIRE)
    for side in (-1, 1):
        hub_x = x + side * width / 2
        rim_profile = ((.004, .67), (.016, .58), (.006, .51), (.007, .25), (.024, .20))
        hub = [(hub_x + side * offset, y + radius * ratio * math.cos(math.tau * j / radial),
                z + radius * ratio * math.sin(math.tau * j / radial))
               for offset, ratio in rim_profile for j in range(radial)]
        hub_faces = []
        for i in range(len(rim_profile) - 1):
            for j in range(radial):
                n = (j + 1) % radial
                face = (i * radial + j, i * radial + n,
                        (i + 1) * radial + n, (i + 1) * radial + j)
                hub_faces.append(face if side > 0 else face[::-1])
        cap = tuple(range((len(rim_profile) - 1) * radial, len(rim_profile) * radial))
        hub_faces.append(cap if side > 0 else cap[::-1])
        mesh(name + ' stepped metallic wheel rim', hub, hub_faces, METAL)


for side in (-1, 1):
    x, z = side * .86, .81
    wheel('Main landing gear', x, -1.02, z, .23, .18)
    beam('Main upper strut sleeve', (side * .60, -.19, z - .12), (side * .74, -.57, z - .057), .066, .057, METAL)
    beam('Main exposed oleo piston', (side * .74, -.57, z - .057), (x, -.91, z), .039, .036, METAL)
    beam('Main axle link', (x, -.90, z), (x, -1.02, z), .043, .052, METAL, 8)
    beam('Main gear diagonal brace', (side * .48, -.36, z + .28), (x, -.80, z), .033, .026, METAL, 8)
wheel('Nose landing gear', 0, -1.08, -2.68, .17, .15)
beam('Nose upper strut sleeve', (0, -.28, -2.59), (0, -.65, -2.633), .054, .049, METAL)
beam('Nose exposed oleo piston', (0, -.655, -2.636), (0, -.91, -2.667), .030, .031, METAL)
beam('Nose strut gland', (0, -.61, -2.628), (0, -.665, -2.637), .061, .053, METAL, 12)
beam('Nose fork crown', (-.093, -.913, -2.668), (.093, -.913, -2.668), .033, .033, METAL, 8)
for side in (-1, 1):
    beam('Nose fork leg', (side * .089, -.91, -2.668),
         (side * .096, -1.08, -2.68), .029, .026, METAL, 8)
beam('Nose upper torque link', (0, -.55, -2.625), (0, -.72, -2.53), .023, .020, METAL, 8)
beam('Nose lower torque link', (0, -.72, -2.53), (0, -.85, -2.657), .021, .019, METAL, 8)


# Keep the visual landing gear separate so flight can stow it without touching
# wheel contacts, collisions, or the ground/airborne state machine.
for obj in bpy.data.objects:
    if obj.type == 'MESH':
        swatch = crimson_defaults.get(obj.data.materials[0])
        if swatch and not obj.data.uv_layers.get('CrimsonSurface'):
            crimson_uvs(obj, swatch)

# Carry the source surface identities through material batching.
surface_roles = (('Shaped swept main wing', 'Firehawk wing color field', 'Forward red wing stripe', 'Aft red wing stripe', 'Aileron hinge', 'Outer wing panel seam', 'Inner wing control seam'), ('Swept horizontal stabilizer', 'Red tailplane sweep'), ('Swept upper vertical stabilizer', 'Original white falcon fin mark', 'Fin rudder hinge', 'Lower fin aft registration band', 'Painted FH fin code', 'Integrated stabilizer tip panel'))
for obj in bpy.data.objects:
    if obj.type != 'MESH':
        continue
    for role, prefixes in enumerate(surface_roles, 1):
        if obj.name.startswith(prefixes):
            tag = obj.data.attributes.new('_FLIGHT_SURFACE', 'FLOAT', 'POINT')
            tag.data.foreach_set('value', [float(role)] * len(tag.data))
            break

root = bpy.data.objects.new('Redspear_Fighter', None)
bpy.context.collection.objects.link(root)
gear_root = bpy.data.objects.new('FighterLandingGear', None)
bpy.context.collection.objects.link(gear_root)
gear_root.parent = root
for mat in (BASE, RED, FIN, MARK, MISSILE_NOSE, SILVER, PANEL, GLASS, DARK, RADOME, METAL, TIRE, INLET):
    for gear in (False, True):
        objects = [obj for obj in bpy.data.objects if obj.type == 'MESH' and
                   obj.data.materials[0] == mat and
                   obj.name.startswith(('Main ', 'Nose ')) == gear]
        if not objects:
            continue
        bpy.ops.object.select_all(action='DESELECT')
        for obj in objects:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = objects[0]
        if len(objects) > 1:
            bpy.ops.object.join()
        joined = bpy.context.view_layer.objects.active
        joined.name = ('Gear_' if gear else '') + mat.name
        joined.parent = gear_root if gear else root

socket = bpy.data.objects.new('ExhaustSocket_Main', None)
bpy.context.collection.objects.link(socket)
socket.location = game_to_blender((0, -.02, 4.18))
socket.parent = root

output = Path(__file__).resolve().parents[1] / 'public/assets/models/aircraft/fighter.glb'
output.parent.mkdir(parents=True, exist_ok=True)
# Retain the original airframe origin when the smaller fin changes its bounds.
# Wheel contacts, muzzle and exhaust anchors use this authored reference.
bpy.context.scene['aircraftNormalizationCenter'] = [0, .34, -.425]
bpy.ops.export_scene.gltf(filepath=str(output), export_format='GLB',
                          export_cameras=False, export_lights=False,
                          export_extras=True, export_attributes=True)
write_stealth_surface(output.with_name('firehawk-stealth-surface.png'))
write_crimson_maps(output.with_name('firehawk-crimson-royale.png'),
                   output.with_name('firehawk-crimson-royale-finish.png'), wing_stations, tail_stations)
run_path(str(Path(__file__).with_name("rig-aircraft.py")))["rig_aircraft"](output)
print(f'Firehawk exported to {output}')
