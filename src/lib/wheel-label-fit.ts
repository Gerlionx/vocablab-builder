/** Width of `text` in em (i.e. measured at font-size 1). */
export type LabelMeasure = (text: string) => number;

export type WheelLabelLayout = {
  lines: string[];
  fontSize: number;
  /** Line pitch in em for multi-line labels. */
  lineHeight: number;
  /** Set only when even the minimum font cannot fit: squeeze each line to this length. */
  squeezeTo?: number | undefined;
};

/** Radius where labels end (text-anchor end), in the 400-space wheel. */
export const LABEL_OUTER_R = 176;
/** Labels never reach closer to the centre than this. */
export const LABEL_HUB_R = 20;
export const LABEL_MIN_FONT = 8;
export const LABEL_LINE_HEIGHT = 1.02;
/** Half the painted height of one line, in em, around the middle baseline. */
const HALF_LINE_EM = 0.42;
const WIDTH_SAFETY = 1.04;

function sinHalfStep(sliceCount: number) {
  const step = 360 / Math.max(1, sliceCount);
  if (step >= 180) return 1;
  return Math.sin((step / 2) * (Math.PI / 180));
}

/** Half the thickness of a block of `lines` lines, in em. */
function halfBlockEm(lines: number) {
  return HALF_LINE_EM + ((lines - 1) * LABEL_LINE_HEIGHT) / 2;
}

/** Largest font where every line fits radially between the hub and the rim inside the wedge. */
function maxFontFor(widthEm: number, lines: number, sinHalf: number, strokePad: number) {
  const w = widthEm * WIDTH_SAFETY;
  const radial = LABEL_OUTER_R - strokePad;
  if (w <= 0) return Number.POSITIVE_INFINITY;
  const byWedge = (radial - strokePad / Math.max(sinHalf, 1e-6)) / (w + halfBlockEm(lines) / sinHalf);
  const byHub = (radial - LABEL_HUB_R) / w;
  return Math.min(byWedge, byHub);
}

/** Every way to break the name into two lines at a space, closest-to-balanced first. */
function twoLineSplits(name: string): [string, string][] {
  const words = name.trim().split(/\s+/);
  if (words.length < 2) return [];
  const splits: [string, string][] = [];
  for (let i = 1; i < words.length; i++) {
    splits.push([words.slice(0, i).join(" "), words.slice(i).join(" ")]);
  }
  return splits;
}

/** Available radial length for a line at `fontSize`, after keeping it inside the wedge. */
export function labelRadialRoom(fontSize: number, lines: number, sliceCount: number, strokePad: number) {
  const sinHalf = sinHalfStep(sliceCount);
  const inner = Math.max(LABEL_HUB_R, (fontSize * halfBlockEm(lines) + strokePad) / sinHalf);
  return LABEL_OUTER_R - strokePad - inner;
}

/**
 * Lays out a full wheel name — never truncated. Picks the biggest font up to
 * `maxFont` that fits one line, or two lines split at a space when that is
 * clearly bigger. Below the minimum font the glyphs are squeezed instead.
 */
export function fitWheelLabel(
  name: string,
  sliceCount: number,
  maxFont: number,
  measure: LabelMeasure,
  strokeWidth = 0,
): WheelLabelLayout {
  const text = name.trim();
  const sinHalf = sinHalfStep(sliceCount);
  const pad = strokeWidth / 2;

  const one = Math.min(maxFont, maxFontFor(measure(text), 1, sinHalf, pad));
  let best: WheelLabelLayout = { lines: [text], fontSize: one, lineHeight: LABEL_LINE_HEIGHT };

  for (const [a, b] of twoLineSplits(text)) {
    const widest = Math.max(measure(a), measure(b));
    const two = Math.min(maxFont, maxFontFor(widest, 2, sinHalf, pad));
    if (two > best.fontSize * 1.12 && two >= LABEL_MIN_FONT) {
      best = { lines: [a, b], fontSize: two, lineHeight: LABEL_LINE_HEIGHT };
    }
  }

  if (best.fontSize >= LABEL_MIN_FONT) {
    return { ...best, fontSize: Math.floor(best.fontSize * 2) / 2 };
  }

  const fontSize = LABEL_MIN_FONT;
  const room = Math.max(1, labelRadialRoom(fontSize, 1, sliceCount, pad));
  return { lines: [text], fontSize, lineHeight: LABEL_LINE_HEIGHT, squeezeTo: room };
}

const NARROW = new Set("iljtfrI.,'’!|:; -");
const WIDE = new Set("mwMW@");

/** Conservative width estimate for bold Fredoka when the browser cannot measure (SSR / tests). */
export function estimateLabelEm(text: string) {
  let em = 0;
  for (const ch of text) {
    if (NARROW.has(ch)) em += 0.34;
    else if (WIDE.has(ch)) em += 0.86;
    else if (ch >= "A" && ch <= "Z") em += 0.68;
    else em += 0.58;
  }
  return em;
}
