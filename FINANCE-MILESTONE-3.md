# CBS Finance - Milestone 3

## Scope
- Adds per-student, per-month/year tariff history (`finance_student_tariffs`).
- Adds optional `siswa.tanggal_bergabung` so billing can respect the student's joining date.
- Adds Finance page `/finance/tarif` to maintain tariffs by period, search/filter students, inspect existing bill/payment status, and export the current view as CSV.
- Adds idempotent bill generation from saved tariffs for active students who have joined by the end of the selected period.
- Existing bills are skipped; no duplicate student-period bill is created.
- Tariff saving/clearing is transactional. A tariff cannot be cleared after an SPP bill exists for that student-period.
- Does not import or alter workbook student/payment rows automatically.

## Install
1. Back up Supabase.
2. Ensure Finance Milestone 1 and 2 migrations have been applied.
3. Run `scripts/migration_finance_student_tariffs.sql` in Supabase SQL Editor.
4. If migration stops due to duplicate SPP student-period rows, inspect and reconcile those rows before retrying. The migration intentionally does not delete duplicates.
5. Deploy the updated Next.js source.
6. Open Finance > Tarif & Generate Tagihan, set tariffs for a month, save, then generate bills.

## Business rules
- A blank tariff means no tariff has been configured; it does not create a bill. Clearing an existing tariff is allowed only before the corresponding SPP bill exists.
- A tariff of zero is allowed as an explicit zero value but does not create an SPP bill.
- Only students with `aktif = true` (NULL is treated as active for legacy compatibility) and a join date on or before the period end are eligible.
- `tanggal_bergabung` is used when populated; otherwise the existing `created_at` date is used as fallback.
- Tariffs are historical by student + month + year. Changing one period does not rewrite another period.
- Generation is idempotent and reports created, already-existing/skipped, and eligible students without a positive tariff.
- SPP nominal is `integer`; the API and tariff schema cap the amount at 2,147,483,647.
- Finance API endpoints require authenticated active Finance role. RPC is service-role only. RLS remains enabled.

## Verification
- TypeScript check: `npx tsc --noEmit` passed.
- `npm run build` could not complete because the Linux Next.js SWC binary is unavailable in this offline environment.
- Database migration and live Supabase behavior have not been executed from this environment.
