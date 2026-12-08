import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isHangmanPlayableText,
  isHangmanPlayableWord,
  normalizedLetterCount,
  pickFairHangmanWordSet,
  pickHangmanWordForTeam,
  wordPlayableForDirection,
} from "./hangman-words.ts";

describe("hangman words", () => {
  it("counts letters for length filter", () => {
    assert.equal(normalizedLetterCount("l'été"), 4);
    assert.equal(normalizedLetterCount("ab"), 2);
  });

  it("accepts 3–24 letter words with apostrophes", () => {
    assert.equal(isHangmanPlayableText("l'été"), true);
    assert.equal(isHangmanPlayableText("ab"), false);
    assert.equal(isHangmanPlayableText("a".repeat(25)), false);
  });

  it("rejects gap-fill phrases", () => {
    assert.equal(isHangmanPlayableText("je … maison"), false);
  });

  it("checks direction-specific sides", () => {
    const word = { id: "w1", french: "chat", english: "ab" };
    assert.equal(isHangmanPlayableWord(word), true);
    assert.equal(wordPlayableForDirection(word, "french"), true);
    assert.equal(wordPlayableForDirection(word, "english"), false);
  });

  it("picks fair sets with similar hidden length", () => {
    const deck = [
      { id: "a", french: "chat", english: "cat" },
      { id: "b", french: "chien", english: "dog" },
      { id: "c", french: "hippopotame", english: "hippopotamus" },
      { id: "d", french: "maison", english: "house" },
    ];
    const picks = pickFairHangmanWordSet(deck, "french", 2, new Set());
    assert.ok(picks);
    const spread =
      Math.max(...picks!.map((p) => p.letterCount)) -
      Math.min(...picks!.map((p) => p.letterCount));
    assert.ok(spread <= 2);
    assert.notEqual(picks![0]!.word.id, picks![1]!.word.id);
  });

  it("prefers new ids when avoiding current words", () => {
    const deck = [
      { id: "a", french: "chat", english: "cat" },
      { id: "b", french: "chien", english: "dog" },
      { id: "c", french: "maison", english: "house" },
      { id: "d", french: "table", english: "table" },
    ];
    const picks = pickFairHangmanWordSet(deck, "french", 2, new Set(["a", "b"]));
    assert.ok(picks);
    assert.ok(picks!.every((p) => p.word.id !== "a" && p.word.id !== "b"));
  });

  it("gives each team a different word while others are active", () => {
    const deck = [
      { id: "w1", french: "chat", english: "cat" },
      { id: "w2", french: "chien", english: "dog" },
      { id: "w3", french: "maison", english: "house" },
    ];
    const first = pickHangmanWordForTeam(deck, new Set(), "french", 0, {});
    assert.ok(first);
    const second = pickHangmanWordForTeam(deck, new Set([first!.word.id]), "french", 1, {
      0: first!.word.id,
    });
    assert.ok(second);
    assert.notEqual(first!.word.id, second!.word.id);
  });
});
