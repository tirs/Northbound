import { bearing, clamp, distance, wrap, type Expedition } from './expedition.ts'
import type { SceneViewer } from './viewer.ts'

export interface Attention {
  horizontal: number
  elevation: number
  headYaw: number
  headPitch: number
  tilt: number
  ears: number
  closeJaw: number
  blink: number
  orient: number
}

function ease(t: number, from: number, to: number) {
  const f = clamp((t - from) / (to - from))
  return f * f * (3 - 2 * f)
}

function hold(t: number, start: number, end: number, rise = 0.077, fall = 0.13) {
  return ease(t, start, start + rise) * (1 - ease(t, end, end + fall))
}

// Gaze changes precede the larger turns authored in the 14-second idle clip.
export function attention(
  time: number,
  action: string,
  game: Expedition,
  eye: readonly number[],
  viewer?: SceneViewer,
): Attention {
  const t = time % 14
  const idle = action === 'Idle'
  const s = game.state
  let horizontal = 0.023 * Math.sin(2.13 * time)
  let elevation = 0.016 * Math.sin(2.71 * time)
  let headYaw = 0,
    headPitch = 0,
    tilt = 0,
    ears = 0,
    blink = 0,
    orient = 0
  if (idle) {
    horizontal +=
      0.197 * hold(t, 0.776, 1.08) - 0.089 * hold(t, 2.41, 2.87) - 0.162 * hold(t, 2.66, 3.04)
    horizontal += 0.103 * hold(t, 4.98, 5.65) - 0.208 * hold(t, 7.18, 7.55) + 0.17 * hold(t, 8.31, 8.79)
    horizontal +=
      0.192 * hold(t, 10.56, 11.12) - 0.14 * hold(t, 11.48, 12.04) + 0.082 * hold(t, 12.82, 13.42)
    elevation += 0.066 * hold(t, 0.815, 1.17) + 0.13 * hold(t, 3.25, 3.78) + 0.054 * hold(t, 3.7, 4.94)
    elevation -= 0.105 * hold(t, 5.46, 5.99) + 0.082 * hold(t, 7.23, 7.77) + 0.126 * hold(t, 9.24, 9.85)
  } else if (action === 'Walk' || action === 'Trot') {
    horizontal += 0.12 * hold(t, 1.31, 1.84) - 0.088 * hold(t, 4.76, 5.22) - 0.11 * hold(t, 9.11, 9.53)
    elevation -= 0.039
    // A blink is independent of the stride phase, even when running.
    blink =
      hold(t, 2.18, 2.256, 0.068, 0.109) +
      hold(t, 6.57, 6.669, 0.071, 0.124) +
      hold(t, 11.04, 11.137, 0.074, 0.128)
  }
  let age = s.time - game.lastWhistle
  let target = wrap(s.dogHeading - bearing(s.dog, s.mara))
  let height = 0.23
  if (viewer?.subject === 'Kite') {
    const focus = viewer.focus
    const follow = ease(time - focus.started, 0, 0.084) * (1 - ease(time - focus.at, 1.58, 2.12))
    horizontal += focus.x * 0.217 * follow
    elevation += focus.y * 0.145 * follow
    const lead = ease(time - focus.started, 0.12, 0.38) * (1 - ease(time - focus.at, 1.5, 2.15))
    headYaw = focus.x * 0.15 * lead
    headPitch = focus.y * 0.089 * lead
    age = time - viewer.callTime
    target = wrap(s.dogHeading - bearing(s.dog, { x: eye[0], z: eye[2] }))
    height = clamp(eye[1] - 0.776, -0.23, 0.225)
  } else if (!viewer && idle && s.command === 'Heel' && distance(s.dog, s.mara) < 3) {
    const checking = game.interaction?.stage === 0 || game.interaction?.stage === 5
    headPitch = checking ? -0.08 : 0.087
    headYaw = clamp(target * 0.51, -0.29, 0.29)
    elevation += checking ? -0.044 : 0.053
  }
  if (Number.isFinite(age) && age >= 0 && age < 2.8 && action !== 'Scent') {
    orient = hold(age, 0.14, 1.62, 0.29, 0.87)
    const right = clamp(target, -0.55, 0.55)
    const catchUp = hold(age, 0.033, 1.58, 0.061, 0.49)
    horizontal = horizontal * (1 - 0.84 * catchUp) + right * 0.53 * (catchUp - 0.8 * orient)
    elevation = elevation * (1 - 0.84 * catchUp) + height * 0.59 * (catchUp - 0.65 * orient)
    headYaw += (right - headYaw) * orient
    headPitch += (height * 0.74 - headPitch) * orient
    tilt = 0.138 * hold(age, 0.42, 1.28, 0.34, 0.48)
    ears = hold(age, 0.048, 1.2, 0.13, 0.41)
  }
  return {
    horizontal: clamp(horizontal, -0.245, 0.245),
    elevation: clamp(elevation, -0.173, 0.181),
    headYaw,
    headPitch,
    tilt,
    ears,
    blink,
    orient: idle ? orient : 0,
    closeJaw: game.carrying >= 0 ? 1 : action === 'Bark' ? 0 : ears,
  }
}
