import { reachedScoreToWin } from "./wheel-score-race.ts";

export type HangmanPlayer = { name: string; team: number };

export function wheelPoolForTeam(
  players: HangmanPlayer[],
  team: number,
  playedNames: Record<string, boolean>,
): HangmanPlayer[] {
  return players.filter((p) => p.team === team && !playedNames[p.name]);
}

export function anyUnplayed(
  players: HangmanPlayer[],
  playedNames: Record<string, boolean>,
): boolean {
  return players.some((p) => !playedNames[p.name]);
}

export function allPlayed(
  players: HangmanPlayer[],
  playedNames: Record<string, boolean>,
): boolean {
  return players.length > 0 && players.every((p) => playedNames[p.name]);
}

export function markPlayed(
  playedNames: Record<string, boolean>,
  name: string,
): Record<string, boolean> {
  if (playedNames[name]) return playedNames;
  return { ...playedNames, [name]: true };
}

export function nextTeamWithPool(
  from: number,
  teamCount: number,
  players: HangmanPlayer[],
  playedNames: Record<string, boolean>,
): number {
  for (let step = 1; step <= teamCount; step++) {
    const next = (from + step) % teamCount;
    if (wheelPoolForTeam(players, next, playedNames).length > 0) return next;
  }
  return from;
}

export type TurnAdvanceResult = {
  turn: number;
  playedNames: Record<string, boolean>;
  poolReset: boolean;
  winner: number | null;
  wordsByTeam: Record<number, string | undefined>;
};

/**
 * After a hangman round: mark the player played, rotate to the next team,
 * reset the name pool when everyone has played, declare winner at score target.
 */
export function advanceAfterRound(opts: {
  currentTurn: number;
  teamCount: number;
  players: HangmanPlayer[];
  playedNames: Record<string, boolean>;
  pickedName: string;
  scores: number[];
  scoreToWin: number;
  firstToReachTarget: number | null;
  wordsByTeam: Record<number, string | undefined>;
}): TurnAdvanceResult {
  const { teamCount, players, pickedName, scores, scoreToWin, firstToReachTarget } = opts;
  let playedNames = markPlayed(opts.playedNames, pickedName);
  let wordsByTeam = { ...opts.wordsByTeam };
  let poolReset = false;

  if (firstToReachTarget != null && reachedScoreToWin(scores, scoreToWin)) {
    return {
      turn: opts.currentTurn,
      playedNames,
      poolReset: false,
      winner: firstToReachTarget,
      wordsByTeam,
    };
  }

  let turn = nextTeamWithPool(opts.currentTurn, teamCount, players, playedNames);

  if (allPlayed(players, playedNames)) {
    playedNames = {};
    wordsByTeam = {};
    poolReset = true;
    turn = nextTeamWithPool(turn, teamCount, players, playedNames);
  }

  return { turn, playedNames, poolReset, winner: null, wordsByTeam };
}
