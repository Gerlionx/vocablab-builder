/**
 * Idempotent seed of the primary teacher account.
 * Usage: npm run db:seed
 * Env: DATABASE_URL or DATABASE_URL_HOST, optional SEED_TEACHER_*
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { hash } from "@node-rs/argon2";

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

const url = process.env.DATABASE_URL_HOST || process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL(_HOST) required");
  process.exit(1);
}

const email = (process.env.SEED_TEACHER_EMAIL || "dorina.crisan@gmail.com").trim().toLowerCase();
const password = process.env.SEED_TEACHER_PASSWORD || "vocablab";
const displayName = process.env.SEED_TEACHER_NAME || "Dorina";

const sql = postgres(url, { max: 1 });

const passwordHash = await hash(password, {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
});

const existing = await sql`
  SELECT id FROM teachers WHERE lower(email) = ${email} LIMIT 1
`;

if (existing[0]) {
  await sql`
    UPDATE teachers
    SET password_hash = ${passwordHash}, display_name = ${displayName}, updated_at = now()
    WHERE id = ${existing[0].id}::uuid
  `;
  console.log(`Updated teacher ${email}`);
} else {
  await sql`
    INSERT INTO teachers (email, display_name, password_hash)
    VALUES (${email}, ${displayName}, ${passwordHash})
  `;
  console.log(`Created teacher ${email}`);
}

await sql.end({ timeout: 5 });
