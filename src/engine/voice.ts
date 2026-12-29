import type { Soundscape } from './audio'
import { dialogue, type LineId } from '../game/dialogue.ts'

type Mixer = Pick<
  Soundscape,
  'setVoiceVolume' | 'setSpeaking' | 'loadDialogue' | 'speak' | 'stopDialogue'
>
type Speech = Pick<SpeechSynthesis, 'getVoices' | 'speak' | 'cancel'>
type Status = 'ready' | 'speaking' | 'unavailable' | 'failed'

export function englishVoices(voices: SpeechSynthesisVoice[]) {
  const rank = (v: SpeechSynthesisVoice) => {
    const name = v.name.toLowerCase()
    let weight = v.default ? 2 : 0
    if (/^en[-_]us$/i.test(v.lang)) weight += 10
    if (/^en[-_]ca$/i.test(v.lang)) weight += 8
    if (/natural|premium|neural|enhanced/.test(name)) weight += 16
    if (
      /samantha|ava\b|allison|jenny|zira|joanna|serena|susan|aria\b|victoria|female|siri voice 2/.test(
        name,
      )
    )
      weight += 22
    if (
      /espeak|compact|whisper|novelty|robot|trinoids|bells|bad news|good news|cellos|zarvox/.test(name)
    )
      weight -= 80
    return weight
  }
  return voices
    .filter((v) => /^en([-_]|$)/i.test(v.lang) && v.localService)
    .sort((a, b) => rank(b) - rank(a) || a.name.localeCompare(b.name))
}

export class CaptionReader {
  private readonly mixer: Mixer
  private readonly speech?: Speech
  private readonly create?: (text: string) => SpeechSynthesisUtterance
  private current?: SpeechSynthesisUtterance
  private timer?: ReturnType<typeof setTimeout>
  private request = 0
  private muted = false
  private files = new Map<LineId, File>()
  private pending?: { key: LineId; preview: boolean }
  private last?: LineId
  private level = 1
  voiceURI = ''
  rate = 0.97
  state: Status = 'ready'
  onStatus: () => void = () => {}

  constructor(mixer: Mixer, speech?: Speech, create?: (text: string) => SpeechSynthesisUtterance) {
    this.mixer = mixer
    this.speech = speech
    this.create = create
  }
  get voices() {
    try {
      return englishVoices(this.speech?.getVoices() ?? [])
    } catch {
      return []
    }
  }
  get selected() {
    const voices = this.voices
    return voices.find((v) => v.voiceURI === this.voiceURI) ?? voices[0]
  }
  get unavailable() {
    return this.state === 'unavailable' || this.state === 'failed'
  }
  get recordings() {
    return this.files.size
  }
  get volume() {
    return this.level
  }
  set volume(n: number) {
    if (!Number.isFinite(n)) return
    this.level = Math.min(1, Math.max(0, n))
    this.mixer.setVoiceVolume(this.level)
    if (!this.level) this.stop()
  }
  mute(muted: boolean) {
    this.muted = muted
    if (muted) this.stop()
  }
  setRecordings(files: File[]) {
    const next = new Map<LineId, File>()
    for (const file of files) {
      const key = file.name.replace(/\.(wav|mp3|m4a|ogg)$/i, '').toLowerCase() as LineId
      if (
        key !== file.name.toLowerCase() &&
        Object.hasOwn(dialogue, key) &&
        file.size > 0 &&
        file.size <= 8 * 1024 * 1024
      )
        next.set(key, file)
    }
    if (files.length && !next.size) return false
    this.stop()
    this.files = next
    return true
  }
  private status(s: Status) {
    this.state = s
    this.onStatus()
  }
  private reset() {
    this.request++
    this.pending = undefined
    clearTimeout(this.timer)
    if (this.current) {
      this.current = undefined
      this.speech?.cancel()
    }
    this.mixer.setSpeaking(false)
    this.mixer.stopDialogue()
  }
  stop() {
    this.reset()
    this.status('ready')
  }
  // Let the device finish populating its voices, but never replay a stale caption.
  voicesChanged() {
    const cue = this.pending
    if (cue && this.selected) void this.read(cue.key, cue.preview)
    else this.onStatus()
  }
  restart() {
    this.stop()
    this.last = undefined
  }
  replay() {
    return this.read(this.last ?? 'shelter')
  }

  async read(key: LineId, preview = false) {
    this.reset()
    if (!preview) this.last = key
    if (!this.level || this.muted) return
    this.status('ready')
    const token = this.request
    const file = preview ? undefined : this.files.get(key)
    if (file) {
      try {
        const data = await file.arrayBuffer()
        if (token !== this.request) return
        await this.mixer.loadDialogue(data)
        if (token !== this.request) return
        this.mixer.speak(0, 12)
        this.status('ready')
        return
      } catch {
        if (token !== this.request) return
        this.status('failed')
        return
      }
    }
    if (!this.speech || !this.create) {
      this.status('unavailable')
      return
    }
    const voice = this.selected
    if (!voice) {
      this.pending = { key, preview }
      this.status('unavailable')
      this.timer = setTimeout(() => {
        if (this.request === token) this.pending = undefined
      }, 1100)
      return
    }
    const finish = (status: Status) => {
      if (this.request !== token || !this.current) return
      clearTimeout(this.timer)
      this.current = undefined
      this.mixer.setSpeaking(false)
      this.status(status)
    }
    try {
      const line = this.create(dialogue[key])
      this.current = line
      line.voice = voice
      line.lang = voice.lang
      line.pitch = 1
      line.volume = this.level
      line.rate = this.rate
      line.onstart = () => {
        if (this.current !== line) return
        this.mixer.setSpeaking(true)
        this.status('speaking')
      }
      line.onerror = () => finish('failed')
      line.onend = () => finish('ready')
      this.timer = setTimeout(() => {
        if (this.current !== line) return
        finish('failed')
        this.speech?.cancel()
      }, 12000)
      this.speech.speak(line)
    } catch {
      this.current = undefined
      this.mixer.setSpeaking(false)
      this.status('failed')
    }
  }
}
