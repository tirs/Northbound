import type { Journey } from '../game/journey.ts'
import { berries } from '../game/river.ts'

const skills = {
  tracking: ['Tracking', 'Hold scent longer and find extra fruit with Kite.'],
  medicine: ['Field medicine', 'Heal more with gauze. Rank one also treats leg injuries.'],
  navigation: ['Navigation', 'Read the ford and conserve energy on the bridge.'],
  handling: ['Handling', 'Settle Kite faster and help him stand his ground.'],
  forage: ['Forage', 'Pick more berries and get more from each handful.'],
} as const

const supplies = {
  ration: ['Trail ration', 300],
  berries: ['Berries', 200],
  gauze: ['Spare dressing', 100],
  cloth: ['Canvas strip', 100],
  branch: ['Split spruce', 300],
  splint: ['Spruce splint', 400],
  wrap: ['Waterproof gaiters', 200],
} as const

const gear = {
  knife: ['Knife', 300],
  map: ['Trail map', 100],
  rope: ['Climbing rope', 2000],
  fire: ['Fire kit', 400],
  tarp: ['Shelter tarp', 1200],
  blanket: ['Emergency blanket', 200],
  dressing: ['Paw dressing', 100],
  bundle: ['Dry spruce bundle', 1000],
} as const

const maxGrams = 8000
const skillNames = Object.keys(skills) as Skill[]
const supplyNames = Object.keys(supplies) as Supply[]
const injuries = ['none', 'arm', 'leg', 'ribs'] as const
const attributes = ['health', 'hunger', 'morale', 'kiteHealth', 'kiteStamina', 'fear', 'focus'] as const

type Skill = keyof typeof skills
type Supply = keyof typeof supplies
type Injury = (typeof injuries)[number]
type AdventureEvent = 'ice' | 'comfort' | Milestone

const milestones = [
  'paw',
  'kit',
  'track',
  'medicine',
  'bandage',
  'wood',
  'fire',
  'timber',
  'forage',
  'bridge',
  'ford',
  'wolf',
  'guard',
  'retreat',
  'cut',
] as const
type Milestone = (typeof milestones)[number]
const awards = new Set<Milestone>([
  'paw',
  'track',
  'bandage',
  'fire',
  'forage',
  'guard',
  'retreat',
  'cut',
])

export function initialRpg() {
  return {
    health: 100,
    hunger: 22,
    morale: 64,
    injury: 'none' as Injury,
    kiteHealth: 76,
    kiteStamina: 92,
    fear: 26,
    focus: 78,
    marks: 0,
    skills: { tracking: 0, medicine: 0, navigation: 0, handling: 0, forage: 0 },
    pack: { ration: 0, berries: 0, gauze: 0, cloth: 0, branch: 0, splint: 0, wrap: 0 },
    remainingFruit: 0,
    completed: [] as Milestone[],
  }
}

export type Survival = ReturnType<typeof initialRpg>
type Player = {
  journey?: Journey
  rpg: Survival
  stage: number
  warmth: number
  energy: number
  trust: number
  wet: number
  command: string
  usedWrap: boolean
  wood: number[]
  mara: { x: number; z: number }
}

const limit = (value: number) => Math.max(0, Math.min(100, value))
const whole = (value: number, max: number) => Number.isInteger(value) && value >= 0 && value <= max

export function validRpg(value: unknown): value is Survival {
  if (!value || typeof value !== 'object') return false
  const r = value as Survival
  if (
    !attributes.every((key) => Number.isFinite(r[key]) && r[key] >= 0 && r[key] <= 100) ||
    !r.health ||
    !r.kiteHealth ||
    !injuries.includes(r.injury) ||
    !whole(r.remainingFruit, 12) ||
    !whole(r.marks, awards.size) ||
    !Array.isArray(r.completed) ||
    r.completed.length > milestones.length ||
    new Set(r.completed).size !== r.completed.length ||
    !r.completed.every((key) => milestones.includes(key)) ||
    (r.completed.includes('guard') && r.completed.includes('retreat')) ||
    (r.completed.includes('bridge') && r.completed.includes('ford')) ||
    !r.pack ||
    typeof r.pack !== 'object' ||
    Object.keys(r.pack).length !== supplyNames.length ||
    !r.skills ||
    typeof r.skills !== 'object' ||
    Object.keys(r.skills).length !== skillNames.length ||
    !skillNames.every((key) => whole(r.skills[key], 2)) ||
    !supplyNames.every((key) => whole(r.pack[key], key === 'berries' ? 12 : 2))
  )
    return false
  const spent = skillNames.reduce((sum, key) => sum + r.skills[key], 0)
  const earned = r.completed.filter((key) => awards.has(key)).length
  const cloth = r.pack.cloth + r.pack.splint + r.pack.wrap * 2
  const spruce = r.pack.branch + r.pack.splint
  const fruit = r.pack.berries + r.remainingFruit
  return (
    spent + r.marks === earned &&
    (r.completed.includes('kit') || (!r.pack.ration && !cloth)) &&
    (r.completed.includes('medicine') || !r.pack.gauze) &&
    fruit <= (r.completed.includes('forage') ? 12 : 0) &&
    cloth <= 2 &&
    spruce <= (r.completed.includes('wood') ? 2 : 0)
  )
}

// The emergency blanket and objective supplies have a single source of truth in the chapter state.
function gearCount(s: Player, key: keyof typeof gear) {
  if (key === 'knife') return 1
  if (s.stage < 2) return 0
  if (key === 'tarp') return s.stage === 9 || s.stage === 10 ? 0 : 1
  if (key === 'blanket') return s.usedWrap ? 0 : 1
  if (key === 'dressing') return s.stage === 5 ? 1 : 0
  if (key === 'bundle') return s.stage < 10 ? s.wood.length : 0
  return 1
}

const gearNames = Object.keys(gear) as (keyof typeof gear)[]

function packGrams(s: Player) {
  let weight = 0
  for (const key of gearNames) weight += gearCount(s, key) * gear[key][1]
  for (const key of supplyNames) weight += s.rpg.pack[key] * supplies[key][1]
  // The salvaged bundle rides on the sled. Extra kindling stays in Mara's pack.
  return weight + Math.max(0, (s.journey?.firewood ?? 0) - 1) * supplies.branch[1]
}

export function withinCapacity(s: Player) {
  return packGrams(s) <= maxGrams + (s.journey?.pouches ? 1000 : 0)
}

export function fordSafe(s: Player) {
  return s.rpg.skills.navigation > 0 || s.rpg.pack.wrap > 0
}

export function guardReady(s: Player) {
  const r = s.rpg
  const bonus = 8 * r.skills.handling
  return s.trust + bonus >= 70 && r.fear <= 58 + bonus && r.kiteStamina >= 20 && r.kiteHealth >= 55
}

function gather(s: Player, wanted: number) {
  const r = s.rpg
  const space = Math.max(0, Math.floor((maxGrams - packGrams(s)) / supplies.berries[1]))
  const count = Math.min(space, r.remainingFruit, wanted)
  r.remainingFruit -= count
  r.pack.berries += count
  return count
}

function wound(s: Player, injury: Injury, damage: number) {
  const r = s.rpg
  r.health = Math.max(1, r.health - damage)
  if (r.injury !== 'leg') r.injury = injury
  r.morale = limit(r.morale - 10)
}

export function expeditionEvent(s: Player, event: AdventureEvent): string {
  const r = s.rpg
  const bag = r.pack
  const skill = r.skills
  if (event !== 'ice' && event !== 'comfort') {
    if (r.completed.includes(event)) return ''
    if (
      (event === 'ford' || event === 'bridge') &&
      r.completed.includes(event === 'ford' ? 'bridge' : 'ford')
    )
      return ''
    if (
      (event === 'guard' || event === 'retreat') &&
      r.completed.includes(event === 'guard' ? 'retreat' : 'guard')
    )
      return ''
    r.completed.push(event)
    if (awards.has(event)) r.marks++
  }
  switch (event) {
    case 'paw':
      r.fear = limit(r.fear - 6)
      return 'First trail mark earned. Open the pack to train a skill.'
    case 'kit':
      bag.ration = 2
      bag.cloth = 2
      return 'Two rations and two strips of canvas packed.'
    case 'track':
      r.focus = limit(r.focus + 4 * skill.tracking)
      r.kiteStamina = limit(r.kiteStamina - 8 + 3 * skill.tracking)
      return 'Kite has the scent. Trail mark earned.'
    case 'medicine':
      bag.gauze = 2
      return 'Two spare dressings packed.'
    case 'bandage':
      r.kiteHealth = limit(r.kiteHealth + 18 + 3 * skill.medicine)
      r.fear = limit(r.fear - 10)
      r.morale = limit(r.morale + 6)
      return 'Kite is walking easier. Trail mark earned.'
    case 'wood':
      bag.branch = 2
      return 'Two spruce offcuts set aside for crafting.'
    case 'fire':
      r.morale = limit(r.morale + 10)
      return 'Camp ready. Craft supplies in the field pack.'
    case 'ice':
      wound(s, r.injury === 'ribs' ? 'arm' : 'ribs', 12)
      r.fear = limit(r.fear + 12)
      return 'Ice gave way. Reach firm snow and check your pack.'
    case 'comfort':
      r.fear = limit(r.fear - 22 - 4 * skill.handling)
      r.kiteStamina = limit(r.kiteStamina + 14)
      r.focus = limit(r.focus + 10)
      r.morale = limit(r.morale + 6)
      return 'Kite relaxes and recovers stamina.'
    case 'timber':
      r.kiteStamina = 100
      r.focus = limit(r.focus + 16)
      r.health = limit(r.health + 10)
      r.hunger = limit(r.hunger + 24)
      r.fear = limit(r.fear - 12)
      r.morale = limit(r.morale + 6)
      s.energy = 100
      s.wet = 0
      return 'After the night on the lake, check your rations.'
    case 'forage': {
      r.remainingFruit = 7 + skill.forage * 2 + (r.focus >= 82 ? 1 : 0)
      const count = gather(s, 2 + skill.forage)
      return count
        ? 'Packed ' +
            count +
            (count === 1 ? ' portion.' : ' portions.') +
            ' Gather more here from the pack.'
        : 'Pack full. Make room to collect fruit here.'
    }
    case 'bridge':
      s.energy = limit(s.energy - 30 + 8 * skill.navigation)
      r.kiteStamina = limit(r.kiteStamina - 22 + 4 * skill.navigation)
      r.fear = limit(r.fear + 4)
      return 'Across dry. The climb took stamina.'
    case 'ford': {
      const protectedFeet = bag.wrap > 0
      const safe = fordSafe(s)
      s.wet = Math.max(s.wet, protectedFeet ? 6 : 18 - 3 * skill.navigation)
      s.warmth = Math.max(1, s.warmth - (protectedFeet ? 6 : 12) + 2 * skill.navigation)
      r.fear = limit(r.fear + 16)
      if (!safe) wound(s, 'leg', 18)
      return safe ? 'Boots soaked. Find warmth.' : 'Twisted leg. Use a splint or field medicine.'
    }
    case 'wolf':
      r.fear = limit(r.fear + 36 - 5 * skill.handling)
      return 'Kite is uneasy. Comfort him or share a ration.'
    case 'guard': {
      const steady = guardReady(s)
      r.kiteStamina = limit(r.kiteStamina - 14)
      if (steady) {
        r.fear = limit(r.fear - 26)
        s.trust = limit(s.trust + 6)
        r.morale = limit(r.morale + 8)
        return 'Kite holds his ground. Trust improved.'
      }
      r.fear = limit(r.fear + 14)
      r.kiteHealth = Math.max(1, r.kiteHealth - 22)
      s.trust = limit(s.trust - 6)
      return 'Kite scraped his paw. Use a spare dressing.'
    }
    case 'retreat':
      s.warmth = Math.max(1, s.warmth - 9)
      s.energy = limit(s.energy - 18)
      r.fear = limit(r.fear - 18)
      return 'The wolf passed. The detour cost warmth and stamina.'
    case 'cut':
      r.morale = limit(r.morale + 8)
      return 'Trail mark earned at the cairn.'
  }
}

export function migrateRpg(stage: number): Survival {
  const rpg = initialRpg()
  const snapshot = {
    rpg,
    stage,
    warmth: 94,
    energy: 100,
    trust: 42,
    wet: 0,
    command: 'Heel',
    usedWrap: false,
    wood: [],
    mara: { x: 0, z: 0 },
  }
  const unlocked: [number, Milestone][] = [
    [1, 'paw'],
    [2, 'kit'],
    [4, 'track'],
    [5, 'medicine'],
    [6, 'bandage'],
    [8, 'wood'],
    [10, 'fire'],
    [11, 'timber'],
  ]
  for (const [level, event] of unlocked) {
    if (stage >= level) expeditionEvent(snapshot, event)
  }
  return rpg
}

export function travelFactor(s: Player) {
  const r = s.rpg
  const load = packGrams(s)
  const heavy = load > 7000 ? 0.92 : 1
  const injury = r.injury === 'leg' ? 0.76 : r.injury === 'arm' && load > 5000 ? 0.9 : 1
  const hungry = r.hunger > 70 ? 0.89 : 1
  return heavy * injury * hungry
}

export function updateSurvival(s: Player, dt: number, running: boolean, atCamp: boolean) {
  const r = s.rpg
  if (!Number.isFinite(dt) || dt <= 0) return r.health > 0
  const tracking = s.command === 'Track'
  const working = tracking || s.command === 'Fetch' || s.command === 'Scout'
  r.hunger = limit(r.hunger + dt * (running ? 0.23 : 0.11))
  r.kiteStamina = limit(r.kiteStamina + dt * (atCamp ? 6 : running ? -2 : working ? -0.6 : 0.25))
  r.focus = limit(
    r.focus + dt * (tracking ? -1.5 + r.skills.tracking * 0.5 : 0.07 + r.skills.tracking * 0.1),
  )
  const distressed = s.wet > 0 || s.warmth < 25 || r.hunger >= 80
  r.morale = limit(r.morale + dt * (atCamp ? 1.5 : distressed ? -0.5 : 0))
  r.fear = limit(r.fear - dt * (atCamp ? 2 : 0.045 * (1 + r.skills.handling)))
  if (running) {
    const strain = (r.injury === 'ribs' ? 3 : 0) + (r.morale < 35 ? 2 : 0)
    s.energy = limit(s.energy - dt * strain)
  }
  if (atCamp) {
    if (r.health < 65) r.health = Math.min(65, r.health + dt)
  } else {
    const harm = (r.hunger >= 99 ? 0.75 : 0) + (s.warmth < 12 ? 0.5 : 0)
    r.health = limit(r.health - dt * harm)
  }
  return r.health > 0
}

type Option = { id: string; label: string; detail: string; disabled: string }
type Intent = Option & { apply: () => string }

function choices(s: Player, atCamp: boolean) {
  const r = s.rpg
  const bag = r.pack
  const medicalRank = r.skills.medicine
  const options: Intent[] = []
  const add = (id: string, label: string, detail: string, disabled: string, apply: () => string) =>
    options.push({ id, label, detail, disabled, apply })
  const campOnly = atCamp ? '' : 'At camp only'
  const reserved = s.journey?.bait && bag.branch === 1 ? 'Last offcut reserved for snare' : ''
  const noFood = bag.ration ? '' : 'No rations'
  const noGauze = bag.gauze ? '' : 'No spare dressings'
  const full = r.hunger < 1 ? 'Already full' : ''

  add('ration', 'Eat a ration', 'Reduce hunger by 35 and restore stamina.', noFood || full, () => {
    bag.ration--
    r.hunger = limit(r.hunger - 35)
    s.energy = limit(s.energy + 20)
    return 'Ration eaten. Hunger reduced.'
  })

  if (s.stage >= 12 && s.stage <= 14 && r.remainingFruit > 0) {
    const nearby = Math.hypot(s.mara.x - berries.x, s.mara.z - berries.z) <= 2.4
    add(
      'gather',
      'Gather more berries',
      r.remainingFruit + (r.remainingFruit === 1 ? ' portion' : ' portions') + ' left on the shrub.',
      !nearby ? 'Return to the shrub' : packGrams(s) + supplies.berries[1] > maxGrams ? 'Pack full' : '',
      () => {
        const count = gather(s, 1 + r.skills.forage)
        return 'Packed ' + count + (count === 1 ? ' portion.' : ' portions.')
      },
    )
  }

  if (bag.berries > 0) {
    const nutrition = 12 + 4 * r.skills.forage
    add('berries', 'Eat berries', 'Reduce hunger by ' + nutrition + '.', full, () => {
      bag.berries--
      r.hunger = limit(r.hunger - nutrition)
      r.morale = limit(r.morale + 3)
      return 'One portion eaten.'
    })
  }

  add(
    'share',
    'Feed Kite',
    'One ration builds trust and settles Kite.',
    noFood || (s.trust >= 100 && r.kiteStamina >= 100 && r.fear === 0 ? 'Kite is rested' : ''),
    () => {
      bag.ration--
      s.trust = limit(s.trust + 8)
      r.kiteStamina = limit(r.kiteStamina + 30)
      r.fear = limit(r.fear - 18)
      return 'Kite settles down. Trust improved.'
    },
  )

  if (s.stage >= 5 || r.injury !== 'none' || r.health < 100) {
    const leg = r.injury === 'leg'
    const heal = 18 + medicalRank * 9
    add(
      'bandage',
      'Treat Mara',
      'One dressing restores up to ' + heal + ' health.',
      noGauze ||
        (leg && !medicalRank
          ? 'Needs a splint or Field medicine'
          : r.health >= 100 && r.injury === 'none'
            ? 'No injury'
            : ''),
      () => {
        bag.gauze--
        r.health = limit(r.health + heal)
        r.injury = 'none'
        return 'Mara treated. One dressing used.'
      },
    )
  }

  if (s.stage >= 6) {
    add(
      'paw',
      'Tend Kite',
      'One dressing restores health and eases fear.',
      noGauze || (r.kiteHealth >= 100 ? 'Kite is healthy' : ''),
      () => {
        bag.gauze--
        r.kiteHealth = limit(r.kiteHealth + 20 + 6 * medicalRank)
        r.fear = limit(r.fear - 10)
        return 'Kite treated. One dressing used.'
      },
    )
  }

  if (bag.splint || r.injury === 'leg' || r.injury === 'arm') {
    add(
      'brace',
      'Apply splint',
      'Support a hurt leg or arm.',
      !bag.splint ? 'No splint' : !['leg', 'arm'].includes(r.injury) ? 'No limb injury' : '',
      () => {
        bag.splint--
        r.injury = 'none'
        r.health = limit(r.health + 14)
        return 'Splint fitted. Normal movement restored.'
      },
    )
  }

  if (s.stage >= 8) {
    add(
      'splint',
      'Craft a splint',
      'One spruce offcut and one strip of canvas.',
      campOnly || reserved || (!bag.branch ? 'No spruce' : !bag.cloth ? 'No canvas' : ''),
      () => {
        bag.branch--
        bag.cloth--
        bag.splint++
        return 'Spruce splint packed.'
      },
    )
    if (s.stage < 15) {
      add(
        'wrap',
        'Make gaiters',
        'Two canvas strips protect your legs at the ford.',
        campOnly || (bag.wrap ? 'Already equipped' : bag.cloth < 2 ? 'Needs two canvas strips' : ''),
        () => {
          bag.cloth -= 2
          bag.wrap++
          return 'Waterproof gaiters equipped.'
        },
      )
    }
    add(
      'meal',
      'Cook a camp meal',
      'One ration restores warmth, health and morale.',
      campOnly ||
        noFood ||
        (full && r.health === 100 && s.warmth === 100 && r.morale === 100 ? full : ''),
      () => {
        bag.ration--
        s.warmth = limit(s.warmth + 22)
        r.hunger = limit(r.hunger - 55)
        r.health = limit(r.health + 10)
        r.morale = limit(r.morale + 15)
        return 'Warm meal eaten. Morale improved.'
      },
    )
    add(
      'dry',
      'Dry clothes',
      'Remove wetness and recover warmth.',
      campOnly || (!s.wet ? 'Already dry' : ''),
      () => {
        s.wet = 0
        s.warmth = limit(s.warmth + 12)
        return 'Dry clothes. Warmth restored.'
      },
    )
  }

  const j = s.journey
  if (j && s.stage >= 17) {
    if (j.foodCache)
      add(
        'stew',
        'Eat camp stew',
        'Warm up and reduce hunger.',
        full && s.warmth >= 100 ? 'Already warm and full' : '',
        () => {
          j.foodCache--
          r.hunger = limit(r.hunger - 42)
          s.warmth = limit(s.warmth + 16)
          return 'Camp stew eaten.'
        },
      )
    if (s.stage <= 34) {
      add(
        'bait',
        'Make bait',
        'Set aside one portion of berries or a ration for the snare.',
        campOnly ||
          (j.snare
            ? 'Snare already set'
            : j.bait
              ? 'Bait ready'
              : !bag.branch
                ? 'Needs split spruce'
                : !bag.berries && !bag.ration
                  ? 'Needs food'
                  : ''),
        () => {
          if (bag.berries) bag.berries--
          else bag.ration--
          j.bait = true
          return 'Bait packed.'
        },
      )
      add(
        'snare',
        'Set a snare',
        'Use bait and a spruce offcut to collect food overnight.',
        campOnly ||
          (j.snare
            ? 'Already set'
            : !j.bait
              ? 'Make bait first'
              : !bag.branch
                ? 'Needs split spruce'
                : ''),
        () => {
          bag.branch--
          j.bait = false
          j.snare = true
          return 'Snare set. Check the pack after camp.'
        },
      )
      add(
        'fuel',
        'Bundle kindling',
        'Each extra offcut adds 8 warmth to the summit signal fire.',
        campOnly ||
          reserved ||
          (!bag.branch ? 'Needs split spruce' : j.firewood >= 3 ? 'Bundle full' : ''),
        () => {
          bag.branch--
          j.firewood++
          return 'Signal fire fuel packed.'
        },
      )
    }
  }
  const training: Intent[] = skillNames.map((key) => {
    const rank = r.skills[key]
    const [name, detail] = skills[key]
    return {
      id: 'skill:' + key,
      label: name + ' ' + rank + '/2',
      detail,
      disabled: rank === 2 ? 'Mastered' : !r.marks ? 'Needs a trail mark' : '',
      apply() {
        r.marks--
        r.skills[key]++
        if (key === 'tracking') r.focus = limit(r.focus + 10)
        if (key === 'handling') r.fear = limit(r.fear - 8)
        return name + ' advanced to rank ' + r.skills[key] + '.'
      },
    }
  })
  return { options, training }
}

function describe({ id, label, detail, disabled }: Intent): Option {
  return { id, label, detail, disabled }
}

export function packView(s: Player, atCamp: boolean) {
  const items: { name: string; count: number; weight: number }[] = []
  function item([name, grams]: readonly [string, number], count: number) {
    if (count > 0) items.push({ name, count, weight: (grams * count) / 1000 })
  }
  for (const key of supplyNames) item(supplies[key], s.rpg.pack[key])
  for (const key of gearNames) item(gear[key], gearCount(s, key))
  const { options, training } = choices(s, atCamp)
  const j = s.journey
  if (j && s.stage >= 17) {
    if (j.battery) item(['Radio battery in transmitter', 0], 1)
    if (j.pouches) item(['Harness pouches on Kite', 0], 1)
    if (j.canvas) item(['Salvaged canvas on sled', 0], 1)
    if (j.bait) item(['Bait', 0], 1)
    if (j.snare) item(['Snare at camp', 0], 1)
    if (j.foodCache) item(['Camp stew', 0], j.foodCache)
    if (j.firewood) item(['Signal fire fuel', 0], 1)
    if (j.firewood > 1) item(['Extra kindling', supplies.branch[1]], j.firewood - 1)
    if (j.returning) item(['Eli’s medical splint', 0], 1)
  }
  return {
    weight: packGrams(s) / 1000,
    capacity: (maxGrams + (s.journey?.pouches ? 1000 : 0)) / 1000,
    items,
    actions: options.map(describe),
    skills: training.map(describe),
  }
}

// Re-evaluate all requirements on activation, including those changed since the menu opened.
export function packAction(s: Player, id: string, atCamp: boolean): string {
  const { options, training } = choices(s, atCamp)
  const intent = [...options, ...training].find((option) => option.id === id)
  if (!intent) return 'That action is no longer available.'
  return intent.disabled || intent.apply()
}
