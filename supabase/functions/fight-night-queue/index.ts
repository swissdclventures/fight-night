import { Authenticator, type AuthChain } from 'npm:@dcl/crypto@3.9.0'
import { parseQueueAction, readQueueRoom, syncQueueRoom } from './queue-room.js'

const FUNCTION_PATH = '/functions/v1/fight-night-queue/sync'
const RELAY_PATH = '/functions/v1/fight-night-queue/relay'
const RELAY_CHANNELS = new Set(['pit-queue/fight', 'pit-crowd/react'])
const RELAY_MAX_BODY = 12_000
const RELAY_READ_MS = 3_000
const RELAY_KEEP_MS = 20_000
const RELAY_READ_ROWS = 60
const WORLD = 'fightnight.dcl.eth'
const MAX_SIGNATURE_AGE_MS = 120_000
const MAX_BODY = 512
const WRITE_TRIES = 6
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

function database(path: string, method: 'GET' | 'PATCH' | 'POST' | 'DELETE', body?: object): Promise<Response> {
  const origin = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!origin || !key) throw Error('Database configuration unavailable')
  return fetch(`${origin}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json',
      ...(method === 'PATCH' ? { Prefer: 'return=representation' } : method === 'POST' || method === 'DELETE' ? { Prefer: 'return=minimal' } : {})
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(6_000)
  })
}

async function signedPlayer(request: Request, body: string, path = FUNCTION_PATH): Promise<string | null> {
  const rawMetadata = request.headers.get('x-identity-metadata')
  const rawTime = request.headers.get('x-identity-timestamp')
  if (!rawMetadata || rawMetadata.length > 4096 || !rawTime || !/^\d{13}$/.test(rawTime)) return null
  if (Math.abs(Date.now() - Number(rawTime)) > MAX_SIGNATURE_AGE_MS) return null
  try {
    const metadata = JSON.parse(rawMetadata)
    if (metadata?.signer !== 'decentraland-kernel-scene') return null
    if ((metadata.tld ?? 'org') !== 'org' || (metadata.network ?? 'mainnet') !== 'mainnet') return null
    const realms = [metadata.realm?.serverName, metadata.realmName].map(value => String(value ?? '').toLowerCase())
    if (!realms.includes(WORLD)) return null
    if (metadata.hashPayload !== undefined) {
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body))
      const hashHex = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
      if (metadata.hashPayload !== hashHex) return null
    }
    const chain: AuthChain = []
    for (let i = 0; i < 8; i++) {
      const link = request.headers.get(`x-identity-auth-chain-${i}`) ?? request.headers.get(`x-identity-authchain-${i}`)
      if (!link) break
      chain.push(JSON.parse(link))
    }
    if (chain.length < 3) return null
    const signed = `${request.method.toLowerCase()}:${path}:${rawTime}:${rawMetadata}`
    const grant = { service: 'fight-night-queue', operation: 'sync', resource: WORLD }
    let checked = await Authenticator.authorizeSignature(signed, chain, provider, grant)
    if (!checked.ok && signed !== signed.toLowerCase()) {
      checked = await Authenticator.authorizeSignature(signed.toLowerCase(), chain, provider, grant)
    }
    const owner = Authenticator.ownerAddress(chain).toLowerCase()
    return checked.ok && /^0x[0-9a-f]{40}$/.test(owner) ? owner : null
  } catch {
    return null
  }
}

async function sync(player: string, name: string, action: ReturnType<typeof parseQueueAction>): Promise<Response> {
  for (let attempt = 0; attempt < WRITE_TRIES; attempt += 1) {
    const read = await database('fight_night_queue?id=eq.1&select=room,version', 'GET')
    if (!read.ok) throw Error(`Queue read ${read.status}`)
    const [row] = await read.json() as { room: unknown; version: number }[]
    if (!row) throw Error('Queue row missing')
    const now = Date.now()
    const { room, changed } = syncQueueRoom(readQueueRoom(row.room), player, name, action, now)
    if (changed) {
      const write = await database(`fight_night_queue?id=eq.1&version=eq.${row.version}`, 'PATCH', {
        room, version: row.version + 1, updated_at: new Date(now).toISOString()
      })
      if (!write.ok) throw Error(`Queue write ${write.status}`)
      const written = await write.json() as unknown[]
      if (!written.length) continue
    }
    return json({ now, queue: room.queue })
  }
  return json({ error: 'Queue busy' }, 409)
}

async function relayWrite(request: Request): Promise<Response> {
  if (Number(request.headers.get('content-length')) > RELAY_MAX_BODY) return json({ error: 'Invalid body' }, 400)
  const body = await request.text()
  if (body.length > RELAY_MAX_BODY) return json({ error: 'Invalid body' }, 400)
  const player = await signedPlayer(request, body, RELAY_PATH)
  if (!player) return json({ error: 'Signed Fight Night request required' }, 401)
  const value = JSON.parse(body)
  const channel = String(value?.channel ?? '')
  if (!RELAY_CHANNELS.has(channel) || !value?.message || typeof value.message !== 'object') return json({ error: 'Invalid message' }, 400)
  const now = Date.now()
  const write = await database('fight_night_relay', 'POST', { channel, sender: player, message: value.message, at: now })
  if (!write.ok) throw Error(`Relay write ${write.status}`)
  if (Math.random() < .05) await database(`fight_night_relay?at=lt.${now - RELAY_KEEP_MS}`, 'DELETE')
  return json({ ok: true })
}

async function relayRead(url: URL): Promise<Response> {
  const after = url.searchParams.get('after') ?? '0'
  if (!/^\d{1,15}$/.test(after)) return json({ error: 'Invalid cursor' }, 400)
  const query = new URLSearchParams({
    select: 'id,channel,sender,message', id: `gt.${after}`, at: `gt.${Date.now() - RELAY_READ_MS}`,
    order: 'id.asc', limit: String(RELAY_READ_ROWS)
  })
  const read = await database(`fight_night_relay?${query}`, 'GET')
  if (!read.ok) throw Error(`Relay read ${read.status}`)
  return json({ rows: await read.json() })
}

export async function handler(request: Request): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  const url = new URL(request.url)
  try {
    if (/\/fight-night-queue\/relay\/?$/.test(url.pathname)) {
      if (request.method === 'GET') return await relayRead(url)
      if (request.method === 'POST') return await relayWrite(request)
      return json({ error: 'Not found' }, 404)
    }
    if (request.method !== 'POST' || !/\/fight-night-queue\/sync\/?$/.test(url.pathname)) return json({ error: 'Not found' }, 404)
    if (Number(request.headers.get('content-length')) > MAX_BODY) return json({ error: 'Invalid body' }, 400)
    const body = await request.text()
    if (body.length > MAX_BODY) return json({ error: 'Invalid body' }, 400)
    const player = await signedPlayer(request, body)
    if (!player) return json({ error: 'Signed Fight Night request required' }, 401)
    const value = JSON.parse(body)
    const name = String(value?.name ?? 'Visitor').replace(/[\p{C}]/gu, '').slice(0, 24) || 'Visitor'
    return await sync(player, name, value?.action ? parseQueueAction(value.action) : null)
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Queue request failed')
    return json({ error: 'Queue unavailable' }, 503)
  }
}

if (import.meta.main) Deno.serve(handler)
