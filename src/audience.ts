import {
  AvatarAnchorPointType, AvatarAttach, AvatarBase, Billboard, BillboardMode, engine, type Entity, InputAction, inputSystem,
  PlayerIdentityData, TextShape, Transform
} from '@dcl/sdk/ecs'
import { Color4, Vector3 } from '@dcl/sdk/math'
import { MessageBus } from '@dcl/sdk/message-bus'
import { relayEmit, relayOn } from './relay'
import { triggerSceneEmote } from '~system/RestrictedActions'
import {
  acceptReaction, AUDIENCE_COOLDOWN_MS, AUDIENCE_EMOTE, AUDIENCE_FEED_LINES, AUDIENCE_FEED_MS, AUDIENCE_KINDS,
  audienceCooldown, audienceLine, emptyAudience, readAudienceKind, type AudienceKind
} from '@shared/pit-audience'
import { answerAudience } from './crowd'
import { CENTRE_X, CENTRE_Z, DECK_RADIUS_M, DECK_Y } from './layout'
import { nightDriveView } from './night-drive'
import { localQueueId, queueView } from './queue'
import { cheerPrompt } from './ringside-show'

const CHANNEL = 'pit-crowd/react'
const KEYS = [InputAction.IA_ACTION_3, InputAction.IA_ACTION_4, InputAction.IA_ACTION_5, InputAction.IA_ACTION_6] as const
const bus = new MessageBus()
const held = [false, false, false, false]
let state = emptyAudience()
let feed: { text: string; at: number }[] = []
let surgeCall: { text: string; at: number } | null = null
let lastSentAt = -Infinity

const BUBBLE_MS = 2000
const BUBBLE_TEXT: Record<AudienceKind, string> = { cheer: 'YEAH!', boo: 'BOOO!', clap: 'CLAP CLAP!', celebrate: 'WOOO!' }
const BUBBLE_TINT: Record<AudienceKind, Color4> = {
  cheer: Color4.create(.96, .93, .86, 1), boo: Color4.create(.86, .1, .06, 1),
  clap: Color4.create(.96, .93, .86, 1), celebrate: Color4.create(1, .78, .3, 1)
}
const bubbles = new Map<string, { anchor: Entity; text: Entity; at: number }>()

function showBubble(id: string, kind: AudienceKind, now: number): void {
  const old = bubbles.get(id)
  if (old) {
    engine.removeEntity(old.text)
    engine.removeEntity(old.anchor)
  }
  const anchor = engine.addEntity()
  AvatarAttach.create(anchor, {
    avatarId: id === localQueueId() ? undefined : id, anchorPointId: AvatarAnchorPointType.AAPT_NAME_TAG
  })
  const text = engine.addEntity()
  Transform.create(text, { parent: anchor, position: Vector3.create(0, .42, 0) })
  Billboard.create(text, { billboardMode: BillboardMode.BM_Y })
  TextShape.create(text, {
    text: BUBBLE_TEXT[kind], fontSize: 3.2, textColor: BUBBLE_TINT[kind],
    outlineWidth: .22, outlineColor: { r: .03, g: 0, b: 0 }
  })
  bubbles.set(id, { anchor, text, at: now })
}

function tickBubbles(now: number): void {
  for (const [id, bubble] of bubbles) {
    const age = now - bubble.at
    if (age >= BUBBLE_MS) {
      engine.removeEntity(bubble.text)
      engine.removeEntity(bubble.anchor)
      bubbles.delete(id)
      continue
    }
    const pop = Math.min(1, age / 140) * Math.min(1, (BUBBLE_MS - age) / 300)
    const transform = Transform.getMutable(bubble.text)
    transform.position = Vector3.create(0, .42 + age / 4000, 0)
    transform.scale = Vector3.create(pop, pop, pop)
  }
}

function nameOf(id: string): string {
  for (const [entity, identity] of engine.getEntitiesWith(PlayerIdentityData)) {
    if (identity.address.toLowerCase() === id) return AvatarBase.getOrNull(entity)?.name || 'Someone'
  }
  return 'Someone'
}

function watchingAFight(): boolean {
  const local = localQueueId()
  const turn = queueView().active
  const me = Transform.getOrNull(engine.PlayerEntity)?.position
  return !!local && !!me && turn?.fighting === true && turn.id !== local && !nightDriveView() &&
    Math.abs(me.y - DECK_Y) < 4 && Math.hypot(me.x - CENTRE_X, me.z - CENTRE_Z) <= DECK_RADIUS_M
}

const heardReactions: string[] = []

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function hearReaction(message: any, sender: string | undefined): void {
  const id = typeof sender === 'string' ? sender.toLowerCase() : ''
  const kind = readAudienceKind(message?.kind)
  if (!id || id === 'self' || id === localQueueId() || id.length > 80 || !kind) return
  const tag = `${id}:${Number.isFinite(message?.at) ? message.at : Date.now()}`
  if (heardReactions.includes(tag)) return
  heardReactions.push(tag)
  if (heardReactions.length > 64) heardReactions.shift()
  receive(id, nameOf(id), kind, Date.now())
}

function receive(id: string, name: string, kind: AudienceKind, now: number): void {
  if (queueView().active?.fighting !== true || nightDriveView()) return
  const result = acceptReaction(state, id, kind, now)
  if (!result.accepted) return
  state = result.state
  feed = [...feed.filter(line => now - line.at < AUDIENCE_FEED_MS), { text: audienceLine(name, kind), at: now }].slice(-AUDIENCE_FEED_LINES)
  if (result.surge) surgeCall = { text: result.surge === 'up' ? 'THE CROWD GOES WILD' : 'THE CROWD TURNS', at: now }
  answerAudience(kind, result.surge !== null)
  showBubble(id, kind, now)
}

export function audienceReact(kind: AudienceKind): void {
  const now = Date.now()
  if (!watchingAFight() || now - lastSentAt < AUDIENCE_COOLDOWN_MS) return
  lastSentAt = now
  bus.emit(CHANNEL, { kind, at: now })
  relayEmit(CHANNEL, { kind, at: now })
  void triggerSceneEmote({ src: AUDIENCE_EMOTE[kind], loop: false })
  const local = localQueueId()
  receive(local, AvatarBase.getOrNull(engine.PlayerEntity)?.name || 'You', kind, now)
}

export function audienceView(now: number) {
  if (!watchingAFight()) return null
  const prompt = cheerPrompt(now)
  return {
    cooldown: audienceCooldown(lastSentAt, now),
    prompt,
    feed: feed.filter(line => now - line.at < AUDIENCE_FEED_MS).map(line => ({
      text: line.text, alpha: Math.max(0, Math.min(1, (AUDIENCE_FEED_MS - (now - line.at)) / 500))
    })),
    surge: surgeCall && now - surgeCall.at < 2600 ? surgeCall.text : ''
  }
}

function tick(): void {
  tickBubbles(Date.now())
  const active = watchingAFight()
  KEYS.forEach((action, index) => {
    const down = inputSystem.isPressed(action)
    if (active && down && !held[index]) audienceReact(AUDIENCE_KINDS[index]!)
    held[index] = down
  })
}

export function startAudience(): void {
  bus.on(CHANNEL, hearReaction)
  relayOn(CHANNEL, hearReaction)
  engine.addSystem(tick)
}
