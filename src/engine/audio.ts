import type { Effect } from '../game/expedition'

const rate = 24_000
const turn = Math.PI * 2
const noise = () => Math.random() * 2 - 1
const unit = (n: number) => Math.max(0, Math.min(n, 1))
const smooth = (n: number) => unit(n) ** 2 * (3 - 2 * unit(n))

// One-pole filters keep brief transients inexpensive to synthesize and cache.
function band(lowHz: number, highHz: number) {
  let top = 0
  let bottom = 0
  const high = 1 - Math.exp((-turn * highHz) / rate)
  const low = 1 - Math.exp((-turn * lowHz) / rate)
  return (input: number) => {
    top += (input - top) * high
    bottom += (input - bottom) * low
    return top - bottom
  }
}

function write(
  dst: Float32Array,
  start: number,
  seconds: number,
  sample: (time: number, phase: number) => number,
) {
  const at = Math.round(start * rate)
  const count = Math.min(dst.length - at, Math.round(seconds * rate))
  for (let i = 0; i < count; i++) {
    dst[at + i] += sample(i / rate, i / count)
  }
}

function tone(
  dst: Float32Array,
  start: number,
  length: number,
  hz: number,
  endHz: number,
  gain: number,
  attack = 0.003,
  decay = 5,
) {
  let angle = 0
  write(dst, start, length, (t, p) => {
    angle += (turn * (endHz + (hz - endHz) * (1 - p) ** 4)) / rate
    return Math.sin(angle) * gain * smooth(t / attack) * Math.exp(-decay * p) * (1 - p)
  })
}

function brush(
  dst: Float32Array,
  start: number,
  length: number,
  low: number,
  high: number,
  gain: number,
  attack = 0.015,
) {
  const filter = band(low, high)
  write(dst, start, length, (t, p) => filter(noise()) * gain * smooth(t / attack) * (1 - p) ** 2)
}

function footprint(dst: Float32Array) {
  const heel = 0.049 + noise() * 0.008
  const toe = 0.129 + noise() * 0.016
  brush(dst, 0, 0.14, 310, 3600, 0.15, 0.04)
  brush(dst, heel, 0.19, 45, 440, 0.95, 0.007)
  tone(dst, heel, 0.17, 148, 52, 0.2, 0.005, 3)
  brush(dst, toe, 0.21, 180, 1900, 0.38, 0.019)
  brush(dst, toe + 0.075, 0.155, 1100, 5100, 0.105, 0.033)
  // Short resonances of compressed snow, more frequent under the heel.
  for (let i = 0; i < 78; i++) {
    const p = Math.random() ** 1.6
    const frequency = 700 + Math.random() * 4000
    const onset = (i % 3 === 0 ? toe : heel) + 0.117 * p
    tone(dst, onset, 0.012 + Math.random() * 0.029, frequency, frequency * 0.66, 0.055 * (1 - p), 0.0005)
  }
}

function iceBreak(dst: Float32Array) {
  // Dispersive impulses, followed by the low impact, slush and a distant return.
  for (const at of [0.008, 0.069, 0.18, 0.214, 0.493]) {
    brush(dst, at, 0.102, 340, 7700, 0.39, 0.0007)
    tone(dst, at, 0.146, 1900 + noise() * 1200, 87, 0.16, 0.0006, 3)
    tone(dst, at + 0.041, 0.64, 320 + noise() * 80, 106, 0.078, 0.018, 3)
  }
  tone(dst, 0.17, 0.76, 105, 35, 0.31, 0.016, 3)
  brush(dst, 0.195, 0.85, 39, 350, 1.84, 0.044)
  brush(dst, 0.34, 1.2, 337, 2600, 0.42, 0.089)
  for (let i = 0; i < 36; i++) {
    const onset = 0.43 + Math.random() * 0.6
    const hz = 550 + Math.random() * 1650
    tone(dst, onset, 0.089, hz, hz * 1.93, 0.029, 0.002, 2.1)
  }
}

function bark(dst: Float32Array) {
  const air = band(470, 4500)
  let angle = 0
  let flutter = 0
  write(dst, 0, 0.32, (t, p) => {
    flutter += 0.13 * (noise() - flutter)
    const semitone = 137 + 154 * smooth(t / 0.033) * (1 - p) ** 2.1
    angle += (turn * semitone * (1 + 0.22 * flutter + 0.036 * Math.sin(173 * t))) / rate
    const body = 0.61 * Math.sin(angle) + Math.sin(2 * angle) + 0.46 * Math.sin(3 * angle)
    const edge = 0.39 * Math.sin(5 * angle) + 0.24 * Math.sin(7 * angle)
    const contour = smooth(t / 0.016) * (1 - p) ** 1.74 * (0.85 + 0.15 * Math.sin(t * 107))
    return contour * (Math.tanh(body + edge + 1.23 * air(noise())) + 0.17 * Math.sin(angle / 2))
  })
  brush(dst, 0.129, 0.233, 100, 1580, 0.38)
}

function whistle(dst: Float32Array) {
  const air = band(1100, 5400)
  for (const [onset, duration, base] of [
    [0, 0.119, 1460],
    [0.178, 0.228, 1720],
  ]) {
    let angle = 0
    write(dst, onset, duration, (t, p) => {
      const glide = 306 * smooth(p / 0.29) - 246 * smooth((p - 0.47) / 0.53)
      angle += (turn * (base + glide + 22 * Math.sin(t * 44) + 6 * noise())) / rate
      const env = smooth(p / 0.17) * smooth((1 - p) / 0.36)
      return env * (Math.sin(angle) + 0.062 * Math.sin(2 * angle) + 0.35 * air(noise()))
    })
  }
}

function ignite(dst: Float32Array) {
  brush(dst, 0, 0.104, 1450, 7850, 0.69, 0.035)
  brush(dst, 0.096, 0.063, 510, 7600, 0.61, 0.001)
  brush(dst, 0.159, 1.16, 76, 515, 1.5, 0.164)
  brush(dst, 0.236, 0.93, 270, 3600, 0.46, 0.17)
  for (let i = 0; i < 23; i++) {
    const p = Math.random()
    brush(dst, 0.235 + p, 0.033, 840, 8100, 0.42 * (1 - p), 0.0004)
  }
}

function buckle(dst: Float32Array) {
  brush(dst, 0, 0.226, 135, 3000, 0.35, 0.055)
  for (const at of [0.073, 0.134]) {
    brush(dst, at, 0.044, 260, 6000, 0.7, 0.0006)
    tone(dst, at, 0.076, 250, 171, 0.24, 0.002)
    tone(dst, at, 0.131, at * 9600 + 300, at * 9570 + 300, 0.095, 0.002, 3)
  }
}

function cold(dst: Float32Array) {
  brush(dst, 0, 1.352, 100, 1500, 0.52, 0.29)
  for (const onset of [0.02, 0.786, 1.691]) {
    tone(dst, onset, 0.288, 84, 47, 0.62, 0.019, 2)
    tone(dst, onset + 0.166, 0.201, 96, 57, 0.35, 0.016, 2.5)
  }
}

function bell(dst: Float32Array, hz: number, at: number) {
  for (const [ratio, level] of [
    [1, 1],
    [2.01, 0.27],
    [3.98, 0.07],
  ]) {
    tone(dst, at, 1.8 / Math.sqrt(ratio), hz * ratio, hz * ratio, level, 0.022, 2.2)
  }
}

interface Design {
  seconds: number
  peak: number
  render: (data: Float32Array) => void
}

// Sustained low strings with a changing upper voice. Each pair of players
// drifts slightly apart while the bow swells and releases.
function coda(bass: number, fifth: number, upper: number, resolve: number, peak: number): Design {
  return {
    seconds: 6.4,
    peak,
    render(data) {
      const bow = (note: number, at: number, length: number, level: number) => {
        const hz = 440 * 2 ** ((note - 69) / 12)
        const speed = turn * hz
        write(data, at, length, (t, p) => {
          const angle = speed * t + 0.055 * Math.sin(t * 28 + note)
          const blend = Math.sin(angle) + 0.46 * Math.sin(speed * 1.0018 * t)
          const body = 0.32 * Math.sin(2 * angle) + 0.13 * Math.sin(3 * angle)
          const envelope = smooth(t / 0.87) * smooth((1 - p) / 0.49)
          return level * (blend + body) * envelope
        })
      }
      bow(bass, 0, 6.4, 0.83)
      bow(fifth, 0.22, 5.92, 0.55)
      bow(upper, 0.53, 2.93, 0.47)
      bow(resolve, 2.68, 3.7, 0.52)
    },
  }
}

const sounds: Record<Effect, Design> = {
  light: coda(50, 57, 64, 66, 0.145),
  coat: coda(43, 50, 60, 59, 0.128),
  silence: coda(45, 52, 60, 57, 0.092),
  foot: { seconds: 0.396, peak: 0.155, render: footprint },
  collect: { seconds: 0.303, peak: 0.23, render: buckle },
  cold: { seconds: 2.18, peak: 0.27, render: cold },
  fire: { seconds: 1.36, peak: 0.38, render: ignite },
  bark: { seconds: 0.4, peak: 0.285, render: bark },
  whistle: { seconds: 0.416, peak: 0.108, render: whistle },
  ice: { seconds: 1.69, peak: 0.49, render: iceBreak },
  find: { seconds: 1.84, peak: 0.113, render: (data) => bell(data, 663, 0) },
  end: {
    seconds: 2.47,
    peak: 0.176,
    render(data) {
      bell(data, 220, 0)
      bell(data, 330, 0.241)
      bell(data, 493.88, 0.612)
    },
  },
}

function synth(context: AudioContext, effect: Effect) {
  const { seconds, peak, render } = sounds[effect]
  const sound = context.createBuffer(1, Math.ceil((seconds + 0.26) * rate), rate)
  const data = sound.getChannelData(0)
  render(data)
  const echo = Math.floor(rate * 0.224)
  const reflection = effect === 'bark' || effect === 'whistle' || effect === 'ice' ? 0.116 : 0
  let maximum = 0
  for (let i = 0; i < data.length; i++) {
    if (i >= echo) data[i] += data[i - echo] * reflection
    maximum = Math.max(maximum, Math.abs(data[i]))
  }
  const gain = peak / Math.max(maximum, 0.001)
  for (let i = 0; i < data.length; i++) data[i] *= gain
  return sound
}

function windBuffer(context: AudioContext) {
  const buffer = context.createBuffer(2, Math.round(rate * 4.41), rate)
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel)
    for (let i = 0; i < data.length; i++) data[i] = noise()
  }
  return buffer
}

function embers(context: AudioContext) {
  const buffer = context.createBuffer(2, Math.round(rate * 7.79), rate)
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel)
    const body = band(62, 650)
    const air = band(650, 2850)
    write(data, 0, buffer.duration, (t, p) => {
      const turbulence = 0.69 + 0.15 * Math.sin(t * 9) + 0.09 * Math.sin(t * 19)
      const fade = Math.min(1, p * 250, (1 - p) * 250)
      return (body(noise()) * 0.49 + air(noise()) * 0.105) * turbulence * fade
    })
    for (let i = 0; i < 248; i++) {
      const at = Math.random() * (buffer.duration - 0.11)
      const intensity = Math.random() ** 3
      brush(data, at, 0.008 + intensity * 0.033, 720, 7900, 0.12 + intensity * 0.52, 0.0002)
      if (intensity > 0.72) tone(data, at, 0.053, 770 + 380 * noise(), 190, 0.14, 0.0004)
    }
  }
  return buffer
}

function graph(context: AudioContext, voiceVolume: number) {
  const master = context.createGain()
  master.gain.value = 0
  const scene = context.createGain()
  scene.gain.value = 1
  const dialogue = context.createGain()
  dialogue.gain.value = voiceVolume
  scene.connect(master)
  dialogue.connect(master)
  const limiter = context.createDynamicsCompressor()
  limiter.threshold.value = -11
  limiter.knee.value = 6
  limiter.ratio.value = 12
  limiter.attack.value = 0.004
  limiter.release.value = 0.21
  master.connect(limiter).connect(context.destination)

  const wind = context.createBufferSource()
  wind.buffer = windBuffer(context)
  wind.loop = true
  const layer = (mode: BiquadFilterType, q: number) => {
    const filter = context.createBiquadFilter()
    filter.type = mode
    filter.Q.value = q
    const level = context.createGain()
    level.gain.value = 0
    wind.connect(filter).connect(level).connect(scene)
    return { hz: filter.frequency, gain: level.gain }
  }
  const rumble = layer('lowpass', -3)
  const gust = layer('bandpass', 1.25)
  const howl = layer('bandpass', 12)
  wind.start()

  const flames = context.createBufferSource()
  flames.buffer = embers(context)
  flames.loop = true
  const fire = context.createGain()
  fire.gain.value = 0
  flames.connect(fire).connect(scene)
  flames.start()
  return { context, master, scene, dialogue, wind, flames, rumble, gust, howl, fire: fire.gain }
}

interface Line {
  offset: number
  duration: number
  onEnded?: () => void
}

interface ActiveLine extends Line {
  source: AudioBufferSourceNode
  envelope: GainNode
  startedAt: number
}

export class Soundscape {
  private mix?: ReturnType<typeof graph>
  private muted = false
  private paused = false
  private nextWind = 0
  private readonly buffers = new Map<Effect, AudioBuffer[]>()
  private readonly voices = new Set<AudioBufferSourceNode>()
  private readonly played = new Map<Effect, number>()
  private voiceVolume = 1
  private field?: AudioBuffer
  private river?: { source: AudioBufferSourceNode; level: GainNode }
  private dialogueBuffer?: AudioBuffer
  private dialogueVersion = 0
  private activeLine?: ActiveLine
  private pausedLine?: Line
  private score?: AudioBufferSourceNode

  get scoring() {
    return !!this.score && !this.muted
  }

  get suspended() {
    const state = this.mix?.context.state
    return !!state && state !== 'running' && state !== 'closed'
  }

  /** Call from a trusted pointer or key event. Subsequent gestures can resume suspended tabs. */
  unlock(): void {
    if (typeof AudioContext === 'undefined') return
    if (!this.mix) {
      let context: AudioContext | undefined
      try {
        context = new AudioContext({ latencyHint: 'interactive' })
        this.mix = graph(context, this.voiceVolume)
        this.refreshVolume()
        this.duckScene()
      } catch {
        void context?.close().catch(() => undefined)
        return
      }
    }
    const { context } = this.mix
    if (context.state !== 'running') void context.resume().catch(() => undefined)
  }

  mute(value: boolean): void {
    if (value === this.muted) return
    this.muted = value
    if (value) this.stopDialogue()
    this.refreshVolume()
  }

  private refreshVolume(): void {
    if (!this.mix) return
    const { master, context } = this.mix
    const gain = this.muted || this.paused ? 0 : 0.57
    master.gain.setTargetAtTime(gain, context.currentTime, gain ? 0.09 : 0.016)
  }

  /** Decode the dialogue track once. Ignore late results after a reload or teardown. */
  async loadDialogue(data: ArrayBuffer): Promise<void> {
    if (!this.mix || this.mix.context.state === 'closed') throw new Error('Audio context unavailable')
    const { context } = this.mix
    const version = ++this.dialogueVersion
    let buffer: AudioBuffer
    try {
      buffer = await context.decodeAudioData(data.slice(0))
    } catch (error) {
      if (version === this.dialogueVersion) throw error
      return
    }
    if (version !== this.dialogueVersion) return
    if (!Number.isFinite(buffer?.duration) || buffer.duration <= 0)
      throw new Error('Empty dialogue track')
    this.stopDialogue()
    this.dialogueBuffer = buffer
  }

  setVoiceVolume(level: number): void {
    if (!Number.isFinite(level)) return
    this.voiceVolume = unit(level)
    if (!this.voiceVolume) this.stopDialogue()
    if (!this.mix) return
    const { context, dialogue } = this.mix
    dialogue.gain.setTargetAtTime(this.voiceVolume, context.currentTime, 0.016)
    this.duckScene()
  }

  private duckScene(): void {
    if (!this.mix) return
    const { scene, context } = this.mix
    const gain = this.activeLine ? 1 - 0.65 * this.voiceVolume : 1
    scene.gain.setTargetAtTime(gain, context.currentTime, gain < 1 ? 0.022 : 0.15)
  }

  /** Return whether the region was scheduled. Only natural completion advances a queue. */
  speak(startSeconds: number, durationSeconds: number, onEnded?: () => void): boolean {
    if (!this.mix || !this.dialogueBuffer || this.paused || this.muted || !this.voiceVolume) return false
    if (!Number.isFinite(startSeconds) || startSeconds < 0 || !Number.isFinite(durationSeconds))
      return false
    const duration = Math.min(durationSeconds, this.dialogueBuffer.duration - startSeconds)
    const { context, dialogue } = this.mix
    if (duration <= 0 || context.state === 'closed') return false
    const now = context.currentTime
    const source = context.createBufferSource()
    const envelope = context.createGain()
    source.buffer = this.dialogueBuffer
    source.connect(envelope).connect(dialogue)
    // Smooth both edges of each sprite region, including a resume in mid-word.
    envelope.gain.value = 0
    const edge = Math.min(0.012, duration / 3)
    envelope.gain.setTargetAtTime(1, now, edge / 4)
    envelope.gain.setTargetAtTime(0, now + duration - edge, edge / 4)
    source.onended = () => {
      source.disconnect()
      envelope.disconnect()
      if (this.activeLine?.source !== source) return
      const completed = this.activeLine.onEnded
      this.activeLine = undefined
      this.duckScene()
      completed?.()
    }
    try {
      source.start(now, startSeconds, duration)
    } catch {
      source.disconnect()
      envelope.disconnect()
      return false
    }
    this.stopDialogue()
    this.score?.stop()
    this.activeLine = { source, envelope, offset: startSeconds, duration, startedAt: now, onEnded }
    this.duckScene()
    return true
  }

  stopDialogue(): void {
    this.pausedLine = undefined
    if (!this.mix || !this.activeLine) return
    const { source, envelope } = this.activeLine
    this.activeLine = undefined
    const now = this.mix.context.currentTime
    envelope.gain.setTargetAtTime(0, now, 0.002)
    source.stop(now + 0.012)
    this.duckScene()
  }

  async loadField(read: () => Promise<ArrayBuffer>) {
    if (!this.mix || this.field) return
    const { context, scene } = this.mix
    try {
      const field = await context.decodeAudioData(await read())
      if (this.mix?.context !== context || this.field || field.duration < 18.75) return
      this.field = field
      const source = context.createBufferSource()
      const level = context.createGain()
      level.gain.value = 0
      source.buffer = field
      source.loop = true
      source.loopStart = 8
      source.loopEnd = 18.75
      source.connect(level).connect(scene)
      source.start(0, source.loopStart)
      this.river = { source, level }
    } catch (error) {
      console.warn('Environmental samples unavailable. Using synthesized effects.', error)
    }
  }

  private sample(start: number, duration: number, rate: number) {
    if (!this.mix || !this.field || this.muted || this.paused || this.voices.size >= 16) return
    const source = this.mix.context.createBufferSource()
    source.buffer = this.field
    source.playbackRate.value = rate
    source.connect(this.mix.scene)
    source.onended = () => {
      source.disconnect()
      this.voices.delete(source)
    }
    this.voices.add(source)
    source.start(0, start, duration)
  }

  howl() {
    this.sample(4.8, 2.84, 0.94)
  }

  play(effect: Effect): void {
    if (!this.mix || this.paused || this.muted || this.voices.size >= 16) return
    const ending = effect === 'light' || effect === 'coat' || effect === 'silence'
    if (ending && this.activeLine) {
      // Follow natural completion through pauses and any queued dialogue.
      const next = this.activeLine.onEnded
      this.activeLine.onEnded = () => {
        next?.()
        this.play(effect)
      }
      return
    }
    const { context, scene } = this.mix
    const now = context.currentTime
    const interval = effect === 'foot' ? 0.086 : 0.161
    if (now - (this.played.get(effect) ?? -Infinity) < interval) return
    this.played.set(effect, now)
    if (this.field && effect === 'bark') {
      const second = Math.random() < 0.5
      this.sample(second ? 0.69 : 0.105, second ? 0.64 : 0.4, 0.98 + 0.04 * noise())
      return
    }
    if (this.field && effect === 'foot') {
      this.sample(1.65 + Math.floor(Math.random() * 4) * 0.76, 0.7, 0.98 + 0.1 * noise())
      if (this.voices.size >= 16) return
    }
    const variants = this.buffers.get(effect) ?? []
    const count = effect === 'foot' ? 5 : effect === 'bark' ? 2 : 1
    if (variants.length < count) {
      variants.push(synth(context, effect))
      this.buffers.set(effect, variants)
    }
    const voice = context.createBufferSource()
    voice.buffer = variants[Math.floor(Math.random() * variants.length)]
    const detune = effect === 'foot' ? 0.138 : effect === 'end' || ending ? 0 : 0.042
    if (ending) {
      this.score?.stop()
      this.score = voice
    }
    voice.playbackRate.value = 1 + detune * noise()
    voice.connect(scene)
    voice.onended = () => {
      if (this.score === voice) this.score = undefined
      voice.disconnect()
      this.voices.delete(voice)
    }
    this.voices.add(voice)
    voice.start()
  }

  update(time: number, storm: number, fire: number, paused: boolean, river = 0): void {
    if (paused !== this.paused) {
      this.paused = paused
      if (paused && this.activeLine && this.mix) {
        const { offset, duration, startedAt, onEnded } = this.activeLine
        const elapsed = Math.min(duration, this.mix.context.currentTime - startedAt)
        this.stopDialogue()
        this.pausedLine = { offset: offset + elapsed, duration: duration - elapsed, onEnded }
      } else if (!paused && this.pausedLine) {
        const { offset, duration, onEnded } = this.pausedLine
        this.pausedLine = undefined
        // A source can finish before the browser dispatches its ended event.
        if (duration === 0) onEnded?.()
        else this.speak(offset, duration, onEnded)
      }
      this.refreshVolume()
    }
    if (!this.mix || this.paused || this.muted) return
    const { context, rumble, gust, howl, fire: flame } = this.mix
    const now = context.currentTime
    if (now < this.nextWind) return
    this.nextWind = now + 0.076
    this.river?.level.gain.setTargetAtTime(unit(river) * 0.42, now, 0.34)
    const strength = unit(storm)
    const swell =
      0.53 + 0.26 * Math.sin(time * 1.13) + 0.13 * Math.sin(time * 2.54) + 0.08 * Math.cos(time * 4.2)
    const force = (0.35 + 0.65 * strength) * (0.58 + 0.75 * swell)
    rumble.hz.setTargetAtTime(173 + force * 245, now, 0.32)
    rumble.gain.setTargetAtTime(0.26 + 0.41 * force, now, 0.24)
    gust.hz.setTargetAtTime(736 + 771 * force, now, 0.25)
    gust.gain.setTargetAtTime(0.037 + 0.112 * force, now, 0.21)
    howl.hz.setTargetAtTime(410 + 158 * force + Math.sin(time * 0.58) * 45, now, 0.39)
    howl.gain.setTargetAtTime(force * swell * 0.37, now, 0.28)
    flame.setTargetAtTime(unit(fire) * 0.89, now, 0.14)
  }

  dispose(): void {
    if (!this.mix) return
    this.dialogueVersion++
    this.stopDialogue()
    this.dialogueBuffer = undefined
    const { context, wind, flames } = this.mix
    this.river?.source.stop()
    this.river?.level.disconnect()
    this.river = undefined
    this.field = undefined
    wind.stop()
    flames.stop()
    for (const voice of this.voices) voice.stop()
    this.score = undefined
    this.voices.clear()
    this.buffers.clear()
    this.played.clear()
    this.mix = undefined
    this.nextWind = 0
    void context.close().catch(() => undefined)
  }
}
