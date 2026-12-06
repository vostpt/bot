# AGENTS.md

## What this repo is
- VOSTPTia: a Node.js Discord bot plus scheduled jobs that publish Portuguese civil-protection information (IPMA warnings, fires, weather, earthquakes, decrees, travel advisories) to Discord and social networks.

## Toolchain and setup
- Node.js 20 or 22; CommonJS JavaScript; `npm ci`.
- Copy `.env.example` to `.env` and fill credentials/channel IDs. Every env knob (including `JOB_*` and `SOCIAL_*` switches) is documented there; never commit secrets.
- `mkdir ./data` before `npx sequelize-cli db:migrate --env development` — SQLite files live in gitignored `data/`; paths come from `.sequelizerc`.
- The Discord application needs the Message Content privileged intent for prefix commands and triggers. Slash commands are registered via `npm run commands:deploy` to the guild in `CLIENT_ID`/`GUILD_ID`; Corona is intentionally excluded from registration.

## Commands
- Start: `npm start`; to keep Discord active but skip outbound social posts: `SOCIAL_POSTS_ENABLED=false npm start`.
- Full suite: `npm test -- --runInBand`; single test: `npm test -- --runInBand __tests__/workflows/ipma-warning.e2e.test.js`.
- E2E workflows: `npm run test:e2e`; offline startup/adapter smoke tests: `npm run test:smoke`.
- Live auth checks (read-only, opt-in): `LIVE_SMOKE_TESTS=true LIVE_SMOKE_TARGETS=discord,twitter npm run test:smoke:live`.
- Lint: `npm run lint -- src/ config/ scripts/`; pass paths explicitly (the script is bare `eslint`). `npm run lint-fix` only fixes `src/`.
- Preview real data without publishing: `npm run shadow`, `npm run shadow -- warnings weather`, `npm run shadow:watch`; `SHADOW_RESET_DB=true` treats current records as unseen.
- Docs: `npm run dev:docs` / `npm run build:docs` (VuePress; `deploy.sh` pushes `docs/.vuepress/dist` to `gh-pages`).

## Testing rules
- `jest.setup.js` forces all `SOCIAL_*` switches to `'true'` after `dotenv/config` loads, so a developer's `.env` cannot change test expectations.
- Tests must never publish: use `PUBLISH_MODE=dry-run`, dry-run publishers, a unique SQLite file per suite, and sanitized fixtures; never use a developer `.env`, production tokens, or the production DB. See `docs/en/workflow-testing.md` for the coverage matrix and harness rules.
- For scheduled jobs, capture the `node-schedule` callback and invoke it directly instead of waiting for the wall clock.
- Live smoke tests refuse to run without `LIVE_SMOKE_TESTS=true`; a missing credential for an explicitly requested target fails the run.

## Code style
- `CONTRIBUTING.md` names the Airbnb JS style guide, but enforced ESLint is `eslint:recommended` plus the jest plugin: `no-console` and `max-len` (300) are warnings, `eol-last` is an error.
- Existing source uses 2-space indentation and single quotes; JSDoc blocks with `@param` / `@returns` are the convention for functions.

## Architecture
- Data flow: `src/api/` upstream clients → `src/services/` parsing and message formatting → `src/jobs/index.js` scheduled jobs (`startProd` for feeds, `startBeta` for earthquakes, selected by `BETA_MODE`).
- `src/app.js` auto-loads slash commands, prefix commands and triggers from their directories by filename; prefix commands listed in `migratedCommands` are skipped. Slash modules export `data`/`execute`; prefix commands and triggers export `name`.
- Publication boundary: `src/helpers/publicationLog.js` uses `PUBLISH_MODE` (`live` vs `dry-run`/`shadow`) and `SOCIAL_*` flags; `publishAll` uses `Promise.allSettled` so one failing destination does not block the others.
- Sequelize models/migrations are in `src/database/`. Shadow mode uses `data/db.shadow.sqlite` and logs planned posts to `logs/publications.jsonl` (`PUBLISH_LOG_FILE`), never the dev/prod databases.
- `JOB_*` flags default enabled unless set to `false`, `0`, `no`, or `off`; `JOB_VOST_EU_TWEETS` defaults disabled.

## Repo etiquette
- PRs target `master`; branch per issue off latest `master` (e.g. `BOT-123/ShortTaskDescription` for issue #123).
- PR titles look like `[BOT-123] Fix warning formatter`; commits use semantic messages `feat(Occurrences): implement API client` (present-tense description; types `chore|docs|feat|fix|hack|refactor|style|test`).
- Docs: `docs/README.md` (PT), `docs/en/README.md`, `docs/en/testing.md`, `docs/en/workflow-testing.md`, `docs/en/shadow-mode.md`; changes are tracked in `CHANGELOG.md`.
