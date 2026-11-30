import { expect, test } from "@playwright/test";
import { login } from "./helpers";

for (const vp of [{ name: "mobile", width: 375, height: 800 }, { name: "desktop", width: 1280, height: 900 }]) {
  test(`no horizontal overflow and RTL on key pages (${vp.name})`, async ({ page }) => {
    await page.setViewportSize(vp);
    await login(page, "noa");
    for (const path of ["/", "/read", "/write", "/write/new", "/credits", "/profile"]) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.dir)).toBe("rtl");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${path} overflows by ${overflow}px`).toBeLessThanOrEqual(0);
    }
  });
}

test("admin pages don't overflow on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await login(page, "admin");
  for (const path of ["/admin", "/admin/pilot", "/admin/quality", "/admin/invites", "/admin/settings", "/admin/submissions", "/admin/users", "/admin/audit"]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${path} overflows by ${overflow}px`).toBeLessThanOrEqual(0);
  }
});
