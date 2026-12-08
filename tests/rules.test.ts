import { describe, expect, it } from "vitest";
import {
  parseDraft,
  authorizeTransition,
  visible,
} from "../server/src/modules/requests/rules.js";
const alice = {
  generation: 1,
  id: "alice",
  workspaceId: "w1",
  role: "REQUESTER" as const,
};
const bob = {
  generation: 1,
  id: "bob",
  workspaceId: "w1",
  role: "APPROVER" as const,
};
const carol = {
  generation: 1,
  id: "carol",
  workspaceId: "w1",
  role: "VIEWER" as const,
};
const request = {
  workspaceId: "w1",
  requesterId: "alice",
  status: "SUBMITTED" as const,
};
const valid = {
  title: "Desk supplies",
  purpose: "Onboarding",
  supplier: "Paper Co",
  items: [{ name: "Pencil", quantity: 3, unitPrice: "0.10" }],
};
describe("purchase input boundaries", () => {
  it("calculates 0.10 dollars times 3 as exactly 30 cents", () =>
    expect(parseDraft(valid, true).totalCents).toBe(30));
  it("permits incomplete drafts but requires all submission fields", () => {
    expect(parseDraft({ title: "Draft" }).items).toEqual([]);
    expect(() => parseDraft({ title: "Draft" }, true)).toThrow();
  });
  it.each(["0", "-1", "1.001", "10000.00", "1e2", "NaN", "Infinity"])(
    "rejects invalid dollar price %s",
    (unitPrice) =>
      expect(() =>
        parseDraft({ ...valid, items: [{ ...valid.items[0], unitPrice }] }),
      ).toThrow(),
  );
  it.each([0, -1, 1.5, 1000])("rejects invalid quantity %s", (quantity) =>
    expect(() =>
      parseDraft({ ...valid, items: [{ ...valid.items[0], quantity }] }),
    ).toThrow(),
  );
  it("rejects unknown write fields rather than trusting a client total", () =>
    expect(() => parseDraft({ ...valid, totalCents: 1 })).toThrow());
  it("rejects more than twenty lines and overlarge totals", () => {
    expect(() =>
      parseDraft({ ...valid, items: Array(21).fill(valid.items[0]) }),
    ).toThrow();
    expect(() =>
      parseDraft({
        ...valid,
        items: [{ name: "Bulk", quantity: 999, unitPrice: "9999.99" }],
      }),
    ).toThrow();
  });
  it("trims text and rejects an empty or overlong title", () => {
    expect(parseDraft({ ...valid, title: "  Desk  " }).title).toBe("Desk");
    expect(() => parseDraft({ ...valid, title: " " })).toThrow();
    expect(() => parseDraft({ ...valid, title: "a".repeat(121) })).toThrow();
  });
});
describe("server authorization and state machine", () => {
  it("only exposes private drafts to their requester", () => {
    expect(visible(alice, { ...request, status: "DRAFT" })).toBe(true);
    expect(visible(bob, { ...request, status: "DRAFT" })).toBe(false);
    expect(visible(carol, { ...request, status: "DRAFT" })).toBe(false);
  });
  it("does not expose another workspace or another requester data", () => {
    expect(visible({ ...alice, workspaceId: "w2" }, request)).toBe(false);
    expect(visible({ ...alice, id: "other" }, request)).toBe(false);
  });
  it("allows a different approver to approve a submitted request", () =>
    expect(authorizeTransition(bob, request, "approve")).toBe("APPROVED"));
  it("denies requester approval, self-approval and viewer writes", () => {
    expect(() => authorizeTransition(alice, request, "approve")).toThrow();
    expect(() =>
      authorizeTransition({ ...bob, id: "alice" }, request, "approve"),
    ).toThrow();
    expect(() => authorizeTransition(carol, request, "approve")).toThrow();
  });
  it("allows submission and receipt only by the owner in the correct state", () => {
    expect(
      authorizeTransition(alice, { ...request, status: "DRAFT" }, "submit"),
    ).toBe("SUBMITTED");
    expect(
      authorizeTransition(alice, { ...request, status: "APPROVED" }, "receive"),
    ).toBe("RECEIVED");
    expect(() =>
      authorizeTransition(bob, { ...request, status: "APPROVED" }, "receive"),
    ).toThrow();
  });
  it("rejects duplicate decisions and terminal state transitions", () => {
    expect(() =>
      authorizeTransition(bob, { ...request, status: "APPROVED" }, "approve"),
    ).toThrow();
    expect(() =>
      authorizeTransition(alice, { ...request, status: "REJECTED" }, "submit"),
    ).toThrow();
    expect(() =>
      authorizeTransition(alice, { ...request, status: "RECEIVED" }, "receive"),
    ).toThrow();
  });
});
