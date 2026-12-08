import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import {
  blankLessonDraft,
  listHangmanLessons,
  upsertHangmanLesson,
  deleteHangmanLesson,
} from "./hangman-lessons.ts";
import { lessonsForPlayMode } from "./wheel-hangman-lessons.ts";
import { setLessonCacheOwner } from "./lesson-cache-scope.ts";

describe("hangman lessons storage", () => {
  const store: Record<string, string> = {};

  beforeEach(() => {
    for (const k of Object.keys(store)) delete store[k];
    (globalThis as { window?: Window }).window = globalThis as unknown as Window;
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (k: string) => store[k] ?? null,
        setItem: (k: string, v: string) => {
          store[k] = v;
        },
        removeItem: (k: string) => {
          delete store[k];
        },
      },
    });
    setLessonCacheOwner("teacher-a");
  });

  it("saves and lists lessons in localStorage", () => {
    const draft = blankLessonDraft();
    draft.title = "Y7 Hangman";
    const saved = upsertHangmanLesson(draft);
    assert.equal(listHangmanLessons().length, 1);
    assert.equal(listHangmanLessons()[0]!.id, saved.id);
    assert.equal(listHangmanLessons()[0]!.title, "Y7 Hangman");
  });

  it("updates an existing lesson by id", () => {
    const saved = upsertHangmanLesson({ ...blankLessonDraft(), title: "First" });
    upsertHangmanLesson({ ...saved, title: "Renamed", scoreToWin: 30 });
    const list = listHangmanLessons();
    assert.equal(list.length, 1);
    assert.equal(list[0]!.title, "Renamed");
    assert.equal(list[0]!.scoreToWin, 30);
  });

  it("deletes a lesson", () => {
    const saved = upsertHangmanLesson({ ...blankLessonDraft(), title: "Gone" });
    deleteHangmanLesson(saved.id);
    assert.equal(listHangmanLessons().length, 0);
  });

  it("surfaces hangman lessons in play mode list", () => {
    upsertHangmanLesson({ ...blankLessonDraft(), title: "Play list" });
    const list = lessonsForPlayMode("hangman");
    assert.equal(list.length, 1);
    assert.equal(list[0]!.title, "Play list");
    assert.equal(list[0]!.gameMode, "hangman");
  });
});
