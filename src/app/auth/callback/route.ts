import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const nextParam = url.searchParams.get("next") ?? "/read";
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/read";
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
    // The login was started inside the Android app (PKCE verifier lives there) but the email link opened in the
    // browser: offer to hand the code back to the app. Not inside the app itself, to avoid a loop.
    if (!request.headers.get("user-agent")?.includes("PetachAndroid")) {
      const open = new URL("/auth/open-app", url.origin);
      open.searchParams.set("code", code);
      open.searchParams.set("next", next);
      return NextResponse.redirect(open);
    }
  }
  return NextResponse.redirect(new URL("/login?error=link", url.origin));
}
