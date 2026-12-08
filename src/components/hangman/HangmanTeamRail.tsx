import type { CSSProperties } from "react";
import type { HangmanRoundState } from "@/lib/hangman-engine";
import { HangmanWordLine } from "./HangmanWordLine";

type HangmanTeamRailProps = {
  teamLabel: string;
  teamColor: string;
  state: HangmanRoundState;
  active?: boolean;
  popKey?: string | null;
  compact?: boolean;
  /** Active turn: spinner’s name in the card (word dashes are above the gallows). */
  playerName?: string;
};

export function HangmanTeamRail({
  teamLabel,
  teamColor,
  state,
  active = false,
  popKey = null,
  compact = false,
  playerName: spinnerName,
}: HangmanTeamRailProps) {
  const showPlayerInCard = active && Boolean(spinnerName?.trim());

  return (
    <div
      className={[
        "vocablab-hangman-team-rail font-kids",
        active ? "is-active" : "",
        compact ? "is-compact" : "",
        state.won ? "is-done" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={{ "--team-rail-color": teamColor } as CSSProperties}
    >
      <p className="vocablab-hangman-team-rail-label">{teamLabel}</p>
      <div className="vocablab-hangman-team-rail-word">
        {showPlayerInCard ? (
          <>
            <p className="vocablab-hangman-team-rail-kicker">Current player</p>
            <p className="vocablab-hangman-team-rail-player font-kids">{spinnerName}</p>
          </>
        ) : (
          <HangmanWordLine state={state} popKey={active ? popKey : null} />
        )}
      </div>
      {state.won ? <p className="vocablab-hangman-team-rail-done">Complete!</p> : null}
    </div>
  );
}
