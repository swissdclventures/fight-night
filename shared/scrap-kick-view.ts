import { scrapMove } from "./scrap-moves";

export const SCRAP_KICK_IMPACT_AT = 0.57;
export const SCRAP_KICK_SHOE_SCALE = 3;
export const SCRAP_INCOMING_KICK_CONTACT_AT = 0.7;

export interface ScrapKickViewPose {
  visible: boolean;
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

export function scrapKickViewDuration(): number {
  return scrapMove("front_kick").durationMs;
}

export const SCRAP_KICK_SHIN_M = 0.42;

interface KneeKey {
  kneeX: number;
  kneeY: number;
  kneeZ: number;
  rx: number;
  ry: number;
  rz: number;
}

function ankleFrom(key: KneeKey): ScrapKickViewPose {
  const rad = (key.rx * Math.PI) / 180;
  return {
    visible: true,
    x: key.kneeX,
    y: key.kneeY - Math.cos(rad) * SCRAP_KICK_SHIN_M,
    z: key.kneeZ - Math.sin(rad) * SCRAP_KICK_SHIN_M,
    rx: key.rx,
    ry: key.ry,
    rz: key.rz,
  };
}

export function scrapKickViewPose(elapsedMs: number): ScrapKickViewPose {
  const durationMs = scrapKickViewDuration();
  const hidden: ScrapKickViewPose = {
    visible: false,
    x: 0.16,
    y: -1.15,
    z: 0.28,
    rx: 22,
    ry: 8,
    rz: 6,
  };
  if (elapsedMs <= 0 || elapsedMs >= durationMs) return hidden;

  const t = elapsedMs / durationMs;
  const chamber = ankleFrom({ kneeX: 0.2, kneeY: -0.5, kneeZ: 0.38, rx: -20, ry: 12, rz: 10 });
  const whip = ankleFrom({ kneeX: 0.16, kneeY: -0.46, kneeZ: 0.42, rx: -70, ry: 8, rz: 7 });
  const impact = ankleFrom({ kneeX: 0.12, kneeY: -0.42, kneeZ: 0.45, rx: -105, ry: -14, rz: 16 });
  const refold = ankleFrom({ kneeX: 0.18, kneeY: -0.5, kneeZ: 0.4, rx: -30, ry: 10, rz: 8 });

  let u: number;
  let from: ScrapKickViewPose;
  let to: ScrapKickViewPose;
  if (t < 0.3) {
    u = clamp01(t / 0.3);
    from = hidden;
    to = chamber;
  } else if (t < 0.45) {
    u = clamp01((t - 0.3) / 0.15);
    u = 1 - (1 - u) ** 2;
    from = chamber;
    to = whip;
  } else if (t < SCRAP_KICK_IMPACT_AT) {
    u = clamp01((t - 0.45) / (SCRAP_KICK_IMPACT_AT - 0.45));
    u = 1 - (1 - u) ** 3;
    from = whip;
    to = impact;
  } else if (t < 0.68) {
    u = 1;
    from = impact;
    to = impact;
  } else if (t < 0.85) {
    u = clamp01((t - 0.68) / 0.17);
    from = impact;
    to = refold;
  } else {
    u = clamp01((t - 0.85) / 0.15);
    u = u * u;
    from = refold;
    to = hidden;
  }

  return {
    visible: true,
    x: lerp(from.x, to.x, u),
    y: lerp(from.y, to.y, u),
    z: lerp(from.z, to.z, u),
    rx: lerp(from.rx, to.rx, u),
    ry: lerp(from.ry, to.ry, u),
    rz: lerp(from.rz, to.rz, u),
  };
}

export function scrapIncomingKickPose(
  elapsedMs: number,
  durationMs: number
): ScrapKickViewPose {
  const hidden: ScrapKickViewPose = {
    visible: false,
    x: 0.34,
    y: -0.34,
    z: 1.5,
    rx: 42,
    ry: -8,
    rz: -5,
  };
  if (durationMs <= 0 || elapsedMs <= 0 || elapsedMs >= durationMs) return hidden;

  const t = clamp01(elapsedMs / durationMs);
  const chamber: ScrapKickViewPose = {
    visible: true,
    x: 0.34,
    y: -0.28,
    z: 1.42,
    rx: 48,
    ry: -10,
    rz: -6,
  };
  const contact: ScrapKickViewPose = {
    visible: true,
    x: 0.03,
    y: -0.08,
    z: 0.54,
    rx: 84,
    ry: -2,
    rz: -1,
  };
  const recoil: ScrapKickViewPose = {
    visible: true,
    x: 0.24,
    y: -0.25,
    z: 1.15,
    rx: 58,
    ry: -7,
    rz: -4,
  };

  let from = chamber;
  let to = contact;
  let u = 0;
  if (t < 0.2) {
    from = hidden;
    to = chamber;
    u = 1 - (1 - t / 0.2) ** 2;
  } else if (t < SCRAP_INCOMING_KICK_CONTACT_AT) {
    from = chamber;
    to = contact;
    const travel = (t - 0.2) / (SCRAP_INCOMING_KICK_CONTACT_AT - 0.2);
    u = 1 - (1 - travel) ** 3;
  } else if (t < 0.78) {
    from = contact;
    to = contact;
    u = 1;
  } else {
    from = contact;
    to = recoil;
    u = ((t - 0.78) / 0.22) ** 2;
  }

  return {
    visible: true,
    x: lerp(from.x, to.x, u),
    y: lerp(from.y, to.y, u),
    z: lerp(from.z, to.z, u),
    rx: lerp(from.rx, to.rx, u),
    ry: lerp(from.ry, to.ry, u),
    rz: lerp(from.rz, to.rz, u),
  };
}

export function scrapIncomingTellPose(
  side: "left" | "right",
  settle: number
): ScrapKickViewPose {
  const k = clamp01(settle);
  const dir = side === "right" ? 1 : -1;
  const chamber = { x: dir * 0.42, y: -0.08, z: 0.72, rx: -18, ry: dir * 22, rz: dir * 8 };
  const hit = { x: dir * 0.1, y: 0.04, z: 1.12, rx: -6, ry: dir * 8, rz: dir * 4 };
  const ease = 1 - (1 - k) ** 2;
  return {
    visible: true,
    x: lerp(chamber.x, hit.x, ease),
    y: lerp(chamber.y, hit.y, ease),
    z: lerp(chamber.z, hit.z, ease),
    rx: lerp(chamber.rx, hit.rx, ease),
    ry: lerp(chamber.ry, hit.ry, ease),
    rz: lerp(chamber.rz, hit.rz, ease),
  };
}
