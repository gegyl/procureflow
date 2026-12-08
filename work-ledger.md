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
