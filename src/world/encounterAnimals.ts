import { Sculpt, type V, ink, snow, mul, mix3 } from './encounterShapes.ts'

const peat: V = [0.071, 0.037, 0.02]
const umber: V = [0.148, 0.081, 0.041]
const honey: V = [0.33, 0.195, 0.095]
const oat: V = [0.57, 0.436, 0.288]
const cinnamon: V = [0.54, 0.122, 0.027]
const soot: V = [0.026, 0.018, 0.014]
const brindle: V = [0.113, 0.06, 0.031]
const ivory: V = [0.81, 0.724, 0.541]

export const anatomy = {
  bear: {
    front: 0.49,
    back: -0.505,
    shoulder: 0.928,
    hip: 0.876,
    side: 0.223,
    paw: 0.096,
    width: 0.153,
    step: 1.26,
    pivot: [0, 1.066, 0.69] as V,
  },
  moose: {
    front: 0.545,
    back: -0.685,
    shoulder: 1.545,
    hip: 1.43,
    side: 0.164,
    paw: 0.124,
    width: 0.101,
    step: 1.74,
    pivot: [0, 1.885, 1.043] as V,
  },
  fox: {
    front: 0.21,
    back: -0.213,
    shoulder: 0.346,
    hip: 0.344,
    side: 0.073,
    paw: 0.034,
    width: 0.037,
    step: 0.765,
    pivot: [0, 0.435, 0.263] as V,
  },
}
export type Animal = keyof typeof anatomy
type Build = (mesh: Sculpt) => void

function bearBody(m: Sculpt) {
  m.loft(
    [
      [0, 0.796, -0.982, 0.014, 0.019, soot],
      [0, 0.821, -0.895, 0.193, 0.223, peat],
      [0, 0.827, -0.74, 0.313, 0.323, brindle],
      [0, 0.817, -0.54, 0.359, 0.359, umber],
      [0, 0.812, -0.296, 0.368, 0.35, brindle],
      [0, 0.83, -0.043, 0.401, 0.384, brindle],
      [0, 0.859, 0.198, 0.416, 0.438, umber],
      [0, 0.891, 0.371, 0.42, 0.493, umber],
      [0, 0.939, 0.524, 0.384, 0.474, honey],
      [0, 0.977, 0.657, 0.311, 0.35, umber],
      [0, 1.024, 0.785, 0.279, 0.257, brindle],
      [0, 1.046, 0.911, 0.167, 0.197, peat],
      [0, 1.049, 0.974, 0.047, 0.132, peat],
    ],
    'z',
    30,
    0.062,
  )
  m.oval([0, 0.734, -0.934], [0.086, 0.096, 0.098], peat, 9, 6, 0.043)
  for (const side of [-1, 1])
    m.oval([side * 0.201, 0.916, 0.457], [0.219, 0.416, 0.33], umber, 14, 8, 0.066)
}
function bearHead(m: Sculpt) {
  m.loft(
    [
      [0, 1.067, 0.658, 0.079, 0.174, brindle],
      [0, 1.058, 0.797, 0.236, 0.248, brindle],
      [0, 1.047, 0.912, 0.251, 0.262, umber],
      [0, 1.034, 1.005, 0.221, 0.241, brindle],
      [0, 1.01, 1.09, 0.176, 0.197, brindle],
      [0, 0.985, 1.154, 0.129, 0.142, honey],
      [0, 0.981, 1.279, 0.105, 0.091, oat],
      [0, 0.978, 1.333, 0.092, 0.073, honey],
      [0, 0.981, 1.361, 0.012, 0.041, brindle],
    ],
    'z',
    23,
    0.026,
  )
  m.oval([0, 0.882, 1.163], [0.134, 0.083, 0.187], peat, 14)
  m.oval([0, 0.896, 1.212], [0.119, 0.046, 0.149], ink, 14)
  m.oval([0, 1.02, 1.324], [0.086, 0.059, 0.064], ink, 15)
  for (const side of [-1, 1]) {
    m.oval([side * 0.187, 1.249, 0.896], [0.08, 0.098, 0.066], brindle, 11, 7, 0.024)
    m.oval([side * 0.193, 1.262, 0.94], [0.055, 0.067, 0.024], soot, 10, 6, 0.018)
    m.oval([side * 0.133, 1.101, 1.108], [0.046, 0.033, 0.038], soot)
    m.oval([side * 0.132, 1.104, 1.139], [0.018, 0.017, 0.011], [0.054, 0.023, 0.004])
    m.oval([side * 0.13, 1.104, 1.148], [0.012, 0.013, 0.005], ink, 8, 5)
    m.oval([side * 0.124, 1.111, 1.152], [0.004, 0.004, 0.004], snow, 6, 4)
    m.rod([side * 0.077, 1.161, 1.134], [side * 0.184, 1.151, 1.07], 0.021, umber, 0.044)
    m.oval([side * 0.071, 0.956, 1.268], [0.057, 0.061, 0.082], honey, 10, 6, 0.017)
    m.oval([side * 0.041, 1.021, 1.375], [0.024, 0.017, 0.015], [0.001, 0.001, 0.001])
    m.oval([side * 0.032, 1.057, 1.365], [0.029, 0.004, 0.007], [0.079, 0.085, 0.09])
  }
}

function mooseBody(m: Sculpt) {
  m.loft(
    [
      [0, 1.424, -1.076, 0.027, 0.098, peat],
      [0, 1.408, -0.948, 0.203, 0.346, peat],
      [0, 1.405, -0.68, 0.31, 0.457, brindle],
      [0, 1.366, -0.375, 0.276, 0.428, brindle],
      [0, 1.412, 0.003, 0.334, 0.45, peat],
      [0, 1.46, 0.232, 0.336, 0.516, peat],
      [0, 1.5, 0.487, 0.327, 0.541, brindle],
      [0, 1.548, 0.661, 0.235, 0.447, brindle],
      [0, 1.693, 0.844, 0.184, 0.286, peat],
      [0, 1.862, 1.034, 0.165, 0.213, brindle],
      [0, 1.989, 1.183, 0.118, 0.117, brindle],
    ],
    'z',
    22,
    0.063,
  )
  m.oval([0, 1.496, -1.042], [0.055, 0.139, 0.064], peat)
  for (let i = 0; i < 18; i++) {
    const t = i / 18
    m.vane(
      [0, 1.758 + 0.159 * t, -0.151 + 0.974 * t],
      [0, 1.807 + 0.284 * Math.sin(t * 2.2), -0.199 + 0.944 * t],
      [0.041, 0.01, 0.045],
      soot,
    )
  }
}
function mooseHead(m: Sculpt) {
  m.loft(
    [
      [0, 1.913, 0.975, 0.12, 0.122, peat],
      [0, 1.971, 1.149, 0.204, 0.214, brindle],
      [0, 1.948, 1.301, 0.178, 0.214, brindle],
      [0, 1.872, 1.432, 0.14, 0.218, umber],
      [0, 1.786, 1.544, 0.137, 0.206, brindle],
      [0, 1.74, 1.644, 0.153, 0.17, honey],
      [0, 1.726, 1.732, 0.14, 0.143, umber],
      [0, 1.713, 1.782, 0.061, 0.091, peat],
    ],
    'z',
    17,
    0.024,
  )
  m.oval([0, 1.618, 1.507], [0.112, 0.09, 0.225], peat)
  m.loft(
    [
      [0, 1.296, 1.157, 0.015, 0.011, soot],
      [0, 1.454, 1.173, 0.072, 0.087, soot],
      [0, 1.707, 1.196, 0.12, 0.153, peat],
      [0, 1.87, 1.155, 0.149, 0.181, brindle],
    ],
    'y',
    11,
    0.034,
  )
  for (const s of [-1, 1]) {
    m.oval([s * 0.102, 1.665, 1.738], [0.036, 0.031, 0.046], soot)
    m.oval([s * 0.167, 2, 1.337], [0.035, 0.031, 0.031], ink)
    m.oval([s * 0.182, 2.009, 1.359], [0.006, 0.006, 0.006], snow, 6, 4)
    m.loft(
      [
        [s * 0.129, 2.036, 1.119, 0.028, 0.035, peat],
        [s * 0.269, 2.174, 1.059, 0.108, 0.055, brindle],
        [s * 0.388, 2.274, 1.022, 0.012, 0.016, oat],
      ],
      'y',
      10,
      0.026,
    )
    const base: V = [s * 0.15, 2.119, 1.189]
    const fork: V = [s * 0.436, 2.203, 1.037]
    m.rod(base, fork, 0.044, honey, 0.058, 9)
    m.rod(fork, [s * 0.68, 2.394, 0.798], 0.057, oat, 0.017)
    m.rod(fork, [s * 0.647, 2.354, 1.251], 0.041, oat, 0.007)
    // Palmate rack with unequal forward and trailing tines.
    for (let i = 0; i <= 8; i++) {
      const t = i / 8
      const mid = Math.sin(t * Math.PI)
      const tip: V = [s * (0.614 + mid * 0.242), 2.338 + mid * 0.286, 1.275 - t * 0.622]
      const root = mix3(fork, tip, 0.61)
      m.vane(fork, mix3(fork, tip, 0.78), [0, 0.01, 0.119], mix3(honey, oat, t))
      m.rod(root, tip, 0.034, oat, 0.004, 6)
    }
  }
}

function foxBody(m: Sculpt) {
  m.loft(
    [
      [0, 0.307, -0.339, 0.035, 0.045, brindle],
      [0, 0.301, -0.209, 0.1, 0.119, cinnamon],
      [0, 0.302, -0.074, 0.088, 0.104, cinnamon],
      [0, 0.316, 0.051, 0.091, 0.109, cinnamon],
      [0, 0.33, 0.169, 0.112, 0.149, cinnamon],
      [0, 0.37, 0.241, 0.097, 0.135, cinnamon],
      [0, 0.424, 0.319, 0.07, 0.095, cinnamon],
    ],
    'z',
    15,
    0.029,
  )
  m.oval([0, 0.333, 0.239], [0.073, 0.121, 0.071], ivory, 10, 8, 0.023)
}
function foxTail(m: Sculpt) {
  m.loft(
    [
      [0, 0.168, -0.983, 0.003, 0.003, snow],
      [0, 0.154, -0.937, 0.036, 0.043, snow],
      [0, 0.152, -0.857, 0.074, 0.077, ivory],
      [0, 0.146, -0.841, 0.081, 0.085, brindle],
      [0, 0.149, -0.79, 0.095, 0.094, cinnamon],
      [0, 0.174, -0.691, 0.104, 0.109, cinnamon],
      [0, 0.222, -0.56, 0.097, 0.103, cinnamon],
      [0, 0.287, -0.425, 0.075, 0.081, brindle],
      [0, 0.324, -0.336, 0.055, 0.053, brindle],
      [0, 0.324, -0.237, 0.042, 0.032, cinnamon],
    ],
    'z',
    12,
    0.037,
  )
}
function foxHead(m: Sculpt) {
  m.loft(
    [
      [0, 0.459, 0.212, 0.036, 0.033, cinnamon],
      [0, 0.467, 0.317, 0.092, 0.091, cinnamon],
      [0, 0.469, 0.365, 0.091, 0.083, cinnamon],
      [0, 0.447, 0.411, 0.067, 0.068, cinnamon],
      [0, 0.437, 0.474, 0.036, 0.033, ivory],
      [0, 0.445, 0.518, 0.018, 0.012, ink],
    ],
    'z',
    14,
    0.012,
  )
  m.oval([0, 0.421, 0.41], [0.058, 0.038, 0.088], ivory)
  m.oval([0, 0.452, 0.502], [0.025, 0.021, 0.028], ink)
  for (const s of [-1, 1]) {
    m.oval([s * 0.046, 0.481, 0.427], [0.014, 0.012, 0.013], ink)
    m.oval([s * 0.047, 0.484, 0.438], [0.004, 0.003, 0.002], snow, 5, 3)
    m.loft(
      [
        [s * 0.055, 0.492, 0.322, 0.043, 0.043, cinnamon],
        [s * 0.067, 0.556, 0.321, 0.036, 0.023, soot],
        [s * 0.082, 0.632, 0.292, 0.003, 0.002, ink],
      ],
      'y',
      10,
      0.009,
    )
    m.vane([s * 0.066, 0.521, 0.359], [s * 0.08, 0.612, 0.317], [0.028, 0, 0], oat)
  }
}

function limb(m: Sculpt, name: Animal, front: boolean, upper: boolean) {
  const { width: w, shoulder, hip, paw } = anatomy[name]
  const length = ((front ? shoulder : hip) - paw) * 0.5
  const hoof = name === 'moose'
  const dark = name === 'bear' ? peat : soot
  const base = name === 'fox' ? cinnamon : brindle
  const edge = hoof ? oat : dark
  if (upper) {
    const thigh = w * (front ? 1.1 : 1.3)
    m.loft(
      [
        [0, -length - w * 0.48, 0, w * 0.13, w * 0.16, dark],
        [0, -length, 0, w * 0.76, w * 0.79, dark],
        [0, -length * 0.73, front ? -w * 0.26 : w * 0.42, w * 0.89, w * 1.16, base],
        [0, -length * 0.35, 0, thigh, thigh * 1.49, base],
        [0, w * 0.49, 0, thigh, thigh * 1.43, base],
        [0, w * 1.46, 0, w * 0.61, w * 0.95, base],
        [0, w * 1.74, 0, w * 0.096, w * 0.12, base],
      ],
      'y',
      13,
      w * 0.29,
    )
  } else {
    const shin = w * (hoof ? 0.47 : 0.66)
    m.loft(
      [
        [0, -length - w * 0.34, 0, shin * 0.48, shin * 0.53, dark],
        [0, -length, 0, shin, shin, dark],
        [0, -length * 0.72, 0, shin * 0.86, shin * 0.85, edge],
        [0, -length * 0.45, -0.16 * w, shin, shin * 1.16, edge],
        [0, -length * 0.21, 0, w * 0.72, w * 0.67, dark],
        [0, 0, 0, w * 0.76, w * 0.78, dark],
        [0, w * 0.53, 0, w * 0.38, w * 0.37, dark],
      ],
      'y',
      10,
      hoof ? 0 : w * 0.19,
    )
  }
}
function paw(m: Sculpt, name: Animal) {
  const { width: w, paw: h } = anatomy[name]
  if (name === 'moose') {
    for (const s of [-1, 1]) m.oval([s * 0.033, -0.048, 0.029], [0.031, 0.075, 0.119], soot, 8, 5)
    return
  }
  m.oval([0, -h * 0.23, w * 0.217], [w * 0.741, h * 0.78, w * 1.045], soot, 10, 6)
  const count = name === 'bear' ? 5 : 4
  for (let i = 0; i < count; i++) {
    const x = w * (i - (count - 1) * 0.5) * 0.28
    const z = w * (1.081 - 0.37 * (x / w) ** 2)
    m.oval([x, -h * 0.48, z], [0.173 * w, h * 0.51, w * 0.39], peat, 7, 5)
    if (name === 'bear')
      m.rod([x, -h * 0.48, z + w * 0.28], [x, -h * 0.76, z + w * 0.668], 0.012, honey, 0.002, 5)
  }
}

function raven(m: Sculpt) {
  m.loft(
    [
      [0, 0.014, -0.31, 0.026, 0.021, ink],
      [0, 0.016, -0.106, 0.079, 0.081, soot],
      [0, 0.003, 0.096, 0.093, 0.095, ink],
      [0, 0.008, 0.183, 0.069, 0.057, ink],
    ],
    'z',
    10,
  )
  m.oval([0, 0.034, 0.201], [0.068, 0.074, 0.096], [0.013, 0.021, 0.026])
  m.rod([0, 0.049, 0.241], [0, 0.023, 0.376], 0.038, ink, 0.004)
  for (let i = -3; i <= 3; i++)
    m.vane([0, 0.018, -0.105], [i * 0.033, 0.029, -0.385 + 0.012 * Math.abs(i)], [0.037, 0, 0], ink)
}
function wing(m: Sculpt, sign: number) {
  const dark: V = [0.017, 0.025, 0.034]
  m.vane([sign * 0.01, 0.011, -0.016], [sign * 0.69, 0.104, 0.015], [0, 0.002, 0.207], dark)
  for (let i = 0; i <= 14; i++) {
    const t = i / 14
    const end: V = [
      sign * (0.109 + 0.665 * Math.sin(1.55 * t)),
      0.094 * t - 0.067 * Math.sin(3 * t),
      -0.313 + 0.306 * t ** 3,
    ]
    m.vane(
      [sign * (0.026 + 0.32 * t), 0.064 * t, 0.113],
      [end[0], end[1], end[2]],
      [sign * 0.035, 0, 0.022],
      i % 2 === 0 ? dark : ink,
    )
  }
}

export const animalMeshes: Record<string, Build> = {
  bear: bearBody,
  bearHead,
  moose: mooseBody,
  mooseHead,
  fox: foxBody,
  foxHead,
  foxTail,
  raven,
  leftWing: (m) => wing(m, -1),
  rightWing: (m) => wing(m, 1),
}
for (const animal of Object.keys(anatomy) as Animal[]) {
  animalMeshes[animal + 'Paw'] = (m) => paw(m, animal)
  for (const leg of ['Front', 'Back']) {
    animalMeshes[animal + leg] = (m) => limb(m, animal, leg === 'Front', true)
    animalMeshes[animal + leg + 'Lower'] = (m) => limb(m, animal, leg === 'Front', false)
  }
}
