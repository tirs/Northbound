import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { timberlineStart, valid } from '../src/game/expedition.ts'
import { dialogue } from '../src/game/dialogue.ts'

const server = await preview({ preview: { port: 4174, host: '127.0.0.1', strictPort: true } })
let browser
try {
  browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 720, height: 396 }, hasTouch: true })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text())
  })
  const saveKey = 'northbound-lake-v1save'
  const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), saveKey)
  await page.addInitScript(
    ({ key, state }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state))
      Object.defineProperty(window, 'speechSynthesis', { value: undefined })
      const start = AudioBufferSourceNode.prototype.start
      window.lines = []
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.buffer?.duration > 70 && args.length === 3) window.lines.push(args[1])
        return start.apply(this, args)
      }
    },
    { key: saveKey, state: timberlineStart() },
  )
  const cue = (key) =>
    page.waitForFunction((offset) => window.lines.includes(offset), dialogue[key].start)
  const objective = async (name) => {
    await page.getByText(name, { exact: true }).waitFor()
    assert.equal(await page.locator('#region').textContent(), 'Timberline')
    console.log('Reached ' + name)
  }
  const interact = async (action) => {
    const button = page.locator('#act')
    await page.waitForFunction(
      (label) => ['Guide me', label].includes(document.querySelector('#action').textContent),
      action,
    )
    if ((await page.locator('#action').textContent()) === 'Guide me') await button.click()
    await page.getByText(action, { exact: true }).waitFor({ timeout: 90000 })
    await button.click()
  }
  await page.goto('http://127.0.0.1:4174/')
  await page.click('#resumeGame')
  await objective('Forage for food')
  await interact('Gather berries')
  await objective('Find the crossing')
  await cue('forage')
  await interact('Read sign')
  await page.click('#bridge')
  await objective('Reach the river')
  await cue('bridge')
  assert.equal((await saved()).route, 'bridge')
  await page.reload()
  await page.click('#resumeGame')
  await objective('Reach the river')
  assert.equal((await saved()).route, 'bridge')
  await interact('Check crossing')
  await objective('Cross the river')
  await interact('Reach far bank')
  await objective('Wolf on the trail')
  await cue('across')
  await interact('Face the wolf')
  await page.click('#retreat')
  await objective('Find the trail cairn')
  await cue('wolf')
  await cue('safe')
  await interact('Read cairn')
  await cue('cut')
  await page.getByText('Above the Cut', { exact: true }).waitFor()
  assert.ok(
    await page.locator('#dialog').evaluate((dialog) => dialog.scrollHeight <= dialog.clientHeight),
  )
  const final = await saved()
  assert.ok(valid(final))
  assert.equal(final.complete, true)
  assert.equal(final.wolf, 'retreat')
  assert.equal(final.route, 'bridge')
  assert.deepEqual(errors, [])
  console.log('Timberline bridge, checkpoint, wolf detour and ridge passed')
} finally {
  await browser?.close()
  server.httpServer.close()
}
