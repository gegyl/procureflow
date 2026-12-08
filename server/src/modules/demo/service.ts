import { randomBytes, randomUUID, createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import type { Actor, Role } from "../../../../shared/contracts.js";
import type { Database } from "../../db.js";
import { lockWorkspace } from "../../workspace.js";
import { fail } from "../../errors.js";
export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export interface DemoSession {
  tokenHash: string;
  workspaceId: string;
  actor: Actor;
  csrfToken: string;
  expiresAt: Date;
}
export async function seedRequests(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  members: { id: string; role: string; name: string }[],
) {
  const alice = members.find((m) => m.role === "REQUESTER")!,
    bob = members.find((m) => m.role === "APPROVER")!;
  const samples = [
    {
      title: "Welcome kits for new hires",
      purpose: "Notebooks and reusable bottles for four new teammates.",
      supplier: "Northstar Office",
      status: "DRAFT",
      name: "Welcome kit",
      quantity: 4,
      price: 2450,
    },
    {
      title: "Ergonomic chairs for design team",
      purpose: "Replace three worn chairs in the design studio.",
      supplier: "Forma Workspace",
      status: "SUBMITTED",
      name: "Ergonomic chair",
      quantity: 3,
      price: 18900,
    },
    {
      title: "Webcams for meeting rooms",
      purpose: "Improve video calls in the two smaller meeting rooms.",
      supplier: "Clearview Supply",
      status: "APPROVED",
      name: "1080p webcam",
      quantity: 2,
      price: 7900,
    },
    {
      title: "Single-use kitchen supplies",
      purpose: "Restock the shared kitchen.",
      supplier: "Everyday Office",
      status: "REJECTED",
      name: "Disposable cup pack",
      quantity: 5,
      price: 1200,
    },
    {
      title: "USB-C hubs for engineering",
      purpose: "Connect external displays and wired networks.",
      supplier: "Circuit Supply",
      status: "RECEIVED",
      name: "USB-C hub",
      quantity: 6,
      price: 4900,
    },
  ];
  for (const [index, s] of samples.entries()) {
    const createdAt = new Date(
      Date.now() - (samples.length - index) * 86400000,
    );
    const id = randomUUID();
    await tx.purchaseRequest.create({
      data: {
        id,
        workspaceId,
        requesterId: alice.id,
        number: index + 1,
        title: s.title,
        purpose: s.purpose,
        supplier: s.supplier,
        status: s.status,
        totalCents: s.quantity * s.price,
        version:
          s.status === "DRAFT"
            ? 1
            : s.status === "SUBMITTED"
              ? 2
              : s.status === "RECEIVED"
                ? 4
                : 3,
        createdAt,
        updatedAt: createdAt,
        items: {
          create: {
            position: 0,
            name: s.name,
            quantity: s.quantity,
            unitPriceCents: s.price,
          },
        },
      },
    });
    const events = [
      {
        action: "created",
        actorId: alice.id,
        fromStatus: null,
        toStatus: "DRAFT",
      },
      ...(s.status !== "DRAFT"
        ? [
            {
              action: "submitted",
              actorId: alice.id,
              fromStatus: "DRAFT",
              toStatus: "SUBMITTED",
            },
          ]
        : []),
      ...(["APPROVED", "RECEIVED"].includes(s.status)
        ? [
            {
              action: "approved",
              actorId: bob.id,
              fromStatus: "SUBMITTED",
              toStatus: "APPROVED",
            },
          ]
        : []),
      ...(s.status === "REJECTED"
        ? [
            {
              action: "rejected",
              actorId: bob.id,
              fromStatus: "SUBMITTED",
              toStatus: "REJECTED",
              note: "Please choose a reusable alternative.",
            },
          ]
        : []),
      ...(s.status === "RECEIVED"
        ? [
            {
              action: "received",
              actorId: alice.id,
              fromStatus: "APPROVED",
              toStatus: "RECEIVED",
            },
          ]
        : []),
    ];
    for (const [n, event] of events.entries())
      await tx.activityEvent.create({
        data: {
          ...event,
          workspaceId,
          requestId: id,
          createdAt: new Date(createdAt.getTime() + n * 60000),
        },
      });
  }
}
export async function startDemo(db: Database) {
  // On-demand cleanup lets a hosted PostgreSQL instance sleep when the demo is idle.
  await db.workspace.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  const token = randomBytes(32).toString("hex"),
    tokenHash = digest(token),
    csrfToken = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 86400000),
    workspaceId = randomUUID();
  const members = [
    { id: randomUUID(), role: "REQUESTER", name: "Alice Morgan" },
    { id: randomUUID(), role: "APPROVER", name: "Bob Chen" },
    { id: randomUUID(), role: "VIEWER", name: "Carol Rivera" },
  ];
  await db.$transaction(async (tx) => {
    await tx.workspace.create({ data: { id: workspaceId, expiresAt } });
    await tx.member.createMany({
      data: members.map((m) => ({ ...m, workspaceId })),
    });
    await tx.session.create({
      data: {
        tokenHash,
        csrfToken,
        workspaceId,
        actorId: members[0].id,
        expiresAt,
      },
    });
    await seedRequests(tx, workspaceId, members);
  });
  return {
    token,
    session: {
      tokenHash,
      csrfToken,
      workspaceId,
      actor: {
        ...members[0],
        workspaceId,
        role: "REQUESTER" as Role,
        generation: 1,
      },
      expiresAt,
    },
  };
}
export async function readSession(
  db: Database,
  token?: string,
): Promise<DemoSession> {
  if (!token || !/^[a-f0-9]{64}$/.test(token))
    fail(401, "SESSION_EXPIRED", "Start a fresh demo to continue.");
  const s = await db.session.findUnique({
    where: { tokenHash: digest(token) },
    include: { actor: true, workspace: true },
  });
  if (
    !s ||
    s.expiresAt.getTime() <= Date.now() ||
    s.workspace.expiresAt.getTime() <= Date.now()
  )
    fail(
      401,
      "SESSION_EXPIRED",
      "Your demo expired. Start a fresh demo to continue.",
    );
  return {
    ...s,
    actor: {
      ...s.actor,
      role: s.actor.role as Role,
      generation: s.workspace.generation,
    },
  };
}
export function sessionDTO(s: DemoSession) {
  return {
    actor: s.actor,
    generation: s.actor.generation,
    workspaceId: s.workspaceId,
    csrfToken: s.csrfToken,
    expiresAt: s.expiresAt,
  };
}
export async function switchActor(db: Database, s: DemoSession, role: Role) {
  return db.$transaction(async (tx) => {
    await lockWorkspace(tx, s.actor);
    const actor = await tx.member.findFirstOrThrow({
      where: { workspaceId: s.workspaceId, role },
    });
    await tx.session.update({
      where: { tokenHash: s.tokenHash },
      data: { actorId: actor.id },
    });
    return sessionDTO({
      ...s,
      actor: { ...actor, role, generation: s.actor.generation },
    });
  });
}
export async function resetDemo(db: Database, s: DemoSession) {
  await db.$transaction(async (tx) => {
    await lockWorkspace(tx, s.actor);
    await tx.workspace.update({
      where: { id: s.workspaceId },
      data: { generation: { increment: 1 } },
    });
    await tx.idempotencyRecord.deleteMany({
      where: { workspaceId: s.workspaceId },
    });
    await tx.purchaseRequest.deleteMany({
      where: { workspaceId: s.workspaceId },
    });
    await seedRequests(
      tx,
      s.workspaceId,
      await tx.member.findMany({ where: { workspaceId: s.workspaceId } }),
    );
  });
  return sessionDTO({
    ...s,
    actor: { ...s.actor, generation: s.actor.generation + 1 },
  });
}
