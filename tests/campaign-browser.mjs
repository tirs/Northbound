import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { monitorDialogue } from './voice-probe.mjs'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { Expedition, timberlineStart, valid } from '../src/game/expedition.ts'
import { laterActions } from '../src/game/journey.ts'

function ridge() {
  const g = new Expedition()
  g.start(timberlineStart())
  g.onChoice = (key) => (key === 'river' ? g.chooseRoute('bridge') : g.faceWolf('retreat'))
  for (let i = 11; i <= 16; i++) {
    g.guide()
    for (let n = 0; n < 700 && g.goTo; n++) g.update(0.1)
    g.interact()
  }
  assert.ok(valid(g.state) && g.state.complete)
  return g.state
}
const file = process.argv[2]
const server = file
  ? null
  : await preview({ preview: { port: 4182, host: '127.0.0.1', strictPort: true } })
const output = 'test-results/campaign'
await mkdir(output, { recursive: true })
let browser
try {
  browser = await chromium.launch()
  const page = await browser.newPage({
    viewport: { width: 640, height: 360 },
    hasTouch: true,
    isMobile: true,
  })
  const audible = await monitorDialogue(page)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error' || e.text().includes('Physics unavailable')) errors.push(e.text())
  })
  await page.addInitScript((s) => {
    if (!localStorage.getItem('northbound-lake-v1save'))
      localStorage.setItem('northbound-lake-v1save', JSON.stringify(s))
  }, ridge())
  if (file) await page.context().setOffline(true)
  await page.goto(file ? pathToFileURL(file).href : 'http://127.0.0.1:4182/')
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('northbound-lake-v1save')))
  const shot = async (name) => page.screenshot({ path: output + '/' + name + '.png' })
  await page.locator('#resumeGame').tap()
  const action = async (label) => {
    await page.waitForFunction(
      (label) =>
        !document.querySelector('#hud').hidden &&
        ['Guide me', label].includes(document.querySelector('#action').textContent),
      label,
      { timeout: 45000 },
    )
    if ((await page.locator('#action').textContent()) === 'Guide me') {
      await page.keyboard.down('Shift')
      await page.locator('#act').tap()
    }
    await page.waitForFunction((name) => document.querySelector('#action').textContent === name, label, {
      timeout: 90000,
    })
    await page.keyboard.up('Shift')
    await page.locator('#act').tap()
  }
  await action('Read cairn')
  assert.equal(await page.locator('#scene').getAttribute('data-physics'), 'havok')
  const choices = {
    17: 'secure',
    19: 'dress',
    21: 'wait',
    25: 'lined',
    27: 'scent',
    30: 'rescue',
    32: 'ridge',
    33: 'pack',
    35: 'wait',
    37: 'rest',
    39: 'smoke',
  }
  for (let i = 17; i <= 40; i++) {
    if ((i - 17) % 6 === 0) {
      await page.locator('#nextChapter').waitFor()
      await shot('start-' + i)
      await page.locator('#nextChapter').tap()
    }
    const label = laterActions[i - 17][2]
    await action(label)
    if (choices[i]) {
      await page.locator('#' + choices[i]).waitFor()
      if ([17, 21, 30, 35].includes(i)) await shot('choice-' + i)
      if (i === 30 || i === 33) await audible(i === 30 ? 'eli' : 'ruth')
      await page.locator('#' + choices[i]).tap()
    }
    if (i === 31) await action('Help Eli')
    const spoken = { 31: 'rescue', 32: 'joRadio', 34: 'weather', 39: 'pilot', 40: 'light' }[i]
    if (spoken) await audible(spoken)
    const s = await saved()
    assert.ok(valid(s), 'Invalid save at ' + i)
    assert.equal(s.stage, [22, 28, 34, 40].includes(i) ? i : i + 1)
    console.log('Passed', i, label)
  }
  await page.getByText('Station Light', { exact: true }).waitFor()
  await shot('light')
  assert.equal((await saved()).journey.ending, 'light')
  await page.locator('#retryRidge').tap()
  await page.getByText('Read the clouds', { exact: true }).waitFor()
  assert.equal((await saved()).stage, 35)
  assert.deepEqual(errors, [])
  console.log('Station Light and ridge retry passed')
} finally {
  await browser?.close()
  server?.httpServer.close()
}
