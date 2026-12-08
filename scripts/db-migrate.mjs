#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function loadDotEnv(filePath) {
  if (!existsSync(filePath)) return;
  for (const line of readFileSync(filePath, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    if (process.env[key] !== undefined) continue;
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    process.env[key] = val;
  }
}

loadDotEnv(join(root, ".env"));
loadDotEnv(join(root, ".env.local"));

const schemaPath = join(root, "deploy", "schema.sql");
const url = process.env.DATABASE_URL || process.env.DATABASE_URL_HOST;

if (!url) {
  console.error("DATABASE_URL is required (set env or add it to .env.local)");
  process.exit(1);
}
if (!existsSync(schemaPath)) {
  console.error(`missing ${schemaPath}`);
  process.exit(1);
}

const sql = postgres(url, { max: 1 });
try {
  await sql.unsafe(readFileSync(schemaPath, "utf8"));
  console.log("applied deploy/schema.sql");
} finally {
  await sql.end({ timeout: 5 });
}
