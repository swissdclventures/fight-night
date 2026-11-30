import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { engine, UiCanvasInformation } from '@dcl/sdk/ecs'
import { FightLabel as Label } from '../fight-label'
import { scrapBossLevel, scrapFightOpponentName } from './scrap-fight'
import { Color4 } from '@dcl/sdk/math'
import { BONE_DIM, UI, buttonBg, panelBg } from '../ui-kit'
import {
  canReachScrapDrink,
  requestScrapDrink,
  scrapDrinkOffer,
  scrapFightHud,
  scrapContactCall,
  scrapHitPop,
  scrapHurtPop,
  scrapSpecialCall,
  scrapLookAroundHint,
  scrapVictoryStats,
  scrapUiDodge,
  scrapUiBreakaway,
  scrapUiGuard,
  scrapUiPunchStart,
  scrapUiQuit,
  type ScrapVerdictKind,
} from './scrap-fight'
import { SCRAP_RESULT_STAMP_MS, scrapResultBanner } from '@shared/scrap-result'
import { slamCurve, VICTORY_KO_MS, victorySlam } from '@shared/pit-victory'
import { BLOOD, BONE, inked, slamBlock, slamSize, type SlamLine } from '../slam-text'
import { getPlayer } from '@dcl/sdk/players'
import { LANDLORD_LAST_STAND_HP, LANDLORD_LEVELS, LANDLORD_PHASE_CALL, landlordBars } from '@shared/pit-boss'
import { LAST_RESORT_SHOTS, resortLandlordStage, showdownDeadline } from '@shared/pit-last-resort'
import { type ScrapCue } from '@shared/scrap-fight'
import { SCRAP_BAR } from '@shared/scrap-bar'
import { SCRAP_DODGE_ENABLED, SCRAP_DRINK_KEY, SCRAP_HOOKS_ENABLED, SCRAP_LEAVE_KEY, scrapLegendAlpha } from '@shared/scrap-controls'
import type { ScrapHookSide } from '@shared/scrap-moves'
import { controlLegend, gameBar, roundTouchBackground, setHudScale, touchButton } from './scrap-hud-kit'
import { scrapTouchControls } from './scrap-platform'
import type { ScrapIntroCard } from '@shared/scrap-show'
import { lastResortView, requestResortShot } from '../last-resort'
import { drinkPickupHud, pickupGuides } from '../pickup-ui'
import { floorPistolOffer } from '../crowd'

const RED = Color4.create(.9, .1, .07, 1)
const ORANGE = BONE_DIM
const BLUE = RED
const GREEN = Color4.create(.96, .93, .86, 1)
const CLOCK_W = 132
let K = 1
const px = (value: number) => Math.round(value * K)

type Hud = ReturnType<typeof scrapFightHud>

function canvasSize() {
  const canvas = UiCanvasInformation.getOrNull(engine.RootEntity)
  return { width: canvas?.width || 1280, height: canvas?.height || 720 }
}

function boutClock(ms: number | null, touch = false) {
  if (ms === null) return null
  const seconds = Math.ceil(ms / 1000)
  const urgent = seconds <= 15
  const beat = urgent ? 1 + .08 * Math.abs(Math.sin(Date.now() / 160)) : 1
  const width = Math.round((touch ? 92 : px(CLOCK_W)) * beat)
  const height = Math.round((touch ? 38 : px(54)) * beat)
  return (
    <UiEntity uiTransform={{
      positionType: 'absolute', position: { top: touch ? 4 : px(14), left: '50%' }, margin: { left: -width / 2 },
      width, height, alignItems: 'center', justifyContent: 'center', pointerFilter: 'none'
    }} uiBackground={panelBg(urgent ? Color4.create(.42, .05, .04, .94) : UI.gameplay)}>
      <Label value={`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`}
        fontSize={touch ? 26 : px(38)} color={urgent ? UI.text : seconds <= 30 ? ORANGE : UI.text} />
    </UiEntity>
  )
}

function lastResortHud(now: number, ms: number | null, touch: boolean) {
  const { showdown, aimed, shotAt, shotLanded } = lastResortView()
  if (!showdown) return null
  const allyLive = showdown.revealedAt !== null && now >= showdown.revealedAt
  const stage = resortLandlordStage(showdown, now)
  const landlord = {
    rush: 'Landlord rushing', down: 'Landlord splashed', rising: 'Landlord shaking it off',
    back: 'Landlord back up', out: 'Landlord soaked'
  }[stage]
  const ally = showdown.allyHit ? 'Ally soaked' : allyLive ? 'SPRAY HIS ALLY FIRST' : 'Your first spray draws out his ally.'
  const allyHint = !showdown.allyHit && (allyLive ? 'He’s about to spray back.' : 'Spray the ally before he sprays back.')
  const time = Math.max(0, showdownDeadline(showdown, now) - now)
  const cross = aimed ? UI.warn : UI.text
  const justFired = shotAt > 0 && now - shotAt < 450
  const shotsLeft = LAST_RESORT_SHOTS - showdown.shots
  const cardWidth = touch ? Math.min(322, canvasSize().width - 24) : 440
  const sprayGreen = Color4.create(.58, 1, .29, 1)
  return (
    <UiEntity uiTransform={{
      positionType: 'absolute', position: { top: 0, left: 0 }, width: '100%', height: '100%', pointerFilter: 'none'
    }}>
      {boutClock(ms, touch)}
      {pickupGuides(now, touch)}
      <UiEntity uiTransform={{
        positionType: 'absolute', position: { top: touch ? 58 : 82, left: '50%' }, margin: { left: -cardWidth / 2 },
        width: cardWidth, padding: { top: 8, bottom: 8 }, alignItems: 'center', justifyContent: 'center',
        flexDirection: 'column', pointerFilter: 'none'
      }} uiBackground={panelBg(Color4.create(.08, .043, .026, .92))}>
        <Label value="LAST RESORT" fontSize={touch ? 20 : 30} color={sprayGreen} />
        <Label value={landlord} fontSize={touch ? 15 : 20} color={stage === 'back' ? UI.warn : UI.text} />
        <Label value={ally} fontSize={allyLive && !showdown.allyHit ? (touch ? 20 : 28) : (touch ? 15 : 20)}
          color={showdown.allyHit ? sprayGreen : allyLive ? UI.warn : UI.text} />
        {allyHint && <Label value={allyHint} fontSize={touch ? 15 : 18} color={allyLive ? UI.text : UI.textDim} />}
        <Label value={`${(time / 1000).toFixed(1)} s`} fontSize={22} color={time < 1500 ? RED : ORANGE} />
      </UiEntity>
      <UiEntity uiTransform={{
        positionType: 'absolute', position: { top: '50%', left: '50%' },
        margin: { left: -14, top: -14 }, width: 28, height: 28,
        justifyContent: 'center', alignItems: 'center', pointerFilter: 'none'
      }}>
        <UiEntity uiTransform={{ width: 22, height: 2 }} uiBackground={{ color: cross }} />
        <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 3, left: 13 }, width: 2, height: 22 }}
          uiBackground={{ color: cross }} />
      </UiEntity>
      {justFired ? <Label value={shotLanded ? 'SPLASH!' : 'MISS'} fontSize={30} color={shotLanded ? sprayGreen : RED}
        textAlign="middle-center"
        uiTransform={{ positionType: 'absolute', position: { top: '55%', left: '50%' }, margin: { left: -70 }, width: 140, height: 38 }} /> : null}
      <UiEntity uiTransform={{
        positionType: 'absolute', position: touch ? { bottom: '40%', right: 16 } : { bottom: 60, left: '50%' },
        margin: touch ? undefined : { left: -125 },
        width: touch ? 136 : 250, height: touch ? 136 : 86,
        flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        pointerFilter: touch ? 'block' : 'none'
      }} uiBackground={touch ? roundTouchBackground : panelBg(UI.gameplay)} onMouseDown={touch ? requestResortShot : undefined}>
        <UiEntity uiTransform={{ width: touch ? 88 : 170, height: 13, flexDirection: 'row', justifyContent: 'space-between', pointerFilter: 'none' }}>
          {Array.from({ length: LAST_RESORT_SHOTS }, (_, i) =>
            <UiEntity key={i} uiTransform={{ width: touch ? 9 : 18, height: 10, pointerFilter: 'none' }}
              uiBackground={panelBg(i < shotsLeft ? sprayGreen : Color4.create(.27, .21, .18, .94))} />)}
        </UiEntity>
        <Label value={touch ? 'SPRAY' : `${shotsLeft} / ${LAST_RESORT_SHOTS}`} fontSize={touch ? 29 : 28}
          color={touch ? sprayGreen : shotsLeft < 3 ? ORANGE : UI.text} uiTransform={{ pointerFilter: 'none' }} />
        <Label value={touch ? 'Drag to aim' : 'Click or press E to spray'} fontSize={touch ? 14 : 16} color={UI.textDim}
          uiTransform={{ pointerFilter: 'none' }} />
      </UiEntity>
    </UiEntity>
  )
}

function verdictColor(kind: ScrapVerdictKind, alpha: number): Color4 {
  if (kind === 'hit') return Color4.create(1, 0.3, 0.18, alpha)
  if (kind === 'close') return Color4.create(1, 0.68, 0.25, alpha)
  if (kind === 'hurt') return Color4.create(1, 0.36, 0.3, alpha)
  if (kind === 'dodge') return Color4.create(0.5, 0.82, 1, alpha)
  if (kind === 'miss') return Color4.create(0.85, 0.87, 0.92, alpha)
  return Color4.create(1, 1, 1, alpha)
}

function cueColor(cue: ScrapCue): Color4 {
  if (cue === 'now') return GREEN
  if (cue === 'close') return ORANGE
  if (cue === 'incoming') return BLUE
  return UI.textDim
}

function knockdownPips(s: Hud, width: number) {
  if (!s.bossFight || !s.knockdownsToFinish) return null
  const call = LANDLORD_PHASE_CALL[s.phase]
  return (
    <UiEntity uiTransform={{
      width, height: px(24), margin: { top: 5 }, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center',
      pointerFilter: 'none'
    }}>
      {call ? <Label value={call} fontSize={px(16)} color={RED} uiTransform={{ height: px(22), margin: { right: 12 } }} /> : null}
      <Label value="KNOCKDOWNS" fontSize={px(15)} color={UI.textDim} uiTransform={{ height: px(22), margin: { right: 8 } }} />
      {Array.from({ length: s.knockdownsToFinish }, (_, i) => (
        <UiEntity key={`kd-${i}`} uiTransform={{ width: px(26), height: px(18), margin: { left: 5 }, pointerFilter: 'none' }}
          uiBackground={panelBg(i < s.knockdowns ? ORANGE : Color4.create(1, 1, 1, .16))} />
      ))}
    </UiEntity>
  )
}

function roundLabel(s: Hud): string {
  if (!s.bossFight) return ''
  const level = scrapBossLevel()
  const round = s.theirMax === LANDLORD_LAST_STAND_HP ? 'LAST STAND' : s.theirMax === landlordBars(level).back ? 'ROUND 2' : 'ROUND 1'
  return ` · LVL ${level} · ${round}`
}

function topMeters(s: Hud, nowMs: number, touch: boolean) {
  const viewport = canvasSize().width
  const gap = (touch ? 92 : px(CLOCK_W)) + 28
  const width = touch ? Math.max(105, Math.min(210, Math.floor((viewport - gap - 24) / 2)))
    : Math.max(SCRAP_BAR.width, Math.min(px(360), Math.floor((viewport - gap - px(380)) / 2)))
  const rowWidth = width * 2 + gap
  const tiredBeat = .55 + .45 * Math.abs(Math.sin(nowMs / 170))
  return (
    <UiEntity key="scrap-top" uiTransform={{
      positionType: 'absolute', position: { top: touch ? 2 : px(10), left: '50%' }, margin: { left: -Math.round(rowWidth / 2) },
      width: rowWidth, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', pointerFilter: 'none'
    }}>
      <UiEntity uiTransform={{ width, flexDirection: 'column', pointerFilter: 'none' }}>
        {gameBar({ id: 'you', label: 'YOU', family: 'you', value: s.yourHp, max: s.yourMax, chip: s.yourChip, large: true, width, nowMs })}
        <UiEntity uiTransform={{ width, margin: { top: 4 }, pointerFilter: 'none' }}>
          {gameBar({ id: 'stamina', label: s.tired ? 'OUT OF BREATH' : 'STAMINA', family: 'stamina', value: s.stamina, max: s.staminaMax, width, nowMs })}
          {hurtPopView(nowMs, touch, width)}
        </UiEntity>
        {s.tired ? <Label value="STOP PUNCHING · CATCH YOUR BREATH" fontSize={touch ? 13 : px(17)}
          color={Color4.create(1, .45, .3, tiredBeat)} uiTransform={{ height: px(24), margin: { top: 3 } }} /> : null}
      </UiEntity>
      <UiEntity uiTransform={{ width, flexDirection: 'column', alignItems: 'flex-end', pointerFilter: 'none' }}>
        {gameBar({
          id: 'them', label: scrapFightOpponentName().toUpperCase() + roundLabel(s), family: 'them', value: s.theirHp, max: s.theirMax,
          chip: s.theirChip, large: true, mirror: true, width, nowMs,
        })}
        {knockdownPips(s, width)}
      </UiEntity>
    </UiEntity>
  )
}

function comboBanner(name: string, life: number) {
  if (!name || life <= 0) return null
  const alpha = Math.min(1, life * 2.2)
  return (
    <UiEntity
      key="combo-name"
      uiTransform={{
        positionType: 'absolute', position: { top: '27%', left: '50%' }, margin: { left: -px(260) }, width: px(520),
        justifyContent: 'center', alignItems: 'center', pointerFilter: 'none',
      }}
    >
      <Label value={name} fontSize={px(48)} color={Color4.create(1, 0.84, 0.3, alpha)} />
    </UiEntity>
  )
}

function contactCallView(nowMs: number, touch: boolean) {
  const call = scrapContactCall(nowMs)
  if (!call) return null
  const age = nowMs - call.at
  const alpha = Math.max(0, Math.min(1, 1 - (age - 500) / 400))
  if (call.block) {
    const perfect = call.block === 'perfect'
    return (
      <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '30%', left: 0 }, width: '100%',
        flexDirection: 'column', alignItems: 'center', pointerFilter: 'none' }}>
        <UiEntity uiTransform={{ maxWidth: '94%', padding: { top: 5, bottom: 5, left: 14, right: 14 },
          flexDirection: 'column', alignItems: 'center', pointerFilter: 'none' }}
          uiBackground={panelBg(Color4.create(.045, .16, .21, .94 * alpha))}>
          <Label value={call.text} fontSize={touch ? 22 : px(34)} color={Color4.create(.66, .89, 1, alpha)} />
          <Label value={perfect ? 'NO HEALTH LOST' : 'REDUCED DAMAGE'} fontSize={touch ? 13 : px(16)}
            color={Color4.create(.9, .95, 1, alpha)} />
        </UiEntity>
      </UiEntity>
    )
  }
  const flash = Math.max(0, 1 - age / 320)
  const size = touch ? 34 : px(54)
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 0, left: 0 }, width: '100%', height: '100%',
      pointerFilter: 'none' }} uiBackground={{ color: Color4.create(.8, 0, 0, .28 * flash) }}>
      {call.side !== 0 ? (
        <UiEntity uiTransform={{ positionType: 'absolute', position: call.side > 0 ? { top: 0, right: 0 } : { top: 0, left: 0 },
          width: '22%', height: '100%', pointerFilter: 'none' }}
          uiBackground={{ color: Color4.create(.9, .05, .03, .5 * flash) }} />
      ) : null}
      <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '30%', left: 0 }, width: '100%',
        flexDirection: 'column', alignItems: 'center', pointerFilter: 'none' }}>
        <UiEntity uiTransform={{ height: Math.round(size * 1.5), padding: { left: 22, right: 22 }, alignItems: 'center',
          justifyContent: 'center', pointerFilter: 'none' }} uiBackground={panelBg(Color4.create(.5, .03, .02, .9 * alpha))}>
          <Label value={call.text} fontSize={size} color={Color4.create(1, 1, 1, alpha)} />
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}

function pistolCall(nowMs: number, touch: boolean) {
  const pistol = floorPistolOffer()
  if (!pistol) return null
  const tint = Color4.create(.6, 1, .31, 1)
  const beat = 1 + .05 * Math.abs(Math.sin(nowMs / 170))
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { bottom: touch ? '20%' : px(84), left: 0 }, width: '100%',
      flexDirection: 'row', justifyContent: 'center', pointerFilter: 'none' }}>
      <UiEntity uiTransform={{ height: Math.round((touch ? 54 : px(56)) * beat), padding: { left: 14, right: 18 },
        flexDirection: 'row', alignItems: 'center', pointerFilter: 'none' }} uiBackground={panelBg(Color4.create(.07, .05, .04, .92))}>
        {pistol.inReach && !touch ? (
          <UiEntity uiTransform={{ height: px(38), minWidth: px(38), margin: { right: 10 }, alignItems: 'center',
            justifyContent: 'center', pointerFilter: 'none' }} uiBackground={panelBg(tint)}>
            <Label value="E" fontSize={px(24)} color={Color4.create(.05, .04, .04, 1)} />
          </UiEntity>
        ) : null}
        <Label value={!pistol.inReach ? 'LAST RESORT · WALK TO THE GREEN LIGHT' : touch ? 'TAP THE WATER PISTOL' : 'GRAB THE WATER PISTOL'}
          fontSize={touch ? 20 : px(26)} color={tint} />
      </UiEntity>
    </UiEntity>
  )
}

function drinkCall(nowMs: number, touch: boolean) {
  const offer = scrapDrinkOffer()
  if (!offer) return pistolCall(nowMs, touch)
  const burger = offer.kind === 'burger'
  const tint = burger ? Color4.create(1, .75, .31, 1) : Color4.create(.51, .87, 1, 1)
  if (!canReachScrapDrink()) return null
  const beat = 1 + .05 * Math.abs(Math.sin(nowMs / 170))
  return (
    <UiEntity uiTransform={{
      positionType: 'absolute', position: { bottom: touch ? '20%' : px(84), left: 0 }, width: '100%',
      flexDirection: 'row', justifyContent: 'center', pointerFilter: 'none'
    }}>
      <UiEntity onMouseDown={touch ? () => requestScrapDrink(offer) : undefined} uiTransform={{
        height: Math.round((touch ? 72 : px(56)) * beat), padding: { left: 16, right: 22 }, flexDirection: 'row', alignItems: 'center',
        pointerFilter: touch ? 'block' : 'none'
      }} uiBackground={panelBg(Color4.create(.07, .05, .04, .92))}>
        <UiEntity uiTransform={{ width: touch ? 56 : px(42), height: touch ? 56 : px(42), margin: { right: 12 }, pointerFilter: 'none' }}
          uiBackground={{ texture: { src: `images/pickup-${offer.kind}.png` }, textureMode: 'stretch', color: Color4.White() }} />
        {!touch ? (
          <UiEntity uiTransform={{ height: px(38), minWidth: px(38), margin: { right: 10 }, alignItems: 'center',
            justifyContent: 'center', pointerFilter: 'none' }} uiBackground={panelBg(tint)}>
            <Label value={SCRAP_DRINK_KEY} fontSize={px(18)} color={Color4.create(.05, .04, .04, 1)}
              uiTransform={{ padding: { left: 5, right: 5 } }} />
          </UiEntity>
        ) : null}
        <Label value={`${touch ? 'TAP · ' : ''}${burger ? 'EAT BURGER' : 'DRINK ENERGY'}`} fontSize={touch ? 26 : px(26)} color={tint}
          uiTransform={{ pointerFilter: 'none' }} />
      </UiEntity>
    </UiEntity>
  )
}

function introCardView(card: ScrapIntroCard, alpha: number, touch: boolean) {
  const white = Color4.create(1, 1, 1, alpha)
  return (
    <UiEntity
      key="scrap-intro"
      uiTransform={{
        positionType: 'absolute', position: { bottom: '22%', left: 0 }, width: '100%',
        flexDirection: 'column', alignItems: 'center', pointerFilter: 'none',
      }}
    >
      <Label value={card.headline} fontSize={touch ? 52 : px(76)} color={white} uiTransform={{ height: touch ? 62 : px(90) }} />
      <Label value="OWNS EVERY BUILDING ON THE BLOCK  ·  NEVER KNOCKED OUT" fontSize={touch ? 15 : px(22)}
        color={Color4.create(.86, .1, .06, alpha)} uiTransform={{ height: touch ? 22 : px(30) }} />
    </UiEntity>
  )
}

function popCurve(ageMs: number, lifeMs: number): { alpha: number; scale: number; rise: number } {
  const u = Math.min(1, ageMs / lifeMs)
  const slam = Math.max(0, 1 - ageMs / 110)
  return {
    alpha: Math.min(1, ageMs / 50, (1 - u) / .35),
    scale: 1 + .9 * slam * slam - .08 * Math.max(0, u - .6),
    rise: u * u
  }
}

function stampedNumber(text: string, size: number, tint: Color4, alpha: number, key: string) {
  const edge = Math.max(2, Math.round(size * .055))
  const width = Math.round(size * (text.length * .62 + 1))
  const height = Math.round(size * 1.2)
  const ink = Color4.create(.035, 0, 0, .92 * alpha)
  const at = (dx: number, dy: number, color: Color4, id: string) => (
    <Label key={`${key}-${id}`} value={text} fontSize={size} color={color} textAlign="middle-center"
      uiTransform={{ positionType: 'absolute', position: { left: dx, top: dy }, width, height, pointerFilter: 'none' }} />
  )
  return (
    <UiEntity key={key} uiTransform={{ positionType: 'absolute', position: { left: -width / 2, top: -height / 2 }, width, height,
      pointerFilter: 'none' }}>
      {at(-edge, 0, ink, 'l')}
      {at(edge, 0, ink, 'r')}
      {at(0, -edge, ink, 'u')}
      {at(edge, edge * 2, ink, 'd')}
      {at(0, 0, Color4.create(tint.r, tint.g, tint.b, alpha), 'f')}
    </UiEntity>
  )
}

function softGlow(size: number, color: Color4) {
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { left: -size / 2, top: -size / 2 }, width: size, height: size,
      pointerFilter: 'none' }}
      uiBackground={{ texture: { src: 'images/hit-glow.png' }, textureMode: 'stretch', color }} />
  )
}

function hitPopView(nowMs: number, touch: boolean) {
  const pop = scrapHitPop(nowMs)
  if (!pop) return null
  const curve = popCurve(pop.ageMs, 950)
  const burst = 1 - (1 - Math.min(1, pop.ageMs / 380)) ** 2
  const glowFade = Math.max(0, 1 - pop.ageMs / 620)
  const glow = Math.round((touch ? 110 : px(170)) * (.45 + 1.05 * burst))
  const size = Math.round((touch ? 34 : px(50)) * curve.scale)
  const tint = pop.heavy ? Color4.create(.86, .09, .06, 1) : Color4.create(.96, .93, .86, 1)
  const rise = Math.round((touch ? 26 : px(40)) * curve.rise)
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { left: `${50 + pop.x * 100}%`, top: `${50 + pop.y * 100}%` },
      width: 1, height: 1, pointerFilter: 'none' }}>
      {softGlow(glow, pop.heavy ? Color4.create(1, .3, .15, .7 * glowFade) : Color4.create(1, .9, .72, .55 * glowFade))}
      <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: -rise }, width: 1, height: 1, pointerFilter: 'none' }}>
        {stampedNumber(pop.text, size, tint, curve.alpha, 'hit-pop')}
      </UiEntity>
    </UiEntity>
  )
}

function hurtPopView(nowMs: number, touch: boolean, width: number) {
  const pop = scrapHurtPop(nowMs)
  if (!pop) return null
  const curve = popCurve(pop.ageMs, 1250)
  const size = Math.round((touch ? 40 : px(66)) * curve.scale * (pop.blocked ? .8 : 1))
  const tint = pop.blocked ? Color4.create(.62, .6, .56, 1) : Color4.create(.9, .07, .04, 1)
  const glowFade = Math.max(0, 1 - pop.ageMs / 700)
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { left: Math.round(width * .22), top: touch ? 34 : px(58) },
      width: 1, height: 1, pointerFilter: 'none' }}>
      {pop.blocked ? null : softGlow(Math.round((touch ? 120 : px(190)) * (.6 + .5 * (1 - glowFade))), Color4.create(1, .1, .05, .55 * glowFade))}
      {stampedNumber(pop.text, size, tint, curve.alpha, 'hurt-pop')}
    </UiEntity>
  )
}

function bigCall(text: string, tint: Color4, top: `${number}%`, size: number, solid = false) {
  const width = Math.min(canvasSize().width - 40, Math.max(360, text.length * size * .62 + 70))
  return (
    <UiEntity uiTransform={{
      positionType: 'absolute', position: { top, left: '50%' }, margin: { left: -width / 2 }, width,
      height: Math.round(size * 1.55), justifyContent: 'center', alignItems: 'center', pointerFilter: 'none'
    }} uiBackground={solid ? panelBg(tint) : undefined}>
      <Label value={text} fontSize={size} color={solid ? UI.text : tint} />
    </UiEntity>
  )
}

function phaseCall(s: Hud) {
  const call = LANDLORD_PHASE_CALL[s.phase]
  if (!call || s.phaseAgeMs <= 0 || s.phaseAgeMs > 2600) return null
  const alpha = Math.min(1, s.phaseAgeMs / 180, (2600 - s.phaseAgeMs) / 500)
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 0, left: 0 }, width: '100%', height: '100%',
      pointerFilter: 'none' }} uiBackground={{ color: Color4.create(.6, 0, 0, .2 * alpha) }}>
      {bigCall(call, Color4.create(1, .22, .14, alpha), '30%', scrapTouchControls() ? 46 : px(70))}
    </UiEntity>
  )
}

function instructionText(raw: string, touch: boolean): string {
  if (raw === 'HOLD SHIFT') return touch ? 'HOLD BLOCK' : 'BLOCK  ·  HOLD SHIFT'
  if (raw === 'FINISH') return touch ? 'TAP FINISH' : 'TAP E TO FINISH'
  if (raw === 'GROUND KICK') return touch ? 'TAP KICK' : 'TAP E TO KICK'
  if (raw === 'FOLLOW WITH HOOK') return touch ? 'TAP A HOOK' : 'PRESS 1 OR 2 TO COMBO'
  if (raw === 'FOLLOW WITH PUNCH') return touch ? 'TAP PUNCH TO COMBO' : 'TAP F TO COMBO'
  if (raw === 'BIG SWING') return touch ? 'BIG SWING · HOLD BLOCK' : 'BIG SWING  ·  HOLD SHIFT'
  if (raw === 'LET GO OF BLOCK') return touch ? 'LET GO OF BLOCK' : 'LET GO OF SHIFT'
  if (raw === 'HIT NOW') return 'PUNCH NOW'
  if (raw === 'COUNTER') return 'COUNTER  ·  PUNCH NOW'
  return raw
}

function hookButton(side: ScrapHookSide) {
  return (
    <UiEntity key={side} uiTransform={{ width: 80, height: 48, margin: 4, justifyContent: 'center',
      alignItems: 'center', pointerFilter: 'block' }} uiBackground={buttonBg()}
      onMouseDown={() => scrapUiPunchStart(side === 'left' ? 'left_hook' : 'right_hook')}>
      <Label value={side === 'left' ? 'L HOOK' : 'R HOOK'} fontSize={16} color={UI.text}
        uiTransform={{ pointerFilter: 'none' }} />
    </UiEntity>
  )
}

function touchPad(s: Hud) {
  const width = canvasSize().width
  const narrow = width < 620
  const quick = narrow ? 76 : 100
  const punch = narrow ? 104 : 136
  return (
    <UiEntity key="scrap-touch" uiTransform={{ positionType: 'absolute', position: { top: 0, left: 0 },
      width: '100%', height: '100%', pointerFilter: 'none' }}>
      {s.bossFight ? (
        <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 160, right: 16 },
          width: 132, height: 44, justifyContent: 'center', alignItems: 'center', pointerFilter: 'block' }}
          uiBackground={buttonBg(s.breakaway)}
          onMouseDown={scrapUiBreakaway}>
          <Label value={s.breakaway ? 'FACE HIM' : 'LOOK AROUND'} fontSize={16} color={UI.text}
            uiTransform={{ pointerFilter: 'none' }} />
        </UiEntity>
      ) : null}
      <UiEntity uiTransform={{ positionType: 'absolute', position: { bottom: '43%', left: 14 }, flexDirection: 'column',
        pointerFilter: 'none' }}>
        {SCRAP_DODGE_ENABLED ? touchButton('t-dodge', 'DODGE', narrow ? 76 : 100, scrapUiDodge) : null}
        {touchButton('t-guard', 'BLOCK', narrow ? 104 : 136, () => scrapUiGuard(true), () => scrapUiGuard(false))}
      </UiEntity>
      <UiEntity uiTransform={{ positionType: 'absolute', position: { bottom: '43%', right: 14 },
        width: narrow ? (quick + 14) * 2 : (quick + 14) * 2 + punch + 14,
        flexDirection: 'column', alignItems: 'flex-end', pointerFilter: 'none' }}>
        <UiEntity uiTransform={{ width: '100%', flexDirection: 'row', flexWrap: 'wrap',
          justifyContent: 'flex-end', alignItems: 'flex-end', pointerFilter: 'none' }}>
          {touchButton('t-kick', s.instruction.includes('FINISH') ? 'FINISH' : 'KICK', quick, () => scrapUiPunchStart('front_kick'))}
          {touchButton('t-upper', 'HEAVY', quick, () => scrapUiPunchStart('uppercut'))}
          {touchButton('t-punch', 'PUNCH', punch, () => scrapUiPunchStart())}
        </UiEntity>
        {SCRAP_HOOKS_ENABLED ? (
          <UiEntity uiTransform={{ flexDirection: 'row', pointerFilter: 'none' }}>
            {hookButton('left')}
            {hookButton('right')}
          </UiEntity>
        ) : null}
      </UiEntity>
    </UiEntity>
  )
}

function victoryView(age: number) {
  const big = slamSize()
  if (age < VICTORY_KO_MS) {
    const { alpha, scale } = slamCurve(age, VICTORY_KO_MS)
    return (
      <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 0, left: 0 }, width: '100%', height: '100%', pointerFilter: 'none' }}
        uiBackground={{ color: Color4.create(1, 1, 1, .5 * Math.max(0, 1 - age / 200)) }}>
        {slamBlock([{ text: 'KNOCKOUT', size: Math.round(big * 1.25) }, { text: 'THE LANDLORD IS DOWN', size: Math.round(big * .34), color: BLOOD }],
          alpha, scale, { bottom: '10%' })}
      </UiEntity>
    )
  }
  const slam = victorySlam(age)
  if (!slam) return null
  const stats = scrapVictoryStats()
  const tenths = Math.round(stats.ms / 100)
  const time = `${Math.floor(tenths / 600)}:${String(Math.floor(tenths / 10) % 60).padStart(2, '0')}.${tenths % 10}`
  const small = Math.round(big * .36)
  const lines: SlamLine[] = slam.key === 'title' ? [{ text: 'YOU BEAT', size: Math.round(big * .6) }, { text: 'THE LANDLORD', size: big, color: BLOOD }]
    : slam.key === 'level' ? [{ text: `LEVEL ${stats.level}`, size: Math.round(big * 1.2), color: BLOOD }, { text: 'BEATEN', size: Math.round(big * .6) }]
    : slam.key === 'time' ? [{ text: time, size: Math.round(big * 1.2) }, { text: 'YOUR TIME', size: small, color: BLOOD }]
    : slam.key === 'hits' ? [{ text: `${stats.hits} HITS`, size: big }, { text: `${stats.kicks} KICKS ON THE FLOOR · ${stats.drinks} PICKUPS`, size: small, color: BLOOD }]
    : stats.level >= LANDLORD_LEVELS ? [{ text: 'TOP LEVEL', size: big, color: BLOOD }, { text: 'COME BACK AND BEAT YOUR TIME', size: small }]
    : [{ text: 'NEXT TIME', size: Math.round(big * .6) }, { text: `LEVEL ${stats.level + 1}`, size: Math.round(big * 1.2), color: BLOOD }]
  return slamBlock(lines, slam.alpha, slam.scale, { bottom: '9%' })
}

export function ScrapFightRoot() {
  const s = scrapFightHud()
  if (!s.fighting && !s.result && !s.argument) return null
  const nowMs = Date.now()
  K = scrapTouchControls() ? 1 : Math.max(1, Math.min(1.9, canvasSize().height / 760))
  setHudScale(K)

  if (s.result) {
    if (s.victoryCinematic) return victoryView(s.resultAgeMs)
    const banner = scrapResultBanner({ won: s.result === 'won', ageMs: s.resultAgeMs,
      detail: s.resultDetail, kicker: s.resultKicker })
    const knockedOut = s.result === 'lost' && !s.resultDetail
    const headlineSize = knockedOut ? Math.min(px(58), Math.floor(canvasSize().width * .12)) : px(96)
    return (
      <UiEntity
        uiTransform={{
          positionType: 'absolute', position: { top: 0, left: 0 }, width: '100%', height: '100%',
          flexDirection: 'column', alignItems: 'center', justifyContent: knockedOut ? 'flex-end' : 'center',
          padding: knockedOut ? { bottom: px(58) } : undefined, pointerFilter: 'none',
        }}
      >
        {banner.headline ? inked(knockedOut ? 'KNOCKED OUT' : banner.headline,
          Math.round(headlineSize * slamCurve(s.resultAgeMs - SCRAP_RESULT_STAMP_MS, 6000).scale), banner.won ? BONE : BLOOD, 1, 'result-headline') : null}
        {banner.headline && (banner.kicker || (knockedOut && s.bossFight))
          ? inked(banner.kicker || 'THE LANDLORD KEEPS YOUR RENT', px(28), BONE, 1, 'result-kicker') : null}
        {s.resultTip && banner.headline ? inked(s.resultTip, scrapTouchControls() ? 14 : px(21), BONE, .85, 'result-tip') : null}
      </UiEntity>
    )
  }

  if (s.argument) return null

  const touch = scrapTouchControls()
  const resort = lastResortHud(nowMs, s.timeLeftMs, touch)
  if (resort) return resort
  if (s.introCard && s.introAlpha > 0) {
    return (
      <UiEntity
        uiTransform={{ positionType: 'absolute', position: { top: 0, left: 0 }, width: '100%', height: '100%', pointerFilter: 'none' }}
      >
        {boutClock(s.timeLeftMs, touch)}
        {introCardView(s.introCard, s.introAlpha, touch)}
        {s.bossFight && !touch ? (
          <UiEntity uiTransform={{ positionType: 'absolute', position: { bottom: px(26), left: 0 }, width: '100%',
            flexDirection: 'row', justifyContent: 'center', pointerFilter: 'none' }}>
            {controlLegend(1, true)}
          </UiEntity>
        ) : null}
      </UiEntity>
    )
  }
  const legendAlpha = scrapLegendAlpha(s.fightMs)
  const special = scrapSpecialCall(nowMs)
  const call = s.heavyTell || s.upperTell || special ? '' : instructionText(s.instruction, touch)
  const punchCall = s.instruction === 'HIT NOW' || s.instruction === 'COUNTER'
  const callTint = s.instruction.startsWith('FOLLOW WITH') || s.instruction === 'GROUND KICK' || s.instruction === 'FINISH' ? UI.warn
    : punchCall ? GREEN : s.lockedOn ? RED : cueColor(s.cue)
  const pulse = 1 + .06 * Math.abs(Math.sin(nowMs / 120))

  return (
    <UiEntity
      uiTransform={{ positionType: 'absolute', position: { top: 0, left: 0 }, width: '100%', height: '100%', pointerFilter: 'none' }}
    >
      {s.heavyTell || special ? (
        <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 0, left: 0 }, width: '100%', height: '100%',
          pointerFilter: 'none' }} uiBackground={{ color: Color4.create(.75, 0, 0, .1 + .1 * Math.abs(Math.sin(nowMs / 90))) }} />
      ) : null}
      {s.lowPulse > 0 ? (
        <UiEntity key="critical-health" uiTransform={{ positionType: 'absolute', position: { top: 0, left: 0 },
          width: '100%', height: '100%', pointerFilter: 'none' }}
          uiBackground={{ texture: { src: 'images/critical-health.png' }, textureMode: 'stretch',
            color: Color4.create(.93, .035, .025, s.lowPulse) }} />
      ) : null}
      {boutClock(s.timeLeftMs, touch)}
      {topMeters(s, nowMs, touch)}
      {comboBanner(s.comboName, s.comboLife)}
      {pickupGuides(nowMs, touch)}
      {drinkPickupHud(nowMs)}
      {phaseCall(s)}
      {contactCallView(nowMs, touch)}
      {hitPopView(nowMs, touch)}

      {special ? bigCall(touch ? special.touch : special.text, Color4.create(0.82, 0.1, 0.07, 0.94), '40%',
        Math.round((touch ? 36 : px(50)) * pulse), true) : null}
      {s.heavyTell && !special ? bigCall(touch ? 'BIG SWING · HOLD BLOCK' : 'BIG SWING  ·  HOLD SHIFT', Color4.create(0.82, 0.1, 0.07, 0.94), '40%',
        Math.round((touch ? 40 : px(52)) * pulse), true) : null}
      {s.upperTell && !s.heavyTell ? bigCall(touch ? 'RELEASE BLOCK' : 'LET GO OF SHIFT', Color4.create(0.82, 0.14, 0.1, 0.94), '40%',
        Math.round((touch ? 34 : px(44)) * pulse), true) : null}

      {s.verdict || call ? (
        <UiEntity
          uiTransform={{ positionType: 'absolute', position: { bottom: touch ? '30%' : '21%', left: 0 }, width: '100%',
            flexDirection: 'column', justifyContent: 'center', alignItems: 'center', pointerFilter: 'none' }}
        >
          {s.verdict ? <Label value={s.verdict} fontSize={touch ? (s.verdict.length > 22 ? 18 : 26) : px(34)} color={verdictColor(s.verdictKind, s.verdictLife)}
            uiTransform={{ height: touch ? 38 : px(48) }} /> : null}
          {call ? <Label value={call} fontSize={Math.round((touch ? (call.length > 18 ? 23 : 30) : px(48)) * (punchCall ? pulse : 1) * (s.instruction === 'STEP IN' ? .6 : 1))}
            color={callTint} uiTransform={{ height: touch ? 46 : px(68), margin: { top: 2 } }} /> : null}
        </UiEntity>
      ) : null}

      {drinkCall(nowMs, touch)}
      {touch ? touchPad(s) : null}

      <UiEntity
        key="scrap-legend-dock"
        uiTransform={{
          positionType: 'absolute', position: { bottom: px(26), left: 0 }, width: '100%',
          flexDirection: 'row', justifyContent: 'center', pointerFilter: 'none',
        }}
      >
        {touch ? null : controlLegend(legendAlpha, s.bossFight)}
      </UiEntity>
      {s.breakaway && !touch && scrapLookAroundHint(nowMs) > 0 ? (
        <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '15%', left: 0 }, width: '100%',
          justifyContent: 'center', pointerFilter: 'none' }}>
          {inked('LOOKING AROUND · BLOCK OR PUNCH TO FACE HIM', px(14), BONE, .75 * scrapLookAroundHint(nowMs), 'look-around')}
        </UiEntity>
      ) : null}

      <UiEntity
        uiTransform={{ positionType: 'absolute', position: touch ? { top: 108, right: 16 } : { bottom: 26, right: 26 },
          width: touch ? 132 : px(132), height: touch ? 44 : px(34), justifyContent: 'center', alignItems: 'center', pointerFilter: 'block' }}
        uiBackground={touch ? buttonBg() : undefined}
        onMouseDown={scrapUiQuit}
      >
        <Label value={touch ? 'LEAVE FIGHT' : `[${SCRAP_LEAVE_KEY}] LEAVE`} fontSize={px(14)} color={UI.textDim} />
      </UiEntity>
    </UiEntity>
  )
}
