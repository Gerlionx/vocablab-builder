import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  colorById,
  TEAM_COLORS,
  TEAM_COUNT_OPTIONS,
  wheelRosterChipPaint,
  type TeamCount,
} from "@/lib/team-colors";
import { parseNames, parseNamesMeta } from "@/lib/parse-names";
import { syncTeamColumnDraft } from "@/lib/team-roster-draft";
import { type WheelLesson } from "@/lib/wheel-lessons";
import { LessonPicker } from "@/components/wheel/LessonPicker";
import { describeWheelGameMode, type WheelGameModeId } from "@/lib/wheel-modes";
import type { AskDirection } from "@/lib/game-settings";

export function SetupPanel({
  namesText,
  onNames,
  allNames,
  teamsOn,
  teamCount,
  setTeamCount,
  onToggleTeams,
  roster,
  colorIds,
  setColorId,
  onDropName,
  onTeamPaste,
  onSplit,
  canStart,
  startHint,
  started,
  showRestart = false,
  onStart,
  onResume,
  onReset,
  poolCount,
  lessons,
  otherModeLessonCount = 0,
  activeLesson,
  onLoadLesson,
  saveNote,
  playMode,
  teamsRequired = false,
  playModeOpts,
}: {
  namesText: string;
  onNames: (v: string) => void;
  allNames: string[];
  teamsOn: boolean;
  teamCount: TeamCount;
  setTeamCount: (n: TeamCount) => void;
  onToggleTeams: () => void;
  roster: string[][];
  colorIds: string[];
  setColorId: (team: number, id: string) => void;
  onDropName: (name: string, toTeam: number) => void;
  onTeamPaste: (team: number, text: string) => void;
  onSplit: () => void;
  canStart: boolean;
  /** Shown when Start is disabled — why the game cannot begin yet. */
  startHint?: string | null;
  started: boolean;
  /** Mid-match: teams single/teams toggle changed — offer Start beside Resume. */
  showRestart?: boolean;
  onStart: () => void;
  onResume: () => void;
  onReset: () => void;
  poolCount: number;
  lessons: WheelLesson[];
  /** Saved lessons hidden because they belong to the other side (Hangman vs the rest). */
  otherModeLessonCount?: number;
  activeLesson: WheelLesson | null;
  onLoadLesson: (id: string) => void;
  saveNote: string | null;
  /** Activity-card mode currently driving play (may differ from the lesson save). */
  playMode: WheelGameModeId;
  /** Hangman — teams only; 2/3 team count still selectable. */
  teamsRequired?: boolean;
  playModeOpts: {
    winMode: "score" | "time";
    scoreToWin: number;
    secondsPerTeam: number;
    askDirection: AskDirection;
  };
}) {
  const [namesOpen, setNamesOpen] = useState(false);
  const nameReport = useMemo(() => parseNamesMeta(namesText), [namesText]);

  return (
    <div className="setup-panel flex min-h-full shrink-0 flex-col gap-5 bg-card p-5 font-kids">
      <div>
        <p className="text-3xl font-semibold tracking-tight text-foreground">Class</p>
        <p className="mt-0.5 text-sm font-medium text-muted-foreground">
          {activeLesson
            ? `${activeLesson.title} · ${poolCount} words · ${describeWheelGameMode(playMode, playModeOpts)}`
            : "Load a lesson, then paste names"}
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
              to={playMode === "hangman" ? "/game-settings/hangman" : "/game-settings/wheel"}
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
            fallbackMode={playMode}
          />
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          Vocabulary is locked in the lesson. Game mode comes from the Activity card.
        </p>
        {otherModeLessonCount > 0 ? (
          <p className="mt-2 text-xs font-semibold text-foreground/80">
            {otherModeLessonCount === 1
              ? playMode === "hangman"
                ? "1 more lesson is saved for Standard, Class round or Time bank — choose that mode on the Activity card to use it."
                : "1 more lesson is saved for Hangman — choose Hangman on the Activity card to use it."
              : playMode === "hangman"
                ? `${otherModeLessonCount} more lessons are saved for Standard, Class round or Time bank — choose that mode on the Activity card to use them.`
                : `${otherModeLessonCount} more lessons are saved for Hangman — choose Hangman on the Activity card to use them.`}
          </p>
        ) : null}
        {saveNote ? <p className="mt-2 text-sm font-semibold text-success">{saveNote}</p> : null}
      </div>

      <div className="flex gap-1.5">
        {teamsRequired ? (
          <>
            <span className="flex flex-1 items-center justify-center rounded-full bg-primary py-2.5 text-lg font-semibold text-primary-foreground">
              Teams
            </span>
            <div className="flex rounded-full bg-muted p-1 ring-1 ring-border">
              {TEAM_COUNT_OPTIONS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setTeamCount(n)}
                  aria-label={`${n} teams`}
                  className={`rounded-full px-2.5 py-1.5 text-sm font-semibold transition-colors ${
                    teamCount === n
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onToggleTeams}
              className={`flex-1 rounded-full py-2.5 text-lg font-semibold transition ${
                teamsOn ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
              }`}
            >
              {teamsOn ? "Teams on" : "Teams"}
            </button>
            {teamsOn ? (
              <div className="flex rounded-full bg-muted p-1 ring-1 ring-border">
                {TEAM_COUNT_OPTIONS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setTeamCount(n)}
                    aria-label={`${n} teams`}
                    className={`rounded-full px-2.5 py-1.5 text-sm font-semibold transition-colors ${
                      teamCount === n
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            ) : null}
          </>
        )}
      </div>

      {teamsOn || teamsRequired ? (
        <>
          <div
            className="vocablab-team-roster grid min-h-64 flex-1 gap-2"
            style={{ ["--team-cols" as string]: String(Math.min(teamCount, 3)) }}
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
            Split evenly
          </button>
        </>
      ) : (
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Names
            <span className="ml-2 normal-case tracking-normal">
              this login only · wiped on log out
            </span>
          </p>
          <textarea
            value={namesText}
            onChange={(e) => onNames(e.target.value)}
            onFocus={() => setNamesOpen(true)}
            onBlur={() => setNamesOpen(false)}
            rows={namesOpen ? 14 : 3}
            placeholder="Paste the class list"
            className={`mt-1.5 w-full rounded-2xl bg-background px-3 py-3 text-lg leading-snug ring-1 ring-input transition-[min-height] duration-200 focus:outline-none focus:ring-2 focus:ring-ring ${
              namesOpen ? "min-h-64 resize-y" : "min-h-20 resize-none"
            }`}
          />
          {nameReport.duplicates > 0 ? (
            <p className="mt-2 text-sm font-medium text-amber-700 dark:text-amber-400">
              {nameReport.names.length} unique names ({nameReport.duplicates} duplicate
              {nameReport.duplicates === 1 ? "" : "s"} removed)
            </p>
          ) : null}
          <div className="mt-2 flex max-h-48 flex-wrap content-start gap-1.5 overflow-y-auto overscroll-contain pr-1">
            {allNames.map((name, i) => {
              const paint = wheelRosterChipPaint({ type: "solo", index: i });
              return (
                <span
                  key={`${name}-${i}`}
                  className="rounded-full px-2.5 py-1 text-sm font-semibold"
                  style={{ background: paint.fill, color: paint.ink }}
                >
                  {name}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {!canStart && startHint ? (
        <p className="text-sm font-medium text-amber-700 dark:text-amber-400">{startHint}</p>
      ) : null}

      <div className="sticky bottom-0 z-10 -mx-5 -mb-5 mt-auto flex gap-2 border-t border-border bg-card px-5 pb-5 pt-3">
        <button
          type="button"
          onClick={onReset}
          className="rounded-full bg-muted px-6 py-4 text-xl font-semibold text-foreground ring-1 ring-border"
        >
          Reset
        </button>
        {started ? (
          <>
            {showRestart ? (
              <button
                type="button"
                onClick={onStart}
                disabled={!canStart}
                className="flex-1 rounded-full bg-primary py-4 text-2xl font-semibold text-primary-foreground shadow-md disabled:opacity-40"
              >
                Start
              </button>
            ) : null}
            <button
              type="button"
              onClick={onResume}
              className={`flex-1 rounded-full py-4 text-2xl font-semibold ${
                showRestart
                  ? "bg-muted text-foreground ring-1 ring-border"
                  : "bg-primary text-primary-foreground shadow-md"
              }`}
            >
              Resume
            </button>
          </>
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
  const [draft, setDraft] = useState(() => names.join("\n"));
  const displayNames = useMemo(() => parseNames(draft), [draft]);

  useEffect(() => {
    setDraft((cur) => syncTeamColumnDraft(names, cur));
  }, [names]);

  return (
    <div
      data-testid={`team-column-${index}`}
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
        data-testid="team-roster-input"
        value={draft}
        onChange={(e) => {
          const text = e.target.value;
          setDraft(text);
          onPaste(text);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        rows={open ? 10 : 3}
        placeholder={`Paste ${color.label} — one name per line`}
        className={`mt-2 w-full rounded-xl bg-white/80 px-2.5 py-2 text-base leading-snug ring-1 ring-border transition-[min-height] duration-200 focus:outline-none focus:ring-2 focus:ring-ring ${
          open ? "min-h-44 resize-y" : "min-h-16 resize-none"
        }`}
      />
      <div className="mt-2 flex min-h-24 max-h-56 flex-col gap-1 overflow-y-auto overscroll-contain pr-0.5">
        {displayNames.map((name, i) => {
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
        {displayNames.length === 0 ? (
          <p className="py-6 text-center text-sm font-medium text-muted-foreground">
            Drop names here
          </p>
        ) : null}
      </div>
    </div>
  );
}
