export type HudPanelPurpose = 'working' | 'navigation' | 'gameplay'
export const HUD_OPACITY = { working: 0.98, navigation: 0.98, gameplay: 0.86, foreground: 0.995 } as const
export const HUD_CONTROL = {
  compact: { height: 32, width: 88 },
  regular: { height: 40, width: 112 },
  large: { height: 48, width: 144 }
} as const
export type HudControlSize = keyof typeof HUD_CONTROL
export const HUD_SCROLL_GUTTER = 32
export const HUD_STRIP_OPACITY = 0.55
export function hudPanelOpacity(purpose: HudPanelPurpose = 'working', foreground = false): number {
  return foreground ? HUD_OPACITY.foreground : HUD_OPACITY[purpose]
}
