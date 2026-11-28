"use client";
import { cn } from "@/lib/utils";

export type Genre = { id: number; name: string };

/** Multi-select chips backed by real checkboxes (keyboard + screen-reader friendly). */
export function GenrePicker({ name, genres, defaultValue = [], legend, hint }: { name: string; genres: Genre[]; defaultValue?: number[]; legend: string; hint?: string }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-ink">{legend}</legend>
      {hint ? <p className="mb-2 text-sm text-muted">{hint}</p> : null}
      <div className="flex flex-wrap gap-2">
        {genres.map((g) => (
          <label key={g.id} className="cursor-pointer">
            <input type="checkbox" name={name} value={g.id} defaultChecked={defaultValue.includes(g.id)} className="peer sr-only" />
            <span
              className={cn(
                "inline-flex min-h-10 items-center rounded-full border border-line bg-paper px-4 text-sm transition-colors",
                "peer-checked:border-accent peer-checked:bg-accent peer-checked:text-accent-ink",
                "peer-focus-visible:outline peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus)]",
              )}
            >
              {g.name}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
