import { useState } from "react";
import type { HangmanRoundState } from "@/lib/hangman-engine";
import { HangmanWordPicker } from "./HangmanWordPicker";

type TeamInfo = { label: string; fill: string };

type HangmanMatchIntroProps = {
  teams: TeamInfo[];
  states: Record<number, HangmanRoundState>;
  onDone: () => void;
  onRegenerateWords?: () => void;
};

type Phase = "starting" | "words";

export function HangmanMatchIntro({
  teams,
  states,
  onDone,
  onRegenerateWords,
}: HangmanMatchIntroProps) {
  const [phase, setPhase] = useState<Phase>("starting");
  const [pickRun, setPickRun] = useState(0);

  function changeWords() {
    if (!onRegenerateWords) return;
    onRegenerateWords();
    setPickRun((n) => n + 1);
  }

  return (
    <div className="vocablab-hangman-intro" role="status" aria-live="polite">
      {phase === "starting" ? (
        <div className="vocablab-hangman-intro-card is-starting font-kids">
          <p className="vocablab-hangman-intro-title">Game starting</p>
          <p className="vocablab-hangman-intro-sub">Tap when everyone is ready</p>
          <div className="vocablab-hangman-intro-actions mt-8">
            <button
              type="button"
              onClick={() => setPhase("words")}
              className="vocablab-hangman-continue-btn rounded-full bg-primary px-12 py-4 font-kids text-2xl font-semibold text-primary-foreground shadow-lg sm:px-16 sm:py-5 sm:text-3xl"
            >
              Continue
            </button>
          </div>
        </div>
      ) : (
        <HangmanWordPicker
          teams={teams}
          states={states}
          runId={pickRun}
          actions={
            <div className="vocablab-hangman-intro-actions">
              {onRegenerateWords ? (
                <button
                  type="button"
                  onClick={changeWords}
                  className="vocablab-hangman-shuffle-btn rounded-full bg-secondary px-10 py-3.5 font-kids text-xl font-semibold text-secondary-foreground shadow-md ring-1 ring-border sm:px-12 sm:py-4 sm:text-2xl"
                >
                  Change words
                </button>
              ) : null}
              <button
                type="button"
                onClick={onDone}
                className="vocablab-hangman-continue-btn rounded-full bg-primary px-12 py-4 font-kids text-2xl font-semibold text-primary-foreground shadow-lg sm:px-16 sm:py-5 sm:text-3xl"
              >
                Start
              </button>
            </div>
          }
        />
      )}
    </div>
  );
}
