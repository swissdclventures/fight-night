import { AudioSource, Transform, engine, type Entity } from '@dcl/sdk/ecs'
import { flareArena, quakeIsland } from './arena'
import { stormRing, wildCrowd } from './crowd'
import { soundEnabled } from './fight-night-sound'

const SHOW_S = 8.5
const BODY_LANDS_MS = 720
let cry: Entity | null = null
let jeer: Entity | null = null
let startedAt = 0
let landed = false
let ticking = false

function cue(entity: Entity | null, clip: string, volume: number): Entity {
  const target = entity ?? engine.addEntity()
  if (entity === null) Transform.create(target)
  AudioSource.createOrReplace(target, { audioClipUrl: clip, playing: true, loop: false, global: true, volume, currentTime: 0 })
  return target
}

function tick(): void {
  if (!startedAt) return
  const age = Date.now() - startedAt
  if (!landed && age >= BODY_LANDS_MS) {
    landed = true
    quakeIsland(.75)
  }
  if (age >= SHOW_S * 1000) startedAt = 0
}

export function startDefeatShow(): void {
  startedAt = Date.now()
  landed = false
  cry = cue(cry, 'sounds/scrap/hurt-heavy.wav', .95)
  if (soundEnabled('crowd')) jeer = cue(jeer, 'sounds/pit/crowd-jeer.mp3', .85)
  stormRing(SHOW_S)
  wildCrowd(SHOW_S)
  flareArena()
  if (!ticking) {
    ticking = true
    engine.addSystem(tick)
  }
}

export function stopDefeatShow(): void {
  startedAt = 0
  for (const entity of [cry, jeer]) {
    if (entity !== null && AudioSource.getOrNull(entity)?.playing) AudioSource.getMutable(entity).playing = false
  }
}
