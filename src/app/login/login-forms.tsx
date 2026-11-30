"use client";
import { useActionState, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { signIn, signUp } from "@/app/actions/auth";
import { Field, Input } from "@/components/ui/field";
import { Alert } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { PASSWORD_MIN, USERNAME_RULES } from "@/lib/username";
import { cn } from "@/lib/utils";

type Mode = "signin" | "signup";

export function LoginForms({ next, invite, initialMode = "signin" }: { next: string; invite?: string; initialMode?: Mode }) {
  const [mode, setMode] = useState<Mode>(invite ? "signup" : initialMode);
  const [inState, inAction] = useActionState(signIn, null);
  const [upState, upAction] = useActionState(signUp, null);
  const [show, setShow] = useState(false);
  const [username, setUsername] = useState("");
  const state = mode === "signin" ? inState : upState;

  return (
    <div>
      <div role="tablist" aria-label="כניסה או הרשמה" className="mb-6 grid grid-cols-2 rounded-full bg-accent-soft p-1">
        {(
          [
            ["signin", "כניסה"],
            ["signup", "הרשמה"],
          ] as const
        ).map(([m, label]) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={cn("rounded-full py-2 text-base font-semibold transition-colors", mode === m ? "bg-accent text-accent-ink" : "text-accent")}
          >
            {label}
          </button>
        ))}
      </div>

      <form action={mode === "signin" ? inAction : upAction} className="space-y-4" data-testid={mode === "signin" ? "signin-form" : "signup-form"} key={mode}>
        <input type="hidden" name="next" value={next} />
        {invite ? <input type="hidden" name="invite" value={invite} /> : null}
        <Field label="שם משתמש" htmlFor="username" hint={mode === "signup" ? USERNAME_RULES : undefined}>
          <Input id="username" name="username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required maxLength={24} />
        </Field>
        <Field label="סיסמה" htmlFor="password" hint={mode === "signup" ? `לפחות ${PASSWORD_MIN} תווים. הדפדפן או הטלפון יזכרו אותה בשבילכם.` : undefined}>
          <div className="relative">
            <Input
              id="password"
              name="password"
              type={show ? "text" : "password"}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              required
              minLength={mode === "signup" ? PASSWORD_MIN : undefined}
              dir="ltr"
              className="pe-12 text-start"
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              className="absolute inset-y-0 end-0 flex w-12 items-center justify-center text-muted"
              aria-label={show ? "הסתרת הסיסמה" : "הצגת הסיסמה"}
            >
              {show ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
            </button>
          </div>
        </Field>
        {state && !state.ok ? <Alert tone="danger">{state.error}</Alert> : null}
        <SubmitButton size="lg" className="w-full" pendingText={mode === "signin" ? "נכנסים…" : "יוצרים חשבון…"}>
          {mode === "signin" ? "כניסה" : "יצירת חשבון"}
        </SubmitButton>
      </form>

      <p className="mt-5 text-center text-sm text-muted">
        {mode === "signin" ? (
          <>
            עוד אין לכם חשבון?{" "}
            <button type="button" className="font-semibold text-accent underline" onClick={() => setMode("signup")}>
              להרשמה
            </button>
          </>
        ) : (
          "אחרי ההרשמה תישארו מחוברים במכשיר הזה, ולא תצטרכו להיכנס שוב."
        )}
      </p>
    </div>
  );
}
