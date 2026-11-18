/**
 * Facilities and fee tiers on a place (places service, through the gateway). Admins can manage
 * any merchant's facilities. The place detail (`usePlace`) already returns facilities with fees,
 * so every mutation here refreshes the ["places"] queries.
 *   POST   /places/facilities                { placeId, name, facilityCategory, description,
 *                                              accessType: OPEN|PRICED, isGated, fees[], redirectUrl }
 *   PATCH  /places/facilities/{id}           same fields, all optional
 *   DELETE /places/facilities/{id}           soft delete
 *   POST   /places/facilities/{id}/images    multipart `files` (max 10)
 *   DELETE /places/facilities/{id}/images    { imageUrl }
 *   POST   /places/facilities/fees           { placeId, facilityId, name, amount, currency, description, isActive }
 *   PATCH  /places/facilities/fees/{id}      { name, amount, currency, description, isActive }
 *   DELETE /places/facilities/fees/{id}      soft delete
 * Fees are required when a facility is PRICED, or OPEN with a gate fee.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { SERVER_URL } from "@/constants";
import api from "@/lib/api/axios-client";
import { handleAxiosError } from "@/lib/api/handle-axios-error";
import type { FacilityAccessType } from "@/hooks/use-places";

export interface FeeInput {
  name: string;
  amount: number;
  currency?: string;
  description?: string;
  isActive?: boolean;
}

export interface FacilityInput {
  name: string;
  facilityCategory: string;
  description?: string;
  accessType: FacilityAccessType;
  isGated?: boolean;
  redirectUrl?: string;
}

const call = async <T>(request: () => Promise<{ data?: { data?: T } }>) => {
  try {
    const response = await request();
    return response.data?.data as T;
  } catch (error) {
    throw new Error(handleAxiosError(error));
  }
};

const BASE = `${SERVER_URL}/places/facilities`;

/** Shared: every facility change refreshes the place it belongs to. */
function usePlaceMutation<V, R>(mutationFn: (variables: V) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["places"] }) });
}

/** Create a facility, with its first fee tiers and images in the same step. */
export function useCreateFacility() {
  return usePlaceMutation(async ({ placeId, facility, fees, files }: { placeId: string; facility: FacilityInput; fees: FeeInput[]; files: File[] }) => {
    const created = await call<{ id: string }>(() =>
      api.post(BASE, {
        placeId,
        ...facility,
        ...(fees.length > 0 && { fees: fees.map(({ name, amount, description }) => ({ name, amount, ...(description && { description }) })) }),
      }),
    );
    if (files.length > 0 && created?.id) {
      const form = new FormData();
      files.forEach((file) => form.append("files", file));
      await call(() => api.post(`${BASE}/${created.id}/images`, form));
    }
    return created;
  });
}

export function useUpdateFacility() {
  return usePlaceMutation(({ id, changes }: { id: string; changes: Partial<FacilityInput> }) => call(() => api.patch(`${BASE}/${id}`, changes)));
}

export function useDeleteFacility() {
  return usePlaceMutation((id: string) => call(() => api.delete(`${BASE}/${id}`)));
}

export function useUploadFacilityImages() {
  return usePlaceMutation(({ id, files }: { id: string; files: File[] }) => {
    const form = new FormData();
    files.forEach((file) => form.append("files", file));
    return call(() => api.post(`${BASE}/${id}/images`, form));
  });
}

export function useDeleteFacilityImage() {
  return usePlaceMutation(({ id, imageUrl }: { id: string; imageUrl: string }) =>
    call(() => api.delete(`${BASE}/${id}/images`, { data: { imageUrl } })),
  );
}

export function useCreateFee() {
  return usePlaceMutation(({ placeId, facilityId, fee }: { placeId: string; facilityId: string; fee: FeeInput }) =>
    call(() => api.post(`${BASE}/fees`, { placeId, facilityId, currency: "NGN", isActive: true, ...fee })),
  );
}

export function useUpdateFee() {
  return usePlaceMutation(({ id, changes }: { id: string; changes: Partial<FeeInput> }) => call(() => api.patch(`${BASE}/fees/${id}`, changes)));
}

export function useDeleteFee() {
  return usePlaceMutation((id: string) => call(() => api.delete(`${BASE}/fees/${id}`)));
}
