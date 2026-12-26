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
from firehawk_stealth_surface import atlas_uv, wing_uv, write_stealth_surface
from firehawk_sky_duel_paints import (
    FUSELAGE_SCALE, TAILPLANE_SCALE, WING_SCALE, planar_uv, uv as duel_atlas_uv, write_sky_duel_maps,
    interpolate_edges, wing_span_factor, wing_stations as paint_wing, tail_stations as paint_tail,
)

rig = run_path(str(Path(__file__).with_name("rig-aircraft.py")))
wing_hinge, tail_hinge, fin_hinge = rig['DESIGNS']['fighter']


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
        average = rng.uniform(.89, .92)
        for _ in range(size):
            roughness = average + rng.uniform(-.009, .009)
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


def wing_atlas_point(x, z, tailplane):
    # Parameterize the existing artwork by distance from the leading edge.
    # All paints (including cut control surfaces) then share one UV layout.
    stations, atlas = (tail_stations, paint_tail) if tailplane else (wing_stations, paint_wing)
    x = abs(x)
    front, rear = interpolate_edges(x, stations)
    u = x * atlas[-1][0] / stations[-1][0]
    start, end = interpolate_edges(u, atlas)
    return u, start + (z - front) / (rear - front) * (end - start)


def stealth_wing(obj, perimeter, tailplane):
    def project(polygon, vertex_index, x, y, z):
        underside = any(index % perimeter >= len(profile) for index in polygon.vertices)
        chart = 'tail' if tailplane else 'wing_bottom' if underside else 'wing_top'
        return atlas_uv(chart, *wing_uv(x, z, tailplane))
    return stealth_uvs(obj, project)


duel_defaults = {BASE: 'body', RED: 'body', FIN: 'body', MARK: 'body',
                 SILVER: 'hardware', DARK: 'engine', RADOME: 'gold', MISSILE_NOSE: 'missile'}


def duel_uvs(obj, chart, project=None):
    data = obj.data
    # Keep the brushed and Stealth Gray coordinates in their existing slots.
    if not data.uv_layers:
        data.uv_layers.new(name='UVMap', do_init=False)
    if not data.uv_layers.get('StealthSurface'):
        data.uv_layers.new(name='StealthSurface', do_init=False)
    surface = data.uv_layers.new(name='SkyDuelSurface', do_init=False)
    flat = duel_atlas_uv(chart)
    for loop in data.loops:
        x, neg_z, y = data.vertices[loop.vertex_index].co
        surface.data[loop.index].uv = project(x, y, -neg_z) if project else flat
    return obj


def duel_wing(obj, tailplane=False):
    chart, scale = ('tailplane', TAILPLANE_SCALE) if tailplane else ('wing', WING_SCALE)
    return duel_uvs(obj, chart, lambda x, _, z: planar_uv(chart, *wing_atlas_point(x, z, tailplane), scale))


def duel_fuselage(obj):
    return duel_uvs(obj, 'fuselage', lambda _, y, z: planar_uv('fuselage', z, y, FUSELAGE_SCALE))


def section_ring(section, radial, square=1):
    z, width, height, cy = section
    for j in range(radial):
        angle = math.tau * j / radial
        c, s = math.cos(angle), math.sin(angle)
        x = width * math.copysign(abs(c) ** square, c)
        y = cy + height * math.copysign(abs(s) ** square, s)
        yield x, y, z


def loft(name, sections, mat, radial=32, square=.96, inward=False):
    """Cross-section loft: (Z, width, height, Y-center)."""
    vertices = [point for section in sections for point in section_ring(section, radial, square)]
    faces = []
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
    (-3.22, .352, .290, .016), (-2.99, .371, .315, .026),
    (-2.73, .395, .345, .035), (-2.44, .420, .380, .044),
    (-2.00, .455, .423, .057), (-1.52, .495, .454, .060),
    (-1.04, .540, .477, .052), (-.55, .605, .482, .031),
    (0, .660, .488, .014), (.63, .700, .482, .004),
    (1.25, .685, .470, 0), (1.91, .620, .440, -.006),
    (2.55, .550, .412, -.012), (3.16, .490, .390, -.018),
    (3.64, .455, .375, -.020), (3.74, .444, .377, -.020),
]
body_radial = 40
duel_fuselage(stealth_wrap(loft('Fuselage painted metal shell', body_sections, BASE, radial=body_radial, square=.83),
                              'fuselage', body_sections[0][0], body_sections[-1][0], body_radial))
radome_sections = [
    (-5.02, .002, .002, -.123), (-4.78, .014, .014, -.107),
    (-4.72, .056, .048, -.097), (-4.50, .141, .122, -.072),
    (-4.15, .235, .198, -.039), (-3.77, .296, .253, -.012),
    (-3.50, .328, .276, .004), body_sections[0],
]
duel_uvs(loft('Radome metallic tip', radome_sections[:2], DARK, radial=body_radial, square=.83), 'hardware')
loft('Curved charcoal radome', radome_sections[1:], RADOME, radial=body_radial, square=.83)


def shoulder(side):
    # The narrow forebody strake flares out under the wing root, then tapers
    # into the shelf above the stabilizer. Both ends close inside the shell.
    # Z, outer X, edge height, top and bottom at the fuselage.
    stations = [
        (-3.05, .325, .040, .102, -.016), (-2.50, .449, .059, .155, -.031),
        (-1.84, .570, .085, .225, -.059), (-1.24, .735, .099, .266, -.077),
        (-.84, .838, .091, .291, -.096), (-.54, .883, .078, .303, -.112),
        (0, .862, .063, .319, -.143), (.92, .810, .046, .306, -.151),
        (1.86, .752, .025, .264, -.157), (2.65, .710, .010, .193, -.136),
        (3.42, .552, -.034, .115, -.101), (3.66, .450, -.051, .068, -.088),
        (3.72, .381, -.018, .052, -.077),
    ]
    vertices, faces = [], []
    for z, width, edge, top, bottom in stations:
        section = ((.48, top), (.70, edge + .55 * (top - edge)),
                   (.92, edge + .15 * (top - edge)), (1, edge),
                   (.96, edge + .18 * (bottom - edge)), (.72, edge + .8 * (bottom - edge)),
                   (.48, bottom))
        vertices.extend((side * x * width, y, z) for x, y in section)
    stride = len(section)
    for i in range(len(stations) - 1):
        for j in range(stride):
            a, b = i * stride + j, i * stride + (j + 1) % stride
            face = (a, a + stride, b + stride, b)
            faces.append(face if side > 0 else face[::-1])
    obj = mesh('Blended wing root shoulder', vertices, faces, BASE)
    # Keep the side stripe below the shoulder instead of projecting a
    # second copy across the top of the shelf.
    # Sample clean wing-root paint, without repeating the cabin hatches.
    stealth_uvs(obj, lambda _face, _index, x, y, z: atlas_uv('wing_top', .04, .5))
    duel_uvs(obj, 'body')


# Z of each leading and trailing edge at a given half-span, centre height
# and thickness. The flared root meets the shoulder behind the cockpit.
wing_stations = [
    (.44, -1.32, 1.84, .110, .265), (.65, -.86, 1.86, .092, .219),
    (.86, -.54, 1.86, .078, .184), (1.07, -.38, 1.86, .070, .162),
    (1.42 * wing_span_factor, -.254, 1.86, .064, .14),
    (1.88 * wing_span_factor, .052, 1.86, .055, .12),
    (2.35 * wing_span_factor, .365, 1.86, .049, .09),
    (2.83 * wing_span_factor, .685, 1.86, .043, .071),
    (3.25 * wing_span_factor, .965, 1.85, .040, .056),
    (3.51 * wing_span_factor, 1.138, 1.84, .040, .04),
]
tail_stations = [
    (.38, 2.26, 3.98, -.040, .129), (.74, 2.61, 4.025, -.066, .104),
    (1.12, 3.02, 4.00, -.120, .074), (1.38, 3.30, 3.97, -.158, .045),
    (1.51, 3.44, 3.82, -.177, .029),
]
profile = [0, .025, .085, .18, .32, .50, .68, .78, .92, .975, 1]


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
    tailplane = stations is tail_stations
    wing = mesh(name, vertices, faces, mat)
    # Keep the end caps from bending the highlights across the outer panels.
    for cap in wing.data.polygons[-2:]:
        cap.use_smooth = False
    return duel_wing(stealth_wing(wing, perimeter, tailplane), tailplane)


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
    # Panel lines use the rig's X/Z coordinates. Legacy stripes use fractions
    # of the original paint layout.
    if mat == PANEL:
        outline = [Vector(point) for point in coordinates]
    else:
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
    return duel_wing(patch) if mat in (RED, MARK) else patch


def hinge_point(x, offset=0):
    start, end = wing_hinge[1]
    t = (x - start[0]) / (end[0] - start[0])
    return x, start[2] + t * (end[2] - start[2]) + offset


for side in (-1, 1):
    shoulder(side)
    wing_surface('Shaped swept main wing', wing_stations, side, BASE)
    # This inset matches the hull on Inferno and becomes a broad gold wing
    # field on Midnight Black, below the existing raised feather markings.
    field_stations = [
        (1.38, .31, .51), (1.83, .23, .64), (2.57, .18, .69),
        (3.18, .19, .61), (3.24, .19, .25),
    ]
    upper_mark('Firehawk wing color field', side, [(x, front) for x, front, _ in field_stations]
               + [(x, rear) for x, _, rear in reversed(field_stations)], MARK, .002)
    # Two tapered stripes follow the sweep and leave a clean metal break.
    upper_mark('Forward red wing stripe', side, [
        (.96, .26), (3.28, .13), (3.34, .20), (1.03, .43),
    ], RED)
    upper_mark('Aft red wing stripe', side, [
        (1.15, .55), (3.17, .43), (3.10, .49), (1.22, .69),
    ], RED)
    # Draw one continuous hinge and end the dividers at the actual trailing
    # edge. Use the same stations as the rig, including the flap/aileron split.
    bounds = wing_hinge[0]
    upper_mark('Aileron hinge', side, [
        hinge_point(bounds[0], -.012), hinge_point(bounds[-1], -.012),
        hinge_point(bounds[-1]), hinge_point(bounds[0]),
    ], PANEL, .0055)
    for x in bounds:
        left, right = x - .006, x + .006
        upper_mark('Wing control seam', side, [
            hinge_point(left), hinge_point(right), (right, station_at(right)[2]), (left, station_at(left)[2]),
        ], PANEL, .0055)
    # Visual-only stores follow the wing on both sides.
    tip_shift = wing_stations[-1][1] - .02
    tip_before = set(bpy.data.objects)
    tip_x = side * wing_stations[-1][0]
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
        duel_uvs(segment, 'gold' if index in (1, 3) else 'missile')
    beam('Wingtip missile seeker', (missile_x, missile_y, -1.04),
         (missile_x, missile_y, -.75), .025, .068, MISSILE_NOSE, 16)
    duel_uvs(beam('Wingtip missile nose', (missile_x, missile_y, -1.13),
                   (missile_x, missile_y, -1.04), .002, .025, BASE, 12), 'missile')
    duel_uvs(beam('Wingtip missile aft taper', (missile_x, missile_y, .76),
                   (missile_x, missile_y, .87), .063, .025, RED, 12), 'missile')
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
        duel_uvs(vertical_fin, 'missile')
        duel_uvs(horizontal_fin, 'missile')
    # A launch rail overlaps both the wing airfoil and the missile body.
    # Keep the top of the decorative mesh inside the thin wingtip skin.
    rail_top = wing_stations[-1][3]
    rail_bottom = missile_y + .03
    fin_plate('Wingtip missile launch rail', [
        (missile_x, rail_top, .02),
        (missile_x, rail_top, .62),
        (missile_x, rail_bottom, .56),
        (missile_x, rail_bottom, .08),
    ], (.026, 0, 0), SILVER)
    for detail in set(bpy.data.objects) - tip_before:
        detail.location.y -= tip_shift  # Blender -Y is the model's aft direction.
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
    duel_uvs(store, 'tank', lambda _, __, z: duel_atlas_uv('tank', (z + 1.34) / 2.65))
    store_shift = .96
    store.location = (store_x, -store_shift, 0)
    # The pylon begins inside the airfoil and ends inside the store body, so
    # neither side can show a gap as the wing tapers across its span.
    pylon_profile = [
        (-.32, wing_underside_y(store_x, -.32 + store_shift) + .04),
        (.48, wing_underside_y(store_x, .48 + store_shift) + .04),
        (.43, store_y + .06), (-.16, store_y + .06),
    ]
    pylon_vertices = [(store_x + offset, y, z + store_shift)
                      for offset in (-.045, .045)
                      for z, y in pylon_profile]
    pylon_faces = [(3, 2, 1, 0), (4, 5, 6, 7)]
    pylon_faces.extend((i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4)
                       for i in range(4))
    mesh('Store pylon', pylon_vertices, pylon_faces, SILVER, False)


def tail_wing(side):
    wing_surface('Swept horizontal stabilizer', tail_stations, side, BASE, .80)
    vertices, faces = [], []
    for x, lead, trail, cy, thickness in tail_stations:
        for fraction in (.18, .32):
            _, y, z = wing_top((x, lead, trail, cy, thickness * .80), fraction)
            vertices.append((side * x, y + .003, z))
    for a in range(0, len(vertices) - 2, 2):
        for face in ((a, a + 1, a + 3), (a, a + 3, a + 2)):
            faces.append(face if side > 0 else face[::-1])
    stripe = mesh('Red tailplane sweep', vertices, faces, RED)
    duel_wing(stripe, tailplane=True)
    x, lead, trail, cy, _ = tail_stations[-1]
    duel_uvs(beam('Red tailplane tip', (side * x, cy, lead),
                     (side * x, cy, trail), .017, .014, RED, 8), 'gold')


for side in (-1, 1):
    tail_wing(side)


def fin():
    # Keep the artwork in its original coordinates and taper every layer
    # together, from the fixed shoulder to the tip of the moving rudder.
    def height(y):
        return .62 + (y - .62) * .875

    def fin_width(y):
        return .054 - .030 * (y - .62)

    def shell(name, outline, half_width, bevel, mat=FIN):
        # The two aft corners get matching chamfers to catch the rim light.
        vertices = [(side * half_width(y), y, z - (bevel if i in (1, 2) else 0))
                    for side in (-1, 1) for i, (z, y) in enumerate(outline)]
        count = len(outline)
        faces = [tuple(range(count)), tuple(reversed(range(count, count * 2)))]
        for i in range(count):
            n = (i + 1) % count
            if i != 1 or not bevel:
                faces.append((i, count + i, count + n, n))
                continue
            low, high = outline[1:3]
            a = len(vertices)
            vertices.extend((side * (half_width(y) - bevel), y, z)
                            for z, y in (low, high) for side in (-1, 1))
            faces.extend([(i, a, a + 2, n), (a, a + 1, a + 3, a + 2),
                          (a + 1, count + i, count + n, a + 3),
                          (i, count + i, a + 1, a), (n, a + 2, a + 3, count + n)])
        return mesh(name, vertices, faces, mat, False)

    # The broad root fairing blends into the fuselage. The thinner swept fin
    # sits inside its top, leaving a real step rather than a painted divider.
    def fairing_width(y):
        return .115 - .055 * (y - .24) / .38

    shell('Tapered lower fin fairing', [
        (1.03, .24), (3.73, .24), (3.67, .62),
        (2.045, .62), (1.53, .509), (1.03, .439),
    ], fairing_width, .035)
    shell('Swept upper vertical stabilizer', [
        (1.96, height(.54)), (3.63, height(.54)), (4.07, height(1.77)), (3.34, height(1.77)),
    ], fin_width, .015)
    # One slim stripe follows the fin rake, sharing its full upper edge.
    duel_uvs(shell('Integrated stabilizer tip panel', [
        (3.34, height(1.77)), (4.07, height(1.77)),
        (4.086, 1.665), (3.391, 1.665),
    ], fin_width, .015, DARK), 'gold')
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
        def surface_point(y, z):
            return (side * (fin_width(height(y)) + .004), height(y), z)

        for points in graphic:
            # Shear the falcon mark along the rake of the fin.
            mark = [surface_point(y + .03, 2.09 + .74 * (z - 1.86) + .52 * (y - .50))
                    for z, y in points]
            duel_uvs(ribbon('Original white falcon fin mark', mark, MARK), 'gold')
        def hinge_edge(y, offset):
            start, end, _ = fin_hinge
            t = (height(y) - start[1]) / (end[1] - start[1])
            return surface_point(y, start[2] + t * (end[2] - start[2]) + offset)
        ribbon('Fin rudder hinge', [
            hinge_edge(.62, -.012), hinge_edge(1.77, -.012),
            hinge_edge(1.77, 0), hinge_edge(.62, 0),
        ], PANEL)
        ribbon('Lower fin aft registration band', [
            (side * (fairing_width(.42) + .007), .42, 3.36),
            (side * (fairing_width(.42) + .007), .42, 3.52),
            (side * (fairing_width(.54) + .007), .54, 3.48),
            (side * (fairing_width(.54) + .007), .54, 3.36),
        ], MARK)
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
        mesh('Painted FH fin code', letters, faces, MARK, False)


fin()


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
        (-3.20, .032, .304), (-3.14, .115, .405),
        (-2.99, .194, .560), (-2.80, .226, .690),
        (-2.55, .250, .775), (-2.30, .256, .810),
        (-2.08, .257, .808), (-1.86, .254, .786),
        (-1.67, .235, .730), (-1.50, .201, .660),
        (-1.32, .139, .590), (-1.17, .077, .550),
        (-1.09, .016, .529),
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

    steps = 24
    vertices = [canopy_point(frame, math.pi * j / steps, -.003)
                for frame in frames for j in range(steps + 1)]
    faces = []
    for i in range(len(frames) - 1):
        for j in range(steps):
            a = i * (steps + 1) + j
            c = a + steps + 1
            faces.append((a, a + 1, c + 1, c))
    mesh('Rounded bubble canopy and windshield', vertices, faces, GLASS)
    for angle in (0, math.pi):
        rail = [canopy_point(frame, angle, .005) for frame in frames]
        tube_polyline('Canopy lower rail', rail, .010, METAL, 6)
    arch = [canopy_point(frames[8], math.pi * j / steps, .005) for j in range(steps + 1)]
    tube_polyline('Canopy transverse frame', arch, .014, METAL, 6)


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
            angle = math.tau * step / body_radial
            c, s = math.cos(angle), math.sin(angle)
            vertices.append(((radius_x + .003) * math.copysign(abs(c) ** .83, c),
                             cy + (radius_y + .003) * math.copysign(abs(s) ** .83, s), z + offset))
    count = end - start + 1
    mesh(name, vertices, [(i, i + 1, count + i + 1, count + i) for i in range(count - 1)], PANEL, False)


for z in (-3.204, -2.66, -.36, 1.55, 2.76, 3.57):
    body_band('Fuselage skin joint', z, 0, body_radial // 2)
    body_band('Fuselage lower skin joint', z, body_radial // 2, body_radial)


def service_hatch(side, z, y, length, height):
    outline = [(-.5, -.25), (-.38, -.5), (.38, -.5), (.5, -.25),
               (.5, .25), (.38, .5), (-.38, .5), (-.5, .25)]
    vertices = []
    for inset in (0, .012):
        for u, v in outline:
            pz, py = z + u * (length - 2 * inset), y + v * (height - 2 * inset)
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
    duel_fuselage(mesh('Sweeping red fuselage ribbon', vertices, faces, RED))


def intake():
    # Tuck the shoulders into the fuselage and taper the sides towards the
    # lower lip. The mouth sweeps aft from the crown to the belly.
    section_profile = [
        (1, .50), (.985, .74), (.93, .91), (.82, .985), (.56, 1),
        (-.56, 1), (-.82, .985), (-.93, .91), (-.985, .74), (-1, .50),
        (-.92, -.36), (-.85, -.71), (-.72, -.93), (-.51, -1),
        (.51, -1), (.72, -.93), (.85, -.71), (.92, -.36),
    ]

    def duct_ring(section):
        z, width, crown, belly, sweep = section
        return [(width * x, crown + (belly - crown) * (1 - y) / 2, z + sweep * (1 - y) / 2)
                for x, y in section_profile]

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

    rings = [(-1.76, .321, -.320, -.610, .120), (-1.59, .340, -.298, -.624, .080),
             (-1.27, .363, -.270, -.639, .030), (-.94, .390, -.238, -.640, 0),
             (-.48, .421, -.220, -.621, 0), (.25, .441, -.195, -.570, 0),
             (.89, .417, -.185, -.503, 0), (1.46, .350, -.177, -.420, 0),
             (1.80, .230, -.175, -.365, 0)]
    duct = duct_loft('Integrated shallow chin duct', rings, SILVER)
    stealth_wrap(duct, 'intake', rings[0][0], rings[-1][0], len(section_profile))
    duel_uvs(duct, 'intake')
    lip_outer = rings[0]
    # Recess the inner rim just behind the same sloping face at both edges.
    lip_inner = (-1.715, .286, -.411, -.579, .070)
    count = len(section_profile)
    vertices = duct_ring(lip_outer) + duct_ring(lip_inner)
    faces = []
    for j in range(count):
        n = (j + 1) % count
        faces.append((j, count + j, count + n, n))
    mesh('Thin metallic intake lip', vertices, faces, METAL)
    duct_back = (-1.22, .225, -.436, -.550, 0)
    duct_loft('Recessed single inlet throat',
              [lip_inner, (-1.54, .267, -.421, -.570, .060), duct_back],
              INLET, inward=True)
    mesh('Closed dark intake backing', duct_ring(duct_back),
         [tuple(reversed(range(count)))], INLET, False)


intake()


def centerline_tank():
    # One compact centerline store meets the duct along its upper surface.
    duel_uvs(loft('Contoured centerline store', [
        (-1.41, .014, .018, -.606), (-1.29, .075, .034, -.612),
        (-1.06, .115, .050, -.607), (-.73, .135, .064, -.587),
        (-.22, .140, .068, -.552), (.31, .122, .058, -.524),
        (.70, .075, .031, -.493), (1.02, .009, .010, -.458),
    ], SILVER, radial=16, square=.72), 'body')
    # Short swept strakes blend into the aft belly instead of hanging below
    # the underwing stores.
    plate_profile = [(-.31, 1.34), (-.25, 2.67),
                     (-.65, 2.88), (-.76, 1.84)]
    for side, name in ((-1, 'Left'), (1, 'Right')):
        fin_plate(f'{name} red ventral plate', [
            (side * (.30 + .38 * (-.31 - y)), y, z)
            for y, z in plate_profile
        ], (.019, 0, 0), RED)


centerline_tank()


def nozzle():
    # Match the fuselage seam exactly. The collar, stepped lip and recessed
    # liner reuse the existing two metal batches, including on parked models.
    count = body_radial
    shoulder = list(section_ring(body_sections[-1], count, .83))

    def ring(z, width, height):
        return list(section_ring((z, width, height, -.02), count))

    collar = ring(3.84, .441, .400)
    band = ring(3.90, .426, .396)
    outer = ring(4.145, .372, .360)
    lip = ring(4.17, .354, .343)
    inner = ring(4.17, .322, .311)
    throat = ring(4.13, .302, .292)
    liner = ring(3.99, .278, .269)
    recess = ring(3.96, .252, .244)
    back = ring(3.79, .211, .204)
    strip = [(j, (j + 1) % count, count + (j + 1) % count, count + j) for j in range(count)]
    mesh('Jet shroud band', shoulder + collar, strip, DARK)
    mesh('Shroud collar bevel', collar + band, strip, METAL)
    mesh('Outer lip bevel', outer + lip, strip, METAL)
    mesh('Concentric nozzle exit ring', lip + inner, strip, DARK)
    mesh('Inner lip bevel', inner + throat, strip, METAL)
    mesh('Recessed liner', throat + liner, strip, DARK)
    mesh('Inner sleeve bevel', liner + recess, strip, METAL)
    mesh('Recessed tunnel', recess + back, strip, DARK)
    mesh('Engine tunnel depth', back, [tuple(range(count))], DARK, False)
    # A shallow fold gives each panel a separate highlight. Its ends stay
    # on the adjoining rings so the silhouette remains continuous.
    panels, gaps, vertices = [], [], []
    for j in range(0, count, 2):
        first = len(vertices)
        n = (j + 2) % count
        for edge in (band, outer):
            a, b = Vector(edge[j]), Vector(edge[n])
            vertices.extend((a, edge[j + 1], b.lerp(Vector(edge[j + 1]), .18), b))
        for k, faces in enumerate((panels, panels, gaps)):
            a = first + k
            faces.append((a, a + 1, a + 5, a + 4))
    mesh('Segmented metallic nozzle', vertices, panels, METAL, False)
    mesh('Shroud panel joints', vertices, gaps, DARK, False)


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
        swatch = duel_defaults.get(obj.data.materials[0])
        if swatch and not obj.data.uv_layers.get('SkyDuelSurface'):
            duel_uvs(obj, swatch)

# Carry the source surface identities through material batching.
wing_decals = ('Firehawk wing color field', 'Forward red wing stripe', 'Aft red wing stripe')
surface_roles = (('Shaped swept main wing', *wing_decals, 'Aileron hinge', 'Wing control seam'),
                 ('Swept horizontal stabilizer', 'Red tailplane sweep'),
                 ('Swept upper vertical stabilizer', 'Original white falcon fin mark', 'Fin rudder hinge',
                  'Lower fin aft registration band', 'Painted FH fin code', 'Integrated stabilizer tip panel'))
for obj in bpy.data.objects:
    if obj.type != 'MESH':
        continue
    if obj.name.startswith((*wing_decals, 'Red tailplane sweep', 'Sweeping red fuselage ribbon')):
        tag = obj.data.attributes.new('_PAINT_OVERLAY', 'FLOAT', 'POINT')
        tag.data.foreach_set('value', [1.] * len(tag.data))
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
# Retain the original airframe origin independent of the fin height.
# Wheel contacts, muzzle and exhaust anchors use this authored reference.
bpy.context.scene['aircraftNormalizationCenter'] = [0, .34, -.425]
# Preserve the previous chase framing without adding any visible geometry.
bpy.context.scene['aircraftChaseTop'] = [0, 1.90, 4.12]
bpy.ops.export_scene.gltf(filepath=str(output), export_format='GLB',
                          export_cameras=False, export_lights=False,
                          export_extras=True, export_attributes=True)
write_stealth_surface(output.with_name('firehawk-stealth-surface.png'), wing_hinge, tail_hinge)
write_sky_duel_maps(output.parent)
rig["rig_aircraft"](output)
print(f'Firehawk exported to {output}')
