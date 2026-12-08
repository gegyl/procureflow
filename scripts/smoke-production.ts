import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { startDatabase, migrate } from "./database.js";
const database = await startDatabase("test");
const origin = "http://localhost:4318";
let server: ReturnType<typeof spawn> | undefined;
try {
  migrate(database.url);
  server = spawn(process.execPath, ["dist/server/server/src/index.js"], {
    env: {
      ...process.env,
      NODE_ENV: "production",
      DATABASE_URL: database.url,
      APP_ORIGIN: origin,
      PORT: "4318",
      DEMO_MODE: "true",
    },
    stdio: "ignore",
  });
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null)
      throw new Error("Compiled server exited before becoming ready.");
    try {
      ready = (await fetch(`${origin}/ready`)).ok;
    } catch {
      /* Wait for startup, bounded to five seconds. */
    }
    if (ready) break;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert(ready, "Compiled server must become ready.");
  const html = await (await fetch(origin)).text();
  assert(html.includes("/assets/"), "Serve production-built assets.");
  assert(!html.includes("/src/main.tsx"), "Do not serve development source.");
  const start = await fetch(`${origin}/api/v1/demo/start`, {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: "{}",
  });
  assert.equal(start.status, 201);
  const cookie = start.headers.get("set-cookie")!.split(";")[0];
  let session = await start.json();
  const post = async (path: string, body: unknown) => {
    const response = await fetch(`${origin}/api/v1${path}`, {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        Cookie: cookie,
        "X-CSRF-Token": session.csrfToken,
        "X-Workspace-Generation": String(session.generation),
        "Idempotency-Key": crypto.randomUUID(),
      },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    assert(response.ok, `${path}: ${JSON.stringify(data)}`);
    return data;
  };
  const draft = await post("/requests", {
    title: "Production build smoke test",
    purpose: "Verify the compiled workflow.",
    supplier: "Fictional Supply",
    items: [{ name: "Monitor", quantity: 2, unitPrice: "249.50" }],
  });
  let request = await post(`/requests/${draft.id}/submit`, {
    expectedVersion: draft.version,
  });
  session = await post("/demo/actor", { role: "APPROVER" });
  request = await post(`/requests/${draft.id}/approve`, {
    expectedVersion: request.version,
  });
  session = await post("/demo/actor", { role: "REQUESTER" });
  request = await post(`/requests/${draft.id}/receive`, {
    expectedVersion: request.version,
  });
  assert.equal(request.status, "RECEIVED");
  assert.equal(request.totalCents, 49900);
  assert.equal(request.events.length, 4);
  console.log(
    "Production build smoke test PASS: static assets, session, submit, approve, receive, $499.00 and four activity events.",
  );
} finally {
  if (server && server.exitCode === null) {
    const exited = new Promise<void>((r) => server!.once("exit", () => r()));
    server.kill("SIGTERM");
    await exited;
  }
  await database.stop();
}
