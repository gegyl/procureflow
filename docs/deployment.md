# Deploy the public demonstration

Source repository: https://github.com/gegyl/procureflow

**Live demo: [https://procureflow-k466.onrender.com](https://procureflow-k466.onrender.com)**

The public demo runs on a Render Free Node web service in Virginia and a dedicated Neon Free PostgreSQL 18 project in AWS US East. It was provisioned through the connected provider tools and verified using real desktop and mobile browsers.

## Prepared deployment

The tracked `render.yaml` is a reproducible Blueprint template for a single free web service. The current service was created directly through the Render tools using the same build/start commands and environment keys; it is not a Blueprint-managed resource. It builds the client/server, generates Prisma, applies migrations and starts the compiled app. The current service was created from a public Git URL; GitHub CI checks run separately and updates are deployed explicitly. Provider metadata may still label auto-deploy as enabled. The Blueprint template offers checks-pass deployment when adopted in the future. The current service uses Render's default TCP health probes, which do not query PostgreSQL. The Blueprint template uses `/health`; `/ready` is reserved for explicit database-connectivity acceptance checks. Render supplies `RENDER_EXTERNAL_URL`, which becomes the canonical Origin unless `APP_ORIGIN` is explicitly set.

[Create the Render Blueprint](https://render.com/deploy?repo=https%3A%2F%2Fgithub.com%2Fgegyl%2Fprocureflow)

The Free service uses migrations at build time because paid pre-deploy commands are unavailable on that tier. The current migrations are additive. Future incompatible schema changes require a planned expand/contract migration, not a blind rollback of application code.

## Dedicated Neon database

The connected deployment uses its own `procureflow-demo` project and `procureflow` database. Do not create a duplicate database when maintaining this deployment. Pooled and direct connection strings were independently verified before acceptance. Use the endpoint metadata to distinguish the two hostnames; a returned connection string may already be pooled, so never append a second `-pooler` suffix.

For a separate deployment:

Create a new Free project named `procureflow-demo`, preferably in AWS US East to match Render Virginia. Do not reuse commercial project databases. Use database `procureflow`, a dedicated database role and TLS-enabled connections. Set these **secret** Render environment values through the provider tools or dashboard:

- `DATABASE_URL`: Neon pooled PostgreSQL connection URL for application traffic.
- `DIRECT_URL`: Neon direct PostgreSQL connection URL for Prisma migrations.

Never put either connection string into Git, screenshots, issue comments or this document. Creating the service may trigger a build; configure both variables before verifying that build. Neon credentials are created and managed by the connected provider, not copied from another project.

## Runtime configuration

| Variable           | Value                                             |
| ------------------ | ------------------------------------------------- |
| `NODE_ENV`         | `production`                                      |
| `NODE_VERSION`     | `24`                                              |
| `DEMO_MODE`        | `true`                                            |
| `TRUST_PROXY_HOPS` | `1` for Render's direct web-service ingress       |
| `APP_ORIGIN`       | Optional; defaults to Render's assigned HTTPS URL |
| `PORT`             | Supplied by Render                                |

The proxy count is bounded to 0–3 and defaults to no trusted proxy outside this deployment. The rightmost trusted forwarded hop supplies the client IP; adding arbitrary leftmost forwarded addresses must not evade quotas. If another proxy/CDN is introduced, verify the topology before changing this setting. Public origins require HTTPS, with no path or credentials. Session cookies are Secure for HTTPS.

Expired workspace cleanup runs when a new sandbox is created. There is no background database poll keeping Neon awake. Expired sessions remain inaccessible even when nobody is visiting; physical deletion occurs on a later new-demo request.

## Acceptance before sharing

1. The actual HTTPS root, `/health` and `/ready` return success.
2. A new browser can create its sandbox without signing in.
3. Requester creates/submits; Approver approves; Requester confirms receipt.
4. A second independent browser cannot access the first browser's records.
5. Viewer and filtered Draft queries do not expose drafts or allow writes.
6. Reset preserves other visitors and rejects old prepared commands.
7. Cookies have the expected security flags and Origin/CSRF checks work.
8. Public GitHub Actions is green for the deployed commit.
9. Set the verified demo URL in the GitHub repository website field and README only after the deployed build is accepted.

## Free-tier limits

Render Free can sleep when idle and need time to start on the next visit. Neon Free has compute, storage and transfer allowances. No paid upgrade or ongoing paid resource has been authorized for this deployment. If a provider requires a paid plan or billing setup, stop before accepting charges.

Provider references: [Render Free](https://render.com/docs/free), [Blueprint specification](https://render.com/docs/blueprint-spec), [Default environment variables](https://render.com/docs/environment-variables), [Neon pricing](https://neon.com/pricing).

## Verified public acceptance

- /health returns 200
- /ready returns 200
- Desktop create-submit-approve-receive, exact $0.30 total and four events persist after reload
- HTTPS cookie: HttpOnly, Secure, SameSite=Lax
- Rejection feedback and copy into a new draft work online
- Viewer sees no private drafts, including explicit DRAFT filter, and API denies writes
- Second browser workspace is isolated; mobile layout has no horizontal overflow
- Reset invalidates old resources and leaves the second visitor session intact
- No uncaught JavaScript errors in either browser

The dedicated application and database remain on Free plans. No commercial records are present. The online workflow uses fictional purchases, and expired visitor workspaces are cleaned on demand.
