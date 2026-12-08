import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { HangmanGallowsStyle } from "@/lib/hangman-gallows-visual";
import type { TeamHangmanProgress } from "@/lib/hangman-team-match";
import { HangmanKeyboard } from "./HangmanKeyboard";
import { HangmanStage } from "./HangmanStage";
import { HangmanTeamBar } from "./HangmanTeamBar";

type TeamInfo = { label: string; fill: string };

type HangmanMatchPlayProps = {
  progress: TeamHangmanProgress;
  teams: TeamInfo[];
  activeTeam: number;
  playerName: string;
  teamColor: string;
  popKey?: string | null;
  shake?: boolean;
  onGuess: (letter: string) => void;
  inputLocked?: boolean;
  gallowsStyle?: HangmanGallowsStyle;
};

/** Teams sit side by side while the playing card pops, then FLIP into the spotlight layout. */
const INTRO_HOLD_MS = 650;
const FLIP_MS = 720;
const FLIP_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function HangmanMatchPlay({
  progress,
  teams,
  activeTeam,
  playerName,
  teamColor,
  popKey = null,
  shake = false,
  onGuess,
  inputLocked = false,
  gallowsStyle = "classic",
}: HangmanMatchPlayProps) {
  const activeState = progress.states[activeTeam]!;
  const finished = activeState.won || activeState.lost || inputLocked;

  const [phase, setPhase] = useState<"intro" | "spotlight">(() =>
    prefersReducedMotion() ? "spotlight" : "intro",
  );
  const slotRefs = useRef(new Map<number, HTMLDivElement>());
  const firstRects = useRef<Map<number, DOMRect> | null>(null);

  useEffect(() => {
    if (phase !== "intro") return;
    const timer = window.setTimeout(() => {
      // First: record where every card is before the layout switches.
      const rects = new Map<number, DOMRect>();
      slotRefs.current.forEach((el, team) => rects.set(team, el.getBoundingClientRect()));
      firstRects.current = rects;
      setPhase("spotlight");
    }, INTRO_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useLayoutEffect(() => {
    const first = firstRects.current;
    if (phase !== "spotlight" || !first) return;
    firstRects.current = null;
    // Last → Invert → Play, before the browser paints the new layout.
    slotRefs.current.forEach((el, team) => {
      const from = first.get(team);
      if (!from || typeof el.animate !== "function") return;
      const to = el.getBoundingClientRect();
      if (!to.width || !to.height) return;
      const dx = from.left - to.left;
      const dy = from.top - to.top;
      const sx = from.width / to.width;
      const sy = from.height / to.height;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) return;
      el.animate(
        [
          { transformOrigin: "top left", transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
          { transformOrigin: "top left", transform: "none" },
        ],
        { duration: FLIP_MS, easing: FLIP_EASING },
      );
    });
  }, [phase]);

  return (
    <div
      className="vocablab-hangman-match-play"
      style={{ "--team-cols": teams.length } as CSSProperties}
    >
      <div className="vocablab-hangman-match-layout">
        <HangmanTeamBar
          teams={teams}
          states={progress.states}
          activeTeam={activeTeam}
          phase={phase}
          playerName={playerName}
          popKey={popKey}
          slotRef={(team, el) => {
            if (el) slotRefs.current.set(team, el);
            else slotRefs.current.delete(team);
          }}
        />
        <div className="vocablab-hangman-match-center">
          <HangmanStage
            variant="gallows"
            state={activeState}
            playerName={playerName}
            teamColor={teamColor}
            teamLabel={teams[activeTeam]?.label}
            gallowsStyle={gallowsStyle}
            popKey={popKey}
            shake={shake}
            onGuess={onGuess}
            showWordLine
            wordAboveGallows
            inputLocked={inputLocked}
            showKeyboard={false}
          />
        </div>
        <div className="vocablab-hangman-match-keyboard">
          <HangmanKeyboard guessed={activeState.guessed} disabled={finished} onGuess={onGuess} />
        </div>
      </div>
    </div>
  );
}
