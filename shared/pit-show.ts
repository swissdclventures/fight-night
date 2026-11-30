export const FIGHTER_MOVES = {
  jab: { path: 'emotes/punch_jab_emote.glb', holdMs: 420 },
  cross: { path: 'emotes/punch_cross_emote.glb', holdMs: 460 },
  left_hook: { path: 'emotes/scrap_left_hook_emote.glb', holdMs: 640 },
  right_hook: { path: 'emotes/scrap_right_hook_emote.glb', holdMs: 640 },
  uppercut: { path: 'emotes/fn_uppercut_emote.glb', holdMs: 570 },
  front_kick: { path: 'emotes/fn_front_kick_emote.glb', holdMs: 930 },
  finisher: { path: 'emotes/fn_finisher_emote.glb', holdMs: 760 },
  block: { path: 'emotes/fn_guard_emote.glb', holdMs: 900 },
  dodge_left: { path: 'emotes/fn_dodge_left_emote.glb', holdMs: 830 },
  dodge_right: { path: 'emotes/fn_dodge_right_emote.glb', holdMs: 830 },
  hurt: { path: 'emotes/fn_hit_light_emote.glb', holdMs: 430 },
  hurt_heavy: { path: 'emotes/fn_hit_heavy_emote.glb', holdMs: 570 },
  collapse: { path: 'emotes/pit_floor_collapse_emote.glb', holdMs: 4000 },
  victory: { path: 'emotes/pit_victory_call_emote.glb', holdMs: 5400 },
  stance: { path: 'emotes/fighting_idle_emote.glb', holdMs: 1650 }
} as const
export const FIGHTER_GUARD_REFRESH_MS = 2400
export type FighterMove = keyof typeof FIGHTER_MOVES
export const FIGHTER_ATTACKS = ['jab', 'cross', 'left_hook', 'right_hook', 'uppercut', 'front_kick'] as const
export type FighterAttack = typeof FIGHTER_ATTACKS[number]

export type ShowEvent =
  | { k: 'swing'; move: FighterAttack }
  | { k: 'bell' | 'dodge' | 'down' | 'kick' | 'finish' | 'ko' | 'lost' | 'time' }
  | { k: 'weave'; dir: 'left' | 'right' }
  | { k: 'block'; perfect: boolean }
  | { k: 'hurt'; heavy: boolean }
  | { k: 'hit'; clean: boolean }
  | { k: 'combo'; hits: 2 | 3 }
  | { k: 'drink'; drink: 'burger' | 'energy' }
  | { k: 'phase'; phase: 1 | 2 }

export interface StampedShowEvent { n: number; e: ShowEvent; a?: number }
export const SHOW_PLAYBACK_DELAY_MS = 700
export const SHOW_MAX_AGE_MS = 5000
export interface ShowCall { text: string; size: 'big' | 'small'; tone: 'good' | 'bad' | 'plain'; holdMs: number }
export interface ShowSource {
  kind: string; how?: string; heavy?: boolean; tier?: string; hits?: number; drink?: string; phase?: number; move?: string; dir?: string
}

export const SHOW_KEEP_MS = 1600
export const SHOW_KEEP = 12

const PLAIN = ['bell', 'dodge', 'down', 'kick', 'finish', 'ko', 'lost', 'time'] as const
type Plain = typeof PLAIN[number]

export function showEventsFrom(effects: readonly ShowSource[]): ShowEvent[] {
  const out: ShowEvent[] = []
  for (const fx of effects) {
    if (fx.kind === 'stance') out.push({ k: 'bell' })
    else if (fx.kind === 'attack') out.push({ k: 'swing', move: readAttack(fx.move) ?? 'jab' })
    else if (fx.kind === 'weave') out.push({ k: 'weave', dir: fx.dir === 'right' ? 'right' : 'left' })
    else if (fx.kind === 'finisher') out.push({ k: 'finish' })
    else if (fx.kind === 'dodged') {
      if (fx.how === 'block' || fx.how === 'perfect') out.push({ k: 'block', perfect: fx.how === 'perfect' })
      else if (fx.how !== 'slip') out.push({ k: 'dodge' })
    } else if (fx.kind === 'hurt') out.push({ k: 'hurt', heavy: fx.heavy === true })
    else if (fx.kind === 'landed') out.push({ k: 'hit', clean: fx.tier === 'turbo' })
    else if (fx.kind === 'combo') out.push({ k: 'combo', hits: fx.hits === 3 ? 3 : 2 })
    else if (fx.kind === 'drank') out.push({ k: 'drink', drink: fx.drink === 'energy' ? 'energy' : 'burger' })
    else if (fx.kind === 'enrage') out.push({ k: 'phase', phase: fx.phase === 2 ? 2 : 1 })
    else if (fx.kind === 'knockdown') out.push({ k: 'down' })
    else if (fx.kind === 'ground_kick') out.push({ k: 'kick' })
    else if (fx.kind === 'ko') out.push({ k: 'ko' })
    else if (fx.kind === 'lost') out.push({ k: 'lost' })
    else if (fx.kind === 'timeout') out.push({ k: 'time' })
  }
  return out
}

function readAttack(raw: unknown): FighterAttack | null {
  return typeof raw === 'string' && (FIGHTER_ATTACKS as readonly string[]).includes(raw) ? raw as FighterAttack : null
}

export function readShowEvent(raw: unknown): ShowEvent | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Record<string, unknown>
  const k = value.k
  if (typeof k !== 'string') return null
  if ((PLAIN as readonly string[]).includes(k)) return { k: k as Plain }
  if (k === 'swing') {
    const move = readAttack(value.move)
    return move ? { k, move } : null
  }
  if (k === 'weave' && (value.dir === 'left' || value.dir === 'right')) return { k, dir: value.dir }
  if (k === 'block' && typeof value.perfect === 'boolean') return { k, perfect: value.perfect }
  if (k === 'hurt' && typeof value.heavy === 'boolean') return { k, heavy: value.heavy }
  if (k === 'hit' && typeof value.clean === 'boolean') return { k, clean: value.clean }
  if (k === 'combo' && (value.hits === 2 || value.hits === 3)) return { k, hits: value.hits }
  if (k === 'drink' && (value.drink === 'burger' || value.drink === 'energy')) return { k, drink: value.drink }
  if (k === 'phase' && (value.phase === 1 || value.phase === 2)) return { k, phase: value.phase }
  return null
}

export function readShowEvents(raw: unknown): StampedShowEvent[] {
  if (!Array.isArray(raw)) return []
  const out: StampedShowEvent[] = []
  for (const item of raw.slice(0, SHOW_KEEP)) {
    const n = (item as { n?: unknown } | null)?.n
    const e = readShowEvent((item as { e?: unknown } | null)?.e)
    const a = (item as { a?: unknown } | null)?.a
    const age = typeof a === 'number' && Number.isFinite(a) && a >= 0 && a <= SHOW_MAX_AGE_MS ? a : undefined
    if (typeof n === 'number' && Number.isSafeInteger(n) && n > 0 && e && !out.some(seen => seen.n === n)) {
      out.push(age === undefined ? { n, e } : { n, e, a: age })
    }
  }
  return out.sort((a, b) => a.n - b.n)
}

export function freshShowEvents(events: readonly StampedShowEvent[], seen: number): StampedShowEvent[] {
  return events.filter(event => event.n > seen)
}

export function showPlaybackAt(received: number, sentAt: number, age: number, offset: number): number {
  if (!(sentAt > 0) || !Number.isFinite(offset)) return received
  return sentAt - age + offset + SHOW_PLAYBACK_DELAY_MS
}

export function nextClockOffset(offset: number, received: number, sentAt: number): number {
  if (!(sentAt > 0)) return offset
  return Math.min(offset + 2, received - sentAt)
}

export function recentShowEvents<T extends StampedShowEvent & { at: number }>(log: readonly T[], now: number): T[] {
  return log.filter(event => now - event.at <= SHOW_KEEP_MS).slice(-SHOW_KEEP)
}

export function showCall(event: ShowEvent, fighter: string): ShowCall | null {
  const name = (fighter || 'The challenger').toUpperCase().slice(0, 18)
  switch (event.k) {
    case 'swing': return null
    case 'weave': return null
    case 'finish': return null
    case 'bell': return { text: 'FIGHT!', size: 'big', tone: 'plain', holdMs: 1400 }
    case 'block': return { text: event.perfect ? 'PERFECT BLOCK' : 'BLOCKED', size: 'small', tone: 'good', holdMs: 1100 }
    case 'dodge': return { text: 'DODGED', size: 'small', tone: 'good', holdMs: 1100 }
    case 'hurt': return event.heavy ? { text: `${name} IS ROCKED`, size: 'small', tone: 'bad', holdMs: 1300 } : null
    case 'hit': return event.clean ? { text: 'CLEAN HIT', size: 'small', tone: 'good', holdMs: 1000 } : null
    case 'combo': return { text: `COMBO ×${event.hits}`, size: 'small', tone: 'good', holdMs: 1400 }
    case 'drink': return { text: event.drink === 'burger' ? `${name} EATS A BURGER` : `${name} DRINKS AN ENERGY DRINK`, size: 'small', tone: 'plain', holdMs: 1800 }
    case 'phase': return { text: event.phase === 2 ? 'LAST STAND' : 'NOW HE IS ANGRY', size: 'big', tone: 'bad', holdMs: 2600 }
    case 'down': return { text: 'KNOCKDOWN!', size: 'big', tone: 'good', holdMs: 2600 }
    case 'kick': return { text: 'GROUND KICK', size: 'small', tone: 'good', holdMs: 900 }
    case 'ko': return { text: `KNOCKOUT · ${name} BEAT THE LANDLORD`, size: 'big', tone: 'good', holdMs: 9000 }
    case 'lost': return { text: `${name} WENT DOWN`, size: 'big', tone: 'bad', holdMs: 5000 }
    case 'time': return { text: "TIME'S UP", size: 'big', tone: 'bad', holdMs: 4000 }
  }
}

export function showCallWins(next: ShowCall, current: (ShowCall & { at: number }) | null, now: number): boolean {
  if (!current || now - current.at >= current.holdMs) return true
  return next.size === 'big' || current.size === 'small'
}
