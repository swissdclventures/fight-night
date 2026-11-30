import { AvatarBase, AvatarEquippedData, AvatarShape, engine, PlayerIdentityData, Transform, type Entity } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { getSceneInformation } from '~system/Runtime'
import { FIGHTER_ATTACKS, FIGHTER_GUARD_REFRESH_MS, FIGHTER_MOVES, type FighterMove } from '@shared/pit-show'
import {
  npcAvatarId, standInCoversFighter, standInGone, standInKey, standInLunge, standInNeedsDress, standInShownGap, warmUpStep,
  type StandInLook
} from '@shared/stand-in'
import { bossActor } from './boss'
import { CENTRE_X, CENTRE_Z, DECK_Y } from './layout'
import { hideAvatarOf } from './own-body'
import { createNpcAvatar, redressNpcAvatar } from './npc-avatar'

const PROXY_ID = npcAvatarId('fight-night-fighter')
const MOVE_PATHS = Object.values(FIGHTER_MOVES).map(move => move.path)
const BASE_BODY = 'urn:decentraland:off-chain:base-avatars:BaseMale'

let proxy: {
  entity: Entity; id: string; key: string; dressedAt: number; lostAt: number; holdUntil: number; guardAt: number
  fallen: boolean; lungeAt: number; lungeMs: number
} | null = null
let stamp = 0
let urns: string[] = []
let warmUp: { entity: Entity; startedAt: number; step: number } | null = null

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

function lookOf(source: Entity): StandInLook {
  const base = AvatarBase.getOrNull(source)
  const worn = AvatarEquippedData.getOrNull(source)
  return {
    body: base?.bodyShapeUrn || BASE_BODY, skin: base?.skinColor, hair: base?.hairColor, eyes: base?.eyesColor,
    wearables: worn?.wearableUrns ?? []
  }
}

function dress(entity: Entity, look: StandInLook): void {
  redressNpcAvatar(entity, {
    id: PROXY_ID, name: '', bodyShape: look.body, skinColor: look.skin, hairColor: look.hair, eyeColor: look.eyes,
    wearables: [...look.wearables], emotes: urns
  })
}

function retire(): void {
  if (proxy) engine.removeEntity(proxy.entity)
  proxy = null
  hideAvatarOf(null)
}

export function watchFighter(turn: { id: string; name: string } | null, now: number, guarding = false, health: number | null = null,
  spot: { x: number; y: number; z: number } | null = null): void {
  if (!turn || (proxy && proxy.id !== turn.id)) {
    if (proxy) retire()
    if (!turn) return
  }
  const source = fighterEntity(turn.id)
  const seen = source === null ? null : Transform.getOrNull(source)
  if (source === null || !seen) {
    if (!proxy) return
    if (!spot) {
      if (!proxy.lostAt) proxy.lostAt = now
      if (standInGone(proxy.lostAt, now)) retire()
      return
    }
  }
  const from = { position: spot ? Vector3.create(spot.x, spot.y, spot.z) : seen!.position, rotation: seen?.rotation ?? Quaternion.Identity() }
  const look = source !== null ? lookOf(source) : null
  const key = look ? `${standInKey(look)}|${urns.length}` : proxy!.key
  if (!proxy && look) {
    const entity = engine.addEntity()
    Transform.create(entity, { position: Vector3.clone(from.position) })
    dress(entity, look)
    proxy = { entity, id: turn.id, key, dressedAt: now, lostAt: 0, holdUntil: 0, guardAt: 0, fallen: false, lungeAt: 0, lungeMs: 0 }
  } else if (proxy && look && standInNeedsDress(proxy.key, proxy.dressedAt, key, now)) {
    dress(proxy.entity, look)
    proxy.key = key
    proxy.dressedAt = now
  }
  if (!proxy) return
  proxy.lostAt = 0
  hideAvatarOf(standInCoversFighter(proxy.dressedAt, now) ? turn.id : null)
  if (health !== null && health <= 0 && !proxy.fallen) fighterMove('collapse', now)
  if (health !== null && health > 0) proxy.fallen = false
  if (guarding && !proxy.fallen && now >= proxy.holdUntil && now - proxy.guardAt >= FIGHTER_GUARD_REFRESH_MS) {
    proxy.guardAt = now
    fighterMove('block', now)
  }
  if (!proxy.fallen && now >= proxy.holdUntil) fighterMove('stance', now)
  const to = Transform.getMutable(proxy.entity)
  const boss = bossActor()
  if (!proxy.fallen) {
    const away = boss ? Math.hypot(from.position.x - boss.x, from.position.z - boss.z) : 0
    const shown = boss && away > .01
      ? Math.max(.6, standInShownGap(away) - standInLunge(now - proxy.lungeAt, proxy.lungeMs)) / away : 1
    to.position = boss
      ? Vector3.create(boss.x + (from.position.x - boss.x) * shown, from.position.y, boss.z + (from.position.z - boss.z) * shown)
      : Vector3.clone(from.position)
  }
  const dx = boss ? boss.x - to.position.x : 0
  const dz = boss ? boss.z - to.position.z : 0
  to.rotation = boss && dx * dx + dz * dz > .09
    ? Quaternion.fromEulerDegrees(0, Math.atan2(dx, dz) * 180 / Math.PI, 0)
    : Quaternion.create(from.rotation.x, from.rotation.y, from.rotation.z, from.rotation.w)
}

export function fighterMove(move: FighterMove, now: number): void {
  if (!proxy || (proxy.fallen && move !== 'collapse')) return
  if (move === 'collapse') {
    if (proxy.fallen) return
    proxy.fallen = true
  }
  const { path, holdMs } = FIGHTER_MOVES[move]
  const attack = (FIGHTER_ATTACKS as readonly string[]).includes(move) || move === 'finisher'
  proxy.lungeAt = attack ? now : 0
  proxy.lungeMs = attack ? holdMs : 0
  const shape = AvatarShape.getMutable(proxy.entity)
  shape.expressionTriggerId = path
  shape.expressionTriggerTimestamp = ++stamp
  proxy.holdUntil = now + holdMs
}

function tickWarmUp(): void {
  if (!warmUp) return
  const step = warmUpStep(warmUp.startedAt, Date.now(), MOVE_PATHS.length)
  if (step === 'done') {
    engine.removeEntity(warmUp.entity)
    warmUp = null
    engine.removeSystem(tickWarmUp)
  } else if (step !== null && step !== warmUp.step) {
    warmUp.step = step
    const shape = AvatarShape.getMutable(warmUp.entity)
    shape.expressionTriggerId = MOVE_PATHS[step]!
    shape.expressionTriggerTimestamp = ++stamp
  }
}

export function startFighterProxy(): void {
  void armMoves().then(() => {
    const entity = engine.addEntity()
    Transform.create(entity, { position: Vector3.create(CENTRE_X, DECK_Y - 4, CENTRE_Z), scale: Vector3.create(.02, .02, .02) })
    createNpcAvatar(entity, { id: npcAvatarId('fight-night-warm-up'), name: '', bodyShape: BASE_BODY, wearables: [], emotes: urns })
    warmUp = { entity, startedAt: Date.now(), step: -1 }
    engine.addSystem(tickWarmUp)
  })
}
