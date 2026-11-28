import { expect, test } from "@playwright/test";

for (const vp of [{ name: "mobile", width: 375, height: 800 }, { name: "desktop", width: 1280, height: 900 }]) {
  test(`no horizontal overflow and RTL on key pages (${vp.name})`, async ({ page }) => {
    await page.setViewportSize(vp);
    await page.context().clearCookies();
    await page.goto("/login");
    await page.fill("#dev-email", "noa@petach.local");
    await page.fill("#dev-password", "password123");
    await page.getByTestId("dev-login").getByRole("button", { name: "כניסה" }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/login"));
    for (const path of ["/", "/read", "/write", "/write/new", "/credits", "/profile"]) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.dir)).toBe("rtl");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${path} overflows by ${overflow}px`).toBeLessThanOrEqual(0);
    }
  });
}
