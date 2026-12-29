export const voiceTrack = 'audio/mara.mp3'

// Offsets and lengths use seconds on the single decoded track.
export const dialogue = {
  lake: {
    text: "Okay, fuel's off. Where's Kite?",
    start: 0.13,
    duration: 2.784,
  },
  kite: {
    text: 'Oh, there you are.',
    start: 3.58,
    duration: 2.361,
  },
  memory: {
    text: "Hang on. I can't feel my fingers yet.",
    start: 6.3,
    duration: 3.56,
  },
  paw: {
    text: 'Can you put any weight on it?',
    start: 10.63,
    duration: 2.558,
  },
  kit: {
    text: 'Dad packed this one.',
    start: 13.6,
    duration: 2.16,
  },
  radio: {
    text: 'Base, this is Mara Voss. Do you copy?',
    start: 16.32,
    duration: 3.28,
  },
  track: {
    text: "What'd you pick up?",
    start: 19.93,
    duration: 2.009,
  },
  medicine: {
    text: "How'd you even smell that under there?",
    start: 22.63,
    duration: 2.74,
  },
  bandage: {
    text: 'Try it now. Any better?',
    start: 25.75,
    duration: 2.41,
  },
  branches: {
    text: "It's a few degrees warmer in the trees.",
    start: 28.72,
    duration: 3.077,
  },
  kindling: {
    text: "Okay, that's a start.",
    start: 32.14,
    duration: 1.99,
  },
  wood: {
    text: 'Think I can carry the rest.',
    start: 34.74,
    duration: 2.49,
  },
  tarp: {
    text: 'Quit stealing my side, would you?',
    start: 37.61,
    duration: 2.67,
  },
  fire: {
    text: 'Come on. Catch. Yeah, there we go.',
    start: 40.84,
    duration: 3.04,
  },
  dawn: {
    text: 'Hey. How long have you been awake?',
    start: 44.21,
    duration: 3.09,
  },
  return: {
    text: 'All right. Where were we?',
    start: 47.91,
    duration: 2.22,
  },
  timber: {
    text: "See that mark on the tree? It's a survey trail.",
    start: 50.51,
    duration: 3.62,
  },
  forage: {
    text: 'Cranberries. Still frozen.',
    start: 54.71,
    duration: 2.381,
  },
  bridge: {
    text: 'That log looks solid from here.',
    start: 57.44,
    duration: 2.84,
  },
  ford: {
    text: "It's shallower where the water breaks.",
    start: 60.89,
    duration: 3.1,
  },
  across: {
    text: "We're both across. Let me see your feet.",
    start: 64.37,
    duration: 2.91,
  },
  wolf: {
    text: "Kite. There's a wolf up there.",
    start: 67.84,
    duration: 2.97,
  },
  safe: {
    text: "It's moving off now.",
    start: 71.14,
    duration: 2.18,
  },
  cut: {
    text: "There's the canyon. We'll go down in the morning.",
    start: 73.93,
    duration: 3.748,
  },
  eli: {
    speaker: 'Eli',
    text: 'I rolled the sled. My ankle’s gone. There’s a splint in the locker, past the tower. Can you get me inside?',
    start: 78.25,
    duration: 7.19,
  },
  rescue: { speaker: 'Eli', text: 'I can walk with this. Thank you.', start: 85.64, duration: 2.42 },
  ruth: {
    speaker: 'Ruth',
    text: 'I’ve got one more dry bag. If that dog can carry it, take it.',
    start: 88.26,
    duration: 4.48,
  },
  weather: {
    speaker: 'Ruth',
    text: 'Wait for the gusts to die down. The pilot needs to see you.',
    start: 92.94,
    duration: 4.4,
  },
  joRadio: {
    speaker: 'Jo',
    text: 'I’ll circle above the saddle. Signal me from the ridge.',
    start: 97.54,
    duration: 4.32,
  },
  pilot: { speaker: 'Jo', text: 'I see you. I’m coming in.', start: 102.06, duration: 2.46 },
  light: {
    speaker: 'Jo',
    text: 'Bring the dog. There’s room for both of you.',
    start: 104.72,
    duration: 3.579,
  },
} as const

export type LineId = keyof typeof dialogue

export function caption(key: LineId) {
  const line = dialogue[key]
  return ('speaker' in line ? line.speaker : 'Mara') + ': ' + line.text
}

export const introCues = [
  { key: 'lake', start: 0.75 },
  { key: 'kite', start: 6.12 },
  { key: 'memory', start: 10.15 },
] as const
