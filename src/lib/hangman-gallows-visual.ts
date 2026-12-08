/** How the gallows figure builds on wrong guesses. */

export type HangmanGallowsStyle = "classic" | "quick";

/** Wrong-guess budget for the active gallows style. */
export function hangmanEffectiveMaxWrong(
  style: HangmanGallowsStyle,
  configuredMax: number,
): number {
  if (style === "quick") return 2;
  return Math.min(12, Math.max(3, Math.round(configuredMax) || 6));
}

export function normaliseHangmanGallowsStyle(value: unknown): HangmanGallowsStyle {
  return value === "quick" ? "quick" : "classic";
}

export type GallowsFigureParts = {
  head: boolean;
  body: boolean;
  legs: boolean;
  arms: boolean;
  /** Quick mode: whole figure in one step. */
  fullFigure: boolean;
  lost: boolean;
  /** 1-based stage index for highlight animation (0 = none). */
  highlightStage: number;
};

export function resolveGallowsFigure(
  wrongCount: number,
  maxWrong: number,
  style: HangmanGallowsStyle,
): GallowsFigureParts {
  const max = Math.max(2, maxWrong);
  const n = Math.min(Math.max(0, wrongCount), max);
  const lost = n >= max;

  if (style === "quick") {
    if (lost) {
      return {
        head: true,
        body: true,
        legs: true,
        arms: true,
        fullFigure: true,
        lost: true,
        highlightStage: max,
      };
    }
    if (n >= 1) {
      return {
        head: true,
        body: true,
        legs: true,
        arms: true,
        fullFigure: true,
        lost: false,
        highlightStage: 1,
      };
    }
    return {
      head: false,
      body: false,
      legs: false,
      arms: false,
      fullFigure: false,
      lost: false,
      highlightStage: 0,
    };
  }

  const partSteps = Math.min(4, Math.max(1, max - 1));
  const order = ["head", "body", "legs", "arms"] as const;
  const parts = { head: false, body: false, legs: false, arms: false };

  if (lost) {
    for (const key of order) parts[key] = true;
    return {
      ...parts,
      fullFigure: false,
      lost: true,
      highlightStage: max,
    };
  }

  const partCount = Math.min(n, partSteps);
  for (let i = 0; i < partCount; i++) {
    parts[order[Math.min(i, order.length - 1)]!] = true;
  }

  return {
    ...parts,
    fullFigure: false,
    lost: false,
    highlightStage: n,
  };
}
