import assert from 'node:assert/strict'
import test from 'node:test'
import { Soundscape } from '../src/engine/audio.ts'

function parameter() {
  return {
    value: 0,
    events: [],
    setTargetAtTime(value, at, timeConstant) {
      assert.ok([value, at, timeConstant].every(Number.isFinite))
      assert.ok(at >= 0 && timeConstant > 0)
      this.events.push({ value, at, timeConstant })
      this.value = value
    },
  }
}

function node(...parameters) {
  return {
    ...Object.fromEntries(parameters.map((key) => [key, parameter()])),
    outputs: [],
    connect(destination) {
      this.outputs.push(destination)
      return destination
    },
    disconnect() {
      this.outputs.length = 0
    },
  }
}

class MockAudioContext {
  state = 'running'
  currentTime = 0
  destination = node()
  sources = []
  decodes = []
  createGain = () => node('gain')
  createBiquadFilter = () => node('frequency', 'Q')
  createDynamicsCompressor = () => node('threshold', 'knee', 'ratio', 'attack', 'release')

  createBufferSource() {
    const source = {
      ...node('playbackRate'),
      start(...args) {
        this.started = args
      },
      stop(at = 0) {
        this.stoppedAt = at
      },
    }
    this.sources.push(source)
    return source
  }

  createBuffer(count, length, sampleRate) {
    const channels = Array.from({ length: count }, () => new Float32Array(length))
    return { duration: length / sampleRate, getChannelData: (i) => channels[i] }
  }

  // The test decides when each decode completes, including after a scene change.
  decodeAudioData(data) {
    const pending = Promise.withResolvers()
    this.decodes.push({ ...pending, data })
    return pending.promise
  }

  async close() {
    this.state = 'closed'
  }
}

function setup(t) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext')
  const random = Math.random
  const sound = new Soundscape()
  t.after(() => {
    Math.random = random
    if (original) Object.defineProperty(globalThis, 'AudioContext', original)
    else delete globalThis.AudioContext
    sound.dispose()
  })
  globalThis.AudioContext = MockAudioContext
  Math.random = () => 0.375
  sound.unlock()
  return { sound, ...sound.mix }
}

async function load(sound, context, duration = 8) {
  const bytes = new ArrayBuffer(16)
  const pending = sound.loadDialogue(bytes)
  const decode = context.decodes.at(-1)
  assert.notEqual(decode.data, bytes)
  decode.resolve({ duration })
  await pending
}

test('Missing audio and failed decodes signal the spoken caption fallback', async (t) => {
  const { sound, context } = setup(t)
  const bytes = new ArrayBuffer(8)
  await assert.rejects(new Soundscape().loadDialogue(bytes), /context unavailable/)
  const pending = sound.loadDialogue(bytes)
  context.decodes[0].reject(new Error('Invalid audio'))
  await assert.rejects(pending, /Invalid audio/)
  const count = context.sources.length
  sound.speak(0, 1)
  assert.equal(context.sources.length, count)
})

test('Voice and scene have independent gains, a common mute, and smooth clip boundaries', async (t) => {
  const { sound, context, scene, dialogue, master, wind, flames } = setup(t)
  await load(sound, context)
  assert.equal(scene.outputs[0], master)
  assert.equal(dialogue.outputs[0], master)
  for (const layer of wind.outputs) assert.equal(layer.outputs[0].outputs[0], scene)
  assert.equal(flames.outputs[0].outputs[0], scene)
  sound.play('whistle')
  assert.equal(context.sources.at(-1).outputs[0], scene)
  sound.speak(5, 6)
  const voice = context.sources.at(-1)
  assert.deepEqual(voice.started, [0, 5, 3])
  const envelope = voice.outputs[0]
  assert.equal(envelope.outputs[0], dialogue)
  const [attack, release] = envelope.gain.events
  assert.ok(attack.value > 0 && release.value === 0 && release.at > 2.9 && release.at < 3)
  assert.ok(scene.gain.value > 0 && scene.gain.value < 0.7)
  sound.setVoiceVolume(-1)
  assert.equal(dialogue.gain.value, 0)
  assert.equal(scene.gain.value, 1)
  sound.setVoiceVolume(2)
  assert.equal(dialogue.gain.value, 1)
  sound.mute(true)
  assert.equal(master.gain.value, 0)
  sound.speak(2, 1)
  assert.equal(context.sources.at(-1), voice)
  sound.mute(false)
  assert.ok(master.gain.value > 0)
  voice.onended()
  assert.equal(scene.gain.value, 1)
  assert.equal(envelope.outputs.length, 0)
})

test('Invalid regions and late ended events cannot interrupt the replacement line', async (t) => {
  const { sound, context, scene } = setup(t)
  await load(sound, context)
  sound.speak(0, 3)
  const first = context.sources.at(-1)
  for (const [offset, duration] of [
    [-1, 2],
    [9, 1],
    [1, 0],
    [NaN, 1],
    [0, Infinity],
  ]) {
    sound.speak(offset, duration)
  }
  assert.equal(context.sources.at(-1), first)
  context.currentTime = 0.25
  sound.speak(4, 2)
  const next = context.sources.at(-1)
  assert.deepEqual(next.started, [0.25, 4, 2])
  assert.ok(first.stoppedAt >= 0.25 && first.stoppedAt < 0.3)
  first.onended()
  assert.ok(scene.gain.value < 1)
  assert.equal(first.outputs.length, 0)
  next.onended()
  assert.equal(scene.gain.value, 1)
})

test('Pausing retains the unplayed samples unless the player skips the scene', async (t) => {
  const { sound, context, master } = setup(t)
  await load(sound, context)
  context.currentTime = 2
  sound.speak(1, 4)
  context.currentTime = 3.25
  sound.update(1.25, 0, 0, true)
  assert.equal(master.gain.value, 0)
  context.currentTime = 40
  sound.update(1.25, 0, 0, false)
  assert.deepEqual(context.sources.at(-1).started, [40, 2.25, 2.75])
  sound.update(1.25, 0, 0, true)
  const count = context.sources.length
  sound.stopDialogue()
  sound.update(0, 0, 0, false)
  assert.equal(context.sources.length, count)
})

test('Spoken captions and recorded lines hold ducking until both have finished', async (t) => {
  const { sound, context, scene } = setup(t)
  sound.setSpeaking(true)
  assert.ok(scene.gain.value < 1)
  await load(sound, context)
  sound.speak(0, 2)
  sound.setSpeaking(false)
  assert.ok(scene.gain.value < 1)
  sound.setSpeaking(true)
  context.sources.at(-1).onended()
  assert.ok(scene.gain.value < 1)
  sound.setSpeaking(false)
  assert.equal(scene.gain.value, 1)
})

test('A late decode cannot replace a newer clip or revive audio after disposal', async (t) => {
  const { sound, context } = setup(t)
  const pending = sound.loadDialogue(new ArrayBuffer(8))
  await load(sound, context, 4)
  context.decodes[0].resolve({ duration: 20 })
  await pending
  sound.speak(3, 3)
  const voice = context.sources.at(-1)
  assert.deepEqual(voice.started, [0, 3, 1])
  sound.setSpeaking(true)
  const late = sound.loadDialogue(new ArrayBuffer(8))
  sound.dispose()
  assert.equal(context.state, 'closed')
  sound.unlock()
  context.decodes.at(-1).resolve({ duration: 9 })
  await late
  voice.onended()
  const fresh = sound.mix
  const count = fresh.context.sources.length
  sound.speak(0, 1)
  assert.equal(fresh.context.sources.length, count)
  assert.equal(fresh.scene.gain.value, 1)
})
