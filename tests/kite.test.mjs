import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { quat } from 'gl-matrix'
import { Model } from '../src/engine/model.ts'
import { attention } from '../src/game/attention.ts'
import { SceneViewer } from '../src/game/viewer.ts'

function inspectKite() {
  const viewer = new SceneViewer()
  viewer.select('Kite')
  return { viewer, gaze: (t) => attention(t, 'Idle', viewer.game, viewer.view().eye, viewer) }
}

function loadRig() {
  // Exercise the actual animation sampler and skin palette without a GPU.
  const gl = {
    createVertexArray: () => ({}),
    createBuffer: () => ({}),
    bindVertexArray() {},
    bindBuffer() {},
    bufferData() {},
    enableVertexAttribArray() {},
    vertexAttribPointer() {},
    deleteBuffer() {},
    deleteVertexArray() {},
  }
  const bytes = readFileSync(new URL('../public/models/kite.glb', import.meta.url))
  return new Model(gl, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
}

test('Kite leads a turn with both eyes and relaxes after a tap', () => {
  const { viewer, gaze } = inspectKite()
  viewer.lookAt(0.91, 0.87, 0)
  const first = gaze(0.1)
  assert.ok(first.horizontal > 0.18 && first.elevation > 0.1)
  assert.equal(first.headYaw, 0)
  for (let i = 1; i < 30; i++) viewer.lookAt(0.91, 0.87, i / 60)
  assert.ok(gaze(0.5).headYaw > 0.115)
  viewer.lookAt(-0.95, -0.64, 0.72)
  assert.ok(gaze(0.74).horizontal < -0.14)
  assert.equal(Math.abs(gaze(3).headYaw), 0)
})

test('The whistle draws Kite toward the lens and briefly stops his panting', () => {
  const { viewer, gaze } = inspectKite()
  viewer.whistle(0)
  const cue = gaze(0.1)
  assert.ok(Math.abs(cue.horizontal) > 0.12)
  assert.equal(cue.headYaw, 0)
  const response = gaze(0.81)
  assert.ok(response.ears > 0.98 && response.closeJaw > 0.98 && response.tilt > 0.09)
  assert.ok(Math.abs(response.headYaw) > 0.22)
  assert.equal(gaze(3).closeJaw, 0)
  const distance = viewer.view().focusDistance
  viewer.frameKite(false)
  assert.ok(viewer.view().focusDistance > distance * 2)
  viewer.select('Mara')
  assert.equal(viewer.callTime, -Infinity)
})

test('The shipped rig uses separate eye, lid, jaw and tongue transforms', () => {
  const rig = loadRig()
  const { viewer, gaze } = inspectKite()
  const rotation = (name) => quat.clone(rig.joints.get(name).local.rotation)
  assert.equal(rig.duration('Idle'), 14)
  rig.pose('Idle', 0, 0, gaze(0))
  const eyes = ['Eye.L', 'Eye.R'],
    lids = ['Lid.L', 'Lid.R']
  const open = lids.map(rotation)
  const neutral = eyes.map(rotation)
  viewer.lookAt(1, 0.65, 0)
  rig.pose('Idle', 0.1, 0.1, gaze(0.1))
  eyes.forEach((eye, i) => assert.ok(quat.getAngle(rotation(eye), neutral[i]) > 0.16))
  rig.pose('Idle', 1.3, 1.3, gaze(1.3))
  lids.forEach((lid, i) => assert.ok(quat.getAngle(rotation(lid), open[i]) > 0.71))
  rig.pose('Idle', 1.68, 1.68, gaze(1.68))
  lids.forEach((lid, i) => assert.ok(quat.getAngle(rotation(lid), open[i]) < 0.025))
  const mouth = ['Jaw', 'TongueTip']
  const closed = mouth.map(rotation)
  rig.pose('Idle', 4, 4, gaze(4))
  mouth.forEach((part, i) => assert.ok(quat.getAngle(rotation(part), closed[i]) > 0.095))
  for (const skin of rig.skins) assert.ok(skin.palette.every(Number.isFinite))
  rig.dispose()
})

test('Running does not tie the eyelids to the footfall rhythm', () => {
  const { viewer } = inspectKite()
  const rig = loadRig()
  const sample = (time) => {
    const pose = attention(time, 'Trot', viewer.game, viewer.view().eye)
    rig.pose('Trot', 0.23, time, pose)
    return quat.clone(rig.joints.get('Lid.R').local.rotation)
  }
  const open = sample(1.9)
  assert.ok(quat.getAngle(open, sample(2.25)) > 0.74)
  assert.ok(quat.getAngle(open, sample(2.49)) < 0.01)
  rig.dispose()
})
