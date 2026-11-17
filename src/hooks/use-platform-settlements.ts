/**
 * Platform-wide settlements (all merchants, or one with `merchantUserId`). Admin-only routes:
 *   GET /{menu|events}/admin/settlements?page&limit&from&to&search&merchantUserId
 *       (+ merchantPayoutStatus on events)
 *     → { summary: { count, totalAmount, currency }, dailyBreakdown, data: rows, count, lastpage }
 *       Menu row: { reference, type, item, customer, amount, currency, settledOn, status, orderId,
 *                   merchantUserId, restaurantName }
 *   GET /{menu|events}/admin/settlements/analytics?from&to&dailyDays&merchantUserId
 *     → { periods: { last7Days, last30Days, thisMonth, lastMonth, custom? }, dailyBreakdown }
 * Every figure comes from the API. `error` is set when the service refuses or fails the request,
 * so pages can say "unavailable" instead of showing zeros.
 */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { SERVER_URL } from "@/constants";
import api from "@/lib/api/axios-client";
import { handleAxiosError } from "@/lib/api/handle-axios-error";

export type SettlementSource = "menu" | "events";

export type SettlementPeriod = "last7Days" | "last30Days" | "thisMonth" | "lastMonth" | "custom";

/** Events only: the LedgerBlock bank payout to the merchant for a paid registration. */
export type SettlementPayoutStatus = "NOT_APPLICABLE" | "SETTLED" | "FAILED";

export const PAYOUT_STATUS_LABELS: Record<SettlementPayoutStatus, string> = {
  SETTLED: "Paid out",
  FAILED: "Payout failed",
  NOT_APPLICABLE: "No bank payout",
};

export interface SettlementTotals {
  count: number;
  totalAmount: number;
  from: string | null;
  to: string | null;
}

export interface SettlementDay {
  /** "YYYY-MM-DD". */
  date: string;
  count: number;
  totalAmount: number;
}

export interface PlatformSettlement {
  /** Order receipt code ("SS-FF29D3") or registration reference. */
  reference: string;
  type: string;
  /** Menu: first item, e.g. "Jollof Rice +2 more". Events: event (and ticket) name. */
  item: string;
  customer: string;
  amount: number;
  currency: string;
  settledOn: string;
  status: string;
  /** Order id (Menu) or registration id (Events). */
  orderId: string;
  merchantUserId: string;
  /** Restaurant (Menu) or event organiser / event name (Events), when the API sends one. */
  merchantName: string;
  /** Events only; null for Menu. */
  payoutStatus: string | null;
}

const num = (value: unknown) => Number(value) || 0;
const text = (...values: unknown[]) => {
  const found = values.find((v) => typeof v === "string" && v.trim());
  return found ? String(found) : "";
};

const toDay = (row: Record<string, unknown>): SettlementDay => ({
  date: String(row.date),
  count: num(row.count),
  totalAmount: num(row.totalAmount),
});

interface RangeOptions {
  from?: Date | null;
  to?: Date | null;
}

const rangeParams = ({ from, to }: RangeOptions) => ({
  ...(from && { from: from.toISOString() }),
  ...(to && { to: to.toISOString() }),
});

/**
 * One page of settled rows across the platform, newest first. `summary` and `days` cover the
 * whole filtered window, not just this page. `search` matches reference, customer or item.
 */
export function usePlatformSettlements({
  source,
  page = 1,
  limit = 20,
  from,
  to,
  search,
  merchantUserId,
  payoutStatus,
}: RangeOptions & {
  source: SettlementSource;
  page?: number;
  limit?: number;
  search?: string;
  merchantUserId?: string | null;
  /** Events only. */
  payoutStatus?: SettlementPayoutStatus | null;
}) {
  const term = search?.trim() ?? "";
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: [
      "admin-settlements",
      source,
      page,
      limit,
      from?.toISOString(),
      to?.toISOString(),
      term,
      merchantUserId ?? "",
      payoutStatus ?? "",
    ],
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const response = await api.get(`${SERVER_URL}/${source}/admin/settlements`, {
        params: {
          page,
          limit,
          ...rangeParams({ from, to }),
          ...(term && { search: term }),
          ...(merchantUserId && { merchantUserId }),
          ...(source === "events" && payoutStatus && { merchantPayoutStatus: payoutStatus }),
        },
      });
      const d = response.data?.data ?? {};
      return {
        rows: ((d.data ?? []) as Record<string, unknown>[]).map(
          (row): PlatformSettlement => ({
            reference: text(row.reference, row.registrationCode, row.registrationId, row.id),
            type: text(row.type) || (source === "events" ? "Events" : "Menu"),
            item: text(row.item, row.eventName, row.ticketTierName),
            customer: text(row.customer, row.guestName, row.name) || "Guest",
            amount: num(row.amount ?? row.totalAmount),
            currency: text(row.currency) || "NGN",
            settledOn: text(row.settledOn, row.completedAt),
            status: text(row.status) || "Settled",
            orderId: text(row.orderId, row.registrationId, row.id, row.reference),
            merchantUserId: text(row.merchantUserId, row.organizerId, row.userId),
            merchantName: text(row.restaurantName, row.merchantName, row.organizerName, row.businessName),
            payoutStatus: source === "events" ? text(row.merchantPayoutStatus, row.payoutStatus) || null : null,
          }),
        ),
        summary: { count: num(d.summary?.count), totalAmount: num(d.summary?.totalAmount) },
        days: ((d.dailyBreakdown ?? []) as Record<string, unknown>[]).map(toDay),
        total: num(d.count),
        lastPage: num(d.lastpage) || 1,
      };
    },
  });

  return {
    rows: data?.rows ?? [],
    summary: data?.summary ?? { count: 0, totalAmount: 0 },
    days: data?.days ?? [],
    total: data?.total ?? 0,
    lastPage: data?.lastPage ?? 1,
    isLoading,
    isFetching,
    error: error ? handleAxiosError(error) : null,
    refetch,
  };
}

/** Settlement totals by period, plus daily cards for the last `dailyDays` days (max 31). */
export function usePlatformSettlementAnalytics({
  source,
  dailyDays = 7,
  merchantUserId,
}: {
  source: SettlementSource;
  dailyDays?: number;
  merchantUserId?: string | null;
}) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["admin-settlement-analytics", source, dailyDays, merchantUserId ?? ""],
    retry: false,
    queryFn: async () => {
      const response = await api.get(`${SERVER_URL}/${source}/admin/settlements/analytics`, {
        params: { dailyDays, ...(merchantUserId && { merchantUserId }) },
      });
      const d = response.data?.data ?? {};
      const periods = (d.periods ?? {}) as Record<string, Record<string, unknown>>;
      return {
        periods: Object.fromEntries(
          Object.entries(periods).map(([key, p]) => [
            key,
            {
              count: num(p.count),
              totalAmount: num(p.totalAmount),
              from: (p.from as string) ?? null,
              to: (p.to as string) ?? null,
            },
          ]),
        ) as Partial<Record<SettlementPeriod, SettlementTotals>>,
        days: ((d.dailyBreakdown ?? []) as Record<string, unknown>[]).map(toDay),
      };
    },
  });

  return {
    periods: data?.periods ?? {},
    days: data?.days ?? [],
    isLoading,
    error: error ? handleAxiosError(error) : null,
    refetch,
  };
}
