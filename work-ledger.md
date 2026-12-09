# Implementation ledger

2026-12-08 User approved design and asked to build complete demo. Native inline implementation; one independent final review.
Isolation: no parent Git repository; new independent repository in outputs/procureflow. No worktree creation necessary.
Pre-flight: request DTO and roles shared; authorization kept on server; session workspace/actor must never come from client-supplied IDs.
Ruling: add project-local embedded PostgreSQL for local execution because machine has no PostgreSQL/Docker; standard PostgreSQL DATABASE_URL and Docker deployment remain supported. Cost: native development binary download and storage; not a substitute database.

Task 1: Rules RED→GREEN: 6 missing-behavior failures observed, then all 22 unit cases passed. Native PostgreSQL locale C selected after invalid inherited locale reproduction.
Task 2: HTTP integration RED→GREEN: 17 missing-endpoint failures observed, then all 18 real PostgreSQL cases passed, including concurrent requests and trigger-forced rollback.
Ruling: workspace-row write lock coordinates idempotency, reset and capacity while expectedVersion enforces optimistic edits. Cost: serial writes per visitor; documented for this small demo.
Task 3: initial UI acceptance failed on absent UI; main desktop/mobile workflow and rejection/copy then passed. Navigation accessible name corrected after search/reset scenario exposed count appended to button name.
Ruling: developer-only rate-limit environment overrides allow repeatable isolated browser tests; production defaults stay fixed. Cost: dev configuration differs only in rate thresholds, which also have API tests.

Final review: independent reviewer identified three Important issues.
Final: fixed draft status-filter privacy — explicit Approver/Viewer DRAFT query regression failed with exposed records, then passed after combining authorization and filter predicates with AND.
Final: fixed stale UI responses — controlled delayed-detail browser regression failed, then passed after view/load generations and mutation context guards.
Final: fixed reset/create retry race — unknown-result retry and stale command regressions failed, then passed with database-checked workspace generation; additional deterministic queued-reset/create race passes.
Final verification: npm run check passed 44/44 tests, type/lint and production build. npm run test:e2e passed 8/8 desktop/mobile scenarios.
Review limits: Docker execution and public proxy deployment remain unverified; no remote publishing requested. No minor findings deferred.
Production verification: npm run smoke:production PASS — compiled assets and server completed create/submit/approve/receive with integer money and four audit events.
Ruling: Docker and public infrastructure were not available/part of local demo execution; included configuration is explicitly marked unexecuted. Cost: container/proxy issues require verification before public hosting.

## Public deployment preparation

2026-12-08 User explicitly requested a public GitHub repository and online demo. Created https://github.com/gegyl/procureflow and pushed reviewed source; first hosted CI run passed. No commercial files or credentials were published.
Ruling: Sites cannot run the unchanged Express/TCP-PostgreSQL application, so use Render Node + dedicated Neon PostgreSQL. Cost: provider connections required; free web service can cold-start. No paid resources provisioned.
Runtime configuration tests RED→GREEN for assigned HTTPS origin, secure cookies, bounded proxy trust and invalid ports. Expired sandbox cleanup regression RED→GREEN after replacing minute polling with creation-time cleanup to permit database idle suspension.
Render Blueprint, direct migration URL and account-connection-dependent deployment steps prepared; public online endpoint not yet created.

Deployment review: changed continuous host/container health probes to process-only /health; /ready stays an explicit acceptance endpoint. Frequent provider database probes would otherwise defeat Neon idle suspension.

## Hosted acceptance fixes

The dedicated cloud database and web service were provisioned on Free plans after workspace confirmation. The first database-ready probe failed because an already pooled connection hostname had received a duplicate suffix; normalized direct and pooled connections were checked independently using SELECT 1 before updating private host configuration.
Hosted browser acceptance exposed a role-switch response being discarded after navigation. A delayed-response browser regression failed first; session-scoped mutation epochs then fixed role switching and reset without weakening view-scoped request response guards. All52 rule/API/config tests and all10 desktop/mobile scenarios passed. Browser suites no longer silently reuse arbitrary preview servers with different quotas.

## Public demo accepted

The user confirmed the Render workspace. A dedicated Neon Free PostgreSQL18 project and Render Free Node service were created. Initial readiness failed because an already-pooled hostname received a duplicated suffix; direct and pooled URLs were normalized against endpoint metadata, independently verified via pg SELECT1, and saved privately to Render. The resulting deployment is live. Real public desktop/mobile acceptance passed all documented scenarios. No credentials were written to the repository. Current service uses TCP health probes and commit-triggered deployment; the Blueprint remains a reproducible template.
