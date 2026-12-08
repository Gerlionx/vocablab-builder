/** Bonhomme — friendly classroom character, never gallows imagery. */

type HangmanCharacterProps = {
  wrongCount: number;
  maxWrong: number;
  won?: boolean;
  className?: string;
};

export function HangmanCharacter({
  wrongCount,
  maxWrong,
  won = false,
  className = "",
}: HangmanCharacterProps) {
  const stage = won ? 0 : Math.min(maxWrong, wrongCount);
  const wobble = wrongCount > 0 && !won;
  const celebrate = won;

  return (
    <div
      className={[
        "vocablab-hangman-character",
        wobble ? "is-wobble" : "",
        celebrate ? "is-celebrate" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      aria-hidden="true"
    >
      <svg viewBox="0 0 120 160" className="vocablab-hangman-character-svg">
        {/* legs */}
        <path d="M45 130 L35 155 M75 130 L85 155" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
        {/* body stripes */}
        <rect x="38" y="78" width="44" height="52" rx="8" fill="oklch(0.92 0.04 85)" stroke="currentColor" strokeWidth="3" />
        <line x1="38" y1="92" x2="82" y2="92" stroke="oklch(0.55 0.18 25)" strokeWidth="5" />
        <line x1="38" y1="108" x2="82" y2="108" stroke="oklch(0.55 0.18 25)" strokeWidth="5" />
        <line x1="38" y1="124" x2="82" y2="124" stroke="oklch(0.55 0.18 25)" strokeWidth="5" />
        {/* arms */}
        <path d="M38 88 L18 105 M82 88 L102 105" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
        {/* head */}
        <circle cx="60" cy="52" r="28" fill="oklch(0.94 0.03 85)" stroke="currentColor" strokeWidth="3" />
        {/* beret */}
        <ellipse cx="60" cy="32" rx="26" ry="10" fill="oklch(0.45 0.12 25)" />
        <circle cx="78" cy="30" r="4" fill="oklch(0.38 0.1 25)" />
        {/* face — stage dependent */}
        {stage === 0 && !won ? (
          <>
            <circle cx="50" cy="50" r="3" fill="currentColor" />
            <circle cx="70" cy="50" r="3" fill="currentColor" />
            <path d="M52 62 Q60 68 68 62" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          </>
        ) : null}
        {stage >= 1 && stage < maxWrong && !won ? (
          <>
            <circle cx="50" cy="50" r="3" fill="currentColor" />
            <circle cx="70" cy="50" r="3" fill="currentColor" />
            <path d="M52 66 Q60 60 68 66" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          </>
        ) : null}
        {stage >= 2 && stage < maxWrong && !won ? (
          <text x="82" y="38" fontSize="16" fontWeight="700" fill="oklch(0.55 0.15 250)">
            ?
          </text>
        ) : null}
        {stage >= 3 && stage < maxWrong && !won ? (
          <g opacity="0.85">
            <text x="22" y="28" fontSize="12" fill="oklch(0.65 0.12 85)">
              ★
            </text>
            <text x="92" y="24" fontSize="10" fill="oklch(0.65 0.12 85)">
              ★
            </text>
          </g>
        ) : null}
        {stage >= 4 && stage < maxWrong && !won ? (
          <path d="M48 48 L52 52 M52 48 L48 52 M68 48 L72 52 M72 48 L68 52" stroke="currentColor" strokeWidth="2" />
        ) : null}
        {stage >= 5 && stage < maxWrong && !won ? (
          <ellipse cx="60" cy="58" rx="8" ry="5" fill="none" stroke="currentColor" strokeWidth="2" transform="rotate(-8 60 58)" />
        ) : null}
        {stage >= maxWrong && !won ? (
          <>
            <line x1="46" y1="48" x2="54" y2="52" stroke="currentColor" strokeWidth="2.5" />
            <line x1="54" y1="48" x2="46" y2="52" stroke="currentColor" strokeWidth="2.5" />
            <line x1="66" y1="48" x2="74" y2="52" stroke="currentColor" strokeWidth="2.5" />
            <line x1="74" y1="48" x2="66" y2="52" stroke="currentColor" strokeWidth="2.5" />
            <path d="M50 68 Q60 62 70 68" fill="none" stroke="currentColor" strokeWidth="2.5" />
          </>
        ) : null}
        {won ? (
          <>
            <path d="M46 50 Q50 46 54 50" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M66 50 Q70 46 74 50" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M48 64 Q60 76 72 64" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </>
        ) : null}
      </svg>
      <p className="vocablab-hangman-character-caption font-kids">
        {won ? "Bravo!" : stage >= maxWrong ? "Oh là là…" : `${maxWrong - wrongCount} guesses left`}
      </p>
    </div>
  );
}
