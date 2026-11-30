import { AudioSource, engine, Transform, type Entity } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { BOSS_SCALE } from './layout'

const voices = {
  breath: { files: ['combo-exhale.wav'], gain: .29, hold: 640 },
  winded: { files: ['landlord-winded.wav'], gain: .73, hold: 1090 },
  effort: { files: ['combo-exhale.wav', 'landlord-effort.wav'], gain: .69, hold: 430 },
  pain: { files: ['landlord-hurt-1.wav', 'landlord-hurt-2.wav'], gain: .77, hold: 650 },
  anger: { files: ['landlord-effort.wav'], gain: .56, hold: 500 },
  taunt: { files: ['landlord-taunt-1.mp3', 'landlord-taunt-2.mp3'], gain: .8, hold: 1500 }
} as const
type Voice = keyof typeof voices

let emitter: Entity | undefined
let playingUntil = 0
let nextBreathAt = 0
let lastSequence = -1
let lastCueAt = 0
let lastClip = ''
let lastTauntAt = 0
let active = false

export function attachLandlordVoice(boss: Entity): void {
  emitter = engine.addEntity()
  Transform.create(emitter, { parent: boss, position: Vector3.create(0, 1.57 / BOSS_SCALE, .10) })
}

function perform(voicing: Voice, now: number): void {
  if (emitter === undefined) return
  const { files, gain, hold } = voices[voicing]
  const takes = files.filter(clip => clip !== lastClip)
  const clip = takes[Math.floor(Math.random() * takes.length)] ?? files[0]
  lastClip = clip
  AudioSource.createOrReplace(emitter, {
    audioClipUrl: `sounds/pit/${clip}`, playing: true, global: false,
    volume: gain, pitch: (voicing === 'anger' ? .83 : voicing === 'taunt' ? .97 : .93) + Math.random() * .075,
    loop: false, currentTime: 0
  })
  playingUntil = now + hold
}

function motionVoice(clip: string): Voice | null {
  if (clip === 'hit_knockback' || clip === 'dizzy' || clip === 'kneel_drop' || clip.startsWith('pit_fall_') || clip.startsWith('death_')) return 'pain'
  if (clip === 'idle_hurt') return 'effort'
  if (clip === 'chest_open' || clip === 'last_resort_rush' || clip === 'scrap_uppercut' ||
      clip === 'fight_heavy_windup') return 'anger'
  if (clip.startsWith('fight_taunt_')) return 'taunt'
  if (clip === 'breather_exhale') return 'winded'
  if (clip.startsWith('punch_') || clip === 'scrap_front_kick' || clip === 'push') {
    return 'effort'
  }
  return null
}

export function landlordKicked(now: number, count: number): void {
  if (emitter === undefined) return
  const clip = count >= 3 ? 'landlord-winded.wav' : count === 2 ? 'landlord-hurt-2.wav' : 'landlord-hurt-1.wav'
  Transform.getMutable(emitter).position.y = .42 / BOSS_SCALE
  AudioSource.createOrReplace(emitter, {
    audioClipUrl: `sounds/pit/${clip}`, playing: true, global: false, loop: false, currentTime: 0,
    volume: count >= 3 ? 1 : .9, pitch: count >= 3 ? .86 : 1.04 - .06 * count
  })
  playingUntil = now + 700
}

export function tickLandlordVoice(now: number, boss: Entity, fighting: boolean, sequence: number, clip: string): void {
  if (emitter === undefined) return
  if (!fighting) {
    if (active && AudioSource.has(emitter)) AudioSource.stopSound(emitter, true)
    active = false
    return
  }
  if (!active) {
    active = true
    lastSequence = -1
    playingUntil = lastCueAt = 0
    nextBreathAt = now + 820
  }
  const actor = Transform.getOrNull(boss)?.position
  const player = Transform.getOrNull(engine.PlayerEntity)?.position
  if (!actor || !player || Math.abs(actor.y - player.y) > 3 ||
      Math.hypot(actor.x - player.x, actor.z - player.z) > 13) {
    lastSequence = sequence
    return
  }
  const prone = clip.startsWith('pit_fall_') || clip.startsWith('settled_')
  const kneeling = clip === 'kneeling_tired' || clip === 'kneel_drop'
  const height = (prone ? .42 : kneeling ? .94 : 1.57) / BOSS_SCALE
  const position = Transform.getMutable(emitter).position
  if (position.y !== height) position.y = height
  if (sequence !== lastSequence) {
    lastSequence = sequence
    let cue = motionVoice(clip)
    if (cue === 'taunt') {
      if (now - lastTauntAt < 7_500) cue = null
      else lastTauntAt = now
    }
    if (cue === 'winded') nextBreathAt = Math.min(nextBreathAt, now + 210)
    if (cue && now - lastCueAt >= (cue === 'pain' ? 500 : 850) &&
        (cue === 'pain' || now >= playingUntil)) {
      perform(cue, now)
      lastCueAt = now
      nextBreathAt = playingUntil + 550 + Math.random() * 600
    }
  }
  if (now < playingUntil || now < nextBreathAt || prone || clip === 'victory' || clip.startsWith('death_')) return
  const winded = kneeling || clip === 'breather_exhale'
  perform(winded ? 'winded' : 'breath', now)
  nextBreathAt = playingUntil + (winded ? 330 + Math.random() * 330 : 1350 + Math.random() * 1300)
}
