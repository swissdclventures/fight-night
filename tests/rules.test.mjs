import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { AVERAGE, manyBouts, NEWCOMER, SHARP, SLOPPY } from './bout-bot.mjs'

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..')
const out = mkdtempSync(join(tmpdir(), 'fight-night-rules-'))
await build({
  entryPoints: ['scrap-fight', 'pit-boss', 'pit-show', 'pit-queue', 'pit-audience', 'stand-in', 'pit-victory', 'pit-specials', 'npc-load', 'sound-channel', 'queue-room'].map(name => join(root, `shared/${name}.ts`)),
  bundle: true, format: 'esm', platform: 'neutral', outdir: out, outExtension: { '.js': '.mjs' }, logLevel: 'silent'
})
const rules = await import(pathToFileURL(join(out, 'scrap-fight.mjs')).href)
const boss = await import(pathToFileURL(join(out, 'pit-boss.mjs')).href)
const show = await import(pathToFileURL(join(out, 'pit-show.mjs')).href)
const queue = await import(pathToFileURL(join(out, 'pit-queue.mjs')).href)
const fans = await import(pathToFileURL(join(out, 'pit-audience.mjs')).href)
const standIn = await import(pathToFileURL(join(out, 'stand-in.mjs')).href)
const victory = await import(pathToFileURL(join(out, 'pit-victory.mjs')).href)
const specials = await import(pathToFileURL(join(out, 'pit-specials.mjs')).href)
const npcLoad = await import(pathToFileURL(join(out, 'npc-load.mjs')).href)
const channels = await import(pathToFileURL(join(out, 'sound-channel.mjs')).href)
const room = await import(pathToFileURL(join(out, 'queue-room.mjs')).href)
const { bundleQueueRoom } = await import(pathToFileURL(join(root, 'scripts/bundle-queue-room.mjs')).href)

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
    { kind: 'landed', tier: 'close' }, { kind: 'combo', hits: 3 }, { kind: 'drank', drink: 'burger' }, { kind: 'enrage', phase: 2 },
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
    assert.equal(clip.stepped, 0, `${move}: needs linear keys`)
    assert.ok(holdMs <= clip.seconds * 1000 + 100, `${move}: held ${holdMs} ms, longer than its ${clip.seconds}s clip`)
  }
})

test('no move uses a retired clip', () => {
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

test('every scene emote is a single linear animation', () => {
  const files = readdirSync(join(root, 'emotes')).filter(name => name.endsWith('_emote.glb'))
  assert.ok(files.length > 40)
  for (const name of files) {
    const clip = emoteClip(`emotes/${name}`)
    assert.equal(clip.count, 1, `${name}: Decentraland needs exactly one animation`)
    assert.equal(clip.stepped, 0, `${name}: needs linear keys`)
  }
})

test('the stand-in is never rebuilt while its look stays the same', () => {
  const bare = { body: 'body', skin: undefined, hair: undefined, eyes: undefined, wearables: [] }
  const key = standIn.standInKey(bare)
  for (let now = 0; now <= 60_000; now += 33) assert.equal(standIn.standInNeedsDress(key, 0, standIn.standInKey(bare), now), false)
  const sameClothes = { ...bare, wearables: ['b', 'a'] }
  assert.equal(standIn.standInKey(sameClothes), standIn.standInKey({ ...bare, wearables: ['a', 'b'] }))
})

test('a changed look dresses the stand-in once', () => {
  const bare = { body: 'body', skin: undefined, hair: undefined, eyes: undefined, wearables: [] }
  const full = { body: 'body', skin: { r: .5, g: .4, b: .3 }, hair: undefined, eyes: undefined, wearables: ['hat'] }
  let worn = standIn.standInKey(bare)
  let dressedAt = 0
  let dresses = 0
  for (let now = 33; now <= 20_000; now += 33) {
    const key = standIn.standInKey(now < 500 ? bare : full)
    if (!standIn.standInNeedsDress(worn, dressedAt, key, now)) continue
    worn = key
    dressedAt = now
    dresses += 1
  }
  assert.equal(dresses, 1)
  assert.ok(dressedAt >= standIn.STAND_IN_REDRESS_MS)
})

test('the stand-in swap waits a moment', () => {
  assert.equal(standIn.standInCoversFighter(1000, 1000), false)
  assert.equal(standIn.standInCoversFighter(1000, 1000 + standIn.STAND_IN_SWAP_MS - 1), false)
  assert.equal(standIn.standInCoversFighter(1000, 1000 + standIn.STAND_IN_SWAP_MS), true)
  assert.equal(standIn.standInGone(0, 99_999), false)
  assert.equal(standIn.standInGone(5000, 5000 + standIn.STAND_IN_LOST_MS - 1), false)
  assert.equal(standIn.standInGone(5000, 5000 + standIn.STAND_IN_LOST_MS), true)
})

test('only game files ship', () => {
  const ignored = readFileSync(join(root, '.dclignore'), 'utf8').split(/\r?\n/).map(line => line.trim())
  for (const entry of ['_private', 'scripts', 'tests', 'supabase', '*.md', '*.ts']) assert.ok(ignored.includes(entry), entry)
})

test('scene avatars use address-shaped ids', () => {
  const ids = new Set()
  for (let index = 0; index < 300; index += 1) {
    const id = standIn.npcAvatarId(`the-pit-spectator-${index}`)
    assert.match(id, /^0x[0-9a-f]{40}$/)
    ids.add(id)
  }
  assert.equal(ids.size, 300)
  assert.equal(standIn.npcAvatarId('fight-night-fighter'), standIn.npcAvatarId('fight-night-fighter'))
})

test('the warm-up plays every move once, slowly, then ends', () => {
  const seen = []
  let ended = 0
  for (let now = 0; now <= 60_000; now += 100) {
    const step = standIn.warmUpStep(0, now, 14)
    if (step === 'done') ended ||= now
    else if (step !== null && seen[seen.length - 1] !== step) seen.push(step)
  }
  assert.deepEqual(seen, Array.from({ length: 14 }, (_, i) => i))
  assert.ok(ended >= standIn.WARM_UP_FIRST_MS + 14 * standIn.WARM_UP_STEP_MS)
})

test('the win chant lights RENT, IS, PAID in order, twice, after the fanfare', () => {
  assert.equal(victory.chantBeat(victory.VICTORY_CHANT_MS - 1), null)
  assert.equal(victory.chantBeat(victory.VICTORY_DURATION_MS), null)
  assert.ok(victory.VICTORY_FANFARE_MS < victory.VICTORY_CHANT_MS, 'the fanfare comes first')
  let rounds = 0
  let last = 0
  let punched = false
  for (let age = victory.VICTORY_CHANT_MS; age < victory.VICTORY_DURATION_MS; age += 10) {
    const beat = victory.chantBeat(age)
    if (!beat) continue
    assert.ok(beat.lit >= 0 && beat.lit <= 3 && beat.punch >= 0 && beat.punch <= 1)
    if (beat.punch > 0) {
      assert.equal(beat.lit, 3, 'only PAID lands the punch')
      punched = true
    }
    if (beat.lit < last) assert.equal(beat.lit, 1, 'a new round starts on RENT')
    if (beat.lit === 3 && last !== 3) rounds += 1
    last = beat.lit
  }
  assert.equal(rounds, 2)
  assert.ok(punched)
  assert.ok(victory.VICTORY_CHANT_MS + victory.VICTORY_CHANT_CLIP_MS <= victory.VICTORY_DURATION_MS, 'the chant is short')
  assert.ok(victory.VICTORY_MUSIC_UNDER_CHANT <= victory.VICTORY_MUSIC_LEVEL / 2, 'the music ducks under the chant')
  assert.deepEqual([...victory.CHANT_WORDS], ['RENT', 'IS', 'PAID!'])
})

test('every sound and image the scene names exists', () => {
  const sources = []
  const walk = dir => {
    for (const name of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, name.name)
      if (name.isDirectory()) walk(path)
      else if (/\.tsx?$/.test(name.name)) sources.push(readFileSync(path, 'utf8'))
    }
  }
  walk(join(root, 'src'))
  walk(join(root, 'shared'))
  const named = new Set(sources.join(' ').match(/(?:sounds|images)\/[a-z0-9/_-]+\.(?:mp3|wav|png|jpg)/g))
  assert.ok(named.size > 10)
  named.delete('sounds/scrap/bed.wav')
  for (const path of named) assert.ok(existsSync(join(root, path)), `${path} is named in the code but is not in the folder`)
})

test('level 1 is the gentle first fight', () => {
  const first = boss.landlordTiming(0, 1)
  assert.deepEqual([first.speed, first.theirHp, first.knockdownCount], [1, 12, 7])
  for (const [got, want] of [[first.jabDamage, .42], [first.crossDamage, .72], [first.heavyDamage, 1.02]]) {
    assert.ok(Math.abs(got - want) < 1e-9, `${got} != ${want}`)
  }
  assert.deepEqual(boss.landlordBars(1), { first: 12, back: 9, last: 2 })
  assert.deepEqual(boss.landlordTiming(0), boss.landlordTiming(0, 1))
  for (const odd of [0, -3, NaN, undefined]) assert.equal(boss.landlordLevel(odd).level, 1)
  assert.equal(boss.landlordLevel(99).level, boss.LANDLORD_LEVELS)
})

test('every level is harder than the one before, on every dial', () => {
  assert.equal(boss.LANDLORD_LEVELS, 10)
  for (let level = 2; level <= boss.LANDLORD_LEVELS; level += 1) {
    const [easier, harder] = [boss.landlordLevel(level - 1), boss.landlordLevel(level)]
    assert.ok(harder.pace < easier.pace && harder.damage > easier.damage && harder.health > easier.health, `level ${level}`)
    assert.ok(harder.count <= easier.count && harder.count >= 4, `level ${level} count`)
    assert.ok(boss.landlordBars(level).first >= boss.landlordBars(level - 1).first)
    assert.ok(boss.landlordBars(level).back >= boss.landlordBars(level - 1).back)
    for (const phase of [0, 1, 2]) {
      assert.ok(boss.landlordTiming(phase, level).heavyDamage > boss.landlordTiming(phase, level - 1).heavyDamage)
      assert.equal(boss.landlordTiming(phase, level).pattern, boss.landlordTiming(phase, 1).pattern)
    }
  }
  assert.ok(boss.landlordTiming(2, 10).heavyDamage < rules.SCRAP_FIGHT_YOUR_HP / 2, 'one big hit never takes half your health')
})

test('a fighter who blocks and dodges everything beats every level in time', () => {
  let last = 0
  for (let level = 1; level <= boss.LANDLORD_LEVELS; level += 1) {
    const sharp = manyBouts(rules, boss, level, SHARP, 8)
    assert.equal(sharp.winRate, 1, `level ${level} must be beatable`)
    assert.ok(sharp.seconds < 120, `level ${level} takes ${sharp.seconds}s, the clock is 180s`)
    assert.ok(sharp.seconds >= last - 4, `level ${level} should not be quicker than level ${level - 1}`)
    last = sharp.seconds
  }
})

test('the ladder climbs: an average fighter starts safe and ends on a coin flip', () => {
  const first = manyBouts(rules, boss, 1, AVERAGE, 40)
  const middle = manyBouts(rules, boss, 5, AVERAGE, 40)
  const top = manyBouts(rules, boss, 10, AVERAGE, 40)
  assert.ok(first.winRate >= .9, `level 1: ${first.winRate}`)
  assert.ok(middle.winRate >= .6 && middle.winRate <= first.winRate, `level 5: ${middle.winRate}`)
  assert.ok(top.winRate >= .2 && top.winRate <= .8, `level 10: ${top.winRate}`)
  assert.ok(top.hpLeft < first.hpLeft)
  assert.ok(manyBouts(rules, boss, 1, SLOPPY, 40).winRate >= .4)
  assert.ok(manyBouts(rules, boss, 10, SLOPPY, 40).winRate <= .1)
})

test('the board ranks by highest level, then fastest time, and the server sets the level', () => {
  const sql = readFileSync(join(root, 'supabase/migrations/20261128190000_fight_night_levels.sql'), 'utf8')
  const edge = readFileSync(join(root, 'supabase/functions/fight-night-leaderboard/index.ts'), 'utf8')
  assert.match(edge, /order: 'best_level\.desc,best_ms\.asc\.nullslast,best_at\.asc,wallet\.asc'/)
  assert.match(sql, /least\(greatest\(coalesce\(p_level, 1\), 1\), allowed\)/, 'a client cannot start above its next level')
  assert.match(sql, /allowed := least\(10, player\.best_level \+ 1\)/)
  assert.match(sql, /p_ms <= gap_ms \+ 5000/, 'a claimed time cannot be shorter than the server saw')
  assert.match(sql, /gap_ms < 20000/)
})

test('watchers see the fighter at punching distance, never pulled across the ring', () => {
  for (const gap of [1.3, 1.8, 2.12, 2.55, 2.7]) assert.equal(Math.round(standIn.standInShownGap(gap) * 100) / 100, standIn.STAND_IN_REACH_M, `gap ${gap}`)
  assert.equal(standIn.standInShownGap(.9), .9)
  assert.equal(standIn.standInShownGap(4.5), 4.5)
  assert.equal(standIn.standInShownGap(9), 9)
  let last = 0
  for (let gap = .2; gap <= 6; gap += .05) {
    const shown = standIn.standInShownGap(gap)
    assert.ok(shown >= last - 1e-9 && shown <= gap + 1e-9, `gap ${gap}`)
    last = shown
  }
  assert.equal(standIn.standInLunge(-1, 400), 0)
  assert.equal(standIn.standInLunge(400, 400), 0)
  assert.ok(Math.abs(standIn.standInLunge(200, 400) - standIn.STAND_IN_LUNGE_M) < 1e-9)
})

test('every move the Landlord is told to play exists in his model, and his waiting set is lively', () => {
  const file = readFileSync(join(root, 'models/boss/landlord.glb'))
  const model = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString('utf8'))
  const inModel = new Set(model.animations.map(animation => animation.name))
  const source = readFileSync(join(root, 'src/boss.ts'), 'utf8')
  const named = [...source.matchAll(/clip: '([a-z_0-9]+)'/g)].map(match => match[1])
  assert.ok(named.length > 20)
  for (const clip of named) assert.ok(inModel.has(clip), `${clip} is not an animation of the Landlord`)
  const waiting = source.slice(source.indexOf('const LOBBY_GESTURES'), source.indexOf('const QUIET_GESTURES'))
  const waitingClips = [...waiting.matchAll(/clip: '([a-z_0-9]+)'/g)].map(match => match[1])
  assert.ok(waitingClips.length >= 12, 'he needs a dozen different waiting moves')
  for (const still of ['lobby_scan', 'lobby_sway', 'lobby_chest']) assert.ok(!waitingClips.includes(still), `${still} is a near-standing move`)
  assert.match(source, /const GLOATS: readonly/)
})

test('the heavy and the kick are worth their cost, and the Landlord hits no harder for it', () => {
  const state = () => ({ ...fresh(), counterUntilMs: 0 })
  const land = move => rules.scrapFightPunch({ state: { ...state(), counterUntilMs: START + 5000 }, nowMs: START + 100, timing: round(0), charge: .8, align: 1, reachOk: true, move }).damage
  const punch = land('cross')
  assert.ok(Math.abs(land('uppercut') / punch - 1.5) < 1e-9, 'heavy is 150% of a punch')
  assert.ok(Math.abs(land('front_kick') / punch - 1.35) < 1e-9, 'kick is 135% of a punch')
  assert.equal(rules.SCRAP_TURTLE_UPPER_DAMAGE, 1.18)
  const source = readFileSync(join(root, 'shared/scrap-fight.ts'), 'utf8')
  assert.ok(!/timing\.(jab|cross|heavy)Damage \* scrapMove\(/.test(source), 'his damage never reads the strength of your moves')
})

test('the win is told in slams, one at a time, inside the celebration', () => {
  let last = -1
  const seen = []
  for (let age = 0; age <= victory.VICTORY_DURATION_MS; age += 20) {
    const slam = victory.victorySlam(age)
    if (!slam) continue
    assert.ok(age >= victory.VICTORY_KO_MS, 'no slam over the knockout')
    assert.ok(slam.alpha >= 0 && slam.alpha <= 1 && slam.scale >= 1 && slam.scale <= 2.3)
    if (slam.index !== last) {
      assert.ok(slam.scale > 1.6, 'every line lands big')
      seen.push(slam.key)
      last = slam.index
    }
  }
  assert.deepEqual(seen, ['title', 'level', 'time', 'hits', 'next'])
  const final = victory.VICTORY_SLAMS[victory.VICTORY_SLAMS.length - 1]
  assert.ok(final.at + final.hold <= victory.VICTORY_DURATION_MS)
  assert.equal(victory.slamCurve(700, 1700).scale, 1)
})

test('the win and game-over screens use slam text only', () => {
  const fightUi = readFileSync(join(root, 'src/plugins/scrap-fight-ui.tsx'), 'utf8')
  const view = fightUi.slice(fightUi.indexOf('function victoryView('), fightUi.indexOf('export function ScrapFightRoot('))
  assert.ok(view.length > 400)
  assert.ok(!/panelBg|GREEN|UI\.warn/.test(view), 'the win screen is slams only')
  for (const name of ['src/chant-banner.tsx', 'src/slam-text.tsx']) {
    const source = readFileSync(join(root, name), 'utf8')
    assert.ok(!/panelBg|FIGHT_FONT|1, \.84, \.3/.test(source), name)
  }
})

test('he takes a jab, a cross, a kick and a countered heavy in four different ways', () => {
  const land = (move, counter) => rules.scrapFightPunch({
    state: { ...fresh(), counterUntilMs: counter ? START + 5000 : 0 }, nowMs: START + 100,
    timing: { ...round(0), pattern: { id: 'boss', read: '', beats: [{ kind: 'open', ms: 4000 }] } },
    charge: .8, align: 1, reachOk: true, move
  }).damage
  assert.equal(boss.landlordHitReaction(land('jab', false)), 'light')
  assert.equal(boss.landlordHitReaction(land('cross', false)), 'medium')
  assert.equal(boss.landlordHitReaction(land('front_kick', false)), 'heavy')
  assert.equal(boss.landlordHitReaction(land('uppercut', true)), 'huge')
  const source = readFileSync(join(root, 'src/boss.ts'), 'utf8')
  const reaction = source.slice(source.indexOf("if (fx.kind === 'landed')"), source.indexOf("if (show.breatherAt) continue"))
  assert.equal(reaction.split("play('hurt')").length - 1, 1, 'the full knockback is kept for the biggest hits only')
  for (const clip of ['guard_slip_left', 'idle_hurt', 'dizzy']) assert.ok(reaction.includes(clip), clip)
})

test('stepping back never turns the camera away, and there is no look-around control', () => {
  const fight = readFileSync(join(root, 'src/plugins/scrap-fight.ts'), 'utf8')
  const tick = fight.slice(fight.indexOf('function tickBreakaway('), fight.indexOf('export function scrapBossPhase('))
  assert.ok(!/IA_BACKWARD|retreatMovingUntil/.test(tick), 'no break-away from walking backward')
  assert.match(tick, /BREAKAWAY_GAP_M/)
  assert.ok(!/IA_ACTION_5, PointerEventType\.PET_DOWN\)\) scrapUiBreakaway\(\)/.test(fight), 'no look-around key')
  assert.ok(!readFileSync(join(root, 'src/plugins/scrap-fight-ui.tsx'), 'utf8').includes('LOOK AROUND'), 'no look-around button')
  assert.match(fight, /cameraTarget: Vector3\.create\(him\.x/)
})

test('a knockout is a show for him: the fighter and every watcher start the same one', () => {
  assert.match(readFileSync(join(root, 'src/bout.ts'), 'utf8'), /fx\.kind === 'lost'\)\) startDefeatShow\(\)/)
  assert.match(readFileSync(join(root, 'src/ringside-show.ts'), 'utf8'), /startDefeatShow\(\)/)
  const show = readFileSync(join(root, 'src/defeat-fx.ts'), 'utf8')
  for (const part of ['crowd-jeer.mp3', 'hurt-heavy.wav', 'wildCrowd(', 'stormRing(', 'quakeIsland(']) assert.ok(show.includes(part), part)
})

test('every font the scene names ships with its licence', () => {
  const kit = readFileSync(join(root, 'src/ui-kit.ts'), 'utf8')
  const fonts = [...kit.matchAll(/'(fonts\/[a-z0-9-]+\.ttf)'/g)].map(match => match[1])
  assert.deepEqual(fonts, ['fonts/anton-regular.ttf'])
  for (const font of fonts) {
    const file = readFileSync(join(root, font))
    assert.equal(file.readUInt32BE(0), 0x00010000, `${font} is not a TrueType file`)
  }
  for (const licence of ['fonts/OFL-anton.txt']) {
    assert.match(readFileSync(join(root, licence), 'utf8'), /SIL Open Font License, Version 1\.1/)
  }
  const slam = readFileSync(join(root, 'src/slam-text.tsx'), 'utf8')
  assert.match(slam, /fontSrc: DISPLAY_FONT/)
})

test('every screen speaks one type and one palette', () => {
  const kit = readFileSync(join(root, 'src/ui-kit.ts'), 'utf8')
  assert.match(kit, /export const FIGHT_FONT = 'fonts\/anton-regular\.ttf'/)
  assert.match(kit, /const dark = color\.r < DARK_BELOW && color\.g < DARK_BELOW && color\.b < DARK_BELOW/, 'dark panels are not drawn')
  const label = readFileSync(join(root, 'src/fight-label.tsx'), 'utf8')
  assert.match(label, /INK\.r, INK\.g, INK\.b/, 'every label carries an ink shadow')
  const screens = ['src/ui.tsx', 'src/leaderboard-ui.tsx', 'src/pickup-ui.tsx', 'src/plugins/scrap-fight-ui.tsx', 'src/plugins/scrap-hud-kit.tsx']
  for (const name of screens) {
    const source = readFileSync(join(root, name), 'utf8')
    assert.ok(/FightLabel as Label/.test(source), `${name} must use the shared label`)
    assert.ok(!/alegreya|font="serif"\s*\/>|Color4\.create\(\.45, 1, \.55|Color4\.create\(0\.35, 1, 0\.48/.test(source), `${name} carries an old colour or font`)
  }
  const bars = readFileSync(join(root, 'shared/scrap-bar.ts'), 'utf8')
  assert.ok(!/g: 1,/.test(bars), 'no green bar')
  assert.ok(!existsSync(join(root, 'fonts/alegreya-italic.ttf')))
})

test('the big swing is blocked by holding block: a small chip, then a counter', () => {
  const timing = round(1)
  let state = fresh(1)
  let blocked = null
  for (let now = START; now < START + 20_000 && !blocked; now += 50) {
    const ticked = rules.scrapFightTick(state, now, timing, 'both', NEAR, false, Infinity)
    state = ticked.state
    blocked = ticked.events.find(event => event.kind === 'heavy_blocked') ?? null
    if (blocked) {
      assert.ok(state.counterUntilMs > now, 'a blocked big swing opens the counter window')
    }
    assert.ok(!ticked.events.some(event => event.kind === 'heavy_land'), 'a held block never eats the big swing')
  }
  assert.ok(blocked, 'the big swing was thrown and blocked')
  assert.ok(blocked.damage <= timing.heavyDamage * .25 + 1e-9)
})

test('a newcomer who never dodges wins the first two levels', () => {
  assert.ok(manyBouts(rules, boss, 1, NEWCOMER, 40).winRate >= .95, 'level 1')
  assert.ok(manyBouts(rules, boss, 2, NEWCOMER, 40).winRate >= .85, 'level 2')
  assert.ok(manyBouts(rules, boss, 4, NEWCOMER, 40).winRate < manyBouts(rules, boss, 2, NEWCOMER, 40).winRate, 'it climbs')
})

test('desktop and touch offer the same four fighting actions, no dodge and no hooks', () => {
  const controls = readFileSync(join(root, 'shared/scrap-controls.ts'), 'utf8')
  const ui = readFileSync(join(root, 'src/plugins/scrap-fight-ui.tsx'), 'utf8')
  const fight = readFileSync(join(root, 'src/plugins/scrap-fight.ts'), 'utf8')
  assert.match(controls, /SCRAP_DODGE_ENABLED = false/)
  assert.match(controls, /SCRAP_HOOKS_ENABLED = false/)
  const hints = controls.slice(controls.indexOf('SCRAP_CONTROL_HINTS'), controls.indexOf('];', controls.indexOf('SCRAP_CONTROL_HINTS')))
  for (const label of ['PUNCH', 'BLOCK', 'HEAVY', 'KICK']) assert.ok(hints.includes(`"${label}"`), label)
  for (const gone of ['DODGE', 'HOOK']) assert.ok(!hints.includes(gone), gone)
  assert.ok(!/touchButton\('t-dodge'/.test(ui.replace(/SCRAP_DODGE_ENABLED \? touchButton\('t-dodge'/, '')), 'touch dodge only behind the switch')
  assert.ok(ui.includes('SCRAP_HOOKS_ENABLED ? ('), 'touch hooks only behind the switch')
  assert.ok(fight.includes('if (!SCRAP_DODGE_ENABLED || !enabled || !fight || !dodge) return;'))
  assert.ok(!/DODGE  ·  A or D|TAP DODGE|TAP A OR D/.test(ui + fight), 'no prompt asks for a dodge')
  assert.ok(!ui.includes('HIS PATTERN'), 'no long pattern text during the fight')
})

test('the health pickup is a burger everywhere, with its own model, icon and bite', () => {
  for (const file of ['models/scrap/burger.glb', 'images/pickup-burger.png', 'sounds/pit/eat-burger.mp3']) {
    assert.ok(existsSync(join(root, file)), file)
  }
  const sources = []
  const walk = dir => {
    for (const name of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, name.name)
      if (name.isDirectory()) walk(path)
      else if (/\.(ts|tsx)$/.test(name.name)) sources.push(readFileSync(path, 'utf8'))
    }
  }
  walk(join(root, 'src'))
  walk(join(root, 'shared'))
  assert.ok(!sources.some(source => /beer/i.test(source)), 'the health pickup is called a burger')
  for (const gone of ['models/scrap/beer-cup.glb', 'images/pickup-beer.png', 'sounds/pit/drink-beer.mp3']) {
    assert.ok(!existsSync(join(root, gone)), gone)
  }
})

test('the impact marker stays hidden', () => {
  const fight = readFileSync(join(root, 'src/plugins/scrap-fight.ts'), 'utf8')
  const paint = fight.slice(fight.indexOf('function paintImpact'), fight.indexOf('function', fight.indexOf('function paintImpact') + 10))
  assert.ok(paint.includes('if (impactTf) impactTf.scale = HIDDEN;'), 'hidden every frame')
  assert.ok(!/impactTf\.scale = Vector3\.create/.test(fight), 'never scaled up')
})

test('ground impacts and pickups throw particles, never flat discs', () => {
  const wave = readFileSync(join(root, 'src/shockwave.ts'), 'utf8')
  assert.ok(wave.includes('ParticleSystem.create'), 'ground impacts are dust')
  assert.ok(!/MeshRenderer|Material\./.test(wave), 'no mesh in ground impacts')
  const drinks = readFileSync(join(root, 'src/pit-drinks.ts'), 'utf8')
  assert.ok(drinks.includes('ParticleSystem.create'), 'fizz and crumbs are particles')
  assert.ok(!/drops/.test(drinks), 'no thrown mesh drops')
  const sources = []
  const walk = dir => {
    for (const name of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, name.name)
      if (name.isDirectory()) walk(path)
      else if (/\.tsx?$/.test(name.name)) sources.push([path, readFileSync(path, 'utf8')])
    }
  }
  walk(join(root, 'src'))
  for (const [path, source] of sources) {
    if (path.endsWith('shockwave.ts')) continue
    assert.ok(!/DECK_Y \+ 0?\.0\d[^\n]*\n[^\n]*setCylinder/.test(source), `${path} draws a disc on the floor`)
  }
})

test('a landed hit shows the points it took where the punch lands, then fades', () => {
  const fight = readFileSync(join(root, 'src/plugins/scrap-fight.ts'), 'utf8')
  assert.ok(fight.includes('showHitPop(swung.damage, punched.kind, turbo);'))
  assert.ok(fight.includes('showHitPop(1, "ground", true);'))
  assert.match(fight, /return `-\$\{Math\.max\(1, Math\.round\(damage \* 10\)\)\}`/)
  assert.ok(fight.includes('if (dmgTf) dmgTf.scale = HIDDEN;'), 'no number floating in the world')
  const ui = readFileSync(join(root, 'src/plugins/scrap-fight-ui.tsx'), 'utf8')
  assert.ok(ui.includes("images/hit-glow.png") && ui.includes('{hitPopView(nowMs, touch)}'))
  assert.ok(existsSync(join(root, 'images/hit-glow.png')))
})

test('the knockout is a show: a long fall, a quake on landing, groans, then the celebration', () => {
  const boss = readFileSync(join(root, 'src/boss.ts'), 'utf8')
  assert.ok(boss.includes("startFinalFall(nowMs)"))
  assert.match(boss, /FINAL_FALL_CLIP = 'death_b'/)
  assert.ok(boss.includes('if (tickFinalFall(nowMs)) return'), 'nothing else poses him during the final fall')
  assert.ok(victory.VICTORY_KO_MS >= 4000, 'the knockout shot lasts long enough to watch him fall and suffer')
  for (const slam of victory.VICTORY_SLAMS) assert.ok(slam.at >= victory.VICTORY_KO_MS)
})

test('fight sounds stay readable: no chest thumps in his fight taunts, spoken crowd lines rest', () => {
  const boss = readFileSync(join(root, 'src/boss.ts'), 'utf8')
  assert.ok(boss.includes('playClip(taunt.clip, false, true)'), 'fight taunts play quietly')
  const crowd = readFileSync(join(root, 'src/crowd.ts'), 'utf8')
  assert.ok(!/chat: \[[^\]]*lobby-taunt/.test(crowd), 'spoken lines are not ambient chatter')
  assert.match(crowd, /SPOKEN_REST_S = \d{2}/)
})

test('the lift gate has its own sound when it closes', () => {
  const drive = readFileSync(join(root, 'src/night-drive.ts'), 'utf8')
  assert.ok(existsSync(join(root, 'sounds/intro/lift-gate.mp3')))
  assert.ok(drive.includes('if (crossed(LIFT_CLOSE_AT)) play(stage.doors[1], liftGate'))
  const cut = drive.slice(drive.indexOf('if (previous < CUT_AT && active.time >= CUT_AT)'), drive.indexOf('active.time = CUT_TO'))
  assert.ok(!cut.includes('doorShut'), 'no truck door inside the lift')
})

test('the lobby puts each key on its own button and the phone hides its native buttons in a fight', () => {
  const ui = readFileSync(join(root, 'src/ui.tsx'), 'utf8')
  assert.ok(!ui.includes('CLICK OR PRESS E'), 'no loose key line between two buttons')
  assert.ok(ui.includes('`${named} · ${FIGHT_KEY}`') && ui.includes('`LEAVE · ${LEAVE_KEY}`'))
  assert.ok(!ui.includes('HIDE CHAT'))
  const phone = readFileSync(join(root, 'src/phone-controls.ts'), 'utf8')
  assert.ok(phone.includes('TouchScreenControls.hideAll()') && phone.includes('TouchScreenControls.showDefault()'))
  const bout = readFileSync(join(root, 'src/bout.ts'), 'utf8')
  assert.ok(bout.includes('setPhoneFightControls(session !== null)'))
})

test('each pickup has its own sounds: the burger never fizzes', () => {
  const arcade = readFileSync(join(root, 'shared/pit-arcade.ts'), 'utf8')
  assert.match(arcade, /burger: \{ grab: null, consume: 'sounds\/pit\/eat-burger\.mp3' \}/)
  const fight = readFileSync(join(root, 'src/plugins/scrap-fight.ts'), 'utf8')
  assert.ok(!fight.includes('sounds/pit/item-grab.mp3') && !fight.includes('sounds/pit/drink-energy.mp3'), 'pickup sounds come from the one table')
})

test('your damage shows in one fixed spot, red when it lands, grey when blocked', () => {
  const fight = readFileSync(join(root, 'src/plugins/scrap-fight.ts'), 'utf8')
  for (const call of ['showHurtPop(ev.damage, false);', 'showHurtPop(ev.chip, true);', 'showHurtPop(ev.damage, true);']) {
    assert.ok(fight.includes(call), call)
  }
  const ui = readFileSync(join(root, 'src/plugins/scrap-fight-ui.tsx'), 'utf8')
  assert.ok(ui.includes('{hurtPopView(nowMs, touch, width)}'), 'anchored under your own bars')
})

test('the win has its own fanfare and the friend comes over', () => {
  assert.ok(existsSync(join(root, 'sounds/pit/victory-fanfare.mp3')))
  const fx = readFileSync(join(root, 'src/victory-fx.ts'), 'utf8')
  assert.ok(fx.includes("playCue('fanfare', 'sounds/pit/victory-fanfare.mp3'"))
  const drive = readFileSync(join(root, 'src/night-drive.ts'), 'utf8')
  assert.ok(drive.includes('Tween.setMove(friend, Transform.get(friend).position, target, FRIEND_RUN_MS'))
})

test('three special moves, each with its own way out', () => {
  const boss = { x: 0, z: 0 }
  const you = { x: 0, z: 2.1 }
  const slam = specials.planSpecial('slam', 0, 1, boss, you)
  assert.ok(specials.specialHits(slam, you), 'close to him when he slams')
  assert.ok(!specials.specialHits(slam, { x: 0, z: 2.1 + specials.SLAM_RADIUS_M + .5 }), 'stepped back')
  const charge = specials.planSpecial('charge', 0, 1, boss, you)
  assert.ok(specials.specialHits(charge, you), 'standing in his line')
  assert.ok(!specials.specialHits(charge, { x: 1.4, z: 2.1 }), 'stepped aside')
  const leap = specials.planSpecial('leap', 0, 1, boss, you)
  assert.ok(specials.specialHits(leap, you), 'still on the mark')
  assert.ok(!specials.specialHits(leap, { x: 2.2, z: 2.1 }), 'off the mark')
  for (const plan of [slam, charge, leap]) {
    assert.ok(plan.warnAt <= plan.impactAt - 900, `${plan.kind} warns early enough`)
    assert.ok(plan.endAt > plan.impactAt)
  }
})

test('specials get quicker with the level but never one-shot a healthy fighter at level 1', () => {
  for (const kind of specials.BOSS_SPECIALS) {
    assert.ok(specials.specialWarnMs(kind, 10) < specials.specialWarnMs(kind, 1))
    assert.ok(specials.specialDamage(kind, boss.landlordLevel(1).damage) < rules.SCRAP_FIGHT_YOUR_HP / 4)
  }
  assert.ok(specials.specialGapMs(10) < specials.specialGapMs(1))
  let previous = null
  for (let seed = 0; seed < 30; seed += 1) {
    const kind = specials.nextSpecial(previous, seed)
    assert.notEqual(kind, previous)
    previous = kind
  }
  const fight = readFileSync(join(root, 'src/plugins/scrap-fight.ts'), 'utf8')
  assert.ok(fight.includes('const specialLive = tickSpecial(input.nowMs, npc);'))
  const ui = readFileSync(join(root, 'src/plugins/scrap-fight-ui.tsx'), 'utf8')
  assert.ok(ui.includes('scrapSpecialCall(nowMs)'))
})

test('the island reads at night: a cool fill, a living crowd and litter that never blocks anyone', () => {
  const arena = readFileSync(join(root, 'src/arena.ts'), 'utf8')
  assert.match(arena, /const MOON_FILL = \d/)
  assert.ok(!/Sun\.createOrReplace\(engine\.RootEntity, \{ visible: false, intensity: 0 \}\)/.test(arena), 'the moon is not switched off')
  const crowd = readFileSync(join(root, 'src/crowd.ts'), 'utf8')
  const people = (crowd.slice(crowd.indexOf('const places = ['), crowd.indexOf('] as const', crowd.indexOf('const places = ['))).match(/\[-?[\d.]+,-?[\d.]+\]/g) ?? []).length
  assert.ok(people >= 30, `${people} spectators`)
  assert.ok(crowd.includes('feminine ? pick(womenHair, 5) : pick(menHair, 7)'), 'everyone has hair')
  const props = readFileSync(join(root, 'src/arena-props.ts'), 'utf8')
  assert.ok(!props.includes('MeshCollider'), 'litter has no collision')
})

test('the drive starts with the driver seated, keeps its length, and the island rocks stay inside the scene', () => {
  const drive = readFileSync(join(root, 'src/night-drive.ts'), 'utf8')
  assert.ok(drive.includes('(seatFileLoaded(stage) || waited >= SEAT_FILE_WAIT_MS)'), 'the sitting pose is loaded before it is cued')
  assert.ok(drive.includes('AssetLoad.create(seatLoad, { assets: [SIT, WALK] })'))
  assert.match(drive, /const MAX_SEAT_WAIT_MS = 1[0-5]_000/)
  assert.match(drive, /const FINISH_AT = 34\.3/)
  const props = readFileSync(join(root, 'src/arena-props.ts'), 'utf8')
  assert.ok(props.includes('if (!insideScene(x, z, reach)) return'))
  assert.ok(!props.includes('MeshCollider'))
})

test('people are only filmed once their look has had time to load', () => {
  const look = npcLoad.npcLookKey('body', ['b', 'a'])
  assert.equal(look, npcLoad.npcLookKey('body', ['a', 'b']))
  assert.equal(npcLoad.npcReadyAt(1_000, 1_000), 1_000 + npcLoad.NPC_COLD_LOAD_MS)
  assert.equal(npcLoad.npcReadyAt(60_000, 1_000), 60_000 + npcLoad.NPC_WARM_LOAD_MS)
  assert.ok(npcLoad.NPC_COLD_LOAD_MS >= 6_000)
  const sources = []
  const walk = dir => {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      const rel = `${dir}/${entry.name}`
      if (entry.isDirectory()) walk(rel)
      else if (/\.tsx?$/.test(entry.name)) sources.push(rel)
    }
  }
  walk('src')
  walk('shared')
  const makers = sources.filter(rel => /AvatarShape\.(create|createOrReplace)\(/.test(readFileSync(join(root, rel), 'utf8')))
  assert.deepEqual(makers, ['src/npc-avatar.ts'])
  const drive = readFileSync(join(root, 'src/night-drive.ts'), 'utf8')
  assert.ok(drive.includes('npcAvatarReady(stage.friend, now)'), 'the drive waits for its driver')
  assert.ok(/startNightDrive\(\): void \{\s+void loadNightDriveEmotes\(\)\s+prepareDriver\(\)/.test(drive), 'the driver is dressed when the scene starts')
  assert.ok(drive.includes("stageFriend(stage, 'fight-night-friend-walk', liftFriend, -23)"))
  assert.ok(drive.includes("stageFriend(stage, 'fight-night-friend-arena', arenaEntry, 12)"))
})

test('music, crowd and effects each have their own switch', () => {
  assert.equal(channels.soundChannel('sounds/pit/victory-music.mp3'), 'music')
  assert.equal(channels.soundChannel('sounds/pit/crowd-roar-1.mp3'), 'crowd')
  assert.equal(channels.soundChannel('sounds/pit/lobby-taunt-1.mp3'), 'crowd')
  assert.equal(channels.soundChannel('sounds/intro/friend.mp3'), 'voice')
  for (const clip of ['sounds/pit/barrel-fire.mp3', 'sounds/pit/heavy-0.wav', 'sounds/scrap/punch-light.wav', 'sounds/intro/truck-motor.wav']) {
    assert.equal(channels.soundChannel(clip), 'effects', clip)
  }
  const ui = readFileSync(join(root, 'src/ui.tsx'), 'utf8')
  for (const channel of ['crowd', 'music', 'effects']) assert.ok(ui.includes(`toggleSound('${channel}')`), channel)
  const sound = readFileSync(join(root, 'src/fight-night-sound.ts'), 'utf8')
  assert.ok(sound.includes('engine.addSystem(gateEffects, EFFECTS_GATE_PRIORITY)'))
  assert.match(sound, /const EFFECTS_GATE_PRIORITY = 0\b/)
})

test('a win is scored by the anthem alone and the barrels only crackle', () => {
  assert.ok(!existsSync(join(root, 'sounds/scrap/victory.wav')))
  const fight = readFileSync(join(root, 'src/plugins/scrap-fight.ts'), 'utf8')
  assert.ok(!fight.includes('victory.wav'))
  const arena = readFileSync(join(root, 'src/arena.ts'), 'utf8')
  assert.match(arena, /const FIRE_VOLUME = 0?\.[0-8]\b/)
})

test('a win ends with the drive away: the boss stays down in the arena shot and the song is music', () => {
  const drive = readFileSync(join(root, 'src/night-drive.ts'), 'utf8')
  const arenaEnd = Number(drive.match(/const OUT_ARENA_END = ([\d.]+)/)[1])
  const arenaHold = Number(drive.match(/export const DRIVE_AWAY_ARENA_MS = ([\d_]+)/)[1].replace(/_/g, ''))
  assert.ok(arenaHold >= arenaEnd * 1000 + 500, 'the fight ends only after the camera has left the arena')
  assert.ok(existsSync(join(root, drive.match(/export const DRIVE_SONG = '([^']+)'/)[1])))
  assert.ok(existsSync(join(root, 'emotes/fn_sprint_emote.glb')))
  assert.match(drive, /const chaseEye = point\(ROAD_X \+ [\d.]+, ROAD_Y \+ [\d.]+, TRUCK_Z - [0-7](\.\d+)?\)/, 'cameras stay inside the scene')
  assert.ok(drive.includes('engine.addSystem(tickDeparture, DEPARTURE_PRIORITY)'), 'the drive away holds the camera after the fight code runs')
  assert.equal(channels.soundChannel('sounds/pit/drive-away-song.mp3'), 'music')
  const bout = readFileSync(join(root, 'src/bout.ts'), 'utf8')
  assert.ok(bout.includes('prepareDriveAway()'))
  assert.ok(bout.includes('startDriveAway(scrapBossLevel())'))
  const ui = readFileSync(join(root, 'src/ui.tsx'), 'utf8')
  assert.ok(ui.includes("chooseAfterDriveAway('fight')") && ui.includes("chooseAfterDriveAway('pit')"))
  assert.ok(ui.includes('if (consumeDriveAwayFight()) nextFightUntil = now + NEXT_FIGHT_WAIT_MS'))
})

test('the crowd dresses after the driver, the song sets the length of the ending and the road fits the world', () => {
  assert.ok(npcLoad.backgroundMayDress(0, 0, true))
  assert.ok(!npcLoad.backgroundMayDress(1_000, 0, false))
  assert.ok(npcLoad.backgroundMayDress(npcLoad.BACKGROUND_WAIT_MAX_MS, 0, false))
  const crowd = readFileSync(join(root, 'src/crowd.ts'), 'utf8')
  assert.ok(crowd.includes('createBackgroundNpcAvatar(entity, {'), 'spectators are background people')
  const drive = readFileSync(join(root, 'src/night-drive.ts'), 'utf8')
  assert.ok(/!holdDriverSeat\(active, Date\.now\(\)\)\) return\s+openBackgroundAvatars\(\)/.test(drive), 'the crowd dresses once the drive rolls')
  assert.ok(Number(drive.match(/const DRIVER_IN_WORLD_MS = ([\d_]+)/)[1].replace(/_/g, '')) >= 4_000)
  const songMs = Number(drive.match(/export const DRIVE_SONG_MS = ([\d_]+)/)[1].replace(/_/g, ''))
  const songBytes = readFileSync(join(root, 'sounds/pit/drive-away-song.mp3')).length
  assert.ok(Math.abs(songBytes * 8 / 160 - songMs) < 1_500, `song ${songBytes * 8 / 160} ms vs ${songMs} ms`)
  const loop = Number(drive.match(/const ROAD_LOOP_LENGTH = (\d+)/)[1])
  const start = Number(drive.match(/const ROAD_LOOP_START = (\d+)/)[1])
  const parcels = JSON.parse(readFileSync(join(root, 'scene.json'), 'utf8')).scene.parcels
  const layout = readFileSync(join(root, 'src/layout.ts'), 'utf8')
  assert.ok(layout.includes('export const STREET = { x: SPAWN.x - 2.76, y: 8, truckZ: SPAWN.z - 16.3'), 'the lift stands under the arrival point')
  for (const column of [2, 3]) {
    const north = Math.max(...parcels.filter(p => p.startsWith(`${column},`)).map(p => Number(p.split(',')[1])))
    assert.ok(start + loop <= (north + 1) * 16, 'the road ends inside the world')
  }
  assert.match(drive, /const SWERVE_M = 3\b/, 'the truck swerves past the building')
  assert.ok(drive.includes('truck.position.x = ROAD_X - SWERVE_M * ease(travel / SWERVE_RUN_M)'))
  const props = readFileSync(join(root, 'src/arena-props.ts'), 'utf8')
  assert.ok(props.includes('overStreet ? deckY - thickness - .4 - STREET.clearTopY'), 'hanging rocks stay above the street')
  const ui = readFileSync(join(root, 'src/ui.tsx'), 'utf8')
  assert.ok(/key="arrival-card" uiTransform=\{\{\s+positionType: 'absolute', position: \{ top: 0, left: 0 \}, width: '100%', height: '100%'/.test(ui), 'the arrival card fills the screen')
})

test('the queue lives on the data server: one fighter, the rest wait, and a silent player drops out', async () => {
  let r = room.emptyQueueRoom()
  r = room.syncQueueRoom(r, 'a', 'Ann', { kind: 'join' }, 1_000).room
  r = room.syncQueueRoom(r, 'b', 'Bo', { kind: 'join' }, 1_200).room
  r = room.syncQueueRoom(r, 'c', 'Cy', { kind: 'join' }, 1_400).room
  assert.equal(r.queue.active.id, 'a')
  assert.ok(r.queue.active.fighting)
  assert.deepEqual(r.queue.waiting.map(guest => guest.id), ['b', 'c'])
  const quiet = room.syncQueueRoom(r, 'b', 'Bo', null, 1_500)
  assert.equal(quiet.changed, false, 'a fresh poll writes nothing')
  r = room.syncQueueRoom(r, 'b', 'Bo', null, 1_000 + room.QUEUE_PEER_MS + 50).room
  r = room.syncQueueRoom(r, 'c', 'Cy', null, 1_000 + room.QUEUE_PEER_MS + 60).room
  assert.notEqual(r.queue.active?.id, 'a', 'the fighter who went silent loses the ring')
  assert.equal(room.parseQueueAction({ kind: 'start', turn: 1, used: 0 }).kind, 'start')
  assert.equal(room.parseQueueAction({ kind: 'end', turn: 1, used: 1, outcome: 'nope' }), null)
  const fresh = await bundleQueueRoom()
  assert.equal(readFileSync(join(root, 'supabase/functions/fight-night-queue/queue-room.js'), 'utf8'), fresh,
    'the server runs the same queue rules as the game: run node scripts/bundle-queue-room.mjs')
  const fn = readFileSync(join(root, 'supabase/functions/fight-night-queue/index.ts'), 'utf8')
  const client = readFileSync(join(root, 'src/queue.ts'), 'utf8')
  const path = fn.match(/const FUNCTION_PATH = '([^']+)'/)[1]
  assert.ok(client.includes(`const SERVER = 'https://data.swissverse.org${path}'`), 'the game calls the path the server signs')
  assert.ok(client.includes('pollServer(now)') && client.includes('if (serverMode(now)) {'), 'the server queue comes first')
  assert.ok(client.includes('if (host === local && isQueueReady() && state.active'), 'peer-to-peer stays as the fallback')
})

test('every sound has a place in the world, or the desktop client stays silent', () => {
  const files = []
  const walk = dir => {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      const rel = `${dir}/${entry.name}`
      if (entry.isDirectory()) walk(rel)
      else if (/\.tsx?$/.test(entry.name)) files.push(rel)
    }
  }
  walk('src')
  const silent = []
  for (const rel of files) {
    const source = readFileSync(join(root, rel), 'utf8')
    for (const match of source.matchAll(/AudioSource\.(?:create|createOrReplace)\(\s*([A-Za-z_][\w.]*)/g)) {
      const name = match[1].split('.').pop()
      const placed = new RegExp(`Transform\\.(?:create|createOrReplace)\\(\\s*(?:[\\w.]+\\.)?${name}\\b`).test(source) ||
        new RegExp(`(?:const|let)\\s+${name}\\s*=\\s*(?:entity|source)\\(`).test(source) ||
        source.includes(`if (!Transform.has(${name})) Transform.create(${name})`)
      if (!placed) silent.push(`${rel}: ${match[1]}`)
    }
  }
  assert.deepEqual(silent, [])
  const drive = readFileSync(join(root, 'src/night-drive.ts'), 'utf8')
  assert.ok(drive.includes('Transform.create(song, {') && drive.includes('Transform.create(crowd, {'), 'the drive-away song and crowd have a place')
})

test('one hide box for the whole scene, written every second; watchers never see the fighter twice', () => {
  const files = []
  const walk = dir => {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      const rel = `${dir}/${entry.name}`
      if (entry.isDirectory()) walk(rel)
      else if (/\.tsx?$/.test(entry.name)) files.push(rel)
    }
  }
  walk('src')
  const boxes = files.filter(rel => readFileSync(join(root, rel), 'utf8').includes('AvatarModifierArea.'))
  assert.deepEqual(boxes, ['src/own-body.ts'])
  const body = readFileSync(join(root, 'src/own-body.ts'), 'utf8')
  assert.equal(body.split('AvatarModifierArea.createOrReplace(').length - 1, 1, 'one box')
  assert.ok(body.includes('modifiers: hideOthers ? [AvatarModifierType.AMT_HIDE_AVATARS, AvatarModifierType.AMT_HIDE_NAMETAGS] : [AvatarModifierType.AMT_HIDE_AVATARS]'), 'name tags are hidden only in solo play, where no scene character has a name')
})

test('spectators stay out of the circle while someone fights, and runners leave the shot', () => {
  const guard = readFileSync(join(root, 'src/ring-guard.ts'), 'utf8')
  assert.ok(guard.includes('return !!turn?.fighting && !!me && turn.id !== me && !nightDriveView()'))
  assert.ok(!/if \(guard\) raise\(\)/.test(guard), 'no invisible wall: walking in only moves you out')
  assert.ok(readFileSync(join(root, 'src/index.ts'), 'utf8').includes('startRingGuard()'))
  const drive = readFileSync(join(root, 'src/night-drive.ts'), 'utf8')
  for (const key of ['arena-hero', 'arena-mate', 'lift-hero', 'lift-mate']) {
    assert.match(drive, new RegExp(`planRun\\('${key}'[^\\n]+, true(, [\\d.]+)?\\),`), `${key} vanishes`)
  }
})

test('fight frames and crowd reactions also travel through the data server', () => {
  const relay = readFileSync(join(root, 'src/relay.ts'), 'utf8')
  const fn = readFileSync(join(root, 'supabase/functions/fight-night-queue/index.ts'), 'utf8')
  const path = fn.match(/const RELAY_PATH = '([^']+)'/)[1]
  assert.ok(relay.includes(`const RELAY = 'https://data.swissverse.org${path}'`), 'the game calls the path the server signs')
  const spectate = readFileSync(join(root, 'src/spectate.ts'), 'utf8')
  assert.ok(spectate.includes('relayOn(CHANNEL, hearFight)') && spectate.includes('relayEmit(CHANNEL, payload'))
  const audience = readFileSync(join(root, 'src/audience.ts'), 'utf8')
  assert.ok(audience.includes('relayOn(CHANNEL, hearReaction)') && audience.includes('relayEmit(CHANNEL, { kind, at: now })'))
  for (const channel of ["'pit-queue/fight'", "'pit-crowd/react'"]) assert.ok(fn.includes(channel), channel)
})

test('relay writes stay cheap for the shared data server: no signature, a few a second', () => {
  const relay = readFileSync(join(root, 'src/relay.ts'), 'utf8')
  assert.ok(!relay.includes('signedFetch'), 'relay writes are plain requests')
  assert.ok(relay.includes('sender: localQueueId()'))
  const fn = readFileSync(join(root, 'supabase/functions/fight-night-queue/index.ts'), 'utf8')
  const write = fn.slice(fn.indexOf('async function relayWrite'), fn.indexOf('async function relayRead'))
  assert.ok(!write.includes('signedPlayer('), 'the server does not verify signatures on relay writes')
})

test('once the server has answered, a client never falls back to its own peer-to-peer queue', () => {
  const client = readFileSync(join(root, 'src/queue.ts'), 'utf8')
  assert.ok(client.includes('return serverOkAt > 0 || !joinedAt || now - joinedAt < P2P_AFTER_MS'))
  assert.ok(client.includes('if (serverMode(now)) return !!local && serverFresh(now)'), 'a quiet server pauses the queue instead of splitting it')
  assert.ok(room.QUEUE_PEER_MS >= 20_000, 'a slow phone keeps its place')
})

test('one stand-in for watchers: no name tag to leave behind, kept through short drop-outs', () => {
  const proxy = readFileSync(join(root, 'src/fighter-proxy.ts'), 'utf8')
  assert.ok(proxy.includes("id: PROXY_ID, name: '', bodyShape"), 'the stand-in carries no name tag')
  assert.ok(standIn.STAND_IN_LOST_MS >= 10_000)
})

test('watchers replay the fight on one timeline, a fixed half second behind, spaced as it happened', () => {
  let offset = Number.POSITIVE_INFINITY
  offset = show.nextClockOffset(offset, 10_900, 10_000)
  offset = show.nextClockOffset(offset, 11_300, 10_600)
  assert.equal(offset, 700)
  const punch = show.showPlaybackAt(11_300, 10_600, 400, offset)
  const block = show.showPlaybackAt(11_300, 10_600, 100, offset)
  assert.equal(block - punch, 300, 'two moves keep the gap they had on the fighter')
  assert.equal(punch, 10_200 + 700 + show.SHOW_PLAYBACK_DELAY_MS)
  assert.equal(show.showPlaybackAt(5_000, 0, 0, offset), 5_000, 'no stamp: play on arrival')
  const read = show.readShowEvents([{ n: 1, e: { k: 'bell' }, a: 120 }, { n: 2, e: { k: 'bell' }, a: -5 }])
  assert.equal(read[0].a, 120)
  assert.equal(read[1].a, undefined)
  const spectate = readFileSync(join(root, 'src/spectate.ts'), 'utf8')
  assert.ok(spectate.includes('engine.addSystem(tickPlayback)') && spectate.includes("a: Math.max(0, now - at)"))
})

test('watchers see the fighter where the fighter is, in a fighting stance between moves', () => {
  assert.ok(show.FIGHTER_MOVES.stance.path.includes('fighting_idle'))
  assert.ok(show.SHOW_PLAYBACK_DELAY_MS >= 600)
  const proxy = readFileSync(join(root, 'src/fighter-proxy.ts'), 'utf8')
  assert.ok(proxy.includes("if (!proxy.fallen && now >= proxy.holdUntil) fighterMove('stance', now)"))
  assert.ok(proxy.includes('spot ? Vector3.create(spot.x, spot.y, spot.z)'), 'the stand-in follows the position the fighter sent')
  const spectate = readFileSync(join(root, 'src/spectate.ts'), 'utf8')
  assert.ok(spectate.includes('const payload = { key, frame, me,'))
  assert.ok(readFileSync(join(root, 'src/bout.ts'), 'utf8').includes('watchedFighterSpot(turn)'))
})

test('every visitor fights their own Landlord: no shared queue, nothing sent between players', () => {
  assert.equal(queue.PIT_SOLO_ONLY, true)
  const client = readFileSync(join(root, 'src/queue.ts'), 'utf8')
  assert.ok(/if \(PIT_SOLO_ONLY\) \{\s+state = applyQueueAction\(state, \{ id: local, name: localName \}, action, Date\.now\(\)\)/.test(client))
  assert.ok(/if \(PIT_SOLO_ONLY\) \{\s+hideOtherPlayers\(true\)\s+engine\.addSystem\(tick\)\s+return/.test(client), 'no messages between players')
  assert.ok(readFileSync(join(root, 'src/relay.ts'), 'utf8').includes('if (started || PIT_SOLO_ONLY) return'))
  const spectate = readFileSync(join(root, 'src/spectate.ts'), 'utf8')
  assert.equal(spectate.split('if (PIT_SOLO_ONLY) return').length - 1, 2)
  let solo = queue.applyQueueAction(queue.emptyQueue(), { id: 'me', name: 'Me' }, { kind: 'join' }, 1_000)
  assert.ok(solo.active.fighting && solo.active.entry === 'solo', 'FIGHT starts at once')
  solo = queue.applyQueueAction(solo, { id: 'me', name: 'Me' }, { kind: 'end', turn: solo.active.number, used: 1, outcome: 'won' }, 60_000)
  assert.ok(solo.active && !solo.active.fighting && solo.active.expiresAt === null, 'and can go again')
})

test('solo play hides every other player; the hide box keeps the island size that works on phones', () => {
  const body = readFileSync(join(root, 'src/own-body.ts'), 'utf8')
  assert.ok(body.includes('size: { x: PLOT_M, y: 800, z: PLOT_M }'), 'island-sized box')
  assert.ok(body.includes('all.push(new Set(knownPlayers().map(normalizePlayerId).filter(id => id && id !== me)))'))
  assert.match(readFileSync(join(root, 'shared/avatar-hide-rules.ts'), 'utf8'), /AVATAR_HIDE_REASSERT_S = 3600;/)
  assert.ok(/if \(PIT_SOLO_ONLY\) \{\s+hideOtherPlayers\(true\)/.test(readFileSync(join(root, 'src/queue.ts'), 'utf8')))
})

test('the leaderboard fits a phone held sideways: six rows a page, short rows on short screens', () => {
  const ui = readFileSync(join(root, 'src/leaderboard-ui.tsx'), 'utf8')
  assert.ok(ui.includes("const rowHeight = short ? 32 : compact ? 46 : 56"))
  const rows = 6, header = 44, sub = 24, columns = 26, buttons = 46, guest = 24
  assert.ok(header + sub + columns + rows * 33 + buttons + guest + 8 <= 380, 'fits a 380-unit tall screen')
})

test('on a phone LEAVE FIGHT sits in the bottom right corner, away from the punch buttons', () => {
  const ui = readFileSync(join(root, 'src/plugins/scrap-fight-ui.tsx'), 'utf8')
  assert.ok(ui.includes('position: touch ? { bottom: 16, right: 16 } : { bottom: 26, right: 26 }'))
})

test('solo play hides every other player from their first frame: only you and the scene characters are listed as visible', () => {
  const body = readFileSync(join(root, 'src/own-body.ts'), 'utf8')
  assert.ok(body.includes('const plan = hideOthers ? { hideAll: false, hidden: [], excludeIds: soloExcludeIds() }'))
  assert.ok(body.includes('if (raw && selfOwners.size === 0) {'), 'during your own fight your own body is hidden too')
})
