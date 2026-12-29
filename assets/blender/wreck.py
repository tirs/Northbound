"""Build the Glacier Air crash site and emergency case. Run with Blender in background mode."""

import argparse
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "models"
OUT.mkdir(parents=True, exist_ok=True)
args = argparse.ArgumentParser()
args.add_argument("--preview", type=str)
args.add_argument("--camera", nargs=3, type=float, default=[10, -12, 4])
args.add_argument("--case", action="store_true")
options = args.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(8467)
uniform, choose = random.uniform, random.choice
cos, sin, pi, tau = math.cos, math.sin, math.pi, math.tau
V = Vector
frame = Matrix.Identity(4)


def rgb(value):
    return V([(c / 255) ** 2.2 for c in bytes.fromhex(value)])


enamel = rgb("ddd8cd")
snow = rgb("e6eeef")
frost = rgb("acbbc2")
red = rgb("a72e1f")
wine = rgb("731410")
navy = rgb("243341")
soot = rgb("242223")
iron = rgb("3b4146")
steel = rgb("717e82")
alloy = rgb("a7b1ad")
amber = rgb("f3af32")
orange = rgb("fa5711")
rubber = rgb("161820")
black = rgb("090f13")
window = rgb("172530")
wire = rgb("b67b47")
mats = {}


def material(name, metallic, roughness):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    attribute = nodes.new("ShaderNodeVertexColor")
    attribute.layer_name = "Color"
    p = nodes["Principled BSDF"]
    p.inputs["Roughness"].default_value = roughness
    p.inputs["Metallic"].default_value = metallic
    m.node_tree.links.new(attribute.outputs["Color"], p.inputs["Base Color"])
    mats[name] = m


material("Paint", 0.14, 0.64)
material("Steel", 0.69, 0.37)
material("Glass", 0.45, 0.24)
material("Matte", 0, 0.89)
material("Snow", 0, 0.98)
data = {}


# The local-space unwrap uses metre units. Curved sections keep longitudinal seams
# aligned, while small fittings and flanges use their dominant projection.
def coordinates(pts, projection):
    if projection == "cylinder":
        angles = [math.atan2(v.x, v.z + 0.013) for v in pts]
        if max(angles) - min(angles) > pi:
            angles = [a if a >= 0 else a + 2 * pi for a in angles]
        return [(v.y * 0.5, a * 0.38) for v, a in zip(pts, angles)]
    if projection == "fuselage":
        angles = [math.atan2(v.x, v.z - station(v.y)[2]) for v in pts]
        if max(angles) - min(angles) > pi:
            angles = [a if a >= 0 else a + 2 * pi for a in angles]
        return [(v.y * 0.5, a * 0.387) for v, a in zip(pts, angles)]
    if projection == "wing":
        return [(v.x * 0.5, v.y * 0.5) for v in pts]
    normal = (pts[1] - pts[0]).cross(pts[2] - pts[0])
    axis = max(range(3), key=lambda j: abs(normal[j]))
    a, b = [(1, 2), (0, 2), (0, 1)][axis]
    return [(v[a] * 0.5, v[b] * 0.5) for v in pts]


def face(points, c, m="Paint", smooth=False, unwrap=None):
    vertices, indices, faces, colors, smoothing, uvs = data.setdefault(m, ([], {}, [], [], [], []))
    local = []
    ids = []
    palette = []
    for j, pos in enumerate(points):
        key = tuple(round(a, 6) for a in (frame @ V(pos)))
        if key not in indices:
            indices[key] = len(vertices)
            vertices.append(key)
        if indices[key] not in ids:
            ids.append(indices[key])
            local.append(V(pos))
            shade = c[j] if isinstance(c, list) else c
            palette.extend((*shade, 1.0))
    if len(ids) >= 3:
        faces.append(ids)
        colors.extend(palette)
        smoothing.append(smooth)
        for uv in coordinates(local, unwrap):
            uvs.extend(uv)


def finish(name):
    objs = []
    for material_name, (vertices, _, faces, colors, smooth, uvs) in data.items():
        mesh = bpy.data.meshes.new(name + " " + material_name)
        mesh.from_pydata(vertices, [], faces)
        mesh.materials.append(mats[material_name])
        mesh.polygons.foreach_set("use_smooth", smooth)
        attr = mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
        attr.data.foreach_set("color", colors)
        layer = mesh.uv_layers.new(name="Panels")
        layer.data.foreach_set("uv", uvs)
        mesh.validate(clean_customdata=False)
        mesh.update()
        obj = bpy.data.objects.new(mesh.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        obj.select_set(True)
        objs.append(obj)
    print(name, "triangles", sum(len(o.data.loops) - 2 * len(o.data.polygons) for o in objs))
    bpy.ops.export_scene.gltf(
        filepath=str(OUT / (name + ".glb")),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_vertex_color="ACTIVE",
        export_texcoords=True,
        export_animations=False,
        export_cameras=False,
        export_extras=False,
        export_lights=False,
    )
    data.clear()
    bpy.ops.object.select_all(action="DESELECT")
    return objs


def tform(location, angles=(0, 0, 0)):
    return Matrix.Translation(V(location)) @ Euler(angles).to_matrix().to_4x4()


def bevel_loop(x0, x1, y0, y1, r):
    return [
        (x0 + r, y0),
        (x1 - r, y0),
        (x1, y0 + r),
        (x1, y1 - r),
        (x1 - r, y1),
        (x0 + r, y1),
        (x0, y1 - r),
        (x0, y0 + r),
    ]


def bridge(a, b, color, m="Paint", smooth=True, close=True):
    for i in range(0 if close else 1, len(a)):
        face([a[i - 1], a[i], b[i], b[i - 1]], color, m, smooth)


def box(pos, size, c, bevel=0, m="Paint", rot=(0, 0, 0)):
    x, y, z = [a / 2 for a in size]
    r = min(bevel, x * 0.8, y * 0.8)
    transform = tform(pos, rot)
    points = bevel_loop(-x, x, -y, y, r) if r else [(-x, -y), (x, -y), (x, y), (-x, y)]
    a, b = [[transform @ V((u, v, h)) for u, v in points] for h in (-z, z)]
    bridge(a, b, c, m, False)
    face(a[::-1], c, m)
    face(b, c, m)


def spindle(origin, axis, profile, c, n=12, m="Steel", caps=True):
    d = V(axis).normalized()
    u = d.orthogonal().normalized()
    v = d.cross(u)
    basis = [u * cos(2 * pi * i / n) + v * sin(2 * pi * i / n) for i in range(n)]
    prev = None
    for h, r in profile:
        loop = [V(origin) + d * h + p * r for p in basis]
        if prev is None:
            if caps:
                face(loop[::-1], c, m)
        else:
            bridge(prev, loop, c, m)
        prev = loop
    if caps:
        face(prev, c, m)


def tube(a, b, r, c=iron, n=6, m="Steel", caps=False):
    d = V(b) - V(a)
    if d.length > 0.0001:
        spindle(a, d, [(0, r), (d.length, r)], c, n, m, caps)


def line(points, r, c=iron, n=5, m="Steel"):
    for a, b in zip(points, points[1:]):
        tube(a, b, r, c, n, m)


def loop(points, r, c=iron, n=5, m="Steel"):
    line(points + [points[0]], r, c, n, m)


def quad(a, b, c, d, color, m="Paint"):
    face([a, b, c, d], color, m)


def mix(a, b, t):
    return a + (b - a) * t


def sat(u):
    return min(max(u, 0), 1)


def bell(t, c, width):
    return math.exp(-(((t - c) / width) ** 2))


def flange(a, b, r, tone=steel, n=10):
    v = V(b) - V(a)
    h = v.length
    if h < 0.001:
        return
    spindle(a, v, [(0, r * 0.75), (h * 0.13, r), (h * 0.87, r), (h, r * 0.75)], tone, n)


def harness(path, radius, tone, count=5, material="Steel"):
    last = None
    prev = None
    for i, p in enumerate(path):
        axis = (V(path[min(i + 1, len(path) - 1)]) - V(path[max(i - 1, 0)])).normalized()
        if prev is None:
            prev = axis.orthogonal().normalized()
        u = prev - prev.dot(axis) * axis
        if u.length < 0.001:
            u = axis.orthogonal()
        u.normalize()
        v = axis.cross(u)
        ring = [
            V(p) + (u * cos(j * 2 * pi / count) + v * sin(j * 2 * pi / count)) * radius
            for j in range(count)
        ]
        if last:
            bridge(last, ring, tone, material)
        prev = u
        last = ring


def inset(box_half, depth, corner):
    w, h = box_half
    return [(x, y, depth) for x, y in bevel_loop(-w, w, -h, h, corner)]


def crate_part(z, width, height, depth, r, lip, color):
    rings = [
        inset((width - lip, height - lip), z, r * 0.83),
        inset((width, height), z + lip, r),
        inset((width, height), z + depth - lip, r),
        inset((width - lip, height - lip), z + depth, r * 0.83),
    ]
    face(rings[0][::-1], color * 0.58, "Matte")
    for i in range(3):
        bridge(rings[i], rings[i + 1], color * (0.69 + i * 0.16), "Matte", False)
    face(rings[-1], color, "Matte")


def case():
    crate_part(0.001, 0.324, 0.195, 0.204, 0.03, 0.012, orange * 0.825)
    crate_part(0.194, 0.333, 0.201, 0.016, 0.035, 0.003, orange * 0.644)
    crate_part(0.210, 0.328, 0.198, 0.013, 0.031, 0.002, rubber)
    crate_part(0.223, 0.334, 0.202, 0.024, 0.035, 0.004, orange * 0.762)
    crate_part(0.247, 0.329, 0.192, 0.072, 0.032, 0.009, orange)
    crate_part(0.317, 0.148, 0.153, 0.004, 0.016, 0.001, orange * 0.692)
    for x in [-0.281, -0.144, 0.144, 0.281]:
        for z, h in [(0.101, 0.187), (0.272, 0.082)]:
            box((x, 0, z), (0.041, 0.421, h), orange * 0.888, 0.008, "Matte")
        box((x, 0, 0.316), (0.041, 0.407, 0.013), orange, 0.009, "Matte")
        for y in [-0.211, 0.211]:
            box((x, y, 0.196), (0.043, 0.014, 0.018), orange * 0.754, 0.004, "Matte")
        for y in [-0.135, 0.135]:
            box((x, y, 0.321), (0.029, 0.029, 0.004), rubber, 0.006, "Matte")
    for x in [-0.212, 0.212]:
        for j in range(6):
            y = -0.121 + j * 0.047
            box((x, y, 0.322), (0.067, 0.021, 0.009), orange * 0.931, 0.005, "Matte")
    for x in [-0.305, 0.305]:
        for y in [-0.17, 0.17]:
            spindle((x, y, 0.318), (0, 0, 1), [(0, 0.009), (0.004, 0.007)], steel, 8)
    for x in [-0.337, 0.337]:
        for y in [-0.148, 0.148]:
            box((x, y, 0.102), (0.029, 0.024, 0.167), orange, 0.006, "Matte")
        box((x, 0, 0.118), (0.008, 0.111, 0.057), rubber, 0.002, "Matte")
        box((x * 1.015, 0, 0.118), (0.004, 0.093, 0.036), enamel)
        for i in range(13):
            y = -0.037 + 0.006 * i
            box((x * 1.023, y, 0.118), (0.002, uniform(0.001, 0.004), 0.024), iron)
    for x in [-0.21, 0.21]:
        box((x, -0.21, 0.208), (0.064, 0.029, 0.119), rubber, 0.004, "Matte")
        box((x, -0.226, 0.205), (0.046, 0.011, 0.075), iron, 0.002, "Steel")
        for z in [0.158, 0.232]:
            tube((x - 0.035, -0.232, z), (x + 0.035, -0.232, z), 0.007, steel, 8, "Steel", True)
        tube((x - 0.049, 0.207, 0.211), (x + 0.049, 0.207, 0.211), 0.015, rubber, 10, "Matte", True)
    for x in [-0.093, 0.093]:
        box((x, -0.219, 0.169), (0.039, 0.043, 0.055), rubber, 0.003, "Matte")
        tube((x, -0.23, 0.169), (x, -0.272, 0.169), 0.013, iron)
    tube((-0.11, -0.272, 0.169), (0.11, -0.272, 0.169), 0.02, rubber, 10, "Matte", True)
    box((0, 0, 0.323), (0.218, 0.227, 0.005), rgb("235648"), 0.017, "Matte")
    for x, y, w, h in [(0, 0, 0.045, 0.151), (-0.049, 0, 0.053, 0.045), (0.049, 0, 0.053, 0.045)]:
        box((x, y, 0.327), (w, h, 0.002), enamel, 0, "Matte")
    for _ in range(66):
        x, y = uniform(-0.286, 0.286), uniform(-0.127, 0.127)
        if abs(x) < 0.1 and abs(y) < 0.095:
            continue
        p = V((x, y, 0.326))
        d = V((uniform(-0.03, 0.017), uniform(-0.025, 0.027), 0))
        face(
            [p, p + d, p + d * 0.46 + V((0.0008, 0.001, 0))], choose((enamel, orange * 0.57, soot)), "Matte"
        )
    for i in range(8):
        box((-0.067 + i * 0.019, -0.272, 0.169), (0.008, 0.044, 0.036), black, 0.003, "Matte")
    for x in [-0.217, 0.217]:
        for y in [-0.232]:
            flange((x, y, 0.181), (x, y - 0.006, 0.181), 0.007, alloy, 8)
            box((x, y - 0.001, 0.205), (0.024, 0.006, 0.021), amber, 0.001, "Matte")
    for i in range(11):
        x = -0.169 + i * 0.032
        box((x, 0.192, 0.156), (0.024, 0.009, 0.049), orange * 0.648, 0.002, "Matte")
    return finish("case")


cases = case()
for obj in cases:
    obj.hide_render = not options.case
    obj.hide_set(not options.case)

# Axial stations define the transition from round firewall to square cabin to tapered tail.
stations = [
    (-2.68, 0.709, 0.72, -0.02, 0.89),
    (-2.45, 0.714, 0.74, -0.01, 0.81),
    (-2.06, 0.689, 0.73, -0.009, 0.68),
    (-1.68, 0.667, 0.747, 0, 0.53),
    (-1.16, 0.68, 0.827, 0.017, 0.47),
    (-0.26, 0.687, 0.842, 0.01, 0.48),
    (0.62, 0.675, 0.825, 0.013, 0.51),
    (1.37, 0.601, 0.741, 0.058, 0.61),
    (1.86, 0.537, 0.661, 0.103, 0.69),
    (3, 0.387, 0.495, 0.186, 0.83),
    (4.65, 0.192, 0.26, 0.29, 0.94),
    (5.27, 0.14, 0.16, 0.32, 1),
    (5.65, 0.058, 0.068, 0.33, 1),
    (5.76, 0.005, 0.006, 0.33, 1),
]


def station(y):
    for s, t in zip(stations, stations[1:]):
        if s[0] <= y <= t[0]:
            u = (y - s[0]) / (t[0] - s[0])
            return [a + (b - a) * u for a, b in zip(s[1:], t[1:])]
    return (0, 0, 0, 1)


def crumple(y, a):
    # Longitudinal ripples along a compressed engine firewall. A separate diagonal
    # crease carries the impact down the passenger side into the undercarriage.
    c = cos(a)
    impact = bell(y, -2.02, 0.62) * (1.0 - 0.41 * c)
    wrinkle = 0.021 * sin(y * 27 + a * 7) + 0.015 * cos(y * 31 - a * 3.2)
    fold = -0.086 * bell(y + 0.29 * c, -1.973, 0.085) + 0.031 * bell(y + 0.29 * c, -1.861, 0.046)
    dent = -0.095 * bell(y + 0.55 * c, 0.876, 0.226) * sat(-c * 2.25)
    dent += -0.049 * bell(y - 0.17 * c, -0.736, 0.193) * sat(-c * 2)
    panel = 0.0058 * cos(y * 3.2 + a * 4) * sin(y * 15 + a * 0.196)
    return impact * (wrinkle + fold) + dent + panel


def hull(y, a, offset=0):
    w, h, z, e = station(y)
    offset += crumple(y, a)
    h -= 0.282 * bell(y, -1.994, 0.439) * sat(cos(a) * 2.28)
    x = sin(a)
    t = cos(a)
    return V(
        (math.copysign(abs(x) ** e, x) * (w + offset), y, z + math.copysign(abs(t) ** e, t) * (h + offset))
    )


def side(sign, y, z, pad=0):
    w, h, z0, e = station(y)
    x = w * abs(1 - min(abs((z - z0) / h), 1) ** (2 / e)) ** (0.5 * e)
    a = math.acos(max(-1, min(1, math.copysign(abs((z - z0) / h) ** (1 / e), z - z0))))
    offset = crumple(y, a * sign) * sin(a)
    return V((sign * (x + pad + offset), y, z))


frame = tform((0, 0, 1.069), (0.138, 0.079, -0.015))
plane = frame.copy()
angles = sorted(
    [2 * pi * i / 51 for i in range(51)]
    + [pi * 0.5, pi * 1.5]
    + [1.596, 1.624, 1.683, pi * 2 - 1.596, pi * 2 - 1.624, pi * 2 - 1.683]
)
rows = []
for s, t in zip(stations, stations[1:]):
    count = math.ceil((t[0] - s[0]) / (0.042 if s[0] < -1.28 else 0.094 if s[0] < 1.48 else 0.149))
    rows.extend([s[0] + (t[0] - s[0]) * i / count for i in range(count)])
rows.append(stations[-1][0])
for y1, y2 in zip(rows, rows[1:]):
    for i, a in enumerate(angles):
        b = angles[(i + 1) % len(angles)]
        mid = a + 0.04 if b < a else (a + b) / 2
        v = cos(mid)
        base = (
            enamel
            if v > 0
            else red
            if v > -0.025 or -0.176 < v < -0.11
            else navy
            if v > -0.051
            else enamel
            if v > -0.11
            else red
        )
        if -2.3 < y1 < -1.43 and v > 0.36:
            base = iron
        if y1 > 4.55:
            base = red if y1 < 4.95 or y1 > 5.18 else enamel
        y = (y1 + y2) * 0.5
        corners = [hull(y1, a), hull(y1, b), hull(y2, b), hull(y2, a)]
        # Heat staining is concentrated near vents and exhaust, with darker grime below.
        shades = []
        for point in corners:
            heat = bell(point.y, -2.462, 0.442) * (0.16 + 0.66 * bell(point.z, 0.314, 0.293))
            streak = bell(point.z + 0.047 * (point.y + 2.164), -0.312, 0.103) * bell(point.y, -1.794, 0.744)
            tone = sat(1 - heat - 0.556 * streak - 0.063 * abs(sin(64 * point.z + 0.32 * point.y)))
            shade = mix(soot, base, tone) * (0.43 + 0.57 * min(1, max(0, v + 1)))
            shades.append(shade)
        # Remove side skin behind the buckled pilot hatch and forward glazing.
        if -1.13 < y < -0.36 and -0.43 < corners[0].z < 0.616 and sin(mid) < -0.4:
            continue
        if -1.99 < y < -1.054 and v > 0.192:
            continue
        face(corners, shades, "Paint", True, "fuselage")

# Skin joints, glazing beads, rear service hatch and door hardware.
for j, y in enumerate([-2.4, -1.986, -1.14, -0.212, 0.726, 1.55, 2.37, 3.163, 3.975, 4.594]):
    harness([hull(y, a, 0.002) for a in angles + [angles[0]]], 0.0031, iron, 4)
    for n in range(1, 32):
        a = n * 2 * pi / 32
        tube(hull(y + 0.02, a, 0.002), hull(y + 0.02, a, 0.008), 0.008, steel, 5, "Steel", True)


def pane(pts, broken=False, split=False, outward=(1, 0, 0)):
    pts = list(map(V, pts))
    normal = V(outward).normalized()
    center = sum(pts, V()) / len(pts)
    # Glazing is recessed behind a rubber gasket and a narrower aluminum retainer.
    seal = [center.lerp(p, 0.879) + normal * 0.009 for p in pts]
    raised = [center.lerp(p, 1.016) + normal * 0.024 for p in pts]
    lip = [center.lerp(p, 0.934) + normal * 0.029 for p in pts]
    bridge(pts, raised, steel, "Steel")
    bridge(raised, lip, iron, "Steel")
    bridge(lip, seal, rubber, "Matte")
    harness(raised + [raised[0]], 0.009, alloy, 5)
    if not broken:
        for i, p in enumerate(seal):
            q = seal[i - 1]
            face(
                [p, q, center], [window * (1.14 + 1.05 * (v.z - center.z)) for v in [p, q, center]], "Glass"
            )
    if not broken and not split:
        return
    impact = center.lerp(seal[1], 0.186) + normal * 0.012
    edges = []
    for i, p in enumerate(seal):
        q = seal[i - 1]
        count = max(1, round((q - p).length / 0.073))
        for j in range(count):
            k = q.lerp(p, j / count)
            rim = impact.lerp(k, uniform(0.31, 0.945) if broken else 0.02)
            edges.append((k, rim))
    for i, (k, rim) in enumerate(edges):
        last, tip = edges[i - 1]
        if broken:
            if i % 11 not in (3, 4, 7):
                face([last, k, rim, tip], window * uniform(0.74, 1.63), "Glass")
                tube(rim, tip, 0.0029, alloy, 4)
        if i % 3 == 1:
            origin = rim + normal * 0.008
            end = k + normal * 0.009
            prev = origin
            for j in range(1, 5):
                pos = origin.lerp(end, j * 0.25)
                pos += (k - last) * uniform(-0.206, 0.286)
                tube(prev, pos, uniform(0.00085, 0.0022), frost, 3)
                if j == 2:
                    tube(pos, pos.lerp(last + normal * 0.007, 0.387), 0.0014, steel, 3)
                prev = pos
        if i % 6 == 2 and abs(normal.z) > 0.1:
            face([k, last, k.lerp(rim, uniform(0.045, 0.212))], frost * 0.883, "Snow")


# Door opened by impact. Interior details sit behind the broken glass.
door_surface = [
    (-1.22, -0.387),
    (-1.188, -0.519),
    (-0.36, -0.541),
    (-0.28, -0.451),
    (-0.28, 0.711),
    (-0.386, 0.753),
    (-1.066, 0.727),
    (-1.224, 0.406),
]
for s in [-1, 1]:

    def sp(y, z, p=0.024, s=s):
        return side(s, y, z, p)

    def wrap(y1, y2, z1, z2, r, pad):
        return [sp(y, z, pad) for y, z in bevel_loop(y1, y2, z1, z2, r)]

    def hatch(y, z, pad=0, s=s):
        p = sp(y, z, 0.052 + pad)
        if s < 0:
            t = min(1, max(0, (y + 1.226) / 0.943))
            p.x -= 0.426 * t + 0.021 * sin(z * 9.52 + y * 1.467)
            p.y -= 0.116 * t + 0.041 * (z + 0.52)
            p.z -= 0.183 * t + 0.013
        return p

    seal = [sp(y, z, 0.018) for y, z in door_surface]
    inner = [sp(y, z, -0.052) for y, z in door_surface]
    bridge(inner, seal, alloy, "Steel", False)
    harness(seal + [seal[0]], 0.026, rubber, 6, "Matte")
    if s < 0:
        box(
            (-0.263, -0.413, -0.024),
            (0.437, 0.139, 0.828),
            rgb("392e27"),
            0.053,
            "Matte",
            (0.12, 0.075, -0.061),
        )
        box((-0.271, -0.816, -0.339), (0.441, 0.455, 0.125), rgb("4a413b"), 0.061, "Matte")
        box((-0.276, -0.389, 0.428), (0.311, 0.141, 0.222), rgb("3b3731"), 0.045, "Matte")
        harness([(-0.51, -0.364, 0.289), (-0.491, -0.541, 0.164), (-0.171, -0.716, -0.38)], 0.022, black)
        box((-0.041, -0.028, -0.154), (0.933, 0.214, 0.746), black, 0.04, "Matte")
        box((-0.024, -1.314, 0.047), (1.136, 0.241, 0.313), iron, 0.062, "Matte")
        tube((-0.268, -1.203, 0.052), (-0.268, -0.884, 0.184), 0.026, black)
        harness(
            [
                (-0.419, -0.872, 0.254),
                (-0.419, -0.872, 0.102),
                (-0.115, -0.872, 0.102),
                (-0.115, -0.872, 0.263),
            ],
            0.019,
            rubber,
            7,
            "Matte",
        )
        for j in range(3):
            harness(
                [
                    (-0.63, -1.155, -0.363 + j * 0.153),
                    (-0.718, -1.077, -0.537 + j * 0.07),
                    (-0.681, -1.053, -0.783 + j * 0.074),
                    (-0.737, -0.843, -0.563 + j * 0.148),
                    (-0.819, -0.754, -0.503 + j * 0.162),
                ],
                0.007,
                choose((wire, wine, black)),
                4,
            )
        rails = [-0.534, -0.502, -0.395, -0.262, -0.181, -0.113, -0.02, 0.057, 0.112]
        bands = [iron, red, red, enamel, navy, red, enamel, enamel]
        for j, (lo, hi) in enumerate(zip(rails, rails[1:])):
            for n in range(12):
                y = mix(-1.21, -0.309, n / 12)
                t = mix(-1.21, -0.309, (n + 1) / 12)
                vertices = [hatch(y, lo), hatch(t, lo), hatch(t, hi), hatch(y, hi)]
                face(vertices, bands[j] * uniform(0.817, 1.021), "Paint", True)
                face([v + V((0.031, 0, 0.001)) for v in vertices], navy * 0.65, "Matte", True)
        for y in [-1.212, -0.313]:
            harness([hatch(y, z) for z in rails + [0.362, 0.68]], 0.024, iron, 6)
        for n in range(5):
            y = mix(-1.176, -0.427, n / 4)
            tube(hatch(y, -0.447), hatch(y, -0.447, 0.006), 0.007, alloy, 6, "Steel", True)
        for z in [-0.484, 0.096]:
            harness([hatch(y, z) for y in [-1.21, -0.92, -0.64, -0.32]], 0.009, steel, 5)
    loop(wrap(-0.174, 1.016, -0.516, 0.711, 0.085, 0.009), 0.012, iron)
    pane(
        [
            hatch(y, z, 0.006)
            for y, z in [
                (-1.207, 0.19),
                (-1.128, 0.106),
                (-0.37, 0.106),
                (-0.323, 0.15),
                (-0.312, 0.68),
                (-0.382, 0.726),
                (-1.044, 0.72),
                (-1.193, 0.395),
            ]
        ],
        s < 0,
        True,
        (s, 0, 0.031),
    )
    pane(wrap(-0.092, 0.91, 0.124, 0.685, 0.066, 0.051), False, True, (s, 0, 0.108))
    pane(wrap(1.108, 1.697, 0.143, 0.62, 0.087, 0.075), False, False, (s, 0.134, 0.18))
    for y in [-0.384, 0.826]:
        handle = hatch if y < 0 else sp
        tube(handle(y, -0.026), handle(y, -0.026, 0.084), 0.023, iron, 8)
        tube(handle(y, -0.026, 0.084), handle(y - 0.147, -0.026, 0.084), 0.016, steel, 8, "Steel", True)
    for y in [-1.256, -0.163]:
        for z in [-0.37, 0.04]:
            tube(sp(y, z), sp(y, z + 0.086), 0.025, alloy, 8, "Steel", True)
    line(
        [sp(-1.128, -0.532), sp(-1.12, -0.648, 0.389), sp(-0.42, -0.648, 0.389), sp(-0.412, -0.536)],
        0.026,
        iron,
        8,
    )
    for i in range(127):
        y = uniform(-2.37, 1.97)
        z = uniform(-0.482, 0.048)
        severity = uniform(0.002, 0.014)
        lon = uniform(0.035, 0.205)
        place = hatch if -1.185 < y < -0.54 else sp
        a, b, c = (
            place(y, z, 0.006),
            place(y + lon, z - 0.051, 0.006),
            place(y + 0.009, z - severity, 0.006),
        )
        face([a, b, c], choose((iron, wine, steel, soot)), "Steel")
    for j in range(7):
        p = sp(-2.247 + j * 0.061, -0.031, 0.01)
        box(p, (0.052, 0.046, 0.295), iron, 0.007, "Steel", rot=(0, 0, -0.16 * s))
        box(p + V((s * 0.024, -0.012, 0)), (0.014, 0.017, 0.294), steel, 0.004, "Steel")

# Forward cockpit panels, center post, fractured windshield and wiper linkages.
box((0, -1.681, 0.285), (1.082, 0.521, 0.252), navy, 0.074, "Matte")
box((0, -1.737, 0.414), (0.926, 0.426, 0.044), rgb("10161b"), 0.077, "Matte")
for s in [-1, 1]:
    front = [
        (s * 0.024, -2.072, 0.508),
        (s * 0.527, -1.987, 0.477),
        (s * 0.577, -1.83, 0.572),
        (s * 0.586, -1.262, 0.817),
        (s * 0.51, -1.159, 0.874),
        (s * 0.026, -1.147, 0.876),
    ]
    pane(front, s < 0, True, (s * 0.118, -0.77, 0.623))
    side_pane = [
        (s * 0.527, -1.987, 0.477),
        (s * 0.577, -1.83, 0.572),
        (s * 0.586, -1.262, 0.817),
        (s * 0.68, -1.111, 0.671),
        (s * 0.698, -1.304, 0.324),
        (s * 0.689, -1.563, 0.292),
    ]
    pane(side_pane, False, True, (s * 0.857, -0.421, 0.517))
    harness([front[1], front[2], front[3]], 0.026, iron, 7)
    harness([front[0], front[-1]], 0.025, rubber, 8)
    apron = [
        (s * 0.005, -2.285, 0.514),
        (s * 0.255, -2.281, 0.544),
        (s * 0.43, -2.283, 0.514),
        (s * 0.603, -2.227, 0.337),
        (s * 0.683, -1.912, 0.222),
        (s * 0.69, -1.529, 0.241),
    ]
    edge = [front[0], (s * 0.261, -2.035, 0.507), front[1], side_pane[0], side_pane[-1], side_pane[-2]]
    bridge(apron, edge, iron, "Steel", False, False)
    loop(
        [
            (s * 0.059, -2.101, 0.515),
            (s * 0.48, -2.019, 0.496),
            (s * 0.631, -1.691, 0.393),
            (s * 0.667, -1.407, 0.364),
        ],
        0.007,
        iron,
        4,
    )
    tube((s * 0.439, -2.047, 0.509), (s * 0.214, -1.692, 0.692), 0.008, black, 5)
    tube((s * 0.39, -1.768, 0.649), (s * 0.059, -1.661, 0.709), 0.013, iron, 6)


# Stenciled aircraft registration follows the tapered fuselage.
glyphs = {
    "N": [[(0, 0), (0, 1), (0.63, 0), (0.63, 1)]],
    "6": [
        [
            (0.58, 0.93),
            (0.42, 1),
            (0.13, 0.98),
            (0.03, 0.79),
            (0.03, 0.13),
            (0.14, 0.01),
            (0.48, 0.01),
            (0.59, 0.13),
            (0.59, 0.409),
            (0.47, 0.57),
            (0.01, 0.55),
        ]
    ],
    "1": [[(0.093, 0.81), (0.316, 1), (0.316, 0)], [(0.021, 0), (0.6, 0)]],
    "7": [[(0.02, 1), (0.602, 1), (0.167, 0)]],
    "K": [[(0.019, 0), (0.019, 1)], [(0.638, 1), (0.02, 0.452), (0.616, 0)]],
}
for s in [-1, 1]:
    for j, character in enumerate("N617K"):
        for strip in glyphs[character]:
            coords = []
            for x, z in strip:
                y = 2.852 + (j * 0.861 + x - 2.02) * 0.385 * s
                point = V((y, 0.151 + 0.099 * (y - 2.05) + z * 0.254))
                if coords:
                    a = V((coords[-1].y, coords[-1].z))
                    coords.extend(
                        side(s, *a.lerp(point, u), 0.019)
                        for u in [0.25, 0.5, 0.75]
                        if (a - point).length > 0.146
                    )
                coords.append(side(s, *point, 0.019))
            for p0, p1 in zip(coords, coords[1:]):
                tangent = (p1 - p0).normalized()
                dy, dz = -0.02 * tangent.z, 0.02 * tangent.y
                quad(
                    side(s, p0.y - dy, p0.z - dz, 0.006),
                    side(s, p1.y - dy, p1.z - dz, 0.006),
                    side(s, p1.y + dy, p1.z + dz, 0.006),
                    side(s, p0.y + dy, p0.z + dz, 0.006),
                    navy * 0.81,
                )


# Crushed radial engine. The left cowl panel has peeled away from the firewall.
axis = V((0, -1, 0))
center = V((0, -2.426, -0.013))
profile = [
    (0.000, 0.681),
    (0.038, 0.733),
    (0.076, 0.741),
    (0.116, 0.749),
    (0.153, 0.761),
    (0.196, 0.767),
    (0.256, 0.772),
    (0.337, 0.774),
    (0.384, 0.774),
    (0.411, 0.777),
    (0.472, 0.778),
    (0.546, 0.776),
    (0.594, 0.772),
    (0.631, 0.768),
    (0.688, 0.764),
    (0.717, 0.757),
    (0.763, 0.743),
    (0.797, 0.735),
    (0.809, 0.731),
    (0.841, 0.721),
    (0.867, 0.713),
    (0.899, 0.682),
    (0.919, 0.661),
    (0.929, 0.625),
    (0.934, 0.594),
    (0.923, 0.553),
    (0.865, 0.533),
    (0.764, 0.526),
]


def shield(angle, h, radius, offset=0):
    s, c = sin(angle), cos(angle)
    pressure = sat(-s + 0.113) * bell(angle, -1.063, 1.366) + 0.472 * bell(angle, 1.211, 0.522)
    press = bell(angle, -1.753, 0.42)
    heat = pressure * sat((h - 0.124) * 1.61)
    collapse = 0.028 * sin(29 * h + angle * 10) + 0.016 * cos(21 * angle - 13 * h)
    rip = 0.062 * bell(angle + 0.377 * h, -1.986, 0.075)
    deform = -0.152 * heat - 0.061 * bell(angle, -1.09, 0.27) * bell(h, 0.77, 0.29) - rip
    radius += offset + deform + collapse * pressure * sat((0.937 - h) * 5)
    radius -= 0.134 * sat(-c * 2 - 1.16) * bell(h, 0.728, 0.516)
    y = h - 0.145 * press * sat((h - 0.524) * 2.57) + sin(12 * angle + h * 10) * 0.005
    return center + V((s * radius, -y, c * radius))


def cowl_skin(index, j):
    angle = index * 2 * pi / 86
    h, r = profile[j]
    return shield(angle, h, r)


def exposed(i, j):
    a = (i + 0.5) * 2 * pi / 86
    h = sum(profile[k][0] for k in [j, j + 1]) * 0.5
    top = -0.73 + 0.14 * sin(i * 0.54 + h * 29) + 0.076 * cos(i * 0.447 - h * 14)
    bot = -2.26 + 0.086 * cos(i * 0.27 + h * 12)
    return bot < a < top and 0.196 + 0.067 * sin(a * 15.2) < h < 0.725 + 0.037 * cos(a * 16) and j < 18


def heat_tint(a, p):
    hot = bell(a, -1.27, 0.765) * bell(p, 0.388, 0.47)
    stains = 0.176 * sat(-cos(a)) + 0.14 * abs(sin(a * 74.49 - p * 0.481)) * bell(p, 0.302, 0.366)
    scorch = bell(a, 1.052, 0.393) * bell(p, 0.413, 0.385)
    return sat(1 - 0.916 * hot - stains - 0.739 * scorch)


for i in range(-43, 43):
    a = i * 2 * pi / 86
    for j in range(len(profile) - 1):
        if exposed(i, j):
            continue
        h, r = profile[j]
        brushed = j >= 19
        color = steel if brushed else enamel if 9 <= j <= 10 else red * 0.843
        if j >= 23:
            color = iron
        if j in (4, 17):
            color = color * 0.79
        vertices = [cowl_skin(i, j), cowl_skin(i + 1, j), cowl_skin(i + 1, j + 1), cowl_skin(i, j + 1)]
        tints = [
            mix(soot, color, heat_tint(a + (k in [1, 2]) * 0.073, h)) * uniform(0.946, 1.0)
            for k in range(4)
        ]
        face(vertices, tints, "Steel" if brushed else "Paint", True, "cylinder")
        for k, (u, v) in enumerate([(0, -1), (1, 0), (0, 1), (-1, 0)]):
            if j < 1 or j > 19 or not exposed(i + u, j + v):
                continue
            p, q = vertices[k], vertices[(k + 1) % 4]
            d = V((sin(a), uniform(-0.741, 0.122), cos(a)))
            t = (
                p.lerp(q, 0.334)
                + d * uniform(0.011, 0.084)
                + V((0.022, uniform(-0.058, 0.064), uniform(-0.047, 0.063)))
            )
            t2 = p.lerp(q, 0.768) + d * uniform(0.019, 0.083)
            face([p, q, t2, t], [iron, steel, alloy, steel], "Steel")
            tube(t, t2, 0.0037, alloy, 4)

    for j in [2, 18]:
        if i % 2:
            continue
        h, r = profile[j]
        p = shield(a, h, r)
        q = shield(a, h, r, 0.008)
        tube(p, q, 0.0095, steel if j == 2 else alloy, 6, "Steel", True)

spindle(center, axis, [(0.337, 0.561), (0.573, 0.599)], black, 42, "Matte")
spindle(center, axis, [(0.323, 0.646), (0.379, 0.622)], soot, 45, "Steel")
for i in range(9):
    a = i * 2 * pi / 9
    n = V((sin(a), 0, cos(a)))
    tangent = V((cos(a), 0, -sin(a)))
    pos = V((0, -3.127, -0.013))
    spindle(
        pos,
        n,
        [(0.122, 0.089), (0.231, 0.111), (0.391, 0.102), (0.443, 0.121), (0.537, 0.108)],
        iron * 0.534,
        9,
    )
    for j in range(10):
        radial = 0.229 + j * 0.027
        spindle(pos, n, [(radial, 0.126), (radial + 0.011, 0.126)], steel * 0.505, 9, "Steel", False)
    for s in [-1, 1]:
        tangent_arm = s * tangent
        start = pos + n * 0.172 + tangent_arm * 0.029
        end = pos + n * 0.489 + tangent_arm * 0.081
        tube(start + axis * 0.109, end + axis * 0.095, 0.012, alloy * 0.755, 6)
        spindle(end, axis, [(-0.052, 0.055), (0.044, 0.058), (0.087, 0.044)], iron, 7)
        elbow = pos + n * 0.533 + tangent_arm * 0.067
        harness(
            [
                elbow,
                elbow + n * 0.037 + tangent_arm * 0.062,
                elbow + n * 0.039 + tangent_arm * 0.104 - axis * 0.074,
                pos + n * 0.605 - axis * 0.244,
            ],
            0.033,
            steel * 0.515,
            7,
        )
        harness(
            [
                elbow,
                elbow + axis * 0.069 + n * 0.028,
                elbow + axis * 0.128 + tangent_arm * 0.045,
                start + axis * 0.127,
            ],
            0.006,
            wire * 0.65,
            5,
        )
for h, r, col in [(0.663, 0.582, iron), (0.114, 0.648, iron), (0.253, 0.59, steel * 0.71)]:
    points = [shield(-2.677 + i * 0.054, h, r) for i in range(46)]
    harness(points, 0.022, col, 7)
for j in range(7):
    a = -1.21 - j * 0.146
    points = [
        V(
            (
                sin(a) * (0.633 + 0.054 * sin(u * 5)),
                -2.37 - u * 0.629,
                cos(a) * 0.604 - 0.051 + sin(u * 11 + j) * 0.061,
            )
        )
        for u in [k / 13 for k in range(14)]
    ]
    harness(points, uniform(0.007, 0.019), choose((wire * 0.551, steel * 0.67, rubber)), 6)
for i in range(189):
    a = uniform(-pi, pi)
    j = random.randrange(2, 17)
    if exposed(int(a * 86 / (2 * pi)), j):
        continue
    h, r = profile[j]
    length = uniform(0.011, 0.064)
    if j in (1, 3, 5):
        length *= 1.67
    upper = shield(a, h, r, 0.004)
    lower = shield(a + uniform(0.003, 0.013), h, r, 0.004)
    tip = shield(a + uniform(0.002, 0.021), h + length, r, 0.001)
    face([upper, lower, tip], choose((steel, soot, iron, wine)), "Steel")

# An eccentric hub and a twisted, broad-chord two-blade aluminum propeller.
hub = (0, -3.217, -0.015)
spindle(hub, axis, [(0, 0.173), (0.059, 0.221), (0.111, 0.219), (0.142, 0.161), (0.287, 0.147)], iron, 23)
spindle(hub, axis, [(0.209, 0.149), (0.225, 0.154), (0.249, 0.153)], alloy * 0.74, 23)
spindle(
    hub,
    axis,
    [(0.278, 0.141), (0.317, 0.144), (0.373, 0.129), (0.436, 0.097), (0.472, 0.057), (0.489, 0.014)],
    steel * 0.632,
    26,
)
for k in range(14):
    a = pi * k / 7
    p = V(hub) + V((sin(a) * 0.189, -0.101, cos(a) * 0.189))
    flange(p, p + axis * 0.039, 0.015, steel * 0.816, 6)
for s in [-1, 1]:
    frame = plane @ tform((0, -3.463, -0.016), (0, 0.735 + (s + 1) * pi * 0.5, 0))
    spindle(
        (0, 0, 0),
        (0, 0, 1),
        [(0.092, 0.072), (0.161, 0.077), (0.188, 0.074), (0.23, 0.059)],
        steel * 0.619,
        15,
    )
    spindle((0, 0, 0), (0, 0, 1), [(0.169, 0.081), (0.182, 0.085)], alloy, 15)
    prev = None
    for k in range(27):
        t = k / 26
        distance = 0.187 + t * 1.104
        chord = (0.056 + 0.043 * sin(pi * (t + 0.046)) ** 0.625 if t < 0.949 else 0.051) * (
            1 - 0.58 * sat((t - 0.922) / 0.078)
        )
        if s < 0:
            depth = -0.028 + 0.276 * sat((t - 0.632) / 0.334) ** 1.8
            depth += 0.014 * t
            shift = -0.142 * sat((t - 0.640) / 0.36) ** 1.42
            twist = 0.511 - t * 0.356 - 0.729 * sat((t - 0.541) / 0.377)
        else:
            depth = -0.017 + 0.572 * sat((t - 0.439) / 0.561) ** 1.126
            distance -= 0.484 * sat((t - 0.449) / 0.55) ** 1.142
            shift = 0.217 * sat((t - 0.48) / 0.52) ** 1.272
            twist = 0.47 - t * 0.61 + 0.259 * sat((t - 0.541) / 0.441)
        section = []
        for j in range(12):
            a = 2 * pi * j / 12
            span = cos(a) * chord
            thickness = (0.0131 + 0.021 * (1 - t) ** 4) * sin(a)
            section.append(
                (
                    shift + span * cos(twist) - thickness * sin(twist),
                    depth + span * sin(twist) + thickness * cos(twist),
                    distance,
                )
            )
        if prev:
            for j in range(12):
                c = amber * 0.747 if t > 0.866 else enamel * 0.788 if 0.806 < t < 0.839 else rgb("222629")
                if j in (0, 11):
                    c = mix(c, steel, uniform(0.35, 0.79))
                face([prev[j - 1], prev[j], section[j], section[j - 1]], c, "Paint", True)
        prev = section
    face(section, steel)
    frame = plane
    path = [
        (s * 0.405, -2.712, -0.438),
        (s * 0.537, -2.419, -0.583),
        (s * 0.601, -2.297, -0.601),
        (s * 0.687, -2.187, -0.602),
        (s * 0.831, -1.989, -0.64),
    ]
    harness(path, 0.072, iron * 0.583, 12)
    a, b = map(V, path[-2:])
    flange(b - (b - a) * 0.27, b, 0.084, steel * 0.54, 13)
    tube(b, b + (b - a) * 0.008, 0.055, black, 13, "Matte", True)


def airfoil(u):
    return 0.5 * (0.2969 * math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u**3 - 0.1029 * u**4)


def snowcap(map_point, start, end, depth, segments):
    prev = None
    for i in range(segments + 1):
        t = i / segments
        u = start + t * (end - start)
        d = min(t * 8, (1 - t) * 7, 1.0)
        span = uniform(0.66, 1.14) * d * depth
        pts = []
        for j in range(7):
            s = j / 6
            q = 0.328 + (s - 0.5) * span
            pt = V(map_point(u, q))
            pt.z += 0.002 + sin(pi * s) * uniform(0.012, 0.039) * d
            pts.append(pt)
        if prev:
            bridge(prev, pts, snow * uniform(0.93, 1), "Snow", True, False)
        prev = pts


def wing(s, lo, hi, detached=False):
    global frame
    if detached:
        frame = tform((1.815, 0.446, 0.395), (-0.086, 0.052, -0.276))

    def point(x, u, v=1):
        offset = max(0, x - 5.803)
        tip = max(0, x - 6.636)
        width = 1.96 - 0.032 * x - 0.157 * offset - 0.44 * tip
        y = -1.452 + 0.017 * x + 0.103 * offset + 0.23 * tip + width * u
        thickness = (0.012 + airfoil(u) * width * 0.996) * v
        arch = 0.034 * sin(u * pi) - 0.077 * u
        lateral = x - lo if detached else x
        if detached:
            z = -0.062 + 0.144 * sat((3.192 - x) / 0.714) ** 1.18
            y += 0.818
            z += 0.163 * bell(x, 3.212, 0.383) * (0.5 - u)
            z -= 0.036 * sin(x * 4 + u)
            z = max(z, -0.135)
        elif s < 0:
            # The outer spar has failed. Its outboard length bends aft and rotates
            # around the buckled leading edge. The flap is partly detached.
            distance = max(0, x - 4.448 - 0.299 * u)
            fold = 0.528 - 0.052 * cos(2.441 * u)
            twist = sat((x - 4.51) / 1.92)
            lateral -= (1 - cos(fold)) * distance
            y += 0.128 * distance
            z = 0.863 + 0.027 * x - sin(fold) * distance
            z -= 0.486 * twist * (u - 0.365)
            z -= max(0, u - 0.742) ** 1.193 * (0.469 + 0.83 * sat((x - 4.81) / 0.392))
            z += 0.071 * bell(x, 4.74, 0.216) * sin(x * 20 + u * 13)
            z -= 0.171 * bell(x, 5.083, 0.612) * bell(u, 0.088, 0.206)
            z += 0.163 * bell(x, 5.049, 0.472) * bell(u, 0.414, 0.184)
            y += 0.182 * bell(x, 5.019, 0.531) * bell(u, 0.031, 0.118)
        else:
            z = 0.863 + 0.036 * x - 0.246 * max(0, x - 1.566)
            z += 0.055 * bell(x, 2.255, 0.271) * sin(17 * x + u * 16)
            z -= 0.27 * max(0, x - 1.481) * (u - 0.301)
        return V((s * lateral, y, z + thickness + arch))

    chord = [
        0,
        0.021,
        0.046,
        0.076,
        0.098,
        0.139,
        0.181,
        0.217,
        0.264,
        0.338,
        0.413,
        0.46,
        0.56,
        0.676,
        0.736,
        0.759,
        0.793,
        0.917,
        1,
    ]
    xs = sorted(
        set(
            [lo, hi]
            + [q * 0.217 for q in range(1, 34) if lo < q * 0.217 < hi]
            + [
                q
                for q in [1.319, 1.379, 1.52, 5.192, 5.249, 5.372, 5.478, 5.582, 5.722, 6.184, 6.269, 6.635]
                if lo < q < hi
            ]
            + [4.238 + i * 0.071 for i in range(22) if s < 0]
        )
    )

    def ripped(x, u):
        if s > 0:
            return False
        return 4.452 + 0.059 * cos(u * 42) + 0.023 * sin(45 * x) < x < 5.619 - 0.058 * cos(
            u * 54
        ) and u < 0.211 + 0.059 * cos(x * 47) + 0.041 * sin(x * 19)

    def color(x, u, v):
        col = (
            red
            if x > 6.269 or 5.722 < x < 6.184 or 1.378 < x <= 1.52
            else navy
            if 5.372 < x <= 5.478 or 0.735 < u < 0.74
            else enamel
        )
        if u < 0.05:
            col = iron
        heat = 1 if s < 0 else 0.588 + 0.412 * sat(abs(x - 2.452) / 0.484)
        damage = bell(x, 5.075, 0.774) * bell(u, 0.146, 0.224) if s < 0 else bell(x, 2.456, 0.679) * 0.625
        return mix(soot, col, 0.98 - 0.66 * damage) * heat * uniform(0.957, 0.998) * (0.788 if v < 0 else 1)

    prev = None
    for k, x in enumerate(xs):
        torn = x == lo if detached else x == hi and s > 0
        ring = []
        for v in [1, -1]:
            for u in chord[::v]:
                p = point(x, u, v)
                if torn:
                    p.x += uniform(-0.153, 0.167)
                    p.z += uniform(-0.099, 0.076)
                ring.append(p)
        if not prev and not torn:
            face(ring, navy)
        if prev:
            for i, p in enumerate(ring):
                u = chord[i] if i < len(chord) else chord[len(ring) - i - 1]
                upper = 1 if i < len(chord) else -1
                if ripped(x, u):
                    continue
                pts = [prev[i - 1], prev[i], ring[i], ring[i - 1]]
                shade = color(x, u, upper)
                face(pts[::-s], shade, "Paint", True, "wing")
                if s < 0 and 4.36 < x < 5.916 and u < 0.33:
                    border = [
                        ripped(xs[k - 1], u),
                        ripped(x, u + 0.052),
                        ripped(xs[min(k + 1, len(xs) - 1)], u),
                        ripped(x, max(0, u - 0.052)),
                    ]
                    for j, fold in enumerate(border):
                        if not fold:
                            continue
                        a, b = pts[j], pts[(j + 1) % 4]
                        d = V(
                            (uniform(-0.053, 0.051), uniform(-0.098, 0.036), upper * uniform(-0.061, 0.124))
                        )
                        t = a.lerp(b, 0.48) + d
                        face([a, b, t], [shade, steel, alloy], "Steel")
                        tube(b, t, 0.0025, alloy, 4)
        prev = ring
    if not torn:
        face(prev, red)

    for u in [0.077, 0.703, 0.748]:
        for v in [1, -1]:
            sections = [[], []]
            for x in xs:
                if ripped(x, u):
                    continue
                sections[int(s < 0 and u < 0.4 and x > 5.082)].append(point(x, u, v))
            for section in sections:
                if section:
                    harness(section, 0.0065, iron, 4)
    for x in xs[1:-1:4]:
        for v in [1, -1]:
            points = [point(x, u, v) for u in chord[:-1] if not ripped(x, u)]
            harness(points, 0.0033, steel, 4)
        for u in [0.773, 0.844]:
            p = point(x, u, -1)
            tube(p, p - V((0, 0, 0.066)), 0.019, steel, 5)
        tube(point(x, 0.773, -1) - V((0, 0, 0.059)), point(x, 0.844, -1) - V((0, 0, 0.059)), 0.016, iron, 5)
        for u in [0.118, 0.259, 0.53, 0.836, 0.916]:
            if ripped(x, u):
                continue
            p = point(x + 0.016, u, 1)
            tube(p, p + V((0, 0, 0.007)), 0.007, steel, 5, "Steel", True)
    for i in range(int((hi - lo) * 18)):
        x = uniform(lo + 0.041, hi - 0.046)
        u = uniform(0.099, 0.943)
        if ripped(x, u):
            continue
        v = 1 if detached or i % 3 else -1

        def mark(a, b, v=v):
            return point(a, b, v) + V((0, 0, 0.005 * v))

        face(
            [mark(x, u), mark(x + uniform(0.005, 0.012), u), mark(x - 0.018, u - 0.051)],
            choose((iron, steel, alloy)),
            "Steel",
        )
    for i in range(int((hi - lo) * 3)):
        x = uniform(lo + 0.047, hi - 0.053)
        u = uniform(0.057, 0.606)
        if ripped(x, u):
            continue
        snowcap(
            lambda k, q, u=u: point(k, q + u - 0.22),
            x - 0.044,
            min(hi, x + uniform(0.12, 0.51)),
            uniform(0.052, 0.201),
            6,
        )
    if s < 0:
        snowcap(point, lo + 0.061, 4.435, 0.528, 39)
        snowcap(point, 5.681, hi - 0.061, 0.361, 16)
    else:
        snowcap(point, lo + 0.061, hi - 0.065, 0.526, max(8, int((hi - lo) * 8)))

    if hi > 6.75:
        p = point(hi, 0.365)
        tube(p, p + V((0.067 * s, 0, 0)), 0.051, red if s < 0 else rgb("23786e"), 10, "Glass", True)
    if s < 0:
        # Corrugated core, deformed leading-edge ribs and a severed pitot hose.
        for i in range(6):
            x = 4.484 + i * 0.221
            points = []
            for j in range(15):
                a = pi * j / 14
                u = 0.268 - 0.23 * sin(a)
                p = point(x, u, 0.758 * cos(a))
                p.y += (0.016 + 0.101 * bell(x, 5.101, 0.223)) * sin(a)
                points.append(p)
            harness(points, 0.022, alloy * 0.745, 5)
            harness([p + V((0.057, 0, 0)) for p in points], 0.0061, steel, 5)
            bridge(points, [p + V((0.057, 0, 0)) for p in points], steel * 0.608, "Steel", False, False)
        for u, v, r in [
            (0.108, 0.347, 0.012),
            (0.137, -0.312, 0.015),
            (0.206, 0, 0.034),
            (0.291, 0.206, 0.014),
        ]:
            points = [point(4.414 + i * 0.071, u, v) for i in range(20)]
            harness(points, r, iron, 6)
        for j in range(4):
            a = point(4.582 + 0.086 * j, 0.111, 0.114)
            b = point(5.481 + 0.036 * j, 0.077, -0.056)
            points = [
                a.lerp(b, k / 11)
                + V(
                    (
                        0.016 * sin(k * 0.317),
                        -0.092 * sin(k * pi / 11),
                        -(0.157 + 0.046 * j) * sin(k * pi / 11),
                    )
                )
                for k in range(12)
            ]
            harness(points, 0.006, choose((rubber, wire, steel)), 5)
        for x in (1.153, 1.285):
            p = point(x, 0.021, 0)
            tube(p + V((0, 0.045, 0)), p + V((0, -0.041, 0)), 0.076, iron, 12, "Steel", True)
            tube(p + V((0, -0.04, 0)), p + V((0, -0.054, 0)), 0.062, frost * 0.676, 12, "Glass", True)
        # Trailing-edge flap guides and hinge plates.
        for x in (1.24, 2.98, 3.832, 4.201, 4.581, 5.018, 6.319):
            a = point(x, 0.725, -1)
            b = point(x, 0.815, -1)
            harness([a, a + V((0, 0, -0.061)), b + V((0, 0, -0.046)), b], 0.014, iron, 6)
            tube(a + V((-0.069, 0, -0.044)), a + V((0.069, 0, -0.044)), 0.025, alloy, 8, "Steel", True)
    else:
        x = lo if detached else hi
        sign = -1 if detached else 1
        for u in [0.14, 0.465, 0.59, 0.83]:
            p = point(x, u, 0)
            length = uniform(0.241, 0.613)
            v = V((length * sign, 0, -0.051))
            for dz in [-0.052, 0.052]:
                q = p + V((0, 0, dz))
                tube(q - V((0.277 * sign, 0, 0)), q + v, 0.022, steel, 5, "Steel", True)
            face(
                [
                    p + V((0, 0, 0.05)),
                    p + v + V((0, 0, 0.05)),
                    p + v - V((0, 0, 0.05)),
                    p - V((0, 0, 0.05)),
                ],
                iron,
                "Steel",
            )
        for i in range(9):
            p = point(x, uniform(0.106, 0.77), 0)
            length = uniform(0.314, 0.862)
            sweep = uniform(-0.281, 0.205)
            cable = []
            for j in range(9):
                t = j / 8
                q = p + V((sign * (0.241 * sin(2.74 * t) + 0.062 * t), sweep * t, -length * t * t))
                if detached:
                    q.z = max(q.z, -0.313)
                cable.append(q)
            harness(cable, uniform(0.005, 0.011), choose((iron, wire, red)), 5)
    frame = plane


wing(-1, 0, 7.024)
wing(1, 0, 2.432)
wing(1, 2.486, 7.024, True)
for s in [-1, 1]:
    for y in [-0.98, 0.081]:
        a = (s * 0.672, -1.392, -0.428)
        b = (s * 3.656, y, 0.876) if s < 0 else (s * 2.558, y - 0.633, -0.72)
        elbow = V(a).lerp(V(b), 0.72)
        if s > 0:
            elbow.y -= 0.198
            elbow.z += 0.172
        harness([a, elbow, b], 0.038, alloy * 0.832, 9)
        flange(a, V(a).lerp(elbow, 0.136), 0.052, iron, 8)
        flange(b, V(b).lerp(elbow, 0.187), 0.045, steel, 8)
        tube(a, V(a) + V((0, 0.142, 0)), 0.061, steel, 10, "Steel", True)
    if s < 0:
        for x in [2.102, 2.631]:
            t = (x - 0.672) / (3.656 - 0.672)
            a = (-x, mix(-1.392, -0.98, t), mix(-0.428, 0.876, t))
            b = (-x, -0.947, 0.851)
            tube(a, b, 0.027, alloy)
            flange(a, V(a).lerp(V(b), 0.13), 0.04, steel, 7)
        line([(-2.088, -0.686, 0.192), (-2.096, 0.126, 0.851)], 0.025, steel)
    tube((s * 0.219, -0.601, 0.921), (s * 0.219, -0.729, 1.101), 0.018, iron)
    if s < 0:
        harness(
            [
                (s * 0.219, -0.723, 1.07),
                (s * 0.151, 0.054, 0.991),
                (s * 0.058, 0.628, 1.106),
                (0.012, 1.271, 1.224),
            ],
            0.005,
            black,
            5,
        )

# Dorsal fin and tailplane. Cut metal channels define the control surfaces.
fin = [
    (3.594, 0.413),
    (4.05, 0.572),
    (4.267, 0.718),
    (4.56, 1.386),
    (4.718, 1.737),
    (4.878, 1.827),
    (5.40, 1.818),
    (5.636, 1.746),
    (5.781, 1.55),
    (5.863, 1.183),
    (5.857, 0.134),
    (5.697, -0.013),
    (5.053, 0.063),
    (4.937, 0.38),
]
sections = []
for s in [-1, 1]:
    profile = [(s * 0.059, y, z) for y, z in fin]
    face(profile[::s], red)
    sections.append(profile)
    for t, col in [(0, enamel), (0.26, navy)]:
        face(
            [
                (s * 0.062, 4.538 - t * 0.38, 1.293 - t),
                (s * 0.062, 5.822, 1.069 - t),
                (s * 0.062, 5.845, 0.932 - t),
                (s * 0.062, 4.476 - t * 0.36, 1.143 - t),
            ],
            col,
        )
    line([(s * 0.066, 5.411, 1.816), (s * 0.066, 5.302, 0.649), (s * 0.066, 5.29, 0.307)], 0.012, wine)
    for j in range(5):
        y = 5.253 - j * 0.026
        z = 1.392 + j * 0.047
        face(
            [
                (s * 0.068, y - 0.19 + j * 0.044, z),
                (s * 0.068, y + 0.163 - j * 0.032, z),
                (s * 0.068, y + 0.142 - j * 0.032, z + 0.029),
                (s * 0.068, y - 0.159 + j * 0.045, z + 0.029),
            ],
            enamel,
        )
    if s == 1:
        line([(0, 4.823, 1.81), (0, 5.478, 1.812)], 0.047, snow, 6, "Snow")
    loop_pts = [
        (s * x, y, 0.316)
        for x, y in [
            (0.014, 4.168),
            (0.596, 4.283),
            (1.986, 4.675),
            (2.103, 4.793),
            (2.117, 5.048),
            (2.022, 5.587),
            (1.918, 5.653),
            (0.013, 5.655),
        ]
    ]
    low = [(x, y, z - 0.108) for x, y, z in loop_pts]
    bridge(loop_pts, low, red)
    face(loop_pts, enamel)
    face(low, red)
    for x, w, col in [(1.43, 0.114, red), (1.681, 0.262, red)]:
        face(
            [
                (s * x, 4.679, 0.328),
                (s * (x + w), 4.721, 0.328),
                (s * (x + w), 5.621, 0.328),
                (s * x, 5.635, 0.328),
            ],
            col,
        )
    tube((0.102 * s, 5.239, 0.318), (2.037 * s, 5.239, 0.318), 0.012, iron)
    tube((0.174 * s, 4.506, 0.081), (1.648 * s, 4.987, 0.266), 0.022, alloy)
    tube((0.175 * s, 4.739, 0.688), (1.316 * s, 4.974, 0.318), 0.011, steel)
    snowcap(lambda x, u, s=s: V((s * x, 4.334 + x * 0.172 + u, 0.317)), 0.29, 1.66, 0.475, 14)

bridge(sections[0], sections[1], red)
spindle((0, 4.891, 1.821), (0, 0, 1), [(0, 0.051), (0.096, 0.057), (0.114, 0.034)], red, 12, "Glass")
harness([(0.012, 0.224, 1.035), (0.012, 1.271, 1.224), (0.012, 4.847, 1.794)], 0.005, black, 4)
tube((0, 4.567, 0.18), (0, 4.881, -0.279), 0.047, iron)
spindle(
    (0, 4.979, -0.299),
    (1, 0, 0),
    [(-0.075, 0.118), (-0.039, 0.182), (0.042, 0.182), (0.075, 0.118)],
    rubber,
    14,
    "Matte",
)
spindle((0, 4.979, -0.299), (1, 0, 0), [(-0.081, 0.096), (0.081, 0.096)], alloy, 14)

# Rudder hinges, elevator horns, a bent tail spring and cargo tie-down fittings.
for s in (-1, 1):
    for z in (0.611, 0.926, 1.248, 1.571):
        y = 5.3 + 0.077 * (z - 0.586)
        p = V((s * 0.066, y, z))
        box(p, (0.023, 0.066, 0.083), red * 0.67, 0.006)
        tube(p + V((0.009 * s, 0, -0.063)), p + V((0.009 * s, 0, 0.069)), 0.014, steel, 7, "Steel", True)
    for j in range(6):
        z = 0.509 + j * 0.181
        end = 5.821 - 0.239 * sat((z - 1.26) / 0.323)
        tube((s * 0.061, 5.413, z), (s * 0.061, end, z), 0.0034, wine, 4)
    for j in range(34):
        z = 0.609 + 0.032 * j
        y = 5.289 + 0.079 * (z - 0.586)
        tube((0.061 * s, y, z), (0.066 * s, y, z), 0.0058, steel, 4, "Steel", True)
    for y in [4.81, 5.234]:
        for j in range(13):
            x = s * (0.393 + 0.123 * j)
            p = V((x, y, 0.208))
            tube(p, p - V((0, 0, 0.006)), 0.006, iron, 4, "Steel", True)
    for x in (0.641, 1.237, 1.804):
        box((s * x, 5.237, 0.192), (0.082, 0.155, 0.027), red * 0.763, 0.006)
        flange((s * x - 0.066, 5.239, 0.176), (s * x + 0.066, 5.239, 0.176), 0.019, iron, 7)
    for y in (1.621, 3.982):
        p = side(s, y, 0.062, 0.012)
        flange(p, p + V((s * 0.022, 0, 0)), 0.052, steel, 10)
        harness(
            [
                p + V((s * 0.071 * cos(a), 0.033 * sin(a), 0))
                for a in [i * pi / 9 - pi / 2 for i in range(10)]
            ],
            0.007,
            alloy * 0.651,
            5,
        )
    for p0 in [3.863, 4.213]:
        contour = [side(s, y, z, 0.012) for y, z in bevel_loop(p0, p0 + 0.248, 0.242, 0.496, 0.043)]
        harness(contour + [contour[0]], 0.004, iron, 4)
        for j in range(5):
            y = p0 + 0.041 + j * 0.041
            tube(side(s, y, 0.27, 0.011), side(s, y, 0.27, 0.019), 0.005, alloy, 4, "Steel", True)
    for i in range(54):
        y, z = uniform(1.931, 4.923), uniform(0.098, 0.412)
        if z > 0.25 and y < 3.739:
            continue
        face(
            [
                side(s, y, z, 0.006),
                side(s, y + 0.008, z - 0.018, 0.007),
                side(s, y + 0.098, z - 0.005, 0.004),
            ],
            wine * 0.742,
            "Paint",
        )
    tube((s * 0.103, 4.801, 0.104), (s * 0.081, 4.936, -0.274), 0.019, iron, 6)
    tube((s * 0.047, 4.436, 0.029), (s * 0.081, 4.869, -0.142), 0.012, iron, 6)
    for k in range(4):
        a = k * pi * 0.5
        pos = V((s * 0.084, 4.979 + 0.057 * sin(a), -0.299 + 0.057 * cos(a)))
        tube(pos, pos + V((s * 0.012, 0, 0)), 0.012, iron, 6, "Steel", True)

# Chipped de-icing boots, wingtip maintenance covers and shear fasteners.
for s in [-1, 1]:
    for y in (-1.628, -0.238, 1.071, 1.882, 3.696):
        for j in range(13):
            angle = s * (0.493 + j * 0.162)
            tube(hull(y, angle, 0.002), hull(y, angle, 0.008), 0.0061, alloy * 0.72, 4, "Steel", True)
    for y, z in [(-1.553, -0.239), (0.475, -0.457), (0.799, -0.386), (1.949, 0.213)]:
        p = side(s, y, z, 0.015)
        flange(p, p + V((s * 0.011, 0, 0)), 0.042, iron, 10)
        q = p + V((s * 0.013, 0, 0))
        tube(q, q + V((s * 0.006, 0, 0)), 0.026, steel, 8, "Steel", True)
    for j in range(18):
        y = -0.053 + j * 0.049
        p = side(s, y, 0.139, 0.068)
        span = uniform(0.026, 0.08)
        bead = V((0, span, 0.014))
        dab = V((s * 0.038, 0.019, -0.02))
        face([p, p + bead, p + dab], snow * 0.94, "Snow")
        face([p + bead, p + dab, p + bead + dab * 0.733], frost, "Snow")
    # Meltwater at the frosted edges of the lower frame.
    for j in range(9):
        x = s * (0.081 + j * 0.049)
        p = V((x, -2.071 + 0.148 * abs(x), 0.515 - 0.061 * abs(x)))
        q = p + V((0, uniform(0.037, 0.061), uniform(0.011, 0.056)))
        end = p + V((s * uniform(0.041, 0.078), 0.006, -0.007))
        face([p, q, end], frost * 0.772, "Snow")

# Long tapered rip in the tail skin. The fold around it is exposed aluminum.
for s in [-1, 1]:
    y0 = 1.591 if s < 0 else 2.766
    y1 = y0 + 0.772
    previous = None
    for j in range(19):
        t = j / 18
        y = mix(y0, y1, t)
        z = -0.141 + 0.236 * t + 0.021 * sin(12 * t)
        d = uniform(0.028, 0.076) * sin(t * pi)
        d2 = uniform(0.022, 0.084) * sin(t * pi)
        crease = [
            side(s, y, z - d, 0.009),
            side(s, y, z + d, 0.011),
            side(s, y, z + d * 1.075, 0.014 + d2),
            side(s, y, z + d * 1.533, 0.007),
        ]
        if previous:
            for k, color in enumerate([black, steel * 0.688, red * 0.75]):
                face(
                    [previous[k], previous[k + 1], crease[k + 1], crease[k]],
                    color,
                    "Steel" if k == 1 else "Matte",
                )
        previous = crease

# A pitted access plate and pipes below the engine. These details are visible
# from the cargo recovery camera.
for s in [-1, 1]:
    for k in range(3):
        t = k / 2
        start = side(s, -1.805, -0.131 - t * 0.091, 0.026)
        mid = side(s, -1.939, -0.184 - t * 0.1, 0.144)
        socket_joint = side(s, -2.284, -0.366 - t * 0.077, 0.065)
        harness([start, mid, socket_joint], 0.014, choose((iron, steel, wire)), 6)
        flange(start, start.lerp(mid, 0.166), 0.021, alloy, 7)
        flange(socket_joint, socket_joint.lerp(mid, 0.085), 0.024, alloy, 7)
    for i in range(15):
        y = -2.29 + 0.033 * i
        p = side(s, y, 0.158, 0.012)
        tube(p, p + V((s * 0.012, 0, 0)), 0.005, alloy, 5, "Steel", True)
    for j in range(20):
        y = -0.7 + j * 0.169
        a = 0.046 * sin(y * 2.81) + uniform(0.014, 0.188)
        p = hull(y, s * a, 0.006)
        q = hull(y + 0.159, s * (a + 0.013), 0.004)
        r = hull(y + 0.091, s * (a - 0.041), 0.017)
        face([p, q, r], snow * 0.964, "Snow")


# Folded oleo legs and bush tires, including compression rings and brake lines.
frame = Matrix.Identity(4)
for s in [-1, 1]:
    mount = plane @ V((s * 0.437, -1.537, -0.434))
    if s < 0:
        center = V((-1.367, -1.448, 0.329))
        direction = V((-0.539, 0.308, 0.782)).normalized()
    else:
        center = V((1.554, -0.849, 0.224))
        direction = V((0.169, -0.209, 0.952)).normalized()
    axis_u = direction.orthogonal().normalized()
    axis_v = direction.cross(axis_u)
    pivot = center - direction * 0.153
    stop = mount.lerp(pivot, 0.479) + V((0, -0.071, 0.024))
    harness([mount, stop, pivot], 0.067, iron, 9)
    flange(mount, stop, 0.092, alloy * 0.823, 11)
    for j in range(5):
        pos = mix(0.503, 0.744, j / 4)
        a = mount.lerp(pivot, pos)
        b = mount.lerp(pivot, pos + 0.023)
        flange(a, b, 0.077, iron, 8)
    flange(pivot, mount.lerp(pivot, 0.797), 0.084, steel, 10)
    second = plane @ V((s * 0.49, -0.611, -0.622))
    harness([second, second.lerp(pivot, 0.577) + V((0, 0, -0.05)), pivot], 0.037, steel, 8)
    flange(second, second.lerp(pivot, 0.134), 0.049, iron)
    flange(pivot, pivot.lerp(second, 0.201), 0.049, alloy)
    for j in (-1, 1):
        u = axis_u * 0.047 * j
        a = mount.lerp(stop, 0.114)
        b = stop.lerp(pivot, 0.292)
        harness([a + u, b + u + V((0.036, 0, -0.141)), pivot], 0.017, steel, 6)
    profile = [
        (-0.151, 0.177),
        (-0.162, 0.269),
        (-0.141, 0.332),
        (-0.105, 0.391),
        (-0.073, 0.405),
        (-0.031, 0.411),
        (0.037, 0.411),
        (0.096, 0.402),
        (0.139, 0.361),
        (0.158, 0.31),
        (0.162, 0.236),
        (0.148, 0.211),
    ]
    spindle(center, direction, profile, rubber, 32, "Matte")
    for k in [-0.075, -0.028, 0.014, 0.068]:
        radius = 0.413 - 0.054 * abs(k)
        spindle(center, direction, [(k - 0.006, radius), (k + 0.004, radius)], black, 26, "Matte", False)
    for k in range(32):
        a = k * pi / 16
        for j in (-1, 1):
            point = center + direction * 0.084 * j + 0.395 * (axis_u * cos(a) + axis_v * sin(a))
            tube(point, point + direction * 0.028 * j, 0.0095, black, 4, "Matte")
    spindle(
        center,
        direction,
        [
            (-0.167, 0.177),
            (0.148, 0.211),
            (0.175, 0.202),
            (0.178, 0.187),
            (0.154, 0.167),
            (0.151, 0.124),
            (0.164, 0.071),
        ],
        steel,
        26,
    )
    spindle(center, direction, [(0.159, 0.071), (0.179, 0.082), (0.216, 0.069), (0.226, 0.046)], iron, 13)
    spindle(center, direction, [(0.226, 0.033), (0.247, 0.029)], alloy * 0.773, 6)
    line(
        [mount, mount.lerp(center, 0.43) + V((0, -0.122, -0.179)), center + direction * 0.199],
        0.012,
        rubber,
        5,
    )
    for j in range(8):
        a = 2 * j * pi / 8
        unit = axis_u * cos(a) + axis_v * sin(a)
        pos = center + direction * 0.149 + 0.112 * unit
        flange(pos, pos + direction * 0.019, 0.025, iron, 7)
        tube(pos + direction * 0.019, pos + direction * 0.033, 0.012, alloy * 0.711, 6, "Steel", True)
        a += pi / 8
        p = center + direction * 0.153 + (axis_u * cos(a) + axis_v * sin(a)) * 0.149
        tube(p, p + direction * 0.004, 0.024, black, 9, "Matte", True)
    harness(
        [
            mount - V((0, 0.064, 0)),
            mount.lerp(pivot, 0.276) - V((0, 0.099, 0.129)),
            pivot + V((0.021, 0.17, 0.081)),
            pivot - 0.033 * direction,
        ],
        0.008,
        black,
        5,
    )


def bank(x, y, length, width, height, yaw, color, segments=14):
    global frame
    frame = tform((x, y, 0.006), (0, 0, yaw))
    previous = None
    for j in range(segments + 1):
        u = j / segments
        falloff = sin(pi * u) ** 0.55
        lift = height * falloff * uniform(0.76, 1.071)
        ring = []
        for i in range(9):
            v = i / 8
            h = (0.5 - 0.5 * cos(tau * v)) ** 0.655 * lift * uniform(0.713, 1.15)
            middle = 0.109 * sin(10 * u) + 0.083 * cos(5 * u)
            ring.append(
                ((u - 0.5) * length, (v - 0.5 + middle) * width * falloff * uniform(0.741, 1.33), h - 0.006)
            )
        if previous:
            for i in range(8):
                tint = mix(frost, color, uniform(0.727, 0.977))
                shade = [0.69, 0.887, 0.996, 1, 1, 0.95, 0.827, 0.683]
                face([previous[i], ring[i], ring[i + 1], previous[i + 1]], tint * shade[i], "Snow", True)
        previous = ring
    frame = Matrix.Identity(4)


# Snow is piled in front of contact points and swept into low ridges by the skid.
for s in [-1, 1]:
    bank(0.691 * s, -2.847, 2.722, 0.644, 0.207, s * 1.452, snow, 22)
    bank(1.517 * s, -1.784, 1.109, 0.544, 0.184, -0.81 * s, snow)
    bank(1.544 * s, 0.124, 2.578, 0.436, 0.076, 1.498 * s, snow)
    bank(0.496 * s, 0.661, 3.11, 0.71, 0.107, 1.551 * s, frost)
    for j in range(6):
        bank(
            s * uniform(1.092, 1.88),
            uniform(-1.98, 4.498),
            uniform(0.421, 2.754),
            uniform(0.12, 0.353),
            uniform(0.033, 0.109),
            uniform(1.456, 1.612),
            choose((snow, frost)),
            7,
        )
bank(0.071, -3.761, 1.904, 0.602, 0.249, 0.088, snow, 21)
bank(2.737, 0.772, 2.617, 0.478, 0.212, -0.224, snow)
bank(4.846, -0.899, 3.269, 0.482, 0.17, -0.27, snow)
bank(5.627, 0.299, 1.099, 0.458, 0.169, 0.284, snow)

# Deformed panels retain their shut lines, ribs and patches of primer.
for x, y, yaw, length, width in [
    (-1.551, -3.713, -0.388, 0.666, 0.399),
    (0.924, -4.291, 0.574, 0.446, 0.259),
    (2.267, -1.527, 0.351, 0.782, 0.464),
    (2.801, -2.103, 0.578, 0.457, 0.251),
    (3.875, -1.526, 0.278, 1.232, 0.29),
    (-1.018, -2.147, -0.393, 0.32, 0.25),
]:
    frame = tform((x, y, 0.021), (0, 0, yaw))
    previous = None
    for i in range(13):
        u = i / 12
        row = []
        for j in range(7):
            v = j / 6
            h = 0.049 * (0.99 + cos(7.62 * u + v * 2.91)) + 0.073 * abs(v - 0.23) * sat(
                0.36 + cos(3.721 * u)
            )
            edge = uniform(-0.064, 0.063) if j == 0 or i == 12 else 0
            p = V(((u - 0.5) * length + edge, (v - 0.5) * width + edge, h + uniform(-0.007, 0.014)))
            row.append(p)
        if previous:
            for j in range(6):
                col = red if i < 6 else enamel if i < 8 else wine
                if j == 0:
                    col = choose((steel, alloy, soot))
                    tube(previous[j], row[j], 0.0047, steel, 4)
                face(
                    [previous[j], row[j], row[j + 1], previous[j + 1]],
                    col * uniform(0.677, 0.969),
                    "Paint",
                    True,
                )
        previous = row
        if i % 2 == 0:
            tube(row[5], row[5] + V((0, 0, 0.006)), 0.006, steel, 4, "Steel", True)
    frame = Matrix.Identity(4)

# Slivers of plexiglass, fuel lines and bits of ice press into the snow.
for i in range(238):
    angle = uniform(-pi, pi)
    d = uniform(0.77, 2.66)
    x, y = d * cos(angle), -2.644 + d * sin(angle)
    frame = tform((x, y, 0.021), (0, 0, uniform(0, tau)))
    size = uniform(0.024, 0.134) ** 1.147
    glass = i % 7 == 0
    color = choose((alloy, steel, iron)) if glass else choose((frost, snow, rgb("8eaac0")))
    material = "Glass" if glass else "Snow"
    rim = [
        (size * cos(a), 0.641 * size * sin(a), uniform(-0.019, 0.011))
        for a in [0, 1.441, 2.771, 4.093, 5.021]
    ]
    top = V((size * 0.232, size * 0.114, size * uniform(0.236, 0.856)))
    for j in range(5):
        face([rim[j - 1], rim[j], top], [color * 0.733, color * 0.746, color], material)
for j in range(16):
    frame = tform((uniform(1.288, 3.468), uniform(-2.144, 0.144), 0.035), (0, 0.059, uniform(0, tau)))
    d = uniform(0.152, 0.872)
    if j % 4 == 0:
        cable = [(k * d / 11, sin(k * 0.637) * 0.04, 0.061 * abs(cos(k * 0.297))) for k in range(12)]
        harness(cable, 0.012, black, 5)
    else:
        p, q = V((-d * 0.5, 0, 0.011)), V((d * 0.5, 0, 0.037))
        bend = V((0.023, 0.041, 0.041))
        harness([p, bend, q], 0.023, choose((steel, iron, alloy)), 5)
        flange(q, q.lerp(bend, 0.187), 0.044, steel, 6)
frame = Matrix.Identity(4)

wreck = finish("wreck")
for ob in wreck:
    ob.hide_render = options.case
    ob.hide_set(options.case)

# Optional studio preview. The exported models contain no backdrop, cameras or light sources.
if options.preview:
    scene = bpy.context.scene
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, 0 if options.case else 0.018))
    ground = bpy.context.object
    mat = bpy.data.materials.new("Ice")
    mat.use_nodes = True
    mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.441, 0.569, 0.654, 1)
    ground.data.materials.append(mat)
    bpy.ops.object.light_add(type="SUN", location=(6, -7, 10))
    key = bpy.context.object
    key.rotation_euler = (V((0, 0, 0)) - key.location).to_track_quat("-Z", "Y").to_euler()
    key.data.energy = 3.4
    key.data.color = (1, 0.853, 0.684)
    key.data.angle = 0.108
    scene.world = bpy.data.worlds.new("Snow sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.67, 0.813, 1, 1)
    bpy.ops.object.camera_add(location=options.camera)
    scene.camera = bpy.context.object
    scene.camera.rotation_euler = (
        (V((0, 0, 1.4 if not options.case else 0.143)) - scene.camera.location)
        .to_track_quat("-Z", "Y")
        .to_euler()
    )
    scene.camera.data.lens = 40
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 4
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 800
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = options.preview
    bpy.ops.render.render(write_still=True)
    for obj in [ground, key, scene.camera]:
        bpy.data.objects.remove(obj, do_unlink=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "assets" / "blender" / "Wreck.blend"), compress=True)
