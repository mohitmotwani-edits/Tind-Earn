# TindEarn

A local full-stack Next.js App Router MVP for flexible student work in Jaipur. The project root is **D:\TindEarn**; no nested application or external service is required.

## Run locally

Use Node **22.23 or newer** and npm. Install dependencies first; no paid service or API key is required. In PowerShell:

```powershell
cd D:\TindEarn
npm.cmd install
npm.cmd run setup
npm.cmd run dev
```

Open **http://localhost:3000**. Setup creates `.env` only when it is missing, generates Prisma Client, applies the checked-in SQLite migrations, and seeds demonstration data. Existing environment values are preserved. `npm.cmd` avoids PowerShell's script execution-policy restriction on `npm.ps1`.

For the investor walkthrough, open **http://localhost:3000/demo** and select Student, Business, or Admin. Quick role login requires `DEMO_MODE=true` and a development server.

| Fictional account | Email | Opening simulated balance |
| --- | --- | --- |
| Student | student@demo.tindearn.local | ₹3,450 |
| Business | business@demo.tindearn.local | ₹50,000 |
| Admin | admin@demo.tindearn.local | ₹0 |

The local demonstration password is `TindEarnDemo!2026`. Ordinary accounts start at zero. Demonstration balances and all subsequent funding, earnings, fees, and withdrawals are simulated; there is no bank, UPI, SMS, or email delivery integration.

## Walk through a shift

1. As Student, open Explore. Pass, undo, save, or apply using the buttons, drag gesture, or arrow keys on the focused swipe card. A portfolio sample is required before applying. Skills, schedule, city, and category preferences determine the displayed match score.
2. As Business in a separate browser profile, review Applicants and accept the student. This reserves a position and creates a participant-only conversation. An application alone does not confirm a booking.
3. As Student, open My applications and use Demo GPS check-in on the accepted fictional shift.
4. As Business, open Active shifts and generate the four-digit start OTP after check-in. Give that code to the student.
5. As Student, verify the OTP, advance the fictional shift using Simulate agreed hours, and request completion. The timer persists across refreshes.
6. As Business, confirm completion and settle. Employer funding must cover worker compensation plus the platform fee. Finance provides simulated funding.
7. As Student, inspect My wallet and simulate a withdrawal. Retrying a payment request with the same idempotency key does not duplicate the ledger entry.

Use the Admin account for business review, listing moderation, account suspension, reports, disputes, matching settings, commissions, audit records, and the finance simulator.

## Features

- Separate student, business, and administrator workspaces with server-enforced roles, hashed passwords, hashed session tokens, HTTP-only cookies, same-origin mutation checks, validation, and rate limits.
- Student profiles, 36 selectable skills, category preferences, optional college details, project links, and private PNG/JPEG/PDF portfolio attachments up to 5 MB.
- Weekly academic and personal timetable blocks in Asia/Kolkata, including overnight blocks. Schedule Clash Guard filters conflicting listings and rechecks on application and employer acceptance. Confirmed booking overlaps remain blocked when the guard is disabled.
- Ranked swipe/list discovery, surge and category filters, saved shifts, undo, applications, employer review, position limits, shift creation/editing/duplication/closure/cancellation, and participant chat.
- Persistent chat, quick replies, unread indicators, blocking, reporting, and notifications. Open workspaces refresh their data every six seconds while visible.
- Venue check-in, expiring single-use attendance OTPs with a five-attempt limit, persistent timers, capped earnings, completion approval, ratings, and disputes that hold settlement.
- Integer-paise wallet accounting, immutable ledger history, atomic settlement, separate employer commission, simulated funding, and idempotent withdrawals.
- Database-derived finance metrics, interactive contribution and break-even planning, and a separately labelled hypothetical ₹1,50,000 pilot budget.
- Responsive navigation, keyboard controls, reduced-motion support, public information pages, error/loading states, and a database health endpoint at `/api/health`.

## Commands

| Command | Purpose |
| --- | --- |
| `npm.cmd run setup` | Initialize environment, generate Prisma Client, migrate, and seed |
| `npm.cmd run dev` | Run the development server on port 3000 |
| `npm.cmd run build` | Generate Prisma Client and create the production build |
| `npm.cmd start` | Serve an existing production build |
| `npm.cmd run db:migrate` | Apply pending SQL migrations with checksum validation |
| `npm.cmd run db:seed` | Seed fictional accounts, skills, listings, and opening credits idempotently |
| `npm.cmd run demo:reset -- --confirm-demo-reset` | Explicitly confirm a local reset of fictional data; preserve ordinary users |
| `npm.cmd run lint` | Run ESLint |
| `npm.cmd run typecheck` | Run TypeScript checks |
| `npm.cmd test` | Run domain, validation, SQLite adapter, and command-script tests |
| `npm.cmd run test:e2e` | Run Chromium workflow and public-page tests with an isolated database, server port, build cache and artifact folder |

Browser tests use the installed Google Chrome channel. Unit/database tests use temporary isolated SQLite files. Each browser run gets its own server port, SQLite file, build cache and artifact directory under `.qa-results/`. The API/browser workflow suite creates uniquely named QA accounts and removes its own records and uploads afterward. The active local application and database are not reset by that suite.

`demo:reset` requires the explicit `--confirm-demo-reset` flag and is unavailable in production and refuses to remove demo work that has non-demo participants. Financial-history guards are restored inside the reset's database transaction. Demo reset also refreshes fictional listing dates; ordinary seeding leaves existing shift contracts intact.

## Configuration and persistence

Start from `.env.example`:

```dotenv
DATABASE_URL="file:./dev.db"
APP_ORIGIN="http://localhost:3000"
DEMO_MODE="true"
OTP_MINUTES="10"
```

Relative SQLite paths resolve from `prisma/`, so the default database is `prisma/dev.db`. Private attachments live in `private-uploads/` and are served only through an authorized download endpoint. Preserve both locations when backing up the application. Database files, WAL sidecars, private uploads, environment values, and build/test artifacts are excluded from Git.

Prisma 6.19 uses its JavaScript query compiler with the adapter in `lib/database/sqlite-adapter.ts`, backed by Node's bundled `node:sqlite`. A connection mutex isolates interactive transactions. This avoids native Prisma engine downloads in the restricted local environment. The expected Node SQLite experimental warning on Node 22 is not an application error.

`scripts/generate.mjs` generates the client using bundled WASM. `scripts/migrate.mjs` applies the SQL files under `prisma/migrations/` atomically and records their checksums in `_tindearn_migrations`. Use this project's migration command rather than Prisma CLI commands that require a separately downloaded native schema engine. Never edit an applied migration; add a new migration directory and SQL file instead. `scripts/create-baseline.mjs` is a one-time maintainer utility and refuses to overwrite the existing baseline.

## Architecture

```text
app/                         App Router pages, role layouts, loading/error states
  [role]/[...section]/        Protected feature screens for each role
  api/[...path]/             Authenticated workflow API handlers
  api/health/                Database readiness
components/                  Student, business, admin, chat, wallet, charts, public UI
lib/auth/                    Session creation, lookup, and role checks
lib/database/                Prisma client and Node SQLite adapter
lib/matching/                Transparent weighted matching
lib/scheduling/              Kolkata timetable and booking conflict engine
lib/payments/                Earnings, commission, and financial planning arithmetic
lib/validation/              Server-side submission schemas
services/                    Ownership checks and transactional workflow operations
prisma/                      Schema, SQL migrations, and seed
scripts/                     Setup, generation, migration, reset, and TypeScript runner
tests/                       Domain, database, command, API, and browser verification
```

## Local MVP boundaries

Payments and the display-only UPI pattern never move real money. The OTP is a manager-issued attendance code, not a phone verification service. Platform review and college details do not claim external identity verification. Standard check-in requires accurate browser GPS within 50 metres and a valid shift window; the location bypass and accelerated timer are limited to fictional demo participants and listings in development.

For a hosted deployment, use a Node server with persistent writable storage; SQLite and local uploads are not suitable for ephemeral storage or multiple independent replicas. Production disables demo quick login and attendance shortcuts and uses secure session cookies. Public deployment also requires HTTPS, private backups, deployment-specific secrets and monitoring, and replacing the simulated payment/identity integrations as needed. Do not seed known demo credentials into a public production service.
