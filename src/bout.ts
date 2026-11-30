import { AudioSource, CameraModeArea, CameraType, engine, Entity, MainCamera, Transform, VirtualCamera } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { scrapTouchControls } from './plugins/scrap-platform'
import { movePlayerTo } from '~system/RestrictedActions'
import { defaultScrapConfig, type ScrapConfig } from '@shared/scrap-contract'
import { PIT_BOUT_MS, pitAttempts, pitCanRetry, pitTurnExpired, type PitTurn } from '@shared/pit-queue'
import type { ScrapHookSide } from '@shared/scrap-moves'
import type { ScrapSession } from '@shared/scrap-session'
import {
  cancelScrapFight,
  consumeScrapFightFx,
  consumeScrapFightProceed,
  consumeScrapFightResult,
  ensureScrapFightSystem,
  scrapBossAdvanceSpeed,
  scrapBossLevel,
  scrapBossPhase,
  scrapFightCounters,
  scrapFightHook,
  scrapFightHud,
  scrapDrinkOffer,
  scrapFightIntroOn,
  scrapVictoryFrame,
  scrapVictoryStats,
  setScrapBossLevel,
  syncScrapFight
} from './plugins/scrap-fight'
import { applyBossFx, beginBossBout, bossActor, endBossBout, presentBoss, tickBoss } from './boss'
import { floorPickupInput, presentFloorDrink, presentLastResortCrowd, setCrowdFightLive, stirCrowd, type CrowdMoment } from './crowd'
import { lastResortFrame, requestLastResort } from './last-resort'
import { isQueueReady, localQueueId, queueAction, queueView } from './queue'
import { attemptKey, broadcastFight, watchedDrink, watchedFighterSpot, watchedFrame, watchedHook, watchedGuard, watchedLastResort, watchedPhase, watchedStats, watchedVictory, type FightStats } from './spectate'
import { showEventsFrom } from '@shared/pit-show'
import { tickRingsideShow } from './ringside-show'
import { watchFighter } from './fighter-proxy'
import { presentVictory } from './victory-fx'
import { VICTORY_DURATION_MS, VICTORY_KO_MS } from '@shared/pit-victory'
import { cheerFriendForWin, DRIVE_AWAY_ARENA_MS, prepareDriveAway, startDriveAway } from './night-drive'
import { setPhoneFightControls } from './phone-controls'
import { startDefeatShow, stopDefeatShow } from './defeat-fx'
import { setFightIntensity } from './fight-night-sound'
import { playerLevel, recordLeaderboardStart, recordLeaderboardWin, tickLeaderboard, type LeaderboardAttempt } from './leaderboard'
import { flareArena, setArenaHeat } from './arena'
import { closeSideFight, sideActor, sideFight, sideName, sideStillOutside, tickSideLink, type SideFight } from './side-scrap'
import {
  BOSS_INDEX,
  BOSS_MARK,
  BOSS_NAME,
  BOSS_CHEST_HEIGHT,
  BOSS_SKILL,
  CENTRE_X,
  CENTRE_Z,
  CIRCLE_RADIUS_M,
  DECK_RADIUS_M,
  DECK_Y,
  PLAYER_MARK,
  SPAWN
} from './layout'

const config: ScrapConfig = { ...defaultScrapConfig(), enabled: true }
const RESCUE_DEPTH_M = 0.7
const RESCUE_RETRY_MS = 850
const RESULT_HOLD_MS = 9_000
const WIN_HOLD_MS = 16_000
let driveAwayAt = 0
const WATCH_RADIUS = CIRCLE_RADIUS_M + 1
const WATCH_HEADROOM_M = 4

let session: ScrapSession | null = null
let onDeck = false
let localTurn: PitTurn | null = null
let leaderboardAttempt: LeaderboardAttempt | null = null
let lastStarted = ''
let watchedAttempt = ''
let firstPersonArea: Entity | null = null
let resolveAt = 0
let nextRescueAt = 0
let fellAt = 0
let fellCue: Entity | null = null
const FELL_NOTICE_MS = 5000
let nextSpectatorMove = 0
let sideSession: ScrapSession | null = null
let sideResolvedAt = 0
let friendCheered = false

function newSession(turn: Pick<PitTurn, 'id' | 'number' | 'used'>, nowMs: number): ScrapSession {
  return {
    id: attemptKey(turn),
    phase: 'fight',
    initiator: 'player',
    npcIndex: BOSS_INDEX,
    groupId: 'boss',
    guestId: turn.id,
    startedAtMs: nowMs,
    phaseUntilMs: nowMs + PIT_BOUT_MS,
    outcome: 'pending',
    seed: nowMs % 2147483647,
    beatSequence: 0,
    skill: BOSS_SKILL,
    shoveSeq: 0,
    shovedAtMs: 0,
    fightPenalty: 0,
    backerIndexes: []
  }
}

function start(turn: PitTurn, nowMs: number): void {
  lastStarted = attemptKey(turn)
  localTurn = turn
  resolveAt = 0
  const level = playerLevel()
  setScrapBossLevel(level)
  stopDefeatShow()
  session = newSession(turn, nowMs)
  leaderboardAttempt = recordLeaderboardStart(nowMs, turn.name, level)
  beginBossBout()
  stirCrowd('enter')
  void movePlayerTo({
    newRelativePosition: Vector3.create(PLAYER_MARK.x, PLAYER_MARK.y + 0.12, PLAYER_MARK.z),
    cameraTarget: Vector3.create(BOSS_MARK.x, BOSS_MARK.y + BOSS_CHEST_HEIGHT, BOSS_MARK.z)
  })
}

function end(outcome?: 'won' | 'lost' | 'left'): void {
  if (outcome && localTurn) {
    queueAction({ kind: 'end', turn: localTurn.number, used: localTurn.used, outcome })
  }
  localTurn = null
  leaderboardAttempt = null
  session = null
  cancelScrapFight()
  presentFloorDrink(null)
  presentLastResortCrowd(null)
  presentVictory(null)
  setArenaFirstPerson(false)
  endBossBout()
}

function sendToEntrance(): void {
  void movePlayerTo({
    newRelativePosition: Vector3.create(SPAWN.x, SPAWN.y, SPAWN.z),
    cameraTarget: Vector3.create(BOSS_MARK.x, BOSS_MARK.y + BOSS_CHEST_HEIGHT, BOSS_MARK.z)
  })
}

function sendToRingside(): void {
  void movePlayerTo({
    newRelativePosition: Vector3.create(CENTRE_X, DECK_Y + .12, CENTRE_Z - CIRCLE_RADIUS_M - 1),
    cameraTarget: Vector3.create(BOSS_MARK.x, BOSS_MARK.y + BOSS_CHEST_HEIGHT, BOSS_MARK.z)
  })
}

function stopSide(): void {
  closeSideFight()
  sideSession = null
  cancelScrapFight()
}

function tickSide(link: SideFight, now: number): boolean {
  const opponent = sideActor(link)
  if ((sideSession?.phase !== 'resolve' && !sideStillOutside(link, opponent, now)) || now - link.started > 150_000) {
    stopSide()
    return false
  }
  tickSideLink(link, now)
  if (!opponent) return true
  if (sideSession?.id !== link.id) {
    sideSession = { ...newSession({ id: link.peer, number: 0, used: 1 }, now),
      id: link.id, npcIndex: opponent.npcIndex, groupId: 'spectators' }
  }
  syncScrapFight({
    nowMs: now, config, session: sideSession, actors: [opponent],
    opponent: { name: sideName(link.peer), persona: 'default' }, peer: link
  })
  const effects = consumeScrapFightFx()
  if (effects.some(fx => fx.kind === 'ko' || fx.kind === 'lost')) stirCrowd('down')
  const result = consumeScrapFightResult()
  if (result === 'walk_away') {
    stopSide()
    return true
  }
  if (result && sideSession.phase === 'fight') {
    sideSession = { ...sideSession, phase: 'resolve', outcome: result }
    sideResolvedAt = now + RESULT_HOLD_MS
  }
  if (sideSession.phase === 'resolve' && (consumeScrapFightProceed() || now >= sideResolvedAt)) stopSide()
  return true
}

function recoverFromFall(position: { x: number; y: number; z: number }, distance: number, nowMs: number): boolean {
  const underDeck = position.y < DECK_Y - RESCUE_DEPTH_M && (distance < DECK_RADIUS_M + 9 || session !== null)
  if (!underDeck) return false

  if (session && session.outcome !== 'player_win') {
    fellAt = nowMs
    if (fellCue === null) {
      fellCue = engine.addEntity()
      Transform.create(fellCue)
    }
    AudioSource.createOrReplace(fellCue, {
      audioClipUrl: 'sounds/scrap/game-over.wav', playing: true, loop: false, volume: .6, global: true, currentTime: 0
    })
  }
  if (session) end(session.outcome === 'player_win' ? 'won' : 'lost')
  if (sideFight()) stopSide()
  onDeck = false
  if (nowMs >= nextRescueAt) {
    nextRescueAt = nowMs + RESCUE_RETRY_MS
    sendToEntrance()
  }
  return true
}

export function fallNotice(now: number): number {
  const age = now - fellAt
  return fellAt > 0 && age < FELL_NOTICE_MS ? Math.min(1, age / 150, (FELL_NOTICE_MS - age) / 500) : 0
}

let watchCam: Entity | null = null
let watchCamOn = false

function setWatchCamera(on: boolean): void {
  const me = Transform.getOrNull(engine.PlayerEntity)
  if (!on || !me) {
    if (watchCamOn && watchCam !== null &&
        MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity === watchCam) {
      MainCamera.getMutable(engine.CameraEntity).virtualCameraEntity = undefined
    }
    watchCamOn = false
    return
  }
  if (watchCamOn) return
  if (watchCam === null) {
    watchCam = engine.addEntity()
    Transform.create(watchCam)
    VirtualCamera.create(watchCam, { fov: 62, defaultTransition: { transitionMode: VirtualCamera.Transition.Time(.25) } })
  }
  const eye = Vector3.create(CENTRE_X + (me.position.x < CENTRE_X ? -5.4 : 5.4), DECK_Y + 2.65, CENTRE_Z - 2.7)
  const dx = CENTRE_X - eye.x
  const dz = CENTRE_Z - eye.z
  const gap = Math.hypot(dx, dz)
  const tf = Transform.getMutable(watchCam)
  tf.position = eye
  tf.rotation = Quaternion.fromEulerDegrees(Math.atan2(eye.y - (DECK_Y + 1.3), gap) * 180 / Math.PI, Math.atan2(dx, dz) * 180 / Math.PI, 0)
  watchCamOn = true
  MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: watchCam })
}

export function watchHud(): (FightStats & { name: string; hook: ScrapHookSide | null }) | null {
  const turn = queueView().active
  if (session || !turn?.fighting || turn.id === localQueueId()) return null
  const now = Date.now()
  const seen = watchedStats(turn, now)
  return seen ? { ...seen, name: turn.name, hook: watchedHook(turn, now) } : null
}

function setArenaFirstPerson(enabled: boolean): void {
  if (!enabled) {
    if (firstPersonArea !== null) engine.removeEntity(firstPersonArea)
    firstPersonArea = null
    return
  }
  if (firstPersonArea !== null) return

  const area = engine.addEntity()
  const width = DECK_RADIUS_M * 2 + 1
  Transform.create(area, { position: Vector3.create(CENTRE_X, DECK_Y + WATCH_HEADROOM_M / 2, CENTRE_Z) })
  CameraModeArea.create(area, {
    area: Vector3.create(width, WATCH_HEADROOM_M + 2, width),
    mode: CameraType.CT_FIRST_PERSON
  })
  firstPersonArea = area
}

function tick(dt: number): void {
  const nowMs = Date.now()
  setPhoneFightControls(session !== null)
  tickLeaderboard(nowMs)
  tickRingsideShow(nowMs)
  const actor = bossActor()
  const me = Transform.getOrNull(engine.PlayerEntity)
  const turn = queueView().active
  setCrowdFightLive(turn?.fighting === true || sideFight() !== null)
  setArenaHeat(session ? 1 + scrapBossPhase() : turn?.fighting === true ? 1 : 0)
  if (!actor || !me) {
    setArenaFirstPerson(false)
    presentLastResortCrowd(null)
    presentVictory(null)
    return
  }
  const distance = Math.hypot(me.position.x - CENTRE_X, me.position.z - CENTRE_Z)
  if (recoverFromFall(me.position, distance, nowMs)) {
    setArenaFirstPerson(false)
    presentLastResortCrowd(null)
    presentVictory(null)
    tickBoss(nowMs, dt, session !== null)
    return
  }
  onDeck = Math.abs(me.position.y - DECK_Y) < 1.1 && distance <= DECK_RADIUS_M
  const mine = turn !== null && turn.id === localQueueId()
  const watching = turn?.fighting === true && !mine
  const seen = turn && watching ? watchedStats(turn, nowMs) : null
  watchFighter(turn && watching && !session ? turn : null, nowMs, !!turn && watching && watchedGuard(turn, nowMs),
    seen && seen.youMax > 0 ? seen.you : null, turn && watching ? watchedFighterSpot(turn) : null)
  if (!session) {
    presentFloorDrink(watching ? watchedDrink(turn, nowMs) : null)
    presentLastResortCrowd(watching ? watchedLastResort(turn, nowMs) : null, false, watching ? turn.id : undefined)
    presentVictory(watching ? watchedVictory(turn, nowMs) : null)
  }

  const side = sideFight()
  if (side && !session && tickSide(side, nowMs)) {
    setArenaFirstPerson(false)
    if (watching) {
      const frame = watchedFrame(turn)
      if (frame) presentBoss(frame, dt)
    } else tickBoss(nowMs, dt)
    return
  }
  if (session && (!mine || !turn.fighting || session.id !== attemptKey(turn))) {
    end()
    nextSpectatorMove = nowMs + 1_200
  }
  if (!session) {
    const ringside = watching && distance <= DECK_RADIUS_M && me.position.y <= DECK_Y + WATCH_HEADROOM_M
    setArenaFirstPerson(false)
    setWatchCamera(ringside && scrapTouchControls() && !sideFight())
    syncScrapFight({ nowMs, config, session: null, actors: [actor] })
    consumeScrapFightFx()
    if (mine && turn.fighting && lastStarted !== attemptKey(turn)) {
      watchedAttempt = ''
      start(turn, nowMs)
    } else if (mine && !turn.fighting && turn.expiresAt !== null && isQueueReady() &&
      nowMs >= turn.readyAt && !pitTurnExpired(turn, nowMs) && onDeck && distance <= CIRCLE_RADIUS_M - .15) {
      queueAction({ kind: 'start', turn: turn.number, used: turn.used })
    } else if (watching) {
      const key = attemptKey(turn)
      if (watchedAttempt !== key) {
        watchedAttempt = key
        stirCrowd('enter')
      }
      const frame = watchedFrame(turn)
      if (frame) presentBoss(frame, dt)
      setFightIntensity(watchedPhase(turn, nowMs))
      if (onDeck && distance < CIRCLE_RADIUS_M - .45 && nowMs >= nextSpectatorMove) {
        nextSpectatorMove = nowMs + 1200
        const angle = Math.atan2(me.position.x - CENTRE_X, me.position.z - CENTRE_Z)
        void movePlayerTo({
          newRelativePosition: Vector3.create(
            CENTRE_X + WATCH_RADIUS * Math.sin(angle), DECK_Y + .12, CENTRE_Z + WATCH_RADIUS * Math.cos(angle)
          ),
          cameraTarget: Vector3.create(BOSS_MARK.x, BOSS_MARK.y + BOSS_CHEST_HEIGHT, BOSS_MARK.z)
        })
      }
    } else {
      if (watchedAttempt) {
        watchedAttempt = ''
        endBossBout()
      }
      tickBoss(nowMs, dt)
    }
    return
  }

  if (floorPickupInput() === 'pistol') requestLastResort()
  syncScrapFight({
    nowMs,
    config,
    session,
    actors: [actor],
    opponent: { name: BOSS_NAME, persona: 'bouncer' },
    lastResortAllowed: false
  })
  const effects = consumeScrapFightFx()
  if (localTurn && effects.some(fx => fx.kind === 'last_resort_offer')) {
    queueAction({ kind: 'last-resort', turn: localTurn.number, used: localTurn.used })
  }
  applyBossFx(effects, nowMs)
  const moment: CrowdMoment | undefined =
    effects.some(fx => fx.kind === 'ko' || fx.kind === 'knockdown' || fx.kind === 'lost') ? 'down'
      : effects.some(fx => fx.kind === 'hurt' && fx.heavy || fx.kind === 'landed' && fx.charge > .75 || fx.kind === 'ground_kick') ? 'hit'
      : undefined
  const fallen = effects.some(fx => fx.kind === 'lost') ? 'player' : 'boss'
  if (moment) stirCrowd(moment, fallen)
  if (effects.some(fx => fx.kind === 'lost')) startDefeatShow()
  if (moment === 'down' || effects.some(fx => fx.kind === 'enrage')) flareArena()
  setFightIntensity(scrapBossPhase())
  tickBoss(nowMs, dt, true, scrapBossAdvanceSpeed(nowMs))
  const drink = scrapDrinkOffer()
  const resort = lastResortFrame()
  presentFloorDrink(drink, drink !== null)
  presentLastResortCrowd(resort, resort?.phase === 'offer')
  const victory = scrapVictoryFrame(nowMs)
  if (victory && victory.ageMs >= VICTORY_KO_MS - 300 && !friendCheered) {
    friendCheered = true
    const me = Transform.getOrNull(engine.PlayerEntity)?.position
    if (me) cheerFriendForWin(me)
  }
  if (!victory) friendCheered = false
  presentVictory(victory)
  setArenaFirstPerson(session.phase === 'fight' && !resort?.result && !scrapFightIntroOn())
  setWatchCamera(false)
  if (localTurn) {
    const view = scrapFightHud()
    const counters = scrapFightCounters()
    broadcastFight(localTurn, nowMs, drink, resort, moment, victory, {
      you: Math.max(0, view.yourHp), youMax: view.yourMax, him: Math.max(0, view.theirHp), himMax: view.theirMax,
      downs: view.knockdowns, leftMs: view.timeLeftMs ?? 0, landed: counters.landed, hurt: counters.hurt, phase: scrapBossPhase(), guard: view.dodging ? 1 : 0, level: scrapBossLevel()
    }, scrapFightHook(nowMs), showEventsFrom(effects), fallen)
  }

  const result = consumeScrapFightResult()
  if (result === 'walk_away') {
    end('left')
    sendToEntrance()
    return
  }
  if (result && session.phase === 'fight') {
    if (result === 'player_win') {
      recordLeaderboardWin(leaderboardAttempt, scrapVictoryStats().ms, scrapBossLevel())
      if (localTurn) prepareDriveAway()
    }
    driveAwayAt = 0
    session = { ...session, phase: 'resolve', outcome: result }
    resolveAt = nowMs + (result === 'player_win' ? WIN_HOLD_MS : RESULT_HOLD_MS)
  }
  if (session.phase === 'resolve' && session.outcome === 'player_win' && !driveAwayAt && localTurn &&
      ((victory?.ageMs ?? 0) >= VICTORY_DURATION_MS || consumeScrapFightProceed() || nowMs >= resolveAt)) {
    driveAwayAt = nowMs
    startDriveAway(scrapBossLevel())
    resolveAt = nowMs + DRIVE_AWAY_ARENA_MS
  }
  if (session.phase === 'resolve' && ((!driveAwayAt && consumeScrapFightProceed()) || nowMs >= resolveAt)) {
    const outcome = session.outcome === 'player_win' ? 'won' : 'lost'
    const retry = localTurn && pitCanRetry(localTurn, outcome)
    end(outcome)
    if (retry) sendToRingside()
    else sendToEntrance()
  }
}

export function interactWithQueue(): void {
  if (session || sideFight() || !isQueueReady()) return
  const id = localQueueId()
  const state = queueView()
  const turn = state.active
  if (turn?.id === id && !turn.fighting) {
    if (turn.expiresAt !== null) queueAction({ kind: 'leave' })
    else if (onDeck && Date.now() >= turn.readyAt) {
      queueAction({ kind: 'start', turn: turn.number, used: turn.used })
    }
  } else if (state.waiting.some(guest => guest.id === id)) {
    queueAction({ kind: 'leave' })
  } else if (turn?.id !== id && onDeck) {
    queueAction({ kind: 'join' })
  }
}

export function leaveSoloRematch(): void {
  const turn = queueView().active
  if (isQueueReady() && turn?.id === localQueueId() && !turn.fighting && turn.used > 0) queueAction({ kind: 'leave' })
}

export function queueHud(): { status?: string; detail?: string; button?: string; leaveRematch?: boolean } | null {
  if (session || sideFight()) return null
  const id = localQueueId()
  const state = queueView()
  const turn = state.active
  const place = state.waiting.findIndex(guest => guest.id === id)
  const now = Date.now()
  if (!onDeck && turn?.id !== id && place < 0) return null
  if (!isQueueReady()) return { status: 'Connecting…' }
  if (turn?.id === id) {
    if (turn.fighting) return null
    if (now < turn.readyAt) return { status: 'Get ready for the next round' }
    if (turn.expiresAt === null) return { status: 'Nobody is waiting', button: onDeck ? 'Fight again' : undefined, leaveRematch: true }
    const seconds = Math.max(0, Math.ceil((turn.expiresAt - now) / 1000))
    return {
      status: `Step into the circle · ${seconds}s`,
      detail: 'Your turn · one fight, then the next in line',
      button: 'Leave queue'
    }
  }
  if (place >= 0) return { status: `Queue · #${place + 1} of ${state.waiting.length}`,
    detail: place === 0 ? 'Wait for your call' : undefined, button: 'Leave queue' }
  const missed = state.missed?.id === id && now - state.missed.at < 6500
  if (turn) return { status: missed ? 'Turn missed. Join again.' : turn.fighting ? `${turn.name} is fighting` : `${turn.name} is up next`,
    button: 'Join the queue' }
  return { status: missed ? 'Turn missed. Join again.' : 'Starts immediately', button: 'Fight now' }
}

export function startBout(): void {
  ensureScrapFightSystem()
  engine.addSystem(tick)
}
