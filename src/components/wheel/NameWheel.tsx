import { memo, useEffect, useMemo, useState } from "react";
import { polar, wheelSliceFontSize, wheelSlicePath, winnerIndex } from "@/lib/wheel-math";
import { estimateLabelEm, fitWheelLabel, type LabelMeasure } from "@/lib/wheel-label-fit";
import type { SlicePaint } from "@/lib/team-colors";

export type WheelSlice = {
  name: string;
} & SlicePaint;

const LABEL_FONT = "Fredoka, Trebuchet MS, sans-serif";

function makeMeasure(): LabelMeasure {
  if (typeof document === "undefined") return estimateLabelEm;
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return estimateLabelEm;
  ctx.font = `800 100px ${LABEL_FONT}`;
  const cache = new Map<string, number>();
  return (text) => {
    let em = cache.get(text);
    if (em == null) {
      em = ctx.measureText(text).width / 100;
      cache.set(text, em);
    }
    return em;
  };
}

/** Bumps when web fonts finish loading so labels are re-measured with Fredoka. */
function useFontsVersion() {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const fonts = typeof document !== "undefined" ? document.fonts : undefined;
    if (!fonts) return;
    let live = true;
    const bump = () => live && setVersion((v) => v + 1);
    void fonts.ready.then(bump);
    fonts.addEventListener("loadingdone", bump);
    return () => {
      live = false;
      fonts.removeEventListener("loadingdone", bump);
    };
  }, []);
  return version;
}

export const NameWheel = memo(function NameWheel({
  slices,
  angle,
  clickerDeg = 0,
  motion,
  namesVisible = true,
  hotGlow = true,
}: {
  slices: WheelSlice[];
  angle: number;
  clickerDeg?: number | undefined;
  motion?: "exit" | "enter" | "to-idle" | "desk-enter" | null;
  namesVisible?: boolean | undefined;
  hotGlow?: boolean | undefined;
}) {
  const n = Math.max(1, slices.length);
  const step = 360 / n;
  const hot = winnerIndex(angle, n);
  const strokeWidth = n > 20 ? 4 : 5.5;
  const fontsVersion = useFontsVersion();
  const namesKey = slices.map((s) => s.name).join("\u0000");
  const labels = useMemo(() => {
    const measure = makeMeasure();
    const maxFont = wheelSliceFontSize(n);
    return namesKey
      .split("\u0000")
      .map((name) => (name ? fitWheelLabel(name, n, maxFont, measure, strokeWidth) : null));
  }, [namesKey, n, strokeWidth, fontsVersion]);

  const paths = slices.map((slice, i) => {
    const start = i * step;
    const mid = start + step / 2;
    const [hx, hy] = polar(200, 200, 168, mid);
    return {
      ...slice,
      d: wheelSlicePath(start, step),
      mid,
      hx,
      hy,
    };
  });
  const hotSlice = paths[hot];

  const pegs = Array.from({ length: n }, (_, i) => {
    const [x, y] = polar(200, 200, 193.5, i * step);
    return { x, y };
  });

  const anim =
    motion === "exit"
      ? "vocablab-wheel-exit 0.72s cubic-bezier(0.4, 0, 0.2, 1) both"
      : motion === "enter"
        ? "vocablab-wheel-enter 0.65s cubic-bezier(0.2, 1.1, 0.3, 1) both"
        : motion === "to-idle"
          ? "vocablab-wheel-to-idle 0.85s cubic-bezier(0.22, 1, 0.36, 1) both"
          : motion === "desk-enter"
            ? "vocablab-wheel-desk-enter 0.78s cubic-bezier(0.22, 1, 0.36, 1) both"
            : undefined;

  return (
    <div
      className="wheel-stage"
      style={{
        animation: anim,
        flexShrink: 0,
      }}
    >
      <div className="wheel-floor" />
      <div className="wheel-body">
        <div className="wheel-chrome">
          <div className="wheel-gleam" />
          <div className="wheel-inner">
            <svg
              viewBox="0 0 400 400"
              className="size-full"
              style={{ transform: `rotate(${angle}deg)` }}
              aria-hidden="true"
            >
              <defs>
                {hotSlice ? (
                  <radialGradient
                    id="wheel-hot-glow"
                    gradientUnits="userSpaceOnUse"
                    cx={hotSlice.hx}
                    cy={hotSlice.hy}
                    r="118"
                  >
                    <stop offset="0%" stopColor="oklch(1 0 0)" stopOpacity="0.58" />
                    <stop offset="38%" stopColor="oklch(1 0 0)" stopOpacity="0.2" />
                    <stop offset="100%" stopColor="oklch(1 0 0)" stopOpacity="0" />
                  </radialGradient>
                ) : null}
              </defs>
              {paths.map((s, i) => {
                const label = labels[i];
                return (
                <g key={`slice-${i}`}>
                  <path
                    d={s.d}
                    fill={s.fill}
                    stroke="oklch(1 0 0 / 0.16)"
                    strokeWidth="1.2"
                  />
                  {i === hot && hotGlow ? (
                    <path
                      className="wheel-hot-glow"
                      d={s.d}
                      fill="url(#wheel-hot-glow)"
                      stroke="none"
                    />
                  ) : null}
                  {label ? (
                    <text
                      className={namesVisible ? "wheel-slice-name" : "wheel-slice-name is-hidden"}
                      x="200"
                      y="200"
                      fill={s.ink}
                      stroke={s.stroke}
                      strokeWidth={strokeWidth}
                      strokeLinejoin="round"
                      paintOrder="stroke"
                      fontSize={label.fontSize}
                      fontWeight="800"
                      fontFamily={LABEL_FONT}
                      textAnchor="end"
                      dominantBaseline="middle"
                      transform={`rotate(${s.mid - 90} 200 200) translate(176 0)`}
                      {...(label.squeezeTo != null
                        ? { textLength: label.squeezeTo, lengthAdjust: "spacingAndGlyphs" }
                        : {})}
                    >
                      {label.lines.length === 1
                        ? label.lines[0]
                        : label.lines.map((line, li) => (
                            <tspan
                              key={li}
                              x="200"
                              dy={`${li === 0 ? (-(label.lines.length - 1) * label.lineHeight) / 2 : label.lineHeight}em`}
                            >
                              {line}
                            </tspan>
                          ))}
                    </text>
                  ) : null}
                </g>
                );
              })}
            </svg>
            <div className="wheel-glass" />
          </div>
          <svg
            className="wheel-pegs"
            viewBox="0 0 400 400"
            style={{ transform: `rotate(${angle}deg)` }}
            aria-hidden="true"
          >
            {pegs.map((peg, i) => (
              <g key={i}>
                <circle cx={peg.x} cy={peg.y} r="5.2" fill="oklch(0.99 0.01 90)" />
                <circle cx={peg.x} cy={peg.y} r="3.6" fill="oklch(0.28 0.04 70)" />
                <circle cx={peg.x} cy={peg.y} r="1.4" fill="oklch(1 0 0 / 0.55)" />
              </g>
            ))}
          </svg>
        </div>
      </div>
      <div className="wheel-pointer-wrap">
        <svg
          className="wheel-pointer"
          viewBox="0 0 180 52"
          aria-hidden="true"
          style={{ transform: `rotate(${clickerDeg}deg)` }}
        >
          <defs>
            <linearGradient id="wheel-pointer-metal" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="oklch(0.99 0.01 90)" />
              <stop offset="28%" stopColor="oklch(0.86 0.02 85)" />
              <stop offset="52%" stopColor="oklch(0.68 0.025 80)" />
              <stop offset="78%" stopColor="oklch(0.9 0.03 88)" />
              <stop offset="100%" stopColor="oklch(0.58 0.02 75)" />
            </linearGradient>
            <radialGradient id="wheel-pointer-knob" cx="38%" cy="32%" r="68%">
              <stop offset="0%" stopColor="oklch(1 0 0)" />
              <stop offset="42%" stopColor="oklch(0.9 0.02 88)" />
              <stop offset="100%" stopColor="oklch(0.58 0.02 75)" />
            </radialGradient>
          </defs>
          <path
            d="M1 26 L 40 26 C 62 26, 86 14, 112 13 L 140 17 A 18 18 0 0 1 140 35 L 112 39 C 86 38, 62 26, 40 26 L 1 26 Z"
            fill="url(#wheel-pointer-metal)"
            stroke="oklch(0.99 0.01 90)"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <path
            d="M1 26 L 40 26 C 62 26, 86 14, 112 13 L 140 17 A 18 18 0 0 1 140 35 L 112 39 C 86 38, 62 26, 40 26 L 1 26 Z"
            fill="none"
            stroke="oklch(0.42 0.02 75)"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle
            cx="158"
            cy="26"
            r="16"
            fill="url(#wheel-pointer-knob)"
            stroke="oklch(0.99 0.01 90)"
            strokeWidth="3.2"
          />
          <circle
            cx="158"
            cy="26"
            r="16"
            fill="none"
            stroke="oklch(0.42 0.02 75)"
            strokeWidth="1.5"
          />
          <circle cx="152" cy="21" r="5.5" fill="oklch(1 0 0 / 0.55)" />
        </svg>
      </div>
    </div>
  );
});
