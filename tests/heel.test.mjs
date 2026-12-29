import assert from 'node:assert/strict'
import test from 'node:test'
import { Expedition, distance, forward, gate } from '../src/game/expedition.ts'

function straightRun() {
  const game = new Expedition()
  game.play()
  const mara = { x: -22, z: 3 }
  Object.assign(game.state, {
    stage: 1,
    mara,
    dog: forward(mara, 0, -0.63, 1.32),
    heading: 0,
    dogHeading: 0,
    yaw: 0,
  })
  return game
}

for (const sprint of [false, true]) {
  test(`Kite heels alongside Mara while she ${sprint ? 'sprints' : 'walks'}`, () => {
    for (const fps of [60, 25, 12]) {
      const game = straightRun()
      const { mara, dog } = game.state
      for (let frame = 0; frame < 10 * fps; frame++) {
        game.update(1 / fps, 0, 1, sprint)
        if (frame < 2 * fps) continue
        assert.ok(Math.abs(dog.z - mara.z) < 0.75, `Kite fell out of formation at ${fps} fps`)
        assert.ok(dog.x - mara.x > 0.8 && dog.x - mara.x < 1.8)
        assert.equal(game.dogAction, 'Trot', `Kite broke stride at ${fps} fps`)
        assert.ok(Math.abs(game.dogSpeed - game.speed) < 0.1)
      }
      assert.ok(3 - mara.z > (sprint ? 35 : 14))
    }
  })
}

test('Kite advances each gait by actual travel and holds the phase on Stay', () => {
  const game = straightRun()
  const actions = new Set()
  for (let frame = 0; frame < 240; frame++) {
    const previous = { ...game.state.dog }
    const phase = game.dogCycle
    game.update(1 / 60, 0, frame < 120 ? 0.4 : 1)
    const step = distance(previous, game.state.dog)
    assert.ok(Math.abs(game.dogSpeed - step * 60) < 1e-8)
    const action = game.dogAction
    if (action !== 'Walk' && action !== 'Trot') continue
    actions.add(action)
    const stride = action === 'Walk' ? 0.505 : 1
    assert.ok(Math.abs(game.dogCycle - phase - step / stride) < 1e-8)
  }
  assert.ok(actions.has('Walk') && actions.has('Trot'))
  game.command('Stay')
  const phase = game.dogCycle
  game.update(1)
  assert.equal(game.dogCycle, phase)
  assert.equal(game.dogAction, 'Idle')
})

test('Bark plays at rest and leaves the legs moving on approach and Fetch', () => {
  const intro = new Expedition()
  intro.update(7.7)
  assert.equal(intro.dogAction, 'Idle')
  intro.update(1.85)
  assert.equal(intro.dogAction, 'Bark')
  for (const fetch of [false, true]) {
    const game = new Expedition()
    game.play()
    if (fetch) {
      Object.assign(game.state, {
        stage: 7,
        bandaged: true,
        mara: { ...gate },
        dog: { x: -10.5, z: -58 },
      })
      game.command('Fetch')
    } else game.interact()
    let movingDuringBark = 0
    let slide = 0
    for (let frame = 0; frame < 60 * (fetch ? 15 : 1); frame++) {
      const previous = { ...game.state.dog }
      game.update(1 / 60)
      if (game.bark <= 0) continue
      const step = distance(previous, game.state.dog)
      if (game.dogAction === 'Walk' || game.dogAction === 'Trot') movingDuringBark += step
      else slide += step
    }
    assert.ok(movingDuringBark > (fetch ? 1 : 0.3))
    assert.ok(slide < 0.01, `Kite slid ${slide} m during Bark`)
  }
})
