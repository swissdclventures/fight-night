import {
  AudioSource, AvatarAnchorPointType, AvatarAttach, AvatarShape, Billboard, BillboardMode, ColliderLayer, engine, Entity, InputAction,
  Material, MeshCollider, MeshRenderer, PointerEvents, PointerEventType, TextShape, Transform,
  VisibilityComponent, inputSystem
} from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import type { DrinkOffer, PitDrink } from '@shared/pit-arcade'
import { RESORT_AIM_EMOTE, type LastResortFrame } from '@shared/pit-last-resort'
import { npcAvatarId } from '@shared/stand-in'
import { createBackgroundNpcAvatar } from './npc-avatar'
import { getSceneInformation } from '~system/Runtime'
import { CENTRE_X, CENTRE_Z, CIRCLE_RADIUS_M, DECK_Y, FIGHT_FLOOR_Y, PLAYER_MARK } from './layout'
import { fightIntensity, setFightMusic, soundEnabled } from './fight-night-sound'
import { createDrink, showCup } from './pit-drinks'
import { createPickupBeacon, showPickupBeacon, type PickupBeacon } from './pickup-beacon'
import { setResortLighting } from './arena'
import { createHeldResortPistol, createResortPistol, faceHeldPistol, showResortPistol } from './resort-props'
import { showWaterBurst } from './water-fx'

const reactions = {
  cheer: ['emotes/audience_cheer_emote.glb', 'fistpump'],
  clap: ['emotes/audience_clap_high_emote.glb', 'clap'],
  point: ['emotes/hh_lock_point_emote.glb', 'wave'],
  toss: ['emotes/victory_fist_pump_emote.glb', 'fistpump'],
  talk: ['emotes/angry_emote.glb', 'wave'],
  jump: ['emotes/crowd_jump_punch_emote.glb', 'fistpump'],
  beckon: ['emotes/crowd_come_on_emote.glb', 'raiseHand'],
  scream: ['emotes/crowd_scream_lean_emote.glb', 'fistpump'],
  stomp: ['emotes/crowd_stomp_clap_emote.glb', 'clap'],
  shove: ['emotes/push_emote.glb', 'wave'],
  win: ['emotes/victory_emote.glb', 'fistpump'],
  aim: [RESORT_AIM_EMOTE, 'wave'],
  wipe: ['emotes/idle_shakeoff_emote.glb', 'shrug']
} as const
type Reaction = keyof typeof reactions
const FRENZY: Reaction[] = ['cheer', 'jump', 'scream', 'cheer', 'clap', 'point', 'jump', 'beckon', 'stomp', 'scream', 'talk', 'shove', 'win']
const CALM: Reaction[] = ['talk', 'point', 'clap', 'cheer', 'talk', 'beckon']
const HOT: Reaction[] = ['cheer', 'point', 'clap', 'cheer', 'jump']
const WILD: Reaction[] = ['jump', 'win', 'jump', 'scream', 'stomp', 'jump', 'cheer']
const base = 'urn:decentraland:off-chain:base-avatars:'
const skins = [
  { r: .28, g: .13, b: .08 }, { r: .54, g: .31, b: .22 },
  { r: .81, g: .57, b: .43 }, { r: .4, g: .22, b: .17 }, { r: .68, g: .43, b: .31 }
]
const tops = [
  'urn:decentraland:matic:collections-v2:0xe6b81eb0387dda3cecf9fc3879e8274181bd4d49:3', 'black_jacket', 'puffer_jacket_hoodie',
  'urn:decentraland:matic:collections-v2:0x053ad359aa122d33a3cf48c1b35292978498041a:2', 'baggy_pullover', 'poloblacktshirt',
  'urn:decentraland:matic:collections-v2:0x33f2a8f159f2f8919e3631731f2ed5e76bfbc731:0', 'sport_jacket', 'turtle_neck_sweater',
  'urn:decentraland:matic:collections-v2:0x671d6ffeded0673ad9c8ed1d5d3fcc3367a2abfe:0', 'puffer_jacket', 'sleeveless_punk_shirt',
  'urn:decentraland:matic:collections-v2:0xf96043a1e4f12488d834c106f4ea25c8d3cc0546:0', 'green_hoodie'
]
const bottoms = ['distressed_black_Jeans', 'grey_joggers', 'brown_pants', 'hip_hop_joggers', 'safari_pants', 'distressed_black_Jeans',
  'comfortablepants', 'brown_pants_02', 'trash_jean', 'grey_joggers', 'f_brown_trousers']
const shoes = ['sport_black_shoes', 'm_mountainshoes.glb', 'citycomfortableshoes', 'classic_shoes', 'sport_black_shoes', 'sneakers']
const menHair = ['short_hair', 'cornrows', 'semi_afro', 'slicked_hair', 'rasta', 'hair_punk', 'keanu_hair', 'semi_bold', 'modern_hair',
  'hair_coolshortstyle', 'casual_hair_03', 'standard_hair']
const womenHair = ['pony_tail', 'hair_bun', 'shoulder_hair', 'curly_hair', 'shoulder_bob_hair', 'cornrows', 'semi_afro', 'double_bun']
const beards = ['full_beard', 'goatee_beard', 'short_boxed_beard', 'beard', 'balbo_beard', 'handlebar']
const shades = ['black_sun_glasses', 'aviatorstyle', 'retro_sunglasses']
const hairTints = [{ r: .06, g: .05, b: .04 }, { r: .2, g: .12, b: .07 }, { r: .32, g: .18, b: .09 }, { r: .1, g: .08, b: .06 },
  { r: .55, g: .4, b: .22 }, { r: .45, g: .44, b: .42 }]

function crowdLook(index: number, feminine: boolean): string[] {
  const pick = <T>(list: readonly T[], salt: number): T => list[(index * salt + Math.floor(index / list.length) * 3) % list.length]!
  const look = [pick(tops, 5), pick(bottoms, 7), pick(shoes, 3), feminine ? pick(womenHair, 5) : pick(menHair, 7),
    `eyes_${String(index * 3 % 11).padStart(2, '0')}`, `eyebrows_${String(index % 8).padStart(2, '0')}`,
    feminine ? `f_mouth_0${index % 9}` : `mouth_0${index % 8}`]
  if (!feminine && index % 2 === 0) look.push(pick(beards, 5))
  if (index % 5 === 2) look.push(pick(shades, 2))
  return look
}

const places = [
  [[-3.9,-.9],[-4.23,-1.7],[-4.95,-1.25],[-4.96,-2.12],[-4.75,-.38]],
  [[-2.35,3.42],[-1.58,3.84],[-2.13,4.63],[-2.96,4.2]],
  [[4.04,.46],[3.9,1.37],[3.7,2.18],[4.82,1.03],[4.78,1.91],[5.43,.55]],
  [[2.65,-3.19],[3.47,-3.71],[2.58,-4.05]],
  [[.87,4.35],[1.64,4.77]],
  [[-5.9,.4],[-6.3,-.6],[-5.6,1.3],[-6.6,.9]],
  [[6.0,-.6],[6.4,.6],[5.9,2.6],[6.8,1.7]],
  [[-.6,5.6],[.4,6.0],[2.6,5.4]]
] as const

const voices = {
  laugh: ['laugh-1', 'laugh-2', 'laugh-3'],
  chat: ['lobby-laugh-1', 'lobby-laugh-2', 'lobby-clink', 'lobby-whistle', 'lobby-clink'],
  shout: ['lobby-taunt-1', 'lobby-taunt-2', 'crowd-whistle-1', 'crowd-whistle-2'],
  ohh: ['crowd-ohh-1'],
  roar: ['crowd-roar-1', 'crowd-roar-2'],
  whistle: ['crowd-whistle-1', 'crowd-whistle-2'],
  groan: ['crowd-groan'],
  chant: ['crowd-chant', 'crowd-stomp']
} as const
type Voice = keyof typeof voices
type ClusterVoice = 'laugh' | 'chat' | 'shout'
const lengths: Record<string, number> = {
  'lobby-laugh-1': 2, 'lobby-laugh-2': 1.9, 'lobby-clink': 1, 'lobby-whistle': 1.25, 'lobby-taunt-1': 1.5, 'lobby-taunt-2': 1.7,
  'crowd-whistle-1': 1, 'crowd-whistle-2': 1.1, 'crowd-chant': 5.8, 'crowd-stomp': 4.8
}
export type CrowdMoment = 'enter' | 'hit' | 'down' | 'rally' | 'celebrate'

interface Spectator {
  entity: Entity; x: number; z: number; next: number; mate?: Spectator
  ux: number; uz: number; room: number; r: number; goal: number; step: number; px: number; pz: number
}
interface Bed { entity: Entity; gain: number }
interface Call { at: number; voice: Voice; volume: number; entity: Entity }
interface Bill { entity: Entity; start: number; x: number; z: number; vx: number; vz: number; spin: number }
interface Cluster {
  people: Spectator[]
  voice: Entity
  nextVoice: number
  busyUntil: number
  accent?: { at: number; kind: ClusterVoice }
  speaker?: Spectator
  gain: number
  emphatic: boolean
  last: string
}
const crowd: Spectator[] = []
const clusters: Cluster[] = []
const bills: Bill[] = []
const spacing: [Spectator, Spectator, number][] = []
const calls: Call[] = []
const MIN_RADIUS_M = CIRCLE_RADIUS_M + .45
const armed = new Set<string>()
const DRINK_SPOTS = [[-1.8, -1.65], [1.85, 1.75], [1.8, -1.7], [-1.75, 1.65]] as const
const PISTOL_SPOTS = [[-2.85, -.85], [2.85, -.85], [.05, 2.91]] as const
const RIVALS = [5, 11, 18] as const
export const RESORT_RIVAL_COUNT = RIVALS.length
export const RESORT_SUPPORT_COUNT = PISTOL_SPOTS.length
let resortFrame: LastResortFrame | null = null
type HeldPistol = ReturnType<typeof createHeldResortPistol>
let resortProp: {
  hand: Entity; target: Entity; pistol: HeldPistol; rivalAim: Entity; drop: Entity; floorPistol: Entity
  fighterHand: Entity; fighterPistol: HeldPistol; fighterAim: Entity
  mark: Entity; tone: Entity
} | null = null
let attachedFighter: string | null = null
let resortStarted = 0
let resortRevealed = 0
let drinks: { drop: Entity; target: Entity; cups: Record<PitDrink, Entity> } | null = null
let beacons: { drink: PickupBeacon; pistol: PickupBeacon } | null = null
let activeOffer: DrinkOffer | null = null
let offerClickable = false
let resortClickable = false
let pickupKeyHeld = false
let lastPickupPress = -1
let pickupChime: Entity
const PICKUP_RANGE_M = 3.2
const DRINK_RANGE_M = 2.6
let time = 0
let stamp = 0
let excitedUntil = 0
let mood: readonly Reaction[] = []
let moodUntil = 0
let chantUntil = 0
let nextToss = 5
let quietUntil = 0
let nextQuiet = 23
let lastHit = -Infinity
let lastDown = -Infinity
let voicesOn = true
let lastSplashLaugh = -Infinity
let crowdFightLive = false
let wasLive = false
let beds: { lobby: Bed; fight: Bed } | null = null
let mob: Entity
let chanter: Entity
let fans: Entity
let lastFans = -Infinity
let swellUntil = 0
let nextChant = 0
let surge = 0
let surgeGoal = 0
let surgeHold = 0

export function setCrowdFightLive(active: boolean): void {
  crowdFightLive = active
  setFightMusic(active)
}

async function armEmotes(): Promise<void> {
  try {
    const info = await getSceneInformation({})
    const hashes = new Map(info.content.map(item => [item.file.toLowerCase(), item.hash]))
    const urns = []
    for (const [path] of Object.values(reactions)) {
      const hash = hashes.get(path)
      if (!hash) continue
      armed.add(path)
      urns.push(`urn:decentraland:off-chain:scene-emote:${hash}-false`)
    }
    for (const person of crowd) AvatarShape.getMutable(person.entity).emotes = urns
  } catch (error) {
    console.log('[pit] crowd using base emotes', error)
  }
}

function face(person: Spectator, x: number, z: number): void {
  const transform = Transform.getMutable(person.entity)
  const angle = Math.atan2(x - transform.position.x, z - transform.position.z)
  transform.rotation = Quaternion.fromEulerDegrees(0, angle * 180 / Math.PI, 0)
}

function play(person: Spectator, reaction: Reaction): void {
  const [path, fallback] = reactions[reaction]
  const shape = AvatarShape.getMutable(person.entity)
  shape.expressionTriggerId = reaction === 'aim' || reaction === 'wipe' || armed.has(path)
    ? path : fallback
  shape.expressionTriggerTimestamp = ++stamp
  const partner = person.mate
  if ((reaction === 'talk' || reaction === 'shove') && partner) face(person, partner.px, partner.pz)
  else face(person, CENTRE_X, CENTRE_Z)
}

function floorPoint(spot: readonly [number, number]): Vector3 {
  return Vector3.create(CENTRE_X + spot[0], FIGHT_FLOOR_Y, CENTRE_Z + spot[1])
}

export function nearestDrinkDrop(kind: PitDrink, player: Vector3 | undefined): number {
  const first = kind === 'burger' ? 0 : 1
  if (!player) return first
  const a = floorPoint(DRINK_SPOTS[first])
  const b = floorPoint(DRINK_SPOTS[first + 2]!)
  return Math.hypot(a.x - player.x, a.z - player.z) <= Math.hypot(b.x - player.x, b.z - player.z)
    ? first : first + 2
}

export function floorDrinkInReach(offer: DrinkOffer, player: Vector3): boolean {
  const spot = DRINK_SPOTS[offer.holder]
  if (!spot) return false
  const point = floorPoint(spot)
  return Math.hypot(point.x - player.x, point.z - player.z) <= DRINK_RANGE_M &&
    Math.abs(point.y - player.y) < 1.5
}

function poseFloorCup(cup: Entity, kind: PitDrink, size: number): void {
  const bottom = kind === 'burger' ? .045 : .08
  Transform.getMutable(cup).position = Vector3.create(0, bottom * size + .01, 0)
  showCup(cup, true, size)
}

export function presentFloorDrink(offer: DrinkOffer | null, clickable = false): void {
  if (!drinks || (activeOffer?.kind === offer?.kind && activeOffer?.holder === offer?.holder &&
      offerClickable === clickable)) return
  const spot = offer && DRINK_SPOTS[offer.holder]
  activeOffer = spot ? offer : null
  offerClickable = !!activeOffer && clickable
  const { drop, target, cups } = drinks
  showCup(cups.burger, false)
  showCup(cups.energy, false)
  if (spot && offer) {
    const point = floorPoint(spot)
    Transform.getMutable(drop).position = point
    poseFloorCup(cups[offer.kind], offer.kind, 2.24)
    if (offerClickable) chimeAt(point)
  }
  setPickupPrompt(target, null)
}

function setPickupPrompt(target: Entity, label: string | null, maxDistance = PICKUP_RANGE_M + .5): void {
  if (label) {
    MeshCollider.setBox(target, ColliderLayer.CL_POINTER)
    PointerEvents.createOrReplace(target, {
      pointerEvents: [{ eventType: PointerEventType.PET_DOWN,
        eventInfo: { button: InputAction.IA_POINTER, hoverText: label, maxDistance } }]
    })
  } else if (MeshCollider.has(target)) {
    MeshCollider.deleteFrom(target)
    PointerEvents.deleteFrom(target)
  }
}

function chimeAt(point: Vector3): void {
  Transform.getMutable(pickupChime).position = Vector3.create(point.x, point.y + .25, point.z)
  pitCue(pickupChime, 'sounds/pit/pickup-ready.wav', .75)
}

export type PickupKind = PitDrink | 'pistol' | 'rival'
interface PickupMarker { kind: PickupKind; position: Vector3; inReach: boolean; distance: number; target: Entity | null }

export function floorPickupMarkers(): PickupMarker[] {
  const player = Transform.getOrNull(engine.PlayerEntity)?.position
  const list: PickupMarker[] = []
  if (!player) return list
  function add(p: Vector3 | undefined, kind: PickupKind, target: Entity | null, height: number): void {
    if (!p || !player) return
    const distance = Math.hypot(p.x - player.x, p.z - player.z)
    const inReach = (kind === 'burger' || kind === 'energy') && activeOffer ? floorDrinkInReach(activeOffer, player) :
      distance <= PICKUP_RANGE_M && Math.abs(p.y - player.y) < 1.5
    list.push({ kind, position: Vector3.create(p.x, p.y + height, p.z), distance, target, inReach: target !== null && inReach })
  }
  if (drinks && activeOffer && offerClickable) add(Transform.get(drinks.drop).position, activeOffer.kind, drinks.target, .26)
  if (resortFrame?.phase === 'offer' && resortClickable && resortProp) {
    add(Transform.get(resortProp.drop).position, 'pistol', resortProp.target, .23)
  }
  if (resortFrame?.phase === 'showdown' && resortFrame.allyRevealed && !resortFrame.allyHit && !resortFrame.result) {
    const rival = crowd[RIVALS[resortFrame.rival]!]
    add(rival && Transform.getOrNull(rival.entity)?.position, 'rival', null, 1.72)
  }
  return list
}

export function floorPistolOffer(): { inReach: boolean } | null {
  const marker = floorPickupMarkers().find(item => item.kind === 'pistol')
  return marker ? { inReach: marker.inReach } : null
}

export function floorPickupInput(): 'pistol' | null {
  const pressed = inputSystem.isPressed(InputAction.IA_PRIMARY)
  const grab = pressed && !pickupKeyHeld
  pickupKeyHeld = pressed
  const markers = floorPickupMarkers().sort((a, b) => a.distance - b.distance)
  for (const marker of markers) {
    if (marker.target === null || marker.kind !== 'pistol') continue
    const command = inputSystem.getInputCommand(InputAction.IA_POINTER, PointerEventType.PET_DOWN, marker.target)
    if (!command || command.timestamp <= lastPickupPress) continue
    lastPickupPress = command.timestamp
    if (marker.inReach) return 'pistol'
  }
  return grab && markers.some(marker => marker.kind === 'pistol' && marker.inReach) ? 'pistol' : null
}

export function nearestResortDrop(x: number, z: number): number {
  let closest = 0
  let gap = Infinity
  PISTOL_SPOTS.forEach((spot, slot) => {
    const p = floorPoint(spot)
    const distance = Math.hypot(p.x - x, p.z - z)
    if (distance < gap) {
      closest = slot
      gap = distance
    }
  })
  return closest
}

export function resortAllyPoint(slot: number): Vector3 | null {
  const person = crowd[RIVALS[slot]!]
  const p = person && Transform.getOrNull(person.entity)?.position
  return p ? Vector3.create(p.x, p.y + 1.3, p.z) : null
}

function pitCue(entity: Entity, clip: string, volume: number, global = false): void {
  AudioSource.createOrReplace(entity, { audioClipUrl: clip, playing: true, loop: false, volume, global })
}

export function presentLastResortCrowd(frame: LastResortFrame | null, clickable = false, fighterId?: string): void {
  if (!resortProp || (!frame && !resortFrame)) return
  const old = resortFrame
  resortFrame = frame
  const canGrab = frame?.phase === 'offer' && clickable
  const showdown = frame?.phase === 'showdown'
  setResortLighting(showdown && !frame.result)
  const { hand, target, pistol, rivalAim, fighterHand, fighterPistol, fighterAim, mark, tone, drop, floorPistol } = resortProp
  const aim = showdown && !frame.result ? frame.aim : undefined
  const player = aim?.player ?? PLAYER_MARK
  Transform.getMutable(rivalAim).position = Vector3.create(player.x, player.y + 1.48, player.z)
  if (fighterId && aim) {
    if (attachedFighter !== fighterId) {
      AvatarAttach.createOrReplace(fighterHand, {
        avatarId: fighterId, anchorPointId: AvatarAnchorPointType.AAPT_RIGHT_HAND
      })
      attachedFighter = fighterId
    }
    const { direction } = aim
    Transform.getMutable(fighterAim).position = Vector3.create(
      player.x + direction.x * 7, player.y + 1.48 + direction.y * 7, player.z + direction.z * 7
    )
  }
  showResortPistol(fighterPistol.root, !!(fighterId && aim))
  if (canGrab !== resortClickable) {
    resortClickable = canGrab
    setPickupPrompt(target, canGrab ? 'Grab water pistol' : null)
  }
  if (!frame) {
    showResortPistol(pistol.root, false)
    showResortPistol(floorPistol, false)
    TextShape.getMutable(mark).text = ''
    if (old?.phase === 'showdown') {
      for (const person of crowd) {
        Transform.getMutable(person.entity).position = Vector3.create(person.x, DECK_Y + .03, person.z)
        person.next = time + Math.random() * 2.5
        person.r = person.goal = 0
        person.px = person.x
        person.pz = person.z
      }
    }
    return
  }
  if (frame.phase !== old?.phase) {
    if (showdown) {
      resortStarted = time
      resortRevealed = time
      showResortPistol(floorPistol, false)
      showResortPistol(pistol.root, false)
      pitCue(tone, 'sounds/pit/pickup-ready.wav', .58)
    } else {
      const spot = PISTOL_SPOTS[frame.supporter]
      if (spot) {
        const point = floorPoint(spot)
        Transform.getMutable(drop).position = point
        showResortPistol(floorPistol, true, 1.85)
        if (resortClickable) chimeAt(point)
      }
    }
  }
  if (!showdown) return
  const rival = crowd[RIVALS[frame.rival]!]
  if (frame.water && (frame.shots > (old?.shots ?? 0) || (frame.result === 'ally' && old?.result !== 'ally'))) {
    showWaterBurst(frame.water)
    if (frame.water.soaked && frame.shots > (old?.shots ?? 0)) laughAtSplash(frame.water.end, rival)
  }
  if (frame.allyRevealed && !old?.allyRevealed && rival) {
    resortRevealed = time
    AvatarAttach.createOrReplace(hand, {
      avatarId: AvatarShape.get(rival.entity).id,
      anchorPointId: AvatarAnchorPointType.AAPT_RIGHT_HAND
    })
    face(rival, player.x, player.z)
    faceHeldPistol(pistol, rivalAim)
    play(rival, 'aim')
    showResortPistol(pistol.root, !frame.allyHit, 1.25)
    TextShape.getMutable(mark).text = '!'
  }
  if (frame.allyHit && !old?.allyHit && rival) {
    play(rival, 'wipe')
    showResortPistol(pistol.root, false)
  }
  if (frame.allyHit || frame.result) TextShape.getMutable(mark).text = ''
}

function tickResort(): void {
  if (!resortProp) return
  if (resortFrame?.phase === 'offer') {
    const size = 1.85 + .08 * Math.sin(time * 6)
    Transform.getMutable(resortProp.floorPistol).position = Vector3.create(0, .064 * size + .012, 0)
    showResortPistol(resortProp.floorPistol, true, size)
  } else if (resortFrame?.allyRevealed && !resortFrame.allyHit && !resortFrame.result) {
    showResortPistol(resortProp.pistol.root, true, 1.28 + .08 * Math.sin(time * 10))
  }
  if (resortFrame?.phase !== 'showdown') return
  const { rival, allyRevealed, allyHit } = resortFrame
  const target = allyRevealed ? crowd[RIVALS[rival]!] : null
  const clear = Math.min(1, (time - resortStarted) / .85)
  const forward = Math.min(1, (time - resortRevealed) / .53)
  for (const person of crowd) {
    if (person === target && allyHit) continue
    const step = person === target ? .79 + .23 * (1 - forward) : 1 + clear * .24
    Transform.getMutable(person.entity).position = Vector3.create(
      CENTRE_X + (person.x - CENTRE_X) * step, DECK_Y + .03, CENTRE_Z + (person.z - CENTRE_Z) * step
    )
  }
  if (allyRevealed && !allyHit && !resortFrame.result) {
    const player = resortFrame.aim?.player ?? PLAYER_MARK
    if (target) face(target, player.x, player.z)
    const p = resortAllyPoint(rival)
    if (p) Transform.getMutable(resortProp.mark).position = Vector3.create(p.x, p.y + .8, p.z)
  }
}

const recentVoices: string[] = []
const RECENT_VOICES = 3
const SPOKEN_REST_S = 45
const spokenAt = new Map<string, number>()

function say(cluster: Cluster, kind: ClusterVoice, gain: number, emphatic = false): void {
  const rested = (clip: string) => !clip.startsWith('lobby-taunt') || time - (spokenAt.get(clip) ?? -Infinity) >= SPOKEN_REST_S
  const fresh = voices[kind].filter(clip => clip !== cluster.last && !recentVoices.includes(clip) && rested(clip))
  const options = fresh.length ? fresh : voices[kind].filter(clip => clip !== cluster.last && rested(clip))
  if (!options.length) return
  const clip = options[Math.floor(Math.random() * options.length)]!
  if (clip.startsWith('lobby-taunt')) spokenAt.set(clip, time)
  cluster.last = clip
  recentVoices.push(clip)
  if (recentVoices.length > RECENT_VOICES) recentVoices.shift()
  cluster.gain = gain
  cluster.emphatic = emphatic
  const speakers = cluster.people.filter(person => person !== cluster.speaker)
  const speaker = speakers[Math.floor(Math.random() * speakers.length)] ?? cluster.people[0]!
  cluster.speaker = speaker
  Transform.getMutable(cluster.voice).parent = speaker.entity
  AudioSource.createOrReplace(cluster.voice, {
    audioClipUrl: `sounds/pit/${clip}.mp3`,
    playing: true, loop: false, global: false,
    volume: gain * (!emphatic && time < quietUntil ? .52 : 1), currentTime: 0,
    pitch: .96 + Math.random() * .08
  })
  cluster.busyUntil = time + (lengths[clip] ?? 2.35)
}

function pick<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)]!
}

function call(voice: Voice, volume: number, delay = 0, entity = mob): void {
  if (soundEnabled('crowd')) calls.push({ at: time + delay, voice, volume, entity })
}

function chant(volume: number): void {
  call('chant', volume, 0, chanter)
  chantUntil = time + 5.6
  nextChant = time + 15 + Math.random() * 14
  mood = ['stomp', 'clap', 'stomp', 'cheer']
  moodUntil = chantUntil
  for (const person of crowd) if (Math.random() < .7) person.next = Math.min(person.next, time + Math.random() * 1.1)
}

function fadeBed(bed: Bed, target: number, dt: number): void {
  if (bed.gain === target) return
  bed.gain = Math.abs(target - bed.gain) <= dt * 1.2 ? target : bed.gain + Math.sign(target - bed.gain) * dt * 1.2
  AudioSource.getMutable(bed.entity).volume = bed.gain
}

function laughAtSplash(at: Vector3, rival?: Spectator): void {
  if (time - lastSplashLaugh < 1.15) return
  lastSplashLaugh = time
  const distance = (cluster: Cluster) => Math.min(...cluster.people.map(person =>
    Math.hypot(at.x - person.x, at.z - person.z)))
  const nearby = [...clusters].sort((a, b) => distance(a) - distance(b))
  nearby.forEach((cluster, i) => {
    const people = cluster.people.filter(person => person !== rival)
    const first = Math.floor(Math.random() * people.length)
    for (const [j, person] of people.slice(first).concat(people.slice(0, first)).slice(0, 2).entries()) {
      play(person, (i + j) % 2 === 0 ? 'point' : 'clap')
      face(person, at.x, at.z)
      person.next = time + 1.7 + Math.random() * 1.3
    }
    if (soundEnabled('crowd')) {
      cluster.accent = { kind: 'laugh', at: time + .14 + i * .13 + Math.random() * .085 }
    }
  })
}

function tickVoices(dt: number): void {
  const audible = soundEnabled('crowd')
  if (audible !== voicesOn) {
    voicesOn = audible
    for (const entity of [...clusters.map(cluster => cluster.voice), mob, chanter]) {
      const source = AudioSource.getMutableOrNull(entity)
      if (source) source.playing = false
    }
    for (const bed of beds ? [beds.lobby, beds.fight] : []) {
      bed.gain = 0
      const source = AudioSource.getMutable(bed.entity)
      source.volume = 0
      source.playing = audible
    }
    calls.length = 0
    for (const cluster of clusters) {
      cluster.accent = undefined
      cluster.busyUntil = time
    }
  }
  if (!audible) return
  if (time >= nextQuiet) {
    quietUntil = time + 2.2 + Math.random() * 2.4
    nextQuiet = time + 19 + Math.random() * 20
  }
  const showdownLive = resortFrame?.phase === 'showdown' && !resortFrame.result
  const live = crowdFightLive && !showdownLive
  const quiet = time < quietUntil
  if (live && !wasLive) {
    nextChant = time + 6 + Math.random() * 6
    swellUntil = Math.max(swellUntil, time + 1.5)
    for (const cluster of clusters) cluster.nextVoice = Math.min(cluster.nextVoice, time + Math.random() * 2.5)
  }
  wasLive = live
  if (beds) {
    fadeBed(beds.lobby, crowdFightLive || showdownLive ? 0 : quiet ? .3 : .45, dt)
    fadeBed(beds.fight, showdownLive ? .16 : live ? .42 + .05 * fightIntensity() + (time < swellUntil ? .2 : 0) : 0, dt)
  }
  if (live && time >= nextChant) chant(.55)
  for (let i = calls.length - 1; i >= 0; i -= 1) {
    const next = calls[i]!
    if (time < next.at) continue
    calls.splice(i, 1)
    if (showdownLive) continue
    AudioSource.createOrReplace(next.entity, {
      audioClipUrl: `sounds/pit/${pick(voices[next.voice])}.mp3`, playing: true, loop: false, global: false,
      volume: next.volume, currentTime: 0, pitch: .97 + Math.random() * .06
    })
  }

  for (const cluster of clusters) {
    if (cluster.accent && time >= cluster.accent.at) {
      const kind = cluster.accent.kind
      cluster.accent = undefined
      if (showdownLive && kind !== 'laugh') continue
      say(cluster, kind, kind === 'laugh' ? .82 : .5, true)
      cluster.nextVoice = Math.max(cluster.nextVoice, cluster.busyUntil + Math.random() * 2)
      continue
    }
    if (showdownLive) {
      const source = AudioSource.getMutableOrNull(cluster.voice)
      if (source && (!cluster.emphatic || time >= cluster.busyUntil)) {
        source.volume = (source.volume ?? 0) * Math.max(0, 1 - dt * 8)
      }
      continue
    }
    if (time < cluster.busyUntil && !cluster.emphatic) {
      const source = AudioSource.getMutable(cluster.voice)
      const volume = source.volume ?? 0
      const targetGain = cluster.gain * (quiet ? .52 : 1)
      if (Math.abs(targetGain - volume) >= .009) source.volume = volume + (targetGain - volume) * Math.min(1, dt * 8)
    }
    if (time < cluster.nextVoice || time < cluster.busyUntil) continue
    if (live) {
      say(cluster, 'shout', .32 + .18 * Math.random(), true)
      cluster.nextVoice = cluster.busyUntil + 1 + Math.random() * 4.5
    } else {
      say(cluster, 'chat', .32 + .12 * Math.random())
      cluster.nextVoice = cluster.busyUntil + (quiet ? 5 : 2.5) + Math.random() * 5
    }
  }
}

function tossBills(person: Spectator, count = 5): void {
  const dx = CENTRE_X - person.px
  const dz = CENTRE_Z - person.pz
  const distance = Math.hypot(dx, dz)
  const pool = bills.filter(bill => time - bill.start > 1.65).slice(0, count)
  for (const bill of pool) {
    const speed = 2.6 + 2.2 * Math.random()
    bill.x = person.px + dx / distance * 0.48
    bill.z = person.pz + dz / distance * 0.48
    bill.vx = dx / distance * speed + Math.random() - .5
    bill.vz = dz / distance * speed + Math.random() - .5
    bill.spin = 160 + 240 * Math.random()
    bill.start = time
    VisibilityComponent.getMutable(bill.entity).visible = true
  }
}

function moveCrowd(dt: number, live: boolean, showdown: boolean): void {
  if (showdown) {
    surge = surgeGoal = 0
    for (const person of crowd) {
      const p = Transform.get(person.entity).position
      person.r = person.goal = 0
      person.px = p.x
      person.pz = p.z
    }
    return
  }
  if (time > surgeHold) surgeGoal = 0
  surge += Math.max(-dt * 2.6, Math.min(dt * 2.6, surgeGoal - surge))
  const storm = time < stormUntil
  const speed = storm ? 3.4 : live ? 1.5 : .35
  for (const [index, person] of crowd.entries()) {
    if (storm) {
      const home = Math.hypot(person.x - CENTRE_X, person.z - CENTRE_Z)
      person.goal = -(home - (2.15 + (index % 3) * .5))
      person.step = stormUntil + Math.random() * 2
    } else if (time >= person.step) {
      if (live) {
        const press = person.goal >= 0
        person.goal = press ? -(.2 + Math.random() * .4) : .1 + Math.random() * .4
        person.step = time + 2.4 + Math.random() * 3.2
      } else {
        person.goal = (Math.random() - .35) * .24
        person.step = time + 2.5 + Math.random() * 3.5
      }
    }
    person.r += Math.max(-speed * dt, Math.min(speed * dt, person.goal - person.r))
    const radial = storm ? person.r : Math.max(-person.room, Math.min(.95, person.r + surge))
    person.px = person.x + person.ux * radial
    person.pz = person.z + person.uz * radial
  }
  for (let pass = 0; pass < 5; pass += 1) {
    for (const [a, b, keep] of spacing) {
      const dx = b.px - a.px
      const dz = b.pz - a.pz
      const gap = Math.hypot(dx, dz)
      if (gap >= keep || gap < 1e-4) continue
      const push = (keep - gap) / 2 / gap
      a.px -= dx * push
      a.pz -= dz * push
      b.px += dx * push
      b.pz += dz * push
    }
    for (const person of crowd) {
      const dx = person.px - CENTRE_X
      const dz = person.pz - CENTRE_Z
      const d = Math.hypot(dx, dz)
      const floor = storm ? 1.9 : MIN_RADIUS_M
      if (d >= floor) continue
      person.px = CENTRE_X + dx / d * floor
      person.pz = CENTRE_Z + dz / d * floor
    }
  }
  for (const person of crowd) {
    const p = Transform.get(person.entity).position
    if (Math.abs(p.x - person.px) + Math.abs(p.z - person.pz) < .002) continue
    Transform.getMutable(person.entity).position = Vector3.create(person.px, DECK_Y + .03, person.pz)
  }
}

function tick(dt: number): void {
  time += dt
  tickVoices(dt)
  tickResort()
  if (beacons) {
    const fighter = Transform.getOrNull(engine.PlayerEntity)?.position
    showPickupBeacon(beacons.drink, activeOffer ? activeOffer.kind : null, time,
      !!activeOffer && offerClickable && !!fighter && floorDrinkInReach(activeOffer, fighter))
    showPickupBeacon(beacons.pistol, resortFrame?.phase === 'offer' ? 'pistol' : null, time,
      resortClickable && floorPistolOffer()?.inReach === true)
  }
  if (drinks && activeOffer) {
    poseFloorCup(drinks.cups[activeOffer.kind], activeOffer.kind, 2.24 + .09 * Math.sin(time * 4))
  }
  const hot = time < excitedUntil
  const showdownLive = resortFrame?.phase === 'showdown' && !resortFrame.result
  const live = crowdFightLive && !showdownLive
  const fallen = resortFrame?.allyHit ? crowd[RIVALS[resortFrame.rival]!] : undefined
  moveCrowd(dt, live, resortFrame?.phase === 'showdown')
  const wild = time < wildUntil && !showdownLive
  if (wild && time >= nextToss) {
    nextToss = time + .2
    tossBills(crowd[Math.floor(Math.random() * crowd.length)]!, 4)
  }
  for (const person of crowd) {
    if (showdownLive || person === fallen || time < person.next) continue
    let reaction: Reaction
    if (wild) {
      face(person, CENTRE_X, CENTRE_Z)
      reaction = pick(WILD)
    } else if (time < moodUntil) {
      face(person, CENTRE_X, CENTRE_Z)
      reaction = pick(mood)
    } else if (time >= nextToss) {
      reaction = 'toss'
      nextToss = time + (live ? .8 + Math.random() * 1.6 : (hot ? 3 : 6) + Math.random() * 4)
      tossBills(person, live ? 3 : 5)
      if (live) {
        for (const other of crowd) {
          if (other === person || other === fallen || Math.random() > .12) continue
          tossBills(other, 3)
          play(other, 'toss')
          other.next = time + .9 + Math.random()
        }
      }
    } else {
      reaction = pick(live ? FRENZY : hot ? HOT : CALM)
    }
    if (reaction === 'shove' && !person.mate) reaction = 'scream'
    play(person, reaction)
    person.next = time + (wild ? .5 + Math.random() * .6
      : live ? .7 + Math.random() * 1.3 : hot ? 2.2 + Math.random() * 2.6 : 3.4 + Math.random() * 3)
  }

  for (const bill of bills) {
    const age = time - bill.start
    if (age >= 1.65) {
      if (VisibilityComponent.get(bill.entity).visible) VisibilityComponent.getMutable(bill.entity).visible = false
      continue
    }
    const tf = Transform.getMutable(bill.entity)
    tf.position = Vector3.create(
      bill.x + bill.vx * age + .18 * Math.sin(age * 10),
      DECK_Y + Math.max(.03, 1.48 + 2.8 * age - 2.35 * age * age),
      bill.z + bill.vz * age
    )
    tf.rotation = Quaternion.fromEulerDegrees(age * bill.spin, bill.spin, age * 120)
  }
}

let stormUntil = 0
let wildUntil = 0

export function wildCrowd(seconds: number): void {
  wildUntil = time + seconds
  excitedUntil = Math.max(excitedUntil, wildUntil)
  swellUntil = Math.max(swellUntil, wildUntil)
  quietUntil = time
  nextToss = time
  for (const person of crowd) person.next = Math.min(person.next, time + .1 + Math.random() * 1.1)
}

export function stormRing(seconds: number): void {
  stormUntil = time + seconds
  nextToss = time
}

export function stirCrowd(moment: CrowdMoment, who?: 'player' | 'boss'): void {
  if (moment === 'hit' && (time - lastHit < 2.4 || time - lastDown < 3)) return
  if (moment === 'down' && time - lastDown < 2.2) return
  if (moment === 'hit') lastHit = time
  if (moment === 'down') {
    lastDown = time
    quietUntil = time + 1.2
  }
  const live = crowdFightLive
  const rally = moment === 'rally' || moment === 'celebrate'
  if (rally) {
    mood = live ? ['cheer', 'jump', 'stomp', 'clap', 'win'] : ['cheer', 'cheer', 'clap']
    moodUntil = time + (moment === 'celebrate' ? 3.6 : 2.4)
    quietUntil = time + .3
  }
  excitedUntil = Math.max(excitedUntil, time + (moment === 'down' ? 4.8 : 2.2))
  if (moment === 'enter') {
    call('roar', .5, .35)
    swellUntil = time + 2.5
  } else if (moment === 'hit') {
    call('ohh', .7, .16)
    swellUntil = time + 1.6
    surgeGoal = -.42
    surgeHold = time + .35
    mood = ['scream', 'jump', 'point', 'cheer', 'beckon']
    moodUntil = time + .9
  } else if (moment === 'down') {
    call(who === 'player' ? 'groan' : 'roar', .85, .12)
    swellUntil = time + 3.2
    surgeGoal = .5
    surgeHold = time + .6
    mood = who === 'player' ? ['scream', 'talk', 'beckon', 'point'] : ['jump', 'win', 'cheer', 'jump', 'scream']
    moodUntil = time + 1.8
    const throwers = resortFrame?.phase === 'showdown' ? [] : [...crowd].sort(() => Math.random() - .5).slice(0, 6)
    for (const person of throwers) {
      tossBills(person, 4)
      play(person, 'toss')
      person.next = time + .8 + Math.random() * .6
    }
  } else if (moment === 'celebrate') {
    call('roar', .8, .1)
    swellUntil = time + 3.5
  } else if (moment === 'rally' && live && time > chantUntil + 4 && time > nextChant - 9) {
    chant(.5)
  }
  const first = Math.floor(Math.random() * clusters.length)
  const count = moment === 'down' || rally ? clusters.length : moment === 'hit' ? 3 : 1
  const soundCount = moment === 'celebrate' ? 3 : rally ? 2 : moment === 'down' ? 2 : moment === 'hit' ? 1 : 0
  for (let i = 0; i < count; i += 1) {
    const cluster = clusters[(first + i) % clusters.length]!
    if (moment !== 'enter' && i < soundCount && soundEnabled('crowd')) {
      cluster.accent = {
        at: time + .35 + i * .24 + Math.random() * .29,
        kind: 'shout'
      }
    }
    for (const person of cluster.people) {
      if (moment !== 'down' && !rally && Math.random() > .65) continue
      const soon = time + .12 + i * .08 + Math.random() * .6
      person.next = Math.min(person.next, soon)
    }
  }
}

export function answerAudience(kind: 'cheer' | 'boo' | 'clap' | 'celebrate', surge: boolean): void {
  if (!crowd.length || (!surge && time - lastFans < 1.1)) return
  lastFans = time
  const up = kind !== 'boo'
  excitedUntil = Math.max(excitedUntil, time + (surge ? 5 : 2.4))
  if (surge && up && crowdFightLive && time > chantUntil + 4) {
    chant(.55)
  } else {
    mood = kind === 'boo' ? ['talk', 'point', 'shove', 'beckon'] : kind === 'clap' ? ['clap', 'stomp', 'clap', 'cheer']
      : kind === 'celebrate' ? ['jump', 'win', 'cheer', 'jump'] : ['cheer', 'scream', 'jump', 'cheer']
    moodUntil = time + (surge ? 4.2 : 1.8)
    call(kind === 'boo' ? 'groan' : kind === 'clap' ? 'whistle' : 'roar', surge ? .8 : kind === 'celebrate' ? .55 : .45, .1, fans)
  }
  for (const person of crowd) {
    if (surge || Math.random() < .55) person.next = Math.min(person.next, time + .1 + Math.random() * 1.15)
  }
}

export function createCrowd(): void {
  for (const layout of places) {
    const people = layout.map(([dx, dz]) => {
      const index = crowd.length
      const x = CENTRE_X + dx
      const z = CENTRE_Z + dz
      const entity = engine.addEntity()
      const size = .94 + (index * 37 % 13) / 100
      Transform.create(entity, { position: Vector3.create(x, DECK_Y + .03, z), scale: Vector3.create(size, size, size) })
      const radius = Math.hypot(dx, dz)
      const person: Spectator = {
        entity, x, z, next: .65 + (index * 1.37) % 5.7, ux: dx / radius, uz: dz / radius,
        room: Math.max(0, radius - MIN_RADIUS_M), r: 0, goal: 0, step: index * .37 % 2.5, px: x, pz: z
      }
      crowd.push(person)
      const feminine = index % 3 === 0
      createBackgroundNpcAvatar(entity, {
        id: npcAvatarId(`the-pit-spectator-${index}`),
        name: '',
        bodyShape: base + (feminine ? 'BaseFemale' : 'BaseMale'),
        skinColor: skins[index % skins.length],
        hairColor: hairTints[(index * 5) % hairTints.length],
        wearables: crowdLook(index, feminine).map(item => item.startsWith('urn:') ? item : base + item),
        emotes: []
      })
      return person
    })
    for (const [i, person] of people.entries()) {
      person.mate = people[(i + 1) % people.length]
      if (i % 3 === 1) face(person, person.mate!.x, person.mate!.z)
      else face(person, CENTRE_X, CENTRE_Z)
      for (const other of people.slice(i + 1)) {
        spacing.push([person, other, Math.min(.75, Math.hypot(person.x - other.x, person.z - other.z))])
      }
    }
    const voice = engine.addEntity()
    const anchor = people[0]!
    Transform.create(voice, { parent: anchor.entity, position: Vector3.create(0, 1.55, 0) })
    clusters.push({
      people, voice, nextVoice: 1.75 + clusters.length * 1.34,
      busyUntil: 0, last: '', gain: 0, emphatic: false
    })
  }
  const drinkDrop = engine.addEntity()
  Transform.create(drinkDrop)
  const target = engine.addEntity()
  Transform.create(target, {
    parent: drinkDrop, position: Vector3.create(0, .30, 0), scale: Vector3.create(.95, .65, .95)
  })
  const cups = { burger: createDrink(drinkDrop, 'burger'), energy: createDrink(drinkDrop, 'energy') }
  showCup(cups.burger, false)
  showCup(cups.energy, false)
  drinks = { drop: drinkDrop, target, cups }
  const pistolDrop = engine.addEntity()
  Transform.create(pistolDrop)
  const floorPistol = createResortPistol(pistolDrop)
  beacons = { drink: createPickupBeacon(drinkDrop), pistol: createPickupBeacon(pistolDrop) }
  Transform.getMutable(floorPistol).rotation = Quaternion.fromEulerDegrees(0, 28, 90)
  Transform.getMutable(floorPistol).position = Vector3.create(0, .13, 0)
  const resortHand = engine.addEntity()
  Transform.create(resortHand)
  const resortTarget = engine.addEntity()
  Transform.create(resortTarget, { parent: pistolDrop, position: Vector3.create(0, .16, 0),
    scale: Vector3.create(.7, .33, .68) })
  const pistol = createHeldResortPistol(resortHand)
  const rivalAim = engine.addEntity()
  Transform.create(rivalAim)
  const fighterHand = engine.addEntity()
  Transform.create(fighterHand)
  const fighterPistol = createHeldResortPistol(fighterHand)
  const fighterAim = engine.addEntity()
  Transform.create(fighterAim)
  faceHeldPistol(fighterPistol, fighterAim)
  const mark = engine.addEntity()
  Transform.create(mark, { position: Vector3.create(CENTRE_X, DECK_Y + 2.12, CENTRE_Z) })
  Billboard.create(mark)
  TextShape.create(mark, {
    text: '', fontSize: 2.1, textColor: Color4.create(1, .59, .22, 1),
    outlineColor: Color4.Black(), outlineWidth: .32
  })
  const tone = engine.addEntity()
  Transform.create(tone, { position: Vector3.create(CENTRE_X, DECK_Y + 1.5, CENTRE_Z) })
  resortProp = { hand: resortHand, target: resortTarget, pistol, rivalAim, fighterHand, fighterPistol, fighterAim, mark, tone,
    drop: pistolDrop, floorPistol }
  pickupChime = engine.addEntity()
  Transform.create(pickupChime)
  const source = (clip?: string): Entity => {
    const entity = engine.addEntity()
    Transform.create(entity, { position: Vector3.create(CENTRE_X, DECK_Y + 1.7, CENTRE_Z) })
    if (clip) AudioSource.create(entity, { audioClipUrl: clip, playing: true, loop: true, global: false, volume: 0 })
    return entity
  }
  beds = {
    lobby: { entity: source('sounds/pit/crowd-lobby.mp3'), gain: 0 },
    fight: { entity: source('sounds/pit/crowd-fight.mp3'), gain: 0 }
  }
  mob = source()
  chanter = source()
  fans = source()
  for (let index = 0; index < 36; index += 1) {
    const entity = engine.addEntity()
    Transform.create(entity, { scale: Vector3.create(.23, .106, 1) })
    MeshRenderer.setPlane(entity)
    Material.setPbrMaterial(entity, {
      albedoColor: Color4.create(.47, .61, .31, 1),
      emissiveColor: { r: .28, g: .35, b: .14 },
      emissiveIntensity: .45,
      castShadows: false,
      texture: Material.Texture.Common({ src: 'images/pit-bill.png' })
    })
    VisibilityComponent.create(entity, { visible: false })
    bills.push({ entity, start: -Infinity, x: 0, z: 0, vx: 0, vz: 0, spin: 0 })
  }
  engine.addSystem(tick)
  void armEmotes()
}
