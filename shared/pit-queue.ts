export const PIT_ATTEMPTS = 1
export const PIT_SOLO_ONLY = true
export const SOLO_ATTEMPTS = 100_000
export const READY_MS = 10_000
const REMATCH_WAIT_MS = 2_600
export const PIT_BOUT_MS = 180_000
export const ATTEMPT_MS = PIT_BOUT_MS + 24_000
export const MAX_WAITING = 16

export interface PitGuest {
  id: string
  name: string
}

export interface PitTurn extends PitGuest {
  number: number
  used: number
  fighting: boolean
  entry: 'solo' | 'circle'
  readyAt: number
  expiresAt: number | null
  lastResortOffered?: true
}

export interface PitQueue {
  revision: number
  waiting: PitGuest[]
  active: PitTurn | null
  missed?: { id: string; at: number }
}

export type QueueAction =
  | { kind: 'join' }
  | { kind: 'leave' }
  | { kind: 'start'; turn: number; used: number }
  | { kind: 'last-resort'; turn: number; used: number }
  | { kind: 'end'; turn: number; used: number; outcome: 'won' | 'lost' | 'left' }

export function emptyQueue(): PitQueue {
  return { revision: 0, waiting: [], active: null }
}

export function pitAttempts(turn: PitTurn): number {
  return turn.entry === 'solo' ? SOLO_ATTEMPTS : PIT_ATTEMPTS
}

export function pitCanRetry(turn: PitTurn, outcome: 'won' | 'lost' | 'left'): boolean {
  return turn.entry === 'solo' && turn.used < pitAttempts(turn) && outcome !== 'left'
}

export function pitTurnExpired(turn: PitTurn, now: number): boolean {
  return turn.expiresAt !== null && now >= turn.expiresAt
}

function withoutWaiters(turn: PitTurn | null, waiting: PitGuest[]): PitTurn | null {
  if (turn?.entry === 'solo' && !turn.fighting && !waiting.length && turn.expiresAt !== null) {
    return { ...turn, expiresAt: null }
  }
  return turn
}

function advance(state: PitQueue, now: number, waiting = state.waiting): PitQueue {
  const [next, ...rest] = waiting
  const revision = state.revision + 1
  return {
    ...state,
    revision,
    waiting: rest,
    active: next ? {
      ...next, number: revision, used: 0, fighting: false, entry: 'circle', readyAt: now, expiresAt: now + READY_MS
    } : null
  }
}

export function applyQueueAction(state: PitQueue, guest: PitGuest, action: QueueAction, now: number): PitQueue {
  const turn = state.active
  if (action.kind === 'join') {
    if (turn?.id === guest.id || state.waiting.some(member => member.id === guest.id) ||
        state.waiting.length >= MAX_WAITING) return state
    const revision = state.revision + 1
    if (!turn && !state.waiting.length) return {
      ...state, revision,
      active: { ...guest, number: revision, used: 1, fighting: true, entry: 'solo', readyAt: now, expiresAt: now + ATTEMPT_MS }
    }
    const waiting = [...state.waiting, guest]
    return turn ? { ...state, waiting, revision,
      active: turn.expiresAt === null ? { ...turn, expiresAt: Math.max(now, turn.readyAt) + READY_MS } : turn
    } : advance(state, now, waiting)
  }
  if (action.kind === 'leave') {
    if (turn?.id === guest.id) return advance(state, now)
    const waiting = state.waiting.filter(member => member.id !== guest.id)
    return waiting.length < state.waiting.length ? { ...state, waiting, active: withoutWaiters(turn, waiting),
      revision: state.revision + 1 } : state
  }
  if (!turn || turn.id !== guest.id || turn.number !== action.turn || turn.used !== action.used) return state
  if (action.kind === 'start') {
    if (turn.fighting || turn.used >= pitAttempts(turn) || now < turn.readyAt || pitTurnExpired(turn, now)) return state
    return {
      ...state,
      revision: state.revision + 1,
      active: { ...turn, used: turn.used + 1, fighting: true, expiresAt: now + ATTEMPT_MS }
    }
  }
  if (!turn.fighting) return state
  if (action.kind === 'last-resort') {
    return turn.lastResortOffered ? state : {
      ...state, revision: state.revision + 1, active: { ...turn, lastResortOffered: true }
    }
  }
  if (state.waiting.length) {
    return advance(state, now, action.outcome === 'left' ? state.waiting : [...state.waiting, { id: turn.id, name: turn.name }])
  }
  if (!pitCanRetry(turn, action.outcome)) return advance(state, now)
  const readyAt = now + REMATCH_WAIT_MS
  return { ...state, revision: state.revision + 1, active: {
    ...turn, fighting: false, readyAt, expiresAt: turn.entry === 'solo' && !state.waiting.length ? null : readyAt + READY_MS
  } }
}

export function removeUnavailable(state: PitQueue, available: Set<string>, now: number): PitQueue {
  const waiting = state.waiting.filter(guest => available.has(guest.id))
  const turn = withoutWaiters(state.active, waiting)
  if (turn && (pitTurnExpired(turn, now) || !available.has(turn.id))) {
    const next = advance(state, now, waiting)
    return !turn.fighting && pitTurnExpired(turn, now) ? { ...next, missed: { id: turn.id, at: now } } : next
  }
  return waiting.length < state.waiting.length || turn !== state.active
    ? { ...state, waiting, active: turn, revision: state.revision + 1 } : state
}
