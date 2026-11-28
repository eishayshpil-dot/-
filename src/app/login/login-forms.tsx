"use client";
import { useActionState } from "react";
import { devPasswordLogin, sendMagicLink, signInWithGoogle } from "@/app/actions/auth";
import { Field, Input } from "@/components/ui/field";
import { Alert } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { Button } from "@/components/ui/button";

export function LoginForms({ next, devLogin }: { next: string; devLogin: boolean }) {
  const [magic, magicAction] = useActionState(sendMagicLink, null);
  const [dev, devAction] = useActionState(devPasswordLogin, null);

  if (magic?.ok) {
    return (
      <Alert tone="ok" className="text-base">
        שלחנו לך קישור כניסה במייל. אפשר לסגור את החלון הזה ולפתוח את הקישור מהמייל.
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      <form action={magicAction} className="space-y-3">
        <input type="hidden" name="next" value={next} />
        <Field label="מייל" htmlFor="email">
          <Input id="email" name="email" type="email" inputMode="email" autoComplete="email" required dir="ltr" className="text-start" />
        </Field>
        {magic && !magic.ok ? <Alert tone="danger">{magic.error}</Alert> : null}
        <SubmitButton className="w-full" pendingText="שולחים…">
          שלחו לי קישור כניסה
        </SubmitButton>
      </form>

      <div className="flex items-center gap-3 text-sm text-muted">
        <span className="h-px flex-1 bg-line" /> או <span className="h-px flex-1 bg-line" />
      </div>

      <form action={signInWithGoogle}>
        <input type="hidden" name="next" value={next} />
        <Button type="submit" variant="outline" className="w-full">
          כניסה עם Google
        </Button>
      </form>

      {devLogin ? (
        <details className="rounded-xl border border-dashed border-line p-4" open>
          <summary className="cursor-pointer text-sm font-medium text-muted">כניסת פיתוח (סיסמה)</summary>
          <form action={devAction} className="mt-3 space-y-3" data-testid="dev-login">
            <input type="hidden" name="next" value={next} />
            <Field label="מייל" htmlFor="dev-email">
              <Input id="dev-email" name="email" type="email" required dir="ltr" className="text-start" />
            </Field>
            <Field label="סיסמה" htmlFor="dev-password" hint="משתמשי הדמו: password123">
              <Input id="dev-password" name="password" type="password" required dir="ltr" className="text-start" />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="signup" className="size-4 accent-[var(--accent)]" /> ליצור משתמש חדש אם לא קיים
            </label>
            {dev && !dev.ok ? <Alert tone="danger">{dev.error}</Alert> : null}
            <SubmitButton variant="soft" className="w-full">
              כניסה
            </SubmitButton>
          </form>
        </details>
      ) : null}
    </div>
  );
}
