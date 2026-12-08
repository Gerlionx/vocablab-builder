import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { LangFlag } from "@/components/LangFlag";
import type { HangmanRoundState } from "@/lib/hangman-engine";
import { groupCellsIntoWords, wordlineFit } from "@/lib/hangman-wordline";

type HangmanWordLineProps = {
  state: HangmanRoundState;
  popKey?: string | null;
};

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

type Fit = { zoom: number; wrap: boolean };

function contentWidth(el: HTMLElement) {
  const cs = getComputedStyle(el);
  return el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
}

/**
 * Shrinks the phrase to stay on one row; if that would get too small it wraps,
 * but only between words — a word's letters never split across rows.
 */
function useWordlineFit(layoutKey: string) {
  const lineRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<Fit>({ zoom: 1, wrap: false });

  useIsoLayoutEffect(() => {
    const line = lineRef.current;
    const parent = line?.parentElement;
    if (!line || !parent) return;

    const measure = () => {
      const prevZoom = line.style.zoom;
      line.style.zoom = "1";
      line.classList.add("is-measuring");
      const natural = line.getBoundingClientRect().width;
      let longest = 0;
      line.querySelectorAll<HTMLElement>(".vocablab-hangman-wordline-word").forEach((w) => {
        longest = Math.max(longest, w.getBoundingClientRect().width);
      });
      line.classList.remove("is-measuring");
      line.style.zoom = prevZoom;

      const available = contentWidth(parent) * 0.98;
      const oneRow = wordlineFit(natural, available);
      const next: Fit =
        oneRow != null
          ? { zoom: oneRow, wrap: false }
          : { zoom: Math.min(1, Math.floor((available / Math.max(1, longest)) * 1000) / 1000), wrap: true };
      setFit((cur) =>
        cur.wrap === next.wrap && Math.abs(cur.zoom - next.zoom) < 0.01 ? cur : next,
      );
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(parent);
    void document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [layoutKey]);

  return { lineRef, fit };
}

export function HangmanWordLine({ state, popKey = null }: HangmanWordLineProps) {
  const words = useMemo(() => groupCellsIntoWords(state.cells), [state.cells]);
  const layoutKey = state.cells
    .map((c) => (c.kind === "letter" && !c.revealed ? "_" : c.char))
    .join("");
  const { lineRef, fit } = useWordlineFit(layoutKey);

  return (
    <div
      ref={lineRef}
      className={`vocablab-hangman-wordline ${fit.wrap ? "is-wrapping" : "is-one-row"}`}
      style={fit.zoom !== 1 ? { zoom: fit.zoom } : undefined}
      aria-live="polite"
      aria-label={`Word: ${state.cells.map((c) => (c.kind === "letter" && !c.revealed ? "blank" : c.char)).join("")}`}
    >
      {words.map((word, wi) => (
        <span key={wi} className="vocablab-hangman-wordline-word">
          {/* Language of the secret word, beside the word — never beside team or pupil names. */}
          {wi === 0 ? (
            <LangFlag
              lang={state.hiddenLang === "french" ? "fr" : "en"}
              className="vocablab-hangman-wordline-flag"
            />
          ) : null}
          {word.cells.map(({ cell, index }) => {
            if (cell.kind === "fixed") {
              return (
                <span key={index} className="vocablab-hangman-wordline-fixed font-kids">
                  {cell.char}
                </span>
              );
            }
            const pop = popKey && cell.revealed && cell.key === popKey;
            return (
              <span
                key={index}
                className={[
                  "vocablab-hangman-wordline-tile font-kids",
                  cell.revealed ? "is-revealed" : "",
                  pop ? "is-pop" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                {cell.revealed ? cell.char : "_"}
              </span>
            );
          })}
        </span>
      ))}
    </div>
  );
}
