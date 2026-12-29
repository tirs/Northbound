import { CaptionReader } from './engine/voice'
import { dialogue } from './game/dialogue'
import { SceneViewer, subjects } from './game/viewer'
import './style.css'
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
const voice = new CaptionReader(
  sound,
  window.speechSynthesis,
  typeof SpeechSynthesisUtterance === 'undefined'
    ? undefined
    : (value) => new SpeechSynthesisUtterance(value),
)
voice.voiceURI = get('speaker') ?? ''
voice.volume = Number(get('voiceLevel') ?? 1)
const rate = Number(get('voiceRate'))
if ([0.87, 0.97, 1.07].includes(rate)) voice.rate = rate
let refreshChoices: (() => void) | undefined
window.speechSynthesis?.addEventListener?.('voiceschanged', () => {
  voice.voicesChanged()
  refreshChoices?.()
})
game.onLine = (key) => {
  void voice.read(key)
}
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
function stopSpeech() {
  refreshChoices = undefined
  voice.onStatus = () => {}
  voice.stop()
}
function close() {
  stopSpeech()
  modal.hidden = true
  modal.dataset.panel = ''
  resetInput()
  if (running) {
    size()
    canvas.focus({ preventScroll: true })
    sound.update(clock, weather(game).storm, weather(game).heat, false)
  }
}
const buttons = el('buttons'),
  body = el('body')
function panel(key: string, label: string) {
  stopSpeech()
  resetInput()
  modal.dataset.panel = key
  modal.hidden = false
  text('panelTitle', label)
  buttons.replaceChildren()
  body.replaceChildren()
  el('dialog').scrollTop = 0
  sound.update(clock, 0, 0, true)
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
  row(
    'Mara’s voice',
    voice.volume ? (voice.recordings ? 'Recordings' : (voice.selected?.name ?? 'Setup')) : 'Off',
    voicePanel,
  )
  body.lastElementChild!.id = 'voiceSettings'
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
  option('Credits', credits)
  option('Back', back)
}
function voicePanel() {
  panel('voice', 'Mara’s voice')
  const choice = document.createElement('select')
  choice.id = 'voiceChoice'
  choice.setAttribute('aria-label', 'English voice')
  body.appendChild(choice)
  function updateChoices() {
    if (!choice.isConnected) return
    const preferred = voice.voices
    choice.replaceChildren(
      new Option(
        preferred.length ? 'Automatic (' + preferred[0].name + ')' : 'No local English voice',
        '',
      ),
    )
    for (const v of preferred) choice.add(new Option(v.name + ' (' + v.lang + ')', v.voiceURI))
    choice.disabled = !preferred.length
    choice.value = preferred.some((v) => v.voiceURI === voice.voiceURI) ? voice.voiceURI : ''
  }
  updateChoices()
  choice.onchange = () => {
    voice.stop()
    voice.voiceURI = choice.value
    set('speaker', voice.voiceURI)
    refresh()
  }

  const control = document.createElement('label')
  control.className = 'row'
  control.textContent = 'Voice volume'
  const volume = document.createElement('input')
  volume.type = 'range'
  volume.id = 'voiceVolume'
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
    refresh()
  }
  const speed = option(
    'Reading speed',
    () => {
      voice.stop()
      voice.rate = voice.rate === 0.97 ? 0.87 : voice.rate === 0.87 ? 1.07 : 0.97
      set('voiceRate', String(voice.rate))
      updateRate()
    },
    false,
    body,
  )
  speed.className = 'setting'
  const speedLabel = document.createElement('b')
  const updateRate = () =>
    (speedLabel.textContent = voice.rate === 0.97 ? 'Normal' : voice.rate < 0.97 ? 'Slow' : 'Brisk')
  speed.appendChild(speedLabel)
  updateRate()
  const status = document.createElement('p')
  status.setAttribute('role', 'status')
  status.id = 'voiceStatus'
  body.appendChild(status)
  const preview = option('Preview device voice', () => {
    void voice.read('shelter', true)
  })
  preview.id = 'previewVoice'
  const importFiles = document.createElement('input')
  importFiles.hidden = true
  importFiles.type = 'file'
  importFiles.accept = '.mp3,.wav,.ogg,.m4a'
  importFiles.multiple = true
  body.appendChild(importFiles)
  const pick = option('Load actor recordings', () => importFiles.click())
  const info = document.createElement('details')
  const description = document.createElement('summary')
  description.textContent = 'How to use recorded dialogue'
  const instructions = document.createElement('p')
  instructions.textContent =
    'Choose one or more local WAV, MP3, OGG or M4A files, up to 8 MB and 12 seconds each. Use the names below. Selected takes replace device speech for this session only. Nothing is uploaded.'
  info.append(description, instructions)
  for (const [key, words] of Object.entries(dialogue)) {
    const p = document.createElement('p')
    const label = document.createElement('b')
    label.textContent = key + '.wav'
    p.append(label, ' ', words)
    info.appendChild(p)
  }
  body.appendChild(info)
  importFiles.onchange = () => {
    if (!importFiles.files?.length) return
    if (voice.setRecordings(Array.from(importFiles.files))) voicePanel()
    else status.textContent = 'No matching files. Check the names and file sizes below.'
  }
  if (voice.recordings)
    option('Remove recordings', () => {
      voice.setRecordings([])
      voicePanel()
    })
  option('Back', settings)
  function refresh() {
    if (!status.isConnected) return
    preview.disabled = muted || !voice.volume || !voice.selected
    pick.textContent = voice.recordings
      ? 'Change recordings (' + voice.recordings + ' loaded)'
      : 'Load actor recordings'
    if (muted) status.textContent = 'Sound is off. Enable it in Settings to hear dialogue.'
    else if (!voice.volume) status.textContent = 'Voice volume is off.'
    else if (voice.state === 'failed')
      status.textContent = 'Playback failed. Check your voice or recording.'
    else if (!voice.selected)
      status.textContent = voice.recordings
        ? 'Only the loaded lines will play.'
        : 'No local English voice is available. Install a device voice or load recordings. Captions remain available.'
    else if (voice.state === 'speaking') status.textContent = 'Playing the selected voice.'
    else
      status.textContent =
        'Uses English voices installed on this device. Natural and enhanced voices are preferred.'
  }
  voice.onStatus = refresh
  refreshChoices = () => {
    updateChoices()
    refresh()
  }
  refresh()
}

function credits() {
  panel('credits', 'Credits')
  line('Northbound is an original survival story. Mara Voss and Kite are fictional characters.')
  line(
    'Built with Blender, WebGL 2, TypeScript and gl-matrix. Noto Sans by Google. The title art, mountain panoramas, ice, foliage and surface textures use generated imagery.',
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
  row('Pack and blanket', 'I or pack button')
  row('Pause', 'Esc or pause button')
  row('Hide or show HUD', 'H')
  row('Replay dialogue', 'V')
  line(
    'Travel manually to explore. Select Guide to follow a safe route. The dark patch in the middle of the lake is thin ice.',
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
  option('Controls', controls)
  option('Settings', settings)
  option('Return to title', home)
}
function pack() {
  panel('pack', 'Field pack')
  const s = game.state,
    k = game.stage
  row('Warmth', Math.round(s.warmth) + '%' + (s.wet > 0 ? ' / wet' : ''))
  row('Kite', s.bandaged ? 'Paw bandaged' : k ? 'Cut paw' : 'Check paw')
  row('Trust', Math.round(s.trust) + '%')
  if (k < 2) line('Find the emergency kit beside the wreck.')
  else {
    row('Emergency tarp', k >= 9 ? 'Pitched' : 'Packed')
    row('Fire kit', k >= 10 ? 'Fire lit' : 'Striker')
    row('Blanket', s.usedWrap ? 'Used' : '1 left')
    if (k === 5) row('Bandage', '1 roll')
    row('Dry spruce', k === 10 ? 'Burning' : s.wood.length + ' bundles')
    if (!s.usedWrap)
      option(
        'Use blanket',
        () => {
          close()
          game.wrapUp()
        },
        true,
      )
  }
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
function ending() {
  const s = game.state
  panel('ending', 'First light')
  line(
    'The fire holds through the night. At dawn, Kite noses the bandage and turns toward the timberline.',
  )
  row('Time on the lake', Math.floor(s.time / 60) + 'm ' + Math.round(s.time % 60) + 's')
  row('Kite’s trust', Math.round(s.trust) + '%')
  row('Warmth', Math.round(s.warmth) + '%')
  line('You survived the Glacial Lake opening. This build ends at camp.')
  option('Return to title', home, true)
  option('Stay at camp', () => {
    close()
    game.mode = 'play'
    game.elapsed = 0
  })
}
function collapsed() {
  panel('collapsed', 'Lost to the cold')
  line('The cold caught up with Mara. Recover at the last checkpoint and look for a dry route.')
  option(
    'Retry checkpoint',
    () => {
      if (save) void start({ ...save, wet: 0, warmth: Math.max(save.warmth, 65) })
    },
    true,
  )
  option('Return to title', home)
}
async function loadAssets() {
  progress.max = textures.length + models.length + 1
  progress.value = 0
  const read = async (name: string) => {
    const path = 'models/' + name + '.glb'
    const data = window.NB_PACK?.[path]
    if (data) {
      const decoded = atob(data.slice(data.indexOf(',') + 1))
      const bytes = new Uint8Array(decoded.length)
      for (let i = 0; i < bytes.length; i++) bytes[i] = decoded.charCodeAt(i)
      return bytes.buffer
    }
    const res = await fetch('./' + path)
    if (!res.ok) throw new Error('Missing ' + path)
    return await res.arrayBuffer()
  }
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
        const bytes = await read(key)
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
async function start(checkpoint?: Checkpoint, inspect = false) {
  if (!loading.hidden) return
  sound.unlock()
  voice.restart()
  close()
  show('utilities', false)
  loading.hidden = false
  running = false
  clean = false
  try {
    await ready
    if (!renderer) {
      await new Promise((resolve) => requestAnimationFrame(resolve))
      await loadAssets()
    }
    size()
    clock = 0
    last = 0
    if (inspect) {
      viewer = new SceneViewer()
      show('viewer', true)
      chooseSubject('Kite')
    } else game.start(checkpoint)
    title.hidden = true
    loading.hidden = true
    running = true
    canvas.focus({ preventScroll: true })
    sound.update(0, 0, 0, false)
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
  show('maraVoice', subject === 'Mara')
  show('viewHint', subject !== 'Kite' && subject !== 'Mara')
  text('maraVoice', 'Hear Mara')
  text('kiteFrame', 'Full body')
  text('viewHint', 'Drag to orbit')
}
click('maraVoice', async () => {
  if (viewer?.subject !== 'Mara') return
  if (muted || !voice.volume) {
    text('maraVoice', 'Voice muted')
    return
  }
  await voice.read('shelter')
  if (viewer?.subject === 'Mara')
    text(
      'maraVoice',
      voice.state === 'failed' || voice.state === 'unavailable' ? 'Check voice settings' : 'Hear Mara',
    )
})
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
    line('Starting over replaces your Glacial Lake checkpoint after the introduction.')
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
    if (key === 'credits' || key === 'voice') settings()
    else if (['settings', 'controls'].includes(key)) back()
    else if (!['ending', 'collapsed'].includes(key)) close()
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
click('pauseGame', pause)
click('skip', skip)
click('act', act)
click('inventory', pack)
click('dog', wheel)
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
    } else if (!e.repeat && modal.dataset.panel === 'pack' && k === 'KeyI') close()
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
    void voice.replay()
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
})
window.addEventListener('keyup', (e) => keys.delete(e.code))
window.addEventListener('blur', () => {
  resetInput()
  if (!paused()) pause()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    voice.stop()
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
  if (running && modal.hidden) size()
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
  game.update(dt, touchRight + axis('KeyD', 'KeyA'), touchFront + axis('KeyW', 'KeyS'), run)
  const s = game.state
  const { storm, heat } = weather(game)
  sound.update(clock, storm, heat, false)
  const view = renderer!.render(game, clock, quality === 1 || adaptive < 0.66, reduced)
  intro.hidden = game.mode !== 'intro'
  hud.hidden = game.mode !== 'play' || clean
  el('curtain').hidden = intro.hidden
  if (!intro.hidden) {
    el('curtain').style.opacity = String(view.fade)
    text('caption', captions || voice.unavailable ? view.caption : '')
    return
  }
  if (game.mode === 'collapsed') {
    collapsed()
    return
  }
  if (game.mode === 'ending') {
    if (game.elapsed > 6) ending()
    return
  }
  if (clean) return
  text('objective', game.label)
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
  text('action', game.canReach() ? actions[game.stage][2] : game.goTo ? 'Stop walking' : 'Guide me')
  const message =
    game.tipTime > 0
      ? game.tip
      : s.warmth < 30
        ? 'Warmth is low. Check your pack or reach the fire.'
        : ''
  text('speech', captions || voice.unavailable || !message.startsWith('Mara:') ? message : '')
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
function frame(ms: number) {
  requestAnimationFrame(frame)
  if (document.hidden) return
  if (!running) {
    if (!title.hidden && modal.hidden) menu(ms * 0.001)
    return
  }
  const dt = last ? clamp((ms - last) * 0.001, 0, 0.135) : 0
  last = ms
  if (!modal.hidden) return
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
