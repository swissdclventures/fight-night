import { AvatarBase, AvatarEquippedData, AvatarShape, engine, PlayerIdentityData, Transform, type Entity } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { getSceneInformation } from '~system/Runtime'
import { FIGHTER_GUARD_REFRESH_MS, FIGHTER_MOVES, type FighterMove } from '@shared/pit-show'
import { bossActor } from './boss'
import { hideAvatarOf } from './own-body'

const PROXY_ID = 'fight-night-fighter'
const BASE_BODY = 'urn:decentraland:off-chain:base-avatars:BaseMale'

let proxy: { entity: Entity; id: string; dressed: boolean; holdUntil: number; guardAt: number } | null = null
let stamp = 0
let urns: string[] = []

async function armMoves(): Promise<void> {
  try {
    const info = await getSceneInformation({})
    const hashes = new Map(info.content.map(item => [item.file.toLowerCase(), item.hash]))
    const armed: string[] = []
    for (const { path } of Object.values(FIGHTER_MOVES)) {
      const hash = hashes.get(path)
      if (hash) armed.push(`urn:decentraland:off-chain:scene-emote:${hash}-false`)
    }
    urns = armed
    if (proxy) AvatarShape.getMutable(proxy.entity).emotes = urns
  } catch {
    urns = []
  }
}

function fighterEntity(id: string): Entity | null {
  for (const [entity, identity] of engine.getEntitiesWith(PlayerIdentityData)) {
    if (entity !== engine.PlayerEntity && identity.address.toLowerCase() === id) return entity
  }
  return null
}

function dress(entity: Entity, source: Entity, name: string): boolean {
  const base = AvatarBase.getOrNull(source)
  const worn = AvatarEquippedData.getOrNull(source)
  AvatarShape.createOrReplace(entity, {
    id: PROXY_ID, name, bodyShape: base?.bodyShapeUrn || BASE_BODY,
    skinColor: base?.skinColor, hairColor: base?.hairColor, eyeColor: base?.eyesColor,
    wearables: [...(worn?.wearableUrns ?? [])], emotes: urns
  })
  return !!base && !!worn
}

function retire(): void {
  if (proxy) engine.removeEntity(proxy.entity)
  proxy = null
  hideAvatarOf(null)
}

export function watchFighter(turn: { id: string; name: string } | null, now: number, guarding = false): void {
  if (!turn) {
    if (proxy) retire()
    return
  }
  const source = fighterEntity(turn.id)
  const from = source === null ? null : Transform.getOrNull(source)
  if (source === null || !from) {
    if (proxy) retire()
    return
  }
  if (proxy && proxy.id !== turn.id) retire()
  if (!proxy) {
    const entity = engine.addEntity()
    Transform.create(entity, { position: Vector3.clone(from.position) })
    proxy = { entity, id: turn.id, dressed: dress(entity, source, turn.name), holdUntil: 0, guardAt: 0 }
    hideAvatarOf(turn.id)
  } else if (!proxy.dressed) {
    proxy.dressed = dress(proxy.entity, source, turn.name)
  }
  if (guarding && now >= proxy.holdUntil && now - proxy.guardAt >= FIGHTER_GUARD_REFRESH_MS) {
    proxy.guardAt = now
    fighterMove('block', now)
  }
  const to = Transform.getMutable(proxy.entity)
  if (now >= proxy.holdUntil) to.position = Vector3.clone(from.position)
  const boss = bossActor()
  const dx = boss ? boss.x - to.position.x : 0
  const dz = boss ? boss.z - to.position.z : 0
  to.rotation = boss && dx * dx + dz * dz > .09
    ? Quaternion.fromEulerDegrees(0, Math.atan2(dx, dz) * 180 / Math.PI, 0)
    : Quaternion.create(from.rotation.x, from.rotation.y, from.rotation.z, from.rotation.w)
}

export function fighterMove(move: FighterMove, now: number): void {
  if (!proxy) return
  const { path, holdMs } = FIGHTER_MOVES[move]
  const shape = AvatarShape.getMutable(proxy.entity)
  shape.expressionTriggerId = path
  shape.expressionTriggerTimestamp = ++stamp
  proxy.holdUntil = now + holdMs
}

export function startFighterProxy(): void {
  void armMoves()
}
