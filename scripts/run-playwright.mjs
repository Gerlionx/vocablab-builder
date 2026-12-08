#!/usr/bin/env node
/** Run Playwright without NO_COLOR conflicting with FORCE_COLOR in workers. */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const env = { ...process.env };
delete env.NO_COLOR;

const result = spawnSync(
  "playwright",
  ["test", ...process.argv.slice(2)],
  { cwd: root, stdio: "inherit", env, shell: true },
);

process.exit(result.status ?? 1);
