import { originZ, rangeCenter, pointFor } from '../game/journey.ts'
import {
  Geometry,
  type Height,
  type Vec,
  add,
  scale,
  tau,
  ash,
  beacon,
  blaze,
  alloy,
  brass,
  graphite,
  canvas,
  snow,
  lamp,
  randomStream,
} from './geometry.ts'
import { refuge, relayStation } from './station.ts'

function windsock(g: Geometry, x: number, y: number, z: number, h: number) {
  const top: Vec = [x, y + h, z]
  g.pole([x, y - 0.3, z], top, 0.057, alloy, 7, 0.032, snow)
  g.pole(top, add(top, [0.09, 0.27, 0]), 0.014, alloy)
  for (const sign of [-1, 1]) g.pole(top, add(top, [0.35, 0.31 * sign, 0]), 0.016, graphite, 5)
  let prev = add(top, [0.35, 0, 0])
  for (let i = 0; i < 5; i++) {
    const next = add(prev, [0.389, -0.027 * i + 0.036, 0.047 * Math.sin(i * 1.23)])
    const r = 0.306 - i * 0.035
    g.pole(prev, next, r, i % 2 === 0 ? blaze : snow, 12, r - 0.035)
    prev = next
  }
}

function staff(g: Geometry, x: number, y: number, z: number, h: number, flag = false) {
  g.pole([x, y - 0.24, z], [x, y + h, z], 0.059, ash, 7, 0.045, snow)
  for (let i = 0; i < 3; i++) {
    const bottom = y + h - 0.283 * i - 0.24
    g.pole([x, bottom, z], [x, bottom + 0.152, z], 0.063, i === 1 ? snow : blaze, 8)
  }
  if (!flag) return
  const point = (j: number, k: number): Vec => [
    x + 0.25 * j,
    y + h - 0.037 - 0.043 * j - k * (0.53 - j * 0.052),
    z + 0.104 * Math.sin(0.82 * j + 0.44 * k),
  ]
  for (let j = 0; j < 5; j++)
    g.quad(point(j, 0), point(j, 1), point(j + 1, 1), point(j + 1, 0), j === 1 ? snow : blaze)
}

function cache(g: Geometry, p: Vec, angle: number, signal = false) {
  const box = new Geometry()
  box.box([0, 0.29, 0], 1.04, 0.63, 0.643, signal ? blaze : canvas)
  box.box([0, 0.623, 0], 1.081, 0.137, 0.692, signal ? scale(blaze, 0.74) : scale(canvas, 0.67))
  for (const x of [-0.368, 0.368]) {
    box.box([x, 0.317, 0], 0.082, 0.744, 0.714, alloy)
    box.box([x, 0.531, 0.38], 0.13, 0.147, 0.058, graphite)
    box.box([x, 0.518, 0.421], 0.071, 0.077, 0.032, brass)
  }
  box.box([0, 0.38, 0.361], 0.376, 0.161, 0.043, snow)
  box.box([0, 0.382, 0.386], 0.273, 0.066, 0.023, graphite)
  box.box([0.057, 0.69, -0.114], 0.81, 0.047, 0.411, snow)
  if (signal) {
    for (const x of [-0.25, -0.078, 0.094]) {
      box.pole([x, 0.716, -0.18], [x, 0.716, 0.189], 0.055, blaze, 9, undefined, graphite)
      box.pole([x, 0.716, 0.11], [x, 0.716, 0.157], 0.056, snow, 9)
    }
  }
  g.append(box, p, angle)
}

function handline(g: Geometry, height: Height, chapter: number) {
  const d = originZ(chapter),
    count = chapter === 3 ? 8 : 9
  let previous: Vec | undefined
  for (let k = 0; k <= count; k++) {
    const z = d - 14 - (16 * k) / count - (chapter === 6 ? 1.13 : 0)
    const x = rangeCenter(z) - (chapter === 3 ? 1.95 : 2.28)
    const y = height(x, z)
    const top: Vec = [x, y + 1.032, z]
    const anchor = k === 0 || k === count
    g.pole([x, y - 0.32, z], add(top, [0, 0.251, 0]), anchor ? 0.092 : 0.041, alloy, 8, undefined, snow)
    if (anchor) {
      g.pole([x - 0.41, y - 0.27, z - 0.25], top, 0.046, graphite)
      for (let j = 0; j < 4; j++) {
        const p: Vec = [x, y + 0.86 + j * 0.047, z]
        g.pole(p, add(p, [0, 0.047, 0]), 0.119, j % 2 ? brass : blaze, 9)
      }
      g.pole([x, y + 1.16, z], add(top, [0, 0.227, 0]), 0.095, blaze, 8)
      for (let j = 0; j < 8; j++) {
        const a = (tau * j) / 8
        const n = (tau * (j + 1)) / 8
        g.pole(
          add(top, [0.136 + 0.065 * Math.cos(a), 0.128 * Math.sin(a), 0]),
          add(top, [0.136 + 0.065 * Math.cos(n), 0.128 * Math.sin(n), 0]),
          0.022,
          brass,
          5,
        )
      }
    }
    if (previous) {
      g.line(previous, top, 0.031, chapter === 3 ? blaze : brass, 0.103)
      if (chapter === 3)
        g.line(add(previous, [0, -0.48, 0]), add(top, [0, -0.48, 0]), 0.019, alloy, 0.091)
    }
    previous = top
  }
}

function cut(g: Geometry, height: Height) {
  const random = randomStream(1242)
  handline(g, height, 3)
  const ice: Vec = [0.314, 0.586, 0.72]
  for (const [x, z, size, y] of [
    [-4.71, -286.49, 1.53, height(-4.72, -287.66) + 1.673],
    [10.42, -302.94, 2.201, height(10.73, -304.3) + 2.469],
    [0, -341.96, 4.87, height(0, -340) + 3.345],
  ]) {
    for (let j = 0; j < Math.ceil(size * 9); j++) {
      const dx = random(-0.91, 0.91) * size
      const depth = 0.48 * size * Math.sqrt(Math.max(0, 1 - (dx / size) ** 2))
      const p: Vec = [x + dx, y, z + depth]
      g.pole(p, add(p, [0, -random(0.47, 1.2), 0]), random(0.025, 0.113), ice, 6, 0.005)
    }
  }
  const kit = pointFor(20)
  cache(g, [kit.x + 0.84, height(kit.x + 0.84, kit.z - 0.17), kit.z - 0.17], -0.57)
  for (const [x, z] of [
    [-7.31, -254.35],
    [6.71, -270.39],
    [-2.62, -286.44],
    [7.9, -303.59],
    [-6.47, -320.1],
    [1.56, -338.49],
  ]) {
    staff(g, x, height(x, z), z, 1.36)
  }
}

function whiteout(g: Geometry, height: Height) {
  const scarf = pointFor(23)
  const x = scarf.x + 0.541,
    z = scarf.z - 0.293,
    y = height(x, z)
  const base: Vec = [x, y, z]
  g.pole(add(base, [0, -0.2, 0]), add(base, [0.124, 1.782, 0.162]), 0.135, ash, 9, 0.075, snow)
  g.pole(add(base, [0.05, 0.72, 0]), add(base, [-0.68, 1.06, 0.266]), 0.061, ash, 7, 0.032, snow)
  const cloth = (i: number, j: number): Vec =>
    add(base, [
      -0.414 - 0.037 * i + 0.173 * j,
      0.92 - 0.102 * i - 0.036 * j,
      0.211 + 0.069 * Math.sin(0.99 * i + 0.7 * j),
    ])
  for (let i = 0; i < 8; i++)
    g.quad(
      cloth(i, 0),
      cloth(i, 1),
      cloth(i + 1, 1),
      cloth(i + 1, 0),
      i === 6 ? snow : [0.688, 0.018, 0.009],
    )
  g.pole(
    add(base, [-0.54, 0.99, 0.204]),
    add(base, [-0.26, 0.848, 0.114]),
    0.112,
    [0.688, 0.018, 0.009],
    7,
  )
  const pack = pointFor(24)
  const a: Vec = [pack.x + 0.746, height(pack.x, pack.z), pack.z - 0.28]
  const frame = new Geometry()
  frame.box([0, 0.33, 0], 0.675, 0.77, 0.49, canvas)
  frame.box([0, 0.47, 0.253], 0.49, 0.32, 0.139, scale(canvas, 0.71))
  frame.pole([-0.61, 0.811, 0], [0.61, 0.811, 0], 0.161, brass, 9, 0.178, canvas)
  for (const side of [-1, 1]) frame.box([side * 0.215, 0.49, 0], 0.053, 0.98, 0.569, graphite)
  g.append(frame, a, -0.68)
  for (const [xx, zz, h] of [
    [-7, -449, 1.75],
    [2.43, -460.19, 1.95],
    [-2.43, -466.95, 1.51],
    [-5.37, -500.37, 2.77],
    [0.59, -519.89, 2.41],
  ]) {
    staff(g, xx, height(xx, zz), zz, h, h > 2)
  }
  refuge(g, -1.1, -522.94, height(-1.1, -522.94))
}

function ridge(g: Geometry, height: Height) {
  handline(g, height, 6)
  windsock(g, -7.45, height(-7.45, -794), -794, 3.27)
  const p = pointFor(38)
  cache(g, [p.x + 0.67, height(p.x + 0.67, p.z - 0.24), p.z - 0.24], -0.525, true)
  for (const [x, z] of [
    [6.41, -810],
    [-3.74, -826.57],
    [8.48, -843.62],
    [-6.6, -859.95],
  ]) {
    staff(g, x, height(x, z), z, 1.39)
  }
  for (let i = 0; i < 10; i++) {
    for (const z of [-894.33, -875.96]) {
      const x = -13.5 + i * 3.96
      if (z === -875.96 && Math.abs(x) < 3.3) continue
      const y = height(x, z)
      g.pole([x, y - 0.18, z], [x, y + 0.384, z], 0.063, graphite, 6)
      g.pole(
        [x, y + 0.38, z],
        [x, y + 0.536, z],
        0.088,
        i === 0 || i === 9 ? beacon : lamp,
        8,
        0.057,
        lamp,
      )
    }
  }
  windsock(g, -8.72, height(-8.72, -880), -880, 3.62)
}

export function rangeLandmarks(chapter: number, height: Height) {
  const g = new Geometry()
  if (chapter === 3) cut(g, height)
  if (chapter === 4) whiteout(g, height)
  if (chapter === 5) relayStation(g, height)
  if (chapter === 6) ridge(g, height)
  return g.finish()
}
