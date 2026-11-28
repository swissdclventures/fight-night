import { Color4 } from '@dcl/sdk/math'

const ROUNDED_TEX = 'images/rounded-panel.png'
export const FIGHT_FONT = 'fonts/anton-regular.ttf'
export const DISPLAY_FONT = FIGHT_FONT
const ROUNDED_SLICES = { top: 0.1, right: 0.1, bottom: 0.1, left: 0.1 }

export const BONE = Color4.create(.96, .93, .86, 1)
export const BONE_DIM = Color4.create(.74, .71, .65, 1)
export const BLOOD = Color4.create(.82, .07, .05, 1)
export const DEEP_BLOOD = Color4.create(.3, .03, .03, 1)
export const INK = Color4.create(.035, 0, 0, 1)
const DARK_BELOW = .32

export function solidBg(color: Color4) {
  return {
    texture: { src: ROUNDED_TEX },
    textureMode: 'nine-slices' as const,
    textureSlices: ROUNDED_SLICES,
    color,
  }
}

export function panelBg(color: Color4) {
  const dark = color.r < DARK_BELOW && color.g < DARK_BELOW && color.b < DARK_BELOW
  return solidBg(dark ? Color4.create(color.r, color.g, color.b, 0) : color)
}

export function buttonBg(primary = false) {
  return solidBg(primary ? BLOOD : DEEP_BLOOD)
}

export const UI = {
  panel: Color4.create(0.04, 0.05, 0.07, 0),
  gameplay: Color4.create(0.04, 0.05, 0.07, 0),
  raised: Color4.create(1, 1, 1, 0.07),
  raisedStrong: Color4.create(1, 1, 1, 0.13),
  active: Color4.create(BLOOD.r, BLOOD.g, BLOOD.b, 0.3),
  hairline: Color4.create(1, 1, 1, 0.1),

  text: BONE,
  textDim: BONE_DIM,
  accent: BONE,
  warn: BONE,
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
