// Stable keys keep audio cues and captions together without saving playback in a checkpoint.
export const dialogue = {
  call: 'Kite? Come here, boy.',
  shelter: 'We need shelter before dark.',
  paw: 'Easy, Kite. That cut needs a bandage.',
  kit: 'Packed a tarp, a striker and one emergency blanket.',
  radio: 'Radio is dead. Where did the medical pack go?',
  medicine: 'Gauze and a roll of tape.',
  bandage: 'There. Good boy. Let’s get off this ice.',
  branches: 'Look for dry branches above the snow.',
  wood: 'Two bundles. The rocks will shelter us from the wind.',
  tarp: 'Tarp secured. The wind is picking up.',
  fire: 'Stay close. We made it.',
} as const

export type LineId = keyof typeof dialogue

export function caption(key: LineId) {
  return 'Mara: ' + dialogue[key]
}

export const introCues = [
  { key: 'call', start: 6.19, end: 9.62 },
  { key: 'shelter', start: 11.88, end: 15.21 },
] as const
