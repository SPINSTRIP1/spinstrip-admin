"use client";

import { useState } from "react";
import { Loader2, Pencil, Plus, Save, Trash2, Upload } from "lucide-react";
import toast from "react-hot-toast";
import ConfirmDialog from "@/components/confirm-dialog";
import EmptyState from "@/components/empty-state";
import Field from "@/components/field";
import ImagePicker from "@/components/image-picker";
import StatusPill from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  useCreateFacility,
  useCreateFee,
  useDeleteFacility,
  useDeleteFacilityImage,
  useDeleteFee,
  useUpdateFacility,
  useUpdateFee,
  useUploadFacilityImages,
  type FacilityInput,
  type FeeInput,
} from "@/hooks/use-place-facilities";
import type { FacilityAccessType, Place, PlaceFacility, PlaceFee } from "@/hooks/use-places";
import { cn } from "@/lib/utils";
import { formatNaira } from "@/utils";

const MAX_FACILITY_IMAGES = 10;

interface FeeDraft {
  name: string;
  /** Kept as typed so amounts are never rounded. */
  amount: string;
  description: string;
}

const emptyFee = (): FeeDraft => ({ name: "", amount: "", description: "" });

/** The API takes at most 2 decimal places (1000.12 yes, 1000.123 no). Never rounded for the user. */
const AMOUNT = /^\d+(\.\d{1,2})?$/;
const validAmount = (amount: string) => AMOUNT.test(amount.trim());
const AMOUNT_HINT = "Use a number with at most 2 decimal places, e.g. 5000 or 1500.50.";

const needsFee = (accessType: FacilityAccessType, isGated: boolean) => accessType === "PRICED" || isGated;

const accessLabel = (f: Pick<PlaceFacility, "accessType" | "isGated">) =>
  f.accessType === "PRICED" ? "Priced (tiers)" : f.isGated ? "Open, gate fee" : "Open, free";

/* ----------------------------------------------------------------------------------------------- */
/* Add / edit facility dialog                                                                       */
/* ----------------------------------------------------------------------------------------------- */

function FacilityDialog({
  place,
  facility,
  open,
  onOpenChange,
}: {
  place: Place;
  /** Editing this facility; null = adding a new one. */
  facility: PlaceFacility | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const create = useCreateFacility();
  const update = useUpdateFacility();
  const editing = !!facility;
  const [name, setName] = useState(facility?.name ?? "");
  const [category, setCategory] = useState(facility?.category ?? "");
  const [description, setDescription] = useState(facility?.description ?? "");
  const [accessType, setAccessType] = useState<FacilityAccessType>(facility?.accessType ?? "OPEN");
  const [isGated, setIsGated] = useState(facility?.isGated ?? false);
  const [redirectUrl, setRedirectUrl] = useState(facility?.redirectUrl ?? "");
  const [fees, setFees] = useState<FeeDraft[]>([emptyFee()]);
  const [files, setFiles] = useState<File[]>([]);
  const pending = create.isPending || update.isPending;

  const categories = Array.from(new Set(place.facilities.map((f) => f.category).filter(Boolean)));
  const gated = accessType === "OPEN" && isGated;

  const submit = () => {
    if (name.trim().length < 2) return toast.error("The facility needs a name.");
    if (category.trim().length < 2) return toast.error("Give the facility a category, e.g. Swimming Pool.");
    if (redirectUrl.trim() && !/^https?:\/\//i.test(redirectUrl.trim())) return toast.error("Start the booking link with https://");

    const input: FacilityInput = {
      name: name.trim(),
      facilityCategory: category.trim(),
      description: description.trim(),
      accessType,
      isGated: accessType === "OPEN" ? isGated : false,
      ...(redirectUrl.trim() && { redirectUrl: redirectUrl.trim() }),
    };

    if (editing) {
      if (needsFee(accessType, input.isGated ?? false) && facility.fees.length === 0) {
        return toast.error("Add a fee tier to this facility first (in its card), then make it priced or gated.");
      }
      update.mutate(
        { id: facility.id, changes: input },
        {
          onSuccess: () => {
            toast.success("Facility saved");
            onOpenChange(false);
          },
          onError: (err) => toast.error(err.message),
        },
      );
      return;
    }

    const filled = fees.filter((f) => f.name.trim() || f.amount.trim());
    if (filled.some((f) => !f.name.trim() || !validAmount(f.amount))) return toast.error(`Every fee tier needs a name and an amount. ${AMOUNT_HINT}`);
    if (needsFee(accessType, input.isGated ?? false) && filled.length === 0) {
      return toast.error(accessType === "PRICED" ? "A priced facility needs at least one tier." : "Add the gate fee.");
    }
    const feeInputs: FeeInput[] = filled.map((f) => ({ name: f.name.trim(), amount: Number(f.amount), description: f.description.trim() || undefined }));
    create.mutate(
      { placeId: place.id, facility: input, fees: feeInputs, files },
      {
        onSuccess: () => {
          toast.success("Facility added");
          onOpenChange(false);
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{editing ? `Edit ${facility.name}` : "Add a facility"}</DialogTitle>
          <DialogDescription>
            {editing ? "Fee tiers and photos are edited on the facility card." : `Something customers can use or book at ${place.name}.`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" htmlFor="facility-name">
              <Input id="facility-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Olympic size pool" />
            </Field>
            <Field label="Category" htmlFor="facility-category">
              <Input id="facility-category" list="facility-categories" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Swimming Pool" />
              <datalist id="facility-categories">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </Field>
          </div>
          <Field label="Description" htmlFor="facility-description">
            <Textarea id="facility-description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>

          <Field label="Access">
            <div className="grid grid-cols-2 gap-2">
              {(["OPEN", "PRICED"] as FacilityAccessType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setAccessType(type)}
                  className={cn(
                    "rounded-xl border p-3 text-left transition-colors",
                    accessType === type ? "border-primary bg-primary/5" : "hover:bg-muted/50",
                  )}
                >
                  <span className="block text-sm font-semibold text-foreground">{type === "OPEN" ? "Open" : "Priced"}</span>
                  <span className="block text-[11px] text-muted-foreground">
                    {type === "OPEN" ? "Free entry, or a single gate fee" : "Tiers to choose from, like room types"}
                  </span>
                </button>
              ))}
            </div>
          </Field>
          {accessType === "OPEN" && (
            <label className="flex items-center gap-3 text-sm font-medium text-foreground">
              <Switch checked={isGated} onCheckedChange={setIsGated} /> Charges a gate fee
            </label>
          )}

          <Field label="External booking link" htmlFor="facility-redirect" hint="Optional. Send customers to the merchant's own booking page instead.">
            <Input id="facility-redirect" value={redirectUrl} onChange={(e) => setRedirectUrl(e.target.value)} placeholder="https://" />
          </Field>

          {!editing && (
            <>
              <Field label={accessType === "PRICED" ? "Tiers" : gated ? "Gate fee" : "Fees (optional)"}>
                <div className="space-y-2">
                  {fees.map((fee, i) => (
                    <div key={i} className="grid grid-cols-[1fr_120px_auto] gap-2">
                      <Input
                        aria-label={`Tier ${i + 1} name`}
                        value={fee.name}
                        onChange={(e) => setFees((rows) => rows.map((r, j) => (j === i ? { ...r, name: e.target.value } : r)))}
                        placeholder={gated ? "Gate fee" : "Standard"}
                      />
                      <Input
                        aria-label={`Tier ${i + 1} amount in naira`}
                        inputMode="decimal"
                        value={fee.amount}
                        onChange={(e) => setFees((rows) => rows.map((r, j) => (j === i ? { ...r, amount: e.target.value } : r)))}
                        placeholder="₦ amount"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove tier ${i + 1}`}
                        onClick={() => setFees((rows) => (rows.length === 1 ? [emptyFee()] : rows.filter((_, j) => j !== i)))}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  ))}
                  {(accessType === "PRICED" || fees.length === 0) && (
                    <Button type="button" variant="soft" size="sm" onClick={() => setFees((rows) => [...rows, emptyFee()])}>
                      <Plus /> Add tier
                    </Button>
                  )}
                </div>
              </Field>
              <Field label="Photos (optional)">
                <ImagePicker value={files} onChange={setFiles} max={MAX_FACILITY_IMAGES} showCover={false} />
              </Field>
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button variant="brand" onClick={submit} disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            {editing ? "Save facility" : "Add facility"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ----------------------------------------------------------------------------------------------- */
/* Fee tier row (inline edit)                                                                        */
/* ----------------------------------------------------------------------------------------------- */

function FeeRow({
  placeId,
  facility,
  fee,
  onCancelNew,
}: {
  placeId: string;
  facility: PlaceFacility;
  /** null = a new, unsaved tier. */
  fee: PlaceFee | null;
  onCancelNew?: () => void;
}) {
  const create = useCreateFee();
  const update = useUpdateFee();
  const remove = useDeleteFee();
  const [editing, setEditing] = useState(!fee);
  const [draft, setDraft] = useState<FeeDraft>({ name: fee?.name ?? "", amount: fee?.amount ?? "", description: fee?.description ?? "" });
  const [active, setActive] = useState(fee?.isActive ?? true);
  const [confirming, setConfirming] = useState(false);
  const pending = create.isPending || update.isPending;
  const isLastRequired = !!fee && facility.fees.length === 1 && needsFee(facility.accessType, facility.isGated);

  const save = () => {
    if (!draft.name.trim() || !validAmount(draft.amount)) return toast.error(`A tier needs a name and an amount. ${AMOUNT_HINT}`);
    const input: FeeInput = { name: draft.name.trim(), amount: Number(draft.amount), description: draft.description.trim() || undefined, isActive: active };
    if (!fee) {
      create.mutate(
        { placeId, facilityId: facility.id, fee: input },
        { onSuccess: () => (toast.success("Tier added"), onCancelNew?.()), onError: (err) => toast.error(err.message) },
      );
      return;
    }
    update.mutate(
      { id: fee.id, changes: input },
      { onSuccess: () => (toast.success("Tier saved"), setEditing(false)), onError: (err) => toast.error(err.message) },
    );
  };

  if (!editing && fee) {
    return (
      <li className="flex flex-wrap items-center gap-3 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-foreground">
            {fee.name || "Tier"} {!fee.isActive && <StatusPill status="paused" label="Hidden" />}
          </p>
          {fee.description && <p className="text-xs text-muted-foreground">{fee.description}</p>}
        </div>
        <span className="text-sm font-bold tabular-nums text-foreground">{fee.currency === "NGN" ? formatNaira(fee.amount) : `${fee.amount} ${fee.currency}`}</span>
        <Button type="button" variant="ghost" size="icon" aria-label={`Edit ${fee.name}`} onClick={() => setEditing(true)}>
          <Pencil />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Delete ${fee.name}`}
          onClick={() => (isLastRequired ? toast.error("This facility needs at least one tier. Add another first, or make it free.") : setConfirming(true))}
        >
          <Trash2 />
        </Button>
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title={`Delete the "${fee.name}" tier?`}
          description="Customers can no longer choose it. Past bookings keep their price."
          confirmLabel="Delete tier"
          destructive
          pending={remove.isPending}
          onConfirm={() =>
            remove.mutate(fee.id, { onSuccess: () => (toast.success("Tier deleted"), setConfirming(false)), onError: (err) => toast.error(err.message) })
          }
        />
      </li>
    );
  }

  return (
    <li className="space-y-2 py-2.5">
      <div className="grid gap-2 sm:grid-cols-[1fr_130px]">
        <Input aria-label="Tier name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Standard" />
        <Input
          aria-label="Amount in naira"
          inputMode="decimal"
          value={draft.amount}
          onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
          placeholder="₦ amount"
        />
      </div>
      <Input aria-label="Tier description" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} placeholder="What this tier includes (optional)" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-xs font-medium text-foreground">
          <Switch checked={active} onCheckedChange={setActive} /> Customers can choose it
        </label>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={pending}
            onClick={() => {
              if (!fee) return onCancelNew?.();
              setDraft({ name: fee.name, amount: fee.amount, description: fee.description ?? "" });
              setActive(fee.isActive);
              setEditing(false);
            }}
          >
            Cancel
          </Button>
          <Button type="button" variant="brand" size="sm" onClick={save} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : <Save />}
            {fee ? "Save tier" : "Add tier"}
          </Button>
        </div>
      </div>
    </li>
  );
}

/* ----------------------------------------------------------------------------------------------- */
/* Facility card                                                                                     */
/* ----------------------------------------------------------------------------------------------- */

function FacilityCard({ place, facility, onEdit }: { place: Place; facility: PlaceFacility; onEdit: () => void }) {
  const remove = useDeleteFacility();
  const uploadImages = useUploadFacilityImages();
  const removeImage = useDeleteFacilityImage();
  const [addingFee, setAddingFee] = useState(false);
  const [newPhotos, setNewPhotos] = useState<File[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [imageToRemove, setImageToRemove] = useState<string | null>(null);
  const slotsLeft = Math.max(MAX_FACILITY_IMAGES - facility.images.length, 0);

  return (
    <section className="rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-base font-bold text-foreground">{facility.name}</h3>
          <p className="text-xs text-muted-foreground">
            {facility.category || "No category"} · {accessLabel(facility)}
          </p>
          {facility.redirectUrl && (
            <a href={facility.redirectUrl} target="_blank" rel="noreferrer" className="text-xs font-semibold text-primary hover:underline">
              External booking link
            </a>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={onEdit}>
            <Pencil /> Edit
          </Button>
          <Button variant="outline" size="sm" className="text-rose-600 hover:text-rose-600" onClick={() => setConfirmDelete(true)}>
            <Trash2 /> Delete
          </Button>
        </div>
      </div>
      {facility.description && <p className="mt-3 whitespace-pre-line text-sm text-muted-foreground">{facility.description}</p>}

      <div className="mt-4">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Fee tiers ({facility.fees.length})</h4>
          {!addingFee && (
            <Button variant="soft" size="sm" onClick={() => setAddingFee(true)}>
              <Plus /> Add tier
            </Button>
          )}
        </div>
        <ul className="divide-y">
          {facility.fees.map((fee) => (
            <FeeRow key={fee.id} placeId={place.id} facility={facility} fee={fee} />
          ))}
          {addingFee && <FeeRow placeId={place.id} facility={facility} fee={null} onCancelNew={() => setAddingFee(false)} />}
        </ul>
        {facility.fees.length === 0 && !addingFee && (
          <p className="py-2 text-xs text-muted-foreground">{needsFee(facility.accessType, facility.isGated) ? "This facility needs a tier." : "Free to use."}</p>
        )}
      </div>

      <div className="mt-4">
        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Photos</h4>
        <ImagePicker
          value={newPhotos}
          onChange={setNewPhotos}
          existing={facility.images}
          onRemoveExisting={(index) => setImageToRemove(facility.images[index])}
          max={MAX_FACILITY_IMAGES}
          showCover={false}
        />
        {newPhotos.length > 0 && (
          <div className="mt-2 flex justify-end">
            <Button
              variant="brand"
              size="sm"
              disabled={uploadImages.isPending || newPhotos.length > slotsLeft}
              onClick={() =>
                uploadImages.mutate(
                  { id: facility.id, files: newPhotos },
                  { onSuccess: () => (toast.success("Photos uploaded"), setNewPhotos([])), onError: (err) => toast.error(err.message) },
                )
              }
            >
              {uploadImages.isPending ? <Loader2 className="animate-spin" /> : <Upload />}
              Upload {newPhotos.length} photo{newPhotos.length === 1 ? "" : "s"}
            </Button>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${facility.name}?`}
        description="It's removed from the listing and can't be booked any more. Existing bookings aren't cancelled."
        confirmLabel="Delete facility"
        destructive
        pending={remove.isPending}
        onConfirm={() =>
          remove.mutate(facility.id, { onSuccess: () => (toast.success("Facility deleted"), setConfirmDelete(false)), onError: (err) => toast.error(err.message) })
        }
      />
      <ConfirmDialog
        open={!!imageToRemove}
        onOpenChange={(open) => !open && setImageToRemove(null)}
        title="Remove this photo?"
        confirmLabel="Remove"
        destructive
        pending={removeImage.isPending}
        onConfirm={() =>
          imageToRemove &&
          removeImage.mutate(
            { id: facility.id, imageUrl: imageToRemove },
            { onSuccess: () => (toast.success("Photo removed"), setImageToRemove(null)), onError: (err) => toast.error(err.message) },
          )
        }
      />
    </section>
  );
}

export default function FacilitiesPanel({ place }: { place: Place }) {
  const [dialog, setDialog] = useState<{ facility: PlaceFacility | null } | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {place.facilities.length} facilit{place.facilities.length === 1 ? "y" : "ies"} customers can use or book.
        </p>
        <Button variant="brand" onClick={() => setDialog({ facility: null })}>
          <Plus /> Add facility
        </Button>
      </div>

      {place.facilities.length === 0 ? (
        <div className="rounded-2xl border bg-card">
          <EmptyState title="No facilities yet" description="Add things like a pool, rooms or a table reservation." />
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {place.facilities.map((facility) => (
            <FacilityCard key={facility.id} place={place} facility={facility} onEdit={() => setDialog({ facility })} />
          ))}
        </div>
      )}

      {dialog && (
        <FacilityDialog
          key={dialog.facility?.id ?? "new"}
          place={place}
          facility={dialog.facility}
          open
          onOpenChange={(open) => !open && setDialog(null)}
        />
      )}
    </div>
  );
}
