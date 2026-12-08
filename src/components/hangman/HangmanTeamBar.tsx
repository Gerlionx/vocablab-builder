import type { CSSProperties } from "react";
import type { HangmanRoundState } from "@/lib/hangman-engine";
import { HangmanTeamRail } from "./HangmanTeamRail";

type TeamInfo = { label: string; fill: string };

type HangmanTeamBarProps = {
  teams: TeamInfo[];
  states: Record<number, HangmanRoundState>;
  activeTeam: number;
  /** `intro`: side by side; `spotlight`: playing team centred, others small on the left. */
  phase: "intro" | "spotlight";
  /** Skip the pop / glow (e.g. the turn result screen after play). */
  still?: boolean;
  playerName?: string;
  popKey?: string | null;
  slotRef?: (team: number, el: HTMLDivElement | null) => void;
};

export function HangmanTeamBar({
  teams,
  states,
  activeTeam,
  phase,
  still = false,
  playerName,
  popKey = null,
  slotRef,
}: HangmanTeamBarProps) {
  const waiting = teams.map((_, i) => i).filter((i) => i !== activeTeam && states[i]);
  const introCols = Math.min(teams.length, 3);
  const spotlightRows = Math.max(1, waiting.length);
  /** 4+ teams: waiting cards collapse to one line so the left stack stays short. */
  const crowded = teams.length > 3;

  function slotGrid(i: number): CSSProperties {
    if (phase === "intro") {
      return { gridColumn: (i % introCols) + 1, gridRow: Math.floor(i / introCols) + 1 };
    }
    if (i === activeTeam) return { gridColumn: 2, gridRow: `1 / span ${spotlightRows}` };
    return { gridColumn: 1, gridRow: waiting.indexOf(i) + 1 };
  }

  return (
    <div
      className={`vocablab-hangman-team-bar is-${phase}${still ? " is-still" : ""}${
        crowded ? " is-crowded" : ""
      }`}
      style={{ "--team-cols": introCols } as CSSProperties}
    >
      {teams.map((team, i) => {
        const state = states[i];
        if (!state) return null;
        const playing = i === activeTeam;
        return (
          <div
            key={i}
            ref={slotRef ? (el) => slotRef(i, el) : undefined}
            className={["vocablab-hangman-match-slot", playing ? "is-playing-team" : "is-waiting"].join(" ")}
            style={slotGrid(i)}
          >
            <HangmanTeamRail
              teamLabel={team.label}
              teamColor={team.fill}
              state={state}
              active={playing}
              playerName={playing ? playerName : undefined}
              popKey={popKey}
            />
          </div>
        );
      })}
    </div>
  );
}
