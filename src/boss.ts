import { Animator, AudioSource, ColliderLayer, engine, Entity, GltfContainer, MeshCollider, Transform } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import {
  scrapEmoteBinding,
  scrapKoClipMs,
  scrapKoLoopRole,
  scrapKoReactionRole,
  scrapKoRole,
  type ScrapEmoteRole
} from '@shared/scrap-emotes'
import { SCRAP_KNOCKDOWN_RISE_MS, scrapKoPreludeMs, type ScrapKoStyle } from '@shared/scrap-fight'
import { slamFloor, type ScrapFightActor, type ScrapFightFx } from './plugins/scrap-fight'
import { BOSS_INDEX, BOSS_MARK, BOSS_SCALE, CENTRE_X, CENTRE_Z, DECK_RADIUS_M } from './layout'
import { fallFrame, fallMotion, type FallMotion } from './fall-motion'
import { LAST_RESORT_RETURN_RUSH_MS, LAST_RESORT_RUSH_MS } from '@shared/pit-last-resort'
import { LANDLORD_ARRIVAL_GAP_M, LANDLORD_BODY_RADIUS_M } from '@shared/pit-close-range'
import { landlordHitReaction } from '@shared/pit-boss'
import { stirCrowd } from './crowd'
import { quakeIsland } from './arena'
import { playWorldShockwave } from './shockwave'
import type { SpecialPlan } from '@shared/pit-specials'
import { attachLandlordVoice, landlordKicked, tickLandlordVoice } from './landlord-voice'

const BODY = 'models/boss/landlord.glb'
const RISE_MS = SCRAP_KNOCKDOWN_RISE_MS
const RELAXED = 'lobby_relaxed'
type LobbyGesture = { clip: string; ms: number; yaw: number; rallyAfter?: number; landsAfter?: number }
const LOBBY_GESTURES: readonly LobbyGesture[] = [
  { clip: 'lobby_clap', ms: 1100, yaw: 169, rallyAfter: 470 },
  { clip: 'lobby_rally', ms: 3400, yaw: 208, rallyAfter: 1540 },
  { clip: 'lobby_side_step', ms: 2100, yaw: 175 },
  { clip: 'lobby_flip', ms: 2420, yaw: 153, landsAfter: 1300, rallyAfter: 1450 },
  { clip: 'fight_taunt_chest_pound', ms: 1900, yaw: 180, rallyAfter: 480 },
  { clip: 'victory', ms: 1630, yaw: 180, rallyAfter: 620, landsAfter: 1150 },
  { clip: 'victory_fist_pump', ms: 2200, yaw: 172, rallyAfter: 900 },
  { clip: 'roll', ms: 1830, yaw: 196, landsAfter: 900 },
  { clip: 'state_footwork_bounce', ms: 2930, yaw: 180 },
  { clip: 'punch_jab', ms: 1060, yaw: 186 },
  { clip: 'punch_cross', ms: 1230, yaw: 174 },
  { clip: 'scrap_uppercut', ms: 560, yaw: 180 },
  { clip: 'scrap_front_kick', ms: 680, yaw: 180 },
  { clip: 'angry', ms: 800, yaw: 180, rallyAfter: 300 }
]
const QUIET_GESTURES = ['lobby_sway', 'lobby_scan', 'lobby_chest', 'fight_taunt_neck_crack', 'fight_taunt_shake_out']
const LOBBY_REST_MS = 450
const GLOATS: readonly { clip: string; ms: number; landsAfter?: number }[] = [
  { clip: 'angry', ms: 1100 },
  { clip: 'fight_taunt_chest_pound', ms: 1900 },
  { clip: 'victory', ms: 1630, landsAfter: 1150 },
  { clip: 'fight_taunt_chest_pound', ms: 1900 },
  { clip: 'victory_fist_pump', ms: 2200 },
  { clip: 'lobby_flip', ms: 2420, landsAfter: 1300 }
]
const MOVE_SOUNDS: Readonly<Record<string, string>> = {
  fight_taunt_chest_pound: 'sounds/pit/gorilla-chest.mp3',
  angry: 'sounds/pit/landlord-beast-roar.mp3',
  victory_fist_pump: 'sounds/pit/landlord-beast-roar.mp3'
}
const LANDING_FORCE = .6
const GUARD_GESTURES = [
  { clip: 'guard_slip_left', ms: 640 },
  { clip: 'guard_slip_right', ms: 640 },
  { clip: 'guard_tighten', ms: 620 }
] as const
type GuardGesture = typeof GUARD_GESTURES[number]
type Taunt = { clip: string; ms: number; rallyAfter?: number; mean?: boolean }
const TAUNTS: readonly Taunt[] = [
  { clip: 'fight_taunt_neck_crack', ms: 1400 },
  { clip: 'fight_taunt_shake_out', ms: 1600 },
  { clip: 'fight_taunt_chest_pound', ms: 1900, rallyAfter: 480, mean: true },
  { clip: 'fight_taunt_spit', ms: 1200 }
]
const RETIRED_TAUNTS = ['fight_taunt_beckon', 'fight_taunt_fist_palm', 'fight_taunt_wipe_point', 'fight_taunt_throat_slit']
const MEAN_TAUNTS = TAUNTS.filter(({ mean }) => mean)
const ROAR = TAUNTS[2]!
void RETIRED_TAUNTS
const HEAVY_WINDUP = 'fight_heavy_windup'
const CLIPS = [
  RELAXED,
  ...LOBBY_GESTURES.map(({ clip }) => clip),
  ...QUIET_GESTURES,
  ...GUARD_GESTURES.map(({ clip }) => clip),
  ...TAUNTS.map(({ clip }) => clip),
  HEAVY_WINDUP,
  'angry',
  'chest_open',
  'breather_backstep',
  'breather_exhale',
  'breather_ready',
  'crouch_idle',
  'death_a',
  'death_b',
  'death_c',
  'death_d',
  'defend',
  'dizzy',
  'fighting_idle',
  'pit_fall_back',
  'pit_fall_front',
  'pit_fall_side',
  'settled_back',
  'settled_front',
  'settled_side',
  'hit_knockback',
  'idle_hurt',
  'idle_shakeoff',
  'kneel_drop',
  'kneel_rise',
  'kneeling_tired',
  'last_resort_rush',
  'land_three_point',
  'laytoidle',
  'move_combat_step_forward',
  'punch_cross',
  'punch_jab',
  'push',
  'reject',
  'roll',
  'scrap_front_kick',
  'scrap_uppercut',
  'sleeping',
  'state_footwork_bounce',
  'victory',
  'victory_fist_pump',
  'zombie_idle_crouch'
]
const TURN_PER_S = 9
const BREATHER_STEP_MS = 500
const BREATHER_READY_MS = 280
const BREATHER_STEP_M = .54 * BOSS_SCALE

interface BossShow {
  fallStyle: ScrapKoStyle | null
  fallAt: number
  fallBodyAt: number
  onFloor: boolean
  kneeling: boolean
  getUpAt: number
  risingUntil: number
  stanceAt: number
  guardUntil: number
  breatherAt: number
  breatherMs: number
  homeX: number
  homeZ: number
  awayX: number
  awayZ: number
  motion: FallMotion | null
  landed: boolean
  rushAt: number
  rushDuration: number
  rushAfterRise: boolean
  rushStart: { x: number; z: number } | null
  rushEnd: { x: number; z: number } | null
}

function emptyShow(): BossShow {
  return {
    fallStyle: null,
    fallAt: 0,
    fallBodyAt: 0,
    onFloor: false,
    kneeling: false,
    getUpAt: 0,
    risingUntil: 0,
    stanceAt: 0,
    guardUntil: 0,
    breatherAt: 0,
    breatherMs: 1,
    homeX: BOSS_MARK.x,
    homeZ: BOSS_MARK.z,
    awayX: 0,
    awayZ: 1,
    motion: null,
    landed: false,
    rushAt: 0,
    rushDuration: LAST_RESORT_RUSH_MS,
    rushAfterRise: false,
    rushStart: null,
    rushEnd: null
  }
}

let boss: Entity | null = null
let bossBody: Entity | null = null
let show: BossShow = emptyShow()
let playTick = 0
let clipNow = RELAXED
let loopNow = true
let picturedSequence = -1
let idleUntil = 0
const idleBag: LobbyGesture[] = []
const guardBag: GuardGesture[] = []
let lastIdle: LobbyGesture | undefined
let lastGuard: GuardGesture | undefined
let idleYaw = 180
let idleRallyAt = 0
let idleLandingAt = 0
let landingSound: Entity | null = null
const tauntBag: Taunt[] = []
const meanBag: Taunt[] = []
let lastTaunt: Taunt | undefined
let tauntUntil = 0
let tauntNextAt = 0
let tauntRallyAt = 0
let enragePhase = 0
let gloatNextAt = 0
let gloatStep = 0
let gloatLandAt = 0
let moveSound: Entity | null = null
let slipLeft = false
const JOLT_MS = 300
let joltAt = 0
let joltCount = 0
let joltFrom: Vector3 | null = null
let joltDir = { x: 0, z: 1 }

function jolt(nowMs: number): void {
  if (boss === null) return
  if (joltFrom === null) joltFrom = Vector3.clone(Transform.get(boss).position)
  const me = Transform.getOrNull(engine.PlayerEntity)?.position
  const dx = me ? joltFrom.x - me.x : 0
  const dz = me ? joltFrom.z - me.z : 1
  const gap = Math.hypot(dx, dz) || 1
  joltDir = { x: dx / gap, z: dz / gap }
  joltCount += 1
  joltAt = nowMs
  landlordKicked(nowMs, joltCount)
}

const RECOIL_MS = 280
let recoil: { at: number; dir: { x: number; z: number }; size: number; applied: number } | null = null

function startRecoil(nowMs: number, damage: number): void {
  if (boss === null || down()) return
  const at = Transform.get(boss).position
  const me = Transform.getOrNull(engine.PlayerEntity)?.position
  const dx = me ? at.x - me.x : 0
  const dz = me ? at.z - me.z : 1
  const gap = Math.hypot(dx, dz) || 1
  if (recoil) tickRecoil(recoil.at + RECOIL_MS)
  recoil = { at: nowMs, dir: { x: dx / gap, z: dz / gap }, size: Math.min(.26, .06 + damage * .07), applied: 0 }
}

function tickRecoil(nowMs: number): void {
  if (!recoil || boss === null) return
  const t = Math.min(1, (nowMs - recoil.at) / RECOIL_MS)
  const push = t >= 1 ? 0 : Math.sin(Math.PI * t) ** .6 * recoil.size
  const delta = push - recoil.applied
  recoil.applied = push
  const at = Transform.get(boss).position
  Transform.getMutable(boss).position = Vector3.create(at.x + recoil.dir.x * delta, at.y, at.z + recoil.dir.z * delta)
  if (t >= 1) recoil = null
}

function tickJolt(nowMs: number): void {
  if (!joltAt || boss === null || joltFrom === null) return
  const t = (nowMs - joltAt) / JOLT_MS
  const push = t >= 1 ? 0 : Math.sin(Math.PI * t) * (.07 + .05 * Math.min(3, joltCount))
  Transform.getMutable(boss).position = Vector3.create(
    joltFrom.x + joltDir.x * push, joltFrom.y + push * .45, joltFrom.z + joltDir.z * push
  )
  if (t >= 1) {
    joltAt = 0
    joltFrom = null
  }
}
let enrageRoar = false

export interface BossFrame {
  sequence: number
  x: number
  y: number
  z: number
  qx: number
  qy: number
  qz: number
  qw: number
  clip: string
  loop: boolean
}

function clipOf(role: ScrapEmoteRole): string | null {
  const match = /^emotes\/(.+)_emote\.glb$/.exec(scrapEmoteBinding(role).ref)
  return match && CLIPS.includes(match[1]!) ? match[1]! : null
}

function play(role: ScrapEmoteRole, loop = false): void {
  const clip = clipOf(role)
  if (clip) playClip(clip, loop)
}

function playClip(clip: string, loop: boolean, quiet = false): void {
  if (boss === null) return
  const animator = Animator.getMutableOrNull(boss)
  if (!animator) return
  playTick += 1
  show.guardUntil = 0
  const sound = quiet ? undefined : MOVE_SOUNDS[clip]
  if (sound) {
    if (moveSound === null) {
      moveSound = engine.addEntity()
      Transform.create(moveSound, { parent: boss, position: Vector3.create(0, 1.4 / BOSS_SCALE, 0) })
    }
    AudioSource.createOrReplace(moveSound, { audioClipUrl: sound, playing: true, loop: false, global: false, volume: 1, currentTime: 0 })
  }
  if (!clip.startsWith('fight_taunt_')) tauntUntil = 0
  clipNow = clip
  loopNow = loop
  for (const state of animator.states) {
    const on = state.clip === clip
    state.playing = on
    state.weight = on ? 1 : 0
    if (!on) continue
    state.loop = loop
    state.shouldReset = true
    state.speed = playTick % 2 === 0 ? 1 : 1.0001
  }
}

export function createBoss(): Entity {
  if (boss !== null) return boss
  boss = engine.addEntity()
  Transform.create(boss, {
    position: Vector3.create(BOSS_MARK.x, BOSS_MARK.y, BOSS_MARK.z),
    rotation: Quaternion.fromEulerDegrees(0, 180, 0),
    scale: Vector3.create(BOSS_SCALE, BOSS_SCALE, BOSS_SCALE)
  })
  GltfContainer.create(boss, { src: BODY, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  attachLandlordVoice(boss)
  bossBody = engine.addEntity()
  Transform.create(bossBody, {
    parent: boss,
    position: Vector3.create(0, .96 / BOSS_SCALE, 0),
    scale: Vector3.create(2 * LANDLORD_BODY_RADIUS_M / BOSS_SCALE, 1.88 / BOSS_SCALE, 2 * LANDLORD_BODY_RADIUS_M / BOSS_SCALE)
  })
  Animator.create(boss, {
    states: [...new Set(CLIPS)].map((clip) => ({
      clip,
      playing: clip === RELAXED,
      loop: clip === RELAXED,
      weight: clip === RELAXED ? 1 : 0,
      speed: 1,
      shouldReset: false
    }))
  })
  return boss
}

function setBossBody(active: boolean): void {
  if (bossBody === null || MeshCollider.has(bossBody) === active) return
  if (active) MeshCollider.setCylinder(bossBody, .5, .5, ColliderLayer.CL_PHYSICS)
  else MeshCollider.deleteFrom(bossBody)
}

export function bossActor(): ScrapFightActor | null {
  if (boss === null) return null
  const tf = Transform.getOrNull(boss)
  if (!tf) return null
  return { npcIndex: BOSS_INDEX, entity: boss, x: tf.position.x, y: tf.position.y, z: tf.position.z }
}

export function observeBoss(): BossFrame | null {
  const tf = boss === null ? null : Transform.getOrNull(boss)
  if (!tf) return null
  return {
    sequence: playTick,
    x: tf.position.x, y: tf.position.y, z: tf.position.z,
    qx: tf.rotation.x, qy: tf.rotation.y, qz: tf.rotation.z, qw: tf.rotation.w,
    clip: clipNow, loop: loopNow
  }
}

export function presentBoss(frame: BossFrame, dt: number): void {
  if (boss === null) return
  const tf = Transform.getMutableOrNull(boss)
  if (!tf) return
  const blend = Math.min(1, dt * 15)
  tf.position = Vector3.lerp(tf.position, Vector3.create(frame.x, frame.y, frame.z), blend)
  tf.rotation = Quaternion.slerp(tf.rotation, Quaternion.create(frame.qx, frame.qy, frame.qz, frame.qw), blend)
  if (spectatorLandAt && Date.now() >= spectatorLandAt) {
    spectatorLandAt = 0
    quakeIsland(1.4)
    playWorldShockwave(true, { x: frame.x, z: frame.z })
  }
  if (picturedSequence !== frame.sequence && CLIPS.includes(frame.clip)) {
    picturedSequence = frame.sequence
    if (frame.clip === 'land_three_point') spectatorLandAt = Date.now() + LANDING_CLIP_LEAD_MS
    if (/^settled_|^kneeling_tired$/.test(frame.clip) && !/^settled_|^kneeling_tired$/.test(clipNow)) quakeIsland(1)
    playClip(frame.clip, frame.loop)
    show.fallAt = /^(pit_fall_|settled_|kneel_drop|kneeling_tired)/.test(frame.clip) ? Date.now() : 0
  }
  tickLandlordVoice(Date.now(), boss, true, playTick, clipNow)
}

function down(): boolean {
  return show.fallAt > 0 || show.risingUntil > 0
}

function fallPosture(style: ScrapKoStyle): 'front' | 'back' | 'side' {
  if (style === 'face_down' || style === 'stagger') return 'front'
  return style === 'spin' || style === 'roll' ? 'side' : 'back'
}

function startFall(style: ScrapKoStyle, nowMs: number, getUpAt: number, kneel = false): void {
  endBreather()
  show.rushAt = 0
  show.rushAfterRise = false
  show.risingUntil = 0
  show.fallStyle = style
  show.fallAt = nowMs
  show.fallBodyAt = 0
  show.onFloor = false
  show.kneeling = kneel
  show.landed = false
  show.motion = null
  show.getUpAt = getUpAt
  show.stanceAt = 0
  if (kneel) playClip('kneel_drop', false)
  else {
    const body = boss === null ? null : Transform.getOrNull(boss)
    const foe = Transform.getOrNull(engine.PlayerEntity)
    if (body && foe && !getUpAt) {
      show.motion = fallMotion(style, body.position, foe.position, .55)
      show.fallBodyAt = nowMs
      playClip(`pit_fall_${fallPosture(style)}`, false)
    } else play(scrapKoReactionRole(style))
  }
}

const FINAL_FALL_CLIP = 'death_b'
const FINAL_LAND_MS = 820
const FINAL_SETTLE_MS = 1_800
const FINAL_GROANS: readonly [number, string][] = [
  [1_350, 'sounds/pit/landlord-hurt-2.wav'], [2_500, 'sounds/pit/landlord-winded.wav'], [3_700, 'sounds/pit/landlord-hurt-1.wav']
]
let finalFall: { at: number; landed: boolean; settled: boolean; groan: number } | null = null

function startFinalFall(nowMs: number): void {
  endBreather()
  show.rushAt = 0
  show.rushAfterRise = false
  show.risingUntil = 0
  show.fallStyle = 'fly_back'
  show.fallAt = nowMs
  show.fallBodyAt = 0
  show.onFloor = false
  show.kneeling = false
  show.landed = false
  show.motion = null
  show.getUpAt = 0
  show.stanceAt = 0
  finalFall = { at: nowMs, landed: false, settled: false, groan: 0 }
  playClip(FINAL_FALL_CLIP, false)
}

function groan(clip: string): void {
  if (boss === null) return
  if (moveSound === null) {
    moveSound = engine.addEntity()
    Transform.create(moveSound, { parent: boss, position: Vector3.create(0, 1.4 / BOSS_SCALE, 0) })
  }
  AudioSource.createOrReplace(moveSound, { audioClipUrl: clip, playing: true, loop: false, global: false, volume: 1, currentTime: 0 })
}

function tickFinalFall(nowMs: number): boolean {
  if (!finalFall || boss === null || show.fallAt !== finalFall.at) return false
  const age = nowMs - finalFall.at
  if (!finalFall.landed && age >= FINAL_LAND_MS) {
    finalFall.landed = true
    show.landed = true
    show.onFloor = true
    const at = Transform.get(boss).position
    slamFloor({ x: at.x, z: at.z }, nowMs)
    quakeIsland(1.3)
  }
  if (!finalFall.settled && age >= FINAL_SETTLE_MS) {
    finalFall.settled = true
    playClip('settled_back', false)
  }
  while (finalFall.groan < FINAL_GROANS.length && age >= FINAL_GROANS[finalFall.groan]![0]) {
    groan(FINAL_GROANS[finalFall.groan]![1])
    finalFall.groan += 1
  }
  return true
}

function tickFall(nowMs: number): void {
  if (tickFinalFall(nowMs)) return
  if (!show.fallAt || !show.fallStyle) return
  if (show.motion && boss !== null) {
    const frame = fallFrame(show.motion, nowMs - show.fallAt)
    Transform.getMutable(boss).position = Vector3.create(frame.x, frame.y, frame.z)
    if (frame.landed && !show.landed) {
      show.landed = true
      show.onFloor = true
      playClip(`settled_${fallPosture(show.fallStyle)}`, false)
      slamFloor(frame, nowMs)
      quakeIsland(1)
    }
  }
  if (show.getUpAt && nowMs >= show.getUpAt) {
    show.fallAt = 0
    show.fallStyle = null
    show.risingUntil = show.getUpAt + RISE_MS
    show.getUpAt = 0
    show.onFloor = false
    if (show.kneeling) playClip('kneel_rise', false)
    else play('rise')
    show.kneeling = false
    return
  }
  if (show.kneeling) {
    if (!show.onFloor && nowMs - show.fallAt >= 460) {
      show.onFloor = true
      playClip('kneeling_tired', true)
      const landedAt = bossActor()
      if (landedAt) slamFloor(landedAt, nowMs)
      quakeIsland(.85)
    }
    return
  }
  if (!show.fallBodyAt) {
    if (nowMs - show.fallAt < scrapKoPreludeMs(show.fallStyle)) return
    show.fallBodyAt = nowMs
    const role = scrapKoRole(show.fallStyle)
    play(role, scrapKoLoopRole(role))
    return
  }
  if (show.onFloor) return
  const clipMs = scrapKoClipMs(show.fallStyle)
  if (!Number.isFinite(clipMs) || nowMs - show.fallBodyAt < clipMs) return
  show.onFloor = true
  play('downIdle', true)
}

function startBreather(nowMs: number, ms: number): void {
  if (boss === null || down() || show.breatherAt) return
  const tf = Transform.getOrNull(boss)
  const me = Transform.getOrNull(engine.PlayerEntity)
  if (!tf) return
  const dx = me ? tf.position.x - me.position.x : 0
  const dz = me ? tf.position.z - me.position.z : 1
  const len = Math.hypot(dx, dz) || 1
  show.breatherAt = nowMs
  show.breatherMs = Math.max(1, ms)
  show.homeX = tf.position.x
  show.homeZ = tf.position.z
  show.awayX = dx / len
  show.awayZ = dz / len
  show.stanceAt = 0
  facePlayer(1)
  playClip('breather_backstep', false)
}

function placeAt(x: number, z: number): void {
  if (boss === null) return
  const tf = Transform.getMutableOrNull(boss)
  if (tf) tf.position = Vector3.create(x, BOSS_MARK.y, z)
}

function placeOnDeck(x: number, z: number): void {
  const dx = x - CENTRE_X
  const dz = z - CENTRE_Z
  const cap = Math.min(1, (DECK_RADIUS_M - .65) / (Math.hypot(dx, dz) || 1))
  placeAt(CENTRE_X + dx * cap, CENTRE_Z + dz * cap)
}

function endBreather(): void {
  show.breatherAt = 0
}

function tickBreather(nowMs: number): void {
  if (!show.breatherAt) return
  const age = nowMs - show.breatherAt
  if (age < BREATHER_STEP_MS || clipNow === 'breather_backstep') {
    const u = Math.max(0, Math.min(1, age / BREATHER_STEP_MS))
    const step = BREATHER_STEP_M * u * u * (3 - 2 * u)
    placeOnDeck(show.homeX + show.awayX * step, show.homeZ + show.awayZ * step)
  }
  if (age >= show.breatherMs) {
    endBreather()
    if (!down()) play('guard', true)
  } else if (age >= show.breatherMs - BREATHER_READY_MS) {
    if (clipNow !== 'breather_ready') playClip('breather_ready', false)
  } else if (age >= BREATHER_STEP_MS && clipNow !== 'breather_exhale') {
    playClip('breather_exhale', true)
  }
}

function facePlayer(dt: number): void {
  if (boss === null || down()) return
  const tf = Transform.getMutableOrNull(boss)
  const me = Transform.getOrNull(engine.PlayerEntity)
  if (!tf || !me) return
  const dx = me.position.x - tf.position.x
  const dz = me.position.z - tf.position.z
  if (dx * dx + dz * dz < 0.04) return
  const want = Quaternion.fromEulerDegrees(0, (Math.atan2(dx, dz) * 180) / Math.PI, 0)
  tf.rotation = Quaternion.slerp(tf.rotation, want, Math.min(1, dt * TURN_PER_S))
}

function advanceTowardPlayer(dt: number, speed: number): boolean {
  const actor = bossActor()
  const player = Transform.getOrNull(engine.PlayerEntity)?.position
  if (!speed || !actor || !player || Math.abs(player.y - actor.y) > 1.3) return false
  const dx = player.x - actor.x
  const dz = player.z - actor.z
  const gap = Math.hypot(dx, dz)
  const walking = clipNow === 'move_combat_step_forward'
  if (gap <= (walking ? 2.12 : 2.55)) return false
  const step = Math.min(gap - 2.12, Math.min(dt, .075) * speed)
  if (!walking) play('stepForward', true)
  placeOnDeck(actor.x + dx * step / gap, actor.z + dz * step / gap)
  return true
}

function beginRush(now: number, returning = false): void {
  endBreather()
  const actor = bossActor()
  const player = Transform.getOrNull(engine.PlayerEntity)
  if (!actor || !player || down()) return
  const dx = actor.x - player.position.x
  const dz = actor.z - player.position.z
  const distance = Math.hypot(dx, dz)
  const awayX = distance > .01 ? dx / distance : 0
  const awayZ = distance > .01 ? dz / distance : 1
  const windup = returning ? .32 : Math.min(1.5, Math.max(.42, 3.7 - distance))
  show.rushAt = now
  show.rushDuration = returning ? LAST_RESORT_RETURN_RUSH_MS : LAST_RESORT_RUSH_MS
  show.rushStart = { x: actor.x, z: actor.z }
  show.rushEnd = { x: actor.x + awayX * windup, z: actor.z + awayZ * windup }
  show.stanceAt = 0
  play('guard', true)
}

function tickRush(now: number, dt: number): void {
  const actor = bossActor()
  const player = Transform.getOrNull(engine.PlayerEntity)
  if (!actor || !player || !show.rushStart || !show.rushEnd) return
  facePlayer(dt)
  const age = now - show.rushAt
  if (age < 670) {
    const u = Math.min(1, age / 480)
    const step = u * u * (3 - 2 * u)
    placeAt(show.rushStart.x + (show.rushEnd.x - show.rushStart.x) * step,
      show.rushStart.z + (show.rushEnd.z - show.rushStart.z) * step)
    return
  }
  const dx = player.position.x - actor.x
  const dz = player.position.z - actor.z
  const distance = Math.hypot(dx, dz)
  if (distance <= LANDLORD_ARRIVAL_GAP_M || age >= show.rushDuration) {
    if (clipNow === 'last_resort_rush') play('guard', true)
    return
  }
  if (clipNow !== 'last_resort_rush') playClip('last_resort_rush', true)
  const pace = show.rushDuration === LAST_RESORT_RETURN_RUSH_MS ? 1.45 : 1
  const step = Math.min(distance - LANDLORD_ARRIVAL_GAP_M, dt * pace * (.49 + Math.min(1, age / show.rushDuration) * .62))
  placeAt(actor.x + dx / distance * step, actor.z + dz / distance * step)
}

function tauntGap(): number {
  return enragePhase ? 2000 + Math.random() * 2000 : 3000 + Math.random() * 3000
}

function startTaunt(taunt: Taunt, nowMs: number): void {
  lastTaunt = taunt
  playClip(taunt.clip, false, true)
  tauntUntil = nowMs + taunt.ms
  tauntNextAt = tauntUntil + tauntGap()
  tauntRallyAt = taunt.rallyAfter === undefined ? 0 : nowMs + taunt.rallyAfter
}

function taunt(nowMs: number): void {
  const mean = enragePhase > 0 && Math.random() < .7
  startTaunt(mean ? nextGesture(meanBag, MEAN_TAUNTS, lastTaunt) : nextGesture(tauntBag, TAUNTS, lastTaunt), nowMs)
}

function roar(nowMs: number): void {
  enrageRoar = false
  startTaunt(ROAR, nowMs)
  tauntUntil = 0
  tauntRallyAt = 0
  stirCrowd('rally')
  show.stanceAt = nowMs + 1100
}

function resetTaunts(nextAt: number): void {
  tauntUntil = 0
  tauntRallyAt = 0
  tauntNextAt = nextAt
  enragePhase = 0
  enrageRoar = false
}

function nextGesture<T>(bag: T[], choices: readonly T[], previous: T | undefined): T {
  if (!bag.length) {
    bag.push(...choices)
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      const held = bag[i]!
      bag[i] = bag[j]!
      bag[j] = held
    }
    const last = bag.length - 1
    if (last > 0 && bag[last] === previous) {
      const first = bag[0]!
      bag[0] = bag[last]!
      bag[last] = first
    }
  }
  return bag.pop()!
}

export function applyBossFx(fxs: readonly ScrapFightFx[], nowMs: number): void {
  for (const fx of fxs) {
    if (fx.kind === 'last_resort_rush') {
      beginRush(nowMs)
      continue
    }
    if (fx.kind === 'npc_breather') {
      startBreather(nowMs, fx.ms)
      continue
    }
    if (fx.kind === 'ground_kick') {
      jolt(nowMs)
      continue
    }
    if (fx.kind === 'ko') {
      special = null
      startFinalFall(nowMs)
      continue
    }
    if (fx.kind === 'knockdown') {
      special = null
      startFall(fx.style, nowMs, fx.getUpAtMs, fx.kneel)
      show.rushAfterRise = fx.resumeRush === true
      continue
    }
    if (fx.kind === 'lost') show.rushAfterRise = false
    if (fx.kind === 'enrage') {
      enragePhase = fx.phase
      enrageRoar = true
      continue
    }
    if (fx.kind === 'soaked') {
      endBreather()
      show.rushAt = 0
      show.rushAfterRise = false
      show.fallAt = 0
      show.fallStyle = null
      show.risingUntil = 0
      playClip('idle_shakeoff', false)
      show.stanceAt = nowMs + 1600
      continue
    }
    if (down()) continue
    if (fx.kind === 'lost') {
      endBreather()
      show.rushAt = 0
      gloatStep = 0
      gloatNextAt = nowMs
      show.stanceAt = 0
      continue
    }
    if (fx.kind === 'landed') {
      if (special) continue
      startRecoil(nowMs, fx.damage)
      endBreather()
      if (fx.tier === 'close') {
        playClip('guard_tighten', false)
        show.stanceAt = 0
        show.guardUntil = nowMs + 620
      } else {
        const hit = landlordHitReaction(fx.damage)
        if (hit === 'light') {
          slipLeft = !slipLeft
          playClip(slipLeft ? 'guard_slip_left' : 'guard_slip_right', false)
          show.stanceAt = 0
          show.guardUntil = nowMs + 520
        } else if (hit === 'medium') {
          playClip('idle_hurt', false)
          show.stanceAt = nowMs + 560
        } else if (hit === 'heavy') {
          playClip('dizzy', false)
          show.stanceAt = nowMs + 820
        } else {
          play('hurt')
          show.stanceAt = nowMs + 830
        }
      }
      continue
    }
    if (show.breatherAt) continue
    if (fx.kind === 'npc_heavy') {
      if (show.rushAt) continue
      playClip(HEAVY_WINDUP, false)
      show.stanceAt = nowMs + fx.inMs + 500
    } else if (fx.kind === 'npc_swing') {
      play(fx.visual)
      show.stanceAt = nowMs + (fx.visual === 'frontKick' ? 760 : 520)
    } else if (fx.kind === 'npc_guard') {
      if (nowMs < show.stanceAt || clipNow === 'move_combat_step_forward') continue
      lastGuard = nextGesture(guardBag, GUARD_GESTURES, lastGuard)
      show.stanceAt = 0
      playClip(lastGuard.clip, false)
      show.guardUntil = nowMs + lastGuard.ms
    } else if (fx.kind === 'stance') {
      if (clipNow !== 'move_combat_step_forward' && clipNow !== HEAVY_WINDUP) play('guard', true)
    } else if (fx.kind === 'tell' && fx.taunt) {
      taunt(nowMs)
      show.stanceAt = tauntUntil
    } else if (fx.kind === 'tell') {
      play("guard", true)
      show.stanceAt = nowMs + 1200
    } else if (fx.kind === 'intro') {
      play('taunt1')
      show.stanceAt = nowMs + 2300
    }
  }
}

function tickLobby(nowMs: number, dt: number): void {
  if (boss === null) return
  const tf = Transform.getMutable(boss)
  tf.rotation = Quaternion.slerp(tf.rotation, Quaternion.fromEulerDegrees(0, idleYaw, 0), Math.min(1, dt * 4))
  if (idleLandingAt && nowMs >= idleLandingAt) {
    if (nowMs - idleLandingAt < 250) {
      if (landingSound === null) {
        landingSound = engine.addEntity()
        Transform.create(landingSound)
      }
      const forward = Vector3.rotate(Vector3.Forward(), tf.rotation)
      Transform.getMutable(landingSound).position = Vector3.create(
        tf.position.x - forward.x * .47 * BOSS_SCALE, tf.position.y + .05, tf.position.z - forward.z * .47 * BOSS_SCALE
      )
      AudioSource.createOrReplace(landingSound, {
        audioClipUrl: 'sounds/pit/landlord-landing.wav', playing: true, loop: false, volume: .77
      })
      quakeIsland(LANDING_FORCE)
    }
    idleLandingAt = 0
  }
  if (idleRallyAt && nowMs >= idleRallyAt) {
    if (nowMs < idleUntil) stirCrowd('rally')
    idleRallyAt = 0
  }
  if (nowMs < idleUntil) return
  if (clipNow !== RELAXED || !idleUntil) {
    if (clipNow !== RELAXED) playClip(RELAXED, true)
    idleUntil = nowMs + LOBBY_REST_MS + Math.random() * 500
    return
  }
  const gesture = nextGesture(idleBag, LOBBY_GESTURES, lastIdle)
  lastIdle = gesture
  idleYaw = gesture.yaw
  playClip(gesture.clip, false)
  idleUntil = nowMs + gesture.ms
  idleRallyAt = gesture.rallyAfter === undefined ? 0 : nowMs + gesture.rallyAfter
  idleLandingAt = gesture.landsAfter === undefined ? 0 : nowMs + gesture.landsAfter
}

const LANDING_CLIP_LEAD_MS = 350
let special: { plan: SpecialPlan; step: string; landed: boolean } | null = null
let spectatorLandAt = 0

export function stageBossSpecial(plan: SpecialPlan): void {
  if (boss === null || down()) return
  endBreather()
  tauntUntil = 0
  recoil = null
  special = { plan, step: '', landed: false }
}

export function bossSpecialActive(): boolean {
  return special !== null
}

function stageStep(name: string, clip: string, loop = false): void {
  if (!special || special.step === name) return
  special.step = name
  playClip(clip, loop)
}

function faceTowards(x: number, z: number): void {
  if (boss === null) return
  const tf = Transform.getMutable(boss)
  const dx = x - tf.position.x
  const dz = z - tf.position.z
  if (dx * dx + dz * dz < .01) return
  tf.rotation = Quaternion.fromEulerDegrees(0, Math.atan2(dx, dz) * 180 / Math.PI, 0)
}

function setAt(x: number, y: number, z: number): void {
  if (boss === null) return
  Transform.getMutable(boss).position = Vector3.create(x, BOSS_MARK.y + y, z)
}

function landHard(at: { x: number; z: number }, nowMs: number): void {
  slamFloor(at, nowMs)
  quakeIsland(1.4)
  playWorldShockwave(true, at)
}

function tickSpecialStage(nowMs: number, dt: number): void {
  if (!special || boss === null) return
  const { plan } = special
  const ease = (u: number) => u * u * (3 - 2 * u)
  const arc = (u: number, peak: number) => 4 * peak * u * (1 - u)
  if (nowMs >= plan.endAt) {
    special = null
    play('guard', true)
    return
  }
  if (plan.kind === 'slam') {
    const jumpAt = plan.impactAt - 520
    if (nowMs < plan.startedAt + 800) stageStep('roar', 'angry')
    else if (nowMs < jumpAt) {
      stageStep('coil', 'crouch_idle', true)
      facePlayer(dt)
    } else if (nowMs < plan.impactAt) {
      if (nowMs >= plan.impactAt - LANDING_CLIP_LEAD_MS) stageStep('land', 'land_three_point')
      const u = Math.min(1, (nowMs - jumpAt) / 520)
      setAt(plan.from.x + (plan.to.x - plan.from.x) * u, arc(u, 1.35), plan.from.z + (plan.to.z - plan.from.z) * u)
    } else if (!special.landed) {
      special.landed = true
      setAt(plan.to.x, 0, plan.to.z)
      landHard(plan.to, nowMs)
    }
    return
  }
  if (plan.kind === 'charge') {
    const runAt = plan.impactAt - Math.round(Math.hypot(plan.to.x - plan.from.x, plan.to.z - plan.from.z) / 7.5 * 1000)
    const start = Transform.get(boss).position
    if (nowMs < plan.warnAt) {
      stageStep('back', 'breather_backstep')
      const u = ease(Math.min(1, (nowMs - plan.startedAt) / (plan.warnAt - plan.startedAt)))
      setAt(start.x + (plan.from.x - start.x) * u * .35, 0, start.z + (plan.from.z - start.z) * u * .35)
      faceTowards(plan.to.x, plan.to.z)
    } else if (nowMs < runAt) {
      if (nowMs < plan.warnAt + 800) stageStep('roar', 'angry')
      else stageStep('lower', HEAVY_WINDUP, true)
      setAt(plan.from.x, 0, plan.from.z)
      faceTowards(plan.to.x, plan.to.z)
    } else if (nowMs < plan.impactAt) {
      stageStep('run', 'last_resort_rush', true)
      const u = Math.min(1, (nowMs - runAt) / Math.max(1, plan.impactAt - runAt))
      setAt(plan.from.x + (plan.to.x - plan.from.x) * u, 0, plan.from.z + (plan.to.z - plan.from.z) * u)
      faceTowards(plan.to.x, plan.to.z)
    } else {
      stageStep('stumble', 'dizzy', true)
      if (!special.landed) {
        special.landed = true
        setAt(plan.to.x, 0, plan.to.z)
        quakeIsland(.6)
      }
    }
    return
  }
  const jumpAt = plan.impactAt - 650
  if (nowMs < plan.warnAt) {
    stageStep('flip', 'lobby_flip')
    const u = ease(Math.min(1, (nowMs - plan.startedAt) / (plan.warnAt - plan.startedAt)))
    const start = special.step === 'flip' ? Transform.get(boss).position : plan.from
    setAt(start.x + (plan.from.x - start.x) * Math.min(1, u * .25), 0, start.z + (plan.from.z - start.z) * Math.min(1, u * .25))
  } else if (nowMs < jumpAt) {
    stageStep('coil', 'crouch_idle', true)
    setAt(plan.from.x, 0, plan.from.z)
    faceTowards(plan.target.x, plan.target.z)
  } else if (nowMs < plan.impactAt) {
    if (nowMs >= plan.impactAt - LANDING_CLIP_LEAD_MS) stageStep('land', 'land_three_point')
    const u = Math.min(1, (nowMs - jumpAt) / 650)
    setAt(plan.from.x + (plan.target.x - plan.from.x) * u, arc(u, 2.2), plan.from.z + (plan.target.z - plan.from.z) * u)
    faceTowards(plan.target.x, plan.target.z)
  } else if (!special.landed) {
    special.landed = true
    setAt(plan.target.x, 0, plan.target.z)
    landHard(plan.target, nowMs)
  }
}

export function tickBoss(nowMs: number, dt: number, fighting = false, advanceSpeed = 0): void {
  if (boss === null) return
  tickBreather(nowMs)
  tickFall(nowMs)
  tickJolt(nowMs)
  tickRecoil(nowMs)
  tickLandlordVoice(nowMs, boss, fighting, playTick, clipNow)
  if (show.risingUntil && nowMs >= show.risingUntil) {
    show.risingUntil = 0
    if (show.rushAfterRise) {
      show.rushAfterRise = false
      beginRush(nowMs, true)
    } else play('guard', true)
  }
  setBossBody(fighting && !down())
  if (special && fighting && !down()) {
    tickSpecialStage(nowMs, dt)
    return
  }
  special = null
  if (down() || show.breatherAt) return
  if (show.rushAt) {
    tickRush(nowMs, dt)
    return
  }
  if (!fighting) {
    tickLobby(nowMs, dt)
    return
  }
  if (gloatNextAt) {
    if (gloatLandAt && nowMs >= gloatLandAt) {
      gloatLandAt = 0
      quakeIsland(LANDING_FORCE)
    }
    if (nowMs >= gloatNextAt) {
      const gloat = GLOATS[gloatStep % GLOATS.length]!
      gloatStep += 1
      playClip(gloat.clip, false)
      gloatNextAt = nowMs + gloat.ms
      gloatLandAt = gloat.landsAfter === undefined ? 0 : nowMs + gloat.landsAfter
      stirCrowd('rally')
    }
    return
  }
  facePlayer(dt)
  if (tauntRallyAt && nowMs >= tauntRallyAt) {
    if (tauntUntil) stirCrowd('rally')
    tauntRallyAt = 0
  }
  if (enrageRoar) {
    roar(nowMs)
    return
  }
  if (nowMs < show.stanceAt) return
  if (advanceTowardPlayer(dt, advanceSpeed)) {
    show.stanceAt = 0
  } else if (tauntUntil) {
    if (nowMs < tauntUntil) return
    tauntUntil = 0
    play('guard', true)
  } else if (show.stanceAt || clipNow === 'move_combat_step_forward' || (show.guardUntil && nowMs >= show.guardUntil)) {
    show.stanceAt = 0
    play('guard', true)
  } else if (!show.guardUntil && nowMs >= tauntNextAt) taunt(nowMs)
}

export function beginBossBout(): void {
  finalFall = null
  special = null
  gloatNextAt = gloatStep = gloatLandAt = 0
  joltAt = joltCount = 0
  joltFrom = null
  const wasDown = show.fallAt > 0
  show = emptyShow()
  idleUntil = 0
  idleRallyAt = 0
  idleLandingAt = 0
  resetTaunts(Date.now() + 3000 + Math.random() * 3000)
  placeAt(BOSS_MARK.x, BOSS_MARK.z)
  if (wasDown) {
    show.risingUntil = Date.now() + RISE_MS
    play('rise')
  } else {
    play('guard', true)
  }
}

export function endBossBout(): void {
  finalFall = null
  special = null
  gloatNextAt = gloatStep = gloatLandAt = 0
  if (boss !== null) tickLandlordVoice(Date.now(), boss, false, playTick, clipNow)
  setBossBody(false)
  const wasDown = show.fallAt > 0
  picturedSequence = -1
  idleUntil = 0
  idleRallyAt = 0
  idleLandingAt = 0
  idleYaw = 180
  resetTaunts(0)
  endBreather()
  show = emptyShow()
  placeAt(BOSS_MARK.x, BOSS_MARK.z)
  if (wasDown) {
    show.risingUntil = Date.now() + RISE_MS
    play('rise')
  } else playClip(RELAXED, true)
}
