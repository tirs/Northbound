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

test('An unavailable mixer, bad decode or empty track reports that speech cannot play', async (t) => {
  const { sound, context } = setup(t)
  const bytes = new ArrayBuffer(8)
  await assert.rejects(new Soundscape().loadDialogue(bytes), /context unavailable/)
  const pending = sound.loadDialogue(bytes)
  context.decodes[0].reject(new Error('Invalid audio'))
  await assert.rejects(pending, /Invalid audio/)
  await assert.rejects(load(sound, context, 0), /Empty dialogue track/)
  const count = context.sources.length
  assert.equal(sound.speak(0, 1), false)
  assert.equal(context.sources.length, count)
})

test('Natural completion can start another region without decoding again or double advancing', async (t) => {
  const { sound, context, scene } = setup(t)
  await load(sound, context)
  const finished = []
  assert.equal(
    sound.speak(0, 2, () => {
      finished.push('first')
      assert.equal(
        sound.speak(3, 4, () => finished.push('second')),
        true,
      )
    }),
    true,
  )
  const first = context.sources.at(-1)
  context.currentTime = 2
  first.onended()
  const second = context.sources.at(-1)
  assert.deepEqual(second.started, [2, 3, 4])
  assert.equal(first.buffer, second.buffer)
  assert.equal(context.decodes.length, 1)
  first.onended()
  assert.deepEqual(finished, ['first'])
  assert.ok(scene.gain.value < 1)
  context.currentTime = 6
  second.onended()
  second.onended()
  assert.deepEqual(finished, ['first', 'second'])
  assert.equal(scene.gain.value, 1)
})

test('Skip, mute, zero volume and track replacement cancel current and paused callbacks', async (t) => {
  const { sound, context, scene } = setup(t)
  const cancelled = () => assert.fail('A cancelled line advanced the queue')
  await load(sound, context)
  for (const cancel of [
    () => sound.stopDialogue(),
    () => sound.mute(true),
    () => sound.setVoiceVolume(0),
    () => load(sound, context),
  ]) {
    for (const paused of [false, true]) {
      assert.equal(sound.speak(1, 3, cancelled), true)
      const old = context.sources.at(-1)
      if (paused) sound.update(0, 0, 0, true)
      await cancel()
      sound.mute(false)
      sound.setVoiceVolume(1)
      sound.update(0, 0, 0, false)
      old.onended()
      assert.equal(context.sources.at(-1), old)
      assert.equal(scene.gain.value, 1)
    }
  }
})

test('An unavailable output or rejected start cannot leave the mix ducked', async (t) => {
  const { sound, context, scene } = setup(t)
  await load(sound, context)
  const create = context.createBufferSource.bind(context)
  context.createBufferSource = () => {
    const source = create()
    source.start = () => {
      throw new Error('Output unavailable')
    }
    return source
  }
  assert.equal(sound.speak(0, 2), false)
  assert.equal(context.sources.at(-1).outputs.length, 0)
  assert.equal(scene.gain.value, 1)
  context.createBufferSource = create
  await context.close()
  assert.equal(sound.speak(0, 2), false)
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
  sound.speak(0, 3, () => assert.fail('An interrupted line advanced the queue'))
  const first = context.sources.at(-1)
  for (const [offset, duration] of [
    [-1, 2],
    [9, 1],
    [1, 0],
    [NaN, 1],
    [0, Infinity],
  ]) {
    assert.equal(sound.speak(offset, duration), false)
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

test('Pausing preserves completion even if the audio ends before the event arrives', async (t) => {
  const { sound, context } = setup(t)
  await load(sound, context)
  for (const elapsed of [1, 2.1]) {
    let completed = 0
    assert.equal(
      sound.speak(1, 2, () => completed++),
      true,
    )
    const old = context.sources.at(-1)
    context.currentTime += elapsed
    sound.update(0, 0, 0, true)
    assert.equal(sound.speak(3, 1), false)
    old.onended()
    assert.equal(completed, 0)
    context.currentTime += 5
    sound.update(0, 0, 0, false)
    if (elapsed < 2) {
      assert.equal(completed, 0)
      const resumed = context.sources.at(-1)
      assert.deepEqual(resumed.started, [context.currentTime, 2, 1])
      context.currentTime += 1
      resumed.onended()
    }
    old.onended()
    assert.equal(completed, 1)
  }
})

test('Voice level controls how far the background drops during narration', async (t) => {
  const { sound, context, scene } = setup(t)
  await load(sound, context)
  sound.speak(0, 2)
  const normal = scene.gain.value
  assert.ok(normal < 1)
  sound.setVoiceVolume(0.5)
  assert.ok(scene.gain.value > normal && scene.gain.value < 1)
  context.sources.at(-1).onended()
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
