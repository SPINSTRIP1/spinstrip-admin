"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, BadgeCheck, CalendarDays, CalendarRange, Clock, FileUp, MapPin, Wallet } from "lucide-react";
import PageHeader from "@/components/page-header";
import StatCard from "@/components/stat-card";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlatformSettlementAnalytics, type SettlementPeriod, type SettlementSource } from "@/hooks/use-platform-settlements";
import { formatNaira } from "@/utils";

const PERIOD_CARDS: { key: SettlementPeriod; label: string; icon: React.ReactNode }[] = [
  { key: "last7Days", label: "Last 7 days", icon: <Clock /> },
  { key: "last30Days", label: "Last 30 days", icon: <CalendarRange /> },
  { key: "thisMonth", label: "This month", icon: <CalendarDays /> },
  { key: "lastMonth", label: "Last month", icon: <Wallet /> },
];

const QUICK_LINKS = [
  { href: "/kyc/merchants", label: "Review merchant KYC", hint: "Approve or reject business verification", icon: BadgeCheck },
  { href: "/places", label: "Approve places", hint: "Publish, reject or unpublish listings", icon: MapPin },
  { href: "/onboarding", label: "Bulk onboarding", hint: "Upload merchants and places from CSV", icon: FileUp },
];

function SettlementRow({ source, title, unit }: { source: SettlementSource; title: string; unit: string }) {
  const { periods, isLoading, error } = usePlatformSettlementAnalytics({ source });

  return (
    <section className="mt-6">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-foreground">{title}</h2>
        <Link href={`/settlements?source=${source}`} className="text-xs font-semibold text-primary hover:underline">
          View settlements
        </Link>
      </div>
      {error ? (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold text-foreground">Settlement totals are unavailable</p>
            <p className="mt-0.5 text-xs text-muted-foreground">The service returned: {error}</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {PERIOD_CARDS.map(({ key, label, icon }, i) =>
            isLoading ? (
              <Skeleton key={key} className="h-[104px] rounded-2xl" />
            ) : (
              <StatCard
                key={key}
                index={i}
                accent={i === 0}
                label={label}
                value={formatNaira(periods[key]?.totalAmount ?? 0)}
                sub={`${(periods[key]?.count ?? 0).toLocaleString()} ${unit}`}
                icon={icon}
              />
            ),
          )}
        </div>
      )}
    </section>
  );
}

export default function OverviewPage() {
  return (
    <>
      <PageHeader title="Platform overview" subtitle="Money settled across every merchant, and the queues that need you." />

      <SettlementRow source="menu" title="Restaurant settlements" unit="settled orders" />
      <SettlementRow source="events" title="Event ticket settlements" unit="paid registrations" />

      <section className="mt-8">
        <h2 className="mb-2 text-sm font-bold text-foreground">Quick actions</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {QUICK_LINKS.map(({ href, label, hint, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="group flex items-center gap-3 rounded-2xl border bg-card p-4 transition-colors hover:border-primary/40"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                <Icon className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-foreground">{label}</span>
                <span className="block text-xs text-muted-foreground">{hint}</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
