import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { unownedLessonsToAdopt } from "./lesson-cache-scope.ts";

describe("adopting lessons cached before per-account storage", () => {
  it("leaves another teacher's browser copy alone", () => {
    const dorinaCache = [{ id: "d1" }, { id: "d2" }, { id: "local-only" }];
    assert.equal(unownedLessonsToAdopt(dorinaCache, new Set()), null);
    assert.equal(unownedLessonsToAdopt(dorinaCache, new Set(["m1"])), null);
  });

  it("uploads only the missing lessons when the copy is this teacher's", () => {
    const cache = [{ id: "d1" }, { id: "hang-1" }, { id: "hang-1" }, { id: "d2" }];
    assert.deepEqual(unownedLessonsToAdopt(cache, new Set(["d1", "d2"])), [{ id: "hang-1" }]);
    assert.deepEqual(unownedLessonsToAdopt([{ id: "d1" }], new Set(["d1"])), []);
  });
});
