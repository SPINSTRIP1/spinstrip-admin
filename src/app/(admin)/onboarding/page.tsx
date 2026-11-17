"use client";

import { useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Loader2, Upload, X } from "lucide-react";
import toast from "react-hot-toast";
import PageHeader from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  BULK_TEMPLATES,
  checkCsv,
  downloadTemplate,
  useBulkUpload,
  type BulkKind,
  type BulkResult,
  type CsvCheck,
} from "@/hooks/use-bulk-onboarding";
import { cn } from "@/lib/utils";

const MAX_MB = 5;

function ResultPanel({ result, onClose }: { result: BulkResult; onClose: () => void }) {
  return (
    <div className="mt-4 rounded-xl border bg-muted/30 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <p className="text-sm font-semibold text-foreground">{result.message}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Dismiss result" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-muted">
          <X className="h-4 w-4" />
        </button>
      </div>
      {result.totals.length > 0 && (
        <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {result.totals.map((t) => (
            <div key={t.label} className="rounded-lg bg-card p-3">
              <dt className="text-[11px] text-muted-foreground">{t.label}</dt>
              <dd className="text-lg font-bold tabular-nums text-foreground">{t.value.toLocaleString()}</dd>
            </div>
          ))}
        </dl>
      )}
      {result.issues.length > 0 && (
        <div className="mt-3">
          <p className="mb-1 text-xs font-semibold text-rose-600">Rows that weren&apos;t created</p>
          <ul className="max-h-60 divide-y overflow-y-auto rounded-lg border bg-card text-xs">
            {result.issues.map((issue, i) => (
              <li key={i} className="flex gap-3 px-3 py-2">
                <span className="shrink-0 font-mono text-muted-foreground">Row {issue.row}</span>
                <span className="text-foreground">{issue.message}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <details className="mt-3 text-xs">
        <summary className="cursor-pointer font-semibold text-muted-foreground">Full response</summary>
        <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-card p-3 text-[11px]">{JSON.stringify(result.raw, null, 2)}</pre>
      </details>
    </div>
  );
}

function BulkCard({ kind }: { kind: BulkKind }) {
  const template = BULK_TEMPLATES[kind];
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [check, setCheck] = useState<CsvCheck | null>(null);
  const [dragging, setDragging] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<BulkResult | null>(null);
  const upload = useBulkUpload(kind);

  const pick = async (next: File | undefined | null) => {
    if (!next) return;
    if (!/\.csv$/i.test(next.name) && next.type !== "text/csv") {
      toast.error("Choose a .csv file.");
      return;
    }
    if (next.size > MAX_MB * 1024 * 1024) {
      toast.error(`Keep the file under ${MAX_MB} MB.`);
      return;
    }
    setResult(null);
    setFile(next);
    setCheck(await checkCsv(next, kind));
  };

  const clear = () => {
    setFile(null);
    setCheck(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const send = () => {
    if (!file) return;
    upload.mutate(file, {
      onSuccess: (res) => {
        setResult(res);
        setConfirming(false);
        clear();
        toast.success(res.message);
      },
      onError: (err) => {
        setConfirming(false);
        toast.error(err.message);
      },
    });
  };

  const blocked = !check || check.missing.length > 0 || check.rows === 0;

  return (
    <section className="rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-foreground">{template.title}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{template.description}</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => downloadTemplate(kind)}>
          <Download /> Template
        </Button>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {template.columns.map((column) => (
          <span
            key={column}
            className={cn(
              "rounded-md px-2 py-1 font-mono text-[11px]",
              template.required.includes(column) ? "bg-primary/10 font-semibold text-primary" : "bg-muted text-muted-foreground",
            )}
            title={template.jsonColumns.includes(column) ? "JSON string" : undefined}
          >
            {column}
            {template.jsonColumns.includes(column) && " {}"}
          </span>
        ))}
      </div>
      <p className="mt-1.5 text-[11px] text-muted-foreground">
        Highlighted columns are required. Columns marked {"{}"} hold JSON. The template&apos;s example row shows the format;
        delete it before uploading.
      </p>

      {!file ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            pick(e.dataTransfer.files?.[0]);
          }}
          className={cn(
            "mt-4 flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors",
            dragging ? "border-primary bg-primary/5" : "hover:border-primary/50 hover:bg-muted/40",
          )}
        >
          <Upload className="h-5 w-5 text-muted-foreground" />
          <span className="text-sm font-semibold text-foreground">Drop a CSV here, or choose a file</span>
          <span className="text-xs text-muted-foreground">Up to {MAX_MB} MB</span>
        </button>
      ) : (
        <div className="mt-4 rounded-xl border p-4">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
              <FileSpreadsheet className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">{file.name}</p>
              <p className="text-xs text-muted-foreground">
                {check ? `${check.rows.toLocaleString()} row${check.rows === 1 ? "" : "s"}` : "Checking…"} · {(file.size / 1024).toFixed(1)} KB
              </p>
            </div>
            <button type="button" onClick={clear} aria-label="Remove file" className="grid h-9 w-9 place-items-center rounded-lg hover:bg-muted">
              <X className="h-4 w-4" />
            </button>
          </div>
          {check && check.missing.length > 0 && (
            <p className="mt-3 flex items-start gap-2 text-xs text-rose-600">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Missing required column{check.missing.length > 1 ? "s" : ""}: {check.missing.join(", ")}
            </p>
          )}
          {check && check.unknown.length > 0 && (
            <p className="mt-2 flex items-start gap-2 text-xs text-amber-600">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Not in the template, may be ignored: {check.unknown.join(", ")}
            </p>
          )}
          {check && check.rows === 0 && <p className="mt-3 text-xs text-rose-600">The file has a header but no rows.</p>}
          <Button className="mt-4 w-full sm:w-auto" variant="brand" disabled={blocked || upload.isPending} onClick={() => setConfirming(true)}>
            <Upload /> Upload {check?.rows ? check.rows.toLocaleString() : ""} {template.title.toLowerCase()}
          </Button>
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(e) => pick(e.target.files?.[0])}
      />

      {result && <ResultPanel result={result} onClose={() => setResult(null)} />}

      <Dialog open={confirming} onOpenChange={(open) => !open && !upload.isPending && setConfirming(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create {check?.rows.toLocaleString()} {template.title.toLowerCase()}?</DialogTitle>
            <DialogDescription>
              {kind === "merchants"
                ? "Each row creates a live merchant account with verified KYC. This can't be undone from here."
                : "Each row creates a place for the merchant in its ownerId column. This can't be undone from here."}{" "}
              Rows with errors are skipped and listed afterwards.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)} disabled={upload.isPending}>
              Cancel
            </Button>
            <Button variant="brand" onClick={send} disabled={upload.isPending}>
              {upload.isPending && <Loader2 className="animate-spin" />}
              Upload
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

export default function OnboardingPage() {
  return (
    <>
      <PageHeader
        title="Bulk onboarding"
        subtitle="Create merchants and their places from CSV files. Create the merchants first; each place needs its owner's user id."
      />
      <div className="grid gap-4 xl:grid-cols-2">
        <BulkCard kind="merchants" />
        <BulkCard kind="places" />
      </div>
    </>
  );
}
