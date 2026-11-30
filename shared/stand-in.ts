export const STAND_IN_REDRESS_MS = 2000
export const STAND_IN_SWAP_MS = 2500
export const STAND_IN_LOST_MS = 10_000

type Tint = { r: number; g: number; b: number } | undefined
export interface StandInLook {
  body: string
  skin: Tint
  hair: Tint
  eyes: Tint
  wearables: readonly string[]
}

const tint = (value: Tint): string => value
  ? [value.r, value.g, value.b].map(part => Math.round(part * 255)).join(',')
  : '-'

export function standInKey(look: StandInLook): string {
  return [look.body, tint(look.skin), tint(look.hair), tint(look.eyes), [...look.wearables].sort().join('+')].join('|')
}

export function standInNeedsDress(wornKey: string, dressedAt: number, key: string, now: number): boolean {
  return key !== wornKey && now - dressedAt >= STAND_IN_REDRESS_MS
}

export function standInCoversFighter(dressedAt: number, now: number): boolean {
  return now - dressedAt >= STAND_IN_SWAP_MS
}

export function standInGone(lostAt: number, now: number): boolean {
  return lostAt > 0 && now - lostAt >= STAND_IN_LOST_MS
}

export function npcAvatarId(label: string): string {
  let hex = ''
  for (let round = 0; hex.length < 40; round += 1) {
    let hash = 0x811c9dc5 ^ round
    for (let i = 0; i < label.length; i += 1) hash = Math.imul(hash ^ label.charCodeAt(i), 0x01000193)
    hex += (hash >>> 0).toString(16).padStart(8, '0')
  }
  return `0x${hex.slice(0, 40)}`
}

export const WARM_UP_FIRST_MS = 4000
export const WARM_UP_STEP_MS = 2500

export function warmUpStep(startedAt: number, now: number, moves: number): number | 'done' | null {
  const step = Math.floor((now - startedAt - WARM_UP_FIRST_MS) / WARM_UP_STEP_MS)
  return step < 0 ? null : step > moves ? 'done' : Math.min(step, moves - 1)
}

export const STAND_IN_REACH_M = 1.25
export const STAND_IN_PULL_FULL_M = 2.7
export const STAND_IN_PULL_NONE_M = 3.7
export const STAND_IN_LUNGE_M = .2

export function standInShownGap(gap: number): number {
  if (!Number.isFinite(gap) || gap <= STAND_IN_REACH_M || gap >= STAND_IN_PULL_NONE_M) return gap
  const weight = gap <= STAND_IN_PULL_FULL_M ? 1 : (STAND_IN_PULL_NONE_M - gap) / (STAND_IN_PULL_NONE_M - STAND_IN_PULL_FULL_M)
  return gap - (gap - STAND_IN_REACH_M) * weight
}

export function standInLunge(sinceMs: number, moveMs: number): number {
  if (sinceMs < 0 || sinceMs >= moveMs || moveMs <= 0) return 0
  return STAND_IN_LUNGE_M * Math.sin(Math.PI * sinceMs / moveMs)
}
