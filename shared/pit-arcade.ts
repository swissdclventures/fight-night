import type { ScrapFightState } from './scrap-fight'

export const PIT_CHAIN_MS = 1_100
export const PIT_DRINK_MS = 1_020
export const PIT_SWALLOW_MS = 510
export const PIT_DRINKS = {
  burger: { label: 'Grab a burger', stat: 'Health', gain: 3 },
  energy: { label: 'Grab an energy drink', stat: 'Stamina', gain: 100 }
} as const

export type PitDrink = keyof typeof PIT_DRINKS

export const PIT_PICKUP_SOUNDS: Readonly<Record<PitDrink, { grab: string | null; consume: string }>> = {
  burger: { grab: null, consume: 'sounds/pit/eat-burger.mp3' },
  energy: { grab: 'sounds/pit/item-grab.mp3', consume: 'sounds/pit/drink-energy.mp3' }
}
export interface DrinkOffer {
  kind: PitDrink
  holder: number
}

export function sipPitDrink(state: ScrapFightState, kind: PitDrink): ScrapFightState {
  if (state.outcome !== 'pending') return state
  if (kind === 'burger') {
    const hp = Math.min(state.yourMaxHp, state.yourHp + PIT_DRINKS.burger.gain)
    return hp === state.yourHp ? state : { ...state, yourHp: hp }
  }
  const stamina = Math.min(state.yourMaxStamina, state.yourStamina + PIT_DRINKS.energy.gain)
  return stamina === state.yourStamina ? state : { ...state, yourStamina: stamina }
}
