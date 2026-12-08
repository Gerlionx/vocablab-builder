import { useEffect } from "react";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

type HangmanKeyboardProps = {
  guessed: string[];
  disabled?: boolean;
  onGuess: (letter: string) => void;
};

export function HangmanKeyboard({ guessed, disabled = false, onGuess }: HangmanKeyboardProps) {
  useEffect(() => {
    if (disabled) return;
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toUpperCase();
      if (key.length === 1 && key >= "A" && key <= "Z") {
        e.preventDefault();
        onGuess(key);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [disabled, onGuess]);

  return (
    <div className="vocablab-hangman-keyboard" role="group" aria-label="Letter keyboard">
      {LETTERS.map((letter) => {
        const used = guessed.includes(letter);
        return (
          <button
            key={letter}
            type="button"
            disabled={disabled || used}
            className={[
              "vocablab-hangman-key font-kids",
              used ? "is-used" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            onClick={() => onGuess(letter)}
            aria-pressed={used}
          >
            {letter}
          </button>
        );
      })}
    </div>
  );
}
