import { requireMember } from "@/lib/session";

export default async function ReaderLayout({ children }: { children: React.ReactNode }) {
  await requireMember();
  return <div className="print-blocked">{children}</div>;
}
