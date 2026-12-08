import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  advanceAfterRound,
  allPlayed,
  markPlayed,
  nextTeamWithPool,
  wheelPoolForTeam,
} from "./hangman-picker.ts";

const players = [
  { name: "Amy", team: 0 },
  { name: "Ben", team: 0 },
  { name: "Cal", team: 1 },
  { name: "Deb", team: 1 },
];

describe("hangman picker", () => {
  it("tracks per-team wheel pools", () => {
    const played = markPlayed({}, "Amy");
    assert.equal(wheelPoolForTeam(players, 0, played).length, 1);
    assert.equal(wheelPoolForTeam(players, 1, played).length, 2);
  });

  it("rotates to the next team with unplayed members", () => {
    const played = { Amy: true, Ben: true };
    assert.equal(nextTeamWithPool(0, 2, players, played), 1);
  });

  it("advances turn to the other team after each round", () => {
    const next = advanceAfterRound({
      currentTurn: 0,
      teamCount: 2,
      players,
      playedNames: {},
      pickedName: "Amy",
      scores: [3, 0],
      scoreToWin: 20,
      firstToReachTarget: null,
      wordsByTeam: { 0: "w1" },
    });
    assert.equal(next.turn, 1);
    assert.equal(next.playedNames["Amy"], true);
    assert.equal(next.winner, null);
  });

  it("resets pool when everyone has played and no winner yet", () => {
    let played: Record<string, boolean> = {};
    for (const p of players) played = markPlayed(played, p.name);
    assert.equal(allPlayed(players, played), true);
    const next = advanceAfterRound({
      currentTurn: 1,
      teamCount: 2,
      players,
      playedNames: played,
      pickedName: "Deb",
      scores: [5, 8],
      scoreToWin: 20,
      firstToReachTarget: null,
      wordsByTeam: { 0: "w1", 1: "w2" },
    });
    assert.equal(next.poolReset, true);
    assert.deepEqual(next.playedNames, {});
    assert.deepEqual(next.wordsByTeam, {});
    assert.equal(next.winner, null);
  });

  it("declares winner when score target reached", () => {
    const next = advanceAfterRound({
      currentTurn: 0,
      teamCount: 2,
      players,
      playedNames: {},
      pickedName: "Amy",
      scores: [20, 12],
      scoreToWin: 20,
      firstToReachTarget: 0,
      wordsByTeam: {},
    });
    assert.equal(next.winner, 0);
  });
});
