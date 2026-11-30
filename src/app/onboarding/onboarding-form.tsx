"use client";
import Link from "next/link";
import { useActionState } from "react";
import { completeOnboarding } from "@/app/actions/profile";
import { GenrePicker, type Genre } from "@/components/genre-picker";
import { Field, Input } from "@/components/ui/field";
import { Alert } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";

export function OnboardingForm({ genres, defaultName, next, welcomeCredits, invite, inviteRequired }: { genres: Genre[]; defaultName: string; next?: string; welcomeCredits: number; invite?: string; inviteRequired: boolean }) {
  const [state, action] = useActionState(completeOnboarding, null);
  const year = new Date().getFullYear();
  return (
    <form action={action} className="space-y-7">
      <input type="hidden" name="next" value={next ?? ""} />
      {inviteRequired || invite ? (
        <Field label={inviteRequired ? "קוד הזמנה" : "קוד הזמנה (לא חובה)"} htmlFor="invite_code" hint="הפיילוט פתוח בהזמנה. הקוד הגיע אליכם במייל או בהודעה.">
          <Input id="invite_code" name="invite_code" defaultValue={invite} required={inviteRequired} dir="ltr" className="text-start font-mono uppercase" autoComplete="off" />
        </Field>
      ) : null}
      <Field label="שם תצוגה" htmlFor="display_name" hint="אפשר גם כינוי. הקוראים לא רואים את השם שלכם, והכותבים לא רואים את שם הקוראים.">
        <Input id="display_name" name="display_name" defaultValue={defaultName} maxLength={40} required autoComplete="nickname" />
      </Field>
      <Field label="שנת לידה" htmlFor="birth_year" hint="קריאה בפאנל פתוחה מגיל 18.">
        <Input id="birth_year" name="birth_year" type="number" inputMode="numeric" min={1900} max={year} required className="w-36" />
      </Field>
      <GenrePicker name="read_genres" genres={genres} legend="מה אתם אוהבים לקרוא?" hint="מהבחירה הזו ייבנה תור הקריאה שלכם. אפשר לשנות בכל רגע." />
      <GenrePicker name="write_genres" genres={genres} legend="ומה אתם כותבים?" hint="לא חובה, אם באתם רק לקרוא." />
      <label className="flex items-start gap-3 rounded-xl border border-line bg-paper p-4 text-sm leading-relaxed">
        <input type="checkbox" name="terms" required className="mt-1 size-5 shrink-0 accent-[var(--accent)]" />
        <span>
          קראתי ואני מסכים/ה ל<Link href="/terms" target="_blank" className="text-accent underline">תקנון</Link> ול
          <Link href="/privacy" target="_blank" className="text-accent underline">מדיניות הפרטיות</Link>. אני מתחייב/ת לשמור בסודיות כל טקסט שאקרא כאן, לא להעתיק, לצלם, לשתף
          או לפרסם אותו, ולא לפרסם ביקורות בתשלום על ספרים שקראתי במסגרת השירות.
        </span>
      </label>
      {state && !state.ok ? <Alert tone="danger">{state.error}</Alert> : null}
      <SubmitButton size="lg" className="w-full" pendingText="שומרים…">
        יאללה, מתחילים{welcomeCredits > 0 ? ` (+${welcomeCredits} קרדיטים)` : ""}
      </SubmitButton>
    </form>
  );
}
