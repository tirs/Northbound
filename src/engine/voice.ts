import type { Soundscape } from './audio'
import { caption, dialogue, type LineId } from '../game/dialogue.ts'

type Mixer = Pick<Soundscape, 'setVoiceVolume' | 'loadDialogue' | 'speak' | 'stopDialogue'>

export class Narration {
  private readonly mixer: Mixer
  private readonly queue: LineId[] = []
  private active?: LineId
  private last?: LineId
  private muted = false
  private level = 1
  private generation = 0
  private elapsed = 0
  private loaded = false
  private playing = false

  constructor(mixer: Mixer) {
    this.mixer = mixer
  }

  get current() {
    return this.active
  }
  get subtitle() {
    return this.active ? caption(this.active) : ''
  }
  get available() {
    return this.loaded
  }
  get volume() {
    return this.level
  }
  set volume(n: number) {
    if (!Number.isFinite(n)) return
    this.level = Math.min(1, Math.max(0, n))
    this.mixer.setVoiceVolume(this.level)
    if (!this.level) this.silence()
  }
  mute(muted: boolean) {
    this.muted = muted
    if (muted) this.silence()
  }

  async load(read: () => Promise<ArrayBuffer>) {
    if (this.loaded) return
    try {
      await this.mixer.loadDialogue(await read())
      this.loaded = true
    } catch (error) {
      console.warn('Mara’s narration is unavailable. Showing subtitles.', error)
    }
  }

  read(key: LineId) {
    this.queue.push(key)
    if (!this.active) this.next()
  }

  private next() {
    this.active = this.queue.shift()
    this.elapsed = 0
    this.playing = false
    if (!this.active) return
    this.last = this.active
    if (this.muted || !this.level || !this.loaded) return

    const { start, duration } = dialogue[this.active]
    const token = ++this.generation
    this.playing = this.mixer.speak(start, duration, () => {
      if (token === this.generation) this.next()
    })
    if (!this.playing) this.loaded = false
  }

  // Subtitles still advance on silent devices. A stalled audio driver cannot trap the ending.
  update(dt: number) {
    if (!this.active) return
    this.elapsed += dt
    const duration = dialogue[this.active].duration
    if (this.elapsed < duration + (this.playing ? 1.5 : 0)) return
    if (this.playing) this.silence()
    this.next()
  }

  private silence() {
    this.generation++
    this.playing = false
    this.mixer.stopDialogue()
  }

  stop() {
    this.silence()
    this.active = undefined
    this.queue.length = 0
  }

  restart() {
    this.stop()
    this.last = undefined
  }

  replay() {
    if (!this.last || this.muted || !this.level) return
    this.silence()
    this.queue.unshift(this.last)
    this.next()
  }
}
