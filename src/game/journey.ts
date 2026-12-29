export const chapters = [
  'Glacial Lake',
  'Timberline',
  'The Cut',
  'White Weather',
  'Relay Station',
  'Last Ridge',
] as const
export const chapterEnds = [10, 16, 22, 28, 34, 40] as const
export function chapterOf(stage: number) {
  return stage <= 10 ? 1 : stage <= 16 ? 2 : 3 + Math.floor((stage - 17) / 6)
}
export function originZ(chapter: number) {
  return chapter === 1 ? 0 : chapter === 2 ? -121 : -240 - (chapter - 3) * 180
}
const turns = [
  [0, 0],
  [-7, 14],
  [6, 30],
  [-3, 46],
  [7, 63],
  [-5, 80],
  [0, 99],
] as const
export function pointFor(stage: number) {
  if (stage === 26) return { x: -3.75, z: -467.3 }
  const [x, meters] = turns[((stage - 17) % 6) + 1]
  return { x, z: originZ(chapterOf(stage)) - meters }
}
export function zoneAt(z: number) {
  return Math.max(3, Math.min(6, 3 + Math.floor((-z - 205) / 180)))
}
export function rangeCenter(z: number) {
  const distance = Math.max(0, originZ(zoneAt(z)) - z)
  for (let i = 1; i < turns.length; i++) {
    const [x1, d1] = turns[i - 1],
      [x2, d2] = turns[i]
    if (distance <= d2) return x1 + ((x2 - x1) * (distance - d1)) / (d2 - d1)
  }
  return 0
}
export function rangeBounds(z: number): [number, number] {
  const width = [3, 6].includes(zoneAt(z)) ? 7.5 : 14
  const center = rangeCenter(z)
  return [center - width, center + width]
}
type Position = { x: number; z: number }
export function rangePosition(p: Position, stage: number) {
  const origin = originZ(chapterOf(stage))
  const z = Math.max(origin - 112, Math.min(origin + 5, p.z))
  const [lo, hi] = rangeBounds(z)
  return { x: Math.max(lo, Math.min(hi, p.x)), z }
}
export function rangeStep(p: Position, target: Position) {
  const dz = target.z - p.z
  if (Math.abs(dz) < 1) return target
  const turnsZ = turns.map(([, d]) => originZ(zoneAt(p.z)) - d)
  if (dz > 0) turnsZ.reverse()
  for (const z of turnsZ) {
    const t = (z - p.z) / dz
    if (t <= 0 || t >= 1) continue
    const [lo, hi] = rangeBounds(z)
    const x = p.x + t * (target.x - p.x)
    if (x < lo + 0.3 || x > hi - 0.3) return { x: rangeCenter(z), z }
  }
  return target
}
export type Conclusion = 'light' | 'coat' | 'silence'
export function newJourney() {
  return {
    rope: '' as '' | 'secure' | 'rush',
    bear: '' as '' | 'wait' | 'detour',
    aid: '' as '' | 'rescue' | 'leave',
    window: '' as '' | 'wait' | 'push',
    ending: '' as '' | Conclusion,
    medicine: '' as '' | 'dress' | 'carry',
    shelter: '' as '' | 'lined' | 'basic',
    trail: '' as '' | 'compass' | 'scent',
    frequency: '' as '' | 'valley' | 'ridge',
    signal: '' as '' | 'beacon' | 'smoke',
    bond: '' as '' | 'rest' | 'force',
    radio: '' as '' | 'pack' | 'offer',
    returning: false,
    battery: false,
    pouches: false,
    wound: false,
    stormTime: 0,
    firewood: 0,
    foodCache: 0,
    snare: false,
    bait: false,
    canvas: false,
    sheltered: false,
    ready: false,
    lastCamp: null as string | null,
  }
}
export type Journey = ReturnType<typeof newJourney>
export const laterActions = [
  ['Secure the descent', 'Inspect the anchor above the canyon.', 'Inspect anchor'],
  ['Traverse the ledge', 'Follow the handline across the scree.', 'Vault ledge'],
  ['Check for injuries', 'Stop beside the sheltered rock.', 'Check wounds'],
  ['Search the cache', 'Look for a field kit under the overhang.', 'Recover supplies'],
  ['Bear in the pass', 'Keep your distance. Choose a way past.', 'Watch bear'],
  ['Camp under the bluff', 'Find the fire ring beneath the rock.', 'Rest at the bluff'],
  ['Find the lost trail', 'Have Kite check the scarf for a scent.', 'Track scent'],
  ['Salvage the pack', 'Find canvas tangled in the snow.', 'Free canvas'],
  ['Make a windbreak', 'Choose a shelter before the cold sets in.', 'Build shelter'],
  ['Relight the coals', 'Get a fire going in the lee of the shelter.', 'Warm up'],
  ['Navigate the whiteout', 'Find the next survey marker.', 'Choose bearings'],
  ['Reach the refuge', 'Rest out of the wind.', 'Shelter overnight'],
  ['Restore station power', 'Retrieve a charged battery at the outbuilding.', 'Take battery'],
  ['Investigate the sled', 'Someone is calling out from the snow.', 'Speak to Eli'],
  ['Reach the aid locker', 'Decide whether to bring supplies back to Eli.', 'Open aid locker'],
  ['Tune the radio', 'Listen to both fragments of the distress call.', 'Tune receiver'],
  ['Find the ranger', 'Ask Ruth about the evacuation route.', 'Speak to Ruth'],
  ['Check the weather mast', 'Make camp near the last working transmitter.', 'Read weather log'],
  ['Read the clouds', 'Decide when to start the final climb.', 'Choose window'],
  ['Ascend the rock face', 'Use the fixed line at the steepest pitch.', 'Climb rope'],
  ['Check the harness', 'Check Kite before the last push.', 'Check harness'],
  ['Recover the signal kit', 'Reach the cache below the summit.', 'Unpack flares'],
  ['Signal the pilot', 'Use what you have to mark the landing site.', 'Send signal'],
  ['Reach the landing site', 'Stay close to Kite and reach the pilot.', 'Meet pilot'],
] as const
