import { scrapHookSide, scrapMove, type ScrapMoveKind } from "./scrap-moves";
import { SCRAP_HYPE_CLAP_MS } from "./scrap-fight";

export const SCRAP_GLOVE_PUNCH_MS = 380;
export const SCRAP_GLOVE_UPPERCUT_MS = 480;
export const SCRAP_GLOVE_COMBO_MS = 620;

export type ScrapHitBand = "high" | "mid" | "low";
export type ScrapPunchKind = ScrapMoveKind;

export const SCRAP_GLOVE_SCALE = 1.7;
export const SCRAP_GLOVE_LEFT_REST = { x: -0.24, y: -0.19, z: 0.58 };
export const SCRAP_GLOVE_RIGHT_REST = { x: 0.24, y: -0.19, z: 0.58 };
export const SCRAP_GLOVE_LEFT_REST_ROT = { x: -62, y: 30, z: 50 };
export const SCRAP_GLOVE_RIGHT_REST_ROT = { x: -62, y: -30, z: -50 };

export function scrapFightBand(faceY: number): ScrapHitBand {
  if (faceY >= 0.16) return "high";
  if (faceY <= -0.16) return "low";
  return "mid";
}

export function scrapGlovePunchDuration(kind: ScrapPunchKind): number {
  if (kind === "combo") return Math.max(SCRAP_GLOVE_COMBO_MS, scrapMove(kind).durationMs);
  if (kind === "uppercut") return Math.max(SCRAP_GLOVE_UPPERCUT_MS, scrapMove(kind).durationMs);
  return scrapMove(kind).durationMs;
}

export function scrapGlovePunchHand(
  kind: ScrapPunchKind,
  elapsedMs: number
): "left" | "right" | "both" | null {
  if (elapsedMs <= 0) return null;
  const dur = scrapGlovePunchDuration(kind);
  if (elapsedMs >= dur) return null;
  const hook = scrapHookSide(kind);
  if (hook) return hook;
  if (kind === "jab") return "left";
  if (kind === "cross") return "right";
  if (kind === "uppercut") return "right";
  if (kind === "front_kick") return null;
  if (elapsedMs < 300) return "left";
  if (elapsedMs < 340) return "both";
  return "right";
}

export function scrapGloveHandElapsed(
  kind: ScrapPunchKind,
  isRight: boolean,
  elapsedMs: number
): number {
  const hook = scrapHookSide(kind);
  if (hook) return (hook === "right") === isRight ? elapsedMs : 0;
  if (kind === "jab") return isRight ? 0 : elapsedMs;
  if (kind === "cross" || kind === "uppercut") return isRight ? elapsedMs : 0;
  if (kind === "front_kick") return 0;
  if (!isRight) {
    if (elapsedMs <= 0 || elapsedMs >= 300) return 0;
    return (elapsedMs / 300) * SCRAP_GLOVE_PUNCH_MS;
  }
  if (elapsedMs < 260) return 0;
  const local = elapsedMs - 260;
  if (local >= 300) return 0;
  return (local / 300) * SCRAP_GLOVE_PUNCH_MS;
}

export interface ScrapGlovePose {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
}

export function scrapGlovePunchWeight(elapsedMs: number, durationMs = SCRAP_GLOVE_PUNCH_MS): number {
  if (elapsedMs <= 0 || elapsedMs >= durationMs) return 0;
  if (elapsedMs < 45) return -0.35 * (elapsedMs / 45);
  const driveEnd = Math.min(135, durationMs * 0.36);
  if (elapsedMs < driveEnd) {
    const u = (elapsedMs - 45) / (driveEnd - 45);
    return -0.35 + 1.35 * u * u;
  }
  const holdEnd = Math.min(driveEnd + 150, durationMs * 0.82);
  if (elapsedMs < holdEnd) return 1;
  const u = (elapsedMs - holdEnd) / (durationMs - holdEnd);
  return Math.max(0, 1 - u * u);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpPose(a: ScrapGlovePose, b: ScrapGlovePose, t: number): ScrapGlovePose {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
    rx: lerp(a.rx, b.rx, t),
    ry: lerp(a.ry, b.ry, t),
    rz: lerp(a.rz, b.rz, t),
  };
}

function smoothstep(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

function hitY(band: ScrapHitBand): number {
  if (band === "high") return -0.05;
  if (band === "low") return -0.3;
  return -0.14;
}

export function scrapGuardBob(
  isRight: boolean,
  nowMs: number,
  hurtElapsedMs = Infinity
): { x: number; y: number; z: number; rx: number; rz: number } {
  const t = nowMs / 1000;
  const side = isRight ? 1 : -1;
  const bob = Math.sin(t * 2.4) * 0.018;
  const sway = Math.sin(t * 1.3 + (isRight ? 0 : Math.PI)) * 0.012;
  const breathe = Math.sin(t * 0.9) * 0.008;
  let hurtY = 0;
  let hurtRx = 0;
  let hurtZ = 0;
  if (hurtElapsedMs >= 0 && hurtElapsedMs < 420) {
    const u = hurtElapsedMs / 420;
    const k = u < 0.18 ? u / 0.18 : 1 - (u - 0.18) / 0.82;
    hurtY = -0.09 * k;
    hurtZ = -0.12 * k;
    hurtRx = 26 * k;
  }
  return {
    x: sway * side,
    y: bob + breathe + hurtY,
    z: hurtZ,
    rx: Math.sin(t * 2.4) * 3 + hurtRx,
    rz: side * Math.sin(t * 1.3) * 2.5,
  };
}

export type ScrapDefendHands = "both" | "left" | "right" | null;

export function scrapDefendGuard(isRight: boolean, hands: ScrapDefendHands): ScrapGlovePose {
  if (!hands) return { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  const up =
    hands === "both" || (hands === "right" && isRight) || (hands === "left" && !isRight);
  if (up) {
    return {
      x: (isRight ? -1 : 1) * 0.13,
      y: 0.17,
      z: -0.08,
      rx: -12,
      ry: (isRight ? 1 : -1) * 12,
      rz: 0,
    };
  }
  return {
    x: (isRight ? 1 : -1) * 0.05,
    y: -0.08,
    z: -0.05,
    rx: 10,
    ry: 0,
    rz: 0,
  };
}

export function scrapDodgeGuard(
  isRight: boolean,
  dodgeDir: "left" | "right" | null,
  lean: number
): ScrapGlovePose {
  if (!dodgeDir || lean <= 0) return { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  const covering = dodgeDir === "left" ? isRight : !isRight;
  const k = lean;
  if (covering) {
    return {
      x: (isRight ? -1 : 1) * 0.05 * k,
      y: 0.28 * k,
      z: 0.08 * k,
      rx: -18 * k,
      ry: (isRight ? -1 : 1) * 8 * k,
      rz: (isRight ? -1 : 1) * 6 * k,
    };
  }
  return {
    x: (isRight ? 1 : -1) * 0.04 * k,
    y: -0.06 * k,
    z: -0.04 * k,
    rx: 8 * k,
    ry: 0,
    rz: 0,
  };
}

function straightPose(
  isRight: boolean,
  elapsedMs: number,
  band: ScrapHitBand
): ScrapGlovePose {
  const rest = isRight ? SCRAP_GLOVE_RIGHT_REST : SCRAP_GLOVE_LEFT_REST;
  const restRot = isRight ? SCRAP_GLOVE_RIGHT_REST_ROT : SCRAP_GLOVE_LEFT_REST_ROT;
  const side = isRight ? 1 : -1;
  const w = scrapGlovePunchWeight(elapsedMs, SCRAP_GLOVE_PUNCH_MS);
  if (w <= 0) {
    const pull = -w;
    return {
      x: rest.x + side * 0.06 * pull,
      y: rest.y - 0.04 * pull,
      z: rest.z - 0.16 * pull,
      rx: restRot.x - 10 * pull,
      ry: restRot.y + side * 8 * pull,
      rz: restRot.z,
    };
  }
  const arc = {
    x: side * 0.27,
    y: -0.2,
    z: 0.7,
    rx: -40,
    ry: side * -22,
    rz: side * -8,
  };
  const hit = { x: side * 0.1, y: hitY(band), z: 0.9 };
  const hitRot = { x: -22, y: side * -17, z: side * 30 };
  const t = w;
  if (t < 0.48) {
    const u = t / 0.48;
    return {
      x: lerp(rest.x, arc.x, u),
      y: lerp(rest.y, arc.y, u),
      z: lerp(rest.z, arc.z, u),
      rx: lerp(restRot.x, arc.rx, u),
      ry: lerp(restRot.y, arc.ry, u),
      rz: lerp(restRot.z, arc.rz, u),
    };
  }
  const u = (t - 0.48) / 0.52;
  return {
    x: lerp(arc.x, hit.x, u),
    y: lerp(arc.y, hit.y, u),
    z: lerp(arc.z, hit.z, u),
    rx: lerp(arc.rx, hitRot.x, u),
    ry: lerp(arc.ry, hitRot.y, u),
    rz: lerp(arc.rz, hitRot.z, u),
  };
}

function hookPose(isRight: boolean, phase: number, band: ScrapHitBand): ScrapGlovePose {
  const rest = isRight ? SCRAP_GLOVE_RIGHT_REST : SCRAP_GLOVE_LEFT_REST;
  const rot = isRight ? SCRAP_GLOVE_RIGHT_REST_ROT : SCRAP_GLOVE_LEFT_REST_ROT;
  const guard = { ...rest, rx: rot.x, ry: rot.y, rz: rot.z };
  if (phase <= 0 || phase >= 1) return guard;

  const side = isRight ? 1 : -1;
  const chamber = { x: side * 0.43, y: -0.19, z: 0.48, rx: -52, ry: side * -54, rz: side * -55 };
  const arc = { x: side * 0.49, y: hitY(band), z: 0.72, rx: -35, ry: side * -37, rz: side * -65 };
  const contact = { x: side * -0.09, y: hitY(band), z: 0.89, rx: -24, ry: side * 45, rz: side * -78 };
  const follow = { x: side * -0.22, y: hitY(band) - 0.08, z: 0.76, rx: -22, ry: side * 61, rz: side * -70 };
  if (phase < 0.23) return lerpPose(guard, chamber, smoothstep(phase / 0.23));
  if (phase < 0.36) return lerpPose(chamber, arc, (phase - 0.23) / 0.13);
  if (phase < 0.5) return lerpPose(arc, contact, (phase - 0.36) / 0.14);
  if (phase < 0.64) return lerpPose(contact, follow, 1 - (1 - (phase - 0.5) / 0.14) ** 2);
  return lerpPose(follow, guard, smoothstep((phase - 0.64) / 0.36));
}

function uppercutPose(elapsedMs: number): ScrapGlovePose {
  const rest: ScrapGlovePose = {
    ...SCRAP_GLOVE_RIGHT_REST,
    rx: SCRAP_GLOVE_RIGHT_REST_ROT.x,
    ry: SCRAP_GLOVE_RIGHT_REST_ROT.y,
    rz: SCRAP_GLOVE_RIGHT_REST_ROT.z,
  };
  const dur = SCRAP_GLOVE_UPPERCUT_MS;
  if (elapsedMs <= 0 || elapsedMs >= dur) return rest;

  const chamber: ScrapGlovePose = {
    x: 0.18,
    y: -0.56,
    z: 0.44,
    rx: -20,
    ry: -12,
    rz: 150,
  };
  const hit: ScrapGlovePose = {
    x: 0.05,
    y: 0.06,
    z: 0.74,
    rx: -66,
    ry: -6,
    rz: 180,
  };

  const t = elapsedMs / dur;
  if (t < 0.2) {
    return lerpPose(rest, chamber, (t / 0.2) ** 0.7);
  }
  if (t < 0.42) {
    const u = (t - 0.2) / 0.22;
    return lerpPose(chamber, hit, u * u);
  }
  if (t < 0.8) return hit;
  const u = (t - 0.8) / 0.2;
  return lerpPose(hit, rest, u * u);
}

export function scrapGloveViewPose(
  isRight: boolean,
  elapsedMs: number,
  band: ScrapHitBand = "mid",
  kind: ScrapPunchKind = isRight ? "cross" : "jab"
): ScrapGlovePose {
  const handMs = scrapGloveHandElapsed(kind, isRight, elapsedMs);
  if (handMs <= 0) {
    const rest = isRight ? SCRAP_GLOVE_RIGHT_REST : SCRAP_GLOVE_LEFT_REST;
    const restRot = isRight ? SCRAP_GLOVE_RIGHT_REST_ROT : SCRAP_GLOVE_LEFT_REST_ROT;
    return { ...rest, ...{ rx: restRot.x, ry: restRot.y, rz: restRot.z } };
  }
  if (kind === "uppercut") return uppercutPose(handMs);
  if (scrapHookSide(kind)) return hookPose(isRight, handMs / scrapGlovePunchDuration(kind), band);
  return straightPose(isRight, handMs, band);
}

export function scrapKickHidesGloves(
  kind: ScrapPunchKind,
  elapsedMs: number,
  guardHands: ScrapDefendHands = null
): boolean {
  if (kind !== "front_kick") return false;
  if (guardHands) return false;
  return elapsedMs > 0 && elapsedMs < scrapGlovePunchDuration(kind);
}

export function scrapGloveTuckPose(isRight: boolean): ScrapGlovePose {
  const rest = isRight ? SCRAP_GLOVE_RIGHT_REST : SCRAP_GLOVE_LEFT_REST;
  const restRot = isRight ? SCRAP_GLOVE_RIGHT_REST_ROT : SCRAP_GLOVE_LEFT_REST_ROT;
  const side = isRight ? 1 : -1;
  return {
    x: rest.x + side * 0.04,
    y: rest.y - 0.38,
    z: rest.z - 0.16,
    rx: restRot.x + 18,
    ry: restRot.y,
    rz: restRot.z,
  };
}

export function scrapHypeClapPose(isRight: boolean, elapsedMs: number): ScrapGlovePose {
  const rest = isRight ? SCRAP_GLOVE_RIGHT_REST : SCRAP_GLOVE_LEFT_REST;
  const restRot = isRight ? SCRAP_GLOVE_RIGHT_REST_ROT : SCRAP_GLOVE_LEFT_REST_ROT;
  const restPose: ScrapGlovePose = { ...rest, rx: restRot.x, ry: restRot.y, rz: restRot.z };
  if (elapsedMs <= 0 || elapsedMs >= SCRAP_HYPE_CLAP_MS) return restPose;
  const side = isRight ? 1 : -1;
  const cock: ScrapGlovePose = {
    x: side * 0.58,
    y: -0.46,
    z: 0.4,
    rx: -28,
    ry: side * 32,
    rz: side * -26,
  };
  const hit: ScrapGlovePose = {
    x: side * 0.055,
    y: -0.34,
    z: 0.62,
    rx: -30,
    ry: side * -28,
    rz: side * 22,
  };
  const t = elapsedMs / SCRAP_HYPE_CLAP_MS;
  if (t < 0.22) return lerpPose(restPose, cock, smoothstep(t / 0.22));
  if (t < 0.48) return lerpPose(cock, hit, ((t - 0.22) / 0.26) ** 1.7);
  if (t < 0.72) return hit;
  return lerpPose(hit, restPose, smoothstep((t - 0.72) / 0.28));
}
