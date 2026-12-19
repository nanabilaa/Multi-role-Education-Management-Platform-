-- CBS Finance Milestone 3: per-student, per-period tariffs and idempotent bill generation.
-- BACK UP DATABASE BEFORE RUNNING. Additive migration; no existing rows are deleted.

ALTER TABLE public.siswa
  ADD COLUMN IF NOT EXISTS tanggal_bergabung date;

CREATE TABLE IF NOT EXISTS public.finance_student_tariffs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  siswa_id uuid NOT NULL REFERENCES public.siswa(id) ON DELETE RESTRICT,
  bulan integer NOT NULL CHECK (bulan BETWEEN 1 AND 12),
  tahun integer NOT NULL CHECK (tahun BETWEEN 2000 AND 2100),
  nominal bigint NOT NULL CHECK (nominal BETWEEN 0 AND 2147483647),
  catatan text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT finance_student_tariffs_student_period_key UNIQUE (siswa_id, bulan, tahun)
);

CREATE INDEX IF NOT EXISTS idx_finance_student_tariffs_period
  ON public.finance_student_tariffs (tahun DESC, bulan DESC, siswa_id);

ALTER TABLE public.finance_student_tariffs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS finance_student_tariffs_finance_read ON public.finance_student_tariffs;
CREATE POLICY finance_student_tariffs_finance_read
  ON public.finance_student_tariffs FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'finance')
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'superadmin'))
  );

-- Stop safely if historical SPP rows already contain duplicate student-period bills.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.spp
    GROUP BY siswa_id, bulan, tahun
    HAVING siswa_id IS NOT NULL AND count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Migrasi dihentikan: ditemukan duplikasi SPP untuk siswa dan periode yang sama. Audit duplikasi terlebih dahulu; tidak ada data yang dihapus.';
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_spp_student_period
  ON public.spp (siswa_id, bulan, tahun)
  WHERE siswa_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.finance_generate_spp_bills(
  p_bulan integer,
  p_tahun integer,
  p_actor uuid DEFAULT NULL
) RETURNS TABLE(created_count integer, skipped_count integer, no_tariff_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_created integer := 0;
  v_eligible integer := 0;
  v_tariff_count integer := 0;
  v_period_end date;
BEGIN
  IF coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    nullif(current_setting('role', true), '')
  ) <> 'service_role' THEN
    RAISE EXCEPTION 'Akses fungsi ditolak.' USING ERRCODE = '42501';
  END IF;
  IF p_bulan IS NULL OR p_bulan NOT BETWEEN 1 AND 12 OR p_tahun IS NULL OR p_tahun NOT BETWEEN 2000 AND 2100 THEN
    RAISE EXCEPTION 'Periode tagihan tidak valid.' USING ERRCODE = '22023';
  END IF;
  v_period_end := (make_date(p_tahun, p_bulan, 1) + interval '1 month - 1 day')::date;

  SELECT count(*) INTO v_eligible
  FROM public.siswa s
  WHERE coalesce(s.aktif, true) = true
    AND coalesce(s.tanggal_bergabung, s.created_at::date, make_date(p_tahun, p_bulan, 1)) <= v_period_end;

  SELECT count(*) INTO v_tariff_count
  FROM public.finance_student_tariffs t
  JOIN public.siswa s ON s.id = t.siswa_id
  WHERE t.bulan = p_bulan AND t.tahun = p_tahun
    AND t.nominal > 0
    AND coalesce(s.aktif, true) = true
    AND coalesce(s.tanggal_bergabung, s.created_at::date, make_date(p_tahun, p_bulan, 1)) <= v_period_end;

  INSERT INTO public.spp (siswa_id, bulan, tahun, nominal, status, dibayar, jumlah_bayar, created_at)
  SELECT t.siswa_id, t.bulan, t.tahun, t.nominal::integer, 'belum', 0, 0, now()
  FROM public.finance_student_tariffs t
  JOIN public.siswa s ON s.id = t.siswa_id
  WHERE t.bulan = p_bulan AND t.tahun = p_tahun
    AND t.nominal > 0
    AND coalesce(s.aktif, true) = true
    AND coalesce(s.tanggal_bergabung, s.created_at::date, make_date(p_tahun, p_bulan, 1)) <= v_period_end
  ON CONFLICT (siswa_id, bulan, tahun) WHERE siswa_id IS NOT NULL DO NOTHING;

  GET DIAGNOSTICS v_created = ROW_COUNT;
  created_count := v_created;
  skipped_count := greatest(v_tariff_count - v_created, 0);
  no_tariff_count := greatest(v_eligible - v_tariff_count, 0);
  RETURN NEXT;

  INSERT INTO public.cbs_audit_logs (actor_id, action, target_table, target_id, detail, created_at)
  VALUES (p_actor, 'finance.spp_bills.generated', 'spp', p_tahun || '-' || lpad(p_bulan::text, 2, '0'),
    format('Tagihan dibuat=%s; sudah ada/dilewati=%s; tanpa tarif=%s', v_created, greatest(v_tariff_count-v_created,0), greatest(v_eligible-v_tariff_count,0)), now());
END;
$$;

REVOKE ALL ON FUNCTION public.finance_generate_spp_bills(integer, integer, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finance_generate_spp_bills(integer, integer, uuid) TO service_role;

COMMENT ON TABLE public.finance_student_tariffs IS 'Tarif siswa per bulan dan tahun; nilai historis tiap periode disimpan terpisah.';
COMMENT ON FUNCTION public.finance_generate_spp_bills IS 'Membuat tagihan SPP dari tarif per siswa/periode, hanya untuk siswa aktif dan sudah bergabung; idempotent.';

CREATE OR REPLACE FUNCTION public.finance_save_student_tariffs(
  p_bulan integer,
  p_tahun integer,
  p_rows jsonb,
  p_actor uuid DEFAULT NULL
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row jsonb;
  v_student uuid;
  v_amount bigint;
  v_note text;
  v_count integer := 0;
BEGIN
  IF coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    nullif(current_setting('role', true), '')
  ) <> 'service_role' THEN
    RAISE EXCEPTION 'Akses fungsi ditolak.' USING ERRCODE = '42501';
  END IF;
  IF p_bulan NOT BETWEEN 1 AND 12 OR p_tahun NOT BETWEEN 2000 AND 2100 OR jsonb_typeof(p_rows) <> 'array' THEN
    RAISE EXCEPTION 'Periode atau daftar tarif tidak valid.' USING ERRCODE = '22023';
  END IF;

  FOR v_row IN SELECT value FROM jsonb_array_elements(p_rows)
  LOOP
    v_student := (v_row->>'siswa_id')::uuid;
    v_note := nullif(left(trim(coalesce(v_row->>'catatan', '')), 500), '');
    IF NOT EXISTS (SELECT 1 FROM public.siswa WHERE id = v_student) THEN
      RAISE EXCEPTION 'Siswa % tidak ditemukan.', v_student USING ERRCODE = '22023';
    END IF;

    IF v_row->'nominal' IS NULL OR v_row->'nominal' = 'null'::jsonb OR trim(coalesce(v_row->>'nominal', '')) = '' THEN
      IF EXISTS (SELECT 1 FROM public.spp WHERE siswa_id = v_student AND bulan = p_bulan AND tahun = p_tahun) THEN
        RAISE EXCEPTION 'Tarif siswa % tidak dapat dikosongkan karena tagihan periode ini sudah dibuat. Gunakan tarif nol untuk menandai tidak ada tarif baru; tagihan lama tetap dipertahankan.', v_student USING ERRCODE = '22023';
      END IF;
      DELETE FROM public.finance_student_tariffs WHERE siswa_id = v_student AND bulan = p_bulan AND tahun = p_tahun;
    ELSE
      v_amount := (v_row->>'nominal')::bigint;
      IF v_amount < 0 OR v_amount > 2147483647 THEN
        RAISE EXCEPTION 'Tarif harus berada pada rentang 0 sampai 2.147.483.647.' USING ERRCODE = '22023';
      END IF;
      INSERT INTO public.finance_student_tariffs (siswa_id, bulan, tahun, nominal, catatan, created_by, updated_by, created_at, updated_at)
      VALUES (v_student, p_bulan, p_tahun, v_amount, v_note, p_actor, p_actor, now(), now())
      ON CONFLICT (siswa_id, bulan, tahun) DO UPDATE
        SET nominal = EXCLUDED.nominal, catatan = EXCLUDED.catatan,
            updated_by = p_actor, updated_at = now();
    END IF;
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.finance_save_student_tariffs(integer, integer, jsonb, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finance_save_student_tariffs(integer, integer, jsonb, uuid) TO service_role;
COMMENT ON FUNCTION public.finance_save_student_tariffs IS 'Atomically saves or clears per-period student tariffs; refuses clearing tariffs once an SPP bill exists.';
