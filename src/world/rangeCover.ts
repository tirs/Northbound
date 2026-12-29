import { originZ, rangeCenter } from '../game/journey.ts'
import { Geometry, randomStream, scale, tau, unit, up, type Height, type Vec } from './geometry.ts'

export function rangeCover(chapter: number, low: boolean, height: Height) {
  const origin = originZ(chapter)
  const random = randomStream(13404 + 101 * chapter)
  const rocks = new Geometry()
  const grass = new Geometry()
  const branches = new Geometry()
  const treeline = new Geometry()
  const gray: Vec = [0.115, 0.128, 0.138]
  const patch = (mesh: Geometry, a: Vec, b: Vec, c: Vec, d: Vec, n: Vec, tint: number, L = 0, R = 1) => {
    const points = [a, b, c, d]
    for (const k of [0, 1, 2, 1, 3, 2]) mesh.vertex(points[k], n, [k % 2 ? R : L, k < 2 ? 0 : 1, tint])
  }

  function stone(
    x: number,
    z: number,
    w: number,
    h: number,
    depth: number = w,
    y = height(x, z),
    suspended = false,
  ) {
    const count = w < 0.5 ? 5 : w < 1.3 ? 7 : 10
    const tilt = random(-0.43, 0.4)
    const slump = random(-0.31, 0.29)
    const spin = random(0, tau)
    const color = scale(gray, random(0.41, 1.31))
    const rings: Vec[][] = [[], [], []]
    const peak: Vec = [x + w * tilt, y + h, z + depth * slump]
    const bottom: Vec = [x, y - 0.31 * h, z]
    for (let j = 0; j < count; j++) {
      const a = spin + ((j + random(-0.28, 0.28)) * tau) / count
      const radius = random(0.68, 1.21)
      const u = Math.cos(a) * radius,
        v = Math.sin(a) * radius
      const du = u * w,
        dv = v * depth
      const base = suspended
        ? y - h * random(0.18, 0.31)
        : Math.min(y - h * 0.51, height(x + du, z + dv) - 0.29)
      const body = suspended ? random(0.92, 1.08) : random(0.63, 0.98)
      const cap = random(0.34, 0.776)
      const channel = suspended ? -0.071 : random(-0.11, 0.2)
      const shoulder = 0.39 + channel + u * tilt * 0.31 + v * slump * 0.45
      rings[0].push([x + du, base, z + dv])
      rings[1].push([
        x + du * body + w * tilt * 0.31,
        y + h * shoulder,
        z + dv * body + depth * slump * 0.34,
      ])
      rings[2].push([
        x + du * cap + w * tilt * 0.86,
        y + h * (0.766 + u * tilt * 0.42 + v * slump * 0.53 + channel * 0.8),
        z + dv * cap + depth * slump * 0.61,
      ])
    }
    for (let i = 0; i < count; i++) {
      const next = (i + 1) % count
      for (let row = 0; row < 2; row++) {
        const a = rings[row][i],
          b = rings[row + 1][i],
          c = rings[row][next],
          d = rings[row + 1][next]
        rocks.triangle(a, b, c, row === 0 ? scale(color, 0.71) : color)
        rocks.triangle(c, b, d, color)
      }
      rocks.triangle(rings[2][i], peak, rings[2][next], color)
      if (suspended) rocks.triangle(rings[0][i], rings[0][next], bottom, scale(color, 0.48))
    }
  }
  function evergreen(x: number, z: number, h: number, close: boolean) {
    const y = height(x, z) - 0.29
    const lean = random(-0.04, 0.034) * h
    const angle = random(0, tau)
    const width = random(0.14, 0.203) * h
    const tint = random(0.67, 0.985)
    if (!close) {
      const [lo, hi, anchor] = [
        [0.001, 0.356, 0.176],
        [0.357, 0.723, 0.52],
        [0.724, 0.999, 0.857],
      ][Math.floor(random(0, 3))]
      for (let j = 0; j < 2; j++) {
        const a = angle + j * tau * 0.25
        const p = (u: number, t: number): Vec => [
          x + Math.cos(a) * width * u + lean * t,
          y + t * h,
          z + Math.sin(a) * width * u,
        ]
        const l = 6 * (lo - anchor),
          r = 6 * (hi - anchor)
        patch(treeline, p(l, 1), p(r, 1), p(l, 0), p(r, 0), up, tint, lo, hi)
      }
      return
    }
    rocks.pole([x, y - 0.4, z], [x + lean, y + h, z], h * 0.017, [0.063, 0.047, 0.025], 8, 0.009)
    const count = 88 + Math.floor(h * 6)
    for (let j = 0; j < count; j++) {
      const f = j / count
      const t = 0.086 + 0.91 * f
      const a = angle + j * 2.399 + random(-0.31, 0.44)
      const u = Math.cos(a),
        v = Math.sin(a)
      const r = width * (0.07 + Math.pow(1 - f, 0.72)) * random(0.49, 1.23)
      const sag = random(-0.19, 0.17) - 0.39 * f
      const length = r * random(0.44, 0.83)
      const hue = tint * random(0.62, 1.17) * (0.7 + 0.35 * f)
      const twist = random(-0.48, 0.49)
      if (low && j % 2 === 0) continue
      for (const spin of [twist, twist + 1.3]) {
        const corner = (s: number, b: number): Vec => {
          const q = (b - 0.25) * length
          return [
            x + lean * t + s * r * u - q * v * Math.sin(spin),
            y + h * t - s * r * sag - q * Math.cos(spin),
            z + s * r * v + q * u * Math.sin(spin),
          ]
        }
        patch(branches, corner(0, 0), corner(1, 0), corner(0, 1), corner(1, 1), [u, 0.6, v], hue)
      }
    }
  }

  function sedge(x: number, z: number, h: number, angle: number) {
    const y = height(x, z) - h * 0.2 - 0.025
    for (let j = 0; j < 3; j++) {
      const a = angle + (j * tau) / 6
      const p = (s: number, t: number): Vec => [
        x + Math.cos(a) * s * h * 0.69 + t * h * 0.21,
        y + h * t,
        z + Math.sin(a) * s * h * 0.69,
      ]
      if (!low || j !== 2) patch(grass, p(-1, 1), p(1, 1), p(-1, 0), p(1, 0), up, 0.74)
    }
  }

  const protectedArea = (x: number, d: number) => {
    if (chapter === 3) return (d > 72 && d < 99 && x < 0) || (d > 90 && Math.abs(x) < 10)
    if (chapter === 4) return (d > 39 && d < 58 && Math.abs(x) < 14) || Math.hypot(x + 4, d - 99) < 11
    if (chapter === 5) return (d > 26 && d < 51 && x < 12) || (d > 51 && d < 114 && Math.abs(x) < 26)
    return d > 84 && Math.abs(x) < 23
  }

  // Large fractured buttresses overhang the old canyon trail.
  if (chapter === 3) {
    for (let i = 0; i < 62; i++) {
      const d = 2 + 1.64 * i
      const z = origin - d,
        x = rangeCenter(z)
      const side = i % 3 === 0 && d > 49 ? -1 : 1
      const width = random(1.4, 4.5)
      const u = x + (10 + width + random(-1, 4)) * side
      const rise = random(1.29, 7.1) * (d < 58 ? 1 : 0.56)
      stone(u, z, width, rise, width * random(0.7, 1.37))
      if (side === 1) stone(u - width * 0.32, z + width * 0.71, width * 0.63, rise * 0.76)
      if (d > 8 && d < 38) stone(x - random(23, 29), z, random(4, 8), random(5, 13))
    }
  }
  if (chapter === 3) {
    for (const [x, z, w] of [
      [-4.72, -287.66, 1.61],
      [10.73, -304.3, 2.35],
    ]) {
      const y = height(x, z)
      stone(x, z, w, w * 1.24, w * 0.91, y)
      stone(x, z - 0.29, w * 1.49, w * 0.54, w * 1.26, y + w * 0.95, true)
    }
    const floor = height(0, -340)
    for (const dir of [-1, 1]) {
      const x = dir * 5.47
      stone(x, -343.32, 3.12, 4.64, 3.81, floor)
      stone(x * 1.12, -344.92, 3.37, 6.13, 4.81, floor)
      stone(x * 0.69, -346.71, 3.54, 5.19, 3.37, floor)
      stone(x * 0.66, -342.61, 3.16, 1.33, 3.14, floor + 3.29, true)
    }
    stone(0.05, -342.98, 5.67, 1.75, 3.93, floor + 3.39, true)
    stone(0.08, -346.44, 5.14, 7.94, 2.74, floor - 0.46)
    for (let k = 0; k < 81; k++) {
      const x = random(0.3, 8.8) * (k % 2 === 0 ? 1 : -1)
      const z = random(-343.04, -338.4)
      if (Math.abs(x) < 2.56) continue
      const w = random(0.13, 0.92)
      stone(x, z, w, w * random(0.37, 0.84))
    }
  }
  if (chapter === 6) {
    for (let i = 0; i < 76; i++) {
      const z = origin - random(-12, 79)
      const x = rangeCenter(z) + random(14, 24) * (i % 2 === 0 ? 1 : -1)
      stone(x, z, random(1.8, 4.8), random(1.1, 4.9))
    }
  }
  const pineCount = chapter === 6 ? 0 : chapter === 3 ? 315 : chapter === 4 ? 256 : 505
  const pines: number[][] = []
  for (let j = 0; j < pineCount; j++) {
    const d = random(-18, 137)
    const z = origin - d
    const x = random(-53, 53)
    const distance = Math.abs(x - rangeCenter(z))
    if (distance < 6 || protectedArea(x, d)) continue
    if (chapter === 3 && d < 68) continue
    if (chapter === 4 && Math.sin(x * 0.11 + d * 0.13) < -0.11) continue
    if (pines.some(([a, b]) => (x - a) ** 2 + (z - b) ** 2 < 9)) continue
    pines.push([x, z])
    const h = (chapter === 5 ? 1 : chapter === 4 ? 0.65 : 0.53) * random(4.5, 12.8)
    evergreen(x, z, h, distance < 13 && d < 112)
  }
  for (let j = 0; j < 520; j++) {
    const d = random(-6, 112)
    const z = origin - d
    const x = random(-28, 28)
    const distance = Math.abs(x - rangeCenter(z))
    if (distance < 1.93 || protectedArea(x, d)) continue
    if (j % 2 === 0) {
      const w = distance < 5.7 ? random(0.083, 0.28) : random(0.32, 1.68)
      stone(x, z, w, w * random(0.4, 1.16))
    }
    if (chapter === 6 || j % 4 === 0) continue
    for (let k = 0; k < 4; k++)
      sedge(x + random(-0.81, 0.83), z + random(-0.63, 0.58), random(0.17, 0.58), random(0, tau))
  }
  if (chapter === 3) {
    for (let i = 0; i < 136; i++) {
      const z = origin - random(25, 52)
      const x = rangeCenter(z) + random(1.22, 4.7) * (i % 2 ? 1 : -1)
      const w = random(0.057, 0.39)
      stone(x, z, w, w * 0.53, w * 0.8)
    }
  }
  return {
    solid: rocks.finish(),
    branches: branches.finish(),
    grass: grass.finish(),
    treeline: treeline.finish(),
  }
}
