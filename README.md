# פתיח — פאנל קוראים לפתיחי ספרים

כותבים מעלים פתיח של 3,000–5,000 מילים, 5–8 קוראים אמיתיים קוראים אותו, והכותב/ת מקבל/ת דוח: כמה היו ממשיכים,
איפה איבדו עניין ומה הרגישו. **שלב 1: פיילוט חינמי בקרדיטים, בלי סליקה.**

## הרצה מקומית

דרישות: Node 20 ומעלה, ו-PostgreSQL 16 מותקן מקומית (`pg_ctlcluster`). לא צריך Docker.

```bash
npm install
```
```bash
npm run stack:reset
```
הפקודה מעלה Postgres, Auth, PostgREST ו-gateway בפורט 54321, יוצרת מסד חדש ומריצה seed. המפתחות נשמרים ב-`.stack/keys.env`.

```bash
cp .env.example .env.local
```
בקובץ `.env.local` צריך למלא את `NEXT_PUBLIC_SUPABASE_ANON_KEY` ואת `SUPABASE_SERVICE_ROLE_KEY` מתוך `.stack/keys.env`, ולהגדיר `NEXT_PUBLIC_DEV_PASSWORD_LOGIN=true`.

```bash
npm run dev
```

משתמשי דמו (סיסמה `password123`, בכניסת הפיתוח שבמסך הכניסה):

| משתמש | תפקיד |
|---|---|
| admin@petach.local | מנהל |
| noa@petach.local | כותבת. יש לה דוח מלא לדוגמה: "הבית ברחוב הנביאים" |
| yoav@petach.local | כותב. פתיח אחד בקריאה (3/5), ודוח חלקי |
| miri@petach.local | כותבת. פתיח בתור ופתיח שנדחה |
| reader1…12@petach.local | קוראים בז'אנרים שונים |

## בדיקות
```bash
npm test
```
```bash
npm run test:db
```
```bash
npm run build && npm run test:e2e
```
- `npm test`: בדיקות יחידה ללוגיקת הקרדיטים, לטקסט ולחישוב הדוח.
- `npm run test:db`: בדיקות RLS ובדיקת זרימה מלאה מול ה-DB. דורש שה-stack רץ.
- `npm run test:e2e`: הגשה, אישור, 5 קריאות, דוח ומייל, ובדיקת RTL ב-375px ובדסקטופ. כדאי להריץ אחרי `npm run stack:reset`.

## פריסה ל-Supabase אמיתי
1. יוצרים פרויקט ומריצים את `supabase/deploy.sql` (כל המיגרציות בקובץ אחד; מדריך מלא ב-`DEPLOY.md`). **לא** מריצים את `scripts/dev-stack/shim.sql`.
   אפשר להריץ את `supabase/seed.sql` לסביבת הדגמה.
2. ב-Auth מפעילים Email (Magic Link) ו-Google, ומגדירים Site URL ו-Redirect `https://<domain>/auth/callback`.
3. מגדירים משתני סביבה לפי `.env.example`, עם `NEXT_PUBLIC_DEV_PASSWORD_LOGIN=false`.
4. מגדירים Cron ל-`/api/cron` (ב-`vercel.json`: פעם ביום, כי זה מה שהתוכנית החינמית מאפשרת. להרצה כל 15 דקות: cron-job.org עם `Authorization: Bearer $CRON_SECRET`).
5. מנהל ראשון: `update profiles set role='admin' where email='...'`.

החלטות טכניות מתועדות ב-`DECISIONS.md`. הנחיות עבודה ל-Claude Code נמצאות ב-`CLAUDE.md`.
