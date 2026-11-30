import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..')
const files = []
const walk = dir => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path)
    else if (/\.tsx?$/.test(name)) files.push(path)
  }
}
walk(join(root, 'src'))
walk(join(root, 'shared'))

const text = new Map(files.map(path => [relative(root, path).split(sep).join('/'), readFileSync(path, 'utf8')]))
const failures = []
const fail = message => failures.push(message)
const count = (source, needle) => source.split(needle).length - 1
const filesWith = needle => [...text].filter(([, source]) => source.includes(needle)).map(([name]) => name)

for (const word of ['chargeSource', 'releaseCharge', 'chargeStartedAt', 'scrapUiPunchRelease']) {
  for (const name of filesWith(word)) fail(`${name}: "${word}" brings back hold-to-charge. A press must throw the punch.`)
}

for (const word of ['pendingAccept', 'consumeScrapAcceptFight']) {
  for (const name of filesWith(word)) fail(`${name}: "${word}" is a second listener for E. Only src/ui.tsx may start or join a fight from E.`)
}

const queueCallers = filesWith('interactWithQueue(').filter(name => name !== 'src/ui.tsx' && name !== 'src/bout.ts')
for (const name of queueCallers) fail(`${name}: only src/ui.tsx may call interactWithQueue.`)
if (count(text.get('src/bout.ts') ?? '', 'interactWithQueue(') !== 1) {
  fail('src/bout.ts: interactWithQueue must be defined here and never called here.')
}

const keyOwners = filesWith('onActionKey(').filter(name => name !== 'src/action-keys.ts')
for (const name of keyOwners) {
  if (name !== 'src/ui.tsx' && name !== 'src/plugins/scrap-fight.ts') fail(`${name}: new E/F listener. Route it through src/ui.tsx.`)
}

for (const name of filesWith('requestScrapDrink(')) {
  if (!name.startsWith('src/plugins/')) fail(`${name}: drinks are taken with the drink key or the touch chip only.`)
}
const crowd = text.get('src/crowd.ts') ?? ''
if (/'(Drink|Eat) (burger|energy)'/.test(crowd)) fail('src/crowd.ts: the floor cup must not be a pointer target. The punch button would drink it.')

const fight = text.get('src/plugins/scrap-fight.ts') ?? ''
if (/IA_LEFT|IA_RIGHT/.test(fight.slice(fight.indexOf('function defendHandsThisFrame'), fight.indexOf('function tickSideInput')))) {
  fail('src/plugins/scrap-fight.ts: the block must not depend on A or D.')
}
if (!/tickAttackInput\(input\.nowMs, wasIntroCut, !drinking && !knockdownPlan\)/.test(fight)) {
  fail('src/plugins/scrap-fight.ts: dodge must stay available while blocking.')
}
if (/_hook"/.test(fight.slice(fight.indexOf('function tickSideInput'), fight.indexOf('function pressedNow')))) {
  fail('src/plugins/scrap-fight.ts: A and D must never change the punch type.')
}

if (!/SIDE_FIGHTS_ENABLED = false/.test(text.get('src/side-scrap.ts') ?? '')) {
  fail('src/side-scrap.ts: side fights between visitors are switched off for this build.')
}

const fightUi = text.get('src/plugins/scrap-fight-ui.tsx') ?? ''
if (/USE HEAVY TO FINISH|TAP SPACE TO FINISH|"USE KICK"/.test(fight + fightUi)) {
  fail('src/plugins: a downed Landlord takes E on both knockdowns.')
}
if (/LANDLORD_RETURN_HP - groundDamage/.test(fight)) {
  fail('src/plugins/scrap-fight.ts: the boss bar must never refill when he stands.')
}
if (/\? SCRAP_COUNTER_WINDOW_MS : /.test(text.get('shared/scrap-fight.ts') ?? '')) {
  fail('shared/scrap-fight.ts: every block opens the same counter window.')
}
const bossFile = text.get('src/boss.ts') ?? ''
if (!bossFile.slice(bossFile.indexOf('function startFall'), bossFile.indexOf('function tickFall')).includes('show.risingUntil = 0')) {
  fail('src/boss.ts: a new fall must cancel a pending rise, or a knocked-out Landlord stands back up.')
}

if (/landlordHasOpening|3\.35/.test(fight)) {
  fail('src/plugins/scrap-fight.ts: the Landlord must not speed up or skip his rest because the player is losing.')
}
if (/" · LANDED"/.test(fight)) {
  fail('src/plugins/scrap-fight.ts: a glancing hit and a clean hit must read differently.')
}

const spectate = text.get('src/spectate.ts') ?? ''
if (!/events, sentAt: now/.test(spectate) || !/applyShowEvent\(/.test(spectate)) {
  fail('src/spectate.ts: the fight message must carry the event list and spectators must apply it.')
}
if (/setArenaFirstPerson\(ringside\)/.test(text.get('src/bout.ts') ?? '')) {
  fail('src/bout.ts: spectators keep a free camera. Only the fighter is locked to first person.')
}
if (!/stirCrowd\(cue\.kind, /.test(spectate)) {
  fail('src/spectate.ts: the crowd cue must say who went down, or the audience cheers a beaten player.')
}

const audience = text.get('src/audience.ts') ?? ''
if (/plugins\/scrap-fight|scrap-fight'/.test(audience)) {
  fail('src/audience.ts: the audience is atmosphere only. It must not reach into the fight.')
}
if (!/acceptReaction\(/.test(audience)) {
  fail('src/audience.ts: every reaction must pass the per-visitor limit.')
}

if (/landlordTiming\((0|phase)\)/.test(fight) || !/landlordTiming\(0, bossLevel\)/.test(fight) || !/landlordTiming\(phase, bossLevel\)/.test(fight)) {
  fail('src/plugins/scrap-fight.ts: every Landlord round must be built for the level of the fighter.')
}
for (const name of filesWith('LANDLORD_RETURN_HP')) {
  if (name.startsWith('src/')) fail(`${name}: read the round bars from landlordBars(level), not the level 1 constant.`)
}
const boardFile = text.get('src/leaderboard.ts') ?? ''
if (/\?wallet=|[?&]address=/.test(boardFile) || !/signedFetch/.test(boardFile)) {
  fail('src/leaderboard.ts: a wallet is only ever sent in a signed request, never in a web address.')
}
const proxyFile = text.get('src/fighter-proxy.ts') ?? ''
if (/triggerSceneEmote/.test(proxyFile) || !/expressionTriggerId/.test(proxyFile)) {
  fail('src/fighter-proxy.ts: the fighter stand-in plays its moves by expression trigger.')
}
if (count(proxyFile, 'redressNpcAvatar(') !== 1 || !/standInNeedsDress\(/.test(proxyFile) ||
    !/standInCoversFighter\(/.test(proxyFile)) {
  fail('src/fighter-proxy.ts: the stand-in is dressed once and again only when its look changes (shared/stand-in.ts).')
}
if (!/proxy\.fallen && move !== 'collapse'/.test(proxyFile) || !/health <= 0 && !proxy\.fallen/.test(proxyFile)) {
  fail('src/fighter-proxy.ts: a knocked-out fighter falls from the fight state itself and stays down until the next bout.')
}
if (!/standInShownGap\(/.test(proxyFile)) fail('src/fighter-proxy.ts: watchers must see the fighter at punching distance.')
for (const [name, source] of text) {
  if (name === 'src/npc-avatar.ts') continue
  const made = count(source, 'createNpcAvatar(') + count(source, 'redressNpcAvatar(') +
    count(source, 'stageNpcAvatar(') + count(source, 'createBackgroundNpcAvatar(')
  if (made > 0 && count(source, 'npcAvatarId(') < 1) {
    fail(`${name}: every scene avatar needs id: npcAvatarId(...).`)
  }
}
for (const name of [...filesWith('AvatarShape.create('), ...filesWith('AvatarShape.createOrReplace(')]) {
  if (name !== 'src/npc-avatar.ts') fail(`${name}: scene avatars are made through src/npc-avatar.ts.`)
}
for (const name of filesWith('redressNpcAvatar(')) {
  if (name !== 'src/fighter-proxy.ts' && name !== 'src/npc-avatar.ts') fail(`${name}: create an avatar once and change fields with getMutable.`)
}
if (!/fighterMove\(event\.move/.test(text.get('src/ringside-show.ts') ?? '')) {
  fail('src/ringside-show.ts: every attack event must be played on the fighter stand-in.')
}
if (!/pushFx\(\{ kind: "attack", move \}\)/.test(fight)) {
  fail('src/plugins/scrap-fight.ts: every attack must be announced to spectators.')
}
const beacon = text.get('src/pickup-beacon.ts') ?? ''
if (/MeshRenderer/.test(beacon) || !/ParticleSystem/.test(beacon)) {
  fail('src/pickup-beacon.ts: the pickup glow is particles and a soft light, never a solid ring or column.')
}

if (failures.length) {
  console.error(failures.map(line => `FAIL ${line}`).join('\n'))
  process.exit(1)
}
console.log(`input rules hold across ${files.length} files`)
