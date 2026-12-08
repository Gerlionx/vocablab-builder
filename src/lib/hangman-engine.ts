/** Hangman round engine — pure, unit-tested. */

export type HiddenLang = "french" | "english";

export type DisplayCell =
  | { kind: "letter"; char: string; revealed: boolean; key: string }
  | { kind: "fixed"; char: string };

export type HangmanRoundState = {
  wordId: string;
  clue: string;
  hiddenLang: HiddenLang;
  cells: DisplayCell[];
  guessed: string[];
  wrongCount: number;
  maxWrongGuesses: number;
  won: boolean;
  lost: boolean;
};

const ACCENT_STRIP = /[\u0300-\u036f]/g;

export function normalizeGuessKey(letter: string): string | null {
  const one = letter.trim();
  if (!one) return null;
  const base = one.normalize("NFD").replace(ACCENT_STRIP, "").toUpperCase();
  if (base.length !== 1 || base < "A" || base > "Z") return null;
  return base;
}

export function charGuessKey(char: string): string | null {
  const base = char.normalize("NFD").replace(ACCENT_STRIP, "");
  if (base.length !== 1 || !/[a-zA-Z]/.test(base)) return null;
  return normalizeGuessKey(base);
}

export function buildRound(opts: {
  wordId: string;
  hiddenText: string;
  clue: string;
  hiddenLang: HiddenLang;
  maxWrongGuesses?: number;
}): HangmanRoundState {
  const maxWrongGuesses = opts.maxWrongGuesses ?? 6;
  const cells: DisplayCell[] = [];
  for (const char of opts.hiddenText) {
    const key = charGuessKey(char);
    if (key) cells.push({ kind: "letter", char, revealed: false, key });
    else cells.push({ kind: "fixed", char });
  }
  return {
    wordId: opts.wordId,
    clue: opts.clue,
    hiddenLang: opts.hiddenLang,
    cells,
    guessed: [],
    wrongCount: 0,
    maxWrongGuesses,
    won: false,
    lost: false,
  };
}

export function resolveHiddenSide(
  direction: "french" | "english" | "random",
  french: string,
  english: string,
  pickFrench?: boolean,
): { hiddenText: string; clue: string; hiddenLang: HiddenLang } {
  const hideFrench =
    direction === "french"
      ? true
      : direction === "english"
        ? false
        : (pickFrench ?? Math.random() < 0.5);
  return hideFrench
    ? { hiddenText: french, clue: english, hiddenLang: "french" }
    : { hiddenText: english, clue: french, hiddenLang: "english" };
}

export function allLettersRevealed(state: HangmanRoundState): boolean {
  return state.cells.every((c) => c.kind !== "letter" || c.revealed);
}

export function displayWord(state: HangmanRoundState): string {
  return state.cells
    .map((c) => (c.kind === "fixed" ? c.char : c.revealed ? c.char : "_"))
    .join("");
}

export function revealedWord(state: HangmanRoundState): string {
  return state.cells.map((c) => c.char).join("");
}

export function remainingGuesses(state: HangmanRoundState): number {
  return Math.max(0, state.maxWrongGuesses - state.wrongCount);
}

export type GuessResult = {
  state: HangmanRoundState;
  correct: boolean;
  alreadyGuessed: boolean;
  won: boolean;
  lost: boolean;
};

export function applyGuess(state: HangmanRoundState, rawLetter: string): GuessResult {
  if (state.won || state.lost) {
    return { state, correct: false, alreadyGuessed: false, won: state.won, lost: state.lost };
  }
  const key = normalizeGuessKey(rawLetter);
  if (!key) {
    return { state, correct: false, alreadyGuessed: false, won: false, lost: false };
  }
  if (state.guessed.includes(key)) {
    return { state, correct: false, alreadyGuessed: true, won: false, lost: false };
  }
  const guessed = [...state.guessed, key];
  let hit = false;
  const cells = state.cells.map((c) => {
    if (c.kind !== "letter" || c.revealed) return c;
    if (c.key === key) {
      hit = true;
      return { ...c, revealed: true };
    }
    return c;
  });
  const wrongCount = hit ? state.wrongCount : state.wrongCount + 1;
  const won = cells.every((c) => c.kind !== "letter" || c.revealed);
  const lost = !won && wrongCount >= state.maxWrongGuesses;
  const next: HangmanRoundState = { ...state, cells, guessed, wrongCount, won, lost };
  return { state: next, correct: hit, alreadyGuessed: false, won, lost };
}
