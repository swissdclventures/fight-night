import {
  AvatarModifierArea,
  AvatarModifierType,
  AvatarShape,
  engine,
  Entity,
  PlayerIdentityData,
  Transform
} from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { CENTRE_X, CENTRE_Z, PLOT_M } from './layout'

const REFRESH_S = 1
const AREA = Vector3.create(PLOT_M, 800, PLOT_M)

const owners = new Set<string>()
let box: Entity | null = null
let otherBox: Entity | null = null
let otherTarget = ''
let otherKey = ''
let excludedKey = ''
let sinceS = 0
let systemOn = false

function everyoneElse(): string[] {
  const me = PlayerIdentityData.getOrNull(engine.PlayerEntity)?.address?.toLowerCase() ?? ''
  const ids = new Set<string>()
  for (const [, identity] of engine.getEntitiesWith(PlayerIdentityData)) {
    const id = identity.address?.toLowerCase()
    if (id && id !== me) ids.add(id)
  }
  for (const [, avatar] of engine.getEntitiesWith(AvatarShape)) {
    if (!avatar.id) continue
    ids.add(avatar.id)
    ids.add(avatar.id.toLowerCase())
  }
  return [...ids].sort()
}

function sync(): void {
  if (owners.size === 0) {
    if (box !== null) {
      engine.removeEntity(box)
      box = null
      excludedKey = ''
    }
    return
  }
  const excludeIds = everyoneElse()
  const key = excludeIds.join('|')
  if (box !== null && key === excludedKey) return
  if (box === null) {
    box = engine.addEntity()
    Transform.create(box, { position: Vector3.create(CENTRE_X, 0, CENTRE_Z) })
  }
  AvatarModifierArea.createOrReplace(box, {
    area: AREA,
    modifiers: [AvatarModifierType.AMT_HIDE_AVATARS],
    excludeIds
  })
  excludedKey = key
}

function everyoneBut(target: string): string[] {
  const ids = new Set<string>()
  for (const [, identity] of engine.getEntitiesWith(PlayerIdentityData)) {
    const id = identity.address?.toLowerCase()
    if (id && id !== target) ids.add(id)
  }
  for (const [, avatar] of engine.getEntitiesWith(AvatarShape)) {
    if (!avatar.id) continue
    ids.add(avatar.id)
    ids.add(avatar.id.toLowerCase())
  }
  return [...ids].sort()
}

function syncOther(): void {
  if (!otherTarget) {
    if (otherBox !== null) {
      engine.removeEntity(otherBox)
      otherBox = null
      otherKey = ''
    }
    return
  }
  const excludeIds = everyoneBut(otherTarget)
  const key = `${otherTarget}>${excludeIds.join('|')}`
  if (otherBox !== null && key === otherKey) return
  if (otherBox === null) {
    otherBox = engine.addEntity()
    Transform.create(otherBox, { position: Vector3.create(CENTRE_X, 0, CENTRE_Z) })
  }
  AvatarModifierArea.createOrReplace(otherBox, { area: AREA, modifiers: [AvatarModifierType.AMT_HIDE_AVATARS], excludeIds })
  otherKey = key
}

function tick(dt: number): void {
  if (owners.size === 0 && !otherTarget) return
  sinceS += dt
  if (sinceS < REFRESH_S) return
  sinceS = 0
  sync()
  syncOther()
}

export function hideAvatarOf(id: string | null): void {
  const target = id?.toLowerCase() ?? ''
  if (target === otherTarget) return
  otherTarget = target
  if (!systemOn) {
    systemOn = true
    engine.addSystem(tick)
  }
  syncOther()
}

export function hideOwnBody(owner: string, hidden: boolean): boolean {
  if (hidden) owners.add(owner)
  else owners.delete(owner)
  if (!systemOn) {
    systemOn = true
    engine.addSystem(tick)
  }
  sync()
  return true
}
