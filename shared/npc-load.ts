export const NPC_COLD_LOAD_MS = 8_000
export const NPC_WARM_LOAD_MS = 1_500
export const BACKGROUND_WAIT_MAX_MS = 14_000

export function npcLookKey(bodyShape: string, wearables: readonly string[]): string {
  return [bodyShape, ...[...wearables].sort()].join('|')
}

export function backgroundMayDress(now: number, startedAt: number, opened: boolean): boolean {
  return opened || now - startedAt >= BACKGROUND_WAIT_MAX_MS
}

export function npcReadyAt(bornMs: number, lookFirstSeenMs: number): number {
  return Math.max(bornMs + NPC_WARM_LOAD_MS, lookFirstSeenMs + NPC_COLD_LOAD_MS)
}
