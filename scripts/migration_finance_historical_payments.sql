-- CBS Finance Milestone 5: idempotent historical SPP payment import.
-- Run after Milestone 2, 3, and 4 migrations AND after bills for Sep-Dec 2026 exist.
-- Additive only. No existing transaction is deleted or silently overwritten.

CREATE TABLE IF NOT EXISTS public.finance_payment_import_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_ref text NOT NULL UNIQUE,
  transaction_id uuid NOT NULL UNIQUE REFERENCES public.transaksi_dana(id) ON DELETE RESTRICT,
  imported_at timestamptz NOT NULL DEFAULT now(),
  imported_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  source_name text NOT NULL DEFAULT 'KEUANGAN BARU.xlsx'
);
ALTER TABLE public.finance_payment_import_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS finance_payment_import_log_read ON public.finance_payment_import_log;
CREATE POLICY finance_payment_import_log_read ON public.finance_payment_import_log
 FOR SELECT TO authenticated USING (
   EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id=auth.uid() AND ur.role='finance')
   OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role IN ('admin','superadmin'))
 );

CREATE OR REPLACE FUNCTION public.finance_import_historical_spp_payments(p_rows jsonb, p_actor uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; v_code text; v_student uuid; v_spp public.spp%ROWTYPE; v_ref text;
 v_amount bigint; v_date date; v_method text; v_bank text; v_month int; v_year int;
 v_transaction uuid; v_created int:=0; v_skipped int:=0; v_missing int:=0;
 v_missing_items jsonb := '[]'::jsonb;
BEGIN
 IF coalesce(
   nullif(current_setting('request.jwt.claim.role', true), ''),
   nullif(current_setting('role', true), '')
 ) <> 'service_role' THEN
   RAISE EXCEPTION 'Akses fungsi ditolak.' USING ERRCODE='42501';
 END IF;
 IF jsonb_typeof(p_rows)<>'array' OR jsonb_array_length(p_rows)>1000 THEN
   RAISE EXCEPTION 'Payload import harus berupa array maksimal 1000 baris.' USING ERRCODE='22023';
 END IF;
 FOR r IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
   v_ref:=trim(coalesce(r->>'source_ref',''));
   IF v_ref='' OR v_ref !~ '^TRX-[0-9]{4,}$' THEN RAISE EXCEPTION 'Nomor transaksi sumber tidak valid: %',v_ref USING ERRCODE='22023'; END IF;
   IF EXISTS(SELECT 1 FROM public.finance_payment_import_log WHERE source_ref=v_ref) THEN v_skipped:=v_skipped+1; CONTINUE; END IF;
   v_code:=upper(trim(coalesce(r->>'kode_siswa','')));
   SELECT id INTO v_student FROM public.siswa WHERE upper(kode_siswa)=v_code;
   IF v_student IS NULL THEN RAISE EXCEPTION 'Siswa % tidak ditemukan (sumber %).',v_code,v_ref USING ERRCODE='P0002'; END IF;
   v_month:=(r->>'bulan')::int; v_year:=(r->>'tahun')::int; v_amount:=(r->>'nominal')::bigint;
   v_date:=(r->>'tanggal')::date; v_method:=CASE lower(trim(r->>'metode_pembayaran')) WHEN 'cash' THEN 'Cash' WHEN 'transfer' THEN 'Transfer' ELSE NULL END;
   v_bank:=nullif(trim(coalesce(r->>'bank_tujuan','')),'');
   IF v_month NOT BETWEEN 1 AND 12 OR v_year NOT BETWEEN 2000 AND 2100 OR v_amount<=0 OR v_date IS NULL OR v_method IS NULL THEN
     RAISE EXCEPTION 'Data pembayaran tidak valid pada %.',v_ref USING ERRCODE='22023';
   END IF;
   IF v_method='Transfer' AND v_bank IS NULL THEN RAISE EXCEPTION 'Bank tujuan kosong untuk transaksi %.',v_ref USING ERRCODE='22023'; END IF;
   SELECT * INTO v_spp FROM public.spp WHERE siswa_id=v_student AND bulan=v_month AND tahun=v_year FOR UPDATE;
   IF NOT FOUND THEN
     v_missing := v_missing + 1;
     v_missing_items := v_missing_items || jsonb_build_array(format('%s (%s %s/%s)', v_ref, v_code, lpad(v_month::text, 2, '0'), v_year));
     CONTINUE;
   END IF;
   v_transaction:=gen_random_uuid();
   INSERT INTO public.transaksi_dana(id,jenis,kategori,sub_kategori,nominal,tanggal,deskripsi,siswa_id,spp_id,created_by,updated_by,created_at,updated_at,metode_pembayaran,bank_tujuan,reference_no,penerima,status_transaksi)
   VALUES(v_transaction,'pemasukan','spp','Import historis SPP',v_amount,v_date,
     concat('Import Excel ',v_ref,' - ',v_code,' - ',lpad(v_month::text,2,'0'),'/',v_year,
       CASE WHEN nullif(trim(coalesce(r->>'catatan','')),'') IS NOT NULL THEN ' - '||trim(r->>'catatan') ELSE '' END),
     v_student,v_spp.id,p_actor,p_actor,now(),now(),v_method,CASE WHEN v_method='Transfer' THEN v_bank ELSE NULL END,
     'EXCEL:'||v_ref,(SELECT nama FROM public.siswa WHERE id=v_student),'posted');
   INSERT INTO public.finance_payment_import_log(source_ref,transaction_id,imported_by) VALUES(v_ref,v_transaction,p_actor);
   UPDATE public.spp SET
     dibayar=greatest(coalesce(dibayar,0),coalesce(jumlah_bayar,0))+v_amount,
     jumlah_bayar=greatest(coalesce(dibayar,0),coalesce(jumlah_bayar,0))+v_amount,
     status=CASE WHEN greatest(coalesce(dibayar,0),coalesce(jumlah_bayar,0))+v_amount>=nominal THEN 'lunas' ELSE 'belum' END,
     tanggal_bayar=(SELECT max(tanggal) FROM public.transaksi_dana WHERE spp_id=v_spp.id AND kategori='spp' AND jenis='pemasukan' AND status_transaksi='posted'),
     updated_by=p_actor
   WHERE id=v_spp.id;
   v_created:=v_created+1;
 END LOOP;
 INSERT INTO public.cbs_audit_logs(actor_id,action,target_table,target_id,detail,created_at)
 VALUES(p_actor,'finance.spp_payments.imported','transaksi_dana','KEUANGAN-BARU-144',
   format('Import historis SPP: baru=%s; dilewati_duplikat=%s; belum_ada_tagihan=%s.',v_created,v_skipped,v_missing),now());
 RETURN jsonb_build_object(
   'created', v_created,
   'skipped_existing', v_skipped,
   'missing_bills', v_missing,
   'missing_items', v_missing_items,
   'source_rows', jsonb_array_length(p_rows)
 );
END; $$;
REVOKE ALL ON FUNCTION public.finance_import_historical_spp_payments(jsonb,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finance_import_historical_spp_payments(jsonb,uuid) TO service_role;
COMMENT ON FUNCTION public.finance_import_historical_spp_payments IS 'Idempotent historical payment import; maps source TRX IDs to student-period SPP and writes one cash ledger row per payment.';
