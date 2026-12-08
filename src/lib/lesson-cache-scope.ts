/**
 * Browser lesson caches are filed per teacher account so a shared classroom computer
 * never shows or uploads one teacher's lessons into another account. Postgres is the
 * source of truth; these caches only make pages load instantly.
 */
const OWNER_KEY = "vocablab.lessonCache.owner";

export function lessonCacheOwner(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(OWNER_KEY);
}

export function setLessonCacheOwner(teacherId: string | null) {
  if (typeof window === "undefined") return;
  if (teacherId) localStorage.setItem(OWNER_KEY, teacherId);
  else localStorage.removeItem(OWNER_KEY);
}

/**
 * Which pre-scoping browser lessons to upload for this teacher: the ones not yet in
 * Postgres, but only if some of the browser's lessons are already this teacher's.
 * Returns null when the browser copy belongs to someone else (leave it untouched).
 */
export function unownedLessonsToAdopt<T extends { id: string }>(
  unowned: readonly T[],
  remoteIds: ReadonlySet<string>,
): T[] | null {
  if (!unowned.some((l) => remoteIds.has(l.id))) return null;
  const seen = new Set<string>();
  return unowned.filter((l) => {
    if (remoteIds.has(l.id) || seen.has(l.id)) return false;
    seen.add(l.id);
    return true;
  });
}

/** Storage key for the signed-in teacher's copy, or null when nobody is signed in. */
export function ownedLessonKey(base: string): string | null {
  const owner = lessonCacheOwner();
  return owner ? `${base}:${owner}` : null;
}
