# Inkmark — community elections

Inkmark runs ballots for clubs, colleges, societies, residents' associations and awards. Organisers build a campaign, staff review it, and anyone with the link can vote without an account. Results update live or stay sealed until voting closes.

> **Not for legally binding public elections.** Voters are anonymous and unregistered, so Inkmark can make duplicate voting hard but cannot make it impossible. See [Voting integrity](#voting-integrity-and-its-limits).

## Quick start

Needs Node 20+ and Docker.

```bash
docker compose up -d          # Postgres 17 on localhost:5455
npm i                         # also runs `prisma generate`
npx prisma migrate dev        # creates the schema
npm run seed                  # demo users, 3 elections, generated images
npm run dev                   # http://localhost:3000
```

There's no `.env` on a fresh clone, so the scripts and the dev server fall back to `.env.example`. That's fine on your own machine. To change anything, `cp .env.example .env` and edit it.

Demo accounts from the seed:

| Role           | Sign in at     | Email                                         | Password                                         |
| -------------- | -------------- | --------------------------------------------- | ------------------------------------------------ |
| Admin          | `/admin/login` | `ADMIN_EMAIL` (default `admin@inkmark.local`) | `ADMIN_PASSWORD` (default `ChangeMe-Admin-2026`) |
| Staff reviewer | `/staff/login` | `staff@inkmark.local`                         | `Staff-Demo-2026`                                |
| Organiser      | `/login`       | `organiser@inkmark.local`                     | `Organiser-Demo-2026`                            |

The seeded elections:

- **Riverside College Students' Union President 2026:** live, with results shown during voting.
- **Maple Court Residents' Association Chair:** waiting in the review queue.
- **Harbourside Chess Club Captain 2026:** closed, with final results.

Running `npm run seed` again resets these. `npm run seed:admin` only creates or updates the admin account from `ADMIN_*`, which is what you want in production.

In development, emails aren't sent. They're printed in the terminal and saved as JSON in `.dev-mail/`; that's where verification codes are. To see them rendered, run `docker compose --profile mail up -d`, set `SMTP_HOST=localhost` and `SMTP_PORT=1025`, and open http://localhost:8025.

## What's inside

| Panel                      | Who                 | What they can do                                                                                                                                                                                                                                                           |
| -------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public (`/`, `/elections`) | Anyone              | Browse, read candidates, vote with no account, see results, embed a ballot (`/embed/<slug>`)                                                                                                                                                                               |
| Organiser (`/dashboard`)   | Registered creators | Verify email (link or 6-digit code), build campaigns in a 3-step wizard (drag to reorder, live preview), submit, read reviewer feedback, resubmit, share with a link, QR code or embed                                                                                     |
| Staff (`/staff`)           | Invited reviewers   | Review queue with tabs, full preview, what-changed diff between revisions, approve / reject (reason required) / request changes (comment required), per-candidate flags                                                                                                    |
| Admin (`/admin`)           | Site admin          | Everything staff can do, plus: dashboard, users (ban, unban, resend verification), staff (invite, disable), any election (edit before votes, suspend, lift suspension, close now, per-network vote limit), email template editor, audit log with CSV export, site settings |

**Stack:** Next.js 16 (App Router, TypeScript strict), PostgreSQL + Prisma 7, Tailwind 4 + shadcn/ui (Base UI) + Lucide, Framer Motion, GSAP ScrollTrigger, Lenis, canvas-confetti, Recharts, iron-session + argon2id, Nodemailer, Zod + react-hook-form, sharp, FingerprintJS (open source), node-cron, Vitest, Playwright.

```
prisma/            schema, migrations (incl. the vote-immutability trigger), seed
scripts/           seed-admin, env loader
server.mjs         thin Node server around Next (strips spoofable X-Forwarded-* headers)
src/app/           routes: (public) (auth) (creator) staff/ admin/ embed/ api/
src/components/    UI by area: landing, election, voting, results, creator, review, admin
src/emails/        HTML email templates (overridable from /admin/email-templates)
src/lib/           domain logic: rbac, elections/*, voting/*, auth/*, mail, storage, scheduler, rate-limit
tests/             unit/ integration/ (Vitest), e2e/ (Playwright)
```

## Election lifecycle

```
DRAFT ──submit──▶ PENDING_REVIEW ──approve──▶ APPROVED ──(start time)──▶ LIVE ──(end time)──▶ CLOSED
  ▲                   │  │                       │                          │                     │
  │       reject ◀────┘  └──▶ request changes    └────────── admin: suspend / close now ──────────┘
  │          │                    │                                   │
  └── edit and resubmit ◀─────────┘                              SUSPENDED ──lift──▶ APPROVED (or PENDING_REVIEW if never reviewed)
```

- Allowed transitions and who may make them live in one table, `src/lib/elections/status.ts`, and are unit-tested.
- Opening and closing follow the clock. Every read derives the effective status from `startAt`/`endAt`, so voting opens and closes on time even if the scheduler is late. The scheduler then saves the new status and sends emails.
- Each submission saves a revision snapshot. Reviewers see what changed since the last one, and creators see every comment.
- Every status change emails the organiser. Templates can be edited in `/admin/email-templates`.

## Voting integrity and its limits

Voters don't sign up, so "one person, one vote" is enforced with three independent signals (option A). A vote is refused if any of them has already voted in that election:

| Signal                 | How                                                                                                                                                     | Stops                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| **Voter cookie**       | Random ID in a signed (`HMAC-SHA256`), `httpOnly`, `SameSite=Lax` cookie `voter_token`, valid for a year                                                | Voting twice from the same browser                                            |
| **Device fingerprint** | FingerprintJS open-source `visitorId`, computed in the browser                                                                                          | Clearing cookies, private windows, other browsers on the same device (mostly) |
| **Network**            | Client IP (IPv6 grouped by /64), limited to `maxVotesPerIp` votes per election. Defaults to 1; admins can change it per election, e.g. for campus Wi-Fi | One person using many browsers or devices on the same network                 |

How it's enforced:

- **Only salted hashes are stored.** Each value is stored as `HMAC-SHA256(HASH_SALT, "vote-<kind>:<electionId>:<value>")`, never the raw IP or fingerprint. Hashes are scoped to one election, so the same voter can't be linked across elections from the database.
- **The database is the final check.** There are unique indexes on `(electionId, cookieHash)`, `(electionId, fingerprintHash)` and `(electionId, ipHash, ipSlot)`. Two simultaneous requests can't both get in; the tests run 8 at once from one browser and 6 at once on one network.
- **Votes can't be edited.** A Postgres trigger rejects any `UPDATE` on `Vote`.
- **Bot friction:**
  - A signed ballot token records when the page was rendered. Votes sent sooner than `minSecondsOnPage` (default 3 s) after that are refused.
  - A hidden honeypot field catches form-filling bots.
  - The rate limit is 30 attempts per 10 minutes per network.
- **Voting only while live.** The vote endpoint checks the window against the clock.
- **No IP spoofing.** `X-Forwarded-For` is ignored unless `TRUST_PROXY=true`. `server.mjs` deletes forwarding headers before Next.js sees them.

**What this can't stop.** These limits are deliberate and you should know them:

- Someone with several devices on different networks (phone on mobile data, laptop at home) can vote once from each.
- Fingerprints are probabilistic. Two identical phones of the same model can collide, and so can a corporate fleet of identical laptops. The voter then gets "already voted".
- Shared networks (dorms, offices, CGNAT on mobile carriers) make the per-network limit too strict. Raise `maxVotesPerIp` for those elections; that weakens this one signal.
- Anyone determined can rotate VPNs, use anti-fingerprinting browsers and clear cookies. Expect "good enough for a club vote", not "audit-grade".
- Results are only as private as the server. Votes aren't linked to people, but the operator controls the database.

### Upgrade path: email one-time codes

For elections that need one vote per verified person (members only, or anyone with an address on `@college.edu`), swap the strategy. Voting goes through a single interface, `VoterVerificationStrategy` in `src/lib/voting/strategy.ts`:

```ts
export interface VoterVerificationStrategy {
  readonly name: string;
  identify(ctx: VoterContext): VoterIdentity | Promise<VoterIdentity>;
}
```

To add an email-OTP strategy:

1. Add a step before the ballot that asks for an email address and sends a 6-digit code. Reuse `hashOtp`, `tokenState`, the rate limiter and the mail queue from `src/lib/auth/tokens.ts`.
2. On a correct code, issue a short-lived signed "verified voter" token tied to `HMAC(HASH_SALT, "vote-email:<electionId>:<normalised email>")`.
3. Implement `identify()` to return that hash as `cookieHash`. You can keep the fingerprint and IP hashes as extra signals, or set them to the same value to turn them off.
4. Optionally restrict who can vote with an allow-list or an email domain per election.

The `Vote` table, unique constraints, races and results stay the same. You get one vote per inbox, and still no stored email address.

## Security notes

- **Accounts:**
  - Passwords are hashed with argon2id and need at least 10 characters including a letter and a number.
  - 5 failed sign-ins lock the account for 15 minutes.
  - Sign-in, registration, verification and reset endpoints are all rate-limited.
- **Sessions:**
  - Sealed iron-session cookies (`httpOnly`, `SameSite=Lax`, `Secure` in production).
  - Organisers (`ink_session`, 7 days) and staff/admin (`ink_staff_session`, 12 hours) use separate cookies, and staff and admin have separate sign-in pages.
  - Bans and password resets bump `sessionVersion`, which signs the user out everywhere.
- **Access control:** `requireRole()` / `requirePageRole()` in `src/lib/auth/guard.ts`, with every rule in `src/lib/rbac.ts` (pure and unit-tested).
- **CSRF:** a double-submit token (`ink_csrf` cookie echoed in an `x-csrf-token` header) plus an Origin check on every state-changing request.
- **Headers:**
  - A per-request nonce CSP, plus HSTS in production, `X-Frame-Options: DENY` (embeds excepted), `Referrer-Policy`, `Permissions-Policy` and `X-Content-Type-Options`.
  - Only `/embed/*` may be framed, so ballots can be embedded on other sites.
- **Input:**
  - Zod validates every API body and query.
  - Markdown is rendered then sanitised. Admin-edited email HTML goes through an allow-list that drops scripts, event handlers and `javascript:` URLs.
- **Uploads:**
  - Only JPG, PNG and WebP up to 3 MB, verified by decoding the image rather than trusting its name.
  - Each image is re-encoded to WebP with sharp, which strips EXIF and GPS data.
  - Files are stored under random names behind the `StorageProvider` interface. The default is local disk; implement the interface for S3 and similar.
- **Privacy:**
  - Public APIs return only approved, live or closed elections, never organiser emails or internal user IDs.
  - Running totals stay hidden server-side until the organiser's visibility setting allows them.
- **Audit:**
  - Every privileged action is written to `AuditLog`: logins, reviews, moderation, bans, template and settings edits, and exports.
  - Entries record the actor, role, a before/after snapshot and a salted IP hash.
  - Admins can filter the log and export it as CSV, with formula-injection-safe cells.
- **Production start:** `npm start` refuses to run while secrets still hold the example values.

## Configuration

Every variable is documented in [`.env.example`](.env.example). The ones that matter in production:

| Variable                                | Notes                                                                                                   |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                          | Postgres connection string                                                                              |
| `APP_URL`                               | Public base URL; used in emails, share links, QR codes and the CSRF origin check                        |
| `SESSION_SECRET`, `VOTER_COOKIE_SECRET` | 32+ random characters each: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`  |
| `HASH_SALT`                             | 16+ characters. **Don't change it once votes exist**, or duplicate detection resets for those elections |
| `TRUST_PROXY`                           | `true` only behind your own reverse proxy that sets `X-Forwarded-For`                                   |
| `SMTP_*`, `MAIL_FROM`                   | Without `SMTP_HOST`, mail goes to the dev outbox                                                        |
| `UPLOAD_DIR`                            | Where images are written. Mount a persistent volume                                                     |
| `ENABLE_SCHEDULER`, `CRON_SECRET`       | See below                                                                                               |

Site-wide settings live in `/admin/settings`: the announcement banner, whether new organisers can sign up, the default per-network vote limit, the minimum seconds on the ballot, and reviewer notifications.

### Scheduler

`src/instrumentation.ts` starts a node-cron job every minute in the Node server. It opens elections whose start time has passed, closes finished ones, and emails organisers (with a results summary when voting closes). Updates are conditional, so overlapping runs don't send duplicate emails.

If you run several instances, or on a serverless host, set `ENABLE_SCHEDULER=false` and call the HTTP trigger from an external cron:

```bash
curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://your-host/api/cron/tick
```

## Testing

```bash
npm test            # Vitest: unit + integration (integration needs the docker Postgres)
npm run test:e2e    # Playwright smoke test (needs `npm run seed`; starts `npm run dev` if it isn't running)
npm run lint && npm run typecheck && npm run format:check
```

- **Unit tests:**
  - RBAC and capability rules, and every allowed or refused status transition.
  - Time-derived status, email/reset/invite token states, OTP lockout and login lockout.
  - Ballot and voter-cookie signatures: tampering, expiry, forgery.
  - CSRF, client IP handling with and without `TRUST_PROXY`.
  - CSV injection, result percentages and ties, the revision diff, the email HTML sanitiser and text contrast.
- **Integration tests** (`tests/integration/voting.test.ts`), against real Postgres:
  - Duplicate cookie, fingerprint and network.
  - Per-network limits and the missing or forged voter cookie.
  - Concurrent double-voting (exactly one wins), concurrent voters on one network (never more than the limit).
  - Closed, not-yet-open and suspended elections; honeypot and too-fast submissions; tampered ballots.
  - Storage: only hashes are stored, hashes are scoped per election, and the immutability trigger works.
- **E2E smoke test** (`tests/e2e/smoke.spec.ts`):
  1. Register, then verify with the emailed code.
  2. Create an election and submit it through the wizard.
  3. A staff reviewer approves it.
  4. A voter votes and sees the confirmation.
  5. Reloading shows "already voted", and a fresh browser profile on the same device is refused.
  6. The results API counts exactly 1 vote.

## Deploying

```bash
npm ci
npx prisma migrate deploy
npm run seed:admin          # once, with ADMIN_* set
npm run build
npm start                   # node server.mjs --prod, port $PORT (default 3000)
```

- Put it behind HTTPS. Set `APP_URL` to the public URL, and set `TRUST_PROXY=true` only if your proxy overwrites `X-Forwarded-For`.
- Keep `UPLOAD_DIR` on persistent storage, or implement `StorageProvider` for object storage.
- **Single-instance by design (see the `ponytail:` comments in the code):**
  - The rate limiter is in memory, behind the `RateLimiter` interface. Swap it for Redis when you scale out.
  - The mail queue retries in-process; mail still queued at shutdown is lost. Use a job queue if that matters.
  - The in-process scheduler should run on one instance only, or use the cron route.
- Back up Postgres. Votes and the audit log are the record of each election.
