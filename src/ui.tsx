import { engine, InputAction, inputSystem, PlayerIdentityData, PointerEventType, RealmInfo, UiCanvasInformation } from '@dcl/sdk/ecs'
import { Color4 } from '@dcl/sdk/math'
import ReactEcs, { ReactEcsRenderer, UiEntity } from '@dcl/sdk/react-ecs'
import { onActionKey } from './action-keys'
import { fallNotice, interactWithQueue, leaveSoloRematch, queueHud, watchHud } from './bout'
import { queueView } from './queue'
import { gameBar } from './plugins/scrap-hud-kit'
import { soundEnabled, toggleSound } from './fight-night-sound'
import { ScrapFightRoot } from './plugins/scrap-fight-ui'
import { BONE_DIM, FIGHT_FONT, buttonBg, panelBg } from './ui-kit'
import { FightLabel as Label } from './fight-label'
import { sideInviteView } from './side-scrap'
import { chooseAfterDriveAway, consumeDriveAwayFight, nightDriveView, skipNightDrive, watchNightDrive } from './night-drive'
import { scrapTouchControls } from './plugins/scrap-platform'
import { scrapHookLabel } from '@shared/scrap-moves'
import { loadLeaderboard, playerLevel } from './leaderboard'
import { ringsideCall } from './ringside-show'
import { audienceReact, audienceView } from './audience'
import { AUDIENCE_KINDS, AUDIENCE_LABEL } from '@shared/pit-audience'
import { leaderboardPanel } from './leaderboard-ui'
import { chantBanner } from './chant-banner'
import { BLOOD, BONE, inked } from './slam-text'
import { LANDLORD_LEVELS } from '@shared/pit-boss'

const cream = BONE
const dim = BONE_DIM
const charcoal = Color4.create(.07, .048, .041, .92)
const oxblood = BLOOD
const PRIMARY = ['Fight now', 'Join the queue', 'Fight again']
let soundOpen = false
let hideHintOpen = false
let boardOpen = false
let enteredAt = 0

function scale(): number {
  const canvas = UiCanvasInformation.getOrNull(engine.RootEntity)
  return Math.max(.8, Math.min(1.5, (canvas?.height || 900) / 900))
}

function button(text: string, onPress: () => void, width: number, active = false, height = 34, size = 18) {
  return (
    <UiEntity
      uiTransform={{ width, height, justifyContent: 'center', alignItems: 'center', pointerFilter: 'block' }}
      uiBackground={buttonBg(active)}
      onMouseDown={onPress}
    >
      <Label value={text} fontSrc={FIGHT_FONT} font="serif" color={cream} fontSize={size} textAlign="middle-center"
        uiTransform={{ pointerFilter: 'none' }} />
    </UiEntity>
  )
}

function arrivalTitle() {
  const age = enteredAt ? Date.now() - enteredAt : 0
  if (!enteredAt || age > 5500) return null
  const alpha = Math.min(1, age / 450, (5500 - age) / 850)
  const canvas = UiCanvasInformation.getOrNull(engine.RootEntity)
  const width = Math.min(520, Math.floor((canvas?.width || 900) * .72))
  return (
    <UiEntity uiTransform={{
      positionType: 'absolute', position: { top: '13%', left: 0 },
      width: '100%', flexDirection: 'row', justifyContent: 'center', pointerFilter: 'none'
    }}>
      <UiEntity
        uiTransform={{ width, height: Math.round(width * 81 / 310), pointerFilter: 'none' }}
        uiBackground={{
          texture: { src: 'images/fight-night-title.png' },
          textureMode: 'stretch', color: Color4.create(1, 1, 1, alpha)
        }}
      />
    </UiEntity>
  )
}

function fightCall() {
  const queue = queueHud()
  if (!queue) return null
  const k = scale()
  const touch = scrapTouchControls()
  const primary = queue.button !== undefined && PRIMARY.includes(queue.button)
  const named = queue.button === 'Fight now' ? 'FIGHT' : queue.button === 'Fight again' ? 'FIGHT AGAIN'
    : queue.button === 'Join the queue' ? 'JOIN THE QUEUE' : ''
  const label = named && !touch ? `${named} · ${FIGHT_KEY}` : named
  const beat = 1 + .035 * Math.sin(Date.now() / 210)
  const width = Math.round((label.length > 10 ? 660 : label.length > 6 ? 580 : 440) * k * beat)
  const height = Math.round(124 * k * beat)
  return (
    <UiEntity uiTransform={{
      positionType: 'absolute', position: { bottom: touch ? '20%' : '11%', left: 0 },
      width: '100%', flexDirection: 'column', alignItems: 'center', pointerFilter: 'none'
    }}>
      {primary && queue.button === 'Fight now' && (
        <Label value={`LEVEL ${playerLevel()} OF ${LANDLORD_LEVELS}`} fontSrc={FIGHT_FONT} font="serif" fontSize={Math.round(22 * k)}
          color={BONE} uiTransform={{ height: Math.round(30 * k), pointerFilter: 'none' }} />
      )}
      {primary && queue.button === 'Fight now' && (
        <Label value="KNOCK OUT THE LANDLORD" fontSrc={FIGHT_FONT} font="serif" fontSize={Math.round(32 * k)} color={cream}
          uiTransform={{ height: Math.round(44 * k), margin: { bottom: 10 }, pointerFilter: 'none' }} />
      )}
      {queue.status && centralStatus(queue.status) && (
        <UiEntity uiTransform={{
          minHeight: Math.round(40 * k), margin: { bottom: 10 }, padding: { left: 18, right: 18, top: 6, bottom: 6 },
          alignItems: 'center', justifyContent: 'center', flexDirection: 'column', pointerFilter: 'none'
        }} uiBackground={panelBg(charcoal)}>
          <Label value={queue.status} fontSrc={FIGHT_FONT} font="serif" fontSize={Math.round(24 * k)} color={cream}
            uiTransform={{ pointerFilter: 'none' }} />
          {queue.detail && <Label value={queue.detail} fontSrc={FIGHT_FONT} font="serif" fontSize={Math.round(17 * k)}
            color={dim} uiTransform={{ pointerFilter: 'none' }} />}
        </UiEntity>
      )}
      {primary && (
        <UiEntity uiTransform={{ height: Math.round(132 * k), alignItems: 'center', justifyContent: 'center', pointerFilter: 'none' }}>
          {button(label, interactWithQueue, width, true, height, Math.round((label.length > 6 ? 52 : 78) * k))}
        </UiEntity>
      )}
      {queue.button === 'Leave queue' && button(touch ? 'LEAVE QUEUE' : `LEAVE QUEUE · ${LEAVE_KEY}`, interactWithQueue,
        Math.round(220 * k), false, Math.round(40 * k), Math.round(19 * k))}
      {queue.leaveRematch && (
        <UiEntity uiTransform={{ margin: { top: 6 }, pointerFilter: 'none' }}>
          {button(touch ? 'LEAVE' : `LEAVE · ${LEAVE_KEY}`, leaveSoloRematch, Math.round(150 * k), false, Math.round(34 * k), Math.round(17 * k))}
        </UiEntity>
      )}
    </UiEntity>
  )
}

function ringsideHud(watch: NonNullable<ReturnType<typeof watchHud>>) {
  const canvas = UiCanvasInformation.getOrNull(engine.RootEntity)
  const canvasWidth = canvas?.width || 900
  const compact = canvasWidth < 480
  const width = Math.min(360, Math.floor((canvasWidth - (compact ? 94 : 190)) / 2))
  const seconds = Math.ceil(watch.leftMs / 1000)
  const now = Date.now()
  const call = ringsideCall(now)
  const callSize = call?.size === 'big' ? (compact ? 24 : 44) : (compact ? 15 : 24)
  const callTint = call?.tone === 'bad' ? Color4.create(BLOOD.r, BLOOD.g, BLOOD.b, call.alpha)
    : Color4.create(BONE.r, BONE.g, BONE.b, call?.alpha ?? 0)
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 10, left: 0 }, width: '100%',
      flexDirection: 'column', alignItems: 'center', pointerFilter: 'none' }}>
      <UiEntity uiTransform={{ flexDirection: 'row', alignItems: 'flex-start', pointerFilter: 'none' }}>
        {gameBar({ id: 'w-you', label: watch.name.toUpperCase(), family: 'you', value: watch.you, max: watch.youMax,
          large: !compact, width, nowMs: now })}
        <UiEntity uiTransform={{ width: compact ? 58 : 110, height: 44,
          margin: { left: compact ? 6 : 12, right: compact ? 6 : 12 }, flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', pointerFilter: 'none' }} uiBackground={panelBg(charcoal)}>
          <Label value={`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`} fontSrc={FIGHT_FONT} font="serif"
            fontSize={compact ? 20 : 26} color={cream} />
          {compact && <Label value={`DOWN ${watch.downs}`} fontSize={10} color={dim} />}
        </UiEntity>
        {gameBar({ id: 'w-him', label: compact ? `LANDLORD · L${watch.level}` : `THE LANDLORD · LEVEL ${watch.level} · DOWN ${watch.downs}`, family: 'them',
          value: watch.him, max: watch.himMax, large: !compact, mirror: true, width, nowMs: now })}
      </UiEntity>
      {watch.hook && (
        <UiEntity uiTransform={{ width: 150, height: 32, margin: { top: 7 }, alignItems: 'center',
          justifyContent: 'center', pointerFilter: 'none' }} uiBackground={panelBg(charcoal)}>
          <Label value={scrapHookLabel(watch.hook)} fontSize={17} color={cream} uiTransform={{ pointerFilter: 'none' }} />
        </UiEntity>
      )}
      {call && (
        <UiEntity uiTransform={{ maxWidth: '96%', margin: { top: compact ? 6 : 12 }, padding: { top: 5, bottom: 5, left: 16, right: 16 },
          alignItems: 'center', justifyContent: 'center', pointerFilter: 'none' }}
          uiBackground={panelBg(Color4.create(.07, .048, .041, .9 * call.alpha))}>
          <Label value={call.text} fontSrc={FIGHT_FONT} font="serif" fontSize={callSize} color={callTint}
            uiTransform={{ pointerFilter: 'none' }} />
        </UiEntity>
      )}
    </UiEntity>
  )
}

const FIGHT_KEY = 'E'
const LEAVE_KEY = '4'

function centralStatus(status: string): boolean {
  return status.startsWith('Step into the circle')
}

function hideUiHint() {
  if (scrapTouchControls()) return null
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { bottom: 18, right: 22 }, flexDirection: 'column',
      alignItems: 'flex-end', pointerFilter: 'none' }}>
      {hideHintOpen && (
        <UiEntity uiTransform={{ width: 230, margin: { bottom: 6 }, padding: 8, pointerFilter: 'none' }} uiBackground={panelBg(charcoal)}>
          <Label value={'Press U to hide the chat.\nPress U again to hide everything.'} color={cream}
            fontSize={13} textAlign="middle-left" uiTransform={{ pointerFilter: 'none' }} />
        </UiEntity>
      )}
      {button('U · HIDE UI', () => { hideHintOpen = !hideHintOpen }, 120, hideHintOpen, 30, 15)}
    </UiEntity>
  )
}

const NEXT_FIGHT_WAIT_MS = 15_000
let nextFightUntil = 0

function tickNextFight(): void {
  const now = Date.now()
  if (consumeDriveAwayFight()) nextFightUntil = now + NEXT_FIGHT_WAIT_MS
  if (!nextFightUntil) return
  if (now > nextFightUntil) {
    nextFightUntil = 0
    return
  }
  const call = queueHud()?.button
  if (call !== undefined && PRIMARY.includes(call)) {
    nextFightUntil = 0
    interactWithQueue()
  }
}

function tickLobbyKeys(): void {
  tickNextFight()
  if (nightDriveView()?.outro?.choices && inputSystem.isTriggered(InputAction.IA_ACTION_6, PointerEventType.PET_DOWN)) {
    chooseAfterDriveAway('pit')
    return
  }
  if (nightDriveView() || boardOpen || queueView().active?.fighting === true || !inputSystem.isTriggered(InputAction.IA_ACTION_6, PointerEventType.PET_DOWN)) return
  const queue = queueHud()
  if (queue?.leaveRematch) leaveSoloRematch()
  else if (queue?.button === 'Leave queue') interactWithQueue()
}

function cornerTools(watching: boolean, fighting: boolean) {
  const queue = queueHud()
  const preview = RealmInfo.getOrNull(engine.RootEntity)?.isPreview
  return (
    <UiEntity uiTransform={{
      positionType: 'absolute', position: { top: watching ? 96 : 18, right: preview && !scrapTouchControls() ? 134 : 20 },
      width: 150, alignItems: 'flex-end', flexDirection: 'column', pointerFilter: 'none'
    }}>
      <UiEntity
        uiTransform={{ width: 40, height: 36, justifyContent: 'center', alignItems: 'center', pointerFilter: 'block' }}
        uiBackground={panelBg(soundOpen ? oxblood : charcoal)}
        onMouseDown={() => { soundOpen = !soundOpen }}
      >
        <UiEntity
          uiTransform={{ width: 21, height: 21, pointerFilter: 'none' }}
          uiBackground={{ texture: { src: 'images/sound.png' }, textureMode: 'stretch', color: cream }}
        />
      </UiEntity>
      {!fighting && (
        <UiEntity uiTransform={{ margin: { top: 6 }, pointerFilter: 'none' }}>
          {button('LEADERBOARD', () => { boardOpen = true; loadLeaderboard() }, 132, false, 38, 17)}
        </UiEntity>
      )}
      {!fighting && queue?.status && !centralStatus(queue.status) && (
        <UiEntity uiTransform={{ width: 220, margin: { top: 8 }, flexDirection: 'column', alignItems: 'flex-end', pointerFilter: 'none' }}>
          <Label value={queue.status.toUpperCase()} fontSrc={FIGHT_FONT} font="serif" color={cream} fontSize={17}
            textAlign="middle-right" uiTransform={{ height: 24, pointerFilter: 'none' }} />
          {queue.detail && <Label value={queue.detail.toUpperCase()} fontSrc={FIGHT_FONT} font="serif" color={dim} fontSize={13}
            textAlign="middle-right" uiTransform={{ height: 18, pointerFilter: 'none' }} />}
        </UiEntity>
      )}
      {soundOpen && (
        <UiEntity uiTransform={{
          margin: { top: 4 }, padding: 4, flexDirection: 'column', pointerFilter: 'none'
        }} uiBackground={panelBg(charcoal)}>
          {button(`Crowd · ${soundEnabled('crowd') ? 'On' : 'Off'}`, () => toggleSound('crowd'), 132)}
          {button(`Music · ${soundEnabled('music') ? 'On' : 'Off'}`, () => toggleSound('music'), 132)}
          {button(`Effects · ${soundEnabled('effects') ? 'On' : 'Off'}`, () => toggleSound('effects'), 132)}
          {queue?.button === 'Fight now' && button('Replay intro', () => { soundOpen = false; watchNightDrive() }, 132)}
        </UiEntity>
      )}
    </UiEntity>
  )
}

function fallBanner() {
  const alpha = fallNotice(Date.now())
  if (alpha <= 0) return null
  const canvas = UiCanvasInformation.getOrNull(engine.RootEntity)
  const size = Math.round(Math.min((canvas?.height || 700) * .15, (canvas?.width || 900) * .12))
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 0, left: 0 }, width: '100%', height: '100%',
      flexDirection: 'column', alignItems: 'center', justifyContent: 'center', pointerFilter: 'none' }}
    >
      {inked('GAME OVER', size, BONE, alpha, 'fell-title')}
      {inked('YOU FELL OFF THE ISLAND', Math.round(size * .32), BLOOD, alpha, 'fell-why')}
    </UiEntity>
  )
}

function spectatorScraps() {
  const offer = sideInviteView()
  if (!offer) return null
  return (
    <UiEntity uiTransform={{
      positionType: 'absolute', position: { right: 20, bottom: '24%' }, width: 208,
      alignItems: 'flex-end', flexDirection: 'column', pointerFilter: 'none'
    }}>
      {offer.action ? button(offer.label, offer.action, 208) : <Label value={offer.label} fontSrc={FIGHT_FONT} fontSize={17} color={cream} />}
      {offer.decline && button('Decline', offer.decline, 92)}
    </UiEntity>
  )
}

function arrivalCard() {
  const canvas = UiCanvasInformation.getOrNull(engine.RootEntity)
  const screenWidth = canvas?.width || 1280
  const screenHeight = canvas?.height || 720
  const width = Math.max(screenWidth, Math.round(screenHeight * 16 / 9))
  const height = Math.round(width * 9 / 16)
  return (
    <UiEntity key="arrival-card" uiTransform={{
      positionType: 'absolute', position: { top: Math.round((screenHeight - height) / 2), left: Math.round((screenWidth - width) / 2) },
      width, height, pointerFilter: 'none'
    }} uiBackground={{ texture: { src: 'images/fight-night-feature.jpg' }, textureMode: 'stretch', color: Color4.White() }} />
  )
}

function audiencePanel() {
  const now = Date.now()
  const view = audienceView(now)
  if (!view) return null
  const touch = scrapTouchControls()
  const ready = view.cooldown <= 0
  const beat = 1 + .06 * Math.abs(Math.sin(now / 140))
  const width = touch ? 104 : 176
  const height = touch ? 40 : 36
  return (
    <UiEntity uiTransform={{
      positionType: 'absolute', position: touch ? { left: 14, bottom: '43%' } : { right: 20, bottom: '24%' },
      width: touch ? width * 2 + 12 : width + 8, flexDirection: 'column', alignItems: touch ? 'flex-start' : 'flex-end',
      pointerFilter: 'none'
    }}>
      {view.surge ? <Label value={view.surge} fontSrc={FIGHT_FONT} font="serif" fontSize={touch ? 16 : 22}
        color={BLOOD} uiTransform={{ height: touch ? 22 : 30, pointerFilter: 'none' }} /> : null}
      {view.feed.map((line, index) => (
        <Label key={`fan-${index}`} value={line.text} fontSrc={FIGHT_FONT} font="serif" fontSize={touch ? 13 : 17}
          color={Color4.create(BONE.r, BONE.g, BONE.b, line.alpha)} uiTransform={{ height: touch ? 18 : 24, pointerFilter: 'none' }} />
      ))}
      <UiEntity uiTransform={{ width: '100%', flexDirection: touch ? 'row' : 'column', flexWrap: touch ? 'wrap' : 'nowrap',
        alignItems: touch ? 'flex-start' : 'flex-end', pointerFilter: 'none' }}>
        {AUDIENCE_KINDS.map((kind, index) => {
          const called = view.prompt === kind
          return (
            <UiEntity key={`fan-${kind}`} uiTransform={{
              width: called ? Math.round(width * beat) : width, height, margin: 3, justifyContent: 'center', alignItems: 'center',
              pointerFilter: 'block'
            }} uiBackground={buttonBg(called)} onMouseDown={() => audienceReact(kind)}>
              <Label value={touch ? AUDIENCE_LABEL[kind] : `${index + 1}   ${AUDIENCE_LABEL[kind]}`} fontSrc={FIGHT_FONT} font="serif"
                fontSize={touch ? 15 : 18} color={ready ? cream : Color4.create(.86, .74, .64, .45)}
                uiTransform={{ pointerFilter: 'none' }} />
            </UiEntity>
          )
        })}
      </UiEntity>
    </UiEntity>
  )
}

function outroTitles(outro: NonNullable<NonNullable<ReturnType<typeof nightDriveView>>['outro']>, k: number) {
  if (outro.titleAlpha <= 0) return null
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '14%', left: 0 }, width: '100%',
      flexDirection: 'column', alignItems: 'center', pointerFilter: 'none' }}>
      <Label value={outro.title} fontSrc={FIGHT_FONT} font="serif" color={Color4.create(.86, .09, .07, outro.titleAlpha)}
        fontSize={Math.round(92 * k)} textAlign="middle-center" uiTransform={{ height: Math.round(104 * k), pointerFilter: 'none' }} />
      {outro.subAlpha > 0 && (
        <Label value={outro.sub} fontSrc={FIGHT_FONT} font="serif" color={Color4.create(cream.r, cream.g, cream.b, outro.subAlpha)}
          fontSize={Math.round(30 * k)} textAlign="middle-center" uiTransform={{ height: Math.round(40 * k), pointerFilter: 'none' }} />
      )}
    </UiEntity>
  )
}

function outroButtons(outro: NonNullable<NonNullable<ReturnType<typeof nightDriveView>>['outro']>, k: number, touch: boolean) {
  if (!outro.choices) {
    return button(touch ? 'SKIP' : 'SKIP  ·  E', () => chooseAfterDriveAway('fight'), Math.round(220 * k), false,
      Math.round(56 * k), Math.round(28 * k))
  }
  return (
    <UiEntity uiTransform={{ flexDirection: 'row', justifyContent: 'center', pointerFilter: 'none' }}>
      {button(touch ? outro.next : `${outro.next}  ·  E`, () => chooseAfterDriveAway('fight'), Math.round(380 * k), true,
        Math.round(78 * k), Math.round(38 * k))}
      <UiEntity uiTransform={{ width: Math.round(18 * k), pointerFilter: 'none' }} />
      {button(touch ? 'BACK TO THE PIT' : 'BACK TO THE PIT  ·  4', () => chooseAfterDriveAway('pit'), Math.round(300 * k), false,
        Math.round(78 * k), Math.round(28 * k))}
    </UiEntity>
  )
}

function introLayer(intro: NonNullable<ReturnType<typeof nightDriveView>>) {
  const k = scale()
  const touch = scrapTouchControls()
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 0, left: 0 },
      width: '100%', height: '100%', pointerFilter: 'none' }}>
      <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 0, left: 0 },
        width: '100%', height: '100%', pointerFilter: 'none' }}
        uiBackground={{ color: Color4.create(0, 0, 0, intro.fade) }} />
      {intro.loading ? arrivalCard() : null}
      {intro.outro ? outroTitles(intro.outro, k) : null}
      <UiEntity uiTransform={{ positionType: 'absolute', position: { bottom: touch ? '8%' : '7%', left: 0 },
        width: '100%', flexDirection: 'column', alignItems: 'center', pointerFilter: 'none' }}>
        {intro.caption && (
          <UiEntity key="intro-caption" uiTransform={{ maxWidth: '88%', margin: { bottom: Math.round(46 * k) },
            padding: { left: 16, right: 16, top: 7, bottom: 7 }, pointerFilter: 'none' }}
            uiBackground={panelBg(Color4.create(.035, .027, .023, .88))}>
            <Label value={intro.caption} fontSrc={FIGHT_FONT} font="serif" color={cream} fontSize={Math.round(26 * k)}
              textAlign="middle-center" textWrap="wrap" />
          </UiEntity>
        )}
        {intro.outro ? outroButtons(intro.outro, k, touch)
          : button(touch ? 'SKIP' : 'SKIP  ·  E', skipNightDrive, Math.round(300 * k), true, Math.round(78 * k), Math.round(40 * k))}
      </UiEntity>
    </UiEntity>
  )
}

export function mountUi(): void {
  onActionKey('primary', () => {
    const drive = nightDriveView()
    if (drive?.outro) {
      chooseAfterDriveAway('fight')
      return
    }
    if (drive) {
      skipNightDrive()
      return
    }
    if (boardOpen) return
    const call = queueHud()?.button
    if (call !== undefined && PRIMARY.includes(call)) interactWithQueue()
  })
  engine.addSystem(tickLobbyKeys)
  ReactEcsRenderer.setUiRenderer(() => {
    const intro = nightDriveView()
    if (intro) {
      enteredAt = 0
      return introLayer(intro)
    }
    if (!enteredAt && PlayerIdentityData.getOrNull(engine.PlayerEntity)?.address) enteredAt = Date.now()
    const fight = ScrapFightRoot()
    if (fight) boardOpen = false
    if (boardOpen) return leaderboardPanel(() => { boardOpen = false })
    const watch = fight ? null : watchHud()
    return (
      <UiEntity uiTransform={{
        positionType: 'absolute', position: { top: 0, left: 0 },
        width: '100%', height: '100%', pointerFilter: 'none'
      }}>
        {fight}
        {fight ? null : arrivalTitle()}
        {watch && ringsideHud(watch)}
        {fightCall()}
        {cornerTools(!!watch, !!fight)}
        {fight ? null : hideUiHint()}
        {spectatorScraps()}
        {fight ? null : audiencePanel()}
        {fallBanner()}
        {chantBanner()}
      </UiEntity>
    )
  })
}
