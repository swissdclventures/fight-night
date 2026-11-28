import { Color4 } from '@dcl/sdk/math'
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { BONE, FIGHT_FONT, INK } from './ui-kit'

type LabelProps = Parameters<typeof Label>[0]

export function FightLabel(props: LabelProps) {
  const { uiTransform, color, ...text } = props
  const tint = color ?? BONE
  const drop = Math.max(1, Math.round((typeof props.fontSize === 'number' ? props.fontSize : 12) * .06))
  const fill = {
    width: uiTransform?.width === undefined ? undefined : '100%' as const,
    height: uiTransform?.height === undefined ? undefined : '100%' as const
  }
  return (
    <UiEntity uiTransform={{ ...uiTransform, pointerFilter: uiTransform?.pointerFilter ?? 'none' }}>
      <Label {...text} font="sans-serif" fontSrc={FIGHT_FONT} color={Color4.create(INK.r, INK.g, INK.b, .85 * tint.a)}
        uiTransform={{ positionType: 'absolute', position: { left: drop, top: drop }, width: '100%', height: '100%', pointerFilter: 'none' }} />
      <Label {...text} font="sans-serif" fontSrc={FIGHT_FONT} color={tint} uiTransform={{ ...fill, pointerFilter: 'none' }} />
    </UiEntity>
  )
}
