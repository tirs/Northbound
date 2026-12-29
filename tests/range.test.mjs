import test from 'node:test'
import assert from 'node:assert/strict'
import { originZ, rangeCenter, rangeBounds, pointFor } from '../src/game/journey.ts'
import { makeRange, rangeHeight } from '../src/world/range.ts'

for (const chapter of [3, 4, 5, 6]) {
  test(
    'Chapter ' + chapter + ' streams finite geometry and preserves the marked trail on both tiers',
    () => {
      const chapterStart = 17 + (chapter - 3) * 6
      const scene = makeRange(chapter)
      const low = makeRange(chapter, true)
      for (const tier of [scene, low]) {
        for (const vertices of Object.values(tier)) {
          assert.equal(vertices.length % 27, 0)
          assert.ok(vertices.every(Number.isFinite))
        }
        assert.ok(tier.landmarks.length > 0)
        assert.ok(tier.solid.length > 0)
        assert.equal(tier.rescue.length > 0, chapter === 6)
      }
      assert.ok(low.ground.length < scene.ground.length)
      assert.deepEqual(scene.landmarks, low.landmarks)
      assert.deepEqual(scene.solid, low.solid)
      const origin = originZ(chapter)
      const samples = new Set()
      for (let i = 0; i < low.ground.length; i += 9) {
        const x = low.ground[i],
          z = low.ground[i + 2]
        if (z > origin || z < origin - 112 || Math.abs(x - rangeCenter(z)) > 1) continue
        assert.ok(Math.abs(low.ground[i + 1] - rangeHeight(x, z)) < 0.00001)
        samples.add(z)
      }
      assert.equal(samples.size, 113)
      for (let i = 0; i < 6; i++) {
        const p = pointFor(chapterStart + i)
        const [left, right] = rangeBounds(p.z)
        assert.ok(p.x > left && p.x < right)
        assert.ok(rangeHeight(p.x, p.z) > 0)
      }
    },
  )
}
test('The ridge flattens beneath the extraction plane', () => {
  const base = rangeHeight(5.8, -885)
  for (let x = 0; x < 11; x++)
    for (let z = -888; z <= -883; z++) assert.ok(Math.abs(rangeHeight(x, z) - base) < 0.05)
  assert.ok(base > rangeHeight(0, -780) + 10)
})
