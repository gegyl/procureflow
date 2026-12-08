import { z } from "zod";
export const roles = ["REQUESTER", "APPROVER", "VIEWER"] as const;
export const statuses = [
  "DRAFT",
  "SUBMITTED",
  "APPROVED",
  "REJECTED",
  "RECEIVED",
] as const;
export type Role = (typeof roles)[number];
export type Status = (typeof statuses)[number];
export type Action = "submit" | "approve" | "reject" | "receive";
export interface Actor {
  generation: number;
  id: string;
  workspaceId: string;
  role: Role;
  name?: string;
}
export const itemSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    quantity: z.number().int().min(1).max(999),
    unitPrice: z
      .string()
      .regex(
        /^\d{1,4}(\.\d{1,2})?$/,
        "Use a price between 0.01 and 9999.99, with at most two decimals.",
      )
      .refine((v) => Number(v) > 0),
  })
  .strict();
export const draftSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    purpose: z.string().trim().max(1000).default(""),
    supplier: z.string().trim().max(120).default(""),
    items: z.array(itemSchema).max(20).default([]),
  })
  .strict();
export type DraftInput = z.input<typeof draftSchema>;
export interface Draft {
  title: string;
  purpose: string;
  supplier: string;
  items: { name: string; quantity: number; unitPriceCents: number }[];
  totalCents: number;
}
export interface RequestDTO {
  id: string;
  number: number;
  title: string;
  purpose: string;
  supplier: string;
  status: Status;
  totalCents: number;
  version: number;
  requesterId: string;
  requester: { name: string };
  copiedFromId: string | null;
  createdAt: string;
  updatedAt: string;
  items: { name: string; quantity: number; unitPriceCents: number }[];
  events: {
    id: string;
    action: string;
    fromStatus: Status | null;
    toStatus: Status;
    note: string | null;
    createdAt: string;
    actor: { name: string };
  }[];
}
export interface SessionDTO {
  generation: number;
  actor: Actor;
  csrfToken: string;
  expiresAt: string;
  workspaceId: string;
}
export interface ListDTO {
  requests: RequestDTO[];
  total: number;
  page: number;
  counts: Record<Status, number>;
}
