"use client";

import { useRef, useState } from "react";
import { FileText, ImageOff, Loader2, RefreshCcw, Trash2, Upload } from "lucide-react";
import toast from "react-hot-toast";
import ConfirmDialog from "@/components/confirm-dialog";
import Field from "@/components/field";
import ImagePicker from "@/components/image-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  PLACE_DOCUMENTS,
  useDeletePlaceMedia,
  useUpdatePlace,
  useUploadPlaceMedia,
  type Place,
  type PlaceMediaKey,
} from "@/hooks/use-places";
import { EditCard } from "./form-bits";

const MAX_GALLERY = 10;
const MAX_DOC_MB = 20;
const MAX_VIDEO_MB = 100;

/** Hidden file input opened by a button; hands back the chosen file. */
function FileButton({
  accept,
  onPick,
  disabled,
  children,
  variant = "outline",
}: {
  accept: string;
  onPick: (file: File) => void;
  disabled?: boolean;
  children: React.ReactNode;
  variant?: "outline" | "soft";
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button type="button" variant={variant} size="sm" disabled={disabled} onClick={() => ref.current?.click()}>
        {children}
      </Button>
      <input
        ref={ref}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onPick(file);
          e.target.value = "";
        }}
      />
    </>
  );
}

export default function MediaPanel({ place }: { place: Place }) {
  const upload = useUploadPlaceMedia();
  const remove = useDeletePlaceMedia();
  const update = useUpdatePlace();
  const [newPhotos, setNewPhotos] = useState<File[]>([]);
  const [uploadingKey, setUploadingKey] = useState<PlaceMediaKey | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ url: string; label: string } | null>(null);
  const [videoUrl, setVideoUrl] = useState("");

  const send = (key: PlaceMediaKey, files: File | File[], done: string, after?: () => void) => {
    setUploadingKey(key);
    upload.mutate(
      { id: place.id, files: { [key]: files } },
      {
        onSuccess: () => {
          toast.success(done);
          after?.();
        },
        onError: (err) => toast.error(err.message),
        onSettled: () => setUploadingKey(null),
      },
    );
  };

  const checkSize = (file: File, maxMb: number) => {
    if (file.size > maxMb * 1024 * 1024) {
      toast.error(`${file.name} is over ${maxMb} MB.`);
      return false;
    }
    return true;
  };

  const confirmDelete = () => {
    if (!pendingDelete) return;
    remove.mutate(
      { id: place.id, mediaUrl: pendingDelete.url },
      {
        onSuccess: () => {
          toast.success(`${pendingDelete.label} removed`);
          setPendingDelete(null);
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  const saveVideoLink = () => {
    const link = videoUrl.trim();
    if (!/^https?:\/\//i.test(link)) return toast.error("Paste a full link starting with https://");
    update.mutate(
      { id: place.id, changes: { ownershipVideoUrl: link } },
      {
        onSuccess: () => {
          toast.success("Ownership video link saved");
          setVideoUrl("");
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  const slotsLeft = Math.max(MAX_GALLERY - place.images.length, 0);

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <div className="space-y-4">
        <EditCard title="Cover image" description="The main photo on the listing and in search results.">
          <div className="overflow-hidden rounded-xl border bg-muted">
            {place.coverImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={place.coverImage} alt={`${place.name} cover`} className="aspect-[16/9] w-full object-cover" />
            ) : (
              <div className="grid aspect-[16/9] place-items-center text-muted-foreground">
                <ImageOff className="h-6 w-6" />
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <FileButton
              accept="image/jpeg,image/png,image/webp"
              disabled={upload.isPending}
              onPick={(file) => checkSize(file, 10) && send("coverImage", file, "Cover image updated")}
            >
              {uploadingKey === "coverImage" ? <Loader2 className="animate-spin" /> : <RefreshCcw />}
              {place.coverImage ? "Replace cover" : "Upload cover"}
            </FileButton>
            {place.coverImage && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-rose-600 hover:text-rose-600"
                onClick={() => setPendingDelete({ url: place.coverImage!, label: "Cover image" })}
              >
                <Trash2 /> Remove
              </Button>
            )}
          </div>
        </EditCard>

        <EditCard title="Documents" description="Ownership evidence and policies. Uploading replaces the current file.">
          <ul className="divide-y">
            {PLACE_DOCUMENTS.map((doc) => {
              const current = place.documents.find((d) => d.key === doc.key);
              const isVideo = doc.key === "ownershipVideo";
              return (
                <li key={doc.key} className="flex flex-wrap items-center gap-3 py-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                    <FileText className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">{doc.label}</p>
                    {current ? (
                      <a href={current.url} target="_blank" rel="noreferrer" className="text-xs font-semibold text-primary hover:underline">
                        Open current file
                      </a>
                    ) : (
                      <p className="text-xs text-muted-foreground">Not uploaded</p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <FileButton
                      accept={doc.accept}
                      disabled={upload.isPending}
                      onPick={(file) => checkSize(file, isVideo ? MAX_VIDEO_MB : MAX_DOC_MB) && send(doc.key, file, `${doc.label} uploaded`)}
                    >
                      {uploadingKey === doc.key ? <Loader2 className="animate-spin" /> : <Upload />}
                      {current ? "Replace" : "Upload"}
                    </FileButton>
                    {current && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove ${doc.label.toLowerCase()}`}
                        onClick={() => setPendingDelete({ url: current.url, label: doc.label })}
                      >
                        <Trash2 />
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <Field label="Or link an ownership video" hint="A YouTube or Vimeo link instead of uploading the file.">
            <div className="flex gap-2">
              <Input value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" />
              <Button type="button" variant="soft" onClick={saveVideoLink} disabled={!videoUrl.trim() || update.isPending}>
                {update.isPending && <Loader2 className="animate-spin" />}
                Save link
              </Button>
            </div>
          </Field>
        </EditCard>
      </div>

      <EditCard
        title="Photo gallery"
        description={`Extra photos on the listing (up to ${MAX_GALLERY}). Remove one with its ×; new ones upload when you press Upload.`}
      >
        <ImagePicker
          value={newPhotos}
          onChange={setNewPhotos}
          existing={place.images}
          onRemoveExisting={(index) => setPendingDelete({ url: place.images[index], label: "Photo" })}
          max={MAX_GALLERY}
          showCover={false}
        />
        {newPhotos.length > 0 && (
          <div className="flex items-center justify-end gap-3">
            {newPhotos.length > slotsLeft && <span className="text-xs text-rose-600">Only {slotsLeft} more fit.</span>}
            <Button
              type="button"
              variant="brand"
              disabled={upload.isPending || newPhotos.length > slotsLeft}
              onClick={() => send("images", newPhotos, `${newPhotos.length} photo${newPhotos.length === 1 ? "" : "s"} uploaded`, () => setNewPhotos([]))}
            >
              {uploadingKey === "images" ? <Loader2 className="animate-spin" /> : <Upload />}
              Upload {newPhotos.length} photo{newPhotos.length === 1 ? "" : "s"}
            </Button>
          </div>
        )}
      </EditCard>

      <ConfirmDialog
        open={!!pendingDelete}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={`Remove ${pendingDelete?.label.toLowerCase() ?? "this file"}?`}
        description="It's deleted from the listing and from storage. Upload it again if you need it back."
        confirmLabel="Remove"
        destructive
        pending={remove.isPending}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
