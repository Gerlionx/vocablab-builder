import {
  resolveGallowsFigure,
  type HangmanGallowsStyle,
} from "@/lib/hangman-gallows-visual";
import { HangmanGallowsSadFace } from "./HangmanGallowsFace";
import { HangmanOutMessage } from "./HangmanOutMessage";

const HEAD = { cx: 130, cy: 78, r: 22 };

type HangmanGallowsProps = {
  wrongCount: number;
  maxWrong: number;
  won?: boolean;
  style?: HangmanGallowsStyle;
  /** Highlight the most recently added part (turn beat). */
  highlightPart?: boolean;
  teamLabel?: string;
  /** Turn-beat / projector: larger “out of guesses” card. */
  outMessageLarge?: boolean;
  /** Match already decided: the “match continues” card would contradict the winner banner. */
  hideOutMessage?: boolean;
  className?: string;
};

export function HangmanGallows({
  wrongCount,
  maxWrong,
  won = false,
  style = "classic",
  highlightPart = false,
  teamLabel,
  outMessageLarge = false,
  hideOutMessage = false,
  className = "",
}: HangmanGallowsProps) {
  const parts = resolveGallowsFigure(wrongCount, maxWrong, style);
  const hl = highlightPart ? " is-part-new" : "";
  const hlStage = parts.highlightStage;
  const sadFace = parts.lost && !won;

  const showHead = parts.head && !parts.fullFigure;
  const showBody = parts.body && !parts.fullFigure;
  const showLegs = parts.legs && !parts.fullFigure;
  const showArms = parts.arms && !parts.fullFigure;
  const showFull = parts.fullFigure;

  return (
    <div
      className={[
        "vocablab-hangman-gallows",
        won ? "is-win" : "",
        parts.lost ? "is-lost" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <svg viewBox="0 0 180 240" className="vocablab-hangman-gallows-svg" aria-hidden="true">
        <g className="vocablab-hangman-gallows-frame">
          <line x1="25" y1="220" x2="145" y2="220" stroke="currentColor" strokeWidth="9" strokeLinecap="round" />
          <line x1="55" y1="220" x2="55" y2="28" stroke="currentColor" strokeWidth="9" strokeLinecap="round" />
          <line x1="55" y1="28" x2="130" y2="28" stroke="currentColor" strokeWidth="9" strokeLinecap="round" />
          <line x1="130" y1="28" x2="130" y2="50" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
        </g>
        {!won ? (
          <g className="vocablab-hangman-gallows-figure">
            {showFull ? (
              <g className={`vocablab-hangman-gallows-full${hl && hlStage === 1 ? hl : ""}`}>
                <circle
                  cx={HEAD.cx}
                  cy={HEAD.cy}
                  r={HEAD.r}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
                />
                {sadFace ? <HangmanGallowsSadFace cx={HEAD.cx} cy={HEAD.cy} /> : null}
                <line x1="130" y1="100" x2="130" y2="168" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
                <path
                  d="M130 168 L105 215 M130 168 L155 215"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
                  strokeLinecap="round"
                />
                <path
                  d="M130 122 L100 142 M130 122 L160 142"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
                  strokeLinecap="round"
                />
              </g>
            ) : null}
            {showHead ? (
              <>
                <circle
                  cx={HEAD.cx}
                  cy={HEAD.cy}
                  r={HEAD.r}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
                  className={`vocablab-hangman-gallows-head${hl && hlStage === 1 ? hl : ""}`}
                />
                {sadFace ? <HangmanGallowsSadFace cx={HEAD.cx} cy={HEAD.cy} /> : null}
              </>
            ) : null}
            {showBody ? (
              <line
                x1="130"
                y1="100"
                x2="130"
                y2="168"
                stroke="currentColor"
                strokeWidth="7"
                strokeLinecap="round"
                className={`vocablab-hangman-gallows-body${hl && hlStage === 2 ? hl : ""}`}
              />
            ) : null}
            {showLegs ? (
              <path
                d="M130 168 L105 215 M130 168 L155 215"
                fill="none"
                stroke="currentColor"
                strokeWidth="7"
                strokeLinecap="round"
                className={`vocablab-hangman-gallows-legs${hl && hlStage === 3 ? hl : ""}`}
              />
            ) : null}
            {showArms ? (
              <path
                d="M130 122 L100 142 M130 122 L160 142"
                fill="none"
                stroke="currentColor"
                strokeWidth="7"
                strokeLinecap="round"
                className={`vocablab-hangman-gallows-arms${hl && hlStage === 4 ? hl : ""}`}
              />
            ) : null}
          </g>
        ) : null}
        {won ? (
          <g className="vocablab-hangman-gallows-win">
            <text x="130" y="130" textAnchor="middle" fontSize="36">
              ★
            </text>
          </g>
        ) : null}
      </svg>
      {parts.lost && !won ? (
        hideOutMessage ? null : <HangmanOutMessage teamLabel={teamLabel} large={outMessageLarge} />
      ) : (
        <p className="vocablab-hangman-gallows-caption font-kids">
          {won
            ? "Word complete!"
            : `${Math.max(0, maxWrong - wrongCount)} guess${Math.max(0, maxWrong - wrongCount) === 1 ? "" : "es"} left`}
        </p>
      )}
    </div>
  );
}
