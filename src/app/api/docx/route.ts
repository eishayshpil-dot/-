import { NextResponse } from "next/server";
import mammoth from "mammoth";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
const MAX_BYTES = 5 * 1024 * 1024;

/** Converts an uploaded .docx to plain text. The file itself is never stored. */
export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "צריך להתחבר." }, { status: 401 });

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "לא התקבל קובץ." }, { status: 400 });
  if (!file.name.toLowerCase().endsWith(".docx")) return NextResponse.json({ error: "אפשר להעלות רק קובץ ‎.docx" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "הקובץ גדול מ-5MB." }, { status: 400 });

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const { value } = await mammoth.extractRawText({ buffer });
    return NextResponse.json({ text: value });
  } catch {
    return NextResponse.json({ error: "לא הצלחנו לקרוא את הקובץ. אפשר להדביק את הטקסט ידנית." }, { status: 422 });
  }
}
