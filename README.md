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

All protected reads and writes verify a signed HttpOnly session. Cookies are Secure on production HTTPS and SameSite Strict; local HTTP development omits Secure. Mutation routes verify the browser’s Origin. Login throttling persists in SQLite across deployments: 10 attempts per client and a broader 100-attempt limit per 15 minutes. On Vercel, client identities are HMAC hashes of the platform-overwritten `x-vercel-forwarded-for` header; generic forwarding headers are ignored. Outside Vercel, a signed HttpOnly browser identifier is used alongside the broad limit. Clearing that cookie can reset the local per-browser limit, but never the broad limit. Only enable Vercel header trust on an actual Vercel deployment, not an untrusted reverse proxy. Missing security configuration fails closed. Limits expire automatically.

## Private event seeding

Create ignored `private/events.json`, containing only events you intend to publish:

```json
[
  {"date":"2000-01-01","title":"A beginning","description":null,"url":null}
]
```

Run `npm run db:seed`. It validates with the application’s validators and skips exact duplicates by date, title, description and URL in one transaction. Multiple different events on one date are supported. The seed command handles text-only events; use the admin JSON import for media backups so upload ownership can be verified. The seed file and actual personal dates are never committed. Initial personal configuration and events have been prepared locally under ignored files; deploy them deliberately to your own Turso database.

## Admin and data

Create, edit, delete (with confirmation), search, filter by date, sort, export JSON or import JSON at `/admin`. Every event is public on save. Import asks for confirmation and skips exact duplicates, preserving different events on the same date. IDs in imported backups are ignored. Import is additive, never a destructive replacement. Limits: 1,000 imported events, 2 MB JSON, titles 200 characters, descriptions 5,000, HTTP(S) links 2,048. Dates must be real ISO dates from 1900 through 2300 and strictly before the configured horizon. Pre-birth events are allowed.

The public page queries the database on every server request. Admin changes appear on the next navigation/reload without a build. A currently open page updates its London day once per minute and immediately on visibility/focus changes, but intentionally does not poll events. The horizon excludes its anniversary date; pre-birth events extend the timeline but do not affect lifespan statistics. February 29 anniversaries fall on February 28 in non-leap years. An event on today is a black square with a subtle orange outline. Ordinary days show date tooltips but never open details.

The canvas uses 36-row chunks. Only chunks near the viewport have full backing stores, capped at 2× device pixels. Hover updates a text tooltip, never static rendering. Resize recomputes columns, positions and hit-testing. Arrow keys navigate the focused calendar; Home/End jump to boundaries and Enter/Space open significant-day details only. Native dialogs support Escape and focus containment. Reduced motion disables smooth scrolling.

## Backups and restoration

Export JSON from `/admin` before changes and keep it in secure storage. Import restores events and media metadata additively with duplicate detection. JSON backups do **not** contain the actual image/video files. Keep separate copies of original media. Managed media references can be restored only while their verified registry entries and files still exist in the same Blob store; otherwise re-upload originals and update the metadata. External links remain external references. A full database export includes the upload registry and attachment order. For a full disaster-recovery backup, use Turso’s database export/backups (including the login-limit table); follow the current Turso CLI help for the installed version. For local SQLite, stop the app before copying the database and any associated WAL files. To recover, restore into a new database, run the additive schema, import the JSON if needed, verify the timeline, then switch the hosting database URL/token. Keep the old database until recovery is verified. No destructive restore command is run by this project.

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


## Vercel Blob media

Create a **public** Vercel Blob store in the Vercel project and connect it to the intended deployment environment. Set its `BLOB_READ_WRITE_TOKEN` (server-only) and exact `BLOB_STORE_HOSTNAME`, such as `your-store.public.blob.vercel-storage.com`. Use separate stores and databases for preview and production. Deploy the same configuration to every instance. Uploaded files in a public store are accessible to anyone with the URL, including before an event is saved; upload only media intended for publication.

Before deploying this version, back up the database and run `npm run db:init` against the target Turso database. The schema adds `event_media` and `blob_uploads`; it never drops or rewrites existing events. Run schema initialisation before switching application code. Existing events acquire an empty attachment list. Rollback to the prior app leaves the added tables intact; avoid editing attached events with older code. No destructive rollback is required.

Admin supports file selection and drag/drop, upload progress, external HTTPS image/video URLs, previews, alt text, ordering, removal and mixed galleries. Upload limits: JPEG/PNG/WebP/GIF 10 MB; MP4/WebM 100 MB; 20 attachments per event. External media is displayed directly by the visitor’s browser (no server proxy); choose hosts you trust and use direct file URLs, not video-provider embed pages. External servers can observe media requests. Full-size image links open in a separate tab; videos use native controls and never autoplay.

Files upload directly from the browser to Blob, avoiding the serverless body limit. The server authenticates and checks Origin before issuing a 15-minute, single-path upload token with exact MIME and size limits. A registered pathname uses a UUID, no overwrite, and only supported extensions. Completion verifies the configured store URL, Blob HEAD metadata and file signature before the file becomes attachable. Only metadata is stored in Turso. Event edits and ordered media changes commit in one database transaction; failures preserve the published event and unsaved admin draft. An interrupted upload is not published. Retry failed files; uploads already verified remain in the draft.

Blob’s signed completion callback and the authenticated completion action both perform verification. On localhost, the browser completion action can verify an upload without a public callback. For callback testing, set `VERCEL_BLOB_CALLBACK_URL` to a publicly reachable tunnel URL; never expose an unauthenticated token issuer. See [Vercel client uploads](https://vercel.com/docs/vercel-blob/client-upload) and [Vercel request headers](https://vercel.com/docs/headers/request-headers#x-vercel-forwarded-for).

### Cleanup and recovery

Removing a draft attachment does not delete a published file. Saving edits or deleting an event removes its metadata references atomically. In `/admin` → **Storage maintenance**, confirm **Clean unused uploads** periodically. Each run deletes at most 50 unreferenced managed uploads older than 24 hours, including abandoned uploads. Repeat if needed. Only server-registered `days/…` paths can be deleted, with a transaction checking that no event references them. Referenced files and all externally hosted files are excluded. Files marked for deletion cannot be attached concurrently. Storage failures remain queued and the result reports a failure count; retry cleanup after fixing credentials/connectivity. Do not clean uploads you plan to recover from a metadata-only backup; keep originals separately. Do not change the Blob store hostname/token while outstanding registry entries refer to the previous store.

### Verification scope

Tests exercise a real isolated file-backed libSQL database, additive migration preservation, media edit ordering, duplicate imports, horizon validation, client/global rate limits, session expiry and unauthorised upload rejection. Blob inspection/deletion is tested through an **isolated mocked storage adapter**, including failed verification, referenced-file protection and failed cleanup retries. Browser media screenshots use intercepted HTTPS demonstration fixtures in `tests/fixtures/`. No live Blob upload, remote Turso persistence or production Vercel deployment has been verified without credentials. Configure these services and perform an authenticated upload/save/view/delete/cleanup smoke test before relying on production media storage.
