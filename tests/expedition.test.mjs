import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Expedition,
  camp,
  distance,
  gate,
  ice,
  initial,
  medicine,
  safe,
  tent,
  valid,
  wood,
  wreck,
} from '../src/game/expedition.ts'

function session(stage = 0, position = { x: 0, z: 0 }) {
  const game = new Expedition()
  game.play()
  Object.assign(game.state, {
    stage,
    mara: { ...position },
    bandaged: stage >= 6,
    wood: stage >= 8 ? [0, 1] : [],
  })
  return game
}

function outsidePlane(p) {
  const dx = p.x - wreck.x,
    dz = p.z - wreck.z
  const c = Math.cos(wreck.yaw),
    s = Math.sin(wreck.yaw)
  const x = dx * c + dz * s,
    z = -dx * s + dz * c
  assert.ok(Math.abs(x) > 1.05 || z < -5.7 || z > 3.6, 'Actor entered the fuselage')
  assert.ok(x < -6.9 || x > 6.6 || z < -0.9 || z > 1.55, 'Actor crossed a wing')
}

function follow(game, dt = 0.05) {
  const stage = game.stage
  for (let t = 0; t < 100 && game.goTo; t += dt) {
    game.update(dt)
    for (const actor of [game.state.dog, game.state.mara]) {
      outsidePlane(actor)
      assert.ok(safe(actor), 'Guided path entered the thin ice')
      if (game.stage >= 9) assert.ok(distance(actor, tent) >= 1.8)
    }
  }
  assert.equal(game.goTo, null, 'Guide stalled at stage ' + stage)
  if (game.stage === stage) assert.ok(game.range <= game.reach)
}

for (const dt of [1 / 60, 0.04, 0.164]) {
  test('Play through Glacial Lake with automatic guidance at frame interval ' + dt, () => {
    const game = session()
    const saved = []
    game.onSave = (state) => {
      assert.ok(valid(state))
      saved.push(state)
    }
    const lines = []
    game.onLine = (id) => lines.push(id)
    const effects = []
    game.onEffect = (effect) => effects.push(effect)
    for (let i = 0; i < 16 && game.mode === 'play'; i++) {
      const stage = game.stage
      if (stage === 7 && !game.state.wood.length && dt === 0.04) game.command('Fetch')
      game.guide()
      follow(game, dt)
      if (game.stage === stage) game.interact()
    }
    assert.equal(game.mode, 'ending')
    assert.deepEqual(lines, [
      'paw',
      'kit',
      'radio',
      'track',
      'medicine',
      'bandage',
      'branches',
      'kindling',
      'wood',
      'tarp',
      'fire',
      'dawn',
    ])
    assert.equal(game.state.bandaged, true)
    assert.equal(new Set(game.state.wood).size, 2)
    assert.equal(saved[0].stage, 1)
    assert.equal(saved.at(-1).stage, 10)
    assert.equal(effects.includes('ice'), false)
    assert.ok(effects.includes('fire') && effects.includes('end'))
  })
}

test('Guide from either side of the wreck, ice and shelter to each interaction', () => {
  const starts = [
    [-24, 5],
    [22, 5],
    [0, -24],
    [-23, -79],
    [18, -52],
    [-14, -92],
  ]
  for (const stage of [0, 1, 2, 4, 5, 6, 7, 8, 9, 10]) {
    for (const [x, z] of starts) {
      const game = session(stage, { x, z })
      game.state.dog = { x: 0, z: -1 }
      game.command('Stay')
      game.interact()
      if (game.stage === stage) follow(game)
    }
  }
})

test('Kite tracks around the wreck, heels across safe snow and stops when told', () => {
  const game = session(3, { x: -10, z: -10 })
  game.state.dog = { x: -11, z: -9 }
  game.command('Track')
  assert.equal(game.stage, 4)
  for (let t = 0; t < 400; t++) {
    game.update(0.05)
    outsidePlane(game.state.dog)
  }
  assert.ok(distance(game.state.dog, medicine) < 1)
  game.state.mara = { ...gate }
  game.command('Heel')
  for (let t = 0; t < 520; t++) {
    game.update(0.05)
    assert.ok(safe(game.state.dog))
  }
  assert.ok(distance(game.state.dog, gate) < 2.6)
  game.command('Stay')
  const pos = { ...game.state.dog }
  game.update(1.2, 1, 0)
  assert.deepEqual(game.state.dog, pos)
})

test('Fetching reserves a unique bundle and cannot be repeated for the same credit', () => {
  const game = session(7, gate)
  game.state.dog = { x: -10.5, z: -58 }
  game.command('Fetch')
  const reserved = game.fetchIndex
  game.command('Fetch')
  assert.equal(game.fetchIndex, reserved)
  assert.notEqual(game.nearestWood(), reserved)
  game.collect(reserved)
  assert.deepEqual(game.state.wood, [])
  for (let t = 0; t < 500 && game.carrying === -1; t++) game.update(0.05)
  assert.equal(game.carrying, reserved)
  game.command('Heel')
  assert.equal(game.carrying, -1)
  assert.deepEqual(game.state.wood, [])
  game.command('Fetch')
  game.update(16)
  assert.deepEqual(game.state.wood, [reserved])
  const next = game.nearestWood()
  assert.notEqual(next, reserved)
  game.state.mara = { ...wood[next] }
  game.interact()
  assert.equal(game.stage, 8)
  game.command('Fetch')
  game.update(6)
  assert.deepEqual(game.state.wood, [reserved, next])
})

test('Steering interrupts guidance, ice wets Mara and a blanket can be used once', () => {
  const game = session(6, medicine)
  game.guide()
  game.update(0.02, 1, 0)
  assert.equal(game.goTo, null)
  game.state.mara = { ...ice }
  game.update(0.05)
  assert.ok(game.state.wet > 0)
  game.wrapUp()
  assert.equal(game.state.usedWrap, false)
  game.guide()
  game.update(7)
  assert.ok(safe(game.state.mara))
  game.wrapUp()
  assert.equal(game.state.usedWrap, true)
  assert.equal(game.state.wet, 0)
  game.state.warmth = 40
  game.wrapUp()
  assert.equal(game.state.warmth, 40)
})

test('Cold causes collapse, camp restores warmth and rest is gated', () => {
  const cold = session()
  cold.state.warmth = 0.01
  cold.update(0.1)
  assert.equal(cold.mode, 'collapsed')
  cold.interact()
  assert.equal(cold.stage, 0)
  const warm = session(10, camp)
  warm.state.warmth = 20
  warm.interact()
  assert.equal(warm.mode, 'play')
  warm.update(8)
  warm.interact()
  assert.equal(warm.mode, 'ending')
})

test('Checkpoint validation rejects corrupted data and restores an independent state', () => {
  assert.ok(valid(initial()))
  const game = session(7, gate)
  game.state.command = 'Fetch'
  let saved
  game.onSave = (s) => {
    saved = s
  }
  game.save()
  for (const change of [
    { stage: 20 },
    { dog: { x: 0, z: NaN } },
    { wood: [1, 1] },
    { wood: [3] },
    { energy: 999 },
    { command: 'Run' },
    { bandaged: false },
  ]) {
    assert.equal(valid({ ...saved, ...change }), false)
  }
  game.start(saved)
  assert.equal(game.mode, 'play')
  assert.equal(game.state.command, 'Heel')
  game.state.mara.x += 1
  assert.notEqual(game.state.mara.x, saved.mara.x)
})

test('Comfort has a cooldown and cannot raise trust above 100', () => {
  const game = session()
  game.state.trust = 99
  game.command('Comfort')
  assert.equal(game.state.trust, 100)
  game.state.energy = 20
  game.command('Comfort')
  assert.equal(game.state.energy, 20)
  game.interact()
  assert.equal(game.state.trust, 100)
})

test('Scout identifies a safe flank and Guard warns about approaching thin ice', () => {
  const game = session(6, { x: 1, z: -34 })
  game.state.dog = { x: 2, z: -33 }
  let barks = 0
  game.onEffect = (effect) => {
    if (effect === 'bark') barks++
  }
  game.command('Scout')
  assert.ok(game.scoutPoint && safe(game.scoutPoint))
  for (let i = 0; i < 200; i++) {
    game.update(0.05)
    assert.ok(safe(game.state.dog))
  }
  assert.equal(barks, 1)
  assert.ok(distance(game.state.dog, game.scoutPoint) < 1)
  game.command('Guard')
  game.update(1)
  assert.equal(barks, 2)
})

test('Intro gives way to play and restart preserves save and sound callbacks', () => {
  const game = new Expedition()
  const saves = []
  const effects = []
  game.onSave = (checkpoint) => saves.push(checkpoint)
  game.onEffect = (effect) => effects.push(effect)
  game.start()
  game.interact()
  game.update(16.7)
  assert.equal(game.mode, 'intro')
  game.update(0.4)
  assert.equal(game.mode, 'play')
  assert.equal(saves.length, 1)
  game.interact()
  assert.deepEqual(effects, ['bark', 'bark', 'collect'])
  assert.equal(saves[0].stage, 0)
  assert.equal(saves[1].stage, 1)
  game.start(saves[0])
  assert.equal(game.stage, 0)
  assert.equal(game.goTo, null)
})

test('The check on Kite plays once and releases control when Mara moves', () => {
  const game = session()
  game.interact()
  assert.equal(game.interaction.stage, 0)
  game.update(1.1)
  assert.ok(Math.abs(game.interaction.elapsed - 1.1) < 1e-5)
  game.update(0.03, 1, 0)
  assert.equal(game.interaction, null)
  assert.equal(game.stage, 1)
})

test('Interacting with supplies finishes after 2.2 seconds', () => {
  const game = session(4, medicine)
  game.interact()
  game.update(2.3)
  assert.equal(game.stage, 5)
  assert.equal(game.interaction, null)
})
