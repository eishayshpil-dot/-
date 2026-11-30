"use client";
import { useRef } from "react";
import { useFormStatus } from "react-dom";
import { Button, type ButtonProps } from "@/components/ui/button";

/**
 * A form with several submit buttons that each send a different value for `field`.
 * (Submitter name/value isn't reliably forwarded to server actions, so we use a hidden input.)
 */
export function ActionForm({
  action,
  hidden,
  field,
  buttons,
  children,
  className,
}: {
  action: (form: FormData) => void | Promise<void>;
  hidden: Record<string, string>;
  field: string;
  buttons: { value: string; label: string; variant?: ButtonProps["variant"] }[];
  children?: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <form action={action} className={className}>
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <input ref={ref} type="hidden" name={field} defaultValue="" />
      {children}
      {buttons.map((b) => (
        <Choice key={b.value} {...b} onPick={() => ref.current && (ref.current.value = b.value)} />
      ))}
    </form>
  );
}

function Choice({ label, variant, onPick }: { label: string; variant?: ButtonProps["variant"]; onPick: () => void }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="sm" variant={variant ?? "outline"} disabled={pending} onClick={onPick}>
      {label}
    </Button>
  );
}
