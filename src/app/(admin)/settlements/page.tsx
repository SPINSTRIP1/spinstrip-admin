"use client";

import { Suspense, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, CalendarDays, CalendarRange, Clock, Download, ReceiptText, RefreshCw, Wallet, X } from "lucide-react";
import DateRangeControl from "@/components/date-range-control";
import EmptyState from "@/components/empty-state";
import Loader from "@/components/loader";
import PageHeader from "@/components/page-header";
import PaginationButton from "@/components/pagination-button";
import SearchBar from "@/components/search-bar";
import StatCard from "@/components/stat-card";
import StatusPill from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDebounce } from "@/hooks/use-debounce";
import {
  PAYOUT_STATUS_LABELS,
  usePlatformSettlementAnalytics,
  usePlatformSettlements,
  type PlatformSettlement,
  type SettlementPayoutStatus,
  type SettlementPeriod,
  type SettlementSource,
} from "@/hooks/use-platform-settlements";
import { cn } from "@/lib/utils";
import { exportCsv, fmtDate, fmtDateTime, formatNaira, type DateRange } from "@/utils";

const PAGE_SIZE = 20;

const SOURCES: { value: SettlementSource; label: string; merchant: string; unit: string }[] = [
  { value: "menu", label: "Restaurant", merchant: "Restaurant", unit: "settled orders" },
  { value: "events", label: "Events", merchant: "Organiser", unit: "paid registrations" },
];

const PERIOD_CARDS: { key: SettlementPeriod; label: string; icon: React.ReactNode }[] = [
  { key: "last7Days", label: "Last 7 days", icon: <Clock /> },
  { key: "last30Days", label: "Last 30 days", icon: <CalendarRange /> },
  { key: "thisMonth", label: "This month", icon: <CalendarDays /> },
  { key: "lastMonth", label: "Last month", icon: <Wallet /> },
];

const PAYOUT_FILTERS: (SettlementPayoutStatus | null)[] = [null, "SETTLED", "FAILED", "NOT_APPLICABLE"];

function Unavailable({ what, error }: { what: string; error: string }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
      <div>
        <p className="font-semibold text-foreground">{what} unavailable</p>
        <p className="mt-0.5 text-xs text-muted-foreground">The service returned: {error}</p>
      </div>
    </div>
  );
}

function SettlementsContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const source: SettlementSource = searchParams.get("source") === "events" ? "events" : "menu";
  const sourceMeta = SOURCES.find((s) => s.value === source)!;
  // Narrowed to one merchant by clicking their name in a row; kept in the URL so it can be shared.
  const merchantUserId = searchParams.get("merchant");
  const merchantName = searchParams.get("merchantName");

  const [range, setRange] = useState<DateRange | null>(null);
  const [search, setSearch] = useState("");
  const [payoutStatus, setPayoutStatus] = useState<SettlementPayoutStatus | null>(null);
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search, 400);

  const setParams = (changes: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(changes).forEach(([key, value]) => (value ? params.set(key, value) : params.delete(key)));
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    setPage(1);
  };

  const analytics = usePlatformSettlementAnalytics({ source, merchantUserId });
  const list = usePlatformSettlements({
    source,
    page,
    limit: PAGE_SIZE,
    from: range?.from,
    to: range?.to,
    search: debouncedSearch,
    merchantUserId,
    payoutStatus: source === "events" ? payoutStatus : null,
  });

  const filterByMerchant = (row: PlatformSettlement) => {
    if (!row.merchantUserId) return;
    setParams({ merchant: row.merchantUserId, merchantName: row.merchantName || null });
  };

  const exportPage = () =>
    exportCsv(
      `${source}-settlements-page-${page}`,
      [
        "Reference",
        sourceMeta.merchant,
        "Merchant user id",
        "Item",
        "Customer",
        "Amount",
        "Currency",
        "Settled on",
        "Status",
        ...(source === "events" ? ["Bank payout"] : []),
      ],
      list.rows.map((row) => [
        row.reference,
        row.merchantName,
        row.merchantUserId,
        row.item,
        row.customer,
        String(row.amount),
        row.currency,
        row.settledOn,
        row.status,
        ...(source === "events" ? [row.payoutStatus ?? ""] : []),
      ]),
    );

  const payoutPill = (status: string | null) =>
    status ? (
      <StatusPill
        status={status === "SETTLED" ? "settled" : status === "FAILED" ? "failed" : "draft"}
        label={PAYOUT_STATUS_LABELS[status as SettlementPayoutStatus] ?? status}
      />
    ) : (
      <span className="text-muted-foreground">—</span>
    );

  const merchantCell = (row: PlatformSettlement) =>
    row.merchantUserId ? (
      <button
        type="button"
        onClick={() => filterByMerchant(row)}
        className="max-w-[220px] truncate text-left font-medium text-foreground hover:text-primary hover:underline"
        title={`Show only ${row.merchantName || row.merchantUserId}`}
      >
        {row.merchantName || `${row.merchantUserId.slice(0, 8)}…`}
      </button>
    ) : (
      <span className="text-muted-foreground">—</span>
    );

  return (
    <>
      <PageHeader
        title="Settlements"
        subtitle="Money settled to merchants across the platform. Click a merchant to see only theirs."
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={exportPage} disabled={list.rows.length === 0}>
              <Download /> Export page
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                list.refetch();
                analytics.refetch();
              }}
              disabled={list.isFetching}
            >
              <RefreshCw className={cn(list.isFetching && "animate-spin")} /> Refresh
            </Button>
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Product line" className="flex gap-1 rounded-full border bg-card p-1">
          {SOURCES.map((s) => (
            <button
              key={s.value}
              type="button"
              role="tab"
              aria-selected={source === s.value}
              onClick={() => {
                setPayoutStatus(null);
                setParams({ source: s.value, merchant: null, merchantName: null });
              }}
              className={cn(
                "inline-flex min-h-[36px] items-center rounded-full px-4 text-xs font-semibold transition-all",
                source === s.value ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
        {merchantUserId && (
          <span className="inline-flex min-h-[36px] items-center gap-2 rounded-full border border-primary/40 bg-primary/5 pl-4 pr-1.5 text-xs font-semibold text-foreground">
            {sourceMeta.merchant}: {merchantName || `${merchantUserId.slice(0, 8)}…`}
            <button
              type="button"
              aria-label="Show every merchant"
              onClick={() => setParams({ merchant: null, merchantName: null })}
              className="grid h-7 w-7 place-items-center rounded-full hover:bg-primary/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        )}
      </div>

      {/* Period totals */}
      {analytics.error ? (
        <Unavailable what="Settlement totals are" error={analytics.error} />
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {PERIOD_CARDS.map(({ key, label, icon }, i) =>
            analytics.isLoading ? (
              <Skeleton key={key} className="h-[104px] rounded-2xl" />
            ) : (
              <StatCard
                key={key}
                index={i}
                accent={i === 0}
                label={label}
                value={formatNaira(analytics.periods[key]?.totalAmount ?? 0)}
                sub={`${(analytics.periods[key]?.count ?? 0).toLocaleString()} ${sourceMeta.unit}`}
                icon={icon}
              />
            ),
          )}
        </div>
      )}

      {/* Filters */}
      <div className="mb-4 mt-6 flex flex-wrap items-center gap-2">
        <DateRangeControl
          allowAllTime
          value={range}
          onChange={(next) => {
            setRange(next);
            setPage(1);
          }}
        />
        <SearchBar
          placeholder="Search reference, customer or item…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="w-full sm:ml-auto sm:w-72"
        />
      </div>
      {source === "events" && (
        <div className="no-scrollbar -mx-1 mb-4 flex gap-2 overflow-x-auto px-1">
          {PAYOUT_FILTERS.map((value) => (
            <button
              key={value ?? "all"}
              type="button"
              onClick={() => {
                setPayoutStatus(value);
                setPage(1);
              }}
              className={cn(
                "inline-flex min-h-[36px] shrink-0 items-center rounded-full border px-4 text-xs font-semibold transition-colors",
                payoutStatus === value ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {value ? PAYOUT_STATUS_LABELS[value] : "Every payout status"}
            </button>
          ))}
        </div>
      )}

      {!list.error && !list.isLoading && (
        <p className="mb-2 text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">{formatNaira(list.summary.totalAmount)}</span> from{" "}
          {list.summary.count.toLocaleString()} {sourceMeta.unit}
          {range ? ` between ${fmtDate(range.from)} and ${fmtDate(range.to)}` : ", all time"}
          {debouncedSearch.trim() && " matching your search"}
        </p>
      )}

      <div className="overflow-hidden rounded-2xl border bg-card">
        {list.isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : list.error ? (
          <EmptyState icon={<AlertTriangle />} title="Couldn't load settlements" description={`The service returned: ${list.error}`} />
        ) : list.rows.length === 0 ? (
          <EmptyState
            icon={<ReceiptText />}
            title="No settlements"
            description={debouncedSearch.trim() || range || payoutStatus ? "Nothing matches these filters." : "Nothing has settled yet."}
          />
        ) : (
          <>
            {/* Phones: cards */}
            <ul className="divide-y md:hidden">
              {list.rows.map((row) => (
                <li key={`${row.orderId}-${row.reference}`} className="space-y-1.5 px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">{row.item || row.reference}</p>
                      <p className="text-xs text-muted-foreground">
                        {row.reference} · {row.customer}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-bold tabular-nums text-foreground">{formatNaira(row.amount)}</p>
                  </div>
                  <div className="flex items-center justify-between gap-3 text-xs">
                    {merchantCell(row)}
                    <span className="shrink-0 text-muted-foreground">{fmtDateTime(row.settledOn)}</span>
                  </div>
                  {source === "events" && <div>{payoutPill(row.payoutStatus)}</div>}
                </li>
              ))}
            </ul>

            {/* Tablet and up: table */}
            <div className="hidden overflow-x-auto md:block">
              <Table className="min-w-[860px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Reference</TableHead>
                    <TableHead>{sourceMeta.merchant}</TableHead>
                    <TableHead>Item</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Settled on</TableHead>
                    {source === "events" && <TableHead>Bank payout</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.rows.map((row) => (
                    <TableRow key={`${row.orderId}-${row.reference}`}>
                      <TableCell className="whitespace-nowrap font-mono text-xs text-foreground">{row.reference}</TableCell>
                      <TableCell>{merchantCell(row)}</TableCell>
                      <TableCell className="max-w-[220px] truncate text-muted-foreground">{row.item || "—"}</TableCell>
                      <TableCell className="text-muted-foreground">{row.customer}</TableCell>
                      <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums text-foreground">
                        {formatNaira(row.amount)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{fmtDateTime(row.settledOn)}</TableCell>
                      {source === "events" && <TableCell>{payoutPill(row.payoutStatus)}</TableCell>}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {list.lastPage > 1 && (
              <div className="border-t">
                <PaginationButton currentPage={page} totalPages={list.lastPage} onPageChange={setPage} />
              </div>
            )}
          </>
        )}
      </div>
      {list.total > 0 && !list.error && (
        <p className="mt-2 text-right text-[11px] text-muted-foreground">
          Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, list.total)} of {list.total.toLocaleString()}
        </p>
      )}
    </>
  );
}

export default function SettlementsPage() {
  return (
    <Suspense fallback={<Loader />}>
      <SettlementsContent />
    </Suspense>
  );
}
