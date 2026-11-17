"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, BadgeCheck, ChevronRight, RefreshCw } from "lucide-react";
import EmptyState from "@/components/empty-state";
import Loader from "@/components/loader";
import PageHeader from "@/components/page-header";
import PaginationButton from "@/components/pagination-button";
import SearchBar from "@/components/search-bar";
import StatusPill from "@/components/status-pill";
import StatusTabs, { type StatusTab } from "@/components/status-tabs";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDebounce } from "@/hooks/use-debounce";
import {
  BUSINESS_TYPE_LABELS,
  businessTypeOf,
  KYC_STATUS_LABELS,
  KYC_STATUSES,
  kycDisplayName,
  ledgerKycApproved,
  ledgerKycLabel,
  useMerchantKycCounts,
  useMerchantKycList,
  type KycStatus,
  type MerchantKyc,
} from "@/hooks/use-merchant-kyc";
import { cn } from "@/lib/utils";
import { fmtDate } from "@/utils";

const PAGE_SIZE = 20;

const typeLabel = (kyc: MerchantKyc) => {
  const type = businessTypeOf(kyc);
  return type ? BUSINESS_TYPE_LABELS[type] : "—";
};

/** LedgerBlock identity check. It has to be approved before a merchant can be verified. */
function LedgerCheck({ status, className }: { status: string | null; className?: string }) {
  const ok = ledgerKycApproved(status);
  return (
    <p className={cn("text-xs font-medium", ok ? "text-emerald-600" : "text-amber-600", className)}>
      LedgerBlock: {ledgerKycLabel(status)}
    </p>
  );
}

function MerchantKycQueue() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // Pending first: that's the queue that needs an admin. "all" shows every status.
  const statusParam = searchParams.get("status");
  const status: KycStatus | null =
    statusParam === "all" ? null : KYC_STATUSES.includes(statusParam as KycStatus) ? (statusParam as KycStatus) : "PENDING";

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search, 400);

  const { counts } = useMerchantKycCounts();
  const { records, total, lastPage, isLoading, isFetching, error, refetch } = useMerchantKycList({
    status,
    page,
    limit: PAGE_SIZE,
    search: debouncedSearch,
  });

  const setStatus = (next: KycStatus | null) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("status", next ?? "all");
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    setPage(1);
  };

  const tabs: StatusTab<KycStatus | null>[] = [
    ...KYC_STATUSES.map((s) => ({ value: s, label: KYC_STATUS_LABELS[s], count: counts?.[s] })),
    { value: null, label: "All", count: counts ? Object.values(counts).reduce((a, b) => a + b, 0) : undefined },
  ];

  return (
    <>
      <PageHeader
        title="Merchant KYC"
        subtitle="Review business verification. Open a record to see its documents and approve or reject it."
        actions={
          <Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={cn(isFetching && "animate-spin")} /> Refresh
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <StatusTabs label="KYC status" tabs={tabs} value={status} onChange={setStatus} />
        <SearchBar
          placeholder="Search business or proprietor name…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="w-full sm:ml-auto sm:w-72"
        />
      </div>

      <div className="overflow-hidden rounded-2xl border bg-card">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : error ? (
          <EmptyState icon={<AlertTriangle />} title="Couldn't load the KYC queue" description={error} />
        ) : records.length === 0 ? (
          <EmptyState
            icon={<BadgeCheck />}
            title={debouncedSearch.trim() ? "No records match" : status ? `No ${KYC_STATUS_LABELS[status].toLowerCase()} records` : "No KYC records yet"}
            description={debouncedSearch.trim() ? "Try another name, or a different status." : "Nothing needs your attention here."}
          />
        ) : (
          <>
            {/* Phones: cards */}
            <ul className="divide-y md:hidden">
              {records.map((kyc) => (
                <li key={kyc.id}>
                  <Link href={`/kyc/merchants/${kyc.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-foreground">{kycDisplayName(kyc)}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {typeLabel(kyc)} · {fmtDate(kyc.createdAt)}
                      </p>
                      {kyc.status !== "VERIFIED" && <LedgerCheck status={kyc.ledgerKycStatus} className="mt-0.5" />}
                    </div>
                    <StatusPill status={kyc.status} label={KYC_STATUS_LABELS[kyc.status]} />
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>

            {/* Tablet and up: table */}
            <div className="hidden overflow-x-auto md:block">
              <Table className="min-w-[760px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Business</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Submitted</TableHead>
                    <TableHead>Last updated</TableHead>
                    <TableHead>Identity check</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {records.map((kyc) => (
                    <TableRow
                      key={kyc.id}
                      onClick={() => router.push(`/kyc/merchants/${kyc.id}`)}
                      className="cursor-pointer"
                    >
                      <TableCell>
                        <Link href={`/kyc/merchants/${kyc.id}`} className="font-semibold text-foreground hover:text-primary">
                          {kycDisplayName(kyc)}
                        </Link>
                        {kyc.isExpired && <span className="ml-2 text-[11px] font-semibold text-rose-500">Expired</span>}
                      </TableCell>
                      <TableCell className="text-muted-foreground">{typeLabel(kyc)}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{fmtDate(kyc.createdAt)}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{fmtDate(kyc.updatedAt)}</TableCell>
                      <TableCell>
                        {kyc.status === "VERIFIED" && !kyc.ledgerKycStatus ? (
                          <span className="text-xs text-muted-foreground">—</span>
                        ) : (
                          <LedgerCheck status={kyc.ledgerKycStatus} />
                        )}
                      </TableCell>
                      <TableCell>
                        <StatusPill status={kyc.status} label={KYC_STATUS_LABELS[kyc.status]} />
                      </TableCell>
                      <TableCell>
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {lastPage > 1 && (
              <div className="border-t">
                <PaginationButton currentPage={page} totalPages={lastPage} onPageChange={setPage} />
              </div>
            )}
          </>
        )}
      </div>
      {total > 0 && (
        <p className="mt-2 text-right text-[11px] text-muted-foreground">
          Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total.toLocaleString()}
        </p>
      )}
    </>
  );
}

export default function MerchantKycPage() {
  return (
    <Suspense fallback={<Loader />}>
      <MerchantKycQueue />
    </Suspense>
  );
}
