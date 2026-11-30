import { Authenticator, type AuthChain } from 'npm:@dcl/crypto@3.9.0'

const FUNCTION_PATH = '/functions/v1/fight-night-leaderboard'
const WORLD = 'fightnight.dcl.eth'
const PAGE_SIZE = 6
const MAX_SIGNATURE_AGE_MS = 120_000
const readRpcMethods = new Set(['eth_call', 'eth_getCode', 'eth_blockNumber', 'eth_getBlockByNumber', 'eth_chainId', 'net_version'])
const provider = {
  async request(args: { method: string; params?: unknown[] }) {
    if (!readRpcMethods.has(args.method)) throw Error('Unsupported wallet verification method')
    const response = await fetch('https://rpc.decentraland.org', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: args.method, params: args.params ?? [] }),
      signal: AbortSignal.timeout(6_000)
    })
    const data = await response.json()
    if (!response.ok || data?.error) throw Error('Wallet verification RPC failed')
    return data.result
  }
}
const chainHeaders = Array.from({ length: 8 }, (_, i) => [
  `x-identity-auth-chain-${i}`, `x-identity-authchain-${i}`
]).flat()
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': ['content-type', 'x-identity-timestamp', 'x-identity-metadata', ...chainHeaders].join(', ')
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: cors })
}

function database(path: string, body?: object): Promise<Response> {
  const origin = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!origin || !key) throw Error('Database configuration unavailable')
  return fetch(`${origin}/rest/v1/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8_000)
  })
}

async function signedWallet(request: Request, path: string, body: string): Promise<string | null> {
  const rawMetadata = request.headers.get('x-identity-metadata')
  const rawTime = request.headers.get('x-identity-timestamp')
  const reject = (reason: string): null => {
    console.warn(`fight-night signature rejected: ${reason}`)
    return null
  }
  if (!rawMetadata || rawMetadata.length > 4096 || !rawTime || !/^\d{13}$/.test(rawTime)) return reject('headers')
  if (Math.abs(Date.now() - Number(rawTime)) > MAX_SIGNATURE_AGE_MS) return reject('timestamp')
  try {
    const metadata = JSON.parse(rawMetadata)
    if (metadata?.signer !== 'decentraland-kernel-scene') return reject('signer')
    if (metadata.isGuest === true) return reject('guest')
    if ((metadata.tld ?? 'org') !== 'org' || (metadata.network ?? 'mainnet') !== 'mainnet') return reject('network')
    const realms = [metadata.realm?.serverName, metadata.realmName].map(value => String(value ?? '').toLowerCase())
    if (!realms.includes(WORLD)) return reject('realm')

    if (metadata.hashPayload !== undefined) {
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body))
      const hashHex = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
      if (metadata.hashPayload !== hashHex) return reject('payload')
    }

    const chain: AuthChain = []
    for (let i = 0; i < 8; i++) {
      const link = request.headers.get(`x-identity-auth-chain-${i}`) ?? request.headers.get(`x-identity-authchain-${i}`)
      if (!link) break
      chain.push(JSON.parse(link))
    }
    if (chain.length < 3) return reject('chain')
    const signed = `${request.method.toLowerCase()}:${path.toLowerCase()}:${rawTime}:${rawMetadata}`
    const grant = { service: 'fight-night-leaderboard', operation: 'write', resource: WORLD }
    let checked = await Authenticator.authorizeSignature(signed, chain, provider, grant)
    if (!checked.ok && signed !== signed.toLowerCase()) {
      checked = await Authenticator.authorizeSignature(signed.toLowerCase(), chain, provider, grant)
    }
    const owner = Authenticator.ownerAddress(chain).toLowerCase()
    if (!checked.ok) return reject('signature')
    return /^0x[0-9a-f]{40}$/.test(owner) ? owner : reject('owner')
  } catch {
    return reject('parse')
  }
}

async function readPage(url: URL): Promise<Response> {
  const page = url.searchParams.get('page') ?? '0'
  if (!/^\d{1,7}$/.test(page)) return json({ error: 'Invalid page' }, 400)
  const query = new URLSearchParams({
    select: 'wallet,name,best_level,best_ms,first_win_attempts',
    best_level: 'gt.0',
    order: 'best_level.desc,best_ms.asc.nullslast,best_at.asc,wallet.asc',
    limit: String(PAGE_SIZE + 1),
    offset: String(Number(page) * PAGE_SIZE)
  })
  const response = await database(`fight_night_players?${query}`)
  if (!response.ok) throw Error(`Leaderboard read ${response.status}`)
  const entries = await response.json() as {
    wallet: string; name: string; best_level: number; best_ms: number | null; first_win_attempts: number | null
  }[]
  return json({
    rows: entries.slice(0, PAGE_SIZE).map(entry => ({
      name: entry.name.slice(0, 32),
      wallet: `${entry.wallet.slice(0, 6)}…${entry.wallet.slice(-4)}`,
      level: entry.best_level,
      ms: entry.best_ms,
      attempts: entry.first_win_attempts ?? 1
    })),
    hasNext: entries.length > PAGE_SIZE
  })
}

export async function handler(request: Request): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  const url = new URL(request.url)
  try {
    if (request.method === 'GET' && /\/fight-night-leaderboard\/?$/.test(url.pathname)) return await readPage(url)
    const operation = /\/fight-night-leaderboard\/(start|win|me)\/([0-9a-z]{8,16}-[0-9a-z]{12,16})$/.exec(url.pathname)
    if (request.method !== 'POST' || !operation) return json({ error: 'Not found' }, 404)
    const [, action, attemptId] = operation
    if (Number(request.headers.get('content-length')) > 512) return json({ error: 'Invalid body' }, 400)
    const body = await request.text()
    if (body.length > 512) return json({ error: 'Invalid body' }, 400)
    const wallet = await signedWallet(request, `${FUNCTION_PATH}/${action}/${attemptId}`, body)
    if (!wallet) return json({ error: 'Wallet-signed Fight Night request required' }, 401)
    const value = JSON.parse(body)
    const name = typeof value?.name === 'string' ? value.name.slice(0, 32) : ''
    const whole = (input: unknown, low: number, high: number): number | null =>
      typeof input === 'number' && Number.isInteger(input) && input >= low && input <= high ? input : null
    const response = await database('rpc/fight_night_record_bout', {
      p_wallet: wallet, p_attempt_id: attemptId, p_action: action, p_name: name,
      p_level: whole(value?.level, 1, 10), p_ms: whole(value?.ms, 1, 2_000_000)
    })
    if (!response.ok) throw Error(`Leaderboard write ${response.status}`)
    const result = await response.json() as { result?: string; level?: number; best?: number; best_ms?: number | null }
    if (result?.result !== 'recorded') return json({ error: 'Attempt is not registered' }, 409)
    return json({ saved: true, level: result.level ?? 1, best: result.best ?? 0, bestMs: result.best_ms ?? null })
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Leaderboard request failed')
    return json({ error: 'Leaderboard unavailable' }, 503)
  }
}

if (import.meta.main) Deno.serve(handler)
