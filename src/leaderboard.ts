import { engine, PlayerIdentityData, RealmInfo } from '@dcl/sdk/ecs'
import { signedFetch } from '~system/SignedFetch'

const ENDPOINT = 'https://data.swissverse.org/functions/v1/fight-night-leaderboard'
export const LEADERBOARD_PAGE_SIZE = 6

interface LeaderboardRow {
  name: string
  wallet: string
  attempts: number
}

interface LeaderboardPage {
  page: number
  state: 'loading' | 'ready' | 'unavailable'
  rows: LeaderboardRow[]
  hasNext: boolean
}

export interface LeaderboardAttempt {
  id: string
  wallet: string
  name: string
}

const pending: { attempt: LeaderboardAttempt; action: 'start' | 'win'; tries: number; nextAt: number }[] = []
let writing = false
let page: LeaderboardPage = { page: 0, state: 'loading', rows: [], hasNext: false }
let readVersion = 0

function wallet(): string | null {
  const realm = RealmInfo.getOrNull(engine.RootEntity)
  const identity = PlayerIdentityData.getOrNull(engine.PlayerEntity)
  const address = identity?.address?.toLowerCase()
  return realm && !realm.isPreview && identity?.isGuest !== true && address && /^0x[0-9a-f]{40}$/.test(address)
    ? address : null
}

export function recordLeaderboardStart(now: number, name: string): LeaderboardAttempt | null {
  const address = wallet()
  if (!address) return null
  const nonce = Math.random().toString(36).slice(2).padEnd(12, '0')
  const attempt = { id: `${now.toString(36)}-${nonce}`, wallet: address, name }
  pending.push({ attempt, action: 'start', tries: 0, nextAt: 0 })
  return attempt
}

export function recordLeaderboardWin(attempt: LeaderboardAttempt | null): void {
  if (attempt) pending.push({ attempt, action: 'win', tries: 0, nextAt: 0 })
}

export function tickLeaderboard(now: number): void {
  const event = pending[0]
  if (!event || writing || now < event.nextAt) return
  if (wallet() !== event.attempt.wallet) {
    pending.shift()
    return
  }
  writing = true
  const { id, name } = event.attempt
  void signedFetch({
    url: `${ENDPOINT}/${event.action}/${id}`,
    init: { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) }
  }).then(response => {
    if (response.status === 429 || response.status >= 500) throw Error(`status ${response.status}`)
    pending.shift()
    if (response.ok && event.action === 'win' && page.state === 'ready') loadLeaderboard(page.page)
    if (!response.ok) console.log(`[leaderboard] ${event.action} rejected (${response.status})`)
  }).catch(() => {
    event.tries += 1
    event.nextAt = Date.now() + Math.min(30_000, 1_000 * 2 ** event.tries)
  }).then(() => { writing = false })
}

function isRow(value: unknown): value is LeaderboardRow {
  if (!value || typeof value !== 'object') return false
  const row = value as Partial<LeaderboardRow>
  return typeof row.name === 'string' && row.name.length <= 32 &&
    typeof row.wallet === 'string' && /^0x[0-9a-f]{4}…[0-9a-f]{4}$/.test(row.wallet) &&
    Number.isSafeInteger(row.attempts) && row.attempts! > 0
}

export function loadLeaderboard(number = 0): void {
  const version = ++readVersion
  page = { page: number, state: 'loading', rows: [], hasNext: false }
  void fetch(`${ENDPOINT}?page=${number}`).then(async response => {
    if (!response.ok) throw Error(`status ${response.status}`)
    const data = await response.json() as Partial<LeaderboardPage>
    if (!Array.isArray(data.rows) || data.rows.length > LEADERBOARD_PAGE_SIZE || !data.rows.every(isRow) ||
        typeof data.hasNext !== 'boolean') throw Error('invalid leaderboard')
    if (version === readVersion) page = { page: number, state: 'ready', rows: data.rows, hasNext: data.hasNext }
  }).catch(() => {
    if (version === readVersion) page = { page: number, state: 'unavailable', rows: [], hasNext: false }
  })
}

export function leaderboardPage(): LeaderboardPage {
  return page
}
