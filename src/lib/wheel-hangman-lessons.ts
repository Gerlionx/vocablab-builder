import { DEFAULT_HANGMAN_SETTINGS } from "./hangman-settings.ts";
import { listHangmanLessons, type HangmanLesson } from "./hangman-lessons.ts";
import { listWheelLessons, type WheelLesson } from "./wheel-lessons.ts";
import type { WheelGameModeId } from "./wheel-modes.ts";

/** Map a saved Hangman lesson into the wheel lesson shape for the setup panel. */
export function hangmanLessonToWheel(lesson: HangmanLesson): WheelLesson {
  return {
    id: lesson.id,
    title: lesson.title,
    savedAt: lesson.savedAt,
    years: lesson.years,
    terms: lesson.terms,
    topics: lesson.topics,
    difficulties: lesson.difficulties,
    excludedWordIds: lesson.excludedWordIds,
    gameMode: "hangman",
    askDirection: lesson.askDirection,
    winMode: "score",
    scoreToWin: lesson.scoreToWin,
    pointsCorrect: lesson.basePoints,
    pointsRevealed: 0,
    pointsSkip: 0,
    secondsPerTeam: 90,
    bufferSeconds: 10,
    skipPenaltySeconds: 0,
    maxWrongGuesses: lesson.maxWrongGuesses,
    basePoints: lesson.basePoints,
    penaltyPerWrong: lesson.penaltyPerWrong,
  };
}

/** A hangman-mode lesson from the server, in the Hangman lessons page shape. */
export function wheelLessonToHangman(lesson: WheelLesson): HangmanLesson {
  const fields = hangmanFieldsFromLesson(lesson);
  return {
    id: lesson.id,
    title: lesson.title,
    savedAt: lesson.savedAt,
    years: lesson.years,
    terms: lesson.terms,
    topics: lesson.topics,
    difficulties: lesson.difficulties,
    excludedWordIds: lesson.excludedWordIds,
    askDirection: lesson.askDirection,
    scoreToWin: lesson.scoreToWin,
    ...fields,
  };
}

export function findPlayLesson(id: string, mode: WheelGameModeId): WheelLesson | null {
  return lessonsForPlayMode(mode).find((lesson) => lesson.id === id) ?? null;
}

export function lessonsForPlayMode(mode: WheelGameModeId): WheelLesson[] {
  if (mode !== "hangman") {
    return listWheelLessons().filter((l) => l.gameMode !== "hangman");
  }
  const byId = new Map<string, WheelLesson>();
  for (const lesson of listHangmanLessons()) {
    byId.set(lesson.id, hangmanLessonToWheel(lesson));
  }
  for (const lesson of listWheelLessons()) {
    if (lesson.gameMode === "hangman") byId.set(lesson.id, lesson);
  }
  return [...byId.values()].sort((a, b) => b.savedAt - a.savedAt);
}

export function hangmanFieldsFromLesson(lesson: WheelLesson) {
  return {
    maxWrongGuesses:
      lesson.maxWrongGuesses ?? DEFAULT_HANGMAN_SETTINGS.maxWrongGuesses,
    basePoints: lesson.basePoints ?? lesson.pointsCorrect ?? DEFAULT_HANGMAN_SETTINGS.basePoints,
    penaltyPerWrong:
      lesson.penaltyPerWrong ?? DEFAULT_HANGMAN_SETTINGS.penaltyPerWrong,
  };
}
