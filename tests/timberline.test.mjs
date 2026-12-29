import assert from 'node:assert/strict'
import test from 'node:test'
import {
  Expedition,
  bearing,
  camp,
  distance,
  initial,
  readCheckpoint,
  timberlineStart,
  valid,
} from '../src/game/expedition.ts'
import { inChannel, onFarBank, onTrail, trailPosition, wolfLookAt } from '../src/game/river.ts'

function go(game, dt = 0.05, sprint = false) {
  game.guide()
  for (let elapsed = 0; elapsed < 110 && game.goTo; elapsed += dt) {
    const before = { ...game.state.mara }
    game.update(dt, 0, 0, sprint)
    assert.ok(distance(before, game.state.mara) <= dt * 3.86)
    assert.equal(game.mode, 'play')
    for (const actor of [game.state.mara, game.state.dog]) {
      assert.ok(onTrail(actor, game.state))
    }
  }
  assert.equal(game.goTo, null)
  assert.ok(game.canReach(), 'Guidance stopped early at ' + game.label)
}

function legacyLake() {
  const old = { ...initial(), version: 1, stage: 10, wood: [0, 2], bandaged: true, trust: 70 }
  old.mara = { ...camp }
  old.dog = { x: camp.x + 1.5, z: camp.z }
  for (const key of ['route', 'wolf', 'wolfSeen', 'rpg', 'complete']) delete old[key]
  return old
}

test('A saved lake game migrates once, preserving equipment and skills across First light', () => {
  const old = legacyLake()
  const recovered = readCheckpoint(old)
  assert.ok(valid(recovered))
  assert.equal(recovered.version, 2)
  assert.equal(old.version, 1)
  assert.equal(old.rpg, undefined)
  assert.equal(recovered.rpg.pack.ration, 2)
  const game = new Expedition()
  const lines = []
  const saves = []
  game.onLine = (id) => lines.push(id)
  game.onSave = (s) => saves.push(s)
  game.start(old)
  game.enterTimberline()
  assert.equal(game.stage, 10)
  game.state.rpg.marks--
  game.state.rpg.skills.handling++
  game.state.rpg.pack.ration--
  game.interact()
  assert.equal(game.mode, 'ending')
  game.enterTimberline()
  assert.deepEqual(lines, ['dawn', 'timber'])
  assert.deepEqual(
    saves.map((s) => s.stage),
    [10, 11],
  )
  assert.equal(game.state.trust, old.trust)
  assert.equal(game.state.rpg.skills.handling, 1)
  assert.equal(game.state.rpg.pack.ration, 1)
  assert.equal(game.mode, 'play')
  assert.equal(game.fire, 0)
  assert.equal(game.isLit, false)
  assert.ok(valid(game.state))
  game.enterTimberline()
  game.update(0.1)
  assert.deepEqual(lines, ['dawn', 'timber'])
})

for (const [route, response, interval, sprint] of [
  ['bridge', 'guard', 1 / 60, false],
  ['bridge', 'retreat', 0.135, true],
  ['ford', 'retreat', 1 / 24, false],
  ['ford', 'guard', 0.1, true],
]) {
  test('Timberline reaches the cairn by ' + route + ' and ' + response, () => {
    const game = new Expedition()
    const lines = [],
      choices = [],
      saves = []
    game.onChoice = (choice) => {
      choices.push(choice)
      if (choice === 'river') game.chooseRoute(route)
      else game.faceWolf(response)
    }
    game.onSave = (s) => {
      assert.ok(valid(s))
      saves.push(s)
    }
    game.onLine = (id) => lines.push(id)
    game.start(timberlineStart())
    for (let stage = 11; stage <= 16; stage++) {
      assert.equal(game.stage, stage)
      go(game, interval, sprint)
      if (stage === 14) assert.ok(onFarBank(game.state.dog))
      if (stage === 15) {
        assert.equal(game.state.wolfSeen, true)
        assert.equal(game.state.yaw, bearing(game.state.mara, wolfLookAt))
        assert.equal(game.state.rpg.injury, route === 'ford' ? 'leg' : 'none')
        game.update(0.75)
      }
      game.interact()
      if (stage === 14) assert.equal(game.state.wet > 0, route === 'ford')
    }
    assert.equal(game.mode, 'ending')
    assert.equal(game.state.complete, true)
    assert.equal(game.state.route, route)
    assert.equal(game.state.wolf, response)
    assert.equal(game.state.rpg.marks, 7)
    assert.equal(game.state.rpg.kiteHealth < 90, response === 'guard')
    assert.deepEqual(choices, ['river', 'wolf'])
    assert.deepEqual(lines, ['return', 'forage', route, 'across', 'wolf', 'safe', 'cut'])
    assert.deepEqual(
      saves.map((s) => s.stage),
      [12, 13, 14, 15, 16, 16],
    )
    game.start(saves.at(-1))
    game.interact()
    assert.equal(game.state.rpg.marks, 7)
    assert.equal(game.mode, 'ending')
  })
}

test('River choices require the sign and effects cannot repeat via stale buttons', () => {
  const game = new Expedition()
  game.start(timberlineStart())
  game.chooseRoute('bridge')
  go(game)
  game.interact()
  game.chooseRoute('bridge')
  assert.equal(game.stage, 12)
  go(game)
  game.chooseRoute('rafting')
  assert.equal(game.state.route, '')
  game.chooseRoute('ford')
  game.chooseRoute('bridge')
  assert.equal(game.state.route, 'ford')
  game.faceWolf('retreat')
  assert.equal(game.stage, 13)
  game.state.mara = { x: 14, z: -148 }
  game.interact()
  game.command('Stay')
  go(game)
  game.interact()
  assert.equal(game.stage, 14)
  assert.equal(game.state.command, 'Heel')
  game.update(14)
  game.interact()
  assert.equal(game.stage, 15)
  game.faceWolf('guard')
  assert.equal(game.stage, 15)
  go(game)
  game.faceWolf('retreat')
  const result = structuredClone(game.state)
  game.faceWolf('guard')
  assert.deepEqual(result, game.state)
})

test('The current blocks shortcuts and guide and heel can recover from either bank', () => {
  for (const route of ['bridge', 'ford']) {
    const game = new Expedition()
    game.start(timberlineStart())
    go(game)
    game.interact()
    go(game)
    game.chooseRoute(route)
    go(game)
    game.interact()
    const s = game.state
    const x = s.route === 'bridge' ? -14 : 14
    s.mara = { x: -x, z: -148 }
    s.yaw = s.heading = 0
    game.update(3, 0, 1, true)
    assert.ok(!inChannel(s.mara) && !onFarBank(s.mara))
    go(game)
    game.update(15)
    assert.ok(onFarBank(s.dog))
    game.interact()
    s.mara = { x, z: -159 }
    s.yaw = s.heading = Math.PI
    game.update(13, 0, 1)
    assert.ok(!inChannel(s.mara) && !onFarBank(s.mara))
    assert.ok(!inChannel(s.dog) && !onFarBank(s.dog))
    s.mara = { x: -x, z: -145 }
    go(game)
    game.update(15)
    assert.ok(onFarBank(s.dog))
    assert.ok(distance(s.mara, s.dog) < 2.5)
    const edge = trailPosition({ x: x + 5, z: -154 }, s, { x, z: -154 })
    assert.ok(inChannel(edge) && onTrail(edge, s))
    assert.equal(edge.z, -154)
  }
})

test('Checkpoint validation excludes skipped objectives, corrupted inventory and open water', () => {
  const s = timberlineStart()
  assert.ok(valid(s))
  assert.equal(readCheckpoint({ ...legacyLake(), stage: 11 }), null)
  for (const patch of [
    { route: 'ford' },
    { complete: true },
    { wolfSeen: true },
    { wolf: 'guard' },
    { stage: 14, route: 'ferry' },
    { stage: 14, route: 'ford', dog: { x: 0, z: -154 } },
    { stage: 14, route: 'bridge', mara: { x: 14, z: -154 } },
    { stage: 15, route: 'bridge', mara: { x: 0, z: -185 } },
    { rpg: { ...s.rpg, health: 0 } },
    { rpg: { ...s.rpg, marks: 100 } },
    { rpg: { ...s.rpg, pack: { ...s.rpg.pack, berries: 12 } } },
    { rpg: { ...s.rpg, completed: [...s.rpg.completed, 'wolf'] } },
    { rpg: { ...s.rpg, pack: { ...s.rpg.pack, berries: 1 } } },
    { rpg: undefined },
    { mara: { x: -15, z: -2 } },
  ]) {
    assert.equal(readCheckpoint({ ...s, ...patch }), null)
  }
})
