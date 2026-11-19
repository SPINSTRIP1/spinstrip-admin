/**
 * Places (places service, through the gateway):
 *   GET    /places/public?search&placeType&city&page&limit   published places only (the `status`
 *                                                            filter is ignored by the API)
 *   GET    /places/unclaimed?search&placeType&city&page&limit  places nobody has claimed yet
 *   GET    /places/{id}           any place with facilities, fees, hours and stats (owner or admin)
 *   GET    /places/public/{id}    a published place, no token
 *   PATCH  /places/{id}/status    { status: DRAFT|PUBLISHED|REJECTED|UNPUBLISHED, rejectionReason }
 *   PATCH  /places/{id}           partial update; admins may edit any place (not its status)
 *   POST   /places/{id}/media     multipart: coverImage, images[], ownershipDocument, ownershipVideo,
 *                                 environmentalSafetyPolicy, privacyPolicy, disclaimers
 *   DELETE /places/{id}/media     { mediaUrl }
 *   DELETE /places/{id}           soft delete
 * There's no admin route that lists places waiting for approval, so those are opened by id.
 * Facilities and fee tiers live in use-place-facilities.ts.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PUBLIC_SITE_URL, SERVER_URL } from "@/constants";
import api from "@/lib/api/axios-client";
import { handleAxiosError } from "@/lib/api/handle-axios-error";

export type PlaceStatus = "DRAFT" | "PUBLISHED" | "REJECTED" | "UNPUBLISHED";

export const PLACE_STATUS_LABELS: Record<PlaceStatus, string> = {
  DRAFT: "Draft",
  PUBLISHED: "Published",
  REJECTED: "Rejected",
  UNPUBLISHED: "Unpublished",
};

export const PLACE_TYPES = [
  "HOTEL",
  "SHORT_LET",
  "BEACH_RESORT",
  "RECREATION_CENTER",
  "BUSINESS_HUB",
  "STADIUM",
  "SPORT_FACILITY",
  "COUNTRY_CLUB",
  "SPORT_RECREATION_CLUB",
  "HOSPITAL",
  "CLINIC",
  "PHARMACY",
  "SPA_WELLNESS_CENTER",
  "GYM",
  "STUDIO",
  "AIRPORT",
  "RAIL_STATION",
  "ROAD_TRANSPORT_HUB",
  "WATER_TRANSPORT_HUB",
  "RELIGIOUS_CENTRE",
  "POLICE_STATION",
  "COURT",
  "MILITARY_BARRACKS",
  "BANK",
  "STRIP_CLUB",
  "RESTAURANT",
  "CAFE",
  "SUPERMARKET",
  "NIGHTCLUB",
  "LOUNGE_BAR",
] as const;

export type PlaceType = (typeof PLACE_TYPES)[number];

/** "SPA_WELLNESS_CENTER" → "Spa wellness center". */
export const placeTypeLabel = (type: string | null | undefined) => {
  if (!type) return "—";
  const words = type.toLowerCase().replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

export interface PlaceFee {
  id: string;
  name: string;
  /** The API sends amounts as strings; never round them. */
  amount: string;
  currency: string;
  description: string | null;
  isActive: boolean;
}

export type FacilityAccessType = "OPEN" | "PRICED";

export interface PlaceFacility {
  id: string;
  placeId: string;
  name: string;
  category: string;
  description: string;
  accessType: FacilityAccessType;
  /** OPEN facilities only: entry needs a gate fee. */
  isGated: boolean;
  redirectUrl: string | null;
  images: string[];
  fees: PlaceFee[];
}

export const WEEK_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

export interface DayHours {
  day: string;
  isOpen: boolean;
  /** "HH:mm"; required when open. */
  openingTime?: string;
  closingTime?: string;
}

export interface HolidayHours {
  name: string;
  /** "MM-DD" when recurring, "YYYY-MM-DD" for one date. */
  date: string;
  isRecurring: boolean;
  isOpen: boolean;
  openingTime?: string;
  closingTime?: string;
}

export interface OperatingHours {
  schedule: DayHours[];
  holidays: HolidayHours[];
}

/** Upload keys for POST /places/{id}/media. */
export type PlaceMediaKey =
  | "coverImage"
  | "images"
  | "ownershipDocument"
  | "ownershipVideo"
  | "environmentalSafetyPolicy"
  | "privacyPolicy"
  | "disclaimers";

export type PlaceDocumentKey = Exclude<PlaceMediaKey, "coverImage" | "images">;

/** Each single-file document, the field its URL comes back in, and what it accepts. */
export const PLACE_DOCUMENTS: { key: PlaceDocumentKey; field: string; label: string; accept: string }[] = [
  { key: "ownershipDocument", field: "ownershipDocumentUrl", label: "Ownership document", accept: ".pdf,image/*" },
  { key: "ownershipVideo", field: "ownershipVideoUrl", label: "Ownership video", accept: "video/*" },
  { key: "environmentalSafetyPolicy", field: "environmentalSafetyPolicyUrl", label: "Environmental safety policy", accept: ".pdf,image/*" },
  { key: "privacyPolicy", field: "privacyPolicyUrl", label: "Privacy policy", accept: ".pdf,image/*" },
  { key: "disclaimers", field: "disclaimersUrl", label: "Disclaimers", accept: ".pdf,image/*" },
];

export interface Place {
  id: string;
  /** Owner (merchant user id). */
  userId: string;
  createdBy: string | null;
  claimedAt: string | null;
  name: string;
  description: string;
  address: string;
  landmarks: string | null;
  city: string;
  state: string;
  country: string;
  latitude: string | null;
  longitude: string | null;
  placeType: string;
  status: PlaceStatus;
  rejectionReason: string | null;
  publishedAt: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  emails: string[];
  phoneNumbers: string[];
  website: string | null;
  coverImage: string | null;
  images: string[];
  /** Ownership evidence and policies the merchant uploaded. */
  documents: { key: PlaceDocumentKey; label: string; url: string }[];
  operatingHours: OperatingHours | null;
  metadata: Record<string, string>;
  facilities: PlaceFacility[];
  /** Only on the signed-in detail. */
  stats: { visitors: number; facilities: number; reservations: number; sales: number; revenue: number } | null;
  createdAt: string;
  updatedAt: string;
}

const str = (value: unknown) => (typeof value === "string" && value.trim() ? value : null);
const strings = (value: unknown) => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && !!v.trim()) : []);

const toHours = (value: unknown): OperatingHours | null => {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const schedule = Array.isArray(raw.schedule) ? (raw.schedule as Record<string, unknown>[]) : [];
  const holidays = Array.isArray(raw.holidays) ? (raw.holidays as Record<string, unknown>[]) : [];
  if (schedule.length === 0 && holidays.length === 0) return null;
  return {
    schedule: schedule.map((d) => ({
      day: String(d.day ?? ""),
      isOpen: !!d.isOpen,
      openingTime: str(d.openingTime) ?? undefined,
      closingTime: str(d.closingTime) ?? undefined,
    })),
    holidays: holidays.map((h) => ({
      name: String(h.name ?? ""),
      date: String(h.date ?? ""),
      isRecurring: !!h.isRecurring,
      isOpen: !!h.isOpen,
      openingTime: str(h.openingTime) ?? undefined,
      closingTime: str(h.closingTime) ?? undefined,
    })),
  };
};

export const toFacility = (f: Record<string, unknown>): PlaceFacility => ({
  id: String(f.id),
  placeId: String(f.placeId ?? ""),
  name: str(f.name) ?? "Facility",
  category: str(f.facilityCategory) ?? "",
  description: String(f.description ?? ""),
  accessType: f.accessType === "PRICED" ? "PRICED" : "OPEN",
  isGated: !!f.isGated,
  redirectUrl: str(f.redirectUrl),
  images: strings(f.images),
  fees: (Array.isArray(f.fees) ? (f.fees as Record<string, unknown>[]) : [])
    .filter((fee) => !fee.deletedAt)
    .map((fee) => ({
      id: String(fee.id),
      name: str(fee.name) ?? "",
      amount: String(fee.amount ?? "0"),
      currency: str(fee.currency) ?? "NGN",
      description: str(fee.description),
      isActive: fee.isActive !== false,
    })),
});

export function toPlace(raw: Record<string, unknown>): Place {
  const facilities = Array.isArray(raw.facilities) ? (raw.facilities as Record<string, unknown>[]) : [];
  const metadata = raw.metadata && typeof raw.metadata === "object" ? (raw.metadata as Record<string, unknown>) : {};
  const stats = raw.stats && typeof raw.stats === "object" ? (raw.stats as Record<string, unknown>) : null;
  const coord = (value: unknown) => (value != null && value !== "" ? String(value) : null);
  return {
    id: String(raw.id),
    userId: String(raw.userId ?? ""),
    createdBy: str(raw.createdBy),
    claimedAt: str(raw.claimedAt),
    name: str(raw.name) ?? "Unnamed place",
    description: String(raw.description ?? ""),
    address: String(raw.address ?? ""),
    landmarks: str(raw.landmarks),
    city: String(raw.city ?? ""),
    state: String(raw.state ?? ""),
    country: String(raw.country ?? ""),
    latitude: coord(raw.latitude),
    longitude: coord(raw.longitude),
    placeType: String(raw.placeType ?? ""),
    status: (String(raw.status ?? "DRAFT").toUpperCase() as PlaceStatus) || "DRAFT",
    rejectionReason: str(raw.rejectionReason),
    publishedAt: str(raw.publishedAt),
    approvedBy: str(raw.approvedBy),
    approvedAt: str(raw.approvedAt),
    emails: strings(raw.emails),
    phoneNumbers: strings(raw.phoneNumbers),
    website: str(raw.website),
    coverImage: str(raw.coverImage),
    images: strings(raw.images),
    documents: PLACE_DOCUMENTS.flatMap(({ key, field, label }) => {
      const url = str(raw[field]);
      return url ? [{ key, label, url }] : [];
    }),
    operatingHours: toHours(raw.operatingHours),
    metadata: Object.fromEntries(
      Object.entries(metadata)
        .filter(([, value]) => value != null)
        .map(([key, value]) => [key, typeof value === "object" ? JSON.stringify(value) : String(value)]),
    ),
    facilities: facilities.filter((f) => !f.deletedAt).map(toFacility),
    stats: stats
      ? {
          visitors: Number(stats.visitors) || 0,
          facilities: Number(stats.facilities) || 0,
          reservations: Number(stats.reservations) || 0,
          sales: Number(stats.sales) || 0,
          revenue: Number(stats.revenue) || 0,
        }
      : null,
    createdAt: String(raw.createdAt ?? ""),
    updatedAt: String(raw.updatedAt ?? ""),
  };
}

/** Where customers see a published place. */
export const publicPlaceUrl = (id: string) => `${PUBLIC_SITE_URL}/preview/places?id=${id}`;

export type PlaceListKind = "published" | "unclaimed";

/** One page of published or unclaimed places. */
export function usePlaces({
  kind = "published",
  page = 1,
  limit = 20,
  search,
  placeType,
  city,
}: {
  kind?: PlaceListKind;
  page?: number;
  limit?: number;
  search?: string;
  placeType?: string | null;
  city?: string;
} = {}) {
  const term = search?.trim() ?? "";
  const cityTerm = city?.trim() ?? "";
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["places", kind, page, limit, term, placeType ?? "", cityTerm],
    placeholderData: keepPreviousData,
    retry: false,
    queryFn: async () => {
      const response = await api.get(`${SERVER_URL}/places/${kind === "unclaimed" ? "unclaimed" : "public"}`, {
        params: {
          page,
          limit,
          // Newest first is the API default (sortBy=created, sortOrder=desc).
          ...(term && { search: term }),
          ...(placeType && { placeType }),
          ...(cityTerm && { city: cityTerm }),
        },
      });
      const body = response.data?.data ?? {};
      return {
        places: ((body.data ?? []) as Record<string, unknown>[]).map(toPlace),
        total: Number(body.count) || 0,
        lastPage: Number(body.lastpage) || 1,
      };
    },
  });

  return {
    places: data?.places ?? [],
    total: data?.total ?? 0,
    lastPage: data?.lastPage ?? 1,
    isLoading,
    isFetching,
    error: error ? handleAxiosError(error) : null,
    refetch,
  };
}

/**
 * One place by id, any status. Tries the signed-in route first, then the public one (which only
 * has published places).
 */
export function usePlace(id: string | null | undefined) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["places", "detail", id],
    enabled: !!id,
    retry: false,
    queryFn: async () => {
      try {
        const response = await api.get(`${SERVER_URL}/places/${id}`);
        return toPlace(response.data?.data ?? {});
      } catch (privateError) {
        try {
          const response = await api.get(`${SERVER_URL}/places/public/${id}`);
          return toPlace(response.data?.data ?? {});
        } catch {
          throw privateError;
        }
      }
    },
  });
  return { place: data ?? null, isLoading, error: error ? handleAxiosError(error) : null, refetch };
}

/** Wraps a request so failures reject with the API's message. */
const call = async <T>(request: () => Promise<{ data?: { data?: T } }>) => {
  try {
    const response = await request();
    return response.data?.data as T;
  } catch (error) {
    throw new Error(handleAxiosError(error));
  }
};

/** Publish, unpublish, reject or send back to draft. Refreshes every place list and the record. */
export function useUpdatePlaceStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status, rejectionReason }: { id: string; status: PlaceStatus; rejectionReason?: string }) => {
      const reason = rejectionReason?.trim();
      return call(() =>
        api.patch(`${SERVER_URL}/places/${id}/status`, {
          status,
          ...(status === "REJECTED" && reason && { rejectionReason: reason }),
        }),
      );
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["places"] }),
  });
}

/** Fields an admin can change with PATCH /places/{id}. Send only what changed. */
export interface PlaceUpdate {
  name?: string;
  description?: string;
  address?: string;
  landmarks?: string;
  city?: string;
  state?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  placeType?: string;
  emails?: string[];
  phoneNumbers?: string[];
  website?: string;
  ownershipVideoUrl?: string;
  operatingHours?: OperatingHours;
  metadata?: Record<string, string>;
}

export function useUpdatePlace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, changes }: { id: string; changes: PlaceUpdate }) => call(() => api.patch(`${SERVER_URL}/places/${id}`, changes)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["places"] }),
  });
}

/** Upload one or more media files. A single-file key (cover, documents) replaces the current one. */
export function useUploadPlaceMedia() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, files }: { id: string; files: Partial<Record<PlaceMediaKey, File | File[]>> }) => {
      const form = new FormData();
      Object.entries(files).forEach(([key, value]) => {
        (Array.isArray(value) ? value : value ? [value] : []).forEach((file) => form.append(key, file));
      });
      // FormData: the api client clears the JSON Content-Type so the files are sent (see axios-client).
      return call(() => api.post(`${SERVER_URL}/places/${id}/media`, form));
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["places"] }),
  });
}

/** Remove one image, video or document by its URL. */
export function useDeletePlaceMedia() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, mediaUrl }: { id: string; mediaUrl: string }) =>
      call(() => api.delete(`${SERVER_URL}/places/${id}/media`, { data: { mediaUrl } })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["places"] }),
  });
}

/** Soft-delete a place. It disappears from SpinStrip and the merchant's dashboard. */
export function useDeletePlace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call(() => api.delete(`${SERVER_URL}/places/${id}`)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["places"] }),
  });
}
