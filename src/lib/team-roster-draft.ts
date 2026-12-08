import { parseNames } from "./parse-names.ts";

/**
 * Sync team-column textarea draft from roster without eating a trailing newline
 * the teacher just typed (Enter to start the next name).
 */
export function syncTeamColumnDraft(rosterNames: string[], draft: string): string {
  const joined = rosterNames.join("\n");
  return parseNames(draft).join("\n") === joined ? draft : joined;
}
