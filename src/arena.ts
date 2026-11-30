import {
  AudioSource,
  ColliderLayer,
  engine,
  type Entity,
  EnvironmentFog,
  GltfContainer,
  LightSource,
  Material,
  MeshCollider,
  MeshRenderer,
  ParticleSystem,
  Skybox,
  SkyboxTime,
  Sun,
  Transform
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { CENTRE_X, CENTRE_Z, DECK_RADIUS_M, DECK_Y, FIGHT_FLOOR_Y } from './layout'
import { nightDriveView } from './night-drive'
import { scrapPlatformKnown, scrapTouchControls } from './plugins/scrap-platform'
import { islandRocks, scatterLitter } from './arena-props'

const DECK_THICK_M = 1.6
let resortLighting = false
let heat = 0
let flareAt = -Infinity

export function setResortLighting(active: boolean): void {
  resortLighting = active
}

export function setArenaHeat(level: number): void {
  heat = Math.max(0, Math.min(3, level))
}

export function flareArena(): void {
  flareAt = Date.now()
}

const centre = (y: number): Vector3 => Vector3.create(CENTRE_X, y, CENTRE_Z)
const at = (dx: number, y: number, dz: number): Vector3 => Vector3.create(CENTRE_X + dx, y, CENTRE_Z + dz)

function deck(): void {
  const slab = engine.addEntity()
  Transform.create(slab, {
    position: centre(DECK_Y - DECK_THICK_M / 2),
    scale: Vector3.create(DECK_RADIUS_M * 2, DECK_THICK_M, DECK_RADIUS_M * 2)
  })
  MeshRenderer.setCylinder(slab, 0.5, 0.5)
  MeshCollider.setCylinder(slab, 0.5, 0.5, ColliderLayer.CL_PHYSICS)
  Material.setPbrMaterial(slab, {
    albedoColor: Color4.create(0.075, 0.075, 0.085, 1),
    roughness: 0.94,
    metallic: 0
  })
}

function arenaModel(src: string, y: number): Entity {
  const entity = engine.addEntity()
  Transform.create(entity, { position: centre(y) })
  GltfContainer.create(entity, {
    src,
    visibleMeshesCollisionMask: ColliderLayer.CL_NONE,
    invisibleMeshesCollisionMask: ColliderLayer.CL_NONE
  })
  return entity
}

let ground: Entity | null = null
let quakeCue: Entity | null = null
let quakeAt = 0
let quakeMs = 0
let quakeForce = 0

export function quakeIsland(force = 1): void {
  if (nightDriveView()) return
  const now = Date.now()
  const left = quakeAt ? quakeForce * Math.max(0, 1 - (now - quakeAt) / quakeMs) : 0
  quakeForce = Math.min(1.3, Math.max(left, force))
  quakeAt = now
  quakeMs = 420 + 300 * quakeForce
  flareAt = now
  if (quakeCue === null) {
    quakeCue = engine.addEntity()
    Transform.create(quakeCue)
  }
  AudioSource.createOrReplace(quakeCue, {
    audioClipUrl: 'sounds/pit/island-thud.mp3', playing: true, loop: false, global: true, currentTime: 0,
    volume: Math.min(1, .5 + .5 * force), pitch: 1.06 - .12 * Math.min(1, force)
  })
}

function tickQuake(): void {
  if (!quakeAt || ground === null) return
  const t = (Date.now() - quakeAt) / quakeMs
  const tf = Transform.getMutable(ground)
  if (t >= 1) {
    quakeAt = 0
    tf.position = centre(FIGHT_FLOOR_Y)
    tf.rotation = Quaternion.Identity()
    return
  }
  const power = quakeForce * (1 - t) * (1 - t)
  tf.position = centre(FIGHT_FLOOR_Y + Math.abs(Math.sin(t * Math.PI * 7)) * .04 * power)
  tf.rotation = Quaternion.fromEulerDegrees(Math.sin(t * 43) * .13 * power, 0, Math.cos(t * 37) * .13 * power)
}

const NIGHT_NEAR = .07
const NIGHT_FAR = .26

function nightAir(): void {
  const cricket = engine.addEntity()
  Transform.create(cricket)
  AudioSource.create(cricket, {
    audioClipUrl: 'sounds/pit/night-cricket.mp3', playing: true, loop: true, volume: NIGHT_NEAR, global: true
  })
  let playing = true
  let level = NIGHT_NEAR
  engine.addSystem(() => {
    const here = Transform.getOrNull(engine.PlayerEntity)?.position
    const away = here ? Math.hypot(here.x - CENTRE_X, here.z - CENTRE_Z) : 0
    const wanted = !nightDriveView()
    const next = Math.round((NIGHT_NEAR + (NIGHT_FAR - NIGHT_NEAR) * Math.max(0, Math.min(1, (away - 7) / 9))) * 100) / 100
    if (wanted === playing && next === level) return
    playing = wanted
    level = next
    const source = AudioSource.getMutable(cricket)
    source.playing = wanted
    source.volume = next
  })
}

function smoke(x: number, z: number): void {
  const plume = engine.addEntity()
  Transform.create(plume, { position: at(x, DECK_Y + 1.2, z) })
  ParticleSystem.create(plume, {
      active: true,
      rate: 5,
      maxParticles: 32,
      lifetime: 6,
      texture: { src: 'images/pit-smoke.png' },
      shape: ParticleSystem.Shape.Sphere({ radius: 0.15 }),
      initialVelocitySpeed: { start: 0.06, end: 0.16 },
      additionalForce: Vector3.create(0.34, 0.36, 0.12),
      initialSize: { start: 0.5, end: 0.72 },
      sizeOverTime: { start: 0.5, end: 3.0 },
      initialColor: {
        start: Color4.create(0.6, 0.58, 0.56, 0.30),
        end: Color4.create(0.48, 0.5, 0.55, 0.38)
      },
      colorOverTime: {
        start: Color4.create(1, 1, 1, 1),
        end: Color4.create(1, 1, 1, 0)
      },
      billboard: true,
      loop: true
  })
}

function islandMist(): void {
  const banks = [
    { x: -17, z: -10, width: 5, depth: 6 },
    { x: -13, z: 14, width: 4, depth: 7 },
    { x: 8, z: -17, width: 7, depth: 4 },
    { x: 14, z: 12, width: 5, depth: 6 }
  ]
  const wisps = [
    { x: -4.6, z: -2, width: 1.5, depth: 2.4 },
    { x: -5.3, z: 1.6, width: 1.8, depth: 3 }
  ]
  const addMist = (position: typeof banks[number], bank: boolean) => {
    const mist = engine.addEntity()
    Transform.create(mist, { position: at(position.x, DECK_Y + (bank ? -.72 : .16), position.z) })
    ParticleSystem.create(mist, {
      active: true, loop: true, prewarm: true,
      rate: bank ? .76 : .53,
      maxParticles: bank ? 12 : 9,
      lifetime: bank ? 15 : 14,
      shape: ParticleSystem.Shape.Box({ size: Vector3.create(position.width, .24, position.depth) }),
      texture: { src: 'images/pit-smoke.png' },
      initialVelocitySpeed: { start: 0, end: .09 },
      additionalForce: Vector3.create(bank ? .04 : .075, 0, .013),
      initialSize: bank ? { start: 4.2, end: 6.2 } : { start: 1.45, end: 2.05 },
      sizeOverTime: { start: .66, end: 1.55 },
      initialColor: {
        start: Color4.create(.48, .53, .60, bank ? .17 : .19),
        end: Color4.create(.59, .63, .69, bank ? .24 : .30)
      },
      colorOverTime: { start: Color4.White(), end: Color4.create(1, 1, 1, 0) },
      billboard: true
    })
  }
  for (const bank of banks) addMist(bank, true)
  for (const wisp of wisps) addMist(wisp, false)
  for (const [x, z] of [[-21, 3], [19, -7], [4, 16], [-5, -21], [15, 14], [-16, -15]] as const) {
    const cloud = engine.addEntity()
    Transform.create(cloud, { position: at(x, DECK_Y - 4.5, z) })
    ParticleSystem.create(cloud, {
      active: true, loop: true, prewarm: true, rate: .5, maxParticles: 8, lifetime: 18,
      shape: ParticleSystem.Shape.Box({ size: Vector3.create(9, 1.2, 9) }),
      texture: { src: 'images/pit-smoke.png' },
      initialVelocitySpeed: { start: 0, end: .05 },
      additionalForce: Vector3.create(.05, .01, .02),
      initialSize: { start: 7, end: 10 },
      sizeOverTime: { start: .8, end: 1.4 },
      initialColor: { start: Color4.create(.4, .46, .58, .16), end: Color4.create(.5, .55, .66, .22) },
      colorOverTime: { start: Color4.White(), end: Color4.create(1, 1, 1, 0) },
      billboard: true
    })
  }
}

let barrels = 0
const crackles: Entity[] = []
const PHONE_NIGHT_TIME_S = 81_000
const PHONE_FIRE_VOLUME = .3
const FIRE_VOLUME = .8

function barrel(dx: number, dz: number): void {
  const crackle = engine.addEntity()
  Transform.create(crackle, { position: at(dx, DECK_Y + 1, dz) })
  AudioSource.create(crackle, {
    audioClipUrl: 'sounds/pit/barrel-fire.mp3', playing: true, loop: true, global: false, volume: FIRE_VOLUME,
    currentTime: barrels++ * 2.1
  })
  crackles.push(crackle)
  const drum = engine.addEntity()
  Transform.create(drum, { position: at(dx, DECK_Y + 0.45, dz), scale: Vector3.create(0.62, 0.9, 0.62) })
  MeshRenderer.setCylinder(drum, 0.5, 0.5)
  MeshCollider.setCylinder(drum, 0.5, 0.5, ColliderLayer.CL_PHYSICS)
  Material.setPbrMaterial(drum, { albedoColor: Color4.create(0.16, 0.09, 0.06, 1), roughness: 0.85, metallic: 0.3 })

  const tongues = engine.addEntity()
  Transform.create(tongues, { position: at(dx, DECK_Y + 1.06, dz) })
  ParticleSystem.create(tongues, {
    active: true,
    rate: 36,
    maxParticles: 22,
    lifetime: 0.57,
    texture: { src: 'images/pit-flame.png' },
    shape: ParticleSystem.Shape.Cone({ radius: 0.16, angle: 15 }),
    gravity: -1.35,
    initialVelocitySpeed: { start: 0.3, end: 0.8 },
    initialSize: { start: 0.45, end: 0.74 },
    sizeOverTime: { start: 1, end: 0.65 },
    initialColor: { start: Color4.create(1, 0.9, 0.68, 0.7), end: Color4.create(1, 0.99, 0.87, 0.96) },
    colorOverTime: { start: Color4.White(), end: Color4.create(1, 0.27, 0.08, 0) },
    blendMode: 1,
    billboard: true,
    loop: true
  })
  const sparks = engine.addEntity()
  Transform.create(sparks, { position: at(dx, DECK_Y + 1.14, dz) })
  ParticleSystem.create(sparks, {
    active: true, rate: 5, maxParticles: 12, lifetime: 1.45,
    shape: ParticleSystem.Shape.Cone({ radius: 0.2, angle: 27 }),
    texture: { src: 'images/pit-smoke.png' },
    gravity: -0.35, initialVelocitySpeed: { start: 0.7, end: 1.7 },
    initialSize: { start: 0.032, end: 0.075 },
    colorOverTime: { start: Color4.create(1, 0.55, 0.17, 1), end: Color4.create(1, 0.24, 0.06, 0) },
    blendMode: 1, billboard: true, loop: true
  })
  smoke(dx, dz)
  const glow = engine.addEntity()
  Transform.create(glow, { position: at(dx, DECK_Y + 1.34, dz) })
  LightSource.create(glow, {
    type: LightSource.Type.Point({}),
    color: Color3.create(1, 0.68, 0.36),
    intensity: 85000,
    range: 15
  })
  let phase = dx + dz
  let elapsed = 0
  let burning = -1
  engine.addSystem(dt => {
    elapsed += dt
    if (elapsed < 0.09) return
    phase += elapsed
    elapsed = 0
    const flare = Math.max(0, 1 - (Date.now() - flareAt) / 1100)
    const wild = 1 + .55 * heat
    const fire = 79000 + wild * (6200 * Math.sin(phase * 7) + 5600 * Math.sin(phase * 12.7)) +
      heat * 7000 * Math.sin(phase * 23)
    LightSource.getMutable(glow).intensity = fire * (1 + .1 * heat + .9 * flare) * (resortLighting ? (dz < 0 ? .48 : .9) : 1)
    const level = Math.round(heat * 2 + (flare > .25 ? 8 : 0))
    if (level === burning) return
    burning = level
    const boost = heat * .5 + (flare > .25 ? 1.6 : 0)
    const flames = ParticleSystem.getMutable(tongues)
    flames.rate = 36 + 26 * boost
    flames.maxParticles = 22 + Math.round(22 * boost)
    flames.initialVelocitySpeed = { start: .3 + .35 * boost, end: .8 + .9 * boost }
    flames.initialSize = { start: .45 + .14 * boost, end: .74 + .3 * boost }
    const embers = ParticleSystem.getMutable(sparks)
    embers.rate = 5 + 30 * boost
    embers.maxParticles = 12 + Math.round(60 * boost)
    embers.initialVelocitySpeed = { start: .7 + .9 * boost, end: 1.7 + 2.2 * boost }
  })
}

function firelight(): void {
  barrel(-6.6, -3.0)
  barrel(5.8, -4.8)
  barrel(-4.2, 5.6)
  barrel(6.7, 3.8)
  const bounce = engine.addEntity()
  Transform.create(bounce, { position: at(-.9, DECK_Y + 3.7, -1.15) })
  LightSource.create(bounce, {
    type: LightSource.Type.Point({}),
    color: Color3.create(.86, .88, 1),
    intensity: 17_000,
    range: 8.2
  })
}

const MOON_INTENSITY = .16
const MOON_FILL = 95_000

function setOpenNight(): void {
  const color = (r: number, g: number, b: number) => ({ keys: [{ time: 0, color: Color4.create(r, g, b, 1) }] })
  SkyboxTime.createOrReplace(engine.RootEntity, { fixedTime: 0 })
  Skybox.createOrReplace(engine.RootEntity, {
    skyColors: {
      zenith: color(.010, .014, .032),
      horizon: color(.042, .052, .082),
      nadir: color(.012, .015, .025),
      rim: color(.05, .06, .09)
    },
    clouds: { color: color(.04, .046, .066), opacity: .28, speed: .008 },
    stars: { brightness: 10 }
  })
  Sun.createOrReplace(engine.RootEntity, {
    visible: false, intensity: MOON_INTENSITY, color: color(.55, .64, .9), direction: Vector3.create(.35, -1, .45)
  })
  EnvironmentFog.createOrReplace(engine.RootEntity, { color: color(.032, .042, .066), density: .0135 })
  const moon = engine.addEntity()
  Transform.create(moon, { position: at(1.5, DECK_Y + 16, -2) })
  LightSource.create(moon, { type: LightSource.Type.Point({}), color: Color3.create(.62, .72, 1), intensity: MOON_FILL, range: 46 })
}

function tunePhone(): void {
  if (!scrapPlatformKnown()) return
  engine.removeSystem(tunePhone)
  if (!scrapTouchControls()) return
  SkyboxTime.createOrReplace(engine.RootEntity, { fixedTime: PHONE_NIGHT_TIME_S })
  for (const crackle of crackles) {
    const source = AudioSource.getMutableOrNull(crackle)
    if (source) source.volume = PHONE_FIRE_VOLUME
  }
}

export function buildArena(): void {
  setOpenNight()
  engine.addSystem(tunePhone)
  deck()
  ground = arenaModel('models/arena/asphalt.glb', FIGHT_FLOOR_Y)
  engine.addSystem(tickQuake)
  nightAir()
  islandMist()
  firelight()
  scatterLitter()
  islandRocks(DECK_RADIUS_M, DECK_Y, DECK_THICK_M)
}
