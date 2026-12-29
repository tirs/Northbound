import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Narration } from '../src/engine/voice.ts'
import { caption, dialogue, introCues, voiceTrack } from '../src/game/dialogue.ts'
import { Expedition } from '../src/game/expedition.ts'

async function setup() {
  const clips = []
  const mixer = {
    loads: 0,
    setVoiceVolume(volume) {
      this.volume = volume
    },
    async loadDialogue() {
      this.loads++
    },
    stopDialogue() {
      this.canceled = true
    },
    speak(start, duration, done) {
      clips.push({ start, duration, done })
      this.canceled = false
      return true
    },
  }
  const voice = new Narration(mixer)
  await voice.load(async () => new ArrayBuffer(1))
  return { voice, clips, mixer }
}

test('The game ships one audio track with a separate region for each subtitle', () => {
  const bytes = readFileSync(new URL('../public/' + voiceTrack, import.meta.url))
  assert.ok(bytes.length > 500000)
  assert.equal(bytes.subarray(0, 3).toString(), 'ID3')
  let previous = 0
  for (const { start, duration, text } of Object.values(dialogue)) {
    assert.ok(start > previous)
    assert.ok(duration > 0 && text.length > 0)
    previous = start + duration
  }
  for (const [i, cue] of introCues.entries()) {
    assert.ok(cue.start + dialogue[cue.key].duration <= (introCues[i + 1]?.start ?? 17))
  }
})

test('Intro cues fire once per crossing, skip cleanly, and reset on a new game', () => {
  const game = new Expedition()
  const lines = []
  game.onLine = (key) => lines.push(key)
  for (const dt of [1 / 60, 1 / 12, 0.65]) {
    game.start()
    lines.length = 0
    for (let frame = 0; frame < Math.ceil(16 / dt); frame++) game.update(dt)
    assert.deepEqual(lines, ['lake', 'kite', 'memory'])
  }
  game.start()
  lines.length = 0
  game.update(introCues[0].start - 0.01)
  assert.deepEqual(lines, [])
  game.update(0.02)
  game.play()
  game.update(7)
  assert.deepEqual(lines, ['lake'])
})

test('A checkpoint gets its own narration without repeating the flight', () => {
  const game = new Expedition()
  const events = []
  game.onLine = (key) => events.push(key)
  game.play()
  game.start(structuredClone(game.state))
  game.update(0)
  assert.deepEqual(events, [])
  game.update(16)
  game.interact()
  assert.deepEqual(events, ['return', 'paw'])
})

test('No device speech is needed and repeated starts reuse the decoded track', async () => {
  const { voice, mixer, clips } = await setup()
  await voice.load(() => assert.fail('Second read'))
  assert.equal(mixer.loads, 1)
  assert.equal(voice.available, true)
  voice.read('lake')
  assert.equal(voice.subtitle, caption('lake'))
  assert.equal(clips[0].start, dialogue.lake.start)
  assert.equal(clips[0].duration, dialogue.lake.duration)
  clips[0].done()
  assert.equal(voice.subtitle, '')
})

test('Fast interactions play in sequence and subtitles follow the audio', async () => {
  const { voice, clips } = await setup()
  for (const id of ['radio', 'track', 'medicine']) voice.read(id)
  assert.equal(clips.length, 1)
  for (const [i, id] of ['radio', 'track', 'medicine'].entries()) {
    assert.equal(voice.subtitle, caption(id))
    assert.equal(clips[i].start, dialogue[id].start)
    assert.equal(clips[i].duration, dialogue[id].duration)
    clips[i].done()
  }
  assert.equal(voice.current, undefined)
})

test('Replay preserves upcoming lines and ignores stale completion events', async () => {
  const { voice, clips } = await setup()
  voice.read('wood')
  voice.read('tarp')
  voice.replay()
  clips[0].done()
  assert.equal(voice.current, 'wood')
  clips[1].done()
  assert.equal(voice.current, 'tarp')
  assert.deepEqual(
    clips.map((c) => c.start),
    [dialogue.wood.start, dialogue.wood.start, dialogue.tarp.start],
  )
})

test('Skipping and restarting cancel active audio and clear pending lines', async () => {
  const { voice, mixer, clips } = await setup()
  voice.read('kite')
  voice.read('memory')
  voice.stop()
  assert.ok(mixer.canceled)
  voice.read('paw')
  clips[0].done()
  assert.equal(voice.current, 'paw')
  voice.restart()
  voice.replay()
  assert.equal(voice.subtitle, '')
  assert.equal(clips.length, 2)
})

test('Muted lines retain timed subtitles and never play late', async () => {
  const { voice, mixer, clips } = await setup()
  voice.read('branches')
  voice.mute(true)
  assert.ok(mixer.canceled)
  voice.read('kindling')
  voice.update(dialogue.branches.duration)
  assert.equal(voice.subtitle, caption('kindling'))
  voice.mute(false)
  voice.update(dialogue.kindling.duration)
  assert.equal(clips.length, 1)
  voice.volume = -1
  assert.equal(mixer.volume, 0)
  voice.read('wood')
  assert.equal(clips.length, 1)
  voice.volume = 2
  assert.equal(mixer.volume, 1)
  voice.replay()
  assert.equal(clips.length, 2)
})

test('A blocked decode leaves captions working and can recover next session', async (t) => {
  const { mixer, clips } = await setup()
  t.mock.method(console, 'warn', () => {})
  const voice = new Narration(mixer)
  await voice.load(async () => {
    throw new Error('Unavailable')
  })
  voice.read('return')
  assert.equal(voice.available, false)
  assert.equal(voice.subtitle, caption('return'))
  voice.update(5)
  assert.equal(voice.subtitle, '')
  assert.equal(clips.length, 0)
  await voice.load(async () => new ArrayBuffer(1))
  voice.read('return')
  assert.equal(clips.length, 1)
})

test('A stalled audio driver cannot prevent First light', async () => {
  const { voice, clips } = await setup()
  voice.read('fire')
  voice.read('dawn')
  voice.update(7)
  clips[0].done()
  assert.equal(voice.subtitle, caption('dawn'))
  voice.update(7)
  assert.equal(voice.current, undefined)
})

test('The dialogue track covers the whole cast and captions identify each speaker', async () => {
  const { voice, clips } = await setup()
  const cast = { Mara: 24, Eli: 2, Ruth: 2, Jo: 3 }
  const counts = {}
  for (const [key, line] of Object.entries(dialogue)) {
    const speaker = line.speaker || 'Mara'
    counts[speaker] = (counts[speaker] ?? 0) + 1
    voice.read(key)
    assert.equal(voice.subtitle, speaker + ': ' + line.text)
    assert.equal(clips.at(-1).start, line.start)
    clips.at(-1).done()
  }
  assert.deepEqual(counts, cast)
  assert.equal(voice.subtitle, '')
})
