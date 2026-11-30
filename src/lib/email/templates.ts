// Hebrew email templates. Plain, warm, second person plural-friendly.
type Payload = Record<string, unknown>;
type Email = { subject: string; text: string };

const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const TEMPLATES: Record<string, (p: Payload, name: string) => Email> = {
  report_ready: (p, name) => ({
    subject: `הדוח על "${p.title}" מוכן`,
    text: [
      `שלום ${name},`,
      ``,
      p.partial
        ? `תאריך היעד הגיע, ו-${p.readers} מתוך ${p.panel} קוראים הספיקו לקרוא את "${p.title}". הדוח מוכן עם מה שהתקבל${Number(p.refund) > 0 ? `, ו-${p.refund} קרדיטים הוחזרו לחשבון שלך` : ""}.`
        : `כל ${p.readers} הקוראים סיימו לקרוא את "${p.title}". הדוח מחכה לך.`,
      ``,
      `לצפייה בדוח: ${site()}/write/${p.submission_id}/report`,
      ``,
      `קריאה טובה,`,
      `צוות פתיח`,
    ].join("\n"),
  }),
  submission_approved: (p, name) => ({
    subject: `"${p.title}" נכנס לתור הקריאה`,
    text: `שלום ${name},\n\nהפתיח "${p.title}" אושר ונכנס לתור. נעדכן ברגע שהדוח יהיה מוכן.\n\n${site()}/write/${p.submission_id}\n\nצוות פתיח`,
  }),
  submission_rejected: (p, name) => ({
    subject: `לגבי "${p.title}"`,
    text: `שלום ${name},\n\nהפעם לא יכולנו להכניס את "${p.title}" לתור הקריאה.\nהסיבה: ${p.reason}\n\nהקרדיטים הוחזרו לחשבון שלך, ואפשר להגיש שוב בכל רגע.\n\nצוות פתיח`,
  }),
  new_assignment: (p, name) => ({
    subject: `שובץ לך פתיח חדש: "${p.title}"`,
    text: `שלום ${name},\n\nשמרנו לך מקום בפאנל של "${p.title}". יש לך 48 שעות לקרוא ולענות על השאלון.\n\n${site()}/read/${p.assignment_id}\n\nצוות פתיח`,
  }),
  claim_reminder: (p, name) => ({
    subject: `תזכורת: "${p.title}" מחכה לך`,
    text: `שלום ${name},\n\nנשארו פחות מ-24 שעות לסיים את הקריאה של "${p.title}". אחרי זה המקום חוזר לתור.\n\n${site()}/read\n\nצוות פתיח`,
  }),
  quality_warning: (p, name) => ({
    subject: `לגבי התגובה שלך על "${p.title}"`,
    text: `שלום ${name},\n\nבדקנו את התגובה שכתבת על "${p.title}", והיא נראתה לנו מהירה או כללית מהרגיל.${p.reason ? `\nהערה מהצוות: ${p.reason}` : ""}\n\nהכותבים בפתיח סומכים על קריאה מלאה ועל תשובות כנות ומפורטות, וזה מה שהופך את הדוח לשווה משהו. נשמח לראות את זה בקריאה הבאה.\n\nצוות פתיח`,
  }),
  quality_rejected: (p, name) => ({
    subject: `התגובה שלך על "${p.title}" לא נכללה בדוח`,
    text: `שלום ${name},\n\nהתגובה שכתבת על "${p.title}" לא עמדה בדרישות האיכות, ולכן היא לא נכללה בדוח והקרדיט עליה בוטל.\nהסיבה: ${p.reason}\n\nאם לדעתך מדובר בטעות, אפשר להשיב למייל הזה.\n\nצוות פתיח`,
  }),
  credits_received: (p, name) => ({
    subject: `קיבלת ${p.amount} ${Number(p.amount) === 1 ? "קרדיט" : "קרדיטים"}`,
    text: `שלום ${name},\n\nתודה על הקריאה של "${p.title}". ${Number(p.amount) === 1 ? "קרדיט אחד נוסף" : `${p.amount} קרדיטים נוספו`} לחשבון שלך.\n\n${site()}/credits\n\nצוות פתיח`,
  }),
};

export function renderEmail(template: string, payload: Payload, name: string): Email | null {
  const fn = TEMPLATES[template];
  return fn ? fn(payload, name || "קוראים יקרים") : null;
}
