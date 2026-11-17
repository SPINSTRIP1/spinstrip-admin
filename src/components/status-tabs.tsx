import { cn } from "@/lib/utils";

export interface StatusTab<T> {
  value: T;
  label: string;
  /** Shown as a badge when known. */
  count?: number;
}

/** Pill tabs with optional counts, scrollable on phones. */
export default function StatusTabs<T>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: StatusTab<T>[];
  value: T;
  onChange: (next: T) => void;
  /** Accessible name for the tab list. */
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="no-scrollbar -mx-1 flex max-w-full gap-2 overflow-x-auto px-1">
      {tabs.map((tab) => {
        const active = value === tab.value;
        return (
          <button
            key={tab.label}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.value)}
            className={cn(
              "inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-full border px-4 text-xs font-semibold transition-colors",
              active ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
            {tab.count !== undefined && (
              <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] tabular-nums", active ? "bg-white/20" : "bg-muted text-foreground")}>
                {tab.count.toLocaleString()}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
