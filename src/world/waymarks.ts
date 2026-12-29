import { blaze, bridgeX, fordX, riverZ, timberBed } from './timber.ts'

type Vec = [number, number, number]
const bark: Vec = [0.126, 0.077, 0.042]
const endGrain: Vec = [0.313, 0.199, 0.117]
const paint: Vec = [0.89, 0.084, 0.017]
const frost: Vec = [0.8, 0.86, 0.88]
const moss: Vec = [0.098, 0.15, 0.047]
const iron: Vec = [0.052, 0.053, 0.048]

const unit = ([x, y, z]: Vec): Vec => {
  const k = 1 / (Math.hypot(x, y, z) || 1)
  return [x * k, y * k, z * k]
}
const scale = ([x, y, z]: Vec, k: number): Vec => [x * k, y * k, z * k]
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

export function makeWaymarks() {
  const objects: number[] = []
  const fruit: number[] = []
  let target = objects
  let seed = 17681
  const random = (low: number, high: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return low + ((high - low) * seed) / 4294967296
  }
  const vertex = (p: Vec, n: Vec, c: Vec) => target.push(...p, ...n, ...c)
  function triangle(a: Vec, b: Vec, c: Vec, normal: Vec, color: Vec) {
    vertex(a, normal, color)
    vertex(b, normal, color)
    vertex(c, normal, color)
  }
  function face(a: Vec, b: Vec, c: Vec, d: Vec, n: Vec, color: Vec) {
    triangle(a, b, c, n, color)
    triangle(b, d, c, n, color)
  }
  function pole(a: Vec, b: Vec, r: number, taper: number, c: Vec, sides = 9, cap?: Vec) {
    const axis = unit(add(b, scale(a, -1)))
    const side = unit(cross(axis, Math.abs(axis[1]) > 0.97 ? [1, 0, 0] : [0, 1, 0]))
    const normal = cross(side, axis)
    function radial(i: number) {
      const angle = (i * 2 * Math.PI) / sides
      return add(scale(side, Math.cos(angle)), scale(normal, Math.sin(angle)))
    }
    for (let i = 0; i < sides; i++) {
      const l = radial(i),
        h = radial(i + 1)
      const p = add(a, scale(l, r)),
        q = add(a, scale(h, r))
      const s = add(b, scale(l, taper)),
        t = add(b, scale(h, taper))
      const tint = scale(c, random(0.82, 1.08))
      vertex(p, l, tint)
      vertex(q, h, tint)
      vertex(s, l, tint)
      vertex(q, h, tint)
      vertex(t, h, tint)
      vertex(s, l, tint)
      if (cap) {
        triangle(p, q, a, scale(axis, -1), cap)
        triangle(s, b, t, axis, cap)
      }
    }
  }
  function board(center: Vec, w: number, h: number, d: number, color: Vec) {
    const [x, y, z] = center
    const A: Vec = [x - w / 2, y - h / 2, z - d / 2],
      B: Vec = [x + w / 2, y - h / 2, z - d / 2]
    const C: Vec = [x - w / 2, y + h / 2, z - d / 2],
      D: Vec = [x + w / 2, y + h / 2, z - d / 2]
    const [E, F, G, H] = [A, B, C, D].map((p) => add(p, [0, 0, d]))
    face(A, B, C, D, [0, 0, -1], color)
    face(E, F, G, H, [0, 0, 1], color)
    face(A, C, E, G, [-1, 0, 0], color)
    face(B, D, F, H, [1, 0, 0], color)
    face(C, D, G, H, [0, 1, 0], color)
    face(A, B, E, F, [0, -1, 0], color)
  }

  // Survey paint and snow-catching splinters on the first snag.
  const foot = timberBed(blaze.x, blaze.z)
  const trunk = (h: number): Vec => [blaze.x + h * 0.024, foot + h, blaze.z]
  pole(trunk(-0.5), trunk(4.8), 0.224, 0.105, bark, 14, endGrain)
  for (let i = 0; i < 17; i++) {
    const h = random(2.03, 4.8)
    pole(
      trunk(h),
      add(trunk(h), [random(-0.6, 0.5), random(-0.14, 0.4), random(-0.35, 0.43)]),
      0.043,
      0.015,
      bark,
      6,
    )
  }
  for (const [a, b] of [
    [1.18, 1.53],
    [1.59, 1.68],
  ]) {
    pole(trunk(a), trunk(b), 0.238 - 0.024 * a, 0.238 - 0.024 * b, paint, 15)
  }
  pole(trunk(4.79), trunk(4.84), 0.12, 0.1, frost, 10, frost)

  // Two hand-cut direction boards. White chevrons read from either approach.
  const post = timberBed(0, -143)
  pole([0, post - 0.13, -143], [0, post + 2.72, -143], 0.096, 0.078, bark, 8, frost)
  for (const dir of [-1, 1]) {
    const x = dir * 0.39,
      y = post + 2.14 - dir * 0.208
    board([x, y, -142.873], 1.14, 0.31, 0.09, scale(bark, 1.32))
    board([x, y + 0.16, -142.873], 1.13, 0.033, 0.11, frost)
    for (const side of [-1, 1]) {
      const z = -142.873 + side * 0.046
      const tip: Vec = [x + dir * 0.52, y, z]
      const base: Vec = [x + dir * 0.215, y, z]
      triangle(tip, add(base, [0, 0.108, 0]), add(base, [0, -0.108, 0]), [0, 0, side], paint)
      board([x, y, z], 0.48, 0.052, 0.012, frost)
    }
    for (const dy of [-0.09, 0.09])
      pole([0, y + dy, -142.845], [0, y + dy, -142.821], 0.017, 0.017, iron, 7, iron)
  }

  // Snow-dusted, lashed spruce trunks with worn cleats over the hewn tops.
  for (let i = -3; i <= 3; i++) {
    const x = bridgeX + i * 0.437
    const y = random(0.215, 0.23)
    const a = riverZ + random(5.18, 5.56),
      b = riverZ - random(5.2, 5.51)
    pole([x, y, a], [x - 0.025, y, b], 0.236, 0.223, scale(bark, random(0.6, 1.33)), 12, endGrain)
    board([x, 0.426, riverZ], 0.31, 0.065, 10.4, scale(endGrain, random(0.46, 0.88)))
    if (Math.abs(i) === 3) {
      pole([x, 0.397, a], [x, 0.389, b], 0.127, 0.1, frost, 10, frost)
    }
  }
  for (let i = -12; i <= 12; i++) {
    const z = riverZ + i * 0.415
    board(
      [bridgeX + random(-0.05, 0.05), 0.482, z],
      random(2.74, 3.0),
      0.069,
      random(0.325, 0.391),
      scale(endGrain, random(0.48, 0.86)),
    )
    for (const dir of [-1, 1]) {
      pole(
        [bridgeX + dir * 1.08, 0.514, z],
        [bridgeX + dir * 1.08, 0.519, z],
        0.026,
        0.026,
        iron,
        7,
        iron,
      )
      const w = random(0.14, 0.38)
      board([bridgeX + dir * (1.406 - w / 2), 0.524, z], w, 0.022, 0.32, frost)
    }
  }
  for (const dir of [-1, 1]) {
    for (const side of [-1, 1]) {
      const x = bridgeX + dir * 1.57,
        z = riverZ + side * 4.56
      pole([x, -0.44, z], [x, 1.41, z], 0.108, 0.089, bark, 11, frost)
      for (const h of [0.69, 0.73, 0.77, 1.18, 1.22])
        pole([x, h, z], [x, h + 0.032, z], 0.113, 0.113, endGrain, 9)
      const peg = fordX + dir * 2.39,
        bank = riverZ + side * 4.67
      pole([peg, -0.24, bank], [peg, 1.21, bank], 0.055, 0.049, bark, 7, frost)
      pole([peg, 0.856, bank], [peg, 1.096, bank], 0.056, 0.056, paint, 7)
    }
    const cord = (t: number): Vec => [bridgeX + dir * 1.57, 0.91 + 0.3 * t * t, riverZ + 4.56 * t]
    for (let k = -9; k < 9; k++) pole(cord(k / 9), cord((k + 1) / 9), 0.018, 0.018, endGrain, 6)
  }

  // Separate geometry lets collected fruit disappear, leaving the woody stems in place.
  function berry(center: Vec, r: number) {
    const c = scale([0.82, 0.02, 0.009], random(0.61, 1.04))
    const point = (latitude: number, longitude: number) => {
      const a = (latitude * Math.PI) / 3 - Math.PI / 2,
        b = longitude * Math.PI * 0.4
      const n: Vec = [Math.cos(a) * Math.cos(b), Math.sin(a), Math.cos(a) * Math.sin(b)]
      const shade = 0.74 + 0.29 * n[1] + 0.54 * Math.max(0, n[2] * n[1])
      vertex(
        add(center, scale(n, r)),
        n,
        add(scale(c, shade), scale(frost, 0.2 * Math.max(0, n[2] * n[1]))),
      )
    }
    target = fruit
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 3; j++) {
        if (j > 0) {
          point(j, i)
          point(j, i + 1)
          point(j + 1, i)
        }
        if (j < 2) {
          point(j, i + 1)
          point(j + 1, i + 1)
          point(j + 1, i)
        }
      }
    }
    target = objects
  }

  function shrub(x: number, z: number, height: number) {
    for (let j = 0; j < 13; j++) {
      const p: Vec = [x + random(-0.13, 0.13), timberBed(x, z) - 0.075, z + random(-0.12, 0.12)]
      const a = random(0, Math.PI * 2),
        reach = height * random(0.3, 0.91)
      const v: Vec = [Math.cos(a) * reach, height * random(0.55, 1.12), Math.sin(a) * reach]
      const joint = add(p, [
        v[0] * 0.28 + random(-0.09, 0.09),
        v[1] * 0.53,
        v[2] * 0.34 + random(-0.1, 0.1),
      ])
      const end = add(p, v)
      pole(p, joint, 0.011, 0.006, bark, 5)
      pole(joint, end, 0.006, 0.003, bark, 4)
      for (let k = 0; k < 6; k++) {
        const origin = add(joint, scale(add(end, scale(joint, -1)), k / 5))
        const theta = a + random(0.82, 2.36) * (k % 2 ? 1 : -1),
          u = Math.cos(theta),
          w = Math.sin(theta)
        const tip = add(origin, [u * 0.124, random(0.012, 0.148), w * 0.124])
        pole(origin, tip, 0.004, 0.002, bark, 3)
        for (const dir of [-1, 1]) {
          const pivot = add(tip, [
            u * 0.043 - w * 0.052 * dir,
            random(-0.036, 0.058),
            w * 0.043 + u * 0.052 * dir,
          ])
          const wing: Vec = [u * 0.027, 0.014, w * 0.027]
          const leaf = scale(moss, random(0.43, 1.69))
          const n = unit([-u * 0.42, 1, -w * 0.42])
          const apex = add(tip, scale(add(pivot, scale(tip, -1)), 1.8))
          const left = add(pivot, wing),
            right = add(pivot, scale(wing, -1))
          triangle(tip, left, right, n, leaf)
          triangle(left, apex, right, n, scale(leaf, 0.73))
        }
        if (k < 3 || random(0, 1) < 0.43) continue
        for (let m = 0; m < 4; m++) {
          const center = add(tip, [random(-0.031, 0.031), random(-0.062, -0.017), random(-0.034, 0.034)])
          berry(center, random(0.014, 0.027))
        }
      }
    }
  }
  shrub(-9.14, -132, 0.88)
  shrub(-9.68, -131.71, 0.57)
  shrub(-8.64, -132.21, 0.56)

  const cairn = timberBed(-6, -193)
  pole([-6, cairn, -193], [-6, cairn + 2.05, -193], 0.066, 0.055, bark, 8, frost)
  for (const h of [1.56, 1.76])
    pole([-6, cairn + h, -193], [-6, cairn + h + 0.108, -193], 0.071, 0.071, paint, 9)
  return { landmarks: new Float32Array(objects), fruit: new Float32Array(fruit) }
}
