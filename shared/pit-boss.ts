import type { ScrapFightTiming, ScrapPattern } from './scrap-fight'

export type LandlordPhase = 0 | 1 | 2

export const LANDLORD_RETURN_HP = 11
export const LANDLORD_KNOCKDOWNS_TO_FINISH = 2
export const LANDLORD_GROUND_KICKS = 3
export const LANDLORD_LAST_STAND_HP = 2
export const LANDLORD_KNOCKDOWN_COUNT = 7
export const LANDLORD_PHASE_CALL = ['', 'NOW HE IS ANGRY', 'LAST STAND'] as const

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
    read: 'two jabs, a cross, then the big one: dodge it and he is wide open',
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
    read: 'he swings wild: every big one you dodge leaves him open',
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

export function landlordTiming(phase: LandlordPhase): ScrapFightTiming {
  return {
    speed: 1,
    theirHp: 15,
    jabDamage: phase === 0 ? .7 : .8,
    crossDamage: phase === 0 ? 1.2 : 1.3,
    heavyDamage: phase === 2 ? 2 : 1.7,
    punish: true,
    missStamina: 6,
    knockdownCount: LANDLORD_KNOCKDOWN_COUNT,
    pattern: patterns[phase]!
  }
}

export function landlordPhaseFor(knockdowns: number): LandlordPhase {
  return knockdowns >= 2 ? 2 : knockdowns === 1 ? 1 : 0
}
