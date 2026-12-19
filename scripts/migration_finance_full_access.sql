-- CBS Finance Full Access - additive migration
-- Backup database before running. This migration does not delete or truncate data.
-- Run in Supabase SQL Editor as project owner.

ALTER TABLE public.transaksi_dana
  ADD COLUMN IF NOT EXISTS metode_pembayaran text,
  ADD COLUMN IF NOT EXISTS bank_tujuan text,
  ADD COLUMN IF NOT EXISTS penerima text,
  ADD COLUMN IF NOT EXISTS reference_no text,
  ADD COLUMN IF NOT EXISTS status_transaksi text NOT NULL DEFAULT 'posted',
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.transaksi_dana
  DROP CONSTRAINT IF EXISTS transaksi_dana_metode_pembayaran_check;
ALTER TABLE public.transaksi_dana
  ADD CONSTRAINT transaksi_dana_metode_pembayaran_check
  CHECK (metode_pembayaran IS NULL OR metode_pembayaran IN ('Cash', 'Transfer'));

ALTER TABLE public.transaksi_dana
  DROP CONSTRAINT IF EXISTS transaksi_dana_status_transaksi_check;
ALTER TABLE public.transaksi_dana
  ADD CONSTRAINT transaksi_dana_status_transaksi_check
  CHECK (status_transaksi IN ('posted', 'void'));

CREATE INDEX IF NOT EXISTS idx_transaksi_dana_tanggal_status
  ON public.transaksi_dana (tanggal DESC, status_transaksi);
CREATE INDEX IF NOT EXISTS idx_transaksi_dana_jenis_kategori
  ON public.transaksi_dana (jenis, kategori, sub_kategori);
CREATE INDEX IF NOT EXISTS idx_transaksi_dana_bank
  ON public.transaksi_dana (bank_tujuan) WHERE bank_tujuan IS NOT NULL;

-- Finance can manage financial ledger rows through authenticated server routes.
-- Direct client table access remains governed by existing RLS; no policy is weakened here.

CREATE TABLE IF NOT EXISTS public.finance_expense_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (length(trim(name)) BETWEEN 2 AND 100),
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.finance_expense_categories (name, sort_order)
VALUES
  ('Honor Pengajar', 10),
  ('Honor Admin', 20),
  ('Honor Pimpinan', 30),
  ('Bonus Admin', 40),
  ('Bonus Pimpinan', 50),
  ('ATK dan Perlengkapan', 60),
  ('Biaya FC dan Print', 70),
  ('Air, Listrik, dan Internet', 80),
  ('Sewa Tempat', 90),
  ('Konsumsi', 100),
  ('Shodaqoh', 110),
  ('Pengembalian Modal', 120),
  ('Tabungan Pengembangan', 130),
  ('Lain-lain', 999)
ON CONFLICT (name) DO NOTHING;

ALTER TABLE public.finance_expense_categories ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Finance roles read expense categories" ON public.finance_expense_categories;
CREATE POLICY "Finance roles read expense categories"
  ON public.finance_expense_categories FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('finance', 'admin', 'superadmin')
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND lower(coalesce(p.role, '')) IN ('finance', 'admin', 'superadmin')
    )
  );

-- Monthly per-student tariff history, matching the workbook's "Tagihan Per Periode" sheet.
CREATE TABLE IF NOT EXISTS public.finance_student_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  siswa_id uuid NOT NULL REFERENCES public.siswa(id) ON DELETE RESTRICT,
  bulan smallint NOT NULL CHECK (bulan BETWEEN 1 AND 12),
  tahun smallint NOT NULL CHECK (tahun BETWEEN 2000 AND 2200),
  nominal bigint NOT NULL CHECK (nominal >= 0),
  catatan text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (siswa_id, tahun, bulan)
);

CREATE INDEX IF NOT EXISTS idx_finance_student_rates_period
  ON public.finance_student_rates (tahun, bulan);
CREATE INDEX IF NOT EXISTS idx_finance_student_rates_student
  ON public.finance_student_rates (siswa_id, tahun DESC, bulan DESC);

ALTER TABLE public.finance_student_rates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Finance roles read student rates" ON public.finance_student_rates;
CREATE POLICY "Finance roles read student rates"
  ON public.finance_student_rates FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('finance', 'admin', 'superadmin')
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND lower(coalesce(p.role, '')) IN ('finance', 'admin', 'superadmin')
    )
  );

COMMENT ON COLUMN public.transaksi_dana.metode_pembayaran IS 'Metode kas/bank dari modul Finance CBS.';
COMMENT ON COLUMN public.transaksi_dana.bank_tujuan IS 'Rekening/bank yang digunakan bila metode Transfer.';
COMMENT ON COLUMN public.transaksi_dana.status_transaksi IS 'posted = transaksi aktif; void = dibatalkan tanpa menghapus jejak.';
COMMENT ON TABLE public.finance_student_rates IS 'Tarif siswa per bulan dan tahun, mengikuti sheet Tagihan Per Periode.';
