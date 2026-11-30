import { AvatarShape, engine, Entity, PBAvatarShape, Transform } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { backgroundMayDress, npcLookKey, npcReadyAt } from '@shared/npc-load'

const firstSeen = new Map<string, number>()
const readyAt = new Map<Entity, number>()
const HIDDEN = Vector3.create(.02, .02, .02)
const startedAt = Date.now()
const undressed: { entity: Entity; wearables: string[] }[] = []
let backgroundOpen = false
let backgroundWatch = false

export function createBackgroundNpcAvatar(entity: Entity, shape: PBAvatarShape): void {
  if (backgroundOpen) {
    createNpcAvatar(entity, shape)
    return
  }
  createNpcAvatar(entity, { ...shape, wearables: [] })
  undressed.push({ entity, wearables: [...shape.wearables] })
  if (!backgroundWatch) {
    backgroundWatch = true
    engine.addSystem(watchBackground)
  }
}

export function openBackgroundAvatars(): void {
  if (backgroundOpen) return
  backgroundOpen = true
  for (const { entity, wearables } of undressed.splice(0)) {
    const shape = AvatarShape.getMutableOrNull(entity)
    if (shape) shape.wearables = wearables
  }
}

function watchBackground(): void {
  if (backgroundMayDress(Date.now(), startedAt, backgroundOpen)) {
    openBackgroundAvatars()
    engine.removeSystem(watchBackground)
  }
}

export function createNpcAvatar(entity: Entity, shape: PBAvatarShape, now = Date.now()): void {
  AvatarShape.create(entity, shape)
  noteBirth(entity, shape, now)
}

export function redressNpcAvatar(entity: Entity, shape: PBAvatarShape, now = Date.now()): void {
  AvatarShape.createOrReplace(entity, shape)
  noteBirth(entity, shape, now)
}

function noteBirth(entity: Entity, shape: PBAvatarShape, now: number): void {
  const look = npcLookKey(shape.bodyShape ?? '', shape.wearables)
  if (!firstSeen.has(look)) firstSeen.set(look, now)
  readyAt.set(entity, npcReadyAt(now, firstSeen.get(look)!))
}

export function npcAvatarReady(entity: Entity, now = Date.now()): boolean {
  const at = readyAt.get(entity)
  return at !== undefined && now >= at
}

export function stageNpcAvatar(entity: Entity, position: Vector3, rotation: Quaternion, shape: PBAvatarShape): void {
  Transform.createOrReplace(entity, { position, rotation, scale: HIDDEN })
  createNpcAvatar(entity, shape)
}

export function hideNpcAvatar(entity: Entity): void {
  const transform = Transform.getMutableOrNull(entity)
  if (transform) transform.scale = HIDDEN
}

export function showNpcAvatar(entity: Entity): void {
  const transform = Transform.getMutableOrNull(entity)
  if (transform) transform.scale = Vector3.One()
}
