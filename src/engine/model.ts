import type { Attention } from '../game/attention'
import { mat4, quat, vec3 } from 'gl-matrix'

type ChannelPath = 'rotation' | 'translation' | 'scale'
type Layout = 'SCALAR' | 'VEC2' | 'VEC3' | 'VEC4' | 'MAT4'
interface Accessor {
  bufferView: number
  byteOffset?: number
  componentType: number
  normalized?: boolean
  count: number
  type: Layout
}
interface NodeInfo {
  name?: string
  children?: number[]
  translation?: number[]
  rotation?: number[]
  scale?: number[]
  matrix?: number[]
  mesh?: number
  skin?: number
}
interface Primitive {
  attributes: Record<string, number>
  indices?: number
  mode?: number
  material?: number
}
interface Animation {
  name: string
  samplers: { input: number; output: number; interpolation?: string }[]
  channels: { sampler: number; target: { node: number; path: ChannelPath } }[]
}
interface Document {
  scene?: number
  scenes: { nodes: number[] }[]
  nodes: NodeInfo[]
  bufferViews: { buffer: number; byteOffset?: number; byteLength: number; byteStride?: number }[]
  accessors: Accessor[]
  meshes: { primitives: Primitive[] }[]
  skins?: { joints: number[]; inverseBindMatrices?: number }[]
  animations?: Animation[]
  materials?: {
    name?: string
    pbrMetallicRoughness?: { baseColorFactor?: number[]; roughnessFactor?: number }
  }[]
}

const sizes: Record<Layout, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }
const semantics = ['POSITION', 'NORMAL', 'COLOR_0', 'JOINTS_0', 'WEIGHTS_0', 'TEXCOORD_0']
const surfaces: Record<string, number> = {
  Face: 1,
  Coat: 2,
  'Waxed canvas and nylon': 3,
  Hair: 4,
  Paint: 5,
  Steel: 6,
  Glass: 7,
  Matte: 8,
  Snow: 9,
  Hardware: 10,
  'Glazed details': 11,
  'Kite eyes': 12,
  'Nose and eyelids': 13,
  'Tongue and gums': 14,
  'Eye folds': 15,
  'Search canvas': 16,
}
const boneLimit = 52
const blendTime = 0.14

// The asset pipeline embeds mesh buffers and sampled animation tracks in a single GLB.
class Asset {
  readonly doc: Document
  private readonly binary: Uint8Array
  private readonly tracks = new Map<number, Float32Array>()

  constructor(data: ArrayBuffer) {
    const header = new DataView(data)
    const word = (i: number) => header.getUint32(i, true)
    if (
      data.byteLength < 28 ||
      word(0) !== 0x46546c67 ||
      word(4) !== 2 ||
      word(8) !== data.byteLength ||
      word(16) !== 0x4e4f534a
    ) {
      throw new Error('Expected a glTF 2 binary asset')
    }
    const length = word(12)
    const chunk = length + 20
    if (chunk + 8 > data.byteLength || word(chunk + 4) !== 0x004e4942) {
      throw new Error('GLB has no embedded binary chunk')
    }
    this.doc = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, length)))
    this.binary = new Uint8Array(data, chunk + 8, word(chunk))
  }

  bytes(index: number): Uint8Array {
    const view = this.doc.bufferViews[index]
    const offset = view.byteOffset ?? 0
    if (view.buffer !== 0 || offset < 0 || offset + view.byteLength > this.binary.length) {
      throw new Error('Invalid GLB buffer view')
    }
    return this.binary.subarray(offset, offset + view.byteLength)
  }

  floats(index: number): Float32Array {
    const existing = this.tracks.get(index)
    if (existing) return existing
    const a = this.doc.accessors[index]
    const view = this.doc.bufferViews[a.bufferView]
    const bytes = this.bytes(a.bufferView)
    const stride = sizes[a.type] * 4
    const offset = a.byteOffset ?? 0
    if (
      a.componentType !== 5126 ||
      (view.byteStride ?? stride) !== stride ||
      offset + a.count * stride > bytes.length
    ) {
      throw new Error('Expected packed float animation data')
    }
    // Keep only animation and bind data alive after vertex buffers reach the GPU.
    const values = new Float32Array(
      bytes.buffer,
      bytes.byteOffset + offset,
      a.count * sizes[a.type],
    ).slice()
    this.tracks.set(index, values)
    return values
  }
}

class Transform {
  readonly translation = vec3.create()
  readonly rotation = quat.create()
  readonly scale = vec3.fromValues(1, 1, 1)

  constructor(info?: NodeInfo) {
    if (info?.translation) vec3.copy(this.translation, info.translation)
    if (info?.rotation) quat.copy(this.rotation, info.rotation)
    if (info?.scale) vec3.copy(this.scale, info.scale)
  }

  copy(from: Transform): void {
    vec3.copy(this.translation, from.translation)
    quat.copy(this.rotation, from.rotation)
    vec3.copy(this.scale, from.scale)
  }

  blendFrom(source: Transform, t: number): void {
    vec3.lerp(this.translation, source.translation, this.translation, t)
    quat.slerp(this.rotation, source.rotation, this.rotation, t)
    vec3.lerp(this.scale, source.scale, this.scale, t)
  }
}

class SceneNode {
  readonly info: NodeInfo
  readonly rest: Transform
  readonly local: Transform
  readonly previous = new Transform()
  readonly world = mat4.create()
  parent?: SceneNode

  constructor(info: NodeInfo) {
    this.info = info
    this.rest = new Transform(info)
    this.local = new Transform(info)
  }

  update(): void {
    const { rotation, translation, scale } = this.local
    if (this.info.matrix) mat4.copy(this.world, this.info.matrix)
    else mat4.fromRotationTranslationScale(this.world, rotation, translation, scale)
    if (this.parent) mat4.multiply(this.world, this.parent.world, this.world)
  }
}

interface Channel {
  path: ChannelPath
  node: SceneNode
  time: Float32Array
  data: Float32Array
  step: boolean
}
interface Clip {
  duration: number
  channels: Channel[]
}
interface Skin {
  palette: Float32Array
  joints: { node: SceneNode; inverse: mat4; matrix: Float32Array }[]
}
interface Part {
  vao: WebGLVertexArrayObject
  mode: number
  count: number
  indices?: Accessor
  color: number[]
  material: number
  roughness: number
  vertexColor: boolean
  normals: boolean
}
interface Instance {
  node: SceneNode
  skin?: Skin
  parts: Part[]
}

interface Traversal {
  crouch: number
  wade: number
  vault: number
  climb: number
  phase: number
  strain: number
}

function uniformBindings(gl: WebGL2RenderingContext, program: WebGLProgram) {
  return {
    model: gl.getUniformLocation(program, 'model'),
    skinned: gl.getUniformLocation(program, 'skinned'),
    bones: gl.getUniformLocation(program, 'bones[0]'),
    base: gl.getUniformLocation(program, 'base'),
    material: gl.getUniformLocation(program, 'material'),
    rough: gl.getUniformLocation(program, 'rough'),
  }
}

export class Model {
  readonly clipNames: readonly string[]
  private readonly gl: WebGL2RenderingContext
  private readonly uniforms = new Map<WebGLProgram, ReturnType<typeof uniformBindings>>()
  private readonly nodes: SceneNode[] = []
  private readonly joints = new Map<string, SceneNode>()
  private readonly skins: Skin[] = []
  private readonly instances: Instance[] = []
  private readonly clips = new Map<string, Clip>()
  private readonly arrays: WebGLVertexArrayObject[] = []
  private readonly buffers = new Map<number, WebGLBuffer>()
  private readonly matrix = new Float32Array(16)
  private readonly nextRotation = quat.create()
  private active?: Clip
  private transitionStart = -Infinity

  constructor(gl: WebGL2RenderingContext, data: ArrayBuffer | Model) {
    this.gl = gl
    if (data instanceof Model) {
      if (gl !== data.gl) throw new Error('Cannot share a rig between graphics contexts')
      this.clipNames = data.clipNames
      this.shareRig(data)
      return
    }
    const asset = new Asset(data)
    const { doc } = asset
    const nodes = doc.nodes.map((info) => new SceneNode(info))
    const seen = new Set<number>()
    const visit = (id: number, parent?: SceneNode) => {
      if (seen.has(id)) throw new Error('GLB nodes must form a tree')
      seen.add(id)
      const node = nodes[id]
      node.parent = parent
      this.nodes.push(node)
      if (node.info.name) this.joints.set(node.info.name, node)
      for (const child of node.info.children ?? []) visit(child, node)
    }
    for (const id of doc.scenes[doc.scene ?? 0].nodes) visit(id)
    for (const skin of doc.skins ?? []) {
      if (skin.joints.length > boneLimit) throw new Error('Skin exceeds the shader joint limit')
      const palette = new Float32Array(16 * skin.joints.length)
      const inverse =
        skin.inverseBindMatrices === undefined ? null : asset.floats(skin.inverseBindMatrices)
      const joints = skin.joints.map((id, i) => ({
        node: nodes[id],
        inverse: inverse?.subarray(i * 16, i * 16 + 16) ?? mat4.create(),
        matrix: palette.subarray(i * 16, i * 16 + 16),
      }))
      this.skins.push({ palette, joints })
    }
    for (const animation of doc.animations ?? []) {
      const clip: Clip = { duration: 0, channels: [] }
      for (const { sampler, target } of animation.channels) {
        const source = animation.samplers[sampler]
        const time = asset.floats(source.input)
        const values = asset.floats(source.output)
        const width = target.path === 'rotation' ? 4 : 3
        if (
          time.length === 0 ||
          values.length !== width * time.length ||
          !['rotation', 'translation', 'scale'].includes(target.path) ||
          !['LINEAR', 'STEP'].includes(source.interpolation ?? 'LINEAR')
        ) {
          throw new Error('Unsupported animation track in ' + animation.name)
        }
        clip.duration = Math.max(clip.duration, time[time.length - 1])
        clip.channels.push({
          path: target.path,
          node: nodes[target.node],
          time,
          data: values,
          step: source.interpolation === 'STEP',
        })
      }
      this.clips.set(animation.name, clip)
    }
    this.clipNames = Array.from(this.clips.keys())
    this.updateWorld()
    try {
      const meshes = doc.meshes.map((mesh) => mesh.primitives.map((p) => this.upload(asset, p)))
      for (const node of this.nodes) {
        const { mesh, skin } = node.info
        if (mesh !== undefined) {
          this.instances.push({
            node,
            skin: skin === undefined ? undefined : this.skins[skin],
            parts: meshes[mesh],
          })
        }
      }
    } catch (error) {
      this.dispose()
      throw error
    } finally {
      gl.bindVertexArray(null)
      gl.bindBuffer(gl.ARRAY_BUFFER, null)
    }
  }

  // A second actor needs its own joint transforms. Meshes and sampled clips stay
  // on the owning model, which outlives the secondary pose in the same renderer.
  private shareRig(source: Model) {
    const nodes = new Map<SceneNode, SceneNode>()
    for (const original of source.nodes) {
      const node = new SceneNode(original.info)
      if (original.parent) node.parent = nodes.get(original.parent)
      nodes.set(original, node)
      this.nodes.push(node)
      if (node.info.name) this.joints.set(node.info.name, node)
    }
    const skins = new Map<Skin, Skin>()
    for (const original of source.skins) {
      const palette = new Float32Array(original.palette.length)
      const joints = original.joints.map(({ node, inverse }, i) => ({
        node: nodes.get(node)!,
        inverse,
        matrix: palette.subarray(16 * i, 16 * i + 16),
      }))
      const skin = { palette, joints }
      skins.set(original, skin)
      this.skins.push(skin)
    }
    for (const [name, clip] of source.clips) {
      const channels = clip.channels.map((track) => ({ ...track, node: nodes.get(track.node)! }))
      this.clips.set(name, { duration: clip.duration, channels })
    }
    for (const { node, skin, parts } of source.instances)
      this.instances.push({ node: nodes.get(node)!, skin: skin && skins.get(skin), parts })
    this.updateWorld()
  }

  private bind(asset: Asset, index: number, target: number): void {
    const gl = this.gl
    const existing = this.buffers.get(index)
    if (existing) {
      gl.bindBuffer(target, existing)
      return
    }
    const buffer = gl.createBuffer()
    if (!buffer) throw new Error('Cannot allocate mesh buffer')
    this.buffers.set(index, buffer)
    gl.bindBuffer(target, buffer)
    gl.bufferData(target, asset.bytes(index), gl.STATIC_DRAW)
  }

  private upload(asset: Asset, primitive: Primitive): Part {
    const { gl } = this
    const { doc } = asset
    const vao = gl.createVertexArray()
    if (!vao) throw new Error('Cannot allocate mesh vertex array')
    this.arrays.push(vao)
    gl.bindVertexArray(vao)
    const attrs = primitive.attributes
    semantics.forEach((name, location) => {
      if (attrs[name] === undefined) return
      const a = doc.accessors[attrs[name]]
      const view = doc.bufferViews[a.bufferView]
      this.bind(asset, a.bufferView, gl.ARRAY_BUFFER)
      gl.enableVertexAttribArray(location)
      gl.vertexAttribPointer(
        location,
        sizes[a.type],
        a.componentType,
        a.normalized ?? false,
        view.byteStride ?? 0,
        a.byteOffset ?? 0,
      )
    })
    const indices = primitive.indices === undefined ? undefined : doc.accessors[primitive.indices]
    if (indices) this.bind(asset, indices.bufferView, gl.ELEMENT_ARRAY_BUFFER)
    const material = primitive.material === undefined ? undefined : doc.materials?.[primitive.material]
    const pbr = material?.pbrMetallicRoughness
    return {
      vao,
      mode: primitive.mode ?? gl.TRIANGLES,
      indices,
      count: indices?.count ?? doc.accessors[attrs.POSITION].count,
      color: pbr?.baseColorFactor ?? [1, 1, 1, 1],
      material: surfaces[material?.name ?? ''] ?? 0,
      roughness: pbr?.roughnessFactor ?? 1,
      vertexColor: attrs.COLOR_0 !== undefined,
      normals: attrs.NORMAL !== undefined,
    }
  }

  private updateWorld(): void {
    for (const node of this.nodes) node.update()
    for (const skin of this.skins) {
      for (const joint of skin.joints) mat4.multiply(joint.matrix, joint.node.world, joint.inverse)
    }
  }

  duration(name: string): number {
    return this.clips.get(name)?.duration ?? 0
  }

  private sample(channel: Channel, seconds: number): void {
    const { time, data, node, path } = channel
    let low = 0
    let high = time.length - 1
    while (low < high) {
      const mid = (low + high + 1) >>> 1
      if (time[mid] > seconds) high = mid - 1
      else low = mid
    }
    const next = Math.min(low + 1, time.length - 1)
    const t =
      channel.step || low === next ? 0 : Math.max(0, (seconds - time[low]) / (time[next] - time[low]))
    if (path === 'rotation') {
      const a = low * 4
      const b = next * 4
      const out = node.local.rotation
      quat.set(out, data[a], data[a + 1], data[a + 2], data[a + 3])
      quat.set(this.nextRotation, data[b], data[b + 1], data[b + 2], data[b + 3])
      quat.slerp(out, out, this.nextRotation, t)
    } else {
      const out = node.local[path]
      for (let i = 0; i < 3; i++) {
        const a = data[low * 3 + i]
        out[i] = a + (data[next * 3 + i] - a) * t
      }
    }
  }

  private attend(focus: Attention) {
    const rotate = (joint: string, yaw: number, elevation: number, tilt = 0) => {
      const pose = this.joints.get(joint)?.local
      if (!pose) return
      const q = pose.rotation
      quat.rotateZ(q, q, yaw)
      quat.rotateX(q, q, -elevation)
      if (tilt) quat.rotateY(q, q, tilt)
    }
    // Dampen the authored idle glance while turning to a live sound.
    if (focus.orient > 0) {
      for (const name of ['Neck', 'Head']) {
        const part = this.joints.get(name)
        if (part) part.local.blendFrom(part.rest, 1 - 0.86 * focus.orient)
      }
    }
    rotate('Neck', focus.headYaw * 0.27, focus.headPitch * 0.23)
    rotate('Head', focus.headYaw * 0.73, focus.headPitch * 0.77, focus.tilt)
    for (const side of ['L', 'R']) {
      const sign = side === 'L' ? -1 : 1
      rotate('Eye.' + side, focus.horizontal - sign * 0.034, focus.elevation)
      if (focus.blink > 0) {
        const lid = this.joints.get('Lid.' + side)?.local.rotation
        if (lid) {
          const axis: vec3 = [0.81, sign * 0.583, 0.041]
          quat.setAxisAngle(this.nextRotation, axis, focus.blink * 0.806)
          quat.multiply(lid, lid, this.nextRotation)
        }
      }
      rotate('Ear.' + side, -sign * 0.16 * focus.ears, 0.115 * focus.ears)
    }
    if (focus.closeJaw > 0) {
      for (const name of ['Jaw', 'Tongue', 'TongueTip']) {
        const part = this.joints.get(name)
        if (!part) continue
        part.local.blendFrom(part.rest, 1 - focus.closeJaw * (name === 'Jaw' ? 0.944 : 0.997))
        if (name !== 'Jaw') part.local.translation[1] += 0.008 * focus.closeJaw
      }
    }
  }

  private traverse({ crouch, wade, vault, climb, phase, strain }: Traversal) {
    const pelvis = this.joints.get('Pelvis')?.local
    if (!pelvis) return
    const bend = (joint: string, pitch: number, roll = 0) => {
      const q = this.joints.get(joint)?.local.rotation
      if (!q) return
      quat.rotateX(q, q, pitch)
      if (roll) quat.rotateZ(q, q, roll)
    }
    const drop = 0.247 * crouch + 0.04 * wade + 0.122 * vault + 0.058 * climb
    const sit = 0.112 * crouch + 0.032 * vault
    const lean = 0.39 * crouch + 0.094 * wade + 0.39 * vault + 0.193 * climb + 0.18 * strain
    pelvis.translation[1] -= drop
    pelvis.translation[2] -= sit
    bend('Body', lean, 0.074 * strain)
    bend('Head', 0.38 * strain - 0.78 * lean - 0.23 * climb)

    for (const side of ['.L', '.R']) {
      const thigh = this.joints.get('Thigh' + side)?.local.rotation
      const shin = this.joints.get('Shin' + side)?.local.rotation
      if (!thigh || !shin) continue
      const lead = side === '.R'
      const sign = lead ? 1 : -1
      const swing = (((phase + (lead ? 0 : 0.5)) % 1) - 0.61) / 0.39
      const lift = wade * 0.147 * Math.sin(Math.PI * Math.max(0, swing)) ** 2
      const step = lead ? 0.31 * vault + 0.356 * climb : 0
      const reach = lead ? 0.316 * vault + 0.294 * climb : 0
      // Re-solve Mara's two-link leg from the authored ankle target so the
      // supporting boot stays planted as she lowers her center of gravity.
      const hip = 2 * Math.atan2(thigh[0], thigh[3])
      const knee = 2 * Math.atan2(shin[0], shin[3])
      const vertical = 0.407 * Math.cos(hip) + 0.406 * Math.cos(hip + knee) - drop - lift - step
      const back = 0.407 * Math.sin(hip) + 0.406 * Math.sin(hip + knee) - sit - reach
      const flex = Math.acos(Math.min(1, Math.hypot(vertical, back) / 0.813))
      const pitch = Math.atan2(back, vertical) - flex
      bend('Thigh' + side, pitch - hip)
      bend('Shin' + side, 2 * flex - knee)
      bend('Foot' + side, hip + knee - pitch - 2 * flex)

      const arm = (lead ? 1.38 : 2.21) * climb + (lead ? 1.16 : 0.84) * vault
      bend('UpperArm' + side, -lean - arm - 0.24 * crouch, sign * (0.424 * wade + 0.115 * crouch))
      bend('Forearm' + side, -0.33 * crouch - 0.32 * climb - 0.11 * wade)
    }
  }

  pose(name: string, seconds: number, clock = seconds, focus?: Attention, movement?: Traversal): void {
    const clip = this.clips.get(name)
    if (!clip || !Number.isFinite(seconds)) return
    if (this.active !== clip) {
      if (this.active) {
        for (const node of this.nodes) node.previous.copy(node.local)
        this.transitionStart = clock
      }
      this.active = clip
    }
    const time = clip.duration ? ((seconds % clip.duration) + clip.duration) % clip.duration : 0
    for (const node of this.nodes) node.local.copy(node.rest)
    for (const channel of clip.channels) this.sample(channel, time)
    if (focus) this.attend(focus)
    if (movement) this.traverse(movement)
    const t = (clock - this.transitionStart) / blendTime
    if (t >= 0 && t < 1) {
      const amount = t * t * (3 - 2 * t)
      for (const node of this.nodes) node.local.blendFrom(node.previous, amount)
    } else {
      this.transitionStart = -Infinity
    }
    this.updateWorld()
  }

  attachment(name: string, root: mat4, offset: [number, number, number]) {
    const node = this.joints.get(name)
    if (!node) return undefined
    const position: [number, number, number] = [0, 0, 0]
    vec3.transformMat4(position, offset, node.world)
    vec3.transformMat4(position, position, root)
    return position
  }

  draw(program: WebGLProgram, root: mat4, wild = false): void {
    const gl = this.gl
    let u = this.uniforms.get(program)
    if (!u) {
      u = uniformBindings(gl, program)
      this.uniforms.set(program, u)
    }
    for (const instance of this.instances) {
      const skin = instance.skin
      gl.uniform1i(u.skinned, skin ? 1 : 0)
      if (skin) {
        // Joint worlds already include the armature. Apply the actor root only once.
        this.matrix.set(root)
        gl.uniformMatrix4fv(u.bones, false, skin.palette)
      } else {
        mat4.multiply(this.matrix, root, instance.node.world)
      }
      gl.uniformMatrix4fv(u.model, false, this.matrix)
      for (const part of instance.parts) {
        if (
          wild &&
          (part.material === surfaces['Search canvas'] || part.material === surfaces['Glazed details'])
        )
          continue
        gl.bindVertexArray(part.vao)
        if (!part.normals) gl.vertexAttrib4f(1, 0, 1, 0, 0)
        if (!part.vertexColor) gl.vertexAttrib4f(2, 1, 1, 1, 1)
        gl.uniform4fv(u.base, part.color)
        gl.uniform1i(u.material, part.material)
        gl.uniform1f(u.rough, part.roughness)
        if (part.indices)
          gl.drawElements(
            part.mode,
            part.count,
            part.indices.componentType,
            part.indices.byteOffset ?? 0,
          )
        else gl.drawArrays(part.mode, 0, part.count)
      }
    }
    gl.bindVertexArray(null)
  }

  dispose(): void {
    for (const vao of this.arrays) this.gl.deleteVertexArray(vao)
    for (const buffer of this.buffers.values()) this.gl.deleteBuffer(buffer)
    this.arrays.length = 0
    this.buffers.clear()
    this.instances.length = 0
  }
}
