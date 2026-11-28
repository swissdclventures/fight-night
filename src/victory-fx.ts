import { AudioSource, LightSource, ParticleSystem, Transform, engine, type Entity } from '@dcl/sdk/ecs'
import { Color3, Color4, Vector3 } from '@dcl/sdk/math'
import { VICTORY_DURATION_MS, VICTORY_FIRE_MS, VICTORY_KO_MS, type VictoryFrame } from '@shared/pit-victory'
import { flareArena } from './arena'
import { setVictoryMusic } from './fight-night-sound'
import { CIRCLE_RADIUS_M, CENTRE_X, CENTRE_Z, FIGHT_FLOOR_Y } from './layout'
import { stirCrowd, stormRing } from './crowd'

const COUNT = 30
const TAU = Math.PI * 2
const WAVE_STEP_MS = 19
let flames: Entity[] = []
let lights: Entity[] = []
let ignition: Entity | null = null
let sounded = false
let cheered = false
let saluted = false
let live = false
let staged = false
let stormed = false
let chanted = false
let nextFlare = 0
let cue: Entity | null = null

function playCue(clip: string, volume: number): void {
  if (cue === null) {
    cue = engine.addEntity()
    Transform.create(cue)
  }
  AudioSource.createOrReplace(cue, { audioClipUrl: clip, playing: true, loop: false, volume, global: true, currentTime: 0 })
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

export function presentVictory(frame: VictoryFrame | null): void {
  if (!frame || frame.ageMs >= VICTORY_DURATION_MS) {
    if (staged) {
      staged = stormed = chanted = false
      setVictoryMusic(false)
    }
    if (!live) return
    live = false
    sounded = cheered = saluted = false
    for (const entity of flames) ParticleSystem.getMutable(entity).active = false
    for (const entity of lights) {
      if (LightSource.has(entity)) LightSource.deleteFrom(entity)
    }
    if (ignition !== null && AudioSource.has(ignition)) AudioSource.getMutable(ignition).playing = false
    return
  }
  const age = frame.ageMs
  if (!staged) {
    staged = true
    nextFlare = 0
    if (age < 1_500) playCue('sounds/pit/ko-boom.mp3', 1)
    setVictoryMusic(true)
  }
  if (age >= nextFlare) {
    nextFlare = age + 1_400
    flareArena()
  }
  if (!stormed && age >= VICTORY_KO_MS) {
    stormed = true
    stormRing((VICTORY_DURATION_MS - age) / 1000)
    stirCrowd('celebrate')
  }
  if (!chanted && age >= VICTORY_KO_MS + 2_600) {
    chanted = true
    if (age < 9_000) playCue('sounds/pit/crowd-rent-paid.mp3', .85)
  }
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
  if (!cheered && age >= VICTORY_FIRE_MS + 2_400) {
    cheered = true
    stirCrowd('celebrate')
  }
  if (!saluted && age >= VICTORY_FIRE_MS + 5_600) {
    saluted = true
    stirCrowd('celebrate')
  }
  for (let i = 0; i < flames.length; i++) {
    const offset = (i + frame.style * 8) % COUNT
    const start = Math.min(offset, COUNT - offset) * WAVE_STEP_MS
    const active = burn >= start && age < VICTORY_DURATION_MS - 900 + start
    const entity = flames[i]!
    if (ParticleSystem.get(entity).active !== active) ParticleSystem.getMutable(entity).active = active
  }
  const glow = Math.max(0, Math.min(1, burn / 570, (VICTORY_DURATION_MS - age) / 700))
  for (let i = 0; i < lights.length; i++) {
    const phase = Math.floor(age / 75) * .075 + i * .7
    const intensity = Math.round((36_000 + 4_800 * Math.sin(phase * 8)) * glow)
    const entity = lights[i]!
    const source = LightSource.getOrNull(entity)
    if (intensity <= 0) {
      if (source) LightSource.deleteFrom(entity)
    } else if (!source) {
      LightSource.create(entity, { type: LightSource.Type.Point({}), color: Color3.create(1, .62, .36), intensity, range: 7 })
    } else if (source.intensity !== intensity) LightSource.getMutable(entity).intensity = intensity
  }
}
