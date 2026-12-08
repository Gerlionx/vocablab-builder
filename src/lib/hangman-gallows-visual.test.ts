import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveGallowsFigure } from "./hangman-gallows-visual.ts";

describe("hangman gallows visual", () => {
  it("quick: first wrong shows full figure", () => {
    const s = resolveGallowsFigure(1, 2, "quick");
    assert.equal(s.fullFigure, true);
    assert.equal(s.lost, false);
  });

  it("quick: second wrong is lost", () => {
    const s = resolveGallowsFigure(2, 2, "quick");
    assert.equal(s.lost, true);
  });

  it("classic: builds head through arms; lost on final wrong", () => {
    assert.equal(resolveGallowsFigure(1, 6, "classic").head, true);
    assert.equal(resolveGallowsFigure(2, 6, "classic").body, true);
    assert.equal(resolveGallowsFigure(3, 6, "classic").legs, true);
    assert.equal(resolveGallowsFigure(4, 6, "classic").arms, true);
    assert.equal(resolveGallowsFigure(5, 6, "classic").lost, false);
    assert.equal(resolveGallowsFigure(6, 6, "classic").lost, true);
  });
});
