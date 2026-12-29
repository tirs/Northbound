import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'

test('Both builds require, embed and refresh narration and field effects independently', async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'northbound-pack-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const write = (file, data = '') => {
    const path = join(cwd, 'dist', file)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, data)
  }
  const run = (script) => {
    const path = fileURLToPath(new URL('../scripts/' + script + '.mjs', import.meta.url))
    execFileSync(process.execPath, [path], { cwd, stdio: 'pipe' })
  }

  const voice = 'audio/mara.mp3'
  const field = 'audio/wild.mp3'
  const bytes = Buffer.from([0x49, 0x44, 0x33, 0x00, 0xff])
  const fieldBytes = Buffer.from([0x49, 0x44, 0x33, 0x01, 0xee])
  write('audio/unrelated.mp3', bytes)
  for (const asset of [
    'engine-licenses.txt',
    'models/kite.glb',
    'images/coat.png',
    'mark.svg',
    'gl-matrix-LICENSE.txt',
    'fonts/OFL.txt',
    'app.js',
    'app.css',
  ])
    write(asset)
  write(
    'index.html',
    '<link rel="stylesheet" href="./app.css"><script type="module" src="./app.js"></script></body>',
  )

  write(field, fieldBytes)
  for (const script of ['cache', 'standalone']) {
    assert.throws(() => run(script), /Missing Mara narration/)
  }
  write(voice, bytes)
  rmSync(join(cwd, 'dist', field))
  for (const script of ['cache', 'standalone']) {
    assert.throws(() => run(script), /Missing field effects/)
  }
  write(field, fieldBytes)
  write('assets/fixture.js')
  for (const script of ['cache', 'standalone']) assert.throws(() => run(script), /Missing Havok physics/)
  write('assets/HavokPhysics-test.wasm', bytes)
  run('standalone')
  const html = readFileSync(join(cwd, 'Northbound.html'), 'utf8')
  const assets = JSON.parse(html.match(/window\.NB_PACK=(.+?)<\/script>/)[1])
  assert.equal(assets['physics/havok.wasm'], 'data:application/wasm;base64,' + bytes.toString('base64'))
  assert.equal(assets[voice], 'data:audio/mpeg;base64,' + bytes.toString('base64'))
  assert.equal(assets[field], 'data:audio/mpeg;base64,' + fieldBytes.toString('base64'))

  const caches = new Map([['another-game', new Map()]])
  const install = async () => {
    run('cache')
    const events = {}
    const base = 'https://example.org/game/'
    runInNewContext(readFileSync(join(cwd, 'dist/sw.js'), 'utf8'), {
      self: {
        addEventListener: (type, handler) => {
          events[type] = handler
        },
        clients: { claim() {} },
      },
      Request: class extends Request {
        constructor(path, options) {
          super(new URL(path, base), options)
        }
      },
      caches: {
        keys: async () => [...caches.keys()],
        open: async (key) => ({ addAll: (requests) => caches.set(key, requests) }),
        delete: (key) => caches.delete(key),
      },
    })
    for (const event of ['install', 'activate']) {
      await new Promise((resolve) => events[event]({ waitUntil: resolve }))
    }
    assert.ok(caches.has('another-game'))
    assert.equal(caches.size, 2)
    const [version] = [...caches.keys()].filter((key) => key.startsWith('northbound-glacier-'))
    for (const track of [voice, field]) {
      const request = caches.get(version).find((entry) => entry.url === base + track)
      assert.equal(request?.cache, 'no-cache')
    }
    return version
  }
  const first = await install()
  write(voice, Buffer.concat([bytes, bytes]))
  const second = await install()
  assert.notEqual(second, first)
  assert.equal(caches.has(first), false)
  write(field, Buffer.concat([fieldBytes, fieldBytes]))
  assert.notEqual(await install(), second)
  assert.equal(caches.has(second), false)
})
