import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyGuess,
  buildRound,
  displayWord,
  normalizeGuessKey,
  remainingGuesses,
  resolveHiddenSide,
  revealedWord,
} from "./hangman-engine.ts";

describe("hangman engine", () => {
  it("normalises accented letters to A–Z keys", () => {
    assert.equal(normalizeGuessKey("é"), "E");
    assert.equal(normalizeGuessKey("Ê"), "E");
    assert.equal(normalizeGuessKey("z"), "Z");
    assert.equal(normalizeGuessKey("1"), null);
  });

  it("builds masked display with fixed gaps for spaces and punctuation", () => {
    const state = buildRound({
      wordId: "w1",
      hiddenText: "l'été",
      clue: "summer",
      hiddenLang: "french",
      maxWrongGuesses: 6,
    });
    assert.equal(displayWord(state), "_'___");
  });

  it("reveals all accent variants when guessing the base letter", () => {
    let state = buildRound({
      wordId: "w2",
      hiddenText: "été",
      clue: "summer",
      hiddenLang: "french",
    });
    const eGuess = applyGuess(state, "E");
    assert.equal(eGuess.correct, true);
    assert.equal(displayWord(eGuess.state), "é_é");
    const result = applyGuess(eGuess.state, "T");
    assert.equal(result.won, true);
    assert.equal(revealedWord(result.state), "été");
  });

  it("counts wrong guesses and triggers loss at max", () => {
    let state = buildRound({
      wordId: "w3",
      hiddenText: "chat",
      clue: "cat",
      hiddenLang: "french",
      maxWrongGuesses: 2,
    });
    state = applyGuess(state, "Z").state;
    assert.equal(state.wrongCount, 1);
    state = applyGuess(state, "Q").state;
    assert.equal(state.lost, true);
    assert.equal(remainingGuesses(state), 0);
  });

  it("ignores duplicate guesses", () => {
    const state = buildRound({
      wordId: "w4",
      hiddenText: "bon",
      clue: "good",
      hiddenLang: "french",
    });
    const first = applyGuess(state, "B");
    const dup = applyGuess(first.state, "B");
    assert.equal(dup.alreadyGuessed, true);
    assert.equal(dup.state.wrongCount, 0);
  });

  it("resolveHiddenSide respects direction", () => {
    const fr = resolveHiddenSide("french", "chat", "cat", false);
    assert.equal(fr.hiddenLang, "french");
    assert.equal(fr.hiddenText, "chat");
    assert.equal(fr.clue, "cat");
    const en = resolveHiddenSide("english", "chat", "cat", true);
    assert.equal(en.hiddenLang, "english");
  });
});
