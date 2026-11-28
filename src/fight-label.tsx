import ReactEcs, { Label } from '@dcl/sdk/react-ecs'
import { FIGHT_FONT } from './ui-kit'

export function FightLabel(props: Parameters<typeof Label>[0]) {
  return <Label font="serif" fontSrc={FIGHT_FONT} {...props} />
}
