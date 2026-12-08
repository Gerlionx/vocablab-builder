import type { AskDirection } from "./game-settings.ts";
import { charGuessKey } from "./hangman-engine.ts";
import type { Word } from "./vocab-data.ts";
import { isGapFillPhrase } from "./wheel-prompt.ts";

const MIN_LETTERS = 3;
const MAX_LETTERS = 24;

export function normalizedLetterCount(text: string): number {
  return [...text].filter((c) => /[a-zA-ZÀ-ÿ]/.test(c)).length;
}

export function isHangmanPlayableText(text: string): boolean {
  if (isGapFillPhrase(text)) return false;
  const len = normalizedLetterCount(text);
  return len >= MIN_LETTERS && len <= MAX_LETTERS;
}

export function isHangmanPlayableWord(word: Pick<Word, "french" | "english">): boolean {
  return isHangmanPlayableText(word.french) || isHangmanPlayableText(word.english);
}

export function wordPlayableForDirection(
  word: Pick<Word, "french" | "english">,
  direction: AskDirection,
): boolean {
  if (direction === "french") return isHangmanPlayableText(word.french);
  if (direction === "english") return isHangmanPlayableText(word.english);
  return isHangmanPlayableText(word.french) || isHangmanPlayableText(word.english);
}

export function hangmanPlayableWords<T extends Pick<Word, "id" | "french" | "english">>(
  words: T[],
): T[] {
  return words.filter(isHangmanPlayableWord);
}

export type HangmanWordPick = {
  word: Pick<Word, "id" | "french" | "english">;
  hiddenLang: "french" | "english";
  reshuffled: boolean;
};

export type HangmanWordCandidate = HangmanWordPick & {
  letterCount: number;
  uniqueLetters: number;
};

function guessableUniqueCount(text: string): number {
  const keys = new Set<string>();
  for (const char of text) {
    const key = charGuessKey(char);
    if (key) keys.add(key);
  }
  return keys.size;
}

/** Every playable hidden side for a word (respects ask direction). */
export function hangmanWordCandidates<T extends Pick<Word, "id" | "french" | "english">>(
  word: T,
  direction: AskDirection,
): HangmanWordCandidate[] {
  const out: HangmanWordCandidate[] = [];
  const sides: { lang: "french" | "english"; text: string }[] = [];
  if (direction === "french" || direction === "random") {
    if (isHangmanPlayableText(word.french)) sides.push({ lang: "french", text: word.french });
  }
  if (direction === "english" || direction === "random") {
    if (isHangmanPlayableText(word.english)) sides.push({ lang: "english", text: word.english });
  }
  for (const side of sides) {
    out.push({
      word,
      hiddenLang: side.lang,
      reshuffled: false,
      letterCount: normalizedLetterCount(side.text),
      uniqueLetters: guessableUniqueCount(side.text),
    });
  }
  return out;
}

function candidatePool<T extends Pick<Word, "id" | "french" | "english">>(
  words: T[],
  direction: AskDirection,
): HangmanWordCandidate[] {
  const deck = hangmanPlayableWords(words).filter((w) => wordPlayableForDirection(w, direction));
  return deck.flatMap((w) => hangmanWordCandidates(w, direction));
}

function fairnessScore(picks: HangmanWordCandidate[]): number {
  const letters = picks.map((p) => p.letterCount);
  const unique = picks.map((p) => p.uniqueLetters);
  const letterSpread = Math.max(...letters) - Math.min(...letters);
  const uniqueSpread = Math.max(...unique) - Math.min(...unique);
  return letterSpread * 100 + uniqueSpread * 10;
}

/**
 * Pick one word per team with similar hidden length (and unique letters).
 * When avoidWordIds is set, prefers a fresh set (for teacher “new words”).
 */
export function pickFairHangmanWordSet<T extends Pick<Word, "id" | "french" | "english">>(
  words: T[],
  direction: AskDirection,
  teamCount: number,
  avoidWordIds: Set<string> = new Set(),
): HangmanWordCandidate[] | null {
  const all = candidatePool(words, direction);
  if (all.length < teamCount) return null;

  const trySample = (pool: HangmanWordCandidate[]): HangmanWordCandidate[] | null => {
    let best: HangmanWordCandidate[] | null = null;
    let bestScore = Infinity;
    for (let attempt = 0; attempt < 240; attempt++) {
      const shuffled = [...pool].sort(() => Math.random() - 0.5);
      const picked: HangmanWordCandidate[] = [];
      const usedIds = new Set<string>();
      for (const c of shuffled) {
        if (usedIds.has(c.word.id)) continue;
        picked.push(c);
        usedIds.add(c.word.id);
        if (picked.length === teamCount) break;
      }
      if (picked.length < teamCount) continue;
      const score = fairnessScore(picked);
      if (score < bestScore) {
        bestScore = score;
        best = picked;
        if (score === 0) break;
      }
    }
    return best;
  };

  const freshPool = all.filter((c) => !avoidWordIds.has(c.word.id));
  let result =
    freshPool.length >= teamCount ? trySample(freshPool) : null;
  if (!result) result = trySample(all);
  return result;
}

/**
 * Pick a word for one team's hangman turn.
 * Never reuses a word already played this match until the deck reshuffles.
 * Other teams' words are excluded so each team gets a different word each turn.
 */
export function pickHangmanWordForTeam<T extends Pick<Word, "id" | "french" | "english">>(
  words: T[],
  usedWordIds: Set<string>,
  direction: AskDirection,
  team: number,
  wordsByTeam: Record<number, string | undefined>,
): { word: T; hiddenLang: "french" | "english"; reshuffled: boolean } | null {
  const deck = hangmanPlayableWords(words).filter((w) => wordPlayableForDirection(w, direction));
  if (!deck.length) return null;

  const blocked = new Set(usedWordIds);
  for (const [t, id] of Object.entries(wordsByTeam)) {
    if (Number(t) !== team && id) blocked.add(id);
  }

  const fresh = deck.filter((word) => !blocked.has(word.id));
  let pool = fresh;
  let reshuffled = false;

  if (!pool.length) {
    reshuffled = true;
    pool = deck.filter((word) => {
      const otherTeamWord = Object.entries(wordsByTeam).some(
        ([t, id]) => Number(t) !== team && id === word.id,
      );
      return !otherTeamWord;
    });
    if (!pool.length) pool = deck;
    if (deck.length > 1 && usedWordIds.size) {
      const lastId = [...usedWordIds].at(-1);
      const withoutLast = pool.filter((word) => word.id !== lastId);
      if (withoutLast.length) pool = withoutLast;
    }
  }

  const word = pool[Math.floor(Math.random() * pool.length)]!;
  const canFrench = isHangmanPlayableText(word.french);
  const canEnglish = isHangmanPlayableText(word.english);
  let hiddenLang: "french" | "english";
  if (direction === "french" && canFrench) hiddenLang = "french";
  else if (direction === "english" && canEnglish) hiddenLang = "english";
  else if (direction === "random") {
    if (canFrench && canEnglish) hiddenLang = Math.random() < 0.5 ? "french" : "english";
    else hiddenLang = canFrench ? "french" : "english";
  } else hiddenLang = canFrench ? "french" : "english";

  return { word, hiddenLang, reshuffled };
}

/** @deprecated use pickHangmanWordForTeam */
export function pickHangmanWord<T extends Pick<Word, "id" | "french" | "english">>(
  words: T[],
  avoidIds: Set<string> = new Set(),
  direction: AskDirection = "random",
) {
  return pickHangmanWordForTeam(words, avoidIds, direction, -1, {});
}
