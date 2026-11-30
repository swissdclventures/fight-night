import { engine } from '@dcl/sdk/ecs'
import { signedFetch } from '~system/SignedFetch'
import { localQueueId, queueView } from './queue'

const RELAY = 'https://data.swissverse.org/functions/v1/fight-night-queue/relay'
const WATCH_READ_MS = 200
const FIGHTER_READ_MS = 600
const REQUEST_TIMEOUT_MS = 3_000
export const RELAY_SEND_GAP_MS = 200

type Handler = (message: Record<string, unknown>, sender: string) => void
const handlers = new Map<string, Handler[]>()
const outgoing = new Map<string, { message: Record<string, unknown>; gapMs: number }>()
const sentAt = new Map<string, number>()
let sending = false
let reading = false
let nextReadAt = 0
let cursor = 0
let started = false

function withTimeout<T>(request: Promise<T>): Promise<T> {
  const began = Date.now()
  const timeout = new Promise<never>((_, reject) => {
    const waiter = (): void => {
      if (Date.now() - began < REQUEST_TIMEOUT_MS) return
      engine.removeSystem(waiter)
      reject(Error('timeout'))
    }
    engine.addSystem(waiter)
    void request.then(() => engine.removeSystem(waiter), () => engine.removeSystem(waiter))
  })
  return Promise.race([request, timeout])
}

export function relayOn(channel: string, handler: Handler): void {
  handlers.set(channel, [...(handlers.get(channel) ?? []), handler])
  start()
}

export function relayEmit(channel: string, message: Record<string, unknown>, gapMs = 0): void {
  outgoing.set(channel, { message, gapMs })
  start()
}

function send(now: number): void {
  if (sending) return
  for (const [channel, { message, gapMs }] of outgoing) {
    if (now - (sentAt.get(channel) ?? 0) < gapMs) continue
    outgoing.delete(channel)
    sentAt.set(channel, now)
    sending = true
    void withTimeout(signedFetch({
      url: RELAY,
      init: { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ channel, message }) }
    })).catch(() => undefined).then(() => { sending = false })
    return
  }
}

function read(now: number): void {
  const turn = queueView().active
  if (reading || !turn?.fighting || now < nextReadAt) return
  const fighting = turn.id === localQueueId()
  reading = true
  void withTimeout(fetch(`${RELAY}?after=${cursor}`)).then(async response => {
    if (!response.ok) return
    const data = await response.json() as { rows?: { id: number; channel: string; sender: string; message: Record<string, unknown> }[] }
    for (const row of data.rows ?? []) {
      if (!Number.isSafeInteger(row.id) || row.id <= cursor) continue
      cursor = row.id
      if (!row.message || typeof row.message !== 'object' || typeof row.sender !== 'string') continue
      for (const handler of handlers.get(row.channel) ?? []) handler(row.message, row.sender.toLowerCase())
    }
  }).catch(() => undefined).then(() => {
    reading = false
    nextReadAt = Date.now() + (fighting ? FIGHTER_READ_MS : WATCH_READ_MS)
  })
}

function start(): void {
  if (started) return
  started = true
  engine.addSystem(() => {
    const now = Date.now()
    send(now)
    read(now)
  })
}
