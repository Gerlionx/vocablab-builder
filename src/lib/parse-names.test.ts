import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TEAM_LABELS, parseNames } from "./parse-names.ts";

describe("parseNames", () => {
  it("splits only on new lines", () => {
    assert.deepEqual(parseNames("Amy\nBen, Cara; Dan | Eve/Fay"), [
      "Amy",
      "Ben Cara Dan Eve Fay",
    ]);
  });

  it("turns a comma on one line into a single spaced name", () => {
    assert.deepEqual(parseNames("Jon, Doe"), ["Jon Doe"]);
  });

  it("collapses spaces and strips list marks", () => {
    assert.deepEqual(parseNames("  •  Ada  Lovelace  \n- Bob"), ["Ada Lovelace", "Bob"]);
  });

  it("keeps apostrophes and hyphens in names", () => {
    assert.deepEqual(parseNames("Mary-Jane\nO'Brien"), ["Mary-Jane", "O'Brien"]);
  });

  it("dedupes case-insensitively while keeping first spelling", () => {
    assert.deepEqual(parseNames("Mia\nmia\nMIA\nNoah"), ["Mia", "Noah"]);
  });

  it("ignores blank lines", () => {
    assert.deepEqual(parseNames("\n  \n"), []);
  });

  it("exposes six team labels", () => {
    assert.equal(TEAM_LABELS.length, 6);
    assert.equal(TEAM_LABELS[0], "Team A");
  });
});
