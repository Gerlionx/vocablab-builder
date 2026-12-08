/** Points for a solved hangman round — rewards clean solves. */

export function pointsForHangmanWin(
  basePoints: number,
  penaltyPerWrong: number,
  wrongCount: number,
): number {
  const raw = basePoints - wrongCount * penaltyPerWrong;
  if (basePoints <= 0) return Math.max(0, raw);
  return Math.max(1, raw);
}
