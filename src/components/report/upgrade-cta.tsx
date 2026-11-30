"use client";
import { useState } from "react";
import { trackEvent } from "@/app/actions/profile";
import { Button } from "@/components/ui/button";

export function UpgradeCta({ submissionId }: { submissionId: string }) {
  const [clicked, setClicked] = useState<string | null>(null);
  const click = (kind: string) => {
    setClicked(kind);
    void trackEvent("upgrade_clicked", { submission_id: submissionId, kind });
  };
  return (
    <section className="rounded-[3px] bg-accent p-6 text-accent-ink sm:p-8 no-print">
      <h2 className="font-display text-xl">רוצים לדעת מה קורה הלאה?</h2>
      <p className="mt-1 text-sm">אותו פאנל יכול לקרוא גם את פרקים 2–3, או את כל כתב היד.</p>
      {clicked ? (
        <p className="mt-4 text-sm font-medium" role="status">
          רשמנו את הבקשה. האפשרות הזו תיפתח בשלב הבא של הפיילוט, ונעדכן אותך ראשונים.
        </p>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" className="bg-accent-ink text-accent" onClick={() => click("chapters_2_3")}>
            קריאה של פרקים 2–3
          </Button>
          <Button size="sm" variant="outline" className="border-accent-ink text-accent-ink hover:bg-white/10" onClick={() => click("full")}>
            קריאה מלאה
          </Button>
        </div>
      )}
    </section>
  );
}
