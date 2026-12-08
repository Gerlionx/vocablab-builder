import type { AskDirection } from "./game-settings.ts";

const KEY = "vocablab.hangman.settings";

export type HangmanSettings = {
  scoreToWin: number;
  maxWrongGuesses: number;
  askDirection: AskDirection;
  spinSeconds: number;
  /** Base points for a solved word before wrong-guess penalties. */
  basePoints: number;
  /** Points subtracted per wrong letter guess (floor 1 pt on a win). */
  penaltyPerWrong: number;
};

export const DEFAULT_HANGMAN_SETTINGS: HangmanSettings = {
  scoreToWin: 20,
  maxWrongGuesses: 6,
  askDirection: "french",
  spinSeconds: 4,
  basePoints: 3,
  penaltyPerWrong: 1,
};

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Math.round(n)));
}

export function loadHangmanSettings(): HangmanSettings {
  if (typeof window === "undefined") return DEFAULT_HANGMAN_SETTINGS;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_HANGMAN_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<HangmanSettings>;
    const askDirection: AskDirection =
      parsed.askDirection === "french" || parsed.askDirection === "english"
        ? parsed.askDirection
        : parsed.askDirection === "random"
          ? "random"
          : DEFAULT_HANGMAN_SETTINGS.askDirection;
    return {
      scoreToWin: clamp(Number(parsed.scoreToWin) || DEFAULT_HANGMAN_SETTINGS.scoreToWin, 5, 200),
      maxWrongGuesses: clamp(
        Number(parsed.maxWrongGuesses) || DEFAULT_HANGMAN_SETTINGS.maxWrongGuesses,
        3,
        12,
      ),
      askDirection,
      spinSeconds: clamp(Number(parsed.spinSeconds) || DEFAULT_HANGMAN_SETTINGS.spinSeconds, 2, 12),
      basePoints: clamp(Number(parsed.basePoints) || DEFAULT_HANGMAN_SETTINGS.basePoints, 1, 20),
      penaltyPerWrong: clamp(
        Number(parsed.penaltyPerWrong) || DEFAULT_HANGMAN_SETTINGS.penaltyPerWrong,
        0,
        10,
      ),
    };
  } catch {
    return DEFAULT_HANGMAN_SETTINGS;
  }
}

export function saveHangmanSettings(settings: HangmanSettings) {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY, JSON.stringify(settings));
}
