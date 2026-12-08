import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pointsForHangmanWin } from "./hangman-scoring.ts";

describe("hangman scoring", () => {
  it("subtracts penalty per wrong guess with floor of 1", () => {
    assert.equal(pointsForHangmanWin(3, 1, 0), 3);
    assert.equal(pointsForHangmanWin(3, 1, 2), 1);
    assert.equal(pointsForHangmanWin(3, 1, 5), 1);
  });
});
