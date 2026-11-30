import { engine, Material, MaterialTransparencyMode, MeshRenderer, Transform } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { CENTRE_X, CENTRE_Z, FIGHT_FLOOR_Y, STREET } from './layout'

type Spot = { x: number; z: number }

const BARRELS: readonly Spot[] = [{ x: -6.6, z: -3 }, { x: 5.8, z: -4.8 }, { x: -4.2, z: 5.6 }, { x: 6.7, z: 3.8 }]
const KEEP_CLEAR: readonly Spot[] = [{ x: 2.9, z: -5.3 }]

let seed = 7_331
function random(): number {
  seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648
  return seed / 2_147_483_648
}

function free(spot: Spot, minRadius: number, gap: number): boolean {
  const radius = Math.hypot(spot.x, spot.z)
  if (radius < minRadius || radius > 12) return false
  if (Math.abs(spot.x) < 2.2 && spot.z < -3) return false
  return [...BARRELS, ...KEEP_CLEAR].every(other => Math.hypot(spot.x - other.x, spot.z - other.z) >= gap)
}

function spot(minRadius: number, maxRadius: number, gap: number): Spot {
  for (let tries = 0; tries < 40; tries += 1) {
    const angle = random() * Math.PI * 2
    const radius = minRadius + (maxRadius - minRadius) * Math.sqrt(random())
    const candidate = { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius }
    if (free(candidate, minRadius, gap)) return candidate
  }
  return { x: maxRadius * .7, z: maxRadius * .7 }
}

function piece(kind: 'box' | 'cylinder' | 'sphere' | 'plane', at: Spot, lift: number, scale: Vector3, rotation: Quaternion,
  color: Color4, finish: { roughness?: number; metallic?: number } = {}): void {
  const entity = engine.addEntity()
  Transform.create(entity, {
    position: Vector3.create(CENTRE_X + at.x, FIGHT_FLOOR_Y + lift, CENTRE_Z + at.z), scale, rotation
  })
  if (kind === 'box') MeshRenderer.setBox(entity)
  else if (kind === 'cylinder') MeshRenderer.setCylinder(entity, .5, .5)
  else if (kind === 'sphere') MeshRenderer.setSphere(entity)
  else MeshRenderer.setPlane(entity)
  Material.setPbrMaterial(entity, {
    albedoColor: color, roughness: finish.roughness ?? .85, metallic: finish.metallic ?? 0, castShadows: kind !== 'plane',
    transparencyMode: color.a < 1 ? MaterialTransparencyMode.MTM_ALPHA_BLEND : undefined
  })
}

const yawed = () => Quaternion.fromEulerDegrees(0, random() * 360, 0)
const lying = () => Quaternion.fromEulerDegrees(90, random() * 360, 0)

export function scatterLitter(): void {
  const wood = Color4.create(.27, .17, .09, 1)
  const paleWood = Color4.create(.38, .27, .15, 1)
  for (let i = 0; i < 6; i += 1) {
    const at = spot(7.6, 10.5, 1.4)
    piece('box', at, .24, Vector3.create(.55, .48, .55), yawed(), i % 2 ? wood : paleWood)
    if (i % 3 === 0) piece('box', { x: at.x + .05, z: at.z + .04 }, .72, Vector3.create(.5, .44, .5), yawed(), paleWood)
  }
  for (let i = 0; i < 4; i += 1) {
    const at = spot(8, 11, 1.4)
    const stack = 1 + (i % 2)
    for (let level = 0; level < stack; level += 1) {
      piece('box', at, .07 + level * .14, Vector3.create(1.1, .12, .85), Quaternion.fromEulerDegrees(0, 20 * i + level * 4, 0), paleWood)
    }
  }
  const cans = [Color4.create(.62, .08, .06, 1), Color4.create(.72, .74, .76, 1), Color4.create(.1, .22, .45, 1), Color4.create(.12, .12, .12, 1)]
  for (let i = 0; i < 18; i += 1) {
    const at = spot(4.4, 10, .9)
    const down = i % 3 !== 0
    piece('cylinder', at, down ? .033 : .06, Vector3.create(.066, .12, .066), down ? lying() : yawed(), cans[i % cans.length]!,
      { roughness: .35, metallic: .8 })
  }
  for (let i = 0; i < 8; i += 1) {
    const at = spot(5, 10.5, .9)
    const down = i % 2 === 0
    piece('cylinder', at, down ? .036 : .125, Vector3.create(.07, .25, .07), down ? lying() : yawed(),
      Color4.create(.08, .2, .1, .82), { roughness: .15 })
  }
  for (let i = 0; i < 26; i += 1) {
    const at = spot(4.2, 11.5, .6)
    const size = .1 + random() * .22
    piece('sphere', at, size * .25, Vector3.create(size, size * .55, size * .85), yawed(),
      Color4.create(.27 + random() * .06, .26 + random() * .05, .25 + random() * .04, 1), { roughness: .95 })
  }
  for (let i = 0; i < 22; i += 1) {
    const at = spot(3.8, 6.5, .6)
    piece('cylinder', at, .007, Vector3.create(.014, .05, .014), lying(), i % 4 ? Color4.create(.86, .8, .66, 1) : Color4.create(.92, .9, .86, 1))
  }
  for (let i = 0; i < 5; i += 1) {
    const at = spot(7, 10.5, 1.2)
    piece('box', at, .03, Vector3.create(.05, .05, .7 + random() * .5), yawed(), Color4.create(.33, .32, .31, 1), { roughness: .4, metallic: .75 })
  }
  for (let i = 0; i < 3; i += 1) {
    const at = spot(4, 5.5, .8)
    piece('box', at, .006, Vector3.create(.06, .008, .55), yawed(), Color4.create(.85, .8, .7, 1))
  }
  for (let i = 0; i < 7; i += 1) {
    const at = spot(3.9, 11, 1)
    const size = 1.2 + random() * 1.8
    piece('plane', at, .008, Vector3.create(size, size * (.5 + random() * .5), 1),
      Quaternion.multiply(Quaternion.fromEulerDegrees(0, random() * 360, 0), Quaternion.fromEulerDegrees(90, 0, 0)),
      Color4.create(.04, .03, .02, .32))
  }
}

const SCENE_MIN = { x: .4, z: .4 }
const SCENE_MAX = { x: 111.6, z: 111.6 }

function insideScene(x: number, z: number, reach: number): boolean {
  return x - reach >= SCENE_MIN.x && x + reach <= SCENE_MAX.x && z - reach >= SCENE_MIN.z && z + reach <= SCENE_MAX.z
}

function rock(x: number, y: number, z: number, scale: Vector3, rotation: Quaternion, cone = false): void {
  const reach = Math.max(scale.x, scale.z) / 2
  if (!insideScene(x, z, reach)) return
  const entity = engine.addEntity()
  Transform.create(entity, { position: Vector3.create(x, y, z), scale, rotation })
  if (cone) MeshRenderer.setCylinder(entity, .04, .5)
  else MeshRenderer.setSphere(entity)
  const shade = .11 + random() * .06
  Material.setPbrMaterial(entity, { albedoColor: Color4.create(shade * 1.08, shade, shade * .9, 1), roughness: 1, metallic: 0 })
}

export function islandRocks(edgeRadius: number, deckY: number, thickness: number): void {
  for (let i = 0; i < 26; i += 1) {
    const angle = (i / 26) * Math.PI * 2 + random() * .2
    const radius = edgeRadius - .6 + random() * 1.4
    const wide = 1.6 + random() * 2
    const tall = 1.1 + random() * 1.3
    const x = CENTRE_X + Math.cos(angle) * radius
    const z = CENTRE_Z + Math.sin(angle) * radius
    rock(x, deckY - .08 - tall / 2, z, Vector3.create(wide, tall, wide * (.6 + random() * .5)),
      Quaternion.fromEulerDegrees(random() * 20 - 10, random() * 360, random() * 20 - 10))
  }
  for (let i = 0; i < 7; i += 1) {
    const angle = random() * Math.PI * 2
    const radius = random() * edgeRadius * .55
    const wide = 11 + random() * 8
    rock(CENTRE_X + Math.cos(angle) * radius, deckY - thickness - .6 - random() * .8, CENTRE_Z + Math.sin(angle) * radius,
      Vector3.create(wide, 2.4 + random() * 1.6, wide * (.7 + random() * .3)), Quaternion.fromEulerDegrees(0, random() * 360, 0))
  }
  for (let i = 0; i < 11; i += 1) {
    const angle = random() * Math.PI * 2
    const radius = random() * edgeRadius * .72
    const wide = 4 + random() * 6
    const x = CENTRE_X + Math.cos(angle) * radius
    const overStreet = Math.abs(x - STREET.x) < STREET.halfWidth + wide / 2
    const length = Math.min(4 + random() * 7, overStreet ? deckY - thickness - .4 - STREET.clearTopY : Infinity)
    rock(x, deckY - thickness - .4 - length / 2, CENTRE_Z + Math.sin(angle) * radius,
      Vector3.create(wide, length, wide * (.7 + random() * .3)), Quaternion.fromEulerDegrees(random() * 14 - 7, random() * 360, random() * 14 - 7), true)
  }
}
