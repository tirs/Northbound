import {
  Geometry,
  add,
  scale as mul,
  interpolate as mix3,
  cross,
  sub,
  up,
  unit,
  randomStream,
  type Vec as V,
} from './geometry.ts'
export { type V, add, mul, mix3 }
export type Band = [number, number, number, number, number, V]
type Vertex = [V, V, V]

export const ink: V = [0.007, 0.009, 0.01]
export const snow: V = [0.81, 0.86, 0.88]
export class Sculpt extends Geometry {
  private random = randomStream(68009)
  private tri(a: Vertex, b: Vertex, c: Vertex) {
    this.vertex(...a)
    this.vertex(...b)
    this.vertex(...c)
  }
  private skin(rings: Vertex[][], hair: number) {
    for (let j = 1; j < rings.length; j++) {
      const size = rings[j].length
      for (let i = 0; i < size; i++) {
        const k = (i + 1) % size
        const a = rings[j - 1][i],
          b = rings[j - 1][k],
          c = rings[j][i],
          d = rings[j][k]
        this.tri(a, b, c)
        this.tri(c, b, d)
        if (!hair) continue
        const du = sub(b[0], a[0]),
          dv = sub(c[0], a[0])
        const count = Math.min(14, Math.ceil((Math.hypot(...cross(du, dv)) * 3) / (hair * hair)))
        for (let f = 0; f < count; f++) {
          const s = this.random(),
            t = this.random()
          const sample = (i: number) => mix3(mix3(a[i], b[i], s), mix3(c[i], d[i], s), t)
          const n = unit(sample(1))
          const outward = mul(n, hair * (0.33 + 0.43 * this.random()))
          const comb: V = [0.38 * n[0], -0.66, -0.6]
          const tangent = unit(cross(n, comb))
          const foot = add(sample(0), mul(n, -hair * 0.08))
          const tip = add(add(foot, outward), mul(comb, hair * (0.7 + 0.65 * this.random())))
          const half = mul(tangent, hair * (0.08 + 0.11 * this.random()))
          const tint = mul(sample(2), 0.66 + 0.84 * this.random())
          this.tri(
            [add(foot, half), n, tint],
            [sub(foot, half), n, tint],
            [tip, unit(add(n, mul(comb, 0.32))), mul(tint, 1.34)],
          )
        }
      }
    }
  }

  // Each band specifies its center, two radii and the pigment. Adjacent sections
  // supply a continuous surface normal across the shoulders, muzzle or clothing.
  loft(bands: Band[], axis: 'y' | 'z' = 'y', sides = 14, hair = 0) {
    const rings: Vertex[][] = bands.map(([x, y, z, w, r, c]) =>
      Array.from({ length: sides }, (_, i) => {
        const angle = (i * 2 * Math.PI) / sides
        const h = r * Math.sin(angle)
        const p: V = [x + w * Math.cos(angle), axis === 'y' ? y : y + h, axis === 'y' ? z + h : z]
        return [p, up, mul(c, 0.955 + 0.09 * this.random())]
      }),
    )
    for (let j = 0; j < rings.length; j++) {
      const row = rings[j]
      for (let i = 0; i < sides; i++) {
        const around = sub(row[(i + 1) % sides][0], row[(i + sides - 1) % sides][0])
        const along = sub(
          rings[Math.min(j + 1, rings.length - 1)][i][0],
          rings[Math.max(j - 1, 0)][i][0],
        )
        const n = unit(cross(around, along))
        row[i][1] = axis === 'y' ? mul(n, -1) : n
      }
    }
    this.skin(rings, hair)
  }
  oval([x, y, z]: V, [w, h, r]: V, c: V, sides = 10, steps = 6, hair = 0) {
    const bands: Band[] = []
    for (let i = 0; i <= steps; i++) {
      const a = Math.PI * (i / steps - 0.5)
      const k = Math.max(0.002, Math.cos(a))
      bands.push([x, y + Math.sin(a) * h, z, w * k, r * k, mul(c, 0.89 + 0.12 * Math.sin(a))])
    }
    this.loft(bands, 'y', sides, hair)
  }
  rod(a: V, b: V, r: number, c: V, end = r, sides = 8) {
    this.pole(a, b, r, c, sides, end, c)
  }
  vane(a: V, b: V, width: V, c: V) {
    const n = unit(cross(width, sub(b, a)))
    const m = mix3(a, b, 0.55)
    const outside = add(m, width),
      inside = sub(m, width)
    const crease = add(m, mul(n, Math.hypot(...width) * 0.34))
    for (const edge of [outside, inside]) {
      this.tri([a, n, c], [edge, n, mul(c, 0.7)], [crease, n, c])
      this.tri([b, n, mul(c, 1.2)], [edge, n, mul(c, 0.7)], [crease, n, c])
    }
  }
}
