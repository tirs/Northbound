import HavokPhysics from '@babylonjs/havok'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.pure.js'
import { Scene } from '@babylonjs/core/scene.pure.js'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.pure.js'
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.pure.js'
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin.js'
import { PhysicsBody } from '@babylonjs/core/Physics/v2/physicsBody.js'
import { PhysicsMotionType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin.js'
import {
  PhysicsShapeBox,
  PhysicsShapeCapsule,
  type PhysicsShape,
} from '@babylonjs/core/Physics/v2/physicsShape.js'
import { ShapeCastResult } from '@babylonjs/core/Physics/shapeCastResult.js'
import '@babylonjs/core/Physics/joinedPhysicsEngineComponent.js'
import '@babylonjs/core/Physics/v2/physicsEngineComponent.js'
import { tent, wreck, type Point } from '../game/expedition.ts'
import { inChannel, trailPosition } from '../game/river.ts'
import { rangePosition } from '../game/journey.ts'
import { blaze, bridgeX, channelRocks, riverZ } from '../world/timber.ts'

const radius = 0.31
const clearance = 0.008
const permanent = 1
const shelter = 2
const aircraft = 4

// The terrain sampler owns vertical motion. Sweep in a common horizontal plane
// so the capsule follows the terrain even on steep parts of the range.
function makeSolids(scene: Scene) {
  const solids: PhysicsBody[] = []
  function solid(label: string, x: number, z: number, shape: PhysicsShape, group = permanent) {
    const node = new TransformNode(label, scene)
    node.position.set(x, 0, z)
    node.computeWorldMatrix(true)
    const body = new PhysicsBody(node, PhysicsMotionType.STATIC, true, scene)
    shape.filterMembershipMask = group
    body.shape = shape
    solids.push(body)
  }
  function post(label: string, x: number, z: number, r: number, group = permanent) {
    solid(
      label,
      x,
      z,
      new PhysicsShapeCapsule(new Vector3(0, -1, 0), new Vector3(0, 1, 0), r, scene),
      group,
    )
  }
  function box(
    label: string,
    x: number,
    z: number,
    w: number,
    d: number,
    yaw: number,
    group = permanent,
  ) {
    solid(
      label,
      x,
      z,
      new PhysicsShapeBox(
        Vector3.Zero(),
        Quaternion.RotationYawPitchRoll(yaw, 0, 0),
        new Vector3(w, 3, d),
        scene,
      ),
      group,
    )
  }
  // The lake airframe uses the opposite yaw convention from Geometry.append.
  const airframe = (
    origin: Point,
    yaw: number,
    group: number,
    x: number,
    z: number,
    w: number,
    d: number,
  ) => {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    box('airframe', origin.x + x * c + z * s, origin.z - x * s + z * c, w, d, yaw, group)
  }
  airframe(wreck, -wreck.yaw, permanent, 0, -1.05, 2.16, 9.46)
  airframe(wreck, -wreck.yaw, permanent, 3.71, 0.115, 5.82, 2.95)
  airframe(wreck, -wreck.yaw, permanent, -3.895, 0.345, 6.19, 2.49)
  airframe(wreck, -wreck.yaw, permanent, 0.045, -4.635, 4.23, 1.61)
  post('tarp', tent.x, tent.z, 1.5, shelter)
  // Mature foreground trees in forest.ts are fixed across detail settings.
  for (const [x, z, h] of [
    [-24.8, -68.2, 11.4],
    [-26.6, -66, 5.9],
    [-22.7, -85.1, 12.2],
    [-19.7, -90.6, 13.4],
    [-5.1, -89.4, 10.8],
    [1.7, -80.4, 9],
    [14.7, -77.7, 10.7],
    [22.9, -67.6, 12.6],
    [-17, -60.5, 3.3],
    [-22, -58, 5],
    [13, -62, 11],
    [11, -61, 5],
    [9, -77, 6],
    [-5, -72, 7],
    [-3, -70, 4],
    [-20.4, -79, 5],
    [-21, -76, 8],
    [-10, -90, 9],
    [-18, -91, 8],
    [2, -65, 4.7],
  ])
    post('spruce', x, z, 0.015 * h)
  post('blaze', blaze.x, blaze.z, 0.22)
  post('cairn', -6, -193, 0.41)
  for (const [x, z, r] of channelRocks) post('river rock', x, z, r * 0.84)
  for (const side of [-1, 1]) box('bridge rail', bridgeX + side * 1.57, riverZ, 0.09, 9.12, 0)
  for (const [x, z, size] of [
    [-4.71, -287.16, 2.24],
    [10.31, -303.56, 3.43],
    [-3.7, -342.8, 4.96],
    [2.54, -343.8, 5.49],
  ]) {
    post('pillar', x, z - 0.6, size * 0.56)
  }
  box('refuge', -1.1, -522.94, 4.92, 4.48, -0.2)
  box('outbuilding', -11.6, -617.6, 4.66, 4.3, 0.71)
  box('relay station', -12.159, -685.994, 9.73, 5.9, 0.645)
  box('shed', -17.65, -675.38, 4.5, 3.7, 0.57)
  box('tower', -7.7, -694.6, 3.15, 3.15, 0.16)
  box('sled', 8.19, -630.2, 0.84, 2.67, 0.46)
  for (const [x, z] of [
    [-5, -688],
    [3, -685],
    [10, -674],
    [10.15, -664.33],
    [-0.72, -699.48],
  ])
    post('mast', x, z, 0.115)
  const landing = { x: 5.8, z: -885 }
  airframe(landing, -1.18, aircraft, 0, -0.4, 1.33, 7.42)
  for (const side of [-1, 1]) airframe(landing, -1.18, aircraft, side * 1.151, 1.339, 0.28, 2.66)
  return solids
}

export async function createPhysics(wasm: ArrayBuffer) {
  const bindings = await HavokPhysics({ wasmBinary: wasm, locateFile: (path) => path })
  const engine = new NullEngine()
  const scene = new Scene(engine)
  const plugin = new HavokPlugin(false, bindings)
  if (!scene.enablePhysics(Vector3.Zero(), plugin)) {
    plugin.dispose()
    engine.dispose()
    throw new Error('Unable to initialize Havok physics')
  }
  const solids = makeSolids(scene)
  const shape = new PhysicsShapeCapsule(new Vector3(0, -0.54, 0), new Vector3(0, 0.54, 0), radius, scene)
  const query = {
    shape,
    rotation: Quaternion.Identity(),
    startPosition: Vector3.Zero(),
    endPosition: Vector3.Zero(),
    shouldHitTriggers: false,
  }
  const input = new ShapeCastResult()
  const contact = new ShapeCastResult()
  let wall:
    { body: PhysicsBody | undefined; direction: number; stage: number; x: number; z: number } | undefined
  let mask = 0
  let disposed = false
  function move(from: Point, to: Point, stage: number, manual: boolean): Point {
    if (disposed) return to
    const active = permanent | (stage >= 9 && stage <= 10 ? shelter : 0) | (stage === 40 ? aircraft : 0)
    if (active !== mask) shape.filterCollideMask = mask = active
    let { x, z } = from
    if (manual || (wall && (wall.stage !== stage || Math.hypot(wall.x - x, wall.z - z) > 0.55)))
      wall = undefined
    let dx = to.x - x,
      dz = to.z - z
    // Sweep again after sliding so walls and corners cannot be crossed in one step.
    for (let pass = 0; pass < 3; pass++) {
      const length = Math.hypot(dx, dz)
      if (length < 1e-7) break
      query.startPosition.set(x, 0, z)
      query.endPosition.set(x + dx, 0, z + dz)
      plugin.shapeCast(query, input, contact)
      if (!contact.hasHit) {
        if (pass === 0) return to
        x += dx
        z += dz
        break
      }
      const fraction = Math.max(0, contact.hitFraction - clearance / length)
      x += dx * fraction
      z += dz * fraction
      const { x: nx, z: nz } = contact.hitNormal
      const tangent = dz * nx - dx * nz
      const remaining = length * (1 - fraction)
      // Hold the same side around a building. Reversing at the midpoint
      // of the wall would strand guided walking on a head-on approach.
      let slide = tangent * (1 - fraction)
      if (!manual) {
        const direction: number =
          wall && wall.body === contact.body ? wall.direction : tangent < 0 ? -1 : 1
        wall = { body: contact.body, direction, stage, x, z }
        slide = remaining * direction
      }
      dx = -nz * slide
      dz = nx * slide
    }
    if (stage >= 17) return rangePosition({ x, z }, stage)
    if (stage >= 11) {
      // A slide cannot open a new crossing outside the selected corridor.
      const entry = inChannel(from) ? from : inChannel(to) ? to : null
      return trailPosition(
        { x, z },
        { stage, route: !entry ? '' : entry.x < 0 ? 'bridge' : 'ford' },
        from,
      )
    }
    return { x: Math.min(30, Math.max(-30, x)), z: Math.min(12, Math.max(-92, z)) }
  }
  function dispose() {
    if (disposed) return
    disposed = true
    for (const body of solids) {
      const collider = body.shape
      body.dispose()
      collider?.dispose()
    }
    shape.dispose()
    scene.dispose()
    engine.dispose()
  }
  return { move, dispose }
}
