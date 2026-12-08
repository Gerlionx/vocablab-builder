import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isValidUsername, normalizeUsername } from "./teacher-login.ts";

describe("teacher username", () => {
  it("accepts short lowercase handles and normalises case", () => {
    assert.equal(isValidUsername("mfl"), true);
    assert.equal(isValidUsername(" Admin "), true);
    assert.equal(normalizeUsername(" MFL "), "mfl");
    assert.equal(isValidUsername("mrs.smith_2"), true);
  });

  it("rejects emails, spaces and too-short names", () => {
    assert.equal(isValidUsername("a@b.com"), false);
    assert.equal(isValidUsername("mr smith"), false);
    assert.equal(isValidUsername("ab"), false);
    assert.equal(isValidUsername(".mfl"), false);
  });
});
