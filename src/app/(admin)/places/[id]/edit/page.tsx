"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import ConfirmDialog from "@/components/confirm-dialog";
import EmptyState from "@/components/empty-state";
import Field from "@/components/field";
import Loader from "@/components/loader";
import StatusPill from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PLACE_STATUS_LABELS, placeTypeLabel, useDeletePlace, usePlace, type Place } from "@/hooks/use-places";
import DetailsPanel from "./_components/details-panel";
import FacilitiesPanel from "./_components/facilities-panel";
import HoursPanel from "./_components/hours-panel";
import MediaPanel from "./_components/media-panel";

const TABS = [
  { value: "details", label: "Details" },
  { value: "hours", label: "Opening hours" },
  { value: "media", label: "Photos & documents" },
  { value: "facilities", label: "Facilities & fees" },
  { value: "danger", label: "Delete" },
] as const;

type Tab = (typeof TABS)[number]["value"];

function DangerZone({ place }: { place: Place }) {
  const router = useRouter();
  const remove = useDeletePlace();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const matches = typed.trim().toLowerCase() === place.name.trim().toLowerCase();

  return (
    <section className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-5">
      <h2 className="font-display text-base font-bold text-foreground">Delete this place</h2>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
        It disappears from SpinStrip and from the merchant&apos;s dashboard, along with its facilities. The backend keeps a
        soft-deleted copy, but there&apos;s no way to restore it from here. To only hide it, use Unpublish on the place page instead.
      </p>
      <Button
        variant="destructive"
        className="mt-4"
        onClick={() => {
          setTyped("");
          setOpen(true);
        }}
      >
        <Trash2 /> Delete place
      </Button>

      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Delete ${place.name}?`}
        description="This can't be undone from the admin console."
        confirmLabel="Delete place"
        destructive
        pending={remove.isPending}
        onConfirm={() => {
          if (!matches) return toast.error("Type the place's name exactly to confirm.");
          remove.mutate(place.id, {
            onSuccess: () => {
              toast.success(`${place.name} deleted`);
              router.replace("/places");
            },
            onError: (err) => toast.error(err.message),
          });
        }}
      >
        <Field label={`Type "${place.name}" to confirm`} htmlFor="confirm-name">
          <Input id="confirm-name" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        </Field>
      </ConfirmDialog>
    </section>
  );
}

function EditPlace() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { place, isLoading, error } = usePlace(id);
  const tabParam = searchParams.get("tab");
  const tab: Tab = TABS.some((t) => t.value === tabParam) ? (tabParam as Tab) : "details";

  const setTab = (next: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", next);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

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

  return (
    <>
      <Link
        href={`/places/${place.id}`}
        className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> {place.name}
      </Link>
      <div className="mb-5 mt-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-display text-2xl font-bold text-foreground">Edit place</h1>
          <StatusPill status={place.status} label={PLACE_STATUS_LABELS[place.status] ?? place.status} />
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {place.name} · {placeTypeLabel(place.placeType)}. Changes go live as you save each section.
        </p>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="no-scrollbar mb-4 max-w-full flex-nowrap justify-start overflow-x-auto [&>*]:shrink-0">
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="details">
          <DetailsPanel place={place} />
        </TabsContent>
        <TabsContent value="hours">
          <HoursPanel place={place} />
        </TabsContent>
        <TabsContent value="media">
          <MediaPanel place={place} />
        </TabsContent>
        <TabsContent value="facilities">
          <FacilitiesPanel place={place} />
        </TabsContent>
        <TabsContent value="danger">
          <DangerZone place={place} />
        </TabsContent>
      </Tabs>
    </>
  );
}

export default function EditPlacePage() {
  return (
    <Suspense fallback={<Loader />}>
      <EditPlace />
    </Suspense>
  );
}
