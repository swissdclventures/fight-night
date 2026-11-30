import { AvatarBase, engine, PlayerIdentityData } from '@dcl/sdk/ecs'
import { MessageBus } from '@dcl/sdk/message-bus'
import { signedFetch } from '~system/SignedFetch'
import { hideOtherPlayers } from './own-body'
import { applyQueueAction, emptyQueue, PIT_SOLO_ONLY, pitTurnExpired, removeUnavailable, type PitQueue, type QueueAction } from '@shared/pit-queue'
import { parseQueueAction, validQueue } from '@shared/queue-room'

const HELLO = 'pit-queue/hello'
const STATE = 'pit-queue/state'
const ACTION = 'pit-queue/action'
const PEER_MS = 5_200
const SETTLE_MS = 1_550
const HEARTBEAT_MS = 720
const SERVER = 'https://data.swissverse.org/functions/v1/fight-night-queue/sync'
const SERVER_POLL_MS = 1_500
const SERVER_RUSH_MS = 300
const SERVER_STALE_MS = 8_000
const SERVER_TIMEOUT_MS = 4_000
const SERVER_HOST = 'server'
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
let serverOkAt = 0
let serverBusy = false
let serverNextAt = 0

const P2P_AFTER_MS = 20_000

function serverMode(now: number): boolean {
  return serverOkAt > 0 || !joinedAt || now - joinedAt < P2P_AFTER_MS
}

function serverFresh(now: number): boolean {
  return serverOkAt > 0 && now - serverOkAt < SERVER_STALE_MS
}

function toLocal(queue: PitQueue, offset: number): PitQueue {
  const turn = queue.active
  return {
    ...queue,
    active: turn ? { ...turn, readyAt: Math.max(0, turn.readyAt - offset),
      expiresAt: turn.expiresAt === null ? null : Math.max(0, turn.expiresAt - offset) } : null,
    missed: queue.missed ? { ...queue.missed, at: Math.max(0, queue.missed.at - offset) } : undefined
  }
}

function pollServer(now: number): void {
  if (serverBusy || now < serverNextAt) return
  serverBusy = true
  const sentAt = now
  const request = signedFetch({
    url: SERVER,
    init: { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: localName, action: pending }) }
  })
  const timeout = new Promise<never>((_, reject) => {
    const waiter = (): void => {
      if (Date.now() - sentAt < SERVER_TIMEOUT_MS) return
      engine.removeSystem(waiter)
      reject(Error('timeout'))
    }
    engine.addSystem(waiter)
    void request.then(() => engine.removeSystem(waiter), () => engine.removeSystem(waiter))
  })
  void Promise.race([request, timeout]).then(response => {
    if (!response.ok) throw Error(`status ${response.status}`)
    const data = JSON.parse(response.body) as { now?: unknown; queue?: unknown }
    if (typeof data.now !== 'number' || !validQueue(data.queue)) throw Error('shape')
    const arrived = Date.now()
    const offset = data.now - (sentAt + arrived) / 2
    state = toLocal(data.queue, offset)
    stateHost = SERVER_HOST
    serverOkAt = arrived
  }).catch(() => undefined).then(() => {
    serverBusy = false
    serverNextAt = Date.now() + (pending ? SERVER_RUSH_MS : SERVER_POLL_MS)
  })
}

const normalize = (address: string): string => address.toLowerCase()
const cleanName = (name: unknown): string => String(name || 'Visitor').replace(/[\p{C}]/gu, '').slice(0, 24)
const isId = (id: unknown): id is string => typeof id === 'string' && id.length > 0 && id.length <= 80
const isWhole = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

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
  if (serverMode(Date.now())) {
    serverNextAt = 0
    return
  }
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
  if (PIT_SOLO_ONLY) {
    if (state.active && pitTurnExpired(state.active, now)) state = removeUnavailable(state, new Set([local]), now)
    return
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
  pollServer(now)
  if (serverMode(now)) {
    if (pending && (now >= pendingUntil || isAcknowledged(pending))) pending = null
    if (now >= nextHeartbeat) {
      nextHeartbeat = now + HEARTBEAT_MS
      bus.emit(HELLO, { name: localName, joinedAt })
    }
    return
  }
  if (stateHost === SERVER_HOST) stateHost = ''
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
  if (PIT_SOLO_ONLY) {
    hideOtherPlayers(true)
    engine.addSystem(tick)
    return
  }
  bus.on(HELLO, (value, sender) => {
    if (!isId(sender) || !value || typeof value !== 'object' || !isWhole(value.joinedAt)) return
    peers.set(normalize(sender), { name: cleanName(value.name), seenAt: Date.now(), joinedAt: value.joinedAt })
  })
  bus.on(ACTION, (value, sender) => {
    if (serverMode(Date.now()) || host !== local || !isQueueReady() || !value || typeof value !== 'object' || !isId(sender)) return
    const id = normalize(sender)
    const peer = peers.get(id)
    const action = parseQueueAction(value)
    if (!peer || !action) return
    transition(applyQueueAction(state, { id, name: peer.name }, action, Date.now()))
  })
  bus.on(STATE, (value: PitQueue, sender) => {
    if (serverMode(Date.now()) || !isId(sender) || normalize(sender) !== host || host === local || !validQueue(value)) return
    if (stateHost === host && value.revision < state.revision) return
    state = value
    stateHost = host
  })
  engine.addSystem(tick)
}

export function isQueueReady(): boolean {
  if (PIT_SOLO_ONLY) return !!local
  const now = Date.now()
  if (serverMode(now)) return !!local && serverFresh(now)
  return !!local && Date.now() >= readyAt && stateHost === host
}

export function queueOnServer(): boolean {
  return serverMode(Date.now())
}

export function queueView(): PitQueue {
  return state
}

export function localQueueId(): string {
  return local
}

export function queueAction(action: QueueAction): void {
  if (!local) return
  if (PIT_SOLO_ONLY) {
    state = applyQueueAction(state, { id: local, name: localName }, action, Date.now())
    return
  }
  if (action.kind === 'start' && pending?.kind === 'start' && pending.turn === action.turn && pending.used === action.used) return
  pending = action
  pendingUntil = Date.now() + 2 * PEER_MS
  if (isQueueReady()) send(action)
}
