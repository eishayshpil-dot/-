"use client";
import { useActionState } from "react";
import { fileFlag } from "@/app/actions/profile";
import { Alert } from "@/components/ui/card";
import { Field, Select, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";

export function ReportForm({ submissions }: { submissions: { id: string; title: string }[] }) {
  const [state, action] = useActionState(fileFlag, null);
  if (state?.ok) return <Alert tone="ok">תודה. הדיווח התקבל, ונחזור אליך אם נצטרך פרטים נוספים.</Alert>;
  return (
    <form action={action} className="space-y-5">
      <Field label="סוג הדיווח" htmlFor="kind">
        <Select id="kind" name="kind" defaultValue="leak">
          <option value="leak">דליפה של טקסט</option>
          <option value="review_quality">ביקורת לא ראויה</option>
          <option value="other">אחר</option>
        </Select>
      </Field>
      {submissions.length ? (
        <Field label="איזה פתיח? (לא חובה)" htmlFor="submission_id">
          <Select id="submission_id" name="submission_id" defaultValue="">
            <option value="">—</option>
            {submissions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      <Field label="מה קרה?" htmlFor="details" hint="קישורים, צילומי מסך או כל פרט שיעזור לנו לבדוק.">
        <Textarea id="details" name="details" rows={5} required maxLength={2000} />
      </Field>
      {state && !state.ok ? <Alert tone="danger">{state.error}</Alert> : null}
      <SubmitButton>שליחת דיווח</SubmitButton>
    </form>
  );
}
