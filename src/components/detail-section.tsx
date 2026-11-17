import React from "react";

/** Card with a heading and divided rows, used on record review pages. */
export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border bg-card p-5">
      <h2 className="mb-1 font-display text-sm font-bold text-foreground">{title}</h2>
      <div className="divide-y">{children}</div>
    </section>
  );
}

/** Label on the left, value on the right (stacked on phones). */
export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className="break-words font-medium text-foreground sm:text-right">{children}</span>
    </div>
  );
}

/** A link that opens in a new tab, or a dash when there's nothing to link to. */
export function ExternalLink({ href, label }: { href: string | null | undefined; label?: string }) {
  if (!href) return <span className="text-muted-foreground">—</span>;
  return (
    <a href={href.startsWith("http") ? href : `https://${href}`} target="_blank" rel="noreferrer" className="text-primary hover:underline">
      {label ?? href}
    </a>
  );
}
