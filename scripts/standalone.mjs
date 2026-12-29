import { readFileSync as read, writeFileSync, readdirSync } from 'node:fs'
const path = process.argv[2] ?? 'Northbound.html'
const mime = {
  png: 'image/png',
  ttf: 'font/ttf',
  glb: 'model/gltf-binary',
  svg: 'image/svg+xml',
  mp3: 'audio/mpeg',
  wasm: 'application/wasm',
}
const data = (f) =>
  'data:' + mime[f.split('.').at(-1)] + ';base64,' + read('dist/' + f).toString('base64')
const assets = {}
for (const d of ['models', 'images', 'audio']) {
  for (const entry of readdirSync('dist/' + d, { withFileTypes: true })) {
    if (!entry.isFile() || entry.name === 'northbound.png') continue
    if (d === 'audio' && !entry.name.endsWith('.mp3')) continue
    const file = d + '/' + entry.name
    assets[file] = data(file)
  }
}
if (!assets['audio/mara.mp3']) throw new Error('Missing Mara narration in the standalone game')
if (!assets['audio/wild.mp3']) throw new Error('Missing field effects in the standalone game')
const wasm = readdirSync('dist/assets').find((name) => name.endsWith('.wasm'))
if (!wasm) throw new Error('Missing Havok physics in the standalone game')
assets['physics/havok.wasm'] = data('assets/' + wasm)
const markup = read('dist/index.html', 'utf8')
const bundle = markup.match(/<script type="module"[^>]*src="(.+?)"><\/script>/)
const sheet = markup.match(/<link rel="stylesheet"[^>]*href="(.+?)">/)
if (!bundle || !sheet) throw Error('Missing Vite entry')
const css = read('dist/' + sheet[1], 'utf8').replace(
  /url\(\.\.\/([a-zA-Z.\-0-9/]+)\)/g,
  (_, f) => 'url(' + data(f) + ')',
)
const js = read('dist/' + bundle[1], 'utf8').replace(/<\/script/gi, '<\\/script')
const licenses = ['gl-matrix-LICENSE.txt', 'fonts/OFL.txt', 'engine-licenses.txt']
  .map((f) => read('dist/' + f, 'utf8'))
  .join('\n')
const compiled = markup
  .replace(/<link rel="manifest".*?>/, '')
  .replace('./mark.svg', data('mark.svg'))
  .replace(bundle[0], '')
  .replace(sheet[0], () => '<style>' + css + '</style>')
  .replace(
    '</body>',
    () =>
      '<script type="text/plain" id="licenses">' +
      licenses +
      '</script><script>window.NB_PACK=' +
      JSON.stringify(assets) +
      '</script><script type="module">' +
      js +
      '</script></body>',
  )
writeFileSync(path, compiled)
console.log('Standalone game written to ' + path)
