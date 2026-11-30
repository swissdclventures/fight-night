import { ColliderLayer, engine, Entity, MeshCollider, Transform } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { movePlayerTo } from '~system/RestrictedActions'
import { CENTRE_X, CENTRE_Z, CIRCLE_RADIUS_M, DECK_Y } from './layout'
import { nightDriveView } from './night-drive'
import { localQueueId, queueView } from './queue'

export const RING_WALL_RADIUS_M = CIRCLE_RADIUS_M + .35
const RING_WALL_SEGMENTS = 24
const RING_WALL_HEIGHT_M = 3.2
const RING_EJECT_RADIUS_M = CIRCLE_RADIUS_M + 1.4
const RING_EJECT_GAP_MS = 1_500

let walls: Entity[] = []
let raised = false
let ejectedAt = 0

function raise(): void {
  const width = 2 * Math.PI * RING_WALL_RADIUS_M / RING_WALL_SEGMENTS + .15
  for (let i = 0; i < RING_WALL_SEGMENTS; i += 1) {
    const angle = (i / RING_WALL_SEGMENTS) * Math.PI * 2
    const wall = engine.addEntity()
    Transform.create(wall, {
      position: Vector3.create(CENTRE_X + Math.sin(angle) * RING_WALL_RADIUS_M, DECK_Y + RING_WALL_HEIGHT_M / 2,
        CENTRE_Z + Math.cos(angle) * RING_WALL_RADIUS_M),
      rotation: Quaternion.fromEulerDegrees(0, angle * 180 / Math.PI, 0),
      scale: Vector3.create(width, RING_WALL_HEIGHT_M, .2)
    })
    MeshCollider.setBox(wall, ColliderLayer.CL_PHYSICS)
    walls.push(wall)
  }
}

function lower(): void {
  for (const wall of walls) engine.removeEntity(wall)
  walls = []
}

export function ringGuarded(): boolean {
  const turn = queueView().active
  const me = localQueueId()
  return !!turn?.fighting && !!me && turn.id !== me && !nightDriveView()
}

export function startRingGuard(): void {
  engine.addSystem(() => {
    const guard = ringGuarded()
    if (guard !== raised) {
      raised = guard
      if (guard) raise()
      else lower()
    }
    if (!guard) return
    const player = Transform.getOrNull(engine.PlayerEntity)?.position
    if (!player || Math.abs(player.y - DECK_Y) > 3) return
    const dx = player.x - CENTRE_X
    const dz = player.z - CENTRE_Z
    const radius = Math.hypot(dx, dz)
    if (radius >= RING_WALL_RADIUS_M || Date.now() - ejectedAt < RING_EJECT_GAP_MS) return
    ejectedAt = Date.now()
    const ux = radius > .01 ? dx / radius : 0
    const uz = radius > .01 ? dz / radius : -1
    void movePlayerTo({
      newRelativePosition: Vector3.create(CENTRE_X + ux * RING_EJECT_RADIUS_M, DECK_Y + .1, CENTRE_Z + uz * RING_EJECT_RADIUS_M),
      cameraTarget: Vector3.create(CENTRE_X, DECK_Y + 1.4, CENTRE_Z)
    })
  })
}
