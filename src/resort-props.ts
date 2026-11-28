import { Billboard, BillboardMode, ColliderLayer, engine, Entity, GltfContainer, Transform } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { createFightHand, tintFightFist } from './pit-fists'
import { scrapTouchControls } from './plugins/scrap-platform'

export function createResortPistol(parent: Entity): Entity {
  const root = engine.addEntity()
  Transform.create(root, { parent })
  GltfContainer.create(root, { src: 'models/scrap/last-resort-water-pistol.glb',
    visibleMeshesCollisionMask: ColliderLayer.CL_NONE, invisibleMeshesCollisionMask: ColliderLayer.CL_NONE })
  showResortPistol(root, false)
  return root
}

export function showResortPistol(entity: Entity, visible: boolean, size = 1): void {
  const scale = visible ? size : .00001
  if (Transform.get(entity).scale.x !== scale) Transform.getMutable(entity).scale = Vector3.create(scale, scale, scale)
}

interface HeldResortPistol { root: Entity; mesh: Entity }

export function createHeldResortPistol(hand: Entity): HeldResortPistol {
  const root = engine.addEntity()
  Transform.create(root, { parent: hand, position: Vector3.create(.012, .067, .008) })
  const mesh = createResortPistol(root)
  showResortPistol(mesh, true)
  showResortPistol(root, false)
  const held = { root, mesh }
  faceHeldPistol(held, null)
  return held
}

export function faceHeldPistol(held: HeldResortPistol, target: Entity | null): void {
  Billboard.createOrReplace(held.root, {
    billboardMode: target === null ? BillboardMode.BM_Y : BillboardMode.BM_X | BillboardMode.BM_Y,
    targetEntity: target ?? undefined
  })
  const mesh = Transform.getMutable(held.mesh)
  mesh.rotation = Quaternion.fromEulerDegrees(0, target === null ? 90 : 180, 0)
  mesh.position = target === null ? Vector3.create(.092, .092, 0) : Vector3.create(0, .092, -.092)
}

let view: Entity | null = null
let viewHand: Entity | null = null

export function resortNozzle(): Vector3 | undefined {
  const camera = Transform.getOrNull(engine.CameraEntity)
  const held = view === null ? null : Transform.getOrNull(view)
  if (!camera || !held || held.scale.x < .01) return undefined
  const nozzle = Vector3.rotate(Vector3.create(0, .049 * held.scale.y, .176 * held.scale.z), held.rotation)
  return Vector3.add(camera.position, Vector3.rotate(Vector3.add(held.position, nozzle), camera.rotation))
}

export function poseResortPistol(visible: boolean, shotAge: number): void {
  if (!visible && view === null) return
  if (view === null) {
    view = createResortPistol(engine.CameraEntity)
    viewHand = createFightHand(view, 'models/scrap/last-resort-grip/hand')
  }
  if (visible && viewHand !== null && Transform.get(view).scale.x < .01) tintFightFist(viewHand)
  const compact = scrapTouchControls()
  showResortPistol(view, visible, compact ? .57 : .73)
  if (!visible) return
  const tf = Transform.getMutable(view)
  const pump = Math.max(0, 1 - shotAge / 150)
  tf.position = Vector3.create(compact ? .217 : .225, (compact ? -.21 : -.177) + .009 * pump, .61 - .021 * pump)
  tf.rotation = Quaternion.fromEulerDegrees(-7 - pump * 5, -17, -6)
}
