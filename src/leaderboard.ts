import { engine, PlayerIdentityData, RealmInfo } from '@dcl/sdk/ecs'
import { signedFetch } from '~system/SignedFetch'
import { LANDLORD_LEVELS, landlordLevel } from '@shared/pit-boss'

const ENDPOINT = 'https://data.swissverse.org/functions/v1/fight-night-leaderboard'
export const LEADERBOARD_PAGE_SIZE = 6

interface LeaderboardRow {
  name: string
  wallet: string
  level: number
  ms: number | null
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

type Action = 'start' | 'win' | 'me'
const pending: { attempt: LeaderboardAttempt; action: Action; level?: number; ms?: number; tries: number; nextAt: number }[] = []
let writing = false
let page: LeaderboardPage = { page: 0, state: 'loading', rows: [], hasNext: false }
let readVersion = 0
let standing = { wallet: '', level: 1, best: 0 }
let sessionBest = 0
const WRITE_TIMEOUT_MS = 15_000

function wallet(): string | null {
  const realm = RealmInfo.getOrNull(engine.RootEntity)
  const identity = PlayerIdentityData.getOrNull(engine.PlayerEntity)
  const address = identity?.address?.toLowerCase()
  return realm && !realm.isPreview && identity?.isGuest !== true && address && /^0x[0-9a-f]{40}$/.test(address)
    ? address : null
}

function attemptFor(address: string, now: number, name: string): LeaderboardAttempt {
  const nonce = Math.random().toString(36).slice(2).padEnd(12, '0')
  return { id: `${now.toString(36)}-${nonce}`, wallet: address, name }
}

function serverStanding(): { level: number; best: number } {
  return standing.wallet && standing.wallet === wallet() ? standing : { level: 1, best: 0 }
}

export function playerLevel(): number {
  return Math.min(LANDLORD_LEVELS, Math.max(serverStanding().level, sessionBest + 1))
}

export function playerBestLevel(): number {
  return Math.max(serverStanding().best, sessionBest)
}

export function playerIsRanked(): boolean {
  return wallet() !== null
}

export function recordLeaderboardStart(now: number, name: string, level: number): LeaderboardAttempt | null {
  const address = wallet()
  if (!address) return null
  const attempt = attemptFor(address, now, name)
  pending.push({ attempt, action: 'start', level: landlordLevel(level).level, tries: 0, nextAt: 0 })
  return attempt
}

export function recordLeaderboardWin(attempt: LeaderboardAttempt | null, ms: number, level: number): void {
  sessionBest = Math.max(sessionBest, landlordLevel(level).level)
  if (attempt) pending.push({ attempt, action: 'win', ms: Math.max(1, Math.round(ms)), tries: 0, nextAt: 0 })
}

function readStanding(address: string, body: string | undefined): void {
  try {
    const data = JSON.parse(body ?? '') as { level?: unknown; best?: unknown }
    const level = Number(data.level)
    const best = Number(data.best)
    if (!Number.isInteger(level) || level < 1 || level > LANDLORD_LEVELS) return
    standing = { wallet: address, level, best: Number.isInteger(best) && best >= 0 && best <= LANDLORD_LEVELS ? best : 0 }
  } catch {
    return
  }
}

export function tickLeaderboard(now: number): void {
  const address = wallet()
  if (address && standing.wallet !== address && !pending.some(event => event.action === 'me' && event.attempt.wallet === address)) {
    standing = { wallet: '', level: 1, best: 0 }
    pending.unshift({ attempt: attemptFor(address, now, ''), action: 'me', tries: 0, nextAt: 0 })
  }
  const event = pending[0]
  if (!event || writing || now < event.nextAt) return
  if (address !== event.attempt.wallet) {
    pending.shift()
    return
  }
  writing = true
  const { id, name } = event.attempt
  const request = signedFetch({
    url: `${ENDPOINT}/${event.action}/${id}`,
    init: {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, level: event.level, ms: event.ms })
    }
  })
  const timeout = new Promise<never>((_, reject) => {
    const until = Date.now() + WRITE_TIMEOUT_MS
    const waiter = (): void => {
      if (Date.now() < until) return
      engine.removeSystem(waiter)
      reject(Error('timeout'))
    }
    engine.addSystem(waiter)
    void request.then(() => engine.removeSystem(waiter), () => engine.removeSystem(waiter))
  })
  void Promise.race([request, timeout]).then(response => {
    if (response.status === 429 || response.status >= 500) throw Error(`status ${response.status}`)
    pending.shift()
    if (response.ok) readStanding(event.attempt.wallet, response.body)
    else if (event.action === 'me') standing = { wallet: event.attempt.wallet, level: 1, best: 0 }
    if (response.ok && event.action === 'win' && page.state === 'ready') loadLeaderboard(page.page)
    if (!response.ok) console.log(`[leaderboard] ${event.action} rejected (${response.status})`)
  }).catch(() => {
    event.tries += 1
    event.nextAt = Date.now() + Math.min(30_000, 1_000 * 2 ** event.tries)
    if (event.action === 'me' && event.tries >= 4) {
      pending.shift()
      standing = { wallet: event.attempt.wallet, level: 1, best: 0 }
    }
  }).then(() => { writing = false })
}

function isRow(value: unknown): value is LeaderboardRow {
  if (!value || typeof value !== 'object') return false
  const row = value as Partial<LeaderboardRow>
  return typeof row.name === 'string' && row.name.length <= 32 &&
    typeof row.wallet === 'string' && /^0x[0-9a-f]{4}…[0-9a-f]{4}$/.test(row.wallet) &&
    Number.isSafeInteger(row.level) && row.level! >= 1 && row.level! <= LANDLORD_LEVELS &&
    (row.ms === null || (Number.isSafeInteger(row.ms) && row.ms! > 0))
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

export function levelTime(ms: number | null): string {
  if (ms === null) return '–'
  const seconds = Math.round(ms / 100) / 10
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${(seconds - minutes * 60).toFixed(1).padStart(4, '0')}`
}
