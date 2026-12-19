# CBS Finance Milestone 5 — Import Riwayat Pembayaran

## Isi sumber yang diperiksa
- Sheet `Pembayaran` berisi tepat 144 transaksi nonkosong.
- Total nominal: Rp49.557.000.
- Metode sumber: 51 Cash (termasuk variasi kapitalisasi) dan 93 Transfer.
- Periode yang muncul: September 2026 (1), Oktober 2026 (4), November 2026 (94), Desember 2026 (45).
- ID transaksi sumber TRX-0001 s.d. TRX-0144 unik; variasi huruf kecil pada kode siswa dinormalisasi ke huruf besar.
- Ada 1 keterangan nonkosong: TRX-0083 `bln des`.
- Tidak ditemukan kolom/penanda pembatalan pada sheet sumber. Semua baris diimpor sebagai `posted`; jangan mengarang status void.

## Penting sebelum import
1. Backup Supabase.
2. Pastikan migrasi Finance Milestone 2, 3, dan 4 sudah dijalankan.
3. Pastikan tagihan SPP siswa-periode sudah ada untuk semua transaksi pada September–Desember 2026. Fungsi import sengaja berhenti dan rollback seluruh batch jika satu tagihan tidak ditemukan.
4. Jalankan `scripts/migration_finance_historical_payments.sql` di Supabase SQL Editor.
5. Deploy source, buka Finance → Import Pembayaran, pilih `KEUANGAN BARU.xlsx`, periksa preview, lalu jalankan import.

## Keamanan dan akuntansi
- Setiap baris sumber dibuat menjadi satu baris `transaksi_dana` dengan `kategori='spp'` dan `spp_id` terhubung ke tagihan siswa/periode.
- Import menggunakan nomor sumber TRX sebagai idempotency key. Import ulang melewati baris yang sudah sukses, bukan menggandakannya.
- Pembayaran SPP berada di buku kas umum sebagai kategori SPP, bukan pemasukan umum/custom; dashboard harus mengecualikan atau memisahkan kategori SPP agar tidak dihitung dua kali.
- Transfer memerlukan rekening tujuan; Cash tidak membawa rekening tujuan. Kapitalisasi nama bank diseragamkan menjadi BRI, Mandiri, BankJateng.
- Fungsi tidak menghapus transaksi lama. Batch berjalan dalam satu transaksi database: jika ada error, seluruh batch rollback.

## Catatan rekonsiliasi
Workbook tidak menyimpan nomor rekening detail, bukti transfer, user pencatat, atau status void. Data tersebut tidak dapat dipulihkan dari sumber. Sistem tidak dapat mengasumsikan bahwa semua pembayaran sudah memiliki tagihan SPP di database; generate bill terlebih dahulu sesuai periode yang dibutuhkan. Nilai lebih bayar tetap dicatat sebagai transaksi dan status tagihan dihitung lunas berdasarkan total bayar, sesuai perilaku workbook.

## Verifikasi setelah import
```sql
SELECT count(*) AS jumlah_import, sum(td.nominal) AS total_import
FROM public.finance_payment_import_log l
JOIN public.transaksi_dana td ON td.id=l.transaction_id;

SELECT s.kode_siswa, sp.bulan, sp.tahun, sp.nominal AS tagihan, sp.dibayar, sp.status
FROM public.spp sp JOIN public.siswa s ON s.id=sp.siswa_id
WHERE (sp.tahun=2026 AND sp.bulan BETWEEN 9 AND 12)
ORDER BY s.kode_siswa, sp.bulan;
```
