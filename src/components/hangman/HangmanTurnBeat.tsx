import type { CSSProperties } from "react";
import type { HangmanRoundState } from "@/lib/hangman-engine";
import type { HangmanGallowsStyle } from "@/lib/hangman-gallows-visual";
import { HangmanGallows } from "./HangmanGallows";
import { HangmanTeamBar } from "./HangmanTeamBar";
import { HangmanWordLine } from "./HangmanWordLine";

type TeamInfo = { label: string; fill: string };

type HangmanTurnBeatProps = {
  teams: TeamInfo[];
  states: Record<number, HangmanRoundState>;
  activeTeam: number;
  playerName: string;
  letter: string;
  wrongCount: number;
  maxWrong: number;
  lost: boolean;
  /** Team finished its word in one go — others still get their first try. */
  solved?: boolean;
  nextTeam: number;
  onDone: () => void;
  gallowsStyle?: HangmanGallowsStyle;
  matchWinner?: number | "draw" | null;
  winnerLabel?: string;
};

export function HangmanTurnBeat({
  teams,
  states,
  activeTeam,
  playerName,
  letter,
  wrongCount,
  maxWrong,
  lost,
  solved = false,
  nextTeam,
  onDone,
  gallowsStyle = "classic",
  matchWinner = null,
  winnerLabel,
}: HangmanTurnBeatProps) {
  const nextLabel = teams[nextTeam]?.label ?? "Next team";
  const teamLabel = teams[activeTeam]?.label;
  const matchOver = matchWinner != null;
  const allOut = Object.values(states).every((s) => s.lost);
  const solvedState = states[activeTeam];

  return (
    <div className="vocablab-hangman-beat">
      <div
        className="vocablab-hangman-match-play"
        style={{ "--team-cols": teams.length } as CSSProperties}
      >
        <div className="vocablab-hangman-match-layout">
          <HangmanTeamBar
            teams={teams}
            states={states}
            activeTeam={activeTeam}
            phase="spotlight"
            still
          />
          <div className="vocablab-hangman-match-center vocablab-hangman-beat-center font-kids">
            <p className={`vocablab-hangman-beat-headline${solved ? " is-solved" : ""}`}>
              {solved ? (
                <>{teamLabel ?? "Team"} solved it in one go!</>
              ) : (
                <>
                  Not in the word — <span className="vocablab-hangman-beat-letter">{letter.toUpperCase()}</span>
                </>
              )}
            </p>
            <p className="vocablab-hangman-beat-sub">
              {playerName} · {teams[activeTeam]?.label ?? "Team"}
            </p>
            {solved && solvedState ? (
              <div className="vocablab-hangman-beat-solved">
                <HangmanWordLine state={solvedState} />
              </div>
            ) : (
              <HangmanGallows
                wrongCount={wrongCount}
                maxWrong={maxWrong}
                style={gallowsStyle}
                highlightPart
                teamLabel={lost && !matchOver ? teamLabel : undefined}
                outMessageLarge={lost && !matchOver}
                hideOutMessage={matchOver}
              />
            )}
            {matchOver ? (
              <div
                className="vocablab-hangman-beat-match-win font-kids"
                role="status"
                style={
                  typeof matchWinner === "number" && teams[matchWinner]
                    ? ({ "--winner-color": teams[matchWinner].fill } as CSSProperties)
                    : undefined
                }
              >
                <p className="vocablab-hangman-beat-match-win-title">
                  {matchWinner === "draw" ? "It's a draw!" : `${winnerLabel ?? "Team"} wins the match!`}
                </p>
                <p className="vocablab-hangman-beat-match-win-sub">
                  {allOut
                    ? matchWinner === "draw"
                      ? "Every team ran out of guesses with the same number of letters."
                      : "Every team ran out of guesses — most letters guessed wins."
                    : matchWinner === "draw"
                      ? "More than one team solved their word in one go."
                      : `${winnerLabel ?? "Team"} solved their word in one go — no other team matched it.`}
                </p>
              </div>
            ) : solved ? (
              <p className="vocablab-hangman-beat-next">
                Every team gets one first try to match it · Next up: {nextLabel}
              </p>
            ) : (
              <p className="vocablab-hangman-beat-next">Next up: {nextLabel}</p>
            )}
          </div>
          <div className="vocablab-hangman-beat-actions">
            <button
              type="button"
              onClick={onDone}
              className="vocablab-hangman-continue-btn rounded-full bg-primary px-12 py-3 font-kids text-2xl font-semibold text-primary-foreground shadow-lg sm:px-16 sm:py-4 sm:text-3xl"
            >
              {matchOver ? "Show winner" : "Continue"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
