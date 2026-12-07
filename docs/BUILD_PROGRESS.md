# TindEarn build progress

Status: implementation in progress. Checkmarks mean implemented and verified; unverified work remains unchecked.

- [ ] Foundation, migrations, authentication and role enforcement
- [ ] Student profiles, skills, private portfolio and readiness gate
- [ ] Timetable, matching, swipe deck and saved shifts
- [ ] Business publishing, surge rates and capacity-safe applications
- [ ] Persistent participant-only chat and notifications
- [ ] Demo/GPS attendance, OTP, persistent timers and completion
- [ ] Idempotent ledger settlement and simulated withdrawals
- [ ] Admin moderation, audit trail and finance simulator
- [ ] Responsive interface and investor demonstration accounts
- [ ] Unit/integration tests, browser journey and production build
- [ ] README, limitations and deployment documentation

## Decisions

- Empty initial workspace; no original prototype or assets were available.
- Local Next.js deployment with SQLite and private uploads; no external APIs.
- Prisma 6 chosen for its mature SQLite transaction support; migration to PostgreSQL requires a new provider-specific migration baseline.
- All monetary values are integer paise. Financial flows are simulations.
- Adults only for ordinary worker registration. Demo accounts represent fictional adults.
