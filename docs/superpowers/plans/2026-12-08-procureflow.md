# ProcureFlow Implementation Plan

> For agentic workers: use superpowers:executing-plans to implement task-by-task. User approved implementation of the design on 2026-12-08; continue without intermediate approval gates.

**Goal:** Deliver a locally runnable complete demo and a repository ready for review.
**Architecture:** Same-origin React/Node application. PostgreSQL persistence; server-scoped demo sessions, transactional request service, optimistic updates and idempotency.
**Tech Stack:** TypeScript, React, Express, PostgreSQL, Prisma, Vitest, Playwright.
**Spec:** ../specs/2026-12-08-procureflow-design.md

## Global Constraints

- New code and fictitious data only; no commercial repository access.
- USD integer cents, quantity 1–999, price 1–999999 cents, 20 lines, total <=99999999 cents.
- Roles REQUESTER/APPROVER/VIEWER and DRAFT/SUBMITTED/APPROVED/REJECTED/RECEIVED exactly as spec.
- Separate browser workspaces; demo role switching is explicitly not enterprise identity authentication.
- No remote publishing or paid resources required for this local demonstration task.

## Review Focus

- Cross-workspace and draft visibility: own workspace only, private drafts.
- Racing decisions and retries: one state transition and one event.
- Malformed prices, quantities and amounts: integer cents without trusting totals.
- Expired/forged session and CSRF input: no mutation, clear recovery.
- Reset while an old request is being written: old links cannot corrupt new seed state.

### Task 1: Rules and database foundation

Files: shared/contracts.ts; server/src/modules/requests/rules.ts; prisma/schema.prisma; scripts/database.ts; tests/rules.test.ts.
Interfaces: parseDraft(input, complete=false) -> Draft; visible(actor, request) -> boolean; authorizeTransition(actor, request, action) -> Status.

- [x] Write behavioral tests for precision, invalid fields and state/role boundaries. Run npm run test:unit and observe missing implementation failures.
- [x] Implement schemas and pure rules; run unit tests to PASS.
- [x] Set up Prisma migration and embedded native PostgreSQL for development/tests, ordinary DATABASE_URL for deployment. Validate a migration against a fresh database.

### Task 2: Persistent API and isolated demo sessions

Files: server/src/db.ts; modules/demo/service.ts; modules/requests/service.ts; server/src/app.ts; tests/integration/api.test.ts.
Interfaces: createApp(prisma, config) -> Express; startDemo -> session cookie + csrf + actor; readSession -> workspace/actor; RequestService list/get/create/update/transition/copy.

- [x] Write API tests: full workflow, rejection/copy, viewer writes, draft visibility, isolation, version conflict, same-key replay/mismatch/concurrency, rollback, expiry, CSRF, reset and amount validation. Run integration tests against real PostgreSQL; observe failing endpoint behavior.
- [x] Implement transaction service and HTTP/session boundaries, rerun to PASS; separate connections for concurrency; force database event failure to assert rollback.
- [x] Add health/readiness, logs, capacity/rate limits and cleanup; verify relevant API tests.

### Task 3: Responsive demonstration UI

Files: client/src/{App.tsx,api.ts,styles.css}; client/index.html; tests/e2e/demo.spec.ts.
Interfaces: API DTOs from shared/contracts.ts; HTTP JSON errors include requestId.

- [x] Write browser scenarios for create/submit/approve/receive, reject/copy, viewer and mobile. Run against API-only app and observe missing UI assertion failure.
- [x] Implement overview, searchable/filterable paginated list, request form/detail/activity, demo entry and role switch/reset. Keep action idempotency keys on unknown network failures.
- [x] Verify desktop/mobile browser flows and accessible keyboard form controls; capture screenshots.

### Task 4: Reproducible delivery

Files: README.md; docs/{architecture,decisions,demo}.md; Dockerfile; compose.yaml; .github/workflows/ci.yml; LICENSE.

- [x] Document real setup/commands, demo boundaries, AI assistance and current evidence. Do not invent live URLs or metrics.
- [x] Run npm run check and npm run test:e2e. Check packaged startup and real application UI.
- [x] Fresh independent whole-project code review; fix important findings with regression tests. Record limitations; deliver local URL and source archive.

Local execution completed 2026-12-08. Public deployment and remote GitHub publication are not part of this completed local-demo milestone. Independent review fixes and verification are recorded in work-ledger.md.
