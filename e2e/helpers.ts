import type { Page } from "@playwright/test";

const MOCK_TEACHER = {
  id: "e2e-teacher",
  email: "e2e@vocablab.test",
  displayName: "E2E Teacher",
};

/** Client-side teacher gate + mock server session so SessionGuard stays open. */
const E2E_HANGMAN_LESSON = {
  id: "e2e-hangman-lesson",
  title: "E2E Hangman",
  savedAt: Date.now(),
  years: ["Year 8"],
  terms: [],
  topics: [],
  difficulties: [],
  excludedWordIds: [],
  askDirection: "random",
  scoreToWin: 50,
  basePoints: 2,
  penaltyPerWrong: 1,
  maxWrongGuesses: 6,
} as const;

/** Minimal hangman lesson so Start is enabled without cloud sync. */
export async function seedHangmanLesson(page: Page) {
  await page.evaluate((lesson) => {
    localStorage.setItem("vocablab.hangman.lessons", JSON.stringify([lesson]));
    localStorage.setItem("vocablab.hangman.lessons.last", lesson.id);
  }, E2E_HANGMAN_LESSON);
}

export async function seedTeacherSession(page: Page) {
  await page.addInitScript((teacher) => {
    sessionStorage.setItem("vocablab.teacher.auth", "1");
    sessionStorage.setItem("vocablab.teacher.activity", String(Date.now()));
    sessionStorage.removeItem("vocablab.teacher.wheelMatch");
    sessionStorage.setItem("vocablab.teacher.roster", JSON.stringify([[], [], []]));
    sessionStorage.setItem("vocablab.teacher.names", "");

    const origFetch = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const isGetSession =
        url.includes("getSession") ||
        (init?.method ?? "GET") === "GET" && /session|auth/i.test(url);
      if (isGetSession) {
        return new Response(JSON.stringify(teacher), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return origFetch(input, init);
    };
  }, MOCK_TEACHER);
}

export async function openWheelSetup(page: Page) {
  await expectSetupPanel(page);
}

async function expectSetupPanel(page: Page) {
  const panel = page.locator(".setup-panel");
  if (await panel.isVisible()) return;
  const setupBtn = page.getByRole("button", { name: "Set up" });
  if (await setupBtn.isVisible()) await setupBtn.click();
  await panel.waitFor({ state: "visible", timeout: 15_000 });
}

export function teamColumn(page: Page, index: number) {
  return page
    .getByTestId(`team-column-${index}`)
    .or(page.locator(".vocablab-team-roster > div").nth(index));
}

export function wheelSliceNames(page: Page) {
  return page.locator("svg .wheel-slice-name");
}

export async function fillTeamColumn(page: Page, columnIndex: number, text: string) {
  await openWheelSetup(page);
  const col = teamColumn(page, columnIndex);
  const input = col.getByTestId("team-roster-input").or(col.locator("textarea"));
  await input.click();
  await input.fill(text);
}

export async function teamColumnPillCount(page: Page, columnIndex: number) {
  const col = teamColumn(page, columnIndex);
  return col.locator("button.cursor-grab").count();
}
