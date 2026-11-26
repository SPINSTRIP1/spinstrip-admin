"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileText,
  Hourglass,
  Loader2,
  XCircle,
} from "lucide-react";
import toast from "react-hot-toast";
import { ExternalLink, Row, Section } from "@/components/detail-section";
import EmptyState from "@/components/empty-state";
import SecretValue from "@/components/secret-value";
import Loader from "@/components/loader";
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  BUSINESS_TYPE_LABELS,
  businessTypeOf,
  KYC_STATUS_LABELS,
  kycDisplayName,
  ledgerKycApproved,
  ledgerKycLabel,
  useMerchantKyc,
  useNgnBanks,
  useUpdateMerchantKycStatus,
  type KycBankDetails,
  type KycStatus,
  type MerchantKyc,
} from "@/hooks/use-merchant-kyc";
import { fmtDate, fmtDateTime } from "@/utils";

/** Each document on a record, labelled; only the ones the merchant uploaded are shown. */
const DOCUMENTS: { key: keyof MerchantKyc; label: string }[] = [
  { key: "governmentIdUrl", label: "Government ID" },
  { key: "proofOfAddressUrl", label: "Proof of address" },
  {
    key: "certificateOfIncorporationUrl",
    label: "Certificate of incorporation / registration",
  },
  { key: "statusReportUrl", label: "CAC status report" },
  {
    key: "memorandumArticlesUrl",
    label: "Memorandum & Articles of Association",
  },
  { key: "cacForm7Url", label: "CAC Form 7" },
  { key: "cacForm2Url", label: "CAC Form 2" },
  { key: "cacForm11Url", label: "CAC 1.1" },
  { key: "scumlCertificateUrl", label: "SCUML certificate" },
  { key: "operatingLicenseUrl", label: "Operating licence" },
  { key: "proprietorIdUrl", label: "Proprietor's ID" },
];

const ACTIONS: Record<
  Exclude<KycStatus, "PENDING">,
  {
    title: string;
    description: string;
    confirm: string;
    noteRequired: boolean;
    variant: "brand" | "destructive" | "outline";
  }
> = {
  VERIFIED: {
    title: "Approve this merchant?",
    description:
      "The merchant is verified and can take payouts. They see your note on their Compliance page.",
    confirm: "Approve",
    noteRequired: false,
    variant: "brand",
  },
  UNDER_REVIEW: {
    title: "Mark as under review?",
    description:
      "Tells the merchant the submission is with the team. Nothing else changes.",
    confirm: "Mark under review",
    noteRequired: false,
    variant: "outline",
  },
  REJECTED: {
    title: "Reject this submission?",
    description:
      "The merchant sees your note and can fix and resubmit. Say exactly what needs changing.",
    confirm: "Reject",
    noteRequired: true,
    variant: "destructive",
  },
};

function BankRow({
  label,
  details,
}: {
  label: string;
  details: KycBankDetails | null;
}) {
  const { banks } = useNgnBanks();
  if (!details) return null;
  const bankName =
    banks.find((b) => b.bankCode === details.bankCode)?.bankName ??
    `Bank code ${details.bankCode}`;
  return (
    <Row label={label}>
      <span className="block">{details.accountName || "—"}</span>
      <span className="block text-xs text-muted-foreground">
        {bankName} · <span className="font-mono">{details.accountNumber}</span>
      </span>
    </Row>
  );
}

export default function MerchantKycDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { kyc, isLoading, error } = useMerchantKyc(id);
  const update = useUpdateMerchantKycStatus();
  const [action, setAction] = useState<Exclude<KycStatus, "PENDING"> | null>(
    null,
  );
  const [note, setNote] = useState("");

  if (isLoading) return <Loader />;
  if (error || !kyc) {
    return (
      <EmptyState
        icon={<AlertTriangle />}
        title="Couldn't load this KYC record"
        description={error ?? "It may have been removed."}
        action={
          <Button variant="outline" asChild>
            <Link href="/kyc/merchants">Back to the queue</Link>
          </Button>
        }
      />
    );
  }

  const type = businessTypeOf(kyc);
  const documents = DOCUMENTS.filter((doc) => kyc[doc.key]);
  const current = action ? ACTIONS[action] : null;
  // The service won't verify a merchant until their LedgerBlock identity check is approved.
  const ledgerOk = ledgerKycApproved(kyc.ledgerKycStatus);

  const openAction = (next: Exclude<KycStatus, "PENDING">) => {
    setNote(next === "REJECTED" ? "" : (kyc.adminNotes ?? ""));
    setAction(next);
  };

  const confirm = () => {
    if (!action) return;
    if (current?.noteRequired && !note.trim()) {
      toast.error("Add a note so the merchant knows what to fix.");
      return;
    }
    update.mutate(
      { kycId: kyc.id, status: action, adminNotes: note },
      {
        onSuccess: () => {
          toast.success(`Marked as ${KYC_STATUS_LABELS[action].toLowerCase()}`);
          setAction(null);
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <>
      <Link
        href="/kyc/merchants"
        className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Merchant KYC
      </Link>

      <div className="mb-6 mt-2 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-bold text-foreground">
              {kycDisplayName(kyc)}
            </h1>
            <StatusPill
              status={kyc.status}
              label={KYC_STATUS_LABELS[kyc.status]}
            />
            {kyc.isExpired && <StatusPill status="expired" label="Expired" />}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {type ? BUSINESS_TYPE_LABELS[type] : "Business type not set"} ·
            submitted {fmtDate(kyc.createdAt)} · updated{" "}
            {fmtDateTime(kyc.updatedAt)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {kyc.status !== "UNDER_REVIEW" && kyc.status !== "VERIFIED" && (
            <Button
              variant="outline"
              onClick={() => openAction("UNDER_REVIEW")}
            >
              <Hourglass /> Under review
            </Button>
          )}
          {kyc.status !== "REJECTED" && (
            <Button
              variant="outline"
              className="text-rose-600 hover:text-rose-600"
              onClick={() => openAction("REJECTED")}
            >
              <XCircle /> Reject
            </Button>
          )}

          <Button
            variant="brand"
            onClick={() => openAction("VERIFIED")}
            title={
              ledgerOk
                ? undefined
                : "The merchant has to pass the LedgerBlock identity check first"
            }
          >
            <CheckCircle2 /> Approve
          </Button>
        </div>
      </div>

      {kyc.status !== "VERIFIED" && !ledgerOk && (
        <div className="mb-4 flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold text-foreground">
              Can&apos;t approve yet: LedgerBlock identity check is{" "}
              {ledgerKycLabel(kyc.ledgerKycStatus).toLowerCase()}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {kyc.verificationUrl
                ? "The merchant has started the check but LedgerBlock hasn't approved it. They finish it from the link on their Compliance page."
                : "This record has no LedgerBlock check, probably because it was submitted before the check was added. The merchant may need to resubmit KYC to get one."}{" "}
              You can still mark the record as under review, or reject it with a
              note.
              {kyc.ledgerStatusStale &&
                " LedgerBlock couldn't be reached just now, so this is the last saved status."}
            </p>
          </div>
        </div>
      )}

      {kyc.adminNotes && (
        <div className="mb-4 rounded-2xl border border-primary/20 bg-primary/5 p-4 text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            Note to merchant
          </p>
          <p className="mt-1 text-foreground">{kyc.adminNotes}</p>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="space-y-4">
          <Section title="Business">
            <Row label="Business name">{kyc.companyName ?? "—"}</Row>
            <Row label="Type">{type ? BUSINESS_TYPE_LABELS[type] : "—"}</Row>
            <Row label="Website">
              <ExternalLink href={kyc.websiteUrl} />
            </Row>
            <Row label="Social page">
              <ExternalLink href={kyc.socialUrl} />
            </Row>
            {type === "LIMITED" && (
              <>
                <Row label="Needs SCUML certificate">
                  {kyc.requiresScuml ? "Yes" : "No"}
                </Row>
                <Row label="Needs operating licence">
                  {kyc.requiresOperatingLicense ? "Yes" : "No"}
                </Row>
              </>
            )}
            {kyc.expiryDate && (
              <Row label="Verification expires">{fmtDate(kyc.expiryDate)}</Row>
            )}
          </Section>

          <Section title="Identity">
            {(kyc.nin || kyc.bvn) && (
              <>
                <Row label="NIN">
                  <SecretValue value={kyc.nin} />
                </Row>
                <Row label="BVN">
                  <SecretValue value={kyc.bvn} />
                </Row>
              </>
            )}
            {kyc.proprietorFullName && (
              <>
                <Row label="Proprietor">{kyc.proprietorFullName}</Row>
                <Row label="Proprietor NIN">
                  <SecretValue value={kyc.proprietorNin} />
                </Row>
                <Row label="Proprietor BVN">
                  <SecretValue value={kyc.proprietorBvn} />
                </Row>
              </>
            )}
            {kyc.directors.map((director, i) => (
              <div key={director.id ?? i} className="py-2.5">
                <p className="text-sm font-semibold text-foreground">
                  Director {i + 1}: {director.fullName}
                </p>
                <div className="mt-1 grid gap-1 text-sm sm:grid-cols-2">
                  <span className="text-muted-foreground">
                    NIN <SecretValue value={director.nin} />
                  </span>
                  <span className="text-muted-foreground">
                    BVN <SecretValue value={director.bvn} />
                  </span>
                </div>
                {director.idDocumentUrl && (
                  <a
                    href={director.idDocumentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex text-xs font-semibold text-primary hover:underline"
                  >
                    Open ID document
                  </a>
                )}
              </div>
            ))}
            {!kyc.nin &&
              !kyc.bvn &&
              !kyc.proprietorFullName &&
              kyc.directors.length === 0 && (
                <p className="py-2.5 text-sm text-muted-foreground">
                  No identity details on this record.
                </p>
              )}
            <Row label="Identity check (LedgerBlock)">
              {ledgerKycLabel(kyc.ledgerKycStatus)}
            </Row>
          </Section>

          <Section title="Payout account">
            <BankRow
              label="Personal account"
              details={kyc.personalBankDetails}
            />
            <BankRow
              label="Business account"
              details={kyc.corporateBankDetails}
            />
            {!kyc.personalBankDetails && !kyc.corporateBankDetails && (
              <p className="py-2.5 text-sm text-muted-foreground">
                No payout account on this record.
              </p>
            )}
          </Section>
        </div>

        <Section title={`Documents (${documents.length})`}>
          {documents.length === 0 ? (
            <p className="py-2.5 text-sm text-muted-foreground">
              No documents uploaded.
            </p>
          ) : (
            documents.map((doc) => (
              <a
                key={doc.key}
                href={kyc[doc.key] as string}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-[48px] items-center gap-3 py-2.5 text-sm hover:text-primary"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <FileText className="h-4 w-4" />
                </span>
                <span className="flex-1 font-medium text-foreground">
                  {doc.label}
                </span>
                <span className="text-xs font-semibold text-primary">Open</span>
              </a>
            ))
          )}
          <p className="pt-3 text-[11px] text-muted-foreground">
            Document links expire after a while. Reload the page if one stops
            opening.
          </p>
        </Section>
      </div>

      <Dialog
        open={!!action}
        onOpenChange={(open) => !open && !update.isPending && setAction(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{current?.title}</DialogTitle>
            <DialogDescription>{current?.description}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="admin-note">
              Note to merchant{current?.noteRequired ? "" : " (optional)"}
            </Label>
            <Textarea
              id="admin-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={4}
              placeholder={
                action === "REJECTED"
                  ? "e.g. The proof of address is older than 3 months. Upload a recent utility bill."
                  : "e.g. Documents checked and approved."
              }
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setAction(null)}
              disabled={update.isPending}
            >
              Cancel
            </Button>
            <Button
              variant={
                current?.variant === "outline" ? "brand" : current?.variant
              }
              onClick={confirm}
              disabled={update.isPending}
            >
              {update.isPending && <Loader2 className="animate-spin" />}
              {current?.confirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
