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

test('Character and aircraft material bindings include complete UV sets', () => {
  for (const [file, materials] of Object.entries({
    mara: ['Face', 'Hair', 'Waxed canvas and nylon'],
    kite: ['Coat', 'Glazed details'],
    wreck: ['Steel', 'Paint', 'Glass', 'Snow'],
  })) {
    const bytes = readFileSync(new URL('../public/models/' + file + '.glb', import.meta.url))
    const doc = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)))
    const remaining = new Set(materials)
    for (const mesh of doc.meshes) {
      for (const part of mesh.primitives) {
        const material = doc.materials[part.material].name
        if (!materials.includes(material)) continue
        remaining.delete(material)
        const a = doc.accessors[part.attributes.TEXCOORD_0]
        if (material === 'Glazed details') continue
        assert.equal(a?.type, 'VEC2', file + ' ' + material)
        assert.equal(a.count, doc.accessors[part.attributes.POSITION].count)
        if (a.componentType !== 5126) assert.equal(a.normalized, true)
      }
    }
    assert.equal(remaining.size, 0, file + ' missing ' + [...remaining].join(', '))
  }
})

test('The foliage textures retain alpha and the landscape textures cover HD views', () => {
  const names = ['spruce', 'sedge', 'bough', 'summit', 'range', 'face', 'coat', 'wear', 'ice']
  for (const name of names) {
    const bytes = readFileSync(new URL('../public/images/' + name + '.png', import.meta.url))
    assert.equal(bytes.toString('ascii', 1, 4), 'PNG')
    const width = bytes.readUInt32BE(16)
    assert.ok(width >= 1024)
    if (['summit', 'range'].includes(name)) assert.ok(width >= 1920)
    if (['bough', 'spruce', 'sedge'].includes(name)) assert.equal(bytes[25], 6)
  }
})
