import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { LangFlag } from "@/components/LangFlag";
import type { HangmanRoundState } from "@/lib/hangman-engine";
import { playNameLock, playTick } from "@/lib/wheel-audio";

type TeamInfo = { label: string; fill: string };

type HangmanWordPickerProps = {
  teams: TeamInfo[];
  states: Record<number, HangmanRoundState>;
  /** Bump to spin again (Change words) without leaving the page. */
  runId: number;
  /** Shown under the words once every team's word has locked. */
  actions?: ReactNode;
};

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const TICK_MS = 70;
const FIRST_LOCK_MS = 2200;
const LOCK_GAP_MS = 420;
const SETTLE_MS = 600;

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Slot-machine letters per team that lock, team by team, into the hidden word's blank shape. */
export function HangmanWordPicker({ teams, states, runId, actions }: HangmanWordPickerProps) {
  const [tick, setTick] = useState(0);
  const [locked, setLocked] = useState(0);
  const [ready, setReady] = useState(false);
  const teamCount = teams.length;
  const teamCountRef = useRef(teamCount);
  teamCountRef.current = teamCount;

  /* Spins only on mount and Change words — editing teams in Set up must not replay sounds. */
  useEffect(() => {
    const teamCount = teamCountRef.current;
    setLocked(0);
    setReady(false);
    if (prefersReducedMotion()) {
      setLocked(teamCount);
      setReady(true);
      return;
    }
    let n = 0;
    const spin = window.setInterval(() => {
      n += 1;
      setTick(n);
      if (n % 2 === 0) void playTick(1.4);
    }, TICK_MS);
    const timers = Array.from({ length: teamCount }, (_, i) =>
      window.setTimeout(() => {
        setLocked(i + 1);
        void playNameLock();
        if (i === teamCount - 1) window.clearInterval(spin);
      }, FIRST_LOCK_MS + i * LOCK_GAP_MS),
    );
    const done = window.setTimeout(
      () => setReady(true),
      FIRST_LOCK_MS + (teamCount - 1) * LOCK_GAP_MS + SETTLE_MS,
    );
    return () => {
      window.clearInterval(spin);
      timers.forEach((t) => window.clearTimeout(t));
      window.clearTimeout(done);
    };
  }, [runId]);

  return (
    <div className="vocablab-hangman-picker font-kids" role="status" aria-live="polite">
      {ready ? (
        <>
          <p key="ready" className="vocablab-hangman-intro-title vocablab-hangman-picker-title is-ready">
            Your words
          </p>
          <p className="vocablab-hangman-intro-sub">Guess letters · first team to finish wins</p>
        </>
      ) : (
        <>
          <p className="vocablab-hangman-intro-title vocablab-hangman-picker-title">
            Picking words
            <span className="vocablab-hangman-picker-dots" aria-hidden>
              <span>.</span>
              <span>.</span>
              <span>.</span>
            </span>
          </p>
          <p className="vocablab-hangman-intro-sub">Finding a secret word for each team</p>
        </>
      )}
      <div
        className="vocablab-hangman-picker-grid"
        style={{ "--team-cols": Math.min(teamCount, 3) } as CSSProperties}
      >
        {teams.map((team, t) => {
          const state = states[t];
          if (!state) return null;
          const isLocked = t < locked;
          return (
            <div
              key={t}
              className={`vocablab-hangman-picker-card${isLocked ? " is-locked" : ""}`}
              style={{ "--team-color": team.fill, animationDelay: `${t * 0.12}s` } as CSSProperties}
            >
              <p className="vocablab-hangman-picker-team">{team.label}</p>
              <div className="vocablab-hangman-picker-tiles">
                <LangFlag
                  lang={state.hiddenLang === "french" ? "fr" : "en"}
                  className="vocablab-hangman-wordline-flag"
                />
                {state.cells.map((cell, i) => {
                  if (cell.kind === "fixed") {
                    return (
                      <span key={i} className="vocablab-hangman-picker-fixed">
                        {cell.char === " " ? "\u00a0" : cell.char}
                      </span>
                    );
                  }
                  const letter = ALPHABET[(tick * 7 + i * 11 + t * 5) % ALPHABET.length];
                  return (
                    <span
                      key={i}
                      className={`vocablab-hangman-picker-tile${isLocked ? " is-blank" : ""}`}
                      style={isLocked ? { animationDelay: `${i * 0.03}s` } : undefined}
                    >
                      {isLocked ? "\u00a0" : letter}
                    </span>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {actions ? (
        <div
          className={`vocablab-hangman-picker-actions${ready ? " is-ready" : ""}`}
          aria-hidden={!ready}
          inert={!ready}
        >
          {actions}
        </div>
      ) : null}
    </div>
  );
}
