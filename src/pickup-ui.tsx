import { engine, Transform, UiCanvasInformation } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { floorPickupMarkers, type PickupKind } from './crowd'
import { FightLabel as Label } from './fight-label'
import { scrapDrinkNotice } from './plugins/scrap-fight'
import { requestLastResort } from './last-resort'
import { panelBg } from './ui-kit'

const badges: Record<PickupKind, { label: string; color: Color4 }> = {
  burger: { label: 'BURGER', color: Color4.create(1, .75, .31, 1) },
  energy: { label: 'ENERGY DRINK', color: Color4.create(.51, .87, 1, 1) },
  pistol: { label: 'GRAB WATER PISTOL', color: Color4.create(.60, 1, .31, 1) },
  rival: { label: 'THE ALLY', color: Color4.create(.30, .86, 1, 1) }
}
const ink = Color4.create(.10, .067, .055, .94)
const white = Color4.White()

function markerPosition(point: Vector3, view: { position: Vector3; rotation: Quaternion }, aspect: number) {
  const { position, rotation } = view
  const local = Vector3.rotate(Vector3.subtract(point, position),
    Quaternion.create(-rotation.x, -rotation.y, -rotation.z, rotation.w))
  const depth = Math.max(.45, local.z)
  const x = local.z <= .15 ? (local.x < 0 ? 0 : 1) : .5 + local.x / (1.12 * depth * aspect)
  const y = .5 - local.y / (1.12 * depth) - .12
  const side = x < .12 ? '←' : x > .88 ? '→' : y < .19 ? '↑' : y > .72 ? '↓' : ''
  return { x: Math.max(.12, Math.min(.88, x)), y: Math.max(.19, Math.min(.72, y)), side }
}

export function pickupGuides(now: number, touch: boolean) {
  const markers = floorPickupMarkers()
  const camera = Transform.getOrNull(engine.CameraEntity)
  if (!camera || !markers.length) return null
  const canvas = UiCanvasInformation.getOrNull(engine.RootEntity)
  const aspect = canvas?.height && canvas.width ? canvas.width / canvas.height : 16 / 9
  const k = touch ? 1 : Math.max(1, Math.min(1.9, (canvas?.height || 760) / 760))
  return markers.map(marker => {
    const pin = markerPosition(marker.position, camera, aspect)
    const badge = badges[marker.kind]
    const pulse = Math.round(((touch ? 67 : 96) + 8 * Math.sin(now / 148)) * k)
    const collect = marker.inReach && marker.kind === 'pistol' && touch ? requestLastResort : undefined
    const width = touch ? 156 : Math.round(250 * k)
    const x = touch ? Math.max(.27, Math.min(.63, pin.x)) : pin.x
    const y = touch ? Math.min(.58, pin.y) : pin.y
    const arrow = x > pin.x + .04 ? '←' : x < pin.x - .04 ? '→' : pin.side
    const left = canvas?.width ? Math.max(width / 2, Math.min(canvas.width - width / 2, x * canvas.width))
      : `${x * 100}%` as const
    const top = touch && canvas?.height ? Math.min(y * canvas.height, Math.max(4, canvas.height - 137))
      : `${y * 100}%` as const
    const prompt = marker.kind === 'rival' ? '' : !marker.inReach ? 'Walk to it'
      : marker.kind === 'pistol' ? touch ? 'Tap to pick up' : 'Press E or click it' : ''
    return (
      <UiEntity key={marker.kind} uiTransform={{
        positionType: 'absolute', position: { left, top },
        margin: { left: -width / 2 }, width, height: touch ? 132 : Math.round(180 * k),
        flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', pointerFilter: 'none'
      }}>
        <UiEntity onMouseDown={collect} uiTransform={{ width: pulse, height: pulse, pointerFilter: collect ? 'block' : 'none' }}
          uiBackground={{ texture: { src: `images/pickup-${marker.kind}.png` }, textureMode: 'stretch', color: white }} />
        <UiEntity onMouseDown={collect} uiTransform={{
          height: touch ? 48 : Math.round(60 * k), minWidth: 121, padding: { left: 12, right: 12 }, alignItems: 'center',
          justifyContent: 'center', flexDirection: 'column', pointerFilter: collect ? 'block' : 'none'
        }} uiBackground={panelBg(ink)}>
          <Label value={arrow ? `${arrow}  ${badge.label}` : badge.label} fontSize={touch ? 14 : Math.round(23 * k)} color={badge.color} uiTransform={{ pointerFilter: 'none' }} />
          {prompt ? <Label value={prompt} fontSize={touch ? 13 : Math.round(17 * k)} color={white} uiTransform={{ pointerFilter: 'none' }} /> : null}
        </UiEntity>
      </UiEntity>
    )
  })
}

export function drinkPickupHud(now: number) {
  const notice = scrapDrinkNotice(now)
  if (!notice) return null
  const { kind, gain } = notice
  const badge = badges[kind]
  const stat = kind === 'burger' ? 'HEALTH' : 'STAMINA'
  const title = gain <= 0 ? `${stat} FULL` : kind === 'burger' ? `+${Math.round(gain * 10)} HEALTH` : 'STAMINA FULL'
  const detail = kind === 'burger' ? 'BURGER' : 'ENERGY DRINK'
  const left = notice.until - now
  const age = (gain > 0 ? 2_300 : 1_450) - left
  const alpha = Math.max(0, Math.min(1, age / 120, left / 520))
  const pop = 1 + .35 * Math.max(0, 1 - age / 260)
  const tint = Color4.create(badge.color.r, badge.color.g, badge.color.b, alpha)
  const canvas = UiCanvasInformation.getOrNull(engine.RootEntity)
  const k = Math.max(.8, Math.min(1.9, (canvas?.height || 760) / 760))
  const icon = Math.round(112 * k * pop)
  return (
    <UiEntity key={`drink-${kind}`} uiTransform={{
      positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%',
      flexDirection: 'column', alignItems: 'center', justifyContent: 'center', pointerFilter: 'none'
    }} uiBackground={{ color: Color4.create(badge.color.r, badge.color.g, badge.color.b,
      gain > 0 ? .22 * Math.max(0, 1 - age / 900) : 0) }}>
      <UiEntity uiTransform={{ width: icon, height: icon, pointerFilter: 'none' }}
        uiBackground={{ texture: { src: `images/pickup-${kind}.png` }, textureMode: 'stretch',
          color: Color4.create(1, 1, 1, alpha) }} />
      <Label value={title} fontSize={Math.round(58 * k * pop)} color={tint}
        uiTransform={{ height: Math.round(84 * k), pointerFilter: 'none' }} />
      <Label value={detail} fontSize={Math.round(20 * k)} color={Color4.create(1, 1, 1, alpha)}
        uiTransform={{ height: Math.round(28 * k), pointerFilter: 'none' }} />
    </UiEntity>
  )
}
