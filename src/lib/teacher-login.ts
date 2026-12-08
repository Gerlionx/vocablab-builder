/** Usernames never contain "@", so a login string can't match both an email and a username. */
export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{2,31}$/;

export const USERNAME_HINT =
  "3–32 characters: lowercase letters, numbers, dots, dashes or underscores.";

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidUsername(raw: string): boolean {
  return USERNAME_PATTERN.test(normalizeUsername(raw));
}
