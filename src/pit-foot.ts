import { AvatarBase, engine } from '@dcl/sdk/ecs'
import { getPlayer } from '@dcl/sdk/players'

const SKIN_TONES = [
  [0.045, 0.019, 0.011], [0.115, 0.049, 0.028], [0.23, 0.105, 0.060],
  [0.41, 0.218, 0.135], [0.60, 0.366, 0.255], [0.83, 0.58, 0.445]
] as const

type Skin = { r: number; g: number; b: number }

function parsed(value: unknown): Skin | undefined {
  if (typeof value === 'string') {
    const hex = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(value)
    return hex ? { r: parseInt(hex[1]!, 16) / 255, g: parseInt(hex[2]!, 16) / 255, b: parseInt(hex[3]!, 16) / 255 } : undefined
  }
  const color = value as Partial<Skin> | undefined | null
  return color && typeof color.r === 'number' && typeof color.g === 'number' && typeof color.b === 'number'
    ? { r: color.r, g: color.g, b: color.b } : undefined
}

function profile(): { skinColor?: unknown; bodyShapeUrn?: unknown } | undefined {
  try {
    return getPlayer()?.avatar as { skinColor?: unknown; bodyShapeUrn?: unknown } | undefined
  } catch {
    return undefined
  }
}

export function playerSkin(): Skin | undefined {
  return parsed(AvatarBase.getOrNull(engine.PlayerEntity)?.skinColor) ?? parsed(profile()?.skinColor)
}

export function playerFeminine(): boolean {
  const shape = AvatarBase.getOrNull(engine.PlayerEntity)?.bodyShapeUrn ?? profile()?.bodyShapeUrn
  return typeof shape === 'string' && shape.toLowerCase().endsWith('basefemale')
}

const linear = (value: number) => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4

export function pitSkinTone(skin: Skin | undefined = playerSkin()): number {
  if (!skin) return 3
  const r = linear(skin.r)
  const g = linear(skin.g)
  const b = linear(skin.b)
  const light = .3 * r + .59 * g + .11 * b
  let nearest = 3
  let best = Infinity
  for (const [index, [tr, tg, tb]] of SKIN_TONES.entries()) {
    const distance = Math.abs(Math.sqrt(light) - Math.sqrt(.3 * tr + .59 * tg + .11 * tb))
    if (distance >= best) continue
    best = distance
    nearest = index
  }
  return nearest
}

export function pitFootSource(): string {
  return `models/scrap/bare-foot/${playerFeminine() ? 'a' : 'b'}-${pitSkinTone()}.glb`
}
