/** One pupil name per line. Commas and list punctuation are stripped, not used as separators. */

/** Punctuation often pasted from registers — removed, never treated as a name break. */
const LIST_PUNCT = /[,;|/\\•*·]+/g;

function cleanNameLine(line: string): string {
  return line
    .replace(LIST_PUNCT, " ")
    .replace(/^[\s\-–—]+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseNamesMeta(text: string): { names: string[]; duplicates: number } {
  const seen = new Set<string>();
  const out: string[] = [];
  let duplicates = 0;
  for (const line of text.split(/\r?\n/)) {
    const name = cleanNameLine(line);
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) {
      duplicates += 1;
      continue;
    }
    seen.add(key);
    out.push(name);
  }
  return { names: out, duplicates };
}

export function parseNames(text: string): string[] {
  return parseNamesMeta(text).names;
}

export const TEAM_LABELS = ["Team A", "Team B", "Team C", "Team D", "Team E", "Team F"];
