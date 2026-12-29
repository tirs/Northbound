import assert from 'node:assert/strict'
import test from 'node:test'
import { height, lakeHeight } from '../src/game/expedition.ts'
import { berries, sign, wolfTrail, cairn, crossingPoint } from '../src/game/river.ts'
import { makeForest } from '../src/world/forest.ts'
import {
  bridgeX,
  fordX,
  riverZ,
  riverSurface,
  timberBed,
  timberHeight,
  timberTerrain,
  trailDistance,
} from '../src/world/timber.ts'
import { makeWaymarks } from '../src/world/waymarks.ts'

test('The two crossing corridors match the bridge deck and submerged ford', () => {
  for (let x = -30; x <= 30; x += 0.25) {
    for (const edge of [-4.3, 4.3]) {
      assert.ok(timberBed(x, riverZ + edge) > 0)
    }
  }
  for (let step = -17; step <= 17; step++) {
    const z = riverZ + step * 0.25
    for (const offset of [-1, 0, 1]) {
      const deck = bridgeX + offset * 1.3
      const ford = fordX + offset * 2.2
      assert.equal(height(deck, z), 0.52)
      assert.ok(timberBed(deck, z) < height(deck, z))
      assert.equal(height(ford, z), timberBed(ford, z))
      assert.ok(height(ford, z) > -0.22)
      if (Math.abs(step) <= 12) assert.ok(height(ford, z) < 0)
    }
  }
  assert.ok(timberBed(0, riverZ) < -0.5)
  assert.equal(height(0, -92), lakeHeight(0, -92))
})

test('Both routes stay on the rendered trail and the canyon drops after the playable edge', () => {
  for (const route of ['bridge', 'ford']) {
    const track = [
      { x: -5, z: -119 },
      berries,
      sign,
      crossingPoint(route, 'near'),
      crossingPoint(route, 'far'),
      wolfTrail,
      cairn,
    ]
    for (let i = 1; i < track.length; i++) {
      const a = track[i - 1],
        b = track[i]
      for (let step = 0; step <= 20; step++) {
        const x = a.x + ((b.x - a.x) * step) / 20
        const z = a.z + ((b.z - a.z) * step) / 20
        assert.ok(trailDistance(x, z) < 1e-6)
        assert.equal(height(x, z), timberHeight(x, z))
      }
    }
  }
  assert.ok(height(-4, -205) > 0)
  assert.ok(height(-4, -218) < -6)
})

test('Timberline meshes are finite and low detail preserves the same landscape', () => {
  const world = makeForest(true)
  const low = makeForest(true, true)
  assert.deepEqual(world.solid, low.solid)
  assert.deepEqual(world.treeline, low.treeline)
  assert.ok(low.branches.length < world.branches.length * 0.55)
  const { landmarks, fruit } = makeWaymarks()
  for (const mesh of [...Object.values(world), timberTerrain(), landmarks, fruit, riverSurface()]) {
    assert.ok(mesh.length > 0)
    assert.equal(mesh.length % 27, 0)
    assert.ok(mesh.every(Number.isFinite))
  }
  for (let i = 0; i < fruit.length; i += 9) {
    assert.ok(Math.hypot(fruit[i] - berries.x, fruit[i + 2] - berries.z) < 1.8)
  }
})
