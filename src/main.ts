import { createPhysics } from './engine/physics'
import havokUrl from '@babylonjs/havok/lib/esm/HavokPhysics.wasm?url'
import { chapterOf, chapters } from './game/journey'
import { decision as storyDecision, outcomes } from './game/campaign'
import './ui/journal.css'
import { Narration } from './engine/voice'
import { voiceTrack } from './game/dialogue'
import { SceneViewer, subjects } from './game/viewer'
import './style.css'
import './ui/pack.css'
import { fieldPack } from './ui/pack'
import { fordSafe, guardReady } from './rpg/survival'
import { riverZ } from './world/timber'
import { vec4 } from 'gl-matrix'
import { Renderer, models, textures, weather, type Resources } from './engine/render'
import { Soundscape } from './engine/audio'
import {
  Expedition,
  actions,
  commands,
  clamp,
  wrap,
  bearing,
  height,
  readCheckpoint,
  type Checkpoint,
} from './game/expedition'
import { get, set, persist, restore } from './game/storage'

declare global {
  interface Window {
    NB_PACK?: Record<string, string>
  }
}
function el<T extends HTMLElement = HTMLElement>(id: string) {
  return document.getElementById(id) as T
}
const canvas = el<HTMLCanvasElement>('scene')
const game = new Expedition(),
  sound = new Soundscape()
const voice = new Narration(sound)
voice.volume = Number(get('voiceLevel') ?? 1)
game.onLine = (key) => {
  if (key === 'wolf') sound.howl()
  voice.read(key)
}
game.onChoice = (key) => encounter(key)
const title = el('title'),
  modal = el('modal'),
  hud = el('hud'),
  intro = el('intro')
const loading = el('loading'),
  progress = el<HTMLProgressElement>('progress')
const phone = matchMedia('(pointer:coarse)').matches
const levels = ['Adaptive', 'Performance', 'Full HD', 'Ultra HD']
let quality = Math.max(0, levels.indexOf(get('quality') ?? 'Adaptive'))
let reduced =
  get('motion') === null ? matchMedia('(prefers-reduced-motion:reduce)').matches : get('motion') === '1'
let muted = get('mute') === '1'
let captions = get('captions') !== '0'
let save: Checkpoint | null = null,
  renderer: Renderer | undefined
let viewer: SceneViewer | undefined
let running = false,
  clock = 0,
  last = 0,
  adaptive = phone ? 0.72 : 1,
  fpsTime = 0,
  count = 0,
  clean = false
let storageWarning = false
const keys = new Set<string>()
let touchRight = 0,
  touchFront = 0
const knob = el('stick').firstElementChild as HTMLElement
function resetInput() {
  keys.clear()
  touchRight = touchFront = 0
  knob.style.transform = ''
}
const click = (id: string, fn: () => void) => {
  el(id).onclick = fn
}
function text(id: string, value: string) {
  if (el(id).textContent !== value) el(id).textContent = value
}
const show = (id: string, on: boolean) => {
  el(id).hidden = !on
}
const use = (name: string) => '<svg aria-hidden="true"><use href="#' + name + '"/></svg>'
const paused = () => !modal.hidden || !running
function audio() {
  sound.mute(muted)
  voice.mute(muted)
  el('sound').innerHTML = use(muted ? 'off' : 'on')
  el('sound').setAttribute('aria-label', muted ? 'Enable sound' : 'Mute sound')
  set('mute', muted ? '1' : '0')
}
function refreshSave() {
  const chapter = chapterOf(save?.stage ?? 0)
  text('chapterNo', 'Chapter 0' + chapter)
  text('chapterName', chapters[chapter - 1])
  show('resumeGame', !!save)
  el('newGame').classList.toggle('primary', !save)
}
game.onEffect = (effect) => sound.play(effect)
game.onSave = (s) => {
  save = s
  void persist(s).then((ok) => {
    storageWarning = !ok
  })
  refreshSave()
}
audio()
const newButton = el<HTMLButtonElement>('newGame')
newButton.disabled = true
const ready = restore()
  .then((s) => {
    if (!save) save = s
    refreshSave()
  })
  .finally(() => {
    newButton.disabled = false
  })
function size() {
  const cap = [phone ? 1440 : 1920, 1100, 1920, 3840][quality]
  const scale = Math.min(
    cap / Math.max(innerWidth, innerHeight),
    quality === 0
      ? Math.min(devicePixelRatio, 2) * adaptive
      : quality === 1
        ? 1
        : cap / Math.max(innerWidth, innerHeight),
  )
  const w = Math.max(1, Math.round(innerWidth * scale)),
    h = Math.max(1, Math.round(innerHeight * scale))
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
}
function close() {
  if (running && game.mode === 'play' && !viewer) hud.hidden = clean
  modal.hidden = true
  modal.dataset.panel = ''
  resetInput()
  if (running) {
    sound.unlock()
    size()
    canvas.focus({ preventScroll: true })
    sound.update(clock, weather(game).storm, weather(game).heat, false)
  }
}
const buttons = el('buttons'),
  body = el('body')
function panel(key: string, label: string) {
  resetInput()
  show('enableAudio', false)
  modal.dataset.panel = key
  modal.hidden = false
  text('panelTitle', label)
  buttons.replaceChildren()
  body.replaceChildren()
  el('dialog').scrollTop = 0
  // Keep the conversation audible while the player considers a reply.
  const speaking = key === 'choice' && [30, 33].includes(game.stage)
  modal.dataset.speaking = String(speaking)
  if (speaking) hud.hidden = true
  if (speaking) sound.update(clock, weather(game).storm, weather(game).heat, false)
  else sound.update(clock, 0, 0, true)
  requestAnimationFrame(() => {
    modal.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })
  })
}
function option(label: string, fn: () => void, primary = false, container = buttons) {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = label
  button.onclick = fn
  if (primary) {
    button.className = 'primary'
    button.insertAdjacentHTML('beforeend', use('arrow'))
  }
  container.appendChild(button)
  return button
}
function line(value: string) {
  const p = document.createElement('p')
  p.textContent = value
  body.appendChild(p)
}
function row(label: string, value: string, fn?: () => void) {
  const e = fn ? option(label, fn, false, body) : document.createElement('div')
  e.className = fn ? 'setting' : 'row'
  e.textContent = label
  const b = document.createElement('b')
  b.textContent = value
  e.appendChild(b)
  if (!fn) body.appendChild(e)
}
const back = () => (running ? pause() : close())
function settings() {
  panel('settings', 'Settings')
  row('Graphics', levels[quality], () => {
    quality = (quality + 1) % levels.length
    set('quality', levels[quality])
    size()
    settings()
  })
  row('Sound', muted ? 'Off' : 'On', () => {
    muted = !muted
    audio()
    settings()
  })
  const control = document.createElement('label')
  control.className = 'row'
  control.textContent = 'Dialogue volume'
  const volume = document.createElement('input')
  volume.type = 'range'
  volume.id = 'voiceVolume'
  volume.setAttribute('aria-label', 'Voice volume')
  volume.min = '0'
  volume.max = '100'
  volume.step = '5'
  volume.value = String(Math.round(voice.volume * 100))
  const level = document.createElement('b')
  level.textContent = volume.value + '%'
  control.append(volume, level)
  body.appendChild(control)
  volume.oninput = () => {
    voice.volume = Number(volume.value) / 100
    set('voiceLevel', String(voice.volume))
    level.textContent = volume.value + '%'
  }
  row('Story captions', captions ? 'On' : 'Off', () => {
    captions = !captions
    set('captions', captions ? '1' : '0')
    settings()
  })
  row('Reduce camera motion', reduced ? 'On' : 'Off', () => {
    reduced = !reduced
    set('motion', reduced ? '1' : '0')
    settings()
  })
  line('Adaptive adjusts resolution as you play. Use Performance for lower-powered devices.')
  if (save) option('Export checkpoint', exportCheckpoint).id = 'exportCheckpoint'
  if (!running) option('Import checkpoint', pickCheckpoint).id = 'importCheckpoint'
  option('Credits', credits)
  option('Back', back)
}
function exportCheckpoint() {
  if (!save) return
  const data = new Blob([JSON.stringify(save)], { type: 'application/json' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(data)
  link.download = 'Northbound-Chapter-' + chapterOf(save.stage) + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
function pickCheckpoint() {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.json,application/json'
  input.onchange = async () => {
    const file = input.files?.[0]
    if (!file) return
    let recovered: Checkpoint | null = null
    try {
      if (file.size <= 32768) recovered = readCheckpoint(JSON.parse(await file.text()))
    } catch {
      recovered = null
    }
    await ready
    if (running || modal.dataset.panel !== 'settings') return
    panel('import', 'Import checkpoint')
    if (!recovered) {
      line('This file is not a valid Northbound checkpoint. Your progress is unchanged.')
      option('Back', settings, true)
      return
    }
    const next = recovered
    row('Chapter', chapters[chapterOf(next.stage) - 1])
    row('Objective', next.journey.ending ? outcomes[next.journey.ending].title : actions[next.stage][0])
    if (save) line('Importing replaces your current checkpoint. You can export a copy first.')
    option(
      save ? 'Replace checkpoint' : 'Import',
      () => {
        game.onSave(next)
        close()
      },
      true,
    ).id = 'confirmImport'
    if (save) option('Export current checkpoint', exportCheckpoint)
    option('Cancel', settings)
  }
  input.click()
}
function credits() {
  panel('credits', 'Credits')
  line('Northbound is an original survival story. Mara Voss and Kite are fictional characters.')
  line(
    'Dialogue, footsteps, river and wildlife recordings were generated with Sound and edited for the game.',
  )
  line(
    'Built with Blender, WebGL 2, Babylon.js 9, Havok, TypeScript and gl-matrix. Noto Sans by Google. The title art, mountain panoramas, ice, foliage and surface textures use generated imagery.',
  )
  option('Back', settings)
}
function controls() {
  panel('controls', 'Controls')
  row('Move', 'W A S D or left stick')
  row('Sprint', 'Shift or full stick')
  row('Look around', 'Drag or arrow keys')
  row('Use or walk to objective', 'E or action button')
  row('Kite commands', 'Q or paw button')
  row('Field pack and skills', 'I or pack button')
  row('Crouch or stand', 'C or crouch button')
  row('Trail journal', 'J or Pause menu')
  row('Pause', 'Esc or pause button')
  row('Hide or show HUD', 'H')
  row('Replay dialogue', 'V')
  line(
    'Travel manually to explore. Select Guide me to reach the next objective. The dark patch in the middle of the lake is thin ice.',
  )
  line(
    'Use trail marks to train skills in the field pack. Craft supplies by the fire before setting out for Timberline.',
  )
  option('Back', back, true)
}
function pause() {
  if (viewer) return
  if (!running || game.mode === 'ending' || game.mode === 'collapsed') return
  panel('pause', 'Paused')
  if (storageWarning) line('Storage is unavailable. Your checkpoint lasts until you close this page.')
  else if (game.mode === 'play') line('Progress saves at each objective.')
  option('Resume', close, true)
  option('Trail journal', journal)
  option('Controls', controls)
  option('Settings', settings)
  option('Return to title', home)
}
let leavePack: () => void = close
function pack(backTo: () => void = close) {
  leavePack = backTo
  panel('pack', 'Field pack')
  fieldPack(game, body)
  option('Back', backTo)
}

function journal() {
  const s = game.state
  const chapter = chapterOf(s.stage)
  const j = s.journey
  panel('journal', 'Trail journal')
  for (let i = 0; i < chapters.length; i++) {
    const step = document.createElement('div')
    step.className = 'journal-step'
    const status = i < chapter - 1 ? 'passed' : i === chapter - 1 ? 'current' : 'ahead'
    step.dataset.status = status
    const name = document.createElement('strong')
    name.textContent = '0' + (i + 1) + '   ' + chapters[i]
    const detail = document.createElement('span')
    detail.textContent = status === 'current' ? game.label : status === 'ahead' ? 'Ahead' : 'Complete'
    step.append(name, detail)
    body.append(step)
  }
  if (s.route) row('River', s.route === 'ford' ? 'Shallow ford' : 'Spruce bridge')
  if (j.rope) row('Canyon', j.rope === 'secure' ? 'Secured the line' : 'Crossed in a hurry')
  if (j.aid)
    row(
      'Surveyor',
      j.aid === 'rescue'
        ? s.stage > 31
          ? 'Eli joined your party'
          : 'Return to Eli'
        : 'Left for the ground crew',
    )
  if (j.frequency) row('Radio', j.frequency === 'ridge' ? 'Channel 7 · Air' : 'Channel 3 · Ground')
  if (j.window) row('Weather', j.window === 'wait' ? 'Waited for a break' : 'Climbed into the squall')
  option('Back to trail', close, true)
}
function encounter(kind: 'river' | 'wolf' | 'journey') {
  const s = game.state
  const water = kind === 'river'
  const story = kind === 'journey' ? storyDecision(s) : null
  panel('choice', story ? story.title : water ? 'The crossing' : 'Wolf on the trail')
  const decision = (id: string, label: string, detail: string, act: () => void) => {
    const button = option(
      '',
      () => {
        close()
        act()
      },
      false,
      body,
    )
    button.className = 'decision'
    button.id = id
    const name = document.createElement('strong')
    name.textContent = label
    const description = document.createElement('span')
    description.textContent = detail
    button.append(name, description)
  }
  if (story) {
    line(story.body)
    for (const [id, name, detail] of story.choices) decision(id, name, detail, () => game.respond(id))
  } else if (water) {
    line('The survey trail splits at the river. Pick a route for both of you.')
    decision(
      'bridge',
      'West bank · Spruce bridge',
      'Keep your gear dry. The climb uses stamina for both of you.',
      () => game.chooseRoute('bridge'),
    )
    decision(
      'ford',
      'East bank · Shallow ford',
      fordSafe(s)
        ? 'Your preparation protects your legs. Cold water will still cost warmth.'
        : 'Risk a leg injury in the current. Train Navigation or equip gaiters for safer footing.',
      () => game.chooseRoute('ford'),
    )
  } else {
    line('Kite has spotted a wolf beyond the bend. You can check his condition before you move.')
    decision(
      'guard',
      'Ask Kite to guard',
      guardReady(s)
        ? 'Kite is steady enough to stand with you. This takes stamina and builds trust.'
        : 'Kite may hurt his paw. Help him settle, feed him or train Handling first.',
      () => game.faceWolf('guard'),
    )
    decision(
      'retreat',
      'Give the wolf room',
      'Take the longer route. Avoid injury at the cost of warmth and stamina.',
      () => game.faceWolf('retreat'),
    )
  }
  option('Field pack', () => pack(() => encounter(kind)))
  option('Back', close)
}
function wheel() {
  panel('commands', 'Kite')
  const ring = document.createElement('div')
  ring.id = 'ring'
  body.appendChild(ring)
  const center = option('Close', close, false, ring)
  center.id = 'cancelWheel'
  center.innerHTML = use('paw') + 'Close'
  commands.forEach((name, i) => {
    const theta = (i * 2 * Math.PI) / commands.length
    const b = option(
      name,
      () => {
        close()
        game.command(name)
      },
      false,
      ring,
    )
    b.style.left = 50 + 46 * Math.sin(theta) + '%'
    b.style.top = 50 - 46 * Math.cos(theta) + '%'
    b.classList.toggle('active', game.state.command === name)
    if (!phone) b.insertAdjacentHTML('afterbegin', '<small>' + (i + 1) + '</small>')
  })
}
function home() {
  voice.restart()
  show('enableAudio', false)
  viewer = undefined
  resetInput()
  show('viewer', false)
  running = false
  clean = false
  close()
  title.hidden = false
  for (const id of ['intro', 'hud', 'curtain', 'loading']) show(id, false)
  show('utilities', true)
  sound.update(clock, 0, 0, true)
  refreshSave()
}
function resumeTrail(step: () => void) {
  close()
  clean = false
  voice.stop()
  step()
  clock = 0
  last = 0
}
function finalScene() {
  const s = game.state
  const j = s.journey
  const key = j.ending
  if (!key) return
  panel('conclusion', outcomes[key].title)
  modal.dataset.outcome = key
  const image = document.createElement('div')
  image.className = 'ending-stamp'
  image.textContent = '06   /   LAST RIDGE'
  body.append(image)
  line(outcomes[key].body)
  if (key === 'silence') {
    const reason =
      s.warmth < 12
        ? 'The cold forced a retreat.'
        : s.trust < 60 || s.rpg.fear > 92
          ? 'Kite needed rest and reassurance.'
          : 'The climb required more medical support.'
    line(reason + ' Return to camp to choose another way up.')
  } else {
    line(
      j.aid === 'rescue'
        ? 'Eli clears the pass with the rescue party.'
        : j.frequency === 'valley'
          ? 'Ruth radios that the crew has reached Eli.'
          : 'Ruth leads the second team back to the sled.',
    )
  }
  row('Kite’s trust', Math.round(s.trust) + '%')
  row('Mara’s health', Math.round(s.rpg.health) + '%')
  option(
    key === 'silence' ? 'Retry from relay camp' : 'Replay the last ridge',
    () => resumeTrail(() => game.retryRidge()),
    key === 'silence',
  ).id = 'retryRidge'
  option('Return to title', home, key !== 'silence')
}
function ending() {
  const s = game.state
  if (s.journey.ending) return finalScene()
  const chapter = chapterOf(s.stage)
  const second = chapter === 2
  const names = [
    'First light',
    'Above the Cut',
    'Below the bluff',
    'A light in the storm',
    'The last forecast',
  ]
  panel('ending', names[chapter - 1])
  if (chapter === 3) {
    line(
      'The canyon narrows into a twisting chute. In the shelter of the bluff, Kite puts his head on Mara’s boots.',
    )
    row('Canyon crossing', s.journey.rope === 'secure' ? 'Clipped in' : 'Quick crossing')
    row('Bear encounter', s.journey.bear === 'wait' ? 'Waited in cover' : 'Lower trail')
  } else if (chapter === 4) {
    line('A faint red light pulses through the blowing snow. Someone has power at the old station.')
    row('Windbreak', s.journey.shelter === 'lined' ? 'Lined shelter' : 'Quick screen')
    row('Navigation', s.journey.trail === 'scent' ? 'Followed Kite' : 'Compass')
  } else if (chapter === 5) {
    line(
      'Ruth marks one last climb on the map. A pilot called Jo will look for a signal above the pass.',
    )
    row('Eli', s.journey.aid === 'rescue' ? 'Traveling with you' : 'Awaiting ground crew')
    if (s.journey.bait) line('Your last bait and one spruce offcut will be used for a snare overnight.')
    row('Radio', s.journey.frequency === 'ridge' ? 'Pilot frequency' : 'Ground frequency')
  } else if (second) {
    line(
      'A line of old cairns runs down into the canyon. Mara and Kite settle on the ridge for the night.',
    )
    row('River crossing', s.route === 'bridge' ? 'Spruce bridge' : 'Shallow ford')
    row('Wolf encounter', s.wolf === 'guard' ? 'Held ground' : 'Took the detour')
  } else {
    line('Kite turns toward the timberline. Prepare by the fire or follow him into the trees.')
    row('Time on the lake', Math.floor(s.time / 60) + 'm ' + Math.floor(s.time % 60) + 's')
  }
  row('Kite’s trust', Math.round(s.trust) + '%')
  row('Warmth', Math.round(s.warmth) + '%')
  row('Unspent trail marks', String(s.rpg.marks))
  const next = option(
    'Continue to ' + chapters[chapter],
    () => resumeTrail(() => (chapter === 1 ? game.enterTimberline() : game.continueTrail())),
    true,
  )
  next.id = chapter === 1 ? 'enterTimberline' : 'nextChapter'
  option('Field pack', () => pack(ending))
  option(second ? 'Explore the ridge' : 'Stay at camp', () => {
    if (chapter >= 3) game.state.journey.ready = false
    close()
    game.mode = 'play'
    game.elapsed = 0
  })
  option('Return to title', home)
}
function collapsed() {
  voice.stop()
  panel('collapsed', 'Exhausted')
  line('Mara can’t keep moving. Return to your checkpoint to recover.')
  option(
    'Retry checkpoint',
    () => {
      if (!save) return
      const retry = structuredClone(save)
      retry.wet = 0
      retry.warmth = Math.max(retry.warmth, 65)
      retry.rpg.health = Math.max(retry.rpg.health, 45)
      retry.rpg.hunger = Math.min(retry.rpg.hunger, 75)
      void start(retry)
    },
    true,
  )
  option('Return to title', home)
}
async function readAsset(path: string) {
  const data = window.NB_PACK?.[path]
  if (data) {
    const decoded = atob(data.slice(data.indexOf(',') + 1))
    const bytes = new Uint8Array(decoded.length)
    for (let i = 0; i < bytes.length; i++) bytes[i] = decoded.charCodeAt(i)
    return bytes.buffer
  }
  const res = await fetch(new URL(path, document.baseURI))
  if (!res.ok) throw new Error('Missing ' + path)
  return await res.arrayBuffer()
}

async function loadAssets() {
  progress.max = textures.length + models.length + 1
  progress.value = 0
  const image = async (name: string) => {
    const img = new Image()
    const path = 'images/' + name + '.png'
    img.src = window.NB_PACK?.[path] ?? './' + path
    await img.decode()
    progress.value++
    return img
  }
  const [images, meshes] = await Promise.all([
    Promise.all(textures.map(async (key) => [key, await image(key)] as const)),
    Promise.all(
      models.map(async (key) => {
        const bytes = await readAsset('models/' + key + '.glb')
        progress.value++
        return [key, bytes] as const
      }),
    ),
  ])
  const assets = { ...Object.fromEntries(images), models: Object.fromEntries(meshes) } as Resources
  size()
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: !phone,
    depth: true,
    powerPreference: 'high-performance',
  })
  if (!gl)
    throw new Error(
      'WebGL 2 is unavailable. Open this game in a browser with hardware acceleration enabled.',
    )
  renderer = new Renderer(gl, assets, phone || quality === 1)
  progress.value = progress.max
}
let collisionWorld: Promise<void> | undefined
async function loadCollisions() {
  try {
    const bytes = window.NB_PACK ? await readAsset('physics/havok.wasm') : await readAsset(havokUrl)
    const world = await createPhysics(bytes)
    game.onMove = world.move
    canvas.dataset.physics = 'havok'
  } catch (error) {
    canvas.dataset.physics = 'terrain'
    console.warn('Physics unavailable. Using terrain and route bounds.', error)
  }
}
async function start(checkpoint?: Checkpoint, inspect = false) {
  if (!loading.hidden) return
  sound.unlock()
  voice.restart()
  close()
  text('loadText', 'Loading ' + chapters[chapterOf(checkpoint?.stage ?? 0) - 1])
  show('utilities', false)
  loading.hidden = false
  running = false
  clean = false
  try {
    await ready
    const audioAssets = Promise.all([
      inspect ? undefined : (collisionWorld ??= loadCollisions()),
      sound.loadField(() => readAsset('audio/wild.mp3')),
      inspect ? undefined : voice.load(() => readAsset(voiceTrack)),
    ])
    if (!renderer) {
      await new Promise((resolve) => requestAnimationFrame(resolve))
      await loadAssets()
    }
    await audioAssets
    size()
    clock = 0
    last = 0
    sound.update(0, 0, 0, false)
    if (inspect) {
      viewer = new SceneViewer()
      show('viewer', true)
      chooseSubject('Kite')
    } else game.start(checkpoint)
    title.hidden = true
    loading.hidden = true
    running = true
    canvas.focus({ preventScroll: true })
    if (!checkpoint && !inspect) sound.play('ice')
  } catch (e) {
    console.error(e)
    home()
    panel('error', 'Unable to load')
    line(e instanceof Error ? e.message : 'Check that the game assets are available.')
    option('Back', close, true)
  }
}
const zoom = el<HTMLInputElement>('zoom')
const subjectButtons = subjects.map((subject) =>
  option(subject, () => chooseSubject(subject), false, el('subjects')),
)
function chooseSubject(subject: string) {
  if (!viewer) return
  voice.stop()
  viewer.select(subject)
  zoom.value = '100'
  for (const button of subjectButtons)
    button.setAttribute('aria-pressed', String(button.textContent === subject))
  show('kiteControls', subject === 'Kite')
  show('viewHint', subject !== 'Kite')
  text('kiteFrame', 'Full body')
  text('viewHint', 'Drag to orbit')
}
click('callKite', () => {
  if (viewer?.subject !== 'Kite') return
  viewer.whistle(clock)
  sound.play('whistle')
})
click('kiteFrame', () => {
  if (viewer?.subject !== 'Kite') return
  viewer.frameKite(!viewer.portrait)
  zoom.value = '100'
  text('kiteFrame', viewer.portrait ? 'Full body' : 'Close-up')
})
zoom.oninput = () => {
  if (viewer) viewer.zoom = Number(zoom.value) / 100
}
canvas.onwheel = (e) => {
  if (!viewer) return
  e.preventDefault()
  viewer.zoom = clamp(viewer.zoom * Math.exp(-e.deltaY * 0.001), 0.62, 1.86)
  zoom.value = String(Math.round(viewer.zoom * 100))
}
click('viewScenes', () => void start(undefined, true))
click('exitViewer', home)
click('saveFrame', () => {
  if (!viewer || !renderer) return
  const subject = viewer.subject
  renderer.render(viewer.game, clock, quality === 1, reduced, viewer)
  // Capture immediately, before the browser releases the drawing buffer.
  canvas.toBlob((blob) => {
    if (!blob) {
      text('viewHint', 'Image unavailable')
      return
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'Northbound-' + subject + '.png'
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  }, 'image/png')
})
function fresh() {
  if (save) {
    panel('confirm', 'New game')
    line('Starting over replaces your checkpoint after the introduction.')
    option('Start over', () => void start(), true)
    option('Cancel', close)
  } else void start()
}
function skip() {
  if (!paused() && game.mode === 'intro') {
    voice.stop()
    game.play()
  }
}
function act() {
  if (game.mode !== 'play' || paused()) return
  if (game.goTo && !game.canReach()) {
    game.goTo = null
    return
  }
  game.interact()
}
function escapeKey() {
  if (viewer) return home()
  if (!modal.hidden) {
    const key = modal.dataset.panel ?? ''
    if (key === 'pack') leavePack()
    else if (key === 'credits' || key === 'import') settings()
    else if (['settings', 'controls'].includes(key)) back()
    else if (!['ending', 'conclusion', 'collapsed'].includes(key)) close()
  } else pause()
}
click('how', controls)
click('options', settings)
click('newGame', fresh)
click('resumeGame', () => {
  if (save) void start(save)
})
click('sound', () => {
  sound.unlock()
  muted = !muted
  audio()
})
click('enableAudio', () => {
  sound.unlock()
  voice.replay()
})
click('pauseGame', pause)
click('skip', skip)
click('act', act)
click('inventory', () => pack())
click('dog', wheel)
function crouch() {
  if (paused() || game.mode !== 'play' || viewer) return
  game.crouched = !game.crouched
  game.say(game.crouched ? 'Moving quietly.' : 'Standing up.', 1.5)
}
click('crouch', crouch)
const root = document.documentElement
if (!document.fullscreenEnabled) show('fullscreen', false)
click('fullscreen', () => {
  const promise = document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen()
  promise.catch(() => show('fullscreen', false))
})
window.addEventListener('keydown', (e) => {
  const k = e.code
  if (k === 'Escape') {
    if (!e.repeat) escapeKey()
    return
  }
  if (!modal.hidden) {
    if (e.key === 'Tab') {
      const list = [
        ...modal.querySelectorAll<HTMLElement>(
          'button:enabled, select:enabled, input:enabled:not([hidden]), summary',
        ),
      ]
      const i = list.indexOf(document.activeElement as HTMLElement)
      list[(i + (e.shiftKey ? -1 : 1) + list.length) % list.length]?.focus()
      e.preventDefault()
    }
    if (!e.repeat && modal.dataset.panel === 'commands') {
      if (k === 'KeyQ') close()
      else if (/^Digit[1-7]$/.test(k)) {
        close()
        game.command(commands[Number(k.at(-1)) - 1])
      }
    } else if (!e.repeat && modal.dataset.panel === 'pack' && k === 'KeyI') leavePack()
    return
  }
  if (!running || e.metaKey || e.altKey || e.ctrlKey) return
  if (viewer) {
    if (/^Digit[1-5]$/.test(k)) chooseSubject(subjects[Number(k.at(-1)) - 1])
    if (k.startsWith('Arrow') && e.target !== zoom) {
      e.preventDefault()
      viewer.rotate(
        k === 'ArrowLeft' ? -0.06 : k === 'ArrowRight' ? 0.06 : 0,
        k === 'ArrowUp' ? 0.04 : k === 'ArrowDown' ? -0.04 : 0,
      )
    }
    return
  }
  keys.add(k)
  if (k === 'Space' || k.startsWith('Arrow')) e.preventDefault()
  if (e.repeat) return
  if (k === 'KeyM') {
    muted = !muted
    audio()
    return
  }
  if (k === 'KeyV') {
    if (game.mode === 'play') voice.replay()
    return
  }
  if (game.mode === 'intro') {
    if (k === 'Space' || k === 'Enter') skip()
    return
  }
  if (game.mode !== 'play') return
  if (k === 'KeyE') act()
  if (k === 'KeyQ') wheel()
  if (k === 'KeyI') pack()
  if (k === 'KeyH') clean = !clean
  if (k === 'KeyC') crouch()
  if (k === 'KeyJ') journal()
})
window.addEventListener('keyup', (e) => keys.delete(e.code))
window.addEventListener('blur', () => {
  resetInput()
  if (!paused()) pause()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    sound.update(clock, 0, 0, true)
    if (!paused()) pause()
  } else last = 0
})
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault()
  renderer = undefined
  home()
  panel('context', 'Graphics interrupted')
  line('The graphics device disconnected. Reload to resume from the latest checkpoint.')
  option('Reload', () => location.reload(), true)
})
let look = -1,
  lx = 0,
  ly = 0
canvas.onpointerdown = (e) => {
  if (!paused() && (viewer || game.mode === 'play')) {
    if (!viewer) game.interaction = null
    else if (e.pointerType !== 'mouse')
      viewer.lookAt((2 * e.clientX) / innerWidth - 1, 1 - (2 * e.clientY) / innerHeight, clock)
    look = e.pointerId
    canvas.setPointerCapture(look)
    lx = e.clientX
    ly = e.clientY
  }
}
canvas.onpointermove = (e) => {
  if (paused()) return
  if (viewer && look === -1 && e.pointerType === 'mouse') {
    viewer.lookAt((2 * e.clientX) / innerWidth - 1, 1 - (2 * e.clientY) / innerHeight, clock)
  }
  if (e.pointerId !== look) return
  const speed = 2.8 / Math.max(innerWidth, innerHeight)
  if (viewer) viewer.rotate((e.clientX - lx) * speed * 1.82, (e.clientY - ly) * speed)
  else {
    game.state.yaw += (e.clientX - lx) * speed
    game.pitch = clamp(game.pitch + (e.clientY - ly) * speed, -0.3, 0.86)
  }
  lx = e.clientX
  ly = e.clientY
}
canvas.onlostpointercapture = () => {
  look = -1
}
const stick = el('stick')
stick.onpointerdown = (e) => {
  stick.setPointerCapture(e.pointerId)
  joystick(e)
}
function joystick(e: PointerEvent) {
  if (!stick.hasPointerCapture(e.pointerId)) return
  const r = stick.getBoundingClientRect(),
    x = ((e.clientX - r.left) / r.width) * 2 - 1,
    z = ((e.clientY - r.top) / r.height) * 2 - 1
  const span = Math.max(1, Math.hypot(x, z))
  touchRight = x / span
  touchFront = -z / span
  knob.style.transform = 'translate(' + touchRight * 70 + '%,' + -touchFront * 70 + '%)'
}
stick.onpointermove = joystick
stick.onlostpointercapture = () => {
  touchRight = touchFront = 0
  knob.style.transform = ''
}
window.addEventListener('resize', () => {
  if (running && (modal.hidden || modal.dataset.speaking === 'true')) size()
})
function paint(dt: number) {
  if (viewer) {
    sound.update(clock, weather(viewer.game).storm, 0, false)
    renderer!.render(viewer.game, clock, quality === 1, reduced, viewer)
    return
  }
  const axis = (a: string, b: string) => Number(keys.has(a)) - Number(keys.has(b))
  if (game.mode === 'play') {
    game.state.yaw += dt * 1.75 * axis('ArrowRight', 'ArrowLeft')
    game.pitch = clamp(game.pitch + dt * axis('ArrowDown', 'ArrowUp'), -0.3, 0.86)
  }
  const run =
    keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(touchRight, touchFront) > 0.92
  voice.update(dt)
  game.update(dt, touchRight + axis('KeyD', 'KeyA'), touchFront + axis('KeyW', 'KeyS'), run)
  const s = game.state
  const { storm, heat } = weather(game)
  const river = game.stage >= 11 ? clamp(1 - Math.abs(s.mara.z - riverZ) / 26) : 0
  sound.update(clock, storm, heat, false, river * river)
  const view = renderer!.render(game, clock, quality === 1 || adaptive < 0.66, reduced)
  const cinematic = game.mode === 'intro' || game.mode === 'ending'
  const subtitle = captions || !voice.available ? voice.subtitle : ''
  show('enableAudio', !muted && sound.suspended && !clean)
  intro.hidden = !cinematic
  hud.hidden = game.mode !== 'play' || clean
  show('curtain', game.mode === 'intro')
  if (cinematic) {
    show('skip', game.mode === 'intro')
    el('curtain').style.opacity = String(view.fade)
    text('location', view.caption)
    text('caption', subtitle)
    if (
      game.mode === 'ending' &&
      game.elapsed > (game.stage >= 17 ? 7 : 6) &&
      !voice.current &&
      (!sound.scoring || game.elapsed > 13)
    )
      ending()
    return
  }
  if (game.mode === 'collapsed') {
    collapsed()
    return
  }
  if (clean) return
  text('region', chapters[chapterOf(s.stage) - 1])
  el('crouch').setAttribute('aria-pressed', String(game.crouched))
  el('crouch').setAttribute('aria-label', game.crouched ? 'Stand up' : 'Crouch')
  text('stance', game.crouched ? 'Stand' : 'Crouch')
  text('objective', game.label)
  show('marks', s.rpg.marks > 0)
  text('marks', String(s.rpg.marks))
  text('hint', game.hint)
  const degrees = ((Math.round((s.yaw * 180) / Math.PI) % 360) + 360) % 360
  text(
    'heading',
    ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(degrees / 45) % 8] +
      '  ' +
      String(degrees).padStart(3, '0') +
      '°',
  )
  for (const key of ['warmth', 'energy', 'trust'] as const)
    el<HTMLMeterElement>(key).value = Math.round(s[key])
  text('order', s.command)
  text('temp', Math.round(s.warmth) + '%' + (s.wet > 0 ? ' WET' : ''))
  text(
    'action',
    game.canReach() && s.journey.returning
      ? 'Help Eli'
      : game.canReach()
        ? actions[game.stage][2]
        : game.goTo
          ? 'Stop walking'
          : 'Guide me',
  )
  const warning =
    s.warmth < 30
      ? 'Warmth is low. Check your field pack.'
      : s.rpg.health < 30
        ? 'Mara needs treatment. Check your dressings.'
        : s.rpg.hunger > 76
          ? 'Hunger is draining your strength. Open the field pack.'
          : s.rpg.kiteStamina < 20
            ? 'Kite needs a rest. Try Comfort or feed him.'
            : ''
  const message = game.tipTime > 0 && game.tip ? game.tip : warning
  text('speech', [message, subtitle].filter(Boolean).join('\n'))
  el('frost').style.opacity = String(clamp((36 - s.warmth) / 42 + game.flash * 0.75))
  const marker = el('marker'),
    target = game.target
  marker.hidden = game.canReach() || !!game.interaction
  if (!marker.hidden) {
    const pos = vec4.transformMat4(
      vec4.create(),
      [target.x, height(target.x, target.z) + 0.93, target.z, 1],
      view.viewProjection,
    )
    const left =
      pos[3] > 0.05
        ? clamp(0.5 + (pos[0] / pos[3]) * 0.5, 0.05, 0.95)
        : wrap(bearing(s.mara, target) - s.yaw) > 0
          ? 0.95
          : 0.05
    marker.style.left = 100 * left + '%'
    marker.style.top =
      100 * (pos[3] > 0.05 ? clamp(0.5 - (pos[1] / pos[3]) * 0.5, 0.31, 0.71) : 0.51) + '%'
    text('meters', Math.ceil(game.range) + ' m')
  }
}
const drift = el<HTMLCanvasElement>('spindrift')
const brush = drift.getContext('2d')
const motes = Array.from({ length: 165 }, () => [Math.random(), Math.random(), Math.random()])
function menu(t: number) {
  if (reduced || !brush) return
  if (drift.width !== innerWidth || drift.height !== innerHeight) {
    drift.width = innerWidth
    drift.height = innerHeight
  }
  brush.clearRect(0, 0, drift.width, drift.height)
  for (const [a, b, c] of motes) {
    const x =
      (((a * drift.width - t * (11 + c * 22) + Math.cos(b * 17 + t) * 13) % drift.width) + drift.width) %
      drift.width
    const y = (b * drift.height + t * (6 + c * 13)) % drift.height
    brush.fillStyle = 'rgba(243,249,255,' + (0.1 + c * 0.47) + ')'
    brush.beginPath()
    brush.ellipse(x, y, 0.6 + c * 1.5, 0.43 + c * 0.48, -0.64, 0, 6.29)
    brush.fill()
  }
}
const dialogueLayout = matchMedia('(min-width: 820px) and (min-aspect-ratio: 6/5)')
function frame(ms: number) {
  requestAnimationFrame(frame)
  if (document.hidden) return
  if (!running) {
    if (!title.hidden && modal.hidden) menu(ms * 0.001)
    return
  }
  // Slow graphics must not stretch the silent gaps between shots.
  const cinematic = !viewer && (game.mode === 'intro' || game.mode === 'ending')
  const dt = last ? clamp((ms - last) * 0.001, 0, cinematic ? 1 : 0.135) : 0
  last = ms
  if (!modal.hidden && modal.dataset.speaking !== 'true') return
  clock += dt
  if (quality === 0 && !viewer) {
    count++
    fpsTime += dt
    if (fpsTime > 2.5) {
      const fps = count / fpsTime
      const next = clamp(adaptive * (fps < 26 ? 0.84 : fps > 49 ? 1.09 : 1), 0.45, 1)
      if (next !== adaptive) {
        adaptive = next
        size()
      }
      count = fpsTime = 0
    }
  }
  try {
    if (!modal.hidden) {
      voice.update(dt)
      if (dialogueLayout.matches)
        renderer!.render(game, clock, quality === 1 || adaptive < 0.66, reduced, undefined, true)
      return
    }
    paint(dt)
  } catch (error) {
    console.error(error)
    home()
    panel('error', 'Graphics interrupted')
    line('Reload the game and choose Continue to recover your last checkpoint.')
    option('Reload', () => location.reload(), true)
  }
}
requestAnimationFrame(frame)
if (
  'serviceWorker' in navigator &&
  location.protocol !== 'file:' &&
  !window.NB_PACK &&
  import.meta.env.PROD
) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    storageWarning = true
  })
}
