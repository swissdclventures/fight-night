import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..')
const out = mkdtempSync(join(tmpdir(), 'fight-night-rules-'))
await build({
  entryPoints: ['scrap-fight', 'pit-boss', 'pit-show', 'pit-queue', 'pit-audience'].map(name => join(root, `shared/${name}.ts`)),
  bundle: true, format: 'esm', platform: 'neutral', outdir: out, outExtension: { '.js': '.mjs' }, logLevel: 'silent'
})
const rules = await import(pathToFileURL(join(out, 'scrap-fight.mjs')).href)
const boss = await import(pathToFileURL(join(out, 'pit-boss.mjs')).href)
const show = await import(pathToFileURL(join(out, 'pit-show.mjs')).href)
const queue = await import(pathToFileURL(join(out, 'pit-queue.mjs')).href)
const fans = await import(pathToFileURL(join(out, 'pit-audience.mjs')).href)

const round = phase => boss.landlordTiming(phase)
const fresh = (phase = 0) => rules.emptyScrapFight(0, 5, round(phase), 0, 2)
const START = 2000
const NEAR = 2.2

function holdBlock(state, timing, fromMs, toMs) {
  let s = state
  const events = []
  for (let now = fromMs; now <= toMs; now += 50) {
    const ticked = rules.scrapFightTick(s, now, timing, 'both', NEAR, false, Infinity)
    s = ticked.state
    events.push(...ticked.events.map(event => ({ ...event, at: now })))
  }
  return { state: s, events }
}

test('the fight opens with a warned jab', () => {
  const state = fresh()
  assert.equal(state.startedAtMs, START)
  assert.deepEqual(rules.scrapNextSwing(state, START - 400, round(0)), { inMs: 400, kind: 'jab' })
})

test('the next swing is found from inside any beat', () => {
  const state = fresh()
  const timing = round(0)
  assert.deepEqual(rules.scrapNextSwing(state, START + 100, timing), { inMs: 620, kind: 'cross' })
  assert.deepEqual(rules.scrapNextSwing(state, START + 1830, timing), { inMs: 1490, kind: 'jab' })
  const cycle = rules.scrapPatternCycleMs(timing.pattern, timing.speed)
  assert.deepEqual(rules.scrapNextSwing(state, START + cycle - 200, timing), { inMs: 200, kind: 'jab' })
})

test('round one leaves an opening of at least one second', () => {
  const open = round(0).pattern.beats.find(beat => beat.kind === 'open')
  assert.ok(open.ms >= 1000)
})

test('every block opens the same counter window', () => {
  const timing = round(0)
  const early = holdBlock(fresh(), timing, 1000, START + 560)
  const blocked = early.events.find(event => event.kind === 'swing_blocked')
  assert.ok(blocked, 'the jab is blocked')
  assert.equal(blocked.perfect, false)
  assert.equal(early.state.counterUntilMs - blocked.at, rules.SCRAP_COUNTER_WINDOW_MS)

  const late = holdBlock(fresh(), timing, START + 300, START + 560)
  const perfect = late.events.find(event => event.kind === 'swing_blocked')
  assert.equal(perfect.perfect, true)
  assert.equal(late.state.counterUntilMs - perfect.at, rules.SCRAP_COUNTER_WINDOW_MS)
  assert.ok(rules.SCRAP_COUNTER_WINDOW_MS >= 1000)
})

test('a punch inside the counter window is a full hit', () => {
  const timing = round(0)
  const { state, events } = holdBlock(fresh(), timing, 1000, START + 560)
  const at = events.find(event => event.kind === 'swing_blocked').at
  const hit = rules.scrapFightPunch({ state, nowMs: at + 900, timing, charge: .8, align: 1, reachOk: true, move: 'cross' })
  assert.equal(hit.result, 'turbo')
  assert.equal(hit.counter, true)
})

test('a punch in the opening is always a full hit', () => {
  const timing = round(0)
  const openAt = START + 720 + 800 + 300 + 1500 + 720
  const state = { ...fresh(), lastTickAtMs: openAt }
  const hit = rules.scrapFightPunch({ state, nowMs: openAt + 600, timing, charge: .8, align: 1, reachOk: true, move: 'jab' })
  assert.equal(hit.result, 'turbo')
})

test('blocking through a one-two is not punished as turtling', () => {
  const timing = round(0)
  const { events } = holdBlock(fresh(), timing, START - 450, START + 720 + 600)
  assert.equal(events.filter(event => event.kind === 'swing_blocked').length, 2)
  assert.equal(events.some(event => event.kind === 'upper_tell'), false)
})

test('holding block with nothing coming is warned, then punished', () => {
  const timing = round(0)
  const { events } = holdBlock(fresh(), timing, START + 1300, START + 1300 + 3000)
  const tell = events.find(event => event.kind === 'upper_tell')
  assert.ok(tell, 'the uppercut is announced')
  assert.ok(tell.at - (START + 1300) >= rules.SCRAP_TURTLE_UPPER_AFTER_MS)
  assert.ok(tell.inMs >= 700)
  assert.ok(events.some(event => event.kind === 'upper_land'))
})

test('the landlord stays down for a fixed, generous count', () => {
  for (const phase of [0, 1, 2]) assert.equal(round(phase).knockdownCount, boss.LANDLORD_KNOCKDOWN_COUNT)
  const lengths = new Set()
  for (let seed = 1; seed < 40; seed += 1) {
    const state = { ...rules.emptyScrapFight(0, seed, round(0), 0, 2), theirHp: .1 }
    const hit = rules.scrapFightPunch({ state, nowMs: START + 4100, timing: round(0), charge: 1, align: 1, reachOk: true, move: 'cross' })
    assert.ok(hit.knockdown, 'the blow knocks him down')
    lengths.add(hit.knockdown.getUpAtMs - hit.knockdown.atMs)
  }
  assert.equal(lengths.size, 1)
  const [length] = lengths
  assert.ok(length - 1100 >= 4000, `finish window is ${length - 1100} ms`)
})

test('an ordinary block leaks little, so blocking is a safe default', () => {
  assert.ok(rules.SCRAP_DOUBLE_GUARD_CHIP_FRACTION <= .12)
  const timing = round(0)
  const { state, events } = holdBlock(fresh(), timing, 1000, START + 720 + 600)
  assert.equal(events.filter(event => event.kind === 'swing_blocked').length, 2)
  assert.ok(rules.SCRAP_FIGHT_YOUR_HP - state.yourHp <= .25, `two blocked punches cost ${rules.SCRAP_FIGHT_YOUR_HP - state.yourHp}`)
})

test('no single punch takes more than a fifth of the player', () => {
  for (const phase of [0, 1, 2]) {
    const timing = round(phase)
    const worst = Math.max(timing.jabDamage, timing.crossDamage, timing.heavyDamage ?? 0)
    assert.ok(worst <= rules.SCRAP_FIGHT_YOUR_HP / 5, `round ${phase + 1} hits for ${worst}`)
  }
})

test('every round has a written pattern to show the player', () => {
  for (const phase of [0, 1, 2]) assert.ok(round(phase).pattern.read.length > 20)
})

test('fight effects become spectator events', () => {
  const events = show.showEventsFrom([
    { kind: 'stance' }, { kind: 'npc_swing' }, { kind: 'dodged', how: 'perfect' }, { kind: 'dodged', how: 'block' },
    { kind: 'dodged' }, { kind: 'dodged', how: 'slip' }, { kind: 'hurt', heavy: true }, { kind: 'landed', tier: 'turbo' },
    { kind: 'landed', tier: 'close' }, { kind: 'combo', hits: 3 }, { kind: 'drank', drink: 'beer' }, { kind: 'enrage', phase: 2 },
    { kind: 'knockdown' }, { kind: 'ground_kick' }, { kind: 'ko' }, { kind: 'lost' }, { kind: 'timeout' }
  ])
  assert.deepEqual(events.map(event => event.k), [
    'bell', 'block', 'block', 'dodge', 'hurt', 'hit', 'hit', 'combo', 'drink', 'phase', 'down', 'kick', 'ko', 'lost', 'time'
  ])
  assert.equal(events[1].perfect, true)
  assert.equal(events[5].clean, true)
  assert.equal(events[6].clean, false)
})

test('a spectator only accepts well-formed events, once each, in order', () => {
  const raw = [
    { n: 3, e: { k: 'ko' } }, { n: 1, e: { k: 'block', perfect: true } }, { n: 1, e: { k: 'dodge' } },
    { n: 2, e: { k: 'block' } }, { n: -4, e: { k: 'ko' } }, { n: 5, e: { k: 'launch-missiles' } }, null, 'ko',
    { n: 4, e: { k: 'combo', hits: 9 } }
  ]
  const events = show.readShowEvents(raw)
  assert.deepEqual(events.map(event => event.n), [1, 3])
  assert.deepEqual(show.freshShowEvents(events, 1).map(event => event.e.k), ['ko'])
  assert.deepEqual(show.readShowEvents('nonsense'), [])
})

test('only recent events are resent, and never more than a handful', () => {
  const log = Array.from({ length: 40 }, (_, i) => ({ n: i + 1, at: i * 100, e: { k: 'dodge' } }))
  const sent = show.recentShowEvents(log, 3900)
  assert.ok(sent.length <= show.SHOW_KEEP)
  assert.ok(sent.every(event => 3900 - event.at <= show.SHOW_KEEP_MS))
  assert.equal(sent.at(-1).n, 40)
})

test('every event the audience needs has a call, and big calls are not overwritten', () => {
  for (const event of [{ k: 'down' }, { k: 'ko' }, { k: 'lost' }, { k: 'block', perfect: false }, { k: 'dodge' }]) {
    assert.ok(show.showCall(event, 'Ada'), event.k)
  }
  assert.match(show.showCall({ k: 'ko' }, 'Ada').text, /ADA BEAT THE LANDLORD/)
  const knockout = { ...show.showCall({ k: 'ko' }, 'Ada'), at: 1000 }
  assert.equal(show.showCallWins(show.showCall({ k: 'dodge' }, 'Ada'), knockout, 2000), false)
  assert.equal(show.showCallWins(show.showCall({ k: 'down' }, 'Ada'), knockout, 2000), true)
  assert.equal(show.showCallWins(show.showCall({ k: 'dodge' }, 'Ada'), knockout, 1000 + knockout.holdMs), true)
})

test('a win on the last second still gets its whole celebration', () => {
  const celebration = 15_500
  assert.ok(queue.ATTEMPT_MS >= queue.PIT_BOUT_MS + celebration + 2_000)
})

test('one visitor cannot spam the room', () => {
  let state = fans.emptyAudience()
  let accepted = 0
  for (let now = 0; now < 10_000; now += 100) {
    const result = fans.acceptReaction(state, '0xabc', 'cheer', now)
    state = result.state
    if (result.accepted) accepted += 1
    assert.equal(result.surge, null, 'one voice never makes a surge')
  }
  assert.ok(accepted <= Math.ceil(10_000 / fans.AUDIENCE_ACCEPT_MS))
})

test('two visitors cheering together make the crowd surge, then it rests', () => {
  let state = fans.emptyAudience()
  state = fans.acceptReaction(state, '0xa', 'cheer', 1000).state
  const second = fans.acceptReaction(state, '0xb', 'clap', 2000)
  assert.equal(second.surge, 'up')
  const third = fans.acceptReaction(second.state, '0xc', 'celebrate', 3000)
  assert.equal(third.surge, null)
  const later = fans.acceptReaction(third.state, '0xa', 'cheer', 3000 + fans.AUDIENCE_SURGE_REST_MS)
  assert.equal(later.surge, null, 'the earlier voices have faded')
})

test('boos and cheers do not add up to one surge', () => {
  let state = fans.emptyAudience()
  state = fans.acceptReaction(state, '0xa', 'cheer', 1000).state
  const boo = fans.acceptReaction(state, '0xb', 'boo', 1500)
  assert.equal(boo.surge, null)
  assert.equal(fans.acceptReaction(boo.state, '0xc', 'boo', 2000).surge, 'down')
})

test('audience messages are read strictly', () => {
  for (const kind of fans.AUDIENCE_KINDS) assert.equal(fans.readAudienceKind(kind), kind)
  for (const junk of ['CHEER', 'win', '', 7, null, undefined, { kind: 'cheer' }]) assert.equal(fans.readAudienceKind(junk), null)
  assert.equal(fans.audienceLine('ada lovelace the very long named', 'boo'), 'ADA LOVELACE THE V BOOS')
  assert.equal(fans.audienceCooldown(0, fans.AUDIENCE_COOLDOWN_MS), 0)
})

test('every attack the fighter throws reaches the audience with its move', () => {
  const events = show.showEventsFrom([
    { kind: 'attack', move: 'jab' }, { kind: 'attack', move: 'right_hook' }, { kind: 'attack', move: 'front_kick' },
    { kind: 'attack', move: 'combo' }
  ])
  assert.deepEqual(events, [
    { k: 'swing', move: 'jab' }, { k: 'swing', move: 'right_hook' }, { k: 'swing', move: 'front_kick' }, { k: 'swing', move: 'jab' }
  ])
  assert.deepEqual(show.readShowEvent({ k: 'swing', move: 'uppercut' }), { k: 'swing', move: 'uppercut' })
  assert.equal(show.readShowEvent({ k: 'swing', move: 'fireball' }), null)
  assert.equal(show.showCall({ k: 'swing', move: 'jab' }, 'Ada'), null)
})

test('the stand-in has a move for every attack and reaction', () => {
  for (const attack of show.FIGHTER_ATTACKS) assert.match(show.FIGHTER_MOVES[attack].path, /^emotes\/.+_emote\.glb$/)
  for (const move of ['block', 'dodge_left', 'dodge_right', 'hurt', 'hurt_heavy', 'finisher', 'collapse', 'victory']) {
    assert.ok(show.FIGHTER_MOVES[move].holdMs > 0, move)
  }
})

function emoteClip(file) {
  const bytes = readFileSync(join(root, file))
  const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8'))
  const animations = json.animations ?? []
  let seconds = 0
  let stepped = 0
  for (const animation of animations) {
    for (const sampler of animation.samplers) {
      seconds = Math.max(seconds, json.accessors[sampler.input].max?.[0] ?? 0)
      if (sampler.interpolation === 'STEP') stepped += 1
    }
  }
  return { count: animations.length, seconds, stepped }
}

test('every move of the stand-in has a real, valid emote file', () => {
  for (const [move, { path, holdMs }] of Object.entries(show.FIGHTER_MOVES)) {
    assert.ok(existsSync(join(root, path)), `${move}: ${path} is missing`)
    const clip = emoteClip(path)
    assert.equal(clip.count, 1, `${move}: Decentraland needs exactly one animation`)
    assert.equal(clip.stepped, 0, `${move}: stepped keys break once deployed`)
    assert.ok(holdMs <= clip.seconds * 1000 + 100, `${move}: held ${holdMs} ms, longer than its ${clip.seconds}s clip`)
  }
})

test('no move uses a clip that was looked at and rejected', () => {
  const rejected = ['scrap_front_kick_emote', 'scrap_uppercut_emote', 'hit_knockback_emote', 'defend_emote']
  for (const [move, { path }] of Object.entries(show.FIGHTER_MOVES)) {
    assert.ok(!rejected.some(name => path.includes(name)), `${move} uses ${path}`)
  }
})

test('dodges and the finisher reach the audience', () => {
  assert.deepEqual(show.showEventsFrom([{ kind: 'weave', dir: 'right' }, { kind: 'weave', dir: 'left' }, { kind: 'finisher' }]), [
    { k: 'weave', dir: 'right' }, { k: 'weave', dir: 'left' }, { k: 'finish' }
  ])
  assert.deepEqual(show.readShowEvent({ k: 'weave', dir: 'right' }), { k: 'weave', dir: 'right' })
  assert.equal(show.readShowEvent({ k: 'weave', dir: 'up' }), null)
})

test('no scene emote has stepped keys or more than one animation', () => {
  const files = readdirSync(join(root, 'emotes')).filter(name => name.endsWith('_emote.glb'))
  assert.ok(files.length > 40)
  for (const name of files) {
    const clip = emoteClip(`emotes/${name}`)
    assert.equal(clip.count, 1, `${name}: Decentraland needs exactly one animation`)
    assert.equal(clip.stepped, 0, `${name}: run python scripts/linearize-emotes.py`)
  }
})
