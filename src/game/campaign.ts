import type { Checkpoint } from './expedition.ts'
import {
  chapterOf,
  chapterEnds,
  newJourney,
  originZ,
  pointFor,
  rangePosition,
  type Conclusion,
} from './journey.ts'
import { packAction, withinCapacity } from '../rpg/survival.ts'
import type { LineId } from './dialogue.ts'

export const outcomes = {
  light: {
    title: 'Station Light',
    body: 'The runway lamps come on below the wing. Kite is asleep against Mara’s knee. At the station, a dispatcher takes their names off the missing list.',
  },
  coat: {
    title: 'Borrowed Coat',
    body: 'The medic straps Mara into the litter. Eli wraps Kite in her coat and sits with him through the flight. Three mornings later, a familiar paw pushes open her hospital door.',
  },
  silence: {
    title: 'White Silence',
    body: 'The marker disappears in blowing snow. Mara calls off the crossing. She and Kite dig in together, with the ridge still between them and the plane.',
  },
}
type Choice = [id: string, label: string, detail: string]
type Decision = { title: string; body: string; choices: Choice[] }
export function decision(s: Checkpoint): Decision | null {
  const j = s.journey
  const r = s.rpg
  switch (s.stage) {
    case 17:
      return {
        title: 'The handline',
        body: 'The anchors are sound. The shelf between them is shedding stone.',
        choices: [
          ['secure', 'Clip in together', 'Use the rope to protect Kite. Crossing slowly costs warmth.'],
          [
            'rush',
            'Cross before the wind rises',
            'Save time. A slip on the loose rock could injure Mara.',
          ],
        ],
      }
    case 19:
      return {
        title: 'Field medicine',
        body:
          r.injury === 'none'
            ? 'The line held. A scrape on Mara’s glove is the only damage.'
            : 'Mara has a ' + r.injury + ' injury. Check your supplies before going farther.',
        choices: [
          [
            'dress',
            'Stop for a check',
            r.injury === 'none'
              ? 'Rest with Kite and settle his nerves.'
              : 'Use a suitable splint or dressing if available. Rest costs some warmth.',
          ],
          ['carry', 'Keep moving', 'Save the supplies. Untreated injuries matter on the final climb.'],
        ],
      }
    case 21:
      return {
        title: 'Bear in the pass',
        body: 'A bear is feeding near the trail. Kite goes still. The track opens onto a wide snowfield below you.',
        choices: [
          [
            'wait',
            'Wait in cover',
            'Give the bear time to move away. Crouching or using Comfort first keeps Kite steady.',
          ],
          [
            'detour',
            'Take the lower trail',
            'Lose stamina circling the feeding ground. Keep your distance.',
          ],
        ],
      }
    case 25:
      return {
        title: 'A break in the wind',
        body: 'An old survey frame is still standing. Kite noses his way beneath it.',
        choices: [
          [
            'lined',
            'Line the shelter',
            'Fit the salvaged canvas to the frame. Recover warmth and stay dry.',
          ],
          [
            'basic',
            'Raise a quick screen',
            'Keep the canvas for a future rescue. This shelter offers less protection.',
          ],
        ],
      }
    case 27:
      return {
        title: 'The marker',
        body: 'A strip of orange tape points into the drift. The compass needle settles a little farther west.',
        choices: [
          [
            'scent',
            'Follow Kite’s scent trail',
            r.skills.tracking || r.focus >= 60
              ? 'Kite has a strong scent. Trust him to lead.'
              : 'Kite is struggling with the wind. The search will take longer.',
          ],
          [
            'compass',
            'Take a bearing',
            r.skills.navigation
              ? 'Navigation reveals a sheltered traverse.'
              : 'Take the exposed line. The wind will cost warmth.',
          ],
        ],
      }
    case 30:
      return {
        title: 'Eli Mercer',
        body: '“I rolled the sled. My ankle’s gone. There’s a splint in the locker, past the tower. Can you get me inside?”',
        choices: [
          [
            'rescue',
            '“I’ll come back for you.”',
            'Fetch the medical kit and return to the sled. Helping Eli gives Kite another handler if you are hurt.',
          ],
          [
            'leave',
            '“I’ll call it in from the radio.”',
            'Go straight to the station. Eli will have to wait for a second crew.',
          ],
        ],
      }
    case 32:
      return {
        title: 'Two broken signals',
        body: 'The receiver clicks to life. A ground crew is calling for the missing surveyor. A second voice breaks through from a plane above the ridge.',
        choices: [
          [
            'valley',
            'Ground team · Channel 3',
            j.aid === 'rescue'
              ? 'Confirm Eli is safe. The team will guide you to supplies.'
              : 'Send the sled coordinates. The ground crew will search for Eli.',
          ],
          [
            'ridge',
            'Pilot · Channel 7',
            'Get a direct approach bearing. The pilot can home in on a beacon.',
          ],
        ],
      }
    case 33:
      return {
        title: 'Ranger Ruth Vale',
        body:
          j.aid === 'rescue'
            ? '“Eli told me what you did. I’ve got one more dry bag. If that dog can carry it, take it.”'
            : '“There’s a team heading to the sled. I’ve got one more dry bag. If that dog can carry it, take it.”',
        choices: [
          [
            'pack',
            '“We could use that bag.”',
            'Fit harness pouches for extra provisions. Kite will carry the load.',
          ],
          [
            'offer',
            '“Save it for your crew.”',
            'Travel light. Ruth treats Mara’s wounds before leaving.',
          ],
        ],
      }
    case 35:
      return {
        title: 'A narrow window',
        body: 'An orange flag flickers at the saddle. The aircraft is circling on the other side of the weather.',
        choices: [
          [
            'wait',
            'Wait for a break',
            'Let the squall pass. The wait costs food but makes the climb safer.',
          ],
          [
            'push',
            'Climb through the gusts',
            'Risk a fall on the fixed line. A rescued companion can help if you are hurt.',
          ],
        ],
      }
    case 37:
      return {
        title: 'Ice in the harness',
        body: 'Kite keeps stopping to bite at an iced buckle. The radio crackles. The aircraft is close.',
        choices: [
          [
            'rest',
            'Clear the buckle',
            'Stop for Kite. Restore his strength and trust at the cost of warmth.',
          ],
          ['force', 'Press on', 'Save time but risk losing Kite’s trust and hurting his paw.'],
        ],
      }
    case 39:
      return {
        title: 'Mark the ridge',
        body: 'The plane is turning into the pass. The pilot needs a mark on the snow.',
        choices: [
          [
            'beacon',
            'Key the rescue beacon',
            j.frequency === 'ridge'
              ? 'The pilot has your bearing. Use the battery.'
              : 'The ground channel will have to relay your position. Waiting costs warmth.',
          ],
          [
            'smoke',
            'Light a signal fire',
            j.firewood
              ? 'Burn the fuel to restore ' + (21 + 8 * (j.firewood - 1)) + ' warmth.'
              : 'Use the flare kit. The smoke is visible but gives little warmth.',
          ],
        ],
      }
    default:
      return null
  }
}
export function journeyTarget(s: Checkpoint) {
  return pointFor(s.stage === 31 && s.journey.returning ? 30 : s.stage)
}
export function atRefuge(s: Checkpoint) {
  if (s.stage < 17) return false
  if (s.journey.ready || s.journey.ending) return true
  const near = (n: number) => Math.hypot(s.mara.x - pointFor(n).x, s.mara.z - pointFor(n).z) < 4.6
  return (
    (s.stage === 22 && near(22)) ||
    (s.stage >= 26 && s.stage <= 28 && near(26)) ||
    (s.stage === 28 && near(28)) ||
    (s.stage >= 33 && s.stage <= 34 && (near(33) || near(34))) ||
    (s.stage === 40 && near(39))
  )
}
export function newZone(s: Checkpoint) {
  const next = structuredClone(s)
  const stage = s.stage + 1
  const z = originZ(chapterOf(stage))
  Object.assign(next, {
    stage,
    mara: { x: 0, z },
    dog: { x: 1.4, z },
    yaw: 0,
    heading: 0,
    dogHeading: 0,
    command: 'Heel',
    energy: 100,
    warmth: Math.max(s.warmth, 88),
    wet: 0,
    comfort: 0,
  })
  next.journey.ready = false
  next.journey.stormTime = 0
  next.rpg.kiteStamina = 100
  next.rpg.hunger = Math.max(16, next.rpg.hunger - 14)
  // A ridge retry restores the unmodified supplies and decisions from the previous night.
  if (stage === 35)
    next.journey.lastCamp = JSON.stringify({ ...s, journey: { ...s.journey, lastCamp: null } })
  return next
}
export function checkJourney(s: Checkpoint) {
  const j = s.journey,
    n = s.stage
  if (!j || typeof j !== 'object' || Object.keys(j).length !== Object.keys(newJourney()).length)
    return false
  const chosen = (key: string, after: number, a: string, b: string) =>
    n > after ? key === a || key === b : key === ''
  if (
    !chosen(j.rope, 17, 'secure', 'rush') ||
    !chosen(j.medicine, 19, 'dress', 'carry') ||
    !chosen(j.bear, 21, 'wait', 'detour') ||
    !chosen(j.shelter, 25, 'lined', 'basic') ||
    !chosen(j.trail, 27, 'compass', 'scent') ||
    !chosen(j.aid, 30, 'rescue', 'leave') ||
    !chosen(j.frequency, 32, 'valley', 'ridge') ||
    !chosen(j.radio, 33, 'offer', 'pack') ||
    !chosen(j.window, 35, 'wait', 'push') ||
    !chosen(j.bond, 37, 'force', 'rest') ||
    !chosen(j.signal, 39, 'smoke', 'beacon')
  )
    return false
  if (
    !['', 'light', 'coat', 'silence'].includes(j.ending) ||
    (j.ending && n < 35) ||
    (j.ending === 'coat' && j.aid !== 'rescue') ||
    (j.ending && j.ending !== 'silence' && n !== 40)
  )
    return false
  if (n >= 35 ? typeof j.lastCamp !== 'string' || j.lastCamp.length > 12000 : j.lastCamp !== null)
    return false
  if (
    ![j.snare, j.bait, j.battery, j.pouches, j.wound, j.canvas, j.sheltered, j.returning, j.ready].every(
      (x) => typeof x === 'boolean',
    )
  )
    return false
  if (
    (j.bait && (j.snare || !s.rpg.pack.branch)) ||
    ((j.bait || j.snare) && (n < 22 || n > 34)) ||
    (j.firewood > 0 && (n < 21 || j.signal === 'smoke')) ||
    (j.firewood === 0 && n >= 21 && j.signal !== 'smoke') ||
    (j.returning && (n !== 31 || j.aid !== 'rescue')) ||
    j.battery !== (n >= 30 && j.signal !== 'beacon') ||
    j.pouches !== (j.radio === 'pack') ||
    j.sheltered !== n >= 26 ||
    (j.ready && ![22, 28, 34].includes(n))
  )
    return false
  if (
    !Number.isFinite(j.stormTime) ||
    j.stormTime < 0 ||
    ![j.foodCache, j.firewood].every((v) => Number.isInteger(v) && v >= 0 && v <= 3)
  )
    return false
  if (n < 17) return Object.entries(newJourney()).every(([k, v]) => j[k as keyof typeof j] === v)
  return [s.mara, s.dog].every((p) => {
    const allowed = rangePosition(p, n)
    return allowed.x === p.x && allowed.z === p.z
  })
}
export function resolveEnding(s: Checkpoint): Conclusion {
  const j = s.journey,
    r = s.rpg
  if (
    s.warmth < 12 ||
    s.trust + 3 * r.skills.handling < 50 ||
    r.health < 24 ||
    r.kiteHealth < 28 ||
    r.fear > 92
  )
    return 'silence'
  if (r.injury !== 'none' || r.health < 56 || r.kiteHealth < 48 || s.trust < 60)
    return j.aid === 'rescue' ? 'coat' : 'silence'
  return 'light'
}
const cap = (v: number) => Math.min(100, Math.max(0, v))
export function challenge(s: Checkpoint, id: string, crouched: boolean) {
  const j = s.journey,
    r = s.rpg
  const result: { text: string; line?: LineId; repeat?: boolean } = { text: '' }
  function find(key: 'gauze' | 'ration') {
    if (r.pack[key] >= 2) return false
    r.pack[key]++
    if (withinCapacity(s)) return true
    r.pack[key]--
    return false
  }
  function chill(amount: number) {
    s.warmth = Math.max(1, s.warmth - amount)
  }
  function restore(amount: number) {
    s.warmth = cap(s.warmth + amount)
  }
  switch (s.stage) {
    case 17:
      j.rope = id === 'secure' ? 'secure' : 'rush'
      if (j.rope === 'secure') {
        chill(5)
        s.trust = cap(s.trust + 4)
        result.text = 'Both harnesses clipped to the line.'
      } else result.text = 'Move carefully. The shelf is breaking away.'
      break
    case 18:
      if (j.rope === 'rush') {
        r.injury = 'arm'
        j.wound = true
        r.health = Math.max(1, r.health - 20)
        result.text = 'A loose slab hit Mara’s arm.'
      } else {
        s.energy = cap(s.energy - 15)
        result.text = 'The handline held.'
      }
      break
    case 19:
      j.medicine = id === 'dress' ? 'dress' : 'carry'
      if (id === 'dress') {
        chill(4)
        if (r.injury !== 'none')
          result.text = packAction(s, r.pack.splint && r.injury !== 'ribs' ? 'brace' : 'bandage', false)
        else {
          r.fear = cap(r.fear - 10)
          result.text = 'No fresh injuries. Kite settles.'
        }
      } else result.text = 'Supplies conserved.'
      break
    case 20:
      j.firewood = 1
      result.text = find('gauze')
        ? 'A spare dressing and dry wood.'
        : 'Dry wood recovered. No room for another dressing.'
      find('ration')
      break
    case 21:
      j.bear = id === 'wait' ? 'wait' : 'detour'
      if (id === 'wait') {
        chill(7)
        r.fear = cap(r.fear + (crouched || s.comfort > 0 ? -12 : 12))
      } else {
        s.energy = cap(s.energy - 33)
        r.kiteStamina = cap(r.kiteStamina - 18)
        chill(3)
      }
      result.line = 'safe'
      result.text = 'The pass is clear.'
      break
    case 22:
      result.text = 'Under the bluff, the wind drops.'
      break
    case 23:
      s.command = 'Track'
      r.focus = cap(r.focus + 12 + 4 * r.skills.tracking)
      result.line = 'track'
      result.text = 'Kite has the scent. Follow him through the drift.'
      break
    case 24:
      j.canvas = true
      result.text = 'Salvaged canvas. Find a windbreak.'
      break
    case 25:
      j.shelter = id === 'lined' ? 'lined' : 'basic'
      j.sheltered = true
      j.canvas = id !== 'lined'
      restore(id === 'lined' ? 25 : 9)
      s.wet = 0
      result.text =
        id === 'lined'
          ? 'The lined shelter keeps out the snow.'
          : 'A quick screen takes the edge off the wind.'
      break
    case 26:
      restore(36)
      r.fear = cap(r.fear - 17)
      result.line = 'fire'
      result.text = 'Mara warms her hands over the coals.'
      break
    case 27:
      j.trail = id === 'scent' ? 'scent' : 'compass'
      if (id === 'scent') {
        s.command = 'Track'
        chill(r.skills.tracking || r.focus >= 60 ? 2 : 13)
        s.trust = cap(s.trust + 4)
      } else {
        chill(r.skills.navigation ? 3 : 12)
        s.command = 'Heel'
      }
      result.text = 'The last flags lead to a refuge.'
      break
    case 28:
      result.text = 'Shelter at the edge of the pass.'
      break
    case 29:
      j.battery = true
      result.text = 'The battery fits the rescue transmitter.'
      break
    case 30:
      j.aid = id === 'rescue' ? 'rescue' : 'leave'
      if (id === 'rescue') result.line = 'paw'
      result.text =
        id === 'rescue'
          ? 'Eli is waiting at the sled. Bring the splint back.'
          : 'Send Eli’s position from the relay.'
      break
    case 31:
      if (j.aid === 'rescue' && !j.returning) {
        j.returning = true
        result.repeat = true
        result.text = 'Return to the sled with the splint.'
      } else if (j.returning) {
        j.returning = false
        chill(j.canvas ? 2 : 7)
        j.canvas = false
        r.morale = cap(r.morale + 18)
        s.trust = cap(s.trust + 7)
        result.line = 'rescue'
        result.text = 'Eli is safe. He can help with Kite on the ridge.'
      } else
        result.text = find('gauze')
          ? 'One spare dressing recovered.'
          : 'The airway is clear. Find the radio.'
      break
    case 32:
      j.frequency = id === 'ridge' ? 'ridge' : 'valley'
      if (id === 'valley') {
        find('ration')
        find('gauze')
      }
      result.line = 'radio'
      result.text =
        id === 'valley'
          ? 'Dispatch: “Ground crew on the way. Check the supply bin.”'
          : 'Channel 7 connected.'
      break
    case 33:
      j.radio = id === 'pack' ? 'pack' : 'offer'
      if (id === 'pack') {
        j.pouches = true
        find('ration')
        find('gauze')
        r.kiteStamina = cap(r.kiteStamina - 8)
      } else {
        r.health = cap(r.health + 32)
        r.injury = 'none'
      }
      result.text = id === 'pack' ? 'Rescue pouches fitted.' : 'Ruth checks Mara’s injuries.'
      break
    case 34:
      result.line = 'weather'
      result.text = 'Weather log recovered.'
      break
    case 35:
      j.window = id === 'wait' ? 'wait' : 'push'
      if (id === 'wait') {
        r.hunger = cap(r.hunger + 14)
        r.fear = cap(r.fear - 8)
        restore(8)
      }
      result.text = id === 'wait' ? 'A break in the cloud. Move now.' : 'The wind climbs with you.'
      break
    case 36:
      s.energy = cap(s.energy - 33)
      if (j.window === 'push') {
        r.injury = 'ribs'
        j.wound = true
        r.health = Math.max(1, r.health - 29)
        chill(12)
        result.text = 'A gust drove Mara into the rock. Check her ribs.'
      } else result.text = 'Both of you are above the rock face.'
      break
    case 37:
      j.bond = id === 'rest' ? 'rest' : 'force'
      if (id === 'rest') {
        chill(4)
        s.trust = cap(s.trust + 7)
        r.kiteStamina = cap(r.kiteStamina + 34)
        r.kiteHealth = cap(r.kiteHealth + 7)
        result.line = 'bandage'
      } else {
        s.trust = cap(s.trust - 26)
        r.kiteHealth = Math.max(1, r.kiteHealth - 18)
        r.fear = cap(r.fear + 20)
      }
      result.text = id === 'rest' ? 'Kite leans in. His harness is clear.' : 'Kite falls behind.'
      break
    case 38:
      result.text = 'Signal flares recovered. Choose a visible position.'
      break
    case 39:
      j.signal = id === 'beacon' ? 'beacon' : 'smoke'
      if (id === 'beacon') {
        j.battery = false
        chill(j.frequency === 'ridge' ? 1 : 12)
      } else {
        if (j.firewood) {
          restore(21 + 8 * (j.firewood - 1))
          j.firewood = 0
        } else restore(4)
      }
      result.line = 'pilot'
      result.text =
        id === 'beacon'
          ? 'Beacon transmitting. Head for the flat.'
          : 'Signal fire lit. Head for the flat.'
      break
    case 40:
      j.ending = resolveEnding(s)
      if (j.ending === 'light') result.line = 'light'
      result.text = outcomes[j.ending].title
      break
  }
  if (chapterEnds.includes(s.stage as (typeof chapterEnds)[number]) && s.stage < 40) {
    j.ready = true
  }
  return result
}
