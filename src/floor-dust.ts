import { AssetLoad, AudioSource, engine, Entity, ParticleSystem, PBParticleSystem_SimulationSpace, Transform } from '@dcl/sdk/ecs'
import { Color4, Vector3 } from '@dcl/sdk/math'
import { DECK_Y } from './layout'

const DUST = { src: 'images/pit-smoke.png' }
const BODY_LANDING_CLIP = 'sounds/pit/body-landing.wav'
const EMIT_MS = 260
const LIVE_MS = 2_050
const impacts: { emitters: Entity[]; stopAt: number; expiresAt: number; emitting: boolean }[] = []
let landingAudio: { personal: Entity; spatial: Entity } | null = null

export function preloadFloorImpact(): void {
  if (landingAudio) return
  function source(global: boolean): Entity {
    const entity = engine.addEntity()
    Transform.create(entity)
    AudioSource.create(entity, { audioClipUrl: BODY_LANDING_CLIP, volume: 1, global, loop: false, playing: false })
    return entity
  }
  landingAudio = { personal: source(true), spatial: source(false) }
  AssetLoad.create(landingAudio.personal, { assets: [BODY_LANDING_CLIP, DUST.src] })
  engine.addSystem(tickImpacts)
}

function tickImpacts(): void {
  const now = Date.now()
  while (impacts.length && impacts[0].expiresAt <= now) {
    for (const entity of impacts.shift()!.emitters) engine.removeEntity(entity)
  }
  for (const impact of impacts) {
    if (impact.emitting && now >= impact.stopAt) {
      for (const entity of impact.emitters) ParticleSystem.getMutable(entity).rate = 0
      impact.emitting = false
    }
  }
}

export function playFloorImpact(at: { x: number; z: number }, ownLanding = false): void {
  preloadFloorImpact()
  const audio = ownLanding ? landingAudio!.personal : landingAudio!.spatial
  Transform.getMutable(audio).position = Vector3.create(at.x, DECK_Y + .15, at.z)
  AudioSource.playSound(audio, BODY_LANDING_CLIP)

  const emitters: Entity[] = []
  function emitter(offsetX: number, offsetZ: number): Entity {
    const entity = engine.addEntity()
    emitters.push(entity)
    Transform.create(entity, { position: Vector3.create(at.x + offsetX, DECK_Y + .13, at.z + offsetZ) })
    return entity
  }
  const now = Date.now()
  impacts.push({ emitters, stopAt: now + EMIT_MS, expiresAt: now + LIVE_MS, emitting: true })

  const dust = {
    active: true, texture: DUST, billboard: true, loop: true,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
    colorOverTime: { start: Color4.White(), end: Color4.create(1, 1, 1, 0) }
  }

  for (const side of [-1, 1]) {
    ParticleSystem.create(emitter(side * .28, side * .17), {
      ...dust, rate: 66, maxParticles: 22, lifetime: 1.55, gravity: -.035,
      shape: ParticleSystem.Shape.Sphere({ radius: .22 }),
      additionalForce: Vector3.create(side * .23, .48, side * .24),
      initialVelocitySpeed: { start: .42, end: 1.12 },
      initialSize: { start: .31, end: .64 },
      sizeOverTime: { start: .8, end: 2.4 },
      initialColor: { start: Color4.create(.66, .47, .28, .61), end: Color4.create(.89, .71, .49, .76) }
    })
  }

  ParticleSystem.create(emitter(0, 0), {
    ...dust, rate: 49, maxParticles: 14, lifetime: .56, gravity: .48,
    shape: ParticleSystem.Shape.Sphere({ radius: .34 }),
    additionalForce: Vector3.create(0, .85, 0),
    initialVelocitySpeed: { start: .72, end: 2.2 },
    initialSize: { start: .025, end: .09 },
    initialColor: { start: Color4.create(.51, .34, .19, .60), end: Color4.create(.82, .62, .36, .86) }
  })
}
