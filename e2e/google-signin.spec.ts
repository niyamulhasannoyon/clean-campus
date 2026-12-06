import { expect, test } from "@playwright/test";

if (process.env.PLAYWRIGHT_CHANNEL) {
  test.use({ channel: process.env.PLAYWRIGHT_CHANNEL });
}

test.describe("Google sign-in button navigation", () => {
  test("clicking Continue with Google on /login navigates to /api/auth/google", async ({
    page,
  }) => {
    let oauthStartRequestUrl: string | null = null;
    await page.route("**/api/auth/google*", async (route) => {
      oauthStartRequestUrl = route.request().url();
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<html><body><h1>OAuth Redirect Reached</h1></body></html>",
      });
    });

    await page.goto("/login");
    const googleLink = page.getByRole("link", { name: /continue with google/i });
    await expect(googleLink).toBeVisible();
    await googleLink.click();

    await expect
      .poll(() => oauthStartRequestUrl, { timeout: 5_000 })
      .toContain("/api/auth/google");
    await expect(page.getByText("OAuth Redirect Reached")).toBeVisible();
  });

  test("clicking Admin Google sign-in on /login?admin=1 navigates to /api/auth/google/admin", async ({
    page,
  }) => {
    let oauthStartRequestUrl: string | null = null;
    await page.route("**/api/auth/google/admin*", async (route) => {
      oauthStartRequestUrl = route.request().url();
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<html><body><h1>Admin OAuth Redirect Reached</h1></body></html>",
      });
    });

    await page.goto("/login?admin=1");
    const googleLink = page.getByRole("link", { name: /sign in with google \(admin\)/i });
    await expect(googleLink).toBeVisible();
    await googleLink.click();

    await expect
      .poll(() => oauthStartRequestUrl, { timeout: 5_000 })
      .toContain("/api/auth/google/admin");
    await expect(page.getByText("Admin OAuth Redirect Reached")).toBeVisible();
  });

  test("clicking Continue with Google on /register navigates to /api/auth/google", async ({
    page,
  }) => {
    let oauthStartRequestUrl: string | null = null;
    await page.route("**/api/auth/google*", async (route) => {
      oauthStartRequestUrl = route.request().url();
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<html><body><h1>OAuth Register Redirect Reached</h1></body></html>",
      });
    });

    await page.goto("/register");
    const googleLink = page.getByRole("link", { name: /continue with google/i });
    await expect(googleLink).toBeVisible();
    await googleLink.click();

    await expect
      .poll(() => oauthStartRequestUrl, { timeout: 5_000 })
      .toContain("/api/auth/google");
    await expect(page.getByText("OAuth Register Redirect Reached")).toBeVisible();
  });

  test("double-clicking Continue with Google only initiates one navigation", async ({
    page,
  }) => {
    let requestCount = 0;
    await page.route("**/api/auth/google*", async (route) => {
      requestCount += 1;
      await new Promise((resolve) => setTimeout(resolve, 150));
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<html><body><h1>Single OAuth Request</h1></body></html>",
      });
    });

    await page.goto("/login");
    const googleLink = page.getByRole("link", { name: /continue with google/i });
    await googleLink.dblclick();

    await expect(page.getByText("Single OAuth Request")).toBeVisible();
    expect(requestCount).toBe(1);
  });

  test("clicking Continue with Google clears stale web token and preserves safe next param", async ({
    page,
  }) => {
    let oauthStartRequestUrl: string | null = null;
    await page.route("**/api/auth/google*", async (route) => {
      oauthStartRequestUrl = route.request().url();
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<html><body><h1>OAuth Next Reached</h1></body></html>",
      });
    });

    await page.goto("/login?next=%2Fcommunity");
    await page.evaluate(() => {
      window.localStorage.setItem("cleancampus_auth_token", "stale-token");
    });

    const googleLink = page.getByRole("link", { name: /continue with google/i });
    await googleLink.click();

    await expect
      .poll(() => oauthStartRequestUrl, { timeout: 5_000 })
      .toContain("/api/auth/google?next=%2Fcommunity");
    await expect(page.getByText("OAuth Next Reached")).toBeVisible();
    const tokenAfterClick = await page.evaluate(() =>
      window.localStorage.getItem("cleancampus_auth_token"),
    );
    expect(tokenAfterClick).toBeNull();
  });
});
