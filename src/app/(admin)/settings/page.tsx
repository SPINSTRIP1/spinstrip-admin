"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Copy,
  KeyRound,
  Loader2,
  RefreshCw,
  Wallet,
} from "lucide-react";
import toast from "react-hot-toast";
import { Row, Section } from "@/components/detail-section";
import PageHeader from "@/components/page-header";
import StatusPill from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useBindKycBillingWallet,
  useLedgerBlockDepositAddress,
  useLedgerBlockStatus,
  useLedgerBlockWallets,
  type BindKycBillingWalletResult,
  type LedgerBlockWallet,
} from "@/hooks/use-ledgerblock";
import { cn } from "@/lib/utils";
import { formatAmount, formatNaira } from "@/utils";

const KYC_BILLING_CURRENCY = "USDT:POL";

const copy = (value: string) =>
  navigator.clipboard.writeText(value).then(
    () => toast.success("Copied"),
    () => toast.error("Couldn't copy"),
  );

function CopyValue({ value }: { value: string | null }) {
  if (!value) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="inline-flex max-w-full items-center gap-1.5">
      <span className="break-all font-mono text-xs">{value}</span>
      <button
        type="button"
        onClick={() => copy(value)}
        aria-label="Copy"
        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <Copy className="h-3.5 w-3.5" />
      </button>
    </span>
  );
}

/** Balances are never rounded: naira through formatNaira, other currencies through formatAmount. */
const money = (amount: number, currency: string) =>
  currency === "NGN"
    ? formatNaira(amount)
    : `${formatAmount(amount)} ${currency.split(":")[0]}`;

function WalletCard({
  wallet,
  isKycWallet,
}: {
  wallet: LedgerBlockWallet;
  isKycWallet: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border bg-card p-4",
        isKycWallet && "border-primary/40",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
          <Wallet className="h-4 w-4 text-primary" /> {wallet.currency}
        </span>
        <div className="flex items-center gap-1.5">
          {isKycWallet && (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
              KYC billing
            </span>
          )}
          {wallet.status && (
            <StatusPill
              status={wallet.status}
              label={wallet.status.toLowerCase()}
            />
          )}
        </div>
      </div>
      <p className="mt-3 text-2xl font-bold tabular-nums text-foreground">
        {money(wallet.availableBalance, wallet.currency)}
      </p>
      <p className="text-xs text-muted-foreground">
        Available · ledger balance{" "}
        {money(wallet.ledgerBalance, wallet.currency)}
      </p>
      <div className="mt-2">
        <CopyValue value={wallet.walletId} />
      </div>
    </div>
  );
}

function BindBillingWallet({
  defaultUserRef,
  configured,
}: {
  defaultUserRef: string;
  configured: boolean;
}) {
  const bind = useBindKycBillingWallet();
  const [open, setOpen] = useState(!configured);
  const [userRef, setUserRef] = useState(defaultUserRef);
  const [walletId, setWalletId] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<BindKycBillingWalletResult | null>(null);

  const submit = () =>
    bind.mutate(
      { userRef, walletId },
      {
        onSuccess: (res) => {
          setResult(res);
          setConfirming(false);
          toast.success("Billing wallet bound at LedgerBlock");
        },
        onError: (err) => {
          setConfirming(false);
          toast.error(err.message);
        },
      },
    );

  return (
    <Section title="KYC billing wallet (one-time setup)">
      <div className="py-2.5 text-sm text-muted-foreground">
        LedgerBlock charges each merchant identity check to a{" "}
        {KYC_BILLING_CURRENCY} wallet. Binding it is a one-time step; afterwards
        the backend sets the wallet id in the Compliance settings and restarts
        it.
      </div>

      {configured && !open ? (
        <div className="flex flex-wrap items-center justify-between gap-3 py-3">
          <StatusPill status="active" label="Already set up" />
          <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
            Bind a different wallet
          </Button>
        </div>
      ) : (
        <form
          className="space-y-3 py-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!userRef.trim()) {
              toast.error("Enter the LedgerBlock user ref.");
              return;
            }
            setConfirming(true);
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="bind-user-ref">LedgerBlock user ref</Label>
            <Input
              id="bind-user-ref"
              value={userRef}
              onChange={(e) => setUserRef(e.target.value)}
              className="font-mono text-xs"
            />
            <p className="text-[11px] text-muted-foreground">
              Use the same user ref as Menu (the one shown above).
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bind-wallet-id">Wallet id (optional)</Label>
            <Input
              id="bind-wallet-id"
              value={walletId}
              onChange={(e) => setWalletId(e.target.value)}
              placeholder="Leave empty to create or reuse a USDT:POL wallet"
              className="font-mono text-xs"
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" variant="brand" disabled={bind.isPending}>
              <KeyRound /> Bind wallet
            </Button>
            {configured && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
            )}
          </div>
        </form>
      )}

      {result && (
        <div className="space-y-2 py-3">
          <Row label="Bound wallet">
            <CopyValue value={result.walletId} />
          </Row>
          {result.envSetupHint && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs">
              <p className="font-semibold text-foreground">
                Send this to the backend team
              </p>
              <p className="mt-0.5 text-muted-foreground">
                It has to go into the Compliance settings, then Compliance
                restarts.
              </p>
              <div className="mt-2">
                <CopyValue value={result.envSetupHint} />
              </div>
            </div>
          )}
        </div>
      )}

      <Dialog
        open={confirming}
        onOpenChange={(next) =>
          !next && !bind.isPending && setConfirming(false)
        }
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Bind this KYC billing wallet?</DialogTitle>
            <DialogDescription>
              LedgerBlock will bill every merchant identity check to this
              wallet. Only do this when setting up or moving billing, and tell
              the backend team so they can update Compliance.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirming(false)}
              disabled={bind.isPending}
            >
              Cancel
            </Button>
            <Button variant="brand" onClick={submit} disabled={bind.isPending}>
              {bind.isPending && <Loader2 className="animate-spin" />}
              Bind wallet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Section>
  );
}

export default function SettingsPage() {
  const { status, isLoading, error, refetch } = useLedgerBlockStatus();
  const configuredRef = status?.configuredUserRef ?? null;
  // Wallets default to the platform account; an admin can look up any other user ref.
  const [lookupRef, setLookupRef] = useState("");
  const [activeRef, setActiveRef] = useState<string | null>(null);
  const userRef = activeRef ?? configuredRef;
  const wallets = useLedgerBlockWallets(userRef);
  const deposit = useLedgerBlockDepositAddress(
    configuredRef,
    status?.configuredKycWalletId,
  );

  return (
    <>
      <PageHeader
        title="Settings"
        subtitle="LedgerBlock payments setup: the platform account, wallet balances and KYC billing."
        actions={
          <Button
            variant="outline"
            onClick={() => {
              refetch();
              wallets.refetch();
            }}
            disabled={wallets.isFetching}
          >
            <RefreshCw className={cn(wallets.isFetching && "animate-spin")} />{" "}
            Refresh
          </Button>
        }
      />

      {error ? (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold text-foreground">
              LedgerBlock settings are unavailable
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              The service returned: {error}
            </p>
          </div>
        </div>
      ) : isLoading || !status ? (
        <Skeleton className="h-56 rounded-2xl" />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          <div className="space-y-4">
            <Section title="LedgerBlock account">
              <Row label="KYC billing">
                <StatusPill
                  status={status.kycBillingConfigured ? "active" : "pending"}
                  label={
                    status.kycBillingConfigured
                      ? "Configured"
                      : "Not configured"
                  }
                />
              </Row>
              <Row label="API">{status.baseUrl ?? "—"}</Row>
              <Row label="Merchant ref">
                <CopyValue value={status.merchantRef} />
              </Row>
              <Row label="Platform user ref">
                <CopyValue value={status.configuredUserRef} />
              </Row>
              <Row label="KYC billing wallet">
                <CopyValue value={status.configuredKycWalletId} />
              </Row>
            </Section>

            <Section title="Top up the KYC billing wallet">
              {deposit.isLoading ? (
                <Skeleton className="my-2.5 h-10" />
              ) : deposit.error ? (
                <p className="py-2.5 text-sm text-muted-foreground">
                  Couldn&apos;t load the deposit address: {deposit.error}
                </p>
              ) : deposit.deposit?.depositAddress ? (
                <>
                  <p className="py-2.5 text-xs text-muted-foreground">
                    Send {deposit.deposit.currency} on the{" "}
                    {deposit.deposit.chain} (Polygon) network only. Other coins
                    or networks are lost.
                  </p>
                  <Row
                    label={`${deposit.deposit.currency} (${deposit.deposit.chain}) address`}
                  >
                    <CopyValue value={deposit.deposit.depositAddress} />
                  </Row>
                  <Row label="Wallet">
                    <CopyValue value={deposit.deposit.walletId} />
                  </Row>
                </>
              ) : (
                <p className="py-2.5 text-sm text-muted-foreground">
                  No deposit address is assigned yet. Assign one under
                  LedgerBlock tools below.
                </p>
              )}
            </Section>
          </div>

          <div className="space-y-4">
            <section>
              <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm font-bold text-foreground">
                    {activeRef ? "Wallets" : "Platform wallets"}
                  </h2>
                  <p className="break-all font-mono text-[11px] text-muted-foreground">
                    {userRef}
                  </p>
                </div>
                <form
                  className="flex w-full gap-2 sm:w-auto"
                  onSubmit={(e) => {
                    e.preventDefault();
                    setActiveRef(lookupRef.trim() || null);
                  }}
                >
                  <Input
                    value={lookupRef}
                    onChange={(e) => setLookupRef(e.target.value)}
                    placeholder="Another user ref (UREF…)"
                    aria-label="LedgerBlock user ref"
                    className="font-mono text-xs sm:w-64"
                  />
                  <Button type="submit" variant="outline" size="sm">
                    Look up
                  </Button>
                  {activeRef && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setActiveRef(null);
                        setLookupRef("");
                      }}
                    >
                      Platform
                    </Button>
                  )}
                </form>
              </div>
              {wallets.isLoading ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Skeleton className="h-36 rounded-2xl" />
                  <Skeleton className="h-36 rounded-2xl" />
                </div>
              ) : wallets.error ? (
                <p className="rounded-2xl border bg-card p-4 text-sm text-muted-foreground">
                  Couldn&apos;t load wallets: {wallets.error}
                </p>
              ) : wallets.wallets.length === 0 ? (
                <p className="rounded-2xl border bg-card p-4 text-sm text-muted-foreground">
                  No wallets on this account.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {wallets.wallets.map((wallet) => (
                    <WalletCard
                      key={wallet.walletId}
                      wallet={wallet}
                      isKycWallet={
                        wallet.walletId === status.configuredKycWalletId
                      }
                    />
                  ))}
                </div>
              )}
            </section>

            <BindBillingWallet
              defaultUserRef={status.configuredUserRef ?? ""}
              configured={status.kycBillingConfigured}
            />
          </div>
        </div>
      )}
    </>
  );
}
