import { mat4 } from 'gl-matrix'
import type { Expedition } from '../game/expedition.ts'
import { chapterOf, originZ } from '../game/journey.ts'
import { rangeHeight } from './range.ts'
import { animalMeshes, anatomy, type Animal } from './encounterAnimals.ts'
import { peopleMeshes, type Person } from './encounterPeople.ts'
import { Sculpt, type V } from './encounterShapes.ts'

type Pose = { key: string; matrix: mat4 }
const tau = Math.PI * 2
const limit = (value: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, value))
const smooth = (x: number) => limit(x) ** 2 * (3 - 2 * limit(x))
const wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x))

export function encounterMeshes() {
  const sources: Record<string, Float32Array> = {}
  for (const [name, model] of Object.entries({ ...animalMeshes, ...peopleMeshes })) {
    Object.defineProperty(sources, name, {
      enumerable: true,
      get: () => {
        const m = new Sculpt()
        model(m)
        return m.finish()
      },
    })
  }
  return sources
}

function root(x: number, y: number, z: number, yaw: number) {
  const out = mat4.fromTranslation(mat4.create(), [x, y, z])
  return mat4.rotateY(out, out, yaw)
}
function joint(base: mat4, offset: V) {
  return mat4.translate(mat4.create(), base, offset)
}
function around(base: mat4, at: V, turn: number, pitch: number) {
  const part = joint(base, at)
  mat4.rotateY(part, part, turn)
  mat4.rotateX(part, part, pitch)
  return mat4.translate(part, part, [-at[0], -at[1], -at[2]])
}
function bone(base: mat4, dx: number, y: number, z: number, length: number, dy: number, dz: number) {
  const part = joint(base, [dx, y, z])
  mat4.rotateX(part, part, -Math.atan2(dz, -dy))
  return mat4.scale(part, part, [1, Math.hypot(dy, dz) / length, 1])
}

function quadruped(
  poses: Pose[],
  animal: Animal,
  x: number,
  z: number,
  yaw: number,
  time: number,
  travel: number,
  speed: number,
  look: number,
) {
  const a = anatomy[animal]
  const cycle = travel / a.step
  const walk = limit(speed / 0.72)
  const ground = (left: number, forward: number) =>
    rangeHeight(
      x + Math.cos(yaw) * left + Math.sin(yaw) * forward,
      z - Math.sin(yaw) * left + Math.cos(yaw) * forward,
    )
  const level = ground(0, 0)
  const bounce = a.shoulder * (walk * 0.021 * Math.sin(cycle * tau * 2) + 0.004 * Math.sin(time * 2.4))
  const pitch = limit(Math.atan2(ground(0, a.back) - ground(0, a.front), a.front - a.back), -0.28, 0.28)
  const skeleton = root(x, level, z, yaw)
  const body = joint(skeleton, [0, bounce, 0])
  mat4.rotateX(body, body, pitch)
  poses.push({ key: animal, matrix: body })
  const sniff = 0.5 + 0.5 * Math.sin(time * 1.34)
  const bend = (animal === 'moose' ? 0.52 : animal === 'bear' ? 0.224 : 0.3) * sniff
  poses.push({
    key: animal + 'Head',
    matrix: around(
      body,
      a.pivot,
      look + 0.074 * Math.sin(time * 2.05),
      bend - 0.086 + walk * 0.057 * Math.sin(tau * cycle * 2),
    ),
  })
  if (animal === 'fox') {
    poses.push({
      key: 'foxTail',
      matrix: around(
        body,
        [0, 0.316, -0.237],
        0.27 * Math.sin(time * 3.41),
        0.123 + 0.091 * Math.sin(time * 2),
      ),
    })
  }

  // The planted paw moves opposite to the body for 60% of a stride. The
  // return swing clears the terrain, with elbows and stifles bending in opposite directions.
  for (const front of [true, false]) {
    const key = animal + (front ? 'Front' : 'Back')
    const high = front ? a.shoulder : a.hip
    const center = front ? a.front : a.back
    const length = (high - a.paw) * 0.5
    const y = high * Math.cos(pitch) - center * Math.sin(pitch) + bounce
    const hip = center * Math.cos(pitch) + high * Math.sin(pitch)
    for (const s of [-1, 1]) {
      const phase = (cycle + (s === 1 ? 0.5 : 0) + (front ? 0.37 : 0)) % 1
      const swing = limit((phase - 0.6) / 0.4)
      const reach = (phase < 0.6 ? 0.3 - phase : 0.6 * smooth(swing) - 0.3) * walk
      const side = a.side * s
      const foot = hip + a.step * reach
      const rise = Math.sin(Math.PI * swing) * walk * high * 0.155
      const ankle = ground(side, foot) - level + a.paw + rise - 0.017
      const h = ankle - y,
        d = foot - hip
      const span = Math.hypot(h, d)
      const flex =
        Math.sqrt(Math.max(0.0021 * high * high, length * length * 1.07 - span * span * 0.25)) *
        (front ? -1 : 1)
      const kneeY = y + h * 0.5 + (d * flex) / span
      const kneeZ = hip + d * 0.5 - (h * flex) / span
      poses.push(
        { key, matrix: bone(skeleton, side, y, hip, length, kneeY - y, kneeZ - hip) },
        {
          key: key + 'Lower',
          matrix: bone(skeleton, side, kneeY, kneeZ, length, ankle - kneeY, foot - kneeZ),
        },
        { key: animal + 'Paw', matrix: joint(skeleton, [side, ankle, foot]) },
      )
    }
  }
}

function raven(poses: Pose[], x: number, y: number, z: number, t: number) {
  const angle = t * 0.406
  const body = root(
    x + Math.sin(angle) * 12,
    y + Math.sin(angle * 2),
    z + Math.cos(angle) * 10,
    angle + Math.PI * 0.5,
  )
  mat4.rotateZ(body, body, -0.16)
  const flap = smooth(0.73 + Math.sin(2.1 * t)) * 0.632 * Math.sin(22 * t)
  poses.push({ key: 'raven', matrix: body })
  for (const side of [-1, 1]) {
    const wing = mat4.rotateZ(mat4.create(), body, side * flap)
    poses.push({ key: side < 0 ? 'leftWing' : 'rightWing', matrix: wing })
  }
}

function person(
  poses: Pose[],
  who: Person,
  x: number,
  z: number,
  yaw: number,
  player: V,
  t: number,
  pace = 0,
  sit = false,
) {
  const distance = Math.hypot(player[0] - x, player[2] - z)
  if (distance > 39) return
  const y = rangeHeight(x, z)
  const body = root(x, y - 0.022, z, yaw)
  const turn =
    limit(wrap(Math.atan2(player[0] - x, player[2] - z) - yaw), -0.86, 0.86) *
    (1 - smooth((distance - 4) / 12))
  const stride = Math.sin((tau * pace) / 1.39)
  const torso = joint(body, [0, sit ? 0.255 : 0.878 + 0.025 * Math.abs(stride), 0])
  if (sit) {
    poses.push({ key: 'seated', matrix: body })
    mat4.rotateX(torso, torso, 0.144)
    mat4.rotateZ(torso, torso, 0.105)
  } else {
    for (const s of [-1, 1]) {
      const leg = joint(torso, [s * 0.121, 0, s * 0.044])
      mat4.rotateX(leg, leg, s * stride * 0.38)
      mat4.rotateY(leg, leg, s * 0.138)
      mat4.rotateZ(leg, leg, s * 0.043)
      poses.push({ key: who + 'Leg', matrix: leg })
    }
  }
  mat4.rotateY(torso, torso, turn * 0.257 + 0.032 * Math.sin(t * 0.644))
  mat4.rotateX(torso, torso, 0.022 + 0.009 * Math.sin(t * 2.66))
  poses.push({ key: who + 'Coat', matrix: torso })
  const head = joint(torso, [0, 0.633, 0.033])
  mat4.rotateY(head, head, turn * 0.74 + 0.067 * Math.sin(t * 0.934))
  mat4.rotateX(
    head,
    head,
    (sit ? -0.146 : 0.047) + 0.029 * Math.sin(t * 3.3) + 0.028 * Math.sin(t * 0.77),
  )
  poses.push({ key: who + 'Head', matrix: head })
  const arm = joint(torso, [-0.232, 0.534, 0])
  const wave = who === 'jo' ? smooth((distance - 2.4) / 1.55) : 0
  const relaxed = -0.123 + 0.061 * Math.sin(t * 1.71)
  mat4.rotateZ(arm, arm, relaxed * (1 - wave) + (-2.642 + 0.373 * Math.sin(t * 4)) * wave)
  mat4.rotateX(arm, arm, (sit ? -0.7 : -0.153) + 0.033 * Math.sin(t * 2.01) + stride * 0.227)
  poses.push({ key: who + 'Arm', matrix: arm })
}

const transitions = new WeakMap<Expedition, { stage: number; since: number; previous: number }>()
export function encounterPoses(game: Expedition, t: number) {
  const poses: Pose[] = []
  const s = game.state
  const { stage, journey, mara } = s
  const chapter = chapterOf(stage)
  const d = originZ(chapter) - mara.z
  const player: V = [mara.x, rangeHeight(mara.x, mara.z), mara.z]
  let stamp = transitions.get(game)
  if (!stamp || stamp.stage !== stage || stamp.since > t) {
    stamp = { stage, since: t, previous: stamp && stamp.since <= t ? stamp.stage : 0 }
    transitions.set(game, stamp)
  }
  const elapsed = t - stamp.since

  if (chapter === 3) {
    if (d < 63) raven(poses, 1, 20.6, -276, t)
    if (stage === 21 || (stage === 22 && stamp.previous === 21 && elapsed < 5.7 && journey.bear)) {
      const flight = stage === 22 ? Math.max(0, elapsed - 0.72) : 0
      const route = journey.bear === 'wait' ? 2.45 : 3.26
      const travel = flight * route
      const away = -2.306
      const x = -5.6 + Math.sin(away) * travel,
        z = -325 + Math.cos(away) * travel
      const facing = 0.441 + wrap(away - 0.441) * smooth((stage === 22 ? elapsed : 0) / 0.81)
      const look = limit(wrap(Math.atan2(mara.x - x, mara.z - z) - facing), -0.61, 0.61)
      quadruped(poses, 'bear', x, z, facing, t, travel, flight ? route : 0, flight ? 0 : look)
    }
  }
  if (chapter === 4 && d > 20 && d < 74) {
    const u = 0.42 * t
    quadruped(
      poses,
      'fox',
      6 + Math.sin(u) * 4.8,
      -468 + Math.cos(u) * 2.95,
      Math.atan2(4.8 * Math.cos(u), -2.95 * Math.sin(u)),
      t,
      t * 1.63,
      1.63,
      0.14,
    )
  }
  if (chapter === 5) {
    if (d < 68) {
      const u = 0.131 * t
      quadruped(
        poses,
        'moose',
        -11 + Math.sin(u) * 4,
        -640 + Math.cos(u) * 3.6,
        Math.PI * 0.5 + u,
        t,
        t * 0.498,
        0.498,
        0.114,
      )
    }
    person(poses, 'eli', 6.3, -630.25, -0.535, player, t, 0, stage <= 31 || journey.aid !== 'rescue')
    const path = stage === 34 ? (stamp.previous === 33 ? limit(elapsed / 11.4) : 1) : 0
    const orient = 0.574 + 2.18 * smooth(Math.min(path, 1 - path) * 12)
    person(
      poses,
      'ruth',
      -5.2 + 7.2 * path,
      -680.35 - 17.65 * path,
      orient,
      player,
      t,
      path < 1 ? 19.059 * path : 0,
    )
  }
  if (chapter === 6 && journey.ending !== 'silence') {
    if (d < 77) raven(poses, -1, 26, -844, t)
    if (stage === 40) {
      person(poses, 'jo', 0, -879.5, -0.215, player, t)
      if (journey.aid === 'rescue') person(poses, 'eli', -1.55, -879.7, 0.511, player, t)
    }
  }
  return poses
}
