import { SCRAP_KNOCKDOWN_RISE_MS } from './scrap-fight'

export const LAST_RESORT_OFFER_MS = 10_000
export const LAST_RESORT_HANDOFF_MS = 2_100
export const LAST_RESORT_MIN_TIME_MS = 8_000
export const LAST_RESORT_READY_MS = 560
export const LAST_RESORT_RUSH_MS = 5_800
export const LAST_RESORT_RETURN_RUSH_MS = 4_500
export const LAST_RESORT_REVEAL_MS = 260
export const LAST_RESORT_REPLY_MS = 6_200
export const LAST_RESORT_SHOTS = 7
export const RESORT_AIM_EMOTE = 'emotes/resort_aim_emote.glb'
const SHOT_COOLDOWN_MS = 300
const LANDLORD_ON_FLOOR_MS = 1_500

export type ResortTarget = 'landlord' | 'ally'
export type ResortResult = 'won' | 'time' | 'rush' | 'ally' | 'empty'

export interface Showdown {
  endsAt: number
  rushAt: number
  nextShotAt: number
  revealedAt: number | null
  shots: number
  landlordRiseAt: number | null
  landlordDefeated: boolean
  allyHit: boolean
  result: ResortResult | null
  closeCall: boolean
}

export interface LastResortFrame {
  phase: 'offer' | 'showdown'
  supporter: number
  rival: number
  shots: number
  allyRevealed: boolean
  allyHit: boolean
  result: ResortResult | null
  aim?: { player: Point; direction: Point }
  water?: WaterBurst
}

export interface WaterBurst { start: Point; end: Point; soaked: boolean }

export function canOfferLastResort(healthFraction: number, remainingMs: number): boolean {
  return remainingMs >= LAST_RESORT_MIN_TIME_MS + 700 && (healthFraction <= .4 || remainingMs <= 20_000)
}

export function beginShowdown(now: number, boutDeadline: number): Showdown {
  return {
    endsAt: boutDeadline,
    rushAt: now + LAST_RESORT_RUSH_MS,
    nextShotAt: now + LAST_RESORT_READY_MS,
    revealedAt: null,
    shots: 0,
    landlordRiseAt: null,
    landlordDefeated: false,
    allyHit: false,
    result: null,
    closeCall: false
  }
}

export function resortLandlordStage(state: Showdown, now: number): 'rush' | 'down' | 'rising' | 'back' | 'out' {
  if (state.landlordDefeated) return 'out'
  if (state.landlordRiseAt === null) return 'rush'
  if (now < state.landlordRiseAt) return 'down'
  if (now < state.landlordRiseAt + SCRAP_KNOCKDOWN_RISE_MS) return 'rising'
  return 'back'
}

export function advanceShowdown(state: Showdown, now: number): Showdown {
  if (state.result) return state
  if (now >= state.endsAt) return { ...state, result: 'time' }
  if (!state.landlordDefeated && now >= state.rushAt) return { ...state, result: 'rush' }
  if (!state.allyHit && state.revealedAt !== null && now >= state.revealedAt + LAST_RESORT_REPLY_MS) {
    return { ...state, result: 'ally' }
  }
  return state
}

export function showdownDeadline(state: Showdown, now: number): number {
  return Math.min(state.endsAt,
    state.landlordDefeated ? Infinity : state.rushAt,
    !state.allyHit && state.revealedAt !== null && now >= state.revealedAt
      ? state.revealedAt + LAST_RESORT_REPLY_MS : Infinity)
}

export function fireShowdown(state: Showdown, now: number, target: ResortTarget | null): Showdown {
  const live = advanceShowdown(state, now)
  if (live.result || now < live.nextShotAt) return live
  const shots = live.shots + 1
  const stage = resortLandlordStage(live, now)
  const knockedDown = target === 'landlord' && stage === 'rush'
  const landlordRiseAt = knockedDown ? now + LANDLORD_ON_FLOOR_MS : live.landlordRiseAt
  const landlordDefeated = live.landlordDefeated || (target === 'landlord' && stage === 'back')
  const allyHit = live.allyHit || (target === 'ally' && live.revealedAt !== null && now >= live.revealedAt)
  const won = landlordDefeated && allyHit
  return {
    ...live,
    shots,
    revealedAt: live.revealedAt ?? now + LAST_RESORT_REVEAL_MS,
    nextShotAt: now + SHOT_COOLDOWN_MS,
    rushAt: knockedDown ? now + LANDLORD_ON_FLOOR_MS + SCRAP_KNOCKDOWN_RISE_MS + LAST_RESORT_RETURN_RUSH_MS : live.rushAt,
    landlordRiseAt,
    landlordDefeated,
    allyHit,
    result: won ? 'won' : shots >= LAST_RESORT_SHOTS ? 'empty' : null,
    closeCall: won && (shots >= LAST_RESORT_SHOTS - 1 || showdownDeadline(live, now) - now < 1100)
  }
}

type Point = { x: number; y: number; z: number }
export function aimedResortTarget(
  origin: Point, direction: Point, targets: ReadonlyArray<Point & { role: ResortTarget }>, reach = .45
): ResortTarget | null {
  let aimed: ResortTarget | null = null
  let best = reach
  for (const target of targets) {
    const dx = target.x - origin.x
    const dy = target.y - origin.y
    const dz = target.z - origin.z
    const depth = dx * direction.x + dy * direction.y + dz * direction.z
    if (depth <= .2 || depth > 14) continue
    const offset = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - depth * depth))
    if (offset <= best) {
      aimed = target.role
      best = offset
    }
  }
  return aimed
}

export function resortResultText(result: ResortResult): string {
  switch (result) {
    case 'won': return 'BOTH SOAKED'
    case 'time': return "TIME'S UP"
    case 'rush': return 'THE LANDLORD GOT YOU'
    case 'ally': return 'HIS ALLY SOAKED YOU'
    case 'empty': return 'TANK EMPTY'
  }
}
