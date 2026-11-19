/**
 * Bulk onboarding from CSV (admin only, multipart field `file`):
 *   POST /kyc/admin/merchants/bulk   creates merchants with auto-verified registered-business KYC
 *   POST /places/admin/bulk          creates places, each owned by its `ownerId` (merchant user id)
 * Invalid rows are reported per row and don't stop the batch. Columns come from each service's
 * API docs; JSON cells (emails, phoneNumbers, operatingHours, metadata, directors) are JSON strings.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { SERVER_URL } from "@/constants";
import api from "@/lib/api/axios-client";
import { handleAxiosError } from "@/lib/api/handle-axios-error";

export type BulkKind = "merchants" | "places";

export interface BulkTemplate {
  kind: BulkKind;
  title: string;
  description: string;
  endpoint: string;
  columns: string[];
  required: string[];
  /** Columns whose cells are JSON strings. */
  jsonColumns: string[];
  example: Record<string, string>;
}

const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export const BULK_TEMPLATES: Record<BulkKind, BulkTemplate> = {
  merchants: {
    kind: "merchants",
    title: "Merchants",
    description: "Creates merchant accounts with verified registered-business KYC.",
    endpoint: "/kyc/admin/merchants/bulk",
    columns: [
      "email",
      "companyName",
      "fullName",
      "phoneNumber",
      "username",
      "interests",
      "proofOfAddress",
      "certificateOfIncorporation",
      "directors",
    ],
    required: ["email", "companyName"],
    jsonColumns: ["directors"],
    example: {
      email: "owner@example.com",
      companyName: "Example Foods Ltd",
      fullName: "Ada Obi",
      phoneNumber: "+2348012345678",
      username: "examplefoods",
      interests: "",
      proofOfAddress: "",
      certificateOfIncorporation: "",
      directors: "[]",
    },
  },
  places: {
    kind: "places",
    title: "Places",
    description: "Creates places owned by an existing merchant (ownerId is the merchant's user id).",
    endpoint: "/places/admin/bulk",
    columns: [
      "ownerId",
      "name",
      "description",
      "address",
      "landmarks",
      "city",
      "state",
      "country",
      "latitude",
      "longitude",
      "placeType",
      "emails",
      "phoneNumbers",
      "website",
      "ownershipVideoUrl",
      "status",
      "operatingHours",
      "metadata",
    ],
    required: ["ownerId", "name", "address", "city", "state", "country", "placeType", "operatingHours"],
    jsonColumns: ["emails", "phoneNumbers", "operatingHours", "metadata"],
    example: {
      ownerId: "00000000-0000-0000-0000-000000000000",
      name: "Example Kitchen",
      description: "Nigerian favourites with indoor seating.",
      address: "12 Herbert Macaulay Way, Yaba",
      landmarks: "Opposite Yaba Bus Stop",
      city: "Lagos",
      state: "Lagos",
      country: "Nigeria",
      latitude: "6.5095",
      longitude: "3.3711",
      placeType: "RESTAURANT",
      emails: JSON.stringify(["hello@example.com"]),
      phoneNumbers: JSON.stringify(["+2348012345678"]),
      website: "",
      ownershipVideoUrl: "",
      status: "UNPUBLISHED",
      operatingHours: JSON.stringify({
        schedule: WEEK.map((day) => ({ day, isOpen: true, openingTime: "09:00", closingTime: "21:00" })),
      }),
      metadata: "{}",
    },
  },
};

const csvCell = (value: string) => `"${value.replace(/"/g, '""')}"`;

/** Template CSV with the header row and one example row (delete the example before uploading). */
export function downloadTemplate(kind: BulkKind) {
  const template = BULK_TEMPLATES[kind];
  const csv = [template.columns.join(","), template.columns.map((c) => csvCell(template.example[c] ?? "")).join(",")].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `spinstrip-${kind}-template.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

/** Splits one CSV line, honouring quoted cells. */
function splitCsvLine(line: string) {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      cells.push(cell);
      cell = "";
    } else cell += ch;
  }
  cells.push(cell);
  return cells.map((c) => c.trim());
}

/** Counts data rows, ignoring newlines inside quoted cells and blank lines. */
function countRows(text: string) {
  const records: string[] = [];
  let current = "";
  let quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    if (ch === "\n" && !quoted) {
      records.push(current);
      current = "";
    } else current += ch;
  }
  records.push(current);
  const filled = records.filter((r) => r.trim()).length;
  return Math.max(filled - 1, 0); // minus the header
}

export interface CsvCheck {
  headers: string[];
  rows: number;
  missing: string[];
  unknown: string[];
}

/** Reads the header row and row count before upload, so a wrong file is caught early. */
export async function checkCsv(file: File, kind: BulkKind): Promise<CsvCheck> {
  const template = BULK_TEMPLATES[kind];
  const text = (await file.text()).replace(/^﻿/, "");
  const headers = splitCsvLine(text.split(/\r?\n/, 1)[0] ?? "").filter(Boolean);
  return {
    headers,
    rows: countRows(text),
    missing: template.required.filter((c) => !headers.includes(c)),
    unknown: headers.filter((h) => !template.columns.includes(h)),
  };
}

export interface BulkRowIssue {
  row: string;
  message: string;
}

export interface BulkResult {
  message: string;
  /** Number fields the API sent back, e.g. { created: 10, failed: 2 }. */
  totals: { label: string; value: number }[];
  issues: BulkRowIssue[];
  raw: unknown;
}

const humanise = (key: string) =>
  key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

/** The response shape isn't documented, so pull out counts and per-row errors wherever they are. */
function toBulkResult(body: Record<string, unknown>): BulkResult {
  const data = (body?.data ?? {}) as Record<string, unknown>;
  const totals: { label: string; value: number }[] = [];
  const issues: BulkRowIssue[] = [];

  for (const [key, value] of Object.entries(data)) {
    if (typeof value === "number") totals.push({ label: humanise(key), value });
    if (Array.isArray(value)) {
      if (/error|fail|invalid|skip/i.test(key)) {
        totals.push({ label: humanise(key), value: value.length });
        value.forEach((item, i) => {
          if (item && typeof item === "object") {
            const it = item as Record<string, unknown>;
            const message = it.error ?? it.message ?? it.errors ?? it.reason;
            issues.push({
              row: String(it.row ?? it.rowNumber ?? it.line ?? i + 1),
              message: Array.isArray(message) ? message.join(", ") : String(message ?? JSON.stringify(item)),
            });
          } else issues.push({ row: String(i + 1), message: String(item) });
        });
      } else totals.push({ label: humanise(key), value: value.length });
    }
  }
  return { message: String(body?.message ?? "Upload processed"), totals, issues, raw: data };
}

export function useBulkUpload(kind: BulkKind) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      try {
        const form = new FormData();
        form.append("file", file);
        // FormData: the api client clears the JSON Content-Type so the files are sent (see axios-client).
        const response = await api.post(`${SERVER_URL}${BULK_TEMPLATES[kind].endpoint}`, form);
        return toBulkResult(response.data ?? {});
      } catch (error) {
        throw new Error(handleAxiosError(error));
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [kind === "merchants" ? "merchant-kyc" : "places"] }),
  });
}
