import express from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Database } from "./db.js";
import { roles, statuses, type Action } from "../../shared/contracts.js";
import { AppError, fail } from "./errors.js";
import {
  readSession,
  resetDemo,
  sessionDTO,
  startDemo,
  switchActor,
  type DemoSession,
} from "./modules/demo/service.js";
import { RequestService } from "./modules/requests/service.js";
export interface Config {
  origin: string;
  trustProxyHops?: number;
  demoMode: boolean;
  production?: boolean;
  secureCookies?: boolean;
  startLimit?: number;
  writeLimit?: number;
}
interface Context {
  session?: DemoSession;
  requestId: string;
}
class RateWindow {
  private buckets = new Map<string, { count: number; until: number }>();
  check(key: string, limit: number, ms: number) {
    const now = Date.now();
    if (this.buckets.size > 1000)
      for (const [k, v] of this.buckets)
        if (v.until <= now) this.buckets.delete(k);
    const current = this.buckets.get(key);
    const bucket =
      current && current.until > now ? current : { count: 0, until: now + ms };
    this.buckets.set(key, bucket);
    if (++bucket.count > limit)
      fail(
        429,
        "RATE_LIMIT",
        "Demo limit reached. Please wait before trying again.",
      );
  }
}
function sameToken(a: string, b: string) {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export function createApp(db: Database, config: Config) {
  const app = express(),
    service = new RequestService(db),
    starts = new RateWindow(),
    writes = new RateWindow();
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxyHops ?? false);
  app.use(
    helmet({
      contentSecurityPolicy: config.production ? undefined : false,
      strictTransportSecurity: config.production ? undefined : false,
    }),
  );
  app.use((req, res, next) => {
    const requestId = randomUUID();
    res.locals.requestId = requestId;
    res.setHeader("X-Request-Id", requestId);
    const started = Date.now();
    res.on("finish", () => {
      if (process.env.NODE_ENV !== "test")
        console.info(
          JSON.stringify({
            requestId,
            method: req.method,
            status: res.statusCode,
            durationMs: Date.now() - started,
          }),
        );
    });
    next();
  });
  app.use(express.json({ limit: "32kb" }));
  app.use(cookieParser());
  app.get("/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/ready", async (_req, res, next) => {
    try {
      await db.$queryRaw`SELECT 1`;
      res.json({ status: "ready" });
    } catch {
      next(new AppError(503, "NOT_READY", "Database is unavailable."));
    }
  });
  app.use("/api/v1", (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.use("/api/v1", (req, _res, next) => {
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      req.get("Origin") !== config.origin
    )
      return next(
        new AppError(
          403,
          "ORIGIN",
          "Write requests must come from this application.",
        ),
      );
    next();
  });
  app.post("/api/v1/demo/start", async (req, res) => {
    if (!config.demoMode) fail(404, "NOT_FOUND", "Demo mode is disabled.");
    if (req.cookies.pf_session) {
      try {
        res
          .status(201)
          .json(sessionDTO(await readSession(db, req.cookies.pf_session)));
        return;
      } catch (e) {
        if (!(e instanceof AppError && e.status === 401)) throw e;
      }
    }
    starts.check(req.ip ?? "unknown", config.startLimit ?? 5, 3600000);
    const result = await startDemo(db);
    res.cookie("pf_session", result.token, {
      httpOnly: true,
      secure: config.secureCookies ?? !!config.production,
      sameSite: "lax",
      maxAge: 86400000,
      path: "/",
    });
    res.status(201).json(sessionDTO(result.session));
  });
  app.use("/api/v1", async (req, res, next) => {
    const session = await readSession(db, req.cookies.pf_session);
    res.locals.session = session;
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      if (!sameToken(req.get("X-CSRF-Token") ?? "", session.csrfToken))
        fail(403, "CSRF", "Please reload the demo before trying again.");
      if (
        req.get("X-Workspace-Generation") !== String(session.actor.generation)
      )
        fail(
          409,
          "WORKSPACE_RESET",
          "This workspace was reset. Reload before making changes.",
        );
      writes.check(session.tokenHash, config.writeLimit ?? 30, 60000);
    }
    next();
  });
  const context = (res: express.Response) => (res.locals as Context).session!;
  app.get("/api/v1/session", (_req, res) => res.json(sessionDTO(context(res))));
  app.post("/api/v1/demo/actor", async (req, res) => {
    if (!config.demoMode) fail(404, "NOT_FOUND", "Demo mode is disabled.");
    const { role } = z
      .object({ role: z.enum(roles) })
      .strict()
      .parse(req.body);
    res.json(await switchActor(db, context(res), role));
  });
  app.post("/api/v1/demo/reset", async (req, res) => {
    if (!config.demoMode) fail(404, "NOT_FOUND", "Demo mode is disabled.");
    z.object({}).strict().parse(req.body);
    res.json(await resetDemo(db, context(res)));
  });
  app.get("/api/v1/requests", async (req, res) => {
    const query = z
      .object({
        q: z.string().trim().max(120).default(""),
        status: z.enum(statuses).optional(),
        page: z.coerce.number().int().min(1).max(10000).default(1),
      })
      .strict()
      .parse(req.query);
    res.json(await service.list(context(res).actor, query));
  });
  app.post("/api/v1/requests", async (req, res) =>
    res
      .status(201)
      .json(
        await service.create(
          context(res).actor,
          req.body,
          req.get("Idempotency-Key"),
        ),
      ),
  );
  app.get("/api/v1/requests/:id", async (req, res) =>
    res.json(await service.get(context(res).actor, String(req.params.id))),
  );
  app.patch("/api/v1/requests/:id", async (req, res) => {
    const { expectedVersion, ...data } = z
      .object({ expectedVersion: z.number().int().min(1) })
      .passthrough()
      .parse(req.body);
    res.json(
      await service.update(
        context(res).actor,
        String(req.params.id),
        data,
        expectedVersion,
      ),
    );
  });
  for (const action of ["submit", "approve", "reject", "receive"] as Action[])
    app.post(`/api/v1/requests/:id/${action}`, async (req, res) => {
      const body = (
        action === "reject"
          ? z
              .object({
                expectedVersion: z.number().int().min(1),
                reason: z.string().trim().min(1).max(500),
              })
              .strict()
          : z.object({ expectedVersion: z.number().int().min(1) }).strict()
      ).parse(req.body);
      res.json(
        await service.transition(
          context(res).actor,
          String(req.params.id),
          action,
          body.expectedVersion,
          "reason" in body && typeof body.reason === "string"
            ? body.reason
            : undefined,
          req.get("Idempotency-Key"),
        ),
      );
    });
  app.post("/api/v1/requests/:id/copy", async (req, res) => {
    z.object({}).strict().parse(req.body);
    res
      .status(201)
      .json(
        await service.copy(
          context(res).actor,
          String(req.params.id),
          req.get("Idempotency-Key"),
        ),
      );
  });
  app.use("/api", (_req, _res) =>
    fail(404, "NOT_FOUND", "API endpoint not found."),
  );
  app.use(
    (
      error: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      const requestId = res.locals.requestId;
      if (error instanceof z.ZodError) {
        res.status(422).json({
          code: "VALIDATION",
          message: error.issues
            .map((i) => `${i.path.join(".") || "Input"}: ${i.message}`)
            .join(" "),
          requestId,
        });
        return;
      }
      if (error instanceof AppError) {
        res
          .status(error.status)
          .json({ code: error.code, message: error.message, requestId });
        return;
      }
      const status =
        typeof error === "object" &&
        error !== null &&
        "status" in error &&
        Number(error.status) === 400
          ? 400
          : 500;
      if (process.env.NODE_ENV !== "test")
        console.error(
          JSON.stringify({
            requestId,
            category: "unhandled",
            errorType: error instanceof Error ? error.name : "unknown",
          }),
        );
      res.status(status).json({
        code: status === 400 ? "INVALID_JSON" : "INTERNAL",
        message:
          status === 400
            ? "Invalid JSON body."
            : "Something went wrong. Retry the same action safely, or refresh.",
        requestId,
      });
    },
  );
  return app;
}
