import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Trash2, X } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { LangFlag } from "@/components/LangFlag";
import {
  DEFAULT_HANGMAN_SETTINGS,
  loadHangmanSettings,
  type HangmanSettings,
} from "@/lib/hangman-settings";
import {
  abbreviateLessonTitle,
  blankLessonDraft,
  lastHangmanLesson,
  listHangmanLessons,
  rememberHangmanLessonId,
  tidyLessonTitle,
  type HangmanLesson,
} from "@/lib/hangman-lessons";
import {
  deleteLessonCloud,
  hydrateTeacherCloud,
  persistHangmanLessonCloud,
  TeacherAuthRequiredError,
} from "@/lib/teacher-cloud";
import { endTeacherSession } from "@/lib/teacher-session";
import {
  DIFFICULTIES,
  TERMS,
  TOPICS,
  YEARS,
  filterWords,
  type Word,
} from "@/lib/vocab-data";
import { facetOptionCounts } from "@/lib/vocab-filter";
import { hangmanPlayableWords } from "@/lib/hangman-words";
import { effectiveWordBank, fetchWordBank, localWordBank } from "@/lib/word-bank-sync";
import {
  loadModeSettings,
  saveModeSettings,
  type AskDirection,
} from "@/lib/game-settings";
import type { HangmanGallowsStyle } from "@/lib/hangman-gallows-visual";

export const Route = createFileRoute("/game-settings/hangman/")({
  head: () => ({
    meta: [{ title: "Hangman lessons — Vocablab" }],
  }),
  component: HangmanLessonsPage,
});

type Draft = Omit<HangmanLesson, "id" | "savedAt"> & { id?: string };

function HangmanLessonsPage() {
  const navigate = useNavigate();
  const [lessons, setLessons] = useState<HangmanLesson[]>([]);
  const [draft, setDraft] = useState<Draft>(() => blankLessonDraft(DEFAULT_HANGMAN_SETTINGS));
  const [note, setNote] = useState<string | null>(null);
  const [bankWords, setBankWords] = useState<Word[]>(() => localWordBank());
  const [pendingDelete, setPendingDelete] = useState<HangmanLesson | null>(null);
  const [defaults, setDefaults] = useState<HangmanSettings>(DEFAULT_HANGMAN_SETTINGS);
  const [removeFromWheelAfterTurn, setRemoveFromWheelAfterTurn] = useState(false);
  const [gallowsStyle, setGallowsStyle] = useState<HangmanGallowsStyle>("classic");
  const [ready, setReady] = useState(false);
  const titleTouched = useRef(false);

  useEffect(() => {
    const loaded = loadHangmanSettings();
    setDefaults(loaded);
    const modes = loadModeSettings();
    setRemoveFromWheelAfterTurn(modes.hangman.removeFromWheelAfterTurn);
    setGallowsStyle(modes.hangman.hangmanGallowsStyle);
    setLessons(listHangmanLessons());
    const last = lastHangmanLesson();
    setDraft(last ? { ...last } : blankLessonDraft(loaded));
    void hydrateTeacherCloud()
      .then(() => {
        setLessons(listHangmanLessons());
        const synced = lastHangmanLesson();
        if (synced && !titleTouched.current) setDraft((d) => (d.id ? d : { ...synced }));
      })
      .catch((err) => {
        if (err instanceof TeacherAuthRequiredError) {
          endTeacherSession();
          void navigate({ to: "/login" });
          return;
        }
        console.error(err);
        flash("Could not reach your account — the lesson list may be out of date");
      });
    void fetchWordBank()
      .then((words) => setBankWords(words))
      .catch(() => setBankWords(localWordBank()))
      .finally(() => setReady(true));
  }, []);

  const words = effectiveWordBank(bankWords);
  const playableWords = useMemo(() => hangmanPlayableWords(words), [words]);

  const filterSelection = useMemo(
    () => ({
      years: draft.years,
      terms: draft.terms,
      topics: draft.topics,
      difficulties: draft.difficulties,
    }),
    [draft.years, draft.terms, draft.topics, draft.difficulties],
  );

  const yearCounts = useMemo(
    () => facetOptionCounts(playableWords, filterSelection, "years", YEARS),
    [playableWords, filterSelection],
  );
  const termCounts = useMemo(
    () => facetOptionCounts(playableWords, filterSelection, "terms", TERMS),
    [playableWords, filterSelection],
  );
  const topicCounts = useMemo(
    () => facetOptionCounts(playableWords, filterSelection, "topics", TOPICS),
    [playableWords, filterSelection],
  );
  const levelCounts = useMemo(
    () => facetOptionCounts(playableWords, filterSelection, "difficulties", DIFFICULTIES),
    [playableWords, filterSelection],
  );

  const pool = useMemo(() => {
    const { years, terms, topics, difficulties } = filterSelection;
    if (!years.length && !terms.length && !topics.length && !difficulties.length) return [];
    const matched = filterWords(playableWords, filterSelection, { emptyMeansAll: true });
    const excluded = new Set(draft.excludedWordIds ?? []);
    return matched.filter((w) => !excluded.has(w.id));
  }, [playableWords, filterSelection, draft.excludedWordIds]);

  useEffect(() => {
    if (titleTouched.current) return;
    const next = abbreviateLessonTitle(filterSelection);
    setDraft((d) => (d.title === next ? d : { ...d, title: next }));
  }, [filterSelection]);

  function flash(msg: string) {
    setNote(msg);
    window.setTimeout(() => setNote(null), 2800);
  }

  function refreshLessons() {
    setLessons(listHangmanLessons());
  }

  function toggleFacet(key: "years" | "terms" | "topics" | "difficulties", value: string) {
    setDraft((d) => {
      const list = d[key];
      const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
      return { ...d, [key]: next };
    });
  }

  function clearFilters() {
    titleTouched.current = false;
    setDraft((d) => ({
      ...d,
      years: ["Year 7"],
      terms: ["Term 1"],
      topics: [],
      difficulties: [],
      excludedWordIds: [],
    }));
  }

  function excludeWord(id: string) {
    setDraft((d) => ({
      ...d,
      excludedWordIds: [...new Set([...(d.excludedWordIds ?? []), id])],
    }));
  }

  async function handleCloudError(err: unknown, action: string) {
    if (err instanceof TeacherAuthRequiredError) {
      endTeacherSession();
      flash(`Session expired — log in again to ${action}`);
      await navigate({ to: "/login" });
      return;
    }
    console.error(err);
    refreshLessons();
    flash(`Could not ${action} — try again in a moment`);
  }

  async function saveLesson() {
    if (!pool.length) {
      flash("Pick at least one filter chip so the lesson includes words.");
      return;
    }
    const title =
      tidyLessonTitle(draft.title) ||
      abbreviateLessonTitle({
        years: draft.years,
        terms: draft.terms,
        topics: draft.topics,
        difficulties: draft.difficulties,
      });
    try {
      const saved = await persistHangmanLessonCloud({ ...draft, title });
      rememberHangmanLessonId(saved.id);
      setDraft({ ...saved });
      titleTouched.current = true;
      refreshLessons();
      flash(`Saved “${saved.title}” to your account`);
    } catch (err) {
      await handleCloudError(err, "save this lesson");
    }
  }

  async function removeLesson(lesson: HangmanLesson) {
    try {
      await deleteLessonCloud(lesson.id);
      refreshLessons();
      if (draft.id === lesson.id) newLesson();
      flash(`Deleted “${lesson.title}” from your account`);
    } catch (err) {
      await handleCloudError(err, "delete this lesson");
    }
  }

  function loadLesson(lesson: HangmanLesson) {
    titleTouched.current = true;
    setDraft({ ...lesson, excludedWordIds: [...(lesson.excludedWordIds ?? [])] });
    rememberHangmanLessonId(lesson.id);
    flash(`Editing “${lesson.title}”`);
  }

  function newLesson() {
    titleTouched.current = false;
    setDraft(blankLessonDraft(defaults));
    rememberHangmanLessonId(null);
  }

  return (
    <main className="mx-auto max-w-5xl px-6 pb-24 pt-8">
      <Link
        to="/game-settings"
        className="mb-3 inline-block text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground hover:text-foreground"
      >
        &larr; Create
      </Link>
      <h1 className="font-kids text-4xl font-semibold tracking-tight">Hangman lessons</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Pick vocabulary filters, then save. Each team gets a different word when you play.
      </p>
      {note ? (
        <p className="mt-3 rounded-xl bg-success/10 px-4 py-2 text-sm font-semibold text-success ring-1 ring-success/25">
          {note}
        </p>
      ) : null}

      <section className="mt-8 grid items-stretch gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)]">
        <div className="space-y-6">
          <div className="rounded-2xl bg-card p-5 ring-1 ring-border">
            <label className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              Lesson title
            </label>
            <input
              value={draft.title}
              onChange={(e) => {
                titleTouched.current = true;
                setDraft((d) => ({ ...d, title: tidyLessonTitle(e.target.value) }));
              }}
              className="mt-2 w-full rounded-xl bg-background px-4 py-3 text-lg font-semibold ring-1 ring-input focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <FacetGroup
            label="Years"
            options={YEARS}
            selected={draft.years}
            counts={yearCounts}
            onToggle={(v) => toggleFacet("years", v)}
          />
          <FacetGroup
            label="Terms"
            options={TERMS}
            selected={draft.terms}
            counts={termCounts}
            onToggle={(v) => toggleFacet("terms", v)}
          />
          <FacetGroup
            label="Topics"
            options={TOPICS}
            selected={draft.topics}
            counts={topicCounts}
            onToggle={(v) => toggleFacet("topics", v)}
          />
          <FacetGroup
            label="Difficulty"
            options={DIFFICULTIES}
            selected={draft.difficulties}
            counts={levelCounts}
            onToggle={(v) => toggleFacet("difficulties", v)}
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-full bg-muted px-4 py-2 text-sm font-semibold ring-1 ring-border hover:bg-muted/80"
            >
              Reset filters
            </button>
          </div>

          <div className="rounded-2xl bg-card p-5 ring-1 ring-border">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              Play settings
            </p>
            <fieldset className="mb-4">
              <legend className="text-sm font-semibold">Gallows style</legend>
              <p className="mt-1 text-xs text-muted-foreground">
                Classic draws step-by-step; the last wrong guess adds a sad face. Quick shows the full figure on the first wrong letter (2 guesses total).
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {(
                  [
                    ["classic", "Classic (step-by-step)"],
                    ["quick", "Quick (2 strikes)"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setGallowsStyle(id);
                      const modes = loadModeSettings();
                      saveModeSettings({
                        ...modes,
                        hangman: {
                          ...modes.hangman,
                          hangmanGallowsStyle: id,
                          maxWrongGuesses: id === "quick" ? 2 : modes.hangman.maxWrongGuesses,
                        },
                      });
                    }}
                    className={`rounded-full px-4 py-2 text-sm font-semibold ring-1 transition ${
                      gallowsStyle === id
                        ? "bg-primary text-primary-foreground ring-primary"
                        : "bg-muted text-foreground ring-border hover:bg-muted/80"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <NumberField
                label="Score to win"
                min={5}
                max={200}
                value={draft.scoreToWin}
                onChange={(n) => setDraft((d) => ({ ...d, scoreToWin: n }))}
              />
              <NumberField
                label="Base points"
                min={1}
                max={20}
                value={draft.basePoints}
                onChange={(n) => setDraft((d) => ({ ...d, basePoints: n }))}
              />
              <NumberField
                label="Penalty per wrong guess"
                min={0}
                max={10}
                value={draft.penaltyPerWrong}
                onChange={(n) => setDraft((d) => ({ ...d, penaltyPerWrong: n }))}
              />
              {gallowsStyle === "quick" ? (
                <div className="flex flex-col justify-end">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Max wrong guesses
                  </span>
                  <p className="mt-2 text-sm font-semibold text-foreground">2 (Quick mode)</p>
                </div>
              ) : (
                <NumberField
                  label="Max wrong guesses"
                  min={3}
                  max={12}
                  value={draft.maxWrongGuesses}
                  onChange={(n) => setDraft((d) => ({ ...d, maxWrongGuesses: n }))}
                />
              )}
            </div>
            <fieldset className="mt-4">
              <legend className="text-sm font-semibold">Hide side</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {(
                  [
                    ["french", "French", "fr"],
                    ["english", "English", "en"],
                    ["random", "Random", null],
                  ] as const
                ).map(([id, label, flag]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, askDirection: id as AskDirection }))}
                    className={`rounded-full px-4 py-2 text-sm font-semibold ring-1 transition ${
                      draft.askDirection === id
                        ? "bg-primary text-primary-foreground ring-primary"
                        : "bg-muted text-foreground ring-border hover:bg-muted/80"
                    }`}
                  >
                    {flag ? <LangFlag lang={flag} className="mr-1 inline" /> : null}
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="mt-4 rounded-2xl bg-muted/50 p-3 ring-1 ring-border">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium">Remove from wheel after turn</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={removeFromWheelAfterTurn}
                  onClick={() => {
                    const next = !removeFromWheelAfterTurn;
                    setRemoveFromWheelAfterTurn(next);
                    const modes = loadModeSettings();
                    saveModeSettings({
                      ...modes,
                      hangman: { ...modes.hangman, removeFromWheelAfterTurn: next },
                    });
                  }}
                  className={`relative h-8 w-14 shrink-0 rounded-full transition ${
                    removeFromWheelAfterTurn ? "bg-primary" : "bg-muted ring-1 ring-border"
                  }`}
                >
                  <span
                    className={`absolute top-1 size-6 rounded-full bg-white shadow transition ${
                      removeFromWheelAfterTurn ? "left-7" : "left-1"
                    }`}
                  />
                </button>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                When on, a student who is spun (e.g. after a wrong guess) is not picked again. Off
                keeps every name on the wheel.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void saveLesson()}
              className="rounded-full bg-primary px-8 py-3 font-kids text-lg font-semibold text-primary-foreground shadow-md hover:brightness-95"
            >
              {draft.id ? "Save lesson" : "Save new lesson"}
            </button>
            <button
              type="button"
              onClick={newLesson}
              className="rounded-full bg-muted px-6 py-3 font-kids text-lg font-semibold ring-1 ring-border hover:bg-muted/80"
            >
              New
            </button>
            <Link
              to="/hangman"
              className="rounded-full bg-secondary px-6 py-3 font-kids text-lg font-semibold text-secondary-foreground ring-1 ring-border hover:bg-secondary/90"
            >
              Open game
            </Link>
          </div>
        </div>

        <aside className="flex min-h-[18rem] flex-col overflow-hidden rounded-3xl bg-card ring-1 ring-border sm:min-h-[24rem] lg:h-0 lg:min-h-full">
          <div className="shrink-0 border-b border-border px-5 py-4">
            <p className="font-kids text-lg font-semibold tracking-tight">Word preview</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {ready ? pool.length : "…"} hangman-safe word{pool.length === 1 ? "" : "s"}
            </p>
            {!pool.length ? (
              <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                Select Year and Term (defaults: Year 7 · Term 1) to load words.
              </p>
            ) : null}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
            {pool.length === 0 ? (
              <p className="px-2 py-8 text-center text-sm text-muted-foreground">
                No words yet — tap Year / Term chips on the left.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {pool.map((word) => (
                  <li key={word.id} className="group relative">
                    <div className="rounded-2xl px-3.5 py-3 pr-10 hover:bg-muted/80">
                      <p className="font-semibold leading-snug">{word.french}</p>
                      <p className="text-sm text-muted-foreground">{word.english}</p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${word.french} from lesson`}
                      onClick={() => excludeWord(word.id)}
                      className="absolute right-2 top-2 rounded-lg p-1.5 text-muted-foreground opacity-0 transition hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100"
                    >
                      <X className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="shrink-0 border-t border-border p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              Saved lessons
            </p>
            <ul className="mt-3 max-h-36 space-y-2 overflow-y-auto overscroll-contain">
              {lessons.map((lesson) => (
                <li key={lesson.id} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => loadLesson(lesson)}
                    className={`flex-1 rounded-lg px-3 py-2 text-left text-sm font-semibold hover:bg-muted ${
                      draft.id === lesson.id ? "bg-primary/10 text-primary" : ""
                    }`}
                  >
                    {lesson.title}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${lesson.title}`}
                    onClick={() => setPendingDelete(lesson)}
                    className="rounded-lg p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
              {lessons.length === 0 ? (
                <li className="text-sm text-muted-foreground">No saved lessons yet.</li>
              ) : null}
            </ul>
          </div>
        </aside>
      </section>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete lesson?"
        description={
          pendingDelete
            ? `Remove “${pendingDelete.title}” from your account.`
            : "Remove this lesson from your account."
        }
        confirmLabel="Delete"
        onConfirm={() => {
          if (pendingDelete) void removeLesson(pendingDelete);
          setPendingDelete(null);
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </main>
  );
}

function NumberField({
  label,
  min,
  max,
  value,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
        }}
        className="mt-1 w-full rounded-lg bg-background px-3 py-2 ring-1 ring-input focus:outline-none focus:ring-2 focus:ring-ring"
      />
    </label>
  );
}

function FacetGroup({
  label,
  options,
  selected,
  counts,
  onToggle,
}: {
  label: string;
  options: readonly string[];
  selected: string[];
  counts: Record<string, number>;
  onToggle: (value: string) => void;
}) {
  return (
    <div className="rounded-2xl bg-card p-5 ring-1 ring-border">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
        {label}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {options.map((opt) => {
          const count = counts[opt] ?? 0;
          const on = selected.includes(opt);
          return (
            <button
              key={opt}
              type="button"
              onClick={() => onToggle(opt)}
              className={`rounded-full px-3 py-1.5 text-sm font-semibold ring-1 transition ${
                on
                  ? "bg-primary text-primary-foreground ring-primary"
                  : count === 0
                    ? "bg-muted/50 text-muted-foreground ring-border opacity-60"
                    : "bg-muted text-foreground ring-border hover:bg-muted/80"
              }`}
            >
              {opt}
              <span className="ml-1 opacity-70">({count})</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
