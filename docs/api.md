# API guide

All business routes use `/api/v1`, JSON, the opaque session cookie and the configured application Origin. Mutations additionally require `X-CSRF-Token` and `X-Workspace-Generation` from the session response. Reset increments the generation; refresh the session before issuing new commands after a reset. Obtain the token from `/demo/start` or `GET /session`. Business POST commands also require `Idempotency-Key`, a unique bounded string per logical command. Unknown write fields are rejected.

| Method and route                  | Behavior                                                                                 |
| --------------------------------- | ---------------------------------------------------------------------------------------- |
| `POST /demo/start`                | Create or resume a browser sandbox; response 201                                         |
| `GET /session`                    | Read current actor, expiry and CSRF token                                                |
| `POST /demo/actor`                | Choose `REQUESTER`, `APPROVER` or `VIEWER` in this demo                                  |
| `POST /demo/reset`                | Reset only the current workspace, with fresh request IDs                                 |
| `GET /requests?q=&status=&page=1` | Search visible titles, filter, paginate at 20 rows and return role-visible status counts |
| `POST /requests`                  | Create a draft; response 201                                                             |
| `GET /requests/:id`               | Read visible request, ordered items and activities                                       |
| `PATCH /requests/:id`             | Replace draft fields using `expectedVersion`                                             |
| `POST /requests/:id/submit`       | Submit a complete draft                                                                  |
| `POST /requests/:id/approve`      | Approve a different member's submitted request                                           |
| `POST /requests/:id/reject`       | Reject with a nonblank `reason`, up to 500 characters                                    |
| `POST /requests/:id/receive`      | Requester confirms full receipt                                                          |
| `POST /requests/:id/copy`         | Copy a rejected/received request to a new draft; response 201                            |

Draft payload:

```json
{
  "title": "Monitors for product team",
  "purpose": "Equip the new product team desks.",
  "supplier": "Northstar Office",
  "items": [{ "name": "27-inch monitor", "quantity": 2, "unitPrice": "249.50" }]
}
```

Transition payload: `{"expectedVersion":1}`. A rejection also includes `"reason":"Please compare another supplier."`. Copy/reset payloads are `{}`. Draft updates send all draft fields plus the version. Totals and actor/workspace identity are server controlled.

Error shape:

```json
{
  "code": "VERSION_CONFLICT",
  "message": "This request changed in another tab. Refresh to see the latest version.",
  "requestId": "a-correlation-id"
}
```

401 indicates expired/missing session; 403 forbidden operation/Origin/CSRF; 404 inaccessible/missing resource; 409 version, state, key or capacity conflict; 422 invalid input; 429 rate limit. Unknown internal errors return a generic message. Health/readiness are outside the API at `/health` and `/ready`.
