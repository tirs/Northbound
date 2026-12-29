"""Generate Kite's skinned mesh, rescue vest and in-place animation library with Blender 5.3."""

import itertools
import json
import math
import random
import struct
from math import acos, atan2, cos, exp, hypot, pi, sin
from pathlib import Path
from random import random as rand
from random import uniform

import bpy
import numpy as np
from mathutils import Vector, Quaternion

random.seed(831)
folder = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
scene.render.fps_base = 1
scene.render.image_settings.file_format = "PNG"
scene.render.engine = "CYCLES"
scene.cycles.samples = 5
scene.cycles.use_denoising = True
scene.render.resolution_percentage = 100
scene.render.resolution_x = 1152
scene.render.resolution_y = 864
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
verts, colors, weights, faces, surfaces = [], [], [], [], []
bones = {}
coat_normals = {}
regions = []
region = "trunk"


def clamp(x, lo=0, hi=1):
    return max(lo, min(x, hi))


def mix(a, b, t):
    return a + (b - a) * clamp(t)


def color(hexcode):
    return Vector([int(hexcode[i : i + 2], 16) / 255 for i in (0, 2, 4)])


def smooth(x, a, b):
    q = clamp((x - a) / (b - a))
    return q * q * (3 - 2 * q)


def bone(name, pos, parent=None):
    bones[name] = (Vector(pos), parent)
    return name


def blend(a, b, t):
    return {a: 1 - clamp(t), b: clamp(t)}


def vertex(p, col, influence):
    verts.append(Vector(p))
    regions.append(region)
    colors.append(col)
    weights.append({influence: 1} if isinstance(influence, str) else influence)
    return len(verts) - 1


def face(ids, material=0):
    faces.append(ids)
    surfaces.append(3 if material == 0 and region == "harness" else material)


def interpolate(h, nodes):
    for (u, a), (v, b) in itertools.pairwise(nodes):
        if h <= v:
            return mix(a, b, (h - u) / (v - u))
    return nodes[-1][1]


coal, black, ash, frost = map(color, ("121820", "24292f", "707477", "aaa598"))
oat, snow, cream, silver = map(color, ("c0aa8e", "f7f4e8", "e6ddca", "8d9191"))
orange, darkred, ink, trim = map(color, ("ed4713", "8e250d", "16191b", "cbd3c7"))
rubber = color("30353b")
spine = bone("Body", (0, 0, 0.48))
neck = bone("Neck", (0, -0.267, 0.537), spine)
skull = bone("Head", (0, -0.455, 0.732), neck)
jaw = bone("Jaw", (0, -0.522, 0.696), skull)
left = Vector((1, 0, 0))


def loft(points, n, paint, influence, axis=None, vertical=False, material=0, caps=True, jitter=0):
    """Sweep oval sections over a centerline; optional custom normal for section orientation."""
    sections = []
    for i, (x, y, z, w, h) in enumerate(points):
        p = Vector((x, y, z))
        tangent = (
            Vector(points[min(i + 1, len(points) - 1)][:3]) - Vector(points[max(i - 1, 0)][:3])
        ).normalized()
        if axis is None:
            u = left
        else:
            u = (axis - tangent * axis.dot(tangent)).normalized()
        v = Vector((0, 0, 1)) if vertical else tangent.cross(u).normalized()
        ring = []
        for j in range(n):
            a = j * 2 * pi / n
            q = p + (w * cos(a) * u + h * sin(a) * v) * (1 + uniform(-jitter, jitter))
            c = paint(q, a, i) if callable(paint) else paint
            skin = influence(q, a, i) if callable(influence) else influence
            ring.append(vertex(q, c, skin))
        if i:
            last = sections[-1]
            for j in range(n):
                face((last[j - 1], last[j], ring[j], ring[j - 1]), material)
        sections.append(ring)
    if caps:
        face(sections[0][::-1], material)
        face(sections[-1], material)
    return sections


def tube(path, radius, col, skin, n=7, material=0):
    tangent = (Vector(path[-1]) - Vector(path[0])).normalized()
    u = Vector((1, 0, 0)) if abs(tangent.x) < 0.8 else Vector((0, 1, 0))
    return loft([(*p, radius, radius) for p in path], n, col, skin, axis=u, material=material)


def bead(pos, radii, col, skin, n=12, m=7, material=0, tilt=0):
    x, y, z = pos
    w, l, h = radii
    start = len(verts)
    inds = loft(
        [
            (
                x,
                y + l * cos(i * pi / m),
                z,
                w * max(0.012, sin(i * pi / m)),
                h * max(0.012, sin(i * pi / m)),
            )
            for i in range(m + 1)
        ],
        n,
        col,
        skin,
        vertical=True,
        material=material,
    )
    if tilt:
        for k in range(start, len(verts)):
            q = verts[k]
            u, v = q.x - x, q.y - y
            q.x, q.y = x + u * cos(tilt) - v * sin(tilt), y + u * sin(tilt) + v * cos(tilt)
    return inds


def fur(rings, samples, size, flow, exclude=None, depth=0.29):
    """Groom feathering along the surface and pin each lock to the surrounding skin."""
    n = len(rings[0])
    for sample in range(samples):
        i = random.randrange(len(rings) - 1)
        j = random.randrange(n)
        a, b = rand(), rand()
        ids = [rings[i][j - 1], rings[i][j], rings[i + 1][j - 1], rings[i + 1][j]]

        def bilinear(data, ids=ids, a=a, b=b):
            return mix(mix(data[ids[0]], data[ids[1]], a), mix(data[ids[2]], data[ids[3]], a), b)

        p = bilinear(verts)
        if exclude and exclude(p):
            continue
        du = verts[rings[i][(j + 1) % n]] - verts[rings[i][j - 2]]
        dv = verts[rings[min(i + 2, len(rings) - 1)][j]] - verts[rings[max(0, i - 1)][j]]
        normal = du.cross(dv).normalized()
        if normal.length < 0.95:
            continue
        direction = Vector(flow(p, i) if callable(flow) else flow).normalized()
        clump = 0.065 * sin(p.y * 194 + 3 * sin(p.z * 50)) + 0.048 * sin(p.x * 211 + 24 * p.z)
        fine = sample % 4 == 0
        wave = Vector((uniform(-0.08, 0.08) + clump, uniform(-0.05, 0.05), uniform(-0.1, 0.10)))
        comb = direction + wave
        tangent = comb - normal * comb.dot(normal)
        if tangent.length < 0.055:
            continue
        tangent.normalize()
        length = size * (0.57 + 0.63 * rand()) * (1 + 1.1 * clump)
        if fine:
            length *= 1.1
        width = length * (uniform(0.008, 0.019) if fine else uniform(0.019, 0.054))
        lift = length * uniform(0.08, depth)
        w = tangent.cross(normal).normalized() * width
        c = bilinear(colors) * uniform(0.76, 1.13)
        influence = {}
        for index, coef in zip(ids, ((1 - a) * (1 - b), a * (1 - b), (1 - a) * b, a * b)):
            for name, weight in weights[index].items():
                influence[name] = influence.get(name, 0) + weight * coef
        root = p - normal * min(0.0012, length * 0.04)
        part = w * uniform(-0.93, 0.93)
        bend = root + tangent * (0.54 * length) + normal * lift * 0.82 + part
        tip = root + tangent * length + normal * lift + part * 1.7 - Vector((0, 0, length**2 * 2))
        root_normal = (normal - tangent * 0.12).normalized()
        tip_normal = (normal + tangent * 0.19 + wave * 0.68).normalized()
        base = len(verts)
        vertex(root - w, c * 0.94, influence)
        vertex(root + w, c * 0.87, influence)
        if fine:
            vertex(tip, c * uniform(0.94, 1.17), influence)
            face((base, base + 1, base + 2))
        else:
            vertex(bend - w * 0.54, c * 0.99, influence)
            vertex(bend + w * 0.54, c * 0.96, influence)
            vertex(tip, c * uniform(1, 1.16), influence)
            face((base, base + 1, base + 3, base + 2))
            face((base + 2, base + 3, base + 4))
        for index in range(base, len(verts)):
            fraction = (index - base) / (len(verts) - 1 - base)
            coat_normals[index] = mix(root_normal, tip_normal, fraction).normalized()


torso = [
    (0, 0.453, 0.497, 0.017, 0.033),
    (0, 0.438, 0.490, 0.067, 0.090),
    (0, 0.4, 0.487, 0.105, 0.122),
    (0, 0.34, 0.486, 0.134, 0.143),
    (0, 0.28, 0.488, 0.141, 0.150),
    (0, 0.205, 0.504, 0.126, 0.144),
    (0, 0.164, 0.510, 0.119, 0.141),
    (0, 0.104, 0.505, 0.119, 0.155),
    (0, 0.052, 0.5, 0.126, 0.166),
    (0, -0.012, 0.496, 0.137, 0.173),
    (0, -0.089, 0.490, 0.149, 0.186),
    (0, -0.153, 0.489, 0.155, 0.193),
    (0, -0.202, 0.493, 0.149, 0.192),
    (0, -0.248, 0.498, 0.143, 0.185),
    (0, -0.295, 0.508, 0.137, 0.169),
    (0, -0.335, 0.517, 0.119, 0.146),
    (0, -0.374, 0.528, 0.093, 0.11),
    (0, -0.406, 0.551, 0.056, 0.067),
    (0, -0.415, 0.565, 0.011, 0.015),
]


def saddle(q, a, i):
    value = sin(a) + 0.065 * sin(33 * q.y + 11 * q.z) + uniform(-0.10, 0.10)
    return interpolate(
        value,
        [
            (-1, cream),
            (-0.69, cream),
            (-0.48, oat),
            (-0.37, frost),
            (-0.20, ash),
            (0.025, black),
            (0.52, coal),
            (1, black),
        ],
    ) * uniform(0.93, 1.05)


r = loft(torso, 48, saddle, spine, vertical=True, jitter=0.015)
fur(r, 6050, 0.046, (0, 0.94, -0.6), lambda p: -0.33 < p.y < 0.085 and p.z > 0.399)
region = "ruff"
ruff = [
    (0, -0.204, 0.485, 0.098, 0.101),
    (0, -0.253, 0.522, 0.139, 0.148),
    (0, -0.289, 0.556, 0.16, 0.168),
    (0, -0.319, 0.578, 0.161, 0.171),
    (0, -0.344, 0.599, 0.151, 0.168),
    (0, -0.371, 0.624, 0.140, 0.155),
    (0, -0.395, 0.647, 0.129, 0.143),
    (0, -0.415, 0.673, 0.111, 0.128),
    (0, -0.44, 0.698, 0.100, 0.103),
    (0, -0.468, 0.719, 0.087, 0.081),
    (0, -0.49, 0.738, 0.064, 0.065),
]


def ruff_weight(q, a, i):
    t = i / 10
    if t < 0.78:
        return blend(spine, neck, smooth(t, 0.12, 0.70))
    return blend(neck, skull, smooth(t, 0.78, 1))


def mantle(q, a, i):
    value = sin(a) + 0.07 * sin(24 * q.y + 44 * q.z) + uniform(-0.087, 0.087)
    return interpolate(
        value,
        [
            (-1, snow),
            (-0.8, cream),
            (-0.34, cream),
            (-0.18, oat),
            (0.03, frost),
            (0.23, ash),
            (0.56, black),
            (1, coal),
        ],
    ) * uniform(0.91, 1.06)


ruff_rings = loft(ruff, 48, mantle, ruff_weight, jitter=0.009)
fur(
    ruff_rings,
    8030,
    0.040,
    lambda p, i: (
        p.x * 3.8 + 0.16 * sin(91 * p.z + 10 * p.y),
        0.8,
        -0.90 + 0.26 * smooth(p.z, 0.615, 0.772),
    ),
    depth=0.275,
)


region = "face"
# Transverse contours retain the stop, tapered nasal bridge and rounded masseter.
# Each row records distance from the origin, chin, cheekbone, crown and lateral width.
head_stations = [
    (0.368, 0.714, 0.750, 0.789, 0.032),
    (0.394, 0.691, 0.753, 0.823, 0.066),
    (0.412, 0.677, 0.757, 0.844, 0.088),
    (0.437, 0.665, 0.755, 0.857, 0.104),
    (0.458, 0.657, 0.754, 0.861, 0.109),
    (0.478, 0.650, 0.750, 0.863, 0.111),
    (0.495, 0.646, 0.749, 0.861, 0.113),
    (0.512, 0.648, 0.747, 0.854, 0.111),
    (0.530, 0.654, 0.743, 0.847, 0.108),
    (0.548, 0.659, 0.740, 0.837, 0.100),
    (0.561, 0.669, 0.738, 0.826, 0.092),
    (0.574, 0.679, 0.736, 0.813, 0.081),
    (0.585, 0.684, 0.735, 0.799, 0.071),
    (0.594, 0.688, 0.733, 0.787, 0.064),
    (0.602, 0.691, 0.733, 0.780, 0.058),
    (0.612, 0.692, 0.731, 0.776, 0.054),
    (0.624, 0.692, 0.729, 0.772, 0.050),
    (0.636, 0.691, 0.728, 0.768, 0.048),
    (0.651, 0.688, 0.727, 0.764, 0.0465),
    (0.665, 0.687, 0.726, 0.762, 0.045),
    (0.678, 0.685, 0.726, 0.761, 0.0435),
    (0.690, 0.682, 0.724, 0.760, 0.0415),
    (0.700, 0.682, 0.721, 0.756, 0.039),
    (0.708, 0.683, 0.717, 0.749, 0.035),
    (0.714, 0.685, 0.714, 0.741, 0.028),
    (0.719, 0.689, 0.710, 0.728, 0.019),
    (0.721, 0.693, 0.708, 0.714, 0.008),
    (0.722, 0.693, 0.707, 0.714, 0.001),
]


def mask(q, a, i):
    x, y, z = abs(q.x), -q.y, q.z
    fleck = 0.0013 * sin(78 * z + 415 * y) + uniform(-0.0014, 0.0014)
    line = 0.745 + (0.489 - y) * 0.137 + 0.025 * smooth(y, 0.547, 0.619)
    above = z - line + fleck
    c = interpolate(
        above,
        [
            (-0.073, oat),
            (-0.05, cream),
            (-0.021, snow),
            (-0.006, cream),
            (0.007, frost),
            (0.017, ash),
            (0.027, black),
            (0.067, coal),
            (0.12, black),
        ],
    )
    blaze = smooth(y, 0.480, 0.616) * smooth(
        x, 0.031 - 0.009 * smooth(z, 0.772, 0.83), 0.010 - 0.008 * smooth(z, 0.77, 0.85)
    )
    c = mix(c, cream, blaze)
    brow = math.exp(-(((x - 0.063) / 0.019) ** 2 + ((y - 0.575) / 0.021) ** 2 + ((z - 0.79) / 0.012) ** 2))
    c = mix(c, oat, brow)
    if y > 0.578:
        scuff = smooth(y, 0.578, 0.617)
        bridge = interpolate(
            sin(a),
            [
                (-1, coal),
                (-0.94, black),
                (-0.87, cream),
                (-0.5, snow),
                (0.29, cream),
                (0.76, oat),
                (0.96, frost),
                (1, silver),
            ],
        )
        c = mix(c, bridge, scuff)
    c = mix(c, black, smooth(y, 0.47, 0.398))
    return c * uniform(0.94, 1.04)


def add_section(grid, ring, material=0):
    if grid:
        prev = grid[-1]
        for j in range(len(ring)):
            face((prev[j - 1], prev[j], ring[j], ring[j - 1]), material)
    grid.append(ring)


# Each station records distance from the occiput, lip seam, mandibular half-width and chin.
mouth_rows = [
    (0.515, 0.692, 0.065, 0.646),
    (0.54, 0.692, 0.065, 0.645),
    (0.565, 0.693, 0.059, 0.645),
    (0.579, 0.696, 0.055, 0.648),
    (0.590, 0.698, 0.051, 0.649),
    (0.604, 0.699, 0.046, 0.651),
    (0.617, 0.699, 0.042, 0.653),
    (0.633, 0.698, 0.039, 0.656),
    (0.651, 0.697, 0.037, 0.658),
    (0.665, 0.696, 0.035, 0.660),
    (0.678, 0.693, 0.033, 0.661),
    (0.688, 0.691, 0.031, 0.662),
    (0.697, 0.689, 0.026, 0.663),
    (0.704, 0.688, 0.020, 0.665),
    (0.709, 0.688, 0.012, 0.668),
    (0.711, 0.688, 0.0001, 0.681),
    (0.716, 0.69, 0.0, 0.686),
    (0.723, 0.693, 0.0, 0.692),
]
lip_height = [(row[0], row[1]) for row in mouth_rows]
# Cross-section of the whisker pad, rolled upper lip and concave palate.
pad_profile = [
    (0, 1, 0),
    (3, 0.995, 0.35),
    (6, 0.943, 0.66),
    (8, 0.884, 0.844),
    (9, 0.851, 0.906),
    (10, 0.828, 0.956),
    (11, 0.798, 0.995),
    (12, 0.749, 1.015),
    (13, 0.682, 0.958),
    (14, 0.617, 0.866),
    (15, 0.495, 0.833),
    (16, 0.34, 0.80),
    (17, 0.173, 0.778),
    (18, 0, 0.77),
]
pad_width = [(i, x) for i, x, z in pad_profile]
pad_depth = [(i, z) for i, x, z in pad_profile]
pigment = color("171315")
palate = color("240f17")

head = []
for i, (y, bottom, middle, top, width) in enumerate(head_stations):
    ring = []
    for j in range(72):
        a = 2 * pi * j / 72
        h = sin(a)
        x = width * math.copysign(abs(cos(a)) ** mix(0.88, 0.76, smooth(y, 0.61, 0.674)), cos(a))
        z = middle + (top - middle) * h if h > 0 else middle + (middle - bottom) * h
        x *= 1 - 0.093 * smooth(y, 0.594, 0.663) * smooth(h, -0.03, 0.61)
        fold = min(j - 36, 72 - j) if j >= 36 else 0
        if fold:
            t = smooth(y, 0.548, 0.592)
            x = mix(x, math.copysign(width * interpolate(fold, pad_width), x), t)
            seam = interpolate(y, lip_height)
            z = mix(z, middle - (middle - seam) * interpolate(fold, pad_depth), t)
        q = Vector((x, -y, z))
        socket = exp(
            -(((abs(x) - 0.052) / 0.025) ** 2 + ((y - 0.586) / 0.032) ** 2 + ((z - 0.766) / 0.015) ** 2)
        )
        q.x -= math.copysign(0.006 * socket, x)
        q.y += 0.007 * socket
        q.x *= 1 + 0.006 * sin(87 * y + 31 * z)
        q.y -= 0.009 * exp(
            -(((abs(x) - 0.054) / 0.026) ** 2 + ((y - 0.57) / 0.034) ** 2 + ((z - 0.788) / 0.012) ** 2)
        )
        tint = mask(q, a, i)
        if fold >= 9 and y > 0.563:
            lip = interpolate(fold, [(9, oat), (10, ink), (11, pigment), (14, ink), (18, palate)])
            tint = mix(tint, lip, smooth(y, 0.563, 0.581))
        if y > 0.700:
            cleft = smooth(y, 0.701, 0.724) * exp(-((q.x / 0.0035) ** 2))
            q.y += 0.0022 * cleft
            q.z -= 0.0022 * smooth(y, 0.710, 0.722) * smooth(fold, 11, 18)
            q.z += 0.002 * cleft * smooth(fold, 5, 11)
            tint = mix(tint, ink, 0.59 * cleft)
        # Round the lip corners where the philtrum meets the whisker pads.
        roll = smooth(y, 0.674, 0.712) * smooth(fold, 6, 10)
        q.z += roll * (0.0025 - 0.0051 * exp(-((abs(q.x) - 0.014) / 0.014)**2))
        ring.append(vertex(q, tint, skull))
    add_section(head, ring)
    if y >= 0.574:
        for j in range(46, 64):
            surfaces[-72 + j] = 2
# Densify the mask locally so the fur follows the almond-shaped lid margin
# without changing the whisker pad or the hair sampling on the head.
mask_faces = len(faces) - 72 * (len(head) - 1)
for i in range(9, 17):
    for j in range(1, 37):
        if 15 < j < 22:
            continue
        idx = mask_faces + (i - 1) * 72 + j
        a, b, c, d = faces[idx]
        grid = []
        for v in range(8):
            row = []
            t = v / 7
            for u in range(6):
                f = u / 5
                p = mix(mix(verts[a], verts[b], f), mix(verts[d], verts[c], f), t)
                tint = mix(mix(colors[a], colors[b], f), mix(colors[d], colors[c], f), t)
                row.append(vertex(p, tint, skull))
                if u and v:
                    quad = (grid[-1][u - 1], grid[-1][u], row[-1], row[-2])
                    if u == 1 and v == 1:
                        faces[idx] = quad
                    else:
                        face(quad)
            grid.append(row)
face(head[0][::-1])
face(head[-1], 2)


def guard_flow(p, i):
    return (p.x * 2.3, 1, -0.42 + 0.58 * smooth(p.z, 0.742, 0.82))


def no_fur(p):
    return (
        (abs(p.x) > 0.020 and ((p.y + 0.581) / 0.034) ** 2 + ((p.z - 0.767) / 0.020) ** 2 < 1)
        or p.y < -0.63
        or (p.y < -0.565 and p.z < 0.708)
    )


fur(head[:18], 7850, 0.022, guard_flow, no_fur, 0.245)
fur(
    head[15:],
    2300,
    0.008,
    (0.05, 1, -0.23),
    lambda p: p.z < 0.702 or (-p.y > 0.71 and abs(p.x) < 0.004),
    0.21,
)

region = "chin"
chin = []
for d, seam, width, bottom in mouth_rows[:-2]:
    ring = []
    middle = seam - 0.006
    for j in range(40):
        a = j * pi / 20
        h = sin(a)
        x = width * math.copysign(abs(cos(a)) ** 0.79, cos(a))
        if j <= 20:
            z = middle + 0.0071 * h + 0.0023 * exp(-(((h - 0.55) / 0.245) ** 2))
            tint = interpolate(h, [(0, ink), (0.42, pigment), (0.68, color("332025")), (1, palate)])
        else:
            z = middle + (middle - bottom) * h
            tint = interpolate(h, [(-1, cream), (-0.39, cream), (-0.14, oat), (0, ink)])
        amount = smooth(d, 0.519, 0.583)
        ring.append(vertex((x, -d, z), tint, blend(skull, jaw, amount)))
    add_section(chin, ring)
    if len(chin) > 1:
        for j in range(1, 21):
            surfaces[-40 + j] = 2
face(chin[0][::-1])
face(chin[-1], 2)
fur(chin, 910, 0.0083, (0.1, 1, -0.23), lambda p: p.z > interpolate(-p.y, lip_height) - 0.012, 0.20)

region = "features"
tongue = bone("Tongue", (0, -0.609, 0.688), jaw)
tongue_tip = bone("TongueTip", (0, -0.673, 0.691), tongue)

# A strip of skin wraps the mouth corner. Its top edge stays on the upper
# whisker pad while its lower edge tracks the outside of the mandible.
region = "cheek"
for side in (-1, 1):
    last = []
    for upper, lower, t in [(9, 1, 0), (10, 2, 0.42), (11, 3, 0.77), (12, 4, 1)]:
        a = verts[head[upper][63 if side == 1 else 45]]
        b = verts[chin[lower][39 if side == 1 else 21]]
        edge = []
        for j in range(10):
            q = j / 9
            p = mix(a, b, q)
            roll = sin(pi * q)
            p.x += side * (-0.004 - 0.006 * t**2 + roll * 0.006)
            p.y += 0.0075 * t**3 * roll
            tone = mix(cream, ink, smooth(t + 0.08 * roll, 0.52, 1.05))
            index = vertex(p, tone, blend(skull, jaw, q * smooth(-b.y, 0.519, 0.583)))
            coat_normals[index] = Vector((side, -0.62, 0.16 - q * 0.5)).normalized()
            edge.append(index)
        if last:
            for j in range(1, len(edge)):
                quad = (last[j - 1], last[j], edge[j], edge[j - 1])
                face(quad if side < 0 else quad[::-1], 2 if t == 1 else 0)
        last = edge
region = "features"

# Flexible cheek walls run from the back of the jowl into the throat.
for side in (-1, 1):
    last = []
    for d, width, bend in [
        (0.540, 0.060, 0.002),
        (0.559, 0.055, 0.001),
        (0.575, 0.049, 0.001),
        (0.588, 0.046, 0.000),
        (0.595, 0.045, -0.002),
        (0.603, 0.039, -0.005),
        (0.612, 0.035, -0.007),
        (0.624, 0.029, -0.006),
        (0.637, 0.022, -0.003),
        (0.644, 0.0, 0.0),
    ]:
        seam = interpolate(d, lip_height)
        ring = []
        for k in range(8):
            t = k / 7
            x = width + bend * sin(pi * t) + 0.0026 * (1 - t) * smooth(width, 0.0, 0.024)
            y = d - 0.003 * sin(pi * t)
            z = seam + 0.010 - 0.018 * t
            tint = interpolate(d, [(0.552, oat), (0.57, pigment), (0.608, ink), (0.632, color("0e090a"))])
            rear = smooth(d, 0.581, 0.550)
            tint = mix(tint, cream, rear * abs(2 * t - 1) ** 2)
            ring.append(vertex((side * x, -y, z), tint, blend(skull, jaw, t)))
        if last:
            for k in range(1, len(ring)):
                face((last[k - 1], last[k], ring[k], ring[k - 1]), 2)
        last = ring

    # Only the tips of the canines peek out beneath the flews.
    tube(
        [
            (side * x, -d, interpolate(d, lip_height) + 0.0045)
            for x, d in [
                (0.030, 0.613),
                (0.029, 0.647),
                (0.027, 0.671),
                (0.024, 0.685),
                (0.017, 0.696),
                (0.003, 0.702),
            ]
        ],
        0.0037,
        color("56262e"),
        skull,
        8,
        4,
    )
    for x, y, height, width in [(0.026, 0.680, 0.0165, 0.0051), (0.029, 0.654, 0.0095, 0.0039)]:
        base = interpolate(y, lip_height) + 0.004
        tooth = []
        for t, scale in [(0, 0.94), (0.3, 1), (0.61, 0.71), (0.9, 0.38), (1, 0.065)]:
            ring = []
            for j in range(10):
                a = 0.2 * pi * j
                pos = (
                    side * x + width * scale * cos(a),
                    -y + 0.0038 * t**2 - width * 1.1 * scale * sin(a),
                    base - height * t,
                )
                ring.append(vertex(pos, mix(color("886d5c"), color("cbc0a5"), t), skull))
            add_section(tooth, ring, 2)

# Dorsal tongue groove, raised margins and broad, rolled tip.
tongue_rings = []
for d, center, width, height in [
    (0.583, 0.692, 0.025, 0.010),
    (0.612, 0.696, 0.029, 0.008),
    (0.631, 0.697, 0.028, 0.008),
    (0.644, 0.696, 0.026, 0.008),
    (0.653, 0.696, 0.024, 0.007),
    (0.662, 0.695, 0.023, 0.0068),
    (0.671, 0.694, 0.022, 0.0065),
    (0.678, 0.694, 0.021, 0.006),
    (0.684, 0.693, 0.0205, 0.0053),
    (0.690, 0.692, 0.020, 0.0048),
    (0.695, 0.691, 0.0185, 0.0045),
    (0.699, 0.690, 0.0154, 0.0042),
    (0.702, 0.689, 0.011, 0.0036),
    (0.704, 0.688, 0.006, 0.0025),
    (0.705, 0.688, 0.001, 0.0006),
]:
    ring = []
    root = smooth(d, 0.594, 0.653)
    flex = smooth(d, 0.655, 0.694)
    influence = {jaw: 1 - root, tongue: root * (1 - flex), tongue_tip: root * flex}
    for j in range(36):
        a = 2 * pi * j / 36
        x = width * cos(a)
        top = max(sin(a), 0)
        groove = exp(-((x / 0.0024) ** 2)) * top * smooth(d, 0.703, 0.677)
        z = center + height * sin(a) - 0.0022 * groove
        z += 0.002 * cos(a) ** 4 * smooth(d, 0.648, 0.68)
        tint = interpolate(
            d,
            [
                (0.605, color("311622")),
                (0.633, color("692632")),
                (0.665, color("a44252")),
                (0.692, color("d36e77")),
                (0.706, color("d88081")),
            ],
        )
        tint *= 0.87 + 0.16 * sin(a) - 0.17 * groove + 0.035 * sin(j * 45 + d * 1047)
        ring.append(vertex((x, -d, z), tint, influence))
    add_section(tongue_rings, ring, 4)
face(tongue_rings[0][::-1], 4)
face(tongue_rings[-1], 4)


# Sculpt both alar openings into one continuous nasal surface. The nostril's
# outer slit follows the wing instead of sitting on top of the nose.
def nose_surface(x, z):
    u = abs(x)
    side = (u - 0.0155) / 0.0097
    axis = 0.738 + 0.0031 * side
    height = 0.0059 * (1 - 0.43 * clamp(side, -1, 1))
    radius = hypot(side, (z - axis) / height)
    hollows = 1 - smooth(radius, 0.58, 1.06)
    rim = exp(-(((radius - 1.07) / 0.23) ** 2)) * smooth(z, 0.731, 0.744)
    groove = exp(-((x / 0.0015) ** 2)) * smooth(z, 0.751, 0.73)
    wing_line = 0.731 + 0.009 * smooth(u, 0.018, 0.031)
    wing = exp(-(((z - wing_line) / 0.0011) ** 2)) * smooth(u, 0.014, 0.024)
    offset = 0.0019 * rim - 0.0073 * hollows - 0.0014 * groove - 0.0022 * wing
    tint = mix(color("201f24"), color("343035"), smooth(z, 0.718, 0.759))
    tint = mix(tint, color("070709"), max(hollows, wing * 0.94, groove * 0.76))
    return offset, tint


leather = []
for y, w, h in [(0.693, 0.019, 0.012), (0.699, 0.025, 0.016), (0.707, 0.029, 0.019), (0.717, 0.032, 0.021)]:
    ring = []
    for j in range(88):
        a = j * pi / 44
        x = w * cos(a) * (1 + 0.22 * sin(a))
        z = 0.738 + h * sin(a)
        ring.append(vertex((x, -y, z), color("27252a") * uniform(0.81, 1.16), skull))
    add_section(leather, ring, 2)

for i in range(1, 27):
    r = 1 - i / 26.01
    ring = []
    for j in range(88):
        a = j * pi / 44
        z = 0.738 + 0.021 * sin(a) * r
        x = 0.032 * cos(a) * r * (1 + 0.22 * sin(a) * r)
        offset, tint = nose_surface(x, z)
        depth = 0.717 + 0.023 * (1 - r * r) ** 0.45 + offset + uniform(-0.00015, 0.00015)
        ring.append(vertex((x, -depth, z), tint * uniform(0.73, 1.14), skull))
    add_section(leather, ring, 2)
face(leather[-1], 2)
for ring in leather:
    for index in ring:
        p = verts[index]
        p.x *= .844
        p.z += .002 * (p.z - .738) / .021 - .001


iris_uv, lid_axes = {}, {}
for sign, name in [(-1, "L"), (1, "R")]:
    for k in range(10):
        y = uniform(-0.693, -0.655)
        z = uniform(0.708, 0.727)
        x = (0.046 + (y + 0.655) * 0.091) * (1 - 0.5 * ((z - 0.727) / 0.043) ** 2)
        bead((sign * x, y, z), (0.0011, 0.0015, 0.00095), frost, skull, 6, 3, 2)
        if k % 2 == 1:
            length = uniform(0.023, 0.042)
            points = [
                (sign * (x - 0.004), y, z, 0.000155, 0.000155),
                (sign * (x + length * 0.5), y + length * 0.28, z - length * 0.22, 0.000115, 0.000115),
                (sign * (x + length), y + length * 0.72, z - length * 0.64, 0.000055, 0.000055),
            ]
            loft(points, 4, oat, skull, axis=Vector((0, 0, 1)), material=2)

    # A spherical globe turns independently inside each socket. The UV origin of
    # the iris sits on its optical axis, slightly medial to the socket normal.
    region = "ocular"
    outward = Vector((sign * 0.584, -0.811, -0.014)).normalized()
    tangent = Vector((sign * 0.811, 0.584, 0.041)).normalized()
    up = (outward.cross(tangent) * sign).normalized()
    tangent = (up.cross(outward) * sign).normalized()
    radius = 0.0192
    center = Vector((sign * 0.051, -0.585, 0.767)) - outward * 0.0132
    globe = bone("Eye." + name, center, skull)
    blink = bone("Lid." + name, center, skull)
    lid_axes[name] = tangent * sign
    iris_axis = (outward - 0.183 * tangent + 0.025 * up).normalized()
    iris_x = (up.cross(iris_axis) * sign).normalized()
    iris_y = (iris_axis.cross(iris_x) * sign).normalized()
    sphere = []
    for i in range(33):
        theta = 0.002 + (pi - 0.004) * i / 32
        ring = []
        for j in range(56):
            az = 2 * pi * j / 56
            tx, ty = sin(theta) * cos(az), sin(theta) * sin(az)
            normal = iris_axis * cos(theta) + iris_x * tx + iris_y * ty
            p = center + normal * radius
            vi = vertex(p, color("4d3221"), globe)
            iris_uv[vi] = (0.5 + tx * 0.495, 0.5 + ty * 0.495) if i <= 16 else (0.0, 0.0)
            coat_normals[vi] = normal
            ring.append(vi)
        add_section(sphere, ring, 5)
    face(sphere[0][::-1], 5)
    face(sphere[-1], 5)

    # Skin follows arcs about the same axis as the underlying globe. Additional
    # clearance in the outer fold keeps it outside the cornea while closing.
    for upper in (True, False):
        previous = []
        for layer, (angle, extra, pigment, motion) in enumerate([
            (0, 0.00036, "131119", 1), (0.063, 0.00073, "100e11", 1),
            (0.124, 0.00124, "18151a", 0.97), (0.204, 0.00146, "312927", 0.93),
            (0.34, 0.00174, "443732", 0.83), (0.515, 0.0021, "675b4f", 0.66),
            (0.719, 0.0027, "5c524b", 0.45), (0.99, 0.00265, "696059", 0.23),
            (1.26, 0.0028, "877a6d", 0.10), (1.55, 0.0035, "645d57", 0)
        ]):
            ring = []
            for j in range(61):
                u = j / 30 - 1
                xr = 0.01495 * u
                aperture = max(0, 1 - u * u) ** 0.67
                r = radius + extra
                x = xr * (1.0 + angle * 0.31)
                yz = math.sqrt(max(0.0000001, r * r - x * x))
                edge = math.asin((0.00748 if upper else 0.00665) * aperture / math.sqrt(radius**2 - xr**2))
                a = (1 if upper else -1) * (edge + angle)
                p = center + tangent * x + (up * sin(a) + outward * cos(a)) * yz
                influence = skull
                if upper:
                    delta = edge + math.asin(0.0069 * aperture / math.sqrt(radius**2 - xr**2))
                    influence = blend(skull, blink, motion * delta / 0.758)
                ring.append(vertex(p, color(pigment), influence))
            if previous:
                for j in range(60):
                    face((previous[j], previous[j + 1], ring[j + 1], ring[j]), 6)
            previous = ring
    region = "cheek"
    cheek_start = len(verts)
    cheek = loft(
        [
            (sign * 0.081, -0.469, 0.728, 0.018, 0.021),
            (sign * 0.083, -0.501, 0.725, 0.030, 0.043),
            (sign * 0.08, -0.527, 0.727, 0.028, 0.043),
            (sign * 0.073, -0.55, 0.73, 0.025, 0.035),
            (sign * 0.063, -0.570, 0.736, 0.019, 0.026),
            (sign * 0.055, -0.59, 0.74, 0.008, 0.014),
        ],
        24,
        lambda p, a, i: interpolate(
            p.z, [(0.675, oat), (0.710, cream), (0.742, snow), (0.76, frost), (0.771, ash)]
        ),
        skull,
    )
    fur(cheek, 1400, 0.031, (sign * 0.28, 1, -0.32), depth=0.215)

    # Blend the normals from the skin out through the soft cheek tufts.
    for index in range(cheek_start, len(verts)):
        p = verts[index]
        coat_normals[index] = Vector((sign, (p.y + 0.472) * 7.2, (p.z - 0.731) * 9)).normalized()

    region = "ear"
    ear = bone("Ear." + name, (sign * 0.068, -0.465, 0.814), skull)
    ear_rows = [
        (0.06, -0.464, 0.779, 0.039, 0.038),
        (0.062, -0.463, 0.801, 0.056, 0.041),
        (0.064, -0.46, 0.821, 0.054, 0.039),
        (0.068, -0.459, 0.841, 0.055, 0.035),
        (0.071, -0.457, 0.86, 0.05, 0.033),
        (0.073, -0.454, 0.877, 0.043, 0.028),
        (0.075, -0.453, 0.892, 0.034, 0.021),
        (0.077, -0.452, 0.907, 0.026, 0.017),
        (0.079, -0.453, 0.921, 0.017, 0.013),
        (0.080, -0.454, 0.931, 0.009, 0.009),
        (0.081, -0.455, 0.934, 0.002, 0.004),
    ]
    ears = []
    for i, (x, y, z, w, h) in enumerate(ear_rows):
        ring = []
        for j in range(32):
            a = j * pi / 16
            u = cos(a)
            bowl = 0.026 * exp(-(((z - 0.868) / 0.046) ** 2)) * smooth(-sin(a), 0.46, 0.96)
            point = Vector(
                (
                    sign * (x - 0.007) + w * u * 0.91,
                    y + h * sin(a) + 0.36 * sign * u * w + bowl - 0.013 * smooth(z, 0.821, 0.914),
                    z,
                )
            )
            c = interpolate(
                -sin(a),
                [
                    (-1, black),
                    (-0.49, coal),
                    (0.43, coal),
                    (0.58, frost),
                    (0.71, cream),
                    (0.8, oat),
                    (0.93, color("8e7367")),
                    (1, color("3a2d29")),
                ],
            )
            c = mix(c, black, smooth(z, 0.905, 0.936))
            ring.append(vertex(point, c, ear))
        add_section(ears, ring)
    face(ears[-1])
    fur(ears, 1910, 0.013, (-sign * 0.26, -0.03, 1), lambda p: p.z > 0.92, 0.19)
    fur(ears, 680, 0.021, (-sign * 0.21, -0.37, 1), lambda p: p.y > -0.470 or p.z > 0.904, 0.25)
    region = "features"


region = "leg"
leg_bones = []
for s, side in [(-1, "L"), (1, "R")]:
    for rear in (False, True):
        label = ("Hind" if rear else "Fore") + "." + side
        x = s * (0.094 if rear else 0.091)
        pivots = (
            [(0.317, 0.536), (0.188, 0.303), (0.392, 0.149), (0.356, 0.062)]
            if rear
            else [(-0.291, 0.518), (-0.187, 0.315), (-0.276, 0.133), (-0.292, 0.063)]
        )
        limb = []
        for i, (y, z) in enumerate(pivots):
            limb.append(
                bone(
                    label + "." + ("Upper", "Lower", "Pastern", "Paw")[i],
                    (x, y, z),
                    limb[-1] if i else spine,
                )
            )
        leg_bones.append((rear, s, limb, pivots))

        def leg_weight(q, a, i, limb=limb):
            z = q.z
            if z > 0.4:
                return blend(limb[0], spine, smooth(z, 0.42, 0.569))
            if z > 0.201:
                return blend(limb[0], limb[1], smooth(z, 0.386, 0.241))
            if z > 0.089:
                return blend(limb[1], limb[2], smooth(z, 0.19, 0.099))
            return blend(limb[2], limb[3], smooth(z, 0.089, 0.048))

        def leg_color(q, a, i, rear=rear):
            t = q.z + 0.022 * sin(a) + uniform(-0.02, 0.02)
            if rear:
                t -= 0.046 * sin(a)
            return interpolate(
                t,
                [
                    (0, oat),
                    (0.05, cream),
                    (0.17, snow),
                    (0.28, cream),
                    (0.299, oat),
                    (0.349, frost),
                    (0.442, ash),
                    (0.528, black),
                ],
            )

        shape = (
            [
                (0.303, 0.581, 0.033, 0.046),
                (0.303, 0.558, 0.053, 0.076),
                (0.30, 0.518, 0.064, 0.112),
                (0.294, 0.458, 0.068, 0.124),
                (0.275, 0.411, 0.064, 0.125),
                (0.252, 0.369, 0.061, 0.114),
                (0.222, 0.328, 0.058, 0.095),
                (0.217, 0.296, 0.053, 0.085),
                (0.226, 0.261, 0.048, 0.070),
                (0.252, 0.235, 0.045, 0.065),
                (0.289, 0.215, 0.039, 0.060),
                (0.33, 0.197, 0.033, 0.052),
                (0.359, 0.178, 0.029, 0.045),
                (0.375, 0.157, 0.027, 0.036),
                (0.382, 0.141, 0.026, 0.031),
                (0.376, 0.119, 0.023, 0.028),
                (0.368, 0.099, 0.022, 0.025),
                (0.361, 0.077, 0.023, 0.027),
                (0.355, 0.058, 0.029, 0.032),
                (0.35, 0.044, 0.031, 0.03),
            ]
            if rear
            else [
                (-0.223, 0.606, 0.043, 0.071),
                (-0.249, 0.559, 0.057, 0.093),
                (-0.26, 0.512, 0.064, 0.102),
                (-0.254, 0.465, 0.063, 0.096),
                (-0.246, 0.415, 0.059, 0.09),
                (-0.231, 0.382, 0.054, 0.079),
                (-0.219, 0.353, 0.05, 0.067),
                (-0.211, 0.328, 0.047, 0.062),
                (-0.21, 0.306, 0.044, 0.058),
                (-0.218, 0.281, 0.042, 0.051),
                (-0.235, 0.255, 0.038, 0.044),
                (-0.245, 0.229, 0.035, 0.039),
                (-0.256, 0.204, 0.031, 0.036),
                (-0.263, 0.176, 0.029, 0.034),
                (-0.272, 0.151, 0.028, 0.032),
                (-0.276, 0.126, 0.031, 0.033),
                (-0.282, 0.104, 0.028, 0.029),
                (-0.29, 0.085, 0.028, 0.027),
                (-0.292, 0.065, 0.031, 0.032),
                (-0.295, 0.049, 0.032, 0.033),
            ]
        )
        sections = loft(
            [(x, y, z, w, r) for y, z, w, r in shape], 19, leg_color, leg_weight, axis=left, jitter=0.018
        )
        fur(sections, 1690, 0.031 if rear else 0.023, (0, 0.38, -0.94), lambda p: p.z < 0.05)
        if rear:
            fur(sections, 1050, 0.062, (0, 0.68, -0.96), lambda p: p.y < 0.335 or p.z < 0.21 or p.z > 0.51)

        y = pivots[-1][0]
        pad = loft(
            [
                (x, y + 0.036, 0.038, 0.018, 0.022),
                (x, y + 0.021, 0.039, 0.032, 0.035),
                (x, y - 0.002, 0.039, 0.039, 0.036),
                (x, y - 0.023, 0.037, 0.043, 0.033),
                (x, y - 0.043, 0.032, 0.041, 0.027),
                (x, y - 0.058, 0.027, 0.029, 0.021),
            ],
            16,
            lambda p, a, i: cream if sin(a) > -0.6 else oat,
            limb[3],
            vertical=True,
        )
        fur(pad, 330, 0.016, (0, -0.42, -0.92), lambda p: p.z < 0.02, 0.19)
        for k in range(4):
            px = x + (k - 1.5) * 0.022
            py = y - 0.066 + 0.012 * abs(k - 1.5)
            bead(
                (px, py, 0.024),
                (0.014, 0.023, 0.020),
                cream if k in (1, 2) else color("d9c9af"),
                limb[3],
                9,
                5,
            )
            bead((px, py - 0.019, 0.016), (0.006, 0.008, 0.0047), ash, limb[3], 6, 3)

region = "tail"
tail_pts = [
    (0.326, 0.549, 0.042),
    (0.375, 0.552, 0.056),
    (0.411, 0.548, 0.060),
    (0.46, 0.543, 0.064),
    (0.50, 0.532, 0.070),
    (0.54, 0.512, 0.075),
    (0.579, 0.486, 0.075),
    (0.612, 0.452, 0.073),
    (0.646, 0.419, 0.068),
    (0.68, 0.392, 0.062),
    (0.717, 0.375, 0.056),
    (0.758, 0.368, 0.049),
    (0.794, 0.371, 0.038),
    (0.828, 0.382, 0.026),
    (0.847, 0.397, 0.018),
    (0.873, 0.418, 0.004),
]
tail = [bone("Tail.01", (0, 0.34, 0.55), spine)]
for i in [4, 8, 12]:
    tail.append(bone(f"Tail.{len(tail) + 1:02d}", (0, *tail_pts[i][:2]), tail[-1]))


def tail_weight(q, a, i):
    t = i / 4 + 0.5
    if t >= 3:
        return tail[-1]
    return blend(tail[int(t)], tail[int(t) + 1], t % 1)


def tail_color(q, a, i):
    t = sin(a) + uniform(-0.12, 0.12)
    c = interpolate(t, [(-1, coal), (-0.56, black), (-0.08, ash), (0.31, frost), (0.62, cream), (1, snow)])
    return mix(c, frost, smooth(i + uniform(-0.52, 0.52), 10, 14))


brush = loft([(0, y, z, w, w * 1.31) for y, z, w in tail_pts], 33, tail_color, tail_weight, jitter=0.013)
fur(brush, 6130, 0.072, lambda p, i: (0, 1, -0.68 + 0.065 * i), depth=0.32)
region = "harness"


# The rescue vest follows the rib cage. Separate panels leave room for the shoulder blades.
def jacket(y, a, d=0):
    w = interpolate(
        y,
        [
            (-0.285, 0.172),
            (-0.231, 0.170),
            (-0.155, 0.167),
            (-0.089, 0.161),
            (0.001, 0.15),
            (0.064, 0.141),
            (0.103, 0.138),
        ],
    )
    h = interpolate(
        y,
        [
            (-0.285, 0.227),
            (-0.244, 0.211),
            (-0.187, 0.210),
            (-0.15, 0.206),
            (-0.091, 0.203),
            (-0.008, 0.19),
            (0.088, 0.182),
        ],
    )
    ripple = 0.0017 * sin(42 * y + 8 * a) + 0.0009 * sin(21 * a - 33 * y)
    h -= smooth(-sin(a), 0.01, 0.87) * (0.021 + 0.013 * smooth(y, -0.08, 0.05))
    w -= smooth(-sin(a), 0.05, 0.74) * 0.012
    return Vector(((w + d + ripple) * cos(a), y, 0.49 + (h + d + ripple) * sin(a)))


def panel(back, front, a0, a1, depth, c, rows=4, count=30, material=0):
    rings = []
    for i in range(rows + 1):
        y = mix(back, front, i / rows)
        ring = []
        for j in range(count + 1):
            a = mix(a0, a1, j / count)
            p = jacket(y, a, depth)
            ring.append(vertex(p, c * uniform(0.86, 1.05), spine))
            if i and j:
                face((rings[-1][j - 1], rings[-1][j], ring[j], ring[j - 1]), material)
        rings.append(ring)


panel(0.085, -0.254, -0.27, pi + 0.27, 0.001, darkred, 10)
panel(0.075, -0.247, -0.217, pi + 0.217, 0.003, color("dc4316"), 30, 56)
panel(0.078, -0.25, 1.23, pi - 1.23, 0.005, color("91290d"), 18, 10)
for angle in (-0.268, pi + 0.268, 1.21, pi - 1.21):
    tube([jacket(mix(0.085, -0.254, i / 11), angle, 0.004) for i in range(12)], 0.004, ink, spine)
for y in (0.053, -0.204):
    panel(y + 0.022, y - 0.022, -pi / 2, 3 * pi / 2, 0.007, ink, 2, 48)
    panel(y + 0.014, y - 0.014, -pi / 2, 3 * pi / 2, 0.008, rubber, 2, 48)
    panel(y + 0.007, y - 0.007, -0.37, pi + 0.37, 0.010, trim, 3, 48)
    for angle in (0.85, pi - 0.85):
        panel(y + 0.028, y - 0.028, angle - 0.15, angle + 0.15, 0.013, ink, 2, 6)
        panel(y + 0.019, y - 0.019, angle - 0.108, angle + 0.108, 0.016, ash, 2, 6, 1)
        panel(y + 0.016, y - 0.016, angle - 0.072, angle + 0.072, 0.018, ink, 2, 6)
for s in (-1, 1):
    center = 0.346 if s == 1 else pi - 0.346
    panel(0.004, -0.151, center - 0.354, center + 0.354, 0.008, darkred, 6, 9)
    panel(-0.002, -0.145, center - 0.321, center + 0.321, 0.010, color("252a30"), 6, 9)
    panel(-0.056, -0.091, center - 0.237, center + 0.237, 0.012, snow, 3, 8)
    panel(-0.025, -0.122, center - 0.084, center + 0.084, 0.0123, snow, 6, 4)
    panel(0.002, -0.149, center + 0.445 * s, center + 0.522 * s, 0.006, color("ffc16e"), 6, 5)

handle = [
    (0, 0.052, 0.683),
    (0, 0.04, 0.711),
    (0, 0.011, 0.744),
    (0, -0.017, 0.750),
    (0, -0.111, 0.753),
    (0, -0.15, 0.746),
    (0, -0.181, 0.709),
    (0, -0.207, 0.694),
]
loft([(*p, 0.017, 0.009) for p in handle], 10, ink, spine)
loft(
    [
        (0, -0.002, 0.747, 0.019, 0.011),
        (0, -0.018, 0.75, 0.021, 0.014),
        (0, -0.105, 0.753, 0.021, 0.014),
        (0, -0.126, 0.75, 0.019, 0.011),
    ],
    10,
    rubber,
    spine,
)
loft(
    [
        (0, 0.074 + 0.031 * cos(i * pi / 10), 0.679 + 0.03 * sin(i * pi / 10), 0.004, 0.004)
        for i in range(21)
    ],
    7,
    trim,
    spine,
    material=1,
)

# Webbing bartacks, piped edges, keeper straps and small hardware break up the large panels.
canvas = color("b13116")
thread = color("f7b487")
stitch = color("82735c")
for sign in (-1, 1):
    center = 0.346 if sign == 1 else pi - 0.346
    for offset in (-0.292, 0.292):
        for i in range(13):
            y = -0.0102 - 0.0102 * i
            a = center + offset
            panel(y, y - 0.0053, a - 0.0031, a + 0.0031, 0.0114, stitch, 1, 1)
    for y in (-0.0105, -0.1355):
        for i in range(13):
            a = center - 0.298 + i * 0.046
            panel(y + 0.00076, y - 0.00076, a, a + 0.023, 0.0114, stitch, 1, 1)
    for i in range(26):
        y = 0.064 - 0.01163 * i
        a = -0.174 if sign == 1 else pi + 0.174
        panel(y, y - 0.0063, a - 0.0036, a + 0.0036, 0.0041, thread, 1, 1)
    a = 0.88 if sign == 1 else pi - 0.88
    for y in (0.054, -0.204):
        for side in (-1, 1):
            u = y + side * 0.022
            panel(u + 0.0045, u - 0.0045, a - 0.10, a + 0.10, 0.0157, rubber, 2, 6)
        for i in range(3):
            u = y - 0.006 + 0.006 * i
            panel(u + 0.0012, u - 0.0012, a - 0.059, a + 0.059, 0.020, ash * 0.63, 1, 4)
        for i in range(8):
            u = a - 0.32 + i * 0.026
            panel(y + 0.018, y - 0.018, u, u + 0.005, 0.0107, rubber, 1, 1)
    a = 1.055 if sign == 1 else pi - 1.055
    panel(-0.004, -0.147, a - 0.070, a + 0.070, 0.0048, ink, 5, 6)
    panel(-0.006, -0.145, a - 0.048, a + 0.048, 0.0064, rubber, 5, 6)
    for i in range(13):
        y = -0.0096 - 0.0102 * i
        panel(y, y - 0.0053, a - 0.003, a + 0.003, 0.008, ash, 1, 1)
    y = -0.118
    flap = [jacket(y, a, 0.009), jacket(y + 0.017, a, 0.015), jacket(y + 0.037, a, 0.012)]
    tube(flap, 0.0038, silver, spine, 6, 1)
    tab = [
        jacket(y + 0.026, a, 0.018),
        jacket(y - 0.016, a + sign * 0.026, 0.021),
        jacket(y - 0.038, a + sign * 0.023, 0.018),
    ]
    loft([(*p, 0.008, 0.002) for p in tab], 8, ink, spine, axis=Vector((0, 0, 1)))
for y in (0.021, -0.163):
    panel(y + 0.016, y - 0.016, 1.29, pi - 1.29, 0.008, canvas, 4, 10)
    panel(y + 0.008, y - 0.008, 1.34, pi - 1.34, 0.011, rubber, 3, 8)
for p in (0.036, -0.194):
    for i in range(8):
        a = 1.295 + i * 0.063
        panel(p + 0.00065, p - 0.00065, a, a + 0.033, 0.0134, stitch, 1, 1)
for y in [-0.016 - 0.011 * i for i in range(9)]:
    z = 0.749 - 0.031 * y
    loft([(0, y + 0.001, z, 0.022, 0.0146), (0, y - 0.001, z, 0.022, 0.0146)], 9, ink, spine, caps=False)
for side in (-1, 1):
    x = 0.018 * side
    tube(
        [(x, -0.010, 0.756), (x, -0.036, 0.757), (x, -0.105, 0.759), (x, -0.111, 0.759)],
        0.0018,
        ash * 0.72,
        spine,
    )


# The neutral standing pose lifts the head and gives the tail a relaxed downward arc.
def shape(p, group):
    if group in ("face", "chin", "ear", "cheek", "features"):
        p.z += 0.036 + 0.094 * (p.y + 0.587)
        p.y -= 0.012 * smooth(p.y, -0.606, -0.45)
        if group == "ear":
            p.x *= 1 + 0.09 * smooth(p.z, 0.861, 0.965)
            p.z -= 0.016 * smooth(p.z, 0.866, 0.996)
        # Broader zygomatic arch, short stop and a full, softly squared muzzle.
        muzzle = smooth(-p.y, 0.589, 0.67)
        jowl = smooth(-p.y, 0.46, 0.54) * smooth(-p.y, 0.618, 0.563)
        p.x *= 1.035 + 0.10 * muzzle + 0.085 * jowl * smooth(p.z, 0.777, 0.712)
        p.z += 0.15 * (p.z - 0.746) * muzzle
        p.z -= 0.0032 * jowl * smooth(p.z, 0.779, 0.687)
        p.y += 0.133 * max(0, -p.y - 0.596)
    if group == "ruff":
        t = smooth(p.z, 0.535, 0.75)
        p.z += 0.064 * t
        p.x *= 1 + 0.034 * t
        p.y -= 0.041 * t
    if group == "leg":
        if p.y < 0:
            p.y -= 0.041 * exp(-(((p.z - 0.318) / 0.119) ** 2))
        else:
            p.y += 0.055 * smooth(p.z, 0.39, 0.094)
            p.x *= 1 - 0.154 * smooth(p.z, 0.397, 0.560)
    if group == "tail":
        t = clamp((p.y - 0.355) / 0.52)
        p.y -= 0.131 * t - 0.17 * (p.z - 0.493)
        p.z -= 0.245 * t
        p.x *= 1.24


for name, (point, parent) in bones.items():
    if name.startswith(("Head", "Jaw", "Ear", "Eye", "Lid", "Tongue")):
        shape(point, "features")
    if name.startswith(("Hind", "Fore")):
        shape(point, "leg")
    if name.startswith("Tail"):
        shape(point, "tail")

for _, _, limb, pivots in leg_bones:
    for i, part in enumerate(limb):
        origin = bones[part][0]
        pivots[i] = (origin.y, origin.z)

bind_positions = [p.copy() for p in verts]
for position, group in zip(verts, regions):
    if group == "ocular":
        sign = 1 if position.x > 0 else -1
        origin = Vector((sign * 0.051, -0.585, 0.767)) - Vector((sign * 0.584, -0.811, -0.014)).normalized() * 0.0132
        position += bones["Eye.R" if sign > 0 else "Eye.L"][0] - origin
    else:
        shape(position, group)

for index, p in enumerate(bind_positions):
    if regions[index] not in ("face", "cheek", "ruff") or abs(p.x) < 0.053:
        continue
    blend_weight = smooth(abs(p.x), 0.053, 0.099)
    blend_weight *= smooth(p.y, -0.597, -0.536) * smooth(p.y, -0.344, -0.441)
    blend_weight *= smooth(p.z, 0.589, 0.688) * smooth(p.z, 0.825, 0.774)
    if blend_weight > 0:
        lateral = Vector((math.copysign(1, p.x), (p.y + 0.423) * 5, (p.z - 0.744) * 8)).normalized()
        n = coat_normals.get(index, lateral)
        coat_normals[index] = mix(n, lateral, blend_weight).normalized()


# Fit the coat around the eye openings, including the fine guard hairs. This
# leaves a narrow pigmented rim between the corneal surface and the fur.
for sign, name in [(-1, "L"), (1, "R")]:
    origin = bones["Eye." + name][0]
    axis = Vector((sign * 0.584, -0.811, -0.014)).normalized()
    lateral = lid_axes[name] * sign
    vertical = (axis.cross(lateral) * sign).normalized()
    for i, p in enumerate(verts):
        if regions[i] not in ("face", "cheek"):
            continue
        delta = p - origin
        if delta.length > 0.037:
            continue
        x = delta.dot(lateral)
        z = delta.dot(vertical)
        depth = delta.dot(axis)
        outline = ((abs(x) / 0.01568)**1.61 + (abs(z) / 0.00785)**1.61)**(1 / 1.61)
        weight = (1 - smooth(outline, 1.58, 2.23)) * smooth(depth, -0.005, 0.005)
        if weight <= 0:
            continue
        lid_radius = mix(0.0176, 0.0235, smooth(outline, 0.98, 1.39))
        top = math.sqrt(max(0.000003, lid_radius**2 - x * x - z * z))
        p += axis * weight * (top - depth)
        shade = 1 - smooth(outline, 1.17, 1.77)
        colors[i] = mix(colors[i], color("251d19"), shade * weight * 0.97)
        normal = (p - origin).normalized()
        coat_normals[i] = mix(coat_normals.get(i, axis), normal, weight * 0.54).normalized()

# A single rig drives the coat, skin and search equipment.
mesh = bpy.data.meshes.new("Kite coat and rescue gear")
mesh.from_pydata(verts, [], faces)
mesh.update()
actor = bpy.data.objects.new("Kite", mesh)
scene.collection.objects.link(actor)
layer = mesh.color_attributes.new(name="Coat", type="BYTE_COLOR", domain="POINT")
for entry, c in zip(layer.data, colors):
    entry.color_srgb = (*c, 1.0)
for name, roughness in [
    ("Coat", 0.93),
    ("Glazed details", 0.42),
    ("Nose and eyelids", 0.61),
    ("Search canvas", 0.73),
    ("Tongue and gums", 0.43),
    ("Kite eyes", 0.16),
    ("Eye folds", 0.76),
]:
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.use_backface_culling = False
    nodes = material.node_tree.nodes
    shader = nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = roughness
    vertex_color = nodes.new(type="ShaderNodeVertexColor")
    vertex_color.layer_name = "Coat"
    material.node_tree.links.new(vertex_color.outputs["Color"], shader.inputs["Base Color"])
    mesh.materials.append(material)
for p, mat in zip(mesh.polygons, surfaces):
    p.material_index = mat
    p.use_smooth = True

mesh.normals_split_custom_set_from_vertices([coat_normals.get(i, (0, 0, 0)) for i in range(len(verts))])


def projection(p, group):
    """Match local coat regions to the side-on fur texture, before the rig changes posture."""
    x, y, z = abs(p.x), p.y, p.z
    if group == "tail":
        t = clamp((y - 0.34) * 1.61 + (0.55 - z) * 0.77)
        u = interpolate(t, [(0, 1124), (0.31, 1212), (0.58, 1274), (0.82, 1355), (1, 1392)])
        v = interpolate(t, [(0, 388), (0.31, 465), (0.58, 587), (0.82, 711), (1, 801)])
        baseline = interpolate(y, [(0.33, 0.55), (0.49, 0.53), (0.61, 0.45), (0.74, 0.37), (0.88, 0.41)])
        offset = (z - baseline) * 508 + (x - 0.05) * 207
        u += offset * (1 - 0.4 * t)
        v -= offset * 0.52
    elif group == "leg":
        if y < 0:
            by = interpolate(
                z, [(0, -0.319), (0.09, -0.285), (0.203, -0.256), (0.323, -0.212), (0.55, -0.245)]
            )
            ux = interpolate(z, [(0, 454), (0.08, 488), (0.16, 500), (0.36, 508), (0.57, 490)])
            u = ux + (y - by) * (0.580 - 0.17 * smooth(z, 0.13, 0.36)) * 1000 + (x - 0.095) * 267
            v = 967 - 911 * z + (x - 0.09) * 233
        else:
            by = interpolate(z, [(0, 0.338), (0.16, 0.375), (0.21, 0.303), (0.31, 0.218), (0.53, 0.299)])
            ux = interpolate(z, [(0, 1214), (0.185, 1212), (0.31, 1118), (0.46, 1082), (0.6, 1075)])
            u = ux + (y - by) * 561 + (x - 0.097) * 448
            v = 971 - 1004 * z + (x - 0.09) * 127
    elif group == "trunk":
        u = 744 + 935 * y + (x - 0.095) * 414
        v = 947 - 915 * z + (x - 0.083) * 211
    elif group == "ruff":
        u = 690 + 861 * y + 365 * (x - 0.11)
        v = 885 - 850 * z + 108 * (x - 0.11)
    elif group == "crest":
        u = 846 - 787 * (z - 0.795) + 286 * (y + 0.47)
        v = 352 + 477 * (x - 0.059) + 102 * (y + 0.472)
    elif group == "ear":
        u = 290 + 390 * (x - 0.067) + 138 * (y + 0.469)
        v = 134 - 794 * (z - 0.791) + (x - 0.067) * 92
    elif group == "chin":
        u = 267 + 349 * (y + 0.583) + 74 * (x - 0.043)
        v = 235 - 616 * (z - 0.672)
    elif group == "cheek":
        u = 219 + 652 * (y + 0.578) + (x - 0.062) * 151
        v = 217 - (z - 0.726) * 650 + (x - 0.065) * 167
    elif group == "face":
        v = 235 - 812 * (z - 0.704) + 92 * (x - 0.067)
        u = 206 + 514 * (y + 0.582) + 307 * (x - 0.057)
        u += smooth(z, 0.722, 0.765) * 39
        v += smooth(z, 0.803, 0.865) * 18
        u -= smooth(y, -0.591, -0.487) * 13
        if z > 0.751:
            u += 27 * smooth(x, 0.043, 0.008) * smooth(z, 0.834, 0.77)
            v -= 10 * smooth(x, 0.054, 0.007)
        soft = smooth(y, -0.637, -0.668) * smooth(z, 0.753, 0.712)
        u += 15 * soft
        v -= 5 * soft
    else:
        return (0.0, 0.0)
    return (u / 1536, 1 - v / 1024)


uvs = [iris_uv.get(i, projection(p, group)) for i, (p, group) in enumerate(zip(bind_positions, regions))]
layer_uv = mesh.uv_layers.new(name="FurProjection")
# Island boundaries keep the forehead and the back of the ears on distinct swatches.
for polygon in mesh.polygons:
    i = polygon.vertices[0]
    patch = regions[i]
    p = bind_positions[i]
    crest = (patch == "face" and p.y > -0.516 and p.z > 0.760) or (
        patch == "ear" and p.y > -0.456 + (abs(p.x) - 0.067) * 0.26
    )
    for j in polygon.loop_indices:
        index = mesh.loops[j].vertex_index
        layer_uv.data[j].uv = projection(bind_positions[index], "crest") if crest else uvs[index]


rig_data = bpy.data.armatures.new("Kite skeleton")
rig = bpy.data.objects.new("KiteRig", rig_data)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
for name, (origin, parent) in bones.items():
    b = rig_data.edit_bones.new(name)
    b.head = origin
    b.tail = origin + Vector((0, 0.043, 0))
    if parent:
        b.parent = rig_data.edit_bones[parent]
bpy.ops.object.mode_set(mode="OBJECT")
groups = {name: actor.vertex_groups.new(name=name) for name in bones}
for i, skin in enumerate(weights):
    for name, w in skin.items():
        if w > 0.00001:
            groups[name].add([i], w, "REPLACE")
actor.parent = rig
modifier = actor.modifiers.new("Skin", "ARMATURE")
modifier.object = rig
print("Kite mesh:", len(verts), "vertices,", len(mesh.loop_triangles), "triangles.", flush=True)


def angle_between(v, w):
    return atan2(w[1] - v[1], w[0] - v[0])


def solve_limb(rear, pts, step, lift, curl, offset, toe, lateral):
    """Plant each paw in world space, allowing the shoulder to yield under load."""
    a, b, c, d = pts
    l1, l2, l3 = [math.dist(u, v) for u, v in itertools.pairwise(pts)]
    x_shift, y_shift, z_shift = offset
    pastern = angle_between(c, d) + curl
    y = d[0] + step - l3 * cos(pastern) - a[0] - y_shift
    depth = a[1] + z_shift - d[1] - lift
    # A soft limit on extension prevents a sudden snap through a straight elbow.
    limit = math.sqrt((l1 + l2 - 0.0016) ** 2 - y * y) - l3 * sin(pastern)
    side = x_shift - lateral
    excess = math.sqrt(depth**2 + side**2 - lateral**2) - limit
    drop = 0.5 * (excess + hypot(excess, 0.004))
    depth -= drop
    length = math.sqrt(depth**2 + side**2 - lateral**2)
    roll = atan2(side, depth) + atan2(lateral, length)
    z = -length - l3 * sin(pastern)
    r = hypot(y, z)
    s = -1 if rear else 1
    thigh = atan2(z, y) + s * acos(clamp((l1 * l1 + r * r - l2 * l2) / (2 * l1 * r), -1, 1))
    shin = atan2(z, y) - s * acos(clamp((l2 * l2 + r * r - l1 * l1) / (2 * l2 * r), -1, 1))
    u = thigh - angle_between(a, b)
    v = shin - angle_between(b, c)
    return drop, ((u, roll, 0), (v - u, 0, 0), (curl - v, 0, 0), (toe - curl, -roll, 0))


def pause(t, start, arrive, leave, end):
    return smooth(t, start, arrive) - smooth(t, leave, end)


def pulse(t, center, width):
    return exp(-(((t - center) / width) ** 2))


def attention(t):
    """Short changes of focus with uneven holds. The ears lead each turn."""
    listen = pause(t, 0.91, 1.28, 2.73, 3.18)
    look_up = pause(t, 3.43, 3.92, 5.48, 6.43)
    glance = pause(t, 7.33, 7.65, 8.48, 8.91)
    check = pause(t, 10.71, 11.05, 11.68, 12.44)
    turn = 0.233 * listen - 0.083 * look_up - 0.253 * glance + 0.143 * check
    turn += 0.038 * pulse(t, 1.26, 0.14) - 0.041 * pulse(t, 7.63, 0.13)
    pitch = -0.068 * listen - 0.153 * look_up + 0.111 * glance - 0.034 * check
    pitch += 0.081 * pulse(t, 9.59, 0.29) + 0.031 * pulse(t, 9.88, 0.09)
    tilt = 0.111 * pause(t, 1.58, 1.92, 2.47, 2.89) - 0.068 * look_up + 0.044 * check
    return turn, pitch, tilt


def tail_pose(t, i, cycle, clip, sniff):
    lag = 0.052 * i
    a = t - lag
    lift = 0.021
    if clip in ("Trot", "Walk"):
        lift += (0.265 if clip == "Trot" else 0.119) * (1 if i == 0 else 0.27)
        swing = 0.82 * sin(cycle - i * 0.45 + 0.3)
        lift += 0.031 * cos(2 * cycle - i * 0.58)
    elif clip == "Bark":
        lift += 0.122 * pause(a, 0, 0.23, 0.65, 0.84)
        swing = sin(4 * pi * a) * pause(a, 0, 0.18, 0.62, 0.84)
    elif clip == "Scent":
        swing = 0.49 * sin(cycle - i * 0.37) * sniff
        lift += 0.077 * sniff
    else:
        first = pause(a, 0.97, 1.43, 1.74, 2.97)
        second = pause(a, 3.47, 3.99, 5.15, 6.48)
        last = pause(a, 10.92, 11.26, 11.77, 12.83)
        swing = 0.27 * sin(cycle * 2 - i * 0.17)
        swing += first * 0.61 * sin(7.4 * a) + second * sin(9.7 * a - 0.14 * (a - 4) ** 2)
        swing += last * 0.72 * sin(8.2 * a)
        lift += (0.051 * first + 0.124 * second + 0.072 * last) * (1 if i == 0 else 0.42)
    return lift, 0, (0.23 if i == 0 else 0.128) * swing


IDLE_FRAMES = 420
for p in rig.pose.bones:
    p.rotation_mode = "XYZ"
rig.animation_data_create()
for clip, duration in [("Idle", IDLE_FRAMES), ("Trot", 14), ("Walk", 26), ("Bark", 30), ("Scent", 60)]:
    action = bpy.data.actions.new(clip)
    rig.animation_data.action = action
    running = clip == "Trot"
    walking = clip == "Walk"
    scenting = clip == "Scent"
    barking = clip == "Bark"
    for frame in range(duration + 1):
        t = frame / scene.render.fps
        phase = frame / duration
        cycle = phase * 2 * pi
        emphasis = sin(pi * phase) ** 2
        sniff = pause(t, 0.06, 0.84, 1.2, 1.93) if scenting else 0
        bark = (exp(-(((phase - 0.31) * 15) ** 2)) + exp(-(((phase - 0.69) * 15) ** 2))) if barking else 0
        moving = running or walking
        idle = clip == "Idle"
        # A slightly longer exhale and varying breath intervals avoid mechanical oscillation.
        breath_angle = 5 * cycle + 0.43 * sin(2 * cycle) if idle else cycle
        breath = sin(breath_angle) - 0.16 * sin(2 * breath_angle)
        sway, surge, bob = 0.0, 0.0, 0.0031 * breath
        turn, pitch, tilt = 0.0, 0.0, 0.0
        neck_pitch = 0.011 * breath
        if idle:
            turn, pitch, tilt = attention(t)
            sway = 0.006 * sin(2 * cycle) - 0.016 * pause(t, 4.95, 5.45, 6.22, 7.11)
            sway += 0.008 * pause(t, 8.16, 8.84, 9.91, 10.88) - 0.018 * pulse(t, 12.79, 0.316)
            surge = 0.006 * sin(cycle) - 0.013 * pause(t, 0.88, 1.36, 2.67, 3.33)
            bob -= 0.006 * pulse(t, 5.28, 0.34) + 0.005 * pulse(t, 12.6, 0.33)
            neck_pitch += 0.39 * pitch
            pitch += 0.065 - 0.006 * breath
            turn += 0.012 * sin(3 * cycle) + 0.005 * sin(11 * cycle)
        elif moving:
            load = cos(2 * cycle - (2.72 if running else 3.36))
            bob = (-0.012 - 0.016 * load) if running else (-0.005 - 0.0057 * load)
            sway = (0.005 if running else 0.011) * sin(cycle + 0.12)
            neck_pitch = (0.4 if running else 0.13) - (0.033 if running else 0.017) * load
            pitch = (0.135 if running else 0.063) + (0.024 if running else 0.013) * sin(2 * cycle - 0.62)
            turn = 0.024 * sin(cycle - 0.36)
            tilt = 0.018 * sin(cycle + 0.37)
        elif barking:
            recoil = pulse(t, 0.41, 0.079) + pulse(t, 0.79, 0.079) * (1 - smooth(t, 0.94, 1))
            bob += 0.015 * bark - 0.008 * recoil
            surge = -0.018 * bark + 0.006 * recoil
            neck_pitch += -0.17 * bark + 0.046 * recoil
            pitch = -0.36 * bark + 0.084 * recoil
            turn = -0.034 * emphasis
        else:
            sample = pulse(t, 0.82, 0.065) + 0.87 * pulse(t, 1.03, 0.071) + pulse(t, 1.21, 0.053)
            neck_pitch += 1.47 * sniff + 0.032 * sample
            pitch = 1.267 * sniff + 0.042 * sample
            turn = 0.205 * sniff * sin(2 * cycle - 0.44)
            sway = 0.051 * turn
            surge = -0.015 * sniff
            bob -= 0.045 * sniff
        # Head leads a change in focus. The neck and ears settle independently.
        yaw = 0.37 * attention(t - 0.083)[0] if idle else 0.38 * turn
        rot = {spine: (0, 0, 0)}
        rot[neck] = (neck_pitch, 0.18 * tilt, yaw)
        rot[skull] = (pitch - neck_pitch, 0.82 * tilt, turn - yaw)
        # The jaw opens first. The relaxed tongue follows with a delayed roll at its tip.
        pant_phase = cycle * (24 if clip == "Idle" else 1 if running else 2)
        pant_phase += 0.36 * sin(cycle * 2) if clip == "Idle" else 0
        pant = sin(pant_phase) + 0.13 * sin(2 * pant_phase - 0.18)
        opening = 0.165 + 0.037 * pant + 0.015 * sin(cycle)
        reach = 0.644 + 0.100 * sin(pant_phase - 0.62) + 0.063 * sin(cycle)
        if idle:
            # Bring the tongue in when a sound catches the dog's attention.
            alert = max(pause(t, 0.83, 1.12, 2.06, 2.64), pause(t, 7.16, 7.53, 8.83, 9.46))
            reach *= 1 - smooth(alert, 0.0, 0.78)
            opening = mix(opening, 0.015, smooth(alert, 0.21, 1.0))
        if walking or running:
            opening = (0.259 if running else 0.207) + 0.029 * pant
            reach = (1.04 if running else 0.92) + 0.08 * sin(pant_phase - 0.68)
        if scenting:
            opening = 0.001 + 0.089 * (1 - sniff) ** 3
            reach = 0.22 * (1 - sniff) ** 4
        if barking:
            opening = 0.048 + 0.343 * bark
            reach = 0.06 + 0.21 * bark
        rot[jaw] = (opening, 0, 0)
        rot[tongue] = (0.005 * reach, 0.054 * reach * cos(cycle), 0.016 * reach * cos(cycle))
        rot[tongue_tip] = (reach * (0.60 + 0.13 * sin(pant_phase - 1.06)), 0.06 * reach, 0.012 * reach)
        for part, extension, lift in [(tongue, 0.021, -0.0027), (tongue_tip, 0.026, 0.0)]:
            muscle = rig.pose.bones[part]
            muscle.location = (0.0012 * sin(cycle) * reach, -extension * reach + 0.006 * (1 - min(reach, 1)), lift * reach)
            muscle.keyframe_insert("location", frame=frame)
        for side, s in [("L", -1), ("R", 1)]:
            flick, swivel, impact = 0.0, 0.0, 0.0
            if idle:
                events = (0.66, 3.14, 7.15, 9.63, 12.01) if s < 0 else (0.83, 2.12, 5.88, 8.78, 10.53)
                for j, event in enumerate(events):
                    flick += (0.79 + 0.19 * sin(4 * j)) * (
                        pulse(t, event, 0.054 + 0.014 * (j % 3)) - 0.22 * pulse(t, event + 0.141, 0.089)
                    )
                swivel = max(0, s * attention(t + 0.16)[0])
            elif moving:
                impact = (0.082 if running else 0.041) * cos(2 * cycle - 0.96 + s * 0.26)
            elif barking:
                impact = -0.139 * bark + 0.065 * recoil
            else:
                swivel = 0.129 * sniff
            rot["Ear." + side] = (
                -0.21 * flick + impact + 0.017 * breath + 0.26 * swivel,
                s * (0.149 * flick + 0.021 * breath - 0.148 * swivel - 0.35 * impact),
                s * (-0.17 * flick + 0.87 * swivel + 0.24 * impact),
            )
            seconds = frame / 30
            lid = 0.0
            if clip == "Idle":
                for n, when in enumerate([1.29, 4.61, 7.46, 8.02, 12.53]):
                    delta = seconds - when - (0.008 if s < 0 else 0)
                    lid += smooth(delta, -0.082, -0.013) * (1 - smooth(delta, 0.013, 0.114)) * (0.64 if n == 3 else 1.0)
            elif barking:
                lid = 0.47 * bark
            elif scenting:
                lid = 0.76 * exp(-(((phase - 0.65) * 21)**2))
            rot["Lid." + side] = Quaternion(lid_axes[side], 0.806 * lid).to_euler("XYZ")
        for i, name in enumerate(tail):
            rot[name] = tail_pose(t, i, cycle, clip, sniff)
        for rear, s, names, pts in leg_bones:
            step, lift, curl, toe = 0, 0, 0, 0
            slide, rise = 0, 0
            if moving:
                phase_offset = (0.485 if running else 0.235) if rear else 0
                stride_phase = (phase + (0.5 if s < 0 else 0) + phase_offset) % 1
                support = 0.42 if running else 0.61
                distance = duration / scene.render.fps / (0.47 if running else 1.65)
                stride = distance * support * 0.5
                if stride_phase <= support:
                    step = distance * stride_phase - stride
                else:
                    u = (stride_phase - support) / (1 - support)
                    # Match the stance velocity at both ends of the swing.
                    step = stride * cos(pi * u) + distance * (1 - support) * u * (1 - u) * (1 - 2 * u)
                    arc = sin(pi * u)
                    lift = (0.106 if running else 0.061) * arc**1.56 * (1.1 - 0.2 * u)
                    curl = (0.41 if running else 0.29) * sin(2 * pi * u) * arc
                    toe = (0.51 if running else 0.327) * arc**2 * (1.42 - 0.84 * u)
                slide = step * (0.108 if rear else 0.228)
                rise = (0.008 if rear else 0.014) * sin(2 * pi * (stride_phase - support + 0.046))
            elif idle and s > 0 and not rear:
                step = -0.04 * pause(t, 5.47, 5.81, 12.71, 13.01)
                lift = 0.032 * pulse(t, 5.62, 0.103) + 0.028 * pulse(t, 12.87, 0.091)
                toe = 4.6 * lift
            offset = sway, surge + slide, bob + rise
            lateral = bones[names[-1]][0].x - bones[names[0]][0].x
            drop, angles = solve_limb(rear, pts, step, lift, curl, offset, toe, lateral)
            shoulder = rig.pose.bones[names[0]]
            shoulder.location = (0, slide, rise - drop)
            shoulder.keyframe_insert("location", frame=frame)
            rot.update(zip(names, angles))
        # Expand the chest ruff on inhalation, keeping the skull at its original scale.
        expansion = 1 + (0.013 if idle else 0.003) * breath
        for part, scale in ((neck, expansion), (skull, 1 / expansion)):
            pose = rig.pose.bones[part]
            pose.scale = (scale,) * 3
            pose.keyframe_insert("scale", frame=frame)
        body = rig.pose.bones[spine]
        body.location = (sway, surge, bob)
        body.keyframe_insert("location", frame=frame)
        for name, values in rot.items():
            pose = rig.pose.bones[name]
            pose.rotation_euler = values
            pose.keyframe_insert("rotation_euler", frame=frame)
    rig.animation_data.action = None
    track = rig.animation_data.nla_tracks.new()
    track.name = clip
    strip = track.strips.new(clip, 0, action)
    strip.name = clip
    track.mute = True
scene.frame_start, scene.frame_end = 0, IDLE_FRAMES
for p in rig.pose.bones:
    p.rotation_euler = (0, 0, 0)
    p.location = (0, 0, 0)
    p.scale = (1, 1, 1)
scene.frame_set(0)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(folder / "Kite.blend"), compress=True)
bpy.ops.export_scene.gltf(
    filepath=str(folder.parents[1] / "public/models/kite.glb"),
    export_format="GLB",
    export_animation_mode="NLA_TRACKS",
    export_animations=True,
    export_skins=True,
    export_yup=True,
    export_force_sampling=True,
    export_frame_range=False,
    export_vertex_color="MATERIAL",
    export_texcoords=True,
    export_normals=True,
)


def pack_attributes(path):
    """Use standard glTF normalized accessors to reduce memory on mobile without a decoder."""
    source = path.read_bytes()
    header_size = struct.unpack_from("<I", source, 12)[0]
    header = json.loads(source[20 : 20 + header_size])
    data = memoryview(source)[28 + header_size :]
    replacements = {}
    for primitive in header["meshes"][0]["primitives"]:
        for key in ("COLOR_0", "TEXCOORD_0", "WEIGHTS_0"):
            accessor = header["accessors"][primitive["attributes"][key]]
            view_id = accessor["bufferView"]
            view = header["bufferViews"][view_id]
            if accessor["componentType"] != 5126:
                continue
            if accessor.get("byteOffset") or view.get("byteStride"):
                raise ValueError("Expected a single packed accessor per buffer view")
            start = view.get("byteOffset", 0)
            span = data[start : start + view["byteLength"]]
            values = np.frombuffer(span, dtype="<f4").reshape(accessor["count"], -1)
            if key == "TEXCOORD_0":
                packed = np.rint(np.clip(values, 0, 1) * 65535).astype("<u2")
                accessor["componentType"] = 5123
            else:
                packed = np.rint(np.clip(values, 0, 1) * 255).astype(np.int16)
                if key == "WEIGHTS_0":
                    # Integer skinning weights must sum to exactly one after rescaling.
                    major = np.argmax(values, axis=1)
                    packed[np.arange(len(packed)), major] += 255 - packed.sum(axis=1, dtype=np.int16)
                elif values.shape[1] == 3:
                    packed = np.pad(packed, ((0, 0), (0, 1)), constant_values=255)
                    accessor["type"] = "VEC4"
                packed = packed.astype(np.uint8)
                accessor["componentType"] = 5121
            accessor["normalized"] = True
            replacements[view_id] = packed.tobytes()
    binary = bytearray()
    for index, view in enumerate(header["bufferViews"]):
        start = view.get("byteOffset", 0)
        payload = replacements.get(index, data[start : start + view["byteLength"]])
        view["byteOffset"] = len(binary)
        view["byteLength"] = len(payload)
        binary.extend(payload)
        binary.extend(bytes(-len(binary) % 4))
    header["buffers"][0]["byteLength"] = len(binary)
    document = json.dumps(header, separators=(",", ":")).encode()
    document += b" " * (-len(document) % 4)
    result = struct.pack("<4sIII4s", b"glTF", 2, 28 + len(document) + len(binary), len(document), b"JSON")
    result += document + struct.pack("<I4s", len(binary), b"BIN\0")
    path.write_bytes(result + binary)


pack_attributes(folder.parents[1] / "public/models/kite.glb")


print("Kite model exported.", flush=True)
