import { Material, MeshRenderer, Transform, engine, type Entity } from '@dcl/sdk/ecs'
import { Color4, Vector3 } from '@dcl/sdk/math'

const COUNT = 6
const LIFETIME = 0.24
let drops: Entity[] = []
let origin = Vector3.Zero()
let direction = Vector3.Forward()
let elapsed = LIFETIME

function tick(dt: number): void {
  if (elapsed >= LIFETIME) return
  elapsed = Math.min(LIFETIME, elapsed + dt)
  for (const [i, entity] of drops.entries()) {
    const t = elapsed
    const speed = 0.8 + i * 0.17
    const spread = (i - (COUNT - 1) / 2) * 0.52
    const tf = Transform.getMutable(entity)
    tf.position = Vector3.create(
      origin.x + (direction.x * speed + direction.z * spread) * t,
      origin.y + (0.9 + (i % 3) * 0.35) * t - 4.9 * t * t,
      origin.z + (direction.z * speed - direction.x * spread) * t
    )
    const size = Math.max(0.0001, 0.019 * (1 - t / LIFETIME))
    tf.scale = Vector3.create(size, size * 1.7, size)
  }
}

export function playSweat(at: { x: number; y: number; z: number }, bossX: number, bossZ: number): void {
  if (!drops.length) {
    drops = Array.from({ length: COUNT }, () => {
      const entity = engine.addEntity()
      Transform.create(entity)
      MeshRenderer.setSphere(entity)
      Material.setPbrMaterial(entity, { albedoColor: Color4.create(0.64, 0.80, 0.86, 1), roughness: 0.16 })
      return entity
    })
    engine.addSystem(tick)
  }
  const player = Transform.getOrNull(engine.PlayerEntity)
  const dx = bossX - (player?.position.x ?? bossX)
  const dz = bossZ - (player?.position.z ?? bossZ - 1)
  const distance = Math.hypot(dx, dz) || 1
  direction = Vector3.create(dx / distance, 0, dz / distance)
  origin = Vector3.subtract(Vector3.create(at.x, at.y, at.z), Vector3.scale(direction, 0.13))
  elapsed = 0
  tick(0)
}
