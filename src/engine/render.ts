import { mat4 } from 'gl-matrix'
import { Model } from './model'
import * as shader from './shaders'
import { camera } from './camera'
import { makeTerrain } from '../world/terrain'
import { makeForest } from '../world/forest'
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
export type Resources = { models: Record<Key, ArrayBuffer>; ice: TexImageSource; range: TexImageSource }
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
  constructor(
    private gl: GL,
    data: Float32Array,
  ) {
    this.vao = gl.createVertexArray()!
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12)
    }
    this.count = data.length / 9
    gl.bindVertexArray(null)
  }
  draw(p: Program) {
    p.int('skinned', 0)
    p.mat('model', mat4.create())
    this.gl.uniform4f(p.u('base'), 1, 1, 1, 1)
    p.f('rough', 0.92)
    this.gl.bindVertexArray(this.vao)
    this.gl.drawArrays(this.gl.TRIANGLES, 0, this.count)
  }
}
function place(pos: Point, yaw = 0, offset = 0, scale = 1) {
  const root = mat4.fromTranslation(mat4.create(), [pos.x, height(pos.x, pos.z) + offset, pos.z])
  mat4.rotateY(root, root, yaw)
  if (scale !== 1) mat4.scale(root, root, [scale, scale, scale])
  return root
}
export function weather(game: Expedition) {
  const s = game.state
  const storm = clamp(0.025 + (-s.mara.z - 12) / 75, 0, 0.86) * (game.isLit ? 0.23 : 1)
  const dusk =
    game.mode === 'ending'
      ? clamp(0.8 - game.elapsed * 0.045, 0.08, 0.8)
      : clamp((-s.mara.z - 38) * 0.012 + (game.isLit ? 0.24 : 0), 0, 0.88)
  const heat = game.fire * clamp(1 - distance(s.mara, camp) / 9)
  return { storm, dusk, heat }
}
export class Renderer {
  private objects: Record<Key, Model>
  private solid: Program
  private depth: Program
  private sky: Program
  private fx: Program
  private ground: StaticMesh
  private forest: StaticMesh
  private shadow: WebGLFramebuffer
  private shadowSize: number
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
    this.forest = new StaticMesh(gl, makeForest())
    this.marks = gl.createVertexArray()!
    gl.bindVertexArray(this.marks)
    this.markBuffer = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, this.markBuffer)
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12)
    }
    gl.bindVertexArray(null)
    for (const [idx, image] of [res.range, res.ice].entries()) {
      gl.activeTexture(gl.TEXTURE0 + idx)
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT)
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
  render(game: Expedition, t: number, low = false, quiet = false) {
    const gl = this.gl,
      w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight
    const view = camera(game, w / h, quiet)
    const { state: s } = game,
      p = s.mara,
      d = s.dog
    let { storm, dusk } = weather(game)
    const vp = view.viewProjection
    const sun: [number, number, number] = [0.788, 0.38, -0.485]
    const shadowVP = mat4.ortho(mat4.create(), -21, 21, -21, 21, 1, 110)
    const focus = forward(p, s.yaw, 6)
    const lightView = mat4.lookAt(
      mat4.create(),
      [focus.x + sun[0] * 53, 53 * sun[1], focus.z + sun[2] * 53],
      [focus.x, 0, focus.z],
      [0, 1, 0],
    )
    mat4.multiply(shadowVP, shadowVP, lightView)
    const configure = (u: Program) => {
      u.use()
      u.xyz('eye', ...view.eye)
      u.xyz('light', ...sun)
      u.f('time', t)
      u.f('storm', storm)
      u.f('dusk', dusk)
      u.int('mountain', 0)
      u.mat('viewProjection', vp)
    }
    const actor = this.objects.mara,
      dog = this.objects.kite
    const walking = game.speed > 0.16 && game.mode === 'play'
    const running = game.speed > 2.38
    const shot = game.mode === 'play' ? game.interaction : null
    let facing = s.heading
    if (shot) {
      const ease = clamp(Math.min(shot.elapsed, 2.2 - shot.elapsed) * 3.7)
      facing = shot.from + wrap(bearing(p, shot.pos) - shot.from) * ease
      actor.pose('Crouch', Math.min(shot.elapsed, 2.195))
    } else
      actor.pose(
        walking ? (running ? 'Run' : 'Walk') : 'Idle',
        walking ? game.walkCycle * actor.duration(running ? 'Run' : 'Walk') : t,
      )
    const trotting = game.dogSpeed > 0.16 && game.mode === 'play'
    const action =
      game.bark > 0
        ? 'Bark'
        : trotting
          ? game.dogSpeed > 1
            ? 'Trot'
            : 'Walk'
          : s.command === 'Track'
            ? 'Scent'
            : 'Idle'
    dog.pose(
      action,
      game.bark > 0 ? 1 - game.bark : trotting ? game.dogCycle * (action === 'Walk' ? 1.65 : 0.47) : t,
    )
    const list: [Key, mat4][] = [
      ['mara', place(p, Math.PI - facing)],
      ['kite', place(d, Math.PI - s.dogHeading)],
    ]
    if (distance(p, wreck) < 78) list.push(['wreck', place(wreck, -wreck.yaw, -0.018)])
    const reaching = shot && shot.elapsed < 1.13 ? shot.stage : -1
    if (game.stage < 2 || reaching === 1) list.push(['case', place(cargo, 0.56)])
    if (game.stage < 5 || reaching === 4) list.push(['case', place(medicine, -0.7)])
    if (game.stage >= 9 && reaching !== 8) list.push(['shelter', place(tent, -0.23, -0.09)])
    if (distance(p, camp) < 75) list.push(['firepit', place(camp, 0, -0.04)])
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
    const draw = (prog: Program) => {
      for (const [key, root] of list) this.objects[key].draw(prog.id, root)
    }
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow)
    gl.viewport(0, 0, this.shadowSize, this.shadowSize)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    this.depth.use()
    this.depth.mat('viewProjection', shadowVP)
    draw(this.depth)
    if (!low && p.z < -42) this.forest.draw(this.depth)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, w, h)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.bindVertexArray(null)
    configure(this.sky)
    this.sky.mat('inverseVP', mat4.invert(mat4.create(), vp)!)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    const u = this.solid
    configure(u)
    gl.uniform2f(u.u('size'), w, h)
    u.mat('shadowVP', shadowVP)
    u.int('depthMap', 2)
    u.int('iceTex', 1)
    u.f('texel', 1 / this.shadowSize)
    u.xyz('wreckPos', wreck.x, 0, wreck.z)
    u.xyz('firePos', camp.x, height(camp.x, camp.z) + 0.76, camp.z)
    u.f('flame', game.fire)
    gl.uniform4f(u.u('actors'), p.x, p.z, d.x, d.z)
    u.int('kind', 1)
    this.ground.draw(u)
    u.int('kind', 0)
    this.forest.draw(u)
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
              [point.x, height(point.x, point.z) + 0.009, point.z, 0, 1, 0, 0.072, 0.125, 0.186],
              i,
            )
            i += 9
          }
        gl.bindBuffer(gl.ARRAY_BUFFER, this.markBuffer)
        gl.bufferData(gl.ARRAY_BUFFER, this.trail, gl.DYNAMIC_DRAW)
      }
      gl.drawArrays(gl.TRIANGLES, 0, steps.length * 6)
    }
    draw(u)
    gl.bindVertexArray(null)
    configure(this.fx)
    this.fx.f('screen', (0.5 * h) / Math.tan(view.fov / 2))
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.depthMask(false)
    const dust = (kind: number, n: number, pos: Point, y: number) => {
      this.fx.int('style', kind)
      this.fx.xyz('source', pos.x, height(pos.x, pos.z) + y, pos.z)
      gl.drawArrays(gl.POINTS, 0, n)
    }
    dust(1, 65, { x: -2.8, z: -11.7 }, 1.04)
    dust(0, Math.round((low ? 740 : 1520) * (1 + storm * 3)), p, 0)
    if (!shot) dust(5, 16, forward(p, s.heading, 0.21), 1.52)
    dust(5, 9, forward(d, s.dogHeading, 0.65), 0.71)
    if (game.fire > 0 && reaching !== 9) {
      dust(4, 58, camp, 0.56)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE)
      dust(2, 125, camp, 0.23)
      dust(3, 36, camp, 0.31)
    }
    gl.depthMask(true)
    gl.disable(gl.BLEND)
    return view
  }
}
