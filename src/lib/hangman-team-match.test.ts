import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  allocateHangmanTeamWords,
  applyTeamHangmanGuess,
  hangmanTeamPlaces,
  hangmanTeamStandings,
  newTeamHangmanProgress,
  parseTeamHangmanProgress,
  noteFirstPlayer,
  resolveEliminationWinner,
  resolveTeamHangmanWinner,
  type TeamHangmanProgress,
} from "./hangman-team-match.ts";
import { buildRound } from "./hangman-engine.ts";

const POOL = [
  { id: "a", french: "chat", english: "cat" },
  { id: "b", french: "chien", english: "dog" },
  { id: "c", french: "maison", english: "house" },
];

describe("hangman team match", () => {
  it("allocates two different words at start", () => {
    const alloc = allocateHangmanTeamWords(POOL, "english", 12);
    assert.ok(alloc);
    assert.notEqual(alloc!.wordIds[0], alloc!.wordIds[1]);
    assert.equal(alloc!.usedWordIds.length, 2);
  });

  it("correct letter keeps the same team on turn", () => {
    const alloc = allocateHangmanTeamWords(POOL, "english", 12)!;
    let p = newTeamHangmanProgress(alloc.states);
    p = noteFirstPlayer(p, 0, "Alice");
    const letter = alloc.states[0]!.cells.find((c) => c.kind === "letter")!.key;
    const out = applyTeamHangmanGuess(p, 0, "Alice", letter);
    assert.equal(out.correct, true);
    assert.equal(out.switchTeam, false);
    assert.equal(out.removePlayer, false);
    assert.equal(out.progress.turn, 0);
  });

  it("wrong letter removes player and switches team", () => {
    const alloc = allocateHangmanTeamWords(POOL, "english", 12)!;
    let p = newTeamHangmanProgress(alloc.states);
    p = noteFirstPlayer(p, 0, "Alice");
    const out = applyTeamHangmanGuess(p, 0, "Alice", "z");
    assert.equal(out.correct, false);
    assert.equal(out.switchTeam, true);
    assert.equal(out.removePlayer, true);
    assert.equal(out.progress.turn, 1);
    assert.equal(out.progress.playedNames["Alice"], true);
  });

  it("draw when both teams complete flawlessly with first player", () => {
    const progress: ReturnType<typeof newTeamHangmanProgress> = {
      states: {} as never,
      turn: 1,
      firstPlayerByTeam: { 0: "A", 1: "B" },
      playedNames: {},
      teamComplete: { 0: true, 1: true },
      flawlessFirstPlayer: { 0: true, 1: true },
      wrongThisStreak: 0,
      firstCompleter: 0,
      playerStats: {},
    };
    assert.equal(resolveTeamHangmanWinner(progress), "draw");
  });

  it("no winner yet when one team flawless-completes and the other can still one-try", () => {
    const progress: ReturnType<typeof newTeamHangmanProgress> = {
      states: {} as never,
      turn: 1,
      firstPlayerByTeam: { 0: "A", 1: null },
      playedNames: {},
      teamComplete: { 0: true, 1: false },
      flawlessFirstPlayer: { 0: true, 1: false },
      wrongThisStreak: 0,
      firstCompleter: 0,
      playerStats: {},
    };
    assert.equal(resolveTeamHangmanWinner(progress), null);
  });

  it("flawless first completer wins when other team blew their one try", () => {
    const progress: ReturnType<typeof newTeamHangmanProgress> = {
      states: {} as never,
      turn: 1,
      firstPlayerByTeam: { 0: "A", 1: "B" },
      playedNames: { B: true },
      teamComplete: { 0: true, 1: false },
      flawlessFirstPlayer: { 0: true, 1: false },
      wrongThisStreak: 0,
      firstCompleter: 0,
      playerStats: {},
    };
    assert.equal(resolveTeamHangmanWinner(progress), 0);
  });

  function twoTeams(maxWrong: number) {
    return newTeamHangmanProgress({
      0: buildRound({ wordId: "a", hiddenText: "cat", clue: "chat", hiddenLang: "english", maxWrongGuesses: maxWrong }),
      1: buildRound({ wordId: "b", hiddenText: "dog", clue: "chien", hiddenLang: "english", maxWrongGuesses: maxWrong }),
    });
  }

  function guess(p: TeamHangmanProgress, team: number, name: string, letter: string) {
    return applyTeamHangmanGuess(p, team, name, letter);
  }

  it("team out of guesses does not end the match — the other team gets its plays", () => {
    let p = twoTeams(1);
    const out = guess(p, 0, "Alice", "Z");
    p = out.progress;
    assert.equal(p.states[0]!.lost, true);
    assert.equal(out.winner, null);
    assert.equal(p.turn, 1);
  });

  it("other team wins by finishing their word after the first team is out", () => {
    let p = twoTeams(1);
    p = guess(p, 0, "Alice", "Z").progress;
    p = guess(p, 1, "Bob", "D").progress;
    p = guess(p, 1, "Bob", "O").progress;
    const out = guess(p, 1, "Bob", "G");
    assert.equal(out.winner, 1);
  });

  it("both teams out after the same plays — more letters guessed wins", () => {
    let p = twoTeams(1);
    p = guess(p, 0, "Alice", "C").progress;
    p = guess(p, 0, "Alice", "A").progress;
    p = guess(p, 0, "Alice", "Z").progress;
    p = guess(p, 1, "Bob", "D").progress;
    const out = guess(p, 1, "Bob", "Z");
    assert.equal(out.winner, 0);
    assert.equal(resolveEliminationWinner(out.progress), 0);
  });

  function threeTeams(maxWrong: number) {
    return newTeamHangmanProgress({
      0: buildRound({ wordId: "a", hiddenText: "cat", clue: "chat", hiddenLang: "english", maxWrongGuesses: maxWrong }),
      1: buildRound({ wordId: "b", hiddenText: "dog", clue: "chien", hiddenLang: "english", maxWrongGuesses: maxWrong }),
      2: buildRound({ wordId: "c", hiddenText: "pig", clue: "cochon", hiddenLang: "english", maxWrongGuesses: maxWrong }),
    });
  }

  function solve(p: TeamHangmanProgress, team: number, name: string, letters: string[]) {
    let out = guess(noteFirstPlayer(p, team, name), team, name, letters[0]!);
    for (const l of letters.slice(1)) out = guess(out.progress, team, name, l);
    return out;
  }

  it("first-try solve hands the turn to the next team instead of ending", () => {
    const out = solve(twoTeams(6), 0, "Alice", ["C", "A", "T"]);
    assert.equal(out.winner, null);
    assert.equal(out.switchTeam, true);
    assert.equal(out.progress.turn, 1);
  });

  it("first-try solver wins once the other team misses its first try", () => {
    let p = solve(twoTeams(6), 0, "Alice", ["C", "A", "T"]).progress;
    p = noteFirstPlayer(p, 1, "Bob");
    p = guess(p, 1, "Bob", "D").progress;
    const out = guess(p, 1, "Bob", "Z");
    assert.equal(out.winner, 0);
  });

  it("both teams solving on the first try is a draw", () => {
    const p = solve(twoTeams(6), 0, "Alice", ["C", "A", "T"]).progress;
    const out = solve(p, 1, "Bob", ["D", "O", "G"]);
    assert.equal(out.winner, "draw");
  });

  it("teams that solve on the first try share 1st place", () => {
    let p = solve(threeTeams(6), 0, "Alice", ["C", "A", "T"]).progress;
    p = solve(p, 1, "Bob", ["D", "O", "G"]).progress;
    p = noteFirstPlayer(p, 2, "Cat");
    const out = guess(p, 2, "Cat", "Z");
    assert.equal(out.winner, "draw");
    assert.deepEqual(
      hangmanTeamPlaces(out.progress, "draw").map((r) => [r.team, r.place]),
      [
        [0, 1],
        [1, 1],
        [2, 2],
      ],
    );
  });

  it("with three teams every team on its first try gets a chance", () => {
    let p = solve(threeTeams(6), 0, "Alice", ["C", "A", "T"]).progress;
    assert.equal(p.turn, 1);
    p = noteFirstPlayer(p, 1, "Bob");
    let out = guess(p, 1, "Bob", "Z");
    assert.equal(out.winner, null);
    assert.equal(out.progress.turn, 2);
    p = noteFirstPlayer(out.progress, 2, "Cat");
    out = guess(p, 2, "Cat", "Z");
    assert.equal(out.winner, 0);
  });

  it("last team in round one solving first try wins at once when the others already missed", () => {
    let p = noteFirstPlayer(threeTeams(6), 0, "Alice");
    p = guess(p, 0, "Alice", "Z").progress;
    p = noteFirstPlayer(p, 1, "Bob");
    p = guess(p, 1, "Bob", "Z").progress;
    const out = solve(p, 2, "Cat", ["P", "I", "G"]);
    assert.equal(out.winner, 2);
  });

  it("after round one the first team to finish wins and the rest share places by letters", () => {
    let p = noteFirstPlayer(threeTeams(6), 0, "Alice");
    p = guess(p, 0, "Alice", "C").progress;
    p = guess(p, 0, "Alice", "Z").progress;
    p = noteFirstPlayer(p, 1, "Bob");
    p = guess(p, 1, "Bob", "D").progress;
    p = guess(p, 1, "Bob", "Z").progress;
    p = noteFirstPlayer(p, 2, "Cat");
    p = guess(p, 2, "Cat", "Z").progress;
    let out = guess(p, 0, "Ann", "A");
    out = guess(out.progress, 0, "Ann", "T");
    assert.equal(out.winner, 0);
    assert.deepEqual(
      hangmanTeamPlaces(out.progress, 0).map((r) => [r.team, r.place]),
      [
        [0, 1],
        [1, 2],
        [2, 3],
      ],
    );
  });

  it("teams that already used their first try get no extra chance", () => {
    let p = noteFirstPlayer(twoTeams(6), 1, "Bob");
    p = guess(p, 1, "Bob", "Z").progress;
    const out = solve(p, 0, "Alice", ["C", "A", "T"]);
    assert.equal(out.winner, 0);
  });

  it("team places: winner 1st, others by letters guessed", () => {
    let p = twoTeams(1);
    p = guess(p, 0, "Alice", "C").progress;
    p = guess(p, 0, "Alice", "A").progress;
    p = guess(p, 0, "Alice", "Z").progress;
    p = guess(p, 1, "Bob", "D").progress;
    p = guess(p, 1, "Bob", "Z").progress;
    assert.deepEqual(hangmanTeamPlaces(p, 0), [
      { team: 0, place: 1, letters: 2 },
      { team: 1, place: 2, letters: 1 },
    ]);
    assert.deepEqual(
      hangmanTeamPlaces({ ...p, states: { ...p.states } }, "draw").map((r) => r.place),
      [1, 2],
    );
  });

  it("team places: draw on equal letters puts both 1st", () => {
    let p = twoTeams(1);
    p = guess(p, 0, "Alice", "Z").progress;
    p = guess(p, 1, "Bob", "Z").progress;
    assert.deepEqual(
      hangmanTeamPlaces(p, "draw").map((r) => r.place),
      [1, 1],
    );
  });

  it("both teams out with the same letters guessed is a draw", () => {
    let p = twoTeams(1);
    p = guess(p, 0, "Alice", "C").progress;
    p = guess(p, 0, "Alice", "Z").progress;
    p = guess(p, 1, "Bob", "D").progress;
    const out = guess(p, 1, "Bob", "Z");
    assert.equal(out.winner, "draw");
  });

  it("first completer wins when both done but not both flawless", () => {
    const progress: ReturnType<typeof newTeamHangmanProgress> = {
      states: {} as never,
      turn: 1,
      firstPlayerByTeam: { 0: "A", 1: "B" },
      playedNames: { B: true },
      teamComplete: { 0: true, 1: true },
      flawlessFirstPlayer: { 0: true, 1: false },
      wrongThisStreak: 0,
      firstCompleter: 0,
      playerStats: {},
    };
    assert.equal(resolveTeamHangmanWinner(progress), 0);
  });

  it("tracks correct and wrong letters per player", () => {
    const alloc = allocateHangmanTeamWords(POOL, "english", 12)!;
    let p = newTeamHangmanProgress(alloc.states);
    p = noteFirstPlayer(p, 0, "Alice");
    const letter = alloc.states[0]!.cells.find((c) => c.kind === "letter")!.key;
    p = applyTeamHangmanGuess(p, 0, "Alice", letter).progress;
    const again = applyTeamHangmanGuess(p, 0, "Alice", letter);
    assert.equal(again.alreadyGuessed, true);
    p = applyTeamHangmanGuess(again.progress, 0, "Alice", "z").progress;
    assert.deepEqual(p.playerStats["Alice"], { correct: 1, wrong: 1 });
  });

  it("standings rank players by letters guessed within each team", () => {
    const progress = {
      ...newTeamHangmanProgress({} as never),
      playerStats: {
        Ann: { correct: 1, wrong: 0 },
        Ben: { correct: 3, wrong: 1 },
        Cat: { correct: 3, wrong: 0 },
        Dan: { correct: 2, wrong: 1 },
      },
    };
    const standings = hangmanTeamStandings(progress, [
      { name: "Ann", team: 0 },
      { name: "Ben", team: 0 },
      { name: "Cat", team: 0 },
      { name: "Eve", team: 0 },
      { name: "Dan", team: 1 },
    ]);
    assert.deepEqual(
      standings[0]!.map((r) => r.name),
      ["Cat", "Ben", "Ann", "Eve"],
    );
    assert.deepEqual(standings[1], [{ name: "Dan", correct: 2, wrong: 1 }]);
  });

  it("restores player stats from session", () => {
    const alloc = allocateHangmanTeamWords(POOL, "english", 12)!;
    const p = {
      ...newTeamHangmanProgress(alloc.states),
      playerStats: { Ann: { correct: 2, wrong: 1 } },
    };
    const restored = parseTeamHangmanProgress(JSON.parse(JSON.stringify(p)));
    assert.deepEqual(restored?.playerStats, { Ann: { correct: 2, wrong: 1 } });
  });
});
