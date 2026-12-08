import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_TEAM_COLOR_IDS,
  MAX_TEAMS,
  TEAM_COLORS,
  asTeamCount,
  colorById,
  rainbowPaint,
  splitEven,
  splitTeams,
  teamSlicePaint,
  wheelRosterChipPaint,
} from "./team-colors.ts";

describe("team colors", () => {
  it("has six projector palettes, one default per team slot", () => {
    assert.equal(TEAM_COLORS.length, 6);
    assert.equal(DEFAULT_TEAM_COLOR_IDS.length, MAX_TEAMS);
    assert.deepEqual(
      [...DEFAULT_TEAM_COLOR_IDS].sort(),
      TEAM_COLORS.map((c) => c.id).sort(),
    );
  });

  it("team counts run 2 to 6 and fall back to 2", () => {
    assert.equal(asTeamCount(6), 6);
    assert.equal(asTeamCount(4), 4);
    assert.equal(asTeamCount(7), 2);
    assert.equal(asTeamCount("x"), 2);
  });

  it("looks up by id and falls back to red", () => {
    assert.equal(colorById("blue").label, "Blue Team");
    assert.equal(colorById("missing").id, "red");
  });

  it("deals names round-robin into 2 or 3 teams", () => {
    const names = ["A", "B", "C", "D", "E"];
    assert.deepEqual(splitTeams(names, 2), [
      ["A", "C", "E"],
      ["B", "D"],
    ]);
    assert.deepEqual(splitTeams(names, 3), [["A", "D"], ["B", "E"], ["C"]]);
    assert.deepEqual(splitEven(["A", "B", "C"]), [
      ["A", "C"],
      ["B"],
    ]);
  });

  it("cycles rainbow paint and alternates team slice shades", () => {
    assert.equal(rainbowPaint(0).fill, rainbowPaint(6).fill);
    assert.notEqual(rainbowPaint(0).fill, rainbowPaint(1).fill);
    const red = colorById("red");
    assert.equal(teamSlicePaint(red, 0).fill, red.fill);
    assert.match(teamSlicePaint(red, 1).fill, /color-mix/);
    assert.notEqual(teamSlicePaint(red, 0).fill, teamSlicePaint(red, 1).fill);
    assert.equal(wheelRosterChipPaint({ type: "solo", index: 0 }).fill, rainbowPaint(0).fill);
    assert.equal(
      wheelRosterChipPaint({ type: "team", team: red, index: 0 }).fill,
      teamSlicePaint(red, 0).fill,
    );
  });
});
