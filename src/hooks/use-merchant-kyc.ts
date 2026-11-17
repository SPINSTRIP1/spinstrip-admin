/**
 * Merchant KYC on the compliance service (admin routes, through the gateway):
 *   GET   /kyc/admin/merchants?status&page&limit&search   paged queue, newest records first
 *   GET   /kyc/admin/merchants/{kycId}                     one record; document fields are signed URLs
 *   PATCH /kyc/admin/merchants/{kycId}/status              { status, adminNotes }
 * In the list, document fields are storage keys (private), so open documents from the detail.
 * Search matches the business / proprietor name.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SERVER_URL } from "@/constants";
import api from "@/lib/api/axios-client";
import { handleAxiosError } from "@/lib/api/handle-axios-error";

export type KycStatus = "PENDING" | "UNDER_REVIEW" | "VERIFIED" | "REJECTED";

export const KYC_STATUSES: KycStatus[] = ["PENDING", "UNDER_REVIEW", "VERIFIED", "REJECTED"];

export const KYC_STATUS_LABELS: Record<KycStatus, string> = {
  PENDING: "Pending",
  UNDER_REVIEW: "Under review",
  VERIFIED: "Verified",
  REJECTED: "Rejected",
};

export type BusinessType = "UNREGISTERED" | "LIMITED" | "SOLE_PROPRIETOR";

export const BUSINESS_TYPE_LABELS: Record<BusinessType, string> = {
  UNREGISTERED: "Individual / unregistered",
  SOLE_PROPRIETOR: "Registered business name",
  LIMITED: "Limited company",
};

export interface KycBankDetails {
  bankCode: string;
  accountNumber: string;
  accountName: string;
}

export interface KycDirector {
  id?: string;
  fullName: string;
  nin: string | null;
  bvn: string | null;
  idDocumentUrl: string | null;
}

export interface MerchantKyc {
  id: string;
  userId: string;
  businessRegistration: "UNREGISTERED" | "REGISTERED" | null;
  entityType: "LIMITED" | "SOLE_PROPRIETOR" | null;
  status: KycStatus;
  companyName: string | null;
  websiteUrl: string | null;
  socialUrl: string | null;
  nin: string | null;
  bvn: string | null;
  governmentIdUrl: string | null;
  proofOfAddressUrl: string | null;
  personalBankDetails: KycBankDetails | null;
  corporateBankDetails: KycBankDetails | null;
  certificateOfIncorporationUrl: string | null;
  memorandumArticlesUrl: string | null;
  cacForm7Url: string | null;
  cacForm2Url: string | null;
  cacForm11Url: string | null;
  requiresScuml: boolean;
  scumlCertificateUrl: string | null;
  requiresOperatingLicense: boolean;
  operatingLicenseUrl: string | null;
  statusReportUrl: string | null;
  proprietorFullName: string | null;
  proprietorNin: string | null;
  proprietorBvn: string | null;
  proprietorIdUrl: string | null;
  directors: KycDirector[];
  /** LedgerBlock identity check the merchant has to finish, and its result. */
  verificationUrl: string | null;
  ledgerKycStatus: string | null;
  /** True when the service couldn't refresh the LedgerBlock status and shows the last saved one. */
  ledgerStatusStale: boolean;
  adminNotes: string | null;
  expiryDate: string | null;
  isExpired: boolean;
  createdAt: string;
  updatedAt: string;
}

/** The business type a record was submitted as. Older records are REGISTERED with no entity type. */
export function businessTypeOf(kyc: Pick<MerchantKyc, "businessRegistration" | "entityType">): BusinessType | null {
  if (!kyc.businessRegistration) return null;
  if (kyc.businessRegistration === "UNREGISTERED") return "UNREGISTERED";
  return kyc.entityType === "SOLE_PROPRIETOR" ? "SOLE_PROPRIETOR" : "LIMITED";
}

/**
 * The service refuses VERIFIED until the merchant's LedgerBlock identity check is approved
 * ("LedgerBlock KYC is not approved yet. Merchant must complete LedgerBlock verification first.").
 */
export const ledgerKycApproved = (status: string | null | undefined) => !!status && /approved|verified|success|completed/i.test(status);

/** Plain-English LedgerBlock identity check status. */
export const ledgerKycLabel = (status: string | null | undefined) => {
  if (!status) return "Not started";
  if (ledgerKycApproved(status)) return "Approved";
  const words = status.toLowerCase().replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** The name to show for a record: business name, else the proprietor's name. */
export const kycDisplayName = (kyc: Pick<MerchantKyc, "companyName" | "proprietorFullName">) =>
  kyc.companyName?.trim() || kyc.proprietorFullName?.trim() || "Unnamed business";

const str = (value: unknown) => (typeof value === "string" && value.trim() ? value : null);

const bank = (value: unknown): KycBankDetails | null => {
  if (!value || typeof value !== "object") return null;
  const b = value as Record<string, unknown>;
  if (!b.accountNumber) return null;
  return { bankCode: String(b.bankCode ?? ""), accountNumber: String(b.accountNumber), accountName: String(b.accountName ?? "") };
};

export function toMerchantKyc(raw: Record<string, unknown>): MerchantKyc {
  const directors = Array.isArray(raw.directors) ? (raw.directors as Record<string, unknown>[]) : [];
  return {
    id: String(raw.id),
    userId: String(raw.userId ?? ""),
    businessRegistration: (str(raw.businessRegistration) as MerchantKyc["businessRegistration"]) ?? null,
    entityType: (str(raw.entityType) as MerchantKyc["entityType"]) ?? null,
    status: (String(raw.status ?? "PENDING").toUpperCase() as KycStatus) || "PENDING",
    companyName: str(raw.companyName),
    websiteUrl: str(raw.websiteUrl),
    socialUrl: str(raw.socialUrl),
    nin: str(raw.nin),
    bvn: str(raw.bvn),
    governmentIdUrl: str(raw.governmentIdUrl),
    proofOfAddressUrl: str(raw.proofOfAddressUrl),
    personalBankDetails: bank(raw.personalBankDetails),
    corporateBankDetails: bank(raw.corporateBankDetails),
    certificateOfIncorporationUrl: str(raw.certificateOfIncorporationUrl),
    memorandumArticlesUrl: str(raw.memorandumArticlesUrl),
    cacForm7Url: str(raw.cacForm7Url),
    cacForm2Url: str(raw.cacForm2Url),
    cacForm11Url: str(raw.cacForm11Url),
    requiresScuml: !!raw.requiresScuml,
    scumlCertificateUrl: str(raw.scumlCertificateUrl),
    requiresOperatingLicense: !!raw.requiresOperatingLicense,
    operatingLicenseUrl: str(raw.operatingLicenseUrl),
    statusReportUrl: str(raw.statusReportUrl),
    proprietorFullName: str(raw.proprietorFullName),
    proprietorNin: str(raw.proprietorNin),
    proprietorBvn: str(raw.proprietorBvn),
    proprietorIdUrl: str(raw.proprietorIdUrl),
    directors: directors.map((d) => ({
      id: str(d.id) ?? undefined,
      fullName: str(d.fullName) ?? str(d.name) ?? "Director",
      nin: str(d.nin),
      bvn: str(d.bvn),
      idDocumentUrl: str(d.idDocumentUrl) ?? str(d.governmentIdUrl) ?? str(d.idUrl),
    })),
    verificationUrl: str(raw.verificationUrl),
    ledgerKycStatus: str(raw.ledgerKycStatus),
    ledgerStatusStale: !!raw.ledgerStatusStale,
    adminNotes: str(raw.adminNotes),
    expiryDate: str(raw.expiryDate) ?? str(raw.expiresAt),
    isExpired: !!raw.isExpired,
    createdAt: String(raw.createdAt ?? ""),
    updatedAt: String(raw.updatedAt ?? ""),
  };
}

/** One page of the merchant KYC queue. `status` null = every status. */
export function useMerchantKycList({
  status,
  page = 1,
  limit = 20,
  search,
}: { status?: KycStatus | null; page?: number; limit?: number; search?: string } = {}) {
  const term = search?.trim() ?? "";
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["merchant-kyc", "list", status ?? "ALL", page, limit, term],
    queryFn: async () => {
      const response = await api.get(`${SERVER_URL}/kyc/admin/merchants`, {
        params: { page, limit, ...(status && { status }), ...(term && { search: term }) },
      });
      const body = response.data?.data ?? {};
      return {
        records: ((body.data ?? []) as Record<string, unknown>[]).map(toMerchantKyc),
        total: Number(body.count) || 0,
        lastPage: Number(body.lastpage) || 1,
      };
    },
    placeholderData: keepPreviousData,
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

/** How many records are in each status (one `limit=1` request per status). */
export function useMerchantKycCounts() {
  const { data, isLoading } = useQuery({
    queryKey: ["merchant-kyc", "counts"],
    queryFn: async () => {
      const entries = await Promise.all(
        KYC_STATUSES.map(async (status) => {
          const response = await api.get(`${SERVER_URL}/kyc/admin/merchants`, { params: { page: 1, limit: 1, status } });
          return [status, Number(response.data?.data?.count) || 0] as const;
        }),
      );
      return Object.fromEntries(entries) as Record<KycStatus, number>;
    },
  });
  return { counts: data, isLoading };
}

/** One merchant KYC record with signed document links (valid for a limited time). */
export function useMerchantKyc(kycId: string | null | undefined) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["merchant-kyc", "detail", kycId],
    enabled: !!kycId,
    queryFn: async () => {
      const response = await api.get(`${SERVER_URL}/kyc/admin/merchants/${kycId}`);
      return toMerchantKyc(response.data?.data ?? {});
    },
  });
  return { kyc: data ?? null, isLoading, error: error ? handleAxiosError(error) : null, refetch };
}

/** Approve, reject or move a record to review. Refreshes the queue, counts and the record. */
export function useUpdateMerchantKycStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ kycId, status, adminNotes }: { kycId: string; status: KycStatus; adminNotes?: string }) => {
      try {
        const note = adminNotes?.trim();
        const response = await api.patch(`${SERVER_URL}/kyc/admin/merchants/${kycId}/status`, {
          status,
          ...(note && { adminNotes: note }),
        });
        return response.data?.data;
      } catch (error) {
        throw new Error(handleAxiosError(error));
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["merchant-kyc"] }),
  });
}

export interface NgnBank {
  bankCode: string;
  bankName: string;
}

/** Bank names for the codes stored on KYC records (`GET /kyc/banks/ngn`). */
export function useNgnBanks() {
  const { data } = useQuery<NgnBank[]>({
    queryKey: ["kyc-banks-ngn"],
    staleTime: 60 * 60 * 1000,
    queryFn: async () => {
      const response = await api.get(`${SERVER_URL}/kyc/banks/ngn`);
      return ((response.data?.data ?? []) as NgnBank[]).map((b) => ({ bankCode: String(b.bankCode), bankName: String(b.bankName ?? "").trim() }));
    },
  });
  return { banks: data ?? [] };
}
