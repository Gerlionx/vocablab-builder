type HangmanOutMessageProps = {
  teamLabel?: string;
  large?: boolean;
};

/** Projector-friendly message when a team has no guesses left — no scary burn graphics. */
export function HangmanOutMessage({ teamLabel, large = false }: HangmanOutMessageProps) {
  return (
    <div
      className={[
        "vocablab-hangman-out-msg font-kids",
        large ? "is-large" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      role="status"
    >
      <p className="vocablab-hangman-out-msg-title">Out of guesses</p>
      {teamLabel ? (
        <p className="vocablab-hangman-out-msg-team">{teamLabel}</p>
      ) : null}
      <p className="vocablab-hangman-out-msg-sub">That team waits — the match continues</p>
    </div>
  );
}
