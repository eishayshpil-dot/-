import { LegalPage } from "@/components/layout/legal-page";
export const metadata = { title: "הצהרת נגישות" };
export default function Accessibility() {
  return (
    <LegalPage title="הצהרת נגישות">
      <p>[PLACEHOLDER] אנחנו פועלים להנגיש את פתיח בהתאם לתקן הישראלי 5568 ולהנחיות WCAG 2.1 ברמה AA.</p>
      <h2>מה עשינו</h2>
      <ul>
        <li>ממשק מלא מימין לשמאל, עם ניווט מקלדת ומיקוד נראה.</li>
        <li>קישור ״דילוג לתוכן הראשי״ בכל עמוד.</li>
        <li>ניגודיות צבעים לפי הנחיות AA, וגודל גופן מתכוונן ומצב לילה במסך הקריאה.</li>
        <li>תוויות לכל שדות הטפסים והודעות שגיאה טקסטואליות.</li>
        <li>כיבוד הגדרת ״הפחתת תנועה״ של מערכת ההפעלה.</li>
      </ul>
      <h2>פרטי קשר בנושא נגישות</h2>
      <p>[PLACEHOLDER] שם, טלפון ומייל לפניות בנושא נגישות.</p>
      <p>[PLACEHOLDER] תאריך עדכון ההצהרה: ____</p>
    </LegalPage>
  );
}
