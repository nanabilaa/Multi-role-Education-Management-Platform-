-- CBS Finance Milestone 2: atomic SPP installment payments.
-- Run after migration_finance_full_access.sql. Additive only; no existing rows are deleted.

ALTER TABLE public.spp
  ADD COLUMN IF NOT EXISTS jumlah_bayar numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS dibayar bigint NOT NULL DEFAULT 0;

ALTER TABLE public.transaksi_dana
  ADD COLUMN IF NOT EXISTS metode_pembayaran text,
  ADD COLUMN IF NOT EXISTS bank_tujuan text,
  ADD COLUMN IF NOT EXISTS penerima text,
  ADD COLUMN IF NOT EXISTS reference_no text,
  ADD COLUMN IF NOT EXISTS status_transaksi text NOT NULL DEFAULT 'posted',
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_spp_period_student
  ON public.spp (tahun DESC, bulan DESC, siswa_id);
CREATE INDEX IF NOT EXISTS idx_transaksi_dana_spp_status
  ON public.transaksi_dana (spp_id, status_transaksi, tanggal DESC)
  WHERE spp_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.finance_record_spp_payment(
  p_spp_id uuid,
  p_nominal bigint,
  p_tanggal date,
  p_metode text,
  p_bank text DEFAULT NULL,
  p_reference text DEFAULT NULL,
  p_catatan text DEFAULT NULL,
  p_actor uuid DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_spp public.spp%ROWTYPE;
  v_new_paid bigint;
  v_remaining bigint;
  v_transaction_id uuid := gen_random_uuid();
  v_label text;
BEGIN
  IF coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    nullif(current_setting('role', true), '')
  ) <> 'service_role' THEN
    RAISE EXCEPTION 'Akses fungsi ditolak.' USING ERRCODE = '42501';
  END IF;
  IF p_nominal IS NULL OR p_nominal <= 0 THEN
    RAISE EXCEPTION 'Nominal pembayaran harus lebih dari nol.' USING ERRCODE = '22023';
  END IF;
  IF p_tanggal IS NULL OR p_metode NOT IN ('Cash', 'Transfer') THEN
    RAISE EXCEPTION 'Tanggal atau metode pembayaran tidak valid.' USING ERRCODE = '22023';
  END IF;
  IF p_metode = 'Transfer' AND nullif(trim(coalesce(p_bank, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Bank tujuan wajib diisi untuk transfer.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_spp
  FROM public.spp
  WHERE id = p_spp_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tagihan SPP tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;

  v_new_paid := greatest(coalesce(v_spp.dibayar, 0), coalesce(v_spp.jumlah_bayar, 0)) + p_nominal;
  v_remaining := greatest(coalesce(v_spp.nominal, 0) - greatest(coalesce(v_spp.dibayar, 0), coalesce(v_spp.jumlah_bayar, 0)), 0);
  IF p_nominal > v_remaining THEN
    RAISE EXCEPTION 'Pembayaran melebihi sisa tagihan sebesar %.', v_remaining USING ERRCODE = '22023';
  END IF;

  v_label := CASE WHEN v_new_paid >= v_spp.nominal THEN 'Pelunasan SPP' ELSE 'Cicilan SPP' END;

  INSERT INTO public.transaksi_dana (
    id, jenis, kategori, sub_kategori, nominal, tanggal, deskripsi,
    siswa_id, spp_id, created_by, updated_by, created_at, updated_at,
    metode_pembayaran, bank_tujuan, reference_no, penerima, status_transaksi
  ) VALUES (
    v_transaction_id, 'pemasukan', 'spp', v_label, p_nominal, p_tanggal,
    concat(v_label, ' - ', coalesce((SELECT nama FROM public.siswa WHERE id = v_spp.siswa_id), 'Siswa'),
      ' - ', lpad(v_spp.bulan::text, 2, '0'), '/', v_spp.tahun,
      CASE WHEN nullif(trim(coalesce(p_catatan, '')), '') IS NOT NULL THEN ' - ' || trim(p_catatan) ELSE '' END),
    v_spp.siswa_id, v_spp.id, p_actor, p_actor, now(), now(),
    p_metode, CASE WHEN p_metode = 'Transfer' THEN trim(p_bank) ELSE NULL END,
    nullif(trim(coalesce(p_reference, '')), ''),
    (SELECT nama FROM public.siswa WHERE id = v_spp.siswa_id), 'posted'
  );

  UPDATE public.spp
  SET dibayar = v_new_paid,
      jumlah_bayar = v_new_paid,
      status = CASE WHEN v_new_paid >= nominal THEN 'lunas' ELSE 'belum' END,
      tanggal_bayar = (SELECT max(tanggal) FROM public.transaksi_dana WHERE spp_id = v_spp.id AND kategori = 'spp' AND jenis = 'pemasukan' AND status_transaksi = 'posted'),
      updated_by = p_actor
  WHERE id = v_spp.id;

  INSERT INTO public.cbs_audit_logs (actor_id, action, target_table, target_id, detail, created_at)
  VALUES (p_actor, 'finance.spp_payment.created', 'transaksi_dana', v_transaction_id::text,
    concat('SPP ', v_spp.id, '; nominal=', p_nominal, '; metode=', p_metode), now());

  RETURN v_transaction_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.finance_void_spp_payment(
  p_transaction_id uuid,
  p_actor uuid DEFAULT NULL,
  p_reason text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_transaction public.transaksi_dana%ROWTYPE;
  v_spp public.spp%ROWTYPE;
  v_new_paid bigint;
BEGIN
  IF coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    nullif(current_setting('role', true), '')
  ) <> 'service_role' THEN
    RAISE EXCEPTION 'Akses fungsi ditolak.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_transaction
  FROM public.transaksi_dana
  WHERE id = p_transaction_id
    AND kategori = 'spp'
    AND spp_id IS NOT NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaksi pembayaran SPP tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;
  IF v_transaction.status_transaksi = 'void' THEN
    RAISE EXCEPTION 'Transaksi sudah dibatalkan.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_spp FROM public.spp WHERE id = v_transaction.spp_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tagihan terkait tidak ditemukan; pembatalan dihentikan.' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.transaksi_dana
  SET status_transaksi = 'void', updated_by = p_actor, updated_at = now(),
      deskripsi = concat(coalesce(deskripsi, ''), ' [DIBATALKAN: ', coalesce(nullif(trim(p_reason), ''), 'koreksi Finance'), ']')
  WHERE id = p_transaction_id;

  -- Reverse only this payment from the stored balance. This preserves any legacy
  -- opening balance that predates transaction-level SPP ledger records.
  v_new_paid := greatest(greatest(coalesce(v_spp.dibayar, 0), coalesce(v_spp.jumlah_bayar, 0)) - v_transaction.nominal, 0);

  UPDATE public.spp
  SET dibayar = v_new_paid,
      jumlah_bayar = v_new_paid,
      status = CASE WHEN v_new_paid >= nominal THEN 'lunas' ELSE 'belum' END,
      tanggal_bayar = (
        SELECT max(tanggal) FROM public.transaksi_dana
        WHERE spp_id = v_spp.id AND kategori = 'spp'
          AND jenis = 'pemasukan' AND status_transaksi = 'posted'
      ),
      updated_by = p_actor
  WHERE id = v_spp.id;

  INSERT INTO public.cbs_audit_logs (actor_id, action, target_table, target_id, detail, created_at)
  VALUES (p_actor, 'finance.spp_payment.voided', 'transaksi_dana', p_transaction_id::text,
    concat('SPP ', v_spp.id, '; alasan=', coalesce(nullif(trim(p_reason), ''), 'koreksi Finance'), '; total dibayar baru=', v_new_paid), now());

  RETURN v_spp.id;
END;
$$;

REVOKE ALL ON FUNCTION public.finance_record_spp_payment(uuid, bigint, date, text, text, text, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.finance_void_spp_payment(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finance_record_spp_payment(uuid, bigint, date, text, text, text, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.finance_void_spp_payment(uuid, uuid, text) TO service_role;

COMMENT ON FUNCTION public.finance_record_spp_payment IS 'Atomic Finance installment payment: transaction ledger and SPP balance update.';
COMMENT ON FUNCTION public.finance_void_spp_payment IS 'Atomic SPP payment reversal; preserves transaction row and recalculates paid total.';
