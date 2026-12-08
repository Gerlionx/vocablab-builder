import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ActivityPosterCard,
  wheelModePosterSrc,
} from "@/components/ActivityPosterCard";
import { AppChrome } from "@/components/AppChrome";
import {
  activateBoardMode,
  DEFAULT_BOARD_MODES,
  loadBoardModes,
  type BoardModesState,
} from "@/lib/game-settings";
import {
  DEFAULT_WHEEL_GAME_MODE,
  WHEEL_GAME_MODES,
  wheelGameModeDef,
  type WheelGameModeId,
} from "@/lib/wheel-modes";

export const Route = createFileRoute("/create")({
  head: () => ({
    meta: [
      { title: "Create an activity — Vocablab" },
      {
        name: "description",
        content: "Choose a classroom activity to project — Wheel of Names modes including Hangman.",
      },
    ],
  }),
  component: CreatePage,
});

const MODE_TEASERS: Record<WheelGameModeId, string> = {
  basic: "Spin, ask, score. First to the target wins.",
  round: "Each name leaves the wheel once chosen. Finish when everyone has had a turn.",
  time: "Start with a time bank. Escape on Got it — miss or timeout and you're out.",
  hangman:
    "Teams take turns. Spin for a player, guess the word — each team gets a different word.",
};

function CreatePage() {
  const [board, setBoard] = useState<BoardModesState>(DEFAULT_BOARD_MODES);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setBoard(loadBoardModes());
    setReady(true);
  }, []);

  const enabledModes = ready
    ? WHEEL_GAME_MODES.filter((mode) => board.enabled.includes(mode.id))
    : [wheelGameModeDef(DEFAULT_WHEEL_GAME_MODE)];

  return (
    <AppChrome>
      <main className="mx-auto max-w-4xl px-6 pb-24 pt-8">
        <Link
          to="/home"
          className="mb-3 inline-block text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground transition-colors hover:text-foreground"
        >
          &larr; Back to home
        </Link>
        <h1 className="font-kids text-4xl font-semibold tracking-tight text-foreground">Activity</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Pick a mode for the board. Prep lessons under Create first.
        </p>

        <section className="mt-10">
          <h2 className="font-kids text-lg font-semibold text-foreground">Wheel of Names</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Standard, Class round, Time bank, and Hangman. Green chips are on this board.
          </p>
          <div className="vocablab-activity-board mt-4">
            {enabledModes.map((mode) => (
              <ActivityPosterCard
                key={mode.id}
                to="/wheel"
                search={{ mode: mode.id }}
                title={mode.label}
                modeId={mode.id}
                artSrc={
                  mode.id === "hangman" ? "/hangman-poster.svg" : wheelModePosterSrc(mode.id)
                }
                teaser={MODE_TEASERS[mode.id]}
                onOpen={() => {
                  try {
                    sessionStorage.setItem("vocablab.wheel.playMode", mode.id);
                  } catch {
                    /* ignore */
                  }
                  setBoard(activateBoardMode(mode.id));
                }}
              />
            ))}
          </div>
          {ready && enabledModes.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">
              No modes on yet. Open Create → Wheel of Names and activate a mode.
            </p>
          ) : null}
        </section>
      </main>
    </AppChrome>
  );
}
