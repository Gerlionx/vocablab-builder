import { test, expect } from "@playwright/test";
import {
  fillTeamColumn,
  openWheelSetup,
  seedHangmanLesson,
  seedTeacherSession,
  teamColumn,
  teamColumnPillCount,
  wheelSliceNames,
} from "./helpers";

test.describe("authenticated app flows", () => {
  test.beforeEach(async ({ page }) => {
    await seedTeacherSession(page);
  });

  test("home and activity board list wheel modes", async ({ page }) => {
    await page.goto("/home");
    await page.getByRole("link", { name: "Open Activity" }).click();
    await expect(page.getByRole("heading", { name: "Activity" })).toBeVisible();
    await expect(page.getByRole("link", { name: /^Standard\b/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /^Class round\b/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /^Time bank\b/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /^Hangman\b/ })).toBeVisible();
  });

  test("vocabulary page loads and search works", async ({ page }) => {
    await page.goto("/vocabulary");
    await expect(page.getByRole("heading", { name: /Vocabulary/i })).toBeVisible();
    await page.getByPlaceholder(/search vocabulary/i).fill("chat");
    await expect(page.locator("body")).toContainText(/chat/i);
  });

  test("create hub has one wheel card — hangman is a mode chip only", async ({ page }) => {
    await page.goto("/game-settings");
    await expect(page.getByRole("heading", { name: "Create" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Wheel of Names/i })).toHaveCount(1);
    await expect(page.locator(".vocablab-activity-card")).toHaveCount(1);
    await expect(page.locator(".vocablab-activity-card").getByText("Hangman", { exact: true })).toBeVisible();
  });

  test("wheel lesson builder loads", async ({ page }) => {
    await page.goto("/game-settings/wheel");
    await expect(page.locator("body")).toContainText(/lesson|Lesson/i);
  });

  test("hangman lesson builder loads", async ({ page }) => {
    await page.goto("/game-settings/hangman");
    await expect(page.locator("body")).toContainText(/Hangman|lesson|Lesson/i);
  });

  test("images library page loads", async ({ page }) => {
    await page.goto("/game-settings/images");
    await expect(page.locator("body")).toContainText(/image|Image|library|Library/i);
  });

  test("/hangman redirects to wheel hangman mode", async ({ page }) => {
    await page.goto("/hangman");
    await page.waitForURL(/\/wheel\?mode=hangman/);
    await expect(page.locator(".setup-panel")).toBeVisible();
  });
});

test.describe("wheel hangman setup", () => {
  test.beforeEach(async ({ page }) => {
    await seedTeacherSession(page);
    await page.goto("/wheel?mode=hangman");
    await openWheelSetup(page);
  });

  test("team columns use colour labels and accept multiple players per team", async ({
    page,
  }) => {
    const redCol = teamColumn(page, 0);
    const blueCol = teamColumn(page, 1);
    await expect(redCol.getByText("Red", { exact: true })).toBeVisible();
    await expect(blueCol.getByText("Blue", { exact: true })).toBeVisible();

    await fillTeamColumn(page, 0, "Alice\nBob\nCharlie");
    await fillTeamColumn(page, 1, "Dave\nEve");

    await expect.poll(() => teamColumnPillCount(page, 0)).toBe(3);
    await expect.poll(() => teamColumnPillCount(page, 1)).toBe(2);

    const slices = wheelSliceNames(page);
    await expect(slices).toHaveCount(5);
  });

  test("Enter key keeps a new line for the next player", async ({ page }) => {
    const input = teamColumn(page, 0).getByTestId("team-roster-input").or(teamColumn(page, 0).locator("textarea"));
    await input.click();
    await input.pressSequentially("Amy");
    await input.press("Enter");
    await input.pressSequentially("Ben");
    await expect(input).toHaveValue("Amy\nBen");
    await expect.poll(() => teamColumnPillCount(page, 0)).toBe(2);
  });

  test("teams-only setup with 2 or 3 teams", async ({ page }) => {
    await expect(page.getByText("Teams", { exact: true }).first()).toBeVisible();
    await expect(page.getByPlaceholder("Paste the class list")).toHaveCount(0);
    await expect(teamColumn(page, 0)).toBeVisible();
    await expect(teamColumn(page, 1)).toBeVisible();
    await page.getByRole("button", { name: "3 teams" }).click();
    await expect(teamColumn(page, 2)).toBeVisible();
  });

});

test.describe("wheel hangman play", () => {
  test.beforeEach(async ({ page }) => {
    await seedTeacherSession(page);
    await page.goto("/wheel?mode=hangman");
    await seedHangmanLesson(page);
    await page.reload();
    await openWheelSetup(page);
  });

  test.skip("spin then Play opens the hangman guess stage", async ({ page }) => {
    await expect(page.locator(".setup-panel")).toContainText("E2E Hangman", { timeout: 15_000 });
    await fillTeamColumn(page, 0, "Amy\nBen");
    await fillTeamColumn(page, 1, "Cal\nDee");
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await expect(page.getByRole("button", { name: "Spin" })).toBeVisible({ timeout: 12_000 });
    await page.getByRole("button", { name: "Spin" }).click();
    await expect(page.getByRole("button", { name: "Play" })).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "Play" }).click();
    await expect(page.locator(".vocablab-hangman-stage")).toBeVisible({ timeout: 8_000 });
    await expect(page.locator(".vocablab-hangman-keyboard button").first()).toBeEnabled();
  });
});

test.describe("wheel standard mode setup", () => {
  test.beforeEach(async ({ page }) => {
    await seedTeacherSession(page);
    await page.goto("/wheel?mode=basic");
    await openWheelSetup(page);
  });

  test("single-name list mode works", async ({ page }) => {
    const names = page.getByPlaceholder("Paste the class list");
    await names.fill("One\nTwo\nThree");
    await expect(wheelSliceNames(page)).toHaveCount(3);
  });

  test("teams mode splits roster on wheel", async ({ page }) => {
    await page.getByRole("button", { name: "Teams" }).click();
    await fillTeamColumn(page, 0, "RedA\nRedB");
    await fillTeamColumn(page, 1, "BlueA");
    await expect(wheelSliceNames(page)).toHaveCount(3);
  });
});
