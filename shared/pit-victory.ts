export const VICTORY_DURATION_MS = 14_000
export const VICTORY_KO_MS = 4_200
export const VICTORY_POSE_MS = 5_000
export const VICTORY_SECOND_POSE_MS = 9_400
export const VICTORY_TITLE_MS = 4_400
export const VICTORY_CARD_MS = 8_800
export const VICTORY_FIRE_MS = 4_250
export const VICTORY_FANFARE_MS = 3_000
export const VICTORY_FANFARE_CLIP_MS = 11_000
export const VICTORY_CHANT_MS = 8_800
export const VICTORY_CHANT_CLIP_MS = 3_600
export const VICTORY_MUSIC_LEVEL = .6
export const VICTORY_MUSIC_UNDER_CHANT = .24
export const CHANT_WORDS = ['RENT', 'IS', 'PAID!'] as const
const CHANT_STARTS = [250, 1900] as const
const CHANT_ROUND_MS = 1_350
const CHANT_SYLLABLES = [0, 430, 850] as const
const CHANT_PUNCH_MS = 280

export function chantBeat(ageMs: number): { lit: number; punch: number } | null {
  const t = ageMs - VICTORY_CHANT_MS
  if (t < 0 || ageMs >= VICTORY_DURATION_MS) return null
  let start = -1
  for (const at of CHANT_STARTS) if (t >= at) start = at
  if (start < 0) return { lit: 0, punch: 0 }
  if (start === CHANT_STARTS[CHANT_STARTS.length - 1] && t - start >= CHANT_ROUND_MS) return null
  const local = t - start
  const paid = CHANT_SYLLABLES[2]
  return {
    lit: CHANT_SYLLABLES.filter(offset => local >= offset).length,
    punch: local >= paid ? Math.max(0, 1 - (local - paid) / CHANT_PUNCH_MS) : 0
  }
}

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
  const depth = (3.6 - 1.25 * close) * (1 - .07 * (chantBeat(frame.ageMs)?.punch ?? 0))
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

export const VICTORY_SLAMS = [
  { key: 'title', at: 4_400, hold: 1_500 },
  { key: 'level', at: 5_900, hold: 1_400 },
  { key: 'time', at: 7_300, hold: 1_300 },
  { key: 'hits', at: 8_600, hold: 1_300 },
  { key: 'next', at: 9_900, hold: 2_600 }
] as const
export type VictorySlamKey = typeof VICTORY_SLAMS[number]['key']
export const SLAM_IN_MS = 140
export const SLAM_OUT_MS = 320

export function slamCurve(sinceMs: number, holdMs: number): { alpha: number; scale: number } {
  if (sinceMs < 0 || sinceMs >= holdMs) return { alpha: 0, scale: 1 }
  const landing = Math.max(0, 1 - sinceMs / SLAM_IN_MS)
  return { alpha: Math.max(0, Math.min(1, (sinceMs + 20) / 60, (holdMs - sinceMs) / SLAM_OUT_MS)), scale: 1 + 1.25 * landing * landing }
}

export function victorySlam(ageMs: number): { key: VictorySlamKey; index: number; alpha: number; scale: number } | null {
  for (let index = 0; index < VICTORY_SLAMS.length; index += 1) {
    const slam = VICTORY_SLAMS[index]!
    const since = ageMs - slam.at
    if (since >= 0 && since < slam.hold) return { key: slam.key, index, ...slamCurve(since, slam.hold) }
  }
  return null
}
