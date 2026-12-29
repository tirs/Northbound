import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const names = {
  mara: ['Idle', 'Walk', 'Run', 'Crouch'],
  kite: ['Idle', 'Walk', 'Trot', 'Scent', 'Bark'],
  wreck: [],
  case: [],
  firepit: [],
  shelter: [],
  firewood: [],
}
test('Every model uses embedded geometry supported by the lake renderer', () => {
  for (const [name, clips] of Object.entries(names)) {
    const bytes = readFileSync(new URL('../public/models/' + name + '.glb', import.meta.url))
    assert.equal(bytes.readUInt32LE(0), 0x46546c67)
    assert.equal(bytes.readUInt32LE(4), 2)
    assert.equal(bytes.readUInt32LE(8), bytes.length)
    const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)))
    assert.equal(json.buffers.length, 1)
    assert.equal(json.buffers[0].uri, undefined)
    assert.equal(json.images?.length ?? 0, 0)
    for (const clip of clips) {
      const anim = json.animations.find((x) => x.name === clip)
      assert.ok(anim?.channels.length > 0, name + ' missing ' + clip)
    }
    for (const skin of json.skins ?? []) assert.ok(skin.joints.length <= 52)
    for (const mesh of json.meshes)
      for (const part of mesh.primitives) {
        for (const semantic of ['POSITION', 'NORMAL', 'COLOR_0']) assert.ok(semantic in part.attributes)
        assert.ok(json.accessors[part.attributes.POSITION].count > 0)
      }
  }
})
