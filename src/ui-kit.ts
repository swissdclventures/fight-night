import { Color4 } from '@dcl/sdk/math'
import { hudPanelOpacity } from '@shared/hud-panel-contract'

const ROUNDED_TEX = 'images/rounded-panel.png'
export const FIGHT_FONT = 'fonts/alegreya-italic.ttf'
const ROUNDED_SLICES = { top: 0.1, right: 0.1, bottom: 0.1, left: 0.1 }

export function panelBg(color: Color4) {
  return {
    texture: { src: ROUNDED_TEX },
    textureMode: 'nine-slices' as const,
    textureSlices: ROUNDED_SLICES,
    color,
  }
}

export const UI = {
  panel: Color4.create(0.04, 0.05, 0.07, hudPanelOpacity()),
  gameplay: Color4.create(0.04, 0.05, 0.07, hudPanelOpacity('gameplay')),
  raised: Color4.create(1, 1, 1, 0.07),
  raisedStrong: Color4.create(1, 1, 1, 0.13),
  active: Color4.create(0.3, 0.62, 0.95, 0.22),
  hairline: Color4.create(1, 1, 1, 0.1),

  text: Color4.create(0.95, 0.97, 1, 1),
  textDim: Color4.create(0.68, 0.74, 0.82, 1),
  accent: Color4.create(0.45, 0.78, 1, 1),
  warn: Color4.create(1, 0.78, 0.35, 1),
}

export type ScreenCorner = 'top-right' | 'bottom-right' | 'top-centre' | 'bottom-centre'

export function screenLayer(corner: ScreenCorner) {
  const vertical = corner.startsWith('top') ? 'flex-start' : 'flex-end'
  const horizontal = corner.endsWith('right') ? 'flex-end' : 'center'
  return {
    positionType: 'absolute' as const,
    position: { top: 0, right: 0, bottom: 0, left: 0 },
    width: '100%' as const,
    height: '100%' as const,
    flexDirection: 'column' as const,
    justifyContent: vertical as 'flex-start' | 'flex-end',
    alignItems: horizontal as 'flex-end' | 'center',
    pointerFilter: 'none' as const,
  }
}
