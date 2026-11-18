"use client";

import React from "react";
import { Loader2, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Card for one edit section, with its own Save button. */
export function EditCard({
  title,
  description,
  children,
  onSave,
  saving,
  dirty,
  saveLabel = "Save changes",
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  onSave?: () => void;
  saving?: boolean;
  dirty?: boolean;
  saveLabel?: string;
}) {
  return (
    <section className="rounded-2xl border bg-card p-5">
      <div className="mb-4">
        <h2 className="font-display text-base font-bold text-foreground">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      </div>
      <div className="space-y-4">{children}</div>
      {onSave && (
        <div className="mt-5 flex items-center justify-end gap-3 border-t pt-4">
          {dirty && !saving && <span className="text-xs text-amber-600">Unsaved changes</span>}
          <Button variant="brand" onClick={onSave} disabled={!dirty || saving}>
            {saving ? <Loader2 className="animate-spin" /> : <Save />}
            {saveLabel}
          </Button>
        </div>
      )}
    </section>
  );
}

/** Editable list of strings (emails, phone numbers). Empty rows are dropped on save. */
export function ListInput({
  values,
  onChange,
  placeholder,
  type = "text",
  addLabel,
  label,
}: {
  values: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  type?: string;
  addLabel: string;
  /** Accessible name for each row. */
  label: string;
}) {
  const rows = values.length ? values : [""];
  return (
    <div className="space-y-2">
      {rows.map((value, i) => (
        <div key={i} className="flex gap-2">
          <Input
            type={type}
            value={value}
            aria-label={`${label} ${i + 1}`}
            placeholder={placeholder}
            onChange={(e) => onChange(rows.map((v, j) => (j === i ? e.target.value : v)))}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Remove ${label.toLowerCase()} ${i + 1}`}
            onClick={() => onChange(rows.filter((_, j) => j !== i))}
            disabled={rows.length === 1 && !value}
          >
            <Trash2 />
          </Button>
        </div>
      ))}
      <Button type="button" variant="soft" size="sm" onClick={() => onChange([...rows, ""])}>
        <Plus /> {addLabel}
      </Button>
    </div>
  );
}

/** Key / value rows (place metadata). */
export function KeyValueInput({
  rows,
  onChange,
}: {
  rows: { key: string; value: string }[];
  onChange: (next: { key: string; value: string }[]) => void;
}) {
  return (
    <div className="space-y-2">
      {rows.map((row, i) => (
        <div key={i} className="grid grid-cols-[1fr_2fr_auto] gap-2">
          <Input
            value={row.key}
            aria-label={`Field name ${i + 1}`}
            placeholder="e.g. amenities"
            className="font-mono text-xs"
            onChange={(e) => onChange(rows.map((r, j) => (j === i ? { ...r, key: e.target.value } : r)))}
          />
          <Input
            value={row.value}
            aria-label={`Value ${i + 1}`}
            placeholder="e.g. Pool, Gym, Free Wi-Fi"
            onChange={(e) => onChange(rows.map((r, j) => (j === i ? { ...r, value: e.target.value } : r)))}
          />
          <Button type="button" variant="ghost" size="icon" aria-label={`Remove field ${i + 1}`} onClick={() => onChange(rows.filter((_, j) => j !== i))}>
            <Trash2 />
          </Button>
        </div>
      ))}
      <Button type="button" variant="soft" size="sm" onClick={() => onChange([...rows, { key: "", value: "" }])}>
        <Plus /> Add field
      </Button>
    </div>
  );
}

/** Trimmed, de-duplicated, non-empty values. */
export const cleanList = (values: string[]) => Array.from(new Set(values.map((v) => v.trim()).filter(Boolean)));

export const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((v, i) => v === b[i]);
