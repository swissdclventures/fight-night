export const LANDLORD_BODY_RADIUS_M = .72
export const LANDLORD_ARRIVAL_GAP_M = 1.18

const EYE_CLEARANCE_M = .86

type GroundPoint = { x: number; z: number }

export function keepEyeOutsideLandlord(eye: GroundPoint, player: GroundPoint, landlord: GroundPoint): GroundPoint {
  const dx = player.x - landlord.x
  const dz = player.z - landlord.z
  const gap = Math.hypot(dx, dz)
  const x = gap > .001 ? dx / gap : 0
  const z = gap > .001 ? dz / gap : -1
  const clearance = (eye.x - landlord.x) * x + (eye.z - landlord.z) * z
  const retreat = Math.max(0, EYE_CLEARANCE_M - clearance)
  return { x: eye.x + x * retreat, z: eye.z + z * retreat }
}
