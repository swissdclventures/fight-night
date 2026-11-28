import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { FightLabel as Label } from '../fight-label'
import { Color4 } from '@dcl/sdk/math'
import { UI, panelBg } from '../ui-kit'
import {
  SCRAP_BAR,
  SCRAP_BAR_FAMILY,
  scrapBarFraction,
  scrapBarPulse,
  scrapBarSegments,
  scrapBarState,
  scrapBarValueText,
  type ScrapBarFamily,
} from '@shared/scrap-bar'
import { SCRAP_ARROW_CLUSTER, SCRAP_BREAKAWAY_HINT, SCRAP_CONTROL_HINTS } from '@shared/scrap-controls'

const FRAME_COLOR = Color4.create(0.03, 0.035, 0.06, 0.96)
const TRACK_COLOR = Color4.create(1, 1, 1, 0.08)
const CHIP_COLOR = Color4.create(1, 0.97, 0.9, 0.72)
const GLOSS_COLOR = Color4.create(1, 1, 1, 0.16)
const BEVEL_COLOR = Color4.create(0, 0, 0, 0.38)
const INNER_EDGE = Color4.create(1, 1, 1, 0.2)

let hudK = 1
const px = (value: number) => Math.round(value * hudK)

export function setHudScale(value: number): void {
  hudK = value
}

const KEYCAP_H = 30
const KEYCAP_W = 32
const KEYCAP_WIDE_W = 70
const KEYCAP_OUTLINE = Color4.create(1, 1, 1, 0.28)
const KEYCAP_FACE = Color4.create(0.02, 0.025, 0.045, 0.72)

function rgba(tint: { r: number; g: number; b: number }, alpha: number): Color4 {
  return Color4.create(tint.r, tint.g, tint.b, alpha)
}

export interface GameBarProps {
  id: string
  label: string
  family: ScrapBarFamily
  value: number
  max: number
  chip?: number
  large?: boolean
  mirror?: boolean
  width?: number
  nowMs: number
}

export function gameBar(props: GameBarProps) {
  const { glossFraction, bevelH } = SCRAP_BAR
  const width = props.width ?? SCRAP_BAR.width
  const compact = width < SCRAP_BAR.width
  const frame = compact ? SCRAP_BAR.frame : px(SCRAP_BAR.frame)
  const labelH = compact ? 17 : px(SCRAP_BAR.labelH)
  const valueSize = compact ? 13 : px(SCRAP_BAR.valueSize)
  const innerW = width - frame * 2
  const fillH = compact ? (props.large ? 30 : 16) :
    px(props.large ? SCRAP_BAR.fillH * 2 : SCRAP_BAR.fillH)
  const totalH = fillH + frame * 2
  const labelSize = compact ? (props.large ? 15 : 13) : px(props.large ? SCRAP_BAR.labelSize + 2 : SCRAP_BAR.labelSize)
  const fraction = scrapBarFraction(props.value, props.max)
  const chipFraction = props.chip === undefined ? 0 : Math.max(fraction, scrapBarFraction(props.chip, props.max))
  const state = scrapBarState(fraction)
  const pulse = scrapBarPulse(state, props.nowMs)
  const grad = SCRAP_BAR_FAMILY[props.family]
  const segments = scrapBarSegments({ fraction, family: props.family })
  const fillW = Math.round(innerW * fraction)
  const glossH = Math.max(2, Math.round(fillH * glossFraction))
  const mirror = !!props.mirror
  const edge = (offset: number) => (mirror ? { right: offset, top: 0 } : { left: offset, top: 0 })
  const haloAlpha = state === 'max' ? 0.1 + 0.16 * pulse : state === 'critical' ? 0.06 + 0.1 * pulse : 0
  const captionValue = scrapBarValueText(fraction, state)

  return (
    <UiEntity
      key={props.id}
      uiTransform={{ width, flexDirection: 'column', pointerFilter: 'none' }}
    >
      <UiEntity
        uiTransform={{
          width,
          height: labelH,
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          pointerFilter: 'none',
        }}
      >
        <Label
          value={mirror ? captionValue : props.label}
          fontSize={mirror ? valueSize : labelSize}
          color={mirror ? rgba(grad.text, 0.9) : UI.text}
          uiTransform={{ height: labelH }}
        />
        <Label
          value={mirror ? props.label : captionValue}
          fontSize={mirror ? labelSize : valueSize}
          color={mirror ? UI.text : rgba(grad.text, 0.9)}
          uiTransform={{ height: labelH }}
        />
      </UiEntity>

      <UiEntity uiTransform={{ width, height: totalH, pointerFilter: 'none' }}>
        {haloAlpha > 0 ? (
          <UiEntity
            key={`${props.id}-halo`}
            uiTransform={{
              positionType: 'absolute',
              position: { left: -5, top: -5 },
              width: width + 10,
              height: totalH + 10,
              pointerFilter: 'none',
            }}
            uiBackground={panelBg(rgba(grad.to, haloAlpha))}
          />
        ) : null}

        <UiEntity
          uiTransform={{
            positionType: 'absolute',
            position: { left: 0, top: 0 },
            width,
            height: totalH,
            flexDirection: 'row',
            justifyContent: 'center',
            alignItems: 'center',
            pointerFilter: 'none',
          }}
          uiBackground={panelBg(FRAME_COLOR)}
        >
          <UiEntity
            uiTransform={{ width: innerW, height: fillH, pointerFilter: 'none' }}
            uiBackground={panelBg(TRACK_COLOR)}
          >
            {chipFraction > fraction ? (
              <UiEntity
                key={`${props.id}-chip`}
                uiTransform={{
                  positionType: 'absolute',
                  position: edge(0),
                  width: Math.max(1, Math.round(innerW * chipFraction)),
                  height: fillH,
                  pointerFilter: 'none',
                }}
                uiBackground={panelBg(CHIP_COLOR)}
              />
            ) : null}

            {segments.map((seg, i) => (
              <UiEntity
                key={`${props.id}-seg-${i}`}
                uiTransform={{
                  positionType: 'absolute',
                  position: edge(Math.round(innerW * seg.left)),
                  width: Math.max(1, Math.ceil(innerW * seg.width) + 1),
                  height: fillH,
                  pointerFilter: 'none',
                }}
                uiBackground={{ color: rgba(seg.tint, 1) }}
              />
            ))}

            {fillW > 0 ? (
              <UiEntity
                key={`${props.id}-gloss`}
                uiTransform={{
                  positionType: 'absolute',
                  position: edge(0),
                  width: fillW,
                  height: glossH,
                  pointerFilter: 'none',
                }}
                uiBackground={{ color: GLOSS_COLOR }}
              />
            ) : null}
            <UiEntity
              key={`${props.id}-bevel`}
              uiTransform={{
                positionType: 'absolute',
                position: { left: 0, top: fillH - bevelH },
                width: innerW,
                height: bevelH,
                pointerFilter: 'none',
              }}
              uiBackground={{ color: BEVEL_COLOR }}
            />
            <UiEntity
              key={`${props.id}-edge`}
              uiTransform={{
                positionType: 'absolute',
                position: { left: 0, top: 0 },
                width: innerW,
                height: 1,
                pointerFilter: 'none',
              }}
              uiBackground={{ color: INNER_EDGE }}
            />
          </UiEntity>
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}

export function keycap(id: string, text: string, wide = false, alpha = 1) {
  const w = px(wide ? KEYCAP_WIDE_W : KEYCAP_W)
  const h = px(KEYCAP_H)
  return (
    <UiEntity
      key={id}
      uiTransform={{
        width: w,
        height: h + 2,
        margin: { right: 3 },
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-start',
        pointerFilter: 'none',
      }}
      uiBackground={panelBg(Color4.create(1, 1, 1, KEYCAP_OUTLINE.a * alpha))}
    >
      <UiEntity
        uiTransform={{
          width: w - 2,
          height: h - 1,
          margin: { top: 1 },
          justifyContent: 'center',
          alignItems: 'center',
          pointerFilter: 'none',
        }}
        uiBackground={panelBg(
          Color4.create(KEYCAP_FACE.r, KEYCAP_FACE.g, KEYCAP_FACE.b, KEYCAP_FACE.a * alpha)
        )}
      >
        <Label value={text} fontSize={px(wide ? 14 : 17)} color={Color4.create(0.95, 0.97, 1, alpha)} />
      </UiEntity>
    </UiEntity>
  )
}

export function arrowCluster(alpha = 1) {
  const capW = KEYCAP_W + 3
  return (
    <UiEntity
      key="scrap-arrows"
      uiTransform={{
        width: capW * 3,
        flexDirection: 'column',
        alignItems: 'center',
        pointerFilter: 'none',
      }}
    >
      <UiEntity uiTransform={{ width: capW * 3, flexDirection: 'row', justifyContent: 'center', pointerFilter: 'none' }}>
        <UiEntity uiTransform={{ width: capW, height: 1, pointerFilter: 'none' }} />
        {keycap('arrow-up', SCRAP_ARROW_CLUSTER.top, false, alpha)}
        <UiEntity uiTransform={{ width: capW - 3, height: 1, pointerFilter: 'none' }} />
      </UiEntity>
      <UiEntity
        uiTransform={{
          width: capW * 3,
          flexDirection: 'row',
          justifyContent: 'center',
          margin: { top: 2 },
          pointerFilter: 'none',
        }}
      >
        {SCRAP_ARROW_CLUSTER.bottom.map((cap, i) => keycap(`arrow-${i}`, cap, false, alpha))}
      </UiEntity>
    </UiEntity>
  )
}

export function controlLegend(alpha: number, boss = false) {
  if (alpha <= 0.02) return null
  const textColor = Color4.create(0.86, 0.9, 0.96, alpha)
  const hints = boss ? [...SCRAP_CONTROL_HINTS, SCRAP_BREAKAWAY_HINT] : SCRAP_CONTROL_HINTS
  return (
    <UiEntity
      key="scrap-legend"
      uiTransform={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        padding: { top: 8, bottom: 8, left: 16, right: 16 },
        pointerFilter: 'none',
      }}
      uiBackground={panelBg(Color4.create(0.02, 0.02, 0.045, 0.5 * alpha))}
    >
      {hints.map((hint, i) => (
        <UiEntity
          key={`legend-${i}`}
          uiTransform={{
            flexDirection: 'row',
            alignItems: 'center',
            margin: { right: i === hints.length - 1 ? 0 : px(24) },
            pointerFilter: 'none',
          }}
        >
          {hint.caps.map((cap, j) => keycap(`legend-${i}-${j}`, cap, cap.length > 1, alpha))}
          <Label
            value={hint.label}
            fontSize={px(17)}
            color={textColor}
            uiTransform={{ height: px(KEYCAP_H), margin: { left: 5 } }}
          />
        </UiEntity>
      ))}
    </UiEntity>
  )
}

export const roundTouchBackground = {
  texture: { src: 'images/round-fight-control.png' },
  textureMode: 'stretch' as const,
  color: Color4.White()
}

export function touchButton(
  id: string,
  text: string,
  diameter: number,
  onDown: () => void,
  onUp?: () => void
) {
  return (
    <UiEntity
      key={id}
      uiTransform={{
        width: diameter,
        height: diameter,
        justifyContent: 'center',
        alignItems: 'center',
        margin: 7,
        pointerFilter: 'block',
      }}
      uiBackground={roundTouchBackground}
      onMouseDown={onDown}
      onMouseUp={onUp}
    >
      <Label value={text} fontSize={diameter >= 120 ? 25 : 20} color={UI.text} uiTransform={{ pointerFilter: 'none' }} />
    </UiEntity>
  )
}
