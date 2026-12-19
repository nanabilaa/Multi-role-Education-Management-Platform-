-- CBS student master import (Excel KEUANGAN BARU.xlsx)
-- Additive only. BACK UP Supabase before running. Does not delete students or auth users.

ALTER TABLE public.siswa
  ADD COLUMN IF NOT EXISTS kode_siswa text,
  ADD COLUMN IF NOT EXISTS biaya_bimbel_awal bigint,
  ADD COLUMN IF NOT EXISTS tanggal_bergabung date,
  ADD COLUMN IF NOT EXISTS keterangan text;

ALTER TABLE public.siswa
  ALTER COLUMN jenis_kelas DROP NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.siswa
    WHERE kode_siswa IS NOT NULL
    GROUP BY kode_siswa HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Migrasi dihentikan: ditemukan kode_siswa duplikat yang sudah ada. Audit terlebih dahulu.';
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_siswa_kode_siswa
  ON public.siswa (kode_siswa)
  WHERE kode_siswa IS NOT NULL;

COMMENT ON COLUMN public.siswa.kode_siswa IS 'ID bisnis siswa CBS dari buku induk, misalnya S001; UUID id tetap menjadi primary key internal.';
COMMENT ON COLUMN public.siswa.biaya_bimbel_awal IS 'Biaya bimbel awal dari buku induk Excel; hanya referensi, bukan sumber tagihan periode.';

CREATE OR REPLACE FUNCTION public.finance_import_student_master(
  p_students jsonb,
  p_tariffs jsonb,
  p_actor uuid
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student jsonb;
  v_tariff jsonb;
  v_student_id uuid;
  v_students_count integer := 0;
  v_tariffs_count integer := 0;
  v_code text;
  v_name text;
  v_class text;
  v_kind text;
  v_active boolean;
  v_fee bigint;
  v_month integer;
  v_year integer;
  v_amount bigint;
  v_joined date;
  v_note text;
BEGIN
  IF coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    nullif(current_setting('role', true), '')
  ) <> 'service_role' THEN
    RAISE EXCEPTION 'Akses fungsi ditolak.' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_students) <> 'array' OR jsonb_array_length(p_students) <> 135 THEN
    RAISE EXCEPTION 'Import buku induk harus berisi tepat 135 siswa.' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(p_tariffs) <> 'array' OR jsonb_array_length(p_tariffs) > 10000 THEN
    RAISE EXCEPTION 'Daftar tarif tidak valid.' USING ERRCODE = '22023';
  END IF;
  IF (SELECT count(DISTINCT value->>'kode_siswa') FROM jsonb_array_elements(p_students)) <> 135 THEN
    RAISE EXCEPTION 'Ditemukan ID siswa kosong atau duplikat pada file import.' USING ERRCODE = '22023';
  END IF;

  FOR v_student IN SELECT value FROM jsonb_array_elements(p_students)
  LOOP
    v_code := upper(trim(coalesce(v_student->>'kode_siswa', '')));
    v_name := trim(coalesce(v_student->>'nama', ''));
    v_class := trim(coalesce(v_student->>'kelas', ''));
    v_kind := nullif(trim(coalesce(v_student->>'jenis_kelas', '')), '');
    v_active := coalesce((v_student->>'aktif')::boolean, false);
    v_fee := nullif(v_student->>'biaya_bimbel_awal', '')::bigint;
    v_joined := nullif(v_student->>'tanggal_bergabung', '')::date;
    v_note := nullif(trim(coalesce(v_student->>'keterangan', '')), '');

    IF v_code !~ '^[A-Z0-9-]{2,30}$' OR v_name = '' OR v_class = '' THEN
      RAISE EXCEPTION 'Data siswa tidak valid pada ID %.', v_code USING ERRCODE = '22023';
    END IF;
    IF v_kind IS NOT NULL AND v_kind NOT IN ('Reguler', 'UTBK', 'Intensif') THEN
      RAISE EXCEPTION 'Jenis kelas untuk siswa % harus kosong, Reguler, UTBK, atau Intensif.', v_code USING ERRCODE = '22023';
    END IF;
    IF v_fee IS NOT NULL AND v_fee < 0 THEN
      RAISE EXCEPTION 'Biaya referensi tidak boleh negatif untuk %.', v_code USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.siswa (
      kode_siswa, nama, kelas, jenis_kelas, aktif,
      biaya_bimbel_awal, tanggal_bergabung, keterangan, updated_at
    ) VALUES (
      v_code, v_name, v_class, v_kind, v_active,
      v_fee, v_joined, v_note, now()
    )
    ON CONFLICT (kode_siswa) WHERE kode_siswa IS NOT NULL
    DO UPDATE SET
      nama = EXCLUDED.nama,
      kelas = EXCLUDED.kelas,
      jenis_kelas = coalesce(EXCLUDED.jenis_kelas, public.siswa.jenis_kelas),
      aktif = EXCLUDED.aktif,
      biaya_bimbel_awal = EXCLUDED.biaya_bimbel_awal,
      tanggal_bergabung = coalesce(EXCLUDED.tanggal_bergabung, public.siswa.tanggal_bergabung),
      keterangan = coalesce(EXCLUDED.keterangan, public.siswa.keterangan),
      updated_at = now()
    RETURNING id INTO v_student_id;
    v_students_count := v_students_count + 1;
  END LOOP;

  FOR v_tariff IN SELECT value FROM jsonb_array_elements(p_tariffs)
  LOOP
    v_code := upper(trim(coalesce(v_tariff->>'kode_siswa', '')));
    v_month := (v_tariff->>'bulan')::integer;
    v_year := (v_tariff->>'tahun')::integer;
    v_amount := (v_tariff->>'nominal')::bigint;
    IF v_month NOT BETWEEN 1 AND 12 OR v_year NOT BETWEEN 2000 AND 2200 OR v_amount < 0 THEN
      RAISE EXCEPTION 'Tarif tidak valid untuk % pada %/%', v_code, v_month, v_year USING ERRCODE = '22023';
    END IF;
    SELECT id INTO v_student_id FROM public.siswa WHERE kode_siswa = v_code;
    IF v_student_id IS NULL THEN
      RAISE EXCEPTION 'ID siswa % pada daftar tarif tidak ditemukan pada daftar siswa.', v_code USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.finance_student_tariffs (
      siswa_id, bulan, tahun, nominal, catatan, created_by, updated_by, created_at, updated_at
    ) VALUES (
      v_student_id, v_month, v_year, v_amount, 'Import dari KEUANGAN BARU.xlsx', p_actor, p_actor, now(), now()
    )
    ON CONFLICT (siswa_id, bulan, tahun)
    DO UPDATE SET nominal = EXCLUDED.nominal, catatan = EXCLUDED.catatan,
      updated_by = p_actor, updated_at = now();
    v_tariffs_count := v_tariffs_count + 1;
  END LOOP;

  INSERT INTO public.cbs_audit_logs (actor_id, action, target_table, target_id, detail, created_at)
  VALUES (p_actor, 'finance.student_master.imported', 'siswa', 'KEUANGAN-BARU-135',
    format('Import/upsert %s siswa dan %s tarif per periode. Status aktif/nonaktif dipertahankan.', v_students_count, v_tariffs_count), now());

  RETURN jsonb_build_object('students_processed', v_students_count, 'tariffs_processed', v_tariffs_count);
END;
$$;

REVOKE ALL ON FUNCTION public.finance_import_student_master(jsonb, jsonb, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finance_import_student_master(jsonb, jsonb, uuid) TO service_role;
COMMENT ON FUNCTION public.finance_import_student_master IS 'Atomic import/upsert of CBS student master and per-period tariffs from approved workbook; preserves internal UUIDs and parent links on re-import.';

-- Read-only verification query after import (run separately in SQL Editor):
-- SELECT count(*) AS total_siswa,
--        count(*) FILTER (WHERE aktif IS TRUE) AS aktif,
--        count(*) FILTER (WHERE aktif IS FALSE) AS nonaktif,
--        count(DISTINCT kode_siswa) AS kode_unik,
--        min(kode_siswa) AS kode_awal,
--        max(kode_siswa) AS kode_akhir
-- FROM public.siswa WHERE kode_siswa BETWEEN 'S001' AND 'S135';
-- SELECT count(*) AS total_tarif, count(*) FILTER (WHERE nominal = 0) AS tarif_nol
-- FROM public.finance_student_tariffs t JOIN public.siswa s ON s.id = t.siswa_id
-- WHERE s.kode_siswa BETWEEN 'S001' AND 'S135';
