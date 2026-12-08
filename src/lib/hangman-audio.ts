/** Hangman reuses the wheel classroom audio bus — one shared AudioContext. */

export {
  playWhoosh,
  playPegTick,
  playNameLock,
  playCorrect,
  playMiss,
  playFanfare,
  playFireworks,
  playTossReveal,
  playLetterCorrect,
  playLetterWrong,
  playHint,
  playAnswerReveal,
  primeWheelAudio,
  stopSpinBed,
} from "./wheel-audio.ts";
