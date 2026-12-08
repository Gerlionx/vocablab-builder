import type { HangmanRoundState } from "@/lib/hangman-engine";
import { HangmanCharacter } from "./HangmanCharacter";
import type { HangmanGallowsStyle } from "@/lib/hangman-gallows-visual";
import { HangmanGallows } from "./HangmanGallows";
import { HangmanKeyboard } from "./HangmanKeyboard";
import { HangmanWordLine } from "./HangmanWordLine";

type HangmanStageProps = {
  state: HangmanRoundState;
  playerName: string;
  teamColor: string;
  popKey?: string | null;
  shake?: boolean;
  onGuess: (letter: string) => void;
  variant?: "bonhomme" | "gallows";
  /** When team rails show the word, hide the duplicate in the center. */
  showWordLine?: boolean;
  inputLocked?: boolean;
  showKeyboard?: boolean;
  gallowsStyle?: HangmanGallowsStyle;
  teamLabel?: string;
  /** Match play: word above gallows; player name lives on the team rail. */
  wordAboveGallows?: boolean;
};

export function HangmanStage({
  state,
  playerName,
  teamColor,
  popKey = null,
  shake = false,
  onGuess,
  variant = "bonhomme",
  showWordLine = true,
  inputLocked = false,
  showKeyboard = true,
  gallowsStyle = "classic",
  teamLabel,
  wordAboveGallows = false,
}: HangmanStageProps) {
  const finished = state.won || state.lost || inputLocked;
  const showBanner = !wordAboveGallows;
  const showCenterWord = showWordLine && wordAboveGallows && variant === "gallows";

  return (
    <div
      className={[
        "vocablab-hangman-stage-inner",
        wordAboveGallows ? "is-word-above-gallows" : "",
        shake ? "is-shake" : "",
        state.won ? "is-win" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {showBanner ? (
        <div
          className="vocablab-hangman-player-banner font-kids"
          style={{ background: teamColor }}
        >
          {playerName}
        </div>
      ) : null}

      {showCenterWord ? <HangmanWordLine state={state} popKey={popKey} /> : null}

      <div className="vocablab-hangman-main">
        {variant === "gallows" ? (
          <HangmanGallows
            wrongCount={state.wrongCount}
            maxWrong={state.maxWrongGuesses}
            won={state.won}
            style={gallowsStyle}
            teamLabel={state.lost ? teamLabel : undefined}
            outMessageLarge={state.lost}
          />
        ) : (
          <HangmanCharacter
            wrongCount={state.wrongCount}
            maxWrong={state.maxWrongGuesses}
            won={state.won}
          />
        )}
        {showWordLine && !wordAboveGallows ? (
          <HangmanWordLine state={state} popKey={popKey} />
        ) : null}
      </div>

      {showKeyboard ? (
        <HangmanKeyboard guessed={state.guessed} disabled={finished} onGuess={onGuess} />
      ) : null}
    </div>
  );
}
