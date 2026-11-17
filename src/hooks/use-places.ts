/**
 * Places (places service, through the gateway):
 *   GET   /places/public?search&placeType&city&page&limit   published places only (the `status`
 *                                                            filter is ignored by the API)
 *   GET   /places/unclaimed?search&placeType&city&page&limit  places nobody has claimed yet
 *   GET   /places/{id}           any place, needs a token (owner or admin)
 *   GET   /places/public/{id}    a published place, no token
 *   PATCH /places/{id}/status    { status: DRAFT|PUBLISHED|REJECTED|UNPUBLISHED, rejectionReason }
 * There's no admin route that lists places waiting for approval, so those are opened by id.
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

export interface PlaceFacility {
  id: string;
  name: string;
  category: string;
}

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
  documents: { label: string; url: string }[];
  facilities: PlaceFacility[];
  createdAt: string;
  updatedAt: string;
}

const str = (value: unknown) => (typeof value === "string" && value.trim() ? value : null);
const strings = (value: unknown) => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && !!v.trim()) : []);

const DOCUMENT_FIELDS: { key: string; label: string }[] = [
  { key: "ownershipDocumentUrl", label: "Ownership document" },
  { key: "ownershipVideoUrl", label: "Ownership video" },
  { key: "environmentalSafetyPolicyUrl", label: "Environmental safety policy" },
  { key: "privacyPolicyUrl", label: "Privacy policy" },
  { key: "disclaimersUrl", label: "Disclaimers" },
];

export function toPlace(raw: Record<string, unknown>): Place {
  const facilities = Array.isArray(raw.facilities) ? (raw.facilities as Record<string, unknown>[]) : [];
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
    latitude: str(raw.latitude),
    longitude: str(raw.longitude),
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
    documents: DOCUMENT_FIELDS.flatMap(({ key, label }) => {
      const url = str(raw[key]);
      return url ? [{ label, url }] : [];
    }),
    facilities: facilities.map((f) => ({
      id: String(f.id),
      name: str(f.name) ?? "Facility",
      category: str(f.facilityCategory) ?? "",
    })),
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

/** Publish, unpublish, reject or send back to draft. Refreshes every place list and the record. */
export function useUpdatePlaceStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status, rejectionReason }: { id: string; status: PlaceStatus; rejectionReason?: string }) => {
      try {
        const reason = rejectionReason?.trim();
        const response = await api.patch(`${SERVER_URL}/places/${id}/status`, {
          status,
          ...(status === "REJECTED" && reason && { rejectionReason: reason }),
        });
        return response.data?.data;
      } catch (error) {
        throw new Error(handleAxiosError(error));
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["places"] }),
  });
}
