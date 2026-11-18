/**
 * LedgerBlock platform settings on the compliance service (admin routes, through the gateway):
 *   GET  /kyc/admin/ledgerblock/status                     config snapshot (refs, KYC billing wallet)
 *   GET  /kyc/admin/ledgerblock/wallets?userRef            wallets and balances for a user_ref
 *   GET  /kyc/admin/ledgerblock/funding-sources?userRef&currency   funding sources
 *   GET  /kyc/admin/ledgerblock/deposit-address?userRef&walletId    USDT:POL deposit address
 *   POST /kyc/admin/ledgerblock/user                       { userName, email } new LedgerBlock user
 *   POST /kyc/admin/ledgerblock/wallets                    { userRef, currency, chain } new sub-wallet
 *   POST /kyc/admin/ledgerblock/wallets/usdt-pol           { userRef } ensure the USDT:POL wallet
 *   PUT  /kyc/admin/ledgerblock/funding-source             { userRef, walletId, accountReference, userKyc }
 *        assign a static crypto deposit address (first assign needs userKyc)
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

export interface DepositAddress {
  userRef: string;
  walletId: string;
  currency: string;
  chain: string;
  /** null when no address is assigned yet. */
  depositAddress: string | null;
}

/**
 * The USDT:POL deposit address for topping up a wallet (`GET /kyc/admin/ledgerblock/deposit-address`).
 * Read-only here: `assignIfMissing` is never sent, so nothing is assigned by looking.
 */
export function useLedgerBlockDepositAddress(userRef: string | null | undefined, walletId?: string | null) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["ledgerblock", "deposit-address", userRef, walletId ?? ""],
    enabled: !!userRef,
    retry: false,
    queryFn: async (): Promise<DepositAddress> => {
      const response = await api.get(`${SERVER_URL}/kyc/admin/ledgerblock/deposit-address`, {
        params: { userRef, ...(walletId && { walletId }) },
      });
      const d = response.data?.data ?? {};
      return {
        userRef: String(d.userRef ?? userRef),
        walletId: String(d.walletId ?? ""),
        currency: String(d.currency ?? "USDT"),
        chain: String(d.chain ?? "POL"),
        depositAddress: str(d.depositAddress) ?? str(d.address),
      };
    },
  });
  return { deposit: data ?? null, isLoading, error: error ? handleAxiosError(error) : null, refetch };
}

const post = async <T>(request: () => Promise<{ data?: { data?: T; message?: string } }>) => {
  try {
    const response = await request();
    return { data: response.data?.data as T, message: response.data?.message ?? "Done" };
  } catch (error) {
    throw new Error(handleAxiosError(error));
  }
};

function useOpsMutation<V, R>(mutationFn: (variables: V) => Promise<{ data: R; message: string }>) {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["ledgerblock"] }) });
}

/** Create a LedgerBlock merchant user (platform ops). Returns its user_ref. */
export function useCreateLedgerBlockUser() {
  return useOpsMutation(({ userName, email }: { userName: string; email: string }) =>
    post<Record<string, unknown>>(() => api.post(`${SERVER_URL}/kyc/admin/ledgerblock/user`, { userName: userName.trim(), email: email.trim() })),
  );
}

/** Create a sub-wallet. NGN uses an empty chain. */
export function useCreateLedgerBlockWallet() {
  return useOpsMutation(({ userRef, currency, chain }: { userRef: string; currency: string; chain: string }) =>
    post<Record<string, unknown>>(() =>
      api.post(`${SERVER_URL}/kyc/admin/ledgerblock/wallets`, { userRef: userRef.trim(), currency: currency.trim(), chain: chain.trim() }),
    ),
  );
}

/** Create the USDT:POL wallet if it's missing; returns its wallet id either way. */
export function useEnsureUsdtPolWallet() {
  return useOpsMutation(({ userRef }: { userRef: string }) =>
    post<Record<string, unknown>>(() => api.post(`${SERVER_URL}/kyc/admin/ledgerblock/wallets/usdt-pol`, { userRef: userRef.trim() })),
  );
}

export interface FundingUserKyc {
  name: string;
  email: string;
  phone: string;
  bvn: string;
  /** YYYY-MM-DD */
  dob: string;
  address: string;
}

/** Assign a static crypto deposit address to a wallet. The first assign needs `userKyc`. */
export function useAssignFundingSource() {
  return useOpsMutation(
    ({
      userRef,
      walletId,
      accountReference,
      userKyc,
    }: {
      userRef: string;
      walletId: string;
      accountReference?: string;
      userKyc?: FundingUserKyc;
    }) =>
      post<Record<string, unknown>>(() =>
        api.put(`${SERVER_URL}/kyc/admin/ledgerblock/funding-source`, {
          userRef: userRef.trim(),
          walletId: walletId.trim(),
          currency: "USDT",
          chain: "POL",
          ...(accountReference?.trim() && { accountReference: accountReference.trim() }),
          ...(userKyc && { userKyc }),
        }),
      ),
  );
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
