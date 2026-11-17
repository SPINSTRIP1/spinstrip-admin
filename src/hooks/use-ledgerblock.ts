/**
 * LedgerBlock platform settings on the compliance service (admin routes, through the gateway):
 *   GET  /kyc/admin/ledgerblock/status                     config snapshot (refs, KYC billing wallet)
 *   GET  /kyc/admin/ledgerblock/wallets?userRef            wallets and balances for a user_ref
 *   GET  /kyc/admin/ledgerblock/funding-sources?userRef&currency   deposit addresses
 *   POST /kyc/admin/ledgerblock/kyc-billing-wallet         { userRef, walletId? } one-time bind of the
 *        USDT:POL wallet LedgerBlock bills for each KYC check. Returns an env hint the backend has to
 *        apply (LEDGERBLOCK_KYC_WALLET_ID) and restart Compliance.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SERVER_URL } from "@/constants";
import api from "@/lib/api/axios-client";
import { handleAxiosError } from "@/lib/api/handle-axios-error";

export interface LedgerBlockStatus {
  baseUrl: string | null;
  merchantRef: string | null;
  configuredUserRef: string | null;
  configuredKycWalletId: string | null;
  kycBillingConfigured: boolean;
}

export interface LedgerBlockWallet {
  walletId: string;
  /** e.g. "NGN" or "USDT:POL". */
  currency: string;
  availableBalance: number;
  ledgerBalance: number;
  chain: string;
  status: string;
}

export interface LedgerBlockFundingSource {
  /** Every field LedgerBlock returned, for display. */
  fields: { key: string; value: string }[];
}

const str = (value: unknown) => (typeof value === "string" && value.trim() ? value : null);

export function useLedgerBlockStatus() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["ledgerblock", "status"],
    retry: false,
    queryFn: async (): Promise<LedgerBlockStatus> => {
      const response = await api.get(`${SERVER_URL}/kyc/admin/ledgerblock/status`);
      const d = response.data?.data ?? {};
      return {
        baseUrl: str(d.baseUrl),
        merchantRef: str(d.merchantRef),
        configuredUserRef: str(d.configuredUserRef),
        configuredKycWalletId: str(d.configuredKycWalletId),
        kycBillingConfigured: !!d.kycBillingConfigured,
      };
    },
  });
  return { status: data ?? null, isLoading, error: error ? handleAxiosError(error) : null, refetch };
}

/** Wallets and balances for a LedgerBlock user_ref. */
export function useLedgerBlockWallets(userRef: string | null | undefined) {
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["ledgerblock", "wallets", userRef],
    enabled: !!userRef,
    retry: false,
    queryFn: async (): Promise<LedgerBlockWallet[]> => {
      const response = await api.get(`${SERVER_URL}/kyc/admin/ledgerblock/wallets`, { params: { userRef } });
      return ((response.data?.data?.wallets ?? []) as Record<string, unknown>[]).map((w) => ({
        walletId: String(w.wallet_id ?? w.walletId ?? ""),
        currency: String(w.currency ?? ""),
        availableBalance: Number(w.available_balance ?? w.availableBalance) || 0,
        ledgerBalance: Number(w.ledger_balance ?? w.ledgerBalance) || 0,
        chain: String(w.chain ?? ""),
        status: String(w.status ?? ""),
      }));
    },
  });
  return { wallets: data ?? [], isLoading, isFetching, error: error ? handleAxiosError(error) : null, refetch };
}

/** Deposit addresses (funding sources) for a user_ref, optionally one currency. */
export function useLedgerBlockFundingSources(userRef: string | null | undefined, currency?: string) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["ledgerblock", "funding-sources", userRef, currency ?? ""],
    enabled: !!userRef,
    retry: false,
    queryFn: async (): Promise<LedgerBlockFundingSource[]> => {
      const response = await api.get(`${SERVER_URL}/kyc/admin/ledgerblock/funding-sources`, {
        params: { userRef, ...(currency && { currency }) },
      });
      return ((response.data?.data?.sources ?? []) as unknown[]).map((source) => ({
        fields:
          source && typeof source === "object"
            ? Object.entries(source as Record<string, unknown>)
                .filter(([, value]) => value != null && value !== "")
                .map(([key, value]) => ({ key, value: typeof value === "object" ? JSON.stringify(value) : String(value) }))
            : [{ key: "value", value: String(source) }],
      }));
    },
  });
  return { sources: data ?? [], isLoading, error: error ? handleAxiosError(error) : null };
}

export interface BindKycBillingWalletResult {
  userRef: string;
  walletId: string;
  currency: string | null;
  /** What the backend has to set in the Compliance env, then restart. */
  envSetupHint: string;
}

/** One-time: bind the USDT:POL wallet LedgerBlock bills for KYC checks. */
export function useBindKycBillingWallet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ userRef, walletId }: { userRef: string; walletId?: string }): Promise<BindKycBillingWalletResult> => {
      try {
        const response = await api.post(`${SERVER_URL}/kyc/admin/ledgerblock/kyc-billing-wallet`, {
          userRef: userRef.trim(),
          ...(walletId?.trim() && { walletId: walletId.trim() }),
        });
        const d = response.data?.data ?? {};
        return {
          userRef: String(d.userRef ?? userRef),
          walletId: String(d.walletId ?? ""),
          currency: str(d.currency),
          envSetupHint: String(d.envSetupHint ?? ""),
        };
      } catch (error) {
        throw new Error(handleAxiosError(error));
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["ledgerblock"] }),
  });
}
