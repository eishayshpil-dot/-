"use client";
import { useMemo } from "react";

/** Subtle, repeating watermark with the reader's code — deters screenshots, identifies leaks. */
export function Watermark({ code, night }: { code: string; night: boolean }) {
  const bg = useMemo(() => {
    const date = new Intl.DateTimeFormat("he-IL", { day: "2-digit", month: "2-digit", year: "2-digit" }).format(new Date());
    const fill = night ? "rgba(233,225,212,0.07)" : "rgba(34,30,26,0.06)";
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='260' height='170'><text x='20' y='110' transform='rotate(-24 130 85)' font-family='sans-serif' font-size='15' fill='${fill}'>פתיח · ${code} · ${date}</text></svg>`;
    return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
  }, [code, night]);
  return <div aria-hidden className="pointer-events-none fixed inset-0 z-20" style={{ backgroundImage: bg }} data-testid="watermark" data-code={code} />;
}
