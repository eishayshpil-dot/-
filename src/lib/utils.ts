import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const dateFmt = new Intl.DateTimeFormat("he-IL", { day: "numeric", month: "long", timeZone: "Asia/Jerusalem" });
const dateTimeFmt = new Intl.DateTimeFormat("he-IL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jerusalem" });

export const formatDate = (d: string | Date | null | undefined) => (d ? dateFmt.format(new Date(d)) : "—");
export const formatDateTime = (d: string | Date | null | undefined) => (d ? dateTimeFmt.format(new Date(d)) : "—");

/** "בעוד 3 ימים" / "בעוד 5 שעות" */
export function timeLeft(d: string | Date): string {
  const ms = new Date(d).getTime() - Date.now();
  if (ms <= 0) return "הזמן עבר";
  const h = Math.floor(ms / 3_600_000);
  if (h >= 48) return `בעוד ${Math.floor(h / 24)} ימים`;
  if (h >= 1) return `בעוד ${h} שעות`;
  return `בעוד ${Math.max(1, Math.floor(ms / 60_000))} דקות`;
}

export function plural(n: number, one: string, many: string) {
  return n === 1 ? one : `${n} ${many}`;
}
