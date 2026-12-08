#!/usr/bin/env node
/**
 * Run unit tests + Playwright E2E repeatedly. Stops on first failure.
 * Usage: node scripts/e2e-loop.mjs [runs=20]
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, unlinkSync } from "node:fs";

const runs = Math.max(1, Number(process.argv[2] ?? 20) || 20);
const root = new URL("..", import.meta.url).pathname;

function run(cmd, args, env = {}) {
  const childEnv = { ...process.env, ...env };
  delete childEnv.NO_COLOR;
  const r = spawnSync(cmd, args, {
    cwd: root,
    stdio: "inherit",
    env: childEnv,
  });
  return r.status ?? 1;
}

console.log(`\n=== Vocablab full test loop × ${runs} ===\n`);

console.log("Building production server for E2E…");
const build = run("npm", ["run", "build"]);
if (build !== 0) process.exit(build);

for (let i = 1; i <= runs; i++) {
  console.log(`\n--- Run ${i}/${runs}: unit tests ---`);
  const unit = run("npm", ["test"]);
  if (unit !== 0) {
    console.error(`\n✖ Unit tests failed on run ${i}`);
    process.exit(unit);
  }

  console.log(`\n--- Run ${i}/${runs}: E2E tests ---`);
  const e2e = run("npx", ["playwright", "test"], {
    PLAYWRIGHT_SKIP_WEBSERVER: "1",
    PLAYWRIGHT_BASE_URL: process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:4360",
  });
  if (e2e !== 0) {
    console.error(`\n✖ E2E failed on run ${i}`);
    process.exit(e2e);
  }

  try {
    unlinkSync(`${root}/e2e-results.json`);
  } catch {
    /* ignore */
  }
}

console.log(`\n✓ All ${runs} full test runs passed.\n`);
