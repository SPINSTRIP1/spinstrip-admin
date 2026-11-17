/**
 * Customer (user) KYC on the compliance service, admin route through the gateway:
 *   GET /kyc/admin/users?status&page&limit&search   paged, newest first; each row is the full record
 * There's no detail route and no route to change a user's KYC status, so this is view-only.
 */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { SERVER_URL } from "@/constants";
import api from "@/lib/api/axios-client";
import { handleAxiosError } from "@/lib/api/handle-axios-error";
import { KYC_STATUSES, type KycStatus } from "@/hooks/use-merchant-kyc";

export interface UserKyc {
  id: string;
  userId: string;
  fullName: string;
  email: string | null;
  phoneNumber: string | null;
  nationality: string | null;
  dateOfBirth: string | null;
  homeAddress: string | null;
  city: string | null;
  state: string | null;
  zipCode: string | null;
  status: KycStatus;
  bvn: string | null;
  nin: string | null;
  /** Any other identity fields the user submitted. */
  otherIdentity: { key: string; value: string }[];
  verificationUrl: string | null;
  ledgerKycStatus: string | null;
  createdAt: string;
  updatedAt: string;
}

const str = (value: unknown) => (typeof value === "string" && value.trim() ? value : null);

export function toUserKyc(raw: Record<string, unknown>): UserKyc {
  const identity = (raw.identityMetadata && typeof raw.identityMetadata === "object" ? raw.identityMetadata : {}) as Record<string, unknown>;
  return {
    id: String(raw.id),
    userId: String(raw.userId ?? ""),
    fullName: str(raw.fullName) ?? "Unnamed user",
    email: str(raw.email),
    phoneNumber: str(raw.phoneNumber),
    nationality: str(raw.nationality),
    dateOfBirth: str(raw.dateOfBirth),
    homeAddress: str(raw.homeAddress),
    city: str(raw.city),
    state: str(raw.state),
    zipCode: str(raw.zipCode),
    status: (String(raw.status ?? "PENDING").toUpperCase() as KycStatus) || "PENDING",
    bvn: str(identity.bvn) ?? (identity.bvn != null ? String(identity.bvn) : null),
    nin: str(identity.nin) ?? (identity.nin != null ? String(identity.nin) : null),
    otherIdentity: Object.entries(identity)
      .filter(([key, value]) => key !== "bvn" && key !== "nin" && value != null && value !== "")
      .map(([key, value]) => ({ key, value: typeof value === "object" ? JSON.stringify(value) : String(value) })),
    verificationUrl: str(raw.verificationUrl),
    ledgerKycStatus: str(raw.ledgerKycStatus),
    createdAt: String(raw.createdAt ?? ""),
    updatedAt: String(raw.updatedAt ?? ""),
  };
}

/** One page of user KYC records. `status` null = every status. */
export function useUserKycList({
  status,
  page = 1,
  limit = 20,
  search,
}: { status?: KycStatus | null; page?: number; limit?: number; search?: string } = {}) {
  const term = search?.trim() ?? "";
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["user-kyc", "list", status ?? "ALL", page, limit, term],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const response = await api.get(`${SERVER_URL}/kyc/admin/users`, {
        params: { page, limit, ...(status && { status }), ...(term && { search: term }) },
      });
      const body = response.data?.data ?? {};
      return {
        records: ((body.data ?? []) as Record<string, unknown>[]).map(toUserKyc),
        total: Number(body.count) || 0,
        lastPage: Number(body.lastpage) || 1,
      };
    },
  });

  return {
    records: data?.records ?? [],
    total: data?.total ?? 0,
    lastPage: data?.lastPage ?? 1,
    isLoading,
    isFetching,
    error: error ? handleAxiosError(error) : null,
    refetch,
  };
}

/** How many user records are in each status (one `limit=1` request per status). */
export function useUserKycCounts() {
  const { data, isLoading } = useQuery({
    queryKey: ["user-kyc", "counts"],
    queryFn: async () => {
      const entries = await Promise.all(
        KYC_STATUSES.map(async (status) => {
          const response = await api.get(`${SERVER_URL}/kyc/admin/users`, { params: { page: 1, limit: 1, status } });
          return [status, Number(response.data?.data?.count) || 0] as const;
        }),
      );
      return Object.fromEntries(entries) as Record<KycStatus, number>;
    },
  });
  return { counts: data, isLoading };
}
