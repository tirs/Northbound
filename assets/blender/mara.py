"""Build the Mara Voss field model, export its rig, and optionally render a turntable still.

blender -b --factory-startup --python assets/blender/mara.py -- --preview /tmp/mara.png
"""

import itertools
import math
import random
import sys
from functools import lru_cache
from math import acos, atan2, cos, pi, sin
from pathlib import Path

import bpy
from mathutils import Euler, Vector
from mathutils.bvhtree import BVHTree
from mathutils.noise import noise

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "public/models/mara.glb"
rng = random.Random(238)
V = Vector
TAU = 2 * pi
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
scene.render.fps_base = 1
vertices, colors, faces, weights, materials = [], [], [], [], []
bones = {}
binding = "Body"
CLOTH, METAL, SKIN, HAIR = range(4)
surface_id = CLOTH

# Palette in sRGB. Cloth and fittings share a single colour attribute.
ember, rust, coral, wine = "c94d29", "86301e", "e46939", "511e1c"
ink, rubber, web, obsidian = "20262b", "191c1e", "353635", "101517"
sand, olive, moss, canvas = "947b5b", "595948", "474835", "736f53"
cream, amber, brass, steel = "e6d3ad", "efa447", "b4844e", "a3a9a2"
navy, shale, ash, stone = "29333d", "394550", "526069", "707372"


@lru_cache(None)
def linear(hexcolor):
    return tuple(pow(int(hexcolor[i : i + 2], 16) / 255, 2.2) for i in (0, 2, 4))


def vert(p, col, amount=1.0):
    weights.append(binding(p) if callable(binding) else {binding: 1.0})
    vertices.append(tuple(p))
    c = linear(col)
    patina = noise(V(p) * 33) * 0.115 + noise(V(p) * 110) * 0.13
    lum = amount * (1.0 + patina + rng.uniform(-0.1, 0.1))
    colors.append((*[max(0, min(1, k * lum)) for k in c], 1.0))
    return len(vertices) - 1


def face(*ids):
    materials.append(surface_id)
    faces.append(ids)


def bridge(a, b):
    for i in range(len(a)):
        face(a[i - 1], a[i], b[i], b[i - 1])


def power(x, n):
    return math.copysign(abs(x) ** n, x)


def finer_rows(rows, frequency, shade, strength):
    refined = []
    for lower, upper in itertools.pairwise(rows):
        refined.append(lower)
        steps = max(1, min(4, math.ceil((upper[0] - lower[0]) / frequency)))
        for j in range(1, steps):
            t = j / steps
            geo = tuple(a * (1 - t) + b * t for a, b in zip(lower[:5], upper[:5]))
            c = lower[5] if len(lower) > 5 else shade
            lum = lower[6] if len(lower) > 6 else 1
            amp = lower[7] if len(lower) > 7 else strength
            refined.append((*geo, c, lum, amp))
    refined.append(rows[-1])
    return refined


def buckle_loop(path, radius, shade):
    tube(path, radius, shade, 5)
    for a, b in itertools.pairwise(path):
        start, finish = V(a), V(b)
        n = max(1, round((start - finish).length / 0.012))
        for j in range(n):
            u = (j + 0.12) / n
            v = (j + 0.6) / n
            offset = V((0, -radius, 0))
            tube([start.lerp(finish, u) + offset, start.lerp(finish, v) + offset], 0.00067, "b0a485", 4)


def loft(rows, col, n=18, shape=1, fabric=0, cap=True):
    """Stitch horizontal anatomical sections. Optional folds vary with height and azimuth."""
    rings = []
    if n >= 18 and (fabric > 0.38 or len(rows) > 24):
        rows = finer_rows(rows, 0.010, col, fabric)
        n += 10 if n < 30 else 14
    for row in rows:
        z, x, y, width, depth, *detail = row
        colour = detail[0] if detail else col
        shade = detail[1] if len(detail) > 1 else 1
        wrinkles = detail[2] if len(detail) > 2 else fabric
        ring = []
        for i in range(n):
            a = TAU * i / n
            u, v = power(cos(a), shape), power(sin(a), shape)
            p = V((x + width * u, y + depth * v, z))
            if wrinkles:
                w = noise(p * 19)
                phase = z * 113 + 3.75 * sin(a * 2 + z * 9) + 1.63 * w + u * 5 + v * 0.8
                pinch = sin(phase) - 0.35 * cos(phase * 2 + 0.76)
                fold = pinch * 0.73 + noise(p * 42) * 0.93 + noise(p * 97) * 0.26
                p.z += (w * 0.0085 + 0.0041 * cos(a * 3 + z * 23)) * wrinkles
                p.x += u * fold * 0.0073 * wrinkles
                p.y += v * fold * 0.0073 * wrinkles
                light = shade * max(0.53, 1 + 0.285 * fold * wrinkles)
            else:
                light = shade
            ring.append(vert(p, colour, light))
        if rings:
            bridge(rings[-1], ring)
        rings.append(ring)
    if cap:
        face(*reversed(rings[0]))
        face(*rings[-1])
    return rings


def box(c, sizes, col, r=0.16, n=12):
    x, y, z = c
    w, d, h = (k * 0.5 for k in sizes)
    bevel = min(w, d, h) * r
    loft(
        [
            (z - h, x, y, w - bevel, d - bevel, col, 0.7),
            (z - h + bevel, x, y, w, d),
            (z + h - bevel, x, y, w, d),
            (z + h, x, y, w - bevel, d - bevel, col, 1.18),
        ],
        col,
        n,
        0.22,
    )


def ball(c, radius, col, n=10, m=7, fuzz=0):
    x, y, z = c
    a, b, h = radius
    rows = []
    for i in range(m):
        t = -0.49 * pi + i * 0.98 * pi / (m - 1)
        rows.append((z + h * sin(t), x, y, a * cos(t), b * cos(t), col, 0.8 + 0.24 * sin(t)))
    loft(rows, col, n, 1, fuzz)


def tube(pts, r, col, n=6, closed=False):
    points = [V(p) for p in pts]
    prev = None
    rows = []
    for i, p in enumerate(points):
        left = points[i - 1] if i or closed else p
        right = points[(i + 1) % len(points)] if i + 1 < len(points) or closed else p
        tangent = (right - left).normalized()
        if prev is None:
            prev = V((0, 0, 1)) if abs(tangent.z) < 0.88 else V((1, 0, 0))
        u = (prev - tangent * prev.dot(tangent)).normalized()
        v = tangent.cross(u)
        prev = u
        radius = r[i] if isinstance(r, list) else r
        ring = []
        for j in range(n):
            a = j * TAU / n
            ring.append(vert(p + radius * (u * cos(a) + v * sin(a)), col))
        if rows:
            bridge(rows[-1], ring)
        rows.append(ring)
    if closed:
        bridge(rows[-1], rows[0])
    else:
        face(*reversed(rows[0]))
        face(*rows[-1])


def circle(fn, count=20):
    return [fn(i * TAU / count) for i in range(count)]


def blend(a, b, t):
    if t <= 0.001:
        return {a: 1}
    if t >= 0.999:
        return {b: 1}
    return {a: 1 - t, b: t}


def buckle(x, y, z, size=0.045):
    box((x, y, z), (size, 0.015, size * 0.76), rubber)
    box((x, y + 0.008, z), (0.64 * size, 0.006, 0.35 * size), stone)
    box((x, y + 0.009, z), (0.45 * size, 0.006, 0.19 * size), obsidian)


bones["Pelvis"] = (None, (0, 0, 0.905))
bones["Body"] = ("Pelvis", (0, 0, 1.005))
bones["Head"] = ("Body", (0, -0.018, 1.422))


# The shell extends over the top of the trousers; a short snow skirt follows each hip.
def torso_weight(p):
    leg = "Thigh.R" if p[0] > 0 else "Thigh.L"
    if p[2] < 0.91:
        return blend("Pelvis", leg, (0.91 - p[2]) * 7.9)
    return blend("Pelvis", "Body", (p[2] - 0.91) * 6.5)


binding = torso_weight
loft(
    [
        (z, 0, y, w, d, c, shade)
        for z, y, w, d, c, shade in [
            (0.805, 0.006, 0.212, 0.169, wine, 0.72),
            (0.816, 0.006, 0.218, 0.175, rust, 0.78),
            (0.834, 0.007, 0.219, 0.174, ember, 1),
            (0.844, 0.006, 0.213, 0.171, ember, 0.9),
            (0.867, 0.006, 0.216, 0.169, ember, 1),
            (0.892, 0.006, 0.21, 0.157, ember, 1),
            (0.909, 0.004, 0.203, 0.153, rust, 0.96),
            (0.918, 0.004, 0.208, 0.152, ember, 1),
            (0.947, 0.002, 0.197, 0.15, ember, 1),
            (0.973, 0.002, 0.189, 0.143, ember, 0.87),
            (0.985, 0.003, 0.189, 0.146, ember, 1),
            (0.999, 0, 0.169, 0.138, ember, 0.73),
            (1.03, 0, 0.169, 0.135, ember, 0.72),
            (1.06, 0, 0.174, 0.137, rust, 0.82),
            (1.069, 0, 0.186, 0.147, ember, 1),
            (1.091, 0, 0.178, 0.139, ember, 0.79),
            (1.126, -0.003, 0.185, 0.146, ember, 1),
            (1.157, -0.009, 0.185, 0.154, ember, 0.9),
            (1.181, -0.01, 0.191, 0.165, ember, 0.96),
            (1.214, -0.01, 0.193, 0.17, ember, 1),
            (1.24, -0.008, 0.201, 0.172, ember, 1),
            (1.27, -0.007, 0.205, 0.162, ember, 0.98),
            (1.305, 0.001, 0.209, 0.15, ember, 1),
            (1.324, 0.001, 0.216, 0.145, ember, 0.95),
            (1.352, 0.004, 0.211, 0.14, rust, 0.95),
            (1.378, 0.006, 0.211, 0.133, rust, 1),
            (1.4, 0, 0.193, 0.122, ember, 1),
            (1.418, -0.003, 0.13, 0.103, ember, 1),
            (1.442, -0.014, 0.09, 0.085, rust, 1),
        ]
    ],
    ember,
    32,
    0.78,
    0.72,
)
for dx, diam, col in [(0, 0.007, rust), (0.004, 0.006, ember), (-0.009, 0.001, coral)]:
    tube(
        [
            (dx, y, z)
            for z, y in [
                (0.816, -0.172),
                (0.9, -0.157),
                (1, -0.14),
                (1.07, -0.155),
                (1.13, -0.154),
                (1.206, -0.186),
                (1.249, -0.185),
                (1.3, -0.157),
                (1.36, -0.147),
                (1.42, -0.124),
            ]
        ],
        diam,
        col,
        7,
    )
for s in [-1, 1]:
    tube([(s * 0.079, -0.168, 1.26), (s * 0.069, -0.174, 1.215), (s * 0.063, -0.159, 1.154)], 0.005, wine)
    tube([(s * 0.104, -0.14, 0.979), (s * 0.144, -0.118, 0.926), (s * 0.166, -0.104, 0.878)], 0.005, wine)
    tube([(s * 0.107, -0.148, 0.98), (s * 0.146, -0.125, 0.926), (s * 0.169, -0.11, 0.878)], 0.003, coral)
    tube([(s * 0.07, -0.175, 1.256), (s * 0.066, -0.185, 1.227)], 0.003, amber)
    tube(
        [
            (s * 0.105, -0.116, 1.382),
            (s * 0.15, -0.107, 1.3),
            (s * 0.186, -0.076, 1.21),
            (s * 0.17, -0.068, 1.09),
        ],
        0.003,
        rust,
    )
loft(
    [
        (1.0, 0, 0, 0.188, 0.148),
        (1.014, 0, 0, 0.193, 0.151),
        (1.059, 0, 0, 0.192, 0.15),
        (1.069, 0, 0, 0.19, 0.152),
    ],
    moss,
    24,
    0.83,
)
loft([(1.015, 0, 0, 0.195, 0.154), (1.046, 0, 0, 0.195, 0.154)], ink, 24, 0.83)
buckle(0, -0.157, 1.03, 0.067)

# The parka uses a raised open collar so the mouth stays clear even during the reach.
binding = "Body"
loft(
    [
        (1.352, 0, 0, 0.138, 0.133, wine),
        (1.373, 0, 0.006, 0.148, 0.144, ember),
        (1.387, 0, 0, 0.146, 0.146, rust),
        (1.404, 0, 0, 0.158, 0.154, ember),
        (1.434, 0, 0, 0.149, 0.143, ember),
        (1.449, 0, -0.008, 0.127, 0.129, rust),
        (1.461, 0, -0.018, 0.115, 0.119, wine),
    ],
    ember,
    32,
    0.92,
    0.77,
)
binding = "Head"
# The inner collar fills the gap under the fleece as the head turns.
inner_collar = [
    (1.411, 0, -0.023, 0.124, 0.135, ink),
    (1.426, 0, -0.035, 0.126, 0.131, navy),
    (1.442, 0, -0.041, 0.123, 0.134, shale),
    (1.451, 0, -0.048, 0.119, 0.127, ink),
    (1.459, 0, -0.045, 0.117, 0.128, navy),
    (1.472, 0, -0.038, 0.106, 0.119, shale),
    (1.482, 0, -0.033, 0.096, 0.105, navy),
    (1.487, 0, -0.032, 0.087, 0.097, ink),
]
loft([(z, x, y, w * 0.86, d * 0.85, col) for z, x, y, w, d, col in inner_collar], navy, 32, 0.96, 0.74)
loft(
    [
        (1.45, 0, -0.034, 0.052, 0.054),
        (1.482, 0, -0.044, 0.048, 0.052),
        (1.519, 0, -0.052, 0.054, 0.059),
        (1.553, 0, -0.057, 0.064, 0.06),
    ],
    "af7057",
    26,
)


def sample(rows, distance):
    """Smooth nonuniform Hermite interpolation between anatomical sections."""
    if distance <= rows[0][0]:
        return rows[0][1:]
    if distance >= rows[-1][0]:
        return rows[-1][1:]
    i = next(i for i in range(len(rows) - 1) if distance <= rows[i + 1][0])
    q, a, b, r = rows[max(0, i - 1)], rows[i], rows[i + 1], rows[min(len(rows) - 1, i + 2)]
    step = b[0] - a[0]
    t = (distance - a[0]) / step
    return tuple(
        a[k] * (1 + t * t * (2 * t - 3))
        + b[k] * t * t * (3 - 2 * t)
        + step * (b[k] - q[k]) / (b[0] - q[0]) * t * (1 - t) ** 2
        - step * (r[k] - a[k]) / (r[0] - a[0]) * t * t * (1 - t)
        for k in range(1, len(a))
    )


def smooth01(x):
    t = max(0, min(1, x))
    return t * t * (3 - 2 * t)


# Height, half breadth, anterior projection and side-plane falloff in millimetres,
# relative to the menton. The skull is a continuous curved facial surface.
cranium = [
    (0, 6, 122, 9),
    (2, 14, 134, 18),
    (6, 22, 142, 24),
    (13, 33, 146, 34),
    (20, 41, 147, 45),
    (27, 49, 145, 53),
    (35, 55, 145, 62),
    (45, 61, 147, 70),
    (54, 64, 146.5, 75),
    (68, 67, 146.5, 78),
    (78, 70, 147, 83),
    (92, 71.5, 147.7, 87),
    (103, 71, 147, 87),
    (118, 70, 149, 87),
    (132, 71, 151.5, 89),
    (151, 71, 150, 90),
    (167, 70, 145, 86),
    (185, 67, 137, 80),
    (200, 59, 124, 64),
    (216, 37, 94, 48),
    (223, 16, 72, 27),
]
chin_z = 1.486
eye_z = 111
lip_z = 43
face_uv = {}


def gaussian(x, y, sx, sy):
    return math.exp(-((x / sx) ** 2 + (y / sy) ** 2))


def relief(x, h):
    """Orbit, cheek, bridge, alae, philtrum, lips, mental crease and chin."""
    ax = abs(x)
    eye = h - eye_z
    lip = h - lip_z
    value = 0
    brow = eye - 16 + ((ax - 32) * 0.115) ** 2
    value += 5.2 * gaussian(ax - 28, brow, 22, 7)
    value += 1.6 * gaussian(x, eye - 13, 9, 12)
    value -= 6.1 * gaussian(ax - 31, eye + 1, 19.6, 10.7)
    value += 4.2 * gaussian(ax - 31, eye, 12, 5.6)
    value += 1.4 * gaussian(ax - 31, eye - 4.8 + (ax - 31) ** 2 * 0.017, 13, 1.7)
    value -= 0.96 * gaussian(ax - 31, eye - 7 + (ax - 31) ** 2 * 0.012, 13, 1.4)
    value += 1.33 * gaussian(ax - 32, eye + 6 - (ax - 31) ** 2 * 0.014, 13, 2.4)
    value += 3.6 * gaussian(ax - 43, eye + 21, 17, 14)
    value -= 2.45 * gaussian(ax - 48, h - 56, 16, 17)
    value += 3.5 * gaussian(x, h - 109, 9.6, 20)
    value += 13 * gaussian(x, h - 88, 9, 21)
    value += 18.5 * gaussian(x, h - 75.4, 10.2, 9.7)
    value += 8.5 * gaussian(ax - 11.4, h - 70.5, 6.2, 5.3)
    value -= 3.0 * gaussian(ax - 8.8, h - 69.1, 3.7, 2)
    value += 4.6 * gaussian(x, h - 66.7, 3.1, 3.8)
    value -= 1.8 * gaussian(ax - 16.6, h - 70, 2.6, 5.1)
    value -= 2.8 * gaussian(x, h - 61, 13, 3.4)
    value += 1.05 * gaussian(ax - 4, h - 55, 2.6, 6.7)
    value -= 1.37 * gaussian(x, h - 56, 3.4, 6.3)
    value += 3.5 * gaussian(x, lip + 1, 23, 14)
    value -= 1.6 * gaussian(ax - (29 - 0.46 * (h - 42)), h - 52, 3.6, 13)
    split = lip - 0.65 * math.cos(x * 0.29) + 0.92 * (x / 23) ** 2
    value += 3.95 * gaussian(x, split - 3.25, 18.5, 3.9)
    value += 4.5 * gaussian(x, split + 4.1, 16.2, 4)
    value -= 2.0 * gaussian(x, split, 20, 1.02)
    value -= 2.61 * gaussian(ax - 22, split, 4.7, 3.8)
    value -= 2.43 * gaussian(x, h - 31, 16, 3.7)
    value += 2.2 * gaussian(x, h - 17.6, 15, 9)
    return value


def portrait_uv(x, h):
    # Portrait landmarks follow the same geometry stations as the face.
    y_px, center, scale = sample(image_landmarks, h)
    return ((center + x * scale) / portrait_width, 1 - max(1.0, y_px) / portrait_height)


portrait_width = 1254
portrait_height = 1254
image_landmarks = [
    (0, 1217, 632, 5.94),
    (25, 1065, 635, 5.97),
    (43, 955, 637, 5.98),
    (52, 900, 637, 5.99),
    (69, 795, 636, 5.97),
    (75, 756, 635, 5.97),
    (92, 656, 632.5, 5.91),
    (111, 540, 632, 5.98),
    (128, 435, 631, 5.94),
    (152, 289, 629, 6.01),
    (189, 67, 628, 6.04),
    (200, 9, 627, 6.16),
    (224, 3, 627, 6.16),
]
# Denser contour spacing around the lips, nostrils and eyes.
latitude = [i * 2.4 for i in range(13)]
latitude += [30 + i * 1.35 for i in range(70)]
latitude += [126 + i * 3.15 for i in range(31)]
surface_id = SKIN
previous = None
for h in latitude:
    width, depth, recede = sample(cranium, h)
    row = []
    for j in range(73):
        arc = (j / 36 - 1) * 1.5
        x = width * sin(arc)
        curve = recede * (1 - cos(arc)) ** 1.16
        d = depth - curve + relief(x, h)
        d += 0.43 * sin(0.15 * h + 0.035 * x) * math.tanh(0.04 * x)
        p = (x * 0.001, -d * 0.001, chin_z + h * 0.001)
        idx = vert(p, "ffffff")
        face_uv[idx] = portrait_uv(x, h)
        val = 1 - 0.27 * smooth01((abs(arc) - 0.81) / 0.69)
        val *= 0.72 + 0.28 * smooth01((h - 1) / 9)
        colors[idx] = (val, val, val, 1)
        row.append(idx)
    if previous:
        for j in range(1, len(row)):
            face(previous[j - 1], previous[j], row[j], row[j - 1])
    previous = row
surface_id = CLOTH

# The hood wraps around the skull with a real aperture and a folded dark lining.
hood_rows = [
    (1.415, 0.106, 0.11, 0.033, -0.126),
    (1.441, 0.131, 0.135, 0.081, -0.145),
    (1.471, 0.13, 0.128, 0.111, -0.15),
    (1.511, 0.131, 0.124, 0.119, -0.148),
    (1.55, 0.13, 0.124, 0.12, -0.14),
    (1.60, 0.128, 0.123, 0.121, -0.138),
    (1.65, 0.123, 0.118, 0.115, -0.144),
    (1.685, 0.117, 0.105, 0.098, -0.162),
    (1.712, 0.099, 0.081, 0.073, -0.175),
    (1.73, 0.081, 0.054, 0.049, -0.177),
    (1.739, 0.064, 0.023, 0.024, -0.168),
    (1.745, 0.048, -0.008, 0, -0.14),
    (1.751, 0.012, -0.051, 0, -0.091),
]


def shell(z, a):
    w, back, rim, front = sample(hood_rows, z)
    rim = max(0.0, rim)
    x = w * sin(a * pi * 0.89)
    if abs(a) > 0.55:
        t = (abs(a) - 0.55) / 0.45
        x = math.copysign(w + (rim - w) * t * t, a)
    y = front + (back - front) * cos(a * pi * 0.5) ** 1.54
    p = V((x, y, z))
    amount = cos(a * pi * 0.5) ** 0.8
    wrinkle = noise(p * 29) * 0.0047 + sin(a * 11 + z * 104) * 0.0026 + noise(p * 54) * 0.0019
    return p + V((a * wrinkle * amount, wrinkle * amount, 0))


previous = None
for l in range(36):
    z = 1.751 - 0.336 * ((35 - l) / 35) ** 1.24
    row = []
    for j in range(45):
        a = 1 - j / 22
        p = shell(z, a)
        c = ember if abs(a) < 0.953 else rust
        row.append(vert(p, c, 0.98 + 0.16 * noise(p * 16)))
    if previous:
        for j in range(1, len(row)):
            face(previous[j - 1], previous[j], row[j], row[j - 1])
    previous = row
face(*previous[:-1])
for s in [-1, 1]:
    tube([shell(1.451 + 0.283 * i / 24, s * 0.19) for i in range(25)], 0.0021, rust)
    tube([shell(1.451 + 0.283 * i / 24, s * 0.203) for i in range(25)], 0.00105, coral, 4)
    tube([shell(1.44 + 0.296 * i / 24, s * 0.71) for i in range(25)], 0.0018, wine, 5)
    tube(
        [
            (s * 0.116, -0.157, 1.487),
            (s * 0.099, -0.164, 1.436),
            (s * 0.071, -0.176, 1.375),
            (s * 0.067, -0.177, 1.346),
        ],
        0.0024,
        ink,
    )
    tube([(s * 0.069, -0.176, 1.367), (s * 0.066, -0.177, 1.345)], 0.0047, web)
    tube([(s * 0.066, -0.177, 1.345), (s * 0.065, -0.178, 1.34)], 0.0037, amber)


def furline(a):
    return V(
        (
            0.127 * cos(a) * (0.98 + 0.02 * sin(3 * a)),
            -0.14 - 0.024 * sin(a) + 0.006 * cos(3 * a),
            1.595 + 0.137 * sin(a),
        )
    )


def ribbon(points, widths, side, color, shades):
    last = None
    for k, p in enumerate(points):
        u = V(side) * widths[k]
        left, right = vert(p - u, color, shades[k]), vert(p + u, color, shades[k])
        if last is not None:
            face(last[0], last[1], right, left)
        last = (left, right)


# Layered fleece liner, woven trim and individual swept guard hairs.
surface_id = HAIR
loft(
    [
        (1.444, 0, -0.031, 0.087, 0.098),
        (1.461, 0, -0.043, 0.108, 0.11),
        (1.497, 0, -0.035, 0.119, 0.075),
        (1.544, 0, -0.029, 0.122, 0.061),
        (1.594, 0, -0.029, 0.119, 0.057),
        (1.641, 0, -0.031, 0.117, 0.071),
        (1.681, 0, -0.048, 0.109, 0.077),
        (1.708, 0, -0.067, 0.094, 0.086),
        (1.731, 0, -0.063, 0.066, 0.09),
        (1.742, 0, -0.061, 0.042, 0.046),
    ],
    "231f1e",
    32,
    0.9,
    0.32,
)
trim = [furline(-0.93 + (pi + 1.86) * t / 78) for t in range(79)]
tube(trim, 0.0234, "513d30", 13)
tube([v + V((0, 0.018, 0)) for v in trim], 0.021, "3e2f27", 9)
for i in range(4010):
    angle = TAU * i / 4010 + rng.uniform(-0.01, 0.01)
    if sin(angle) < -0.835:
        continue
    tangent = V((cos(angle), 0, sin(angle)))
    vertical = V((-sin(angle), 0, cos(angle)))
    forward = V((0, -1, 0))
    b = rng.uniform(-0.38, 3.37) if i % 3 else rng.uniform(0.88, 2.16)
    normal = tangent * cos(b) + forward * sin(b)
    root = furline(angle) + normal * rng.uniform(0.019, 0.0247)
    wave = 0.003 * cos(angle * 52) + 0.0018 * sin(angle * 34)
    long_hair = rng.random() < 0.29
    length = (rng.uniform(0.017, 0.032) if long_hair else rng.uniform(0.008, 0.019)) + wave
    if cos(b) < -0.5 and sin(angle) < 0.65:
        length *= 0.47
    sweep = vertical * (rng.uniform(-0.004, 0.004) + 0.0087 * sin(angle * 3)) + V((0, -0.009, -0.016))
    width = rng.uniform(0.0002, 0.00066) if long_hair else rng.uniform(0.00064, 0.00143)
    color = rng.choice(["684835", "92755a", "967254", "a37c54", "805f44", "b59369", "705139", "a79273"])
    path = [
        root,
        root + normal * length * 0.56 + sweep * 0.24,
        root + normal * length * 0.85 + sweep * 0.61,
        root + normal * length + sweep,
    ]
    side = vertical + normal.cross(vertical) * rng.uniform(-0.82, 0.82)
    ribbon(path, [width, width * 0.89, width * 0.49, width * 0.023], side, color, [0.57, 0.87, 1.09, 1.31])
# A compressed fleece tube with diagonal seams and gathering under the jaw.
surface_id = CLOTH
knit = [
    (1.403, -0.045, 0.119, 0.109),
    (1.415, -0.043, 0.118, 0.117),
    (1.424, -0.042, 0.123, 0.129),
    (1.434, -0.042, 0.124, 0.128),
    (1.441, -0.044, 0.124, 0.133),
    (1.448, -0.039, 0.12, 0.126),
    (1.455, -0.041, 0.121, 0.133),
    (1.464, -0.038, 0.114, 0.124),
    (1.473, -0.042, 0.106, 0.128),
    (1.479, -0.042, 0.099, 0.119),
    (1.483, -0.042, 0.093, 0.116),
    (1.486, -0.043, 0.087, 0.103),
]
rows = []
for j, (z, y, w, d) in enumerate(knit):
    row = []
    for i in range(48):
        a = i * TAU / 48
        x = cos(a)
        k = sin(a)
        p = V((w * x, y + d * k, z + x * 0.004 + 0.0035 * cos(9 * a + j * 0.63)))
        p.y += noise(p * 53) * 0.007
        p.z += noise(p * 20) * 0.003
        row.append(
            vert(
                p,
                [ink, navy, ink, "303941", "323943", ink, "2e3940", ink, navy, ink, ash, ink][j],
                0.96 + 0.12 * sin(a * 9),
            )
        )
    if rows:
        bridge(rows[-1], row)
    rows.append(row)
for i in range(39):
    a = -2.43 + i * 0.044
    b = 0.00085
    p1 = (0.118 * cos(a), -0.046 + 0.136 * sin(a), 1.441 + cos(a) * 0.004 + 0.0035 * cos(9 * a + 2.52))
    p2 = (
        0.114 * cos(a + 0.012),
        -0.047 + 0.128 * sin(a + 0.012),
        1.447 + cos(a + 0.012) * 0.004 + 0.0035 * cos(9 * a + 3.15),
    )
    tube([p1, p2], b, "454c51", 4)
for z in [1.432, 1.458]:
    tube(
        [
            (0.12 * cos(a), -0.044 + 0.129 * sin(a), z + 0.011 * cos(a) + 0.002 * sin(6 * a))
            for a in [-2.55 + j * 0.088 for j in range(22)]
        ],
        0.00174,
        web,
        5,
    )

surface_id = HAIR
# Tapered, layered locks swept back from a slightly off-centre part.
hair_palette = ["2e211f", "1d1716", "402c24", "322321", "241c1a", "2e221f", "533729"]
for s in [-1, 1]:
    tube(
        [
            (s * 0.047, -0.109, 1.684),
            (s * 0.068, -0.1, 1.65),
            (s * 0.078, -0.103, 1.613),
            (s * 0.079, -0.096, 1.575),
            (s * 0.077, -0.093, 1.526),
            (s * 0.065, -0.097, 1.466),
        ],
        [0.021, 0.025, 0.025, 0.029, 0.025, 0.021],
        "271d19",
        16,
    )
    for i in range(96):
        offset = rng.uniform(-0.016, 0.016)
        d = rng.uniform(-0.023, 0.014)
        start = 1.67 + rng.uniform(-0.023, 0.031)
        length = rng.uniform(0.132, 0.26) if s > 0 else rng.uniform(0.165, 0.31)
        wave = rng.random() * TAU
        width = rng.uniform(0.00062, 0.0025)
        hue = rng.choice(hair_palette)
        if i < 17:
            offset -= 0.009
            d -= 0.022
            width *= 0.24
            hue = rng.choice(["704c3a", "553b2e", "88634c", "50301b"])
        points = []
        radii = []
        brightness = []
        for j in range(13):
            u = j / 12
            z = start - length * u
            x = s * (
                0.078
                + offset
                - 0.013 * smooth01((z - 1.612) / 0.069)
                + 0.004 * sin(u * 7 + wave)
                + 0.006 * cos(u * 4.5)
            )
            y = -0.126 + d + 0.007 * cos(9 * u + wave) - 0.052 * smooth01((1.548 - z) / 0.093)
            y += 0.018 * smooth01((z - 1.635) / 0.061)
            points.append(V((x, y, z)))
            radii.append(width * (1 - u**3) + 0.000022)
            brightness.append(0.52 + 0.48 * sin(u * pi) + 0.15 * cos(u * 9 + wave))
        ribbon(points, radii, V((1, 0.21 * s, 0)), hue, brightness)
    for i in range(63):
        offset = rng.uniform(-0.01, 0.011)
        w = rng.uniform(0.00024, 0.0016)
        start = rng.uniform(-0.017, 0.019)
        d = rng.uniform(-0.013, 0.008)
        wave = rng.random() * TAU
        points = []
        for j in range(12):
            u = j / 11
            x = start * (1 - u) + s * 0.086 * u
            y = -0.143 + d + 0.058 * u * u
            z = 1.683 + offset - 0.082 * u**2 + 0.017 * sin(pi * u) + 0.002 * cos(8 * u + wave)
            points.append(V((x, y, z)))
        ribbon(
            points,
            [w * (1 - 0.94 * j / 11) for j in range(12)],
            V((0.34 * s, -0.22, 1)),
            rng.choice(hair_palette),
            [1.04] * 12,
        )
# Fine wind-lifted stray hairs along one temple and the cheek.
for i in range(52):
    s = 1 if i < 17 else -1
    start = rng.uniform(0.014, 0.048)
    wave = rng.random() * TAU
    length = rng.uniform(0.056, 0.235)
    path = []
    for j in range(15):
        u = j / 14
        z = 1.677 - u * length
        x = s * (start + (0.067 - start) * sin(u * pi * 0.7) + 0.007 * cos(u * 9 + wave))
        y = -0.147 - 0.008 * sin(wave) + 0.014 * u - 0.058 * smooth01((1.55 - z) / 0.084)
        path.append(V((x, y, z)))
    width = rng.uniform(0.00012, 0.00032)
    ribbon(
        path,
        [width * (1 - j / 15) for j in range(15)],
        V((1, -0.1, 0.2)),
        rng.choice(hair_palette),
        [1.37] * 15,
    )
surface_id = CLOTH

for s, side in [(-1, ".L"), (1, ".R")]:
    upper, lower, hand = [part + side for part in ("UpperArm", "Forearm", "Hand")]
    thigh, shin, foot = [part + side for part in ("Thigh", "Shin", "Foot")]
    bones[upper] = ("Body", (s * 0.198, 0, 1.355))
    bones[lower] = (upper, (s * 0.265, 0.024, 1.071))
    bones[hand] = (lower, (s * 0.258, -0.065, 0.837))
    bones[thigh] = ("Pelvis", (s * 0.104, 0, 0.905))
    bones[shin] = (thigh, (s * 0.108, 0, 0.498))
    bones[foot] = (shin, (s * 0.11, 0, 0.092))

    def sleeve_weight(p, upper=upper, lower=lower):
        if p[2] > 1.278:
            return blend(upper, "Body", (p[2] - 1.28) * 2 + 0.4 * (1 - abs(p[0]) / 0.2))
        return blend(lower, upper, (p[2] - 1.01) * 8.2)

    binding = sleeve_weight
    sleeve = [
        (0.818, 0.26, -0.068, 0.052, 0.047, ink),
        (0.833, 0.26, -0.068, 0.059, 0.053, ink),
        (0.838, 0.26, -0.067, 0.062, 0.057, rust),
        (0.859, 0.261, -0.06, 0.061, 0.058, ember),
        (0.866, 0.261, -0.057, 0.055, 0.056, rust),
        (0.885, 0.262, -0.052, 0.067, 0.071, ember),
        (0.904, 0.262, -0.045, 0.066, 0.063, rust),
        (0.922, 0.263, -0.038, 0.071, 0.073, ember),
        (0.951, 0.265, -0.025, 0.072, 0.077, ember),
        (0.97, 0.265, -0.019, 0.067, 0.07, rust),
        (0.985, 0.266, -0.012, 0.07, 0.081, ember),
        (1.009, 0.268, 0, 0.075, 0.077, ember),
        (1.025, 0.268, 0.009, 0.068, 0.076, ember),
        (1.046, 0.269, 0.014, 0.07, 0.081, rust),
        (1.06, 0.269, 0.019, 0.074, 0.08, ember),
        (1.081, 0.267, 0.016, 0.069, 0.076, ember),
        (1.103, 0.265, 0.015, 0.071, 0.076, rust),
        (1.119, 0.264, 0.012, 0.072, 0.077, ember),
        (1.137, 0.262, 0.011, 0.077, 0.081, ember),
        (1.151, 0.262, 0.012, 0.073, 0.077, ember),
        (1.181, 0.26, 0.008, 0.071, 0.082, ember),
        (1.197, 0.26, 0.007, 0.074, 0.086, ember),
        (1.202, 0.259, 0.006, 0.074, 0.086, cream),
        (1.213, 0.257, 0.006, 0.075, 0.086, cream),
        (1.217, 0.257, 0.005, 0.076, 0.087, ember),
        (1.245, 0.251, 0.005, 0.08, 0.086, ember),
        (1.27, 0.249, 0.004, 0.081, 0.09, ember),
        (1.299, 0.241, 0.003, 0.081, 0.092, ember),
        (1.32, 0.234, 0.004, 0.08, 0.09, rust),
        (1.348, 0.225, 0.006, 0.08, 0.091, rust),
        (1.378, 0.214, 0.005, 0.074, 0.084, rust),
        (1.399, 0.208, 0.003, 0.057, 0.067, rust),
        (1.413, 0.2, 0.002, 0.031, 0.047, ember),
        (1.416, 0.2, 0, 0.015, 0.025, ember),
    ]
    loft(
        [(z, s * x, y, rx, ry, c, 1, 0.43 if z > 1.18 else 0.86) for z, x, y, rx, ry, c in sleeve], ember, 20
    )
    tube([(s * (x + rx * 0.79), y + ry * 0.63, z) for z, x, y, rx, ry, c in sleeve[2:-2]], 0.0029, rust, 5)
    binding = upper
    box((s * 0.329, 0.002, 1.268), (0.013, 0.085, 0.085), wine, 0.45)
    box((s * 0.335, 0.002, 1.27), (0.009, 0.078, 0.075), ink, 0.46)
    tube(
        [
            (s * 0.341, -0.031, 1.256),
            (s * 0.341, -0.007, 1.292),
            (s * 0.341, 0.009, 1.267),
            (s * 0.341, 0.015, 1.278),
            (s * 0.341, 0.029, 1.256),
        ],
        0.0037,
        cream,
        5,
    )
    tube([(s * 0.341, -0.026, 1.248), (s * 0.341, 0.027, 1.248)], 0.0018, amber, 5)
    binding = lower
    loft([(0.839, s * 0.26, -0.067, 0.069, 0.067), (0.865, s * 0.261, -0.058, 0.069, 0.068)], ink, 16)
    box((s * 0.324, -0.062, 0.852), (0.009, 0.048, 0.022), web)
    binding = hand
    loft(
        [
            (0.726, s * 0.257, -0.114, 0.016, 0.029),
            (0.734, s * 0.263, -0.106, 0.028, 0.039),
            (0.747, s * 0.264, -0.101, 0.036, 0.046),
            (0.784, s * 0.264, -0.091, 0.039, 0.055),
            (0.807, s * 0.263, -0.078, 0.033, 0.048),
            (0.835, s * 0.259, -0.065, 0.037, 0.042),
            (0.867, s * 0.259, -0.053, 0.031, 0.039),
        ],
        rubber,
        16,
        0.78,
        0.22,
    )
    for j in range(4):
        y = -0.142 + j * 0.023
        z = 0.679 + [0.009, 0, 0.008, 0.022][j] + (0.006 if s > 0 else 0)
        tube(
            [
                (s * 0.272, y + 0.019, 0.764),
                (s * (0.271 - j * 0.001), y, 0.737),
                (s * (0.266 - 0.003 * j), y - 0.004, z + 0.025),
                (s * (0.254 - 0.005 * j), y - 0.005, z + 0.013),
                (s * (0.236 - 0.005 * j), y - 0.003, z + 0.004),
                (s * (0.222 - 0.006 * j), y + 0.002, z + 0.007),
                (s * (0.218 - 0.006 * j), y + 0.003, z + 0.012),
            ],
            [0.014, 0.014, 0.013, 0.0122, 0.0119, 0.0102, 0.005],
            ink,
            9,
        )
        tube(
            [(s * 0.284, y + 0.006, 0.737), (s * 0.284, y + 0.016, 0.756), (s * 0.285, y + 0.026, 0.772)],
            0.0021,
            web,
            5,
        )
    tube(
        [
            (s * 0.255, -0.113, 0.796),
            (s * 0.236, -0.137, 0.772),
            (s * 0.222, -0.144, 0.745),
            (s * 0.221, -0.128, 0.729),
        ],
        [0.022, 0.021, 0.019, 0.014],
        web,
        10,
    )
    tube([(s * 0.294, -0.125, 0.778), (s * 0.303, -0.094, 0.79), (s * 0.294, -0.062, 0.799)], 0.0038, ash)

    def leg_weight(p, thigh=thigh, shin=shin, foot=foot):
        if p[2] > 0.804:
            return blend(thigh, "Pelvis", (p[2] - 0.804) * 6.35)
        if p[2] < 0.142:
            return blend(foot, shin, (p[2] - 0.082) * 16.6)
        return blend(shin, thigh, (p[2] - 0.423) * 6.7)

    binding = leg_weight
    pants = [
        (0.139, 0.113, 0.007, 0.065, 0.084, rubber),
        (0.165, 0.113, 0.008, 0.071, 0.086, ink),
        (0.18, 0.113, 0.008, 0.071, 0.086, ink),
        (0.194, 0.113, 0.008, 0.081, 0.092, ink),
        (0.207, 0.113, 0.008, 0.08, 0.09, web),
        (0.217, 0.113, 0.009, 0.07, 0.087, rubber),
        (0.236, 0.113, 0.011, 0.076, 0.09, ink),
        (0.247, 0.113, 0.014, 0.071, 0.088, ink),
        (0.269, 0.113, 0.017, 0.069, 0.089, navy),
        (0.284, 0.113, 0.021, 0.071, 0.09, navy),
        (0.309, 0.112, 0.022, 0.073, 0.091, navy),
        (0.335, 0.111, 0.021, 0.076, 0.092, navy),
        (0.382, 0.111, 0.016, 0.079, 0.095, navy),
        (0.402, 0.11, 0.013, 0.077, 0.095, navy),
        (0.416, 0.11, 0.009, 0.072, 0.083, ink),
        (0.432, 0.11, 0.009, 0.076, 0.091, navy),
        (0.449, 0.11, 0.006, 0.072, 0.088, navy),
        (0.462, 0.109, 0.003, 0.076, 0.09, navy),
        (0.477, 0.109, 0.001, 0.074, 0.084, ink),
        (0.496, 0.108, -0.003, 0.078, 0.091, ink),
        (0.511, 0.108, -0.005, 0.079, 0.091, ink),
        (0.523, 0.108, -0.003, 0.08, 0.087, navy),
        (0.548, 0.108, 0.001, 0.08, 0.098, navy),
        (0.567, 0.108, 0.001, 0.083, 0.101, navy),
        (0.593, 0.108, 0, 0.086, 0.102, navy),
        (0.62, 0.107, 0.001, 0.083, 0.104, navy),
        (0.648, 0.107, -0.002, 0.088, 0.11, navy),
        (0.678, 0.107, -0.003, 0.09, 0.11, navy),
        (0.704, 0.107, -0.003, 0.093, 0.116, navy),
        (0.743, 0.106, -0.002, 0.097, 0.119, navy),
        (0.769, 0.103, -0.003, 0.1, 0.121, navy),
        (0.795, 0.101, -0.002, 0.102, 0.123, ink),
        (0.819, 0.097, 0.001, 0.098, 0.117, navy),
        (0.844, 0.095, 0.005, 0.095, 0.115, navy),
        (0.88, 0.092, 0.009, 0.095, 0.112, navy),
        (0.923, 0.09, 0.011, 0.101, 0.115, navy),
        (0.969, 0.09, 0.012, 0.083, 0.092, ink),
    ]
    loft([(z, s * x, y, w, d, c) for z, x, y, w, d, c in pants], navy, 20, 0.92, 0.72)
    tube([(s * (x + w * 0.95), y + d * 0.3, z) for z, x, y, w, d, c in pants[6:-3]], 0.0027, ink, 5)
    for z, x, y, w, d, c in [pants[12], pants[18], pants[23]]:
        tube(
            [
                (s * (x + 0.98 * w * cos(t)), y + 1.03 * d * sin(t), z + 0.008 * sin(3 * t))
                for t in [i * pi / 11 for i in range(12)]
            ],
            0.0022,
            shale,
            5,
        )
    loft(
        [
            (z, s * 0.109, y, w, d)
            for z, y, w, d in [
                (0.412, -0.066, 0.043, 0.022),
                (0.44, -0.066, 0.057, 0.029),
                (0.478, -0.077, 0.065, 0.029),
                (0.517, -0.079, 0.063, 0.03),
                (0.553, -0.079, 0.059, 0.029),
                (0.573, -0.077, 0.042, 0.021),
            ]
        ],
        ink,
        15,
        0.72,
        0.24,
    )
    for z in [0.449, 0.464, 0.523, 0.537]:
        tube(
            [(s * 0.061, -0.095, z + 0.012), (s * 0.103, -0.108, z), (s * 0.152, -0.1, z + 0.011)], 0.003, web
        )
    box((s * 0.189, 0.004, 0.707), (0.042, 0.148, 0.161), shale, 0.64)
    box((s * 0.199, 0.002, 0.765), (0.043, 0.151, 0.044), navy, 0.48)
    tube([(s * 0.217, -0.059, 0.757), (s * 0.221, 0.002, 0.747), (s * 0.217, 0.065, 0.756)], 0.003, ink)
    for t in [-0.042, 0.042]:
        box((s * 0.22, t, 0.731), (0.006, 0.017, 0.05), ink)
    loft([(0.21, s * 0.113, 0.008, 0.08, 0.095), (0.235, s * 0.113, 0.01, 0.079, 0.093)], rubber, 16)
    box((s * 0.193, 0.014, 0.22), (0.011, 0.034, 0.023), brass)
    binding = foot
    x = s * 0.112
    # A rubber welt surrounds the toe; slightly upturned soles allow heel strike.
    boot = [
        (0.009, -0.064, 0.067, 0.14, rubber),
        (0.019, -0.064, 0.072, 0.15, rubber),
        (0.037, -0.064, 0.073, 0.154, rubber),
        (0.043, -0.064, 0.074, 0.154, web),
        (0.049, -0.064, 0.071, 0.153, rubber),
        (0.062, -0.064, 0.07, 0.153, ink),
        (0.075, -0.061, 0.07, 0.147, ink),
        (0.082, -0.058, 0.068, 0.145, web),
        (0.09, -0.047, 0.067, 0.131, web),
        (0.105, -0.032, 0.065, 0.115, web),
        (0.126, -0.018, 0.064, 0.103, web),
        (0.151, -0.006, 0.065, 0.09, ink),
        (0.179, 0, 0.067, 0.086, web),
        (0.201, 0, 0.061, 0.075, web),
    ]
    for ring in loft([(z, x, y, r, d, c) for z, y, r, d, c in boot], ink, 20, 0.67):
        for i in ring:
            X, Y, Z = vertices[i]
            vertices[i] = (X + s * 0.044 * (-Y - 0.03), Y, Z + 0.015 * max(0, (-Y - 0.165) / 0.05) ** 2)
    for j in range(7):
        box((x, 0.06 - j * 0.039, 0.011), (0.129 if j != 6 else 0.116, 0.024, 0.022), rubber, 0.25, 8)
    for j in range(4):
        y, z = -0.173 + j * 0.02, 0.091 + j * 0.018
        for k in [-1, 1]:
            tube(
                [
                    (x + 0.042 * k, y + 0.014, z - 0.004),
                    (x, y - 0.003, z + 0.009),
                    (x - 0.042 * k, y + 0.027, z + 0.017),
                ],
                0.0036,
                brass,
                5,
            )
            box((x + 0.049 * k, y + 0.02, z - 0.004), (0.01, 0.014, 0.012), stone, n=8)
    for j in range(2):
        tube(
            [
                (x - 0.044, 0.077, 0.061 + j * 0.014),
                (x, 0.087, 0.06 + j * 0.014),
                (x + 0.044, 0.077, 0.061 + j * 0.014),
            ],
            0.0026,
            ash,
            5,
        )

# Shoulder yoke and sternum strap.
binding = "Body"
for s in [-1, 1]:
    path = [
        (s * x, y, z)
        for x, y, z in [
            (0.145, 0.171, 1.204),
            (0.139, 0.134, 1.339),
            (0.13, 0.091, 1.4),
            (0.127, 0.037, 1.424),
            (0.13, -0.038, 1.422),
            (0.127, -0.091, 1.395),
            (0.128, -0.12, 1.361),
            (0.126, -0.141, 1.295),
            (0.131, -0.151, 1.231),
            (0.14, -0.141, 1.192),
            (0.149, -0.111, 1.157),
            (0.173, -0.077, 1.119),
            (0.189, -0.013, 1.091),
            (0.198, 0.039, 1.095),
            (0.184, 0.097, 1.105),
            (0.166, 0.162, 1.119),
        ]
    ]
    for dx in [-0.015, 0, 0.015]:
        tube([(x + dx, y, z) for x, y, z in path], 0.019 if dx else 0.021, moss, 8)
    tube([(x, y - 0.012, z) for x, y, z in path[5:12]], 0.0135, ink, 6)
    tube([(x + s * 0.02, y - 0.017, z) for x, y, z in path[5:12]], 0.0023, sand, 5)
    for z in [1.31, 1.285, 1.261, 1.237]:
        box((s * 0.132, -0.166 + (z - 1.24) * 0.12, z), (0.045, 0.01, 0.014), olive)
    box((s * 0.131, -0.17, 1.219), (0.057, 0.019, 0.032), rubber)
    box((s * 0.131, -0.179, 1.219), (0.03, 0.008, 0.012), ash)
    tube([(s * 0.129, -0.174, 1.215), (s * 0.113, -0.175, 1.174), (s * 0.114, -0.161, 1.11)], 0.009, ink)
    box((s * 0.186, 0.052, 1.032), (0.068, 0.149, 0.109), olive, 0.6)
    box((s * 0.196, 0.05, 1.063), (0.068, 0.155, 0.051), moss, 0.58)
    box((s * 0.231, 0.042, 1.022), (0.009, 0.024, 0.071), ink)
box((0, -0.178, 1.236), (0.261, 0.023, 0.022), ink)
box((-0.018, -0.188, 1.236), (0.048, 0.022, 0.032), rubber)
box((-0.023, -0.202, 1.236), (0.024, 0.007, 0.021), web)
box((0.078, -0.195, 1.237), (0.019, 0.011, 0.02), coral)

bones["Pack"] = ("Body", (0, 0.12, 1.333))
binding = "Pack"
# Padded backing and canvas liner, built up from compression seams.
box((0, 0.161, 1.186), (0.325, 0.107, 0.451), web, 0.72, 20)
pack = [
    (0.893, 0.217, 0.127, 0.078, rubber, 0.73),
    (0.907, 0.221, 0.161, 0.099, ink, 0.9),
    (0.925, 0.222, 0.173, 0.103, web, 1),
    (0.964, 0.223, 0.177, 0.109, web, 0.95),
    (0.982, 0.221, 0.171, 0.106, ink, 0.74),
    (0.989, 0.223, 0.177, 0.114, moss, 0.8),
    (1.012, 0.221, 0.173, 0.112, olive, 0.85),
    (1.053, 0.219, 0.173, 0.109, olive, 0.95),
    (1.074, 0.22, 0.171, 0.108, moss, 0.94),
    (1.106, 0.22, 0.175, 0.113, olive, 1),
    (1.145, 0.221, 0.173, 0.108, olive, 0.8),
    (1.18, 0.223, 0.179, 0.115, olive, 1),
    (1.202, 0.22, 0.174, 0.11, canvas, 1),
    (1.23, 0.219, 0.178, 0.114, olive, 0.95),
    (1.247, 0.216, 0.176, 0.111, olive, 0.89),
    (1.277, 0.217, 0.17, 0.104, moss, 0.74),
    (1.295, 0.218, 0.169, 0.109, olive, 0.7),
    (1.304, 0.211, 0.172, 0.11, moss, 0.81),
    (1.326, 0.212, 0.157, 0.113, moss, 0.85),
    (1.359, 0.214, 0.127, 0.101, moss, 1),
]
loft([(z, 0, y, w, d, c, lit) for z, y, w, d, c, lit in pack], olive, 32, 0.56, 0.95)
for z, y, w, d, c, lit in [pack[3], pack[4], pack[15]]:
    tube(
        circle(
            lambda a, w=w, y=y, d=d, z=z: (
                w * power(cos(a), 0.56),
                y + d * power(sin(a), 0.56),
                z + 0.004 * cos(a * 3),
            ),
            30,
        ),
        0.004,
        ink,
        5,
        True,
    )
# Two external zip pockets with gathers and reinforced edge piping.
loft(
    [
        (z, 0, y, w, d, c)
        for z, y, w, d, c in [
            (0.963, 0.303, 0.101, 0.037, moss),
            (0.975, 0.306, 0.134, 0.046, moss),
            (0.996, 0.307, 0.14, 0.054, olive),
            (1.016, 0.307, 0.144, 0.054, canvas),
            (1.044, 0.306, 0.142, 0.055, olive),
            (1.071, 0.307, 0.146, 0.053, olive),
            (1.09, 0.305, 0.139, 0.049, moss),
            (1.098, 0.303, 0.135, 0.052, ink),
            (1.108, 0.305, 0.127, 0.048, olive),
            (1.12, 0.303, 0.113, 0.048, canvas),
        ]
    ],
    olive,
    24,
    0.44,
    0.47,
)
for z, c in [(1.095, ink), (1.106, sand), (0.99, moss)]:
    tube(
        [
            (x, 0.362 - 0.008 * (x / 0.14) ** 4, z + 0.004 * cos(x * 22))
            for x in [-0.133, -0.12, -0.1, -0.075, -0.05, 0, 0.05, 0.079, 0.12, 0.13]
        ],
        0.0035 if c == ink else 0.0018,
        c,
        5,
    )
for s in [-1, 1]:
    tube([(s * 0.119, 0.351, 1.099), (s * 0.122, 0.373, 1.077), (s * 0.112, 0.369, 1.045)], 0.0033, brass, 6)
    tube([(s * 0.113, 0.369, 1.053), (s * 0.112, 0.369, 1.037)], 0.0063, web, 7)
    for x in [0.016, 0.049, 0.082]:
        for z in [1.009, 1.043]:
            box((s * x, 0.364, z), (0.031, 0.009, 0.021), moss, 0.28, 8)
loft(
    [
        (z, 0, y, w, d, c, shade)
        for z, y, w, d, c, shade in [
            (1.142, 0.294, 0.107, 0.051, moss, 0.72),
            (1.153, 0.297, 0.145, 0.061, moss, 0.96),
            (1.176, 0.299, 0.156, 0.067, olive, 1.03),
            (1.192, 0.299, 0.154, 0.061, canvas, 0.94),
            (1.228, 0.3, 0.158, 0.064, canvas, 1.12),
            (1.249, 0.298, 0.154, 0.064, olive, 0.95),
            (1.276, 0.293, 0.149, 0.062, olive, 0.82),
            (1.287, 0.286, 0.128, 0.056, moss, 0.61),
        ]
    ],
    canvas,
    28,
    0.43,
    0.62,
)
loft(
    [
        (1.255, 0, 0.228, 0.177, 0.128, web),
        (1.264, 0, 0.228, 0.184, 0.135, moss),
        (1.282, 0, 0.222, 0.187, 0.137, olive),
        (1.303, 0, 0.219, 0.182, 0.129, olive),
        (1.317, 0, 0.212, 0.165, 0.116, moss),
    ],
    olive,
    24,
    0.48,
    0.46,
)
for s in [-1, 1]:
    tube(
        [
            (s * 0.14, 0.34, 1.156),
            (s * 0.149, 0.335, 1.18),
            (s * 0.15, 0.338, 1.237),
            (s * 0.148, 0.336, 1.257),
        ],
        0.0034,
        moss,
    )
    tube([(s * 0.112, 0.35, 1.152), (s * 0.066, 0.363, 1.152), (0, 0.368, 1.151)], 0.0028, ink)
# Sewn mountain patch on rear pocket.
box((0, 0.371, 1.213), (0.103, 0.006, 0.059), moss, 0.31)
box((0, 0.375, 1.213), (0.098, 0.004, 0.053), ink, 0.35)
for s in [-1, 1]:
    tube([(s * 0.045, 0.379, 1.19), (s * 0.045, 0.379, 1.235), (0, 0.379, 1.235)], 0.0013, sand, 5)
    tube([(s * 0.043, 0.379, 1.19), (0, 0.379, 1.19)], 0.0012, sand, 5)
tube(
    [
        (-0.037, 0.38, 1.199),
        (-0.02, 0.38, 1.218),
        (-0.01, 0.38, 1.204),
        (0.011, 0.38, 1.228),
        (0.034, 0.38, 1.198),
    ],
    0.0023,
    cream,
)
ball((-0.008, 0.381, 1.222), (0.004, 0.002, 0.004), amber, 7, 5)

# Bedroll along the shoulders, with a spiral cut end and stitched leather straps.
roll_y, roll_z = 0.248, 1.382
rings = []
for i in range(35):
    x = -0.226 + 0.452 * i / 34
    ring = []
    for j in range(27):
        a = j * TAU / 27
        fold = (cos(a * 5 + x * 11) + sin(x * 86 + a * 4) + sin(x * 157 + a * 3)) * 0.0019
        ridge = 0.088 + fold - 0.007 * math.exp(-(((abs(x) - 0.095) / 0.021) ** 2))
        if i in [0, 34]:
            ridge -= 0.008
        c = web if i in [0, 34] else ("7f6650" if j in [11, 12] else "947960")
        ring.append(vert((x, roll_y + ridge * cos(a), roll_z + ridge * sin(a)), c, 1 + fold * 41))
    if rings:
        bridge(rings[-1], ring)
    rings.append(ring)
face(*reversed(rings[0]))
face(*rings[-1])
tube(
    [(x, roll_y + 0.089, roll_z - 0.011 + sin(29 * x) * 0.002) for x in [i * 0.015 for i in range(-15, 16)]],
    0.004,
    "6e5441",
)
for s in [-1, 1]:
    tube(
        [
            (
                s * 0.229,
                roll_y + (0.079 - 0.00089 * i) * cos(i * 0.27),
                roll_z + (0.079 - 0.00089 * i) * sin(i * 0.27),
            )
            for i in range(86)
        ],
        0.0056,
        "775b44",
        5,
    )
    tube(
        circle(lambda a, s=s: (s * 0.222, roll_y + 0.084 * cos(a), roll_z + 0.084 * sin(a)), 26),
        0.0042,
        sand,
        5,
        True,
    )
    for dx in [0, 0.014]:
        tube(
            circle(
                lambda a, s=s, dx=dx: (s * (0.092 + dx), roll_y + 0.084 * cos(a), roll_z + 0.084 * sin(a)), 30
            ),
            0.0096,
            ink,
            7,
            True,
        )
    tube(
        circle(lambda a, s=s: (s * 0.099, roll_y + 0.094 * cos(a), roll_z + 0.094 * sin(a)), 30),
        0.0025,
        web,
        5,
        True,
    )
    # Compression straps running continuously through the buckles.
    span = [
        (0.976, 0.337),
        (0.995, 0.362),
        (1.049, 0.369),
        (1.094, 0.367),
        (1.138, 0.359),
        (1.168, 0.368),
        (1.211, 0.368),
        (1.252, 0.366),
        (1.285, 0.367),
        (1.321, 0.346),
        (1.391, 0.344),
    ]
    loft([(z, 0.099 * s, y, 0.015, 0.004) for z, y in span], web, 8, 0.24)
    for dx in [-0.012, 0.012]:
        tube([(0.099 * s + dx, y + 0.005, z) for z, y in span], 0.0015, "6a6556", 4)
    buckle(s * 0.099, 0.37, 1.29, 0.045)
    buckle(s * 0.099, 0.364, 1.13, 0.044)
    loft(
        [
            (1.058, s * 0.089, 0.383, 0.015, 0.003),
            (1.103, s * 0.094, 0.382, 0.015, 0.003),
            (1.128, s * 0.099, 0.377, 0.015, 0.003),
        ],
        ink,
        8,
        0.24,
    )
    box((s * 0.092, 0.387, 1.063), (0.029, 0.006, 0.008), moss)
    tube(
        [
            (s * 0.178, 0.167, 1.18),
            (s * 0.19, 0.199, 1.18),
            (s * 0.189, 0.276, 1.18),
            (s * 0.156, 0.335, 1.18),
        ],
        0.012,
        moss,
        7,
    )
    for z in [0.933, 0.957]:
        tube([(s * 0.143, 0.299, z), (s * 0.12, 0.336, z), (0, 0.338, z)], 0.003, web)
# Left side insulated bottle.
x, y = -0.197, 0.224
surface_id = METAL
loft(
    [
        (1.001, x, y, 0.042, 0.044, ash),
        (1.016, x, y, 0.046, 0.046, steel),
        (1.179, x, y, 0.046, 0.046, steel),
        (1.197, x, y, 0.043, 0.043, steel),
        (1.214, x, y, 0.028, 0.028, ash),
    ],
    steel,
    18,
)
surface_id = CLOTH
loft([(1.208, x, y, 0.031, 0.031), (1.229, x, y, 0.032, 0.032), (1.234, x, y, 0.026, 0.026)], rubber, 18)
tube(
    [(x - 0.022, y, 1.234), (x - 0.022, y, 1.248), (x + 0.021, y, 1.248), (x + 0.021, y, 1.232)], 0.0048, ink
)
loft(
    [
        (0.993, x, y, 0.035, 0.044),
        (1.009, x, y, 0.048, 0.05),
        (1.058, x, y, 0.05, 0.054),
        (1.094, x, y, 0.052, 0.054),
    ],
    moss,
    16,
    0.92,
    0.4,
)
for z in [1.077, 1.093, 1.16]:
    loft([(z, x, y, 0.052, 0.054), (z + 0.012, x, y, 0.052, 0.054)], ink, 16)


# Ice axe and holster. The pick is tied to the outer right side.
def axe(t):
    return (0.181 + 0.047 * t, 0.297 + 0.012 * t, 0.872 + 0.546 * t)


surface_id = METAL
tube(
    [axe(t) for t in [0, 0.088, 0.203, 0.68, 0.972, 1]], [0.005, 0.013, 0.014, 0.014, 0.017, 0.015], steel, 10
)
tube(
    [
        (0.15, 0.31, 1.393),
        (0.187, 0.309, 1.417),
        (0.222, 0.309, 1.424),
        (0.253, 0.309, 1.425),
        (0.296, 0.31, 1.441),
    ],
    [0.003, 0.012, 0.018, 0.014, 0.018],
    ash,
    8,
)
surface_id = CLOTH
tube([axe(0.07), axe(0.25), axe(0.34)], 0.0175, rubber, 10)
for j in range(6):
    t = 0.097 + 0.04 * j
    tube([axe(t), axe(t + 0.017)], 0.0185, web, 8)
tube([axe(0.34), axe(0.76)], 0.0158, coral, 10)
tube([(0.19, 0.325, 1.272), (0.232, 0.318, 1.272), (0.232, 0.303, 1.272), (0.201, 0.257, 1.272)], 0.01, ink)
tube([(0.143, 0.335, 1.018), (0.208, 0.318, 1.018), (0.219, 0.295, 1.018), (0.163, 0.227, 1.018)], 0.012, ink)
# Rescue cord is lashed to one large and one small carabiner.
for j in range(6):
    g = 0.004 * j
    tube(
        circle(
            lambda a, g=g: (
                -0.154 + 0.037 * cos(a) + g * 0.44 + 0.014 * sin(a),
                0.358 + g + 0.009 * cos(a),
                1.108 + (0.115 - 0.4 * g) * sin(a),
            ),
            23,
        ),
        0.0047,
        "c26c34" if j % 2 else amber,
        6,
        True,
    )
for i in range(5):
    z = 1.08 + i * 0.009
    tube(
        circle(lambda a, z=z: (-0.153 + 0.049 * cos(a), 0.369 + 0.022 * sin(a), z), 18), 0.005, rust, 5, True
    )
for dx, dy, dz, c in [(-0.145, 0.369, 1.238, brass), (0.128, 0.366, 1.165, ash)]:
    surface_id = METAL
    tube(
        circle(
            lambda a, dx=dx, dy=dy, dz=dz: (
                dx + 0.021 * (1 - 0.29 * sin(a)) * cos(a) + 0.012 * sin(a),
                dy + 0.01 * cos(a),
                dz + 0.047 * sin(a),
            ),
            19,
        ),
        0.0047,
        c,
        7,
        True,
    )
    surface_id = CLOTH
    tube([(dx + 0.017, dy + 0.009, dz - 0.012), (dx + 0.026, dy + 0.009, dz + 0.022)], 0.0064, web, 7)

# Buckle tabs, rivets, hand-repaired webbing and a frayed shoulder strap.
binding = "Body"
for s in [-1, 1]:
    near = [
        (s * x, y, z)
        for x, y, z in [
            (0.127, -0.123, 1.389),
            (0.129, -0.152, 1.346),
            (0.131, -0.175, 1.278),
            (0.131, -0.178, 1.222),
            (0.142, -0.157, 1.187),
            (0.151, -0.127, 1.155),
        ]
    ]
    for shift in [-0.016, 0.016]:
        buckle_loop([(x + shift, y, z) for x, y, z in near], 0.0021, moss)
    for z, y in [(1.198, -0.168), (1.266, -0.176), (1.304, -0.171)]:
        box((s * 0.132, y, z), (0.04, 0.006, 0.007), canvas, 0.28, 8)
    for i in range(7):
        tube(
            [(s * 0.102 + i * s * 0.0013, -0.189, 1.215), (s * 0.109 + i * s * 0.001, -0.186, 1.203)],
            0.00082,
            stone,
            4,
        )
# Personal locator clipped to the left shoulder with a cable to the transmitter.
x = -0.135
box((x, -0.173, 1.321), (0.064, 0.038, 0.093), rubber, 0.54)
box((x, -0.195, 1.324), (0.056, 0.018, 0.077), ink, 0.56)
for i in range(6):
    box((x, -0.205, 1.335 - i * 0.006), (0.043, 0.006, 0.0033), web, 0.34, 8)
box((x - 0.014, -0.205, 1.349), (0.012, 0.004, 0.005), amber)
box((x + 0.016, -0.205, 1.349), (0.012, 0.004, 0.005), rust)
box((x - 0.032, -0.18, 1.323), (0.009, 0.016, 0.028), web)
tube([(x + 0.019, -0.17, 1.358), (x + 0.019, -0.17, 1.379)], 0.007, obsidian)
tube(
    [
        (x, -0.168, 1.292),
        (x - 0.012, -0.196, 1.239),
        (x - 0.054, -0.162, 1.187),
        (x - 0.072, -0.114, 1.202),
        (x - 0.073, -0.087, 1.273),
        (x - 0.052, -0.071, 1.331),
    ],
    0.004,
    rubber,
    6,
)
tube(
    [
        (x - 0.036 + 0.019 * cos(j * 0.38), -0.167 - 0.023 * sin(j * 0.38), 1.256 - 0.00185 * j)
        for j in range(26)
    ],
    0.0021,
    web,
    5,
)
# Wind flap, double topstitching, oxidised zip slider and an elastic pull.
binding = torso_weight
closure = [
    (0, -0.172, 0.825),
    (0, -0.169, 0.862),
    (0, -0.167, 0.895),
    (0, -0.153, 0.972),
    (0, -0.152, 1.046),
    (0, -0.157, 1.091),
    (0, -0.165, 1.149),
    (0, -0.186, 1.197),
    (0, -0.192, 1.24),
    (0, -0.178, 1.274),
    (0, -0.163, 1.318),
    (0, -0.153, 1.356),
    (0, -0.152, 1.41),
]
loft(
    [
        (z, 0.003, y, 0.019, 0.006, c)
        for (_, y, z), c in zip(
            closure, [rust, ember, ember, ember, rust, wine, rust, ember, ember, coral, rust, ember, rust]
        )
    ],
    ember,
    10,
    0.27,
)
for dx, c in [(-0.012, wine), (0.016, rust), (0.008, rust)]:
    buckle_loop([(dx, y - 0.007, z) for _, y, z in closure], 0.00185, c)
for j in range(19):
    z = 1.288 + j * 0.0054
    y = sample([(q[2], q[1]) for q in closure], z)[0]
    tube([(-0.009, y - 0.011, z), (-0.004, y - 0.012, z + 0.0005)], 0.00095, web, 4)
box((-0.006, -0.162, 1.376), (0.016, 0.009, 0.02), steel, 0.32)
tube(
    [
        (-0.008, -0.167, 1.375),
        (-0.02, -0.174, 1.329),
        (-0.015, -0.175, 1.32),
        (-0.01, -0.171, 1.323),
        (-0.003, -0.169, 1.376),
    ],
    0.0022,
    rubber,
    5,
)
tube([(-0.015, -0.175, 1.318), (-0.018, -0.175, 1.338)], 0.0045, "ae7649", 6)
# Small tears in the shell, sewn repair and a compact stitched patch on the forearm.
binding = "Forearm.L"
tube(
    [(-0.27, -0.102, 0.934), (-0.276, -0.097, 0.944), (-0.278, -0.103, 0.969), (-0.283, -0.093, 0.978)],
    0.0032,
    wine,
    6,
)
for j in range(7):
    z = 0.937 + j * 0.006
    dx = -0.272 - j * 0.0012
    edge = -0.099 + 0.004 * sin(7 * j)
    tube(
        [(dx - 0.008, edge, z), (dx, edge - 0.006, z + 0.0036), (dx + 0.007, edge, z + 0.008)],
        0.00107,
        sand,
        4,
    )
binding = "Forearm.R"
box((0.326, -0.04, 0.951), (0.009, 0.071, 0.091), rust, 0.56)
box((0.331, -0.04, 0.951), (0.004, 0.063, 0.081), "703e2a", 0.39)
for i in range(5):
    tube([(0.335, -0.063, 0.93 + i * 0.01), (0.335, -0.013, 0.95 + i * 0.009)], 0.00113, moss, 5)
# Extra gear lashed diagonally to the outside pocket.
binding = "Pack"
for j in range(3):
    dx = 0.013 * j
    tube(
        [
            (-0.14 + dx, 0.36, 1.069),
            (-0.058 + dx, 0.375, 1.03),
            (0.014 + dx, 0.374, 1.028),
            (0.126 + dx, 0.363, 1.049),
        ],
        0.0028,
        web,
    )
for s in [-1, 1]:
    for j in range(8):
        z = 1.171 + 0.009 * j
        tube([(s * 0.087, 0.373, z), (s * 0.086, 0.373, z + 0.0047)], 0.00088, sand, 4)
        tube([(s * 0.112, 0.373, z), (s * 0.113, 0.373, z + 0.0047)], 0.00088, sand, 4)
    for j in range(6):
        x = s * (0.054 + j * 0.019)
        y = 0.337 + (0.004 if abs(x) < 0.11 else -0.008)
        tube([(x, y, 0.922), (x + s * 0.008, y, 0.923)], 0.00132, olive, 4)
for j in range(18):
    x = -0.20 + j * 0.022
    z = roll_z - 0.013 + 0.003 * sin(x * 29)
    tube([(x, 0.342, z), (x + 0.01, 0.342, z + 0.0013)], 0.0014, "b5997a", 4)


# Apply the final garment fit and body proportions in bind space. Hardware follows its parent fabric.
def fit_point(point, bone, facial=False):
    x, y, z = point
    if facial:
        return point
    if bone == "Head":
        narrow = smooth01((abs(x) - 0.078) / 0.045)
        x *= 1 - 0.082 * narrow
        y -= 0.009 * max(0, min(1, (y + 0.075) / 0.17))
        return (x, y, z)
    if bone == "Pack":
        x *= 0.915
        z += 0.033 * x + 0.0036 * sin(32 * x) + 0.002 * sin(11 * y + 36 * x)
        y -= 0.018 + 0.009 * sin(9 * x) * cos(9 * z)
        return (x, y, z)
    if bone.startswith(("Thigh", "Foot", "Shin")):
        return (x * 0.918, y * 0.931, z)
    if bone.startswith(("Forearm", "UpperArm", "Hand")):
        # Leave the broad palms relaxed, each wrist resting at a slightly different angle.
        f = smooth01((0.821 - z) / 0.143)
        y += f * (-0.012 if x < 0 else 0.009)
        x += f * (-0.003 if x < 0 else 0.004)
        return (x * 0.86, y * 0.878, z)
    taper = 0.916 - 0.051 * smooth01((z - 0.856) / 0.245)
    return (x * taper, y * 0.89, z)


for i, v in enumerate(vertices):
    main = max(weights[i], key=weights[i].get)
    vertices[i] = fit_point(v, main, i in face_uv)
    if i in face_uv or main == "Head":
        continue
    # Uneven deposits on fabric and the wet, abraded lower edges of the trousers.
    x, y, z = vertices[i]
    p = V((x, y, z))
    worn = noise(p * 67) + 0.42 * noise(p * 150)
    rain = smooth01((0.38 - z) / 0.25)
    sun = max(0, worn - 0.27) * 0.087
    mud = 0.23 * rain * max(0, worn + 0.3)
    grain = 0.93 + 0.18 * noise(p * 137) + 0.13 * noise(p * 367)
    r, g, b, _ = colors[i]
    colors[i] = (
        min(1, r * grain + sun * 0.96 + mud * 0.19),
        min(1, g * grain + sun * 0.8 + mud * 0.135),
        min(1, b * grain + sun * 0.69 + mud * 0.087),
        1,
    )
for name, (parent, center) in list(bones.items()):
    bones[name] = (parent, fit_point(center, name))


# All geometry uses the same skeleton and four materials to keep render submissions low.
mesh = bpy.data.meshes.new("Mara_Expedition")
mesh.from_pydata(vertices, [], faces)
mesh.update()
obj = bpy.data.objects.new("Mara_Outfit", mesh)
scene.collection.objects.link(obj)
# Local occlusion baked into vertex colours keeps creases legible without a texture atlas.

tree = BVHTree.FromPolygons(vertices, faces)
basis = [V((cos(t * 2.4), sin(t * 2.4), (t - 13) * 0.066)) for t in range(27)]
for v in mesh.vertices:
    n = v.normal
    occlusion = 0
    for direction in basis:
        d = (direction + n * 1.61).normalized()
        hit, _, _, distance = tree.ray_cast(v.co + n * 0.001, d, 0.082)
        if hit is not None:
            occlusion += 1 - distance / 0.082
    gain = (
        max(0.31, 1.083 - occlusion * 0.041)
        if v.index not in face_uv
        else max(0.76, 1.015 - occlusion * 0.012)
    )
    r, g, b, _ = colors[v.index]
    colors[v.index] = (r * gain, g * gain, b * gain, 1)
attr = mesh.color_attributes.new(name="Pigment", type="BYTE_COLOR", domain="POINT")
attr.data.foreach_set("color", [c for row in colors for c in row])
mesh.color_attributes.active_color = attr
uv_map = mesh.uv_layers.new(name="Surface")
for loop in mesh.loops:
    vi = loop.vertex_index
    x, y, z = vertices[vi]
    uv_map.data[loop.index].uv = face_uv.get(vi, ((x * 0.91 + y * 0.43) * 2.7, (z * 0.95 - y * 0.29) * 3.8))
for name, rough, metallic in [
    ("Waxed canvas and nylon", 0.79, 0.0),
    ("Hardware", 0.25, 0.42),
    ("Face", 0.59, 0),
    ("Hair", 0.82, 0),
]:
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nt = material.node_tree
    shader = nt.nodes.get("Principled BSDF")
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = attr.name
    vc.location = (-530, 220)
    nt.links.new(vc.outputs["Color"], shader.inputs["Base Color"])
    shader.inputs["Base Color"].default_value = (1, 1, 1, 1)
    shader.inputs["Roughness"].default_value = rough
    shader.inputs["Metallic"].default_value = metallic
    if name == "Face":
        portrait = ROOT / "public/images/face.png"
        if portrait.is_file():
            skin_map = nt.nodes.new("ShaderNodeTexImage")
            skin_map.image = bpy.data.images.load(str(portrait))
            skin_map.image.pack()
            skin_map.location = (-530, -160)
            nt.links.new(skin_map.outputs["Color"], shader.inputs["Base Color"])
            shader.inputs["Subsurface Weight"].default_value = 0.09
            shader.inputs["Subsurface Scale"].default_value = 0.006
        else:
            raise RuntimeError("Missing the UV portrait at public/images/face.png")
    obj.data.materials.append(material)
for polygon, m in zip(mesh.polygons, materials):
    polygon.use_smooth = len(polygon.vertices) <= 4
    polygon.material_index = m
mesh.calc_loop_triangles()
print("Mara:", len(vertices), "vertices,", len(mesh.loop_triangles), "triangles")
skeleton = bpy.data.armatures.new("Mara_Skeleton")
rig = bpy.data.objects.new("Mara", skeleton)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
for name, (parent, origin) in bones.items():
    b = skeleton.edit_bones.new(name)
    b.head = origin
    b.tail = V(origin) + V((0, 0, 0.09))
    if parent:
        b.parent = skeleton.edit_bones[parent]
bpy.ops.object.mode_set(mode="OBJECT")
rig.data.display_type = "STICK"
obj.parent = rig
obj.modifiers.new(name="Skeletal deformation", type="ARMATURE").object = rig
groups = {b: obj.vertex_groups.new(name=b) for b in bones}
for i, links in enumerate(weights):
    for joint, weight in links.items():
        groups[joint].add([i], weight, "REPLACE")


def pose(name, frame, pitch=0, yaw=0, roll=0, location=None):
    b = rig.pose.bones[name]
    b.rotation_mode = "XYZ"
    b.rotation_euler = (pitch, yaw, -roll)
    b.keyframe_insert("rotation_euler", frame=frame, group=name)
    if location is not None:
        x, y, z = location
        b.location = (x, z, -y)
        b.keyframe_insert("location", frame=frame, group=name)


def stride(phase, run):
    """Local foot target from planted stance through toe-off to heel strike."""
    duty, span, lift = (0.38, 0.435, 0.305) if run else (0.61, 0.383, 0.134)
    if phase < duty:
        t = phase / duty
        pitch = -(0.14 if run else 0.23) * max(0, 1 - t * 5) + (0.51 if run else 0.33) * max(0, t * 4.5 - 3.5)
        return (2 * t - 1) * span, 0.075 * max(0, -pitch) + 0.183 * max(0, pitch), pitch
    t = (phase - duty) / (1 - duty)
    angle = 0.51 if run else 0.33
    pitch = (
        angle * (1 - t) - (0.14 if run else 0.23) * t + (0.87 if run else 0.5) * sin(t * TAU) * sin(t * pi)
    )
    height = 0.183 * angle * (1 - t) + 0.075 * (0.14 if run else 0.23) * t + lift * sin(pi * t) ** 1.3
    target = span * cos(pi * t) + 0.082 * sin(TAU * t) + (0.112 if run else 0) * sin(pi * t)
    return target, height, pitch


def key_pose(name, frame, phase):
    run = name == "Run"
    moving = name != "Idle"
    t = TAU * phase
    if moving:
        sway = (0.016 if run else 0.026) * sin(t)
        drop = (0.069 + 0.061 * cos(2 * t - 1.92)) if run else (0.067 + 0.032 * cos(2 * t - 0.61))
        pitch = (0.186 if run else 0.088) + 0.018 * sin(2 * t)
        twist = (0.127 if run else 0.088) * cos(t - 0.2)
        tilt = (0.037 if run else 0.026) * sin(t)
        offset = 0.018 if run else 0.012
        head_yaw = -0.42 * twist
        pack_bounce = 0.012 if run else 0.005
    else:
        sway = 0.009 * sin(t)
        drop = 0.029 + 0.002 * sin(t)
        pitch = 0.059 + 0.013 * cos(t)
        twist = 0.021 * sin(t)
        tilt = 0.012 * sin(t - 0.42)
        offset = 0.013
        head_yaw = 0.096 * sin(t) + 0.048 * sin(2 * t + 0.6)
        pack_bounce = 0.0014
    pose("Pelvis", frame, location=(sway, offset, -drop))
    pose("Body", frame, pitch, twist, tilt)
    pose("Head", frame, -pitch * 0.65 + 0.015 * cos(t + 0.22), head_yaw, -tilt * 0.52)
    pose(
        "Pack",
        frame,
        pack_bounce * 2 * cos(2 * t - 0.35),
        -twist * 0.19,
        -tilt * 0.48,
        (0, 0, pack_bounce * sin(t * 2 - 0.55)),
    )
    for s, side in [(-1, ".L"), (1, ".R")]:
        if moving:
            ankle_y, lift, paw = stride((phase + (0 if s > 0 else 0.5)) % 1, run)
        else:
            ankle_y, lift, paw = 0.053 * s, 0, 0
        depth = ankle_y - offset
        height = 0.813 - drop - lift
        radius = math.sqrt(height**2 + depth**2)
        spread = acos(min(1, radius / 0.813))
        direction = atan2(depth, height)
        hip = direction - spread
        bend = 2 * spread
        roll = sway / 0.811 - s * 0.017
        pose("Thigh" + side, frame, hip, 0, roll)
        pose("Shin" + side, frame, bend)
        pose("Foot" + side, frame, paw - bend - hip, s * 0.067, -roll)
        if moving:
            swing = cos(t - 0.38) * s
            shoulder = (0.47 if run else 0.16) + (0.67 if run else 0.39) * swing
            elbow = (-1.07 if run else -0.34) + (0.22 if run else 0.136) * swing
            abduction = -s * (0.13 if run else 0.082)
            wrist = 0.099 + 0.054 * sin(t) * s
        else:
            shoulder = 0.044 + 0.033 * sin(t) * s
            elbow = -0.234 + 0.029 * cos(t)
            abduction = -s * 0.078
            wrist = 0.04
        pose("UpperArm" + side, frame, shoulder - pitch, -s * 0.1, abduction - tilt)
        pose("Forearm" + side, frame, elbow, s * 0.08, s * 0.036)
        pose("Hand" + side, frame, wrist, s * 0.037, 0)


def ankle_transform(sign, sway, drop, offset):
    """Solve a two-link leg in armature-local axes; preserve the small knee/ankle rest offsets."""
    depth = 0.053 * sign - offset
    height = 0.813 - drop
    flex = acos(min(1.0, math.hypot(depth, height) / 0.813))
    hip = atan2(depth, height) - flex
    tilt = (sway - sign * 0.013328) / height
    thigh = Euler((hip, 0, -tilt)).to_matrix()
    shin = thigh @ Euler((2 * flex, 0, 0)).to_matrix()
    knee = V((sway, -drop, -offset)) + thigh @ V((0.004 * sign, -0.407, 0))
    ankle = knee + shin @ V((0.002 * sign, -0.406, 0))
    return hip, tilt, 2 * flex, shin, ankle


def crouch(frame, phase):
    """Shift the hips for balance, reach for a pack and return to the idle stance."""

    def ramp(begin, end):
        u = max(0, min(1, (phase - begin) / (end - begin)))
        return u * u * (3 - 2 * u)

    def motion(begin, contact, release, end):
        return ramp(begin, contact) - ramp(release, end)

    lower = motion(0.052, 0.466, 0.544, 0.959)
    lean = motion(0.017, 0.416, 0.599, 0.994)
    reach = motion(0.178, 0.47, 0.545, 0.81)
    grasp = motion(0.423, 0.522, 0.604, 0.797)
    look = motion(0, 0.235, 0.684, 1)
    drop = 0.029 + 0.386 * lower
    offset = 0.013 + 0.116 * lower
    sway = -0.014 * lower
    pitch = 0.072 + 0.877 * lean + 0.101 * reach
    twist = -0.155 * reach
    roll = -0.0049 + 0.082 * reach
    pose("Pelvis", frame, location=(sway, offset, -drop))
    pose("Body", frame, pitch, twist, roll)
    pose("Head", frame, -0.032 + 0.364 * look - 0.236 * lean, 0.027 + 0.205 * reach, -roll * 0.52)
    settle = motion(0.055, 0.499, 0.554, 1) - lean
    pose(
        "Pack", frame, 0.0026 + 0.104 * settle, -0.11 * twist, -0.21 * roll, (0, 0, -0.00073 + 0.041 * settle)
    )

    for s, side in [(-1, ".L"), (1, ".R")]:
        # Use the idle sole transform as a fixed target throughout the weight transfer.
        base_hip, base_tilt, base_bend, base_shin, goal = ankle_transform(s, 0, 0.029, 0.013)
        base_foot = base_shin @ Euler((-base_hip - base_bend, s * 0.067, base_tilt)).to_matrix()
        hip, tilt, bend, shin, ankle = ankle_transform(s, sway, drop, offset)
        x, z, minus_y = shin.transposed() @ (goal - ankle)
        pitch_x, yaw_z, minus_roll = (shin.transposed() @ base_foot).to_euler()
        pose("Thigh" + side, frame, hip, 0, tilt)
        pose("Shin" + side, frame, bend)
        pose("Foot" + side, frame, pitch_x, yaw_z, -minus_roll, (x, -minus_y, z))

        if s > 0:
            shoulder = 0.044 - 0.605 * reach
            elbow = -0.205 + 0.143 * reach - 0.11 * grasp
            wrist = 0.04 + 0.065 * reach + 0.113 * grasp
            abduction = 0.078 + 0.117 * lean
        else:
            shoulder = 0.044 + 0.623 * lean
            elbow = -0.205 - 0.92 * lean
            wrist = 0.04 + 0.078 * lean
            abduction = 0.078 - 0.032 * lean
        yaw = -s * 0.1 + (0.26 * reach if s > 0 else 0.019 * lean)
        pose("UpperArm" + side, frame, shoulder - pitch, yaw, -s * abduction - roll)
        pose("Forearm" + side, frame, elbow, s * 0.08, s * 0.036)
        pose("Hand" + side, frame, wrist, s * 0.037, 0)


rig.animation_data_create()
actions = {}
for label, count in [("Idle", 108), ("Walk", 30), ("Run", 19), ("Crouch", 66)]:
    action = bpy.data.actions.new(label)
    action.use_fake_user = True
    actions[label] = action
    rig.animation_data.action = action
    for f in range(0, count + 1, 3 if label == "Idle" else 1):
        if label == "Crouch":
            crouch(f, f / count)
        else:
            key_pose(label, f, f / count)
    rig.animation_data.action = None
rig.animation_data.action = actions["Idle"]
scene.frame_start = 0
scene.frame_end = 108
scene.frame_set(0)
bpy.context.view_layer.update()
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(Path(__file__).with_name("Mara.blend")), compress=True)
bpy.ops.export_scene.gltf(
    export_image_format="NONE",
    export_vertex_color="ACTIVE",
    filepath=str(OUTPUT),
    export_format="GLB",
    export_animations=True,
    export_animation_mode="ACTIONS",
    export_frame_range=False,
    export_force_sampling=True,
    export_anim_single_armature=True,
)


def preview(path):
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 5
    scene.cycles.max_bounces = 2
    scene.cycles.use_denoising = True
    scene.render.resolution_percentage = 100
    scene.render.resolution_x = 660
    scene.render.resolution_y = 1090
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 6
    scene.world = bpy.data.worlds.new("Sky")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.58, 0.69, 0.81, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.57
    for pos, power_value, color in [
        ((-2, 1.3, 3.7), 205, (1, 0.85, 0.68)),
        ((2, -3, 3.6), 215, (0.78, 0.88, 1)),
        ((1, 1, 3), 40, (0.8, 0.92, 1)),
    ]:
        bpy.ops.object.light_add(type="AREA", location=pos)
        light = bpy.context.active_object
        light.data.shape = "DISK"
        light.data.size = 1.65
        light.data.energy = power_value
        light.data.color = color
        light.rotation_euler = (V((0, 0, 0.97)) - light.location).to_track_quat("-Z", "Y").to_euler()
    bpy.ops.object.camera_add()
    camera = bpy.context.active_object
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 1.89
    scene.camera = camera
    for label, location, clip, frame in [
        ("portrait", (0.19, -1.38, 1.62), "Idle", 0),
        ("crouch", (4.0, -1.65, 1.27), "Crouch", 33),
        ("back", (1.65, 4.2, 1.65), "Idle", 0),
        ("front", (-1.25, -4.2, 1.65), "Idle", 0),
        ("walk", (4, 0.3, 1.3), "Walk", 4),
        ("run", (4, -1.8, 1.5), "Run", 5),
    ]:
        rig.animation_data.action = actions[clip]
        scene.frame_set(frame)
        camera.data.ortho_scale = 2.34 if clip == "Crouch" else 0.56 if label == "portrait" else 1.89
        camera.location = location
        target = (0, -0.129, 1.54) if label == "portrait" else (0, 0, 0.88)
        camera.rotation_euler = (V(target) - camera.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = path.replace(".png", "_" + label + ".png")
        bpy.ops.render.render(write_still=True)


if "--preview" in sys.argv:
    preview(sys.argv[sys.argv.index("--preview") + 1])
