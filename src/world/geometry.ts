export type Vec = [number, number, number]
export type Height = (x: number, z: number) => number
export const tau = Math.PI * 2
export const up: Vec = [0, 1, 0]
export const snow: Vec = [0.78, 0.825, 0.875]
export const graphite: Vec = [0.034, 0.039, 0.043]
export const alloy: Vec = [0.27, 0.32, 0.338]
export const blaze: Vec = [0.862, 0.094, 0.012]
export const ash: Vec = [0.251, 0.143, 0.072]
export const canvas: Vec = [0.172, 0.195, 0.141]
export const brass: Vec = [0.649, 0.379, 0.063]
// The extra red-channel range marks lit glass in the landmark material.
export const lamp: Vec = [2.5, 0.704, 0.293]
export const beacon: Vec = [3.5, 0.173, 0.031]

export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const scale = (a: Vec, s: number): Vec => [a[0] * s, a[1] * s, a[2] * s]
export const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
export const unit = (a: Vec): Vec => scale(a, 1 / (Math.hypot(...a) || 1))
export const interpolate = (a: Vec, b: Vec, t: number): Vec => add(a, scale(sub(b, a), t))
export const rot = (v: Vec, angle: number): Vec => {
  const c = Math.cos(angle),
    s = Math.sin(angle)
  return [v[0] * c + v[2] * s, v[1], v[2] * c - v[0] * s]
}

export function randomStream(seed: number) {
  return (low = 0, high = 1) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return low + ((high - low) * seed) / 4294967296
  }
}

// Geometry is authored in local metres, then baked once into the renderer's shared vertex layout.
export class Geometry {
  private data: number[] = []
  vertex(p: Vec, n: Vec, color: Vec) {
    this.data.push(...p, ...n, ...color)
  }
  triangle(a: Vec, b: Vec, c: Vec, color: Vec, n = unit(cross(sub(b, a), sub(c, a)))) {
    this.vertex(a, n, color)
    this.vertex(b, n, color)
    this.vertex(c, n, color)
  }
  quad(a: Vec, b: Vec, c: Vec, d: Vec, color: Vec) {
    this.triangle(a, b, c, color)
    this.triangle(c, d, a, color)
  }
  box(center: Vec, width: number, height: number, depth: number, color: Vec, angle = 0) {
    const x = rot([width * 0.5, 0, 0], angle),
      y = scale(up, height * 0.5),
      z = rot([0, 0, depth * 0.5], angle)
    const a = sub(center, x),
      b = add(center, x)
    const corners = (p: Vec) => [
      add(add(p, y), z),
      add(sub(p, y), z),
      sub(sub(p, y), z),
      sub(add(p, y), z),
    ]
    const left = corners(a),
      right = corners(b)
    this.quad(left[0], left[1], left[2], left[3], color)
    this.quad(right[3], right[2], right[1], right[0], color)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.quad(left[i], right[i], right[j], left[j], color)
    }
  }
  pole(a: Vec, b: Vec, r: number, color: Vec, sides = 7, end = r, cap?: Vec) {
    const axis = unit(sub(b, a))
    const e1 = unit(cross(axis, Math.abs(axis[1]) > 0.98 ? [1, 0, 0] : up))
    const e2 = cross(axis, e1)
    const radial = (i: number): Vec =>
      add(scale(e1, Math.cos((tau * i) / sides)), scale(e2, Math.sin((tau * i) / sides)))
    let v = radial(0),
      p = add(a, scale(v, r)),
      q = add(b, scale(v, end))
    for (let i = 1; i <= sides; i++) {
      const w = radial(i),
        s = add(a, scale(w, r)),
        t = add(b, scale(w, end))
      if (r > 0) {
        this.vertex(p, v, color)
        this.vertex(s, w, color)
        this.vertex(q, v, color)
        if (cap) this.triangle(p, a, s, cap, scale(axis, -1))
      }
      if (end > 0) {
        this.vertex(s, w, color)
        this.vertex(t, w, color)
        this.vertex(q, v, color)
        if (cap) this.triangle(q, t, b, cap, axis)
      }
      v = w
      p = s
      q = t
    }
  }
  line(a: Vec, b: Vec, radius: number, color: Vec, sag: number, spans = 8) {
    let p = a
    for (let i = 1; i <= spans; i++) {
      const t = i / spans
      const next = interpolate(a, b, t)
      next[1] -= 4 * sag * t * (1 - t)
      this.pole(p, next, radius, color, 5)
      p = next
    }
  }
  append(mesh: Geometry, center: Vec, yaw = 0) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    for (let i = 0; i < mesh.data.length; i += 9) {
      const d = mesh.data
      this.data.push(
        center[0] + d[i] * c + d[i + 2] * s,
        center[1] + d[i + 1],
        center[2] - d[i] * s + d[i + 2] * c,
        d[i + 3] * c + d[i + 5] * s,
        d[i + 4],
        -d[i + 3] * s + d[i + 5] * c,
        d[i + 6],
        d[i + 7],
        d[i + 8],
      )
    }
  }
  finish() {
    return new Float32Array(this.data)
  }
}
