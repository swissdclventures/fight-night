import { engine, Entity, ParticleSystem, PBParticleSystem_SimulationSpace, Transform } from '@dcl/sdk/ecs'
import { Color4, Vector3 } from '@dcl/sdk/math'
import { DECK_Y } from './layout'

const DUST = { src: 'images/pit-smoke.png' }
const LIGHT = { puffs: 3, reach: .55, rate: 34, size: .26, emitMs: 160 }
const STRONG = { puffs: 5, reach: .95, rate: 52, size: .38, emitMs: 240 }
const LIVE_MS = 1_700
const MIN_GAP_MS = 140

const puffs: { emitters: Entity[]; stopAt: number; expiresAt: number; emitting: boolean }[] = []
let lastAt = 0
let ticking = false

function tick(): void {
  const now = Date.now()
  while (puffs.length && puffs[0]!.expiresAt <= now) {
    for (const entity of puffs.shift()!.emitters) engine.removeEntity(entity)
  }
  for (const puff of puffs) {
    if (puff.emitting && now >= puff.stopAt) {
      for (const entity of puff.emitters) ParticleSystem.getMutable(entity).rate = 0
      puff.emitting = false
    }
  }
}

export function stopWorldShockwave(): void {
  for (const puff of puffs) {
    if (!puff.emitting) continue
    for (const entity of puff.emitters) ParticleSystem.getMutable(entity).rate = 0
    puff.emitting = false
  }
}

export function playWorldShockwave(strong: boolean, impact?: { x: number; z: number }): void {
  const now = Date.now()
  if (now - lastAt < MIN_GAP_MS) return
  lastAt = now
  if (!ticking) {
    ticking = true
    engine.addSystem(tick)
  }
  const me = Transform.getOrNull(engine.PlayerEntity)
  const x = impact?.x ?? me?.position.x ?? 0
  const z = impact?.z ?? me?.position.z ?? 0
  const look = strong ? STRONG : LIGHT
  const emitters: Entity[] = []
  for (let i = 0; i < look.puffs; i += 1) {
    const angle = (i / look.puffs) * Math.PI * 2 + Math.random() * .6
    const dx = Math.cos(angle)
    const dz = Math.sin(angle)
    const entity = engine.addEntity()
    emitters.push(entity)
    Transform.create(entity, { position: Vector3.create(x + dx * look.reach * .45, DECK_Y + .1, z + dz * look.reach * .45) })
    ParticleSystem.create(entity, {
      active: true, texture: DUST, billboard: true, loop: true,
      simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
      rate: look.rate, maxParticles: 10, lifetime: 1.1, gravity: -.02,
      shape: ParticleSystem.Shape.Sphere({ radius: .16 }),
      additionalForce: Vector3.create(dx * look.reach, .32, dz * look.reach),
      initialVelocitySpeed: { start: .3, end: .8 },
      initialSize: { start: look.size * .7, end: look.size },
      sizeOverTime: { start: .8, end: 2.1 },
      initialColor: { start: Color4.create(.66, .47, .28, .5), end: Color4.create(.89, .71, .49, .62) },
      colorOverTime: { start: Color4.White(), end: Color4.create(1, 1, 1, 0) }
    })
  }
  puffs.push({ emitters, stopAt: now + look.emitMs, expiresAt: now + LIVE_MS, emitting: true })
}
