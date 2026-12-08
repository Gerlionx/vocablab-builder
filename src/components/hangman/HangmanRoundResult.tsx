type HangmanRoundResultProps = {
  won: boolean;
  points: number;
  playerName: string;
  word: string;
  onDone: () => void;
};

export function HangmanRoundResult({
  won,
  points,
  playerName,
  word,
  onDone,
}: HangmanRoundResultProps) {
  return (
    <div className="vocablab-hangman-result" role="status">
      <div className="vocablab-hangman-result-card font-kids">
        <p className="vocablab-hangman-result-headline">
          {won ? `+${points} pts` : "Nice try"}
        </p>
        <p className="vocablab-hangman-result-sub">
          {playerName} · {word}
        </p>
        <button
          type="button"
          onClick={onDone}
          className="mt-5 rounded-full bg-primary px-8 py-3 text-xl font-semibold text-primary-foreground"
        >
          Continue
        </button>
      </div>
    </div>
  );
}
