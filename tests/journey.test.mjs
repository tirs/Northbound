import test from 'node:test'
import assert from 'node:assert/strict'
import { Expedition, readCheckpoint, timberlineStart, valid, distance } from '../src/game/expedition.ts'
import { decision, newZone, journeyTarget } from '../src/game/campaign.ts'
import { rangePosition, chapterOf, pointFor } from '../src/game/journey.ts'

function approach(game, dt = 0.135) {
  game.guide()
  for (let i = 0; game.goTo && i < Math.ceil(110 / dt); i++) {
    const before = { ...game.state.mara }
    game.update(dt)
    assert.equal(game.mode, 'play', 'Survive travel to ' + game.stage)
    assert.ok(distance(before, game.state.mara) <= dt * 3.87)
    if (game.stage >= 17)
      for (const actor of [game.state.mara, game.state.dog]) {
        assert.deepEqual(rangePosition(actor, game.stage), actor)
      }
  }
  assert.ok(game.canReach(), 'did not reach ' + game.stage + ' ' + JSON.stringify(game.state.mara))
}

function trek(options = {}, until = 41, dt = 0.135) {
  const game = new Expedition()
  game.onSave = (s) =>
    assert.ok(valid(s), 'Invalid save at ' + s.stage + ' ' + JSON.stringify(s.journey))
  game.onChoice = (kind) => {
    if (kind === 'river') game.chooseRoute('bridge')
    if (kind === 'wolf') game.faceWolf('retreat')
    if (kind === 'journey') game.respond(options[game.stage] || decision(game.state).choices[0][0])
  }
  const restore = timberlineStart()
  delete restore.journey
  game.start(restore)
  for (let i = 0; i < 45; i++) {
    if (game.mode === 'ending') {
      if (game.state.journey.ending) break
      game.continueTrail()
    }
    if (game.stage === until) break
    approach(game, dt)
    const old = game.stage
    game.interact()
    assert.ok(
      game.stage > old || game.mode === 'ending' || game.state.journey.returning,
      'progress at ' + old,
    )
    const saved = structuredClone(game.state)
    assert.deepEqual(readCheckpoint(saved), saved)
    if (game.mode === 'play') game.start(saved)
  }
  return game
}
for (const [outcome, options, dt] of [
  ['light', {}, 0.135],
  ['coat', { 35: 'push' }, 0.05],
  ['silence', { 30: 'leave', 35: 'push' }, 0.135],
  [
    'light',
    {
      17: 'rush',
      19: 'carry',
      21: 'detour',
      25: 'basic',
      27: 'compass',
      30: 'leave',
      32: 'ridge',
      33: 'offer',
      39: 'smoke',
    },
    0.06,
  ],
  ['silence', { 30: 'leave', 37: 'force', 33: 'pack' }, 0.08],
]) {
  test('A continuous journey resolves ' + outcome + ' via ' + JSON.stringify(options), () => {
    const g = trek(options, 41, dt)
    assert.equal(g.stage, 40)
    assert.equal(g.state.journey.ending, outcome)
    const recorded = structuredClone(g.state)
    g.start(recorded)
    assert.equal(g.mode, 'ending')
    g.retryRidge()
    assert.equal(g.stage, 35)
    assert.equal(g.mode, 'play')
    assert.equal(g.state.journey.window, '')
    assert.equal(g.state.journey.ending, '')
    assert.equal(g.state.journey.aid, recorded.journey.aid)
    assert.ok(valid(g.state))
  })
}
test('Eli needs a return trip and the kit stays in the checkpoint', () => {
  const g = trek({}, 31)
  approach(g)
  g.interact()
  assert.equal(g.stage, 31)
  assert.equal(g.state.journey.returning, true)
  g.start(structuredClone(g.state))
  assert.deepEqual(journeyTarget(g.state), pointFor(30))
  approach(g)
  g.interact()
  assert.equal(g.state.journey.returning, false)
  assert.equal(g.stage, 32)
})
test('A cold collapse on the ridge restores the exact camp save', () => {
  const g = trek({}, 35)
  const saved = structuredClone(g.state)
  g.state.warmth = 0.01
  g.update(0.1)
  assert.equal(g.state.journey.ending, 'silence')
  assert.equal(g.mode, 'ending')
  g.retryRidge()
  assert.deepEqual(g.state, saved)
})
test('Malformed saves cannot jump chapters or invent a rescue', () => {
  const g = trek({}, 35)
  const mutate = (f) => {
    const s = structuredClone(g.state)
    f(s)
    assert.equal(readCheckpoint(s), null)
  }
  mutate((s) => (s.journey.ending = 'coat'))
  mutate((s) => (s.journey.lastCamp = '{}'))
  mutate((s) => (s.journey.window = 'push'))
  mutate((s) => (s.journey.aid = 'leave'))
  mutate((s) => (s.stage = 42))
  mutate((s) => (s.mara.z = 0))
  mutate((s) => (s.dog.x = 60))
  mutate((s) => (s.journey = {}))
  mutate((s) => delete s.journey)
})
test('Chapter transitions and prompts do not accept actions from the wrong stage', () => {
  const g = trek({}, 17)
  const old = structuredClone(g.state)
  g.respond('rush')
  g.continueTrail()
  assert.deepEqual(g.state, old)
  approach(g)
  const near = structuredClone(g.state)
  g.respond('bogus')
  assert.deepEqual(g.state, near)
  g.respond('secure')
  assert.equal(g.stage, 18)
  assert.equal(chapterOf(g.stage), 3)
})

test('Dialogue follows the chosen radio and the speaker at the sled, station and summit', () => {
  const g = trek({}, 30)
  const lines = []
  g.onLine = (key) => lines.push(key)
  const step = () => {
    approach(g)
    g.interact()
  }
  step()
  step()
  step()
  approach(g)
  g.respond('ridge')
  step()
  step()
  assert.deepEqual(
    lines.filter((x) => x !== 'return'),
    ['eli', 'paw', 'rescue', 'radio', 'joRadio', 'ruth', 'weather'],
  )
  g.continueTrail()
  while (g.mode === 'play') step()
  assert.deepEqual(lines.slice(-2), ['pilot', 'light'])
  assert.equal(lines.filter((x) => x === 'eli').length, 1)
  const alt = trek({ 30: 'leave', 35: 'push' }, 30)
  const missed = []
  alt.onLine = (key) => missed.push(key)
  while (!alt.state.journey.ending) {
    if (alt.mode === 'ending') alt.continueTrail()
    approach(alt)
    alt.interact()
  }
  assert.ok(missed.includes('pilot'))
  for (const key of ['light', 'joRadio', 'rescue', 'paw']) assert.ok(!missed.includes(key))
})
