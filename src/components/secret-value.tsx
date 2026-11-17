"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

/** NIN / BVN and similar: masked to the last 4 characters until revealed. */
export default function SecretValue({ value }: { value: string | null | undefined }) {
  const [shown, setShown] = useState(false);
  if (!value) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="inline-flex items-center gap-2">
      <span className="font-mono tabular-nums">{shown ? value : `•••••••${value.slice(-4)}`}</span>
      <button
        type="button"
        onClick={() => setShown((prev) => !prev)}
        aria-label={shown ? "Hide" : "Show"}
        className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        {shown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
      </button>
    </span>
  );
}
