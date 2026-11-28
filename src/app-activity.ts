type Point = { x: number; y: number; z: number }

export interface AppActivity {
  active?(): boolean
  travelBlockReason?: string
  leaveForTravel?(): void
  guardArrival?(point: Point): () => void
}

export type AppActivityId =
  | 'railway'
  | 'bubble-bash'
  | 'dance-choreography'
  | 'dance-pair'
  | 'pilgrim-completion'
  | 'punch-machine'
  | 'scrap-fight'
  | 'scrap-human'
  | 'seating'
  | 'traversal-flight'

const FINISH_FIRST = 'Finish your current activity before travelling.'
const activities = new Map<AppActivityId, AppActivity>()

export function registerAppActivity(id: AppActivityId, activity: AppActivity): void {
  activities.set(id, activity)
}

export function isAppActivityActive(id: AppActivityId): boolean {
  return activities.get(id)?.active?.() ?? false
}

export function appActivityTravelBlock(): string | null {
  let specific: string | null = null
  for (const activity of activities.values()) {
    if (!activity.active?.()) continue
    if (!activity.travelBlockReason) return FINISH_FIRST
    if (specific === null) specific = activity.travelBlockReason
  }
  return specific
}

export function leaveAppActivitiesForTravel(): void {
  for (const activity of activities.values()) activity.leaveForTravel?.()
}

export function guardAppActivitiesAtArrival(point: Point): () => void {
  const undos: Array<() => void> = []
  for (const activity of activities.values()) if (activity.guardArrival) undos.push(activity.guardArrival(point))
  return () => { for (const undo of undos) undo() }
}
