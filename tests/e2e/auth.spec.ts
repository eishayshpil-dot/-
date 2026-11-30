import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const MAIL = path.resolve(".stack/mail");

function latestCode(email: string, after: number): string | null {
  if (!fs.existsSync(MAIL)) return null;
  const files = fs.readdirSync(MAIL).filter((f) => f.includes(email) && Number(f.split("-")[0]) >= after).sort();
  if (!files.length) return null;
  const raw = fs.readFileSync(path.join(MAIL, files.at(-1)!), "utf8");
  const html = raw.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  return html.match(/>\s*(\d{6})\s*</)?.[1] ?? null;
}

test.use({ userAgent: "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36 PetachAndroid/1.0" });

test("inside the Android app: sign in with the 6-digit email code (no Google button)", async ({ page }) => {
  const email = `app${Date.now()}@petach.local`;
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "כניסה עם Google" })).toHaveCount(0);
  const sent = Date.now() - 1000;
  await page.fill("#email", email);
  await page.getByRole("button", { name: "שלחו לי קישור כניסה" }).click();
  await expect(page.getByTestId("code-login")).toBeVisible();

  await page.fill("#code", "000000");
  await page.getByTestId("code-login").getByRole("button", { name: "כניסה" }).click();
  await expect(page.getByText("הקוד שגוי או שפג תוקפו")).toBeVisible();

  let code: string | null = null;
  await expect.poll(() => (code = latestCode(email, sent)), { timeout: 10_000 }).not.toBeNull();
  await page.fill("#code", code!);
  await page.getByTestId("code-login").getByRole("button", { name: "כניסה" }).click();
  await page.waitForURL(/onboarding/);
});

test.describe("email link opened in the phone browser (login started in the app)", () => {
  test.use({ userAgent: "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36" });
  test("offers a button that hands the code back to the app", async ({ page }) => {
    await page.goto("/auth/callback?code=abc123&next=/write");
    await expect(page).toHaveURL(/\/auth\/open-app/);
    await expect(page.getByTestId("open-app")).toHaveAttribute("href", "petach://auth?code=abc123&next=%2Fwrite");
  });
});
