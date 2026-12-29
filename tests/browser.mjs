import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { dialogue } from '../src/game/dialogue.ts'

const output = 'test-results'
await mkdir(output, { recursive: true })
const server = await preview({ preview: { port: 4173, host: '127.0.0.1', strictPort: true } })
let browser
try {
  browser = await chromium.launch()
  for (const mobile of [false, true]) {
    const dimensions = mobile ? { width: 844, height: 390 } : { width: 960, height: 540 }
    const scope = await browser.newContext({ viewport: dimensions, isMobile: mobile, hasTouch: mobile })
    const page = await scope.newPage()
    // Capture real, non-silent samples from the decoded narration, with no device speech API.
    await page.addInitScript(() => {
      Object.defineProperty(window, 'speechSynthesis', { value: undefined })
      window.narration = []
      const start = AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.buffer?.duration > 70 && args.length === 3) {
          const analyser = this.context.createAnalyser()
          analyser.fftSize = 32768
          this.connect(analyser)
          const line = { offset: args[1], peak: 0 }
          window.narration.push(line)
          const data = new Float32Array(analyser.fftSize)
          const monitor = setInterval(() => {
            analyser.getFloatTimeDomainData(data)
            for (const value of data) line.peak = Math.max(line.peak, Math.abs(value))
          }, 20)
          this.addEventListener('ended', () => clearInterval(monitor), { once: true })
        }
        return start.apply(this, args)
      }
    })
    const audible = (key) =>
      page
        .waitForFunction(
          (offset) => window.narration.some((entry) => entry.offset === offset && entry.peak > 0.01),
          dialogue[key].start,
        )
        .catch(async (error) => {
          const readings = await page.evaluate(() => window.narration)
          throw new Error('No audio detected for ' + key + ' ' + JSON.stringify(readings), {
            cause: error,
          })
        })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text())
    })
    const click = async (selector) => {
      const button = page.locator(selector)
      if (mobile) await button.tap()
      else await button.click()
    }
    const name = mobile ? 'touch' : 'desktop'
    await page.goto('http://127.0.0.1:4173/')
    await page.evaluate(() => document.fonts.ready)
    await page.locator('#newGame').click({ trial: true })
    const options = await page.locator('#options').boundingBox()
    const edition = await page.locator('#edition').boundingBox()
    if (edition) assert.ok(options.y + options.height <= edition.y)
    await page.screenshot({ path: output + '/' + name + '-title.png' })
    await click('#options')
    assert.equal(await page.locator('#voiceVolume').inputValue(), '100')
    await page.locator('#voiceVolume').fill('90')
    await page.keyboard.press('Escape')
    await click('#viewScenes')
    await page.locator('#viewer').waitFor({ state: 'visible' })
    assert.equal(await page.locator('#subjects [aria-pressed=true]').textContent(), 'Kite')
    await click('#callKite')
    await click('#kiteFrame')
    assert.equal(await page.locator('#kiteFrame').textContent(), 'Close-up')
    await click('#kiteFrame')
    const subjects = page.locator('#subjects button')
    assert.equal(await subjects.count(), 5)
    for (const subject of ['Mara', 'Kite', 'Aircraft', 'Forest', 'Lake']) {
      await page.getByRole('button', { name: subject, exact: true }).click()
      await page.waitForFunction(
        (name) => document.querySelector('#subjects [aria-pressed=true]')?.textContent === name,
        subject,
      )
    }
    const download = page.waitForEvent('download')
    await click('#saveFrame')
    assert.equal((await download).suggestedFilename(), 'Northbound-Lake.png')
    await click('#exitViewer')
    assert.ok(await page.locator('#resumeGame').isHidden())
    await click('#newGame')
    await page.locator('#skip').waitFor({ state: 'visible' })
    await audible('lake')
    await click('#skip')
    await page.locator('#hud').waitFor({ state: 'visible' })
    assert.equal(await page.locator('#objective').textContent(), 'Check on Kite')
    await click('#act')
    await page.getByText('Recover the emergency kit', { exact: true }).waitFor()
    await audible('paw')
    await click('#inventory')
    await page.getByText('Cut paw', { exact: true }).waitFor()
    await click('#buttons button')
    await click('#dog')
    await page.locator('#ring').waitFor()
    await click('#cancelWheel')
    await click('#act')
    await page.getByText('Open case', { exact: true }).waitFor({ timeout: 90000 })
    await page.screenshot({ path: output + '/' + name + '-wreck.png' })
    await click('#act')
    await page.getByText('Inspect the radio', { exact: true }).waitFor()
    await audible('kit')
    await page.reload()
    await click('#resumeGame')
    await page.getByText('Inspect the radio', { exact: true }).waitFor()
    await audible('return')
    assert.deepEqual(errors, [])
    await scope.close()
    console.log(name + ' passed')
  }
} finally {
  await browser?.close()
  server.httpServer.close()
}
