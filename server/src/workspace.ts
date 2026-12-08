import type { Prisma } from "@prisma/client";
import type { Actor } from "../../shared/contracts.js";
import { fail } from "./errors.js";
/** Serializes writes with reset and rejects commands prepared before a reset. */
export async function lockWorkspace(
  tx: Prisma.TransactionClient,
  actor: Actor,
) {
  const rows = await tx.$queryRaw<
    { expiresAt: Date; generation: number }[]
  >`SELECT "expiresAt", generation FROM "Workspace" WHERE id=${actor.workspaceId} FOR UPDATE`;
  if (!rows.length || rows[0].expiresAt.getTime() <= Date.now())
    fail(401, "SESSION_EXPIRED", "Start a fresh demo to continue.");
  if (rows[0].generation !== actor.generation)
    fail(
      409,
      "WORKSPACE_RESET",
      "This workspace was reset. Reload before making changes.",
    );
  return rows[0];
}
