import { AvatarBase, engine, InputAction, inputSystem, PlayerIdentityData, Transform } from '@dcl/sdk/ecs'
import { MessageBus } from '@dcl/sdk/message-bus'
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

function receive(id: string, name: string, kind: AudienceKind, now: number): void {
  if (queueView().active?.fighting !== true || nightDriveView()) return
  const result = acceptReaction(state, id, kind, now)
  if (!result.accepted) return
  state = result.state
  feed = [...feed.filter(line => now - line.at < AUDIENCE_FEED_MS), { text: audienceLine(name, kind), at: now }].slice(-AUDIENCE_FEED_LINES)
  if (result.surge) surgeCall = { text: result.surge === 'up' ? 'THE CROWD GOES WILD' : 'THE CROWD TURNS', at: now }
  answerAudience(kind, result.surge !== null)
}

export function audienceReact(kind: AudienceKind): void {
  const now = Date.now()
  if (!watchingAFight() || now - lastSentAt < AUDIENCE_COOLDOWN_MS) return
  lastSentAt = now
  bus.emit(CHANNEL, { kind })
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
  const active = watchingAFight()
  KEYS.forEach((action, index) => {
    const down = inputSystem.isPressed(action)
    if (active && down && !held[index]) audienceReact(AUDIENCE_KINDS[index]!)
    held[index] = down
  })
}

export function startAudience(): void {
  bus.on(CHANNEL, (message, sender) => {
    const id = typeof sender === 'string' ? sender.toLowerCase() : ''
    const kind = readAudienceKind(message?.kind)
    if (!id || id === 'self' || id === localQueueId() || id.length > 80 || !kind) return
    receive(id, nameOf(id), kind, Date.now())
  })
  engine.addSystem(tick)
}
