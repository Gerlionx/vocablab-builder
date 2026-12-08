import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ChevronDown } from "lucide-react";
import { WHEEL_MODE_ACCENT, wheelGameModeDef, type WheelGameModeId } from "@/lib/wheel-modes";

type PickerLesson = { id: string; title: string; gameMode?: WheelGameModeId };

/**
 * Lesson dropdown. Not a native <select>: the play page re-renders every frame
 * while the idle wheel turns, which snaps an open native dropdown shut.
 */
export function LessonPicker({
  lessons,
  activeId,
  onPick,
  fallbackMode = "basic",
}: {
  lessons: readonly PickerLesson[];
  activeId: string | null | undefined;
  onPick: (id: string) => void;
  fallbackMode?: WheelGameModeId;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const active = lessons.find((l) => l.id === activeId) ?? null;
  const triggerMode = active?.gameMode ?? fallbackMode;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative mt-2">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        style={{ "--mode": WHEEL_MODE_ACCENT[triggerMode] } as CSSProperties}
        className="vocablab-mode-chip flex min-h-12 w-full items-center gap-3 !rounded-2xl !px-4 !py-2.5 text-left !text-base"
      >
        <span className="vocablab-mode-dot" aria-hidden />
        <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">
          {active ? active.title : "Choose a saved lesson…"}
        </span>
        <span className="shrink-0 text-xs font-semibold opacity-80">
          {lessons.length} {lessons.length === 1 ? "lesson" : "lessons"}
        </span>
        <ChevronDown
          className={`size-5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>

      {open ? (
        <ul
          role="listbox"
          aria-label="Saved lessons"
          className="absolute inset-x-0 top-full z-30 mt-2 grid max-h-72 gap-2 overflow-y-auto rounded-2xl bg-card p-2 shadow-2xl ring-1 ring-border"
        >
          {lessons.map((lesson) => {
            const mode = lesson.gameMode ?? fallbackMode;
            const on = lesson.id === activeId;
            return (
              <li key={lesson.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={on}
                  onClick={() => {
                    setOpen(false);
                    onPick(lesson.id);
                  }}
                  style={{ "--mode": WHEEL_MODE_ACCENT[mode] } as CSSProperties}
                  className={`vocablab-mode-chip flex min-h-12 w-full items-center gap-3 !rounded-2xl !px-4 !py-2.5 text-left !text-base ${
                    on ? "is-on" : ""
                  }`}
                >
                  <span
                    className="vocablab-mode-dot"
                    style={on ? { background: "oklch(1 0 0)" } : undefined}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">
                    {lesson.title}
                  </span>
                  <span className="shrink-0 text-xs font-semibold opacity-80">
                    {on ? "✓ Loaded" : wheelGameModeDef(mode).label}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
