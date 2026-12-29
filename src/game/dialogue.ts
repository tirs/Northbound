export const voiceTrack = 'audio/mara.mp3'

// Offsets and lengths use seconds on the single decoded track.
export const dialogue = {
  lake: {
    text: 'I used to fly over that lake twice a week.',
    start: 0.14,
    duration: 4.9,
  },
  kite: {
    text: 'Kite always took the window seat.',
    start: 5.64,
    duration: 3.3,
  },
  memory: {
    text: 'What I remember most is how quiet it was.',
    start: 9.64,
    duration: 4.9,
  },
  paw: {
    text: 'He put his paw right in my hand.',
    start: 15.34,
    duration: 4.0,
  },
  kit: {
    text: 'Dad packed that bag every Sunday.',
    start: 20.04,
    duration: 4.0,
  },
  radio: {
    text: 'I could almost hear him asking where we were.',
    start: 24.84,
    duration: 4.2,
  },
  track: {
    text: 'Then Kite caught a scent.',
    start: 29.74,
    duration: 3.6,
  },
  medicine: {
    text: "He'd found it under a foot of snow.",
    start: 34.14,
    duration: 4.1,
  },
  bandage: {
    text: 'He held still the whole time.',
    start: 38.94,
    duration: 4.1,
  },
  branches: {
    text: 'I could smell the spruce again.',
    start: 43.84,
    duration: 3.7,
  },
  kindling: {
    text: 'My fingers were finally waking up.',
    start: 48.24,
    duration: 3.8,
  },
  wood: {
    text: 'Kite had already picked out our spot.',
    start: 52.84,
    duration: 4.1,
  },
  tarp: {
    text: 'He curled up on my side, as usual.',
    start: 57.64,
    duration: 4.3,
  },
  fire: {
    text: 'For the first time in hours, I could breathe.',
    start: 62.84,
    duration: 4.4,
  },
  dawn: {
    text: "By morning, I knew who'd rescued who.",
    start: 68.04,
    duration: 4.99,
  },
  return: {
    text: 'Kite was waiting for me, just like always.',
    start: 73.94,
    duration: 4.4,
  },
} as const

export type LineId = keyof typeof dialogue

export function caption(key: LineId) {
  return 'Mara: ' + dialogue[key].text
}

export const introCues = [
  { key: 'lake', start: 0.48 },
  { key: 'kite', start: 6.08 },
  { key: 'memory', start: 10.35 },
] as const
