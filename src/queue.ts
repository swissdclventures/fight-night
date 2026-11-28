import { AvatarBase, engine, PlayerIdentityData } from '@dcl/sdk/ecs'
import { MessageBus } from '@dcl/sdk/message-bus'
import { MAX_WAITING, applyQueueAction, emptyQueue, pitTurnExpired, removeUnavailable, type PitQueue, type QueueAction } from '@shared/pit-queue'

const HELLO = 'pit-queue/hello'
const STATE = 'pit-queue/state'
const ACTION = 'pit-queue/action'
const PEER_MS = 5_200
const SETTLE_MS = 1_550
const HEARTBEAT_MS = 720
const bus = new MessageBus()
const peers = new Map<string, { name: string; seenAt: number; joinedAt: number }>()

let local = ''
let localName = ''
let joinedAt = 0
let host = ''
let stateHost = ''
let state = emptyQueue()
let readyAt = 0
let nextHeartbeat = 0
let pending: QueueAction | null = null
let pendingUntil = 0

const normalize = (address: string): string => address.toLowerCase()
const cleanName = (name: unknown): string => String(name || 'Visitor').replace(/[\p{C}]/gu, '').slice(0, 24)
const isId = (id: unknown): id is string => typeof id === 'string' && id.length > 0 && id.length <= 80
const isWhole = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

function parseAction(value: Record<string, unknown>): QueueAction | null {
  if (value.kind === 'join' || value.kind === 'leave') return { kind: value.kind }
  if (!isWhole(value.turn) || !isWhole(value.used)) return null
  if (value.kind === 'start' || value.kind === 'last-resort') {
    return { kind: value.kind, turn: value.turn, used: value.used }
  }
  if (value.kind === 'end' && (value.outcome === 'won' || value.outcome === 'lost' || value.outcome === 'left')) {
    return { kind: 'end', turn: value.turn, used: value.used, outcome: value.outcome }
  }
  return null
}

function publish(): void {
  stateHost = local
  bus.emit(STATE, state)
}

function transition(next: PitQueue): void {
  if (next === state) return
  state = next
  publish()
}

function send(action: QueueAction): void {
  if (host === local) {
    transition(applyQueueAction(state, { id: local, name: localName }, action, Date.now()))
  } else {
    bus.emit(ACTION, action)
  }
}

function isAcknowledged(action: QueueAction): boolean {
  const myTurn = state.active?.id === local ? state.active : null
  if (action.kind === 'join') return !!myTurn || state.waiting.some(guest => guest.id === local)
  if (action.kind === 'leave') return !myTurn && state.waiting.every(guest => guest.id !== local)
  if (!myTurn || myTurn.number !== action.turn) return true
  if (action.kind === 'start') return myTurn.used > action.used
  if (action.kind === 'last-resort' && myTurn.lastResortOffered) return true
  return !myTurn.fighting || myTurn.used !== action.used
}

function tick(): void {
  const now = Date.now()
  const identity = PlayerIdentityData.getOrNull(engine.PlayerEntity)
  if (!identity?.address) return
  if (!local) {
    local = normalize(identity.address)
    localName = cleanName(AvatarBase.getOrNull(engine.PlayerEntity)?.name)
    joinedAt = now
    readyAt = now + SETTLE_MS
  }
  peers.set(local, { name: localName, seenAt: now, joinedAt })
  for (const [id, peer] of peers) if (now - peer.seenAt > PEER_MS) peers.delete(id)
  const [elected] = [...peers].sort(([a, first], [b, second]) =>
    first.joinedAt - second.joinedAt || a.localeCompare(b)
  )[0]!
  if (elected !== host) {
    host = elected
    readyAt = Math.max(readyAt, now + SETTLE_MS)
  }
  if (host === local && isQueueReady() && state.active && pitTurnExpired(state.active, now)) {
    transition(removeUnavailable(state, new Set(peers.keys()), now))
  }
  if (now < nextHeartbeat) return
  nextHeartbeat = now + HEARTBEAT_MS
  bus.emit(HELLO, { name: localName, joinedAt })
  if (host === local && now >= readyAt) {
    if (stateHost !== local) {
      state = { ...state, revision: state.revision + 1 }
    }
    const next = removeUnavailable(state, new Set(peers.keys()), now)
    if (next === state) publish()
    else transition(next)
  }
  if (pending && (now >= pendingUntil || isAcknowledged(pending))) pending = null
  if (pending && isQueueReady()) send(pending)
}

export function startQueue(): void {
  bus.on(HELLO, (value, sender) => {
    if (!isId(sender) || !value || typeof value !== 'object' || !isWhole(value.joinedAt)) return
    peers.set(normalize(sender), { name: cleanName(value.name), seenAt: Date.now(), joinedAt: value.joinedAt })
  })
  bus.on(ACTION, (value, sender) => {
    if (host !== local || !isQueueReady() || !value || typeof value !== 'object' || !isId(sender)) return
    const id = normalize(sender)
    const peer = peers.get(id)
    const action = parseAction(value)
    if (!peer || !action) return
    transition(applyQueueAction(state, { id, name: peer.name }, action, Date.now()))
  })
  bus.on(STATE, (value: PitQueue, sender) => {
    if (!isId(sender) || normalize(sender) !== host || host === local || !value || !isWhole(value.revision) ||
        !Array.isArray(value.waiting) || value.waiting.length > MAX_WAITING ||
        value.waiting.some(guest => !guest || !isId(guest.id)) ||
        (value.active && (!isId(value.active.id) || !isWhole(value.active.number) || !isWhole(value.active.used) ||
          !isWhole(value.active.readyAt) || (value.active.expiresAt !== null && !isWhole(value.active.expiresAt)) ||
          (value.active.expiresAt === null && (value.active.fighting || value.active.entry !== 'solo')) || typeof value.active.fighting !== 'boolean' ||
          (value.active.entry !== 'solo' && value.active.entry !== 'circle'))) ||
        (value.missed && (!isId(value.missed.id) || !isWhole(value.missed.at)))) return
    if (stateHost === host && value.revision < state.revision) return
    state = value
    stateHost = host
  })
  engine.addSystem(tick)
}

export function isQueueReady(): boolean {
  return !!local && Date.now() >= readyAt && stateHost === host
}

export function queueView(): PitQueue {
  return state
}

export function localQueueId(): string {
  return local
}

export function queueAction(action: QueueAction): void {
  if (!local) return
  if (action.kind === 'start' && pending?.kind === 'start' && pending.turn === action.turn && pending.used === action.used) return
  pending = action
  pendingUntil = Date.now() + 2 * PEER_MS
  if (isQueueReady()) send(action)
}
