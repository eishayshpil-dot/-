import { cn } from "@/lib/utils";

/** The bookmark ribbon — the one bold element of the design. Marks where a reader put the book down. */
export function Ribbon({ height = 120, width = 16, className, drop = false, faded = false }: { height?: number; width?: number; className?: string; drop?: boolean; faded?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn("ribbon-shape block bg-ribbon", drop && "ribbon-drop", faded && "opacity-35", className)}
      style={{ height, width }}
    />
  );
}
