export const SCRAP_BAR_DRAIN_PER_SEC = 2.2;
export const SCRAP_CHIP_HOLD_MS = 220;
export const SCRAP_CHIP_DRAIN_PER_SEC = 1.1;
export const SCRAP_DMG_POP_MS = 620;
export const SCRAP_DMG_RISE_M = 0.45;
export const SCRAP_IMPACT_MS = 520;
export const SCRAP_IMPACT_MAX_SCALE = 1.45;
export const SCRAP_LOW_HEALTH_FRACTION = 0.1;
export const SCRAP_PULSE_HZ = 0.85;

export interface ScrapRgb {
  r: number;
  g: number;
  b: number;
}

export function scrapBarDrain(
  displayed: number,
  target: number,
  dtMs: number,
  perSecond: number = SCRAP_BAR_DRAIN_PER_SEC
): number {
  if (dtMs <= 0) return displayed;
  const step = (Math.max(0, perSecond) * Math.min(dtMs, 250)) / 1000;
  if (displayed > target) return Math.max(target, displayed - step);
  if (displayed < target) return Math.min(target, displayed + step);
  return target;
}

export function scrapChipDrain(
  chip: number,
  target: number,
  nowMs: number,
  lastDamageAtMs: number,
  dtMs: number
): number {
  if (nowMs - lastDamageAtMs < SCRAP_CHIP_HOLD_MS) return chip;
  return scrapBarDrain(chip, target, dtMs, SCRAP_CHIP_DRAIN_PER_SEC);
}

export function scrapHealthFraction(remaining: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(1, remaining / total));
}

export function scrapHealthTint(fraction: number): ScrapRgb {
  if (fraction > 0.66) return { r: 0.22, g: 0.95, b: 0.36 };
  if (fraction > 0.33) return { r: 1, g: 0.72, b: 0.12 };
  return { r: 1, g: 0.18, b: 0.12 };
}

export function scrapChargeTint(charge: number): ScrapRgb {
  const t = Math.max(0, Math.min(1, charge));
  if (t <= 0.5) {
    const u = t / 0.5;
    return {
      r: 0.22 + (1 - 0.22) * u,
      g: 0.95 + (0.6 - 0.95) * u,
      b: 0.36 + (0.16 - 0.36) * u,
    };
  }
  const u = (t - 0.5) / 0.5;
  return {
    r: 1,
    g: 0.6 + (0.18 - 0.6) * u,
    b: 0.16 + (0.12 - 0.16) * u,
  };
}

export type ScrapBlockCue = "left" | "right" | "both" | null;

export function scrapBlockCue(
  swing: "jab" | "cross" | null,
  patternId: string
): ScrapBlockCue {
  if (!swing) return null;
  if (patternId === "boss") return "both";
  if (swing === "jab") return "right";
  if (patternId === "heavy") return "both";
  return "left";
}

export function scrapDamagePop(elapsedMs: number): { alpha: number; rise: number; scale: number } {
  if (elapsedMs < 0 || elapsedMs >= SCRAP_DMG_POP_MS) return { alpha: 0, rise: 0, scale: 0 };
  const u = elapsedMs / SCRAP_DMG_POP_MS;
  const alpha = u < 0.12 ? u / 0.12 : Math.max(0, 1 - (u - 0.12) / 0.88);
  return {
    alpha,
    rise: SCRAP_DMG_RISE_M * (1 - (1 - u) ** 2),
    scale: 0.8 + 0.5 * Math.min(1, u * 4),
  };
}

export function scrapImpactBurst(elapsedMs: number): { alpha: number; scale: number } {
  if (elapsedMs < 0 || elapsedMs >= SCRAP_IMPACT_MS) return { alpha: 0, scale: 0 };
  const u = elapsedMs / SCRAP_IMPACT_MS;
  return {
    alpha: Math.max(0, 1 - u * u),
    scale: SCRAP_IMPACT_MAX_SCALE * (0.25 + 0.75 * (1 - (1 - u) ** 3)),
  };
}

export function scrapLowHealthPulse(fraction: number, nowMs: number): number {
  if (fraction <= 0 || fraction > SCRAP_LOW_HEALTH_FRACTION) return 0;
  const wave = 0.5 + 0.5 * Math.sin((nowMs / 1000) * SCRAP_PULSE_HZ * Math.PI * 2);
  return 0.24 + 0.42 * wave;
}

export function scrapBarFillPlane(fraction: number, width: number): { width: number; offsetX: number } {
  const f = Math.max(0, Math.min(1, fraction));
  return { width: width * f, offsetX: -(width * (1 - f)) / 2 };
}

export const SCRAP_GLOVE_GLOW_LINGER_MS = 500;

export function scrapGloveBlockGlow(input: {
  threatened: boolean;
  locked: boolean;
  settle: number;
  linger: number;
  nowMs: number;
}): { intensity: number; lockedLook: boolean } {
  const settle = Math.max(0, Math.min(1, input.settle));
  const linger = Math.max(0, Math.min(1, input.linger));
  if (!input.threatened && linger <= 0) return { intensity: 0, lockedLook: false };
  const ramp = Math.max(0, Math.min(1, settle / 0.4));
  const live = input.threatened ? (input.locked ? 1 : 0.32 + 0.68 * ramp) : 0.55 * linger;
  const pulse =
    input.locked && input.threatened
      ? 0.76 + 0.24 * (0.5 + 0.5 * Math.sin((input.nowMs / 1000) * 6.5 * Math.PI * 2))
      : 1;
  return { intensity: live * pulse, lockedLook: input.locked && input.threatened };
}

export function scrapFightHint(input: {
  safe: boolean;
  exposed: boolean;
  incoming: boolean;
  overlap: "miss" | "glance" | "locked";
  aligning: boolean;
  cue: "wait" | "close" | "now" | "incoming";
}): string {
  if (input.safe) return "CLOSER";
  if (input.exposed) return "EXPOSED";
  if (input.incoming) return "";
  if (input.overlap === "locked" || input.overlap === "glance" || input.aligning) return "";
  return "";
}
