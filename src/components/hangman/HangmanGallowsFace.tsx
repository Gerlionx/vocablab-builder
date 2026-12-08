/** Eyes + sad mouth on the gallows head (last wrong guess). */
export function HangmanGallowsSadFace({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g className="vocablab-hangman-gallows-face" aria-hidden="true">
      <circle cx={cx - 7} cy={cy - 3} r="3.2" fill="currentColor" />
      <circle cx={cx + 7} cy={cy - 3} r="3.2" fill="currentColor" />
      <path
        d={`M${cx - 9} ${cy + 10} Q${cx} ${cy + 2} ${cx + 9} ${cy + 10}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
    </g>
  );
}
