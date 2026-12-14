"""Add rigid, single-weight flight surfaces to a texture-preserving GLB export."""
import json
import math
import struct
import sys
from pathlib import Path

# Span limits and hinge endpoints in each exported airframe's -Z-forward axes.
# Horizontal hinges run in +X; rudders run in +Y.
DESIGNS = {
    "trainer": (
        ((.903, 2.709, 3.612), ((.903, 1.062, .1545), (3.612, 1.159, .0658))),
        ((.55112, 1.3778), ((.55112, .315, 2.9119), (1.3778, .333, 2.857))),
        ((0, .4, 2.73), (0, 1.35, 2.83), .15),
    ),
    "cargo": (
        ((.94, 3.42, 5.65), ((.94, .73, .40), (5.65, .73, .36))),
        ((.83, 2.18), ((.83, .53, 3.85), (2.18, .53, 3.91))),
        ((1.12, .58, 3.74), (1.19, 1.45, 3.56), .17),
    ),
    "private-jet": (
        ((3.9, 10.2, 16.7), ((3.9, -1.17, 3.22), (16.7, .04, 4.02))),
        ((1.5, 6.35), ((1.5, 1.18, 16.75), (6.35, 1.62, 17.32))),
        ((0, 1.65, 16.13), (0, 4.65, 16.48), .24),
    ),
    "fighter": (
        ((1.07, 2.0445, 2.8275), ((1.07, .09, 1.3672), (2.8275, .054, 1.6553))),
        ((.74, 1.38), ((.74, -.05, 3.55), (1.38, -.146, 3.76))),
        ((0, .62, 3.28), (0, 1.665, 3.821), .15),
    ),
}

TYPES = {5121: "B", 5123: "H", 5125: "I", 5126: "f"}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
EPSILON = 1e-7


def interpolate(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def divide(polygon, plane):
    distances = [plane(p[0]) for p in polygon]
    if min(distances) >= -EPSILON:
        return polygon, []
    if max(distances) <= EPSILON:
        return [], polygon
    inside, outside = [], []
    for index, point in enumerate(polygon):
        start, end = distances[index - 1], distances[index]
        if (start >= 0) != (end >= 0):
            fraction = start / (start - end)
            intersection = tuple(interpolate(a, b, fraction) for a, b in zip(polygon[index - 1], point))
            inside.append(intersection)
            outside.append(intersection)
        (inside if end >= 0 else outside).append(point)
    return inside, outside


def partition(polygon, planes):
    outside = []
    for plane in planes:
        polygon, discarded = divide(polygon, plane)
        if discarded:
            outside.append(discarded)
        if not polygon:
            break
    # Keep untouched faces untouched, even when an early plane cut them.
    return (polygon, outside) if polygon else ([], [])


def zones(name):
    main, tail, (rudder_root, rudder_tip, rudder_width) = DESIGNS[name]
    result = []
    for side in (-1, 1):
        for (bounds, line), kinds in ((main, ("Flap", "Aileron")), (tail, ("Elevator",))):
            a, b = line
            slope = (b[2] - a[2]) / (b[0] - a[0])
            height = (b[1] - a[1]) / (b[0] - a[0])
            for lo, hi, kind in zip(bounds, bounds[1:], kinds):
                # Limit the cut to the actual wing skin. Stores, engines, and the fuselage are static.
                y_band = .34 if name != "private-jet" else .72
                pivot = (side * lo, a[1] + (lo - a[0]) * height, a[2] + (lo - a[0]) * slope)
                axis = (1, side * height, side * slope)
                planes = (
                    lambda p, s=side, low=lo: s * p[0] - low,
                    lambda p, s=side, high=hi: high - s * p[0],
                    lambda p, s=side, a=a, slope=slope: p[2] - a[2] - (s * p[0] - a[0]) * slope,
                    lambda p, s=side, a=a, h=height, band=y_band: band - abs(p[1] - a[1] - (s * p[0] - a[0]) * h),
                    lambda p, tail=kind == "Elevator", cutoff=2 if name != "private-jet" else 7:
                        p[2] - cutoff if tail else cutoff - p[2],
                )
                result.append((f"{kind}_{'Left' if side < 0 else 'Right'}", pivot, axis, planes))
    for side in ((-1, 1) if name == "cargo" else (1,)):
        x, y, z = rudder_root
        dx, dy, dz = (b - a for a, b in zip(rudder_root, rudder_tip))
        planes = (
            lambda p: p[1] - y,
            lambda p, s=side: rudder_width - (s * p[0] - x - (p[1] - y) * dx / dy),
            lambda p, s=side: rudder_width + (s * p[0] - x - (p[1] - y) * dx / dy),
            lambda p: p[2] - z - (p[1] - y) * dz / dy,
        )
        result.append((f"Rudder_{'Left' if side < 0 else 'Right'}", (side * x, y, z), (side * dx, dy, dz), planes))
    return result


def rig_aircraft(path):
    raw = path.read_bytes()
    json_size = struct.unpack_from("<I", raw, 12)[0]
    gltf = json.loads(raw[20:20 + json_size])
    data = bytearray(raw[28 + json_size:])
    accessors, views = gltf["accessors"], gltf["bufferViews"]
    rig = zones(path.stem)
    scene = gltf["scenes"][gltf.get("scene", 0)]
    nodes = gltf["nodes"]
    roots = scene["nodes"]
    bones = []

    def read(index):
        entry = accessors[index]
        view = views[entry["bufferView"]]
        unpack = struct.Struct("<" + TYPES[entry["componentType"]] * WIDTH[entry["type"]])
        start = view.get("byteOffset", 0) + entry.get("byteOffset", 0)
        stride = view.get("byteStride", unpack.size)
        return [unpack.unpack_from(data, start + i * stride) for i in range(entry["count"])]

    def write(rows, kind, component=5126, bounds=False, normalized=False):
        count = len(rows)
        packer = struct.Struct("<" + TYPES[component] * WIDTH[kind])
        data.extend(bytes(-len(data) % 4))
        offset = len(data)
        data.extend(b"".join(packer.pack(*(row if component == 5126 else map(round, row))) for row in rows))
        view = len(views)
        views.append(dict(buffer=0, byteOffset=offset, byteLength=count * packer.size))
        entry = dict(bufferView=view, componentType=component, count=count, type=kind)
        if normalized:
            entry["normalized"] = True
        if bounds:
            entry.update(min=list(map(min, zip(*rows))), max=list(map(max, zip(*rows))))
        accessors.append(entry)
        return len(accessors) - 1

    for name, position, axis, _ in [("Root", (0, 0, 0), (0, 0, 0), ())] + rig:
        bones.append(len(nodes))
        nodes.append(dict(name="ControlSurface_" + name, translation=position, extras={"hingeAxis": axis}))
    roots.append(bones[0])
    nodes[bones[0]]["children"] = bones[1:]
    inverse_bind = [(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1)
                    for x, y, z in (nodes[bone]["translation"] for bone in bones)]
    gltf["skins"] = [dict(joints=bones, skeleton=bones[0], inverseBindMatrices=write(inverse_bind, "MAT4"))]
    used_bones = set()
    for node in nodes:
        if "mesh" not in node:
            continue
        mesh = gltf["meshes"][node["mesh"]]
        for primitive in mesh["primitives"]:
            attrs = primitive["attributes"]
            tag = attrs.pop("_FLIGHT_SURFACE", None)
            if tag is None:
                continue
            material = gltf["materials"][primitive["material"]]["name"]
            seal = material in ("AC_LIVERY_BASE", "AC_LIVERY_PRIMARY", "AC_FIREHAWK_FIN", "N2_PEARL_WHITE", "N2_PAINT_PRIMARY", "N2_PANEL_TRIM")
            # Preserve the existing Bluejay fin accent across the rudder cut.
            if path.stem == "trainer" and material == "AC_LIVERY_ACCENT":
                seal = True
            if path.stem == "fighter" and material == "AC_LIVERY_PRIMARY":
                seal = False
            tags = read(tag)
            if not any(value for value, in tags):
                continue
            overlay = attrs.pop("_PAINT_OVERLAY", None)
            raised = read(overlay) if overlay is not None else None
            overlay_indices = []
            keys = ["POSITION", *[key for key in attrs if key != "POSITION"]]
            paint_uv = keys.index("TEXCOORD_0") if path.stem == "private-jet" and "TEXCOORD_0" in keys else None
            columns = [read(attrs[key]) for key in keys]
            source = list(zip(*columns))
            indices = [n for n, in read(primitive["indices"])] if "indices" in primitive else range(len(source))
            rows, index_out, lookup, joints, edges = [], [], {}, [], {}
            for offset in range(0, len(indices), 3):
                remaining = [[source[indices[offset + corner]] for corner in range(3)]]
                moving = []
                role = tags[indices[offset]][0]
                target = overlay_indices if raised and raised[indices[offset]][0] else index_out
                for joint, (name, _, _, planes) in enumerate(rig, 1):
                    if role != (2 if name.startswith("Elevator") else 3 if name.startswith("Rudder") else 1):
                        continue
                    still = []
                    for polygon in remaining:
                        surface, rest = partition(polygon, planes)
                        if surface:
                            moving.append((joint, surface))
                            still.extend(rest)
                        else:
                            still.append(polygon)
                    remaining = still
                    if not remaining:
                        break
                for joint, polygon in moving + [(0, piece) for piece in remaining]:
                    used_bones.add(joint)
                    face = []
                    for vertex in polygon:
                        # Opposite cuts on one edge can interpolate the same UV
                        # with slightly different rounding. Weld at atlas precision.
                        key = (joint, vertex)
                        if paint_uv is not None:
                            uv = tuple(round(v * 65535) for v in vertex[paint_uv])
                            key = (joint, vertex[:paint_uv], uv, vertex[paint_uv + 1:])
                        if key not in lookup:
                            lookup[key] = len(rows)
                            rows.append(vertex)
                            joints.append((joint, 0, 0, 0))
                        face.append(lookup[key])
                    if role and seal:
                        for a, b in zip(face, face[1:] + face[:1]):
                            pa, pb = (tuple(round(x, 6) for x in rows[n][0]) for n in (a, b))
                            if pa == pb:
                                continue
                            edge = tuple(sorted((pa, pb)))
                            edges.setdefault(edge, []).append((joint, a, b))
                    for i in range(1, len(face) - 1):
                        a, b, c = (rows[index][0] for index in (face[0], face[i], face[i + 1]))
                        u = tuple(y - x for x, y in zip(a, b))
                        v = tuple(y - x for x, y in zip(a, c))
                        if any(abs(u[j] * v[k] - u[k] * v[j]) > 1e-12 for j, k in ((0, 1), (1, 2), (2, 0))):
                            target.extend(((face[0],), (face[i],), (face[i + 1],)))
            for sides in edges.values():
                if len(sides) != 2 or sides[0][0] == sides[1][0]:
                    continue
                _, a, b = sides[0]
                _, c, d = sides[1]
                index_out.extend(((b,), (a,), (d,), (b,), (d,), (c,)))
            if overlay_indices:
                primitive.setdefault("extras", {})["paintIndexCount"] = len(index_out)
                index_out.extend(overlay_indices)
            if material == "N2_PAINT_PRIMARY" and paint_uv is not None:
                # Keep the full index for legacy paints. Atlas paints draw only
                # the prefix, avoiding a second layer over the cabin and wings.
                skin_faces, decals = [], []
                for i in range(0, len(index_out), 3):
                    face = index_out[i:i + 3]
                    legacy = all(rows[n][paint_uv] == (0, 0) for n, in face)
                    (decals if legacy else skin_faces).extend(face)
                primitive.setdefault("extras", {})["paintIndexCount"] = len(skin_faces)
                index_out = skin_faces + decals
            for key, values in zip(keys, zip(*rows)):
                entry = accessors[attrs[key]]
                if key == "NORMAL":
                    values = [tuple(x / (math.hypot(*value) or 1) for x in value) for value in values]
                attrs[key] = write(values, entry["type"], entry["componentType"], key == "POSITION", entry.get("normalized", False))
            attrs["JOINTS_0"] = write(joints, "VEC4", 5121)
            attrs["WEIGHTS_0"] = write([(255, 0, 0, 0)] * len(rows), "VEC4", 5121, normalized=True)
            primitive["indices"] = write(index_out, "SCALAR", 5123 if len(rows) <= 65536 else 5125)
        if any("JOINTS_0" in primitive["attributes"] for primitive in mesh["primitives"]):
            assert all("JOINTS_0" in primitive["attributes"] for primitive in mesh["primitives"])
            node["skin"] = 0

    if used_bones != set(range(len(bones))):
        raise ValueError(f"{path.stem} has unweighted flight surfaces: {set(range(len(bones))) - used_bones}")
    # Compact the export so replaced vertex and index data is not shipped.
    primitives = [primitive for mesh in gltf["meshes"] for primitive in mesh["primitives"]]
    if path.stem == "private-jet":
        for primitive in primitives:
            attrs = primitive["attributes"]
            if "TEXCOORD_0" in attrs:
                coords = [(u * 65535, v * 65535) for u, v in read(attrs["TEXCOORD_0"])]
                attrs["TEXCOORD_0"] = write(coords, "VEC2", 5123, normalized=True)
    skin = gltf["skins"][0]
    live = {index for primitive in primitives for index in primitive["attributes"].values()}
    live.update(p["indices"] for p in primitives if "indices" in p)
    live.add(skin["inverseBindMatrices"])
    accessor_map = {old: new for new, old in enumerate(sorted(live))}
    gltf["accessors"] = [accessors[index] for index in sorted(live)]
    for primitive in primitives:
        primitive["attributes"] = {key: accessor_map[index] for key, index in primitive["attributes"].items()}
        if "indices" in primitive:
            primitive["indices"] = accessor_map[primitive["indices"]]
    skin["inverseBindMatrices"] = accessor_map[skin["inverseBindMatrices"]]

    owners = gltf["accessors"] + [image for image in gltf.get("images", []) if "bufferView" in image]
    live_views = sorted({entry["bufferView"] for entry in owners})
    view_map = {old: new for new, old in enumerate(live_views)}
    gltf["bufferViews"] = [views[index] for index in live_views]
    packed = bytearray()
    for view in gltf["bufferViews"]:
        start = view.get("byteOffset", 0)
        packed.extend(bytes(-len(packed) % 4))
        view["byteOffset"] = len(packed)
        packed.extend(data[start:start + view["byteLength"]])
    for entry in owners:
        entry["bufferView"] = view_map[entry["bufferView"]]
    packed.extend(bytes(-len(packed) % 4))
    gltf["buffers"][0]["byteLength"] = len(packed)
    header = json.dumps(gltf, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    path.write_bytes(struct.pack("<4sIIII", b"glTF", 2, 28 + len(header) + len(packed), len(header), 0x4E4F534A)
                     + header + struct.pack("<II", len(packed), 0x004E4942) + packed)


if __name__ == "__main__":
    rig_aircraft(Path(sys.argv[1]))
