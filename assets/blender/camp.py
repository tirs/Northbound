"""Export the Glacial Lake shelter, unlit fire ring and salvageable driftwood.

blender -b --factory-startup --python assets/blender/camp.py
"""

import math
import random
from math import cos, pi, sin
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.noise import noise

ROOT = Path(__file__).resolve().parents[2]
TAU = 2 * pi
rng = random.Random(341)
uniform = rng.uniform
V = Vector
vertices, colours, polygons = [], [], []
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
rope, dry, dark, wood = "e4b276", "957252", "53372a", "bd9368"
iron, nylon, ash, snow = "262b2d", "383d39", "807773", "d2e0e4"


def vertex(p, colour, value=1):
    colours.append([value * (int(colour[i : i + 2], 16) / 255) ** 2.2 for i in [0, 2, 4]])
    vertices.append(V(p))
    return len(vertices) - 1


def connect(a, b, closed=True):
    for j in range(0 if closed else 1, len(a)):
        polygons.append((a[j - 1], a[j], b[j], b[j - 1]))


def tube(path, width, col, n=7, bark=False):
    points = [V(p) for p in path]
    sides = [uniform(0.54, 1.37) if bark else 1 for j in range(n)]
    rows = []
    last = None
    for i, point in enumerate(points):
        direction = (points[min(i + 1, len(points) - 1)] - points[max(0, i - 1)]).normalized()
        if last is None:
            last = V((0, 0, 1)) if abs(direction.z) < 0.88 else V((1, 0, 0))
        u = (last - direction * last.dot(direction)).normalized()
        v = direction.cross(u)
        last = u
        r = width[i] if isinstance(width, list) else width
        color = col[i] if isinstance(col, list) else col
        row = []
        for j in range(n):
            a = TAU * j / n
            p = point + (cos(a) * u + sin(a) * v) * r * (uniform(0.89, 1.1) if bark else 1)
            value = sides[j] * (uniform(0.61, 1.28) if bark else 1)
            row.append(vertex(p, color, value))
        if i:
            connect(rows[-1], row)
        rows.append(row)
    if bark and color != iron:
        for r, sign, center in [(rows[0], -1, points[0]), (rows[-1], 1, points[-1])]:
            cut = [vertex(center * 0.18 + vertices[idx] * 0.82, wood, uniform(0.63, 1.23)) for idx in r]
            connect(r[::sign], cut[::sign])
            polygons.append(cut[::sign])
    else:
        polygons.extend([rows[0][::-1], rows[-1]])


def branch(a, b, radius, col=dark, n=7, count=5, taper=0.63, variance=0.31):
    start, end = V(a), V(b)
    offset = radius * variance
    knots = [
        start.lerp(end, t / count) + V([uniform(-offset, offset) for j in range(3)]) for t in range(count + 1)
    ]
    knots[0], knots[-1] = start, end
    tube(knots, [radius * (1 - (1 - taper) * t / count) for t in range(count + 1)], col, n, True)


def angular(x, p):
    return math.copysign(abs(x) ** p, x)


def lump(center, radii, col, n=9, m=6, power=0.71, jitter=0.12):
    x, y, z = center
    w, d, h = radii
    prev = None
    for i in range(m):
        b = pi * (i / (m - 1) - 0.5)
        row = []
        for j in range(n):
            a = TAU * j / n
            u = w * angular(cos(a) * cos(b), power)
            v = d * angular(sin(a) * cos(b), power)
            p = V((x + u, y + v, z + h * angular(sin(b), power)))
            p += V((u, v, h)) * jitter * noise(p * 32)
            row.append(vertex(p, col, uniform(0.71, 1.32) * (0.86 + 0.25 * sin(b))))
        if i:
            connect(prev, row)
        prev = row


def export(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], polygons)
    mesh.update()
    shade = []
    bvh = BVHTree.FromPolygons(vertices, polygons)
    basis = [V((cos(j * 2.4), sin(j * 2.4), (j - 8) * 0.116)) for j in range(17)]
    for v in mesh.vertices:
        n = v.normal
        gain = 1.04
        for k in basis:
            d = (k + n * 1.31).normalized()
            _, _, _, dist = bvh.ray_cast(v.co + n * 0.002, d, 0.15)
            if dist is not None:
                gain -= (1 - dist / 0.15) * 0.051
        shade.extend([min(1, max(0, gain * x)) for x in colours[v.index]] + [1])
    attr = mesh.color_attributes.new(name="Pigment", type="BYTE_COLOR", domain="POINT")
    attr.data.foreach_set("color", shade)
    mesh.color_attributes.active_color = attr
    mat = bpy.data.materials.new(name + " cloth and bark")
    mat.use_nodes = True
    nt = mat.node_tree
    shader = nt.nodes.get("Principled BSDF")
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = attr.name
    vc.location = (-510, 260)
    nt.links.new(vc.outputs["Color"], shader.inputs["Base Color"])
    shader.inputs["Roughness"].default_value = 0.89
    mesh.materials.append(mat)
    for p in mesh.polygons:
        p.use_smooth = len(p.vertices) == 4
    mesh.calc_loop_triangles()
    print(name, len(mesh.loop_triangles), "triangles")
    bpy.ops.object.select_all(action="DESELECT")
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(ROOT / "public/models" / (name + ".glb")),
        use_selection=True,
        export_format="GLB",
        export_animations=False,
    )
    vertices.clear()
    colours.clear()
    polygons.clear()
    return obj


def sheet(s, u, v):
    """Tight corner ties, slack between lashings and folds drawn into the ridge."""
    base = 1.563 - 0.086 * v - 0.021 * sin(pi * v)
    taper = 1 - 0.044 * v
    x = s * (0.014 + 1.26 * u * taper - 0.096 * sin(pi * u))
    y = -1.27 + 2.54 * v + 0.061 * sin(pi * u) * (1 - 2 * v)
    z = (1 - u) * base + u * (0.104 - 0.033 * sin(v * TAU) ** 2) - 0.081 * sin(pi * u)
    creases = (
        0.026 * sin(43 * v - 6 * u) + 0.043 * cos(22 * v + 1.4 * u) + 0.019 * cos(66 * v + u * 6)
    ) * sin(pi * u)
    creases += 0.009 * noise(V((x, y, z)) * 8)
    return V((x + creases * s, y, z + creases * 0.75))


for sign in [1, -1]:
    prev = None
    for j in range(41):
        v = j / 40
        row = []
        for i in range(22):
            u = i / 21
            point = sheet(sign, u, v)
            fade = noise(point * 2.9) + 0.52 * noise(point * 11)
            col = "d1592e" if sign == 1 else "c74e27"
            if j in [0, 40] or i in [0, 20, 21]:
                col = "773220"
            elif i == 19:
                col = "ae4827"
            elif j in [2, 38]:
                col = "e06b36"
            elif fade > 0.59:
                col = "cc6935"
            if i == 1 and fade > 0.36:
                col = "c58564"
            light = 1 + fade * 0.39 - 0.26 * u**4
            row.append(vertex(point, col, light))
        if sign < 0:
            row.reverse()
        if prev:
            connect(prev, row, False)
        prev = row
    for u in [0.035, 0.92, 0.998]:
        tube([sheet(sign, u, j / 27) for j in range(28)], 0.007, iron if u > 0.94 else "964224", 5)
    for v in [0, 0.25, 0.5, 0.75, 1]:
        tube([sheet(sign, j / 20, v) for j in range(21)], 0.008 if v in [0, 1] else 0.0045, "793621", 5)
    for v in [0, 0.5, 1]:
        corner = sheet(sign, 1, v)
        stake = corner + V((sign * 0.35, (v - 0.5) * 0.47, -0.042))
        tube([corner, stake], 0.006, rope, 6)
        tube([stake - V((0.04 * sign, 0, 0.09)), stake + V((0.043 * sign, 0, 0.08))], 0.018, dry)
        tube(
            [stake, stake + V((sign * 0.038, -0.01, 0.051)), stake + V((sign * 0.11, 0.018, -0.043))],
            0.006,
            rope,
            5,
        )
        lump(corner, (0.04, 0.056, 0.021), iron, 8, 4)
        lump(stake + V((0, 0, -0.045)), (0.086, 0.08, 0.032), snow, 8, 5)
    for v in [0, 1]:
        base = V((sign * 0.931, -1.275 + 2.55 * v, -0.025))
        top = V((-sign * 0.112, -1.299 + 2.598 * v, 1.602 - 0.083 * v))
        branch(base, top, 0.049, dark, 9, 12, 0.67, 0.2)
        p = base.lerp(top, 0.354)
        branch(p, p + V((-0.16 * sign, 0.019, 0.095)), 0.026, dark, 6, 2, 0.31)
        for j in range(4):
            k = 0.83 + 0.015 * j
            tube([base.lerp(top, k), base.lerp(top, k + 0.014)], 0.044, dry if j % 2 else rope, 7)
        corner = sheet(sign, 0.28, v)
        anchor = V((sign * 1.96, -1.61 + v * 3.22, 0.044))
        tube([corner, corner.lerp(anchor, 0.54) - V((0, 0, 0.04)), anchor], 0.0065, rope, 5)
        branch(anchor - V((sign * 0.07, 0, 0.08)), anchor + V((sign * 0.08, 0, 0.13)), 0.024, wood, 7, 3)
        lump(anchor, (0.143, 0.11, 0.068), "635d56")
    branch((sign * 1.047, -1.24, 0.074), (sign * 1.012, 1.29, 0.051), 0.103, dark, 12, 13, 0.84)
    for j in range(4):
        lump((sign * 1.054, -0.889 + j * 0.53, 0.146), (0.058, uniform(0.106, 0.25), 0.028), snow, 9, 5)
# Rigid cross-pole over the front and back pairs.
branch((0, -1.44, 1.469), (0, 1.416, 1.372), 0.051, "603e29", 10, 13, 0.72, 0.12)
tube([sheet(1, 0, j / 30) for j in range(31)], 0.032, "ad4625", 8)
for i in range(8):
    center = sheet(1, 0, 0.067 + i * 0.125)
    if i not in [3, 6]:
        lump(center + V((0.002, 0, 0.023)), (0.044, uniform(0.09, 0.175), 0.022), snow, 8, 5, 0.64, 0.26)
for v in [0, 1]:
    y, z = -1.298 + 2.596 * v, 1.418 - 0.083 * v
    for i in range(5):
        tube(
            [
                (
                    0.115 * cos(TAU * j / 12),
                    y + 0.074 * sin(TAU * j / 12),
                    z + 0.014 * i + 0.016 * sin(TAU * j / 12),
                )
                for j in range(13)
            ],
            0.0087,
            dry if i % 2 else rope,
            5,
        )
    tube([(0.026, y, z + 0.05), (0.05, y - 0.094, z - 0.033), (0.069, y - 0.087, z - 0.192)], 0.008, rope, 5)

# Ground sheet, quilted cot and smaller dog bed.
lump((0, 0, 0.016), (1.011, 1.156, 0.023), nylon, 20, 7, 0.22, 0.045)
for s in [-1, 1]:
    x = s * 0.371
    length = 0.74 if s > 0 else 1.01
    y = -0.94 + length
    col = "637263" if s == 1 else "364a54"
    lump((x, y, 0.069), (0.328, length, 0.046), iron, 18, 7, 0.28, 0.055)
    for i in range(9):
        center = (x, y - length + length / 9 * (2 * i + 1), 0.129)
        lump(center, (0.306, length / 8, 0.061), col, 12, 6, 0.56, 0.097)
    roll_y = y + length - 0.137
    tube(
        [
            (x - 0.281, roll_y, 0.244),
            (x - 0.22, roll_y, 0.244),
            (x, roll_y, 0.244),
            (x + 0.22, roll_y, 0.244),
            (x + 0.281, roll_y, 0.244),
        ],
        [0.102, 0.126, 0.123, 0.126, 0.103],
        "8e745a" if s > 0 else "665646",
        16,
    )
    for side in [-1, 1]:
        dx = x + side * 0.153
        tube([(dx - 0.024, roll_y, 0.244), (dx + 0.024, roll_y, 0.244)], 0.129, iron, 16)
        tube(
            [
                (
                    x + side * 0.284,
                    roll_y + (0.094 - 0.0021 * j) * cos(j * 0.28),
                    0.244 + (0.094 - 0.0021 * j) * sin(j * 0.28),
                )
                for j in range(45)
            ],
            0.008,
            dark,
            5,
        )
# A field lantern and repair pouch sit outside the entrance.
x, y = -0.744, -1.342
tube(
    [(x, y, z) for z in [0, 0.025, 0.062, 0.079, 0.198, 0.219, 0.236, 0.246]],
    [0.083, 0.092, 0.084, 0.073, 0.071, 0.084, 0.057, 0.035],
    [iron, nylon, iron, "f6c371", "eab968", iron, nylon, iron],
    14,
)
for j in range(4):
    px, py = x + 0.075 * cos(j * pi / 2), y + 0.075 * sin(j * pi / 2)
    tube([(px, py, 0.05), (px, py, 0.221)], 0.006, iron, 5)
tube([(x + 0.084 * cos(j * pi / 9), y, 0.218 + 0.13 * sin(j * pi / 9)) for j in range(10)], 0.005, iron, 5)
lump((0.772, -1.423, 0.106), (0.157, 0.111, 0.112), "7f664c", 16, 7, 0.46)
for x in [0.706, 0.843]:
    tube([(x, -1.538, 0.01), (x, -1.532, 0.213), (x, -1.318, 0.214), (x, -1.309, 0.024)], 0.013, iron)
shelter = export("shelter")

# Sticks and stripped limbs in a loose crossed pile.
for i in range(14):
    ang = uniform(-0.52, 0.46)
    x = uniform(-0.096, 0.096)
    y = uniform(-0.217, 0.193)
    z = 0.037 + i * 0.014
    length = uniform(0.255, 0.575)
    start = V((x - length * cos(ang), y - length * sin(ang), z + uniform(-0.014, 0.017)))
    end = V((x + length * cos(ang), y + length * sin(ang), max(0.022, z + uniform(-0.076, 0.018))))
    radius = uniform(0.014, 0.042)
    branch(start, end, radius, rng.choice([dry, dark, "795846", "8e603c"]), 7, 6, 0.54, 0.7)
    for _ in range(2):
        base = start.lerp(end, uniform(0.24, 0.86))
        tip = base + V((uniform(0.08, 0.144), uniform(-0.144, 0.144), uniform(0.006, 0.056)))
        branch(base, tip, radius * 0.54, "634328", 5, 3, 0.21, 0.39)
    if i in [11, 13]:
        tube(
            [start.lerp(end, k * 0.2) + V((0, 0, radius * (1.04 - 0.08 * k))) for k in range(6)],
            [radius * 0.02, radius * 0.54, radius * 0.59, radius * 0.49, radius * 0.43, radius * 0.08],
            snow,
            6,
        )
firewood = export("firewood")

# Irregular granite, split birch and central char pile.
lump((0, 0, 0.026), (0.493, 0.469, 0.036), "352d28", 17, 5, 0.88)
for i in range(14):
    a = i * TAU / 14
    r = uniform(0.447, 0.509)
    radii = tuple(uniform(0.095, 0.147) for _ in range(3))
    center = V((r * cos(a), r * sin(a), radii[2] * 0.52))
    lump(center, radii, rng.choice(["6c6964", "979088", "534c4c", "686465", "675b50"]), 9, 6, 0.71, 0.49)
    if i % 3 == 1:
        lump(center + V((0, 0, radii[2] * 0.93)), (0.087, 0.067, 0.026), snow, 7, 4, 0.83)
for i in range(25):
    x, y = uniform(-0.246, 0.246), uniform(-0.246, 0.246)
    lump(
        (x, y, 0.077),
        (uniform(0.026, 0.074), 0.057, uniform(0.027, 0.052)),
        rng.choice([iron, "191513", "403735"]),
        6,
        4,
        0.6,
        0.16,
    )
for i in range(9):
    a = i * TAU / 9
    r = uniform(0.26, 0.356)
    start = V((r * cos(a), r * sin(a), 0.062))
    top = V((0.102 * cos(a + 0.24), 0.102 * sin(a + 0.24), uniform(0.326, 0.425)))
    branch(start, top, uniform(0.046, 0.069), [dark, dry, dark, "573923", "30251c", iron], 8, 5, 0.71)
    branch(start * 0.88, top * 0.78, 0.025, "4b3628", 6, 3, 0.5)
firepit = export("firepit")
