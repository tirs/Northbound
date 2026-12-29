import { dialogue } from '../src/game/dialogue.ts'

// Measure on the audio thread so slow graphics cannot hide a short line between animation frames.
const meter = `
class DialogueMeter extends AudioWorkletProcessor {
  process(inputs) {
    for (const channel of inputs[0]) {
      for (const value of channel) {
        if (Math.abs(value) > 0.01) {
          this.port.postMessage(Math.abs(value))
          return false
        }
      }
    }
    return true
  }
}
registerProcessor('dialogue-meter', DialogueMeter)
`

export async function monitorDialogue(page) {
  await page.addInitScript((processor) => {
    Object.defineProperty(window, 'speechSynthesis', { value: undefined })
    window.narration = []
    const decode = AudioContext.prototype.decodeAudioData
    const start = AudioBufferSourceNode.prototype.start
    const tracks = new WeakSet()
    const loaded = new WeakMap()
    AudioContext.prototype.decodeAudioData = async function (...args) {
      const buffer = await decode.apply(this, args)
      if (buffer.duration > 70) {
        if (!loaded.has(this)) {
          const url = URL.createObjectURL(new Blob([processor], { type: 'text/javascript' }))
          loaded.set(
            this,
            this.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url)),
          )
        }
        await loaded.get(this)
        tracks.add(buffer)
      }
      return buffer
    }
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (tracks.has(this.buffer) && args.length === 3) {
        const probe = new AudioWorkletNode(this.context, 'dialogue-meter', { numberOfOutputs: 0 })
        const line = { offset: args[1], peak: 0 }
        window.narration.push(line)
        probe.port.onmessage = (event) => {
          line.peak = event.data
          probe.port.close()
        }
        this.connect(probe)
      }
      return start.apply(this, args)
    }
  }, meter)
  return async (key) => {
    try {
      await page.waitForFunction(
        (offset) => window.narration.some((entry) => entry.offset === offset && entry.peak > 0.01),
        dialogue[key].start,
      )
    } catch (cause) {
      const readings = await page.evaluate(() => window.narration)
      throw new Error('No audio detected for ' + key + ' ' + JSON.stringify(readings), { cause })
    }
  }
}
