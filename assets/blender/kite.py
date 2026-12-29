"""Generate Kite's skinned mesh, rescue vest and in-place animation library with Blender 5.3."""

import itertools
import math
import random
from math import acos, atan2, cos, exp, hypot, pi, sin
from pathlib import Path
from random import random as rand
from random import uniform

import bpy
from mathutils import Vector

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
    colors.append(col)
    weights.append({influence: 1} if isinstance(influence, str) else influence)
    return len(verts) - 1


def face(ids, material=0):
    faces.append(ids)
    surfaces.append(material)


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


def fur(rings, samples, size, flow, exclude=None, depth=0.48):
    """Follow the coat with tapered, color-matched guard hairs and larger locks."""
    n = len(rings[0])
    for _ in range(samples):
        i = random.randrange(len(rings) - 1)
        j = random.randrange(n)
        a, b = rand(), rand()
        ids = [rings[i][j - 1], rings[i][j], rings[i + 1][j - 1], rings[i + 1][j]]

        def bilinear(data, ids=ids, a=a, b=b):
            return mix(mix(data[ids[0]], data[ids[1]], a), mix(data[ids[2]], data[ids[3]], a), b)

        p = bilinear(verts)
        if exclude and exclude(p):
            continue
        du = verts[ids[1]] - verts[ids[0]]
        dv = verts[ids[2]] - verts[ids[0]]
        normal = du.cross(dv).normalized()
        direction = flow(p, i) if callable(flow) else flow
        length = size * uniform(0.43, 1.4)
        wave = Vector((uniform(-0.13, 0.13), uniform(-0.10, 0.10), uniform(-0.16, 0.16)))
        d = Vector(direction).normalized() + wave
        d = (d - normal * d.dot(normal) + normal * uniform(0.15, depth)).normalized()
        w = d.cross(normal).normalized() * length * uniform(0.034, 0.127)
        c = bilinear(colors) * uniform(0.79, 1.1)
        influence = weights[ids[(2 if b > 0.5 else 0) + (1 if a > 0.5 else 0)]]
        root = p - normal * 0.0008
        # Transfer the coat normal so that each tuft catches the same light as its root.
        root_normal = (normal - d * 0.13).normalized()
        for offset in range(3):
            coat_normals[len(verts) + offset] = root_normal
        face(
            (
                vertex(root - w, c * 0.91, influence),
                vertex(root + w, c, influence),
                vertex(root + d * length, c * uniform(1, 1.18), influence),
            )
        )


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


r = loft(torso, 30, saddle, spine, vertical=True, jitter=0.015)
fur(r, 2300, 0.035, (0, 0.9, -0.53), lambda p: -0.31 < p.y < 0.085 and p.z > 0.399)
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


ruff_rings = loft(ruff, 32, mantle, ruff_weight, jitter=0.034)
fur(ruff_rings, 2550, 0.040, (0, 0.47, -1), depth=0.41)


def head_pattern(q, a, i):
    d = abs(q.x)
    mask = sin(a) + uniform(-0.09, 0.09)
    c = interpolate(
        mask,
        [
            (-1, cream),
            (-0.42, snow),
            (-0.24, cream),
            (-0.12, oat),
            (0.015, ash),
            (0.14, black),
            (0.64, coal),
            (1, black),
        ],
    )
    blaze = (1 - smooth(d, 0.008, 0.019)) * smooth(-q.y, 0.538, 0.595)
    cheeks = smooth(-q.y, 0.554, 0.621) * smooth(0.768 - q.z, -0.005, 0.022)
    return mix(c, snow, max(blaze, cheeks)) * uniform(0.94, 1.04)


head = [
    (0, -0.388, 0.750, 0.033, 0.045),
    (0, -0.416, 0.758, 0.074, 0.079),
    (0, -0.445, 0.761, 0.099, 0.093),
    (0, -0.472, 0.762, 0.108, 0.102),
    (0, -0.50, 0.763, 0.112, 0.103),
    (0, -0.525, 0.76, 0.109, 0.101),
    (0, -0.545, 0.755, 0.102, 0.096),
    (0, -0.564, 0.754, 0.091, 0.084),
    (0, -0.58, 0.747, 0.081, 0.074),
    (0, -0.595, 0.742, 0.071, 0.061),
    (0, -0.61, 0.735, 0.058, 0.049),
    (0, -0.628, 0.732, 0.045, 0.039),
]
h = loft(head, 40, head_pattern, skull, vertical=True, jitter=0.01)
fur(h, 1800, 0.022, (0, 1, -0.45), lambda p: p.y < -0.562)
bridge = [
    (0, -0.546, 0.74, 0.070, 0.056),
    (0, -0.583, 0.742, 0.065, 0.05),
    (0, -0.608, 0.735, 0.060, 0.043),
    (0, -0.628, 0.732, 0.053, 0.036),
    (0, -0.654, 0.728, 0.049, 0.035),
    (0, -0.68, 0.725, 0.047, 0.034),
    (0, -0.701, 0.722, 0.042, 0.031),
    (0, -0.711, 0.723, 0.034, 0.024),
    (0, -0.718, 0.725, 0.025, 0.017),
]


def muzzle(q, a, i):
    return interpolate(
        sin(a), [(-1, black), (-0.82, coal), (-0.69, cream), (0.25, snow), (0.83, oat), (1, frost)]
    )


loft(bridge, 24, muzzle, skull, vertical=True)
loft(
    [
        (0, -0.55, 0.682, 0.062, 0.036),
        (0, -0.594, 0.678, 0.051, 0.026),
        (0, -0.632, 0.675, 0.044, 0.022),
        (0, -0.662, 0.676, 0.040, 0.019),
        (0, -0.687, 0.679, 0.035, 0.016),
        (0, -0.698, 0.681, 0.027, 0.012),
        (0, -0.704, 0.684, 0.014, 0.006),
    ],
    18,
    lambda p, a, i: coal if sin(a) > 0.24 else cream,
    jaw,
    vertical=True,
)
bead((0, -0.625, 0.697), (0.047, 0.071, 0.020), color("241720"), jaw)
bead((0, -0.685, 0.691), (0.027, 0.035, 0.009), color("b86160"), jaw)
bead((0, -0.712, 0.732), (0.035, 0.023, 0.024), color("242529"), skull, 20, 10, 0)
tube([(0, -0.734, 0.73), (0, -0.73, 0.72), (0, -0.719, 0.708), (0, -0.715, 0.704)], 0.0013, coal, skull)
for sign, name in [(-1, "L"), (1, "R")]:
    ear = bone("Ear." + name, (sign * 0.068, -0.465, 0.814), skull)
    ear_rows = [
        (sign * x, y, z, w, h)
        for x, y, z, w, h in [
            (0.062, -0.461, 0.795, 0.054, 0.043),
            (0.067, -0.461, 0.823, 0.054, 0.036),
            (0.073, -0.456, 0.852, 0.049, 0.031),
            (0.078, -0.453, 0.878, 0.040, 0.025),
            (0.085, -0.449, 0.903, 0.03, 0.020),
            (0.091, -0.446, 0.926, 0.018, 0.013),
            (0.096, -0.442, 0.945, 0.007, 0.008),
            (0.097, -0.441, 0.949, 0.003, 0.004),
        ]
    ]

    def ear_color(q, a, i):
        return (
            interpolate(
                -sin(a),
                [
                    (-1, black),
                    (-0.1, coal),
                    (0.41, black),
                    (0.56, cream),
                    (0.77, oat),
                    (0.9, color("896e67")),
                    (1, color("4f3938")),
                ],
            )
            if i < 6
            else coal
        )

    ears = loft(ear_rows, 22, ear_color, ear, jitter=0.01)
    fur(ears, 460, 0.015, (0, -0.25, 1), lambda p: p.z > 0.919)
    bead((sign * 0.016, -0.729, 0.733), (0.009, 0.005, 0.0057), color("060608"), skull, tilt=sign * 0.23)
    tilt = sign * 0.69
    bead((sign * 0.059, -0.59, 0.769), (0.023, 0.009, 0.014), coal, skull, 16, 8, tilt=tilt)
    bead((sign * 0.060, -0.594, 0.769), (0.016, 0.009, 0.0109), color("362111"), skull, 16, 8, 1, tilt)
    bead((sign * 0.062, -0.597, 0.769), (0.010, 0.0076, 0.0097), color("986125"), skull, 16, 8, 1, tilt)
    bead((sign * 0.063, -0.599, 0.769), (0.008, 0.0075, 0.0085), color("090706"), skull, 14, 7, 1, tilt)
    bead((sign * 0.064 - 0.003, -0.606, 0.773), (0.0027, 0.002, 0.002), snow, skull, 7, 4, 1)
    brow = loft(
        [
            (sign * 0.082, -0.551, 0.794, 0.009, 0.004),
            (sign * 0.069, -0.572, 0.796, 0.016, 0.008),
            (sign * 0.059, -0.585, 0.794, 0.015, 0.007),
            (sign * 0.047, -0.596, 0.787, 0.005, 0.003),
        ],
        14,
        color("d7ba91"),
        skull,
    )
    fur(brow, 145, 0.011, (0, 1, 0.3))
    cheek = loft(
        [
            (sign * 0.092, -0.489, 0.728, 0.020, 0.036),
            (sign * 0.089, -0.516, 0.730, 0.025, 0.042),
            (sign * 0.084, -0.548, 0.733, 0.022, 0.039),
            (sign * 0.073, -0.573, 0.738, 0.016, 0.027),
            (sign * 0.064, -0.59, 0.741, 0.007, 0.014),
        ],
        16,
        cream,
        skull,
    )
    fur(cheek, 220, 0.028, (sign * 0.4, 1, -0.34), depth=0.65)
    for k in range(8):
        y = uniform(-0.685, -0.638)
        z = uniform(0.71, 0.733)
        bead((sign * (0.046 + (y + 0.68) * 0.12), y, z), (0.0016, 0.0021, 0.0014), ash, skull, 5, 3)
    tube(
        [
            (sign * 0.035, -0.68, 0.702),
            (sign * 0.042, -0.664, 0.701),
            (sign * 0.047, -0.645, 0.703),
            (sign * 0.054, -0.614, 0.699),
            (sign * 0.063, -0.59, 0.702),
            (sign * 0.071, -0.575, 0.710),
        ],
        0.0026,
        coal,
        skull,
    )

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
        fur(sections, 960, 0.026 if rear else 0.021, (0, 0.29, -0.94), lambda p: p.z < 0.08)
        if rear:
            fur(sections, 660, 0.046, (0, 0.68, -0.96), lambda p: p.y < 0.335 or p.z < 0.21 or p.z > 0.51)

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
    return mix(c, snow, smooth(i + uniform(-0.52, 0.52), 10, 12.5))


brush = loft([(0, y, z, w, w * 1.185) for y, z, w in tail_pts], 23, tail_color, tail_weight, jitter=0.05)
fur(brush, 3000, 0.053, lambda p, i: (0, 1, -0.77 + 0.091 * i), depth=0.40)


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
    return Vector(((w + d) * cos(a), y, 0.49 + (h + d) * sin(a)))


def panel(back, front, a0, a1, depth, c, rows=4, count=30, material=0):
    rings = []
    for i in range(rows + 1):
        y = mix(back, front, i / rows)
        ring = []
        for j in range(count + 1):
            a = mix(a0, a1, j / count)
            p = jacket(y, a, depth)
            ring.append(vertex(p, c, spine))
            if i and j:
                face((rings[-1][j - 1], rings[-1][j], ring[j], ring[j - 1]), material)
        rings.append(ring)


panel(0.085, -0.254, -0.27, pi + 0.27, 0.001, darkred, 10)
panel(0.075, -0.247, -0.217, pi + 0.217, 0.003, orange, 10)
panel(0.078, -0.25, 1.23, pi - 1.23, 0.005, color("b13412"), 10, 8)
for angle in (-0.268, pi + 0.268, 1.21, pi - 1.21):
    tube([jacket(mix(0.085, -0.254, i / 11), angle, 0.004) for i in range(12)], 0.004, ink, spine)
for y in (0.053, -0.204):
    panel(y + 0.022, y - 0.022, -pi / 2, 3 * pi / 2, 0.007, ink, 2, 48)
    panel(y + 0.014, y - 0.014, -pi / 2, 3 * pi / 2, 0.008, rubber, 2, 48)
    panel(y + 0.007, y - 0.007, -0.37, pi + 0.37, 0.010, trim, 2, 36)
    for angle in (0.85, pi - 0.85):
        panel(y + 0.028, y - 0.028, angle - 0.15, angle + 0.15, 0.013, ink, 2, 6)
        panel(y + 0.019, y - 0.019, angle - 0.108, angle + 0.108, 0.016, ash, 2, 6, 1)
        panel(y + 0.016, y - 0.016, angle - 0.072, angle + 0.072, 0.018, ink, 2, 6)
for s in (-1, 1):
    center = 0.346 if s == 1 else pi - 0.346
    panel(0.004, -0.151, center - 0.354, center + 0.354, 0.008, darkred, 6, 9)
    panel(-0.002, -0.145, center - 0.321, center + 0.321, 0.010, color("252a30"), 6, 9)
    panel(-0.056, -0.091, center - 0.237, center + 0.237, 0.012, snow, 3, 8)
    panel(-0.025, -0.122, center - 0.084, center + 0.084, 0.012, snow, 6, 4)
    panel(0.002, -0.149, center + 0.445 * s, center + 0.522 * s, 0.006, color("fed38d"), 6, 5)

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

# One skinned mesh, one color stream, two roughness levels.
mesh = bpy.data.meshes.new("Kite coat and rescue gear")
mesh.from_pydata(verts, [], faces)
mesh.update()
actor = bpy.data.objects.new("Kite", mesh)
scene.collection.objects.link(actor)
layer = mesh.color_attributes.new(name="Coat", type="BYTE_COLOR", domain="POINT")
for entry, c in zip(layer.data, colors):
    entry.color_srgb = (*c, 1.0)
for name, roughness in [("Wool and canvas", 0.86), ("Polished details", 0.27)]:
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


def solve_limb(rear, pts, step, lift, curl, body_z, toe):
    """Solve an analytic two-link limb over a rotating pastern, keeping support paws planted."""
    a, b, c, d = pts
    l1, l2, l3 = [math.dist(u, v) for u, v in itertools.pairwise(pts)]
    pastern = angle_between(c, d) + curl
    y = d[0] + step - l3 * cos(pastern) - a[0]
    z = d[1] + lift - l3 * sin(pastern) - a[1] - body_z
    r = min(hypot(y, z), l1 + l2 - 0.00001)
    s = -1 if rear else 1
    thigh = atan2(z, y) + s * acos(clamp((l1 * l1 + r * r - l2 * l2) / (2 * l1 * r), -1, 1))
    shin = atan2(z, y) - s * acos(clamp((l2 * l2 + r * r - l1 * l1) / (2 * l2 * r), -1, 1))
    u = thigh - angle_between(a, b)
    v = shin - angle_between(b, c)
    return u, v - u, curl - v, toe - curl


for p in rig.pose.bones:
    p.rotation_mode = "XYZ"
rig.animation_data_create()
for clip, duration in [("Idle", 120), ("Trot", 14), ("Walk", 26), ("Bark", 30), ("Scent", 60)]:
    action = bpy.data.actions.new(clip)
    rig.animation_data.action = action
    running = clip == "Trot"
    walking = clip == "Walk"
    scenting = clip == "Scent"
    barking = clip == "Bark"
    for frame in range(duration + 1):
        phase = frame / duration
        cycle = phase * 2 * pi
        emphasis = sin(pi * phase) ** 2
        sniff = emphasis if scenting else 0
        bark = (exp(-(((phase - 0.31) * 15) ** 2)) + exp(-(((phase - 0.69) * 15) ** 2))) if barking else 0
        bob = 0.0034 * sin(cycle * 2)
        if running:
            bob = -0.012 - 0.016 * sin(cycle * 2)
        if walking:
            bob = -0.006 - 0.006 * sin(cycle * 2)
        bob += 0.016 * bark - 0.018 * sniff
        rot = {spine: (0, 0, 0)}
        yaw = 0.14 * sin(cycle) + 0.032 * sin(3 * cycle)
        head_turn = 0.24 * sin(cycle - 0.47) + 0.086 * cos(2 * cycle)
        nod = 0.044 * sin(2 * cycle - 0.4)
        wag = 3 * cycle
        if running or walking:
            yaw = 0.025 * sin(cycle)
            head_turn = 0.034 * sin(cycle - 0.3)
            nod = (0.037 if running else 0.017) * sin(2 * cycle - 0.8)
            wag = cycle
        if scenting:
            yaw = 0.14 * sin(2 * cycle)
            head_turn = 0.20 * sin(2 * cycle - 0.7)
            nod = 0.024 * sin(6 * cycle)
        rot[neck] = (
            (0.40 if running else 0.13 if walking else 0) + nod - 0.17 * bark + 1.28 * sniff,
            0,
            yaw,
        )
        rot[skull] = (
            (-0.265 if running else -0.067 if walking else 0) - nod * 0.42 - 0.19 * bark - 0.09 * sniff,
            0.032 * cos(cycle * 2),
            head_turn,
        )
        rot[jaw] = (
            0.013
            + 0.021 * sin(cycle * (5 if clip == "Idle" else 2))
            + 0.22 * bark
            + (0.052 if running else 0),
            0,
            0,
        )
        for side, s in [("L", -1), ("R", 1)]:
            twitch = exp(-(((phase - (0.32 if s < 0 else 0.72)) * 22) ** 2)) if clip == "Idle" else 0
            rot["Ear." + side] = (
                -0.10 * twitch - 0.07 * bark + 0.044 * sin(cycle * 2 + 0.25 * s),
                0.025 * s * sin(cycle) + 0.18 * s * twitch,
                -0.13 * s * twitch,
            )
        for i, name in enumerate(tail):
            angle = (0.14 if i == 0 else 0.079) * sin(wag - i * 0.50)
            rot[name] = (
                (0.24 if running and i == 0 else 0.015) + 0.038 * cos(2 * wag - 0.61 * i),
                0,
                angle,
            )
        for rear, s, names, pts in leg_bones:
            step, lift, curl, toe = 0, 0, 0, 0
            if walking or running:
                t = (phase + (0.5 if s < 0 else 0) + ((0.5 if running else 0.24) if rear else 0)) % 1
                support = 0.42 if running else 0.61
                stride = (0.21 if running else 0.154) * (0.94 if rear else 1)
                if t <= support:
                    step = (2 * t / support - 1) * stride
                else:
                    u = (t - support) / (1 - support)
                    step = stride * cos(pi * u)
                    arc = sin(pi * u)
                    lift = (0.13 if running else 0.074) * arc**1.45
                    curl = (0.43 if running else 0.29) * sin(2 * pi * u) * arc
                    toe = 0.63 * arc**2
            else:
                step = 0.018 * sniff * (-1 if rear else 1)
            for name, a in zip(names, solve_limb(rear, pts, step, lift, curl, bob, toe)):
                rot[name] = (a, 0, 0)
        body = rig.pose.bones[spine]
        body.location = (0, 0, bob)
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
scene.frame_start, scene.frame_end = 0, 120
for p in rig.pose.bones:
    p.rotation_euler = (0, 0, 0)
    p.location = (0, 0, 0)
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
    export_normals=True,
)
print("Kite model exported.", flush=True)
