"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, CheckCircle2, EyeOff, ExternalLink as ExternalIcon, FileText, Loader2, Pencil, XCircle } from "lucide-react";
import toast from "react-hot-toast";
import { ExternalLink, Row, Section } from "@/components/detail-section";
import EmptyState from "@/components/empty-state";
import Loader from "@/components/loader";
import StatusPill from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  PLACE_STATUS_LABELS,
  placeTypeLabel,
  publicPlaceUrl,
  usePlace,
  useUpdatePlaceStatus,
  type PlaceStatus,
} from "@/hooks/use-places";
import { fmtDate, fmtDateTime, formatNaira } from "@/utils";

type PlaceAction = Exclude<PlaceStatus, "DRAFT">;

const ACTIONS: Record<
  PlaceAction,
  { title: string; description: string; confirm: string; variant: "brand" | "destructive"; done: string }
> = {
  PUBLISHED: {
    title: "Publish this place?",
    description: "It goes live on SpinStrip straight away and customers can find and book it.",
    confirm: "Publish",
    variant: "brand",
    done: "Place published",
  },
  UNPUBLISHED: {
    title: "Unpublish this place?",
    description: "It's taken off SpinStrip. The merchant keeps it and you can publish it again later.",
    confirm: "Unpublish",
    variant: "destructive",
    done: "Place unpublished",
  },
  REJECTED: {
    title: "Reject this place?",
    description: "The merchant sees your reason and can fix the listing and submit it again. Say exactly what needs changing.",
    confirm: "Reject",
    variant: "destructive",
    done: "Place rejected",
  },
};

const short = (id: string | null) => (id ? `${id.slice(0, 8)}…` : "—");

export default function PlaceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { place, isLoading, error } = usePlace(id);
  const update = useUpdatePlaceStatus();
  const [action, setAction] = useState<PlaceAction | null>(null);
  const [reason, setReason] = useState("");

  if (isLoading) return <Loader />;
  if (error || !place) {
    return (
      <EmptyState
        icon={<AlertTriangle />}
        title="Couldn't load this place"
        description={error ?? "Check the id. It may have been deleted."}
        action={
          <Button variant="outline" asChild>
            <Link href="/places">Back to places</Link>
          </Button>
        }
      />
    );
  }

  const current = action ? ACTIONS[action] : null;
  const photos = [place.coverImage, ...place.images].filter((src, i, all): src is string => !!src && all.indexOf(src) === i);
  const mapUrl =
    place.latitude && place.longitude ? `https://www.google.com/maps?q=${place.latitude},${place.longitude}` : null;
  const bulkCreated = !!place.createdBy && place.createdBy !== place.userId;

  const openAction = (next: PlaceAction) => {
    setReason(next === "REJECTED" ? "" : (place.rejectionReason ?? ""));
    setAction(next);
  };

  const confirm = () => {
    if (!action) return;
    if (action === "REJECTED" && !reason.trim()) {
      toast.error("Add a reason so the merchant knows what to fix.");
      return;
    }
    update.mutate(
      { id: place.id, status: action, rejectionReason: reason },
      {
        onSuccess: () => {
          toast.success(current?.done ?? "Updated");
          setAction(null);
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <>
      <Link href="/places" className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Places
      </Link>

      <div className="mb-6 mt-2 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-bold text-foreground">{place.name}</h1>
            <StatusPill status={place.status} label={PLACE_STATUS_LABELS[place.status] ?? place.status} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {placeTypeLabel(place.placeType)} · {[place.city, place.state].filter(Boolean).join(", ") || "No city"} · created{" "}
            {fmtDate(place.createdAt)} · updated {fmtDateTime(place.updatedAt)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href={`/places/${place.id}/edit`}>
              <Pencil /> Edit
            </Link>
          </Button>
          {place.status === "PUBLISHED" && (
            <Button variant="outline" asChild>
              <a href={publicPlaceUrl(place.id)} target="_blank" rel="noreferrer">
                <ExternalIcon /> View on site
              </a>
            </Button>
          )}
          {place.status === "PUBLISHED" && (
            <Button variant="outline" className="text-rose-600 hover:text-rose-600" onClick={() => openAction("UNPUBLISHED")}>
              <EyeOff /> Unpublish
            </Button>
          )}
          {place.status !== "REJECTED" && place.status !== "PUBLISHED" && (
            <Button variant="outline" className="text-rose-600 hover:text-rose-600" onClick={() => openAction("REJECTED")}>
              <XCircle /> Reject
            </Button>
          )}
          {place.status !== "PUBLISHED" && (
            <Button variant="brand" onClick={() => openAction("PUBLISHED")}>
              <CheckCircle2 /> Publish
            </Button>
          )}
        </div>
      </div>

      {place.status === "REJECTED" && place.rejectionReason && (
        <div className="mb-4 rounded-2xl border border-rose-500/20 bg-rose-500/5 p-4 text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-rose-600">Rejection reason</p>
          <p className="mt-1 text-foreground">{place.rejectionReason}</p>
        </div>
      )}

      {photos.length > 0 && (
        <div className="no-scrollbar -mx-1 mb-4 flex gap-3 overflow-x-auto px-1 pb-1">
          {photos.map((src, i) => (
            <a key={src} href={src} target="_blank" rel="noreferrer" className="relative shrink-0 overflow-hidden rounded-2xl border bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={`${place.name} photo ${i + 1}`} className="h-40 w-60 object-cover" loading="lazy" />
              {src === place.coverImage && (
                <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">Cover</span>
              )}
            </a>
          ))}
        </div>
      )}

      {place.stats && (
        <dl className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            { label: "Visitors", value: place.stats.visitors.toLocaleString() },
            { label: "Facilities", value: place.stats.facilities.toLocaleString() },
            { label: "Reservations", value: place.stats.reservations.toLocaleString() },
            { label: "Sales", value: place.stats.sales.toLocaleString() },
            { label: "Revenue", value: formatNaira(place.stats.revenue) },
          ].map((stat) => (
            <div key={stat.label} className="rounded-2xl border bg-card p-3">
              <dt className="text-[11px] text-muted-foreground">{stat.label}</dt>
              <dd className="text-lg font-bold tabular-nums text-foreground">{stat.value}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="space-y-4">
          <Section title="Listing">
            <Row label="Type">{placeTypeLabel(place.placeType)}</Row>
            <Row label="Address">{place.address || "—"}</Row>
            {place.landmarks && <Row label="Landmarks">{place.landmarks}</Row>}
            <Row label="City / state">{[place.city, place.state, place.country].filter(Boolean).join(", ") || "—"}</Row>
            <Row label="Map">
              <ExternalLink href={mapUrl} label={mapUrl ? `${place.latitude}, ${place.longitude}` : undefined} />
            </Row>
            {place.description && (
              <div className="py-2.5 text-sm">
                <p className="text-muted-foreground">Description</p>
                <p className="mt-1 whitespace-pre-line text-foreground">{place.description}</p>
              </div>
            )}
          </Section>

          <Section title="Contact">
            <Row label="Email">{place.emails.length ? place.emails.join(", ") : "—"}</Row>
            <Row label="Phone">{place.phoneNumbers.length ? place.phoneNumbers.join(", ") : "—"}</Row>
            <Row label="Website">
              <ExternalLink href={place.website} />
            </Row>
          </Section>
        </div>

        <div className="space-y-4">
          <Section title="Ownership and approval">
            <Row label="Owner (merchant user id)">
              <span className="font-mono text-xs" title={place.userId}>
                {place.userId || "—"}
              </span>
            </Row>
            {bulkCreated && (
              <Row label="Created by">
                <span className="font-mono text-xs" title={place.createdBy ?? ""}>
                  {short(place.createdBy)} (admin onboarding)
                </span>
              </Row>
            )}
            <Row label="Claimed">{place.claimedAt ? fmtDateTime(place.claimedAt) : "Not claimed"}</Row>
            <Row label="Approved">
              {place.approvedAt ? (
                <>
                  {fmtDateTime(place.approvedAt)}
                  <span className="block font-mono text-[11px] text-muted-foreground" title={place.approvedBy ?? ""}>
                    by {short(place.approvedBy)}
                  </span>
                </>
              ) : (
                "Not yet"
              )}
            </Row>
            {place.publishedAt && <Row label="Published">{fmtDateTime(place.publishedAt)}</Row>}
          </Section>

          <Section title={`Documents (${place.documents.length})`}>
            {place.documents.length === 0 ? (
              <p className="py-2.5 text-sm text-muted-foreground">No ownership documents or policies uploaded.</p>
            ) : (
              place.documents.map((doc) => (
                <a
                  key={doc.label}
                  href={doc.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-[48px] items-center gap-3 py-2.5 text-sm hover:text-primary"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                    <FileText className="h-4 w-4" />
                  </span>
                  <span className="flex-1 font-medium text-foreground">{doc.label}</span>
                  <span className="text-xs font-semibold text-primary">Open</span>
                </a>
              ))
            )}
          </Section>

          <Section title={`Facilities (${place.facilities.length})`}>
            {place.facilities.length === 0 ? (
              <p className="py-2.5 text-sm text-muted-foreground">No facilities added.</p>
            ) : (
              place.facilities.map((facility) => (
                <Row key={facility.id} label={facility.category || "Facility"}>
                  <span className="block">{facility.name}</span>
                  <span className="block text-xs font-normal text-muted-foreground">
                    {facility.fees.length === 0
                      ? facility.accessType === "PRICED" || facility.isGated
                        ? "No tier set"
                        : "Free"
                      : facility.fees.map((fee) => `${fee.name || "Tier"} ${formatNaira(fee.amount)}`).join(" · ")}
                  </span>
                </Row>
              ))
            )}
            <Link href={`/places/${place.id}/edit?tab=facilities`} className="inline-flex pt-3 text-xs font-semibold text-primary hover:underline">
              Manage facilities and fees
            </Link>
          </Section>

          <Section title="Opening hours">
            {place.operatingHours?.schedule.length ? (
              place.operatingHours.schedule.map((day) => (
                <Row key={day.day} label={day.day}>
                  {day.isOpen ? `${day.openingTime ?? "?"} – ${day.closingTime ?? "?"}` : <span className="text-muted-foreground">Closed</span>}
                </Row>
              ))
            ) : (
              <p className="py-2.5 text-sm text-muted-foreground">No opening hours set.</p>
            )}
            {(place.operatingHours?.holidays ?? []).map((h) => (
              <Row key={`${h.name}-${h.date}`} label={`${h.name} (${h.date}${h.isRecurring ? ", yearly" : ""})`}>
                {h.isOpen ? `${h.openingTime ?? "?"} – ${h.closingTime ?? "?"}` : <span className="text-muted-foreground">Closed</span>}
              </Row>
            ))}
          </Section>

          {Object.keys(place.metadata).length > 0 && (
            <Section title="Extra details">
              {Object.entries(place.metadata).map(([key, value]) => (
                <Row key={key} label={key}>
                  {/^https?:\/\//.test(value) ? <ExternalLink href={value} label="Open" /> : value}
                </Row>
              ))}
            </Section>
          )}
        </div>
      </div>

      <Dialog open={!!action} onOpenChange={(open) => !open && !update.isPending && setAction(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{current?.title}</DialogTitle>
            <DialogDescription>{current?.description}</DialogDescription>
          </DialogHeader>
          {action === "REJECTED" && (
            <div className="space-y-2">
              <Label htmlFor="rejection-reason">Reason for the merchant</Label>
              <Textarea
                id="rejection-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={4}
                placeholder="e.g. The ownership document is unreadable. Upload a clear scan of the lease or C of O."
              />
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAction(null)} disabled={update.isPending}>
              Cancel
            </Button>
            <Button variant={current?.variant} onClick={confirm} disabled={update.isPending}>
              {update.isPending && <Loader2 className="animate-spin" />}
              {current?.confirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
