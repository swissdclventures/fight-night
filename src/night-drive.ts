import {
  AssetLoad, AssetLoadLoadingState, AudioSource, AvatarBase, AvatarEquippedData, AvatarShape, ColliderLayer, EasingFunction, engine, Entity, GltfContainer, GltfContainerLoadingState,
  InputModifier, LightSource, LoadingState, MainCamera, Material, MaterialTransparencyMode, MeshRenderer, PBAvatarShape, PlayerIdentityData,
  Transform, Tween, VirtualCamera
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { getSceneInformation } from '~system/Runtime'
import { npcAvatarId } from '@shared/stand-in'
import { CENTRE_X, CENTRE_Z, CIRCLE_RADIUS_M, FIGHT_FLOOR_Y, SPAWN, STREET } from './layout'
import { LANDLORD_LEVELS } from '@shared/pit-boss'
import { musicSwitchOn, setNightDriveAudio, soundEnabled } from './fight-night-sound'
import { createNpcAvatar, hideNpcAvatar, npcAvatarReady, openBackgroundAvatars, showNpcAvatar, stageNpcAvatar } from './npc-avatar'
import { hideOwnBody } from './own-body'

const ROAD_X = STREET.x
const ROAD_Y = STREET.y
const HALL_FLOOR_Y = ROAD_Y + .055
const TRUCK_Z = STREET.truckZ
const DRIVE_DISTANCE = 74.5
const ROAD_LOOP_START = 3
const ROAD_LOOP_LENGTH = 248
const ROAD_END_Z = ROAD_LOOP_START + ROAD_LOOP_LENGTH
const LAMP_X = 4.1
const PARK_AT = 14.7
const EXIT_AT = 16.22
const WALK_AT = 19.45
const HALL_AT = 24.65
const LIFT_AT = 27.75
const LIFT_CLOSE_AT = 28.0
const LIFT_RISE_AT = 28.5
const ARENA_AT = 30.65
const FINISH_AT = 34.3
const CUT_AT = 14.95
const CUT_TO = 27.5
const SEAT_Z = -.38
const DRIVER_X = -.52
const PASSENGER_X = .52
const DRIVER_Y = 1.08
const EYE_Y = 2.09
const DOOR_X = ROAD_X + 2.76
const DOOR_Z = TRUCK_Z + 9.1
const HALL_START_Z = DOOR_Z + .18
const LIFT_CAMERA_Z = DOOR_Z + 6.6
const SHAFT_BAND_SPACING = .66
const PASSENGER_Z = TRUCK_Z + SEAT_Z - .25
const MODEL = 'models/intro/'
const SOUND = 'sounds/intro/'
const VOICE_FILE = 'friend.mp3'
const VOICE_AT = 1.6
const SKIP_GUARD_S = .35
const SIT = 'emotes/fight_night_truck_emote.glb'
const WALK = 'emotes/npc_walk_emote.glb'
const BASE = 'urn:decentraland:off-chain:base-avatars:'
const SEAT_FILE_WAIT_MS = 7_000
const SEAT_SETTLE_MS = 1_400
const MAX_SEAT_WAIT_MS = 14_000
const EMOTE_LIST_WAIT_MS = 3_000
const DRIVER_IN_WORLD_MS = 5_000
const SEAT_RECUE_MS = 2_500
const MAX_HULL_WAIT_MS = 8_500
const SEAT_POSE_REFRESH_MS = 27_000
const SEAT_LOCK_MS = 60 * 60 * 1_000
const clamp = (value: number) => Math.max(0, Math.min(1, value))
const ease = (value: number) => { const t = clamp(value); return t * t * (3 - 2 * t) }
const point = (x: number, y: number, z: number) => Vector3.create(x, y, z)
const yaw = (angle: number) => Quaternion.fromEulerDegrees(0, angle, 0)
const driverSeat = point(ROAD_X + DRIVER_X, ROAD_Y + DRIVER_Y, TRUCK_Z + SEAT_Z)
const arenaEntry = point(SPAWN.x + .95, FIGHT_FLOOR_Y, SPAWN.z + 2.35)
const ringside = point(SPAWN.x + 2.9, FIGHT_FLOOR_Y, CENTRE_Z - CIRCLE_RADIUS_M - 1.8)
const driverExit = point(ROAD_X - 1.69, ROAD_Y, TRUCK_Z - .43)
const truckNose = point(ROAD_X - 1.70, ROAD_Y, TRUCK_Z + 3.16)
const walkway = point(DOOR_X, ROAD_Y, TRUCK_Z + 4.18)
const threshold = point(DOOR_X + .28, HALL_FLOOR_Y, DOOR_Z + .88)
const liftFriend = point(DOOR_X + .71, HALL_FLOOR_Y, DOOR_Z + 7.30)
const truckMotor = 'truck-motor.wav'
const doorOpen = 'truck-unlatch.mp3'
const doorShut = 'truck-shut.mp3'
const liftGate = 'lift-gate.mp3'
const liftHum = 'lift-hum.mp3'
const liftOpen = 'lift-open.mp3'
const LIFT_DOT_OFF = Color4.create(.22, .1, .03, 1)
const LIFT_DOT_ON = Color4.create(1, .62, .18, 1)
const REVEAL_HOLD_S = 1.5
const REVEAL_BLEND_S = .9
const pavementSteps = ['step-pavement-a.mp3', 'step-pavement-b.mp3']
const friendWearables = ['black_jacket', 'distressed_black_Jeans', 'sport_black_shoes', 'casual_hair_01', 'eyes_00', 'eyebrows_00', 'mouth_00']
  .map(name => BASE + name)

const subtitles = [
  [VOICE_AT, 3.16, 'Tonight’s the night.'],
  [3.16, 6.93, 'What the Landlord did back then was unforgivable.'],
  [6.93, 9.20, 'I’m still sorry about what happened.'],
  [9.20, 13.65, 'He’s here. This is your shot. Let’s get it.'],
  [27.55, 30.6, 'Upstairs: the Pit. He took the whole block. Nobody has ever put him down.']
] as const

type Stage = ReturnType<typeof createStage>
type NightDrive = {
  stage: Stage
  time: number
  skip: boolean
  seatCreatedAt: number
  seatCueAt: number
  seatRetried: boolean
}
let active: NightDrive | undefined
let earlyDriver: { friend: Entity; seatLoad: Entity } | undefined
let ringsidePresence: { friend: Entity; light: Entity } | undefined
let autoEntry = true
const emotes = new Map<string, string>()
let emotesResolved = false
let expressionStamp = 0

function playEmote(friend: Entity, expression: string): void {
  const avatar = AvatarShape.getMutable(friend)
  avatar.expressionTriggerId = expression
  avatar.expressionTriggerTimestamp = ++expressionStamp
}

const FRIEND_RUN_MS = 1_700
const FRIEND_BACK_AT = 11_200
const FRIEND_BACK_MS = 2_600
const FRIEND_CHEER: readonly [number, string][] = [
  [FRIEND_RUN_MS + 100, 'emotes/audience_cheer_emote.glb'], [4_000, 'handsair'], [6_300, 'emotes/crowd_jump_punch_emote.glb'],
  [8_600, 'emotes/audience_clap_high_emote.glb']
]
let cheer: { at: number; step: number; target: Vector3; backed: boolean; home: boolean } | null = null

function faceTowards(friend: Entity, at: Vector3): void {
  const from = Transform.get(friend).position
  Transform.getMutable(friend).rotation = yaw(Math.atan2(at.x - from.x, at.z - from.z) * 180 / Math.PI)
}

function tickFriendCheer(): void {
  const friend = ringsidePresence?.friend
  if (!cheer || !friend || !AvatarShape.has(friend)) {
    cheer = null
    engine.removeSystem(tickFriendCheer)
    return
  }
  const age = Date.now() - cheer.at
  const player = Transform.getOrNull(engine.PlayerEntity)?.position ?? cheer.target
  if (age >= FRIEND_RUN_MS && !cheer.backed && !Tween.has(friend)) faceTowards(friend, player)
  while (cheer.step < FRIEND_CHEER.length && age >= FRIEND_CHEER[cheer.step]![0]) {
    playEmote(friend, FRIEND_CHEER[cheer.step]![1])
    cheer.step += 1
  }
  if (!cheer.backed && age >= FRIEND_BACK_AT) {
    cheer.backed = true
    Tween.setMove(friend, Transform.get(friend).position, ringside, FRIEND_BACK_MS, EasingFunction.EF_LINEAR)
    faceTowards(friend, ringside)
    playEmote(friend, WALK)
  }
  if (cheer.backed && !cheer.home && age >= FRIEND_BACK_AT + FRIEND_BACK_MS) {
    cheer.home = true
    Tween.deleteFrom(friend)
    Transform.getMutable(friend).position = ringside
    Transform.getMutable(friend).rotation = yaw(-45)
    playEmote(friend, 'idle')
    cheer = null
    engine.removeSystem(tickFriendCheer)
  }
}

export function cheerFriendForWin(player: Vector3): void {
  const friend = ringsidePresence?.friend
  if (!friend || cheer) return
  const dx = player.x - CENTRE_X
  const dz = player.z - CENTRE_Z
  const out = Math.hypot(dx, dz) || 1
  const target = Vector3.create(player.x + (-dz / out) * 1.1 + dx / out * .3, player.y, player.z + (dx / out) * 1.1 + dz / out * .3)
  cheer = { at: Date.now(), step: 0, target, backed: false, home: false }
  Tween.setMove(friend, Transform.get(friend).position, target, FRIEND_RUN_MS, EasingFunction.EF_EASEOUTQUAD)
  faceTowards(friend, target)
  playEmote(friend, WALK)
  engine.removeSystem(tickFriendCheer)
  engine.addSystem(tickFriendCheer)
}

function pinDriver(friend: Entity): void {
  Tween.setMove(friend, driverSeat, driverSeat, SEAT_LOCK_MS, EasingFunction.EF_LINEAR)
}

function seatFileLoaded(stage: Stage): boolean {
  for (const state of AssetLoadLoadingState.get(stage.seatLoad) ?? []) {
    if (state.asset.toLowerCase().endsWith(SIT) &&
        (state.currentState === LoadingState.FINISHED || state.currentState === LoadingState.FINISHED_WITH_ERROR)) return true
  }
  return false
}

function holdDriverSeat(drive: NightDrive, now: number): boolean {
  const { stage } = drive
  const waited = now - drive.seatCreatedAt
  if (!drive.seatRetried && (emotesResolved || waited >= EMOTE_LIST_WAIT_MS) &&
      (seatFileLoaded(stage) || waited >= SEAT_FILE_WAIT_MS)) {
    if (emotes.size) AvatarShape.getMutable(stage.friend).emotes = [...emotes.values()]
    playEmote(stage.friend, SIT)
    drive.seatCueAt = now
    drive.seatRetried = true
  }
  if (drive.seatRetried && now - drive.seatCueAt >= (drive.time > 0 ? SEAT_POSE_REFRESH_MS : SEAT_RECUE_MS)) {
    playEmote(stage.friend, SIT)
    drive.seatCueAt = now
  }
  if (!Tween.has(stage.friend)) pinDriver(stage.friend)
  const transform = Transform.getMutable(stage.friend)
  if (Vector3.distance(transform.position, driverSeat) > .02) transform.position = driverSeat
  if (drive.time > 0) return true
  if (waited >= MAX_SEAT_WAIT_MS) return true
  return drive.seatRetried && waited >= DRIVER_IN_WORLD_MS && now - drive.seatCueAt >= SEAT_SETTLE_MS && npcAvatarReady(stage.friend, now) && (
    GltfContainerLoadingState.getOrNull(stage.hull)?.currentState === LoadingState.FINISHED ||
    waited >= MAX_HULL_WAIT_MS
  )
}

function friendShape(id: string) {
  return {
    id: npcAvatarId(id), name: '', bodyShape: BASE + 'BaseMale', wearables: friendWearables,
    skinColor: Color3.create(.58, .36, .28), hairColor: Color3.create(.07, .044, .035), emotes: [...emotes.values()]
  }
}

function dressFriend(entity: Entity, id: string): void {
  createNpcAvatar(entity, friendShape(id))
}

function prepareDriver(): void {
  if (earlyDriver) return
  const friend = engine.addEntity()
  Transform.create(friend, { position: driverSeat })
  dressFriend(friend, 'fight-night-driver')
  pinDriver(friend)
  const seatLoad = engine.addEntity()
  Transform.create(seatLoad, { position: Vector3.Zero() })
  AssetLoad.create(seatLoad, { assets: [SIT, WALK] })
  earlyDriver = { friend, seatLoad }
}

function dropEarlyDriver(): void {
  if (!earlyDriver) return
  engine.removeEntity(earlyDriver.friend)
  engine.removeEntity(earlyDriver.seatLoad)
  earlyDriver = undefined
}

function stageFriend(stage: Stage, id: string, position: Vector3, heading: number): void {
  if (stage.staged.has(id)) return
  const entity = engine.addEntity()
  stageNpcAvatar(entity, position, yaw(heading), friendShape(id))
  stage.staged.set(id, entity)
}

function replaceFriend(stage: Stage, id: string, position: Vector3, heading: number): void {
  engine.removeEntity(stage.friend)
  const staged = stage.staged.get(id)
  stage.staged.delete(id)
  if (staged !== undefined && Vector3.distance(Transform.get(staged).position, position) < .01) {
    stage.friend = staged
    Transform.getMutable(staged).rotation = yaw(heading)
    showNpcAvatar(staged)
    return
  }
  if (staged !== undefined) engine.removeEntity(staged)
  stage.friend = engine.addEntity()
  Transform.create(stage.friend, { position, rotation: yaw(heading) })
  dressFriend(stage.friend, id)
}

export function nightDriveView() {
  if (departure?.started) return departureView(departure)
  if (!active) return undefined
  const time = active.time
  const fadeIn = 1 - ease((time - .25) / .85)
  const cameraCut = time >= ARENA_AT ? 1 - ease((time - ARENA_AT) / .64) : ease((time - (ARENA_AT - .48)) / .43)
  const liftCut = time < CUT_AT ? ease((time - (CUT_AT - .5)) / .42) : time < CUT_TO + .7 ? 1 - ease((time - CUT_TO - .08) / .5) : 0
  return {
    fade: active.skip ? 1 : Math.max(fadeIn, cameraCut, liftCut), loading: time === 0 && !active.skip,
    caption: subtitles.find(([from, to]) => time >= from && time < to)?.[2], outro: undefined
  }
}

export function skipNightDrive(): void {
  if (active && Date.now() - active.seatCreatedAt >= SKIP_GUARD_S * 1000) active.skip = true
}

export function watchNightDrive(): boolean {
  if (active || departure || !Transform.getOrNull(engine.PlayerEntity) ||
      !PlayerIdentityData.getOrNull(engine.PlayerEntity)?.address ||
      MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity || InputModifier.has(engine.PlayerEntity)) return false
  if (ringsidePresence) {
    engine.removeEntity(ringsidePresence.friend)
    engine.removeEntity(ringsidePresence.light)
    ringsidePresence = undefined
  }
  const stage = createStage()
  stageFriend(stage, 'fight-night-friend-walk', liftFriend, -23)
  stageFriend(stage, 'fight-night-friend-arena', arenaEntry, 12)
  const now = Date.now()
  active = { stage, time: 0, skip: false, seatCreatedAt: now, seatCueAt: now, seatRetried: false }
  autoEntry = false
  MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: stage.camera })
  InputModifier.create(engine.PlayerEntity, { mode: InputModifier.Mode.Standard({ disableAll: true }) })
  setNightDriveAudio(true)
  console.log('[fight-night] night drive started')
  return true
}

function createStage() {
  const entities: Entity[] = []
  function entity(position: Vector3, parent?: Entity, rotation = Quaternion.Identity(), scale = Vector3.One()): Entity {
    const id = engine.addEntity()
    entities.push(id)
    Transform.create(id, { position, parent: parent ?? engine.RootEntity, rotation, scale })
    return id
  }
  function box(position: Vector3, scale: Vector3, color: Color4, unlit = false, parent?: Entity): Entity {
    const id = entity(position, parent, undefined, scale)
    MeshRenderer.setBox(id)
    if (unlit) Material.setBasicMaterial(id, { diffuseColor: color })
    else Material.setPbrMaterial(id, { albedoColor: color, metallic: 0, roughness: .95 })
    return id
  }
  function model(name: string, position: Vector3, parent: Entity, rotation?: Quaternion): Entity {
    const id = entity(position, parent, rotation)
    GltfContainer.create(id, {
      src: MODEL + name + '.glb',
      visibleMeshesCollisionMask: ColliderLayer.CL_NONE, invisibleMeshesCollisionMask: ColliderLayer.CL_NONE
    })
    return id
  }
  function lamp(position: Vector3, color: Color3, intensity: number, range: number, parent?: Entity): Entity {
    const id = entity(position, parent)
    LightSource.create(id, { type: LightSource.Type.Point({}), active: true, color, intensity, range })
    return id
  }
  const black = Color4.create(.022, .024, .028, 1)
  const asphalt = Color4.create(.145, .16, .19, 1)
  const concrete = Color4.create(.31, .27, .235, 1)
  const reflectors = Color4.create(.49, .47, .36, 1)
  const roadMid = (2 + ROAD_END_Z) / 2
  const roadLength = ROAD_END_Z - 2
  box(point(ROAD_X, ROAD_Y - .16, roadMid), point(11, .32, roadLength), asphalt, true)
  box(point(ROAD_X + 4.8, ROAD_Y - .059, roadMid), point(4.6, .13, roadLength), Color4.create(.205, .181, .15, 1), true)
  box(point(ROAD_X - 8, ROAD_Y - .31, roadMid), point(5.1, .50, roadLength), black)
  box(point(ROAD_X - 10.8, ROAD_Y + 1.34, roadMid), point(.5, 3.0, roadLength), black)
  box(point(ROAD_X + 8.6, ROAD_Y + 1.34, roadMid), point(.5, 3.0, roadLength), black)
  const roadMarks: { id: Entity; start: number }[] = []
  for (let z = 7; z < ROAD_END_Z - 2; z += 5.6) {
    const mark = entity(point(0, 0, z))
    box(point(ROAD_X - 1.65, ROAD_Y + .009, 0), point(.11, .014, 1.55), reflectors, true, mark)
    box(point(ROAD_X + 4.3, ROAD_Y + .026, 0), point(.09, .018, .25), reflectors, true, mark)
    roadMarks.push({ id: mark, start: z })
  }
  box(point(ROAD_X + 2.27, ROAD_Y + .013, roadMid), point(.064, .012, roadLength - 10), Color4.create(.37, .35, .26, 1), true)
  const pool = Color3.create(1, .78, .47)
  const lampAt: number[] = []
  for (let z = 14; z < ROAD_END_Z - 4; z += 12) lampAt.push(z)
  const streetLamps = lampAt.map(z => {
    const post = entity(point(0, 0, z))
    box(point(ROAD_X - LAMP_X - 1.2, ROAD_Y + 2.25, 0), point(.075, 4.5, .075), black, false, post)
    box(point(ROAD_X - LAMP_X - .6, ROAD_Y + 4.4, 0), point(1.25, .08, .08), black, false, post)
    box(point(ROAD_X - LAMP_X, ROAD_Y + 4.34, 0), point(.34, .045, .23), Color4.create(.70, .44, .20, 1), true, post)
    return { id: post, start: z }
  })
  const roadPool = lamp(point(ROAD_X - LAMP_X, ROAD_Y + 4.17, streetLamps[0].start), pool, 3000, 13)
  const roadsideEntrance = entity(point(0, 0, DRIVE_DISTANCE))
  for (const side of [-1, 1]) {
    box(point(DOOR_X + side * 2.57, ROAD_Y + 1.43, DOOR_Z), point(3.12, 2.86, .3), concrete, false, roadsideEntrance)
    box(point(DOOR_X + side * 1.03, ROAD_Y + 1.32, DOOR_Z - .18), point(.12, 2.64, .28), Color4.create(.47, .37, .26, 1), true, roadsideEntrance)
  }
  box(point(DOOR_X, ROAD_Y + 2.94, DOOR_Z), point(8.25, .76, .48), concrete, false, roadsideEntrance)
  box(point(DOOR_X, ROAD_Y + 2.52, DOOR_Z - .27), point(.57, .075, .07), Color4.create(1, .59, .25, 1), true, roadsideEntrance)
  lamp(point(DOOR_X, ROAD_Y + 2.32, DOOR_Z - .65), pool, 1200, 8.6, roadsideEntrance)
  box(point(DOOR_X, ROAD_Y + .025, DOOR_Z - 1.9), point(2.74, .052, 3.65), Color4.create(.27, .22, .17, 1), true, roadsideEntrance)
  const hallWall = Color4.create(.194, .166, .135, 1)
  const hallFloor = Color4.create(.145, .126, .103, 1)
  const steel = Color4.create(.136, .130, .117, 1)
  const rust = Color4.create(.228, .131, .076, 1)
  const amber = Color4.create(.92, .53, .22, 1)
  const hallBox = (x: number, y: number, z: number, width: number, height: number, length: number, color: Color4) =>
    box(point(DOOR_X + x, ROAD_Y + y, DOOR_Z + z), point(width, height, length), color, true, roadsideEntrance)
  hallBox(0, -.03, 4.32, 3.15, .17, 8.7, hallFloor)
  hallBox(0, 2.79, 4.32, 3.20, .24, 8.7, steel)
  for (const side of [-1, 1]) {
    hallBox(side * 1.47, 1.34, 4.32, .22, 2.68, 8.7, hallWall)
    hallBox(side * 1.33, .17, 4.32, .10, .34, 8.65, steel)
    hallBox(side * 1.32, 2.16, 2.93, .065, .065, 5.46, rust)
    for (const z of [1.15, 2.6, 4.16, 5.35]) {
      hallBox(side * 1.35, 1.49, z, .045, 2.35, .035, steel)
      hallBox(side * 1.29, 2.16, z, .06, .12, .075, steel)
    }
  }
  for (const z of [1.14, 2.17, 3.2, 4.23, 5.26, 6.29]) hallBox(0, .056, z, 2.66, .003, .022, steel)
  const pendantZ = DOOR_Z + 2.66
  hallBox(0, 2.56, 2.66, .025, .27, .025, steel)
  const shade = entity(point(DOOR_X, ROAD_Y + 2.34, pendantZ), roadsideEntrance, Quaternion.Identity(), point(.37, .13, .37))
  MeshRenderer.setCylinder(shade, .29, .5)
  Material.setBasicMaterial(shade, { diffuseColor: rust })
  const bulb = entity(point(DOOR_X, ROAD_Y + 2.254, pendantZ), roadsideEntrance, Quaternion.Identity(), point(.23, .047, .23))
  MeshRenderer.setCylinder(bulb)
  Material.setBasicMaterial(bulb, { diffuseColor: Color4.create(1, .78, .43, 1) })
  for (const x of [-.12, .12]) hallBox(x, 2.23, 2.66, .017, .09, .23, steel)
  const overhead = entity(point(DOOR_X, ROAD_Y + 2.218, pendantZ), roadsideEntrance, Quaternion.fromEulerDegrees(90, 0, 0))
  LightSource.create(overhead, { type: LightSource.Type.Spot({ innerAngle: 22, outerAngle: 46 }), active: true, color: pool, intensity: 3800, range: 5 })
  const poolPlane = entity(point(DOOR_X, HALL_FLOOR_Y + .009, pendantZ), roadsideEntrance, Quaternion.fromEulerDegrees(90, 0, 0), point(2.54, 2.54, 1))
  MeshRenderer.setPlane(poolPlane)
  const circleTexture = Material.Texture.Common({ src: 'images/intro/pendant-pool.png' })
  Material.setPbrMaterial(poolPlane, {
    texture: circleTexture, emissiveTexture: circleTexture, emissiveColor: Color3.create(.81, .44, .17), emissiveIntensity: .8,
    albedoColor: Color4.create(.93, .61, .31, .88), transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND, castShadows: false
  })
  const cabEnamel = Color4.create(.075, .096, .115, 1)
  const inset = Color4.create(.045, .061, .075, 1)
  const trim = Color4.create(.235, .251, .255, 1)
  const cagedLight = Color4.create(1, .78, .47, 1)
  hallBox(0, .069, 6.1, 2.65, .031, .17, trim)
  hallBox(0, 2.51, 6.1, 2.80, .36, .20, cabEnamel)
  hallBox(0, 2.40, 5.98, .38, .105, .048, inset)
  for (const x of [-.079, 0, .079]) hallBox(x, 2.40, 5.952, .034, .024, .014, amber)
  for (const side of [-1, 1]) {
    hallBox(side * 1.16, 1.22, 6.1, .16, 2.44, .20, cabEnamel)
    hallBox(side * 1.34, 1.29, 7.20, .060, 2.40, 1.81, cabEnamel)
    hallBox(side * 1.30, 1.13, 7.18, .040, .071, 1.68, trim)
    hallBox(side * 1.26, .91, 7.16, .074, .055, 1.50, trim)
    for (const z of [6.52, 7.80]) hallBox(side * 1.29, .91, z, .112, .085, .082, cabEnamel)
    hallBox(side * 1.23, 1.26, 8.10, .18, 2.52, .22, cabEnamel)
    hallBox(side * 1.14, 1.26, 7.98, .050, 2.47, .034, trim)
    hallBox(side * 1.273, 2.12, 7.81, .11, .28, .25, inset)
    hallBox(side * 1.212, 2.12, 7.81, .024, .21, .16, cagedLight)
    for (const y of [2.06, 2.12, 2.18]) hallBox(side * 1.192, y, 7.81, .023, .019, .184, cabEnamel)
  }
  for (const z of [6.43, 7.25, 8.00]) hallBox(0, .059, z, 2.63, .008, .025, trim)
  hallBox(0, 2.50, 8.10, 2.46, .23, .23, cabEnamel)
  hallBox(0, 2.61, 7.20, 1.34, .13, .33, inset)
  hallBox(0, 2.53, 7.20, 1.18, .040, .23, cagedLight)
  for (const x of [-.53, -.27, 0, .27, .53]) hallBox(x, 2.50, 7.20, .018, .035, .26, cabEnamel)
  lamp(point(DOOR_X, ROAD_Y + 2.42, DOOR_Z + 7.20), pool, 1250, 4.0, roadsideEntrance)
  lamp(point(DOOR_X, ROAD_Y + 1.91, DOOR_Z + 7.78), Color3.create(.61, .76, 1), 280, 2.75, roadsideEntrance)

  const liftGates = [-1, 1].map(side => {
    const id = entity(point(DOOR_X + side * 1.76, HALL_FLOOR_Y, DOOR_Z + 8.15), roadsideEntrance)
    model('freight-lift-gate', Vector3.Zero(), id)
    return { id, side }
  })
  box(point(DOOR_X + .35, HALL_FLOOR_Y + 2.25, DOOR_Z + 8.03), point(.58, .16, .03), Color4.create(.05, .05, .06, 1), false, roadsideEntrance)
  const liftDots = [-1, 0, 1].map(i => box(point(DOOR_X + .35 + i * .16, HALL_FLOOR_Y + 2.25, DOOR_Z + 8.0), point(.07, .07, .02),
    LIFT_DOT_OFF, true, roadsideEntrance))
  hallBox(0, 1.31, 9.72, 3.04, 3.08, .14, inset)
  hallBox(0, 2.72, 9.10, 3.00, .22, 1.35, inset)
  for (const side of [-1, 1]) {
    hallBox(side * 1.42, 1.30, 9.16, .18, 3.0, 1.26, inset)
    hallBox(side * .91, 1.25, 9.43, .18, 3.0, .11, cabEnamel)
    hallBox(side * .91, 1.25, 9.35, .044, 3.0, .042, trim)
  }
  const shaftBands = [0, 1, 2, 3].map(index => {
    const y = index * SHAFT_BAND_SPACING
    const id = entity(point(DOOR_X, ROAD_Y + y, DOOR_Z + 9.22), roadsideEntrance)
    box(point(0, 0, 0), point(2.60, .085, .12), cabEnamel, true, id)
    box(point(0, .029, -.063), point(2.36, .016, .013), trim, true, id)
    for (const x of [-.91, .91]) {
      box(point(x, 0, -.094), point(.24, .12, .065), inset, true, id)
      box(point(x, 0, -.131), point(.14, .037, .019), index % 2 ? amber : cagedLight, true, id)
    }
    return { id, y }
  })
  const ringsideLight = lamp(point(ringside.x - .75, ringside.y + 2.2, ringside.z - 1.9), pool, 9500, 7.4)
  LightSource.getMutable(ringsideLight).active = false
  const entranceLight = lamp(point(arenaEntry.x - .48, arenaEntry.y + 2.4, arenaEntry.z - 1.5), pool, 5500, 7.3)
  LightSource.getMutable(entranceLight).active = false

  const truck = entity(point(ROAD_X, ROAD_Y, TRUCK_Z))
  const hull = model('worldtrack-truck', Vector3.Zero(), truck)
  for (const x of [-1.12, 1.12]) box(point(x, 1.02, -2.53), point(.26, .13, .03), Color4.create(1, .08, .05, 1), true, truck)
  lamp(point(0, 1.0, -2.9), Color3.create(1, .1, .06), 650, 4.5, truck)
  const wheels = [-1, 1].flatMap(side => [1.5, -1.5].map(z => ({
    id: model('worldtrack-truck-wheel', point(side * 1.08, .56, z), truck, yaw(side < 0 ? 180 : 0)), side
  })))
  for (const x of [-.93, .93]) {
    const id = entity(point(x, 1.29, 2.51), truck, Quaternion.fromEulerDegrees(9, 0, 0))
    LightSource.create(id, {
      active: true, type: LightSource.Type.Spot({ innerAngle: 14, outerAngle: 28 }),
      color: Color3.create(.86, .92, 1), intensity: 4700, range: 26
    })
  }
  const beam = entity(point(0, .036, 11.15), truck, Quaternion.fromEulerDegrees(90, 0, 0), point(7.1, 17.3, 1))
  MeshRenderer.setPlane(beam)
  const beamTexture = Material.Texture.Common({ src: 'images/intro/headlight-pool.png' })
  Material.setPbrMaterial(beam, { texture: beamTexture, emissiveTexture: beamTexture, emissiveColor: Color3.create(.66, .74, .91),
    emissiveIntensity: 1.1, albedoColor: Color4.create(.86, .92, 1, .90), roughness: 1, metallic: 0,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND, castShadows: false })
  lamp(point(.16, 2.18, .19), Color3.create(1, .79, .57), 1350, 3.6, truck)
  lamp(point(-.32, 1.47, .29), Color3.create(1, .72, .46), 285, 1.75, truck)
  lamp(point(-.42, 1.34, .95), Color3.create(.5, .72, 1), 420, 1.7, truck)
  const cabSweep = lamp(point(-.6, 2.5, .2), Color3.create(1, .78, .5), 0, 3.4, truck)

  const camera = entity(point(ROAD_X + PASSENGER_X, ROAD_Y + EYE_Y, PASSENGER_Z))
  VirtualCamera.create(camera, { fov: 78, defaultTransition: { transitionMode: VirtualCamera.Transition.Time(0) } })
  prepareDriver()
  const { friend, seatLoad } = earlyDriver!
  earlyDriver = undefined
  entities.push(seatLoad)
  const motor = entity(Vector3.Zero())
  const voice = entity(Vector3.Zero())
  AssetLoad.create(voice, { assets: [VOICE_FILE, truckMotor, doorOpen, doorShut, liftGate, liftHum, liftOpen, ...pavementSteps].map(file => SOUND + file) })
  const doors = [entity(Vector3.Zero()), entity(Vector3.Zero())]
  const steps = [entity(Vector3.Zero()), entity(Vector3.Zero())]
  return { entities, staged: new Map<string, Entity>(), truck, hull, wheels, roadPool, cabSweep, seatLoad, liftDots, liftLit: { count: 0 }, roadMarks, streetLamps, roadsideEntrance, liftGates, shaftBands,
    camera, friend, motor, voice, doors, steps, ringsideLight, entranceLight }
}

function play(entity: Entity, file: string, volume: number, loop = false): void {
  if (AudioSource.getOrNull(entity)?.audioClipUrl === SOUND + file) {
    AudioSource.playSound(entity, SOUND + file)
    return
  }
  if (!Transform.has(entity)) Transform.create(entity)
  AudioSource.createOrReplace(entity, { audioClipUrl: SOUND + file, playing: true, loop, volume, global: true, currentTime: 0 })
}

function moveRoadMark(mark: { id: Entity; start: number }, distance: number): number {
  const offset = (mark.start - ROAD_LOOP_START - distance + ROAD_LOOP_LENGTH) % ROAD_LOOP_LENGTH
  const z = ROAD_LOOP_START + offset
  Transform.getMutable(mark.id).position.z = z
  return z
}

function animate(stage: Stage, time: number, previous: number): void {
  const crossed = (at: number) => previous < at && time >= at
  const travel = clamp((time - .48) / (PARK_AT - .48))
  const progress = travel * (.78 + travel * (1.44 - 1.22 * travel))
  const distance = DRIVE_DISTANCE * progress
  const engineFade = 1 - ease((time - PARK_AT + .15) / 1.25)
  Transform.getMutable(stage.roadsideEntrance).position.z = DRIVE_DISTANCE - distance
  for (const mark of stage.roadMarks) moveRoadMark(mark, distance)
  for (const { id, side } of stage.wheels) {
    const roll = Quaternion.fromEulerDegrees(distance / .56 * (180 / Math.PI) * side, 0, 0)
    Transform.getMutable(id).rotation = Quaternion.multiply(yaw(side < 0 ? 180 : 0), roll)
  }
  const lampPositions = stage.streetLamps.map(mark => moveRoadMark(mark, distance))
  const nearest = lampPositions.reduce((best, mark) => Math.abs(mark - TRUCK_Z) < Math.abs(best - TRUCK_Z) ? mark : best)
  Transform.getMutable(stage.roadPool).position.z = nearest
  LightSource.getMutable(stage.roadPool).intensity = 3000 * ease(1 - Math.abs(nearest - TRUCK_Z) / 7.2)
  LightSource.getMutable(stage.cabSweep).intensity = 1300 * ease(1 - Math.abs(nearest - TRUCK_Z) / 5.5)

  if (crossed(.12)) play(stage.motor, truckMotor, .22, true)
  const motor = AudioSource.getMutableOrNull(stage.motor)
  if (motor?.playing) {
    motor.volume = .24 * engineFade * (1 - .24 * ease((time - VOICE_AT) / .25) * (1 - ease((time - 13.55) / .5)))
    motor.pitch = .84 + .23 * ease((time - .6) / 1.35) * (1 - ease((time - 12.5) / 2.2))
    motor.playing = engineFade > 0
  }
  if (crossed(VOICE_AT)) play(stage.voice, VOICE_FILE, .86)

  if (crossed(15.76)) play(stage.doors[0], doorOpen, .36)
  if (crossed(16.54)) play(stage.doors[1], doorOpen, .54)
  if (crossed(17.14)) play(stage.doors[0], doorShut, .39)
  if (crossed(18.82)) play(stage.doors[1], doorShut, .59)
  const firstStep = 18.22
  const previousStep = Math.floor((previous - firstStep) / .5)
  const stepIndex = Math.floor((time - firstStep) / .5)
  const walking = time < LIFT_AT || time >= ARENA_AT + .54
  if (walking && stepIndex >= 0 && stepIndex > previousStep && time < FINISH_AT - .3) {
    const side = stepIndex % 2
    play(stage.steps[side], pavementSteps[side], time < ARENA_AT ? .32 : .19)
  }

  const eye = Transform.getMutable(stage.camera)
  if (time < EXIT_AT) {
    const look = ease((time - 1.18) / 1.05) * (1 - ease((time - 12.50) / 1.12))
    eye.position.x = ROAD_X + PASSENGER_X + .12 * look
    eye.rotation = Quaternion.fromEulerDegrees(7 + 18 * look, -4 - 54 * look, 0)
    return
  }
  if (time >= ARENA_AT) {
    if (crossed(ARENA_AT)) {
      replaceFriend(stage, 'fight-night-friend-arena', arenaEntry, 12)
      LightSource.getMutable(stage.ringsideLight).active = true
      LightSource.getMutable(stage.entranceLight).active = true
    }
    if (crossed(ARENA_AT + .54)) {
      Tween.setMove(stage.friend, arenaEntry, ringside, 2950, EasingFunction.EF_LINEAR)
      playEmote(stage.friend, WALK)
    }
    if (crossed(ARENA_AT + 3.55)) {
      const friend = Transform.getMutable(stage.friend)
      Tween.deleteFrom(stage.friend)
      friend.position = ringside
      friend.rotation = yaw(-45)
      playEmote(stage.friend, 'idle')
    }
    const reveal = ease((time - ARENA_AT) / 1.1)
    const ground = point(SPAWN.x, FIGHT_FLOOR_Y + 1.66, SPAWN.z + .48 * reveal)
    const groundTurn = yaw(12 - 5 * ease((time - ARENA_AT - 2.3) / 1.25))
    const since = time - ARENA_AT
    const drift = clamp(since / (REVEAL_HOLD_S + REVEAL_BLEND_S))
    const high = point(SPAWN.x - 4.5 + 2.2 * drift, FIGHT_FLOOR_Y + 10.5 - 2.4 * drift, SPAWN.z - 7 + 2.5 * drift)
    const highTurn = Quaternion.fromEulerDegrees(25 - 4 * drift, Math.atan2(CENTRE_X - high.x, CENTRE_Z - high.z) * 180 / Math.PI, 0)
    const down = ease((since - REVEAL_HOLD_S) / REVEAL_BLEND_S)
    eye.position = Vector3.lerp(high, ground, down)
    eye.rotation = Quaternion.slerp(highTurn, groundTurn, down)
    return
  }

  if (crossed(EXIT_AT)) {
    replaceFriend(stage, 'fight-night-friend-walk', driverExit, 0)
  }
  if (crossed(16.78)) {
    playEmote(stage.friend, WALK)
    Tween.setMove(stage.friend, driverExit, truckNose, 1770, EasingFunction.EF_LINEAR)
  }
  if (crossed(18.55)) {
    Transform.getMutable(stage.friend).rotation = yaw(76)
    Tween.setMove(stage.friend, truckNose, walkway, 1890, EasingFunction.EF_LINEAR)
  }
  if (crossed(20.44)) {
    Transform.getMutable(stage.friend).rotation = yaw(0)
    Tween.setMove(stage.friend, walkway, threshold, (HALL_AT - 20.44) * 1000, EasingFunction.EF_LINEAR)
  }
  if (time >= HALL_AT) {
    if (crossed(HALL_AT)) {
      Tween.setMove(stage.friend, threshold, liftFriend, (LIFT_AT - HALL_AT) * 1000, EasingFunction.EF_LINEAR)
    }
    if (crossed(LIFT_CLOSE_AT)) play(stage.doors[1], liftGate, .45)
    if (crossed(LIFT_RISE_AT)) play(stage.doors[0], liftHum, .38)
    if (crossed(ARENA_AT - .45)) play(stage.doors[1], liftOpen, .42)
    if (crossed(LIFT_AT)) {
      const friend = Transform.getMutable(stage.friend)
      Tween.deleteFrom(stage.friend)
      friend.position = liftFriend
      friend.rotation = yaw(-23)
      playEmote(stage.friend, 'idle')
    }
    const throughHall = clamp((time - HALL_AT) / (LIFT_AT - HALL_AT))
    const walkBob = .022 * Math.sin((time - HALL_AT) * 12.57) * ease((LIFT_AT - time) / .25)
    const rideTime = Math.max(0, time - LIFT_RISE_AT)
    const shaftTravel = 3.3 * (rideTime - .23 * (1 - Math.exp(-rideTime / .23)))
    const shaftCycle = SHAFT_BAND_SPACING * stage.shaftBands.length
    const gateOffset = 1.76 - 1.19 * ease((time - LIFT_CLOSE_AT) / .47)
    for (const { id, side } of stage.liftGates) Transform.getMutable(id).position.x = DOOR_X + side * gateOffset
    for (const { id, y } of stage.shaftBands) {
      Transform.getMutable(id).position.y = ROAD_Y - .08 + ((y - shaftTravel) % shaftCycle + shaftCycle) % shaftCycle
    }
    const lit = rideTime > 0 ? Math.min(stage.liftDots.length, 1 + Math.floor(rideTime / .65)) : 0
    if (lit !== stage.liftLit.count) {
      stage.liftLit.count = lit
      stage.liftDots.forEach((dot, index) => Material.setBasicMaterial(dot, { diffuseColor: index < lit ? LIFT_DOT_ON : LIFT_DOT_OFF }))
    }
    const hum = rideTime > 0 ? .006 * Math.sin(rideTime * 41) : 0
    const cabJolt = .022 * Math.sin(rideTime * 15) * Math.exp(-rideTime * 3) + hum
    eye.position = point(DOOR_X - .25 * throughHall, ROAD_Y + 1.65 + .055 * ease(throughHall / .12) + walkBob + cabJolt,
      HALL_START_Z + (LIFT_CAMERA_Z - HALL_START_Z) * throughHall)
    const lookAtLamp = ease(throughHall / .15) * (1 - ease((throughHall - .18) / .22))
    eye.rotation = Quaternion.fromEulerDegrees(1.5 - 9 * lookAtLamp + 2 * throughHall, 7 * throughHall, 0)
    return
  }
  const stepOut = ease((time - 16.72) / 1.62)
  const walk = clamp((time - WALK_AT) / (HALL_AT - WALK_AT))
  const bob = .023 * Math.sin(Math.max(0, time - WALK_AT) * 12.57) * ease((HALL_AT - time) / .25)
  eye.position = point(ROAD_X + PASSENGER_X + 1.72 * stepOut + .52 * walk,
    ROAD_Y + EYE_Y - .44 * stepOut + .11 * Math.sin(Math.PI * stepOut) + bob, PASSENGER_Z + (HALL_START_Z - PASSENGER_Z) * walk)
  eye.rotation = Quaternion.fromEulerDegrees(7 + 11 * Math.sin(Math.PI * stepOut) - 5.5 * walk,
    -4 * (1 - stepOut) + 30 * Math.sin(Math.PI * stepOut) - 21 * ease((time - 18.3) / .49) * (1 - ease((time - 19.25) / 1.1)), 0)
}

const SPRINT = 'emotes/fn_sprint_emote.glb'
export const DRIVE_SONG = 'sounds/pit/drive-away-song.mp3'
export const DRIVE_SONG_MS = 149_500
const OUT_SONG_AT = .2
export const DRIVE_AWAY_ARENA_MS = 4_500
const takeoffSound = 'truck-takeoff.mp3'
const doorsSound = 'truck-doors.mp3'
const OUT_RUN_AT = .35
const OUT_ARENA_END = 3.4
const OUT_LIFT_STOP = 6.4
const OUT_LIFT_RUN = 6.75
const OUT_LIFT_END = 7.9
const OUT_STREET_RUN = 8.2
const OUT_STREET_END = 11.4
const OUT_TAKEOFF = 12.3
const OUT_END = OUT_SONG_AT + DRIVE_SONG_MS / 1000
const SWERVE_M = 3
const SWERVE_RUN_M = 7
const TRUCK_RUN_M = ROAD_END_Z - TRUCK_Z - 4
const OUT_FADE_S = 2.2
const OUT_TITLE_AT = 6.5
const OUT_SUB_AT = 8.6
const RUN_SPEED = 5.2
const HIDE_ME = 'drive-away'
const DEPARTURE_PRIORITY = 1
const OUTRO_FOV = 62

type Leg = { at: number; from: Vector3; to: Vector3; ms: number }
type Run = { key: string; legs: Leg[]; endAt: number; vanish: boolean }
type Departure = {
  stage: Stage
  time: number
  level: number
  cast: Map<string, Entity>
  runs: Run[]
  song: Entity
  crowd: Entity
  started: boolean
  skipTo: number
  choice: 'fight' | 'pit' | null
}
let departure: Departure | undefined
let fightAfterDeparture = false

const arenaHeroStart = point(CENTRE_X - .55, FIGHT_FLOOR_Y, CENTRE_Z - 3.9)
const arenaFriendStart = point(CENTRE_X + .75, FIGHT_FLOOR_Y, CENTRE_Z - 4.3)
const arenaEye = point(CENTRE_X + .3, FIGHT_FLOOR_Y + 1.2, SPAWN.z + .45)
const liftHero = point(DOOR_X - .45, HALL_FLOOR_Y, DOOR_Z + 7.15)
const liftMate = point(DOOR_X + .5, HALL_FLOOR_Y, DOOR_Z + 7.4)
const liftEye = point(DOOR_X - .05, HALL_FLOOR_Y + 1.5, DOOR_Z + 3.6)
const streetHero = point(DOOR_X - .35, HALL_FLOOR_Y, DOOR_Z + .95)
const streetMate = point(DOOR_X + .3, HALL_FLOOR_Y, DOOR_Z + 1.3)
const passengerDoor = point(ROAD_X + 1.6, ROAD_Y, TRUCK_Z - .1)
const truckCorner = point(ROAD_X - 1.75, ROAD_Y, TRUCK_Z + 3.4)
const chaseEye = point(ROAD_X + .9, ROAD_Y + .8, TRUCK_Z - 6.4)
const craneEye = point(ROAD_X - 28, ROAD_Y + 9, TRUCK_Z - 14)
const islandLook = point(ROAD_X + 2, ROAD_Y + 7, CENTRE_Z - 4)
const pitEye = point(CENTRE_X - 16, FIGHT_FLOOR_Y + 6, CENTRE_Z - 22)
const pitLook = point(CENTRE_X, FIGHT_FLOOR_Y + 1.2, CENTRE_Z)

function aim(eye: Vector3, target: Vector3): Quaternion {
  const dx = target.x - eye.x
  const dy = target.y - eye.y
  const dz = target.z - eye.z
  return Quaternion.fromEulerDegrees(-Math.atan2(dy, Math.hypot(dx, dz)) * 180 / Math.PI, Math.atan2(dx, dz) * 180 / Math.PI, 0)
}

function heroShape(id: string) {
  const base = AvatarBase.getOrNull(engine.PlayerEntity)
  const worn = AvatarEquippedData.getOrNull(engine.PlayerEntity)?.wearableUrns ?? []
  return {
    id: npcAvatarId(id), name: '', bodyShape: base?.bodyShapeUrn || BASE + 'BaseMale',
    skinColor: base?.skinColor, hairColor: base?.hairColor, eyeColor: base?.eyesColor,
    wearables: worn.length ? [...worn] : [...friendWearables],
    emotes: [...emotes.values()]
  }
}

function planRun(key: string, from: Vector3, points: Vector3[], startAt: number, vanish: boolean, speed = RUN_SPEED): Run {
  const legs: Leg[] = []
  let at = startAt
  let previous = from
  for (const to of points) {
    const ms = Math.max(120, Vector3.distance(previous, to) / speed * 1000)
    legs.push({ at, from: previous, to, ms })
    at += ms / 1000
    previous = to
  }
  return { key, legs, endAt: at, vanish }
}

function stageCast(cast: Map<string, Entity>, key: string, shape: PBAvatarShape, position: Vector3, heading: number): void {
  const entity = engine.addEntity()
  stageNpcAvatar(entity, position, yaw(heading), shape)
  cast.set(key, entity)
}

function dropCast(drive: Departure, key: string): void {
  const entity = drive.cast.get(key)
  if (entity === undefined) return
  engine.removeEntity(entity)
  drive.cast.delete(key)
}

export function prepareDriveAway(): void {
  if (departure || active) return
  const stage = createStage()
  engine.removeEntity(stage.friend)
  VirtualCamera.getMutable(stage.camera).fov = OUTRO_FOV
  Transform.getMutable(stage.roadsideEntrance).position.z = 0
  for (const mark of stage.roadMarks) moveRoadMark(mark, DRIVE_DISTANCE)
  const lamps = stage.streetLamps.map(mark => moveRoadMark(mark, DRIVE_DISTANCE))
  const nearest = lamps.reduce((best, mark) => Math.abs(mark - TRUCK_Z) < Math.abs(best - TRUCK_Z) ? mark : best)
  Transform.getMutable(stage.roadPool).position.z = nearest
  LightSource.getMutable(stage.roadPool).intensity = 3000 * ease(1 - Math.abs(nearest - TRUCK_Z) / 7.2)
  for (const { id, side } of stage.liftGates) Transform.getMutable(id).position.x = DOOR_X + side * .57
  const cast = new Map<string, Entity>()
  stageCast(cast, 'arena-hero', heroShape('fight-night-hero-arena'), arenaHeroStart, 180)
  stageCast(cast, 'arena-mate', friendShape('fight-night-friend-out-arena'), arenaFriendStart, 180)
  stageCast(cast, 'lift-hero', heroShape('fight-night-hero-lift'), liftHero, 180)
  stageCast(cast, 'lift-mate', friendShape('fight-night-friend-out-lift'), liftMate, 186)
  stageCast(cast, 'street-hero', heroShape('fight-night-hero-street'), streetHero, 180)
  stageCast(cast, 'street-mate', friendShape('fight-night-friend-out-street'), streetMate, 180)
  const runs = [
    planRun('arena-hero', arenaHeroStart, [point(CENTRE_X - 1.15, FIGHT_FLOOR_Y, SPAWN.z - 1.6)], OUT_RUN_AT, true),
    planRun('arena-mate', arenaFriendStart, [point(CENTRE_X + 1.3, FIGHT_FLOOR_Y, SPAWN.z - 1.4)], OUT_RUN_AT + .12, true),
    planRun('lift-hero', liftHero, [point(DOOR_X - .75, HALL_FLOOR_Y, DOOR_Z + 2.2)], OUT_LIFT_RUN, true, 4.6),
    planRun('lift-mate', liftMate, [point(DOOR_X + .8, HALL_FLOOR_Y, DOOR_Z + 2.4)], OUT_LIFT_RUN + .08, true, 4.6),
    planRun('street-hero', streetHero, [passengerDoor], OUT_STREET_RUN, true),
    planRun('street-mate', streetMate, [truckCorner, driverExit], OUT_STREET_RUN + .08, true)
  ]
  const song = engine.addEntity()
  const crowd = engine.addEntity()
  Transform.create(song, { position: point(CENTRE_X, FIGHT_FLOOR_Y + 2, CENTRE_Z) })
  Transform.create(crowd, { position: point(CENTRE_X, FIGHT_FLOOR_Y + 2, CENTRE_Z) })
  stage.entities.push(song, crowd)
  AssetLoad.create(song, { assets: [DRIVE_SONG, SOUND + takeoffSound, SOUND + doorsSound, 'sounds/pit/crowd-wild.mp3'] })
  departure = { stage, time: 0, level: 1, cast, runs, song, crowd, started: false, skipTo: 0, choice: null }
}

export function startDriveAway(level: number): void {
  if (active) return
  if (!departure) prepareDriveAway()
  if (!departure || departure.started) return
  departure.started = true
  departure.level = level
  if (ringsidePresence) hideNpcAvatar(ringsidePresence.friend)
  hideOwnBody(HIDE_ME, true)
  holdDepartureView(departure)
  console.log('[fight-night] drive away started')
}

export function driveAwayActive(): boolean {
  return !!departure?.started
}

export function chooseAfterDriveAway(choice: 'fight' | 'pit'): void {
  if (!departure?.started) return
  if (departure.time < OUT_STREET_END) {
    if (choice === 'fight') departure.skipTo = OUT_STREET_END
    return
  }
  departure.choice = choice
}

export function consumeDriveAwayFight(): boolean {
  const wanted = fightAfterDeparture
  fightAfterDeparture = false
  return wanted
}

function holdDepartureView(drive: Departure): void {
  if (MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity !== drive.stage.camera) {
    MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: drive.stage.camera })
  }
  if (!InputModifier.has(engine.PlayerEntity)) {
    InputModifier.create(engine.PlayerEntity, { mode: InputModifier.Mode.Standard({ disableAll: true }) })
  }
}

function finishDriveAway(drive: Departure): void {
  if (MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity === drive.stage.camera) {
    MainCamera.getMutable(engine.CameraEntity).virtualCameraEntity = undefined
  }
  InputModifier.deleteFrom(engine.PlayerEntity)
  hideOwnBody(HIDE_ME, false)
  if (ringsidePresence) showNpcAvatar(ringsidePresence.friend)
  for (const entity of drive.cast.values()) engine.removeEntity(entity)
  for (const entity of drive.stage.staged.values()) engine.removeEntity(entity)
  for (const entity of drive.stage.entities.slice().reverse()) engine.removeEntity(entity)
  setNightDriveAudio(false)
  fightAfterDeparture = drive.choice === 'fight'
  departure = undefined
  console.log('[fight-night] drive away returned control')
}

function playPit(entity: Entity, url: string, volume: number, loop = false): void {
  if (!Transform.has(entity)) Transform.create(entity)
  AudioSource.createOrReplace(entity, { audioClipUrl: url, playing: true, loop, volume, global: true, currentTime: 0 })
}

function truckTravel(since: number): number {
  if (since <= 0) return 0
  if (since < 2) return 3.25 * since * since
  return 13 + 13 * (since - 2) + 1.1 * (since - 2) * (since - 2)
}

function animateDeparture(drive: Departure, time: number, previous: number): void {
  const { stage } = drive
  const crossed = (at: number) => previous < at && time >= at
  const eye = Transform.getMutable(stage.camera)

  for (const run of drive.runs) {
    const entity = drive.cast.get(run.key)
    if (entity === undefined) continue
    run.legs.forEach((leg, index) => {
      if (!crossed(leg.at)) return
      Tween.setMove(entity, leg.from, leg.to, leg.ms, EasingFunction.EF_LINEAR)
      Transform.getMutable(entity).rotation = yaw(Math.atan2(leg.to.x - leg.from.x, leg.to.z - leg.from.z) * 180 / Math.PI)
      if (index === 0) playEmote(entity, SPRINT)
    })
    if (run.vanish && crossed(run.endAt)) {
      dropCast(drive, run.key)
      if (run.key.startsWith('street-')) play(stage.doors[run.key === 'street-hero' ? 0 : 1], doorsSound, .5)
    }
  }

  if (time < OUT_ARENA_END) {
    if (previous === 0) {
      showNpcAvatar(drive.cast.get('arena-hero')!)
      showNpcAvatar(drive.cast.get('arena-mate')!)
      if (soundEnabled('crowd')) playPit(drive.crowd, 'sounds/pit/crowd-wild.mp3', .55)
      setNightDriveAudio(true)
    }
    if (crossed(OUT_SONG_AT) && musicSwitchOn()) playPit(drive.song, DRIVE_SONG, .9)
    const drift = ease(time / OUT_ARENA_END)
    eye.position = point(arenaEye.x, arenaEye.y - .08 * drift, arenaEye.z - .35 * drift)
    eye.rotation = aim(eye.position, point(CENTRE_X - .1, FIGHT_FLOOR_Y + 1.15 - .25 * drift, CENTRE_Z - 2.5))
    return
  }

  if (time < OUT_LIFT_END) {
    if (crossed(OUT_ARENA_END)) {
      dropCast(drive, 'arena-hero')
      dropCast(drive, 'arena-mate')
      const crowd = AudioSource.getMutableOrNull(drive.crowd)
      if (crowd) crowd.playing = false
      showNpcAvatar(drive.cast.get('lift-hero')!)
      showNpcAvatar(drive.cast.get('lift-mate')!)
      playEmote(drive.cast.get('lift-hero')!, 'emotes/tired_hunched_emote.glb')
      playEmote(drive.cast.get('lift-mate')!, 'idle')
      play(stage.doors[0], liftHum, .4)
    }
    if (crossed(OUT_LIFT_STOP)) play(stage.doors[1], liftGate, .42)
    const ride = Math.min(time, OUT_LIFT_STOP) - OUT_ARENA_END
    const travel = 3.1 * ride
    const cycle = SHAFT_BAND_SPACING * stage.shaftBands.length
    for (const { id, y } of stage.shaftBands) {
      Transform.getMutable(id).position.y = ROAD_Y - .08 + ((y + travel) % cycle + cycle) % cycle
    }
    const lit = time < OUT_LIFT_STOP ? Math.max(1, 3 - Math.floor(ride / .95)) : 1
    if (lit !== stage.liftLit.count) {
      stage.liftLit.count = lit
      stage.liftDots.forEach((dot, index) => Material.setBasicMaterial(dot, { diffuseColor: index < lit ? LIFT_DOT_ON : LIFT_DOT_OFF }))
    }
    const settle = Math.max(0, time - OUT_LIFT_STOP)
    const jolt = time < OUT_LIFT_STOP ? .005 * Math.sin(ride * 41) : -.03 * Math.sin(settle * 18) * Math.exp(-settle * 5)
    eye.position = point(liftEye.x, liftEye.y + jolt, liftEye.z)
    eye.rotation = aim(eye.position, point(DOOR_X + .02, HALL_FLOOR_Y + 1.15, DOOR_Z + 7.4))
    return
  }

  if (time < OUT_STREET_END) {
    if (crossed(OUT_LIFT_END)) {
      dropCast(drive, 'lift-hero')
      dropCast(drive, 'lift-mate')
      showNpcAvatar(drive.cast.get('street-hero')!)
      showNpcAvatar(drive.cast.get('street-mate')!)
    }
    const stepNow = Math.floor((time - OUT_STREET_RUN) / .17)
    const stepBefore = Math.floor((previous - OUT_STREET_RUN) / .17)
    if (time >= OUT_STREET_RUN && time < OUT_STREET_RUN + 2.3 && stepNow > stepBefore) {
      play(stage.steps[stepNow % 2], pavementSteps[stepNow % 2], .3)
    }
    if (crossed(OUT_STREET_RUN + 2.2)) play(stage.motor, truckMotor, .26, true)
    const push = ease((time - OUT_LIFT_END) / (OUT_STREET_END - OUT_LIFT_END))
    eye.position = point(ROAD_X + 5.4 - .7 * push, ROAD_Y + 1.7, TRUCK_Z - 5.8 + 1.1 * push)
    eye.rotation = aim(eye.position, point(ROAD_X + 1.1, ROAD_Y + 1.05, TRUCK_Z + 5.2))
    return
  }

  if (crossed(OUT_STREET_END)) {
    dropCast(drive, 'street-hero')
    dropCast(drive, 'street-mate')
    if (!AudioSource.getOrNull(stage.motor)?.playing) play(stage.motor, truckMotor, .26, true)
  }
  const since = time - OUT_TAKEOFF
  if (crossed(OUT_TAKEOFF)) play(stage.voice, takeoffSound, .95)
  const motor = AudioSource.getMutableOrNull(stage.motor)
  if (motor?.playing) {
    motor.pitch = .9 + .5 * ease(since / 1.2)
    motor.volume = .26 * (1 - ease((since - .6) / 1.4))
    if (since > 2.2) motor.playing = false
  }
  const travel = truckTravel(since)
  if (travel < TRUCK_RUN_M) {
    const truck = Transform.getMutable(stage.truck)
    const bend = clamp(travel / SWERVE_RUN_M)
    const slope = SWERVE_M * 6 * bend * (1 - bend) / SWERVE_RUN_M
    truck.position.z = TRUCK_Z + travel
    truck.position.x = ROAD_X - SWERVE_M * ease(travel / SWERVE_RUN_M)
    const lift = since > 0 ? -3.2 * Math.exp(-since * 1.6) * Math.min(1, since * 9) : 0
    truck.rotation = Quaternion.fromEulerDegrees(lift, Math.atan2(-slope, 1) * 180 / Math.PI, 0)
    for (const { id, side } of stage.wheels) {
      const roll = Quaternion.fromEulerDegrees(travel / .56 * (180 / Math.PI) * side, 0, 0)
      Transform.getMutable(id).rotation = Quaternion.multiply(yaw(side < 0 ? 180 : 0), roll)
    }
  }
  const look = ease(since / 3)
  const crane = ease((since - 7) / 16)
  const home = ease((since - 26) / Math.max(20, OUT_END - OUT_TAKEOFF - 34))
  const roadAhead = point(ROAD_X - 1.5 * look, ROAD_Y + 1.25 + .35 * look, TRUCK_Z + 8 + 90 * look)
  const shake = since > 0 && since < 1.6 ? .02 * Math.sin(since * 60) * (1 - since / 1.6) : 0
  eye.position = Vector3.lerp(Vector3.lerp(chaseEye, craneEye, crane), pitEye, home)
  eye.position.y += shake
  eye.rotation = aim(eye.position, Vector3.lerp(Vector3.lerp(roadAhead, islandLook, crane), pitLook, home))
}

function departureView(drive: Departure) {
  const time = drive.time
  const opening = 1 - ease(time / .5)
  const cut = (at: number) => time < at ? ease((time - (at - .4)) / .4) : 1 - ease((time - at - .05) / .45)
  const closing = ease((time - OUT_END) / OUT_FADE_S)
  const since = time - OUT_TAKEOFF
  const next = Math.min(LANDLORD_LEVELS, drive.level + 1)
  return {
    fade: Math.max(opening, cut(OUT_ARENA_END), cut(OUT_LIFT_END), closing), loading: false, caption: undefined,
    outro: {
      choices: time >= OUT_STREET_END,
      title: `LEVEL ${drive.level} BEATEN`,
      titleAlpha: clamp((since - OUT_TITLE_AT) / .8) * (1 - closing),
      sub: 'THE LANDLORD WANTS HIS BLOCK BACK',
      subAlpha: clamp((since - OUT_SUB_AT) / .8) * (1 - closing),
      next: drive.level >= LANDLORD_LEVELS ? 'FIGHT AGAIN' : `FIGHT LEVEL ${next}`
    }
  }
}

function tickDeparture(dt: number): void {
  const drive = departure
  if (!drive?.started) return
  if (drive.choice || drive.time >= OUT_END + OUT_FADE_S) {
    finishDriveAway(drive)
    return
  }
  holdDepartureView(drive)
  if (drive.skipTo > drive.time) {
    for (const key of [...drive.cast.keys()]) dropCast(drive, key)
    const crowd = AudioSource.getMutableOrNull(drive.crowd)
    if (crowd) crowd.playing = false
    const hum = AudioSource.getMutableOrNull(drive.stage.doors[0])
    if (hum) hum.playing = false
    setNightDriveAudio(true)
    if (musicSwitchOn() && !AudioSource.getOrNull(drive.song)?.playing) playPit(drive.song, DRIVE_SONG, .9)
    const from = drive.skipTo - .001
    drive.time = from
    drive.skipTo = 0
    animateDeparture(drive, from + .002, from)
    drive.time = from + .002
    return
  }
  const previous = drive.time
  drive.time += dt
  animateDeparture(drive, drive.time, previous)
}

async function loadNightDriveEmotes(): Promise<void> {
  try {
    const { content } = await getSceneInformation({})
    for (const file of content) {
      const path = file.file.toLowerCase()
      if (path === SIT || path === WALK || path === SPRINT) emotes.set(path, `urn:decentraland:off-chain:scene-emote:${file.hash}-true`)
    }
    if (active && active.time === 0 && !active.seatRetried) {
      AvatarShape.getMutable(active.stage.friend).emotes = [...emotes.values()]
    }
  } catch {
  }
  emotesResolved = true
}

export function startNightDrive(): void {
  void loadNightDriveEmotes()
  prepareDriver()
  engine.addSystem(tickDeparture, DEPARTURE_PRIORITY)

  let arrivalSeconds = 0
  engine.addSystem(dt => {
    if (!active) {
      if (!autoEntry) {
        dropEarlyDriver()
        openBackgroundAvatars()
        return
      }
      const player = Transform.getOrNull(engine.PlayerEntity)?.position
      if (!player || !PlayerIdentityData.getOrNull(engine.PlayerEntity)?.address) return
      arrivalSeconds += dt
      if (Math.hypot(player.x - SPAWN.x, player.z - SPAWN.z) <= 3 && Math.abs(player.y - SPAWN.y) < 1) watchNightDrive()
      if (arrivalSeconds >= 10) autoEntry = false
      return
    }
    const { stage } = active
    if (active.skip || active.time >= FINISH_AT) {
      if (MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity === stage.camera) {
        MainCamera.getMutable(engine.CameraEntity).virtualCameraEntity = undefined
      }
      InputModifier.deleteFrom(engine.PlayerEntity)
      if (active.time < ARENA_AT) {
        replaceFriend(stage, 'fight-night-friend-arena', ringside, -45)
      } else {
        const friend = Transform.getMutable(stage.friend)
        Tween.deleteFrom(stage.friend)
        friend.position = ringside
        friend.rotation = yaw(-45)
        playEmote(stage.friend, 'idle')
      }
      LightSource.getMutable(stage.ringsideLight).active = true
      ringsidePresence = { friend: stage.friend, light: stage.ringsideLight }
      for (const staged of stage.staged.values()) engine.removeEntity(staged)
      stage.staged.clear()
      for (const entity of stage.entities.slice().reverse()) {
        if (entity !== stage.ringsideLight) engine.removeEntity(entity)
      }
      setNightDriveAudio(false)
      console.log('[fight-night] night drive returned control')
      active = undefined
      return
    }
    if (active.time < EXIT_AT && !holdDriverSeat(active, Date.now())) return
    openBackgroundAvatars()
    const previous = active.time
    active.time += dt
    if (previous < CUT_AT && active.time >= CUT_AT) {
      replaceFriend(stage, 'fight-night-friend-walk', liftFriend, -23)
      active.time = CUT_TO
      animate(stage, CUT_TO, CUT_TO - .001)
      return
    }
    animate(stage, active.time, previous)
  })
}
