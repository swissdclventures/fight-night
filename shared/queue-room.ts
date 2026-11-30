import { applyQueueAction, emptyQueue, MAX_WAITING, removeUnavailable, type PitQueue, type QueueAction } from './pit-queue'

export const QUEUE_PEER_MS = 20_000
export const QUEUE_PRESENCE_WRITE_MS = 2_000
export const QUEUE_ROOM_MAX_PEERS = 64

export interface QueueRoom {
  queue: PitQueue
  peers: Record<string, { name: string; seenAt: number }>
}

export function emptyQueueRoom(): QueueRoom {
  return { queue: emptyQueue(), peers: {} }
}

const isId = (id: unknown): id is string => typeof id === 'string' && id.length > 0 && id.length <= 80
const isWhole = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

export function validQueue(value: unknown): value is PitQueue {
  if (!value || typeof value !== 'object') return false
  const queue = value as PitQueue
  if (!isWhole(queue.revision) || !Array.isArray(queue.waiting) || queue.waiting.length > MAX_WAITING ||
      queue.waiting.some(guest => !guest || !isId(guest.id))) return false
  const turn = queue.active
  if (turn && (!isId(turn.id) || !isWhole(turn.number) || !isWhole(turn.used) || !isWhole(turn.readyAt) ||
      (turn.expiresAt !== null && !isWhole(turn.expiresAt)) || typeof turn.fighting !== 'boolean' ||
      (turn.expiresAt === null && (turn.fighting || turn.entry !== 'solo')) ||
      (turn.entry !== 'solo' && turn.entry !== 'circle'))) return false
  return !queue.missed || (isId(queue.missed.id) && isWhole(queue.missed.at))
}

export function parseQueueAction(value: unknown): QueueAction | null {
  if (!value || typeof value !== 'object') return null
  const action = value as Record<string, unknown>
  if (action.kind === 'join' || action.kind === 'leave') return { kind: action.kind }
  if (!isWhole(action.turn) || !isWhole(action.used)) return null
  if (action.kind === 'start' || action.kind === 'last-resort') return { kind: action.kind, turn: action.turn, used: action.used }
  if (action.kind === 'end' && (action.outcome === 'won' || action.outcome === 'lost' || action.outcome === 'left')) {
    return { kind: 'end', turn: action.turn, used: action.used, outcome: action.outcome }
  }
  return null
}

export function readQueueRoom(value: unknown): QueueRoom {
  if (!value || typeof value !== 'object') return emptyQueueRoom()
  const room = value as Partial<QueueRoom>
  const peers: QueueRoom['peers'] = {}
  if (room.peers && typeof room.peers === 'object') {
    for (const [id, peer] of Object.entries(room.peers).slice(0, QUEUE_ROOM_MAX_PEERS)) {
      if (isId(id) && peer && isWhole(peer.seenAt)) peers[id] = { name: String(peer.name ?? '').slice(0, 24), seenAt: peer.seenAt }
    }
  }
  return { queue: validQueue(room.queue) ? room.queue : emptyQueue(), peers }
}

export function syncQueueRoom(room: QueueRoom, id: string, name: string, action: QueueAction | null, now: number): { room: QueueRoom; changed: boolean } {
  let changed = false
  const peers: QueueRoom['peers'] = {}
  for (const [peer, seen] of Object.entries(room.peers)) {
    if (now - seen.seenAt <= QUEUE_PEER_MS) peers[peer] = seen
    else changed = true
  }
  const known = peers[id]
  if (!known || known.name !== name || now - known.seenAt >= QUEUE_PRESENCE_WRITE_MS) {
    if (known || Object.keys(peers).length < QUEUE_ROOM_MAX_PEERS) {
      peers[id] = { name, seenAt: now }
      changed = true
    }
  }
  let queue = removeUnavailable(room.queue, new Set(Object.keys(peers)), now)
  if (queue !== room.queue) changed = true
  if (action && peers[id]) {
    const next = applyQueueAction(queue, { id, name }, action, now)
    if (next !== queue) {
      queue = next
      changed = true
    }
  }
  return { room: changed ? { queue, peers } : room, changed }
}
