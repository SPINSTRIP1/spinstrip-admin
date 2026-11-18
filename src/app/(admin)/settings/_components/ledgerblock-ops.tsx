"use client";

import { useState } from "react";
import { ChevronDown, Copy } from "lucide-react";
import toast from "react-hot-toast";
import ConfirmDialog from "@/components/confirm-dialog";
import Field from "@/components/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  useAssignFundingSource,
  useCreateLedgerBlockUser,
  useCreateLedgerBlockWallet,
  useEnsureUsdtPolWallet,
  type FundingUserKyc,
} from "@/hooks/use-ledgerblock";
import { cn } from "@/lib/utils";

type ToolKey = "user" | "wallet" | "usdtPol" | "funding";

/** What LedgerBlock sent back, as copyable rows. */
function Result({ message, data }: { message: string; data: Record<string, unknown> | null | undefined }) {
  const rows = Object.entries(data ?? {}).filter(([, v]) => v != null && v !== "");
  return (
    <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs">
      <p className="font-semibold text-foreground">{message}</p>
      {rows.map(([key, value]) => {
        const text = typeof value === "object" ? JSON.stringify(value) : String(value);
        return (
          <div key={key} className="mt-1.5 flex items-start gap-2">
            <span className="w-28 shrink-0 text-muted-foreground">{key}</span>
            <span className="min-w-0 flex-1 break-all font-mono">{text}</span>
            <button
              type="button"
              aria-label={`Copy ${key}`}
              onClick={() => navigator.clipboard.writeText(text).then(() => toast.success("Copied"))}
              className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

function Tool({
  id,
  open,
  onToggle,
  title,
  hint,
  children,
}: {
  id: ToolKey;
  open: boolean;
  onToggle: (id: ToolKey) => void;
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-t first:border-t-0">
      <button type="button" onClick={() => onToggle(id)} aria-expanded={open} className="flex w-full items-center gap-3 py-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-foreground">{title}</span>
          <span className="block text-xs text-muted-foreground">{hint}</span>
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && <div className="space-y-3 pb-4">{children}</div>}
    </div>
  );
}

/**
 * Platform operations on LedgerBlock. Each one changes live payment setup, so every action asks
 * for confirmation and shows exactly what LedgerBlock returned.
 */
export default function LedgerBlockOps({ defaultUserRef, defaultWalletId }: { defaultUserRef: string; defaultWalletId: string }) {
  const [openTool, setOpenTool] = useState<ToolKey | null>(null);
  const [confirm, setConfirm] = useState<ToolKey | null>(null);
  const toggle = (id: ToolKey) => setOpenTool((current) => (current === id ? null : id));

  const createUser = useCreateLedgerBlockUser();
  const createWallet = useCreateLedgerBlockWallet();
  const ensureUsdt = useEnsureUsdtPolWallet();
  const assign = useAssignFundingSource();

  const [userName, setUserName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [walletRef, setWalletRef] = useState(defaultUserRef);
  const [currency, setCurrency] = useState("USDT");
  const [chain, setChain] = useState("POL");
  const [usdtRef, setUsdtRef] = useState(defaultUserRef);
  const [fundRef, setFundRef] = useState(defaultUserRef);
  const [fundWallet, setFundWallet] = useState(defaultWalletId);
  const [accountReference, setAccountReference] = useState("SpinStrip-kyc-usdt-pol");
  const [firstAssign, setFirstAssign] = useState(false);
  const [kyc, setKyc] = useState<FundingUserKyc>({ name: "", email: "", phone: "", bvn: "", dob: "", address: "" });

  const results = {
    user: createUser.data,
    wallet: createWallet.data,
    usdtPol: ensureUsdt.data,
    funding: assign.data,
  };

  const onError = (err: Error) => toast.error(err.message);
  const done = (message: string) => {
    toast.success(message);
    setConfirm(null);
  };

  const ask = (tool: ToolKey) => {
    if (tool === "user" && (!userName.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userEmail.trim()))) {
      return toast.error("Enter a name and a valid email.");
    }
    if (tool === "wallet" && (!walletRef.trim() || !currency.trim())) return toast.error("Enter the user ref and currency.");
    if (tool === "usdtPol" && !usdtRef.trim()) return toast.error("Enter the user ref.");
    if (tool === "funding") {
      if (!fundRef.trim() || !fundWallet.trim()) return toast.error("Enter the user ref and wallet id.");
      if (firstAssign) {
        if (Object.values(kyc).some((v) => !v.trim())) return toast.error("The first assign needs every identity field.");
        if (!/^\d{11}$/.test(kyc.bvn.trim())) return toast.error("BVN is 11 digits.");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(kyc.dob.trim())) return toast.error("Date of birth is YYYY-MM-DD.");
      }
    }
    setConfirm(tool);
  };

  const run = () => {
    if (confirm === "user") createUser.mutate({ userName, email: userEmail }, { onSuccess: (r) => done(r.message), onError });
    if (confirm === "wallet") createWallet.mutate({ userRef: walletRef, currency, chain }, { onSuccess: (r) => done(r.message), onError });
    if (confirm === "usdtPol") ensureUsdt.mutate({ userRef: usdtRef }, { onSuccess: (r) => done(r.message), onError });
    if (confirm === "funding") {
      assign.mutate(
        {
          userRef: fundRef,
          walletId: fundWallet,
          accountReference,
          ...(firstAssign && { userKyc: Object.fromEntries(Object.entries(kyc).map(([k, v]) => [k, v.trim()])) as unknown as FundingUserKyc }),
        },
        { onSuccess: (r) => done(r.message), onError },
      );
    }
  };

  const CONFIRM_TEXT: Record<ToolKey, { title: string; description: string }> = {
    user: { title: "Create a LedgerBlock user?", description: `Creates a new LedgerBlock user for ${userEmail.trim() || "this email"}.` },
    wallet: {
      title: `Create a ${currency.trim().toUpperCase()}${chain.trim() ? `:${chain.trim().toUpperCase()}` : ""} wallet?`,
      description: "Adds a new sub-wallet to this LedgerBlock user.",
    },
    usdtPol: { title: "Make sure the USDT:POL wallet exists?", description: "Creates it only if it's missing, then returns its id." },
    funding: {
      title: "Assign a deposit address?",
      description: "Gives this wallet a static USDT (Polygon) deposit address on LedgerBlock.",
    },
  };

  const pending = createUser.isPending || createWallet.isPending || ensureUsdt.isPending || assign.isPending;

  return (
    <section className="rounded-2xl border bg-card p-5">
      <h2 className="font-display text-sm font-bold text-foreground">LedgerBlock tools</h2>
      <p className="mb-2 mt-0.5 text-xs text-muted-foreground">Platform setup actions. Each one changes live payment setup and asks you to confirm.</p>

      <Tool id="user" open={openTool === "user"} onToggle={toggle} title="Create a LedgerBlock user" hint="A new user_ref, e.g. for a platform account.">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name" htmlFor="lb-user-name">
            <Input id="lb-user-name" value={userName} onChange={(e) => setUserName(e.target.value)} placeholder="SpinStrip Platform" />
          </Field>
          <Field label="Email" htmlFor="lb-user-email">
            <Input id="lb-user-email" type="email" value={userEmail} onChange={(e) => setUserEmail(e.target.value)} placeholder="platform@spinstrip.com" />
          </Field>
        </div>
        <Button variant="brand" size="sm" onClick={() => ask("user")}>
          Create user
        </Button>
        {results.user && <Result message={results.user.message} data={results.user.data} />}
      </Tool>

      <Tool id="wallet" open={openTool === "wallet"} onToggle={toggle} title="Create a sub-wallet" hint="Any currency. NGN wallets have no chain.">
        <Field label="User ref" htmlFor="lb-wallet-ref">
          <Input id="lb-wallet-ref" value={walletRef} onChange={(e) => setWalletRef(e.target.value)} className="font-mono text-xs" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Currency" htmlFor="lb-wallet-currency">
            <Input id="lb-wallet-currency" value={currency} onChange={(e) => setCurrency(e.target.value)} placeholder="USDT or NGN" />
          </Field>
          <Field label="Chain" htmlFor="lb-wallet-chain" hint="Leave empty for NGN.">
            <Input id="lb-wallet-chain" value={chain} onChange={(e) => setChain(e.target.value)} placeholder="POL" />
          </Field>
        </div>
        <Button variant="brand" size="sm" onClick={() => ask("wallet")}>
          Create wallet
        </Button>
        {results.wallet && <Result message={results.wallet.message} data={results.wallet.data} />}
      </Tool>

      <Tool id="usdtPol" open={openTool === "usdtPol"} onToggle={toggle} title="Ensure the USDT:POL wallet" hint="Creates it only when missing. Safe to repeat.">
        <Field label="User ref" htmlFor="lb-usdt-ref">
          <Input id="lb-usdt-ref" value={usdtRef} onChange={(e) => setUsdtRef(e.target.value)} className="font-mono text-xs" />
        </Field>
        <Button variant="brand" size="sm" onClick={() => ask("usdtPol")}>
          Ensure wallet
        </Button>
        {results.usdtPol && <Result message={results.usdtPol.message} data={results.usdtPol.data} />}
      </Tool>

      <Tool id="funding" open={openTool === "funding"} onToggle={toggle} title="Assign a deposit address" hint="A static USDT (Polygon) address for topping up a wallet.">
        <Field label="User ref" htmlFor="lb-fund-ref">
          <Input id="lb-fund-ref" value={fundRef} onChange={(e) => setFundRef(e.target.value)} className="font-mono text-xs" />
        </Field>
        <Field label="Wallet id" htmlFor="lb-fund-wallet">
          <Input id="lb-fund-wallet" value={fundWallet} onChange={(e) => setFundWallet(e.target.value)} className="font-mono text-xs" />
        </Field>
        <Field label="Reference label" htmlFor="lb-fund-ref-label">
          <Input id="lb-fund-ref-label" value={accountReference} onChange={(e) => setAccountReference(e.target.value)} />
        </Field>
        <label className="flex items-center gap-3 text-sm font-medium text-foreground">
          <Switch checked={firstAssign} onCheckedChange={setFirstAssign} /> First assign for this user (needs identity details)
        </label>
        {firstAssign && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Full name">
              <Input value={kyc.name} onChange={(e) => setKyc({ ...kyc, name: e.target.value })} />
            </Field>
            <Field label="Email">
              <Input type="email" value={kyc.email} onChange={(e) => setKyc({ ...kyc, email: e.target.value })} />
            </Field>
            <Field label="Phone" hint="e.g. 2348012345678">
              <Input value={kyc.phone} onChange={(e) => setKyc({ ...kyc, phone: e.target.value })} />
            </Field>
            <Field label="BVN">
              <Input inputMode="numeric" value={kyc.bvn} onChange={(e) => setKyc({ ...kyc, bvn: e.target.value })} autoComplete="off" />
            </Field>
            <Field label="Date of birth" hint="YYYY-MM-DD">
              <Input value={kyc.dob} onChange={(e) => setKyc({ ...kyc, dob: e.target.value })} placeholder="1990-01-15" />
            </Field>
            <Field label="Address">
              <Input value={kyc.address} onChange={(e) => setKyc({ ...kyc, address: e.target.value })} placeholder="Lagos, Nigeria" />
            </Field>
          </div>
        )}
        <Button variant="brand" size="sm" onClick={() => ask("funding")}>
          Assign address
        </Button>
        {results.funding && <Result message={results.funding.message} data={results.funding.data} />}
      </Tool>

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={confirm ? CONFIRM_TEXT[confirm].title : ""}
        description={confirm ? CONFIRM_TEXT[confirm].description : undefined}
        confirmLabel="Confirm"
        pending={pending}
        onConfirm={run}
      />
    </section>
  );
}
