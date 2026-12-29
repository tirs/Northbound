// North is negative Z. The waterline is y=0, shared by the bed, reflections and crossing decks.
export const riverZ = -154
export const bridgeX = -14
export const fordX = 14
export const blaze = { x: -4.4, z: -129.6 }
export const channelRocks = [
  [-20, -155.7, 1.18],
  [-10.6, -152.6, 0.7],
  [-8.3, -154.7, 0.57],
  [-1.7, -156.1, 1.35],
  [3.6, -153.6, 0.84],
  [9.8, -154, 0.9],
  [10.4, -155.6, 0.53],
  [16.9, -151.7, 0.55],
  [18.2, -155.6, 0.77],
  [22, -153, 1.2],
] as const

function ease(from: number, to: number, x: number) {
  const p = Math.max(0, Math.min(1, (x - from) / (to - from)))
  return p * p * (3 - 2 * p)
}

// Keep the riverbed distinct from the top of the timber crossing.
export function timberBed(x: number, z: number) {
  const width = Math.abs(z - riverZ)
  const bank = width - 4
  const atFord = 1 - ease(2.35, 4, Math.abs(x - fordX))
  const atLogs = 1 - ease(1.6, 3, Math.abs(x - bridgeX))
  const cut = 1 - atLogs - atFord
  const shelf =
    bank + atFord * 0.29 + cut * (0.38 + 0.27 * Math.sin(x * 0.68) + 0.16 * Math.cos(x * 1.49))
  const rising = Math.min(4, Math.max(bank - 1, 0) * (z < riverZ ? 0.088 : 0.048))
  const edge = Math.max(0, Math.abs(x) - 22, z + 115)
  const slope = edge * (0.17 + 0.095 * Math.sin(z * 0.1 + x * 0.073))
  const drift =
    0.23 * Math.sin(x * 0.38 + z * 0.18) +
    0.17 * Math.cos(z * 0.5 - x * 0.12) +
    0.088 * Math.sin(x * 0.82 + z * 0.69) +
    0.042 * Math.cos(z * 1.9 + x * 1.22)
  const valley = 0.43 + rising + drift * ease(0.6, 5.7, bank)
  const bottom = -0.58 + 0.425 * atFord + drift * 0.1
  const shore = ease(-1 + 0.28 * atFord, 1.1 + atFord * 1.3, shelf)
  const snow = bottom + shore * (valley - bottom) + slope * ease(0, 6, bank)
  if (z >= -201) return snow
  // Start the drop beyond the walkable lip. Two uneven walls frame the distant range.
  const cutline = Math.abs(x + 3.3 + 3 * Math.sin(0.12 * z) + drift)
  const cliff = ease(6.6, 14.3, cutline)
  const ridge = 13 + 4.9 * Math.sin(x * 0.32 - z * 0.27) + drift * 5
  const ledge = ease(-201, -222, z) * ease(-277, -244, z) * cliff * ridge
  const gap = ease(-205, -214, z) * (1 - cliff) * 16
  return snow + ledge - gap
}

export function timberHeight(x: number, z: number) {
  const bank = Math.abs(z - riverZ) - 4
  if (Math.abs(x - bridgeX) <= 1.59 && bank < 1.55) {
    const blend = ease(1, 1.55, bank)
    return 0.52 + (timberBed(x, z) - 0.52) * blend
  }
  return timberBed(x, z)
}

const paths = [
  [-5, -119, -9, -132],
  [-9, -132, 0, -143],
  [0, -143, bridgeX, -148],
  [0, -143, fordX, -148],
  [bridgeX, -148, bridgeX, -160],
  [fordX, -148, fordX, -160],
  [bridgeX, -160, 0, -172],
  [fordX, -160, 0, -172],
  [0, -172, -6, -193],
  [-6, -193, 0, -210],
]

export function trailDistance(x: number, z: number) {
  let best = Infinity
  for (const [x0, z0, x1, z1] of paths) {
    const dx = x1 - x0,
      dz = z1 - z0
    const u = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz)))
    best = Math.min(best, (x - x0 - u * dx) ** 2 + (z - z0 - u * dz) ** 2)
  }
  return Math.sqrt(best)
}

export function timberTerrain() {
  const grid = (min: number, max: number, stride: (n: number) => number) => {
    const axis: number[] = []
    for (let i = min; i <= max; i += stride(i)) axis.push(i)
    return axis
  }
  const xs = grid(-120, 120, (x) => (Math.abs(x) > 39 ? 3 : 1))
  const zs = grid(-288, -30, (z) => (z < -210 || z > -111 ? 3 : Math.abs(z - riverZ) <= 9 ? 0.5 : 1))
  const points = new Float32Array(xs.length * zs.length * 9)
  for (let j = 0; j < zs.length; j++) {
    const z = zs[j]
    for (let i = 0; i < xs.length; i++) {
      const x = xs[i]
      const nx = timberBed(x - 0.5, z) - timberBed(x + 0.5, z)
      const nz = timberBed(x, z - 0.5) - timberBed(x, z + 0.5)
      const path = 1 - ease(0, 2.2, trailDistance(x, z))
      points.set([x, timberBed(x, z), z, nx, 1, nz, path, 1, 1], (i + j * xs.length) * 9)
    }
  }
  const mesh = new Float32Array((xs.length - 1) * (zs.length - 1) * 54)
  let next = 0
  const order = [0, xs.length, 1, xs.length, xs.length + 1, 1]
  for (let j = 0; j < zs.length - 1; j++) {
    for (let i = 0; i < xs.length - 1; i++) {
      for (const corner of order) {
        const start = (i + j * xs.length + corner) * 9
        for (let k = 0; k < 9; k++) mesh[next++] = points[start + k]
      }
    }
  }
  return mesh
}

export function riverSurface() {
  const points: number[] = []
  for (const [x, z] of [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [-1, 1],
    [1, 1],
    [1, -1],
  ]) {
    points.push(x * 112, 0, riverZ + z * 6, 0, 1, 0, 1, 1, 1)
  }
  return new Float32Array(points)
}
