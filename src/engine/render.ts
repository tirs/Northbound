import { attention } from '../game/attention'
import type { SceneViewer } from '../game/viewer'
import { mat4 } from 'gl-matrix'
import { Model } from './model'
import * as shader from './shaders'
import { camera } from './camera'
import { makeTerrain } from '../world/terrain'
import { makeForest } from '../world/forest'
import { makeRange } from '../world/range'
import { Geometry, blaze, brass, type Vec } from '../world/geometry'
import { encounterMeshes, encounterPoses } from '../world/encounters'
import { chapterOf, originZ, pointFor, rangeCenter } from '../game/journey'
import { riverSurface, timberTerrain, riverZ } from '../world/timber'
import { wolfLookAt } from '../game/river.ts'
import { makeWaymarks } from '../world/waymarks'
import {
  type Expedition,
  type Point,
  bearing,
  wrap,
  forward,
  height,
  camp,
  tent,
  wreck,
  wood,
  cargo,
  medicine,
  clamp,
  distance,
} from '../game/expedition'

export const models = ['mara', 'kite', 'wreck', 'case', 'shelter', 'firewood', 'firepit'] as const
type Key = (typeof models)[number]
export const textures = [
  'range',
  'ice',
  'summit',
  'face',
  'coat',
  'spruce',
  'bough',
  'wear',
  'sedge',
  'mask',
] as const
export type Resources = { models: Record<Key, ArrayBuffer> } & Record<
  (typeof textures)[number],
  TexImageSource
>
// The shadow map occupies unit 2. The mirror and portrait passes use 9 through 11.
const imageUnits: Record<(typeof textures)[number], number> = {
  range: 0,
  ice: 1,
  summit: 3,
  face: 4,
  coat: 5,
  spruce: 6,
  bough: 7,
  wear: 8,
  sedge: 12,
  mask: 13,
}

type GL = WebGL2RenderingContext
class Program {
  id: WebGLProgram
  uniforms = new Map<string, WebGLUniformLocation | null>()
  constructor(
    private gl: GL,
    vertex: string,
    frag: string,
  ) {
    const pid = (this.id = gl.createProgram()!)
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, frag],
    ] as const) {
      const stage = gl.createShader(type)!
      gl.shaderSource(stage, src)
      gl.compileShader(stage)
      if (!gl.getShaderParameter(stage, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(stage)!)
      gl.attachShader(pid, stage)
      gl.deleteShader(stage)
    }
    gl.linkProgram(pid)
    if (!gl.getProgramParameter(pid, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pid)!)
  }
  use() {
    this.gl.useProgram(this.id)
  }
  u(name: string) {
    if (!this.uniforms.has(name)) this.uniforms.set(name, this.gl.getUniformLocation(this.id, name))
    return this.uniforms.get(name)!
  }
  mat(name: string, v: mat4) {
    this.gl.uniformMatrix4fv(this.u(name), false, v as Float32Array)
  }
  int(name: string, v: number) {
    this.gl.uniform1i(this.u(name), v)
  }
  f(name: string, v: number) {
    this.gl.uniform1f(this.u(name), v)
  }
  xyz(name: string, x: number, y: number, z: number) {
    this.gl.uniform3f(this.u(name), x, y, z)
  }
}
class StaticMesh {
  vao: WebGLVertexArrayObject
  count: number
  private buffer: WebGLBuffer
  constructor(
    private gl: GL,
    data: Float32Array,
  ) {
    this.vao = gl.createVertexArray()!
    gl.bindVertexArray(this.vao)
    this.buffer = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12)
    }
    this.count = data.length / 9
    gl.bindVertexArray(null)
  }
  replace(data: Float32Array, dynamic = false) {
    const gl = this.gl
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, data, dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW)
    this.count = data.length / 9
  }

  draw(p: Program, transform?: mat4) {
    if (!this.count) return
    p.int('skinned', 0)
    p.int('material', 0)
    p.mat('model', transform ?? identity)
    this.gl.uniform4f(p.u('base'), 1, 1, 1, 1)
    p.f('rough', 0.92)
    this.gl.bindVertexArray(this.vao)
    this.gl.drawArrays(this.gl.TRIANGLES, 0, this.count)
  }
}
const identity = mat4.create()

function place(pos: Point, yaw = 0, offset = 0, scale = 1) {
  const root = mat4.fromTranslation(mat4.create(), [pos.x, height(pos.x, pos.z) + offset, pos.z])
  mat4.rotateY(root, root, yaw)
  if (scale !== 1) mat4.scale(root, root, [scale, scale, scale])
  return root
}
const sunDirections: [number, number, number][] = [
  [0.788, 0.38, -0.485],
  [0.335, 0.309, -0.89],
  [-0.572, 0.631, -0.523],
  [-0.78, 0.52, -0.349],
  [-0.886, 0.263, -0.381],
  [0.267, 0.21, -0.941],
]

function fireSite(game: Expedition) {
  if (game.stage === 22) return { x: -1.3, z: -340 }
  if (game.stage >= 26 && game.stage <= 28) return pointFor(26)
  if (game.stage >= 39) return { x: -5.6, z: -861 }
  return camp
}

function flameLevel(game: Expedition) {
  if (game.stage < 11) return game.fire
  if (game.stage === 22 || game.stage === 27 || game.stage === 28) return 1
  if (game.stage === 40 && game.state.journey.ending !== 'silence')
    return game.state.journey.signal === 'smoke' ? 1.35 : 0.68
  return 0
}

export function weather(game: Expedition) {
  const s = game.state
  if (game.stage >= 17) {
    const chapter = chapterOf(game.stage)
    const progress = clamp((originZ(chapter) - s.mara.z) / 99)
    const heat = flameLevel(game) * clamp(1 - distance(s.mara, fireSite(game)) / 9)
    const gust = 0.5 + 0.31 * Math.sin(s.time * 0.49) + 0.19 * Math.cos(s.time * 0.83)
    if (chapter === 3) return { storm: 0.115 + progress * 0.38, dusk: 0.1 + progress * 0.35, heat }
    if (chapter === 4) {
      const storm = 0.79 + 0.19 * gust - heat * 0.23 - 0.15 * clamp((progress - 0.84) / 0.16)
      return { storm, dusk: 0.102 + 0.14 * progress, heat }
    }
    if (chapter === 5)
      return { storm: 0.43 - progress * 0.24 + 0.12 * gust, dusk: 0.58 + 0.09 * progress, heat }
    if (s.journey.ending === 'silence') return { storm: 1, dusk: 0.38, heat: 0 }
    const breaks = clamp((progress - 0.52) / 0.48)
    const wind = s.journey.window === 'push' ? 0.65 : 0.38
    return {
      storm: 0.055 + (wind + 0.087 * gust) * (1 - breaks),
      dusk: 0.31 * (1 - progress),
      heat,
    }
  }
  if (game.stage >= 11) {
    const ridge = clamp((-s.mara.z - 170) / 28)
    const storm = 0.092 + 0.115 * ridge
    return { storm, dusk: 0.018 + ridge * 0.045, heat: 0 }
  }
  const storm = clamp(0.025 + (-s.mara.z - 12) / 75, 0, 0.86) * (game.isLit ? 0.23 : 1)
  const dusk =
    game.mode === 'ending'
      ? clamp(0.8 - game.elapsed * 0.045, 0.08, 0.8)
      : clamp((-s.mara.z - 38) * 0.012 + (game.isLit ? 0.24 : 0), 0, 0.88)
  const heat = game.fire * clamp(1 - distance(s.mara, camp) / 9)
  return { storm, dusk, heat }
}
// Pair a color target with a sampleable 24-bit depth texture.
function renderTarget(gl: GL, width: number, height: number, unit: number) {
  const frame = gl.createFramebuffer()!
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
  gl.activeTexture(gl.TEXTURE0 + unit)
  function attach(depth: boolean) {
    const buffer = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, buffer)
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      depth ? gl.DEPTH_COMPONENT24 : gl.RGBA,
      width,
      height,
      0,
      depth ? gl.DEPTH_COMPONENT : gl.RGBA,
      depth ? gl.UNSIGNED_INT : gl.UNSIGNED_BYTE,
      null,
    )
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, k, depth ? gl.NEAREST : gl.LINEAR)
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      depth ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      buffer,
      0,
    )
    return buffer
  }
  const depth = attach(true),
    color = attach(false)
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  gl.activeTexture(gl.TEXTURE0 + unit)
  gl.bindTexture(gl.TEXTURE_2D, color)
  if (unit === 10) {
    gl.activeTexture(gl.TEXTURE0 + 11)
    gl.bindTexture(gl.TEXTURE_2D, depth)
  }
  return { frame, depth, color, width, height, ok }
}
export class Renderer {
  private objects: Record<Key, Model>
  private solid: Program
  private depth: Program
  private sky: Program
  private fx: Program
  private ground: StaticMesh
  private forest: StaticMesh
  private trees: StaticMesh
  private branches: StaticMesh
  private grass: StaticMesh
  private foliage: Program
  private canopy: Program
  private mirror: ReturnType<typeof renderTarget>
  private focus?: ReturnType<typeof renderTarget>
  private lens: Program
  private shadow: WebGLFramebuffer
  private shadowSize: number
  private chapter = 1
  private crouch = 0
  private poseTime = -Infinity
  private river?: StaticMesh
  private siteDetail?: StaticMesh
  private landmarks?: StaticMesh
  private tether?: StaticMesh
  private encounterSources?: ReturnType<typeof encounterMeshes>
  private encounterCache = new Map<string, StaticMesh>()
  private wolf?: Model
  private wolfStart?: number
  private retreat?: number
  private markBuffer: WebGLBuffer
  private marks: WebGLVertexArrayObject
  private trail = new Float32Array(26 * 6 * 9)
  private lastMark: Point | undefined
  constructor(
    private gl: GL,
    res: Resources,
    low = false,
  ) {
    this.objects = Object.fromEntries(
      models.map((key) => [key, new Model(gl, res.models[key])]),
    ) as Record<Key, Model>
    this.solid = new Program(gl, shader.meshVertex, shader.surface)
    this.depth = new Program(gl, shader.meshVertex, shader.shadowFragment)
    this.sky = new Program(gl, shader.fullVertex, shader.background)
    this.fx = new Program(gl, shader.fleckVertex, shader.fleckFragment)
    this.ground = new StaticMesh(gl, makeTerrain())
    const forest = makeForest()
    this.forest = new StaticMesh(gl, forest.solid)
    this.grass = new StaticMesh(gl, forest.grass)
    this.trees = new StaticMesh(gl, forest.treeline)
    this.branches = new StaticMesh(gl, forest.branches)
    this.foliage = new Program(gl, shader.leafVertex, shader.leafFragment)
    this.canopy = new Program(gl, shader.leafVertex, shader.canopyFragment)
    this.mirror = renderTarget(gl, low ? 480 : 960, low ? 270 : 540, 9)
    this.lens = new Program(gl, shader.fullVertex, shader.lensFragment)
    this.marks = gl.createVertexArray()!
    gl.bindVertexArray(this.marks)
    this.markBuffer = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, this.markBuffer)
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12)
    }
    gl.bindVertexArray(null)
    for (const key of textures) {
      const image = res[key]
      const wrapMode = ['ice', 'wear', 'range', 'summit'].includes(key)
        ? gl.MIRRORED_REPEAT
        : gl.CLAMP_TO_EDGE
      gl.activeTexture(gl.TEXTURE0 + imageUnits[key])
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapMode)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapMode)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.generateMipmap(gl.TEXTURE_2D)
    }
    this.shadowSize = low ? 1024 : 2048
    gl.activeTexture(gl.TEXTURE2)
    const tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.DEPTH_COMPONENT24,
      this.shadowSize,
      this.shadowSize,
      0,
      gl.DEPTH_COMPONENT,
      gl.UNSIGNED_INT,
      null,
    )
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    this.shadow = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0)
    gl.drawBuffers([gl.NONE])
    gl.readBuffer(gl.NONE)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw new Error(
        'The graphics device could not create the shadow map. Select Performance and reload.',
      )
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }
  // Refill the same geometry buffers at chapter boundaries. Only the current
  // landscape and the encounters met so far reside on the graphics device.
  private switchValley(chapter: number, low: boolean) {
    this.chapter = chapter
    const timber = chapter === 2
    const range = chapter > 2 ? makeRange(chapter, low) : undefined
    this.ground.replace(range?.ground ?? (timber ? timberTerrain() : makeTerrain()))
    const forest = range ?? makeForest(timber, low)
    this.forest.replace(forest.solid)
    this.grass.replace(forest.grass)
    this.trees.replace(forest.treeline)
    this.branches.replace(forest.branches)
    this.lastMark = undefined
    if (timber) {
      this.river ??= new StaticMesh(this.gl, riverSurface())
      this.wolf ??= new Model(this.gl, this.objects.kite)
    }
    if (chapter > 1) {
      const site = range ?? makeWaymarks()
      if (this.landmarks) this.landmarks.replace(site.landmarks)
      else this.landmarks = new StaticMesh(this.gl, site.landmarks)
      const detail = 'fruit' in site ? site.fruit : site.rescue
      if (detail) {
        if (this.siteDetail) this.siteDetail.replace(detail)
        else this.siteDetail = new StaticMesh(this.gl, detail)
      }
    }
  }

  private encounters(game: Expedition, t: number) {
    const actors = encounterPoses(game, t)
    return actors.map(({ key, matrix }) => {
      let mesh = this.encounterCache.get(key)
      if (!mesh) {
        this.encounterSources ??= encounterMeshes()
        mesh = new StaticMesh(this.gl, this.encounterSources[key])
        this.encounterCache.set(key, mesh)
      }
      return { key, mesh, matrix }
    })
  }

  private updateTether(actor: Model, transform: mat4, chapter: number) {
    const left = actor.attachment('Hand.L', transform, [0, -0.081, 0.014])
    const right = actor.attachment('Hand.R', transform, [0, -0.081, 0.014])
    const tie = actor.attachment('Pelvis', transform, [-0.124, 0.055, 0.114])
    if (!left || !right || !tie) return
    const z = originZ(chapter) - (chapter === 3 ? 30 : 31.13)
    const x = rangeCenter(z) - (chapter === 3 ? 1.95 : 2.28)
    const knot: Vec = [x, height(x, z) + 1.032, z]
    const rope = new Geometry()
    const color = chapter === 3 ? brass : blaze
    rope.line(knot, right, 0.018, color, 0.087)
    rope.line(right, left, 0.018, color, 0.037, 4)
    rope.line(left, tie, 0.018, color, 0.147, 6)
    const mesh = rope.finish()
    if (this.tether) this.tether.replace(mesh, true)
    else this.tether = new StaticMesh(this.gl, mesh)
    return this.tether
  }

  private wolfPose(game: Expedition, t: number) {
    if (
      game.stage < 15 ||
      game.stage > 16 ||
      !this.wolf ||
      (this.wolfStart !== undefined && t < this.wolfStart)
    ) {
      this.wolfStart = undefined
      this.retreat = undefined
      return
    }
    if (game.stage === 15) {
      this.wolfStart ??= t
      this.retreat = undefined
    }
    if (this.wolfStart === undefined) return
    if (game.stage === 16) this.retreat ??= t
    const leave = this.retreat === undefined ? 0 : t - this.retreat
    if (leave > 5) return
    const age = (this.retreat ?? t) - this.wolfStart
    const u = Math.min(1, age / 9)
    const x = wolfLookAt.x + (1 - u) * 8.9 - Math.max(0, leave - 0.54) * 3.6
    const z = wolfLookAt.z - (1 - u) * 1.56 - leave * 1.9
    const turn = clamp((age - 8.5) / 0.92)
    const idle = age >= 9
    const facing = -1.416 + turn * 1.45 + Math.sin(t * 0.734) * 0.03
    const yaw = facing + (-2.1 - facing) * clamp(leave / 0.52)
    const action = leave > 0.35 ? 'Trot' : idle ? 'Idle' : 'Walk'
    const phase =
      action === 'Idle'
        ? t
        : (action === 'Trot' ? leave * 2.65 : age * 1.32) * this.wolf.duration(action)
    this.wolf.pose(action, phase, t, {
      orient: idle ? 1 : 0.4,
      closeJaw: 1,
      ears: 0.32,
      blink: 0,
      tilt: 0,
      headYaw: idle ? 0.21 * Math.sin(t * 1.49) : -0.42,
      headPitch: -0.15,
      horizontal: 0,
      elevation: 0,
    })
    const root = place({ x, z }, yaw)
    mat4.scale(root, root, [1.04, 1.22, 1.19])
    return root
  }

  render(
    game: Expedition,
    t: number,
    low = false,
    quiet = false,
    viewer?: SceneViewer,
    conversation = false,
  ) {
    const chapter = chapterOf(game.stage)
    if (chapter !== this.chapter) this.switchValley(chapter, low)
    const gl = this.gl,
      w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight
    const crouching = game.mode === 'play' && game.crouched && !game.interaction
    const elapsed = t - this.poseTime
    const blend = elapsed >= 0 ? clamp(elapsed * 8) : 1
    this.crouch += (Number(crouching) - this.crouch) * blend
    this.poseTime = t
    const view = camera(game, w / h, quiet, viewer, this.crouch, conversation)
    const { state: s } = game,
      p = s.mara,
      d = s.dog
    const { storm, dusk } = weather(game)
    const hearth = fireSite(game)
    const flame = flameLevel(game)
    const vp = view.viewProjection
    const sun = sunDirections[chapter - 1]
    const shadowVP = mat4.ortho(mat4.create(), -21, 21, -21, 21, 1, 110)
    const focus = forward(p, s.yaw, 6)
    const shadowBase = height(p.x, p.z)
    const lightView = mat4.lookAt(
      mat4.create(),
      [focus.x + sun[0] * 53, shadowBase + 53 * sun[1], focus.z + sun[2] * 53],
      [focus.x, shadowBase, focus.z],
      [0, 1, 0],
    )
    mat4.multiply(shadowVP, shadowVP, lightView)
    const configure = (u: Program) => {
      u.use()
      u.xyz('eye', ...view.eye)
      u.xyz('light', ...sun)
      u.f('time', t)
      u.int('chapter', chapter)
      u.f('storm', storm)
      u.f('dusk', dusk)
      u.int('mountain', imageUnits.range)
      u.int('summit', imageUnits.summit)
      u.mat('viewProjection', vp)
    }
    const actor = this.objects.mara,
      dog = this.objects.kite
    const walking = game.speed > 0.16 && game.mode === 'play'
    const running = game.speed > 2.38
    const shot = game.mode === 'play' ? game.interaction : null
    const obstacle = shot && (shot.stage === 18 || shot.stage === 36)
    let facing = s.heading
    if (shot) {
      const ease = clamp(Math.min(shot.elapsed, 2.2 - shot.elapsed) * 3.7)
      facing = shot.from + wrap(bearing(p, shot.pos) - shot.from) * ease
    }
    const ending = game.mode === 'ending' ? s.journey.ending : ''
    const strain = ending === 'coat' || ending === 'silence' ? clamp(game.elapsed / 2.6) : 0
    const crouch = Math.max(this.crouch, strain * (ending === 'silence' ? 1 : 0.34))
    if (shot && !obstacle) actor.pose('Crouch', Math.min(shot.elapsed, 2.195), t)
    else {
      const action = walking && !obstacle ? (running ? 'Run' : 'Walk') : 'Idle'
      const wade = chapter === 2 && s.route === 'ford' ? clamp(4.72 - Math.abs(p.z - riverZ)) : 0
      const step = obstacle ? Math.sin(Math.PI * clamp(shot.elapsed / 2.2)) ** 2 : 0
      const movement =
        crouch > 0.001 || wade || step
          ? {
              crouch,
              wade,
              strain,
              phase: walking ? game.walkCycle : 0,
              vault: shot?.stage === 18 ? step : 0,
              climb: shot?.stage === 36 ? step : 0,
            }
          : undefined
      actor.pose(
        action,
        action === 'Idle' ? t : game.walkCycle * actor.duration(action),
        t,
        undefined,
        movement,
      )
    }
    const action = game.dogAction
    const sample =
      action === 'Bark'
        ? 1 - game.bark
        : action === 'Walk' || action === 'Trot'
          ? game.dogCycle * dog.duration(action)
          : t
    dog.pose(action, sample, t, attention(t, action, game, view.eye, viewer))
    const actorRoot = place(p, Math.PI - facing)
    const rope = obstacle ? this.updateTether(actor, actorRoot, chapter) : undefined
    const list: [Key, mat4][] = [
      ['mara', actorRoot],
      ['kite', place(d, Math.PI - s.dogHeading)],
    ]
    if (distance(p, wreck) < 78) list.push(['wreck', place(wreck, -wreck.yaw, -0.018)])
    const reaching = shot && shot.elapsed < 1.13 ? shot.stage : -1
    if (game.stage < 2 || reaching === 1) list.push(['case', place(cargo, 0.56)])
    if (game.stage < 5 || reaching === 4) list.push(['case', place(medicine, -0.7)])
    if (chapter === 1 && game.stage >= 9 && reaching !== 8)
      list.push(['shelter', place(tent, -0.23, -0.09)])
    if (game.stage >= 26 && game.stage <= 28 && reaching !== 25)
      list.push(['shelter', place({ x: -5.95, z: -467.3 }, -0.24, -0.08)])
    if (distance(p, hearth) < 75) list.push(['firepit', place(hearth, 0, -0.04)])
    if (game.stage < 8 || reaching === 7)
      wood.forEach((pos, i) => {
        if (
          (!s.wood.includes(i) && i !== game.carrying && distance(pos, p) < 67) ||
          (reaching === 7 && i === shot?.woodIndex)
        )
          list.push(['firewood', place(pos, i * 1.9)])
      })
    if (game.carrying >= 0)
      list.push(['firewood', place(forward(d, s.dogHeading, 0.64), -s.dogHeading, 0.51, 0.46)])
    const wolf = this.wolfPose(game, t)
    const actors = chapter > 2 ? this.encounters(game, t) : []
    const draw = (prog: Program) => {
      for (const [key, root] of list) this.objects[key].draw(prog.id, root)
      if (wolf) {
        prog.int('wild', 1)
        this.wolf!.draw(prog.id, wolf, true)
        prog.int('wild', 0)
      }
      if (chapter > 1) {
        prog.int('kind', 5)
        this.landmarks!.draw(prog)
        rope?.draw(prog)
        if (
          game.stage === 11 ||
          reaching === 11 ||
          (game.stage === 40 && s.journey.ending !== 'silence')
        )
          this.siteDetail?.draw(prog)
        if (actors.length) {
          prog.int('kind', 6)
          for (const { mesh, matrix } of actors) mesh.draw(prog, matrix)
        }
        prog.int('kind', 0)
      }
    }
    const leaves = (prog: Program, projection: mat4, shadowPass = false) => {
      configure(prog)
      prog.mat('viewProjection', projection)
      prog.int('branches', 1)
      prog.int('needles', imageUnits.bough)
      this.branches.draw(prog)
      prog.int('branches', 2)
      prog.int('needles', imageUnits.sedge)
      this.grass.draw(prog)
      if (!shadowPass) {
        prog.int('branches', 0)
        prog.int('needles', imageUnits.spruce)
        this.trees.draw(prog)
      }
    }
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow)
    gl.viewport(0, 0, this.shadowSize, this.shadowSize)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    this.depth.use()
    this.depth.mat('viewProjection', shadowVP)
    draw(this.depth)
    if (!low && (p.z < -42 || Math.abs(p.x) > 13 || p.z > 2)) {
      this.forest.draw(this.depth)
      leaves(this.canopy, shadowVP, true)
    }
    const u = this.solid
    configure(u)
    gl.uniform2f(u.u('size'), w, h)
    u.mat('shadowVP', shadowVP)
    u.int('depthMap', 2)
    u.int('iceTex', imageUnits.ice)
    u.f('texel', 1 / this.shadowSize)
    u.xyz('wreckPos', wreck.x, 0, wreck.z)
    u.xyz('firePos', hearth.x, height(hearth.x, hearth.z) + 0.76, hearth.z)
    u.f('flame', flame)
    gl.uniform4f(u.u('actors'), p.x, p.z, d.x, d.z)
    if (chapter > 2) {
      let index = 0
      for (const { key, matrix } of actors) {
        const falloff = key.endsWith('Coat')
          ? 3.15
          : key === 'bear' || key === 'moose'
            ? 1.98
            : key === 'fox'
              ? 4.69
              : 0
        if (falloff) u.xyz(`contacts[${index++}]`, matrix[12], matrix[14], falloff)
        if (index === 3) break
      }
      while (index < 3) u.xyz(`contacts[${index++}]`, 0, 0, 0)
    }

    u.int('faceTex', imageUnits.face)
    u.int('coatTex', imageUnits.coat)
    u.int('maskTex', imageUnits.mask)
    u.int('wearTex', imageUnits.wear)
    const mirror = this.mirror
    const reflect = !low && mirror.ok && (p.z > -60 || (chapter === 2 && Math.abs(p.z - riverZ) < 17))
    if (reflect) {
      // Keep the reflection texture out of the material sampler set while drawing into it.
      gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.frame)
      gl.viewport(0, 0, mirror.width, mirror.height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      const reflected = mat4.scale(mat4.create(), vp, [1, -1, 1])
      u.mat('viewProjection', reflected)
      u.xyz('eye', view.eye[0], -view.eye[1], view.eye[2])
      u.int('kind', 0)
      u.int('iceMirror', 0)
      u.int('mirrored', 1)
      gl.uniform2f(u.u('size'), mirror.width, mirror.height)
      draw(u)
      this.forest.draw(u)
      leaves(this.foliage, reflected)
    }
    // The optical pass is reserved for the two close-ups. Gameplay keeps native MSAA.
    const portrait = view.focusDistance > 0
    if (portrait && (!this.focus || this.focus.width !== w || this.focus.height !== h)) {
      if (this.focus) {
        gl.deleteTexture(this.focus.color)
        gl.deleteTexture(this.focus.depth)
        gl.deleteFramebuffer(this.focus.frame)
      }
      this.focus = renderTarget(gl, w, h, 10)
    }
    const focusTarget = portrait && this.focus?.ok ? this.focus : null
    gl.bindFramebuffer(gl.FRAMEBUFFER, focusTarget?.frame ?? null)
    gl.viewport(0, 0, w, h)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.bindVertexArray(null)
    configure(this.sky)
    this.sky.mat('inverseVP', mat4.invert(mat4.create(), vp)!)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    configure(u)
    gl.uniform2f(u.u('size'), w, h)
    u.int('mirrored', 0)
    u.int('hasReflection', reflect ? 1 : 0)
    u.int('iceMirror', 9)
    u.int('kind', 1)
    this.ground.draw(u)
    u.int('kind', 2)
    this.forest.draw(u)
    if (chapter === 2) {
      u.int('kind', 4)
      this.river!.draw(u)
    }
    u.int('kind', 0)
    const steps = game.footprints
    if (steps.length) {
      gl.bindVertexArray(this.marks)
      if (steps.at(-1) !== this.lastMark) {
        this.lastMark = steps.at(-1)
        let i = 0
        for (const step of steps)
          for (const [x, z] of [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [-1, 1],
            [1, -1],
            [1, 1],
          ]) {
            const point = forward(step, step.yaw, z * 0.137, x * 0.057)
            this.trail.set(
              [
                point.x,
                height(point.x, point.z) + 0.021,
                point.z,
                0,
                1,
                0,
                0.5 + 0.5 * x,
                0.5 + 0.5 * z,
                0,
              ],
              i,
            )
            i += 9
          }
        gl.bindBuffer(gl.ARRAY_BUFFER, this.markBuffer)
        gl.bufferData(gl.ARRAY_BUFFER, this.trail, gl.DYNAMIC_DRAW)
      }
      u.int('kind', 3)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.DST_COLOR, gl.ZERO)
      gl.drawArrays(gl.TRIANGLES, 0, steps.length * 6)
      gl.disable(gl.BLEND)
      u.int('kind', 0)
    }
    draw(u)
    leaves(this.foliage, vp)
    gl.bindVertexArray(null)
    configure(this.fx)
    this.fx.int('turbulence', imageUnits.ice)
    this.fx.f('screen', (0.5 * h) / Math.tan(view.fov / 2))
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.depthMask(false)
    const dust = (kind: number, n: number, pos: Point, y: number) => {
      this.fx.int('style', kind)
      this.fx.xyz('source', pos.x, height(pos.x, pos.z) + y, pos.z)
      gl.drawArrays(gl.POINTS, 0, n)
    }
    if (chapter === 1) dust(1, 65, { x: -2.8, z: -11.7 }, 1.04)
    dust(0, Math.round((low ? 740 : 1520) * (1 + storm * 3)), p, 0)
    if (!shot) dust(5, 16, forward(p, s.heading, 0.21), 1.52 - 0.34 * crouch)
    dust(5, 9, forward(d, s.dogHeading, 0.65), 0.71)
    if (flame > 0 && reaching !== 9) {
      dust(flame > 1 ? 1 : 4, flame > 1 ? 104 : 58, hearth, 0.56)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE)
      dust(2, 125, hearth, 0.23)
      dust(3, 36, hearth, 0.31)
    }
    gl.depthMask(true)
    gl.disable(gl.BLEND)
    if (focusTarget) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.disable(gl.DEPTH_TEST)
      this.lens.use()
      this.lens.int('frameTexture', 10)
      this.lens.int('depthTexture', 11)
      this.lens.f('focalDistance', view.focusDistance)
      this.lens.f('strength', low ? 0.009 : 0.013)
      gl.uniform2f(this.lens.u('size'), w, h)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.enable(gl.DEPTH_TEST)
    }
    return view
  }
}
