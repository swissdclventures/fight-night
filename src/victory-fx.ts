import { AudioSource, LightSource, ParticleSystem, Transform, engine, type Entity } from '@dcl/sdk/ecs'
import { Color3, Color4, Vector3 } from '@dcl/sdk/math'
import {
  chantBeat, VICTORY_CHANT_CLIP_MS, VICTORY_CHANT_MS, VICTORY_DURATION_MS, VICTORY_FANFARE_CLIP_MS, VICTORY_FANFARE_MS,
  VICTORY_FIRE_MS, VICTORY_KO_MS,
  VICTORY_MUSIC_LEVEL, VICTORY_MUSIC_UNDER_CHANT, type VictoryFrame
} from '@shared/pit-victory'
import { flareArena } from './arena'
import { setVictoryMusic, soundEnabled } from './fight-night-sound'
import { CIRCLE_RADIUS_M, CENTRE_X, CENTRE_Z, FIGHT_FLOOR_Y } from './layout'
import { stormRing, wildCrowd } from './crowd'

const COUNT = 30
const FOUNTAINS = 6
const TAU = Math.PI * 2
const WAVE_STEP_MS = 19
const ROAR_CLIP_MS = 11_100
let flames: Entity[] = []
let lights: Entity[] = []
let fountains: Entity[] = []
let rain: Entity | null = null
let ignition: Entity | null = null
let sounded = false
let live = false
let staged = false
let stormed = false
let chanted = false
let fanfared = false
let partying = false
let nextFlare = 0
let shownAge: number | null = null
const cues: Record<'boom' | 'chant' | 'roar' | 'fanfare', Entity | null> = { boom: null, chant: null, roar: null, fanfare: null }

export function victoryAge(): number | null {
  return shownAge
}

function playCue(slot: keyof typeof cues, clip: string, volume: number, fromMs = 0): void {
  if (slot === 'fanfare' ? !soundEnabled('music') : slot !== 'boom' && !soundEnabled('crowd')) return
  if (cues[slot] === null) {
    cues[slot] = engine.addEntity()
    Transform.create(cues[slot]!)
  }
  AudioSource.createOrReplace(cues[slot]!, {
    audioClipUrl: clip, playing: true, loop: false, volume, global: true, currentTime: Math.max(0, fromMs) / 1000
  })
}

function stopCues(): void {
  for (const entity of Object.values(cues)) {
    if (entity !== null && AudioSource.getOrNull(entity)?.playing) AudioSource.getMutable(entity).playing = false
  }
}

function ringPoint(index: number, count: number, radius: number, height: number) {
  const theta = index * TAU / count
  return Vector3.create(CENTRE_X + Math.sin(theta) * radius, FIGHT_FLOOR_Y + height, CENTRE_Z + Math.cos(theta) * radius)
}

function createFire(): void {
  for (let i = 0; i < COUNT; i++) {
    const entity = engine.addEntity()
    flames.push(entity)
    Transform.create(entity, { position: ringPoint(i, COUNT, CIRCLE_RADIUS_M, .07) })
    ParticleSystem.create(entity, {
      active: false, rate: 18, maxParticles: 12, lifetime: .58, loop: true, billboard: true, blendMode: 1,
      texture: { src: 'images/pit-flame.png' },
      shape: ParticleSystem.Shape.Cone({ radius: .37, angle: 12 }),
      gravity: -1.48,
      initialVelocitySpeed: { start: .14, end: .73 },
      initialSize: { start: .43, end: .76 },
      sizeOverTime: { start: .9, end: 1.09 },
      initialColor: { start: Color4.create(1, .72, .30, .64), end: Color4.create(1, .95, .74, .86) },
      colorOverTime: { start: Color4.White(), end: Color4.create(1, .32, .08, 0) }
    })
  }
  for (let i = 0; i < 3; i++) {
    const entity = engine.addEntity()
    lights.push(entity)
    Transform.create(entity, { position: ringPoint(i, 3, 2.9, 1.12) })
  }
  ignition = engine.addEntity()
  Transform.create(ignition, { position: ringPoint(0, COUNT, 0, .56) })
}

function createParty(): void {
  rain = engine.addEntity()
  Transform.create(rain, { position: ringPoint(0, 1, 0, 6.2) })
  ParticleSystem.create(rain, {
    active: false, rate: 46, maxParticles: 150, lifetime: 3.1, loop: true, billboard: true,
    texture: { src: 'images/pit-bill.png' },
    shape: ParticleSystem.Shape.Box({ size: Vector3.create(9, .2, 9) }),
    gravity: .42,
    initialVelocitySpeed: { start: .1, end: .9 },
    initialSize: { start: .2, end: .34 },
    colorOverTime: { start: Color4.White(), end: Color4.create(1, 1, 1, .85) }
  })
  for (let i = 0; i < FOUNTAINS; i++) {
    const entity = engine.addEntity()
    fountains.push(entity)
    Transform.create(entity, { position: ringPoint(i, FOUNTAINS, CIRCLE_RADIUS_M + 1.1, .1) })
    ParticleSystem.create(entity, {
      active: false, rate: 60, maxParticles: 70, lifetime: 1.1, loop: true, billboard: true, blendMode: 1,
      texture: { src: 'images/pit-flame.png' },
      shape: ParticleSystem.Shape.Cone({ radius: .12, angle: 10 }),
      gravity: -.8,
      initialVelocitySpeed: { start: .2, end: 1.1 },
      initialSize: { start: .1, end: .22 },
      initialColor: { start: Color4.create(1, .86, .4, 1), end: Color4.create(1, 1, .82, 1) },
      colorOverTime: { start: Color4.White(), end: Color4.create(1, .5, .12, 0) }
    })
  }
}

function setParty(raining: boolean, bursting: boolean): void {
  if (rain === null) {
    if (!raining && !bursting) return
    createParty()
  }
  if (ParticleSystem.get(rain!).active !== raining) ParticleSystem.getMutable(rain!).active = raining
  for (const entity of fountains) {
    if (ParticleSystem.get(entity).active !== bursting) ParticleSystem.getMutable(entity).active = bursting
  }
}

export function presentVictory(frame: VictoryFrame | null): void {
  if (!frame || frame.ageMs >= VICTORY_DURATION_MS) {
    shownAge = null
    if (staged) {
      staged = stormed = chanted = fanfared = false
      setVictoryMusic(false)
      stopCues()
    }
    if (partying) {
      partying = false
      setParty(false, false)
    }
    if (!live) return
    live = false
    sounded = false
    for (const entity of flames) ParticleSystem.getMutable(entity).active = false
    for (const entity of lights) {
      if (LightSource.has(entity)) LightSource.deleteFrom(entity)
    }
    if (ignition !== null && AudioSource.has(ignition)) AudioSource.getMutable(ignition).playing = false
    return
  }
  const age = frame.ageMs
  shownAge = age
  if (!staged) {
    staged = true
    nextFlare = 0
    if (age < 1_500) playCue('boom', 'sounds/pit/ko-boom.mp3', 1)
  }
  const beat = chantBeat(age)
  const fanfareOn = age >= VICTORY_FANFARE_MS && age < VICTORY_FANFARE_MS + VICTORY_FANFARE_CLIP_MS
  setVictoryMusic(true, fanfareOn ? 0 : beat ? VICTORY_MUSIC_UNDER_CHANT : VICTORY_MUSIC_LEVEL)
  if (!fanfared && age >= VICTORY_FANFARE_MS) {
    fanfared = true
    if (age - VICTORY_FANFARE_MS < VICTORY_FANFARE_CLIP_MS - 1_500) {
      playCue('fanfare', 'sounds/pit/victory-fanfare.mp3', 1, age - VICTORY_FANFARE_MS)
    }
  }
  if (age >= nextFlare) {
    nextFlare = age + (age < VICTORY_KO_MS ? 1_400 : 450)
    flareArena()
  }
  if (!stormed && age >= VICTORY_KO_MS) {
    stormed = true
    const left = (VICTORY_DURATION_MS - age) / 1000
    stormRing(left)
    wildCrowd(left)
    if (age - VICTORY_KO_MS < ROAR_CLIP_MS - 1_500) playCue('roar', 'sounds/pit/crowd-wild.mp3', .5, age - VICTORY_KO_MS)
  }
  if (!chanted && age >= VICTORY_CHANT_MS) {
    chanted = true
    if (age - VICTORY_CHANT_MS < VICTORY_CHANT_CLIP_MS - 1_500) {
      playCue('chant', 'sounds/pit/crowd-rent-paid-short.mp3', .85, age - VICTORY_CHANT_MS)
    }
  }
  partying = age >= VICTORY_KO_MS
  setParty(partying && age < VICTORY_DURATION_MS - 900, !!beat && (beat.punch > 0 || beat.lit === 3))
  if (age < VICTORY_FIRE_MS) return
  if (ignition === null) createFire()
  live = true
  const burn = age - VICTORY_FIRE_MS
  if (!sounded && ignition !== null) {
    sounded = true
    if (burn < 1_500) AudioSource.createOrReplace(ignition, {
      audioClipUrl: 'sounds/pit/victory-fire.wav', playing: true, loop: false, volume: .90, global: true
    })
  }
  for (let i = 0; i < flames.length; i++) {
    const offset = (i + frame.style * 8) % COUNT
    const start = Math.min(offset, COUNT - offset) * WAVE_STEP_MS
    const active = burn >= start && age < VICTORY_DURATION_MS - 900 + start
    const entity = flames[i]!
    if (ParticleSystem.get(entity).active !== active) ParticleSystem.getMutable(entity).active = active
  }
  const glow = Math.max(0, Math.min(1, burn / 570, (VICTORY_DURATION_MS - age) / 700))
  const punch = beat?.punch ?? 0
  for (let i = 0; i < lights.length; i++) {
    const phase = Math.floor(age / 75) * .075 + i * .7
    const intensity = Math.round((36_000 + 4_800 * Math.sin(phase * 8) + 30_000 * punch) * glow)
    const entity = lights[i]!
    const source = LightSource.getOrNull(entity)
    if (intensity <= 0) {
      if (source) LightSource.deleteFrom(entity)
    } else if (!source) {
      LightSource.create(entity, { type: LightSource.Type.Point({}), color: Color3.create(1, .62, .36), intensity, range: 7 })
    } else if (source.intensity !== intensity) LightSource.getMutable(entity).intensity = intensity
  }
}
