-- READ-ONLY: run after the student import. No data is modified.
SELECT
  count(*) AS total_siswa_import,
  count(*) FILTER (WHERE aktif IS TRUE) AS siswa_aktif,
  count(*) FILTER (WHERE aktif IS FALSE) AS siswa_nonaktif,
  count(DISTINCT kode_siswa) AS kode_siswa_unik,
  min(kode_siswa) AS kode_terkecil,
  max(kode_siswa) AS kode_terbesar
FROM public.siswa
WHERE kode_siswa ~ '^S[0-9]{3}$';

SELECT
  count(*) AS total_tarif_import,
  count(*) FILTER (WHERE t.nominal = 0) AS tarif_nol,
  count(DISTINCT (t.siswa_id, t.tahun, t.bulan)) AS pasangan_siswa_periode
FROM public.finance_student_tariffs t
JOIN public.siswa s ON s.id = t.siswa_id
WHERE s.kode_siswa ~ '^S[0-9]{3}$';

SELECT kode_siswa, nama, kelas, jenis_kelas, aktif, biaya_bimbel_awal
FROM public.siswa
WHERE kode_siswa BETWEEN 'S001' AND 'S135'
ORDER BY kode_siswa;
