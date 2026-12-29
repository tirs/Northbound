import { atRefuge, challenge, checkJourney, decision, journeyTarget, newZone } from './campaign.ts'
import { rangeHeight } from '../world/range.ts'
import {
  newJourney,
  laterActions,
  rangePosition,
  rangeStep,
  pointFor,
  chapterOf,
  originZ,
} from './journey.ts'
import { introCues, type LineId } from './dialogue.ts'
import {
  initialRpg,
  validRpg,
  withinCapacity,
  migrateRpg,
  updateSurvival,
  travelFactor,
  expeditionEvent,
} from '../rpg/survival.ts'
import { timberHeight } from '../world/timber.ts'
import {
  type Crossing,
  type WolfResponse,
  berries,
  sign,
  wolfTrail,
  wolfLookAt,
  cairn,
  crossingPoint,
  inChannel,
  onFarBank,
  onTrail,
  trailPosition,
  trailStep,
  directTrail,
} from './river.ts'
export type Point = { x: number; z: number }
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const bearing = (a: Point, b: Point) => Math.atan2(b.x - a.x, a.z - b.z)
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const forward = (p: Point, yaw: number, meters: number, side = 0) => ({
  x: p.x + Math.sin(yaw) * meters + Math.cos(yaw) * side,
  z: p.z - Math.cos(yaw) * meters + Math.sin(yaw) * side,
})
export const wreck = { x: -1, z: -13, yaw: -1.03 }
export const cargo = { x: 1.25, z: -9.2 }
export const medicine = { x: 16, z: -26 }
export const camp = { x: -14, z: -84 }
export const wood = [
  { x: -19, z: -63 },
  { x: 8, z: -70 },
  { x: -7, z: -76 },
]
export const ice = { x: 1, z: -45 }
export const radio = { x: 4, z: -16 }
export function shore(x: number, z: number) {
  return Math.min(
    1,
    Math.max(
      0,
      Math.max(Math.abs(x + 2) - 25, -z - 54, z - 11) +
        Math.sin(x * 0.22 + z * 0.18) * 2 +
        Math.sin(x * 0.65 - z * 0.2) * 0.54,
    ) / 9,
  )
}
export function height(x: number, z: number) {
  if (z <= -225) return rangeHeight(x, z)
  return z <= -100 ? timberHeight(x, z) : lakeHeight(x, z)
}
export function lakeHeight(x: number, z: number) {
  const edge = shore(x, z)
  const distanceFromLake = Math.max(0, Math.abs(x) - 32, -z - 93, z - 18)
  const ridge =
    Math.max(0, distanceFromLake - 11) *
    (0.15 + 0.11 * Math.sin(0.084 * x + 0.043 * z) + 0.071 * Math.cos(0.182 * z - 0.091 * x))
  return (
    ridge +
    edge * edge * (0.44 + 0.18 * Math.sin(x * 0.35 + z * 0.3) + 0.27 * Math.cos(z * 0.37 - x * 0.2)) +
    Math.min(4.5, Math.max(0, Math.abs(x) - 32, -z - 93, z - 18) * 0.15) *
      (0.67 + 0.25 * Math.sin(x * 0.117) * Math.cos(z * 0.104))
  )
}
export type Command = 'Heel' | 'Stay' | 'Scout' | 'Track' | 'Fetch' | 'Guard' | 'Comfort'
export const commands: Command[] = ['Heel', 'Scout', 'Track', 'Fetch', 'Stay', 'Guard', 'Comfort']
export const actions = [
  ['Check on Kite', 'Go to Kite and check his paw.', 'Check paw'],
  ['Recover the emergency kit', 'Look for the orange case by the wreck.', 'Open case'],
  ['Inspect the radio', 'Search the tail of the aircraft.', 'Check radio'],
  ['Find the medical pack', 'Give Kite the Track command to find its scent.', 'Track the pack'],
  ['Retrieve the medical pack', 'Follow Kite to the second case.', 'Take bandages'],
  ['Treat Kite', 'Call Kite close with Heel, then tend his paw.', 'Bandage paw'],
  ['Reach the treeline', 'Take the safe route around the dark ice.', 'Check the trees'],
  ['Gather dry wood', 'Collect two bundles. Kite can fetch one.', 'Take firewood'],
  ['Make camp', 'Pitch the emergency tarp at the windbreak.', 'Pitch shelter'],
  ['Start the fire', 'Use your striker and the two bundles.', 'Light fire'],
  ['Settle in', 'Warm up at the fire, then rest.', 'Rest until dawn'],
  ['Forage for food', 'Look for red berries under the spruce.', 'Gather berries'],
  ['Find the crossing', 'Read the trail sign overlooking the river.', 'Read sign'],
  ['Reach the river', 'Check the bank before crossing.', 'Check crossing'],
  ['Cross the river', 'Stay on the marked crossing with Kite.', 'Reach far bank'],
  ['Wolf on the trail', 'Keep Kite close and approach the bend.', 'Face the wolf'],
  ['Find the trail cairn', 'Follow the ridge to the cairn above the canyon.', 'Read cairn'],
  ...laterActions,
] as const
export const gate = { x: -10, z: -58 }
export const tent = { x: -14, z: -87.5 }
export const safe = (p: Point) => distance(p, ice) > 8.5
export type Mode = 'intro' | 'play' | 'ending' | 'collapsed'
export function initial() {
  return {
    version: 2,
    journey: newJourney(),
    rpg: initialRpg(),
    route: '' as Crossing | '',
    wolf: '' as WolfResponse | '',
    wolfSeen: false,
    complete: false,
    stage: 0,
    mara: { x: 0, z: 0 },
    dog: { x: 1.45, z: -1.25 },
    yaw: 0,
    heading: 0,
    dogHeading: -1.8,
    warmth: 94,
    energy: 100,
    trust: 42,
    wood: [] as number[],
    time: 0,
    wet: 0,
    bandaged: false,
    command: 'Heel' as Command,
    rest: 0,
    usedWrap: false,
    comfort: 0,
  }
}
export type Checkpoint = ReturnType<typeof initial>
function validProgress(s: Checkpoint) {
  const { pack, completed, remainingFruit } = s.rpg
  if (s.stage < 2 && (s.usedWrap || pack.ration || pack.cloth)) return false
  if (s.stage < 5 && pack.gauze) return false
  if (s.stage < 8 && pack.branch) return false
  if (s.stage < 10 && (pack.splint || pack.wrap)) return false
  if (s.stage < 12 && (pack.berries || remainingFruit)) return false
  const earliest = {
    paw: 1,
    kit: 2,
    track: 4,
    medicine: 5,
    bandage: 6,
    wood: 8,
    fire: 10,
    timber: 11,
    forage: 12,
    bridge: 15,
    ford: 15,
    wolf: 15,
    guard: 16,
    retreat: 16,
    cut: 16,
  }
  return completed.every((key) => {
    if (s.stage < earliest[key]) return false
    if (key === 'bridge' || key === 'ford') return s.route === key
    if (key === 'guard' || key === 'retreat') return s.wolf === key
    if (key === 'wolf') return s.wolfSeen
    if (key === 'cut') return s.complete
    return true
  })
}

export function valid(v: unknown): v is Checkpoint {
  if (!v || typeof v !== 'object') return false
  const s = v as Checkpoint
  return (
    s.version === 2 &&
    Number.isInteger(s.stage) &&
    s.stage >= 0 &&
    s.stage < actions.length &&
    [
      s.mara?.x,
      s.mara?.z,
      s.dog?.x,
      s.dog?.z,
      s.yaw,
      s.heading,
      s.dogHeading,
      s.warmth,
      s.energy,
      s.trust,
      s.time,
      s.wet,
      s.rest,
      s.comfort,
    ].every(Number.isFinite) &&
    typeof s.usedWrap === 'boolean' &&
    typeof s.bandaged === 'boolean' &&
    s.warmth > 0 &&
    s.warmth <= 100 &&
    s.energy >= 0 &&
    s.energy <= 100 &&
    s.trust >= 0 &&
    s.trust <= 100 &&
    s.rest >= 0 &&
    validRpg(s.rpg) &&
    (s.stage < 13 ? s.route === '' : s.route === 'bridge' || s.route === 'ford') &&
    (s.stage < 16 ? s.wolf === '' : s.wolf === 'guard' || s.wolf === 'retreat') &&
    typeof s.wolfSeen === 'boolean' &&
    (s.stage === 15 || s.wolfSeen === s.stage >= 16) &&
    typeof s.complete === 'boolean' &&
    (s.stage === 16 || s.complete === s.stage > 16) &&
    checkJourney(s) &&
    (s.stage < 35 || ridgeSnapshot(s) !== null) &&
    [s.dog, s.mara].every(
      (p) =>
        s.stage >= 17 ||
        (s.stage >= 11 ? onTrail(p, s) : Math.abs(p.x) <= 30.01 && p.z >= -92.01 && p.z <= 12.01),
    ) &&
    s.time >= 0 &&
    s.wet >= 0 &&
    s.wet <= 23 &&
    s.comfort >= 0 &&
    s.comfort <= 35 &&
    (s.stage >= 6 ? s.bandaged : !s.bandaged) &&
    Array.isArray(s.wood) &&
    new Set(s.wood).size === s.wood.length &&
    s.wood.length <= 2 &&
    (s.stage < 7 ? s.wood.length === 0 : s.stage === 7 ? s.wood.length < 2 : s.wood.length === 2) &&
    s.wood.every((i) => Number.isInteger(i) && i >= 0 && i < wood.length) &&
    withinCapacity(s) &&
    validProgress(s) &&
    commands.includes(s.command)
  )
}
function ridgeSnapshot(s: Checkpoint): Checkpoint | null {
  if (!s.journey.lastCamp) return null
  try {
    const old = JSON.parse(s.journey.lastCamp)
    return old?.stage === 34 &&
      old?.journey?.ready &&
      old.journey.lastCamp === null &&
      valid(old) &&
      old.journey.aid === s.journey.aid &&
      old.journey.rope === s.journey.rope
      ? old
      : null
  } catch {
    return null
  }
}
export function readCheckpoint(value: unknown): Checkpoint | null {
  if (
    value &&
    typeof value === 'object' &&
    'version' in value &&
    value.version === 2 &&
    !('journey' in value)
  ) {
    const prior = { ...value, journey: newJourney() }
    return valid(prior) && prior.stage <= 16 ? structuredClone(prior) : null
  }
  if (valid(value)) return structuredClone(value)
  if (!value || typeof value !== 'object') return null
  const legacy = value as Partial<Checkpoint>
  if (
    legacy.version !== 1 ||
    typeof legacy.stage !== 'number' ||
    !Number.isInteger(legacy.stage) ||
    legacy.stage < 0 ||
    legacy.stage > 10 ||
    'rpg' in legacy
  )
    return null
  const upgraded = {
    ...legacy,
    version: 2,
    journey: newJourney(),
    route: '',
    wolf: '',
    wolfSeen: false,
    complete: false,
    rpg: migrateRpg(legacy.stage),
  }
  return valid(upgraded) ? structuredClone(upgraded) : null
}

export function timberlineStart(previous?: Checkpoint): Checkpoint {
  const next = previous
    ? structuredClone(previous)
    : { ...initial(), rpg: migrateRpg(10), trust: 64, bandaged: true, wood: [0, 1] }
  Object.assign(next, {
    stage: 11,
    mara: { x: -5, z: -121 },
    dog: { x: -3.65, z: -121 },
    heading: 0,
    dogHeading: 0,
    yaw: 0,
    command: 'Heel',
    energy: 100,
    warmth: Math.max(88, next.warmth),
    wet: 0,
    comfort: 0,
  })
  expeditionEvent(next, 'timber')
  return next
}

type Hull = [number, number, number, number]
const clearance = 0.36
const thinIceRadius = 8.85
const shelterRadius = 1.85
const wreckHull: Hull[] = [
  [-1.08, 1.08, -5.78, 3.68],
  [0.8, 6.62, -1.36, 1.59],
  [-6.99, -0.8, -0.9, 1.59],
  [-2.07, 2.16, -5.44, -3.83],
].map(([l, r, a, b]) => [l - clearance, r + clearance, a - clearance, b + clearance])
const c = Math.cos(wreck.yaw),
  s = Math.sin(wreck.yaw)
function toPlane(p: Point): Point {
  return { x: (p.x - wreck.x) * c + (p.z - wreck.z) * s, z: -(p.x - wreck.x) * s + (p.z - wreck.z) * c }
}
function fromPlane(x: number, z: number): Point {
  return { x: wreck.x + x * c - z * s, z: wreck.z + x * s + z * c }
}
function inHull(p: Point) {
  return wreckHull.some(([l, r, a, b]) => p.x > l && p.x < r && p.z > a && p.z < b)
}
function outsideDisc(p: Point, center: Point, r: number) {
  const d = distance(p, center)
  if (d >= r) return p
  if (!d) return { x: center.x, z: center.z + r + 0.01 }
  const factor = (r + 0.01) / d
  return { x: center.x + (p.x - center.x) * factor, z: center.z + (p.z - center.z) * factor }
}
function constrain(p: Point, pitched: boolean, avoidIce: boolean): Point {
  let next = { x: clamp(p.x, -30, 30), z: clamp(p.z, -92, 12) }
  if (pitched) next = outsideDisc(next, tent, shelterRadius)
  if (avoidIce) next = outsideDisc(next, ice, thinIceRadius)
  if (distance(next, wreck) > 9) return next
  const local = toPlane(next)
  if (!inHull(local)) return next
  let nearest = Infinity
  // Project to the closest exposed edge of the complete airframe, even where boxes overlap.
  for (const [l, r, a, b] of wreckHull) {
    for (const x of [l - 0.01, r + 0.01, clamp(local.x, l - 0.01, r + 0.01)]) {
      for (const z of [a - 0.01, b + 0.01, clamp(local.z, a - 0.01, b + 0.01)]) {
        const d = distance(local, { x, z })
        if (d < nearest && !inHull({ x, z })) {
          nearest = d
          next = fromPlane(x, z)
        }
      }
    }
  }
  return next
}
function crossesHull(p: Point, q: Point, [l, r, a, b]: Hull) {
  const dx = q.x - p.x,
    dz = q.z - p.z
  if (
    Math.max(p.x, q.x) <= l ||
    Math.min(p.x, q.x) >= r ||
    Math.max(p.z, q.z) <= a ||
    Math.min(p.z, q.z) >= b
  )
    return false
  if (!dx || !dz) return true
  const x0 = (l - p.x) / dx,
    x1 = (r - p.x) / dx,
    z0 = (a - p.z) / dz,
    z1 = (b - p.z) / dz
  return Math.max(Math.min(x0, x1), Math.min(z0, z1)) < Math.min(Math.max(x0, x1), Math.max(z0, z1))
}
function touches(p: Point, q: Point, center: Point, r: number) {
  const dx = q.x - p.x,
    dz = q.z - p.z
  const t = clamp(((center.x - p.x) * dx + (center.z - p.z) * dz) / (dx * dx + dz * dz || 1))
  return Math.hypot(p.x + t * dx - center.x, p.z + t * dz - center.z) < r - 0.00001
}
function clearPath(p: Point, q: Point, pitched: boolean) {
  if (touches(p, q, ice, thinIceRadius) || (pitched && touches(p, q, tent, shelterRadius))) return false
  if (!touches(p, q, wreck, 9)) return true
  const a = toPlane(p),
    b = toPlane(q)
  return !wreckHull.some((box) => crossesHull(a, b, box))
}

// Visibility graphs keep each walk in continuous world space. Only the two moving endpoints
// need to be connected when the destination changes.
function network(pitched: boolean) {
  const points: Point[] = []
  for (const [l, r, a, b] of wreckHull) {
    for (const x of [l - 0.31, r + 0.31])
      for (const z of [a - 0.31, b + 0.31]) {
        if (!inHull({ x, z })) points.push(fromPlane(x, z))
      }
  }
  for (let i = 0; i < 16; i++) points.push(forward(ice, (i * Math.PI) / 8, 9.48))
  if (pitched) for (let i = 0; i < 10; i++) points.push(forward(tent, (i * Math.PI) / 5, 2.26))
  const costs = points.map((a) =>
    points.map((b) => (clearPath(a, b, pitched) ? distance(a, b) : Infinity)),
  )
  return { points, costs }
}
const beforeShelter = network(false),
  afterShelter = network(true)
function detour(start: Point, end: Point, pitched: boolean) {
  const { points, costs } = pitched ? afterShelter : beforeShelter
  const score = points.map((p) => (clearPath(p, end, pitched) ? distance(p, end) : Infinity))
  const next = points.map(() => -1),
    visited = points.map(() => false)
  let best = Infinity,
    first = -1
  for (let i = 0; i < points.length; i++) {
    let k = -1
    for (let j = 0; j < points.length; j++) {
      if (!visited[j] && (k < 0 || score[j] < score[k])) k = j
    }
    if (k < 0 || score[k] >= best) break
    visited[k] = true
    const total = distance(start, points[k]) + score[k]
    if (total < best && clearPath(start, points[k], pitched)) {
      best = total
      first = k
    }
    for (let j = 0; j < points.length; j++) {
      const via = score[k] + costs[k][j]
      if (via < score[j]) {
        score[j] = via
        next[j] = k
      }
    }
  }
  const path: Point[] = []
  while (first !== -1) {
    path.push(points[first])
    first = next[first]
  }
  return path
}

class Route {
  private waypoints: Point[] = []
  private end?: Point
  step(start: Point, goal: Point, pitched: boolean) {
    const escape = constrain(start, pitched, true)
    if (distance(escape, start) > 0.00001) return escape
    const end = constrain(goal, pitched, true)
    if (clearPath(start, end, pitched)) {
      this.end = undefined
      return end
    }
    if (
      !this.end ||
      distance(this.end, end) > 0.7 ||
      !this.waypoints.length ||
      !clearPath(start, this.waypoints[0], pitched) ||
      !clearPath(this.waypoints[this.waypoints.length - 1], end, pitched)
    ) {
      this.waypoints = detour(start, end, pitched)
      this.end = end
    }
    while (this.waypoints.length > 1 && clearPath(start, this.waypoints[1], pitched))
      this.waypoints.shift()
    return this.waypoints[0] ?? start
  }
}
export type Effect =
  | 'light'
  | 'coat'
  | 'silence'
  | 'find'
  | 'cold'
  | 'bark'
  | 'collect'
  | 'fire'
  | 'ice'
  | 'end'
  | 'foot'
  | 'whistle'
export class Expedition {
  private waiting = true
  private winded = false
  private path = new Route()
  private dogPath = new Route()
  private greetedAt = -1
  private returning = false
  state = initial()
  mode: Mode = 'intro'
  crouched = false
  elapsed = 0
  speed = 0
  dogSpeed = 0
  pitch = 0.039
  stride = 0
  bark = 0
  interaction: { stage: number; elapsed: number; pos: Point; from: number; woodIndex: number } | null =
    null
  walkCycle = 0
  dogCycle = 0
  lastWhistle = -Infinity
  get dogAction() {
    if (this.mode === 'play' && this.dogSpeed > 0.125) return this.dogSpeed > 1.06 ? 'Trot' : 'Walk'
    if (this.bark > 0) return 'Bark'
    return this.state.command === 'Track' ? 'Scent' : 'Idle'
  }
  tip = ''
  tipTime = 0
  flash = 0
  fire = 0
  fetchIndex = -1
  carrying = -1
  scoutPoint: Point | null = null
  goTo: Point | null = null
  onMove: (from: Point, to: Point, stage: number, manual: boolean) => Point = (_from, to) => to
  onChoice: (key: 'river' | 'wolf' | 'journey') => void = () => {}
  onLine: (key: LineId) => void = () => {}
  onEffect: (e: Effect) => void = () => {}
  onSave: (s: Checkpoint) => void = () => {}
  footprints: (Point & { yaw: number })[] = []
  get stage() {
    return this.state.stage
  }
  get target(): Point {
    const s = this.state
    if (s.stage >= 17) return journeyTarget(s)
    switch (s.stage) {
      case 0:
      case 5:
        return s.dog
      case 1:
        return cargo
      case 2:
        return radio
      case 3:
        return s.dog
      case 4:
        return medicine
      case 6:
        return gate
      case 7:
        return wood[this.nearestWood()] ?? camp
      case 8:
      case 9:
      case 10:
        return camp
      case 11:
        return berries
      case 12:
        return sign
      case 13:
        return crossingPoint(s.route, 'near')
      case 14:
        return crossingPoint(s.route, 'far')
      case 15:
        return wolfTrail
      case 16:
        return cairn
      default:
        return camp
    }
  }
  nearestWood() {
    const s = this.state
    return (
      [0, 1, 2]
        .filter((i) => !s.wood.includes(i) && i !== this.carrying && i !== this.fetchIndex)
        .sort((a, b) => distance(wood[a], s.mara) - distance(wood[b], s.mara))[0] ?? -1
    )
  }
  get range() {
    return distance(this.state.mara, this.target)
  }
  get reach() {
    if (this.stage === 6) return 4.5
    if (this.stage === 13 || this.stage === 14) return 1.2
    if (this.stage >= 11) return 1.8
    if (this.stage === 3) return Infinity
    if ([1, 4, 7, 8, 9].includes(this.stage)) return 1.24
    return 2.6
  }
  private clear(a: Point, b: Point) {
    if (this.stage >= 17) return true
    return this.stage >= 11 ? directTrail(a, b, this.state) : clearPath(a, b, this.stage >= 9)
  }
  canReach() {
    return this.stage === 3 || (this.range <= this.reach && this.clear(this.state.mara, this.target))
  }
  get isLit() {
    return this.stage === 10
  }
  get hint() {
    if (this.stage === 31 && this.state.journey.returning)
      return 'Bring the medical kit back to Eli at the sled.'
    if (this.stage === 24 && this.state.command === 'Track')
      return 'Stay close to Kite. He has the scent.'
    if (this.stage === 40 && this.state.rpg.injury !== 'none')
      return 'Stop for first aid before you reach the plane.'

    if (this.stage === 13)
      return this.state.route === 'bridge'
        ? 'Head west to the spruce bridge.'
        : 'Head east to the shallows.'
    if (this.stage === 14)
      return this.state.route === 'bridge'
        ? 'Walk along the logs to the far bank.'
        : 'Follow the stones through the shallows.'
    if (this.stage === 15 && this.state.wolfSeen)
      return 'Keep your distance. Decide how to pass the wolf.'
    return this.stage === 7
      ? this.state.wood.length + ' / 2 bundles. Collect or ask Kite to Fetch.'
      : actions[this.stage][1]
  }
  get label() {
    return actions[this.stage][0]
  }
  say(text: string, seconds = 4) {
    this.tip = text
    this.tipTime = seconds
  }
  save() {
    this.onSave(structuredClone(this.state))
  }
  start(s?: Checkpoint) {
    Object.assign(this, new Expedition(), {
      onEffect: this.onEffect,
      onSave: this.onSave,
      onLine: this.onLine,
      onMove: this.onMove,
      onChoice: this.onChoice,
    })
    const restored = readCheckpoint(s)
    if (restored) {
      this.state = restored
      this.mode = 'play'
      this.fire = this.isLit ? 1 : 0
      this.returning = true
      if (['Fetch', 'Scout', 'Track'].includes(restored.command))
        this.state.command =
          [4, 24, 28].includes(restored.stage) && restored.command === 'Track' ? 'Track' : 'Heel'
      if (restored.journey.ready || restored.journey.ending) {
        this.mode = 'ending'
        this.returning = false
      }
    }
  }
  play() {
    this.mode = 'play'
    this.elapsed = 0
    this.save()
  }
  enterTimberline() {
    if (this.mode !== 'ending' || this.stage !== 10) return
    this.start(timberlineStart(this.state))
    this.returning = false
    this.onLine('timber')
    this.save()
  }
  continueTrail() {
    if (this.mode !== 'ending') return
    const s = this.state
    if (!(s.stage === 16 && s.complete) && !s.journey.ready) return
    if (![16, 22, 28, 34].includes(s.stage)) return
    if (s.stage === 34 && s.journey.bait && s.rpg.pack.branch && !s.journey.snare) {
      // This is the last night a prepared snare can be used.
      s.journey.bait = false
      s.rpg.pack.branch--
      s.journey.snare = true
    }
    if (s.journey.snare) {
      s.journey.snare = false
      s.journey.foodCache = Math.min(3, s.journey.foodCache + 1)
    }
    this.start(newZone(s))
    this.returning = false
    this.say(actions[this.stage][1])
    this.save()
  }
  retryRidge() {
    if (this.mode !== 'ending' || !this.state.journey.ending) return
    const campSave = ridgeSnapshot(this.state)
    if (!campSave) return
    this.start(newZone(campSave))
    this.save()
  }
  private greet() {
    if (this.greetedAt === this.stage || (this.stage !== 30 && this.stage !== 33)) return
    this.greetedAt = this.stage
    this.onLine(this.stage === 30 ? 'eli' : 'ruth')
  }
  respond(id: string) {
    const s = this.state
    if (s.stage < 17 || this.mode !== 'play' || !this.canReach()) return
    const prompt = decision(s)
    if (prompt ? !prompt.choices.some((o) => o[0] === id) : id !== 'act') return
    const stage = s.stage
    this.goTo = null
    this.speed = 0
    this.returning = false
    if (![21, 30, 33, 40].includes(stage)) {
      this.interaction = { stage, elapsed: 0, pos: { ...this.target }, from: s.heading, woodIndex: -1 }
    }
    s.command = 'Heel'
    const result = challenge(s, id, this.crouched)
    if (stage === 23 || stage === 21) {
      this.bark = 0.8
      this.onEffect(stage === 23 ? 'bark' : 'find')
    }
    if (stage === 26 || (stage === 39 && id === 'smoke')) this.onEffect('fire')
    if (stage === 39 && id === 'beacon') this.onEffect('find')
    if (result.line) this.onLine(result.line)
    if (stage === 32 && id === 'ridge') this.onLine('joRadio')
    this.say(result.text, 5)
    if (s.journey.ready || s.journey.ending) {
      this.mode = 'ending'
      this.elapsed = 0
      this.onEffect(s.journey.ending || 'end')
    } else {
      if (!result.repeat) s.stage++
      if (![21, 23, 26, 39].includes(stage)) this.onEffect('collect')
    }
    this.save()
  }
  chooseRoute(choice: Crossing) {
    if (this.mode !== 'play' || this.stage !== 12 || !this.canReach()) return
    if (choice !== 'bridge' && choice !== 'ford') return
    this.state.route = choice
    this.advance(choice === 'bridge' ? 'Follow the west bank.' : 'Follow the east bank.')
    this.onLine(choice)
  }
  private encounter() {
    const s = this.state
    if (s.wolfSeen) return
    s.wolfSeen = true
    s.command = 'Heel'
    this.bark = 1
    this.onEffect('bark')
    this.say(expeditionEvent(s, 'wolf'))
    this.onLine('wolf')
  }
  faceWolf(choice: WolfResponse) {
    if (this.mode !== 'play' || this.stage !== 15 || !this.canReach()) return
    if (choice !== 'guard' && choice !== 'retreat') return
    this.encounter()
    this.state.wolf = choice
    if (choice === 'guard') {
      this.bark = 1
      this.onEffect('bark')
    }
    this.state.command = 'Heel'
    this.advance(expeditionEvent(this.state, choice))
    this.onLine('safe')
  }
  private story(
    key:
      | 'paw'
      | 'kit'
      | 'radio'
      | 'medicine'
      | 'bandage'
      | 'branches'
      | 'wood'
      | 'tarp'
      | 'fire'
      | 'forage',
  ) {
    this.returning = false
    this.advance(
      key === 'radio' || key === 'branches' || key === 'tarp' ? '' : expeditionEvent(this.state, key),
    )
    this.onLine(key)
  }
  private advance(text: string) {
    this.state.stage++
    this.goTo = null
    this.say(text)
    this.onEffect('collect')
    this.save()
  }
  collect(i: number) {
    if (this.mode !== 'play' || i !== this.nearestWood() || !this.canReach()) return
    this.awardWood(i)
  }
  private awardWood(i: number) {
    const s = this.state
    if (this.stage !== 7 || !Number.isInteger(i) || i < 0 || i >= wood.length || s.wood.includes(i))
      return
    s.wood.push(i)
    if (s.wood.length === 2) {
      this.carrying = -1
      this.fetchIndex = -1
      s.command = 'Heel'
      this.story('wood')
    } else {
      this.onEffect('collect')
      this.say('Dry spruce collected. One more bundle.')
      this.onLine('kindling')
      this.save()
    }
  }
  interact() {
    if (this.mode !== 'play') return
    if (!this.canReach()) {
      this.guide()
      return
    }
    const s = this.state
    if (s.stage >= 17) {
      this.greet()
      if (decision(s)) this.onChoice('journey')
      else this.respond('act')
      return
    }
    if ([0, 1, 2, 4, 5, 7, 8, 9, 11, 13].includes(this.stage)) {
      this.interaction = {
        stage: this.stage,
        elapsed: 0,
        pos: { ...this.target },
        from: s.heading,
        woodIndex: this.nearestWood(),
      }
      this.speed = 0
      this.goTo = null
    }
    switch (this.stage) {
      case 0:
        this.onEffect('bark')
        s.trust = Math.min(100, s.trust + 5)
        this.bark = 1
        this.story('paw')
        break
      case 1:
        this.story('kit')
        break
      case 2:
        this.story('radio')
        break
      case 3:
        this.command('Track')
        break
      case 4:
        s.command = 'Heel'
        this.story('medicine')
        break
      case 5:
        s.trust = Math.min(100, s.trust + 17)
        s.bandaged = true
        this.story('bandage')
        break
      case 6:
        this.story('branches')
        break
      case 7:
        this.collect(this.nearestWood())
        break
      case 8:
        this.story('tarp')
        break
      case 9:
        s.command = 'Heel'
        this.onEffect('fire')
        this.story('fire')
        break
      case 10:
        if (s.warmth < 65) {
          this.say('Stay by the fire until warmth reaches 65%.')
          return
        }
        this.mode = 'ending'
        this.elapsed = 0
        this.onEffect('end')
        this.onLine('dawn')
        this.save()
        break
      case 11:
        this.story('forage')
        break
      case 12:
        this.onChoice('river')
        break
      case 13:
        s.command = 'Heel'
        this.advance('Cross with Kite at your side.')
        break
      case 14:
        if (!s.route) return
        if (!onFarBank(s.dog)) {
          s.command = 'Heel'
          this.say('Kite is coming. Wait for him to reach the bank.')
          return
        }
        this.advance(expeditionEvent(s, s.route))
        this.onLine('across')
        break
      case 15:
        this.encounter()
        this.onChoice('wolf')
        break
      case 16:
        if (!s.complete) {
          this.say(expeditionEvent(s, 'cut'))
          s.complete = true
        }
        this.mode = 'ending'
        this.elapsed = 0
        this.onEffect('end')
        this.onLine('cut')
        this.save()
        break
    }
  }
  guide() {
    if (this.mode !== 'play') return
    this.goTo = this.canReach() ? null : { ...this.target }
    this.state.yaw = bearing(this.state.mara, this.stage === 15 && !this.goTo ? wolfLookAt : this.target)
    this.pitch = 0.13
  }
  command(cmd: Command) {
    const s = this.state
    if (this.mode !== 'play') return
    if (cmd === 'Comfort' && s.comfort > 0) {
      this.say('Kite is calm. Give him a moment.')
      return
    }
    if (cmd === 'Fetch' && s.stage !== 7) {
      this.say(
        this.stage >= 11
          ? 'Kite can help you track the trail.'
          : 'Kite can fetch dry wood once you reach the trees.',
      )
      return
    }
    if (cmd === 'Fetch' && s.command === 'Fetch') {
      this.say('Kite is bringing back a bundle.')
      return
    }
    this.waiting = false
    if (this.carrying >= 0 && cmd !== 'Fetch') this.carrying = -1
    this.lastWhistle = s.time
    this.onEffect('whistle')
    this.fetchIndex = -1
    this.scoutPoint = null
    if (cmd === 'Track' && s.stage === 3) {
      s.command = 'Track'
      this.advance(expeditionEvent(s, 'track') || 'Kite has the scent. Follow him across the lake.')
      this.onLine('track')
      return
    }
    if (cmd === 'Fetch') {
      this.fetchIndex = this.nearestWood()
      this.say('Kite is bringing back a bundle.')
    } else if (cmd === 'Comfort') {
      if (distance(s.dog, s.mara) < 2.8 && this.clear(s.dog, s.mara)) {
        s.comfort = 35
        s.trust = clamp(s.trust + 6, 0, 100)
        s.energy = 100
        this.say(expeditionEvent(s, 'comfort') || 'Kite leans in. Trust improved.')
        this.bark = 0.9
      } else this.say('Kite is coming closer. Use Comfort again beside him.')
    } else if (cmd === 'Scout') {
      const ahead = forward(s.mara, s.yaw, 9)
      if (s.stage >= 17) {
        this.scoutPoint = rangePosition(ahead, s.stage)
        this.say('Kite examines the next stretch of trail.')
      } else if (s.stage >= 11) {
        this.scoutPoint = trailPosition(ahead, s)
        this.say(s.stage === 15 ? 'Kite stays alert for the wolf.' : 'Kite checks the forest trail.')
      } else if (touches(s.mara, ahead, ice, thinIceRadius)) {
        this.scoutPoint = { x: s.mara.x < ice.x ? -10 : 12, z: ice.z }
        this.say('Kite barks at the cracks and finds a way around.')
        this.bark = 1
        this.onEffect('bark')
      } else {
        this.scoutPoint = constrain(ahead, this.stage >= 9, true)
        this.say('Kite checks the way ahead.')
      }
    } else if (cmd === 'Track') {
      if ([0, 5].includes(s.stage)) {
        this.say('Kite returns to your side.')
        cmd = 'Heel'
      } else this.say('Kite is tracking the next objective.')
    } else this.say('Kite: ' + cmd + '.')
    s.command = cmd
  }
  wrapUp() {
    const s = this.state
    if (s.stage < 2 || s.usedWrap || this.mode !== 'play') {
      this.say('No blanket available.')
      return
    }
    if (inChannel(s.mara)) {
      this.say('Reach dry ground before using the blanket.')
      return
    }
    if (!safe(s.mara)) {
      this.say('Move off the thin ice before using the blanket.')
      return
    }
    s.warmth = clamp(s.warmth + 38, 0, 100)
    s.wet = 0
    s.usedWrap = true
    this.say('Blanket used. Warmth restored.')
    this.save()
  }
  update(dt: number, right = 0, front = 0, sprint = false) {
    if (!Number.isFinite(dt) || dt <= 0) return
    if (dt > 0.05) {
      const count = Math.ceil(dt / 0.05)
      for (let i = 0; i < count; i++) this.update(dt / count, right, front, sprint)
      return
    }
    this.elapsed += dt
    if (this.mode === 'intro') {
      for (const cue of introCues) {
        if (this.elapsed >= cue.start && this.elapsed - dt < cue.start) this.onLine(cue.key)
      }
      this.bark -= dt
      if (this.elapsed >= 9.42 && this.elapsed - dt < 9.42) {
        this.bark = 1
        this.onEffect('bark')
      }
      if (this.elapsed >= 17) this.play()
      return
    }
    if (this.mode !== 'play') return
    // Let the first frame compile the shaders before playing the checkpoint line.
    if (this.returning) {
      this.returning = false
      this.onLine('return')
    }
    const s = this.state,
      p = s.mara,
      d = s.dog
    s.time += dt
    s.comfort = Math.max(0, s.comfort - dt)
    this.tipTime -= dt
    this.bark -= dt
    this.flash = Math.max(0, this.flash - dt * 1.4)
    const moving = Math.hypot(front, right)
    if (moving > 0.01) this.goTo = null
    if (this.interaction) {
      this.interaction.elapsed += dt
      if (moving > 0.01 || this.goTo || this.interaction.elapsed > 2.2) this.interaction = null
    }
    let angle = s.yaw + Math.atan2(right, front)
    let amount = clamp(moving)
    const range = s.stage >= 17
    const timber = s.stage >= 11 && !range
    const pitched = s.stage >= 9 && !timber
    let waypoint: Point | null = null
    if (this.goTo) {
      this.goTo = { ...this.target }
      if (this.range <= this.reach - 0.12 && this.canReach()) {
        this.goTo = null
        this.speed = 0
        s.yaw = bearing(p, this.stage === 15 ? wolfLookAt : this.target)
      } else {
        waypoint = range
          ? rangeStep(p, this.goTo)
          : timber
            ? trailStep(p, this.goTo, s)
            : this.path.step(p, this.goTo, pitched)
        angle = bearing(p, waypoint)
        s.yaw += wrap(angle - s.yaw) * Math.min(1, dt * 2.6)
        amount = 1
      }
    }
    if (s.energy <= 2) this.winded = true
    if (s.energy >= 20) this.winded = false
    const crossing = timber && inChannel(p)
    const run = !this.crouched && sprint && !this.winded && amount > 0.1 && !crossing
    this.speed = mix(
      this.speed,
      (this.crouched ? 0.93 : run ? 3.85 : 1.57) * amount * (s.wet > 0 ? 0.78 : 1) * travelFactor(s),
      1 - Math.exp(-dt * 12),
    )
    if (amount > 0.02) s.heading += wrap(angle - s.heading) * (1 - Math.exp(-dt * 14))
    const travel = waypoint ? Math.min(this.speed * dt, distance(p, waypoint)) : this.speed * dt
    const proposed = forward(p, waypoint ? angle : s.heading, travel)
    const bounded = range
      ? rangePosition(proposed, s.stage)
      : timber
        ? trailPosition(proposed, s, p)
        : constrain(proposed, pitched, false)
    const next = this.onMove(p, bounded, s.stage, !waypoint)
    const step = distance(p, next)
    this.stride += step
    this.walkCycle += step / (this.speed > 2.4 ? 2.38 : 1.43)
    Object.assign(p, next)
    if (this.stride > 0.71) {
      this.stride = 0
      this.onEffect('foot')
      this.footprints.push({
        ...forward(p, s.heading, -0.15, Math.floor(this.walkCycle * 2) % 2 ? 0.13 : -0.13),
        yaw: s.heading,
      })
      if (this.footprints.length > 26) this.footprints.shift()
    }
    s.energy = clamp(s.energy + (run ? -8 : 5) * dt, 0, 100)
    const onIce = !safe(p)
    if (onIce && s.wet <= 0) {
      this.onEffect('ice')
      this.say(expeditionEvent(s, 'ice') || 'Ice gave way. Move to the white snow and use your blanket.')
      s.wet = 23
      s.warmth = Math.max(1, s.warmth - 19)
      this.flash = 1
    }
    if (crossing && s.route === 'ford') s.wet = Math.max(3, s.wet)
    else if (!onIce) s.wet = Math.max(0, s.wet - dt)
    const atCamp =
      (range && atRefuge(s)) ||
      (this.isLit && distance(p, camp) < 5) ||
      (s.stage === 16 && this.canReach())
    if (range && !atCamp) {
      const exposed = chapterOf(s.stage) === 4
      const summit = chapterOf(s.stage) === 6
      if (summit || exposed) s.journey.stormTime += dt
      const loss = exposed
        ? s.stage <= 25
          ? 0.65
          : 0.28
        : summit
          ? s.journey.window === 'push'
            ? 0.58
            : 0.21
          : 0
      s.warmth = Math.max(0, s.warmth - loss * dt)
    }
    s.warmth = clamp(s.warmth + (atCamp ? 6.5 : s.wet > 0 ? -0.87 : run ? -0.15 : -0.265) * dt, 0, 100)
    if ((s.stage === 30 || s.stage === 33) && this.range <= 7) this.greet()
    if (s.stage === 15 && distance(p, wolfTrail) < 8.5) this.encounter()
    if (!updateSurvival(s, dt, run, atCamp) || s.warmth <= 0) {
      if (s.stage >= 35) {
        s.rpg.health = Math.max(1, s.rpg.health)
        s.warmth = Math.max(1, s.warmth)
        s.journey.ending = 'silence'
        this.goTo = null
        this.mode = 'ending'
        this.elapsed = 0
        this.save()
      } else this.mode = 'collapsed'
      this.onEffect(s.journey.ending || 'cold')
      return
    }
    if (this.isLit) this.fire = Math.min(1, this.fire + dt)
    if (this.stage === 6 && this.range <= this.reach) this.interact()
    const heel = s.command === 'Heel' && this.speed > 0.14 && !this.interaction
    let goal = forward(p, s.heading, heel ? 0.34 : -0.53, 1.32)
    if (s.stage === 14 && s.command === 'Heel' && this.canReach()) {
      // Heel normally rests behind Mara. At the crossing, bring Kite fully onto dry ground.
      const bank = this.target
      goal = { x: bank.x + (p.x < bank.x ? 0.95 : -0.95), z: bank.z }
    }
    if (this.interaction && [0, 5].includes(this.interaction.stage)) {
      goal = forward(p, bearing(p, this.interaction.pos), 0.93)
    }
    if (
      s.command === 'Stay' ||
      s.command === 'Guard' ||
      (s.stage === 0 && this.waiting && s.command === 'Heel')
    )
      goal = { ...d }
    if (s.command === 'Track' && ![0, 3, 5].includes(this.stage)) goal = this.target
    if (s.command === 'Scout' && this.scoutPoint) goal = this.scoutPoint
    if (s.command === 'Comfort') goal = forward(p, s.heading, 0.65, 0.75)
    if (s.command === 'Fetch' && this.fetchIndex >= 0 && this.carrying < 0) {
      goal = wood[this.fetchIndex]
      if (distance(d, goal) < 0.86) {
        this.carrying = this.fetchIndex
        this.bark = 0.9
        this.onEffect('bark')
      }
    }
    if (this.carrying >= 0 && distance(p, d) < 2.45 && clearPath(p, d, pitched)) {
      const i = this.carrying
      this.carrying = -1
      this.fetchIndex = -1
      s.trust = Math.min(100, s.trust + 4)
      s.command = 'Heel'
      this.awardWood(i)
      goal = p
    }
    if (distance(d, p) < 0.48 && distance(d, goal) < 0.39) goal = outsideDisc(d, p, 0.94)
    const dogGoal = range
      ? rangePosition(goal, s.stage)
      : timber
        ? trailPosition(goal, s)
        : constrain(goal, pitched, true)
    const point = range
      ? rangeStep(d, dogGoal)
      : timber
        ? trailStep(d, dogGoal, s)
        : this.dogPath.step(d, dogGoal, pitched)
    const dist = distance(d, point)
    const final = distance(point, dogGoal) < 0.001
    const rest = final && dist < (heel ? 0.0001 : 0.39)
    let heading = rest ? (s.command === 'Guard' ? s.heading : bearing(d, p)) : bearing(d, point)
    if (!rest && distance(d, p) < 1.12 && distance(point, p) > 0.55 && touches(d, point, p, 0.45)) {
      const side = wrap(heading - bearing(d, p)) >= 0 ? 1 : -1
      const margin = Math.asin(clamp(0.5 / Math.max(0.5, distance(d, p))))
      const alternate = bearing(d, p) + side * margin
      if (this.clear(d, forward(d, alternate, 0.35))) heading = alternate
    }
    if (!rest || distance(d, p) < 3)
      s.dogHeading += wrap(heading - s.dogHeading) * (1 - Math.exp(-dt * 8))
    const followSpeed = heel ? Math.max(0, this.speed * Math.cos(s.heading - heading)) : 0
    const speed = rest
      ? 0
      : Math.min(
          4.8,
          final ? dist * 1.7 + followSpeed : 4.8,
          heel || distance(d, dogGoal) > 6 ? 4.8 : 2.45,
        )
    // Slow down while turning and use actual paw travel to drive the stride.
    const turn = Math.max(0.045, Math.cos(wrap(heading - s.dogHeading)))
    const travelSpeed = mix(this.dogSpeed, speed * turn, 1 - Math.exp(-dt * 11))
    this.dogSpeed = 0
    if (!rest && dist > 0.00001) {
      const path = forward(d, heading, Math.min(dist, travelSpeed * dt))
      const adjusted = distance(path, p) < 0.48 ? outsideDisc(path, p, 0.48) : path
      const accepted = range
        ? rangePosition(adjusted, s.stage)
        : timber
          ? trailPosition(adjusted, s, d)
          : constrain(adjusted, pitched, true)
      const moved = distance(d, accepted)
      this.dogSpeed = moved / dt
      this.dogCycle += moved / (this.dogSpeed > 1.06 ? 1 : 0.505)
      Object.assign(d, accepted)
    }
    if (s.command === 'Guard' && distance(p, ice) < 12 && this.bark < -5) {
      this.say('Kite barks at the fractured ice.')
      this.bark = 1
      this.onEffect('bark')
    }
  }
}
