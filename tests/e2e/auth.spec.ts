import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("sign up once with a username, stay signed in, sign in again later", async ({ page, browser }) => {
  const username = `user${Date.now() % 1e9}`;
  await login(page, username, { signup: true });
  await expect(page).toHaveURL(/onboarding/);

  // the session survives a new tab in the same browser (no login again)
  const again = await page.context().newPage();
  await again.goto("/read");
  await expect(again).toHaveURL(/onboarding/);

  // a taken username is refused
  const other = await browser.newContext();
  const p2 = await other.newPage();
  await p2.goto("/login?mode=signup");
  await p2.locator("#username").fill(username.toUpperCase());
  await p2.locator("#password").fill("password123");
  await p2.getByRole("button", { name: "יצירת חשבון" }).click();
  await expect(p2.getByText("שם המשתמש הזה כבר תפוס")).toBeVisible();

  // wrong password, then the right one
  await p2.getByRole("tab", { name: "כניסה" }).click();
  await p2.locator("#username").fill(username);
  await p2.locator("#password").fill("wrong-password");
  await p2.getByRole("button", { name: "כניסה" }).click();
  await expect(p2.getByText("שם המשתמש או הסיסמה שגויים")).toBeVisible();
  await p2.locator("#password").fill("password123");
  await p2.getByRole("button", { name: "כניסה" }).click();
  await p2.waitForURL(/onboarding|read/);
  await other.close();
});

test("Hebrew usernames work and invalid ones are explained", async ({ page }) => {
  await page.goto("/login?mode=signup");
  await page.locator("#username").fill("עם רווח");
  await page.locator("#password").fill("password123");
  await page.getByRole("button", { name: "יצירת חשבון" }).click();
  await expect(page.getByText("בלי רווחים").first()).toBeVisible();
  await login(page, `נועה${Date.now() % 1e6}`, { signup: true });
  await expect(page).toHaveURL(/onboarding/);
});

test("admin can issue a temporary password", async ({ page }) => {
  await login(page, "admin");
  await page.goto("/admin/users?q=reader12");
  await page.getByRole("link", { name: "נדב" }).click();
  await page.getByRole("button", { name: "יצירת סיסמה זמנית" }).click();
  const temp = (await page.getByTestId("temp-password").textContent())!;
  expect(temp.length).toBeGreaterThan(8);
  await page.context().clearCookies();
  await page.goto("/login");
  await page.locator("#username").fill("reader12");
  await page.locator("#password").fill(temp);
  await page.getByRole("button", { name: "כניסה" }).click();
  await page.waitForURL(/read/);
});
