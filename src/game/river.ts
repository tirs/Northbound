import type { Point } from './expedition.ts'
import { bridgeX, fordX, riverZ } from '../world/timber.ts'

export type Crossing = 'bridge' | 'ford'
export type WolfResponse = 'guard' | 'retreat'

export const berries = { x: -9, z: -132 }
export const sign = { x: 0, z: -143 }
export const wolfTrail = { x: 0, z: -172 }
export const wolfLookAt = { x: -1.4, z: -177.34 }
export const cairn = { x: -6, z: -193 }

const crossings = {
  bridge: { center: bridgeX, radius: 1.3 },
  ford: { center: fordX, radius: 2.2 },
}
const near = riverZ + 4.3
const far = riverZ - 4.3

type Trail = { stage: number; route: Crossing | '' }

export function crossingPoint(route: Crossing | '', bank: 'near' | 'far') {
  return { x: crossings[route || 'bridge'].center, z: bank === 'near' ? -148 : -160 }
}

export function onFarBank(p: Point) {
  return p.z <= far
}

export function inChannel(p: Point) {
  return p.z < near && p.z > far
}

function northernLimit(stage: number) {
  if (stage < 14) return near
  if (stage === 14) return -162
  if (stage === 15) return -174
  return -205
}

export function onTrail(p: Point, trail: Trail) {
  if (Math.abs(p.x) > 30 || p.z < northernLimit(trail.stage) || p.z > -118) return false
  if (!inChannel(p)) return true
  if (!trail.route) return false
  const { center, radius } = crossings[trail.route]
  return Math.abs(p.x - center) <= radius + 1e-6
}

// Characters approaching the water stop on the bank. Once inside the chosen corridor,
// lateral motion stops at its edge without snapping the character to either shore.
export function trailPosition(p: Point, trail: Trail, from?: Point): Point {
  const x = Math.min(30, Math.max(-30, p.x))
  const z = Math.min(-118, Math.max(northernLimit(trail.stage), p.z))
  if (!inChannel({ x, z }) || !trail.route) return { x, z }
  const { center, radius } = crossings[trail.route]
  if (Math.abs(x - center) <= radius) return { x, z }
  if (from && inChannel(from)) {
    return { x: Math.min(center + radius, Math.max(center - radius, x)), z }
  }
  return { x, z: (from?.z ?? z) > (near + far) / 2 ? near : far }
}

// Direct travel is safe if the segment stays inside the corridor at both channel edges.
export function directTrail(a: Point, b: Point, trail: Trail) {
  if (Math.min(a.z, b.z) >= near || Math.max(a.z, b.z) <= far) return true
  if (!trail.route || trail.stage < 14) return false
  const { center, radius } = crossings[trail.route]
  const inside = (z: number) => {
    const t = a.z === b.z ? 0 : Math.min(1, Math.max(0, (z - a.z) / (b.z - a.z)))
    return Math.abs(a.x + (b.x - a.x) * t - center) <= radius + 1e-6
  }
  return inside(near) && inside(far)
}

export function trailStep(from: Point, goal: Point, trail: Trail) {
  if (directTrail(from, goal, trail)) return goal
  const north = goal.z < from.z
  const entry = north ? near : far
  const exit = north ? far : near
  const center = crossings[trail.route || 'bridge'].center
  if (inChannel(from) || (Math.abs(from.z - entry) < 0.01 && Math.abs(from.x - center) < 0.15))
    return { x: center, z: exit }
  return { x: center, z: entry }
}
