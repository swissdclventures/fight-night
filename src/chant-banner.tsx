import { engine, UiCanvasInformation } from '@dcl/sdk/ecs'
import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { CHANT_WORDS, chantBeat } from '@shared/pit-victory'
import { BLOOD, BONE, inked } from './slam-text'
import { victoryAge } from './victory-fx'

export function chantBanner() {
  const age = victoryAge()
  const beat = age === null ? null : chantBeat(age)
  if (!beat) return null
  const canvas = UiCanvasInformation.getOrNull(engine.RootEntity)
  const width = canvas?.width || 900
  const height = canvas?.height || 700
  const size = Math.round(Math.min(height * .15, width * .1))
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: Math.round(height * .13), left: 0 }, width: '100%',
      height: Math.round(size * 1.7), flexDirection: 'row', alignItems: 'center', justifyContent: 'center', pointerFilter: 'none' }}>
      {CHANT_WORDS.map((word, index) => {
        const lit = index < beat.lit
        const pop = index === 2 ? 1 + .32 * beat.punch : 1
        return (
          <UiEntity key={word} uiTransform={{ width: Math.round(size * (word.length * .5 + .45)), height: Math.round(size * 1.7),
            justifyContent: 'center', pointerFilter: 'none' }}>
            {inked(word, Math.round(size * pop), index === 2 ? BLOOD : BONE, lit ? 1 : .16, `chant-${word}`)}
          </UiEntity>
        )
      })}
    </UiEntity>
  )
}
