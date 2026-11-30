import type { Page } from "@playwright/test";

/** Signs in (or signs up) with a username. Accepts "noa" or the old "noa@petach.local" form. */
export async function login(page: Page, user: string, opts: { signup?: boolean; query?: string } = {}) {
  const username = user.split("@")[0];
  await page.context().clearCookies();
  await page.goto(`/login${opts.query ? `?${opts.query}` : ""}`);
  if (opts.signup && !(opts.query ?? "").includes("invite")) await page.getByRole("tab", { name: "הרשמה" }).click();
  const form = page.getByTestId(opts.signup ? "signup-form" : "signin-form");
  await form.locator("#username").fill(username);
  await form.locator("#password").fill("password123");
  await form.getByRole("button", { name: opts.signup ? "יצירת חשבון" : "כניסה" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}
