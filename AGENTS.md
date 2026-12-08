## Maintaining this file

Keep this file for knowledge useful to almost every future agent session in this project.
Do not repeat what the codebase already shows; point to the authoritative file or command instead.
Prefer rewriting or pruning existing entries over appending new ones.
When updating this file, preserve this bar for all agents and keep entries concise.

## Vocabulary data

- Canonical types and shared constants: `src/lib/vocab-data.ts` (`Word`, `YEARS`, `TERMS`, `TOPICS`, `SEED_WORDS`).
- Year-specific imports live in `src/lib/year8-vocab.ts`, `src/lib/year9-vocab.ts` (Mixed Ability), and `src/lib/year9-more-able-vocab.ts`; append new year files and spread them into `SEED_WORDS`.
- Vocabulary UI uses term cards + booklet topic view in `src/routes/vocabulary.tsx` (phone-first edit/browse).
- Responsive / projector rules: `docs/responsive-surfaces.md`.
- Build: `npm run build`; preview: `npm run preview`; tests: `npm test`.

## Classroom games

- **Wheel of Names** — play `src/routes/wheel.tsx`; lessons `src/routes/game-settings.wheel.index.tsx`; modes `src/lib/wheel-modes.ts` (`basic`, `round`, `time`, **`hangman`**). Per-mode **remove from wheel after turn** lives in `loadModeSettings()` / Create mode options.
- **Names are never truncated** (no "…"): wheel labels are sized per slice by `src/lib/wheel-label-fit.ts` (tested); name lists wrap instead of ellipsis.
- The play page re-renders every frame while the wheel idles: never use a native `<select>` there (it snaps shut) — use the custom dropdown `LessonPicker`.
- **Hangman mode** — teams-only wheel sub-mode; engine `src/lib/hangman-engine.ts`; turn/pool `src/lib/hangman-picker.ts`; hangman lessons `src/routes/game-settings.hangman.index.tsx` (merged at play via `src/lib/wheel-hangman-lessons.ts`). `/hangman` redirects to `/wheel?mode=hangman`.

## Deploy (Cerberus)

- Docker: `Dockerfile` + `docker-compose.yml` (image `vocablab`, LAN `192.168.0.3:4360`, network `ai_data`).
- Public: Caddy site `vocablab.unifiedops.cloud` → snippet in `deploy/caddy-vocablab.snippet`.
- Postgres: shared `ai-postgres`, DB/role `vocablab`; schema `deploy/schema.sql`; seed `deploy/seed-teacher.mjs`.
- Teacher API: `src/lib/api/*` + `src/backend/*` (auth, words, lessons, settings, images). Pupil names stay session-only.
- Lessons (Wheel + Hangman) live in Postgres `lessons`; browser localStorage is only a per-teacher cache (`src/lib/lesson-cache-scope.ts`, synced in `hydrateTeacherCloud`). Never read or upload another account's cache.
