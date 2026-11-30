import type { ScrapFightTiming, ScrapPattern } from './scrap-fight'

export type LandlordPhase = 0 | 1 | 2

export const LANDLORD_RETURN_HP = 11
export const LANDLORD_KNOCKDOWNS_TO_FINISH = 2
export const LANDLORD_GROUND_KICKS = 3
export const LANDLORD_LAST_STAND_HP = 2
export const LANDLORD_KNOCKDOWN_COUNT = 7
export const LANDLORD_PHASE_CALL = ['', 'NOW HE IS ANGRY', 'LAST STAND'] as const
export const LANDLORD_LEVELS = 10
export const LANDLORD_FIRST_HP = 15
const HARDEST = { pace: .76, damage: 1.8, health: 1.8, count: 4 }
const EARLY_DAMAGE = [.6, .68, .8, .92] as const
const EARLY_HEALTH = [.8, .85, .95, 1] as const

export interface LandlordLevel { level: number; pace: number; damage: number; health: number; count: number }

export function landlordLevel(level: number): LandlordLevel {
  const rung = Math.max(1, Math.min(LANDLORD_LEVELS, Math.round(level) || 1))
  const climb = (rung - 1) / (LANDLORD_LEVELS - 1)
  const toward = (hardest: number, from = 1): number => from + (hardest - from) * climb
  return {
    level: rung, pace: toward(HARDEST.pace), damage: toward(HARDEST.damage) * (EARLY_DAMAGE[rung - 1] ?? 1),
    health: toward(HARDEST.health) * (EARLY_HEALTH[rung - 1] ?? 1),
    count: Math.round(toward(HARDEST.count, LANDLORD_KNOCKDOWN_COUNT))
  }
}

export function landlordBars(level: number): { first: number; back: number; last: number } {
  const { health } = landlordLevel(level)
  return { first: Math.round(LANDLORD_FIRST_HP * health), back: Math.round(LANDLORD_RETURN_HP * health), last: LANDLORD_LAST_STAND_HP }
}

const patterns: readonly ScrapPattern[] = [
  {
    id: 'boss',
    read: 'jab, cross, a taunt, one more jab, then he drops his hands',
    beats: [
      { kind: 'jab', ms: 720 },
      { kind: 'cross', ms: 800 },
      { kind: 'guard', ms: 300 },
      { kind: 'tell', ms: 1500 },
      { kind: 'jab', ms: 720 },
      { kind: 'open', ms: 1100 },
      { kind: 'guard', ms: 700 }
    ]
  },
  {
    id: 'boss',
    read: 'two jabs, a cross, then the big one: block it and he is wide open',
    beats: [
      { kind: 'tell', ms: 1300 },
      { kind: 'jab', ms: 640 },
      { kind: 'jab', ms: 640 },
      { kind: 'cross', ms: 760 },
      { kind: 'guard', ms: 320 },
      { kind: 'heavy', ms: 1180 },
      { kind: 'open', ms: 900 },
      { kind: 'guard', ms: 480 }
    ]
  },
  {
    id: 'boss',
    read: 'he swings wild: every big one you block leaves him open',
    beats: [
      { kind: 'cross', ms: 700 },
      { kind: 'heavy', ms: 1080 },
      { kind: 'open', ms: 700 },
      { kind: 'jab', ms: 600 },
      { kind: 'jab', ms: 600 },
      { kind: 'heavy', ms: 1080 },
      { kind: 'open', ms: 860 },
      { kind: 'guard', ms: 380 }
    ]
  }
]

export function landlordTiming(phase: LandlordPhase, level = 1): ScrapFightTiming {
  const rung = landlordLevel(level)
  return {
    speed: rung.pace,
    theirHp: landlordBars(level).first,
    jabDamage: (phase === 0 ? .7 : .8) * rung.damage,
    crossDamage: (phase === 0 ? 1.2 : 1.3) * rung.damage,
    heavyDamage: (phase === 2 ? 2 : 1.7) * rung.damage,
    punish: true,
    missStamina: 6,
    knockdownCount: rung.count,
    pattern: patterns[phase]!
  }
}

export function landlordPhaseFor(knockdowns: number): LandlordPhase {
  return knockdowns >= 2 ? 2 : knockdowns === 1 ? 1 : 0
}

export type LandlordHit = 'light' | 'medium' | 'heavy' | 'huge'
export const LANDLORD_HIT_STEPS = { medium: 1.5, heavy: 2.1, huge: 2.8 } as const

export function landlordHitReaction(damage: number): LandlordHit {
  return damage >= LANDLORD_HIT_STEPS.huge ? 'huge' : damage >= LANDLORD_HIT_STEPS.heavy ? 'heavy'
    : damage >= LANDLORD_HIT_STEPS.medium ? 'medium' : 'light'
}
