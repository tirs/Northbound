import type { SceneViewer } from '../game/viewer'
import { wolfLookAt } from '../game/river.ts'
import { chapterOf, originZ } from '../game/journey.ts'
import { mat4 } from 'gl-matrix'
import {
  bearing,
  clamp,
  forward,
  height,
  mix,
  type Expedition,
  type Point,
  wreck,
} from '../game/expedition'
type V = [number, number, number]
const blend = (a: V, b: V, p: number) => a.map((v, i) => mix(v, b[i], p)) as V
const at = (p: Point, h: number): V => [p.x, height(p.x, p.z) + h, p.z]
const ease = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t))

function conclusion(game: Expedition, quiet: boolean) {
  const { mara, dog, journey } = game.state
  const u = quiet ? 0.39 : ease(game.elapsed / 7)
  const chapter = chapterOf(game.stage)
  const rail = (start: V, end: V, target: V, horizon: V, lens: number) => {
    const eye = blend(start, end, u)
    eye[1] = Math.max(eye[1], height(eye[0], eye[2]) + 0.48)
    return { eye, aim: blend(target, horizon, u), fov: lens }
  }
  const floor = height(mara.x, mara.z)
  const dogNear = Math.hypot(mara.x - dog.x, mara.z - dog.z) < 5
  const pair = dogNear ? blend(at(mara, 1.03), at(dog, 0.77), 0.46) : at(mara, 1.03)
  if (chapter === 3)
    return rail(
      [-4.54, floor + 1.23, -334.97],
      [3.7, floor + 3.51, -331.23],
      blend(pair, [-0.91, floor + 0.74, -339.23], 0.58),
      [0, floor + 0.92, -340.56],
      0.794,
    )
  if (chapter === 4)
    return rail(
      [3.88, floor + 1.45, -514.18],
      [6.5, floor + 4.7, -510.5],
      pair,
      [0, floor + 1.36, -519.68],
      0.78,
    )
  if (chapter === 5)
    return rail(
      [-3.25, floor + 1.37, -694.82],
      [4.76, floor + 3.84, -690],
      [0.56, floor + 1.04, -698.31],
      [0, floor + 2.52, -701.6],
      0.91,
    )
  if (journey.ending === 'silence') {
    // The failure can happen anywhere on the ridge. Anchor both ends to the party.
    const target = dogNear ? pair : at(mara, 0.72)
    return rail(
      at(forward(mara, game.state.heading, 1.84, 2.65), 1.03),
      [target[0] + 2, floor + 9, target[2] + 9.2],
      target,
      at(mara, 0.51),
      0.87,
    )
  }
  if (journey.ending === 'coat')
    return rail(
      [-3.84, floor + 1.22, -875.53],
      [-6.3, floor + 2.3, -875.15],
      [-0.56, floor + 0.92, -878.74],
      [0.67, floor + 1.12, -880.06],
      0.75,
    )
  return rail(
    [-2.2, floor + 1.17, -874.34],
    [-4.55, floor + 5.9, -864.89],
    blend(pair, at({ x: -0.4, z: -879.4 }, 1.23), 0.56),
    [3.42, floor + 1.99, -883.21],
    0.838,
  )
}

export function camera(
  game: Expedition,
  aspect: number,
  quiet = false,
  viewer?: SceneViewer,
  crouch = Number(game.crouched),
  conversation = false,
) {
  const { state: s, elapsed: t, mode } = game
  let eye: V,
    aim: V,
    fov = 0.87
  let focusDistance = 0
  let fade = 0,
    caption = ''
  if (conversation) {
    const seated = game.stage === 30
    const actor = seated ? { x: 6.3, z: -630.25 } : { x: -5.2, z: -680.35 }
    const look = seated ? 0.18 : -0.17
    const vantage = forward(actor, look, seated ? -2.95 : -3.55, seated ? 1.08 : -1.2)
    eye = at(vantage, seated ? 1.05 : 1.52)
    aim = at(actor, seated ? 0.62 : 1.04)
    fov = 0.7
  } else if (viewer) {
    const shot = viewer.view()
    eye = shot.eye
    aim = shot.aim
    fov = shot.fov
    focusDistance = shot.focusDistance
  } else if (mode === 'intro') {
    const u = t < 6 ? t / 6 : t < 10 ? (t - 6) / 4 : t < 13.6 ? (t - 10) / 3.6 : (t - 13.6) / 3.4
    fade = clamp(1 - Math.min(t, Math.abs(t - 6), Math.abs(t - 10), Math.abs(t - 13.6)) * 2.5)
    if (t < 6) {
      eye = blend([9, 2.5, 1.2], [4.4, 1.38, -4.9], u)
      aim = [-1, 1.82, -13]
      fov = 0.65
      caption = 'Alaska Range     /     16:42'
    } else if (t < 10) {
      eye = blend([-0.6, 0.78, -2.65], [-0.32, 0.85, -1.95], u)
      aim = [0.96, 0.753, -1.13]
      fov = 0.415
    } else if (t < 13.6) {
      eye = blend([0.48, 1.52, -1.65], [0.15, 1.58, -1.35], u)
      aim = [-0.075, 1.56, -0.16]
      fov = 0.436
    } else {
      eye = blend([-2.2, 1.32, 2.12], [0.48, 1.88, 3.65], u)
      aim = blend([0.2, 1.22, -1.8], [0.48, 1.4, -1.2], u)
      fov = mix(0.73, 0.87, u)
    }
    if (t >= 6 && t < 13.6)
      focusDistance =
        t < 10
          ? Math.hypot(eye[0] - 0.89, eye[1] - 0.791, eye[2] + 1.145)
          : Math.hypot(eye[0], eye[1] - 1.58, eye[2] + 0.143)
  } else if (mode === 'ending' && game.stage >= 17) {
    const shot = conclusion(game, quiet)
    eye = shot.eye
    aim = shot.aim
    fov = shot.fov
  } else if (mode === 'ending' && game.stage >= 11) {
    const u = quiet ? 0 : clamp(t / 7)
    const sweep = u * u * (3 - 2 * u)
    eye = [-9.8 + 3.2 * sweep, height(-6, -193) + 1.68 + 1.89 * sweep, -187.45 + 3.65 * sweep]
    aim = [-5.9 + 2.1 * sweep, height(-6, -193) + 1.18 + 1.69 * sweep, -193.6 - 8.6 * sweep]
    fov = 0.752 + 0.243 * sweep
  } else if (mode === 'ending') {
    eye = [-14 + Math.sin(t * 0.06 + 1.2) * 5.6, 1.8 + t * 0.035, -84 + Math.cos(t * 0.06 + 1.2) * 5.6]
    aim = [-14, 1.08, -85]
    fov = 0.72
  } else {
    const swing = quiet ? 0 : Math.sin(game.walkCycle * 12.566) * 0.024 * clamp(game.speed * 0.65)
    const talking = [30, 33, 40].includes(game.stage) || (game.stage === 31 && s.journey.returning)
    const approach =
      talking && !quiet
        ? ease((7.35 - game.range) / 4.92) *
          ease((Math.cos(bearing(s.mara, game.target) - s.yaw) - 0.45) / 0.5)
        : 0
    const shoulder =
      game.stage === 15 && s.wolfSeen ? 0.26 * clamp((8.45 - game.range) / 3.6) : 1.52 * approach
    const center = forward(s.mara, s.yaw, 0, 0.68 + shoulder)
    const base = height(s.mara.x, s.mara.z) + 1.3 - 0.33 * crouch + swing
    const chapter = chapterOf(game.stage)
    const climb = chapter === 6 ? clamp((s.mara.z + 875) / 13) * 0.116 * Math.cos(s.yaw) : 0
    const pitch = game.pitch - climb
    let distanceBack = 3.75
    const behind = (n: number) => forward(center, s.yaw, -n * Math.cos(pitch))
    for (let n = 0.55; n < distanceBack; n += 0.21) {
      const test = behind(n)
      const local = wreck
      const a = (test.x - local.x) * Math.cos(wreck.yaw) + (test.z - local.z) * Math.sin(wreck.yaw)
      const b = -(test.x - local.x) * Math.sin(wreck.yaw) + (test.z - local.z) * Math.cos(wreck.yaw)
      if (
        ((Math.abs(a) < 1.19 && Math.abs(b) < 4.8) || (Math.abs(a) < 7.1 && Math.abs(b) < 1.43)) &&
        base + n * Math.sin(pitch) < 2.65
      ) {
        distanceBack = n
        break
      }
    }
    const behindPoint = behind(distanceBack)
    eye = [
      behindPoint.x,
      Math.max(height(behindPoint.x, behindPoint.z) + 0.35, base + distanceBack * Math.sin(pitch)),
      behindPoint.z,
    ]
    const a = forward(center, s.yaw, 1.2)
    aim = [a.x, base - 1.2 * Math.sin(pitch), a.z]
    fov += game.speed * 0.011
    if (!quiet && game.stage === 15 && game.goTo && s.wolfSeen) {
      const u = clamp((8.45 - game.range) / 3.6)
      const focus = at(wolfLookAt, 0.78)
      aim = blend(aim, focus, u * 0.89)
      fov = mix(fov, 0.689, u)
    }
    if (!quiet && game.stage === 21 && game.goTo) {
      const u = ease((14 - game.range) / 9)
      aim = blend(aim, at({ x: -5.6, z: -325 }, 0.98), u * Math.min(0.8, aspect * 0.77))
      fov = mix(fov, 0.693, u)
    }
    if (approach) {
      aim = blend(aim, at(game.target, game.stage <= 31 ? 0.91 : 1.16), 0.9 * approach)
      fov = mix(fov, 0.716, approach)
    }
    if (!quiet && chapter > 2 && t < 3.35 && Math.abs(s.mara.z - originZ(chapter)) < 6) {
      const lift = 1 - ease(t / 3.35)
      eye[1] += (chapter === 4 ? 1.38 : 3.7) * lift
      aim[1] += lift * 1.09
      fov += lift * 0.12
    }
    const shot = game.interaction
    if (shot && !quiet) {
      const linear = clamp(Math.min(shot.elapsed, 2.2 - shot.elapsed) / 0.59)
      const ease = linear * linear * (3 - 2 * linear)
      const sideView = shot.stage === 0 || shot.stage === 5
      const dir = bearing(s.mara, shot.pos)
      const focus = forward(s.mara, dir, sideView ? 0.55 : 0.45)
      const side = shot.stage === 0 ? 1 : -1
      const traverse = shot.stage === 18 || shot.stage === 36
      const wide = shot.stage === 11 || shot.stage === 13 || shot.stage >= 17
      const dolly = forward(
        s.mara,
        dir,
        sideView ? -0.26 : traverse ? -0.96 : -1.76,
        side * (sideView ? 2.41 : traverse ? 3.28 : wide ? 2.04 : 1.46),
      )
      const newEye = at(dolly, sideView ? 0.77 : wide ? 1.37 : 1.16)
      const target = at(focus, traverse ? 1.13 : wide ? 0.91 : 0.68)
      eye = blend(eye, newEye, ease)
      aim = blend(aim, target, ease)
      fov = mix(fov, 0.785, ease)
    }
  }
  if (aspect < 1.25) {
    fov = Math.min(1.39, fov + 0.3 * (1.25 - aspect))
    if (game.stage >= 17 && !viewer) {
      // Keep the party and the destination in a common frame on tall screens.
      const portrait = ease((1.21 - aspect) / 0.71)
      const finale = mode === 'ending'
      const radius = Math.hypot(eye[0] - aim[0], eye[1] - aim[1], eye[2] - aim[2])
      const pull = finale ? 0.95 * clamp((11 - radius) / 6.6) : 0.16
      eye = blend(aim, eye, 1 + pull * portrait)
      eye[1] = Math.max(eye[1], height(eye[0], eye[2]) + 0.44)
      fov = Math.min(1.39, fov + portrait * (finale ? 0.213 : 0.08))
    }
  }
  const vp = mat4.perspective(mat4.create(), fov, aspect, 0.045, 380)
  // Keep the actor in the open half of the frame beside the response panel.
  if (conversation) vp[8] = -0.46
  const view = mat4.lookAt(mat4.create(), eye, aim, [0, 1, 0])
  mat4.multiply(vp, vp, view)
  return { eye, viewProjection: vp, fade, caption, fov, focusDistance }
}
