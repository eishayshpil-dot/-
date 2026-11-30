import { expect, test, type Page } from "@playwright/test";
import { Client } from "pg";

const DB = process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/petach";
// Thriller readers from supabase/seed.sql
const READERS = ["reader1", "reader2", "reader4", "reader5", "reader6"].map((r) => `${r}@petach.local`);

async function login(page: Page, email: string, signup = false) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.fill("#dev-email", email);
  await page.fill("#dev-password", "password123");
  if (signup) await page.getByLabel("ליצור משתמש חדש אם לא קיים").check();
  await page.getByTestId("dev-login").getByRole("button", { name: "כניסה" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

function opening(words: number) {
  const s = "הרכבת האחרונה יצאה מתחנת הלב בדיוק כשהבנתי שהמזוודה שלי נשארה על הרציף ובתוכה המכתב שאמא ביקשה שאשרוף".split(" ");
  const paras: string[] = [];
  for (let i = 0, p: string[] = []; i < words; i++) {
    p.push(s[i % s.length]);
    if (p.length === 80 || i === words - 1) {
      paras.push(p.join(" "));
      p = [];
    }
  }
  return paras.join("\n\n");
}

test("writer submits, 5 readers read, report opens and writer is emailed", async ({ page }) => {
  const title = `מבחן קצה ${Date.now()}`;
  const writerEmail = `writer${Date.now()}@petach.local`;

  // ── writer: sign up, onboard, submit (from a phone viewport)
  const started = Date.now();
  await login(page, writerEmail, true);
  await expect(page).toHaveURL(/onboarding/);
  await page.fill("#display_name", "כותבת בדיקה");
  await page.fill("#birth_year", "1990");
  await page.locator("fieldset", { hasText: "ומה אתם כותבים?" }).getByText("מתח ופשע").click();
  await page.locator('input[name="terms"]').check();
  await page.getByRole("button", { name: /מתחילים/ }).click();
  await page.waitForURL(/\/write|\/read/);
  await expect(page.getByTestId("credit-balance")).toHaveText("5");

  await page.goto("/write/new");
  await page.fill("#title", title);
  await page.selectOption("#genre_id", { label: "מתח ופשע" });
  await page.fill("#blurb", "בדיקה אוטומטית של זרימת ההגשה.");
  await page.getByRole("button", { name: "הלאה לטקסט" }).click();
  await page.fill("#text", opening(4000));
  await expect(page.locator("#word-count")).toContainText("4,000 מילים");
  await page.getByRole("button", { name: "הלאה", exact: true }).click();
  await page.fill("#key_question", "האם הפתיחה מותחת מספיק?");
  await page.locator('input[name="nda"]').check();
  await page.getByRole("button", { name: "הגשה לפאנל" }).click();
  await page.waitForURL(/\/write\/[0-9a-f-]+\?created=1/);
  expect(Date.now() - started).toBeLessThan(180_000);
  const submissionId = page.url().match(/write\/([0-9a-f-]+)/)![1];
  await expect(page.getByText("ממתין לאישור").first()).toBeVisible();
  await expect(page.getByTestId("credit-balance")).toHaveText("0");

  // writer with 0 credits sees how much is missing + link to the queue
  await page.goto("/write/new");
  await page.fill("#title", "שני");
  await page.selectOption("#genre_id", { label: "מתח ופשע" });
  await page.getByRole("button", { name: "הלאה לטקסט" }).click();
  await page.fill("#text", opening(3200));
  await page.getByRole("button", { name: "הלאה", exact: true }).click();
  await expect(page.getByTestId("missing-credits")).toContainText("חסרים לך 5 קרדיטים");
  await expect(page.getByTestId("missing-credits").getByRole("link", { name: "לתור הקריאה" })).toBeVisible();

  // ── admin approves
  await login(page, "admin@petach.local");
  await page.goto(`/admin/submissions/${submissionId}`);
  await page.getByTestId("approve").click();
  await expect(page.getByText("הפתיח אושר ונכנס לתור")).toBeVisible();

  // ── a reader outside the genre does not see it
  await login(page, "reader3@petach.local");
  await page.goto("/read");
  await expect(page.getByText(title)).toHaveCount(0);

  // ── 5 readers
  for (const [i, email] of READERS.entries()) {
    await login(page, email);
    await page.goto("/read");
    const card = page.getByTestId("queue").locator("li", { hasText: title });
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "לקחת לקריאה" }).click();
    await page.waitForURL(/\/read\/[0-9a-f-]+$/);
    await page.locator('input[name="agree"]').check();
    await page.getByRole("button", { name: "אישור והתחלת קריאה" }).click();
    await expect(page.getByTestId("reading-text")).toBeVisible();
    await expect(page.getByTestId("watermark")).toBeAttached();

    // copying is blocked
    const copied = await page.evaluate(() => {
      const el = document.querySelector("[data-testid=reading-text]")!;
      const ev = new ClipboardEvent("copy", { bubbles: true, cancelable: true });
      el.dispatchEvent(ev);
      return !ev.defaultPrevented;
    });
    expect(copied).toBe(false);

    // scroll to paragraph 20 and mark drop-off (first 4 readers)
    if (i < 4) {
      await page.locator('[data-pidx="20"]').evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.3));
      await page.getByTestId("dropoff-button").click();
      await expect(page.getByTestId("dropoff-marker")).toBeVisible();
    }

    await page.goto(page.url() + "/questionnaire");
    const next = () => page.getByRole("button", { name: "לשאלה הבאה" }).click();
    await page.locator("#q-continue").getByText(i < 3 ? "כן" : "לא", { exact: true }).click();
    await next();
    for (const k of ["ההוק", "הקול", "הבהירות", "הדמות הראשית", "הקצב"]) await page.locator("label", { has: page.getByLabel(`${k}: ${(i % 5) + 1}`, { exact: true }) }).click();
    await next();
    await page.fill("#in-about", "על אדם שמאבד מזוודה ומוצא את עצמו");
    await next();
    await next(); // strongest (optional)
    await next(); // weakest (optional)
    await page.fill("#in-key_answer", "כן, בעיקר בסוף");
    await next();
    await page.fill("#in-note", "הפתיחה מעניינת והקצב טוב ברוב הזמן, אבל באמצע הרגשתי שהטקסט חוזר על עצמו ושאני מחכה שמשהו יקרה. הייתי שמחה לעוד רגע של מתח לפני סוף הפרק.");
    await page.getByRole("button", { name: "שליחה וקבלת קרדיט" }).click();
    await page.waitForURL(/\/done/);
    await expect(page.getByTestId("credits-awarded")).toContainText("+1");
  }

  // ── report opened automatically, email queued and sent
  const db = new Client({ connectionString: DB });
  await db.connect();
  const { rows } = await db.query(
    `select s.status, o.status as email_status from submissions s
     left join email_outbox o on o.to_user = s.author_id and o.template = 'report_ready' and o.payload->>'submission_id' = s.id::text
     where s.id = $1`,
    [submissionId],
  );
  await db.end();
  expect(rows[0].status).toBe("report_ready");
  expect(rows[0].email_status).toBe("sent");

  await login(page, writerEmail);
  await page.goto(`/write/${submissionId}/report`);
  await expect(page.getByTestId("continue-score")).toContainText("3");
  await expect(page.getByTestId("continue-score")).toContainText("מתוך 5");
  await expect(page.getByTestId("reader-card")).toHaveCount(5);
  await expect(page.getByTestId("para-20")).toContainText("4 קריאות נעצרו כאן");
  await page.getByTestId("reader-card").first().getByRole("button", { name: "מועילה", exact: true }).click();
  await expect(page.getByText("סימנת שהתגובה הזו מועילה")).toBeVisible();
});
