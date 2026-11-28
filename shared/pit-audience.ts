export const AUDIENCE_KINDS = ['cheer', 'boo', 'clap', 'celebrate'] as const
export type AudienceKind = typeof AUDIENCE_KINDS[number]

export const AUDIENCE_COOLDOWN_MS = 2000
export const AUDIENCE_ACCEPT_MS = 1500
export const AUDIENCE_SURGE_WINDOW_MS = 5000
export const AUDIENCE_SURGE_VOICES = 2
export const AUDIENCE_SURGE_REST_MS = 12_000
export const AUDIENCE_FEED_MS = 2600
export const AUDIENCE_FEED_LINES = 3
const FORGET_MS = 60_000

export const AUDIENCE_LABEL: Record<AudienceKind, string> = {
  cheer: 'CHEER', boo: 'BOO', clap: 'APPLAUD', celebrate: 'CELEBRATE'
}

export const AUDIENCE_EMOTE: Record<AudienceKind, string> = {
  cheer: 'emotes/audience_cheer_emote.glb',
  boo: 'emotes/reject_emote.glb',
  clap: 'emotes/audience_clap_high_emote.glb',
  celebrate: 'emotes/crowd_jump_punch_emote.glb'
}

const VERB: Record<AudienceKind, string> = { cheer: 'CHEERS', boo: 'BOOS', clap: 'APPLAUDS', celebrate: 'CELEBRATES' }

export interface AudienceState {
  last: Record<string, number>
  recent: { id: string; kind: AudienceKind; at: number }[]
  surgeAt: number
}

export function emptyAudience(): AudienceState {
  return { last: {}, recent: [], surgeAt: -Infinity }
}

export function readAudienceKind(raw: unknown): AudienceKind | null {
  return typeof raw === 'string' && (AUDIENCE_KINDS as readonly string[]).includes(raw) ? raw as AudienceKind : null
}

export function audienceLine(name: string, kind: AudienceKind): string {
  const who = (name || 'Someone').replace(/[\p{C}]/gu, '').toUpperCase().slice(0, 18)
  return `${who} ${VERB[kind]}`
}

export function acceptReaction(
  state: AudienceState, id: string, kind: AudienceKind, now: number
): { state: AudienceState; accepted: boolean; surge: 'up' | 'down' | null } {
  if (now - (state.last[id] ?? -Infinity) < AUDIENCE_ACCEPT_MS) return { state, accepted: false, surge: null }
  const last: Record<string, number> = { [id]: now }
  for (const [who, at] of Object.entries(state.last)) if (who !== id && now - at < FORGET_MS) last[who] = at
  const recent = [...state.recent.filter(item => now - item.at < AUDIENCE_SURGE_WINDOW_MS), { id, kind, at: now }]
  const side = kind === 'boo' ? 'down' : 'up'
  const voices = new Set(recent.filter(item => (item.kind === 'boo') === (kind === 'boo')).map(item => item.id))
  const surge = voices.size >= AUDIENCE_SURGE_VOICES && now - state.surgeAt >= AUDIENCE_SURGE_REST_MS ? side : null
  return { state: { last, recent, surgeAt: surge ? now : state.surgeAt }, accepted: true, surge }
}

export function audienceCooldown(lastSentAt: number, now: number): number {
  return Math.max(0, Math.min(1, 1 - (now - lastSentAt) / AUDIENCE_COOLDOWN_MS))
}
