import { useEffect, useRef, useState, type ReactNode } from "react";
import { rainbowPaint, type colorById } from "@/lib/team-colors";

type Palette = ReturnType<typeof colorById>;

const PILL_WIDTH = "min(15rem, 32vw)";

function leaderboardDensity(rowCount: number) {
  if (rowCount <= 6) {
    return {
      gap: "gap-1.5",
      pillPad: "py-1.5 pl-3.5 pr-3",
      fontSize: "clamp(1.35rem, 3vmin, 2.1rem)",
    };
  }
  if (rowCount <= 12) {
    return {
      gap: "gap-1",
      pillPad: "py-1 pl-3 pr-2.5",
      fontSize: "clamp(1.05rem, 2.4vmin, 1.7rem)",
    };
  }
  if (rowCount <= 20) {
    return {
      gap: "gap-0.5",
      pillPad: "py-0.5 pl-2.5 pr-2",
      fontSize: "clamp(0.92rem, 2vmin, 1.4rem)",
    };
  }
  return {
    gap: "gap-0.5",
    pillPad: "py-0.5 pl-2.5 pr-2",
    fontSize: "clamp(0.78rem, 1.55vmin + 0.15rem, 1.15rem)",
  };
}

/** Scorers first; then faded rows (had a turn, nothing banked), knocked-out ones last in the order they went out. */
function orderRows<T extends { id: string; score: number; at: number; faded: boolean }>(
  rows: T[],
  outRank: Map<string, number>,
  includeZeros: boolean,
): T[] {
  const outIndex = (r: T) => outRank.get(r.id) ?? -1;
  return [
    ...rows
      .filter((r) => !r.faded && (includeZeros || r.score > 0))
      .sort((a, b) => b.score - a.score || a.at - b.at || a.id.localeCompare(b.id)),
    ...rows
      .filter((r) => r.faded)
      .sort((a, b) => outIndex(a) - outIndex(b) || a.id.localeCompare(b.id)),
  ];
}

export function PlayLeaderboard({
  teamsOn,
  teamCount,
  scores,
  playerScores,
  players,
  palettes,
  playerScoredAt,
  teamScoredAt,
  burst,
  plusFly,
  plusValue,
  activePlayer,
  unit = "pts",
  variant = "overlay",
  includeZeros = false,
  outIds,
  playerTurns,
  teamTurns,
}: {
  teamsOn: boolean;
  teamCount: number;
  scores: number[];
  playerScores: Record<string, number>;
  players: { name: string; team: number }[];
  palettes: Palette[];
  playerScoredAt: Record<string, number>;
  teamScoredAt: number[];
  burst: number | null;
  plusFly: number | null;
  plusValue: number;
  activePlayer: string | null;
  /** Display unit after the number (`pts` score mode, `s` time bank). */
  unit?: string;
  /** `sheet` = stacked list for the mobile scores drawer. */
  variant?: "overlay" | "sheet";
  /** Include zero-score rows (useful in the mobile sheet). */
  includeZeros?: boolean;
  /** Time bank: ids knocked out, in order (player names, or team indices as strings). */
  outIds?: readonly string[] | undefined;
  /** Turns taken per player — a turn with nothing banked keeps them listed, faded, at 0. */
  playerTurns?: Record<string, number> | undefined;
  teamTurns?: readonly number[] | undefined;
}) {
  const sheet = variant === "sheet";
  const outRank = new Map((outIds ?? []).map((id, i) => [id, i]));

  if (teamsOn) {
    const all = palettes.slice(0, teamCount).map((color, i) => {
      const out = outRank.has(String(i));
      const score = out ? 0 : (scores[i] ?? 0);
      return {
        id: String(i),
        color,
        i,
        score,
        at: teamScoredAt[i] ?? 0,
        faded: out || (score <= 0 && (teamTurns?.[i] ?? 0) > 0),
      };
    });
    const teams = orderRows(all, outRank, includeZeros);

    if (!teams.length) {
      return sheet ? (
        <p className="px-1 py-6 text-center text-sm text-muted-foreground">No scores yet</p>
      ) : null;
    }

    if (!sheet && teamCount === 2) {
      return (
        <div
          className="vocablab-score-corners pointer-events-none absolute inset-x-0 top-0 z-30"
          aria-label="Scores"
        >
          {all.slice(0, 2).map((team) =>
            team.score > 0 || team.faded ? (
              <div
                key={team.color.id}
                className={`${team.i === 0 ? "vocablab-score-corner-left" : "vocablab-score-corner-right"} absolute`}
                style={{ width: PILL_WIDTH }}
              >
                <ScoreRow
                  label={team.color.label}
                  score={team.score}
                  fill={team.color.fill}
                  ink={team.color.ink}
                  burst={burst === team.i}
                  plus={plusFly === team.i ? plusValue : null}
                  enterKey={`team-${team.color.id}`}
                  unit={unit}
                  density={leaderboardDensity(2)}
                  faded={team.faded}
                />
              </div>
            ) : null,
          )}
        </div>
      );
    }

    const density = leaderboardDensity(teams.length);
    return (
      <ScoreStack ariaLabel="Scores" compact={sheet} density={density}>
        {teams.map(({ color, i, score, faded }) => (
          <ScoreRow
            key={color.id}
            label={color.label}
            score={score}
            fill={color.fill}
            ink={color.ink}
            burst={burst === i}
            plus={plusFly === i ? plusValue : null}
            enterKey={`team-${color.id}`}
            unit={unit}
            density={density}
            faded={faded}
          />
        ))}
      </ScoreStack>
    );
  }

  const nameIndex = new Map(players.map((p, i) => [p.name, i]));
  const entries = players.map((p) => {
    const out = outRank.has(p.name);
    const score = out ? 0 : (playerScores[p.name] ?? 0);
    return {
      id: p.name,
      score,
      at: playerScoredAt[p.name] ?? Number.MAX_SAFE_INTEGER,
      faded: out || (score <= 0 && (playerTurns?.[p.name] ?? 0) > 0),
    };
  });
  const ranked = orderRows(entries, outRank, includeZeros);

  if (!ranked.length) {
    return sheet ? (
      <p className="px-1 py-6 text-center text-sm text-muted-foreground">No scores yet</p>
    ) : null;
  }

  const density = leaderboardDensity(ranked.length);
  return (
    <ScoreStack ariaLabel="Scores" compact={sheet} density={density}>
      {ranked.map((entry) => {
        const paint = rainbowPaint(nameIndex.get(entry.id) ?? 0);
        return (
          <ScoreRow
            key={entry.id}
            label={entry.id}
            score={entry.score}
            fill={paint.fill}
            ink={paint.ink}
            burst={entry.id === activePlayer && burst === 0}
            plus={entry.id === activePlayer && plusFly === 0 ? plusValue : null}
            enterKey={entry.id}
            unit={unit}
            density={density}
            faded={entry.faded}
          />
        );
      })}
    </ScoreStack>
  );
}

type Density = ReturnType<typeof leaderboardDensity>;

function ScoreStack({
  children,
  ariaLabel,
  compact = false,
  density,
}: {
  children: ReactNode;
  ariaLabel: string;
  compact?: boolean;
  density: Density;
}) {
  return (
    <div
      className={
        compact
          ? `flex w-full flex-col items-stretch ${density.gap}`
          : `flex w-full min-h-0 flex-col items-stretch px-3 pb-2 pt-1 ${density.gap}`
      }
      aria-live="polite"
      aria-relevant="additions text"
      aria-label={ariaLabel}
    >
      {children}
    </div>
  );
}

function useEnterAnimation(enterKey: string) {
  const seenRef = useRef<Set<string>>(new Set());
  const [entering, setEntering] = useState(false);

  useEffect(() => {
    if (seenRef.current.has(enterKey)) return;
    seenRef.current.add(enterKey);
    setEntering(true);
    const id = window.setTimeout(() => setEntering(false), 700);
    return () => window.clearTimeout(id);
  }, [enterKey]);

  return entering;
}

function ScoreRow({
  label,
  score,
  fill,
  ink: _ink,
  burst,
  plus,
  enterKey,
  unit = "pts",
  density,
  faded = false,
}: {
  label: string;
  score: number;
  fill: string;
  ink: string;
  burst: boolean;
  plus: number | null;
  enterKey: string;
  unit?: string;
  density: Density;
  faded?: boolean;
}) {
  const entering = useEnterAnimation(enterKey);
  const ptsLabel = `${score} ${unit}`;

  return (
    <div
      className={`relative w-full shrink-0 ${entering ? "vocablab-leaderboard-enter" : ""}`}
      aria-label={`${label}, ${ptsLabel}`}
    >
      <span
        className={`flex w-full min-w-0 items-center justify-between gap-2 rounded-full font-kids font-semibold shadow-sm ${density.pillPad}`}
        style={{
          background: faded ? `color-mix(in oklch, ${fill} 45%, oklch(0.62 0 0))` : fill,
          color: faded ? "oklch(0.98 0 0 / 0.85)" : "oklch(0.995 0 0)",
          opacity: faded ? 0.72 : undefined,
          fontSize: density.fontSize,
          animation: burst && !faded ? "vocablab-score-burst 0.45s ease" : undefined,
        }}
      >
        <span className="min-w-0 leading-tight [overflow-wrap:anywhere]">{label}</span>
        <span className="shrink-0 tabular-nums">{ptsLabel}</span>
      </span>
      {plus != null && !faded ? (
        <span
          className="pointer-events-none absolute -top-3 right-2 font-kids text-sm font-semibold"
          style={{
            color: fill,
            animation: "vocablab-float-plus 0.7s ease forwards",
          }}
          aria-hidden="true"
        >
          +{plus}
        </span>
      ) : null}
    </div>
  );
}
