import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test, after } from 'node:test'
import { createPhysics } from '../src/engine/physics.ts'
import { decision } from '../src/game/campaign.ts'
import { Expedition, distance, valid } from '../src/game/expedition.ts'

const bytes = await readFile(new URL(import.meta.resolve('@babylonjs/havok/lib/esm/HavokPhysics.wasm')))
const { move, dispose } = await createPhysics(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
)
after(dispose)

test('Havok sweeps stop at trunks and radio poles even across a long frame', () => {
  for (const [x, z, stage] of [
    [-5, -72, 7],
    [-4.4, -129.6, 11],
    [-5, -688, 34],
  ]) {
    const hit = move({ x, z: z + 2 }, { x, z: z - 2 }, stage, true)
    assert.ok(hit.z > z + 0.39 && hit.z < z + 0.61)
    const away = move(hit, { x, z: z + 1 }, stage, true)
    assert.equal(away.z, z + 1)
  }
})

test('The refuge and relay walls block entry but allow sliding along their faces', () => {
  for (const [x, z, depth, yaw, stage] of [
    [-1.1, -522.94, 4.48, -0.2, 28],
    [-12.159, -685.994, 5.9, 0.645, 34],
  ]) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const local = (u, v) => ({ x: x + u * c + v * s, z: z + v * c - u * s })
    const stop = move(local(-1, depth / 2 + 1), local(1, depth / 2 - 1), stage, true)
    const normal = (stop.x - x) * s + (stop.z - z) * c
    assert.ok(normal > depth / 2 + 0.28 && normal < depth / 2 + 0.39)
    assert.ok((stop.x - x) * c - (stop.z - z) * s > 0.95)
  }
})

test('The rescue aircraft only blocks movement after landing', () => {
  const from = { x: 5.8, z: -881 },
    to = { x: 5.8, z: -886 }
  assert.deepEqual(move(from, to, 39, true), to)
  assert.ok(move(from, to, 40, true).z > -885)
  assert.deepEqual(move(from, to, 39, true), to)
})

for (const route of ['bridge', 'ford']) {
  test('Guidance completes six chapters through the ' + route + ' with Havok enabled', () => {
    const game = new Expedition()
    game.onMove = move
    game.onChoice = (kind) => {
      if (kind === 'river') game.chooseRoute(route)
      if (kind === 'wolf') game.faceWolf('retreat')
      if (kind === 'journey') game.respond(decision(game.state).choices[0][0])
    }
    game.play()
    for (let i = 0; i < 55 && !game.state.journey.ending; i++) {
      if (game.mode === 'ending') {
        if (game.stage === 10) game.enterTimberline()
        else game.continueTrail()
      }
      game.guide()
      for (let frame = 0; game.goTo && frame < 1300; frame++) {
        const last = { ...game.state.mara }
        game.update(0.09)
        assert.ok(distance(last, game.state.mara) <= 0.35)
      }
      assert.equal(
        game.goTo,
        null,
        'Guide stalled at ' + game.stage + ' ' + JSON.stringify(game.state.mara),
      )
      game.interact()
      assert.ok(valid(game.state), 'Invalid state after ' + game.stage)
    }
    assert.equal(game.stage, 40)
    assert.ok(game.state.journey.ending)
  })
}

test('Guidance holds a detour around a building on a head-on approach', () => {
  const local = (d) => ({ x: -1.1 + d * Math.sin(-0.2), z: -522.94 + d * Math.cos(-0.2) })
  let p = local(-4)
  const target = local(4)
  for (let i = 0; i < 300 && distance(p, target) > 0.1; i++) {
    const step = 0.07 / distance(p, target)
    p = move(p, { x: p.x + step * (target.x - p.x), z: p.z + step * (target.z - p.z) }, 28, false)
    const u = p.x + 1.1,
      v = p.z + 522.94
    assert.ok(
      Math.abs(u * Math.cos(-0.2) - v * Math.sin(-0.2)) > 2.46 ||
        Math.abs(v * Math.cos(-0.2) + u * Math.sin(-0.2)) > 2.24,
    )
  }
  assert.ok(distance(p, target) < 0.1)
})
