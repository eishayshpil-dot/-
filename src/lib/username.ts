// Usernames replace email login. Supabase Auth still needs an email-shaped identifier, so each username maps to a
// deterministic internal address that never receives mail. Keep in sync with public.auth_email_for() in SQL.

export const USERNAME_RULES = "3 עד 24 תווים: אותיות בעברית או באנגלית, ספרות, נקודה, מקף או קו תחתון. בלי רווחים.";
export const AUTH_EMAIL_DOMAIN = "u.petach.app";

export function normalizeUsername(raw: string): string {
  return raw.normalize("NFC").trim().toLowerCase();
}

export function usernameError(raw: string): string | null {
  const u = normalizeUsername(raw);
  if (u.length < 3) return "שם המשתמש קצר מדי (לפחות 3 תווים).";
  if (u.length > 24) return "שם המשתמש ארוך מדי (עד 24 תווים).";
  if (!/^[a-z0-9א-ת._-]+$/.test(u)) return "אפשר להשתמש רק באותיות, ספרות, נקודה, מקף וקו תחתון, בלי רווחים.";
  if (!/[a-z0-9א-ת]/.test(u)) return "שם המשתמש צריך לכלול לפחות אות או ספרה.";
  return null;
}

export function authEmailFor(raw: string): string {
  const hex = Array.from(new TextEncoder().encode(normalizeUsername(raw)), (b) => b.toString(16).padStart(2, "0")).join("");
  return `u-${hex}@${AUTH_EMAIL_DOMAIN}`;
}

export function isInternalEmail(email: string | null | undefined): boolean {
  return !!email && email.endsWith(`@${AUTH_EMAIL_DOMAIN}`);
}

export const PASSWORD_MIN = 8;
