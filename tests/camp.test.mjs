import assert from 'node:assert/strict'
import test from 'node:test'
import { atRefuge, decision } from '../src/game/campaign.ts'
import { Expedition, readCheckpoint, timberlineStart, valid } from '../src/game/expedition.ts'
import { packAction, packView, withinCapacity } from '../src/rpg/survival.ts'

// Move directly to each landmark. The campaign tests separately exercise the guided walking routes.
function arrive(game) {
  const target = game.target
  game.state.mara = { ...target }
  game.state.dog = { ...target, x: target.x + 0.5 }
  assert.ok(game.canReach())
}

function reach(game, stage, choices = {}) {
  for (let i = 0; i < 40; i++) {
    assert.ok(valid(game.state), 'Corrupt checkpoint at stage ' + game.stage)
    if (game.stage === stage) {
      arrive(game)
      return game
    }
    if (game.mode === 'ending') {
      game.continueTrail()
      continue
    }
    arrive(game)
    if (game.stage === 12) game.chooseRoute('bridge')
    else if (game.stage === 15) game.faceWolf('retreat')
    else if (decision(game.state))
      game.respond(choices[game.stage] ?? decision(game.state).choices[0][0])
    else game.interact()
  }
  assert.fail('Did not reach stage ' + stage)
}

function journey(stage, choices) {
  const game = new Expedition()
  game.start(timberlineStart())
  return reach(game, stage, choices)
}

function use(s, id) {
  const camp = atRefuge(s)
  const view = packView(s, camp)
  const action = [...view.actions, ...view.skills].find((item) => item.id === id)
  assert.ok(action, 'Missing action ' + id)
  assert.equal(action.disabled, '', id)
  packAction(s, id, camp)
  assert.deepEqual(readCheckpoint(JSON.parse(JSON.stringify(s))), s)
}

function blocked(s, id) {
  const camp = atRefuge(s)
  const old = structuredClone(s)
  const action = packView(s, camp).actions.find((item) => item.id === id)
  assert.ok(!action || action.disabled)
  packAction(s, id, camp)
  assert.deepEqual(s, old, 'Unexpected cost for ' + id)
}

test('Later camp recipes require a refuge and recheck ingredients when selected', () => {
  const game = journey(21)
  const s = game.state
  assert.equal(atRefuge(s), false)
  for (const id of ['fuel', 'snare', 'bait']) blocked(s, id)
  reach(game, 22)
  assert.equal(atRefuge(s), true)
  blocked(s, 'snare')
  const bag = s.rpg.pack
  const supplies = { ...bag }
  use(s, 'bait')
  assert.equal(bag.berries, supplies.berries - 1)
  assert.equal(bag.ration, supplies.ration)
  assert.equal(s.journey.bait, true)
  blocked(s, 'bait')
  use(s, 'snare')
  assert.equal(bag.branch, supplies.branch - 1)
  assert.equal(s.journey.bait, false)
  assert.equal(s.journey.snare, true)
  blocked(s, 'snare')
  blocked(s, 'bait')
})

test('Bait uses a ration when all berries have been eaten and cannot create food from nothing', () => {
  const s = journey(22).state
  s.rpg.pack.berries = 0
  const hungry = structuredClone(s)
  hungry.rpg.pack.ration = 0
  blocked(hungry, 'bait')
  const before = s.rpg.pack.ration
  use(s, 'bait')
  assert.equal(s.rpg.pack.ration, before - 1)
  assert.equal(s.journey.bait, true)
})

test('A snare survives reload, resolves once overnight, and yields a single meal for the trail', () => {
  const game = journey(22)
  use(game.state, 'bait')
  use(game.state, 'snare')
  game.interact()
  assert.equal(game.mode, 'ending')
  const saved = JSON.parse(JSON.stringify(game.state))
  assert.equal(saved.journey.foodCache, 0)
  game.start(saved)
  game.continueTrail()
  const s = game.state
  assert.equal(s.stage, 23)
  assert.equal(s.journey.snare, false)
  assert.equal(s.journey.foodCache, 1)
  assert.equal(atRefuge(s), false)
  game.continueTrail()
  assert.equal(game.state.journey.foodCache, 1)
  s.rpg.hunger = 64
  s.warmth = 59
  use(s, 'stew')
  assert.equal(s.rpg.hunger, 22)
  assert.equal(s.warmth, 75)
  assert.equal(s.journey.foodCache, 0)
  blocked(s, 'stew')
  reach(game, 29)
  assert.equal(game.state.journey.foodCache, 0)
})

test('Two camps can bank food without duplicating it across a ridge retry', () => {
  const game = journey(28)
  for (const stage of [28, 34]) {
    reach(game, stage)
    use(game.state, 'bait')
    use(game.state, 'snare')
    game.interact()
    game.continueTrail()
  }
  assert.equal(game.stage, 35)
  const previous = structuredClone(game.state)
  assert.equal(previous.journey.foodCache, 2)
  assert.equal(previous.rpg.pack.branch, 0)
  blocked(game.state, 'snare')
  use(game.state, 'stew')
  assert.equal(game.state.journey.foodCache, 1)
  game.state.warmth = 0.001
  game.update(0.1)
  assert.equal(game.state.journey.ending, 'silence')
  game.retryRidge()
  assert.deepEqual(game.state, previous)
})

test('Preparing bait reserves enough wood for the snare, including after a reload', () => {
  const game = journey(34)
  use(game.state, 'fuel')
  assert.equal(game.state.rpg.pack.branch, 1)
  use(game.state, 'bait')
  game.start(JSON.parse(JSON.stringify(game.state)))
  blocked(game.state, 'fuel')
  blocked(game.state, 'splint')
  use(game.state, 'snare')
  assert.equal(game.state.rpg.pack.branch, 0)
  assert.equal(game.state.journey.snare, true)
})

test('Unused bait carries over until the final camp, where it provides one meal automatically', () => {
  const game = journey(22)
  use(game.state, 'bait')
  reach(game, 34)
  assert.equal(game.state.journey.bait, true)
  assert.equal(game.state.journey.foodCache, 0)
  assert.equal(game.state.rpg.pack.branch, 2)
  game.interact()
  game.start(JSON.parse(JSON.stringify(game.state)))
  game.continueTrail()
  const s = game.state
  assert.equal(s.stage, 35)
  assert.equal(s.journey.bait, false)
  assert.equal(s.journey.snare, false)
  assert.equal(s.journey.foodCache, 1)
  assert.equal(s.rpg.pack.branch, 1)
  assert.ok(valid(s))
})

test('Exhausting the spruce supply locks further recipes without wasting bait or food', () => {
  const s = journey(22).state
  use(s, 'fuel')
  use(s, 'splint')
  assert.equal(s.rpg.pack.branch, 0)
  for (const id of ['bait', 'snare', 'fuel', 'splint']) blocked(s, id)
})

function grams(s) {
  const view = packView(s, atRefuge(s))
  const measured = Math.round(view.weight * 1000)
  assert.equal(
    measured,
    view.items.reduce((sum, item) => sum + Math.round(item.weight * 1000), 0),
  )
  return measured
}

for (const [bundles, heat] of [
  [1, 21],
  [2, 29],
  [3, 37],
]) {
  test(
    'A signal fire burns ' +
      bundles +
      ' bundle(s) for ' +
      heat +
      ' warmth with consistent carried weight',
    () => {
      const game = journey(22)
      const s = game.state
      assert.equal(s.journey.firewood, 1)
      const load = grams(s)
      for (let i = 1; i < bundles; i++) {
        use(s, 'fuel')
        assert.equal(grams(s), load)
        assert.equal(s.rpg.pack.branch, 2 - i)
      }
      reach(game, 39)
      const ridge = game.state
      assert.equal(ridge.journey.firewood, bundles)
      const before = grams(ridge)
      ridge.warmth = 42
      game.respond('smoke')
      assert.equal(ridge.journey.firewood, 0)
      assert.equal(ridge.warmth, 42 + heat)
      assert.equal(grams(ridge), before - 300 * (bundles - 1))
      assert.equal(ridge.journey.battery, true)
      assert.equal(ridge.journey.signal, 'smoke')
      assert.ok(valid(ridge))
    },
  )
}

test('Choosing the beacon preserves the prepared signal bundles and consumes the battery', () => {
  const game = journey(28)
  use(game.state, 'fuel')
  reach(game, 39)
  const s = game.state
  const before = grams(s)
  game.respond('beacon')
  assert.equal(s.journey.battery, false)
  assert.equal(s.journey.firewood, 2)
  assert.equal(grams(s), before)
  assert.ok(valid(s))
})

test('The canyon dressing respects medical rank, consumes one dressing and clears an arm injury', () => {
  for (const rank of [0, 1, 2]) {
    const game = journey(17)
    for (let i = 0; i < rank; i++) use(game.state, 'skill:medicine')
    reach(game, 19, { 17: 'rush' })
    const r = game.state.rpg
    assert.equal(r.injury, 'arm')
    r.health = 48
    const gauze = r.pack.gauze
    game.respond('dress')
    assert.equal(r.health, 48 + 18 + 9 * rank)
    assert.equal(r.injury, 'none')
    assert.equal(r.pack.gauze, gauze - 1)
    const restored = readCheckpoint(game.state)
    assert.equal(restored.rpg.skills.medicine, rank)
    assert.equal(restored.rpg.pack.gauze, gauze - 1)
  }
})

test('A packed splint is used before a dressing on the ledge, while pushing on preserves the wound', () => {
  for (const treatment of ['dress', 'carry']) {
    const game = journey(16)
    packAction(game.state, 'splint', true)
    reach(game, 19, { 17: 'rush' })
    const r = game.state.rpg
    const gauze = r.pack.gauze
    const health = r.health
    assert.equal(r.pack.splint, 1)
    game.respond(treatment)
    assert.equal(r.pack.gauze, gauze)
    assert.equal(r.pack.splint, treatment === 'dress' ? 0 : 1)
    assert.equal(r.injury, treatment === 'dress' ? 'none' : 'arm')
    assert.equal(r.health, treatment === 'dress' ? health + 14 : health)
    assert.ok(valid(game.state))
  }
})

test('Ruth can provide medical care or equipment for Kite but cannot award both', () => {
  for (const choice of ['offer', 'pack']) {
    const game = journey(33)
    const s = game.state
    s.rpg.injury = 'ribs'
    s.rpg.health = 56
    s.rpg.pack.ration = 1
    s.rpg.pack.gauze = 1
    const before = packView(s, true)
    const stamina = s.rpg.kiteStamina
    game.respond(choice)
    const packed = choice === 'pack'
    const view = packView(s, true)
    assert.equal(view.capacity, before.capacity + (packed ? 1 : 0))
    assert.equal(Math.round((view.weight - before.weight) * 1000), packed ? 400 : 0)
    assert.equal(s.rpg.health, packed ? 56 : 88)
    assert.equal(s.rpg.injury, packed ? 'ribs' : 'none')
    assert.equal(s.rpg.kiteStamina, stamina - (packed ? 8 : 0))
    assert.ok(withinCapacity(s))
    const checkpoint = structuredClone(s)
    game.respond(choice === 'pack' ? 'offer' : 'pack')
    assert.deepEqual(s, checkpoint)
    assert.ok(valid(s))
  }
})

test('A full berry harvest leaves room for a spare ration only after fitting Kite’s pouches', () => {
  const game = journey(11)
  const s = game.state
  use(s, 'skill:forage')
  use(s, 'skill:forage')
  use(s, 'ration')
  game.interact()
  for (let i = 0; i < 3; i++) use(s, 'gather')
  assert.equal(s.rpg.pack.berries, 12)
  assert.equal(s.rpg.remainingFruit, 0)
  reach(game, 33, { 32: 'valley' })
  assert.equal(grams(game.state), 7900)
  assert.equal(game.state.rpg.pack.ration, 1)
  game.respond('pack')
  assert.equal(game.state.rpg.pack.ration, 2)
  assert.equal(grams(game.state), 8200)
  const checkpoint = readCheckpoint(JSON.parse(JSON.stringify(game.state)))
  assert.deepEqual(checkpoint, game.state)
  checkpoint.journey.radio = 'offer'
  checkpoint.journey.pouches = false
  assert.equal(withinCapacity(checkpoint), false)
  assert.equal(readCheckpoint(checkpoint), null)
})

test('Tracking and Navigation reduce exposure on their respective whiteout routes', () => {
  for (const skill of ['tracking', 'navigation']) {
    const id = skill === 'tracking' ? 'scent' : 'compass'
    const untrained = journey(27)
    const trained = journey(27)
    use(trained.state, 'skill:' + skill)
    for (const game of [trained, untrained]) {
      game.state.rpg.focus = 10
      game.state.warmth = 55
      game.respond(id)
      assert.equal(game.state.journey.trail, id)
      assert.ok(valid(game.state))
    }
    assert.ok(trained.state.warmth > untrained.state.warmth)
    assert.equal(trained.state.rpg.marks, untrained.state.rpg.marks - 1)
  }
})

test('Invalid bait, snare and fuel combinations cannot enter through a checkpoint import', () => {
  const s = journey(22).state
  for (const values of [{ bait: true, snare: true }, { firewood: 0 }]) {
    assert.equal(readCheckpoint({ ...s, journey: { ...s.journey, ...values } }), null)
  }
})
