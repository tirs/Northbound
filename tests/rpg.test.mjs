import assert from 'node:assert/strict'
import test from 'node:test'
import { initial, readCheckpoint, timberlineStart, valid } from '../src/game/expedition.ts'
import { berries } from '../src/game/river.ts'
import {
  expeditionEvent,
  fordSafe,
  guardReady,
  initialRpg,
  migrateRpg,
  packAction,
  packView,
  travelFactor,
  updateSurvival,
  validRpg,
  withinCapacity,
} from '../src/rpg/survival.ts'

function lake(stage) {
  const s = initial()
  s.stage = stage
  s.bandaged = stage >= 6
  s.wood = stage >= 8 ? [0, 1] : []
  s.rpg = migrateRpg(stage)
  return s
}

function pickup(s) {
  s.mara = { ...berries }
  expeditionEvent(s, 'forage')
  s.stage = 12
  return s
}

function option(s, id, camp = false) {
  const { actions, skills } = packView(s, camp)
  return [...actions, ...skills].find((entry) => entry.id === id)
}

function apply(s, id, camp = false) {
  const item = option(s, id, camp)
  assert.ok(item, id + ' was missing')
  assert.equal(item.disabled, '')
  const message = packAction(s, id, camp)
  assert.ok(message.length > 0)
  assert.ok(validRpg(s.rpg))
  assert.ok(withinCapacity(s))
  return message
}

test('Every legacy lake stage reconstructs the right gear and does not duplicate event rewards', () => {
  for (let stage = 0; stage <= 10; stage++) {
    const s = lake(stage)
    const { rpg, route, wolf, wolfSeen, complete, ...legacy } = s
    const restored = readCheckpoint({ ...legacy, version: 1 })
    assert.deepEqual(restored.rpg, rpg)
    assert.ok(valid(restored))
    const snapshot = structuredClone(restored)
    for (const event of rpg.completed) assert.equal(expeditionEvent(restored, event), '')
    assert.deepEqual(restored, snapshot)
    const inventory = packView(restored, false)
    const holds = (name) => inventory.items.some((item) => item.name === name)
    assert.equal(holds('Emergency blanket'), stage >= 2)
    assert.equal(holds('Paw dressing'), stage === 5)
    assert.equal(holds('Dry spruce bundle'), stage >= 8 && stage < 10)
    assert.ok(inventory.weight <= inventory.capacity)
    assert.equal(
      inventory.weight,
      Math.round(inventory.items.reduce((sum, x) => sum + x.weight, 0) * 1000) / 1000,
    )
  }
})

test('New saves reject invalid stats, impossible gear, duplicate rewards and unearned marks', () => {
  const base = migrateRpg(10)
  assert.ok(validRpg(base))
  for (const patch of [
    { hunger: NaN },
    { kiteStamina: Infinity },
    { injury: 'unknown' },
    { fear: 101 },
    { health: 0 },
    { health: -1 },
    { marks: base.marks + 1 },
    { completed: [...base.completed, 'paw'] },
    { completed: [...base.completed, 'ford', 'bridge'] },
    { completed: ['unknown'] },
    { skills: { ...base.skills, tracking: 2.5 } },
    { pack: { ...base.pack, berries: -1 } },
    { pack: { ...base.pack, splint: 1 } },
    { pack: { ...base.pack, ration: 0.5 } },
    { pack: null },
  ])
    assert.equal(validRpg({ ...base, ...patch }), false)
  assert.deepEqual(initialRpg(), migrateRpg(0))
  const loaded = lake(8)
  loaded.rpg.pack.berries = 2
  assert.equal(valid(loaded), false)
})

test('First aid cannot consume the dressing reserved for the Chapter 1 objective', () => {
  const s = lake(5)
  for (let i = 0; i < 2; i++) {
    expeditionEvent(s, 'ice')
    assert.ok(s.rpg.health < 100)
    apply(s, 'bandage')
    assert.equal(s.rpg.injury, 'none')
  }
  assert.equal(s.rpg.pack.gauze, 0)
  assert.ok(option(s, 'bandage').disabled)
  assert.ok(packView(s, false).items.find((i) => i.name === 'Paw dressing'))
  assert.equal(option(s, 'paw'), undefined)
})

test('Crafting conserves weight and spends limited materials only at camp', () => {
  const s = lake(10)
  const before = structuredClone(s)
  packAction(s, 'wrap', false)
  packAction(s, 'unknown', true)
  assert.deepEqual(s, before)
  const initialWeight = packView(s, true).weight
  apply(s, 'splint', true)
  assert.equal(packView(s, true).weight, initialWeight)
  assert.ok(option(s, 'wrap', true).disabled)
  const snapshot = structuredClone(s)
  packAction(s, 'wrap', true)
  assert.deepEqual(s, snapshot)
  const traveler = timberlineStart(s)
  assert.equal(traveler.rpg.pack.splint, 1)
  expeditionEvent(traveler, 'ford')
  assert.equal(traveler.rpg.injury, 'leg')
  assert.ok(travelFactor(traveler) < 1)
  assert.ok(option(traveler, 'bandage').disabled)
  apply(traveler, 'brace')
  assert.equal(traveler.rpg.injury, 'none')
  assert.equal(traveler.rpg.pack.splint, 0)
  assert.equal(travelFactor(traveler), 1)
})

test('Navigation or gaiters prevent a leg injury, while the bridge uses stamina', () => {
  const s = lake(10)
  const bare = timberlineStart(s)
  const trained = timberlineStart(s)
  apply(trained, 'skill:navigation')
  apply(s, 'wrap', true)
  const protectedBoots = timberlineStart(s)
  assert.equal(fordSafe(bare), false)
  for (const player of [bare, trained, protectedBoots]) expeditionEvent(player, 'ford')
  assert.equal(bare.rpg.injury, 'leg')
  for (const player of [trained, protectedBoots]) {
    assert.ok(fordSafe(player))
    assert.equal(player.rpg.injury, 'none')
    assert.ok(player.warmth > bare.warmth)
    assert.ok(player.wet > 0 && player.wet < bare.wet)
  }
  apply(bare, 'skill:medicine')
  apply(bare, 'bandage')
  assert.equal(bare.rpg.injury, 'none')
  const dry = timberlineStart()
  expeditionEvent(dry, 'bridge')
  assert.equal(dry.wet, 0)
  assert.ok(dry.energy < 100 && dry.rpg.kiteStamina < 100)
  const after = structuredClone(dry)
  expeditionEvent(dry, 'ford')
  assert.deepEqual(dry, after)
})

test('Fruit is limited to the shrub, pack capacity and finite harvest', () => {
  const novice = pickup(timberlineStart())
  const trained = timberlineStart()
  apply(trained, 'skill:forage')
  apply(trained, 'skill:forage')
  pickup(trained)
  assert.ok(trained.rpg.pack.berries > novice.rpg.pack.berries)
  assert.ok(trained.rpg.remainingFruit > novice.rpg.remainingFruit)
  trained.mara.x += 5
  assert.ok(option(trained, 'gather').disabled)
  trained.mara.x -= 5
  for (let i = 0; i < 12 && !option(trained, 'gather')?.disabled; i++) apply(trained, 'gather')
  assert.ok(trained.rpg.remainingFruit > 0)
  assert.equal(packView(trained, false).weight, packView(trained, false).capacity)
  assert.ok(travelFactor(trained) < 1)
  const full = structuredClone(trained)
  packAction(trained, 'gather', false)
  assert.deepEqual(trained, full)
  apply(trained, 'berries')
  assert.ok(trained.rpg.hunger < full.rpg.hunger)
  apply(trained, 'gather')
  assert.equal(trained.rpg.remainingFruit, 0)
  assert.equal(option(trained, 'gather'), undefined)
  assert.ok(valid(trained))
  const saved = readCheckpoint(trained)
  assert.deepEqual(saved.rpg, trained.rpg)
  apply(saved, 'berries')
  assert.notDeepEqual(saved.rpg, trained.rpg)
})

test('Handled or fed dogs can stand guard, poor trust risks injury, retreat preserves health', () => {
  const s = timberlineStart()
  expeditionEvent(s, 'wolf')
  assert.equal(guardReady(s), false)
  const calm = structuredClone(s)
  apply(calm, 'skill:handling')
  assert.ok(guardReady(calm))
  const fed = structuredClone(s)
  apply(fed, 'share')
  assert.ok(guardReady(fed))
  const retreat = structuredClone(s)
  expeditionEvent(retreat, 'retreat')
  assert.equal(retreat.rpg.kiteHealth, s.rpg.kiteHealth)
  assert.ok(retreat.warmth < s.warmth)
  expeditionEvent(calm, 'guard')
  assert.ok(calm.trust > s.trust)
  expeditionEvent(s, 'guard')
  assert.ok(calm.rpg.kiteHealth > s.rpg.kiteHealth)
  const injured = s.rpg.kiteHealth
  apply(s, 'paw')
  assert.ok(s.rpg.kiteHealth > injured)
  assert.ok(validRpg(s.rpg))
})

test('Every rank costs one mark and training cannot overspend or exceed rank two', () => {
  const s = lake(10)
  assert.equal(s.rpg.marks, 4)
  assert.equal(packView(s, true).skills.length, 5)
  for (const skill of ['tracking', 'tracking', 'medicine', 'navigation']) apply(s, 'skill:' + skill)
  assert.equal(s.rpg.marks, 0)
  assert.equal(s.rpg.skills.tracking, 2)
  const trained = structuredClone(s)
  for (const entry of packView(s, true).skills) {
    assert.ok(entry.disabled)
    packAction(s, entry.id, true)
  }
  assert.deepEqual(trained, s)
  const rookie = lake(10)
  s.command = rookie.command = 'Track'
  const [early, late] = [s.rpg.focus, rookie.rpg.focus]
  for (const player of [s, rookie]) updateSurvival(player, 10, false, false)
  assert.ok(early - s.rpg.focus < late - rookie.rpg.focus)
})

test('Camp rest, warmth, hunger and fatigue change survival, down to collapse', () => {
  const s = lake(10)
  s.wet = 4
  s.warmth = 35
  s.rpg.health = 40
  s.rpg.hunger = 90
  s.rpg.kiteStamina = 40
  const fatigue = structuredClone(s)
  updateSurvival(fatigue, 6, true, false)
  assert.ok(fatigue.rpg.hunger > s.rpg.hunger)
  assert.ok(fatigue.rpg.kiteStamina < s.rpg.kiteStamina)
  assert.ok(fatigue.rpg.morale < s.rpg.morale)
  updateSurvival(s, 6, false, true)
  assert.ok(s.rpg.health > 40 && s.rpg.kiteStamina > 40)
  apply(s, 'dry', true)
  assert.equal(s.wet, 0)
  apply(s, 'meal', true)
  assert.ok(s.warmth > 35)
  assert.ok(s.rpg.hunger < 50)
  apply(s, 'ration')
  assert.equal(s.rpg.pack.ration, 0)
  s.rpg.health = 0.2
  s.rpg.hunger = 100
  assert.equal(updateSurvival(s, 1, false, false), false)
  assert.equal(s.rpg.health, 0)
})

test('Each injury has a distinct effect and camp or field care restores movement', () => {
  const s = lake(8)
  const loadedSpeed = travelFactor(s)
  expeditionEvent(s, 'ice')
  assert.equal(s.rpg.injury, 'ribs')
  const fresh = s.energy
  updateSurvival(s, 1, true, false)
  assert.ok(s.energy < fresh)
  expeditionEvent(s, 'ice')
  assert.equal(s.rpg.injury, 'arm')
  assert.ok(travelFactor(s) < loadedSpeed)
  apply(s, 'bandage')
  assert.equal(travelFactor(s), loadedSpeed)
})

test('All camp crafting combinations leave space for critical items after the night', () => {
  for (const first of ['wrap', 'splint', 'meal']) {
    for (const second of ['wrap', 'splint', 'meal', 'ration', 'share']) {
      const s = lake(10)
      apply(s, first, true)
      packAction(s, second, true)
      const traveler = pickup(timberlineStart(s))
      assert.ok(valid(traveler))
      assert.ok(traveler.rpg.pack.berries > 0)
      assert.ok(packView(traveler, false).items.some((gear) => gear.name === 'Shelter tarp'))
    }
  }
})
