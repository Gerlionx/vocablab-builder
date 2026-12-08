import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { colorById, TEAM_COLORS, wheelRosterChipPaint } from "@/lib/team-colors";
import { describeHangmanGameMode } from "@/lib/hangman-modes";
import type { HangmanLesson } from "@/lib/hangman-lessons";
import type { AskDirection } from "@/lib/game-settings";
import { LessonPicker } from "@/components/wheel/LessonPicker";

export function HangmanSetupPanel({
  roster,
  teamCount,
  setTeamCount,
  colorIds,
  setColorId,
  onDropName,
  onTeamPaste,
  onSplit,
  canStart,
  startHint,
  started,
  onStart,
  onResume,
  onReset,
  poolCount,
  lessons,
  activeLesson,
  onLoadLesson,
  saveNote,
  playModeOpts,
}: {
  roster: string[][];
  teamCount: 2 | 3;
  setTeamCount: (n: 2 | 3) => void;
  colorIds: string[];
  setColorId: (team: number, id: string) => void;
  onDropName: (name: string, toTeam: number) => void;
  onTeamPaste: (team: number, text: string) => void;
  onSplit: () => void;
  canStart: boolean;
  startHint?: string | null;
  started: boolean;
  onStart: () => void;
  onResume: () => void;
  onReset: () => void;
  poolCount: number;
  lessons: HangmanLesson[];
  activeLesson: HangmanLesson | null;
  onLoadLesson: (id: string) => void;
  saveNote: string | null;
  playModeOpts: {
    scoreToWin: number;
    askDirection: AskDirection;
  };
}) {
  return (
    <div className="setup-panel flex min-h-full flex-col gap-5 bg-card p-5 font-kids">
      <div>
        <p className="text-3xl font-semibold tracking-tight text-foreground">Hangman</p>
        <p className="mt-0.5 text-sm font-medium text-muted-foreground">
          {activeLesson
            ? `${activeLesson.title} · ${poolCount} words · ${describeHangmanGameMode("teams", playModeOpts)}`
            : "Load a lesson, then add team rosters"}
        </p>
      </div>

      <div className="rounded-2xl bg-muted/50 p-4 ring-1 ring-border">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          Lesson
        </p>
        {lessons.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            No lessons yet.{" "}
            <Link
              to="/game-settings/hangman"
              className="font-semibold text-primary underline-offset-2 hover:underline"
            >
              Prep one in Create
            </Link>
            .
          </p>
        ) : (
          <LessonPicker
            lessons={lessons}
            activeId={activeLesson?.id}
            onPick={onLoadLesson}
            fallbackMode="hangman"
          />
        )}
        {saveNote ? <p className="mt-2 text-sm font-semibold text-success">{saveNote}</p> : null}
      </div>

      <div className="flex rounded-full bg-muted p-1 ring-1 ring-border self-start">
        {([2, 3] as const).map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setTeamCount(n)}
            className={`rounded-full px-3 py-1.5 text-sm font-semibold transition-colors ${
              teamCount === n
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {n} teams
          </button>
        ))}
      </div>

      <div
        className="vocablab-team-roster grid min-h-64 flex-1 gap-2"
        style={{ ["--team-cols" as string]: String(teamCount) }}
      >
        {roster.slice(0, teamCount).map((names, i) => (
          <TeamColumn
            key={i}
            index={i}
            colorId={colorIds[i] ?? TEAM_COLORS[i]!.id}
            usedIds={colorIds.filter((_, j) => j !== i && j < teamCount)}
            names={names}
            onColor={(id) => setColorId(i, id)}
            onPaste={(text) => onTeamPaste(i, text)}
            onDrop={(name) => onDropName(name, i)}
          />
        ))}
      </div>

      <button
        type="button"
        onClick={onSplit}
        className="text-sm font-semibold text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        Split names evenly across teams
      </button>

      {!canStart && startHint ? (
        <p className="text-sm font-medium text-amber-700 dark:text-amber-400">{startHint}</p>
      ) : null}

      <div className="mt-auto flex gap-2">
        <button
          type="button"
          onClick={onReset}
          className="rounded-full bg-muted px-6 py-4 text-xl font-semibold text-foreground ring-1 ring-border"
        >
          Reset
        </button>
        {started ? (
          <button
            type="button"
            onClick={onResume}
            className="flex-1 rounded-full bg-primary py-4 text-2xl font-semibold text-primary-foreground shadow-md"
          >
            Resume
          </button>
        ) : (
          <button
            type="button"
            onClick={onStart}
            disabled={!canStart}
            className="flex-1 rounded-full bg-primary py-4 text-2xl font-semibold text-primary-foreground shadow-md disabled:opacity-40"
          >
            Start
          </button>
        )}
      </div>
    </div>
  );
}

function TeamColumn({
  index,
  colorId,
  usedIds,
  names,
  onColor,
  onPaste,
  onDrop,
}: {
  index: number;
  colorId: string;
  usedIds: string[];
  names: string[];
  onColor: (id: string) => void;
  onPaste: (text: string) => void;
  onDrop: (name: string) => void;
}) {
  const color = colorById(colorId);
  const [open, setOpen] = useState(false);
  const [over, setOver] = useState(false);

  return (
    <div
      className="flex min-h-0 flex-col rounded-2xl p-2.5 transition-shadow"
      style={{
        background: `color-mix(in oklch, ${color.fill} 18%, white)`,
        boxShadow: over ? `inset 0 0 0 3px ${color.fill}` : undefined,
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const name = e.dataTransfer.getData("text/plain").trim();
        if (name) onDrop(name);
      }}
    >
      <p className="text-center text-lg font-semibold" style={{ color: color.fill }}>
        {color.label}
      </p>
      <div className="mt-1.5 flex justify-center gap-1">
        {TEAM_COLORS.map((c) => (
          <button
            key={c.id}
            type="button"
            title={c.label}
            disabled={usedIds.includes(c.id)}
            onClick={() => onColor(c.id)}
            className={`size-5 rounded-full ring-2 ring-offset-1 disabled:opacity-25 ${
              c.id === colorId ? "ring-foreground" : "ring-transparent"
            }`}
            style={{ background: c.fill }}
          />
        ))}
      </div>
      <textarea
        value={names.join("\n")}
        onChange={(e) => onPaste(e.target.value)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        rows={open ? 10 : 3}
        placeholder={`Paste team ${index + 1}`}
        className={`mt-2 w-full rounded-xl bg-white/80 px-2.5 py-2 text-base leading-snug ring-1 ring-border transition-[min-height] duration-200 focus:outline-none focus:ring-2 focus:ring-ring ${
          open ? "min-h-44 resize-y" : "min-h-16 resize-none"
        }`}
      />
      <div className="mt-2 flex min-h-24 max-h-56 flex-col gap-1 overflow-y-auto overscroll-contain pr-0.5">
        {names.map((name, i) => {
          const paint = wheelRosterChipPaint({ type: "team", team: color, index: i });
          return (
            <button
              key={`${name}-${i}`}
              type="button"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", name);
                e.dataTransfer.effectAllowed = "move";
              }}
              className="cursor-grab rounded-full px-2 py-1.5 text-left text-sm font-semibold active:cursor-grabbing"
              style={{ background: paint.fill, color: paint.ink }}
            >
              {name}
            </button>
          );
        })}
        {names.length === 0 ? (
          <p className="py-6 text-center text-sm font-medium text-muted-foreground">
            Drop names here
          </p>
        ) : null}
      </div>
    </div>
  );
}
