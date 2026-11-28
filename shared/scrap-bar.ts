export interface ScrapBarRgb {
  r: number;
  g: number;
  b: number;
}

export const SCRAP_BAR = {
  width: 250,
  fillH: 22,
  frame: 4,
  get totalH(): number {
    return this.fillH + this.frame * 2;
  },
  get innerW(): number {
    return this.width - this.frame * 2;
  },
  labelH: 22,
  labelSize: 17,
  valueSize: 15,
  segments: 12,
  glossFraction: 0.42,
  bevelH: 3,
  criticalFraction: 0.25,
  maxFraction: 0.995,
} as const;

export type ScrapBarFamily = "you" | "them" | "stamina" | "hype";

export interface ScrapBarGradient {
  from: ScrapBarRgb;
  to: ScrapBarRgb;
  text: ScrapBarRgb;
}

export const SCRAP_BAR_FAMILY: Readonly<Record<ScrapBarFamily, ScrapBarGradient>> = {
  you: {
    from: { r: 0.46, g: 0.44, b: 0.4 },
    to: { r: 0.96, g: 0.93, b: 0.86 },
    text: { r: 0.96, g: 0.93, b: 0.86 },
  },
  them: {
    from: { r: 0.3, g: 0.03, b: 0.03 },
    to: { r: 0.86, g: 0.08, b: 0.05 },
    text: { r: 0.96, g: 0.93, b: 0.86 },
  },
  stamina: {
    from: { r: 0.2, g: 0.19, b: 0.17 },
    to: { r: 0.6, g: 0.58, b: 0.53 },
    text: { r: 0.74, g: 0.71, b: 0.65 },
  },
  hype: {
    from: { r: 0.3, g: 0.03, b: 0.03 },
    to: { r: 0.96, g: 0.93, b: 0.86 },
    text: { r: 0.96, g: 0.93, b: 0.86 },
  },
};

export type ScrapBarState = "normal" | "critical" | "max";

export function scrapBarFraction(value: number, max: number): number {
  if (!(max > 0)) return 0;
  const f = value / max;
  if (!Number.isFinite(f)) return 0;
  return Math.max(0, Math.min(1, f));
}

export function scrapBarState(fraction: number): ScrapBarState {
  const f = Math.max(0, Math.min(1, fraction));
  if (f >= SCRAP_BAR.maxFraction) return "max";
  if (f <= SCRAP_BAR.criticalFraction) return "critical";
  return "normal";
}

export function scrapBarPulse(state: ScrapBarState, nowMs: number): number {
  if (state === "normal") return 0;
  const hz = state === "max" ? 1.15 : 0.85;
  const phase = (nowMs / 1000) * hz * Math.PI * 2;
  return 0.5 + 0.5 * Math.sin(phase);
}

export interface ScrapBarSegment {
  left: number;
  width: number;
  tint: ScrapBarRgb;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mixRgb(a: ScrapBarRgb, b: ScrapBarRgb, t: number): ScrapBarRgb {
  return { r: lerp(a.r, b.r, t), g: lerp(a.g, b.g, t), b: lerp(a.b, b.b, t) };
}

export function scrapBarSegments(input: {
  fraction: number;
  family: ScrapBarFamily;
  segments?: number;
}): ScrapBarSegment[] {
  const count = Math.max(1, Math.round(input.segments ?? SCRAP_BAR.segments));
  const fraction = Math.max(0, Math.min(1, input.fraction));
  if (fraction <= 0) return [];
  const grad = SCRAP_BAR_FAMILY[input.family];
  const step = 1 / count;
  const out: ScrapBarSegment[] = [];
  for (let i = 0; i < count; i += 1) {
    const left = i * step;
    if (left >= fraction) break;
    const width = Math.min(step, fraction - left);
    const t = count === 1 ? 1 : (i + 0.5) / count;
    out.push({ left, width, tint: mixRgb(grad.from, grad.to, t) });
  }
  return out;
}

export function scrapBarValueText(fraction: number, state: ScrapBarState): string {
  if (state === "max") return "MAX";
  return `${Math.round(Math.max(0, Math.min(1, fraction)) * 100)}%`;
}
