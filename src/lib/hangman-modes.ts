/** Hangman game registry — teams-only at launch. */

export type HangmanGameModeId = "teams";

export type HangmanGameModeDef = {
  id: HangmanGameModeId;
  label: string;
  playable: boolean;
  teaser: string;
};

export const HANGMAN_GAME_MODES: readonly HangmanGameModeDef[] = [
  {
    id: "teams",
    label: "Teams",
    playable: true,
    teaser: "Spin for a player, solve the word, first team to the target wins.",
  },
] as const;

export const DEFAULT_HANGMAN_GAME_MODE: HangmanGameModeId = "teams";

export function isHangmanGameModeId(value: unknown): value is HangmanGameModeId {
  return value === "teams";
}

export function hangmanGameModeDef(id?: HangmanGameModeId | null): HangmanGameModeDef {
  return HANGMAN_GAME_MODES.find((m) => m.id === id) ?? HANGMAN_GAME_MODES[0]!;
}

export function describeHangmanGameMode(
  _mode: HangmanGameModeId = DEFAULT_HANGMAN_GAME_MODE,
  opts?: { scoreToWin?: number; askDirection?: string },
): string {
  const score = opts?.scoreToWin ?? 20;
  const dir =
    opts?.askDirection === "french"
      ? "French hidden"
      : opts?.askDirection === "english"
        ? "English hidden"
        : "Random direction";
  return `Teams · first to ${score} · ${dir}`;
}
