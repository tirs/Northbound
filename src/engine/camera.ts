import type { SceneViewer } from '../game/viewer'
import { wolfLookAt } from '../game/river.ts'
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
export function camera(game: Expedition, aspect: number, quiet = false, viewer?: SceneViewer) {
  const { state: s, elapsed: t, mode } = game
  let eye: V,
    aim: V,
    fov = 0.87
  let focusDistance = 0
  let fade = 0,
    caption = ''
  if (viewer) {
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
    const shoulder = game.stage === 15 && s.wolfSeen ? 0.26 * clamp((8.45 - game.range) / 3.6) : 0
    const center = forward(s.mara, s.yaw, 0, 0.68 + shoulder)
    const base = height(s.mara.x, s.mara.z) + 1.3 + swing
    let distanceBack = 3.75
    const behind = (n: number) => forward(center, s.yaw, -n * Math.cos(game.pitch))
    for (let n = 0.55; n < distanceBack; n += 0.21) {
      const test = behind(n)
      const local = wreck
      const a = (test.x - local.x) * Math.cos(wreck.yaw) + (test.z - local.z) * Math.sin(wreck.yaw)
      const b = -(test.x - local.x) * Math.sin(wreck.yaw) + (test.z - local.z) * Math.cos(wreck.yaw)
      if (
        ((Math.abs(a) < 1.19 && Math.abs(b) < 4.8) || (Math.abs(a) < 7.1 && Math.abs(b) < 1.43)) &&
        base + n * Math.sin(game.pitch) < 2.65
      ) {
        distanceBack = n
        break
      }
    }
    const behindPoint = behind(distanceBack)
    eye = [
      behindPoint.x,
      Math.max(height(behindPoint.x, behindPoint.z) + 0.35, base + distanceBack * Math.sin(game.pitch)),
      behindPoint.z,
    ]
    const a = forward(center, s.yaw, 1.2)
    aim = [a.x, base - 1.2 * Math.sin(game.pitch), a.z]
    fov += game.speed * 0.011
    if (!quiet && game.stage === 15 && game.goTo && s.wolfSeen) {
      const u = clamp((8.45 - game.range) / 3.6)
      const focus = at(wolfLookAt, 0.78)
      aim = blend(aim, focus, u * 0.89)
      fov = mix(fov, 0.689, u)
    }
    const shot = game.interaction
    if (shot && !quiet) {
      const linear = clamp(Math.min(shot.elapsed, 2.2 - shot.elapsed) / 0.59)
      const ease = linear * linear * (3 - 2 * linear)
      const sideView = shot.stage === 0 || shot.stage === 5
      const dir = bearing(s.mara, shot.pos)
      const focus = forward(s.mara, dir, sideView ? 0.55 : 0.45)
      const side = shot.stage === 0 ? 1 : -1
      const wide = shot.stage === 11 || shot.stage === 13
      const dolly = forward(
        s.mara,
        dir,
        sideView ? -0.26 : -1.76,
        side * (sideView ? 2.41 : wide ? 2.04 : 1.46),
      )
      const newEye = at(dolly, sideView ? 0.77 : wide ? 1.37 : 1.16)
      const target = at(focus, wide ? 0.91 : 0.68)
      eye = blend(eye, newEye, ease)
      aim = blend(aim, target, ease)
      fov = mix(fov, 0.785, ease)
    }
  }
  if (aspect < 1.25) fov = Math.min(1.39, fov + 0.3 * (1.25 - aspect))
  const vp = mat4.perspective(mat4.create(), fov, aspect, 0.045, 380)
  const view = mat4.lookAt(mat4.create(), eye, aim, [0, 1, 0])
  mat4.multiply(vp, vp, view)
  return { eye, viewProjection: vp, fade, caption, fov, focusDistance }
}
