"use client";

import { Suspense, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ChevronRight, RefreshCw, UserCheck } from "lucide-react";
import { Row } from "@/components/detail-section";
import EmptyState from "@/components/empty-state";
import Loader from "@/components/loader";
import PageHeader from "@/components/page-header";
import PaginationButton from "@/components/pagination-button";
import SearchBar from "@/components/search-bar";
import SecretValue from "@/components/secret-value";
import StatusPill from "@/components/status-pill";
import StatusTabs, { type StatusTab } from "@/components/status-tabs";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDebounce } from "@/hooks/use-debounce";
import { KYC_STATUS_LABELS, KYC_STATUSES, ledgerKycLabel, type KycStatus } from "@/hooks/use-merchant-kyc";
import { useUserKycCounts, useUserKycList, type UserKyc } from "@/hooks/use-user-kyc";
import { cn } from "@/lib/utils";
import { fmtDate, fmtDateTime } from "@/utils";

const PAGE_SIZE = 20;

const location = (kyc: UserKyc) => [kyc.city, kyc.state].filter(Boolean).join(", ") || "—";

function UserKycSheet({ kyc, onClose }: { kyc: UserKyc | null; onClose: () => void }) {
  return (
    <Sheet open={!!kyc} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        {kyc && (
          <>
            <SheetHeader className="text-left">
              <SheetTitle className="flex flex-wrap items-center gap-2">
                {kyc.fullName}
                <StatusPill status={kyc.status} label={KYC_STATUS_LABELS[kyc.status]} />
              </SheetTitle>
              <SheetDescription>
                Submitted {fmtDate(kyc.createdAt)} · updated {fmtDateTime(kyc.updatedAt)}
              </SheetDescription>
            </SheetHeader>

            <div className="mt-4 divide-y">
              <Row label="Email">{kyc.email ?? "—"}</Row>
              <Row label="Phone">{kyc.phoneNumber ?? "—"}</Row>
              <Row label="Date of birth">{kyc.dateOfBirth ? fmtDate(kyc.dateOfBirth) : "—"}</Row>
              <Row label="Nationality">{kyc.nationality ?? "—"}</Row>
              <Row label="Address">
                {[kyc.homeAddress, kyc.city, kyc.state, kyc.zipCode].filter(Boolean).join(", ") || "—"}
              </Row>
              <Row label="BVN">
                <SecretValue value={kyc.bvn} />
              </Row>
              <Row label="NIN">
                <SecretValue value={kyc.nin} />
              </Row>
              {kyc.otherIdentity.map((item) => (
                <Row key={item.key} label={item.key}>
                  <SecretValue value={item.value} />
                </Row>
              ))}
              <Row label="Identity check (LedgerBlock)">{ledgerKycLabel(kyc.ledgerKycStatus)}</Row>
              <Row label="User id">
                <span className="font-mono text-xs">{kyc.userId}</span>
              </Row>
            </div>

            <p className="mt-4 rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
              Customer KYC is view-only here: the API has no route for an admin to change it.
            </p>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function UserKycList() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const statusParam = searchParams.get("status");
  // View-only (no admin action), so open on every status rather than a work queue.
  const status: KycStatus | null = KYC_STATUSES.includes(statusParam as KycStatus) ? (statusParam as KycStatus) : null;

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<UserKyc | null>(null);
  const debouncedSearch = useDebounce(search, 400);

  const { counts } = useUserKycCounts();
  const { records, total, lastPage, isLoading, isFetching, error, refetch } = useUserKycList({
    status,
    page,
    limit: PAGE_SIZE,
    search: debouncedSearch,
  });

  const setStatus = (next: KycStatus | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (next) params.set("status", next);
    else params.delete("status");
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    setPage(1);
  };

  const tabs: StatusTab<KycStatus | null>[] = [
    { value: null, label: "All", count: counts ? Object.values(counts).reduce((a, b) => a + b, 0) : undefined },
    ...KYC_STATUSES.map((s) => ({ value: s, label: KYC_STATUS_LABELS[s], count: counts?.[s] })),
  ];

  return (
    <>
      <PageHeader
        title="User KYC"
        subtitle="Identity checks submitted by customers. Open a record to see the details."
        actions={
          <Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={cn(isFetching && "animate-spin")} /> Refresh
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <StatusTabs label="KYC status" tabs={tabs} value={status} onChange={setStatus} />
        <SearchBar
          placeholder="Search name…"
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
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : error ? (
          <EmptyState icon={<AlertTriangle />} title="Couldn't load user KYC" description={error} />
        ) : records.length === 0 ? (
          <EmptyState
            icon={<UserCheck />}
            title={debouncedSearch.trim() ? "No records match" : "No user KYC records"}
            description={debouncedSearch.trim() ? "Try another name, or a different status." : "Nothing here yet."}
          />
        ) : (
          <>
            {/* Phones: cards */}
            <ul className="divide-y md:hidden">
              {records.map((kyc) => (
                <li key={kyc.id}>
                  <button type="button" onClick={() => setSelected(kyc)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/50">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-foreground">{kyc.fullName}</p>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {location(kyc)} · {fmtDate(kyc.createdAt)}
                      </p>
                    </div>
                    <StatusPill status={kyc.status} label={KYC_STATUS_LABELS[kyc.status]} />
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>

            {/* Tablet and up: table */}
            <div className="hidden overflow-x-auto md:block">
              <Table className="min-w-[720px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Submitted</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {records.map((kyc) => (
                    <TableRow key={kyc.id} onClick={() => setSelected(kyc)} className="cursor-pointer">
                      <TableCell className="font-semibold text-foreground">{kyc.fullName}</TableCell>
                      <TableCell className="text-muted-foreground">{kyc.email ?? "—"}</TableCell>
                      <TableCell className="text-muted-foreground">{location(kyc)}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{fmtDate(kyc.createdAt)}</TableCell>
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
      {total > 0 && !error && (
        <p className="mt-2 text-right text-[11px] text-muted-foreground">
          Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total.toLocaleString()}
        </p>
      )}

      <UserKycSheet kyc={selected} onClose={() => setSelected(null)} />
    </>
  );
}

export default function UserKycPage() {
  return (
    <Suspense fallback={<Loader />}>
      <UserKycList />
    </Suspense>
  );
}
