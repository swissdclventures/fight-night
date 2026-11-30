import { AudioSource, engine, Entity, Transform } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { soundChannel } from '@shared/sound-channel'
import { CENTRE_X, CENTRE_Z, DECK_Y } from './layout'

type Channel = 'crowd' | 'music' | 'effects'
type Intensity = 0 | 1 | 2
interface Deck { entity: Entity; clip: string; gain: number; rate: number; target: number; playing: boolean }
const enabled = { crowd: true, music: true, effects: true }
const heldEffects = new Map<Entity, number>()
const EFFECTS_GATE_PRIORITY = 0
const BED = 'sounds/pit/fight-night-bed.mp3'
const FIGHT = 'sounds/pit/fight-music.mp3'
const FRANTIC = 'sounds/pit/fight-music-frantic.mp3'
const VICTORY = 'sounds/pit/victory-music.mp3'
const FADE_S = .6
const decks: Deck[] = []
let nightDriveAudio = false
let fightLive = false
let intensity: Intensity = 0
let victory = false
let victoryLevel = .6

export function setVictoryMusic(active: boolean, level = .6): void {
  victory = active
  victoryLevel = level
}

export function soundEnabled(channel: Channel): boolean {
  if (channel === 'effects') return enabled.effects
  return enabled[channel] && !nightDriveAudio
}

export function musicSwitchOn(): boolean {
  return enabled.music
}

export function toggleSound(channel: Channel): void {
  enabled[channel] = !enabled[channel]
  tickMusic(0)
  gateEffects()
}

function gateEffects(): void {
  const off = !enabled.effects
  if (!off && !heldEffects.size) return
  for (const [entity, source] of engine.getEntitiesWith(AudioSource)) {
    if (soundChannel(source.audioClipUrl) !== 'effects') continue
    if (off) {
      const volume = source.volume ?? 1
      if (volume > 0) {
        heldEffects.set(entity, volume)
        AudioSource.getMutable(entity).volume = 0
      }
    } else {
      const volume = heldEffects.get(entity)
      if (volume !== undefined) AudioSource.getMutable(entity).volume = volume
    }
  }
  if (!off) heldEffects.clear()
}

export function setNightDriveAudio(active: boolean): void {
  nightDriveAudio = active
  tickMusic(0)
}

export function setFightMusic(active: boolean): void {
  if (active === fightLive) return
  fightLive = active
  if (!active) intensity = 0
}

export function setFightIntensity(level: Intensity): void {
  intensity = level
}

export function fightIntensity(): Intensity {
  return fightLive ? intensity : 0
}

function wanted(): [string, number] {
  if (victory) return [VICTORY, victoryLevel]
  if (!fightLive) return [BED, .55]
  return intensity === 2 ? [FRANTIC, .4] : [FIGHT, intensity === 1 ? .42 : .34]
}

function tickMusic(dt: number): void {
  if (!decks.length) return
  const on = soundEnabled('music')
  const [clip, level] = wanted()
  let active = decks.find(deck => deck.clip === clip)
  if (!active) {
    active = decks[0]!.gain <= decks[1]!.gain ? decks[0]! : decks[1]!
    active.clip = clip
    active.gain = 0
    active.playing = on
    AudioSource.createOrReplace(active.entity, { audioClipUrl: clip, playing: on, loop: true, global: true, volume: 0 })
  }
  for (const deck of decks) {
    const target = deck === active && on ? level : 0
    if (target !== deck.target) {
      deck.rate = Math.max(.05, Math.abs(target - deck.gain)) / FADE_S
      deck.target = target
    }
    const gain = on ? deck.gain + Math.max(-deck.rate * dt, Math.min(deck.rate * dt, deck.target - deck.gain)) : 0
    const playing = on && (gain > 0 || deck.target > 0)
    if (playing !== deck.playing) {
      deck.playing = playing
      AudioSource.getMutable(deck.entity).playing = playing
    }
    if (Math.abs(gain - deck.gain) > .0005 || (gain === 0 && deck.gain !== 0)) {
      deck.gain = gain
      AudioSource.getMutable(deck.entity).volume = gain
    }
  }
}

export function startFightNightSound(): void {
  for (let i = 0; i < 2; i += 1) {
    const entity = engine.addEntity()
    Transform.create(entity, { position: Vector3.create(CENTRE_X, DECK_Y, CENTRE_Z) })
    AudioSource.create(entity, { audioClipUrl: BED, playing: false, loop: true, global: true, volume: 0 })
    decks.push({ entity, clip: i ? '' : BED, gain: 0, rate: 1, target: 0, playing: false })
  }
  engine.addSystem(tickMusic)
  engine.addSystem(gateEffects, EFFECTS_GATE_PRIORITY)
}
