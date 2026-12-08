import {
  draftSchema,
  type Actor,
  type Action,
  type Draft,
  type Status,
} from "../../../../shared/contracts.js";
import { fail } from "../../errors.js";
export function parseDraft(input: unknown, complete = false): Draft {
  const data = draftSchema.parse(input);
  if (complete && (!data.purpose || !data.supplier || !data.items.length))
    fail(
      422,
      "INCOMPLETE",
      "Add a purpose, supplier and at least one item before submitting.",
    );
  const items = data.items.map(({ unitPrice, ...item }) => {
    const [whole, fraction = ""] = unitPrice.split(".");
    return {
      ...item,
      unitPriceCents: Number(whole) * 100 + Number(fraction.padEnd(2, "0")),
    };
  });
  const totalCents = items.reduce(
    (sum, i) => sum + i.quantity * i.unitPriceCents,
    0,
  );
  if (totalCents > 99999999)
    fail(422, "TOTAL_LIMIT", "The total must not exceed $999,999.99.");
  return { ...data, items, totalCents };
}
interface Resource {
  workspaceId: string;
  requesterId: string;
  status: string;
}
export function visible(actor: Actor, request: Resource): boolean {
  return (
    actor.workspaceId === request.workspaceId &&
    (actor.role === "REQUESTER"
      ? request.requesterId === actor.id
      : request.status !== "DRAFT")
  );
}
export function authorizeTransition(
  actor: Actor,
  request: Resource,
  action: Action,
): Status {
  const owner = actor.role === "REQUESTER" && actor.id === request.requesterId;
  const approver =
    actor.role === "APPROVER" && actor.id !== request.requesterId;
  if (actor.workspaceId !== request.workspaceId)
    fail(404, "NOT_FOUND", "Request not found.");
  if (action === "submit" || action === "receive" ? !owner : !approver)
    fail(403, "FORBIDDEN", "Your current role cannot perform this action.");
  const transitions = {
    submit: ["DRAFT", "SUBMITTED"],
    approve: ["SUBMITTED", "APPROVED"],
    reject: ["SUBMITTED", "REJECTED"],
    receive: ["APPROVED", "RECEIVED"],
  } as const;
  const [from, to] = transitions[action];
  if (request.status !== from)
    fail(
      409,
      "STATE_CONFLICT",
      "This request has changed. Refresh it before continuing.",
    );
  return to;
}
