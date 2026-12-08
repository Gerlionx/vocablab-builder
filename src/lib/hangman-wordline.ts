import type { DisplayCell } from "./hangman-engine.ts";

export type WordGroup = { cells: { cell: DisplayCell; index: number }[] };

/** Splits the display cells at spaces so a word's letters always stay on one row. */
export function groupCellsIntoWords(cells: readonly DisplayCell[]): WordGroup[] {
  const words: WordGroup[] = [];
  let current: WordGroup = { cells: [] };
  cells.forEach((cell, index) => {
    if (cell.kind === "fixed" && /\s/.test(cell.char)) {
      if (current.cells.length) words.push(current);
      current = { cells: [] };
      return;
    }
    current.cells.push({ cell, index });
  });
  if (current.cells.length) words.push(current);
  return words;
}

/** Below this the phrase wraps between words instead of shrinking further. */
export const WORDLINE_MIN_FIT = 0.6;

/** One-row zoom for a phrase `natural` px wide in `available` px; null = wrap between words. */
export function wordlineFit(natural: number, available: number): number | null {
  if (natural <= 0 || available <= 0 || natural <= available) return 1;
  const scale = available / natural;
  return scale >= WORDLINE_MIN_FIT ? Math.floor(scale * 1000) / 1000 : null;
}
