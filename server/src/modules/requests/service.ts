import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import type { Actor, Action } from "../../../../shared/contracts.js";
import type { Database } from "../../db.js";
import { fail } from "../../errors.js";
import { digest } from "../demo/service.js";
import { parseDraft, visible, authorizeTransition } from "./rules.js";
const include = {
  requester: { select: { name: true } },
  items: { orderBy: { position: "asc" as const } },
  events: {
    orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }],
    include: { actor: { select: { name: true } } },
  },
};
type Tx = Prisma.TransactionClient;
export class RequestService {
  constructor(private db: Database) {}
  private where(actor: Actor): Prisma.PurchaseRequestWhereInput {
    return {
      workspaceId: actor.workspaceId,
      ...(actor.role === "REQUESTER"
        ? { requesterId: actor.id }
        : { status: { not: "DRAFT" } }),
    };
  }
  async list(
    actor: Actor,
    query: { q: string; status?: string; page: number },
  ) {
    const visibility = this.where(actor);
    const where = {
      ...visibility,
      ...(query.status ? { status: query.status } : {}),
      ...(query.q
        ? { title: { contains: query.q, mode: "insensitive" as const } }
        : {}),
    };
    const [requests, total, grouped] = await this.db.$transaction([
      this.db.purchaseRequest.findMany({
        where,
        include,
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        skip: (query.page - 1) * 20,
        take: 20,
      }),
      this.db.purchaseRequest.count({ where }),
      this.db.purchaseRequest.groupBy({
        by: ["status"],
        where: visibility,
        _count: true,
      }),
    ]);
    const counts: Record<string, number> = {
      DRAFT: 0,
      SUBMITTED: 0,
      APPROVED: 0,
      REJECTED: 0,
      RECEIVED: 0,
    };
    for (const g of grouped) counts[g.status] = g._count;
    return { requests, total, page: query.page, counts };
  }
  async get(actor: Actor, id: string, tx: Tx | Database = this.db) {
    const request = await tx.purchaseRequest.findFirst({
      where: { id, ...this.where(actor) },
      include,
    });
    if (!request || !visible(actor, request))
      fail(404, "NOT_FOUND", "Request not found.");
    return request;
  }
  private async write<T>(
    actor: Actor,
    operation: string,
    key: string | undefined,
    payload: unknown,
    run: (tx: Tx) => Promise<T>,
    targetId?: string,
  ): Promise<T> {
    if (!key || key.length > 128 || !/^[\w-]+$/.test(key))
      fail(
        422,
        "IDEMPOTENCY_REQUIRED",
        "Supply a valid Idempotency-Key to safely retry this action.",
      );
    const fingerprint = digest(JSON.stringify(payload));
    return this.db.$transaction(
      async (tx) => {
        // A short workspace lock also makes quota checks and reset atomic with writes.
        const workspace = await tx.$queryRaw<
          { expiresAt: Date }[]
        >`SELECT "expiresAt" FROM "Workspace" WHERE id=${actor.workspaceId} FOR UPDATE`;
        if (!workspace.length || workspace[0].expiresAt.getTime() <= Date.now())
          fail(401, "SESSION_EXPIRED", "Start a fresh demo to continue.");
        if (targetId) await this.get(actor, targetId, tx);
        const where = {
          workspaceId_actorId_operation_key: {
            workspaceId: actor.workspaceId,
            actorId: actor.id,
            operation,
            key,
          },
        };
        const prior = await tx.idempotencyRecord.findUnique({ where });
        if (prior && prior.expiresAt.getTime() > Date.now()) {
          if (prior.fingerprint !== fingerprint)
            fail(
              409,
              "KEY_REUSED",
              "This retry key was already used for different input.",
            );
          return prior.response as T;
        }
        if (prior) await tx.idempotencyRecord.delete({ where });
        const response = await run(tx);
        await tx.idempotencyRecord.create({
          data: {
            workspaceId: actor.workspaceId,
            actorId: actor.id,
            operation,
            key,
            fingerprint,
            response: JSON.parse(JSON.stringify(response)),
            expiresAt: new Date(Date.now() + 86400000),
          },
        });
        return response;
      },
      { timeout: 10000 },
    );
  }
  private requireRequester(actor: Actor) {
    if (actor.role !== "REQUESTER")
      fail(
        403,
        "FORBIDDEN",
        "Switch to Requester to create or edit a request.",
      );
  }
  private async insert(
    tx: Tx,
    actor: Actor,
    data: ReturnType<typeof parseDraft>,
    copiedFromId?: string,
  ) {
    if (
      (await tx.purchaseRequest.count({
        where: { workspaceId: actor.workspaceId },
      })) >= 100
    )
      fail(
        409,
        "CAPACITY",
        "This demo has reached 100 requests. Reset it to continue.",
      );
    const last = await tx.purchaseRequest.aggregate({
      where: { workspaceId: actor.workspaceId },
      _max: { number: true },
    });
    const { items, ...fields } = data;
    const id = randomUUID();
    await tx.purchaseRequest.create({
      data: {
        ...fields,
        id,
        workspaceId: actor.workspaceId,
        requesterId: actor.id,
        number: (last._max.number ?? 0) + 1,
        copiedFromId,
        items: {
          create: items.map((item, position) => ({ ...item, position })),
        },
      },
    });
    await tx.activityEvent.create({
      data: {
        workspaceId: actor.workspaceId,
        requestId: id,
        actorId: actor.id,
        action: copiedFromId ? "copied" : "created",
        toStatus: "DRAFT",
        note: copiedFromId ? "Created from a previous request." : null,
      },
    });
    return this.get(actor, id, tx);
  }
  async create(actor: Actor, input: unknown, key?: string) {
    this.requireRequester(actor);
    const data = parseDraft(input);
    return this.write(actor, "create", key, data, (tx) =>
      this.insert(tx, actor, data),
    );
  }
  async update(
    actor: Actor,
    id: string,
    input: unknown,
    expectedVersion: number,
  ) {
    this.requireRequester(actor);
    const data = parseDraft(input);
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Workspace" WHERE id=${actor.workspaceId} FOR UPDATE`;
      const request = await this.get(actor, id, tx);
      if (request.status !== "DRAFT")
        fail(409, "STATE_CONFLICT", "Only drafts can be edited.");
      const { items, ...fields } = data;
      const changed = await tx.purchaseRequest.updateMany({
        where: {
          id,
          workspaceId: actor.workspaceId,
          status: "DRAFT",
          version: expectedVersion,
        },
        data: { ...fields, version: { increment: 1 } },
      });
      if (!changed.count)
        fail(
          409,
          "VERSION_CONFLICT",
          "A newer version exists. Refresh before editing.",
        );
      await tx.requestItem.deleteMany({ where: { requestId: id } });
      if (items.length)
        await tx.requestItem.createMany({
          data: items.map((item, position) => ({
            ...item,
            requestId: id,
            position,
          })),
        });
      await tx.activityEvent.create({
        data: {
          workspaceId: actor.workspaceId,
          requestId: id,
          actorId: actor.id,
          action: "edited",
          fromStatus: "DRAFT",
          toStatus: "DRAFT",
        },
      });
      return this.get(actor, id, tx);
    });
  }
  async transition(
    actor: Actor,
    id: string,
    action: Action,
    expectedVersion: number,
    reason: string | undefined,
    key?: string,
  ) {
    // Recheck action privileges on replays without requiring the original source state.
    const existing = await this.get(actor, id);
    if (
      action === "approve" || action === "reject"
        ? actor.role !== "APPROVER" || existing.requesterId === actor.id
        : actor.role !== "REQUESTER" || existing.requesterId !== actor.id
    )
      fail(403, "FORBIDDEN", "Your current role cannot perform this action.");
    return this.write(
      actor,
      action,
      key,
      { id, expectedVersion, reason: reason ?? null },
      async (tx) => {
        const request = await this.get(actor, id, tx);
        const status = authorizeTransition(actor, request, action);
        if (action === "submit")
          parseDraft(
            {
              title: request.title,
              purpose: request.purpose,
              supplier: request.supplier,
              items: request.items.map((i) => ({
                name: i.name,
                quantity: i.quantity,
                unitPrice: (i.unitPriceCents / 100).toFixed(2),
              })),
            },
            true,
          );
        const changed = await tx.purchaseRequest.updateMany({
          where: {
            id,
            workspaceId: actor.workspaceId,
            version: expectedVersion,
            status: request.status,
          },
          data: { status, version: { increment: 1 } },
        });
        if (!changed.count)
          fail(
            409,
            "VERSION_CONFLICT",
            "This request changed in another tab. Refresh to see the latest version.",
          );
        const actions = {
          submit: "submitted",
          approve: "approved",
          reject: "rejected",
          receive: "received",
        };
        await tx.activityEvent.create({
          data: {
            workspaceId: actor.workspaceId,
            requestId: id,
            actorId: actor.id,
            action: actions[action],
            fromStatus: request.status,
            toStatus: status,
            note: reason ?? null,
          },
        });
        return this.get(actor, id, tx);
      },
      id,
    );
  }
  async copy(actor: Actor, id: string, key?: string) {
    this.requireRequester(actor);
    return this.write(
      actor,
      "copy",
      key,
      { id },
      async (tx) => {
        const r = await this.get(actor, id, tx);
        if (!["REJECTED", "RECEIVED"].includes(r.status))
          fail(
            409,
            "STATE_CONFLICT",
            "Only completed or rejected requests can be copied.",
          );
        const data = {
          title: r.title,
          purpose: r.purpose,
          supplier: r.supplier,
          totalCents: r.totalCents,
          items: r.items.map(({ name, quantity, unitPriceCents }) => ({
            name,
            quantity,
            unitPriceCents,
          })),
        };
        return this.insert(tx, actor, data, id);
      },
      id,
    );
  }
}
