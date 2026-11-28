import { ColliderLayer, engine, GltfContainer, Transform, type Entity } from '@dcl/sdk/ecs'
import { pitSkinTone, playerFeminine } from './pit-foot'

const stems = new Map<Entity, string>()

function toned(stem: string): string {
  return `${stem}${stem.includes('bare-fist') && playerFeminine() ? '-f' : ''}-${pitSkinTone()}.glb`
}

export function tintFightFist(entity: Entity): void {
  const stem = stems.get(entity)
  if (stem === undefined) return
  const src = toned(stem)
  const model = GltfContainer.getMutable(entity)
  if (model.src !== src) model.src = src
}

export function createFightHand(parent: Entity, stem: string): Entity {
  const hand = engine.addEntity()
  Transform.create(hand, { parent })
  GltfContainer.create(hand, { src: toned(stem),
    visibleMeshesCollisionMask: ColliderLayer.CL_NONE, invisibleMeshesCollisionMask: ColliderLayer.CL_NONE })
  stems.set(hand, stem)
  return hand
}

export function createFightFist(parent: Entity, right: boolean): Entity {
  return createFightHand(parent, `models/scrap/bare-fist/${right ? 'right' : 'left'}`)
}
