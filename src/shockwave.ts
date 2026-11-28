import { engine, Entity, Material, MaterialTransparencyMode, MeshRenderer, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Vector3 } from '@dcl/sdk/math'
import { DECK_Y } from './layout'

const START_RADIUS_M = 0.6
const LIGHT = { radiusM: 3.2, ms: 700 }
const STRONG = { radiusM: 5.6, ms: 1100 }
const PEAK_ALPHA = 0.32

let disc: Entity | null = null
let startedAt = 0
let wave = LIGHT

function setAlpha(alpha: number): void {
  if (disc === null) return
  Material.setPbrMaterial(disc, {
    albedoColor: Color4.create(1, 0.8, 0.5, alpha),
    emissiveColor: Color3.create(1, 0.66, 0.28),
    emissiveIntensity: 2,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
    castShadows: false,
    roughness: 1,
    metallic: 0
  })
}

function tick(): void {
  if (disc === null || startedAt === 0) return
  const u = (Date.now() - startedAt) / wave.ms
  const tf = Transform.getMutable(disc)
  if (u >= 1) {
    stopWorldShockwave()
    return
  }
  const eased = 1 - (1 - u) * (1 - u)
  const radius = START_RADIUS_M + (wave.radiusM - START_RADIUS_M) * eased
  tf.scale = Vector3.create(radius * 2, 0.02, radius * 2)
  setAlpha(PEAK_ALPHA * (1 - u))
}

export function stopWorldShockwave(): void {
  startedAt = 0
  if (disc !== null) Transform.getMutable(disc).scale = Vector3.Zero()
}

function ensure(): Entity {
  if (disc !== null) return disc
  disc = engine.addEntity()
  Transform.create(disc, { position: Vector3.create(0, DECK_Y + 0.03, 0), scale: Vector3.Zero() })
  MeshRenderer.setCylinder(disc, 0.5, 0.5)
  setAlpha(0)
  engine.addSystem(tick)
  return disc
}

export function playWorldShockwave(strong: boolean, impact?: { x: number; z: number }): void {
  const entity = ensure()
  const me = Transform.getOrNull(engine.PlayerEntity)
  const tf = Transform.getMutable(entity)
  tf.position = Vector3.create(impact?.x ?? me?.position.x ?? 0, DECK_Y + 0.03, impact?.z ?? me?.position.z ?? 0)
  wave = strong ? STRONG : LIGHT
  startedAt = Date.now()
}
