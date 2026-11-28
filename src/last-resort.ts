import {
  CameraMode, CameraType, ColliderLayer, engine, Entity, InputAction, MeshCollider, PointerEvents,
  PointerEventType, PointerLock, Transform, inputSystem
} from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import {
  LAST_RESORT_MIN_TIME_MS, LAST_RESORT_OFFER_MS, advanceShowdown, aimedResortTarget, beginShowdown,
  canOfferLastResort, fireShowdown, resortLandlordStage, type LastResortFrame, type ResortTarget, type Showdown, type WaterBurst
} from '@shared/pit-last-resort'
import { nearestResortDrop, RESORT_RIVAL_COUNT, resortAllyPoint } from './crowd'
import { poseResortPistol, resortNozzle } from './resort-props'
import { scrapTouchControls } from './plugins/scrap-platform'

interface ResortInput {
  now: number
  deadline: number
  eligible: boolean
  allowed: boolean
  healthFraction: number
  seed: number
  landlord: { x: number; y: number; z: number }
}

let offered = false
let offerEndsAt = 0
let supporter = 0
let rival = 0
let takeRequested = false
let shotRequested = false
let releaseSince: number | null = null
const TRIGGER_RELEASE_MS = 90
let showdown: Showdown | null = null
let aimed: ResortTarget | null = null
let shotAt = 0
let shotLanded = false
let water: WaterBurst | undefined
let pointerPreference: boolean | undefined
let aimCatch: Entity | null = null

export function requestLastResort(): void {
  if (offerEndsAt) takeRequested = true
}

export function requestResortShot(): void {
  if (showdown && !showdown.result) shotRequested = true
}

export function lastResortFrame(): LastResortFrame | null {
  if (!offerEndsAt && !showdown) return null
  const reveal = showdown?.revealedAt
  const player = showdown && !showdown.result ? Transform.getOrNull(engine.PlayerEntity)?.position : null
  const view = player && aimIsReady() ? Transform.getOrNull(engine.CameraEntity)?.rotation : null
  return {
    phase: showdown ? 'showdown' : 'offer',
    supporter, rival, shots: showdown?.shots ?? 0,
    allyRevealed: typeof reveal === 'number' && Date.now() >= reveal,
    allyHit: showdown?.allyHit ?? false,
    result: showdown?.result ?? null,
    water,
    aim: player && view ? {
      player: { x: player.x, y: player.y, z: player.z },
      direction: Vector3.rotate(Vector3.Forward(), view)
    } : undefined
  }
}

function aimIsReady(): boolean {
  const state = CameraMode.getOrNull(engine.CameraEntity)
  return scrapTouchControls() || !state || state.mode === CameraType.CT_FIRST_PERSON
}

export function lastResortView() {
  return { offerEndsAt, showdown, aimed, shotAt, shotLanded, rival }
}

function startAim(): void {
  if (scrapTouchControls()) return
  pointerPreference = PointerLock.getOrNull(engine.CameraEntity)?.isPointerLocked
  PointerLock.createOrReplace(engine.CameraEntity, { isPointerLocked: true })
  aimCatch = engine.addEntity()
  Transform.create(aimCatch, {
    parent: engine.CameraEntity,
    position: Vector3.create(0, 0, .82),
    scale: Vector3.create(4, 4, .035)
  })
  MeshCollider.setBox(aimCatch, ColliderLayer.CL_POINTER)
  PointerEvents.create(aimCatch, {
    pointerEvents: [InputAction.IA_POINTER, InputAction.IA_PRIMARY].map(button => ({
      eventType: PointerEventType.PET_DOWN,
      eventInfo: { button, maxDistance: 16, showFeedback: false, showHighlight: false }
    }))
  })
}

export function resetLastResort(): void {
  if (aimCatch !== null) {
    engine.removeEntity(aimCatch)
    aimCatch = null
    if (pointerPreference !== undefined) {
      PointerLock.createOrReplace(engine.CameraEntity, { isPointerLocked: pointerPreference })
    } else PointerLock.deleteFrom(engine.CameraEntity)
  }
  poseResortPistol(false, 0)
  offered = false
  offerEndsAt = 0
  showdown = null
  aimed = null
  shotAt = 0
  shotLanded = false
  water = undefined
  takeRequested = false
  shotRequested = false
  releaseSince = null
}

function readAim(input: ResortInput, state: Showdown): ResortTarget | null {
  const camera = Transform.getOrNull(engine.CameraEntity)
  if (!camera) return null
  const targets: Array<Vector3 & { role: ResortTarget }> = []
  const landlord = resortLandlordStage(state, input.now)
  if (landlord === 'rush' || landlord === 'back') {
    targets.push({ ...input.landlord, y: input.landlord.y + 1.34, role: 'landlord' },
      { ...input.landlord, y: input.landlord.y + 1.72, role: 'landlord' })
  }
  if (!state.allyHit && state.revealedAt !== null && input.now >= state.revealedAt) {
    const ally = resortAllyPoint(rival)
    if (ally) targets.push({ ...ally, role: 'ally' }, { ...ally, y: ally.y + .33, role: 'ally' })
  }
  return aimedResortTarget(camera.position, Vector3.rotate(Vector3.Forward(), camera.rotation), targets,
    scrapTouchControls() ? .68 : .45)
}

function sprayFromPlayer(landlord: ResortInput['landlord'], target: ResortTarget | null): WaterBurst | undefined {
  const camera = Transform.getOrNull(engine.CameraEntity)
  if (!camera) return undefined
  const forward = Vector3.rotate(Vector3.Forward(), camera.rotation)
  const hand = Vector3.rotate(Vector3.create(.18, -.18, .55), camera.rotation)
  const start = resortNozzle() ?? Vector3.add(camera.position, hand)
  const expected = target === 'landlord' ? { ...landlord, y: landlord.y + 1.44 } :
    target === 'ally' ? resortAllyPoint(rival) : null
  return {
    start, soaked: !!expected,
    end: expected ?? Vector3.add(start, Vector3.scale(forward, 4.1))
  }
}

export function tickLastResort(input: ResortInput) {
  const { now, deadline } = input
  let offeredNow = false
  let startedNow = false
  if (offerEndsAt && (now >= offerEndsAt || !input.eligible)) offerEndsAt = 0
  if (offerEndsAt && takeRequested) {
    offerEndsAt = 0
    showdown = beginShowdown(now, deadline)
    releaseSince = null
    startedNow = true
    startAim()
  }
  takeRequested = false

  if (!offered && input.eligible && input.allowed && canOfferLastResort(input.healthFraction, deadline - now)) {
    const player = Transform.getOrNull(engine.PlayerEntity)?.position
    if (player) {
      supporter = nearestResortDrop(player.x, player.z)
      rival = Math.abs(Math.trunc(input.seed)) % RESORT_RIVAL_COUNT
      offerEndsAt = Math.min(now + LAST_RESORT_OFFER_MS, deadline - LAST_RESORT_MIN_TIME_MS)
      offered = true
      offeredNow = true
    }
  }

  const before = showdown
  if (!before) return { offeredNow, startedNow, showdown: null, landlordDownNow: false, landlordDefeatedNow: false }

  const pressed = !scrapTouchControls() &&
    (inputSystem.isPressed(InputAction.IA_POINTER) || inputSystem.isPressed(InputAction.IA_PRIMARY))
  const click = shotRequested || (pressed && releaseSince !== null && now - releaseSince >= TRIGGER_RELEASE_MS)
  releaseSince = pressed ? null : releaseSince ?? now
  shotRequested = false
  const ready = !before.result && aimIsReady()
  aimed = ready ? readAim(input, before) : null
  showdown = click && ready ? fireShowdown(before, now, aimed) : advanceShowdown(before, now)
  const landlordDownNow = showdown.landlordRiseAt !== before.landlordRiseAt
  const landlordDefeatedNow = showdown.landlordDefeated !== before.landlordDefeated
  if (showdown.shots !== before.shots) {
    shotAt = now
    shotLanded = landlordDownNow || landlordDefeatedNow || showdown.allyHit !== before.allyHit
    water = sprayFromPlayer(input.landlord, shotLanded ? aimed : null)
  }
  if (showdown.result === 'ally' && before.result !== 'ally') {
    const start = resortAllyPoint(rival)
    const pos = Transform.getOrNull(engine.PlayerEntity)?.position
    if (start && pos) water = { start, end: { ...pos, y: pos.y + 1.45 }, soaked: true }
  }
  poseResortPistol(ready && !showdown.result, now - shotAt)
  return { offeredNow, startedNow, showdown, landlordDownNow, landlordDefeatedNow }
}

export function hideLastResortOffer(): void {
  offerEndsAt = 0
  takeRequested = false
}
