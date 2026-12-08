import { importSeedWordsFn, listWordsFn } from "@/lib/api/words";
import { SEED_WORDS, type Word } from "@/lib/vocab-data";
import { loadPersistedWordBank, savePersistedWordBank } from "@/lib/vocab-backup";
import { applyWordPatches } from "@/lib/word-patches";

/** Local fallback: cached bank, else seeded vocabulary with teacher patches. */
export function localWordBank(): Word[] {
  return loadPersistedWordBank() ?? applyWordPatches(SEED_WORDS);
}

/** Prefer the loaded bank; fall back to seed when Postgres is empty or offline. */
export function effectiveWordBank(bankWords: Word[]): Word[] {
  return bankWords.length ? bankWords : localWordBank();
}

const seedPayload = () =>
  SEED_WORDS.map((w) => ({
    year: w.year,
    term: w.term,
    topic: w.topic,
    difficulty: w.difficulty,
    french: w.french,
    english: w.english,
    image: w.image,
  }));

/**
 * Load the teacher word bank from Postgres; seed once when empty.
 * Falls back to {@link localWordBank} when offline or unauthenticated.
 */
export async function fetchWordBank(): Promise<Word[]> {
  try {
    let remote = await listWordsFn();
    if (remote.length === 0) {
      await importSeedWordsFn({ data: { words: seedPayload() } });
      remote = await listWordsFn();
    }
    if (remote.length) {
      savePersistedWordBank(remote);
      return remote;
    }
  } catch {
    /* offline / session not ready — use local bank */
  }
  return localWordBank();
}
