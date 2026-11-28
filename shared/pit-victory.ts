export const VICTORY_DURATION_MS = 13_500
export const VICTORY_KO_MS = 2_300
export const VICTORY_POSE_MS = 3_100
export const VICTORY_SECOND_POSE_MS = 8_200
export const VICTORY_TITLE_MS = 2_500
export const VICTORY_CARD_MS = 7_400
export const VICTORY_FIRE_MS = 2_350

export type VictoryStyle = 0 | 1
export interface VictoryFrame { ageMs: number; style: VictoryStyle }

export const VICTORY_EMOTES: Record<VictoryStyle, string> = {
  0: 'emotes/pit_victory_call_emote.glb',
  1: 'emotes/pit_victory_salute_emote.glb'
}

type Point = { x: number; y: number; z: number }
const smooth = (amount: number): number => {
  const t = Math.max(0, Math.min(1, amount))
  return t * t * (3 - 2 * t)
}

export function winnerCamera(frame: VictoryFrame, player: Point, facing: number, ring: Point, boss: Point = ring) {
  const side = frame.style === 0 ? 1 : -1
  if (frame.ageMs < VICTORY_KO_MS) {
    const push = smooth(frame.ageMs / VICTORY_KO_MS)
    const dx = boss.x - player.x
    const dz = boss.z - player.z
    const gap = Math.hypot(dx, dz) || 1
    const depth = 3.1 - .9 * push
    const x = boss.x - dx / gap * .5 + -dz / gap * side * depth
    const z = boss.z - dz / gap * .5 + dx / gap * side * depth
    const y = ring.y + 1.15 - .55 * push
    const focusY = ring.y + .55 - .2 * push
    return {
      x, y, z,
      yaw: Math.atan2(boss.x - x, boss.z - z) * 180 / Math.PI,
      pitch: Math.atan2(y - focusY, depth) * 180 / Math.PI
    }
  }
  const age = frame.ageMs - VICTORY_KO_MS
  const turn = age / (VICTORY_DURATION_MS - VICTORY_KO_MS)
  const close = smooth(age / 4_200)
  const heading = facing + side * (.55 + turn * Math.PI * 2.15)
  const depth = 3.6 - 1.25 * close
  const x = player.x + Math.sin(heading) * depth
  const z = player.z + Math.cos(heading) * depth
  const y = ring.y + .75 + .55 * close
  const focusY = ring.y + 1.32
  return {
    x, y, z,
    yaw: Math.atan2(player.x - x, player.z - z) * 180 / Math.PI,
    pitch: Math.atan2(y - focusY, depth) * 180 / Math.PI
  }
}

export function victoryRank(seconds: number, drinks: number): string {
  if (seconds <= 75 && drinks === 0) return 'LANDLORD KILLER'
  if (seconds <= 120) return 'CHAMPION'
  return 'CONTENDER'
}
