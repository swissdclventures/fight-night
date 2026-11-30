import { TouchScreenControls } from '@dcl/sdk/ecs'
import { scrapTouchControls } from './plugins/scrap-platform'

let fightLayout: boolean | null = null

export function setPhoneFightControls(fighting: boolean): void {
  if (!scrapTouchControls() || fightLayout === fighting) return
  fightLayout = fighting
  if (fighting) {
    TouchScreenControls.hideAll()
    TouchScreenControls.hideCrosshair()
  } else {
    TouchScreenControls.showDefault()
    TouchScreenControls.showCrosshair()
  }
}
