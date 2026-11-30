import { ColliderLayer, engine, Entity, GltfContainer, Material, MeshRenderer, Transform, VisibilityComponent } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { PIT_DRINK_MS, type PitDrink } from '@shared/pit-arcade'

const blue = Color4.create(.1, .42, .74, 1)
const paper = Color4.create(1, .85, .63, 1)
const silver = Color4.create(.72, .79, .81, 1)

function part(parent: Entity, y: number, width: number, height: number, top: number, bottom: number, tint: Color4): Entity {
  const entity = engine.addEntity()
  Transform.create(entity, { parent, position: Vector3.create(0, y, 0), scale: Vector3.create(width, height, width) })
  MeshRenderer.setCylinder(entity, top, bottom)
  Material.setPbrMaterial(entity, {
    albedoColor: tint, emissiveColor: tint, emissiveIntensity: .25, roughness: .42, castShadows: false
  })
  return entity
}

export function createDrink(parent: Entity, kind: PitDrink): Entity {
  const root = engine.addEntity()
  Transform.create(root, { parent })
  if (kind === 'burger') {
    GltfContainer.create(root, {
      src: 'models/scrap/burger.glb',
      visibleMeshesCollisionMask: ColliderLayer.CL_NONE,
      invisibleMeshesCollisionMask: ColliderLayer.CL_NONE
    })
    return root
  }
  const width = .091
  part(root, 0, width, .155, .5, .5, blue)
  part(root, .075, width * 1.05, .012, .5, .5, silver)
  part(root, -.075, width, .009, .5, .5, silver)
  part(root, .017, width * 1.002, .034, .5, .5, silver)
  const tab = part(root, .083, .035, .005, .5, .5, paper)
  Transform.getMutable(tab).scale.z = .022
  return root
}

export function showCup(root: Entity, on: boolean, size = 1): void {
  const scale = on ? size : .00001
  if (Math.abs(Transform.get(root).scale.x - scale) > .000001) {
    Transform.getMutable(root).scale = Vector3.create(scale, scale, scale)
  }
}

export interface DrinkView {
  cup: Record<PitDrink, Entity>
  drops: Entity[]
  grip: Entity
}

export function makeDrinkView(parent: Entity, grip: Entity): DrinkView {
  const cup = { burger: createDrink(parent, 'burger'), energy: createDrink(parent, 'energy') }
  const drops = Array.from({ length: 7 }, () => part(parent, 0, .008, .014, .4, .5, paper))
  const view = { cup, drops, grip }
  poseDrinkView(view, null, 0)
  return view
}

function ease(t: number): number {
  const x = Math.max(0, Math.min(1, t))
  return x * x * (3 - 2 * x)
}

export function poseDrinkView(view: DrinkView, drink: PitDrink | null, age: number): void {
  showCup(view.cup.burger, drink === 'burger')
  showCup(view.cup.energy, drink === 'energy')
  const inHand = drink && age < PIT_DRINK_MS
  if (VisibilityComponent.getOrNull(view.grip)?.visible !== !!inHand) {
    VisibilityComponent.createOrReplace(view.grip, { visible: !!inHand })
  }
  if (inHand) {
    const cup = Transform.getMutable(view.cup[drink])
    const lift = ease(age / 230) * ease((PIT_DRINK_MS - age) / 190)
    const burger = drink === 'burger'
    const tip = ease((age - (burger ? 200 : 125)) / 170) * ease((PIT_DRINK_MS - 125 - age) / 130)
    const chomp = burger ? .018 * tip * Math.abs(Math.sin(age / 70)) : 0
    cup.position = burger ? Vector3.create(.3 - .26 * lift, -.34 + .3 * lift - chomp, .62 - .24 * lift + chomp)
      : Vector3.create(.43 * (1 - lift), -.37 + .4 * lift, .66 - .18 * lift)
    cup.rotation = burger ? Quaternion.fromEulerDegrees(-18 * tip - 10, 8 * (1 - lift), 10 * (1 - lift))
      : Quaternion.fromEulerDegrees(-106 * tip, 6 * (1 - lift), -9 * (1 - lift))
    const grip = Transform.getMutable(view.grip)
    const hold = burger ? Vector3.rotate(Vector3.create(.05, -.07, -.01), cup.rotation)
      : Vector3.create(.11, -.086, .035)
    grip.position = Vector3.add(cup.position, hold)
    grip.rotation = Quaternion.fromEulerDegrees(-29 + 27 * tip, -18, -18 - 24 * tip)
    grip.scale = Vector3.create(.88, .88, .88)
  }
  for (const [i, entity] of view.drops.entries()) {
    const fly = (age - (drink === 'burger' ? 330 : 310) - i * 24) / 155
    const splash = !!inHand && fly >= 0 && fly < 1
    if (VisibilityComponent.getOrNull(entity)?.visible !== splash) {
      VisibilityComponent.createOrReplace(entity, { visible: splash })
    }
    if (inHand && fly >= 0 && fly < 1) {
      const point = Transform.getMutable(entity)
      point.position = Vector3.create((i % 3 - 1) * .008, -.003 - .12 * fly, .396 - fly * .26)
      point.rotation = Quaternion.fromEulerDegrees(18 - fly * 38, 0, -8)
    }
  }
}
