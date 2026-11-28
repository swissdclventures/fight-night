import {
  SCRAP_COUNTER_WINDOW_MS,
  SCRAP_DOUBLE_GUARD_CHIP_FRACTION,
  SCRAP_DOUBLE_GUARD_DRAIN_PER_SEC,
  SCRAP_FIGHT_PUNCH_COOLDOWN_MS,
  SCRAP_FIGHT_EXPOSED_MS,
  SCRAP_GUARD_CHIP_FRACTION,
  SCRAP_GUARD_DRAIN_PER_SEC,
  SCRAP_GUARD_MIN_STAMINA,
  SCRAP_PERFECT_GUARD_MS,
  SCRAP_STAMINA_REGEN_PER_SEC,
  SCRAP_ALIGN_MATCH,
  scrapHypeClapping,
  scrapHypePowerLive,
  scrapKoStyleFor,
  scrapPunchDamage,
  type ScrapDefendHands,
  type ScrapFightState,
  type ScrapKoStyle,
} from "./scrap-fight";
import { scrapMove, type ScrapMoveKind } from "./scrap-moves";

export const SCRAP_PVP_TOPIC = "scrap-human.pvp";
export const SCRAP_PVP_HP = 8;
export const SCRAP_PVP_HELLO_MS = 1000;
export const SCRAP_PVP_SILENT_MS = 8000;
export const SCRAP_PVP_HANDSHAKE_MS = 6000;
export const SCRAP_PVP_RANGE_SLACK_M = 0.45;
export const SCRAP_PVP_MAX_INCOMING = 3;

export const SCRAP_PVP_TELL_MS: Readonly<Record<ScrapMoveKind, number>> = {
  jab: 260,
  cross: 340,
  left_hook: 300,
  right_hook: 300,
  uppercut: 380,
  combo: 360,
  front_kick: 440,
};

export type ScrapPvpBlockCue = "left" | "right" | "both";

export function scrapPvpBlockCue(move: ScrapMoveKind): ScrapPvpBlockCue {
  if (move === "jab" || move === "left_hook") return "right";
  if (move === "cross" || move === "right_hook") return "left";
  return "both";
}

export function scrapPvpBlocks(hands: ScrapDefendHands, move: ScrapMoveKind): boolean {
  if (!hands) return false;
  if (hands === "both") return true;
  return scrapPvpBlockCue(move) === hands;
}

export function scrapPvpDamage(move: ScrapMoveKind, charge: number, max: boolean, counter = false): number {
  const base = scrapPunchDamage(max ? "turbo" : "close", max ? 1 : charge);
  return base * scrapMove(move).damageMultiplier * (counter ? 1.18 : 1);
}

export function scrapPvpInReach(move: ScrapMoveKind, distanceM: number, slackM = SCRAP_PVP_RANGE_SLACK_M): boolean {
  if (!Number.isFinite(distanceM)) return false;
  const spec = scrapMove(move);
  return distanceM >= spec.minRangeM - slackM && distanceM <= spec.maxRangeM + slackM;
}

export function scrapPvpBoutId(leftId: string, rightId: string): string {
  return `${leftId.trim().toLowerCase()}|${rightId.trim().toLowerCase()}`;
}

export type ScrapPvpHitResult = "landed" | "blocked" | "perfect" | "whiff";

export type ScrapPvpMsg =
  | { t: "hello"; bout: string; from: string }
  | {
      t: "swing";
      bout: string;
      from: string;
      id: number;
      move: ScrapMoveKind;
      charge: number;
      max: boolean;
      counter: boolean;
    }
  | {
      t: "hit";
      bout: string;
      from: string;
      id: number;
      result: ScrapPvpHitResult;
      damage: number;
      hp: number;
      maxHp: number;
      ko: ScrapKoStyle | null;
    }
  | { t: "leave"; bout: string; from: string };

const MOVES: readonly ScrapMoveKind[] = ["jab", "cross", "left_hook", "right_hook", "uppercut", "combo", "front_kick"];
const RESULTS: readonly ScrapPvpHitResult[] = ["landed", "blocked", "perfect", "whiff"];
const KO_STYLES: readonly ScrapKoStyle[] = [
  "fly_back", "slam", "crumple", "face_down", "knees", "spin",
  "daze", "stagger", "roll", "three_point", "crouch", "heap",
];

function num(v: unknown, lo: number, hi: number): number | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  return Math.min(hi, Math.max(lo, v));
}

export function parseScrapPvpMsg(raw: unknown): ScrapPvpMsg | null {
  if (!raw || typeof raw !== "object") return null;
  const m = raw as Record<string, unknown>;
  const bout = typeof m.bout === "string" ? m.bout : "";
  const from = typeof m.from === "string" ? m.from.trim().toLowerCase() : "";
  if (!bout || !from) return null;
  if (m.t === "hello" || m.t === "leave") return { t: m.t, bout, from };
  if (m.t === "swing") {
    const move = MOVES.find((k) => k === m.move);
    const id = num(m.id, 0, 1e9);
    const charge = num(m.charge, 0, 1);
    if (!move || id === null || charge === null) return null;
    return { t: "swing", bout, from, id, move, charge, max: m.max === true, counter: m.counter === true };
  }
  if (m.t === "hit") {
    const result = RESULTS.find((r) => r === m.result);
    const id = num(m.id, 0, 1e9);
    const damage = num(m.damage, 0, 99);
    const maxHp = num(m.maxHp, 1, 99);
    const hp = num(m.hp, 0, 99);
    if (!result || id === null || damage === null || maxHp === null || hp === null) return null;
    const ko = KO_STYLES.find((k) => k === m.ko) ?? null;
    return { t: "hit", bout, from, id, result, damage, hp: Math.min(hp, maxHp), maxHp, ko };
  }
  return null;
}

export function scrapPvpTick(
  state: ScrapFightState,
  nowMs: number,
  defendHands: ScrapDefendHands
): ScrapFightState {
  if (state.outcome !== "pending") return state;
  const hands = scrapHypeClapping(state, nowMs) ? null : defendHands;
  const dtMs = Math.min(250, Math.max(0, nowMs - state.lastTickAtMs));
  const drain = hands === "both" ? SCRAP_DOUBLE_GUARD_DRAIN_PER_SEC : SCRAP_GUARD_DRAIN_PER_SEC;
  const delta = hands ? -(drain * dtMs) / 1000 : (SCRAP_STAMINA_REGEN_PER_SEC * dtMs) / 1000;
  const changed = hands !== state.guardHands;
  return {
    ...state,
    lastTickAtMs: nowMs,
    guardHands: hands,
    guardStartedAtMs: changed && hands ? nowMs : hands ? state.guardStartedAtMs : 0,
    yourStamina: Math.min(state.yourMaxStamina, Math.max(0, state.yourStamina + delta)),
  };
}

export type ScrapPvpThrow =
  | { result: "ignored"; state: ScrapFightState; reason: "grace" | "cooldown" | "tired" | "over" }
  | { result: "whiff"; state: ScrapFightState; move: ScrapMoveKind; charge: number; tooClose: boolean }
  | {
      result: "sent";
      state: ScrapFightState;
      move: ScrapMoveKind;
      charge: number;
      max: boolean;
      counter: boolean;
    };

export function scrapPvpThrow(input: {
  state: ScrapFightState;
  nowMs: number;
  move: ScrapMoveKind;
  charge: number;
  align: number;
  distanceM: number;
}): ScrapPvpThrow {
  const { state, nowMs, move } = input;
  const spec = scrapMove(move);
  if (state.outcome !== "pending") return { result: "ignored", state, reason: "over" };
  if (nowMs < state.startedAtMs) return { result: "ignored", state, reason: "grace" };
  if (scrapHypeClapping(state, nowMs)) return { result: "ignored", state, reason: "cooldown" };
  if (nowMs < state.recoveryUntilMs || nowMs - state.lastPunchAtMs < SCRAP_FIGHT_PUNCH_COOLDOWN_MS) {
    return { result: "ignored", state, reason: "cooldown" };
  }
  if (state.yourStamina < spec.staminaCost) return { result: "ignored", state, reason: "tired" };
  const charge = Math.min(1, Math.max(0, input.charge));
  const hype = scrapHypePowerLive(state, nowMs) && charge >= 0.98;
  const max = hype || (charge >= 0.95 && input.align >= SCRAP_ALIGN_MATCH);
  const counter = nowMs <= state.counterUntilMs;
  const spent: ScrapFightState = {
    ...state,
    punchIndex: state.punchIndex + 1,
    lastPunchAtMs: nowMs,
    recoveryUntilMs: nowMs + spec.recoveryMs,
    yourStamina: Math.max(0, state.yourStamina - spec.staminaCost),
    lastMove: move,
    lastCharge: charge,
    hypePowerUntilMs: hype ? 0 : state.hypePowerUntilMs,
    counterUntilMs: counter ? 0 : state.counterUntilMs,
  };
  if (!scrapPvpInReach(move, input.distanceM, 0)) {
    return {
      result: "whiff",
      state: { ...spent, lastResult: "miss", exposedUntilMs: nowMs + SCRAP_FIGHT_EXPOSED_MS },
      move,
      charge,
      tooClose: input.distanceM < spec.minRangeM,
    };
  }
  return { result: "sent", state: { ...spent, lastResult: max ? "turbo" : "close" }, move, charge, max, counter };
}

export interface ScrapPvpIncoming {
  id: number;
  move: ScrapMoveKind;
  charge: number;
  max: boolean;
  counter: boolean;
  arrivedAtMs: number;
  contactAtMs: number;
}

export function scrapPvpIncoming(
  msg: Extract<ScrapPvpMsg, { t: "swing" }>,
  nowMs: number
): ScrapPvpIncoming {
  return {
    id: msg.id,
    move: msg.move,
    charge: msg.charge,
    max: msg.max,
    counter: msg.counter,
    arrivedAtMs: nowMs,
    contactAtMs: nowMs + SCRAP_PVP_TELL_MS[msg.move],
  };
}

export function scrapPvpTellProgress(swing: ScrapPvpIncoming, nowMs: number): number {
  const span = Math.max(1, swing.contactAtMs - swing.arrivedAtMs);
  return Math.min(1, Math.max(0, (nowMs - swing.arrivedAtMs) / span));
}

export function scrapPvpResolve(input: {
  state: ScrapFightState;
  nowMs: number;
  swing: ScrapPvpIncoming;
  hands: ScrapDefendHands;
  distanceM: number;
}): { state: ScrapFightState; result: ScrapPvpHitResult; damage: number; ko: ScrapKoStyle | null } {
  const { state, nowMs, swing, hands } = input;
  if (state.outcome !== "pending") return { state, result: "whiff", damage: 0, ko: null };
  if (!scrapPvpInReach(swing.move, input.distanceM)) {
    return { state, result: "whiff", damage: 0, ko: null };
  }
  const raw = scrapPvpDamage(swing.move, swing.charge, swing.max, swing.counter);
  const exposed = nowMs < state.exposedUntilMs;
  let next: ScrapFightState;
  let result: ScrapPvpHitResult;
  let damage: number;
  if (!exposed && state.yourStamina >= SCRAP_GUARD_MIN_STAMINA && scrapPvpBlocks(hands, swing.move)) {
    const perfect = state.guardStartedAtMs > 0 && nowMs - state.guardStartedAtMs <= SCRAP_PERFECT_GUARD_MS;
    const chipShare = hands === "both" ? SCRAP_DOUBLE_GUARD_CHIP_FRACTION : SCRAP_GUARD_CHIP_FRACTION;
    damage = perfect ? 0 : raw * chipShare;
    result = perfect ? "perfect" : "blocked";
    next = {
      ...state,
      yourHp: Math.max(0, state.yourHp - damage),
      counterUntilMs: perfect ? nowMs + SCRAP_COUNTER_WINDOW_MS : state.counterUntilMs,
      yourStamina: Math.max(0, state.yourStamina - (perfect ? 2 : scrapMove(swing.move).guardPressure)),
    };
  } else {
    damage = raw;
    result = "landed";
    next = { ...state, yourHp: Math.max(0, state.yourHp - raw), hurtAtMs: nowMs, exposedUntilMs: 0 };
  }
  if (next.yourHp > 0) return { state: next, result, damage, ko: null };
  const ko = scrapKoStyleFor(state.seed, {
    move: swing.move,
    charge: swing.charge,
    turbo: swing.max,
    score: swing.max ? 100 : Math.round(swing.charge * 60),
  });
  return { state: { ...next, outcome: "npc_win", koStyle: ko }, result, damage, ko };
}

export function scrapPvpApplyHit(
  state: ScrapFightState,
  msg: Extract<ScrapPvpMsg, { t: "hit" }>,
  nowMs: number
): ScrapFightState {
  const theirMaxHp = msg.maxHp;
  const theirHp = Math.min(msg.hp, theirMaxHp);
  const next: ScrapFightState = {
    ...state,
    theirHp,
    theirMaxHp,
    landedAtMs: msg.result === "landed" ? nowMs : state.landedAtMs,
    exposedUntilMs: msg.result === "perfect" ? nowMs + SCRAP_FIGHT_EXPOSED_MS : state.exposedUntilMs,
  };
  if (state.outcome !== "pending") return next;
  if (msg.ko || theirHp <= 0) {
    return { ...next, theirHp: 0, outcome: "player_win", koStyle: msg.ko ?? state.koStyle };
  }
  return next;
}

export function scrapPvpOpponentGone(input: {
  nowMs: number;
  startedAtMs: number;
  lastHeardAtMs: number;
  present: boolean;
  absentSinceMs: number;
}): boolean {
  if (!input.present && input.absentSinceMs && input.nowMs - input.absentSinceMs >= 3000) return true;
  if (!input.lastHeardAtMs) return input.nowMs - input.startedAtMs >= SCRAP_PVP_HANDSHAKE_MS;
  return input.nowMs - input.lastHeardAtMs >= SCRAP_PVP_SILENT_MS;
}
