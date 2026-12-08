import type { AskDirection } from "./game-settings.ts";
import {
  DEFAULT_HANGMAN_SETTINGS,
  type HangmanSettings,
} from "./hangman-settings.ts";
import { describeHangmanGameMode } from "./hangman-modes.ts";
import { ownedLessonKey } from "./lesson-cache-scope.ts";

const LIST_KEY = "vocablab.hangman.lessons";
const LAST_KEY = "vocablab.hangman.lessons.last";
const MAX_SAVED = 40;
const TITLE_MAX = 48;

export type HangmanLesson = {
  id: string;
  title: string;
  savedAt: number;
  years: string[];
  terms: string[];
  topics: string[];
  difficulties: string[];
  excludedWordIds: string[];
  askDirection: AskDirection;
  scoreToWin: number;
  basePoints: number;
  penaltyPerWrong: number;
  maxWrongGuesses: number;
};

function newId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `00000000-0000-4000-8000-${Date.now().toString(16).padStart(12, "0").slice(-12)}`;
}

export function isLessonUuid(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    id,
  );
}

export function tidyLessonTitle(raw: string) {
  return raw.replace(/\s+/g, " ").trim().slice(0, TITLE_MAX);
}

function abbrevYear(year: string) {
  if (year === "Year 7") return "Y7";
  if (year === "Year 8") return "Y8";
  if (year === "Year 9 Mixed Ability") return "Y9MA";
  if (year === "Year 9 More Able") return "Y9More";
  return year.replace(/^Year\s+/i, "Y");
}

function abbrevTopic(topic: string) {
  if (topic.length <= 18) return topic;
  return `${topic.slice(0, 16).trimEnd()}…`;
}

export function abbreviateLessonTitle(opts: {
  years: string[];
  terms: string[];
  topics: string[];
  difficulties: string[];
}) {
  if (
    !opts.years.length &&
    !opts.terms.length &&
    !opts.topics.length &&
    !opts.difficulties.length
  ) {
    return tidyLessonTitle("New lesson");
  }
  const yearBit = opts.years.length
    ? opts.years.map(abbrevYear).join("+")
    : "AllY";
  const termBit = opts.terms.length
    ? opts.terms.map((t) => t.replace(/^Term\s+/i, "T")).join("+")
    : "AllT";
  const topicBit =
    opts.topics.length === 0
      ? "All topics"
      : opts.topics.length === 1
        ? abbrevTopic(opts.topics[0]!)
        : `${opts.topics.length} topics`;
  const levelBit = opts.difficulties.length
    ? ` · ${opts.difficulties.map((d) => d.slice(0, 1)).join("")}`
    : "";
  return tidyLessonTitle(`${yearBit} · ${termBit} · ${topicBit}${levelBit}`);
}

export function suggestLessonTitle(years: string[], topics: string[]) {
  return abbreviateLessonTitle({ years, terms: [], topics, difficulties: [] });
}

function asList(value: unknown, fallback: string[]): string[] {
  if (Array.isArray(value)) {
    const out = value
      .map(String)
      .map((s) => s.trim())
      .filter(Boolean);
    return out.length ? [...new Set(out)] : [...fallback];
  }
  if (typeof value === "string" && value.trim() && value !== "All") return [value.trim()];
  return [...fallback];
}

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Math.round(n)));
}

export function lessonToSettings(lesson: HangmanLesson): HangmanSettings {
  return {
    scoreToWin: lesson.scoreToWin,
    maxWrongGuesses: lesson.maxWrongGuesses,
    askDirection: lesson.askDirection,
    spinSeconds: DEFAULT_HANGMAN_SETTINGS.spinSeconds,
    basePoints: lesson.basePoints,
    penaltyPerWrong: lesson.penaltyPerWrong,
  };
}

export function describeLesson(
  lesson: Pick<HangmanLesson, "scoreToWin" | "askDirection">,
) {
  return describeHangmanGameMode("teams", lesson);
}

function normaliseLesson(raw: unknown): HangmanLesson | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o["id"] !== "string" || typeof o["title"] !== "string") return null;
  const title = tidyLessonTitle(o["title"]) || "Lesson";
  const askDirection: AskDirection =
    o["askDirection"] === "french" || o["askDirection"] === "english"
      ? o["askDirection"]
      : o["askDirection"] === "random"
        ? "random"
        : DEFAULT_HANGMAN_SETTINGS.askDirection;
  return {
    id: typeof o["id"] === "string" && o["id"] ? o["id"] : newId(),
    title,
    savedAt: Number(o["savedAt"]) || Date.now(),
    years: asList(o["years"], ["Year 7"]),
    terms: asList(o["terms"], []),
    topics: asList(o["topics"], []),
    difficulties: asList(o["difficulties"], []),
    excludedWordIds: Array.isArray(o["excludedWordIds"])
      ? [...new Set(o["excludedWordIds"].map(String).filter(Boolean))]
      : [],
    askDirection,
    scoreToWin: clamp(Number(o["scoreToWin"]) || DEFAULT_HANGMAN_SETTINGS.scoreToWin, 5, 200),
    basePoints: clamp(Number(o["basePoints"]) || DEFAULT_HANGMAN_SETTINGS.basePoints, 1, 20),
    penaltyPerWrong: clamp(
      Number(o["penaltyPerWrong"]) || DEFAULT_HANGMAN_SETTINGS.penaltyPerWrong,
      0,
      10,
    ),
    maxWrongGuesses: clamp(
      Number(o["maxWrongGuesses"]) || DEFAULT_HANGMAN_SETTINGS.maxWrongGuesses,
      3,
      12,
    ),
  };
}

function parseLessonList(raw: string | null): HangmanLesson[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normaliseLesson).filter((s): s is HangmanLesson => s !== null);
  } catch {
    return [];
  }
}

export function listHangmanLessons(): HangmanLesson[] {
  if (typeof window === "undefined") return [];
  const key = ownedLessonKey(LIST_KEY);
  return key ? parseLessonList(localStorage.getItem(key)) : [];
}

/** Lessons cached on this browser before caches were filed per account (owner unknown). */
export function readUnownedHangmanLessons(): HangmanLesson[] {
  if (typeof window === "undefined") return [];
  return parseLessonList(localStorage.getItem(LIST_KEY));
}

export function clearUnownedHangmanLessons() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(LIST_KEY);
  localStorage.removeItem(LAST_KEY);
}

function writeList(list: HangmanLesson[]) {
  if (typeof window === "undefined") return;
  const key = ownedLessonKey(LIST_KEY);
  if (!key) return;
  localStorage.setItem(key, JSON.stringify(list.slice(0, MAX_SAVED)));
}

/** Replace the signed-in teacher's Hangman lesson cache with the server list. */
export function replaceHangmanLessonsCache(lessons: HangmanLesson[]) {
  const normalised = lessons
    .map((lesson) => normaliseLesson(lesson))
    .filter((s): s is HangmanLesson => s !== null)
    .sort((a, b) => b.savedAt - a.savedAt);
  writeList(normalised);
  const last = lastHangmanLessonId();
  if (last && !normalised.some((s) => s.id === last)) {
    rememberHangmanLessonId(normalised[0]?.id ?? null);
  }
}

export function writeHangmanLessonCache(lesson: HangmanLesson) {
  writeList([lesson, ...listHangmanLessons().filter((s) => s.id !== lesson.id)]);
  rememberHangmanLessonId(lesson.id);
}

export function lastHangmanLessonId(): string | null {
  if (typeof window === "undefined") return null;
  const key = ownedLessonKey(LAST_KEY);
  return key ? localStorage.getItem(key) : null;
}

export function rememberHangmanLessonId(id: string | null) {
  if (typeof window === "undefined") return;
  const key = ownedLessonKey(LAST_KEY);
  if (!key) return;
  if (!id) localStorage.removeItem(key);
  else localStorage.setItem(key, id);
}

export function lastHangmanLesson(): HangmanLesson | null {
  const id = lastHangmanLessonId();
  if (!id) return null;
  return listHangmanLessons().find((s) => s.id === id) ?? null;
}

export function blankLessonDraft(
  defaults: HangmanSettings = DEFAULT_HANGMAN_SETTINGS,
): Omit<HangmanLesson, "id" | "savedAt"> {
  return {
    title: "",
    years: ["Year 7"],
    terms: ["Term 1"],
    topics: [],
    difficulties: [],
    excludedWordIds: [],
    askDirection: defaults.askDirection,
    scoreToWin: defaults.scoreToWin,
    basePoints: defaults.basePoints,
    penaltyPerWrong: defaults.penaltyPerWrong,
    maxWrongGuesses: defaults.maxWrongGuesses,
  };
}

/** Normalise a draft into a lesson (reusing a same-titled lesson's id when new) without storing it. */
export function prepareHangmanLesson(
  input: Omit<HangmanLesson, "id" | "savedAt"> & { id?: string },
): HangmanLesson {
  const title = tidyLessonTitle(input.title) || suggestLessonTitle(input.years, input.topics);
  const list = listHangmanLessons();
  const byId = input.id ? list.find((s) => s.id === input.id) : undefined;
  const byTitle = input.id
    ? undefined
    : list.find((s) => s.title.toLowerCase() === title.toLowerCase());
  const existing = byId ?? byTitle;
  const saved: HangmanLesson = {
    id: existing?.id ?? (input.id && isLessonUuid(input.id) ? input.id : newId()),
    title,
    savedAt: Date.now(),
    years: asList(input.years, ["Year 7"]),
    terms: asList(input.terms, []),
    topics: asList(input.topics, []),
    difficulties: asList(input.difficulties, []),
    excludedWordIds: Array.isArray(input.excludedWordIds)
      ? [...new Set(input.excludedWordIds.map(String).filter(Boolean))]
      : [],
    askDirection:
      input.askDirection === "french" || input.askDirection === "english"
        ? input.askDirection
        : "random",
    scoreToWin: clamp(Number(input.scoreToWin) || DEFAULT_HANGMAN_SETTINGS.scoreToWin, 5, 200),
    basePoints: clamp(Number(input.basePoints) || DEFAULT_HANGMAN_SETTINGS.basePoints, 1, 20),
    penaltyPerWrong: clamp(
      Number(input.penaltyPerWrong) || DEFAULT_HANGMAN_SETTINGS.penaltyPerWrong,
      0,
      10,
    ),
    maxWrongGuesses: clamp(
      Number(input.maxWrongGuesses) || DEFAULT_HANGMAN_SETTINGS.maxWrongGuesses,
      3,
      12,
    ),
  };
  return saved;
}

export function upsertHangmanLesson(
  input: Omit<HangmanLesson, "id" | "savedAt"> & { id?: string },
): HangmanLesson {
  const saved = prepareHangmanLesson(input);
  writeHangmanLessonCache(saved);
  return saved;
}

export function deleteHangmanLesson(id: string) {
  const list = listHangmanLessons().filter((s) => s.id !== id);
  writeList(list);
  if (lastHangmanLessonId() === id) rememberHangmanLessonId(list[0]?.id ?? null);
}
