import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, email: string, signup = false, next?: string) {
  await page.context().clearCookies();
  await page.goto(next ? `/login?${next}` : "/login");
  await page.fill("#dev-email", email);
  await page.fill("#dev-password", "password123");
  if (signup) await page.getByLabel("ליצור משתמש חדש אם לא קיים").check();
  await page.getByTestId("dev-login").getByRole("button", { name: "כניסה" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

async function setSetting(page: Page, key: string, value: string) {
  await page.goto("/admin/settings");
  const row = page.locator("form", { has: page.locator(`input[name="key"][value="${key}"]`) });
  await row.locator('[name="value"]').selectOption(value);
  await row.getByRole("button", { name: "שמירה" }).click();
  await expect(page.getByText("ההגדרה נשמרה")).toBeVisible();
}

test("invite-only signup with a house-reader bonus", async ({ page }) => {
  await login(page, "admin@petach.local");
  await setSetting(page, "invite_required", "true");
  await page.goto("/admin/invites");
  await page.fill("#count", "1");
  await page.fill("#prefix", "HOUSE");
  await page.fill("#bonus", "5");
  await page.getByRole("button", { name: "יצירה" }).click();
  const link = (await page.getByTestId("invite-link").first().textContent())!;
  const code = new URL(link).searchParams.get("invite")!;
  expect(code).toMatch(/^HOUSE-/);

  // without a code: blocked
  await login(page, `nocode${Date.now()}@petach.local`, true);
  await page.fill("#display_name", "בלי קוד");
  await page.fill("#birth_year", "1990");
  await page.locator('input[name="terms"]').check();
  await expect(page.locator("#invite_code")).toBeVisible();
  await page.locator("#invite_code").evaluate((el: HTMLInputElement) => el.removeAttribute("required"));
  await page.getByRole("button", { name: /מתחילים/ }).click();
  await expect(page.getByText("ההרשמה לפיילוט היא בהזמנה בלבד")).toBeVisible();

  // via the invite link: code is prefilled and the bonus lands
  await login(page, `house${Date.now()}@petach.local`, true, `invite=${code}`);
  await expect(page).toHaveURL(/onboarding\?invite=/);
  await expect(page.locator("#invite_code")).toHaveValue(code);
  await page.fill("#display_name", "קוראת בית");
  await page.fill("#birth_year", "1988");
  await page.locator("fieldset", { hasText: "מה אתם אוהבים לקרוא?" }).getByText("מתח ופשע").click();
  await page.locator('input[name="terms"]').check();
  await page.getByRole("button", { name: /מתחילים/ }).click();
  await page.waitForURL(/\/read/);
  await expect(page.getByTestId("credit-balance")).toHaveText("10");

  await login(page, "admin@petach.local");
  await setSetting(page, "invite_required", "false");
});

test("quality queue: rejecting a flagged review removes it from the report", async ({ page }) => {
  await login(page, "admin@petach.local");
  await page.goto("/admin/quality");
  const flag = page.getByTestId("quality-flag").filter({ hasText: "הבית ברחוב הנביאים" });
  await expect(flag).toContainText("לא גלל/ה עד הסוף");
  const title = (await flag.locator("a").first().textContent())!;
  await flag.getByPlaceholder(/סיבה/).fill("לא קרא/ה עד הסוף");
  await flag.getByRole("button", { name: "דחייה ושלילת קרדיט" }).click();
  await expect(page.getByText("הביקורת נדחתה והקרדיט בוטל")).toBeVisible();
  expect(title).toBe("הבית ברחוב הנביאים");

  await login(page, "noa@petach.local");
  await page.goto("/write");
  await page.getByRole("link", { name: /הבית ברחוב הנביאים/ }).click();
  await expect(page.getByTestId("reader-card")).toHaveCount(4);

  // report feedback
  const fb = page.getByTestId("report-feedback");
  await fb.getByRole("radio", { name: "כן" }).click();
  await fb.locator("textarea").fill("אקצר את החיפוש אחרי המפתח");
  await fb.getByRole("button", { name: "שליחה" }).click();
  await expect(fb.getByRole("button", { name: "נשמר, תודה!" })).toBeVisible();

  await login(page, "admin@petach.local");
  await page.goto("/admin/pilot");
  await expect(page.getByText("כן 1")).toBeVisible();
});
