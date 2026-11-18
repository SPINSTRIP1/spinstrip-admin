# SpinStrip Admin

Internal console for SpinStrip platform admins: merchant and user KYC, place approval, platform
settlements and bulk onboarding. Same stack and design system as the merchant dashboard
(Next.js 15, React 19, Tailwind 3, Radix UI, React Query, Redux Toolkit).

## Run

```bash
npm install
npm run dev   # http://localhost:3002
```

Only accounts with the **ADMIN** role can sign in (checked from the login response and the JWT).

## API

Every call goes through the merchant gateway, `https://spinstrip-merchant-gateway.fly.dev/api/v1`
(`SERVER_URL` in `src/constants`). The gateway's own Swagger page doesn't list the forwarded
routes; read each service's docs instead:

- user account: https://spinstrip-user-account.fly.dev/api/v1/docs
- compliance (KYC): https://spinstrip-compliance.fly.dev/api/docs
- places / menu / events: https://spinstrip-{places,menu,events}.fly.dev/api/docs

## Sections

| Page | API (through the gateway) | Notes |
|---|---|---|
| Overview | `GET /{menu,events}/admin/settlements/analytics` | Events returns 500 (backend `roles` bug) |
| Merchant KYC | `GET /kyc/admin/merchants`, `GET/PATCH /kyc/admin/merchants/{id}[/status]` | Approve needs the merchant's LedgerBlock check approved first |
| User KYC | `GET /kyc/admin/users` | View-only: no admin status route |
| Places | `GET /places/public`, `/places/unclaimed`, `/places/{id}`, `PATCH /places/{id}/status` | No route lists places awaiting approval; open them by id |
| Place editor | `PATCH/DELETE /places/{id}`, `POST/DELETE /places/{id}/media`, `/places/facilities[/{id}[/images]]`, `/places/facilities/fees[/{id}]` | Fee amounts: max 2 decimal places |
| Settlements | `GET /{menu,events}/admin/settlements` | Events returns 500 (backend) |
| Bulk onboarding | `POST /kyc/admin/merchants/bulk`, `POST /places/admin/bulk` | Templates built from the API docs |
| Settings | `GET /kyc/admin/ledgerblock/{status,wallets,deposit-address}`, `POST .../{user,wallets,wallets/usdt-pol,kyc-billing-wallet}`, `PUT .../funding-source` | Every write asks to confirm |
| Merchants | none yet | Needs an admin merchant directory route |

## Conventions

- Data fetching lives in reusable hooks in `src/hooks`, never inline in components.
- Money is never rounded or shortened: use `formatNaira` / `formatAmount` from `src/utils`, which
  truncate after 4 decimal places.
- Figures come from the API, not client-side calculations.
