import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { syncTeamColumnDraft } from "./team-roster-draft.ts";

describe("syncTeamColumnDraft", () => {
  it("keeps trailing newline while typing the next name", () => {
    assert.equal(syncTeamColumnDraft(["Alice"], "Alice\n"), "Alice\n");
  });

  it("accepts multiple names from roster", () => {
    assert.equal(
      syncTeamColumnDraft(["Alice", "Bob"], "Alice\nBob"),
      "Alice\nBob",
    );
  });

  it("resets draft when roster changes externally", () => {
    assert.equal(syncTeamColumnDraft(["Ada", "Bob"], "Ada"), "Ada\nBob");
  });
});
