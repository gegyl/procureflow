import { test, expect } from "@playwright/test";
test("requester creates, submits and receives a manager-approved purchase", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start demo", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your workspace at a glance" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "New request", exact: true }).click();
  await page.getByLabel("Request title").fill("Monitors for product team");
  await page
    .getByLabel("Business purpose")
    .fill("Equip the new product team desks.");
  await page.getByLabel("Supplier").fill("Northstar Office");
  await page.getByLabel("Item name").fill("27-inch monitor");
  await page.getByLabel("Quantity").fill("2");
  await page.getByLabel("Unit price (USD)").fill("249.50");
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(
    page.getByRole("heading", {
      name: "Monitors for product team",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Submit for approval", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Confirm submission", exact: true })
    .click();
  await expect(page.getByText("Request submitted for approval.")).toBeVisible();
  await page.getByLabel("View as").selectOption("APPROVER");
  await page
    .getByRole("button", { name: "Approve request", exact: true })
    .click();
  await expect(page.getByText("Request approved.")).toBeVisible();
  await page.getByLabel("View as").selectOption("REQUESTER");
  await page
    .getByRole("button", { name: "Confirm receipt", exact: true })
    .click();
  await page
    .getByRole("button", { name: "All items received", exact: true })
    .click();
  await expect(page.getByText("Receipt confirmed.")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", {
      name: "Monitors for product team",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByText("$499.00", { exact: true }).first(),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Activity" })).toBeVisible();
  await page.screenshot({
    path: `test-results/${test.info().project.name}-request.png`,
    fullPage: true,
  });
});
test("manager rejects, requester copies and viewer remains read-only", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start demo", exact: true }).click();
  await page.getByLabel("View as").selectOption("APPROVER");
  await page
    .getByRole("button", { name: /Ergonomic chairs for design team/ })
    .click();
  await page
    .getByRole("button", { name: "Reject request", exact: true })
    .click();
  await page
    .getByLabel("Reason for rejection")
    .fill("Please compare another supplier.");
  await page
    .getByRole("button", { name: "Confirm rejection", exact: true })
    .click();
  await expect(page.getByText("Request rejected.")).toBeVisible();
  await page.getByLabel("View as").selectOption("REQUESTER");
  await page
    .getByRole("button", { name: "Copy to new draft", exact: true })
    .click();
  await expect(
    page.getByText("Draft copied from previous request."),
  ).toBeVisible();
  await page.getByLabel("View as").selectOption("VIEWER");
  await expect(
    page.getByRole("button", { name: "New request", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText(/^Read-only access ·/)).toBeVisible();
});
test("workspace overview is responsive and search/filter/reset work", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start demo", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your workspace at a glance" }),
  ).toBeVisible();
  await page.screenshot({
    path: `test-results/${test.info().project.name}-overview.png`,
    fullPage: true,
  });
  await page.getByRole("button", { name: "All requests", exact: true }).click();
  await page.getByLabel("Search requests").fill("Webcams");
  await expect(
    page.getByRole("button", { name: /Webcams for meeting rooms/ }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /USB-C hubs/ })).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Reset demo", exact: true }).click();
  await page
    .getByRole("button", { name: "Reset workspace", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Your workspace at a glance" }),
  ).toBeVisible();
});

test("a delayed old detail response cannot replace the current request", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start demo", exact: true }).click();
  await page
    .getByRole("heading", { name: "Your workspace at a glance" })
    .waitFor();
  const data = await (await page.request.get("/api/v1/requests")).json();
  const old = data.requests.find((r: any) => r.status === "SUBMITTED");
  const current = data.requests.find((r: any) => r.status === "APPROVED");
  let release!: () => void;
  let arrived!: () => void;
  const waiting = new Promise<void>((r) => {
    arrived = r;
  });
  const gate = new Promise<void>((r) => {
    release = r;
  });
  await page.route(`**/api/v1/requests/${old.id}`, async (route) => {
    const response = await route.fetch();
    arrived();
    await gate;
    await route.fulfill({ response });
  });
  await page.evaluate((id) => {
    location.hash = `/requests/${id}`;
  }, old.id);
  await waiting;
  await page.evaluate((id) => {
    location.hash = `/requests/${id}`;
  }, current.id);
  await expect(
    page.getByRole("heading", { name: current.title, exact: true }),
  ).toBeVisible();
  const response = page.waitForResponse((r) =>
    r.url().endsWith(`/requests/${old.id}`),
  );
  release();
  await response;
  await page.evaluate(
    () =>
      new Promise<void>((r) =>
        requestAnimationFrame(() => requestAnimationFrame(() => r())),
      ),
  );
  await expect(
    page.getByRole("heading", { name: current.title, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: old.title, exact: true }),
  ).toHaveCount(0);
});

test("role switching survives navigation while its response is delayed", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start demo", exact: true }).click();
  await page
    .getByRole("heading", { name: "Your workspace at a glance", exact: true })
    .waitFor();
  let release!: () => void;
  let arrived!: () => void;
  const waiting = new Promise<void>((r) => {
    arrived = r;
  });
  const gate = new Promise<void>((r) => {
    release = r;
  });
  await page.route("**/api/v1/demo/actor", async (route) => {
    const response = await route.fetch();
    arrived();
    await gate;
    await route.fulfill({ response });
  });
  await page.getByLabel("View as").selectOption("APPROVER");
  await waiting;
  await page.getByRole("button", { name: "All requests", exact: true }).click();
  await page
    .getByRole("heading", { name: "All requests", exact: true })
    .waitFor();
  release();
  await expect(page.getByLabel("View as")).toHaveValue("APPROVER");
  await page
    .getByRole("button", { name: /Ergonomic chairs for design team/ })
    .click();
  await expect(
    page.getByRole("button", { name: "Approve request", exact: true }),
  ).toBeVisible();
});
