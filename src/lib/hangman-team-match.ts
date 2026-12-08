import type { AskDirection } from "./game-settings.ts";
import {
  applyGuess,
  buildRound,
  revealedWord,
  type HangmanRoundState,
} from "./hangman-engine.ts";
import {
  hangmanPlayableWords,
  pickFairHangmanWordSet,
  type HangmanWordPick,
} from "./hangman-words.ts";
import type { Word } from "./vocab-data.ts";

export type TeamHangmanAllocation = {
  states: Record<number, HangmanRoundState>;
  wordIds: Record<number, string>;
  usedWordIds: string[];
};

function teamIndices(states: Record<number, HangmanRoundState>): number[] {
  return Object.keys(states)
    .map(Number)
    .sort((a, b) => a - b);
}

function recordForTeams<T>(teams: number[], value: T): Record<number, T> {
  return Object.fromEntries(teams.map((t) => [t, value]));
}

export type AllocateHangmanOptions = {
  /** When regenerating, prefer words not in this set. */
  avoidWordIds?: Iterable<string>;
};

/** Pick one fair word per team when the match starts (or on regenerate). */
export function allocateHangmanTeamWords(
  pool: Pick<Word, "id" | "french" | "english">[],
  direction: AskDirection,
  maxWrongGuesses: number,
  teamCount = 2,
  options?: AllocateHangmanOptions,
): TeamHangmanAllocation | null {
  const deck = hangmanPlayableWords(pool);
  if (deck.length < teamCount) return null;

  const avoid = new Set(options?.avoidWordIds ?? []);
  const picks = pickFairHangmanWordSet(deck, direction, teamCount, avoid);
  if (!picks) return null;

  const wordIds: Record<number, string> = {};
  const states: Record<number, HangmanRoundState> = {};
  for (let team = 0; team < teamCount; team++) {
    const pick = picks[team]!;
    wordIds[team] = pick.word.id;
    states[team] = roundFromPick(pick, maxWrongGuesses);
  }

  return { states, wordIds, usedWordIds: picks.map((p) => p.word.id) };
}

function roundFromPick(pick: HangmanWordPick, maxWrongGuesses: number): HangmanRoundState {
  const hiddenText =
    pick.hiddenLang === "french" ? pick.word.french : pick.word.english;
  const clue = pick.hiddenLang === "french" ? pick.word.english : pick.word.french;
  return buildRound({
    wordId: pick.word.id,
    hiddenText,
    clue,
    hiddenLang: pick.hiddenLang,
    maxWrongGuesses,
  });
}

export type TeamHangmanProgress = {
  /** Per-team hangman board (word fixed for the whole match). */
  states: Record<number, HangmanRoundState>;
  /** Team whose turn it is to spin / guess. */
  turn: number;
  /** First player spun per team (for flawless draw). */
  firstPlayerByTeam: Record<number, string | null>;
  /** Names removed from the wheel after a wrong guess. */
  playedNames: Record<string, boolean>;
  /** Team has filled their word. */
  teamComplete: Record<number, boolean>;
  /** Team completed using only their first player with no wrong guesses that streak. */
  flawlessFirstPlayer: Record<number, boolean>;
  /** Wrong guesses by the active player during the current streak. */
  wrongThisStreak: number;
  /** Which team completed first (for tie-break). */
  firstCompleter: number | null;
  /** Letter guesses per pupil across the match (winner screen ranking). */
  playerStats: Record<string, HangmanPlayerStats>;
};

export type HangmanPlayerStats = { correct: number; wrong: number };

function bumpPlayerStats(
  stats: Record<string, HangmanPlayerStats>,
  playerName: string,
  correct: boolean,
): Record<string, HangmanPlayerStats> {
  const cur = stats[playerName] ?? { correct: 0, wrong: 0 };
  return {
    ...stats,
    [playerName]: correct
      ? { ...cur, correct: cur.correct + 1 }
      : { ...cur, wrong: cur.wrong + 1 },
  };
}

export type HangmanStandingRow = { name: string; correct: number; wrong: number };

/** Each team's players, most correct letters first (fewer misses breaks ties). */
export function hangmanTeamStandings(
  progress: TeamHangmanProgress,
  players: { name: string; team: number }[],
): Record<number, HangmanStandingRow[]> {
  const out: Record<number, HangmanStandingRow[]> = {};
  for (const p of players) {
    const s = progress.playerStats?.[p.name] ?? { correct: 0, wrong: 0 };
    (out[p.team] ??= []).push({ name: p.name, correct: s.correct, wrong: s.wrong });
  }
  for (const rows of Object.values(out)) {
    rows.sort((a, b) => b.correct - a.correct || a.wrong - b.wrong || a.name.localeCompare(b.name));
  }
  return out;
}

export function newTeamHangmanProgress(
  states: Record<number, HangmanRoundState>,
): TeamHangmanProgress {
  const teams = teamIndices(states);
  return {
    states,
    turn: teams[0] ?? 0,
    firstPlayerByTeam: recordForTeams(teams, null),
    playedNames: {},
    teamComplete: recordForTeams(teams, false),
    flawlessFirstPlayer: recordForTeams(teams, false),
    wrongThisStreak: 0,
    firstCompleter: null,
    playerStats: {},
  };
}

export type TeamGuessOutcome = {
  progress: TeamHangmanProgress;
  correct: boolean;
  alreadyGuessed: boolean;
  /** Active player leaves the wheel after a wrong letter. */
  removePlayer: boolean;
  /** Turn passes to the other team. */
  switchTeam: boolean;
  winner: number | "draw" | null;
};

function teamIsSidlined(
  team: number,
  teamComplete: Record<number, boolean>,
  states: Record<number, HangmanRoundState>,
): boolean {
  if (teamComplete[team]) return true;
  return Boolean(states[team]?.lost);
}

export function nextTeamTurn(
  from: number,
  teamCount: number,
  teamComplete: Record<number, boolean>,
  states: Record<number, HangmanRoundState>,
): number {
  for (let step = 1; step <= teamCount; step++) {
    const next = (from + step) % teamCount;
    if (!teamIsSidlined(next, teamComplete, states)) return next;
  }
  return from;
}

/** Distinct correct letters a team has found in its word. */
export function teamLettersGuessed(state: HangmanRoundState): number {
  const inWord = new Set(
    state.cells.flatMap((c) => (c.kind === "letter" ? [c.key] : [])),
  );
  return state.guessed.filter((k) => inWord.has(k)).length;
}

export type HangmanTeamPlace = { team: number; place: number; letters: number };

/**
 * Final team order for the winner screen: the winner is 1st, the rest by finished word
 * then letters guessed. Tied teams share a place; on a draw the tied leaders are all 1st.
 */
export function hangmanTeamPlaces(
  progress: TeamHangmanProgress,
  result: number | "draw" | null,
): HangmanTeamPlace[] {
  const rows = progressTeams(progress).map((team) => {
    const state = progress.states[team];
    return {
      team,
      complete: Boolean(progress.teamComplete[team] || state?.won),
      letters: state ? teamLettersGuessed(state) : 0,
    };
  });
  const byProgress = (a: (typeof rows)[number], b: (typeof rows)[number]) =>
    Number(b.complete) - Number(a.complete) || b.letters - a.letters || a.team - b.team;
  const sameRank = (a: (typeof rows)[number], b: (typeof rows)[number]) =>
    a.complete === b.complete && a.letters === b.letters;

  let leaders: typeof rows;
  if (typeof result === "number") {
    leaders = rows.filter((r) => r.team === result);
  } else if (result === "draw") {
    const anyComplete = rows.some((r) => r.complete);
    const best = Math.max(0, ...rows.map((r) => r.letters));
    leaders = rows.filter((r) => (anyComplete ? r.complete : r.letters === best));
  } else {
    leaders = [];
  }
  const rest = rows.filter((r) => !leaders.includes(r)).sort(byProgress);

  const out: HangmanTeamPlace[] = leaders
    .sort((a, b) => a.team - b.team)
    .map((r) => ({ team: r.team, place: 1, letters: r.letters }));
  // Dense places: two teams sharing 1st means the next team is 2nd.
  rest.forEach((r, i) => {
    const prev = rest[i - 1];
    const lastPlace = out[out.length - 1]?.place ?? 0;
    const place = prev && sameRank(prev, r) ? lastPlace : lastPlace + 1;
    out.push({ team: r.team, place, letters: r.letters });
  });
  return out;
}

/**
 * Every play ends on a wrong letter, so when a team runs out of guesses the others
 * keep playing until they finish or also run out — same number of plays each.
 * If every team runs out, most letters guessed wins; equal letters is a draw.
 */
export function resolveEliminationWinner(progress: TeamHangmanProgress): number | "draw" | null {
  const teams = progressTeams(progress);
  if (!teams.length) return null;
  if (!teams.every((t) => progress.states[t]?.lost)) return null;
  const letters = teams.map((t) => teamLettersGuessed(progress.states[t]!));
  const best = Math.max(...letters);
  const leaders = teams.filter((_, i) => letters[i] === best);
  return leaders.length === 1 ? leaders[0]! : "draw";
}

/**
 * One letter guess for the active team during a player's streak.
 * Correct → same team keeps going. Wrong → player off wheel, next team's turn.
 */
export function applyTeamHangmanGuess(
  progress: TeamHangmanProgress,
  team: number,
  playerName: string,
  letter: string,
): TeamGuessOutcome {
  const state = progress.states[team];
  if (!state || progress.teamComplete[team] || state.lost) {
    return {
      progress,
      correct: false,
      alreadyGuessed: true,
      removePlayer: false,
      switchTeam: false,
      winner: null,
    };
  }

  const result = applyGuess(state, letter);
  if (result.alreadyGuessed) {
    return {
      progress,
      correct: false,
      alreadyGuessed: true,
      removePlayer: false,
      switchTeam: false,
      winner: null,
    };
  }

  const nextStates = { ...progress.states, [team]: result.state };
  let next: TeamHangmanProgress = {
    ...progress,
    states: nextStates,
    playerStats: bumpPlayerStats(progress.playerStats ?? {}, playerName, result.correct),
  };

  if (result.correct && result.won) {
    const flawless =
      next.firstPlayerByTeam[team] === playerName && next.wrongThisStreak === 0;
    const teamComplete = { ...next.teamComplete, [team]: true };
    const flawlessFirst = { ...next.flawlessFirstPlayer, [team]: flawless };
    const firstCompleter = next.firstCompleter ?? team;
    next = {
      ...next,
      teamComplete,
      flawlessFirstPlayer: flawlessFirst,
      firstCompleter,
    };
    const winner = resolveTeamHangmanWinner(next);
    // Solved in one go: every team still on its first try gets the same chance.
    const challenger = winner == null ? nextFirstTryChallenger(next, team) : null;
    if (challenger != null) next = { ...next, turn: challenger, wrongThisStreak: 0 };
    return {
      progress: next,
      correct: true,
      alreadyGuessed: false,
      removePlayer: false,
      switchTeam: challenger != null,
      winner,
    };
  }

  if (result.correct) {
    return {
      progress: next,
      correct: true,
      alreadyGuessed: false,
      removePlayer: false,
      switchTeam: false,
      winner: null,
    };
  }

  const teamCount = teamIndices(next.states).length;
  const playedNames = { ...next.playedNames, [playerName]: true };
  next = { ...next, playedNames, wrongThisStreak: 0 };
  const firstTryRace = progressTeams(next).some(
    (t) => next.teamComplete[t] && next.flawlessFirstPlayer[t],
  );
  const other = firstTryRace
    ? (nextFirstTryChallenger(next, team) ??
      nextTeamTurn(team, teamCount, next.teamComplete, nextStates))
    : nextTeamTurn(team, teamCount, next.teamComplete, nextStates);
  next = { ...next, turn: other };

  // A missed first try can settle a race someone already won in one go.
  const raceWinner = progressTeams(next).some((t) => next.teamComplete[t])
    ? resolveTeamHangmanWinner(next)
    : null;
  const elimWinner = result.lost ? resolveEliminationWinner(next) : null;

  return {
    progress: next,
    correct: false,
    alreadyGuessed: false,
    removePlayer: true,
    switchTeam: true,
    winner: raceWinner ?? elimWinner,
  };
}

/** Next team (after `from`) that has not finished, is not out, and is still on its first try. */
function nextFirstTryChallenger(progress: TeamHangmanProgress, from: number): number | null {
  const teams = progressTeams(progress);
  const n = teams.length;
  const start = teams.indexOf(from);
  for (let step = 1; step <= n; step++) {
    const t = teams[(start + step) % n]!;
    if (progress.teamComplete[t] || progress.states[t]?.lost) continue;
    if (teamCanStillFlawlessFinish(progress, t)) return t;
  }
  return null;
}

/** Register the first player spun for a team. */
export function noteFirstPlayer(
  progress: TeamHangmanProgress,
  team: number,
  playerName: string,
): TeamHangmanProgress {
  if (progress.firstPlayerByTeam[team]) return progress;
  return {
    ...progress,
    firstPlayerByTeam: { ...progress.firstPlayerByTeam, [team]: playerName },
    wrongThisStreak: 0,
  };
}

/** After landing on a player, begin their letter-guessing streak. */
export function beginPlayerStreak(progress: TeamHangmanProgress): TeamHangmanProgress {
  return { ...progress, wrongThisStreak: 0 };
}

/**
 * First team to complete wins unless every team completes with their first player
 * and no wrong guesses — then draw.
 */
function progressTeams(progress: TeamHangmanProgress): number[] {
  const fromStates = teamIndices(progress.states);
  if (fromStates.length) return fromStates;
  return Object.keys(progress.teamComplete)
    .map(Number)
    .sort((a, b) => a - b);
}

/** "Red", "Red and Blue", "Red, Blue and Gold". */
export function joinLabels(labels: string[]): string {
  if (labels.length <= 1) return labels[0] ?? "";
  return `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
}

/** Copy for the win screen — hangman is word-race, not points. */
export function hangmanMatchWinSubtitle(
  progress: TeamHangmanProgress,
  result: number | "draw" | null,
  teamLabel: (team: number) => string,
): string {
  const teams = progressTeams(progress);
  const allOut = teams.length > 0 && teams.every((t) => progress.states[t]?.lost);
  const lettersLine = () =>
    teams
      .map((t) => {
        const state = progress.states[t];
        if (!state) return null;
        const n = teamLettersGuessed(state);
        return `${teamLabel(t)} ${n} ${n === 1 ? "letter" : "letters"}`;
      })
      .filter(Boolean)
      .join(" · ");
  if (result === "draw") {
    if (allOut) {
      return `Everyone ran out of guesses with the same letters — draw. ${lettersLine()}`;
    }
    const firstTry = teams.filter((t) => progress.teamComplete[t] && progress.flawlessFirstPlayer[t]);
    return `${joinLabels(firstTry.map(teamLabel))} solved their words in one go — shared 1st place.`;
  }
  if (typeof result === "number") {
    const state = progress.states[result];
    const who = teamLabel(result);
    if (allOut) {
      return `Everyone ran out of guesses — ${who} guessed the most letters. ${lettersLine()}`;
    }
    const opponentOut = teams.some((t) => t !== result && progress.states[t]?.lost);
    if (opponentOut && state?.won) return `${who} finished their word`;
    return `${who} finished their word first`;
  }
  return teams
    .map((t) => {
      const state = progress.states[t];
      if (!state) return null;
      return `${teamLabel(t)}: ${revealedWord(state)}`;
    })
    .filter(Boolean)
    .join(" · ");
}

/** Team can still finish in one go with their first spun player (no wrong letter yet). */
export function teamCanStillFlawlessFinish(
  progress: TeamHangmanProgress,
  team: number,
): boolean {
  if (progress.teamComplete[team]) return false;
  const first = progress.firstPlayerByTeam[team];
  if (!first) return true;
  if (progress.playedNames[first]) return false;
  return true;
}

/**
 * First team to complete wins, except when someone finishes in one try: other teams
 * must get the same chance. If every team finishes in one try → draw.
 */
export function resolveTeamHangmanWinner(progress: TeamHangmanProgress): number | "draw" | null {
  const teams = progressTeams(progress);
  const done = teams.filter((t) => progress.teamComplete[t]);
  if (!done.length) return null;

  const anyFlawlessComplete = done.some((t) => progress.flawlessFirstPlayer[t]);

  if (anyFlawlessComplete && done.length < teams.length) {
    const waiting = teams.some(
      (t) =>
        !progress.teamComplete[t] &&
        !progress.states[t]?.lost &&
        teamCanStillFlawlessFinish(progress, t),
    );
    if (waiting) return null;
    const flawlessTeams = done.filter((t) => progress.flawlessFirstPlayer[t]);
    if (flawlessTeams.length > 1) return "draw";
    return flawlessTeams[0]!;
  }

  if (done.length === teams.length) {
    if (teams.every((t) => progress.flawlessFirstPlayer[t])) {
      return "draw";
    }
    return progress.firstCompleter ?? done[0]!;
  }

  if (done.length === 1 && !progress.flawlessFirstPlayer[done[0]!]) {
    return done[0]!;
  }

  if (done.length === 1 && progress.flawlessFirstPlayer[done[0]!]) {
    return teams.some((t) => teamCanStillFlawlessFinish(progress, t))
      ? null
      : done[0]!;
  }

  return progress.firstCompleter ?? done[0]!;
}

/** Skip teams that already completed their word when choosing turn. */
export function nextActiveTeam(
  from: number,
  teamComplete: Record<number, boolean>,
  teamCount: number,
  states: Record<number, HangmanRoundState>,
): number {
  return nextTeamTurn(from, teamCount, teamComplete, states);
}

function parseRoundState(raw: unknown): HangmanRoundState | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.wordId !== "string" || typeof o.clue !== "string") return null;
  if (o.hiddenLang !== "french" && o.hiddenLang !== "english") return null;
  if (!Array.isArray(o.cells) || !Array.isArray(o.guessed)) return null;
  return {
    wordId: o.wordId,
    clue: o.clue,
    hiddenLang: o.hiddenLang,
    cells: o.cells as HangmanRoundState["cells"],
    guessed: o.guessed.map(String),
    wrongCount: Math.max(0, Math.round(Number(o.wrongCount) || 0)),
    maxWrongGuesses: Math.max(1, Math.round(Number(o.maxWrongGuesses) || 6)),
    won: Boolean(o.won),
    lost: Boolean(o.lost),
  };
}

function parseBoolRecord(raw: unknown): Record<number, boolean> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<number, boolean> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const team = Number(k);
    if (Number.isFinite(team) && typeof v === "boolean") out[team] = v;
  }
  return out;
}

function parseStringRecord(raw: unknown): Record<number, string | null> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<number, string | null> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const team = Number(k);
    if (!Number.isFinite(team)) continue;
    out[team] = v === null || typeof v === "string" ? v : null;
  }
  return out;
}

/** Restore hangman match progress from session storage. */
export function parseTeamHangmanProgress(raw: unknown): TeamHangmanProgress | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (!o.states || typeof o.states !== "object") return null;

  const states: Record<number, HangmanRoundState> = {};
  for (const [k, v] of Object.entries(o.states as Record<string, unknown>)) {
    const team = Number(k);
    const state = parseRoundState(v);
    if (!Number.isFinite(team) || !state) return null;
    states[team] = state;
  }
  if (!Object.keys(states).length) return null;

  const teams = teamIndices(states);
  const turnRaw = Math.round(Number(o.turn));
  const turn = teams.includes(turnRaw) ? turnRaw : (teams[0] ?? 0);

  return {
    states,
    turn,
    firstPlayerByTeam: parseStringRecord(o.firstPlayerByTeam),
    playedNames: asNameFlags(o.playedNames),
    teamComplete: parseBoolRecord(o.teamComplete),
    flawlessFirstPlayer: parseBoolRecord(o.flawlessFirstPlayer),
    wrongThisStreak: Math.max(0, Math.round(Number(o.wrongThisStreak) || 0)),
    firstCompleter:
      o.firstCompleter === null || o.firstCompleter === undefined
        ? null
        : Number.isFinite(Number(o.firstCompleter))
          ? Math.round(Number(o.firstCompleter))
          : null,
    playerStats: parsePlayerStats(o.playerStats),
  };
}

function parsePlayerStats(raw: unknown): Record<string, HangmanPlayerStats> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, HangmanPlayerStats> = {};
  for (const [name, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== "object") continue;
    const s = v as Record<string, unknown>;
    out[name] = {
      correct: Math.max(0, Math.round(Number(s["correct"]) || 0)),
      wrong: Math.max(0, Math.round(Number(s["wrong"]) || 0)),
    };
  }
  return out;
}

function asNameFlags(raw: unknown): Record<string, boolean> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === "boolean") out[k] = v;
  }
  return out;
}
