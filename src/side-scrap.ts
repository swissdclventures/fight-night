import { AvatarBase, engine, PlayerIdentityData, Transform } from '@dcl/sdk/ecs'
import { MessageBus } from '@dcl/sdk/message-bus'
import { parseScrapPvpMsg, SCRAP_PVP_MAX_INCOMING, scrapPvpIncoming, type ScrapPvpIncoming, type ScrapPvpMsg } from '@shared/scrap-pvp'
import { CENTRE_X, CENTRE_Z, CIRCLE_RADIUS_M, DECK_RADIUS_M, DECK_Y } from './layout'
import { localQueueId, queueView } from './queue'
import type { ScrapFightActor } from './plugins/scrap-fight'

const SIGNAL = 'fight-night/scrap'
const STRIKE = 'fight-night/strike'
const INVITE_MS = 12_000
const HELLO_MS = 900
const STALE_MS = 7000
export const SIDE_FIGHT_INDEX = 9002
export const SIDE_FIGHTS_ENABLED = false
const bus = new MessageBus()

interface Offer { id: string; peer: string; expires: number }
type Hit = Extract<ScrapPvpMsg, { t: 'hit' }>
type Swing = Extract<ScrapPvpMsg, { t: 'swing' }>
export interface SideFight {
  id: string
  peer: string
  started: number
  seen: number
  heartbeat: number
  answering: boolean
  incoming: ScrapPvpIncoming[]
  hits: Hit[]
  sent: Set<number>
  lastSwing: number
  left: boolean
}

let offered: Offer | null = null
let invited: Offer | null = null
let current: SideFight | null = null

function outside(position: { x: number; y: number; z: number }): boolean {
  const radius = Math.hypot(position.x - CENTRE_X, position.z - CENTRE_Z)
  return Math.abs(position.y - DECK_Y) < 1.65 && radius > CIRCLE_RADIUS_M + .55 && radius < DECK_RADIUS_M - .8
}

function remote(id: string): ScrapFightActor | null {
  for (const [entity, identity] of engine.getEntitiesWith(PlayerIdentityData)) {
    if (entity === engine.PlayerEntity || identity.address.toLowerCase() !== id) continue
    const tf = Transform.getOrNull(entity)
    if (tf) return { entity, npcIndex: SIDE_FIGHT_INDEX, ...tf.position }
  }
  return null
}

function distanceTo(actor: ScrapFightActor, p: { x: number; z: number }): number {
  return Math.hypot(actor.x - p.x, actor.z - p.z)
}

function canInvite(id?: string): boolean {
  const local = localQueueId()
  const me = Transform.getOrNull(engine.PlayerEntity)
  const turn = queueView().active
  return !!local && !!me && outside(me.position) && turn?.id !== local && (!id || turn?.id !== id)
}

function nearest(): string {
  if (!canInvite()) return ''
  const me = Transform.getOrNull(engine.PlayerEntity)!
  const turn = queueView().active?.id
  let best = 4.5
  let id = ''
  for (const [entity, identity] of engine.getEntitiesWith(PlayerIdentityData)) {
    const who = identity.address.toLowerCase()
    if (!who || entity === engine.PlayerEntity || who === turn) continue
    const tf = Transform.getOrNull(entity)
    if (!tf || !outside(tf.position)) continue
    const distance = Math.hypot(tf.position.x - me.position.x, tf.position.z - me.position.z)
    if (distance >= best) continue
    best = distance
    id = who
  }
  return id
}

function nearPeer(id: string): boolean {
  if (!canInvite(id)) return false
  const actor = remote(id)
  return !!actor && outside(actor) && distanceTo(actor, Transform.get(engine.PlayerEntity).position) <= 5
}

function sendSignal(kind: string, offer: Offer): void {
  bus.emit(SIGNAL, { kind, id: offer.id, target: offer.peer })
}

function open(offer: Offer, answering: boolean): void {
  const now = Date.now()
  current = {
    id: offer.id, peer: offer.peer, started: now, seen: now, heartbeat: 0,
    answering, incoming: [], hits: [], sent: new Set(), lastSwing: 0, left: false
  }
  offered = null
  invited = null
}

export function startSideScraps(): void {
  if (!SIDE_FIGHTS_ENABLED) return
  bus.on(SIGNAL, (message, sender) => {
    const peer = sender?.toLowerCase()
    const local = localQueueId()
    if (!peer || peer === local || message?.target !== local || typeof message.id !== 'string' || message.id.length > 112) return
    const now = Date.now()
    if (message.kind === 'offer' && !current && nearPeer(peer)) {
      if (invited && invited.expires > now && invited.id !== message.id) return
      if (offered && offered.expires > now && (offered.peer !== peer || local < peer)) return
      offered = null
      invited = { peer, id: message.id, expires: now + INVITE_MS }
    } else if (message.kind === 'accept' && offered?.id === message.id && offered?.peer === peer &&
        offered.expires > now && nearPeer(peer)) {
      open(offered, false)
    } else if (message.kind === 'decline' && offered?.id === message.id && offered?.peer === peer) {
      offered = null
    }
  })
  bus.on(STRIKE, (raw, sender) => {
    const link = current
    const message = parseScrapPvpMsg(raw)
    if (!link || !message || message.bout !== link.id || message.from !== link.peer ||
        sender?.toLowerCase() !== link.peer) return
    link.seen = Date.now()
    link.answering = false
    if (message.t === 'leave') link.left = true
    else if (message.t === 'hit' && link.sent.delete(message.id) && message.maxHp === 8) link.hits.push(message)
    else if (message.t === 'swing' && Number.isSafeInteger(message.id) && message.id > link.lastSwing &&
        link.incoming.length < SCRAP_PVP_MAX_INCOMING) {
      link.lastSwing = message.id
      link.incoming.push(scrapPvpIncoming(message, link.seen))
      link.incoming.sort((a, b) => a.contactAtMs - b.contactAtMs)
    }
  })
}

export function sideFight(): SideFight | null {
  return current
}

export function sideActor(link: SideFight): ScrapFightActor | null {
  return remote(link.peer)
}

export function sideStillOutside(link: SideFight, actor: ScrapFightActor | null, now: number): boolean {
  return canInvite(link.peer) && (!actor || outside(actor)) && !link.left && now - link.seen < STALE_MS
}

export function sideName(id: string): string {
  const target = remote(id)
  return (target && AvatarBase.getOrNull(target.entity)?.name) || 'Spectator'
}

export function sendSide(link: SideFight, payload: Omit<Hit, 'from' | 'bout'> | Omit<Swing, 'from' | 'bout'> | { t: 'hello' | 'leave' }): void {
  if (payload.t === 'swing') {
    if (link.sent.size >= 12) link.sent.delete(link.sent.values().next().value!)
    link.sent.add(payload.id)
  }
  bus.emit(STRIKE, { ...payload, from: localQueueId(), bout: link.id })
}

export function tickSideLink(link: SideFight, now: number): void {
  if (now < link.heartbeat) return
  link.heartbeat = now + HELLO_MS
  if (link.answering) sendSignal('accept', { id: link.id, peer: link.peer, expires: now + 1 })
  sendSide(link, { t: 'hello' })
}

export function closeSideFight(): void {
  if (current) sendSide(current, { t: 'leave' })
  current = null
}

export function sideInviteView(): { label: string; action?: () => void; decline?: () => void } | null {
  if (!SIDE_FIGHTS_ENABLED || current || !canInvite()) return null
  const now = Date.now()
  if (invited && invited.expires <= now) invited = null
  if (offered && offered.expires <= now) offered = null
  if (invited) {
    const offer = invited
    return {
      label: `Accept ${sideName(offer.peer)}’s challenge`,
      action: () => {
        if (current || invited?.id !== offer.id || !nearPeer(offer.peer) || Date.now() >= offer.expires) return
        open(offer, true)
        sendSignal('accept', offer)
      },
      decline: () => {
        sendSignal('decline', offer)
        invited = null
      }
    }
  }
  if (offered) return { label: `Waiting for ${sideName(offered.peer)}` }
  const id = nearest()
  if (!id) return null
  return {
    label: `Challenge ${sideName(id)}`,
    action: () => {
      if (current || offered || invited || !nearPeer(id)) return
      const now = Date.now()
      offered = { peer: id, id: `${localQueueId()}:${now}`, expires: now + INVITE_MS }
      sendSignal('offer', offered)
    }
  }
}
