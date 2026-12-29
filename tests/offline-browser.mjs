import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { decision } from '../src/game/campaign.ts'
import { Expedition, timberlineStart, valid } from '../src/game/expedition.ts'
import { monitorDialogue } from './voice-probe.mjs'

function stationSave(stage) {
  const game = new Expedition()
  game.start(timberlineStart())
  game.onChoice = (kind) => {
    if (kind === 'river') game.chooseRoute('ford')
    if (kind === 'wolf') game.faceWolf('retreat')
    if (kind === 'journey') game.respond(decision(game.state).choices[0][0])
  }
  for (let i = 0; i < 36; i++) {
    if (game.mode === 'ending') game.continueTrail()
    game.guide()
    for (let j = 0; j < 900 && game.goTo; j++) game.update(0.09)
    assert.ok(game.canReach())
    if (game.stage === stage) {
      assert.ok(valid(game.state))
      return game.state
    }
    game.interact()
  }
  assert.fail('Station unreachable')
}

const server = await preview({ preview: { host: '127.0.0.1', port: 4184, strictPort: true } })
const directory = 'test-results/station'
await mkdir(directory, { recursive: true })
let browser
try {
  browser = await chromium.launch()
  for (const [stage, speaker] of [
    [30, 'eli'],
    [33, 'ruth'],
  ]) {
    const context = await browser.newContext({ viewport: { width: 1120, height: 630 } })
    const page = await context.newPage()
    const audible = await monitorDialogue(page)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (e) => {
      if (e.type() === 'error' || e.text().includes('unavailable')) errors.push(e.text())
    })
    await page.goto('http://127.0.0.1:4184/')
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
    const entries = await page.evaluate(async (state) => {
      localStorage.setItem('northbound-lake-v1save', JSON.stringify(state))
      const cache = await caches.open(
        (await caches.keys()).find((c) => c.startsWith('northbound-glacier-')),
      )
      return (await cache.keys()).map((r) => new URL(r.url).pathname)
    }, stationSave(stage))
    for (const path of ['/audio/mara.mp3', '/audio/wild.mp3', '/index.html'])
      assert.ok(entries.includes(path))
    assert.ok(entries.some((x) => x.endsWith('.wasm')))
    await context.setOffline(true)
    await page.reload()
    await page.locator('#resumeGame').click()
    await page.locator('#act').waitFor({ timeout: 60000 })
    assert.equal(await page.locator('#scene').getAttribute('data-physics'), 'havok')
    await page.locator('#act').click()
    await page.locator('#modal[data-speaking=true]').waitFor()
    await audible(speaker)
    await page.screenshot({ path: directory + '/' + speaker + '.png' })
    await page.locator('button.decision').first().click()
    await page.locator('#hud').waitFor()
    assert.deepEqual(errors, [])
    console.log('Offline cache, Havok and conversation passed for ' + speaker)
    await context.close()
  }
} finally {
  await browser?.close()
  server.httpServer.close()
}
