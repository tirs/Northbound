import {
  Geometry,
  type Vec,
  type Height,
  add,
  scale,
  tau,
  snow,
  graphite,
  alloy,
  blaze,
  ash,
  canvas,
  brass,
  lamp,
  beacon,
} from './geometry.ts'

const painted: Vec = [0.361, 0.058, 0.025]
const ivory: Vec = [0.621, 0.591, 0.47]
const tar: Vec = [0.046, 0.065, 0.072]
const glass: Vec = [0.028, 0.063, 0.083]

function hut(width: number, depth: number, occupied: boolean, paint: Vec) {
  const g = new Geometry()
  const w = width / 2,
    d = depth / 2
  const h = occupied ? 3.2 : 2.67
  const rise = width * 0.223
  const roof = h + rise
  g.box([0, -0.24, 0], width - 0.14, 0.97, depth - 0.14, tar)
  g.box([0, h * 0.5, 0], width, h, depth, paint)
  for (let j = 0; j < h / 0.168; j++) {
    const y = 0.09 + j * 0.168
    g.box([0, y, 0], width + 0.062, 0.025, depth + 0.042, scale(paint, 0.57))
  }
  for (const side of [-1, 1]) {
    const over = w + 0.43
    const x = side * over
    const base = h - 0.18
    const end = d + 0.42
    for (const wall of [-d, d]) {
      g.triangle([-w, h, wall], [w, h, wall], [0, roof, wall], paint)
      g.box([w * side, h * 0.5, wall], 0.146, h + 0.04, 0.139, ivory)
    }
    const panel = (at: number): Vec => [x, base, at]
    for (const [offset, color] of [
      [0, tar],
      [0.165, snow],
    ] as const) {
      g.quad(
        [0, roof + offset, -end],
        [0, roof + offset, end],
        [x, base + offset, end],
        [x, base + offset, -end],
        color as Vec,
      )
    }
    g.box([x, base + 0.076, 0], 0.14, 0.19, end * 2 + 0.09, ivory)
    for (const z of [-end, end]) {
      g.quad([x, base, z], [0, roof, z], [0, roof + 0.165, z], [x, base + 0.165, z], snow)
      g.pole(panel(z), [0, roof, z], 0.091, ivory, 5)
    }
    for (let i = 0; i < 12; i++) {
      const z = (i / 11 - 0.5) * 2 * (end - 0.14)
      const len = 0.136 + 0.299 * Math.abs(Math.sin(i * 7.24))
      g.pole(panel(z), [x, base - len, z], 0.038, scale(snow, 0.82), 5, 0.003)
      if (i % 3 === 0) g.pole([side * (w - 0.22), base - 0.17, z], panel(z), 0.067, ash, 5)
    }
  }
  g.pole([0, roof + 0.149, -d - 0.47], [0, roof + 0.149, d + 0.47], 0.09, snow, 7)
  const window = (x: number, z: number, yaw: number) => {
    const pane = new Geometry()
    pane.box([0, 0, 0.05], 1.14, 1.07, 0.18, tar)
    pane.box([0, 0, 0.153], 0.978, 0.93, 0.026, occupied ? lamp : glass)
    for (const sign of [-1, 1]) {
      pane.box([sign * 0.53, 0, 0.19], 0.086, 1.07, 0.088, ivory)
      pane.box([0, sign * 0.49, 0.19], 1.15, 0.09, 0.09, ivory)
    }
    pane.box([0, 0.615, 0.22], 1.16, 0.11, 0.31, snow)
    pane.box([0, 0, 0.18], 0.051, 1.032, 0.05, tar)
    pane.box([0, 0.1, 0.18], 1.05, 0.052, 0.05, tar)
    g.append(pane, [x, 1.58, z], yaw)
  }
  if (width > 4) {
    for (const side of [-1, 1]) window((w - 0.96) * side, d, 0)
  }
  for (let i = 0; i < Math.floor(depth / 1.9); i++) {
    for (const side of [-1, 1]) window(w * side, d - 1 - i * 1.88, (side * Math.PI) / 2)
  }
  g.box([0, 1.15, d + 0.11], 1.32, 2.27, 0.23, ivory)
  g.box([0, 1.13, d + 0.26], 1.12, 2.07, 0.11, tar)
  g.box([0, 1.16, d + 0.332], 0.978, 1.93, 0.047, scale(ash, 1.34))
  g.box([0, 1.67, d + 0.38], 0.693, 0.54, 0.06, occupied ? lamp : glass)
  g.box([0.348, 1.198, d + 0.39], 0.135, 0.09, 0.06, brass)
  g.box([0, 2.354, d + 0.211], 0.48, 0.083, 0.47, graphite)
  g.box([0, 2.28, d + 0.337], 0.28, 0.111, 0.19, lamp)
  for (let j = 0; j < 3; j++) g.box([0, 0.06 - j * 0.127, d + 0.65 + j * 0.31], 1.83, 0.192, 0.367, ash)
  g.pole([w * 0.56, h - 0.53, -d * 0.45], [w * 0.56, roof + 0.86, -d * 0.45], 0.126, alloy, 10)
  g.pole(
    [w * 0.56, roof + 0.85, -d * 0.45],
    [w * 0.56, roof + 0.93, -d * 0.45],
    0.19,
    tar,
    10,
    0.195,
    snow,
  )
  g.box([0, h + 0.34, d + 0.042], 0.735, 0.44, 0.08, tar)
  for (let j = -2; j <= 2; j++) g.box([j * 0.11, h + 0.34, d + 0.092], 0.056, 0.364, 0.04, alloy)
  return g
}

export function refuge(g: Geometry, x: number, z: number, ground: number) {
  g.append(hut(4.92, 4.48, false, [0.31, 0.195, 0.071]), [x, ground, z], -0.2)
}

// Four braced legs taper from a bolted foundation to the navigation beacon.
function tower(height: number) {
  const g = new Geometry()
  const stories = 8
  const leg = (level: number, i: number): Vec => {
    const t = level / stories,
      r = 1.38 - t * 1.035
    return [(i % 4 < 2 ? -1 : 1) * r, height * t, ((i + 1) % 4 < 2 ? -1 : 1) * r]
  }
  for (let i = 0; i < 4; i++) {
    const a = leg(0, i)
    g.box(a, 0.686, 0.94, 0.68, alloy)
    g.box(add(a, [0, 0.44, 0]), 0.74, 0.128, 0.725, snow)
    for (let level = 0; level < stories; level++) {
      const c = level % 4 < 2 ? painted : ivory
      const p = leg(level, i),
        q = leg(level, i + 1),
        r = leg(level + 1, i),
        s = leg(level + 1, i + 1)
      g.pole(p, r, 0.079, c, 7, 0.068)
      g.pole(q, r, 0.031, c, 5)
      g.pole(p, s, 0.031, c, 5)
      g.pole(r, s, 0.058, c, 6)
      if (level === 4 || level === 7) {
        const p = add(r, [0, 0.92, 0]),
          q = add(s, [0, 0.92, 0])
        g.pole(r, p, 0.026, alloy)
        g.pole(p, q, 0.024, alloy)
      }
    }
  }
  for (const y of [0.626 * height, height]) {
    const size = y === height ? 1.21 : 2.149
    g.box([0, y, 0], size, 0.086, size, graphite)
    g.box([0, y + 0.057, 0], size - 0.04, 0.045, size - 0.04, snow)
  }
  for (const side of [-1, 1]) {
    g.pole([side * 0.24, 0, 0], [side * 0.24, height, 0], 0.03, alloy)
    const p: Vec = [side * 0.69, height * 0.85, 0]
    g.pole([0, p[1], 0], p, 0.032, alloy)
    g.pole(p, add(p, [0, 2.2, 0]), 0.047, ivory, 8, 0.029, snow)
  }
  for (let y = 0.44; y < height; y += 0.388) g.pole([-0.24, y, 0], [0.24, y, 0], 0.019, alloy, 5)
  g.pole([0, height, 0], [0, height + 2.31, 0], 0.079, alloy, 7, 0.053)
  g.pole([0, height + 2.31, 0], [0, height + 2.63, 0], 0.168, beacon, 10, 0.111, beacon)
  for (let i = 0; i < 2; i++) {
    const direction = i ? -1 : 1
    const y = height * (i ? 0.44 : 0.74)
    const x = direction * (i ? 1.47 : 1.13)
    const size = i ? 1.11 : 0.79
    g.pole([0, y, 0], [x, y, 0], 0.077, graphite)
    g.pole([x, y, 0], [x, y, 0.47], 0.178, alloy, 23, size)
    g.pole([x, y, 0.47], [x, y, 0.54], size, ivory, 23, size, ivory)
    for (let j = 0; j < 3; j++) {
      const a = (tau * j) / 3
      g.pole([x + Math.cos(a) * size, y + Math.sin(a) * size, 0.55], [x, y, 1.2], 0.037, graphite)
    }
    g.pole([x, y, 1.2], [x, y, 1.39], 0.139, graphite, 8, 0.128, alloy)
  }
  return g
}

function receiver() {
  const g = new Geometry()
  g.box([0, 0.46, 0], 0.83, 1.31, 0.61, canvas)
  g.box([0, 1.08, 0], 1.16, 0.085, 0.793, ash)
  g.box([0, 1.32, 0], 0.852, 0.363, 0.472, graphite)
  g.box([0, 1.332, 0.249], 0.787, 0.29, 0.026, alloy)
  g.box([-0.172, 1.361, 0.27], 0.308, 0.124, 0.024, lamp)
  for (let i = 0; i < 9; i++)
    g.box([-0.294 + 0.03 * i, 1.332, 0.29], 0.008, i % 4 ? 0.036 : 0.061, 0.014, tar)
  for (let i = 0; i < 3; i++) {
    const x = 0.073 + i * 0.108
    g.pole([x, 1.313, 0.26], [x, 1.313, 0.332], i === 2 ? 0.063 : 0.04, graphite, 12, undefined, tar)
  }
  g.pole([-0.371, 1.475, -0.166], [-0.398, 2.43, -0.183], 0.013, alloy, 6, 0.006)
  g.box([-0.47, 1.332, 0.116], 0.11, 0.182, 0.122, tar)
  g.line([-0.47, 1.22, 0.153], [-0.341, 1.24, 0.26], 0.017, graphite, 0.39)
  return g
}

function sled() {
  const g = new Geometry()
  for (const side of [-1, 1]) {
    const x = 0.38 * side
    g.box([x, 0.063, 0], 0.086, 0.072, 2.42, ash)
    g.pole([x, 0.064, 1.2], [x, 0.28, 1.61], 0.042, ash)
    g.pole([x, 0.28, 1.61], [x, 0.52, 1.38], 0.039, ash)
    g.pole([x, 0.52, 1.38], [x, 0.58, -0.81], 0.03, ash)
    for (let i = 0; i < 3; i++)
      g.pole([x, 0.063, i * 0.668 - 0.78], [x, 0.59, i * 0.668 - 0.78], 0.037, alloy, 6)
    g.pole([x, 0.09, -0.56], [x, 1.08, -1.21], 0.046, ash)
  }
  for (let i = 0; i < 10; i++)
    g.box([0, 0.21, 0.206 * i - 0.872], 0.83, 0.075, 0.137, scale(ash, 0.8 + i * 0.03))
  g.pole([-0.38, 0.295, 1.61], [0.38, 0.295, 1.61], 0.038, ash)
  g.pole([-0.38, 1.08, -1.21], [0.38, 1.08, -1.21], 0.045, graphite)
  g.box([0, 0.45, -0.31], 0.61, 0.47, 0.87, painted)
  for (const x of [-0.18, 0.18]) g.box([x, 0.68, -0.31], 0.051, 0.037, 0.89, canvas)
  g.line([0, 0.31, 1.61], [1.25, 0, 2.86], 0.028, brass, 0.146)
  return g
}

function medical() {
  const g = new Geometry()
  g.box([0, 0.897, 0], 0.78, 2.13, 0.39, painted)
  g.box([0, 0.98, 0.221], 0.689, 1.71, 0.087, ivory)
  g.box([0, 1.418, 0.279], 0.124, 0.424, 0.038, painted)
  g.box([0, 1.418, 0.279], 0.428, 0.126, 0.038, painted)
  for (let i = 0; i < 5; i++) g.box([0, 0.397 + 0.068 * i, 0.27], 0.47, 0.029, 0.03, alloy)
  g.box([0.247, 1.02, 0.328], 0.036, 0.191, 0.085, graphite)
  g.box([0, 1.977, 0], 0.99, 0.139, 0.614, snow)
  return g
}

export function relayStation(g: Geometry, height: Height) {
  const place = (mesh: Geometry, x: number, z: number, yaw = 0) =>
    g.append(mesh, [x, height(x, z), z], yaw)
  place(hut(4.66, 4.3, false, canvas), -11.6, -617.6, 0.71)
  place(hut(9.73, 5.9, true, painted), -12.159, -685.994, 0.645)
  place(hut(4.5, 3.7, true, canvas), -17.65, -675.38, 0.57)
  place(tower(18.4), -7.7, -694.6, 0.16)
  place(sled(), 8.19, -630.2, 0.46)
  place(medical(), -2.24, -646.44, 0.53)
  place(receiver(), 7.86, -663.43, -0.55)
  const box = new Geometry()
  box.box([0, 0.47, 0], 0.75, 1.29, 0.629, canvas)
  box.box([0, 1.17, 0], 0.83, 0.159, 0.661, alloy)
  box.box([0, 1.376, 0], 0.463, 0.27, 0.29, tar)
  for (const dir of [-1, 1]) {
    const x = dir * 0.167
    box.pole([x, 1.5, 0], [x, 1.55, 0], 0.039, dir < 0 ? alloy : blaze, 8, 0.045, alloy)
    box.line([x, 1.546, 0], [x * 2.3, 1.08, 0.29], 0.019, dir < 0 ? graphite : blaze, 0.16)
  }
  box.box([0, 1.39, 0.148], 0.22, 0.081, 0.018, ivory)
  place(box, -6.29, -614.55, 0.324)
  const station = new Geometry()
  station.pole([0, -0.383, 0], [0, 4.73, 0], 0.071, alloy, 8, 0.051)
  station.box([0, 1.337, 0.077], 0.574, 0.723, 0.201, canvas)
  station.box([0, 1.406, 0.19], 0.478, 0.239, 0.04, ivory)
  for (let i = 0; i < 8; i++) station.box([0, 1.106 + i * 0.026, 0.206], 0.386, 0.011, 0.031, graphite)
  station.pole([0, 4.593, 0], [0, 4.87, 0], 0.089, beacon, 8, 0.079, beacon)
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3
    const p: Vec = [0.58 * Math.cos(a), 4.24, 0.58 * Math.sin(a)]
    station.pole([0, 4.24, 0], p, 0.024, graphite)
    station.pole(p, add(p, [0, 0.14, 0]), 0.116, alloy, 8, 0.036, ivory)
  }
  place(station, 0.54, -699.96, -0.24)
  // Pole line between the radio shack and the valley receiver.
  let prev: Vec = [-8.378, height(-8.378, -684.5) + 3.14, -684.5]
  for (const [x, z] of [
    [-5, -688],
    [3, -685],
    [10, -674],
    [10.15, -664.33],
  ]) {
    const y = height(x, z),
      next: Vec = [x, y + 4.57, z]
    g.pole([x, y - 0.49, z], next, 0.117, ash, 8, 0.084, snow)
    g.box(next, 1.66, 0.14, 0.14, ash, 0.39)
    for (const side of [-1, 1]) {
      const offset: Vec = [0.67 * side, 0.181, -0.26 * side]
      g.pole(
        [x + offset[0], y + 4.59, z + offset[2]],
        add(next, offset),
        0.079,
        ivory,
        8,
        undefined,
        ivory,
      )
      g.line(add(prev, offset), add(next, offset), 0.017, graphite, 0.73)
    }
    prev = next
  }
}
