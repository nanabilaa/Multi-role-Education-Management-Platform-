# CBS Finance Milestone 4 — Student Master Import & Financial Analytics

## Included

- Finance-only student master import page at `/finance/import-siswa`.
- CSV preview and validation for exactly 135 students, preserving codes S001–S135 and 107 active / 28 inactive status values.
- Separate tariff CSV import for 8,032 non-empty tariff cells across 60 monthly periods (Jan 2026–Dec 2030), including explicit zero tariffs.
- Atomic Supabase RPC for upserting student master rows and tariff rows together.
- `kode_siswa` unique business identifier while preserving `siswa.id` UUID and existing `ortu_id` relations on re-import.
- Required explicit choice of `jenis_kelas` (Reguler / UTBK / Intensif), because the workbook's `Kelas/Program` field contains grade labels and is not the same as CBS `jenis_kelas`.
- Finance reports at `/finance/laporan`: year/month filters, posted-ledger income/expense/net totals, monthly trend, expense categories, payment methods, bank inflows, and CSV export.

## Import files

- `data/import/cbs_students_135.csv`
- `data/import/cbs_student_tariffs_2026_2030.csv`

The source workbook contains 135 students: 107 active and 28 inactive. Student S112 (Farid) has no class value in the source; the prepared CSV uses the explicit placeholder `Belum diisi` so the required class field is not guessed. The 60-period tariff matrix contains 8,032 non-empty values. Empty tariff cells are omitted; explicit zero values are preserved. The workbook's initial fee is stored as `biaya_bimbel_awal` reference only and is not used to create bills.

## Database migration

Run `scripts/migration_finance_student_master_import.sql` in Supabase SQL Editor after taking a database backup. It is additive and creates a guarded, service-role-only RPC. It does not delete Auth users, student rows, parent links, invoices, or payments.

## Import procedure

1. Backup Supabase.
2. Ensure the Milestone 3 `migration_finance_student_tariffs.sql` has already been run (the import RPC writes to `finance_student_tariffs`); then run the migration in this milestone.
3. Login using the Finance role.
4. Open Finance → Import Siswa.
5. Upload both CSV files from `data/import/`.
6. Choose the correct `jenis_kelas` for these 135 records. This is intentionally required because the source workbook does not contain that field.
7. Review preview and counts; only then click Import.
8. Verify student count, status counts, `kode_siswa` uniqueness, and tariff count in Supabase.

Import uses upsert by `kode_siswa`. It preserves existing UUID `id` and `ortu_id` on a matching code. It updates name, class, status, initial-fee reference, join date if supplied, and selected class type. Tariffs are upserted by student and period. It does not generate bills or parent accounts.

## Report semantics

Financial analytics read only `transaksi_dana` rows with `status_transaksi = 'posted'`. SPP payments already recorded in this ledger are counted once. Bills in `spp` are liabilities and are not added as cash income until a payment transaction is recorded. Bank breakdown shows income inflows only.

## Validation

Run `npx tsc --noEmit` and `npm run build` in an environment with the project's dependencies and platform-specific Next.js SWC binary installed. Database migration and actual Supabase import must be performed in the user's Supabase project; no remote database was modified during packaging.
