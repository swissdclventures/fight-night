export const PLOT_M = 112
export const CENTRE_X = 56
export const CENTRE_Z = 56
export const DECK_Y = 24
export const FIGHT_FLOOR_Y = DECK_Y + .014
export const DECK_RADIUS_M = 21
export const CIRCLE_RADIUS_M = 3.5

export function insideFightCircle(position: { x: number; y: number; z: number }): boolean {
  return Math.abs(position.y - DECK_Y) < 1.3 &&
    Math.hypot(position.x - CENTRE_X, position.z - CENTRE_Z) <= CIRCLE_RADIUS_M
}

export const SPAWN = { x: 56, y: DECK_Y + 0.3, z: 39 }
export const STREET = { x: SPAWN.x - 2.76, y: 8, truckZ: SPAWN.z - 16.3, halfWidth: 11, clearTopY: 14 }
export const BOSS_MARK = { x: CENTRE_X, y: DECK_Y, z: CENTRE_Z + 1.4 }
export const PLAYER_MARK = { x: CENTRE_X, y: DECK_Y, z: CENTRE_Z - 1.0 }

export const BOSS_NAME = 'THE LANDLORD'
export const BOSS_SCALE = 1.12
export const BOSS_CHEST_HEIGHT = 1.38 * BOSS_SCALE
export const BOSS_SKILL = 0.95
export const BOSS_INDEX = 9001
