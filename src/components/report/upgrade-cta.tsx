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
    <section className="rounded-2xl border border-accent/30 bg-accent-soft p-6 no-print">
      <h2 className="font-serif text-xl font-bold">רוצים לדעת מה קורה הלאה?</h2>
      <p className="mt-1 text-sm">אותו פאנל יכול לקרוא גם את פרקים 2–3, או את כל כתב היד.</p>
      {clicked ? (
        <p className="mt-4 text-sm font-medium" role="status">
          רשמנו את הבקשה. האפשרות הזו תיפתח בשלב הבא של הפיילוט, ונעדכן אותך ראשונים.
        </p>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => click("chapters_2_3")}>
            קריאה של פרקים 2–3
          </Button>
          <Button size="sm" variant="outline" onClick={() => click("full")}>
            קריאה מלאה
          </Button>
        </div>
      )}
    </section>
  );
}
