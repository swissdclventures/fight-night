export type BossSpecial = 'slam' | 'charge' | 'leap'
export const BOSS_SPECIALS: readonly BossSpecial[] = ['slam', 'charge', 'leap']

export interface Point2 { x: number; z: number }

export interface SpecialPlan {
  kind: BossSpecial
  startedAt: number
  warnAt: number
  impactAt: number
  endAt: number
  from: Point2
  to: Point2
  target: Point2
}

export const SLAM_RADIUS_M = 2.7
export const CHARGE_HALF_WIDTH_M = .95
export const LEAP_RADIUS_M = 1.6
export const SPECIAL_RECOVER_MS = 1_500
export const SPECIAL_FIRST_MS = 11_000

const BASE_DAMAGE: Record<BossSpecial, number> = { slam: 2.2, charge: 2.4, leap: 2.6 }

export const SPECIAL_CALL: Record<BossSpecial, { warn: string; touch: string; dodged: string; hit: string }> = {
  slam: { warn: 'GROUND SLAM  ·  STEP BACK', touch: 'GROUND SLAM · STEP BACK', dodged: 'SLAM MISSED · HIT HIM NOW', hit: 'SLAMMED · STAY AWAY NEXT TIME' },
  charge: { warn: 'BULL CHARGE  ·  STEP ASIDE', touch: 'BULL CHARGE · STEP ASIDE', dodged: 'HE MISSED · HIT HIM NOW', hit: 'RUN OVER · STEP ASIDE NEXT TIME' },
  leap: { warn: 'HE IS COMING DOWN  ·  MOVE', touch: 'HE IS COMING DOWN · MOVE', dodged: 'HE LANDED ON NOTHING · HIT HIM NOW', hit: 'CRUSHED · GET OFF THE MARK' }
}

function rung(level: number): number {
  return Math.max(0, Math.min(1, (Math.round(level) - 1) / 9))
}

export function specialWarnMs(kind: BossSpecial, level: number): number {
  const base = kind === 'slam' ? 1_500 : kind === 'charge' ? 1_400 : 1_250
  return Math.round(base - 550 * rung(level))
}

export function specialDamage(kind: BossSpecial, levelDamage: number): number {
  return BASE_DAMAGE[kind] * levelDamage
}

export function specialGapMs(level: number): number {
  return Math.round(22_000 - 10_000 * rung(level))
}

export function nextSpecial(previous: BossSpecial | null, seed: number): BossSpecial {
  const options = BOSS_SPECIALS.filter(kind => kind !== previous)
  return options[Math.abs(Math.floor(seed)) % options.length]!
}

function distanceToSegment(p: Point2, a: Point2, b: Point2): { across: number; along: number } {
  const dx = b.x - a.x
  const dz = b.z - a.z
  const length = Math.hypot(dx, dz) || 1
  const along = ((p.x - a.x) * dx + (p.z - a.z) * dz) / length
  const clamped = Math.max(0, Math.min(length, along))
  const cx = a.x + dx / length * clamped
  const cz = a.z + dz / length * clamped
  return { across: Math.hypot(p.x - cx, p.z - cz), along: along / length }
}

export function specialHits(plan: SpecialPlan, player: Point2): boolean {
  if (plan.kind === 'slam') return Math.hypot(player.x - plan.target.x, player.z - plan.target.z) <= SLAM_RADIUS_M
  if (plan.kind === 'leap') return Math.hypot(player.x - plan.target.x, player.z - plan.target.z) <= LEAP_RADIUS_M
  const line = distanceToSegment(player, plan.from, plan.to)
  return line.across <= CHARGE_HALF_WIDTH_M && line.along >= -.05 && line.along <= 1.05
}

export function planSpecial(kind: BossSpecial, nowMs: number, level: number, boss: Point2, player: Point2): SpecialPlan {
  const dx = player.x - boss.x
  const dz = player.z - boss.z
  const gap = Math.hypot(dx, dz) || 1
  const ux = dx / gap
  const uz = dz / gap
  const warn = specialWarnMs(kind, level)
  if (kind === 'slam') {
    const land = { x: boss.x + ux * Math.min(.6, gap * .3), z: boss.z + uz * Math.min(.6, gap * .3) }
    return { kind, startedAt: nowMs, warnAt: nowMs, impactAt: nowMs + warn + 520, endAt: nowMs + warn + 520 + SPECIAL_RECOVER_MS,
      from: boss, to: land, target: land }
  }
  if (kind === 'charge') {
    const back = { x: boss.x - ux * 1.6, z: boss.z - uz * 1.6 }
    const through = { x: player.x + ux * 2.2, z: player.z + uz * 2.2 }
    const run = Math.hypot(through.x - back.x, through.z - back.z)
    const runMs = Math.round(run / 7.5 * 1000)
    return { kind, startedAt: nowMs, warnAt: nowMs + 450, impactAt: nowMs + 450 + warn + runMs, endAt: nowMs + 450 + warn + runMs + SPECIAL_RECOVER_MS,
      from: back, to: through, target: player }
  }
  const away = { x: boss.x - ux * 2.4, z: boss.z - uz * 2.4 }
  return { kind, startedAt: nowMs, warnAt: nowMs + 1_300, impactAt: nowMs + 1_300 + warn + 650,
    endAt: nowMs + 1_300 + warn + 650 + SPECIAL_RECOVER_MS, from: away, to: player, target: player }
}
