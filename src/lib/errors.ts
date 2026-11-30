// Maps database error codes (raised in 0003_rpc.sql) to Hebrew messages.
const MESSAGES: Record<string, string> = {
  NOT_AUTHENTICATED: "צריך להתחבר כדי להמשיך.",
  SUSPENDED: "החשבון מושעה. אפשר לפנות אלינו לבירור.",
  FORBIDDEN: "אין לך הרשאה לפעולה הזו.",
  NOT_FOUND: "לא מצאנו את מה שחיפשת.",
  NOT_ONBOARDED: "כדאי להשלים קודם את הפרופיל.",
  DISPLAY_NAME_REQUIRED: "צריך לבחור שם תצוגה.",
  READER_MUST_BE_ADULT: "קריאה בפאנל פתוחה מגיל 18 ומעלה.",
  TITLE_REQUIRED: "חסרה כותרת.",
  INVALID_GENRE: "צריך לבחור ז׳אנר.",
  TEXT_REQUIRED: "חסר טקסט.",
  TOO_MANY_PARAGRAPHS: "יש יותר מדי פסקאות. אולי הטקסט הודבק עם שבירות שורה מיותרות?",
  TOO_FEW_WORDS: "הפתיח קצר מדי.",
  TOO_MANY_WORDS: "הפתיח ארוך מדי.",
  INVALID_PACKAGE: "החבילה שנבחרה לא זמינה.",
  PACKAGE_NOT_AVAILABLE: "החבילה הזו תיפתח בהמשך.",
  INSUFFICIENT_CREDITS: "אין מספיק קרדיטים.",
  NOT_OPEN: "הפתיח הזה כבר לא פתוח לקריאה.",
  OWN_SUBMISSION: "אי אפשר לקרוא פתיח שכתבת בעצמך.",
  ALREADY_TAKEN: "כבר לקחת את הפתיח הזה.",
  PANEL_FULL: "הפאנל של הפתיח הזה כבר מלא.",
  TOO_MANY_ACTIVE: "יש לך כבר את המספר המרבי של קריאות פתוחות. כדאי לסיים אחת קודם.",
  NDA_REQUIRED: "צריך לאשר את התחייבות הסודיות לפני הקריאה.",
  INVALID_PARAGRAPH: "הפסקה לא נמצאה.",
  ASSIGNMENT_CLOSED: "הקריאה הזו כבר נסגרה.",
  ANSWER_CONTINUE: "חסרה תשובה לשאלה המרכזית: האם הייתם ממשיכים?",
  ANSWER_RATINGS: "צריך לדרג את כל חמשת הקריטריונים.",
  ANSWER_ABOUT: "חסר משפט על מה הספר.",
  ANSWER_TOO_LONG: "אחת התשובות ארוכה מדי.",
  ANSWER_NOTE: "ההערה החופשית צריכה להיות באורך 125 תווים לפחות.",
  ANSWER_KEY: "חסרה תשובה לשאלה של הכותב/ת.",
  ALREADY_RATED: "כבר דירגת את התגובה הזו.",
  INVALID_STATUS: "הפעולה לא אפשרית בסטטוס הנוכחי.",
  REASON_REQUIRED: "צריך לציין סיבה.",
  INVALID_AMOUNT: "סכום לא תקין.",
  NEGATIVE_BALANCE: "היתרה לא יכולה לרדת מתחת לאפס.",
  INVALID_DATE: "התאריך צריך להיות בעתיד.",
  INVITE_REQUIRED: "ההרשמה לפיילוט היא בהזמנה בלבד. צריך קוד הזמנה.",
  INVALID_INVITE: "קוד ההזמנה לא תקין, פג תוקף או כבר נוצל.",
  INVALID: "ערך לא תקין.",
  CANNOT_DEMOTE_SELF: "אי אפשר להוריד הרשאות או להשעות את עצמך.",
};

export type ParsedError = { code: string; detail?: string; message: string };

export function parseDbError(err: unknown): ParsedError {
  const raw =
    typeof err === "string" ? err : err && typeof err === "object" && "message" in err ? String((err as { message: unknown }).message) : "";
  const [code, detail] = raw.split(":");
  const message = MESSAGES[code] ?? "משהו השתבש. כדאי לנסות שוב בעוד רגע.";
  return { code: MESSAGES[code] ? code : "UNKNOWN", detail, message };
}
