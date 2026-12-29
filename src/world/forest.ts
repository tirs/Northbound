import { lakeHeight } from '../game/expedition.ts'
import { blaze, bridgeX, channelRocks, fordX, riverZ, timberBed, trailDistance } from './timber.ts'

type Vector = [number, number, number]
type Detail = 0 | 1 | 2
type Tree = [number, number, number, Detail]

const powder: Vector = [0.81, 0.872, 0.892]
const granite: Vector = [0.135, 0.155, 0.168]
const bark: Vector = [0.083, 0.054, 0.036]
const tau = 2 * Math.PI

function scale(v: Vector, k: number): Vector {
  return [v[0] * k, v[1] * k, v[2] * k]
}

function direction(x: number, y: number, z: number): Vector {
  const inverse = 1 / (Math.hypot(x, y, z) || 1)
  return [x * inverse, y * inverse, z * inverse]
}

export function makeForest(timber = false, low = false) {
  const height = timber ? timberBed : lakeHeight
  const treeline: number[] = [],
    branches: number[] = [],
    grass: number[] = []
  // The deterministic seed keeps foliage aligned with terrain across reloads.
  let seed = 1932047
  const random = (min = 0, max = 1) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return min + (max - min) * (seed / 4294967296)
  }
  const vertices = new Float32Array(59000 * 27)
  let cursor = 0

  function vertex(p: Vector, normal: Vector, color: Vector, light: number) {
    vertices[cursor++] = p[0]
    vertices[cursor++] = p[1]
    vertices[cursor++] = p[2]
    vertices[cursor++] = normal[0]
    vertices[cursor++] = normal[1]
    vertices[cursor++] = normal[2]
    vertices[cursor++] = color[0] * light
    vertices[cursor++] = color[1] * light
    vertices[cursor++] = color[2] * light
  }

  function triangle(a: Vector, b: Vector, c: Vector, n: Vector, color: Vector, la = 1, lb = 1, lc = 1) {
    vertex(a, n, color, la)
    vertex(b, n, color, lb)
    vertex(c, n, color, lc)
  }

  function stone(
    x: number,
    z: number,
    radius: number,
    y = height(x, z),
    rise = radius * random(0.39, 0.95),
  ) {
    const aspect = random(0.58, 1.15)
    const tilt = random(-0.24, 0.24)
    const angle = random(0, tau)
    const sides = radius > 1.1 ? 15 : 8
    const rings: Vector[][] = [[], [], [], []]
    const zenith: Vector = [x + radius * tilt, y + rise, z + radius * 0.175]
    const rock = scale(granite, random(0.48, 1.26))
    const cap = scale(powder, random(0.84, 0.995))
    for (let j = 0; j < sides; j++) {
      const a = angle + ((j + random(-0.23, 0.23)) * tau) / sides
      const d = radius * random(0.78, 1.14)
      const u = d * Math.cos(a)
      const v = d * Math.sin(a) * aspect
      const shoulder = random(0.36, 0.673) + (tilt * u) / radius
      const width = random(0.55, 0.81)
      const foot = y - radius * 0.257
      const skirt =
        timber && Math.abs(z - riverZ) < 6 ? Math.min(foot, height(x + u, z + v) - 0.17) : foot
      rings[0].push([x + u, skirt, z + v])
      rings[1].push([x + u * 0.98, y + rise * shoulder, z + v * 0.94])
      rings[2].push([x + u * width, y + rise * (shoulder + 0.171), z + v * width])
      rings[3].push([x + u * 0.48, y + rise * (0.88 + (0.57 * tilt * u) / radius), z + v * 0.47])
    }
    const corner = (j: number, r: number) => {
      if (r === 4) {
        vertex(zenith, [0, 1, 0], cap, 1)
        return
      }
      const pt = rings[r][j]
      const dx = (pt[0] - x) / radius,
        dz = (pt[2] - z) / radius
      const ny = [-0.07, 0.23, 0.67, 0.98][r]
      const n = direction(dx, ny, dz / aspect)
      const light = r === 0 ? 0.27 : r === 1 ? 0.68 : 1
      vertex(pt, n, r < 2 ? rock : cap, light)
    }
    for (let j = 0; j < sides; j++) {
      const next = (j + 1) % sides
      for (let r = 0; r < 3; r++) {
        corner(j, r)
        corner(j, r + 1)
        corner(next, r)
        corner(next, r)
        corner(j, r + 1)
        corner(next, r + 1)
      }
      corner(j, 3)
      corner(j, 4)
      corner(next, 3)
    }
  }

  // Each patch has two triangles and wind weights encoded in its last attribute.
  function patch(target: number[], points: Vector[], normal: Vector, tint: number, from = 0, to = 1) {
    for (const k of [0, 1, 2, 2, 1, 3]) {
      target.push(...points[k], ...normal, k & 1 ? to : from, k < 2 ? 0 : 1, tint)
    }
  }

  function spruce(x: number, z: number, size: number, detail: Detail) {
    const ground = height(x, z) - 0.11
    const bend = random(-0.024, 0.04) * size
    const spread = random(0.136, 0.207) * size
    const spin = random(0, tau)
    const tint = random(0.72, 1.16)
    if (detail < 2) {
      const [lo, hi, anchor] = [
        [0.001, 0.356, 0.176],
        [0.357, 0.723, 0.52],
        [0.724, 0.999, 0.857],
      ][Math.floor(random(0, 3))]
      const panels = detail === 1 ? 3 : 2
      const radius = spread * (hi - lo) * 3.1
      for (let i = 0; i < panels; i++) {
        const a = spin + (Math.PI * i) / panels
        const dx = Math.cos(a) * radius,
          dz = Math.sin(a) * radius
        const panel = (u: number, v: number): Vector => [
          x + u * dx + v * bend,
          ground + size * v,
          z + u * dz,
        ]
        const l = ((lo - anchor) / (hi - lo)) * 2,
          r = ((hi - anchor) / (hi - lo)) * 2
        patch(treeline, [panel(l, 1), panel(r, 1), panel(l, 0), panel(r, 0)], [0, 1, 0], tint, lo, hi)
      }
      return
    }
    const stem = size * random(0.011, 0.019)
    const trunk = (a: number, t: number): Vector => [
      x + bend * t + Math.cos(a) * stem * (1 - t),
      ground + size * t,
      z + Math.sin(a) * stem * (1 - t),
    ]
    for (let i = 0; i < 9; i++) {
      const a = (i * tau) / 9,
        b = ((i + 1) * tau) / 9
      const n = direction(Math.cos((a + b) / 2), 0.05, Math.sin((a + b) / 2))
      const color = scale(bark, random(0.64, 1.05))
      triangle(trunk(a, -0.09), trunk(b, -0.09), trunk(a, 0.996), n, color, 0.33, 0.33, 1)
      triangle(trunk(b, -0.09), trunk(b, 0.996), trunk(a, 0.996), n, color, 0.33, 1, 1)
    }
    const base = random(0.059, 0.19)
    const count = Math.ceil(85 + size * 9)
    for (let j = 0; j < count; j++) {
      const f = j / count,
        t = base + f * (1 - base)
      const a = spin + j * 2.4 + random(-0.47, 0.47)
      const dx = Math.cos(a),
        dz = Math.sin(a)
      const radius = spread * (0.04 + Math.pow(1 - f, 0.72)) * random(0.54, 1.24)
      const length = radius * random(0.46, 0.78)
      const fall = radius * (random(-0.16, 0.18) - 0.32 * f)
      const sweep = random(-0.36, 0.36) * radius
      // Two crossed, pitched planes around the branch axis preserve volume when seen from below.
      for (const tilt of [random(-0.55, 0.55), random(0.97, 1.93)]) {
        const p = (u: number, v: number): Vector => {
          const width = (v - 0.25) * length * Math.sin(tilt) + u * sweep
          return [
            x + t * bend + dx * u * radius - dz * width,
            ground + t * size - u * fall - (v - 0.25) * length * Math.cos(tilt),
            z + dz * u * radius + dx * width,
          ]
        }
        // Sample every branch for a stable forest layout, then thin distant work on low.
        const branchTint = tint * random(0.61, 0.97) * (0.75 + t * 0.36)
        if (timber && low && j % 2) continue
        patch(branches, [p(0, 0), p(1, 0), p(0, 1), p(1, 1)], [dx, 0.5, dz], branchTint)
      }
    }
  }

  function thicket(x: number, z: number, h: number) {
    const y = height(x, z) - 0.046 - h * 0.09
    const rotation = random(0, tau)
    for (let j = 0; j < 3; j++) {
      const angle = rotation + j * 1.047
      const w = random(0.49, 0.84) * h
      const dx = Math.cos(angle) * w,
        dz = Math.sin(angle) * w
      const lean = random(-0.24, 0.12) * h
      const point = (s: number, k: number): Vector => [x + dx * s + lean * k, y + h * k, z + dz * s]
      patch(grass, [point(-1, 1), point(1, 1), point(-1, 0), point(1, 0)], [0, 1, 0], random(0.55, 0.99))
    }
  }
  function result() {
    if (cursor > vertices.length) throw new Error('Forest triangle budget exceeded')
    return {
      grass: new Float32Array(grass),
      solid: vertices.subarray(0, cursor),
      branches: new Float32Array(branches),
      treeline: new Float32Array(treeline),
    }
  }
  if (timber) {
    const pines: Tree[] = []
    // The central aisle stays clear for the dog, camera boom and both river approaches.
    const clear = (x: number, z: number, margin: number) =>
      Math.abs(z - riverZ) < 6.1 ||
      Math.hypot(x - blaze.x, z - blaze.z) < 1.7 ||
      Math.hypot(x + 5, z + 121) < 5 ||
      Math.hypot(x + 6, z + 193) < 6.7 ||
      (z < -170 && z > -183 && Math.abs(x) < 10) ||
      (z < -199 && Math.abs(x + 4) < 17) ||
      trailDistance(x, z) < margin
    for (let j = 0; j < 550; j++) {
      const x = random(-33, 33),
        z = random(-211, -108)
      if (clear(x, z, 4.85)) continue
      if (pines.some(([u, v]) => (x - u) ** 2 + (z - v) ** 2 < 11)) continue
      const close = trailDistance(x, z) < 9.1 && pines.length < 160
      pines.push([x, z, random(5.8, 13.4), close ? 2 : 1])
    }
    for (let i = 0; i < 225; i++) {
      const x = random(-75, 75),
        z = random(-253, -76)
      if (Math.abs(x) < 32 && z < -113 && z > -209) continue
      const h = random(6.5, 15)
      for (let j = 0; j < 7; j++) {
        const px = x + random(-4.5, 4.5),
          pz = z + random(-4.5, 4.5)
        if (Math.abs(pz - riverZ) > 6.25 && !clear(px, pz, 4.5))
          pines.push([px, pz, h * random(0.53, 1.16), 0])
      }
    }
    for (const [x, z, h, detail] of pines) {
      spruce(x, z, h, detail)
      if (detail === 0) continue
      if (detail === 2 || random(0, 1) < 0.32) {
        stone(x + random(-1, 1), z + random(-1, 1), random(0.46, 1.41))
        spruce(x + random(-1, 1), z + random(-1, 1), random(1.2, 4), 1)
      }
    }
    for (let j = 0; j < 455; j++) {
      const x = random(-25, 25),
        z = random(-204, -115)
      if (Math.abs(z - riverZ) < 5 || trailDistance(x, z) < 1.1) continue
      for (let k = 0; k < 4; k++)
        thicket(x + random(-0.74, 0.74), z + random(-0.5, 0.5), random(0.19, 0.54))
      if (j % 6 === 0) stone(x, z, random(0.1, 0.34))
    }
    for (const dir of [-1, 1]) {
      for (let k = 0; k < 76; k++) {
        const x = random(-37, 37),
          z = riverZ + dir * random(3.9, 5.5)
        if (Math.abs(x - bridgeX) < 2 || Math.abs(x - fordX) < 2.5) continue
        stone(x, z, random(0.12, 0.96))
        thicket(x, z + dir * 0.8, random(0.31, 0.61))
      }
    }
    for (const [x, z, radius] of channelRocks) {
      stone(x, z, radius, -0.21, 0.62 * radius + 0.13)
      stone(x + 0.81 * radius, z + 0.3 * radius, radius * 0.52, -0.17, 0.32 * radius + 0.11)
    }
    for (let k = 0; k < 38; k++) {
      const x = fordX + random(-2.3, 2.3),
        z = riverZ + random(-3.76, 3.76)
      if (Math.abs(x - fordX) > 0.6) stone(x, z, random(0.17, 0.53), -0.165, random(0.11, 0.259))
    }
    // A stone cairn supports the survey staff that marks the trail to the canyon.
    let base = height(-6, -193)
    for (const r of [1.02, 0.82, 0.619, 0.493, 0.37, 0.23]) {
      const rise = 0.36 * r + 0.07
      stone(-6 + random(-0.068, 0.068), -193 + random(-0.095, 0.095), r, base, rise)
      base += rise * 0.79
    }
    return result()
  }
  // This crescent frames the shelter and leaves the three firewood approaches open.
  const trees: Tree[] = [
    [-24.8, -68.2, 11.4, 2],
    [-26.6, -66, 5.9, 2],
    [-27.1, -72.7, 9.7, 1],
    [-22.7, -85.1, 12.2, 2],
    [-23.4, -87.1, 7.2, 1],
    [-19.7, -90.6, 13.4, 2],
    [-5.1, -89.4, 10.8, 2],
    [-3.1, -88.1, 6.3, 2],
    [-2.2, -92.1, 12.8, 1],
    [1.7, -80.4, 9.0, 2],
    [3.1, -81.5, 3.8, 1],
    [14.7, -77.7, 10.7, 2],
    [17.2, -75.8, 5.2, 1],
    [22.9, -67.6, 12.6, 2],
    [20.9, -66.8, 4.2, 1],
  ]

  for (const side of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const z = 9 - 10.3 * i + random(-2.5, 2.5)
      const x = side * random(31.6, 34.4)
      trees.push([x, z, random(6.1, 13.3), i % 4 === 0 ? 2 : 1])
      trees.push([x + side * random(1.41, 3.7), z - 2.2, random(3.1, 9.2), 1])
      for (let j = 0; j < 4; j++) {
        stone(x + side * random(-0.8, 3.3), z + random(-4.1, 5), random(0.388, 2.016))
      }
    }
  }
  for (let i = 0; i < 15; i++) {
    const x = random(-32, 32)
    trees.push([x, random(14.88, 19.744), random(4, 11.157), 1])
    trees.push([x, random(-99.1, -94.05), random(5.7, 15.02), 1])
  }

  for (let i = 0; i < 235; i++) {
    const flank = i % 4
    const gap = random(3.623, 29.3)
    const east = flank < 2 ? (flank ? 1 : -1) * (33 + gap) : random(-44, 44)
    const north = flank < 2 ? random(-100, 24) : flank === 2 ? 16 + gap : -93 - gap
    const size = random(5.4, 13.09)
    for (let k = 0; k < 5; k++) {
      trees.push([
        east + random(-3.54, 3.54),
        north + random(-3.004, 3.004),
        size * random(0.443, 1.13),
        0,
      ])
    }
  }

  for (let i = 0; i < 17; i++) {
    const x = random(-27, 26)
    trees.push([x, random(14.2, 17.7), random(4, 12), 2])
  }
  // Irregular clusters along the snow line leave the open water and the rescue route clear.
  for (const [x, z, h] of [
    [-18, -62, 8],
    [-17, -60.5, 3.3],
    [-22, -58, 5],
    [13, -62, 11],
    [11, -61, 5],
    [9, -77, 6],
    [-5, -72, 7],
    [-3, -70, 4],
    [-20.4, -79, 5],
    [-21, -76, 8],
    [-10, -90, 9],
    [-18, -91, 8],
    [-9, -93, 8.8],
    [2, -65, 4.7],
  ]) {
    trees.push([x, z, h, 2])
    for (let i = 0; i < 4; i++)
      trees.push([x + random(-2, 2), z + random(-1.5, 1.5), random(1.3, 4.3), 1])
  }
  for (let i = 0; i < 117; i++) {
    const x = random(-30, 30)
    const z = random(-95, -58)
    if (Math.abs(x + 14) < 4 && z < -80) continue
    for (let j = 0; j < 5; j++) thicket(x + random(-1, 1), z + random(-0.8, 0.8), random(0.12, 0.55))
    if (i % 4 === 0) thicket(x, z, random(0.58, 1.21))
  }
  for (let i = 0; i < 70; i++) {
    const side = i % 2 ? 1 : -1
    const x = random(26.1, 32.1) * side - 2
    const z = random(-62, 15)
    for (let j = 0; j < 6; j++) thicket(x + random(-1, 1), z + random(-1, 1), random(0.19, 0.67))
  }
  for (const [x, z, size, detail] of trees) {
    spruce(x, z, size, detail)
    if (detail === 2) {
      for (let i = 0; i < 3; i++) {
        stone(x + random(-0.881, 0.881), z + random(-0.71, 0.85), random(0.19, 0.572))
      }
    }
  }

  for (let i = 0; i < 26; i++) {
    const x = random(-28.4, -1.4)
    const z = random(-99.1, -93.6)
    stone(x, z, random(0.387, 1.63))
  }
  for (let i = 0; i < 52; i++) {
    stone(random(-28, 28), random(-92, -60), random(0.044, 0.165))
  }

  return result()
}
