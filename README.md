# ProcureFlow

[![Verify application](https://github.com/gegyl/procureflow/actions/workflows/ci.yml/badge.svg)](https://github.com/gegyl/procureflow/actions/workflows/ci.yml)

A procurement workflow that makes every request, decision and receipt traceable.

**Portfolio project · Fictional data · No commercial source code or business records**

### [Open the live demo](https://procureflow-k466.onrender.com)

No sign-up required. Each browser gets a separate demo workspace. Free hosting may take a moment to wake after inactivity.

![ProcureFlow workspace](docs/media/overview.png)

[Watch the 20-second workflow](docs/media/walkthrough.mp4) · [Mobile view](docs/media/mobile.png)

## Try the complete workflow

Open [the live demo](https://procureflow-k466.onrender.com) and click **Start demo**.

1. **Alice / Requester:** create a purchase request, add line items, save the draft and submit it.
2. **Bob / Approver:** choose Approver in **View as**, then approve or reject the submitted request.
3. **Alice / Requester:** switch back and confirm all items were received. Rejected and completed requests can be copied into a new draft.
4. **Carol / Viewer:** inspect requests and activity without permission to change business records.

Each browser receives an isolated, server-persisted demo workspace. Refreshing keeps its state. **Reset demo** resets only that workspace. Sessions expire after 24 hours. Role switching is deliberately a demo capability, not password authentication, SSO or proof of production identity security.

The public application runs on Render Free with a dedicated Neon Free PostgreSQL database. [Deployment notes](docs/deployment.md) describe the current setup and free-tier limits. The live deployment has been exercised in desktop and mobile Chromium, including purchase completion, rejection/copy, server-side authorization, persistence, visitor isolation, reset and secure session cookies.

## What to review

| Engineering concern  | Implementation                                                          | Evidence                                                                                                      |
| -------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Authorization        | Server-derived actor and workspace, private drafts, role/state checks   | [Request rules](server/src/modules/requests/rules.ts), [API integration tests](tests/integration/api.test.ts) |
| Consistent changes   | Request, items, activity and idempotency results share transactions     | [Request service](server/src/modules/requests/service.ts)                                                     |
| Concurrent decisions | Expected-version condition, one successful transition                   | Racing approve/reject integration scenario                                                                    |
| Safe retries         | Actor/operation-scoped key, request fingerprint, stored response        | Concurrent same-key, changed input and repeated approval scenarios                                            |
| Money precision      | Validated decimal strings converted to integer cents                    | [Rule tests](tests/rules.test.ts), including $0.10 × 3 = 30 cents                                             |
| Visitor isolation    | Random session tokens, per-browser workspace, server-side actor mapping | Cross-workspace, reset, CSRF and expiry scenarios                                                             |

Architecture: **React + TypeScript + Express + PostgreSQL + Prisma**. The browser and API share one origin. Validation types are shared; authorization stays on the server. No queue, microservices or external integration is necessary for the core workflow.

- [Architecture and data relationships](docs/architecture.md)
- [Design decisions and limitations](docs/decisions.md)
- [Three-minute walkthrough](docs/demo.md)
- [API examples](docs/api.md)

## Run locally

```bash
npm ci
npm run db:generate
npm run dev
```

Open **http://localhost:4317** and click **Start demo**. No account, API key or Docker is required for this local path. The development command initializes a real, project-local PostgreSQL cluster, applies migrations and serves the app. It stores data under `.data/dev` and binds to loopback. On the first install, the platform-specific `embedded-postgres` package downloads native PostgreSQL binaries. If npm blocks its symlink install script, this development launcher rehydrates the package’s symlinks automatically.

Requirements: Node.js 24 LTS, npm and a supported macOS/Linux/Windows platform. The repository has been exercised on macOS ARM64. Do not run the native PostgreSQL launcher as root. Set `DATABASE_URL` to use an existing PostgreSQL instance instead. The launcher does not require or install a system service.

## Verification

```bash
npm run typecheck
npm run lint
npm test
npm run build

# One-time browser installation, within the project:
PLAYWRIGHT_BROWSERS_PATH=.data/browsers npx playwright install chromium
npm run test:e2e

# Verify the compiled production server against a separate local database:
npm run smoke:production
```

`npm test` runs unit rules and HTTP integration tests against real PostgreSQL. Integration tests use a distinct `.data/test` cluster on port 55439, never the development database. They use independent HTTP requests/connections to exercise contention and a database trigger to force an activity-write failure and verify rollback. A local test process needs permission to create loopback sockets and PostgreSQL shared memory.

The checked local revision passes 52 rule/API/configuration tests and ten browser scenarios. Production-built assets and the compiled API are also exercised by `smoke:production`. The first public GitHub Actions run passed; subsequent changes are checked on each push.

Playwright covers complete workflows at 1440×1000 and 390×844, search, refresh persistence, role changes and reset. It records videos and screenshots in ignored `test-results/`. The current toolchain emits non-failing upstream warnings about Prisma/pg query queuing and Zod/Rollup annotations; their covered operations and build still pass. These tests prove the covered scenarios, not production readiness or universal device support. GitHub Actions runs type checking, lint, database tests, a production build and browser scenarios.

## Run with Docker

```bash
docker compose up --build
```

Open http://localhost:4317. Compose runs PostgreSQL 18, a one-shot migration service and the production-built app. The sample database password is for this local demonstration only. Data persists in a Docker volume. Docker configuration is supplied; the current development machine does not have Docker, so this path has not been executed here.

## Deploy to your own infrastructure

Build the runtime Docker target. Run `npm run db:migrate` from the build/migration target against the chosen database before starting the runtime. Set:

| Variable       | Meaning                                                             |
| -------------- | ------------------------------------------------------------------- |
| `DATABASE_URL` | PostgreSQL connection URL, supplied privately                       |
| `APP_ORIGIN`   | Exact browser origin; HTTPS for a public deployment                 |
| `PORT`         | Application port; default 4317                                      |
| `NODE_ENV`     | `production` for the compiled server                                |
| `DEMO_MODE`    | `true` for this demo; `false` disables demo creation/role switching |

The runtime serves built files and `/api/v1`. `/health` checks the process; `/ready` checks database connectivity. The production app binds to all interfaces for container hosting. Public HTTPS origins issue Secure, HttpOnly, SameSite=Lax session cookies. All writes require the configured Origin, session CSRF token and current workspace generation. A reset increments that generation so commands prepared before reset cannot repopulate the workspace. Reverse-proxy IP headers are not trusted by default. The supplied Render deployment explicitly sets `TRUST_PROXY_HOPS=1` for its ingress; verify the topology before adding another proxy. Otherwise sandbox creation limits may be shared by visitors.

Default limits: five new workspaces/IP/hour, 30 writes/session/minute and 100 requests/workspace. The first two are process-local and reset on restart; this is intended as a single-instance portfolio demo. Workspaces expire after 24 hours and on-demand cleanup removes expired data when a new demo is created. No background database polling prevents idle suspension. Health endpoints do not reveal connection strings. Request logs contain correlation IDs and status, never session cookies or database credentials.

## Scope and honest limitations

Single-stage approvals, full receipt, USD integer quantities and one simulated organization per visitor. There are no actual orders, payments, emails, uploads or AI calls. The activity history is application-level append-only data, not a tamper-proof compliance ledger. A short workspace-level write lock simplifies quota checks, reset and idempotency; this version is not optimized for high-volume concurrent writes within one workspace. No scale, availability or performance claims are made without measurement.

## Development process and AI assistance

This project was built with AI assistance for implementation, tests, documentation and review. The repository includes executable evidence and explicit design trade-offs rather than claims of entirely unaided development. Anyone presenting it should be able to explain its authorization, state transitions, transactions and retry behavior, reproduce its tests and make changes to the core flow.

All company names, members and purchase records are fictional. MIT license applies to the new project code; see [LICENSE](LICENSE).
