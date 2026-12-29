import { Expedition, clamp } from './expedition.ts'

type Position = [number, number, number]
type Shot = {
  aim: Position
  distance: number
  yaw: number
  pitch: number
  fov: number
  portrait?: boolean
}

// View coordinates in metres, using the same world origin as the expedition.
const shots: Record<string, Shot> = {
  Mara: { aim: [0, 1.54, -0.139], distance: 1.39, yaw: 2.964, pitch: 0.014, fov: 0.51, portrait: true },
  Kite: {
    aim: [1.668, 0.576, -1.475],
    distance: 2.19,
    yaw: 1.598,
    pitch: 0.072,
    fov: 0.608,
    portrait: true,
  },
  Aircraft: { aim: [-1, 1.49, -13], distance: 13.52, yaw: 0.192, pitch: 0.087, fov: 0.544 },
  Forest: { aim: [-12, 1.88, -63.7], distance: 6.46, yaw: 0.039, pitch: -0.031, fov: 0.98 },
  Lake: { aim: [0.5, 1.4, -1.2], distance: 5.06, yaw: 0.04, pitch: 0.011, fov: 0.89 },
}

const kiteClose: Shot = {
  aim: [1.848, 0.774, -1.614],
  distance: 1.01,
  yaw: 1.905,
  pitch: 0.031,
  fov: 0.514,
  portrait: true,
}
export const subjects = Object.keys(shots)

export class SceneViewer {
  readonly game = new Expedition()
  subject = 'Mara'
  zoom = 1
  focus = { x: 0, y: 0, at: -Infinity, started: -Infinity }
  callTime = -Infinity
  portrait = false
  private yaw = 0
  private pitch = 0

  constructor() {
    this.select('Mara')
  }

  select(subject: string) {
    if (!subjects.includes(subject)) return
    this.subject = subject
    this.portrait = subject === 'Kite'
    this.focus = { x: 0, y: 0, at: -Infinity, started: -Infinity }
    this.callTime = -Infinity
    const shot = this.portrait ? kiteClose : shots[subject]
    this.yaw = shot.yaw
    this.pitch = shot.pitch
    this.zoom = 1
    // The inspection scene is independent of the player's live checkpoint.
    const s = this.game.state
    this.game.mode = 'play'
    s.yaw = 0
    s.mara = { x: 0, z: 0 }
    s.dog = { x: 1.45, z: -1.25 }
    s.dogHeading = -1.8
    s.stage = 0
    s.bandaged = subject === 'Forest'
    if (subject === 'Mara') s.dog = { x: 3.8, z: -2 }
    if (subject === 'Kite') {
      s.dogHeading = 0.83
      s.mara = { x: -5.67, z: 4.15 }
    }
    if (subject === 'Aircraft') {
      s.mara = { x: -7, z: -5 }
      s.dog = { x: -7.5, z: -4 }
    }
    if (subject === 'Forest') {
      s.stage = 7
      s.mara = { x: -12.8, z: -61.7 }
      s.dog = { x: -11.3, z: -62.6 }
      s.dogHeading = -0.4
    }
  }

  frameKite(close: boolean) {
    if (this.subject !== 'Kite') return
    const shot = close ? kiteClose : shots.Kite
    this.portrait = close
    this.pitch = shot.pitch
    this.yaw = shot.yaw
    this.zoom = 1
  }

  whistle(time: number) {
    this.callTime = time
    this.focus.at = -Infinity
  }

  lookAt(x: number, y: number, time: number) {
    if (this.subject !== 'Kite' || time - this.callTime < 1.55) return
    const aim = this.focus
    const gap = time - aim.at
    if (gap > 2.1) aim.started = time
    const amount = 1 - Math.exp(-Math.max(0.012, gap) / 0.064)
    aim.x += amount * (clamp(x, -1, 1) - aim.x)
    aim.y += amount * (clamp(y, -1, 1) - aim.y)
    aim.at = time
  }

  rotate(dx: number, dy: number) {
    this.yaw += dx
    this.pitch = clamp(this.pitch + dy, -0.59, 1.19)
  }

  view() {
    const { aim, distance, fov, portrait } = this.portrait ? kiteClose : shots[this.subject]
    const radius = distance * Math.cos(this.pitch)
    const eye: Position = [
      aim[0] + Math.sin(this.yaw) * radius,
      Math.max(0.19, aim[1] + distance * Math.sin(this.pitch)),
      aim[2] + Math.cos(this.yaw) * radius,
    ]
    return {
      eye,
      aim,
      fov: 2 * Math.atan(Math.tan(fov * 0.5) / this.zoom),
      focusDistance: portrait ? distance : 0,
    }
  }
}
