# Architecture

ProcureFlow is a same-origin modular monolith. The application server serves the production React build and an Express API. PostgreSQL is the source of truth; local storage is not used for business records.

```mermaid
flowchart LR
  Browser[React browser] -->|Cookie and CSRF token| API[Express API]
  API --> Session[Server session and actor]
  Session --> Rules[Visibility and transition rules]
  Rules --> Service[Transactional request service]
  Service --> DB[(PostgreSQL)]
```

## Boundaries

- `shared/contracts.ts`: validated input shapes and browser DTOs. No authorization decisions.
- `server/src/modules/requests/rules.ts`: integer money parsing, resource visibility and legal transitions.
- `server/src/modules/requests/service.ts`: scoped database reads, versioned writes, transactions and idempotency.
- `server/src/modules/demo/service.ts`: random demo sessions, member simulation, seeds and reset.
- `server/src/app.ts`: HTTP schemas, Origin/CSRF checks, limits, error responses and correlation IDs.
- `client/src/pages`: overview, form, detail and welcome experience. Reusable table, badges and native dialog live in `components`.

## Data relationships

```mermaid
erDiagram
  Workspace ||--o{ Member : contains
  Workspace ||--o{ Session : owns
  Workspace ||--o{ PurchaseRequest : scopes
  Workspace ||--o{ IdempotencyRecord : scopes
  Member ||--o{ Session : acts_as
  Member ||--o{ PurchaseRequest : requests
  PurchaseRequest ||--o{ RequestItem : contains
  PurchaseRequest ||--o{ ActivityEvent : records
  Member ||--o{ ActivityEvent : performs
```

Member/request and member/event relationships include workspace identity in foreign keys. Every resource query also includes the actor's server-derived workspace and visibility constraints. An inaccessible resource returns 404. Operations forbidden on an accessible resource return 403.

## Write transaction

1. Check HTTP session, Origin, CSRF and input schema.
2. Check operation privileges. Begin transaction and acquire a short workspace-row lock.
3. Check workspace validity, resource visibility and a scoped idempotency record.
4. For a new command, verify state and expected version, conditionally update and append activity.
5. Save the result for safe replay and commit all changes together.

A same-key/same-input replay returns the saved result even if the request has advanced. A changed payload, including a different resource ID, is a conflict. Replays still require the same authorized actor and visible resource. A subsequent GET returns the current state. Reset holds the same workspace lock, removes old requests and replay records, then increments a workspace generation and seeds fresh IDs atomically. Each mutation carries its prepared generation; the transaction checks it under the same lock and rejects stale creates as well as old-resource commands.

The request version protects against a stale UI; the workspace lock protects reset, number allocation, capacity and concurrent key creation. A lock is intentionally scoped to one visitor, not the entire database. A higher-throughput service should replace this coarse lock with operation-level locking, database sequences and narrower contention boundaries.

## Runtime

Development starts a real native PostgreSQL cluster inside `.data/dev`; integration tests use `.data/test`. Production uses an externally supplied PostgreSQL URL. Migration SQL is committed under `prisma/migrations`. The application deletes expired workspaces and their related records when a new sandbox is created, allowing the hosted database to sleep between visits. Its role simulator is intentionally unsuitable as a production identity provider.

## Browser response ordering

Navigation, actor changes and reset invalidate the current view generation. Each read also has a load generation. A response can update records, errors or loading state only if both still match; mutation results have the same current-view guard. Role-scoped caches are cleared when accepting a new session. A controlled Playwright test delays an older detail response until after a new request is visible and proves it cannot replace that view.
