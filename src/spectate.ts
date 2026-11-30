import { MessageBus } from '@dcl/sdk/message-bus'
import { PIT_SOLO_ONLY, type PitTurn } from '@shared/pit-queue'
import type { DrinkOffer } from '@shared/pit-arcade'
import { LAST_RESORT_SHOTS, type LastResortFrame } from '@shared/pit-last-resort'
import { VICTORY_DURATION_MS, type VictoryFrame } from '@shared/pit-victory'
import { landlordLevel } from '@shared/pit-boss'
import { SCRAP_HOOK_CUE_MS, type ScrapHookSide } from '@shared/scrap-moves'
import { observeBoss, type BossFrame } from './boss'
import { RESORT_RIVAL_COUNT, RESORT_SUPPORT_COUNT, stirCrowd, type CrowdMoment } from './crowd'
import { localQueueId, queueView } from './queue'
import { AudioSource, engine, Transform, type Entity } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { CENTRE_X, CENTRE_Z, DECK_Y, PLOT_M } from './layout'
import { freshShowEvents, nextClockOffset, readShowEvents, recentShowEvents, showPlaybackAt, type ShowEvent, type StampedShowEvent } from '@shared/pit-show'
import { applyShowEvent, clearRingsideShow } from './ringside-show'
import { relayEmit, relayOn, RELAY_SEND_GAP_MS } from './relay'

const CHANNEL = 'pit-queue/fight'
type HookCue = { side: ScrapHookSide; ageMs: number }
const bus = new MessageBus()
let nextFrameAt = 0
let incoming: {
  key: string; frame: BossFrame; drink: DrinkOffer | null; resort: LastResortFrame | null;
  victory: VictoryFrame | null; hook: HookCue | null; heardAt: number; sentAt: number
} | null = null
let outgoingCue: { key: string; at: number; kind: CrowdMoment; who?: 'player' | 'boss' } | null = null
let outgoingEvents: (StampedShowEvent & { at: number })[] = []
let outgoingKey = ''
let eventNumber = 0
let seenEvent = 0
let heardAt = 0
let clockOffset = Number.POSITIVE_INFINITY
let playback: { at: number; event: ShowEvent; fighter: { id: string; name: string } }[] = []
let frames: { at: number; key: string; frame: BossFrame; me: { x: number; y: number; z: number } | null }[] = []
const FRAME_KEEP = 24
export interface FightStats {
  you: number; youMax: number; him: number; himMax: number; downs: number; leftMs: number; landed: number; hurt: number; phase: number; guard: number; level: number
}
let stats: FightStats | null = null
let thud: Entity | null = null

function readStats(value: Partial<FightStats> | undefined): FightStats | null {
  if (!value) return null
  const list = [value.you, value.youMax, value.him, value.himMax, value.downs, value.leftMs, value.landed, value.hurt, value.phase, value.guard]
  if (!list.every(item => typeof item === 'number' && Number.isFinite(item) && item >= 0)) return null
  return { ...value, level: landlordLevel(typeof value.level === 'number' ? value.level : 1).level } as FightStats
}

function playThud(clip: string, volume: number): void {
  if (thud === null) {
    thud = engine.addEntity()
    Transform.create(thud, { position: Vector3.create(CENTRE_X, DECK_Y + 1.4, CENTRE_Z) })
  }
  AudioSource.createOrReplace(thud, { audioClipUrl: clip, playing: true, loop: false, volume, global: false, currentTime: 0 })
}

export function attemptKey(turn: Pick<PitTurn, 'id' | 'number' | 'used'>): string {
  return `${turn.id}:${turn.number}:${turn.used}`
}

function readResort(value: LastResortFrame | undefined): LastResortFrame | null {
  if (!value || (value.phase !== 'offer' && value.phase !== 'showdown') ||
      !Number.isInteger(value.supporter) || value.supporter < 0 || value.supporter >= RESORT_SUPPORT_COUNT ||
      !Number.isInteger(value.rival) || value.rival < 0 || value.rival >= RESORT_RIVAL_COUNT ||
      !Number.isInteger(value.shots) || value.shots < 0 || value.shots > LAST_RESORT_SHOTS ||
      typeof value.allyRevealed !== 'boolean' || typeof value.allyHit !== 'boolean' ||
      (value.result !== null && !['won', 'time', 'rush', 'ally', 'empty'].includes(value.result))) return null
  const player = value.aim?.player
  const direction = value.aim?.direction
  const aim = value.phase === 'showdown' && !value.result && player && direction &&
    [player.x, player.y, player.z, direction.x, direction.y, direction.z].every(Number.isFinite) &&
    player.x >= 0 && player.x <= PLOT_M && player.z >= 0 && player.z <= PLOT_M &&
    Math.abs(player.y - DECK_Y) <= 5 && Math.abs(Math.hypot(direction.x, direction.y, direction.z) - 1) < .05
  const burst = value.water
  const water = value.phase === 'showdown' && burst && typeof burst.soaked === 'boolean' &&
    [burst.start, burst.end].every(p => p && [p.x, p.y, p.z].every(Number.isFinite) &&
      p.x >= 0 && p.x <= PLOT_M && p.z >= 0 && p.z <= PLOT_M && Math.abs(p.y - DECK_Y) <= 5) &&
    Math.hypot(burst.start.x - burst.end.x, burst.start.y - burst.end.y, burst.start.z - burst.end.z) <= 16
  return { ...value, aim: aim ? value.aim : undefined, water: water ? burst : undefined }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function hearFight(message: any, sender: string | undefined): void {
    const turn = queueView().active
    if (!turn?.fighting || turn.id === localQueueId() || sender?.toLowerCase() !== turn.id ||
        !message || message.key !== attemptKey(turn)) return
    const frame = message.frame as BossFrame | undefined
    if (!frame || typeof frame.clip !== 'string' || typeof frame.loop !== 'boolean' ||
        ![frame.sequence, frame.x, frame.y, frame.z, frame.qx, frame.qy, frame.qz, frame.qw].every(Number.isFinite)) return
    const sentAt = Number.isFinite(message.sentAt) ? Number(message.sentAt) : 0
    if (incoming && incoming.key === message.key &&
        (frame.sequence < incoming.frame.sequence || sentAt < incoming.sentAt)) return
    if (incoming?.key !== message.key) {
      heardAt = 0
      stats = null
      seenEvent = 0
      clockOffset = Number.POSITIVE_INFINITY
      playback = []
      frames = []
      clearRingsideShow()
    }
    const received = Date.now()
    clockOffset = nextClockOffset(clockOffset, received, sentAt)
    for (const event of freshShowEvents(readShowEvents(message.events), seenEvent)) {
      seenEvent = event.n
      playback.push({ at: showPlaybackAt(received, sentAt, event.a ?? 0, clockOffset), event: event.e, fighter: turn })
    }
    playback.sort((a, b) => a.at - b.at)
    const me = message.me
    const spot = me && [me.x, me.y, me.z].every(Number.isFinite) && me.x >= 0 && me.x <= PLOT_M && me.z >= 0 && me.z <= PLOT_M &&
      Math.abs(me.y - DECK_Y) <= 5 ? { x: me.x, y: me.y, z: me.z } : null
    frames.push({ at: showPlaybackAt(received, sentAt, 0, clockOffset), key: message.key, frame, me: spot })
    frames.sort((a, b) => a.at - b.at)
    if (frames.length > FRAME_KEEP) frames = frames.slice(-FRAME_KEEP)
    const next = readStats(message.stats)
    if (next && stats) {
      if (next.landed > stats.landed) playThud(`sounds/pit/heavy-${next.landed % 3}.wav`, 1)
      else if (next.hurt > stats.hurt) playThud(`sounds/pit/body-${next.hurt % 3}.wav`, 1)
    }
    if (next) stats = next
    const drink = message.drink as DrinkOffer | undefined
    const victory = message.victory as VictoryFrame | undefined
    const hook = message.hook as HookCue | undefined
    incoming = {
      key: message.key, frame, heardAt: Date.now(), sentAt, resort: readResort(message.resort),
      victory: victory && (victory.style === 0 || victory.style === 1) && Number.isFinite(victory.ageMs) &&
        victory.ageMs >= 0 && victory.ageMs <= VICTORY_DURATION_MS ? victory : null,
      hook: hook && (hook.side === 'left' || hook.side === 'right') &&
        Number.isFinite(hook.ageMs) && hook.ageMs >= 0 && hook.ageMs < SCRAP_HOOK_CUE_MS ? hook : null,
      drink: drink && (drink.kind === 'burger' || drink.kind === 'energy') &&
        Number.isInteger(drink.holder) && drink.holder >= 0 && drink.holder < 4 ? drink : null
    }
    const cue = message.cue
    if (cue && Number.isFinite(cue.at) && cue.at > heardAt && (cue.kind === 'hit' || cue.kind === 'down')) {
      heardAt = cue.at
      stirCrowd(cue.kind, cue.who === 'player' || cue.who === 'boss' ? cue.who : undefined)
    }
}

function tickPlayback(): void {
  if (!playback.length) return
  const now = Date.now()
  while (playback.length && playback[0]!.at <= now) {
    const { event, fighter } = playback.shift()!
    applyShowEvent(event, fighter, now)
  }
}

export function startSpectating(): void {
  if (PIT_SOLO_ONLY) return
  bus.on(CHANNEL, hearFight)
  relayOn(CHANNEL, hearFight)
  engine.addSystem(tickPlayback)
}

export function broadcastFight(
  turn: PitTurn, now: number, drink: DrinkOffer | null, resort: LastResortFrame | null,
  moment?: CrowdMoment, victory?: VictoryFrame | null, fightStats?: FightStats, hook?: HookCue | null,
  showEvents: readonly ShowEvent[] = [], who?: 'player' | 'boss'
): void {
  if (PIT_SOLO_ONLY) return
  const key = attemptKey(turn)
  if (outgoingKey !== key) {
    outgoingKey = key
    outgoingEvents = []
    eventNumber = 0
  }
  for (const e of showEvents) outgoingEvents.push({ n: ++eventNumber, at: now, e })
  outgoingEvents = recentShowEvents(outgoingEvents, now)
  if (moment) outgoingCue = { key, at: now, kind: moment, who }
  if (now < nextFrameAt) return
  nextFrameAt = now + 135
  const frame = observeBoss()
  const cue = outgoingCue?.key === key && now - outgoingCue.at < 600 ? outgoingCue : undefined
  const events = outgoingEvents.map(({ n, e, at }) => ({ n, e, a: Math.max(0, now - at) }))
  if (!frame) return
  const here = Transform.getOrNull(engine.PlayerEntity)?.position
  const me = here ? { x: here.x, y: here.y, z: here.z } : undefined
  const payload = { key, frame, me, drink, resort, victory, cue, stats: fightStats, hook, events, sentAt: now }
  bus.emit(CHANNEL, payload)
  relayEmit(CHANNEL, payload as unknown as Record<string, unknown>, RELAY_SEND_GAP_MS)
}

export function watchedStats(turn: PitTurn, now: number): FightStats | null {
  return stats && incoming?.key === attemptKey(turn) && now - incoming.heardAt < 2500 ? stats : null
}

export function watchedPhase(turn: PitTurn, now: number): 0 | 1 | 2 {
  const phase = watchedStats(turn, now)?.phase
  return phase === 1 || phase === 2 ? phase : 0
}

export function watchedGuard(turn: PitTurn, now: number): boolean {
  return watchedStats(turn, now)?.guard === 1
}

export function watchedFighterSpot(turn: PitTurn): { x: number; y: number; z: number } | null {
  const key = attemptKey(turn)
  if (incoming?.key !== key || Date.now() - incoming.heardAt > 3000) return null
  const now = Date.now()
  let shown: { x: number; y: number; z: number } | null = null
  for (const item of frames) {
    if (item.key !== key || !item.me) continue
    if (item.at <= now || shown === null) shown = item.me
    if (item.at > now) break
  }
  return shown
}

export function watchedFrame(turn: PitTurn): BossFrame | null {
  const key = attemptKey(turn)
  if (incoming?.key !== key) return null
  const now = Date.now()
  let shown: BossFrame | null = null
  for (const item of frames) {
    if (item.key !== key) continue
    if (item.at <= now || shown === null) shown = item.frame
    if (item.at > now) break
  }
  return shown ?? incoming.frame
}

export function watchedHook(turn: PitTurn, now: number): ScrapHookSide | null {
  if (!incoming?.hook || incoming.key !== attemptKey(turn)) return null
  return incoming.hook.ageMs + Math.max(0, now - incoming.heardAt) < SCRAP_HOOK_CUE_MS ? incoming.hook.side : null
}

export function watchedDrink(turn: PitTurn, now: number): DrinkOffer | null {
  return incoming?.key === attemptKey(turn) && now - incoming.heardAt < 1800 ? incoming.drink : null
}

export function watchedLastResort(turn: PitTurn, now: number): LastResortFrame | null {
  return incoming?.key === attemptKey(turn) && now - incoming.heardAt < 1800 ? incoming.resort : null
}

export function watchedVictory(turn: PitTurn, now: number): VictoryFrame | null {
  if (!incoming?.victory || incoming.key !== attemptKey(turn) || now - incoming.heardAt >= 1800) return null
  return { ...incoming.victory, ageMs: incoming.victory.ageMs + Math.max(0, now - incoming.heardAt) }
}
