# days.

A personal, read-only life calendar. One circle is one calendar day. Inspired by [Rory Flint’s Day by Day](https://days.rory.codes/). The interface uses the reference’s Open Sans typography, monochrome palette, 10px dots, 8px gaps and responsive column proportions.

## Local development

Use Node 22.18+ (Node 24 LTS recommended), then:

```sh
npm ci
cp .env.example .env.local
# Fill in all values. For local SQLite use TURSO_DATABASE_URL=file:private/days.db
mkdir -p private
npm run db:init
npm run dev
```

Open http://localhost:3000 and `/admin`. Database credentials, password hash, session secret and birth configuration are server-only. The configured birth date and intentionally published events necessarily become public calendar data. Never put private information in source files, screenshots or commits. No browser storage is used. The previous browser-local data is not migrated or deleted; export it from the old application before replacing an existing deployment if needed.

`BIRTH_DATE` must be a real ISO date between 1900 and 2200; `LIFESPAN_YEARS` defaults to 85 (1–120). The timezone is Europe/London. Enter your personal values only in ignored `.env.local` or hosting environment settings.

## Turso and Vercel

1. Install and authenticate the official Turso CLI. Create a database with `turso db create days`, get its URL with `turso db show days --url` and create a token with `turso db tokens create days`.
2. Set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` in `.env.local`. Run `npm run db:init` against that database. This is an explicit, additive, idempotent migration; the application never runs migrations automatically.
3. Generate an admin hash with `npm run password:hash` in a private terminal. Input is visibly echoed. Copy the resulting `scrypt:salt:hash` to `ADMIN_PASSWORD_HASH`. Use a unique password of at least 16 characters. Generate a session secret with `openssl rand -hex 48` and set `SESSION_SECRET`.
4. Import the GitHub repository into Vercel as a Next.js project. Configure all `.env.example` variables for the intended deployment environment. Use the remote `libsql://` database URL in production, never `file:` on Vercel. Set the Node version to 24.x. Deploy with the standard `npm run build` command.
5. Access `/admin` over HTTPS. Sessions expire after eight hours. Rotating `SESSION_SECRET` revokes existing sessions. Preview deployments should use a separate database and credentials.

All protected reads and writes verify a signed HttpOnly session. Cookies are Secure on production HTTPS and SameSite Strict; local HTTP development omits Secure. Mutation routes verify the browser’s Origin. Ten login attempts per 15 minutes are allowed globally, using a database write transaction so the limit persists across instances. This deliberately trades temporary admin availability for a non-spoofable limit. Missing security configuration fails closed. Rate-limit reset happens automatically after the window.

## Private event seeding

Create ignored `private/events.json`, containing only events you intend to publish:

```json
[
  {"date":"2000-01-01","title":"A beginning","description":null,"url":null}
]
```

Run `npm run db:seed`. It validates with the application’s validators and skips exact duplicates by date, title, description and URL in one transaction. Multiple different events on one date are supported. The seed file and actual personal dates are never committed. Initial personal configuration and events have been prepared locally under ignored files; deploy them deliberately to your own Turso database.

## Admin and data

Create, edit, delete (with confirmation), search, filter by date, sort, export JSON or import JSON at `/admin`. Every event is public on save. Import asks for confirmation and skips exact duplicates, preserving different events on the same date. IDs in imported backups are ignored. Import is additive, never a destructive replacement. Limits: 1,000 imported events, 2 MB JSON, titles 200 characters, descriptions 5,000, HTTP(S) URLs 2,048. Dates must be real ISO dates from 1900 through 2300.

The public page queries the database on every server request. Admin changes appear on the next navigation/reload without a build. A currently open page updates its London day automatically, but intentionally does not poll events. The horizon excludes its anniversary date; pre-birth events extend the timeline but do not affect lifespan statistics. February 29 anniversaries fall on February 28 in non-leap years. Today’s orange circle takes visual priority when an event occurs today; its event details remain accessible.

The canvas uses 36-row chunks. Only chunks near the viewport have full backing stores, capped at 2× device pixels. Hover updates a text tooltip, never static rendering. Resize recomputes columns, positions and hit-testing. Arrow keys navigate the focused calendar; Home/End jump to boundaries and Enter/Space open date details. Native dialogs support Escape and focus containment. Reduced motion disables smooth scrolling.

## Backups and restoration

Export JSON from `/admin` before changes and keep it in secure storage. Import restores events additively with duplicate detection. For a full disaster-recovery backup, use Turso’s database export/backups (including the login-limit table); follow the current Turso CLI help for the installed version. For local SQLite, stop the app before copying the database and any associated WAL files. To recover, restore into a new database, run the additive schema, import the JSON if needed, verify the timeline, then switch the hosting database URL/token. Keep the old database until recovery is verified. No destructive restore command is run by this project.

## Verification

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
```

Unit/integration tests use an isolated real file-backed libSQL database. End-to-end tests use the running app at `DAYS_TEST_URL` (default http://localhost:3011), non-sensitive demonstration data and `DAYS_TEST_PASSWORD`. Use a disposable database. Screenshots in `screenshots/` contain demonstration data, not the personal seed. Local libSQL persistence is verified; remote Turso and Vercel require your credentials and deployment configuration.

For reproducible browser screenshots, use a disposable local database with `BIRTH_DATE=2000-01-01`, horizon 85, and one event: `1999-01-01`, title `A beginning (demonstration)`, description `Non-sensitive demonstration event.`. Initialise its schema explicitly, start the built app on port 3011 with that environment, and pass its admin password as `DAYS_TEST_PASSWORD` to Playwright. Never run browser mutation tests against your personal production database. Stop and restart the production server after rebuilding before running browser tests.
