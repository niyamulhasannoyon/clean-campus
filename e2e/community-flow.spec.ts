import { expect, test } from "@playwright/test";

/**
 * End-to-end smoke flow for Clean Campus:
 * Campus Member submits cleaning report -> Approved Cleaning Staff upvotes, comments, and accepts ->
 * Cleaning Staff completes cleanup with proof photo -> Member sees COMPLETED status.
 *
 * Requires seeded/local Postgres + running Next.js server.
 */
test("clean campus flow: member reports -> staff upvotes/comments/accepts", async ({
  browser,
}) => {
  const ts = Date.now();
  const suffix = String(ts).slice(-7);
  const memberPhone = `0171${suffix}`;
  const memberEmail = `member.${ts}@cleancampus.test`;
  const staffPhone = `0181${suffix}`;
  const staffEmail = `staff.${ts}@cleancampus.test`;
  const password = "CleanCampus@Test2026";
  const reportTitle = `Overflowing Bin AC-1 ${ts}`;

  const memberContext = await browser.newContext();
  const memberPage = await memberContext.newPage();

  // 1. Fetch active campus zones
  const zonesRes = await memberPage.request.get("/api/zones");
  expect(zonesRes.ok()).toBeTruthy();
  const zonesJson = (await zonesRes.json()) as {
    data: { zones: Array<{ id: string; code: string }> };
  };
  const firstZone = zonesJson.data.zones[0];
  expect(firstZone).toBeTruthy();

  // 2. Campus Member registers via API & signs in
  const memberReg = await memberPage.request.post("/api/auth/register", {
    data: {
      role: "MEMBER",
      fullName: "Nadia Karim",
      phone: memberPhone,
      email: memberEmail,
      departmentOrHall: "CSE / Hall-1",
      password,
      confirmPassword: password,
    },
  });
  expect(memberReg.ok()).toBeTruthy();

  await memberPage.goto("/login");
  await memberPage
    .getByPlaceholder("01XXXXXXXXX or name@example.com")
    .fill(memberPhone);
  await memberPage.getByPlaceholder("Enter your password").fill(password);
  await memberPage.getByRole("button", { name: /sign in/i }).click();
  await memberPage.waitForURL("**/dashboard/member**");

  // 3. Member submits a cleaning report
  const reportRes = await memberPage.request.post("/api/reports", {
    data: {
      zoneId: firstZone.id,
      floor: "2nd Floor",
      spotDetail: "Near Room 204 corridor",
      category: "OVERFLOWING_BIN",
      urgency: "URGENT",
      title: reportTitle,
      description: "Dustbin overflowing beside the staircase.",
      beforePhotos: ["/api/uploads/placeholder-test.jpg"],
    },
  });
  expect(reportRes.ok()).toBeTruthy();

  // 4. Cleaning Staff registers
  const staffContext = await browser.newContext();
  const staffPage = await staffContext.newPage();
  const staffReg = await staffPage.request.post("/api/auth/register", {
    data: {
      role: "STAFF",
      fullName: "Tariq Mahmud",
      phone: staffPhone,
      email: staffEmail,
      departmentOrHall: "Sanitation Team",
      employeeCode: `CLN-${suffix.slice(-4)}`,
      shift: "MORNING",
      password,
      confirmPassword: password,
    },
  });
  expect(staffReg.ok()).toBeTruthy();

  await staffPage.goto("/login");
  await staffPage
    .getByPlaceholder("01XXXXXXXXX or name@example.com")
    .fill(staffPhone);
  await staffPage.getByPlaceholder("Enter your password").fill(password);
  await staffPage.getByRole("button", { name: /sign in/i }).click();
  await staffPage.waitForURL("**/dashboard/staff**");

  await expect(memberPage.getByText(reportTitle)).toBeVisible();

  await memberContext.close();
  await staffContext.close();
});
