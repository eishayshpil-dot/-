// Credit rules shown in the UI. The database (0003_rpc.sql) is authoritative;
// these mirror it so screens can explain balances before calling an RPC.

export type Affordability = { ok: true } | { ok: false; missing: number };

export function canAfford(balance: number, cost: number): Affordability {
  if (cost <= balance) return { ok: true };
  return { ok: false, missing: cost - balance };
}

/** Readings needed to cover a shortfall, given the reward per reading. */
export function readingsNeeded(missing: number, rewardPerReading: number): number {
  if (missing <= 0) return 0;
  if (rewardPerReading <= 0) return Infinity;
  return Math.ceil(missing / rewardPerReading);
}

/** Mirrors public.partial_refund(): refund the share of the panel that never read. */
export function partialRefund(cost: number, panelSize: number, completed: number): number {
  if (panelSize <= 0) return 0;
  const missing = Math.max(panelSize - completed, 0);
  return Math.floor((cost * missing) / panelSize);
}

/** Mirrors submit_response(): note below the minimum is rejected. */
export function noteMeetsMinimum(note: string, minChars: number): boolean {
  return note.trim().length >= minChars;
}

export type CreditReason = "welcome" | "reading" | "helpful_bonus" | "submission" | "refund" | "admin_adjust" | "quality_revoke";

export const CREDIT_REASON_LABEL: Record<CreditReason, string> = {
  welcome: "קרדיטי פתיחה",
  reading: "קריאה ושאלון",
  helpful_bonus: "בונוס ביקורת מועילה",
  submission: "הגשת פתיח",
  refund: "החזר",
  admin_adjust: "עדכון ידני",
  quality_revoke: "שלילה — בקרת איכות",
};
