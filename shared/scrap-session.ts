import {
  SCRAP_APPROACH_CARDS,
  SCRAP_CHALLENGE_CARDS,
  SCRAP_ESCALATE_CARDS,
  SCRAP_FIGHT_CARDS,
  SCRAP_NPC_WIN_CARDS,
  SCRAP_PLAYER_WIN_CARDS,
  SCRAP_TEASE_CARDS,
  SCRAP_WALK_AWAY_CARDS,
  type ScrapBeatCard,
  type ScrapConfig,
} from "./scrap-contract";
import { SCRAP_GLOAT_MARKER, SCRAP_GUARD_MARKER } from "./scrap-emotes";
import { SCRAP_FIGHT_PHASE_MS } from "./scrap-fight";
import { scrapBackerCount } from "./scrap-skill";
import { isClappingAudioEmote, silenceClappingAudioEmote } from "./world-audio-policy";

export const SCRAP_PHASES = [
  "approach",
  "tease",
  "escalate",
  "challenge",
  "fight",
  "resolve",
  "cooldown",
] as const;

export type ScrapPhase = (typeof SCRAP_PHASES)[number];
export type ScrapInitiator = "npc" | "player";
export type ScrapOutcome = "player_win" | "npc_win" | "walk_away" | "defused" | "pending";

export function scrapSilencesCrowdClap(phase: ScrapPhase | null | undefined): boolean {
  return (
    phase === "approach" ||
    phase === "tease" ||
    phase === "escalate" ||
    phase === "challenge" ||
    phase === "fight" ||
    phase === "resolve"
  );
}

export function isScrapCrowdClapEmote(emote: string): boolean {
  return isClappingAudioEmote(emote);
}

export function scrapCrowdEmoteDuringBout(
  emote: string,
  _phase: ScrapPhase | null | undefined,
  _forceSilent = false,
): string {
  return silenceClappingAudioEmote(emote);
}

export const SCRAP_MAX_SHOVES = 2;
export const SCRAP_SHOVE_COOLDOWN_MS = 1200;
export const SCRAP_COCKY_SKILL = 0.65;
export const SCRAP_BACKER_RADIUS_M = 6;
export const SCRAP_BACKER_ARC_M = 0.9;
export const SCRAP_LEAVING_MULT = 1.6;
export const SCRAP_GUARD_BEAT_MS = 1700;
export const SCRAP_RING_ORBIT_MS = 2200;
export const SCRAP_RING_ORBIT_ARC = 0.55;

export const SCRAP_APPROACH_ARRIVE_M = 1.6;
export const SCRAP_FIGHT_PRESS_M = 2.3;
export const SCRAP_FIGHT_MIN_M = 1.9;
export const SCRAP_FIGHT_ESCAPE_M = 24;
export const SCRAP_SPLIT_MS = 3000;
export const SCRAP_SPLIT_M = 6;
export const SCRAP_APPROACH_TIMEOUT_MS = 8000;
export const SCRAP_TEASE_MS = 2500;
export const SCRAP_TEASE_MAX_BEATS = 6;
export const SCRAP_ESCALATE_MS = 2500;
export const SCRAP_CHALLENGE_MS = 1600;
export const SCRAP_RESOLVE_MS = 4200;
export const SCRAP_KO_RESOLVE_MS = 9200;
export const SCRAP_NPC_WIN_RESOLVE_MS = SCRAP_KO_RESOLVE_MS;
export const SCRAP_KO_HOLD_MS = SCRAP_KO_RESOLVE_MS;

export interface ScrapSession {
  id: string;
  phase: ScrapPhase;
  initiator: ScrapInitiator;
  npcIndex: number;
  groupId: string;
  guestId: string;
  startedAtMs: number;
  phaseUntilMs: number;
  outcome: ScrapOutcome;
  seed: number;
  beatSequence: number;
  skill: number;
  shoveSeq: number;
  shovedAtMs: number;
  fightPenalty: number;
  backerIndexes: number[];
}

export interface ScrapWorldState {
  sessions: ScrapSession[];
  lastNpcStartAtMs: number;
  npcCooldownUntil: Record<number, number>;
  guestCooldownUntil: Record<string, number>;
  nextId: number;
}

export interface ScrapActor {
  npcIndex: number;
  groupId: string;
  interruptible: boolean;
  x: number;
  z: number;
  y?: number;
  skill?: number;
}

export interface ScrapGuest {
  id: string;
  x: number;
  z: number;
  y?: number;
}

export const SCRAP_SAME_FLOOR_M = 4;

export function scrapGuestsOnFloor(
  npcs: readonly ScrapActor[],
  guests: readonly ScrapGuest[]
): ScrapGuest[] {
  const floors = npcs
    .map((npc) => npc.y)
    .filter((y): y is number => typeof y === "number" && Number.isFinite(y));
  if (floors.length === 0) return [...guests];
  return guests.filter((guest) => {
    if (typeof guest.y !== "number" || !Number.isFinite(guest.y)) return true;
    return floors.some((floor) => Math.abs(guest.y! - floor) <= SCRAP_SAME_FLOOR_M);
  });
}

export type ScrapIntent =
  | { kind: "none" }
  | { kind: "walk_to_guest"; npcIndex: number; guestX: number; guestZ: number; standX: number; standZ: number }
  | {
      kind: "face_guest";
      npcIndex: number;
      guestX: number;
      guestZ: number;
      line: string | null;
      emote: string;
      holdMs: number;
    }
  | { kind: "knockout"; npcIndex: number; guestX: number; guestZ: number }
  | {
      kind: "guard_up";
      npcIndex: number;
      guestX: number;
      guestZ: number;
      standX: number;
      standZ: number;
      beat: number;
      hurt: boolean;
    }
  | {
      kind: "back_crowd";
      npcIndex: number;
      guestX: number;
      guestZ: number;
      standX: number;
      standZ: number;
      emote: string;
      solid: boolean;
    }
  | { kind: "flee"; npcIndex: number; awayX: number; awayZ: number }
  | { kind: "retreat"; npcIndex: number; awayX: number; awayZ: number }
  | { kind: "return_to_job"; npcIndex: number };

export function emptyScrapWorldState(): ScrapWorldState {
  return {
    sessions: [],
    lastNpcStartAtMs: 0,
    npcCooldownUntil: {},
    guestCooldownUntil: {},
    nextId: 1,
  };
}

export function scrapLeasedNpcIndexes(state: ScrapWorldState): Set<number> {
  const out = new Set<number>();
  for (const session of state.sessions) {
    out.add(session.npcIndex);
    for (const backer of session.backerIndexes) out.add(backer);
  }
  return out;
}

function mix(a: number, b: number): number {
  return (Math.imul((a ^ 0x9e3779b9) + b, 2654435761) >>> 0);
}

function dist(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(ax - bx, az - bz);
}

export function scrapStandOff(
  fromX: number,
  fromZ: number,
  guestX: number,
  guestZ: number,
  distance: number = SCRAP_APPROACH_ARRIVE_M
): { x: number; z: number } {
  const dx = guestX - fromX;
  const dz = guestZ - fromZ;
  const gap = Math.hypot(dx, dz);
  if (gap < 0.05) return { x: guestX, z: guestZ + distance };
  const scale = distance / gap;
  return { x: guestX - dx * scale, z: guestZ - dz * scale };
}

export function scrapRingOrbit(
  guestX: number,
  guestZ: number,
  fromX: number,
  fromZ: number,
  nowMs: number,
  seed: number,
  distance: number = SCRAP_FIGHT_PRESS_M
): { x: number; z: number } {
  const dx = fromX - guestX;
  const dz = fromZ - guestZ;
  const gap = Math.hypot(dx, dz);
  const baseAngle = gap < 0.05 ? Math.atan2(1, 0) : Math.atan2(dx, dz);
  const beat = Math.floor(nowMs / SCRAP_RING_ORBIT_MS);
  const side = seed & 1 ? 1 : -1;
  const lane = Math.PI / 2;
  const anchor = Math.round(baseAngle / lane) * lane;
  const wave = [-1, 0, 1, 0][beat % 4] ?? 0;
  const angle = anchor + side * SCRAP_RING_ORBIT_ARC * wave;
  return {
    x: guestX + Math.sin(angle) * distance,
    z: guestZ + Math.cos(angle) * distance,
  };
}

export function scrapFleePoint(
  npcX: number,
  npcZ: number,
  guestX: number,
  guestZ: number,
  distance = 8
): { x: number; z: number } {
  const dx = npcX - guestX;
  const dz = npcZ - guestZ;
  const gap = Math.hypot(dx, dz);
  if (gap < 0.05) return { x: npcX + distance, z: npcZ };
  const scale = distance / gap;
  return { x: npcX + dx * scale, z: npcZ + dz * scale };
}

function pickCard(cards: readonly ScrapBeatCard[], seed: number, sequence: number): ScrapBeatCard {
  return cards[(seed + sequence) % cards.length]!;
}

function pickLine(card: ScrapBeatCard, seed: number, sequence: number): string | null {
  const h = mix(seed, sequence);
  if (h % 5 === 0) return null;
  return card.lines[h % card.lines.length]!;
}

export function rollScrapOutcome(playerWinBias: number, seed: number): Exclude<ScrapOutcome, "pending" | "walk_away"> {
  const r = (mix(seed, 0x51eed) % 1000) / 1000;
  return r < playerWinBias ? "player_win" : "npc_win";
}

function activeCount(state: ScrapWorldState): number {
  return state.sessions.filter((session) => session.phase !== "cooldown").length;
}

function guestOf(guests: readonly ScrapGuest[], id: string): ScrapGuest | undefined {
  const key = id.trim().toLowerCase();
  return guests.find((guest) => guest.id.trim().toLowerCase() === key);
}

function npcOf(npcs: readonly ScrapActor[], index: number): ScrapActor | undefined {
  return npcs.find((npc) => npc.npcIndex === index);
}

function onCooldown(
  map: Record<string | number, number>,
  key: string | number,
  nowMs: number
): boolean {
  return (map[key] ?? 0) > nowMs;
}

function canBorrowNpc(
  npc: ScrapActor,
  state: ScrapWorldState,
  nowMs: number
): boolean {
  if (!npc.interruptible) return false;
  if (scrapLeasedNpcIndexes(state).has(npc.npcIndex)) return false;
  return !onCooldown(state.npcCooldownUntil, npc.npcIndex, nowMs);
}

function canHassleGuest(state: ScrapWorldState, guestId: string, nowMs: number): boolean {
  if (state.sessions.some((session) => session.guestId === guestId && session.phase !== "cooldown")) {
    return false;
  }
  return !onCooldown(state.guestCooldownUntil, guestId, nowMs);
}

function startArrivedOrApproach(
  state: ScrapWorldState,
  nowMs: number,
  initiator: ScrapInitiator,
  npc: ScrapActor,
  guest: ScrapGuest,
  npcs: readonly ScrapActor[] = [],
  maxBackers = 0
): ScrapWorldState {
  const want = scrapBackerCount(typeof npc.skill === "number" ? npc.skill : 0.5, maxBackers);
  const backerIndexes = scrapPickBackers(npcs, state, npc, want);
  const next = startSession(state, { nowMs, initiator, npc, guest, backerIndexes });
  if (dist(npc.x, npc.z, guest.x, guest.z) > SCRAP_APPROACH_ARRIVE_M) return next;
  const created = next.sessions[next.sessions.length - 1];
  if (!created) return next;
  return {
    ...next,
    sessions: next.sessions.map((item) =>
      item.id === created.id ? enterPhase(created, "tease", nowMs + SCRAP_TEASE_MS) : item
    ),
  };
}

export function scrapPickBackers(
  npcs: readonly ScrapActor[],
  state: ScrapWorldState,
  boss: ScrapActor,
  want: number
): number[] {
  if (want <= 0) return [];
  const leased = scrapLeasedNpcIndexes(state);
  return npcs
    .filter(
      (npc) =>
        npc.npcIndex !== boss.npcIndex &&
        npc.interruptible &&
        !leased.has(npc.npcIndex) &&
        dist(npc.x, npc.z, boss.x, boss.z) <= SCRAP_BACKER_RADIUS_M
    )
    .map((npc) => ({ npc, gap: dist(npc.x, npc.z, boss.x, boss.z) }))
    .sort((a, b) => a.gap - b.gap)
    .slice(0, want)
    .map((row) => row.npc.npcIndex);
}

export function scrapBackerSlot(
  boss: { x: number; z: number },
  guest: { x: number; z: number },
  slot: number,
  total: number
): { x: number; z: number } {
  const dx = boss.x - guest.x;
  const dz = boss.z - guest.z;
  const len = Math.hypot(dx, dz) || 1;
  const nx = dx / len;
  const nz = dz / len;
  const spread = total <= 1 ? 0 : (slot / (total - 1) - 0.5) * 2;
  return {
    x: boss.x + nx * 0.75 - nz * spread * SCRAP_BACKER_ARC_M,
    z: boss.z + nz * 0.75 + nx * spread * SCRAP_BACKER_ARC_M,
  };
}

function startSession(
  state: ScrapWorldState,
  input: {
    nowMs: number;
    initiator: ScrapInitiator;
    npc: ScrapActor;
    guest: ScrapGuest;
    backerIndexes?: number[];
  }
): ScrapWorldState {
  const session: ScrapSession = {
    id: `scrap_${state.nextId}`,
    phase: "approach",
    initiator: input.initiator,
    npcIndex: input.npc.npcIndex,
    groupId: input.npc.groupId,
    guestId: input.guest.id,
    startedAtMs: input.nowMs,
    phaseUntilMs: input.nowMs + SCRAP_APPROACH_TIMEOUT_MS,
    outcome: "pending",
    seed: mix(input.npc.npcIndex, input.nowMs),
    beatSequence: 0,
    skill: typeof input.npc.skill === "number" ? input.npc.skill : 0.5,
    shoveSeq: 0,
    shovedAtMs: 0,
    fightPenalty: 0,
    backerIndexes: input.backerIndexes ?? [],
  };
  return {
    ...state,
    nextId: state.nextId + 1,
    lastNpcStartAtMs: input.initiator === "npc" ? input.nowMs : state.lastNpcStartAtMs,
    sessions: [...state.sessions, session],
  };
}

function enterPhase(session: ScrapSession, phase: ScrapPhase, untilMs: number, outcome = session.outcome): ScrapSession {
  return {
    ...session,
    phase,
    phaseUntilMs: untilMs,
    outcome,
    beatSequence: session.beatSequence + 1,
  };
}

function finishSession(
  state: ScrapWorldState,
  session: ScrapSession,
  nowMs: number,
  config: ScrapConfig,
  outcome: Exclude<ScrapOutcome, "pending">
): ScrapWorldState {
  const hold =
    outcome === "player_win"
      ? SCRAP_KO_RESOLVE_MS
      : outcome === "npc_win"
        ? SCRAP_NPC_WIN_RESOLVE_MS
        : SCRAP_RESOLVE_MS;
  const resolved = enterPhase(session, "resolve", nowMs + hold, outcome);
  return {
    ...state,
    sessions: state.sessions.map((item) => (item.id === session.id ? resolved : item)),
    npcCooldownUntil: {
      ...state.npcCooldownUntil,
      [session.npcIndex]: nowMs + config.npcCooldownSeconds * 1000,
    },
    guestCooldownUntil: {
      ...state.guestCooldownUntil,
      [session.guestId]: nowMs + config.guestCooldownSeconds * 1000,
    },
  };
}

function jumpToFight(
  state: ScrapWorldState,
  session: ScrapSession,
  nowMs: number
): ScrapWorldState {
  return {
    ...state,
    sessions: state.sessions.map((item) =>
      item.id === session.id ? enterPhase(session, "fight", nowMs + SCRAP_FIGHT_PHASE_MS) : item
    ),
  };
}

function replace(state: ScrapWorldState, session: ScrapSession): ScrapWorldState {
  return {
    ...state,
    sessions: state.sessions.map((item) => (item.id === session.id ? session : item)),
  };
}

function jumpToPhase(
  state: ScrapWorldState,
  session: ScrapSession,
  phase: ScrapPhase,
  untilMs: number
): ScrapWorldState {
  return replace(state, enterPhase(session, phase, untilMs));
}

export interface ScrapPlayerSignals {
  acceptFight: boolean;
  leaving: boolean;
  still: boolean;
  emoted: boolean;
  resultProceeded: boolean;
  unavailable: boolean;
}

const NO_SIGNALS: ScrapPlayerSignals = {
  acceptFight: false,
  leaving: false,
  still: false,
  emoted: false,
  resultProceeded: false,
  unavailable: false,
};

function isCocky(session: ScrapSession): boolean {
  return session.skill >= SCRAP_COCKY_SKILL;
}

function advanceSession(
  state: ScrapWorldState,
  session: ScrapSession,
  nowMs: number,
  config: ScrapConfig,
  npc: ScrapActor | undefined,
  guest: ScrapGuest | undefined,
  fightResult: Exclude<ScrapOutcome, "pending" | "defused"> | null,
  signals: ScrapPlayerSignals
): ScrapWorldState {
  if (!npc || !guest) {
    return finishSession(state, session, nowMs, config, "walk_away");
  }

  let current = session;
  const gap = dist(npc.x, npc.z, guest.x, guest.z);

  if (signals.unavailable || (current.phase === "fight" && gap > SCRAP_FIGHT_ESCAPE_M)) {
    return finishSession(state, current, nowMs, config, "walk_away");
  }

  if (current.phase === "approach") {
    if (signals.acceptFight) return jumpToFight(state, current, nowMs);
    if (gap > config.approachRadiusM * 2.5) {
      return finishSession(state, current, nowMs, config, "walk_away");
    }
    if (gap <= SCRAP_APPROACH_ARRIVE_M || nowMs >= current.phaseUntilMs) {
      return jumpToPhase(state, current, "tease", nowMs + SCRAP_TEASE_MS);
    }
    return state;
  }

  const talking =
    current.phase === "tease" || current.phase === "escalate" || current.phase === "challenge";

  if (signals.acceptFight && talking) {
    return jumpToFight(state, current, nowMs);
  }

  if (signals.emoted && talking && !isCocky(current)) {
    return finishSession(state, current, nowMs, config, "defused");
  }

  if (signals.leaving && talking) {
    const escaped = gap > SCRAP_APPROACH_ARRIVE_M * SCRAP_LEAVING_MULT;
    if (escaped && (!isCocky(current) || current.phase === "challenge")) {
      return finishSession(state, current, nowMs, config, "walk_away");
    }
  }

  if (current.phase === "fight") {
    if (fightResult) return finishSession(state, current, nowMs, config, fightResult);
    if (nowMs >= current.phaseUntilMs) return finishSession(state, current, nowMs, config, "npc_win");
    return state;
  }

  if (current.phase === "resolve") {
    const fightKo = current.outcome === "player_win" || current.outcome === "npc_win";
    if (fightKo && !signals.resultProceeded && nowMs < current.phaseUntilMs) return state;
    if (!fightKo && nowMs < current.phaseUntilMs) return state;
    return replace(state, { ...current, phase: "cooldown", phaseUntilMs: nowMs + SCRAP_SPLIT_MS });
  }

  if (nowMs < current.phaseUntilMs) return state;

  if (current.phase === "tease" || current.phase === "escalate" || current.phase === "challenge") {
    if (config.intensity === "tease") {
      return finishSession(state, current, nowMs, config, "walk_away");
    }
    if (current.beatSequence >= SCRAP_TEASE_MAX_BEATS) {
      return finishSession(state, current, nowMs, config, "walk_away");
    }
    return jumpToPhase(state, current, "tease", nowMs + SCRAP_TEASE_MS);
  }

  return {
    ...state,
    sessions: state.sessions.filter((item) => item.id !== current.id),
  };
}

function blockedNpcApproachGuestIds(raw: readonly string[] | undefined): Set<string> {
  const out = new Set<string>();
  if (!raw) return out;
  for (const id of raw) {
    const key = id.trim().toLowerCase();
    if (key) out.add(key);
  }
  return out;
}

function guestBlocksNpcApproach(guestId: string, blocked: Set<string>): boolean {
  return blocked.size > 0 && blocked.has(guestId.trim().toLowerCase());
}

function nearestPair(
  npcs: readonly ScrapActor[],
  guests: readonly ScrapGuest[],
  radius: number,
  state: ScrapWorldState,
  nowMs: number,
  blockedGuestIds: Set<string>
): { npc: ScrapActor; guest: ScrapGuest; gap: number } | null {
  let best: { npc: ScrapActor; guest: ScrapGuest; gap: number } | null = null;
  for (const npc of npcs) {
    if (!canBorrowNpc(npc, state, nowMs)) continue;
    for (const guest of guests) {
      if (guestBlocksNpcApproach(guest.id, blockedGuestIds)) continue;
      if (!canHassleGuest(state, guest.id, nowMs)) continue;
      const gap = dist(npc.x, npc.z, guest.x, guest.z);
      if (gap > radius) continue;
      if (!best || gap < best.gap) best = { npc, guest, gap };
    }
  }
  return best;
}

function cardsFor(session: ScrapSession): readonly ScrapBeatCard[] {
  if (session.phase === "approach") return SCRAP_APPROACH_CARDS;
  if (session.phase === "tease") return SCRAP_TEASE_CARDS;
  if (session.phase === "escalate") return SCRAP_ESCALATE_CARDS;
  if (session.phase === "challenge" || session.phase === "fight") {
    return session.phase === "fight" ? SCRAP_FIGHT_CARDS : SCRAP_CHALLENGE_CARDS;
  }
  if (session.outcome === "player_win") return SCRAP_PLAYER_WIN_CARDS;
  if (session.outcome === "npc_win") return SCRAP_NPC_WIN_CARDS;
  return SCRAP_WALK_AWAY_CARDS;
}

export function intentForSession(
  session: ScrapSession,
  npc: ScrapActor | undefined,
  guest: ScrapGuest | undefined,
  nowMs = 0
): ScrapIntent {
  if (session.phase === "cooldown") {
    if (npc && guest) {
      const away = scrapFleePoint(npc.x, npc.z, guest.x, guest.z, SCRAP_SPLIT_M);
      return { kind: "retreat", npcIndex: session.npcIndex, awayX: away.x, awayZ: away.z };
    }
    return { kind: "return_to_job", npcIndex: session.npcIndex };
  }
  if (!npc || !guest) return { kind: "return_to_job", npcIndex: session.npcIndex };
  if (session.phase === "approach") {
    const stand = scrapStandOff(npc.x, npc.z, guest.x, guest.z);
    return {
      kind: "walk_to_guest",
      npcIndex: session.npcIndex,
      guestX: guest.x,
      guestZ: guest.z,
      standX: stand.x,
      standZ: stand.z,
    };
  }
  if (session.phase === "fight") {
    const gap = dist(npc.x, npc.z, guest.x, guest.z);
    const stand =
      gap > SCRAP_FIGHT_PRESS_M + 0.35 || gap < SCRAP_FIGHT_MIN_M
        ? scrapStandOff(npc.x, npc.z, guest.x, guest.z, SCRAP_FIGHT_PRESS_M)
        : scrapRingOrbit(guest.x, guest.z, npc.x, npc.z, nowMs, session.seed, SCRAP_FIGHT_PRESS_M);
    if (gap > SCRAP_FIGHT_PRESS_M + 0.55 || gap < SCRAP_FIGHT_MIN_M - 0.15) {
      return {
        kind: "walk_to_guest",
        npcIndex: session.npcIndex,
        guestX: guest.x,
        guestZ: guest.z,
        standX: stand.x,
        standZ: stand.z,
      };
    }
    return {
      kind: "guard_up",
      npcIndex: session.npcIndex,
      guestX: guest.x,
      guestZ: guest.z,
      standX: stand.x,
      standZ: stand.z,
      beat: Math.floor((nowMs - session.startedAtMs) / SCRAP_GUARD_BEAT_MS),
      hurt: false,
    };
  }
  if (session.phase === "resolve" && session.outcome === "player_win") {
    return { kind: "knockout", npcIndex: session.npcIndex, guestX: guest.x, guestZ: guest.z };
  }
  if (session.phase === "resolve" && session.outcome === "npc_win") {
    return {
      kind: "face_guest",
      npcIndex: session.npcIndex,
      guestX: guest.x,
      guestZ: guest.z,
      line: null,
      emote: SCRAP_GLOAT_MARKER,
      holdMs: 2200,
    };
  }
  const card = pickCard(cardsFor(session), session.seed, session.beatSequence);
  const squaring =
    session.phase === "tease" || session.phase === "challenge" || session.phase === "escalate";
  return {
    kind: "face_guest",
    npcIndex: session.npcIndex,
    guestX: guest.x,
    guestZ: guest.z,
    line: pickLine(card, session.seed, session.beatSequence),
    emote: squaring ? SCRAP_GUARD_MARKER : card.emote,
    holdMs: card.holdMs,
  };
}

export function planScrapTick(input: {
  nowMs: number;
  config: ScrapConfig;
  state: ScrapWorldState;
  npcs: readonly ScrapActor[];
  guests: readonly ScrapGuest[];
  playerChallengeNpcIndex: number | null;
  playerId: string | null;
  playerChallengeExplicit?: boolean;
  playerAcceptFight?: boolean;
  playerLeaving?: boolean;
  playerStill?: boolean;
  playerEmoted?: boolean;
  maxBackers?: number;
  fightResult?: Exclude<ScrapOutcome, "pending" | "defused"> | null;
  playerUnavailable?: boolean;
  npcApproachBlockedGuestIds?: readonly string[];
  resultProceeded?: boolean;
}): { state: ScrapWorldState; intents: ScrapIntent[] } {
  if (!input.config.enabled) {
    return { state: emptyScrapWorldState(), intents: [] };
  }

  const npcApproachBlocked = blockedNpcApproachGuestIds(input.npcApproachBlockedGuestIds);

  let state = {
    ...input.state,
    sessions: [...input.state.sessions],
    npcCooldownUntil: { ...input.state.npcCooldownUntil },
    guestCooldownUntil: { ...input.state.guestCooldownUntil },
  };

  for (const session of [...state.sessions]) {
    state = advanceSession(
      state,
      session,
      input.nowMs,
      input.config,
      npcOf(input.npcs, session.npcIndex),
      guestOf(input.guests, session.guestId),
      input.fightResult ?? null,
      {
        acceptFight: input.playerAcceptFight === true,
        leaving: input.playerLeaving === true,
        still: input.playerStill === true,
        emoted: input.playerEmoted === true,
        resultProceeded: input.resultProceeded === true,
        unavailable: input.playerUnavailable === true,
      }
    );
  }

  if (npcApproachBlocked.size > 0) {
    for (const session of [...state.sessions]) {
      if (session.initiator !== "npc") continue;
      if (!guestBlocksNpcApproach(session.guestId, npcApproachBlocked)) continue;
      if (session.phase === "fight" || session.phase === "resolve" || session.phase === "cooldown") {
        continue;
      }
      state = finishSession(state, session, input.nowMs, input.config, "walk_away");
    }
  }

  if (
    input.playerUnavailable !== true &&
    input.config.playerCanInitiate &&
    input.playerChallengeNpcIndex != null &&
    input.playerId &&
    activeCount(state) < input.config.maxConcurrent
  ) {
    const npc = npcOf(input.npcs, input.playerChallengeNpcIndex);
    const explicit = input.playerChallengeExplicit === true;
    let guest = input.playerId ? guestOf(input.guests, input.playerId) : undefined;
    if (explicit && npc && !guest && input.playerId) {
      guest = { id: input.playerId.trim().toLowerCase(), x: npc.x, z: npc.z };
    }
    const inRange =
      npc &&
      guest &&
      (explicit || dist(npc.x, npc.z, guest.x, guest.z) <= input.config.playerInitiateRadiusM);
    if (
      npc &&
      guest &&
      inRange &&
      (explicit || npc.interruptible) &&
      !scrapLeasedNpcIndexes(state).has(npc.npcIndex) &&
      (explicit || (canBorrowNpc(npc, state, input.nowMs) && canHassleGuest(state, guest.id, input.nowMs)))
    ) {
      state = startArrivedOrApproach(
        state,
        input.nowMs,
        "player",
        npc,
        guest,
        input.npcs,
        input.maxBackers ?? 0
      );
      const newest = state.sessions[state.sessions.length - 1];
      if (
        newest &&
        newest.initiator === "player" &&
        newest.startedAtMs === input.nowMs &&
        newest.phase !== "fight" &&
        newest.phase !== "resolve" &&
        newest.phase !== "cooldown"
      ) {
        const close = dist(npc.x, npc.z, guest.x, guest.z) <= input.config.playerInitiateRadiusM;
        if (input.playerAcceptFight === true || (explicit && close)) {
          state = jumpToFight(state, newest, input.nowMs);
        }
      }
    }
  }

  const npcReady =
    input.playerUnavailable !== true &&
    input.config.npcCanInitiate &&
    activeCount(state) < input.config.maxConcurrent &&
    (state.lastNpcStartAtMs === 0 ||
      input.nowMs - state.lastNpcStartAtMs >= input.config.npcApproachEverySeconds * 1000);

  if (npcReady) {
    const pair = nearestPair(
      input.npcs,
      input.guests,
      input.config.approachRadiusM,
      state,
      input.nowMs,
      npcApproachBlocked
    );
    if (pair) {
      state = startArrivedOrApproach(
        state,
        input.nowMs,
        "npc",
        pair.npc,
        pair.guest,
        input.npcs,
        input.maxBackers ?? 0
      );
    }
  }

  const intents: ScrapIntent[] = [];
  for (const session of state.sessions) {
    const boss = npcOf(input.npcs, session.npcIndex);
    const guest = guestOf(input.guests, session.guestId);
    intents.push(intentForSession(session, boss, guest, input.nowMs));
    if (!boss || !guest) continue;
    const solid = session.phase === "challenge" || session.phase === "fight";
    session.backerIndexes.forEach((backerIndex, slot) => {
      if (session.phase === "cooldown") {
        intents.push({ kind: "return_to_job", npcIndex: backerIndex });
        return;
      }
      const stand = scrapBackerSlot(boss, guest, slot, session.backerIndexes.length);
      intents.push({
        kind: "back_crowd",
        npcIndex: backerIndex,
        guestX: guest.x,
        guestZ: guest.z,
        standX: stand.x,
        standZ: stand.z,
        emote: solid ? "handsair" : "",
        solid,
      });
    });
  }
  return { state, intents };
}
