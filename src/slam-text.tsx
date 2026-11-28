import { engine, UiCanvasInformation } from '@dcl/sdk/ecs'
import { Color4 } from '@dcl/sdk/math'
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { BLOOD, BONE, DISPLAY_FONT, INK } from './ui-kit'

export { BLOOD, BONE }

const face = { fontSrc: DISPLAY_FONT, font: 'sans-serif' } as const

export interface SlamLine { text: string; size: number; color?: Color4 }

export function slamSize(share = 1): number {
  const canvas = UiCanvasInformation.getOrNull(engine.RootEntity)
  return Math.round(Math.min((canvas?.height || 700) * .16, (canvas?.width || 900) * .1) * share)
}

export function inked(text: string, size: number, color: Color4, alpha: number, key?: string) {
  const drop = Math.max(2, Math.round(size * .05))
  const height = Math.round(size * 1.16)
  return (
    <UiEntity key={key ?? text} uiTransform={{ width: '100%', height, pointerFilter: 'none' }}>
      <Label value={text} fontSize={size} {...face} textAlign="middle-center" color={Color4.create(INK.r, INK.g, INK.b, .88 * alpha)}
        uiTransform={{ positionType: 'absolute', position: { left: drop, top: drop }, width: '100%', height, pointerFilter: 'none' }} />
      <Label value={text} fontSize={size} {...face} textAlign="middle-center" color={Color4.create(color.r, color.g, color.b, alpha)}
        uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height, pointerFilter: 'none' }} />
    </UiEntity>
  )
}

export function slamBlock(lines: readonly SlamLine[], alpha: number, scale: number, place: { top?: number | `${number}%`; bottom?: number | `${number}%` }) {
  if (alpha <= 0) return null
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, ...place }, width: '100%', flexDirection: 'column',
      alignItems: 'center', pointerFilter: 'none' }}>
      {lines.map((line, index) => inked(line.text, Math.round(line.size * scale), line.color ?? BONE, alpha, `slam-${index}`))}
    </UiEntity>
  )
}
