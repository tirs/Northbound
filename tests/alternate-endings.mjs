import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { decision } from '../src/game/campaign.ts'
import { Expedition, timberlineStart, valid } from '../src/game/expedition.ts'

const [, , file, output = 'test-results/alternate-endings'] = process.argv
assert.ok(file, 'Pass the path to the standalone HTML build')
const saveKey = 'northbound-lake-v1save'

// Produce both checkpoints through normal gameplay, including the return trip for Eli.
function trek(aid) {
  const game = new Expedition()
  game.start(timberlineStart())
  game.onChoice = (kind) => {
    if (kind === 'river') game.chooseRoute('bridge')
    if (kind === 'wolf') game.faceWolf('retreat')
    if (kind === 'journey') {
      const plan = { 30: aid, 35: 'push' }
      game.respond(plan[game.stage] ?? decision(game.state).choices[0][0])
    }
  }
  let ridge
  for (let step = 0; step < 40 && game.stage < 40; step++) {
    if (game.mode === 'ending') game.continueTrail()
    assert.equal(game.mode, 'play')
    if (game.stage === 35) ridge = structuredClone(game.state)
    game.guide()
    for (let frame = 0; frame < 1100 && game.goTo; frame++) game.update(0.1)
    assert.ok(game.canReach(), 'Could not approach stage ' + game.stage)
    game.interact()
    assert.ok(valid(game.state), 'Invalid state after stage ' + game.stage)
  }
  assert.ok(ridge)
  assert.equal(game.stage, 40)
  assert.equal(game.state.journey.aid, aid)
  assert.equal(game.state.journey.ending, '')
  assert.ok(!game.canReach())
  return { arrival: game.state, ridge }
}

async function playEnding(browser, aid, outcome, title) {
  const { arrival, ridge } = trek(aid)
  const context = await browser.newContext({
    viewport: { width: 640, height: 360 },
    isMobile: true,
    hasTouch: true,
    offline: true,
  })
  try {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error' || message.text().includes('Physics unavailable')) {
        errors.push(message.text())
      }
    })
    await page.addInitScript(
      ({ key, state }) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state))
      },
      { key: saveKey, state: arrival },
    )
    const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), saveKey)
    const shot = (name) => page.screenshot({ path: join(output, name + '.png') })
    await page.goto(pathToFileURL(file).href)
    await page.locator('#resumeGame').tap()
    await page.getByText('Reach the landing site', { exact: true }).waitFor({ timeout: 60000 })
    assert.equal(await page.locator('#scene').getAttribute('data-physics'), 'havok')
    assert.equal(await page.locator('#action').textContent(), 'Guide me')
    await page.keyboard.down('Shift')
    await page.locator('#act').tap()
    await page.getByText('Meet pilot', { exact: true }).waitFor({ timeout: 90000 })
    await page.keyboard.up('Shift')
    await page.locator('#act').tap()
    await page.locator('#intro').waitFor()
    await shot(outcome + '-scene')
    await page.locator('#retryRidge').waitFor({ timeout: 90000 })
    assert.equal(await page.locator('#panelTitle').textContent(), title)
    assert.equal(await page.locator('#modal').getAttribute('data-outcome'), outcome)
    const finished = await saved()
    assert.ok(valid(finished))
    assert.equal(finished.stage, 40)
    assert.equal(finished.journey.ending, outcome)
    await shot(outcome)
    await page.locator('#retryRidge').tap()
    await page.getByText('Read the clouds', { exact: true }).waitFor()
    assert.equal(await page.locator('#region').textContent(), 'Last Ridge')
    assert.deepEqual(await saved(), ridge, 'Retry must restore the original relay camp checkpoint')
    await shot(outcome + '-retry')
    assert.deepEqual(errors, [])
    console.log(title + ' and ridge retry passed offline')
  } finally {
    await context.close()
  }
}

await mkdir(output, { recursive: true })
const browser = await chromium.launch()
try {
  await playEnding(browser, 'rescue', 'coat', 'Borrowed Coat')
  await playEnding(browser, 'leave', 'silence', 'White Silence')
} finally {
  await browser.close()
}
