const STEP_MS = 50
const NEAR = 2.2
const DOWN_EXTRA_MS = 3200

function random(seed) {
  let value = seed >>> 0
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0
    return value / 4294967296
  }
}

export const SHARP = { blocks: 1, dodges: 1, reactMs: 0, greedy: true }
export const AVERAGE = { blocks: .8, dodges: .7, reactMs: 180, greedy: false }
export const SLOPPY = { blocks: .55, dodges: .4, reactMs: 320, greedy: false }
export const NEWCOMER = { blocks: .6, dodges: 0, reactMs: 450, greedy: false }

function fightBar(rules, timing, barHp, yourHp, startMs, skill, roll) {
  let state = rules.emptyScrapFight(startMs, 5, { ...timing, theirHp: barHp }, rules.SCRAP_FIGHT_YOUR_HP - yourHp, 0)
  let now = startMs
  let heavyAt = 0
  let heavyDodge = false
  let heavyBlock = false
  let swingKey = ''
  let swingBlock = false
  let openSince = 0
  while (state.outcome === 'pending' && now - startMs < 400_000) {
    now += STEP_MS
    const at = rules.scrapBeatAt(state, now, timing)
    const swinging = !at.grace && (at.beat.kind === 'jab' || at.beat.kind === 'cross')
    const key = swinging ? `${at.cycle}:${at.index}` : ''
    if (swinging && key !== swingKey) {
      swingKey = key
      swingBlock = roll() < skill.blocks
    }
    const contactIn = swinging ? at.lengthMs * rules.SCRAP_SWING_CONTACT - at.intoMs : Infinity
    const cue = rules.scrapCueAt(state, now, timing).cue
    const countering = now <= state.counterUntilMs
    const chance = countering || cue === 'now'
    if (chance && !openSince) openSince = now
    if (!chance) openSince = 0
    const swingSoon = swinging && contactIn <= 300 && contactIn > -2 * STEP_MS
    const heavySoon = heavyAt > 0 && heavyAt - now <= 300 && heavyAt - now > -2 * STEP_MS
    const guard = (swingSoon && swingBlock) || (heavySoon && heavyBlock && !heavyDodge)
    const mayPunch = chance && now - openSince >= skill.reactMs && !swingSoon && state.yourStamina >= 22 &&
      (skill.greedy || now - state.lastPunchAtMs >= 700)
    if (heavyAt && heavyDodge && heavyAt - now <= 220 && heavyAt - now > -STEP_MS) state = rules.scrapFightDodge(state, now, 'left')
    if (mayPunch) {
      const punch = rules.scrapFightPunch({ state, nowMs: now, timing, charge: .8, align: 1, reachOk: true, move: 'cross' })
      state = punch.state
      if (state.outcome !== 'pending') break
    }
    const ticked = rules.scrapFightTick(state, now, timing, guard ? 'both' : null, NEAR, false, Infinity)
    state = ticked.state
    for (const event of ticked.events) {
      if (event.kind !== 'heavy_start') continue
      heavyAt = now + event.inMs
      heavyDodge = roll() < skill.dodges
      heavyBlock = roll() < skill.blocks
    }
  }
  return { won: state.outcome === 'player_win', yourHp: state.yourHp, ms: now - startMs }
}

export function runBout(rules, boss, level, skill, seed = 1) {
  const roll = random(seed * 7919 + level)
  const bars = boss.landlordBars(level)
  const count = boss.landlordLevel(level).count
  let hp = rules.SCRAP_FIGHT_YOUR_HP
  let clock = 0
  const plan = [[0, bars.first], [1, bars.back], [2, bars.last]]
  for (const [phase, barHp] of plan) {
    const bar = fightBar(rules, boss.landlordTiming(phase, level), barHp, hp, 0, skill, roll)
    clock += bar.ms
    hp = bar.yourHp
    if (!bar.won) return { won: false, hpLeft: 0, seconds: clock / 1000 }
    if (phase < 2) clock += count * 1000 + DOWN_EXTRA_MS
  }
  return { won: true, hpLeft: hp, seconds: clock / 1000 }
}

export function manyBouts(rules, boss, level, skill, runs = 40) {
  let wins = 0
  let seconds = 0
  let hp = 0
  for (let seed = 1; seed <= runs; seed += 1) {
    const bout = runBout(rules, boss, level, skill, seed)
    if (bout.won) {
      wins += 1
      seconds += bout.seconds
      hp += bout.hpLeft
    }
  }
  return { winRate: wins / runs, seconds: wins ? seconds / wins : Infinity, hpLeft: wins ? hp / wins : 0 }
}
