# Engineering decisions

## A monolith with explicit service boundaries

One Node deployment and PostgreSQL keep the project reproducible and leave fewer infrastructure concerns between a reviewer and the workflow. Business rules and persistence are separate from route handlers. A queue and microservices would add cost without improving this first workflow.

## Integer money

The API accepts a decimal string with at most two fractional digits, then constructs integer cents from its whole and fractional parts. Quantities must be integers. The server recomputes the total. It rejects zero/negative prices, exponent notation, more than 20 items and totals above $999,999.99. USD, tax-free amounts and full receipt are explicit first-version constraints.

## State machine and role checks

`DRAFT → SUBMITTED → APPROVED → RECEIVED` and `SUBMITTED → REJECTED`. Terminal records cannot be reopened; copying preserves the old record and creates a new draft. Drafts stay private. Approvers cannot edit items or approve their own request. Browser buttons help the user, but every rule is enforced in the API.

## Optimistic versions with a conservative write lock

Clients submit `expectedVersion`. A conditional database update succeeds only for that version and source state. The same short transaction holds a workspace-row lock so reset, the 100-request capacity and idempotency record allocation cannot race. This favors a small, reviewable demo over maximum intra-workspace write throughput. It is not marketed as a high-scale procurement service.

## Replay-safe commands

Creation, copy and transitions require an idempotency key scoped by workspace, actor and operation. Its fingerprint uses normalized validated input and the resource ID. A stored response shares the transaction with the business change and event. Concurrent duplicate calls create one effect. Reusing the key for different input is rejected. Records expire after 24 hours; the state machine still prevents repeated decisions afterward. Draft updates rely on the version token.

## Isolated demo sessions

A visitor gets random members and records in a private workspace, identified by a random opaque HttpOnly cookie. Only its hash is stored. The server maps the three fixed demo role choices to members in this workspace. This avoids shared public write accounts and accidental interference between reviewers. It is a role simulation, not credential verification. Real account registration and enterprise SSO are intentionally future work.

## Failure boundaries

If an activity insert fails, the request update and replay result roll back. A stale decision returns 409. Network uncertainty leaves the client action's idempotency key available for retry. Origin and CSRF checks guard mutations. Errors include a request ID and actionable message without database details. An expired session returns the user to the demo start screen.

## Local PostgreSQL convenience

The development machine has no system PostgreSQL or Docker, so the dev/test launcher uses the `embedded-postgres` wrapper around actual PostgreSQL binaries. Its version contains a beta suffix; this wrapper is development tooling and is not shipped in the production runtime. Production and Compose use ordinary PostgreSQL. The Prisma CLI's `effect` dependency is pinned to a compatible patched 3.x version via an npm override; update it with its advisory and compatibility in view.

## Reset and stale browser work

Reset increments a persisted workspace generation under the write lock. Business commands and demo mutations must carry their prepared generation; an old command waiting behind reset returns `WORKSPACE_RESET` instead of recreating data. Browser view/load generations independently prevent delayed prior-route or prior-role responses from replacing the active view. The integration suite includes a deterministic queued-reset/create race observed through PostgreSQL lock waits.
