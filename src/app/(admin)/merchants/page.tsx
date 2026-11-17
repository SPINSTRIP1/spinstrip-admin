import PlannedPage from "@/components/planned-page";

export default function MerchantsPage() {
  return (
    <PlannedPage
      title="Merchants"
      subtitle="Every merchant on SpinStrip."
      endpoints={[
        "GET /admin/merchants?search&page&limit  (not in the API yet)",
        "GET /user/{id} or /profile/all  (exist on the user service, but the gateway returns 404)",
        "PATCH /admin/merchants/{id}  suspend / roles  (not in the API yet)",
      ]}
      note="Waiting on the backend: there's no admin route to list merchants or look up a user's name and email through the gateway. Verified businesses are listed under Merchant KYC → Verified in the meantime."
    />
  );
}
