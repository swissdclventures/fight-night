import { AudioSource, engine, Material, MaterialTransparencyMode, MeshRenderer, Transform, type Entity } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import type { WaterBurst } from '@shared/pit-last-resort'
import { scrapTouchControls } from './plugins/scrap-platform'

const HIDDEN = Vector3.create(.00001, .00001, .00001)
const DROPLET_LIFE = .58
const DROP_COLORS = [Color4.create(.37, .81, .96, .67), Color4.create(.73, .95, 1, .82)]

interface Droplet {
  entity: Entity
  origin: Vector3
  velocity: Vector3
  size: number
  age: number
}

let jet: readonly Entity[] = []
let splashAudio: Entity
let spray: { burst: WaterBurst; elapsed: number; duration: number } | undefined
const droplets: Droplet[] = []
let nextDroplet = 0

function waterMaterial(entity: Entity, tint: Color4): void {
  Material.setPbrMaterial(entity, {
    albedoColor: tint, roughness: .17, metallic: .06,
    emissiveColor: Color3.create(.08, .28, .36), emissiveIntensity: .52,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND
  })
}

function playWater(entity: Entity, position: Vector3, clip: string, volume: number): void {
  Transform.getMutable(entity).position = position
  AudioSource.createOrReplace(entity, {
    audioClipUrl: `sounds/pit/${clip}.wav`,
    playing: true, loop: false, global: false, currentTime: 0, volume
  })
}

function splashAt(burst: WaterBurst): void {
  const count = scrapTouchControls() ? 16 : 24
  const dx = burst.end.x - burst.start.x
  const dz = burst.end.z - burst.start.z
  const flat = Math.hypot(dx, dz) || 1
  const origin = Vector3.add(burst.end, Vector3.create(-.06 * dx / flat, .01, -.06 * dz / flat))
  for (let i = 0; i < count; i += 1) {
    const index = nextDroplet++ % (count * 2)
    if (!droplets[index]) {
      const entity = engine.addEntity()
      Transform.create(entity, { scale: HIDDEN })
      MeshRenderer.setSphere(entity)
      waterMaterial(entity, DROP_COLORS[index % DROP_COLORS.length]!)
      droplets[index] = { entity, origin, velocity: Vector3.Zero(), size: 0, age: 0 }
    }
    const drop = droplets[index]!
    const angle = i * 2.39996 + Math.random() * .25
    const speed = 1.9 + Math.random() * 2.7
    drop.origin = origin
    drop.velocity = Vector3.create(Math.cos(angle) * speed - dx / flat * .35,
      .85 + Math.random() * 2.3, Math.sin(angle) * speed - dz / flat * .35)
    drop.size = .023 + Math.random() * .045
    drop.age = 0
  }
  playWater(splashAudio, burst.end, 'water-splash', .83)
}

function poseJet(entity: Entity, back: Vector3, head: Vector3, width: number): void {
  const dx = head.x - back.x
  const dy = head.y - back.y
  const dz = head.z - back.z
  const path = Transform.getMutable(entity)
  path.position = Vector3.lerp(back, head, .5)
  path.rotation = Quaternion.fromEulerDegrees(90 - Math.atan2(dy, Math.hypot(dx, dz)) * 180 / Math.PI,
    Math.atan2(dx, dz) * 180 / Math.PI, 0)
  path.scale = Vector3.create(width, Math.hypot(dx, dy, dz), width)
}

function tick(dt: number): void {
  const eye = Transform.getOrNull(engine.CameraEntity)?.position
  for (const drop of droplets) {
    if (!drop || drop.age >= DROPLET_LIFE) continue
    const t = drop.age += dt
    const tf = Transform.getMutable(drop.entity)
    tf.position = Vector3.add(drop.origin, Vector3.create(drop.velocity.x * t,
      drop.velocity.y * t - 6.7 * t * t, drop.velocity.z * t))
    const size = drop.size * Math.min(1, Math.max(0, (DROPLET_LIFE - t) / .24))
    tf.scale = size > 0 && (!eye || Vector3.distance(eye, tf.position) > .48)
      ? Vector3.create(size, size * 1.48, size) : HIDDEN
  }
  if (!spray) return
  spray.elapsed += dt
  const { elapsed, duration, burst } = spray
  const progress = Math.min(1, elapsed / duration)
  if (progress === 1) {
    for (const entity of jet) Transform.getMutable(entity).scale = HIDDEN
    if (burst.soaked) splashAt(burst)
    spray = undefined
    return
  }
  for (const [i, entity] of jet.entries()) {
    const tip = Math.max(0, progress - i * .15)
    const tail = Math.max(0, tip - .125)
    poseJet(entity, Vector3.lerp(burst.start, burst.end, tail), Vector3.lerp(burst.start, burst.end, tip),
      .033 - i * .006)
  }
}

export function showWaterBurst(burst: WaterBurst): void {
  if (jet.length === 0) {
    jet = [0, 1, 2].map(i => {
      const entity = engine.addEntity()
      Transform.create(entity, { scale: HIDDEN })
      MeshRenderer.setCylinder(entity, .22, .46)
      waterMaterial(entity, DROP_COLORS[i % DROP_COLORS.length]!)
      return entity
    })
    splashAudio = engine.addEntity()
    Transform.create(splashAudio)
    engine.addSystem(tick)
  }
  playWater(jet[0]!, burst.start, 'water-squirt', .71)
  spray = { burst, elapsed: 0, duration: Math.max(.09, Math.min(.23, Vector3.distance(burst.start, burst.end) / 29)) }
}
