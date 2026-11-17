import { Hammer } from "lucide-react";
import PageHeader from "@/components/page-header";

/** Stand-in for a section that's being built: what it will do and the API it will use. */
export default function PlannedPage({
  title,
  subtitle,
  endpoints,
  note,
}: {
  title: string;
  subtitle: string;
  endpoints: string[];
  note?: string;
}) {
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      <div className="rounded-2xl border border-dashed bg-card p-6">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary">
            <Hammer className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-foreground">Being built</p>
            <p className="text-xs text-muted-foreground">This section will use:</p>
          </div>
        </div>
        <ul className="mt-4 space-y-1.5">
          {endpoints.map((endpoint) => (
            <li key={endpoint} className="rounded-lg bg-muted/60 px-3 py-2 font-mono text-[12px] text-foreground">
              {endpoint}
            </li>
          ))}
        </ul>
        {note && <p className="mt-4 text-xs text-muted-foreground">{note}</p>}
      </div>
    </>
  );
}
