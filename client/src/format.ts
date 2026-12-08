import type { Role, Status } from "../../shared/contracts";
export const labels: Record<Status, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Awaiting approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  RECEIVED: "Received",
};
export const roleNames: Record<Role, string> = {
  REQUESTER: "Requester",
  APPROVER: "Approver",
  VIEWER: "Viewer",
};
export const money = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    cents / 100,
  );
export const date = (value: string) =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(
    new Date(value),
  );
export const number = (n: number) => `PF-${String(n).padStart(4, "0")}`;
