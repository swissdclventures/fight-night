import type { ScrapKoStyle } from '@shared/scrap-fight'
import { CENTRE_X, CENTRE_Z, DECK_RADIUS_M, FIGHT_FLOOR_Y } from './layout'

export const FLOOR_COLLAPSE_EMOTE = 'emotes/pit_floor_collapse_emote.glb'
export const FALL_COLLAPSE_CONTACT_MS = 600

export interface FallMotion {
  x: number; y: number; z: number; dx: number; dz: number
  distance: number; height: number; initialLift: number; rise: number; pause: number; drop: number
  pitch: number; spin: number; roll: number; yaw: number
}

export function fallMotion(
  style: ScrapKoStyle,
  origin: { x: number; y: number; z: number },
  foe: { x: number; z: number },
  reach = 1
): FallMotion {
  const x = origin.x - foe.x
  const z = origin.z - foe.z
  const gap = Math.hypot(x, z)
  const dx = gap > .01 ? x / gap : 0
  const dz = gap > .01 ? z / gap : -1
  const spin = style === 'spin' || style === 'roll'
  const slam = style === 'slam' || style === 'fly_back'
  const side = dx < 0 ? -1 : 1
  const desired = (slam ? 3.2 : spin ? 2.5 : 1.15) * reach
  const y = FIGHT_FLOOR_Y
  let distance = desired
  while (distance > .05 && Math.hypot(origin.x + dx * distance - CENTRE_X, origin.z + dz * distance - CENTRE_Z) > DECK_RADIUS_M - .85) {
    distance = Math.max(0, distance - .25)
  }
  return {
    ...origin, y, dx, dz, distance,
    height: slam ? 1.05 : spin ? .66 : .09,
    initialLift: Math.max(0, origin.y - y),
    rise: slam ? 255 : spin ? 230 : 128,
    pause: slam ? 170 : spin ? 100 : 0,
    drop: slam ? 365 : spin ? 400 : 480,
    pitch: style === 'face_down' ? 90 : -90,
    spin: spin ? side * (style === 'spin' ? 200 : 70) : 0,
    roll: spin ? side * 85 : slam ? side * 9 : side * 22,
    yaw: Math.atan2(-dx, -dz) * 180 / Math.PI
  }
}

export function fallFrame(m: FallMotion, elapsed: number) {
  const ascend = Math.max(0, Math.min(1, elapsed / m.rise))
  const descend = Math.max(0, Math.min(1, (elapsed - m.rise - m.pause) / m.drop))
  const start = 1 - (1 - ascend) ** 2
  const landing = descend ** 2
  const progress = .62 * start + .38 * descend
  const rotation = .28 * start + .72 * descend
  return {
    x: m.x + m.dx * m.distance * progress,
    y: m.y + (m.initialLift + m.height * start) * (1 - landing),
    z: m.z + m.dz * m.distance * progress,
    pitch: m.pitch * rotation, yaw: m.yaw + m.spin * rotation, roll: m.roll * rotation,
    landed: descend === 1
  }
}
