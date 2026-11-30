# העלאת פתיח לאוויר: מדריך של כ-20 דקות

בסוף התהליך תהיה לפתיח כתובת אינטרנט קבועה, למשל `petach.vercel.app`. אפשר לפתוח אותה בכל טלפון ולהתקין אותה כאפליקציה.
שני השירותים חינמיים בתוכנית הבסיסית.

## 1. מסד הנתונים: Supabase (כ-7 דקות)
1. נכנסים ל-https://supabase.com ונרשמים עם GitHub.
2. לוחצים **New project**:
   - שם: `petach`.
   - סיסמה חזקה למסד הנתונים. שומרים אותה אצלכם, לא שולחים אותה לאף אחד.
   - אזור: **Frankfurt (eu-central-1)**, הקרוב לישראל.
3. כשהפרויקט מוכן: בתפריט הצד **SQL Editor** ← **New query**. מדביקים את כל התוכן של הקובץ `supabase/deploy.sql` מהריפו ולוחצים **Run**.
   - כדי להעתיק: ב-GitHub פותחים את הקובץ ולוחצים על כפתור ההעתקה (Copy raw file).
   - הודעות `NOTICE` הן תקינות. התוצאה צריכה להיות `Success`.
4. **Authentication ← Sign In / Providers ← Email**: מוודאים שהאפשרות מופעלת. כך עובדת הכניסה בקישור למייל (Magic Link).
   **Authentication ← Emails ← Templates**: בתבניות **Magic Link** ו-**Confirm signup** מדביקים את התוכן של `supabase/email-templates/magic-link.html` ושל `confirm-signup.html`.
   בלי השלב הזה המייל לא כולל קוד בן 6 ספרות, ואי אפשר להיכנס מאפליקציית האנדרואיד.
5. **Authentication ← URL Configuration**: את השדות האלה ממלאים רק אחרי שלב 2, כשתהיה כתובת מ-Vercel.
   - **Site URL**: `https://<הכתובת-שלכם>.vercel.app`
   - **Redirect URLs**: `https://<הכתובת-שלכם>.vercel.app/auth/callback`
6. **Project Settings ← API**: משאירים את הדף פתוח. בשלב 2 צריך ממנו את `Project URL`, את המפתח `anon public` ואת המפתח `service_role`.

## 2. האפליקציה: Vercel (כ-7 דקות)
1. נכנסים ל-https://vercel.com ונרשמים עם GitHub.
2. **Add New ← Project** ← בוחרים את הריפו `eishayshpil-dot/-` ← **Import**.
3. לפני הלחיצה על Deploy, פותחים את **Environment Variables** ומוסיפים:

| שם | ערך |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | ה-Project URL מ-Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | המפתח anon public |
| `SUPABASE_SERVICE_ROLE_KEY` | המפתח service_role (**סודי**, אסור לשתף) |
| `NEXT_PUBLIC_SITE_URL` | `https://<הכתובת-שלכם>.vercel.app` (אפשר לעדכן אחרי הפריסה הראשונה) |
| `CRON_SECRET` | מחרוזת אקראית ארוכה כלשהי |
| `NEXT_PUBLIC_DEV_PASSWORD_LOGIN` | `false` |
| `EMAIL_FROM` | `פתיח <onboarding@resend.dev>` (אפשר לשנות אחר כך) |
| `RESEND_API_KEY` | לא חובה. אפשר להשאיר ריק בהתחלה |

4. **Deploy**. אחרי כדקה וחצי מתקבלת כתובת.
5. חוזרים ל-Supabase, ממלאים את שלב 1.5 עם הכתובת החדשה, ומעדכנים ב-Vercel את `NEXT_PUBLIC_SITE_URL`. אחרי זה: **Deployments ← Redeploy**.

## 3. הפיכה למנהל (כ-2 דקות)
1. נכנסים לאפליקציה בכתובת החדשה ונרשמים עם המייל שלכם.
2. ב-Supabase ← SQL Editor מריצים:
   ```sql
   update profiles set role = 'admin' where email = 'המייל-שלכם@gmail.com';
   ```
3. מרעננים את האפליקציה. מופיע כפתור המגן, והוא מוביל לממשק הניהול.

## 4. התקנה בטלפון
- **אייפון (Safari)**: פותחים את הכתובת ← כפתור השיתוף ← **הוספה למסך הבית**.
- **אנדרואיד (Chrome)**: פותחים את הכתובת ← תפריט ⋮ ← **התקנת אפליקציה**.

האייקון של פתיח יופיע במסך הבית, והאפליקציה תיפתח במסך מלא.

## 4א. אפליקציית אנדרואיד (APK)
ההוראות המלאות נמצאות ב-`android/README.md`. בקצרה: מעבירים את קובץ ה-APK לטלפון ומתקינים. בפתיחה הראשונה מקלידים את כתובת האתר, ונכנסים עם הקוד שמגיע במייל.

## 5. לפני שפותחים לכותבים
- ממשק ניהול ← **הגדרות** ← "הרשמה רק עם קוד הזמנה" = כן.
- ממשק ניהול ← **קודי הזמנה**: יוצרים קודים עם קידומת `HOUSE` ובונוס קרדיטים לקוראי הבית, ואחריהם קודים עם קידומת `WRITER` לכותבים.
- **מיילים:** Supabase שולח מיילי כניסה בעצמו, עם מגבלה של כמה מיילים בשעה. בשביל פיילוט אמיתי: נרשמים ל-https://resend.com, מאמתים דומיין, ומגדירים את `RESEND_API_KEY` ב-Vercel ואת SMTP ב-Supabase (Authentication ← Emails ← SMTP).
- **משימה מתוזמנת:** בתוכנית החינמית של Vercel היא רצה פעם ביום, ב-03:00. כדי להריץ אותה כל 15 דקות: יוצרים משימה בחינם ב-https://cron-job.org לכתובת `https://<הכתובת>/api/cron` עם הכותרת `Authorization: Bearer <CRON_SECRET>`.
- **כניסה עם Google (לא חובה):** Supabase ← Authentication ← Providers ← Google. ההנחיות מופיעות שם.
