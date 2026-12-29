import {
  Geometry,
  type Height,
  type Vec,
  add,
  scale,
  graphite,
  alloy,
  beacon,
  snow,
  tau,
  brass,
  lamp,
} from './geometry.ts'

const paint: Vec = [0.691, 0.64, 0.52]
const red: Vec = [0.74, 0.036, 0.009]
const stripe: Vec = [0.052, 0.064, 0.088]
const darkGlass: Vec = [0.029, 0.077, 0.103]
const aluminum: Vec = [0.44, 0.496, 0.53]

// Elliptical cross-sections from tail cone to nose. The widest part sits under the main spar.
const stations = [
  [-5.8, 2.27, 0.091, 0.118],
  [-5.27, 2.22, 0.167, 0.22],
  [-4.46, 2.1, 0.275, 0.347],
  [-3.06, 2.02, 0.501, 0.542],
  [-1.35, 1.87, 0.789, 0.839],
  [-0.82, 1.855, 0.834, 0.906],
  [0.72, 1.879, 0.851, 0.964],
  [1.426, 1.891, 0.822, 0.943],
  [2.064, 1.794, 0.778, 0.741],
  [2.48, 1.733, 0.737, 0.638],
  [3.31, 1.721, 0.674, 0.59],
  [3.753, 1.737, 0.598, 0.517],
  [3.933, 1.733, 0.547, 0.486],
]
function body(g: Geometry) {
  const count = 28
  const ring = (i: number, j: number): Vec => {
    const [z, y, w, h] = stations[i]
    const a = (tau * j) / count
    return [w * Math.cos(a), y + h * Math.sin(a), z]
  }
  for (let i = 0; i < stations.length - 1; i++) {
    for (let j = 0; j < count; j++) {
      const y = Math.sin(((j + 0.5) * tau) / count)
      const color =
        i > 7
          ? y > 0.47
            ? stripe
            : i > 10
              ? red
              : paint
          : y < -0.73
            ? stripe
            : y < -0.26
              ? red
              : y < -0.11
                ? stripe
                : paint
      g.quad(ring(i, j), ring(i, j + 1), ring(i + 1, j + 1), ring(i + 1, j), color)
    }
  }
  g.pole([0, 1.736, 3.91], [0, 1.736, 3.951], 0.48, graphite, 24, 0.496, graphite)
  g.pole([0, 1.736, 3.95], [0, 1.736, 4.33], 0.285, red, 16, 0.017, paint)
  for (let j = 0; j < 3; j++) {
    const a = (tau * j) / 3 + 0.374
    const point = (d: number, w: number): Vec => [
      Math.sin(a) * d + w * Math.cos(a),
      1.736 + Math.cos(a) * d - w * Math.sin(a),
      4.029 + w * 0.32,
    ]
    g.quad(
      point(0.143, -0.061),
      point(0.123, 0.071),
      point(1.214, 0.086),
      point(1.214, -0.133),
      graphite,
    )
    g.quad(point(1.214, 0.086), point(1.214, -0.133), point(1.376, -0.091), point(1.376, 0.061), brass)
  }
  for (const sign of [-1, 1]) {
    const pane = (x: number, y: number, z: number): Vec => [x * sign, y, z]
    const windscreen = [
      pane(0.018, 2.849, 1.473),
      pane(0.699, 2.619, 1.488),
      pane(0.694, 2.112, 2.449),
      pane(0.018, 2.368, 2.453),
    ]
    g.quad(windscreen[0], windscreen[1], windscreen[2], windscreen[3], darkGlass)
    for (let k = 0; k < 4; k++) g.pole(windscreen[k], windscreen[(k + 1) % 4], 0.037, paint)
    const glazing = [
      [-1.52, -0.98, 0.783],
      [-0.921, -0.167, 0.845],
      [-0.095, 0.743, 0.871],
      [0.846, 1.398, 0.856],
    ]
    for (const [start, end, w] of glazing) {
      const vertices = [
        pane(w - 0.125, 2.513, start + 0.028),
        pane(w - 0.125, 2.513, end - 0.024),
        pane(w, 1.946, end),
        pane(w, 1.946, start),
      ]
      g.quad(vertices[0], vertices[1], vertices[2], vertices[3], darkGlass)
      for (let i = 0; i < 4; i++) g.pole(vertices[i], vertices[(i + 1) % 4], 0.023, aluminum)
    }
    g.quad(
      pane(0.692, 2.553, 1.469),
      pane(0.681, 2.112, 2.45),
      pane(0.776, 1.961, 2.126),
      pane(0.844, 1.944, 1.469),
      darkGlass,
    )
    for (const z of [-0.918, 0.784]) {
      g.pole(pane(0.857, 1.96, z), pane(0.58, 1.146, z), 0.017, graphite, 5)
    }
    g.box(pane(0.846, 1.806, -0.698), 0.043, 0.056, 0.262, alloy)
    g.pole(pane(0.58, 1.126, -0.725), pane(1.086, 0.837, -0.725), 0.032, alloy)
    g.pole(pane(0.58, 1.126, 0.497), pane(1.086, 0.837, 0.497), 0.032, alloy)
    g.box(pane(1.086, 0.837, -0.114), 0.213, 0.052, 1.269, graphite)
    g.pole(pane(0.473, 1.429, 3.69), pane(0.86, 1.352, 3.43), 0.119, alloy, 14, 0.143, graphite)
    g.box(pane(0.673, 1.887, -1.918), 0.032, 0.482, 0.144, red)
    g.box(pane(0.678, 1.887, -1.918), 0.032, 0.138, 0.483, red)
  }
}

function wings(g: Geometry) {
  for (const side of [-1, 1]) {
    const section = (span: number, angle: number): Vec => {
      const t = Math.max(0, (span - 4.14) / 3.26)
      const chord = 1.119 - t * 0.477
      const leading = Math.cos(angle)
      const thickness = 0.114 * Math.sin(angle) * (1 + 0.64 * leading)
      return [side * span, 2.842 + 0.036 * span + thickness, 0.306 + chord * leading]
    }
    const bands = [0, 4.13, 5.631, 5.874, 6.294, 7.19, 7.46]
    for (let i = 1; i < bands.length; i++) {
      const color = i === 3 ? stripe : i >= 5 ? red : paint
      for (let j = 0; j < 16; j++) {
        const a = (tau * j) / 16,
          b = (tau * (j + 1)) / 16
        const p = section(bands[i], a),
          q = section(bands[i], b)
        g.quad(section(bands[i - 1], a), section(bands[i - 1], b), q, p, color)
        if (i === bands.length - 1) g.triangle(p, q, [side * 7.457, 3.109, 0.306], red)
      }
    }
    for (const a of [2.38, 3.9]) {
      for (let i = 1; i < bands.length; i++)
        g.pole(section(bands[i - 1], a), section(bands[i], a), 0.014, alloy, 4)
    }
    for (const z of [-0.39, 1.102]) {
      g.pole([side * 0.412, 1.145, 0.574], [side * 4.181, 2.961, z], 0.047, aluminum, 8)
    }
    g.pole([side * 2.935, 2.956, 1.373], [side * 2.935, 2.959, 1.446], 0.106, lamp, 10, 0.096, lamp)
    g.pole([side * 7.445, 3.116, 0.71], [side * 7.538, 3.116, 0.71], 0.071, beacon, 8, 0.038, beacon)
    const stabilizer = (x: number, y: number, z: number): Vec => [side * x, 2.171 + y + x * 0.06, z]
    for (const h of [-0.034, 0.034]) {
      g.quad(
        stabilizer(0, h, -4.017),
        stabilizer(1.91, h, -4.57),
        stabilizer(1.91, h, -5.528),
        stabilizer(0, h, -5.526),
        paint,
      )
      g.quad(
        stabilizer(1.91, h, -4.57),
        stabilizer(2.216, h, -4.741),
        stabilizer(2.216, h, -5.522),
        stabilizer(1.91, h, -5.528),
        red,
      )
    }
    const rudder = (y: number, z: number): Vec => [side * 0.064, y, z]
    g.quad(
      rudder(2.126, -3.916),
      rudder(3.317, -4.785),
      rudder(3.317, -5.932),
      rudder(2.126, -5.879),
      red,
    )
    g.quad(
      rudder(3.317, -4.785),
      rudder(3.551, -4.96),
      rudder(3.551, -5.939),
      rudder(3.317, -5.932),
      paint,
    )
    g.quad(
      rudder(3.551, -4.96),
      rudder(4.087, -5.413),
      rudder(4.087, -6.067),
      rudder(3.551, -5.939),
      red,
    )
  }
  g.pole([0, 2.394, -4.052], [0, 4.068, -5.445], 0.064, red)
  g.pole([0, 4.075, -5.834], [0, 4.189, -5.834], 0.074, beacon, 8, 0.041, beacon)
}

function ski(g: Geometry, center: Vec, length: number) {
  const runner = new Geometry()
  const tip = length * 0.61
  runner.box([0, 0.056, 0], 0.382, 0.116, length, graphite)
  runner.box([0, 0.121, 0], 0.357, 0.043, length, alloy)
  for (const side of [-1, 1])
    runner.pole([0.17 * side, 0.118, length * 0.5], [0.169 * side, 0.398, tip], 0.029, alloy)
  runner.quad(
    [-0.192, 0.11, length * 0.5],
    [0.192, 0.11, length * 0.5],
    [0.165, 0.398, tip],
    [-0.165, 0.398, tip],
    alloy,
  )
  runner.box([0, 0.181, 0], 0.169, 0.147, length * 0.58, snow)
  runner.pole([-0.19, 0.316, 0], [0.19, 0.316, 0], 0.169, graphite, 12, undefined, alloy)
  g.append(runner, center)
}

export function rescuePlane(height: Height) {
  const model = new Geometry()
  body(model)
  wings(model)
  for (const side of [-1, 1]) {
    const p: Vec = [1.151 * side, 0, 1.339]
    ski(model, p, 2.662)
    for (const z of [0.11, 1.93]) gaitBrace(model, add(p, [0, 0.316, 0]), [0.39 * side, 1.331, z])
    model.line([0.382 * side, 1.312, 2.169], add(p, [0, 0.284, 1.469]), 0.016, graphite, 0.062)
  }
  const tail: Vec = [0, 0, -4.73]
  ski(model, tail, 1.08)
  gaitBrace(model, add(tail, [0, 0.316, 0]), [0, 1.891, -4.313])
  model.pole([0, 1.507, -3.69], [0, 0.395, -4.706], 0.045, alloy, 7)
  const g = new Geometry()
  g.append(model, [5.8, height(5.8, -885), -885], -1.18)
  return g.finish()
}

function gaitBrace(g: Geometry, a: Vec, b: Vec) {
  g.pole(a, b, 0.061, alloy, 8, 0.086)
  g.pole(a, add(a, scale([b[0] - a[0], b[1] - a[1], b[2] - a[2]], 0.371)), 0.077, graphite, 8)
}
