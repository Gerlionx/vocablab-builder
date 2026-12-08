import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildRound } from "./hangman-engine.ts";
import { groupCellsIntoWords, wordlineFit, WORDLINE_MIN_FIT } from "./hangman-wordline.ts";

function buildHangmanRound(hiddenText: string) {
  return buildRound({ wordId: "w", hiddenText, clue: "", hiddenLang: "french" });
}

function wordsOf(phrase: string) {
  const state = buildHangmanRound(phrase);
  return groupCellsIntoWords(state.cells).map((w) => w.cells.map((c) => c.cell.char).join(""));
}

describe("groupCellsIntoWords", () => {
  it("keeps every word whole and drops the spaces between them", () => {
    assert.deepEqual(wordsOf("on va en ville"), ["on", "va", "en", "ville"]);
  });

  it("keeps apostrophes and hyphens inside their word", () => {
    assert.deepEqual(wordsOf("l'Arc de Triomphe"), ["l'Arc", "de", "Triomphe"]);
    assert.deepEqual(wordsOf("Saint-Michel"), ["Saint-Michel"]);
  });

  it("keeps the original cell index for every letter", () => {
    const state = buildHangmanRound("a bc");
    const groups = groupCellsIntoWords(state.cells);
    assert.deepEqual(
      groups.map((g) => g.cells.map((c) => c.index)),
      [[0], [2, 3]],
    );
  });
});

describe("wordlineFit", () => {
  it("keeps full size when the phrase fits", () => {
    assert.equal(wordlineFit(400, 800), 1);
  });

  it("shrinks a slightly too long phrase onto one row", () => {
    const scale = wordlineFit(1000, 800);
    assert.ok(scale != null && scale <= 0.8 && scale >= WORDLINE_MIN_FIT);
  });

  it("wraps between words rather than shrinking too far", () => {
    assert.equal(wordlineFit(2000, 800), null);
  });
});
