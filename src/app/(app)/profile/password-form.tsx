"use client";
import { useActionState } from "react";
import { changePassword } from "@/app/actions/profile";
import { Alert } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";

export function PasswordForm() {
  const [state, action] = useActionState(changePassword, null);
  return (
    <form action={action} className="space-y-3">
      <Field label="סיסמה חדשה" htmlFor="new-password" hint="לפחות 8 תווים.">
        <Input id="new-password" name="password" type="password" autoComplete="new-password" minLength={8} required dir="ltr" className="text-start" />
      </Field>
      {state?.ok ? <Alert tone="ok">הסיסמה עודכנה.</Alert> : null}
      {state && !state.ok ? <Alert tone="danger">{state.error}</Alert> : null}
      <SubmitButton variant="outline">שינוי סיסמה</SubmitButton>
    </form>
  );
}
