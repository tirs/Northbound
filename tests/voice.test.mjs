import assert from 'node:assert/strict'
import test from 'node:test'
import { CaptionReader, englishVoices } from '../src/engine/voice.ts'
import { caption, dialogue, introCues } from '../src/game/dialogue.ts'
import { Expedition } from '../src/game/expedition.ts'

function voice(name, lang = 'en-US', localService = true) {
  return { name, lang, localService, voiceURI: name, default: false }
}

function setup(t, voices = [voice('Samantha')]) {
  const speech = {
    voices,
    lines: [],
    cancellations: 0,
    getVoices() {
      return this.voices
    },
    speak(line) {
      this.lines.push(line)
    },
    cancel() {
      this.cancellations++
    },
  }
  const mixer = {
    speaking: false,
    recordings: [],
    setVoiceVolume(value) {
      this.volume = value
    },
    setSpeaking(value) {
      this.speaking = value
    },
    stopDialogue() {
      this.active = false
    },
    async loadDialogue(data) {
      this.recordings.push(data)
    },
    speak(start, duration) {
      this.active = true
      this.range = [start, duration]
    },
  }
  const reader = new CaptionReader(mixer, speech, (text) => ({ text }))
  t.after(() => reader.stop())
  return { reader, mixer, speech }
}

test('Mara uses an installed English voice and respects a local selection', async (t) => {
  const compact = voice('Samantha Compact')
  const preferred = voice('Ava Enhanced')
  const alternate = voice('Emma', 'en_CA')
  const remote = voice('Jenny Natural', 'en-US', false)
  const available = [compact, remote, alternate, voice('Ava', 'fr-CA'), preferred]
  assert.deepEqual(englishVoices(available), [preferred, alternate, compact])
  const { reader, speech } = setup(t, available)
  reader.voiceURI = remote.voiceURI
  assert.equal(reader.selected, preferred)
  reader.voiceURI = alternate.voiceURI
  reader.volume = 0.72
  reader.rate = 1.03
  await reader.read('call')
  const line = speech.lines[0]
  assert.equal(line.voice, alternate)
  assert.equal(line.lang, alternate.lang)
  assert.equal(line.volume, 0.72)
  assert.equal(line.rate, 1.03)
  assert.equal(line.text, dialogue.call)
  assert.equal(caption('call'), 'Mara: ' + line.text)
})

test('Cancelled speech cannot duck the mix or end the next line through stale callbacks', async (t) => {
  const { reader, mixer, speech } = setup(t)
  await reader.read('paw')
  const old = speech.lines[0]
  old.onstart()
  await reader.read('kit')
  assert.equal(speech.cancellations, 1)
  old.onstart()
  assert.equal(mixer.speaking, false)
  const current = speech.lines[1]
  current.onstart()
  old.onerror()
  old.onend()
  assert.equal(reader.state, 'speaking')
  assert.equal(mixer.speaking, true)
  current.onend()
  assert.equal(reader.state, 'ready')
  assert.equal(mixer.speaking, false)
  reader.stop()
  assert.equal(speech.cancellations, 1)
})

test('Late voice discovery reads only the pending cue once and expires stale cues', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { reader, speech } = setup(t, [])
  await reader.read('call')
  assert.equal(reader.state, 'unavailable')
  t.mock.timers.tick(400)
  await reader.read('shelter')
  t.mock.timers.tick(730)
  speech.voices = [voice('Samantha')]
  reader.voicesChanged()
  reader.voicesChanged()
  assert.deepEqual(
    speech.lines.map((line) => line.text),
    [dialogue.shelter],
  )
  speech.lines[0].onend()
  speech.voices = []
  await reader.read('radio')
  t.mock.timers.tick(1200)
  speech.voices = [voice('Samantha')]
  reader.voicesChanged()
  assert.equal(speech.lines.length, 1)
})

test('A stalled device is cancelled and releases the scene mix', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { reader, mixer, speech } = setup(t)
  await reader.read('tarp')
  speech.lines[0].onstart()
  t.mock.timers.tick(12001)
  assert.equal(speech.cancellations, 1)
  assert.equal(mixer.speaking, false)
  assert.equal(reader.state, 'failed')
  speech.lines[0].onend()
  assert.equal(reader.state, 'failed')
})

test('Intro cues fire once per crossing, skip cleanly, and reset on a new game', () => {
  const game = new Expedition()
  const lines = []
  game.onLine = (key) => lines.push(key)
  for (const dt of [1 / 60, 1 / 12, 0.65]) {
    game.start()
    lines.length = 0
    for (let frame = 0; frame < Math.ceil(16 / dt); frame++) game.update(dt)
    assert.deepEqual(lines, ['call', 'shelter'])
  }
  game.start()
  lines.length = 0
  game.update(introCues[0].start - 0.01)
  assert.deepEqual(lines, [])
  game.update(0.02)
  game.play()
  game.update(7)
  assert.deepEqual(lines, ['call'])
})

test('Resuming a saved expedition preserves the dialogue hook without repeating the intro', () => {
  const game = new Expedition()
  const events = []
  game.onLine = (key) => events.push(key)
  game.play()
  game.start(structuredClone(game.state))
  game.update(16)
  assert.deepEqual(events, [])
  game.interact()
  assert.deepEqual(events, ['paw'])
  assert.equal(game.tip, caption('paw'))
})

test('Preview leaves the previous story line available for replay', async (t) => {
  const { reader, speech } = setup(t)
  await reader.replay()
  await reader.read('medicine')
  await reader.read('call', true)
  await reader.replay()
  assert.deepEqual(
    speech.lines.map((line) => line.text),
    [dialogue.shelter, dialogue.medicine, dialogue.call, dialogue.medicine],
  )
})

test('Mute and zero volume stop speech and suppress both playback routes', async (t) => {
  const { reader, mixer, speech } = setup(t)
  reader.setRecordings([new File(['bytes'], 'paw.wav')])
  await reader.read('call')
  speech.lines[0].onstart()
  reader.mute(true)
  assert.equal(speech.cancellations, 1)
  assert.equal(mixer.speaking, false)
  await reader.read('shelter')
  await reader.read('paw')
  assert.equal(mixer.recordings.length, 0)
  reader.mute(false)
  await reader.replay()
  assert.equal(mixer.active, true)
  reader.volume = -1
  assert.equal(mixer.volume, 0)
  assert.equal(mixer.active, false)
  await reader.read('paw')
  await reader.read('radio')
  assert.equal(speech.lines.length, 1)
  assert.equal(mixer.recordings.length, 1)
  reader.volume = 2
  assert.equal(mixer.volume, 1)
  await reader.replay()
  assert.equal(speech.lines[1].text, dialogue.radio)
})

test('A matching actor file replaces just its line and invalid imports preserve the pack', async (t) => {
  const { reader, mixer, speech } = setup(t)
  const bytes = Uint8Array.of(1, 2, 3)
  assert.ok(reader.setRecordings([new File([bytes], 'FIRE.WAV'), new File(['x'], 'kit.mp3')]))
  assert.equal(
    reader.setRecordings([
      new File([], 'paw.ogg'),
      new File(['x'], 'other.wav'),
      new File(['x'], 'call.txt'),
      { name: 'kit.m4a', size: 8 * 1024 * 1024 + 1 },
    ]),
    false,
  )
  assert.equal(reader.recordings, 2)
  await reader.read('fire')
  assert.deepEqual(new Uint8Array(mixer.recordings[0]), bytes)
  assert.deepEqual(mixer.range, [0, 12])
  assert.equal(speech.lines.length, 0)
  await reader.read('radio')
  assert.equal(mixer.active, false)
  assert.equal(speech.lines[0].text, dialogue.radio)
  assert.ok(reader.setRecordings([]))
  await reader.read('fire')
  assert.equal(speech.lines[1].text, dialogue.fire)
})

test('Actor recordings work even when the device has no speech API', async (t) => {
  const { mixer } = setup(t)
  const reader = new CaptionReader(mixer)
  t.after(() => reader.stop())
  await reader.read('bandage')
  assert.equal(reader.state, 'unavailable')
  assert.deepEqual(reader.voices, [])
  reader.setRecordings([new File(['bytes'], 'bandage.ogg')])
  await reader.replay()
  assert.equal(mixer.active, true)
  reader.stop()
  assert.equal(mixer.active, false)
})

test('Stopping while reading a file or decoding it never starts delayed playback', async (t) => {
  const { reader, mixer } = setup(t)
  const pending = Promise.withResolvers()
  reader.setRecordings([{ name: 'paw.wav', size: 4, arrayBuffer: () => pending.promise }])
  const first = reader.read('paw')
  reader.stop()
  pending.resolve(new ArrayBuffer(4))
  await first
  assert.equal(mixer.recordings.length, 0)
  const loading = Promise.withResolvers()
  const decode = Promise.withResolvers()
  mixer.loadDialogue = () => {
    loading.resolve()
    return decode.promise
  }
  const second = reader.read('paw')
  await loading.promise
  reader.stop()
  decode.resolve()
  await second
  assert.equal(mixer.active, false)
  assert.equal(reader.state, 'ready')
})

test('Delayed preview leaves the last story cue available for replay', async (t) => {
  const { reader, speech } = setup(t)
  await reader.read('fire')
  speech.voices = []
  await reader.read('shelter', true)
  speech.voices = [voice('Samantha')]
  reader.voicesChanged()
  await reader.replay()
  assert.deepEqual(
    speech.lines.map((l) => l.text),
    [dialogue.fire, dialogue.shelter, dialogue.fire],
  )
  reader.restart()
  await reader.replay()
  assert.equal(speech.lines.at(-1).text, dialogue.shelter)
})
