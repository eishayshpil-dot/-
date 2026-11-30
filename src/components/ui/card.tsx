import * as React from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("sheet p-5 sm:p-6", className)} {...props} />;
}

export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn("font-display text-xl text-ink", className)} {...props} />;
}

export function Badge({ className, tone = "neutral", ...props }: React.HTMLAttributes<HTMLSpanElement> & { tone?: "neutral" | "accent" | "ok" | "warn" | "danger" }) {
  const tones = {
    neutral: "bg-line/70 text-ink",
    accent: "bg-accent-soft text-accent",
    ok: "bg-ok-soft text-ok",
    warn: "bg-warn-soft text-warn",
    danger: "bg-danger-soft text-danger",
  };
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold", tones[tone], className)} {...props} />;
}

export function Alert({ className, tone = "accent", ...props }: React.HTMLAttributes<HTMLDivElement> & { tone?: "accent" | "ok" | "warn" | "danger" }) {
  const tones = {
    accent: "border-accent bg-accent-soft text-ink",
    ok: "border-ok bg-ok-soft text-ink",
    warn: "border-warn bg-warn-soft text-ink",
    danger: "border-danger bg-danger-soft text-ink",
  };
  return <div role="status" className={cn("rounded-lg border-s-4 px-4 py-3 text-sm leading-relaxed", tones[tone], className)} {...props} />;
}

export function EmptyState({ title, children, action, art }: { title: string; children?: React.ReactNode; action?: React.ReactNode; art?: React.ReactNode }) {
  return (
    <div className="sheet ruled px-6 py-10 text-center">
      {art ? <div className="mx-auto mb-4 w-32 text-accent">{art}</div> : null}
      <p className="font-display text-2xl text-ink">{title}</p>
      {children ? <div className="mx-auto mt-2 max-w-sm text-sm text-muted">{children}</div> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-3xl leading-tight text-ink sm:text-4xl">{title}</h1>
        {subtitle ? <p className="mt-1 text-muted">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}
