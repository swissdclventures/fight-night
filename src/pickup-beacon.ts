import { engine, Entity, LightSource, ParticleSystem, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Vector3 } from '@dcl/sdk/math'

export interface PickupBeacon { root: Entity; motes: Entity; light: Entity; shown: string; bright: boolean }

export const BEACON_TINT = {
  burger: Color3.create(1, .72, .28),
  energy: Color3.create(.42, .85, 1),
  pistol: Color3.create(.56, 1, .3)
} as const
export type BeaconKind = keyof typeof BEACON_TINT

const HIDDEN = Vector3.create(.0001, .0001, .0001)
const CALM = { rate: 7, light: 260 }
const NEAR = { rate: 13, light: 620 }

function motes(tint: Color3, rate: number, active: boolean) {
  return {
    active, rate, maxParticles: 26, lifetime: 1.5, loop: true, billboard: true, blendMode: 1,
    texture: { src: 'images/pit-smoke.png' },
    shape: ParticleSystem.Shape.Cone({ radius: .2, angle: 9 }),
    gravity: -.12,
    initialVelocitySpeed: { start: .16, end: .42 },
    initialSize: { start: .05, end: .12 },
    sizeOverTime: { start: 1, end: .35 },
    initialColor: { start: Color4.create(tint.r, tint.g, tint.b, .34), end: Color4.create(tint.r, tint.g, tint.b, .56) },
    colorOverTime: { start: Color4.White(), end: Color4.create(1, 1, 1, 0) }
  }
}

export function createPickupBeacon(parent: Entity): PickupBeacon {
  const root = engine.addEntity()
  Transform.create(root, { parent, scale: HIDDEN })
  const emitter = engine.addEntity()
  Transform.create(emitter, { parent: root, position: Vector3.create(0, .1, 0) })
  ParticleSystem.create(emitter, motes(BEACON_TINT.burger, CALM.rate, false))
  const light = engine.addEntity()
  Transform.create(light, { parent: root, position: Vector3.create(0, .7, 0) })
  LightSource.create(light, { type: LightSource.Type.Point({}), active: false, color: BEACON_TINT.burger, intensity: CALM.light, range: 2.6 })
  return { root, motes: emitter, light, shown: '', bright: false }
}

export function showPickupBeacon(beacon: PickupBeacon, kind: BeaconKind | null, _time: number, inReach = false): void {
  if (kind === null) {
    if (beacon.shown) {
      beacon.shown = ''
      Transform.getMutable(beacon.root).scale = HIDDEN
      ParticleSystem.getMutable(beacon.motes).active = false
      LightSource.getMutable(beacon.light).active = false
    }
    return
  }
  if (beacon.shown === kind && beacon.bright === inReach) return
  beacon.shown = kind
  beacon.bright = inReach
  const tint = BEACON_TINT[kind]
  const level = inReach ? NEAR : CALM
  ParticleSystem.createOrReplace(beacon.motes, motes(tint, level.rate, true))
  const light = LightSource.getMutable(beacon.light)
  light.active = true
  light.color = tint
  light.intensity = level.light
  Transform.getMutable(beacon.root).scale = Vector3.One()
}
