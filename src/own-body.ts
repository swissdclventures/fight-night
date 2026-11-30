import { AvatarModifierArea, AvatarModifierType, AvatarShape, engine, Entity, PlayerIdentityData, Transform } from '@dcl/sdk/ecs'
import { getConnectedPlayers } from '~system/Players'
import { getSceneInformation } from '~system/Runtime'
import { CENTRE_X, CENTRE_Z, PLOT_M } from './layout'
import {
  AVATAR_HIDE_CONNECTED_POLL_S,
  AVATAR_HIDE_REASSERT_S,
  avatarHideBox,
  avatarHidePlan,
  normalizePlayerId,
  sceneExtentFromMetadata,
  type AvatarHideRequest,
  type SceneExtent
} from '@shared/avatar-hide-rules'

const selfOwners = new Set<string>()
let hideOthers = false
let otherTarget = ''
let box: Entity | null = null
let boxKey = ''
let extent: SceneExtent | null = null
let extentRead: 'idle' | 'reading' | 'done' = 'idle'
let connected: string[] = []
let connectedReading = false
let sinceConnectedS = AVATAR_HIDE_CONNECTED_POLL_S
let sinceWriteS = 0
let systemAdded = false

export function hideAvatarOf(id: string | null): void {
  const target = normalizePlayerId(id)
  if (target === otherTarget) return
  otherTarget = target
  start()
  refreshAvatarHide()
}

export function hideOtherPlayers(on: boolean): void {
  if (on === hideOthers) return
  hideOthers = on
  start()
  refreshAvatarHide()
}

export function hideOwnBody(owner: string, hidden: boolean): boolean {
  if (hidden === selfOwners.has(owner)) return true
  if (hidden) selfOwners.add(owner)
  else selfOwners.delete(owner)
  start()
  refreshAvatarHide()
  return true
}

function requests(): AvatarHideRequest[] {
  const all: AvatarHideRequest[] = []
  if (otherTarget) all.push(new Set([otherTarget]))
  if (hideOthers) {
    const me = normalizePlayerId(PlayerIdentityData.getOrNull(engine.PlayerEntity)?.address)
    all.push(new Set(knownPlayers().map(normalizePlayerId).filter(id => id && id !== me)))
  }
  if (selfOwners.size > 0) {
    const me = normalizePlayerId(PlayerIdentityData.getOrNull(engine.PlayerEntity)?.address)
    if (me) all.push(new Set([me]))
  }
  return all
}

function knownPlayers(): string[] {
  const ids: string[] = [...connected]
  for (const [, identity] of engine.getEntitiesWith(PlayerIdentityData)) {
    if (identity.address) ids.push(identity.address)
  }
  return ids
}

function soloExcludeIds(): string[] {
  const raw = PlayerIdentityData.getOrNull(engine.PlayerEntity)?.address?.trim() ?? ''
  const ids = new Set<string>()
  if (raw && selfOwners.size === 0) {
    ids.add(raw)
    ids.add(raw.toLowerCase())
  }
  return [...ids]
}

function refreshAvatarHide(): void {
  const plan = hideOthers ? { hideAll: false, hidden: [], excludeIds: soloExcludeIds() } : avatarHidePlan(requests(), knownPlayers())
  if (!plan) {
    if (box !== null) {
      engine.removeEntity(box)
      box = null
      boxKey = ''
    }
    return
  }
  const shape = { centre: { x: CENTRE_X, y: 0, z: CENTRE_Z }, size: { x: PLOT_M, y: 800, z: PLOT_M } }
  const visible = new Set(plan.excludeIds)
  for (const [, avatar] of engine.getEntitiesWith(AvatarShape)) {
    if (avatar.id) {
      visible.add(avatar.id)
      visible.add(avatar.id.toLowerCase())
    }
  }
  const excludeIds = [...visible].sort()
  const here = hideOthers ? '' : [...new Set(knownPlayers().map(normalizePlayerId))].sort().join(',')
  const key = `${hideOthers ? 'solo' : 'shared'}|${shape.centre.x},${shape.centre.z},${shape.size.x},${shape.size.z}|${excludeIds.join(',')}|${here}`
  if (box !== null && key === boxKey) return
  boxKey = key
  sinceWriteS = 0
  if (box === null) box = engine.addEntity()
  Transform.createOrReplace(box, { position: { ...shape.centre } })
  AvatarModifierArea.createOrReplace(box, {
    area: { ...shape.size },
    excludeIds,
    modifiers: hideOthers ? [AvatarModifierType.AMT_HIDE_AVATARS, AvatarModifierType.AMT_HIDE_NAMETAGS] : [AvatarModifierType.AMT_HIDE_AVATARS]
  })
}

async function readExtent(): Promise<void> {
  try {
    const info = await getSceneInformation({})
    extent = sceneExtentFromMetadata(info?.metadataJson)
  } catch {
    extent = null
  }
  extentRead = 'done'
  refreshAvatarHide()
}

async function readConnected(): Promise<void> {
  connectedReading = true
  try {
    const answer = await getConnectedPlayers({})
    connected = (answer?.players ?? []).map(player => player.userId).filter((id): id is string => !!id)
  } catch {
    connected = []
  }
  connectedReading = false
}

function start(): void {
  if (systemAdded) return
  systemAdded = true
  engine.addSystem(dt => {
    if (extentRead === 'idle') {
      extentRead = 'reading'
      void readExtent()
    }
    const step = Number.isFinite(dt) && dt > 0 ? dt : 0
    sinceConnectedS += step
    if ((otherTarget || hideOthers || selfOwners.size > 0) && !connectedReading && sinceConnectedS >= AVATAR_HIDE_CONNECTED_POLL_S) {
      sinceConnectedS = 0
      void readConnected()
    }
    sinceWriteS += step
    if (box !== null && sinceWriteS >= AVATAR_HIDE_REASSERT_S) boxKey = ''
    refreshAvatarHide()
  })
}
