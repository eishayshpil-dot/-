"use client";
import { useActionState } from "react";
import { resetUserPassword } from "@/app/actions/admin";
import { Alert } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";

export function ResetPassword({ userId }: { userId: string }) {
  const [state, action] = useActionState(resetUserPassword, null);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="user_id" value={userId} />
      <Input name="reason" placeholder="סיבה (למשל: שכחו את הסיסמה)" aria-label="סיבה לאיפוס" />
      <SubmitButton size="sm" variant="outline" className="w-full" pendingText="מאפסים…">
        יצירת סיסמה זמנית
      </SubmitButton>
      {state?.ok ? (
        <Alert tone="ok">
          הסיסמה הזמנית: <strong dir="ltr" className="font-mono text-base" data-testid="temp-password">{state.password}</strong>
          <br />
          מעבירים אותה למשתמש בערוץ פרטי. היא לא תוצג שוב, ואפשר לשנות אותה אחרי הכניסה בעמוד הפרופיל.
        </Alert>
      ) : null}
      {state && !state.ok ? <Alert tone="danger">{state.error}</Alert> : null}
    </form>
  );
}
