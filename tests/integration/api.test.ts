import { beforeAll, afterAll, describe, it, expect } from "vitest";
import supertest from "supertest";
import { startDatabase, migrate } from "../../scripts/database.js";
import { createDatabase, type Database } from "../../server/src/db.js";
import { createApp } from "../../server/src/app.js";
import { randomUUID } from "node:crypto";
const origin = "http://localhost:4317";
let database: Database;
let stop: () => Promise<void>;
let app: ReturnType<typeof createApp>;
beforeAll(async () => {
  const pg = await startDatabase("test");
  stop = pg.stop;
  migrate(pg.url);
  database = createDatabase(pg.url);
  app = createApp(database, {
    origin,
    demoMode: true,
    startLimit: 1000,
    writeLimit: 1000,
  });
});
afterAll(async () => {
  await database?.$disconnect();
  await stop?.();
});
const input = {
  title: "New team supplies",
  purpose: "Equip two new colleagues",
  supplier: "Northstar Office",
  items: [{ name: "Notebook", quantity: 3, unitPrice: "0.10" }],
};
async function browser(target = app) {
  const agent = supertest.agent(target);
  const start = await agent
    .post("/api/v1/demo/start")
    .set("Origin", origin)
    .expect(201);
  return {
    agent,
    session: start.body,
    write: (
      path: string,
      body: Record<string, unknown> = {},
      key = randomUUID(),
    ) =>
      agent
        .post(`/api/v1${path}`)
        .set("Origin", origin)
        .set("X-CSRF-Token", start.body.csrfToken)
        .set("X-Workspace-Generation", String(start.body.generation ?? 1))
        .set("Idempotency-Key", key)
        .send(body),
  };
}
async function draft(b: Awaited<ReturnType<typeof browser>>) {
  return (await b.write("/requests", input).expect(201)).body;
}
async function submitted(b: Awaited<ReturnType<typeof browser>>) {
  const d = await draft(b);
  return (
    await b
      .write(`/requests/${d.id}/submit`, { expectedVersion: d.version })
      .expect(200)
  ).body;
}
describe("persistent workflow API", () => {
  it("completes create, submit, approve and receive with an audit trail", async () => {
    const b = await browser();
    const d = await draft(b);
    expect(d.totalCents).toBe(30);
    expect(d.status).toBe("DRAFT");
    const s = (
      await b
        .write(`/requests/${d.id}/submit`, { expectedVersion: 1 })
        .expect(200)
    ).body;
    await b.write("/demo/actor", { role: "APPROVER" }).expect(200);
    const a = (
      await b
        .write(`/requests/${d.id}/approve`, { expectedVersion: s.version })
        .expect(200)
    ).body;
    await b.write("/demo/actor", { role: "REQUESTER" }).expect(200);
    const r = (
      await b
        .write(`/requests/${d.id}/receive`, { expectedVersion: a.version })
        .expect(200)
    ).body;
    expect(r.status).toBe("RECEIVED");
    expect(r.events.map((e: any) => e.action)).toEqual([
      "created",
      "submitted",
      "approved",
      "received",
    ]);
    expect(
      (await b.agent.get(`/api/v1/requests/${d.id}`).expect(200)).body.version,
    ).toBe(4);
  });
  it("records rejection reason and copies a terminal request into a fresh draft", async () => {
    const b = await browser();
    const s = await submitted(b);
    await b.write("/demo/actor", { role: "APPROVER" });
    await b
      .write(`/requests/${s.id}/reject`, {
        expectedVersion: s.version,
        reason: "Please choose reusable supplies.",
      })
      .expect(200);
    await b.write("/demo/actor", { role: "REQUESTER" });
    const copy = (await b.write(`/requests/${s.id}/copy`).expect(201)).body;
    expect(copy.id).not.toBe(s.id);
    expect(copy.status).toBe("DRAFT");
    expect(copy.copiedFromId).toBe(s.id);
    expect(copy.items[0].unitPriceCents).toBe(10);
  });
  it("requires complete data on submit and rejects forged write fields", async () => {
    const b = await browser();
    const d = (await b.write("/requests", { title: "Incomplete" }).expect(201))
      .body;
    await b
      .write(`/requests/${d.id}/submit`, { expectedVersion: 1 })
      .expect(422);
    await b
      .write("/requests", { ...input, totalCents: 1, workspaceId: "forged" })
      .expect(422);
    await b
      .write("/requests", {
        ...input,
        items: [{ name: "Bad", quantity: 1.5, unitPrice: "1.00" }],
      })
      .expect(422);
  });
  it("denies viewer writes and hides all drafts from approvers/viewers", async () => {
    const b = await browser();
    const d = await draft(b);
    await b.write("/demo/actor", { role: "APPROVER" });
    await b.agent.get(`/api/v1/requests/${d.id}`).expect(404);
    await b.write("/demo/actor", { role: "VIEWER" });
    await b.write("/requests", input).expect(403);
    await b.agent.get(`/api/v1/requests/${d.id}`).expect(404);
    const list = (await b.agent.get("/api/v1/requests")).body;
    expect(list.requests.some((r: any) => r.status === "DRAFT")).toBe(false);
  });
  it("never exposes drafts when a non-requester explicitly filters by DRAFT", async () => {
    const b = await browser();
    await draft(b);
    for (const role of ["APPROVER", "VIEWER"]) {
      await b.write("/demo/actor", { role }).expect(200);
      const result = (
        await b.agent.get("/api/v1/requests?status=DRAFT").expect(200)
      ).body;
      expect(result.requests).toEqual([]);
      expect(result.total).toBe(0);
      expect(result.counts.DRAFT).toBe(0);
    }
  });
  it("denies requester approvals and another workspace access", async () => {
    const b = await browser(),
      other = await browser();
    const s = await submitted(b);
    await b
      .write(`/requests/${s.id}/approve`, { expectedVersion: s.version })
      .expect(403);
    await other.agent.get(`/api/v1/requests/${s.id}`).expect(404);
    await other
      .write(`/requests/${s.id}/submit`, { expectedVersion: 2 })
      .expect(404);
  });
  it("blocks self approval even for an approver", async () => {
    const b = await browser();
    const s = await submitted(b);
    const bob = await database.member.findFirstOrThrow({
      where: { workspaceId: b.session.workspaceId, role: "APPROVER" },
    });
    await database.purchaseRequest.update({
      where: { id: s.id },
      data: { requesterId: bob.id },
    });
    await b.write("/demo/actor", { role: "APPROVER" });
    await b
      .write(`/requests/${s.id}/approve`, { expectedVersion: s.version })
      .expect(403);
  });
  it("uses conditional versions so racing different decisions commit only once", async () => {
    const b = await browser();
    const s = await submitted(b);
    await b.write("/demo/actor", { role: "APPROVER" });
    const results = await Promise.all([
      b.write(`/requests/${s.id}/approve`, { expectedVersion: 2 }),
      b.write(`/requests/${s.id}/reject`, {
        expectedVersion: 2,
        reason: "Budget",
      }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(
      await database.activityEvent.count({
        where: { requestId: s.id, action: { in: ["approved", "rejected"] } },
      }),
    ).toBe(1);
  });
  it("replays a same-key command once, including simultaneous duplicates", async () => {
    const b = await browser();
    const key = randomUUID();
    const results = await Promise.all([
      b.write("/requests", input, key),
      b.write("/requests", input, key),
    ]);
    expect(results.map((r) => r.status)).toEqual([201, 201]);
    expect(results[0].body.id).toBe(results[1].body.id);
    expect(
      await database.activityEvent.count({
        where: { requestId: results[0].body.id, action: "created" },
      }),
    ).toBe(1);
    await b
      .write("/requests", { ...input, title: "Different" }, key)
      .expect(409);
  });
  it("replays an approval without producing a second activity event", async () => {
    const b = await browser();
    const s = await submitted(b);
    await b.write("/demo/actor", { role: "APPROVER" });
    const key = randomUUID();
    const first = await b
      .write(`/requests/${s.id}/approve`, { expectedVersion: 2 }, key)
      .expect(200);
    const retry = await b
      .write(`/requests/${s.id}/approve`, { expectedVersion: 2 }, key)
      .expect(200);
    expect(retry.body).toEqual(first.body);
    expect(
      await database.activityEvent.count({
        where: { requestId: s.id, action: "approved" },
      }),
    ).toBe(1);
  });
  it("rolls back status changes if inserting an audit event fails", async () => {
    const b = await browser();
    const s = await submitted(b);
    await b.write("/demo/actor", { role: "APPROVER" });
    await database.$executeRawUnsafe(
      `CREATE OR REPLACE FUNCTION fail_event_test() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."requestId" = '${s.id}' AND NEW.action = 'approved' THEN RAISE EXCEPTION 'test event failure'; END IF; RETURN NEW; END $$`,
    );
    await database.$executeRawUnsafe(
      'CREATE TRIGGER fail_event_test_trigger BEFORE INSERT ON "ActivityEvent" FOR EACH ROW EXECUTE FUNCTION fail_event_test()',
    );
    try {
      await b
        .write(`/requests/${s.id}/approve`, { expectedVersion: 2 })
        .expect(500);
      expect(
        (
          await database.purchaseRequest.findUniqueOrThrow({
            where: { id: s.id },
          })
        ).status,
      ).toBe("SUBMITTED");
      expect(
        await database.activityEvent.count({ where: { requestId: s.id } }),
      ).toBe(2);
    } finally {
      await database.$executeRawUnsafe(
        'DROP TRIGGER fail_event_test_trigger ON "ActivityEvent"',
      );
      await database.$executeRawUnsafe("DROP FUNCTION fail_event_test()");
    }
  });
  it("rejects stale draft updates without losing newer changes", async () => {
    const b = await browser();
    const d = await draft(b);
    const update = (title: string) =>
      b.agent
        .patch(`/api/v1/requests/${d.id}`)
        .set("Origin", origin)
        .set("X-CSRF-Token", b.session.csrfToken)
        .set("X-Workspace-Generation", String(b.session.generation ?? 1))
        .send({ ...input, title, expectedVersion: 1 });
    await update("Newer title").expect(200);
    await update("Stale title").expect(409);
    expect((await b.agent.get(`/api/v1/requests/${d.id}`)).body.title).toBe(
      "Newer title",
    );
  });
  it("requires CSRF, origin and server-scoped role choices", async () => {
    const b = await browser();
    await b.agent
      .post("/api/v1/requests")
      .set("Origin", origin)
      .send(input)
      .expect(403);
    await b.agent
      .post("/api/v1/requests")
      .set("Origin", "https://evil.example")
      .set("X-CSRF-Token", b.session.csrfToken)
      .set("X-Workspace-Generation", String(b.session.generation ?? 1))
      .send(input)
      .expect(403);
    await b.write("/demo/actor", { role: "ADMIN" }).expect(422);
    await b
      .write("/demo/actor", { role: "APPROVER", actorId: "outside" })
      .expect(422);
    await supertest(app)
      .get("/api/v1/session")
      .set("Cookie", "pf_session=forged")
      .expect(401);
  });
  it("expires sessions and allows a fresh demo to recover", async () => {
    const b = await browser();
    await database.session.updateMany({
      where: { workspaceId: b.session.workspaceId },
      data: { expiresAt: new Date(0) },
    });
    await b.agent.get("/api/v1/session").expect(401);
    await b.agent.post("/api/v1/demo/start").set("Origin", origin).expect(201);
  });
  it("resets only this workspace and makes old request links invalid", async () => {
    const a = await browser(),
      b = await browser();
    const d = await draft(a),
      other = await draft(b);
    await a.write("/demo/reset").expect(200);
    await a.agent.get(`/api/v1/requests/${d.id}`).expect(404);
    await b.agent.get(`/api/v1/requests/${other.id}`).expect(200);
    await a
      .write(`/requests/${d.id}/submit`, { expectedVersion: 1 })
      .expect(409);
  });
  it("rejects an unknown-result create retry after resetting the workspace", async () => {
    const b = await browser();
    const key = randomUUID();
    const old = (await b.write("/requests", input, key).expect(201)).body;
    const reset = (await b.write("/demo/reset").expect(200)).body;
    expect(reset.generation).toBe(2);
    await b.write("/requests", input, key).expect(409);
    expect(
      await database.purchaseRequest.count({
        where: { workspaceId: b.session.workspaceId, title: input.title },
      }),
    ).toBe(0);
    await b.agent.get(`/api/v1/requests/${old.id}`).expect(404);
  });
  it("rejects a stale create at the database lock boundary after reset", async () => {
    const b = await browser();
    const before = await database.member.findFirstOrThrow({
      where: { workspaceId: b.session.workspaceId, role: "REQUESTER" },
    });
    await b.write("/demo/reset").expect(200);
    const { RequestService } =
      await import("../../server/src/modules/requests/service.js");
    const service = new RequestService(database);
    await expect(
      service.create(
        { ...before, role: "REQUESTER", generation: 1 },
        input,
        randomUUID(),
      ),
    ).rejects.toMatchObject({ status: 409, code: "WORKSPACE_RESET" });
  });
  it("does not accept a create queued behind a workspace reset", async () => {
    const b = await browser();
    const member = await database.member.findFirstOrThrow({
      where: { workspaceId: b.session.workspaceId, role: "REQUESTER" },
    });
    const stored = await database.session.findFirstOrThrow({
      where: { workspaceId: b.session.workspaceId },
    });
    const actor = { ...member, role: "REQUESTER" as const, generation: 1 };
    const { resetDemo } =
      await import("../../server/src/modules/demo/service.js");
    const { RequestService } =
      await import("../../server/src/modules/requests/service.js");
    let release!: () => void;
    let locked!: () => void;
    const ready = new Promise<void>((r) => {
      locked = r;
    });
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const blocker = database.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Workspace" WHERE id=${actor.workspaceId} FOR UPDATE`;
        locked();
        await gate;
      },
      { timeout: 10000 },
    );
    await ready;
    const waitForLocks = async (n: number) => {
      for (let tries = 0; tries < 200; tries++) {
        const rows = await database.$queryRaw<
          { n: number }[]
        >`SELECT count(*)::int AS n FROM pg_stat_activity WHERE wait_event_type='Lock' AND query LIKE '%SELECT "expiresAt", generation FROM "Workspace"%'`;
        if (rows[0].n >= n) return;
        await new Promise((r) => setTimeout(r, 5));
      }
      throw new Error("Expected PostgreSQL row lock wait was not observed.");
    };
    try {
      const reset = resetDemo(database, { ...stored, actor });
      await waitForLocks(1);
      const create = new RequestService(database)
        .create(actor, input, randomUUID())
        .then(
          (value) => ({ value }),
          (error) => ({ error }),
        );
      await waitForLocks(2);
      release();
      await blocker;
      await reset;
      expect(await create).toMatchObject({
        error: { status: 409, code: "WORKSPACE_RESET" },
      });
      expect(
        await database.purchaseRequest.count({
          where: { workspaceId: actor.workspaceId, title: input.title },
        }),
      ).toBe(0);
    } finally {
      release();
      await blocker;
    }
  });
  it("searches and paginates visible requests with status counts", async () => {
    const b = await browser();
    await draft(b);
    const list = (
      await b.agent
        .get("/api/v1/requests?q=New%20team&status=DRAFT&page=1")
        .expect(200)
    ).body;
    expect(list.total).toBe(1);
    expect(list.requests[0].title).toBe(input.title);
    expect(list.counts.DRAFT).toBeGreaterThanOrEqual(1);
    await b.agent.get("/api/v1/requests?page=0").expect(422);
  });
  it("limits sandbox creation and returns actionable errors", async () => {
    const limited = createApp(database, {
      origin,
      demoMode: true,
      startLimit: 1,
      writeLimit: 1000,
    });
    await browser(limited);
    const r = await supertest(limited)
      .post("/api/v1/demo/start")
      .set("Origin", origin)
      .expect(429);
    expect(r.body.code).toBe("RATE_LIMIT");
    expect(r.body.requestId).toBeTruthy();
  });
  it("separates client quotas behind one configured proxy and ignores forged leftmost hops", async () => {
    const proxied = createApp(database, {
      origin,
      demoMode: true,
      startLimit: 1,
      trustProxyHops: 1,
    });
    await supertest(proxied)
      .post("/api/v1/demo/start")
      .set("Origin", origin)
      .set("X-Forwarded-For", "203.0.113.10")
      .expect(201);
    await supertest(proxied)
      .post("/api/v1/demo/start")
      .set("Origin", origin)
      .set("X-Forwarded-For", "203.0.113.11")
      .expect(201);
    await supertest(proxied)
      .post("/api/v1/demo/start")
      .set("Origin", origin)
      .set("X-Forwarded-For", "198.51.100.99, 203.0.113.10")
      .expect(429);
  });
  it("does not allow a role switching endpoint when demo mode is disabled", async () => {
    const disabled = createApp(database, { origin, demoMode: false });
    await supertest(disabled)
      .post("/api/v1/demo/start")
      .set("Origin", origin)
      .expect(404);
  });
  it("cleans expired sandboxes on demand without polling an idle database", async () => {
    const old = await browser();
    await database.workspace.update({
      where: { id: old.session.workspaceId },
      data: { expiresAt: new Date(0) },
    });
    await browser();
    expect(
      await database.workspace.findUnique({
        where: { id: old.session.workspaceId },
      }),
    ).toBeNull();
  });
  it("keeps database health separate from process health", async () => {
    await supertest(app).get("/health").expect(200);
    await supertest(app).get("/ready").expect(200);
  });
});
