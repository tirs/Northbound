import test from 'node:test'
import assert from 'node:assert/strict'
import { SceneViewer, subjects } from '../src/game/viewer.ts'
import { Expedition, valid } from '../src/game/expedition.ts'

test('Every subject can orbit and zoom independently of an active checkpoint', () => {
  const play = new Expedition()
  play.play()
  const saved = structuredClone(play.state)
  const viewer = new SceneViewer()
  assert.deepEqual(subjects, ['Mara', 'Kite', 'Aircraft', 'Forest', 'Lake'])
  for (const name of subjects) {
    viewer.select(name)
    assert.equal(viewer.subject, name)
    assert.equal(viewer.zoom, 1)
    const view = viewer.view()
    assert.equal(view.focusDistance > 0, ['Kite', 'Mara'].includes(name))
    assert.ok(valid(viewer.game.state))
    for (const pitch of [-200, 400, -0.2]) {
      viewer.rotate(0.43, pitch)
      viewer.zoom = 1.8
      const moved = viewer.view()
      assert.ok(moved.fov > 0 && moved.fov < view.fov)
      assert.ok(moved.eye.every(Number.isFinite))
      assert.ok(moved.eye[1] > 0)
      assert.notDeepEqual(moved.eye, view.eye)
    }
  }
  assert.deepEqual(play.state, saved)
})
test('Reselecting the same subject resets its framing', () => {
  const viewer = new SceneViewer()
  const original = viewer.view()
  viewer.rotate(Math.PI / 2, 0.49)
  viewer.zoom = 0.68
  viewer.select('Forest')
  viewer.select('Mara')
  assert.deepEqual(viewer.view(), original)
  viewer.select('Unknown')
  assert.deepEqual(viewer.view(), original)
})
