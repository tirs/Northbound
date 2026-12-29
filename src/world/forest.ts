import { height } from '../game/expedition'

type Vector = [number, number, number]
type Detail = 0 | 1 | 2
type Tree = [number, number, number, Detail]

const frost: Vector = [0.58, 0.688, 0.75]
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

export function makeForest(): Float32Array {
  // The deterministic seed keeps foliage aligned with terrain across reloads.
  let seed = 1932047
  const random = (min = 0, max = 1) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return min + (max - min) * (seed / 4294967296)
  }
  const vertices = new Float32Array(125000 * 27)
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

  function stone(x: number, z: number, radius: number) {
    const y = height(x, z)
    const rise = radius * random(0.52, 1.21)
    const aspect = random(0.58, 1.15)
    const tilt = random(-0.24, 0.24)
    const angle = random(0, tau)
    const sides = radius > 1.1 ? 9 : 6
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
      rings[0].push([x + u, y - radius * 0.821, z + v])
      rings[1].push([x + u * 0.98, y + rise * shoulder, z + v * 0.94])
      rings[2].push([x + u * width, y + rise * (shoulder + 0.171), z + v * width])
      rings[3].push([x + u * 0.48, y + rise * (0.88 + (0.57 * tilt * u) / radius), z + v * 0.47])
    }
    for (let j = 0; j < sides; j++) {
      const next = (j + 1) % sides
      const a = angle + ((j + 0.5) * tau) / sides
      const nx = Math.cos(a)
      const nz = Math.sin(a)
      for (let r = 0; r < rings.length - 1; r++) {
        const n = direction(nx, [0.114, 0.739, 1.425][r], nz)
        const shade = scale(r === 0 ? rock : r === 1 ? frost : cap, random(0.858, 1.04))
        const base = r === 0 ? 0.19 : r === 1 ? 0.74 : 0.9
        const low = rings[r]
        const high = rings[r + 1]
        triangle(low[j], high[j], low[next], n, shade, base, 1, base)
        triangle(low[next], high[j], high[next], n, shade, base, 1, 1)
      }
      triangle(rings[3][j], zenith, rings[3][next], direction(nx * 0.25, 1, nz * 0.25), cap)
    }
  }

  function spruce(x: number, z: number, size: number, detail: Detail) {
    const ground = height(x, z)
    const bend = random(-0.014, 0.035) * size
    const spread = size * random(0.119, 0.184)
    const start = random(0.078, 0.183)
    const needle: Vector = [random(0.016, 0.041), random(0.046, 0.079), random(0.04, 0.067)]
    const snowLoad = random(0.422, 0.786)
    const stem = size * random(0.01, 0.018)
    const sides = [3, 5, 9][detail]
    const trunk = (a: number, t: number): Vector => [
      x + bend * t + stem * Math.cos(a) * (1 - t),
      ground + size * t,
      z + stem * Math.sin(a) * (1 - t),
    ]
    for (let i = 0; i < sides; i++) {
      const a = (tau * i) / sides
      const b = (tau * (i + 1)) / sides
      const n = direction(Math.cos((a + b) / 2), 0.036, Math.sin((a + b) / 2))
      const grain = scale(bark, random(0.67, 1.01))
      triangle(trunk(a, -0.16), trunk(a, 0.975), trunk(b, -0.16), n, grain, 0.28, 1, 0.28)
      triangle(trunk(b, -0.16), trunk(a, 0.975), trunk(b, 0.975), n, grain, 0.28, 1, 1)
    }

    // Spiral whorls leave gaps between layers. The tips rise above the snow-loaded branches.
    const whorls = [8, 10, 16][detail]
    const count = [4, 5, 6][detail]
    const rotation = random(0, tau)
    for (let layer = 0; layer < whorls; layer++) {
      const fraction = layer / whorls
      const center = start + fraction * (1 - start)
      const length = spread * (1 - fraction) ** 0.75 * random(0.783, 1.211)
      const angle = rotation + layer * 2.39996
      for (let j = 0; j < count; j++) {
        const a = angle + ((j + random(-0.207, 0.207)) * tau) / count
        const dx = Math.cos(a)
        const dz = Math.sin(a)
        const radius = length * random(0.76, 1.173)
        const t = Math.min(center + random(-0.37, 0.521) / whorls, 0.986)
        const origin = ground + size * t
        const drop = radius * random(0.097, 0.386)
        const rise = size * (detail === 0 ? 0.086 : detail === 1 ? 0.052 : 0.029)
        const sweep = random(-0.154, 0.154) * radius
        const width = [0.618, 0.411, 0.28][detail] * radius
        const position = (u: number, v: number, h: number): Vector => [
          x + bend * t + radius * dx * u - dz * (width * v + sweep * u),
          origin + h,
          z + radius * dz * u + dx * (width * v + sweep * u),
        ]
        const crotch = position(0, 0, rise * 0.833)
        const point = position(random(0.914, 1.113), 0, -drop * 0.83 + rise * 0.251)
        const middle = position(0.54, 0, -drop * 0.372 + rise * 0.166)
        const shade = scale(needle, random(0.71, 1.151) * (0.82 + t * 0.35))
        const snow = scale(frost, random(0.817, 1.137) * (0.72 + t * 0.33))
        const coated = random() < snowLoad + t * 0.192
        for (const sign of [-1, 1]) {
          const edge = position(random(0.526, 0.91), sign, -drop - rise * 0.361)
          const n = direction(dx - dz * sign * 0.82, 0.82, dz + dx * sign * 0.82)
          if (detail === 0) {
            triangle(
              crotch,
              point,
              edge,
              n,
              coated && sign * Math.sin(a) > 0 ? scale(snow, 0.565) : shade,
              0.39,
              0.911,
              0.417,
            )
            continue
          }
          const fall = position(0.185, sign * 0.421, -drop * 0.559 - rise * 0.41)
          const fringe = position(0.495, sign * 0.401, -drop * 0.913)
          triangle(crotch, middle, fall, n, shade, 0.31, 0.83, 0.48)
          triangle(middle, point, fringe, n, shade, 0.85, 1.042, 0.65)
          triangle(middle, edge, fall, n, shade, 0.76, 0.77, 0.33)
          if (coated) {
            const rim = position(0.524, sign * random(0.572, 1.088), -drop * 0.724 - rise * 0.162)
            triangle(crotch, middle, rim, n, snow, 0.51, 0.948, 0.815)
            triangle(rim, middle, point, n, snow, 0.76, 0.93, 0.879)
          }
          if (detail === 1) {
            const toe = position(0.889, sign * 0.774, -drop * 1.168 - rise * random(0.19, 0.84))
            triangle(middle, fringe, toe, n, coated ? snow : shade, 0.76, 0.73, 0.47)
          } else {
            for (let k = 0; k < 5; k++) {
              const s = 0.11 + k * 0.151
              const root = position(s, sign * 0.114, -drop * s * 0.61)
              const offset = sign * random(1.025, 1.53) * (1.096 - k * 0.134)
              const tip = position(
                s + random(0.194, 0.381),
                offset,
                -drop * (s + 0.656) - rise * random(0.31, 1.19),
              )
              const fork = position(s + 0.222, sign * 0.304, -drop * (s + 0.25))
              triangle(root, fork, tip, n, coated && k % 2 ? snow : shade, 0.518, 0.87, 0.88)
              if (coated && k !== 0) {
                const mantle = position(s + 0.051, offset * 0.399, -drop * s * 0.77)
                triangle(root, mantle, tip, n, snow, 0.95, 0.881, 0.477)
              }
              const spur = position(
                s + random(0.103, 0.314),
                offset * random(0.557, 1.058),
                -drop * (s + 0.73) - rise * random(0.854, 1.751),
              )
              triangle(root, spur, fork, n, shade, 0.692, 0.855, 0.701)
            }
          }
        }
      }
    }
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

  for (let i = 0; i < 60; i++) {
    const flank = i % 4
    const gap = random(3.623, 16.3)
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
    stone(x, z, random(0.487, 3.5))
  }
  for (let i = 0; i < 52; i++) {
    stone(random(-28, 28), random(-92, -60), random(0.044, 0.165))
  }

  if (cursor > vertices.length) throw new Error('Forest triangle budget exceeded')
  return vertices.subarray(0, cursor)
}
