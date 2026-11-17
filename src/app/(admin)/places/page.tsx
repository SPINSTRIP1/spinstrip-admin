"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ChevronRight, ImageOff, MapPin, RefreshCw, Search } from "lucide-react";
import EmptyState from "@/components/empty-state";
import Loader from "@/components/loader";
import PageHeader from "@/components/page-header";
import PaginationButton from "@/components/pagination-button";
import SearchBar from "@/components/search-bar";
import StatusPill from "@/components/status-pill";
import StatusTabs, { type StatusTab } from "@/components/status-tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDebounce } from "@/hooks/use-debounce";
import {
  PLACE_STATUS_LABELS,
  PLACE_TYPES,
  placeTypeLabel,
  usePlaces,
  type Place,
  type PlaceListKind,
} from "@/hooks/use-places";
import { cn } from "@/lib/utils";
import { fmtDate } from "@/utils";

const PAGE_SIZE = 20;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const ALL_TYPES = "all";

function Thumb({ place }: { place: Place }) {
  const src = place.coverImage ?? place.images[0];
  return (
    <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-muted text-muted-foreground">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <ImageOff className="h-4 w-4" />
      )}
    </span>
  );
}

/** Paste a place id (or any link containing one) to open it, e.g. one a merchant submitted for approval. */
function OpenById() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const id = value.match(UUID)?.[0] ?? null;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (id) router.push(`/places/${id.toLowerCase()}`);
      }}
      className="mb-6 rounded-2xl border bg-card p-4"
    >
      <p className="text-sm font-semibold text-foreground">Review a place waiting for approval</p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        There&apos;s no list of submitted places in the API yet. Paste the place id, or a link that contains it, to
        open it and publish or reject it.
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="e.g. b3e4ab64-b276-4b8d-bf06-b278c11392ed"
          className="font-mono text-xs sm:max-w-md"
          aria-label="Place id"
        />
        <Button type="submit" disabled={!id}>
          <Search /> Open place
        </Button>
      </div>
      {value.trim() && !id && <p className="mt-2 text-xs text-rose-500">That doesn&apos;t contain a place id.</p>}
    </form>
  );
}

function PlacesDirectory() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const kind: PlaceListKind = searchParams.get("list") === "unclaimed" ? "unclaimed" : "published";

  const [search, setSearch] = useState("");
  const [city, setCity] = useState("");
  const [placeType, setPlaceType] = useState<string>(ALL_TYPES);
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search, 400);
  const debouncedCity = useDebounce(city, 400);

  const filters = {
    search: debouncedSearch,
    city: debouncedCity,
    placeType: placeType === ALL_TYPES ? null : placeType,
  };
  const { places, total, lastPage, isLoading, isFetching, error, refetch } = usePlaces({ kind, page, limit: PAGE_SIZE, ...filters });
  // Tab counts ignore the filters, so they always show the size of each list.
  const publishedCount = usePlaces({ kind: "published", limit: 1 }).total;
  const unclaimedCount = usePlaces({ kind: "unclaimed", limit: 1 }).total;

  const setKind = (next: PlaceListKind) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("list", next);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    setPage(1);
  };

  const tabs: StatusTab<PlaceListKind>[] = [
    { value: "published", label: "Published", count: publishedCount },
    { value: "unclaimed", label: "Unclaimed", count: unclaimedCount },
  ];
  const filtered = !!(debouncedSearch.trim() || debouncedCity.trim() || filters.placeType);

  return (
    <>
      <PageHeader
        title="Places"
        subtitle="Listings on SpinStrip. Open one to publish, unpublish or reject it."
        actions={
          <Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={cn(isFetching && "animate-spin")} /> Refresh
          </Button>
        }
      />

      <OpenById />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <StatusTabs label="Place list" tabs={tabs} value={kind} onChange={setKind} />
      </div>

      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_200px_180px]">
        <SearchBar
          placeholder="Search place name…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="w-full"
        />
        <Select
          value={placeType}
          onValueChange={(value) => {
            setPlaceType(value);
            setPage(1);
          }}
        >
          <SelectTrigger aria-label="Place type">
            <SelectValue placeholder="Every type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_TYPES}>Every type</SelectItem>
            {PLACE_TYPES.map((type) => (
              <SelectItem key={type} value={type}>
                {placeTypeLabel(type)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          value={city}
          onChange={(e) => {
            setCity(e.target.value);
            setPage(1);
          }}
          placeholder="City"
          aria-label="City"
        />
      </div>

      <div className="overflow-hidden rounded-2xl border bg-card">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : error ? (
          <EmptyState icon={<AlertTriangle />} title="Couldn't load places" description={`The service returned: ${error}`} />
        ) : places.length === 0 ? (
          <EmptyState
            icon={<MapPin />}
            title={filtered ? "No places match" : kind === "unclaimed" ? "No unclaimed places" : "No published places"}
            description={filtered ? "Try another name, type or city." : "Nothing here yet."}
          />
        ) : (
          <>
            {/* Phones: cards */}
            <ul className="divide-y md:hidden">
              {places.map((place) => (
                <li key={place.id}>
                  <Link href={`/places/${place.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50">
                    <Thumb place={place} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-foreground">{place.name}</p>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {placeTypeLabel(place.placeType)} · {place.city || "—"}
                      </p>
                    </div>
                    <StatusPill status={place.status} label={PLACE_STATUS_LABELS[place.status] ?? place.status} />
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
                    <TableHead>Place</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {places.map((place) => (
                    <TableRow key={place.id} onClick={() => router.push(`/places/${place.id}`)} className="cursor-pointer">
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Thumb place={place} />
                          <Link href={`/places/${place.id}`} className="font-semibold text-foreground hover:text-primary">
                            {place.name}
                          </Link>
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{placeTypeLabel(place.placeType)}</TableCell>
                      <TableCell className="text-muted-foreground">{[place.city, place.state].filter(Boolean).join(", ") || "—"}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{fmtDate(place.createdAt)}</TableCell>
                      <TableCell>
                        <StatusPill status={place.status} label={PLACE_STATUS_LABELS[place.status] ?? place.status} />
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
    </>
  );
}

export default function PlacesPage() {
  return (
    <Suspense fallback={<Loader />}>
      <PlacesDirectory />
    </Suspense>
  );
}
