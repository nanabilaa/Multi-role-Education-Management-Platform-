# CBS Finance — Full Access

## Keputusan hak akses

Role `finance` memiliki akses penuh pada operasi keuangan: pencatatan pemasukan/pengeluaran, pemantauan tagihan, tarif per periode, rekening pembayaran, laporan, target, dan simulasi. Finance tidak memperoleh hak untuk mengelola akun/role pengguna, konfigurasi keamanan, data akademik tentor, atau modul Learning Games.

Semua endpoint Finance wajib memverifikasi sesi melalui `getRoleContext()`, memastikan `roles` memuat `finance`, dan memastikan `activeRole === 'finance'`. Endpoint yang memakai Supabase service role hanya boleh dipanggil setelah pemeriksaan ini di server.

## Acuan workbook KEUANGAN BARU.xlsx

| Sheet | Modul CBS |
|---|---|
| Petunjuk | Pusat bantuan Finance |
| Data Siswa | Referensi siswa dan status aktif |
| Pembayaran | Buku transaksi pemasukan |
| Status Pembayaran | Monitoring kewajiban dan pelunasan |
| Rekap Keuangan | Dashboard periode |
| Riwayat Pembayaran | Riwayat per siswa |
| Pengeluaran | Buku transaksi pengeluaran |
| Dashboard Keuangan | Dashboard bulanan |
| Rekap Tahunan | Laporan tahunan |
| Pengaturan | Metode, bank, periode, kategori |
| Tagihan Per Periode | Tarif siswa per bulan/tahun |

## Milestone implementasi pertama

- Menambahkan navigasi Finance dan halaman buku transaksi.
- Menyediakan pencatatan pemasukan/pengeluaran dengan metode Cash/Transfer, bank, penerima/sumber, referensi, dan keterangan.
- Mendukung koreksi transaksi aktif dan pembatalan secara soft-void; tidak menghapus catatan transaksi secara fisik.
- Mencatat aktivitas create/update/void ke `cbs_audit_logs`.
- Menyediakan migration additive untuk metadata transaksi, kategori pengeluaran, dan tarif bulanan siswa.

## Aturan data

- `transaksi_dana` tetap menjadi ledger pemasukan/pengeluaran yang sudah digunakan aplikasi.
- `finance_student_rates` menyimpan nominal tagihan per siswa per bulan/tahun; perubahan tarif periode berikutnya tidak menimpa periode sebelumnya.
- `spp` tetap menjadi sumber kewajiban/tagihan. Pencatatan pembayaran SPP perlu dialokasikan ke `spp_id` secara atomik agar cicilan, saldo tagihan, dan buku kas konsisten.
- Invoice keluarga dan detail invoice tetap menggunakan `family_invoices` serta `family_invoice_items`.
- Tidak mengubah atau menonaktifkan RLS. Tidak menghapus data lama.

## Sebelum deploy

1. Backup database Supabase.
2. Jalankan `scripts/migration_finance_full_access.sql` di SQL Editor.
3. Build dan uji Finance dengan akun role `finance`.
4. Uji akses langsung endpoint sebagai role selain Finance; harus menerima HTTP 403.
5. Uji pembatalan transaksi; baris harus tetap ada dengan `status_transaksi = 'void'`.
6. Uji dashboard dengan transaksi legacy yang kolom metadata-nya masih NULL.

## Belum termasuk milestone pertama

Pembayaran SPP yang dialokasikan ke tagihan/cicilan, generator tagihan bulanan, rekonsiliasi bank, upload bukti pembayaran, dan export laporan. Fitur tersebut memerlukan alur transaksi database atomik dan pengujian relasi invoice/SPP sebelum digunakan untuk data produksi.
