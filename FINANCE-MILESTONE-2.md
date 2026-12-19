# CBS Finance - Milestone 2

## Scope
- Adds Finance navigation for `Pembayaran & Tagihan`.
- Shows SPP bills by month/year with paid, remaining, and derived payment status.
- Records each installment as its own `transaksi_dana` row linked to `spp_id`.
- Supports Cash and Transfer, bank destination, reference number, payment date, and note.
- Supports voiding a payment while retaining its transaction row and audit trail.
- Uses PostgreSQL RPC functions so ledger insert and SPP balance update happen atomically.

## Install
1. Back up Supabase first.
2. Run `scripts/migration_finance_full_access.sql` if it has not been run already.
3. Run `scripts/migration_finance_spp_payments.sql` in Supabase SQL Editor.
4. Deploy the updated Next.js source.

## Safety
- No data is deleted or truncated by the migration.
- RLS is not disabled or weakened.
- RPC execution is revoked from `PUBLIC`, `anon`, and `authenticated`, and granted only to `service_role`. The Next.js API checks the active Finance role before invoking the RPC with the server-side service client.
- SPP payment reversals are soft voids; no transaction history is deleted.
- Existing SPP balances are not bulk-rewritten during migration.
- The app updates both `spp.dibayar` and `spp.jumlah_bayar` to keep the two existing application conventions synchronized.

## Notes
The SPP page lists existing bills; bill generation and tariff administration are subsequent milestones. This milestone does not import workbook transactions or student records automatically.
