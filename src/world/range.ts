import { originZ, rangeCenter, zoneAt } from '../game/journey.ts'
import { rangeCover } from './rangeCover.ts'
import { rangeLandmarks } from './rangeLandmarks.ts'
import { rescuePlane } from './rescuePlane.ts'

function fade(low: number, high: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - low) / (high - low)))
  return t * t * (3 - 2 * t)
}

function hills(chapter: number, x: number, d: number, path: number) {
  const lateral = x - path
  const outside = Math.abs(lateral)
  const ripples =
    Math.sin(0.32 * x + 0.11 * d) +
    0.7 * Math.sin(0.37 * d - 0.24 * x) +
    0.37 * Math.cos(0.68 * x + 0.43 * d)
  const riprap = 0.32 * Math.sin(1.11 * x - 0.61 * d) + 0.21 * Math.sin(1.49 * d + 1.82 * x)
  const drift = ripples + rippleDetail(x, d) + riprap
  const track = fade(1.25, 10, outside)
  const beyond = fade(10, 34, outside)
  const rugged =
    Math.sin(x * 0.17 + d * 0.084) +
    0.5 * Math.cos(0.24 * d - 0.26 * x) +
    0.42 * Math.sin(0.29 * x + d * 0.31)
  const shear =
    1.5 * Math.sin(0.51 * x + 0.34 * d) -
    1.2 * Math.abs(Math.cos(0.44 * d + 0.35 * x)) +
    0.31 * Math.sin(1.15 * x - 0.67 * d)
  const chain = beyond * (4.4 + 2.8 * rugged + shear) + fade(35, 100, outside) * (9 + 8 * rugged + shear)

  if (chapter === 3) {
    // A continuous descending bench above the gorge, opening onto a rocky alluvial fan.
    const traverse = fade(-5, 10, d) * (1 - fade(38, 69, d))
    const fold = d > 47 ? Math.sin((d - 47) * 0.064) * 2.4 : 0
    const right = fade(8, 18, lateral + 1.03 * rugged + fold + 0.33 * drift)
    const left = fade(7.4, 11.7, -lateral + 0.41 * drift)
    const canyon =
      right * (13 + 3 * rugged + drift * 1.1 + 1.62 * shear) - left * traverse * (21 + 1.9 * rugged)
    const face = fade(9, 21, -lateral + fold) * (1 - traverse) * (10 + 3.1 * rugged + 1.28 * shear)
    const overhang = fade(105, 117, d) * (16 + 2.5 * rugged + 1.7 * shear)
    return (
      16.6 -
      6.9 * fade(10, 54, d) +
      2.4 * fade(68, 101, d) +
      drift * (0.09 + 0.32 * track) +
      face +
      canyon +
      overhang +
      chain
    )
  }
  if (chapter === 4) {
    // Wind-scoured saddle with a leeward bowl around the canvas windbreak.
    const lee = fade(34, 45, d) * (1 - fade(49, 65, d))
    const shaped = 2.2 * fade(3, 22, d) - 3.6 * lee + 1.7 * fade(70, 105, d)
    const dunes =
      track * (2.1 * Math.sin(0.11 * x - 0.15 * d) + 0.56 * Math.cos(0.46 * d + 0.31 * x) + drift * 0.36)
    const hut = fade(4.8, 7, Math.hypot(x + 1.1, d - 102.9))
    return 12.8 + shaped + (0.14 * drift + dunes) * hut + chain
  }
  if (chapter === 5) {
    const grade = fade(0, 50, d) * 3.3
    const pad =
      fade(10, 16, Math.hypot(x + 12, (d - 77) * 0.58)) *
      fade(5, 9, Math.hypot(x + 11.6, d - 17.6)) *
      fade(4, 7, Math.hypot(x - 8, d - 30))
    return (
      8.9 +
      grade +
      ((0.133 + 0.48 * track) * drift + track * 1.18 * Math.cos(0.099 * x + 0.14 * d)) * pad +
      chain
    )
  }
  // The last ledge flattens into a landing strip before falling away on both sides.
  const summit = fade(79, 94, d)
  const rise = 5.2 * fade(1, 39, d) + 4.1 * fade(28, 66, d) + 5.5 * fade(56, 91, d)
  const ridgeWidth = 10.2 + 1.73 * rugged + 16 * summit
  const edge = fade(ridgeWidth, ridgeWidth + 12, outside)
  const drop = fade(113, 124, d)
  const cliff = Math.max(edge, drop)
  const strata = drift * (0.107 + 0.18 * track) * (1 - summit + summit * 0.08)
  return 10.3 + rise + strata + cliff * (1.47 * rugged - 34.2) + chain * 0.61
}

function rippleDetail(x: number, d: number) {
  return Math.sin(x * 0.139 + d * 0.185) * 0.42 + 0.21 * Math.sin(x * 0.495 - d * 0.79)
}

export function rangeHeight(x: number, z: number) {
  const chapter = zoneAt(z)
  return hills(chapter, x, originZ(chapter) - z, rangeCenter(z))
}

function terrain(chapter: number, low: boolean) {
  const origin = originZ(chapter)
  const xs: number[] = [],
    ds: number[] = []
  for (let x = -112; x <= 112; x += Math.abs(x) > 44 ? 4 : Math.abs(x) > 22 || low ? 1 : 0.5) xs.push(x)
  for (let d = -64; d <= 189; d += d < -10 || d > 120 ? 3 : low ? 1 : 0.5) ds.push(d)

  const nodes = new Float32Array(xs.length * ds.length * 9)
  for (let j = 0; j < ds.length; j++) {
    const d = ds[j],
      z = origin - d
    const path = rangeCenter(Math.min(origin, Math.max(origin - 112, z)))
    const pathForward = rangeCenter(Math.min(origin, Math.max(origin - 112, z - 0.41)))
    const pathBack = rangeCenter(Math.min(origin, Math.max(origin - 112, z + 0.41)))
    for (let i = 0; i < xs.length; i++) {
      const x = xs[i],
        y = hills(chapter, x, d, path)
      const nx = hills(chapter, x - 0.41, d, path) - hills(chapter, x + 0.41, d, path)
      const nz = hills(chapter, x, d + 0.41, pathForward) - hills(chapter, x, d - 0.41, pathBack)
      const packed = 1 - fade(0.32, 2.05, Math.abs(x - path + 0.41 * Math.sin(0.39 * d)))
      const use = chapter === 4 ? 0.38 : chapter === 6 ? 0.67 : 1
      nodes.set([x, y, z, nx, 0.82, nz, use * packed, 1, 1], (i + j * xs.length) * 9)
    }
  }
  const topology = [0, 1, xs.length, xs.length, 1, xs.length + 1]
  const mesh = new Float32Array((xs.length - 1) * (ds.length - 1) * 54)
  let cursor = 0
  for (let j = 1; j < ds.length; j++) {
    for (let i = 1; i < xs.length; i++) {
      for (const at of topology) {
        const start = 9 * ((j - 1) * xs.length + i - 1 + at)
        for (let k = 0; k < 9; k++) mesh[cursor++] = nodes[start + k]
      }
    }
  }
  return mesh
}

export function makeRange(chapter: number, low = false) {
  if (!Number.isInteger(chapter) || chapter < 3 || chapter > 6)
    throw new RangeError('Expected chapter 3 through 6')
  return {
    ground: terrain(chapter, low),
    ...rangeCover(chapter, low, rangeHeight),
    landmarks: rangeLandmarks(chapter, rangeHeight),
    rescue: chapter === 6 ? rescuePlane(rangeHeight) : new Float32Array(0),
  }
}
