import { AudioSource, engine, PlayerIdentityData, Transform, type Entity } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { showCall, showCallWins, type ShowCall, type ShowEvent } from '@shared/pit-show'
import { bossActor } from './boss'
import { fighterMove } from './fighter-proxy'
import { startDefeatShow } from './defeat-fx'
import { soundEnabled } from './fight-night-sound'
import { playFloorImpact } from './floor-dust'
import { BOSS_CHEST_HEIGHT, CENTRE_X, CENTRE_Z, DECK_Y } from './layout'
import { playSweat } from './pit-sweat'
import { playWorldShockwave } from './shockwave'

let call: (ShowCall & { at: number }) | null = null
let later: { at: number; run: () => void }[] = []
let cue: Entity | null = null
let thump: Entity | null = null
let blockTake = 0
let cheerUntil = 0
let cheerKind: 'cheer' | 'celebrate' = 'cheer'

function fighterSpot(id: string): { x: number; z: number } | null {
  for (const [entity, identity] of engine.getEntitiesWith(PlayerIdentityData)) {
    if (identity.address.toLowerCase() !== id) continue
    const position = Transform.getOrNull(entity)?.position
    if (position) return { x: position.x, z: position.z }
  }
  return null
}

function playCue(clip: string, volume: number): void {
  if (!soundEnabled('crowd')) return
  if (cue === null) {
    cue = engine.addEntity()
    Transform.create(cue)
  }
  AudioSource.createOrReplace(cue, { audioClipUrl: clip, playing: true, loop: false, volume, global: true, currentTime: 0 })
}

function playThump(clip: string, volume: number): void {
  if (!soundEnabled('crowd')) return
  if (thump === null) {
    thump = engine.addEntity()
    Transform.create(thump, { position: Vector3.create(CENTRE_X, DECK_Y + 1.4, CENTRE_Z) })
  }
  AudioSource.createOrReplace(thump, { audioClipUrl: clip, playing: true, loop: false, volume, global: false, currentTime: 0 })
}

export function applyShowEvent(event: ShowEvent, fighter: { id: string; name: string }, now: number): void {
  const next = showCall(event, fighter.name)
  if (next && showCallWins(next, call, now)) call = { ...next, at: now }
  const boss = bossActor()
  if (event.k === 'swing') fighterMove(event.move, now)
  else if (event.k === 'block') fighterMove('block', now)
  else if (event.k === 'weave') fighterMove(event.dir === 'right' ? 'dodge_right' : 'dodge_left', now)
  else if (event.k === 'hurt') fighterMove(event.heavy ? 'hurt_heavy' : 'hurt', now)
  else if (event.k === 'finish') fighterMove('finisher', now)
  else if (event.k === 'kick') fighterMove('front_kick', now)
  else if (event.k === 'lost') {
    fighterMove('collapse', now)
    startDefeatShow()
  }
  else if (event.k === 'ko') later.push({ at: now + 3100, run: () => fighterMove('victory', Date.now()) })
  if (event.k === 'down' || event.k === 'ko') {
    cheerUntil = now + (event.k === 'ko' ? 6000 : 3500)
    cheerKind = event.k === 'ko' ? 'celebrate' : 'cheer'
  }
  if (event.k === 'bell') playCue('sounds/pit/crowd-roar-2.mp3', .7)
  else if (event.k === 'block') playThump(`sounds/pit/block-${blockTake++ % 3}.wav`, event.perfect ? 1 : .8)
  else if (event.k === 'hit' && event.clean && boss) {
    playSweat({ x: boss.x, y: boss.y + BOSS_CHEST_HEIGHT, z: boss.z }, boss.x, boss.z)
    playWorldShockwave(false, boss)
  } else if (event.k === 'hurt' && event.heavy) {
    const spot = fighterSpot(fighter.id)
    if (spot) playWorldShockwave(true, spot)
  } else if (event.k === 'phase') {
    playCue('sounds/pit/phase-sting.mp3', .7)
    later.push({ at: now + 260, run: () => playCue('sounds/pit/landlord-roar.mp3', .8) })
    if (boss) playWorldShockwave(true, boss)
  } else if (event.k === 'down' || event.k === 'ko') {
    later.push({ at: now + (event.k === 'ko' ? 790 : 460), run: () => {
      const landed = bossActor()
      if (!landed) return
      playFloorImpact(landed)
      playWorldShockwave(true, landed)
    } })
  } else if (event.k === 'kick' && boss) {
    playWorldShockwave(false, boss)
  } else if (event.k === 'lost') {
    later.push({ at: now + 600, run: () => {
      const spot = fighterSpot(fighter.id)
      if (spot) playFloorImpact(spot)
    } })
  }
}

export function tickRingsideShow(now: number): void {
  if (!later.length) return
  const due = later.filter(item => now >= item.at)
  if (!due.length) return
  later = later.filter(item => now < item.at)
  for (const item of due) item.run()
}

export function clearRingsideShow(): void {
  call = null
  later = []
  cheerUntil = 0
}

export function cheerPrompt(now: number): 'cheer' | 'celebrate' | null {
  return now < cheerUntil ? cheerKind : null
}

export function ringsideCall(now: number): (ShowCall & { alpha: number }) | null {
  if (!call) return null
  const age = now - call.at
  if (age >= call.holdMs) return null
  return { ...call, alpha: Math.max(0, Math.min(1, age / 120, (call.holdMs - age) / 400)) }
}
