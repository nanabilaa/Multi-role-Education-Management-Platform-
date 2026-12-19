# Catatan Pemulihan CBS System

## Isi paket

Paket ini dibuat dari backup `cbs-system-backuup(1).zip` yang diunggah. Semua file aplikasi, halaman, komponen, library, aset publik, skrip, konfigurasi, dan lockfile sumber dipertahankan.

Perbaikan yang diterapkan:

1. `app/(dashboard)/admin/layout.tsx`
   - Validasi role sekarang konsisten dengan middleware.
   - `profiles.role` menjadi fallback hanya saat `user_roles` tidak menghasilkan role yang didukung.
   - Kegagalan query role ditangani secara eksplisit.
   - Pengguna tanpa role admin diarahkan ke `/unauthorized`, bukan `/login`, untuk menghindari redirect loop.

2. `components/ui/Avatar.tsx`
   - Komponen Avatar dipulihkan dengan API `src`, `alt`, `size`, dan `className`.
   - Ekspor `getInitials` dipertahankan.

3. `app/unauthorized/page.tsx`
   - Halaman tujuan untuk penolakan akses middleware ditambahkan.

4. Fitur reset password akun orang tua
   - `app/(dashboard)/admin/akun-orang-tua/page.tsx`
   - `components/admin/ParentPasswordManager.tsx`
   - `app/api/admin/parents/[userId]/reset-password/route.ts`
   - Link menu ditambahkan ke `components/admin/Sidebar.tsx`.
   - Endpoint memverifikasi sesi dan role admin di server, memastikan target memiliki `profiles.role = 'ortu'`, lalu memperbarui password menggunakan Supabase Admin API.
   - Password sementara dibuat secara acak, hanya dikembalikan sekali kepada admin, dan tidak disimpan ke database aplikasi.
   - Tidak ada perubahan pada UUID, `profiles`, atau `siswa.ortu_id`.

## Mengapa beberapa folder tidak disertakan

Folder `node_modules`, `.next`, dan `.git` tidak disertakan karena merupakan dependency terpasang, cache build, dan metadata Git; semuanya dapat dibuat ulang atau dikelola terpisah. File `.env.local` sengaja tidak disertakan karena berisi kredensial/secret. Template nama variabel tersedia di `.env.example`.

Tidak ada file halaman aplikasi atau komponen sumber yang sengaja dihapus dari backup.

## Cara menjalankan

1. Ekstrak ZIP ke folder baru.
2. Salin `.env.example` menjadi `.env.local`.
3. Isi `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Isi `SUPABASE_SECRET_KEY` (atau `SUPABASE_SERVICE_ROLE_KEY`) untuk mengaktifkan reset password. Kunci ini hanya boleh ada di server dan jangan pernah diberi prefix `NEXT_PUBLIC_`.
5. Jalankan:
   ```bash
   npm ci
   npx tsc --noEmit
   npm run build
   npm run dev
   ```

## Verifikasi yang masih harus dilakukan pada lingkungan pemilik project

- Uji login dengan akun admin yang benar-benar memiliki role `admin`.
- Pastikan konfigurasi RLS mengizinkan admin membaca data role dan daftar profil sesuai kebijakan project.
- Uji reset password pada akun orang tua dummy terlebih dahulu.
- Pastikan admin menyampaikan password sementara melalui kanal privat dan aman.
- Uji semua role CBS (superadmin, admin, tentor, ortu, siswa) sebelum deployment.

Pemeriksaan ini belum menjalankan build terhadap Supabase milik pemilik project dan tidak mengubah project Production.


## Penambahan Finance dan Multi-role

Paket pengembangan ini menambahkan:

1. Role `finance` pada middleware, login, pemilih role, dan perpindahan role.
2. Aturan Superadmin eksklusif pada aplikasi dan migration database.
3. Pengelolaan role tambahan melalui API Superadmin yang memverifikasi sesi dan target akun.
4. Menu Admin > Master Paket untuk menambah, mengubah, dan menonaktifkan paket serta harga resmi.
5. Pilihan Master Paket pada form item faktur Admin. Harga yang dipilih tersalin ke item faktur sebagai nilai transaksi.
6. Dashboard Finance yang membaca transaksi aktual Admin, menghitung arus kas, menetapkan target bulanan, menyimulasikan harga dan jumlah siswa, serta menyimpan rekomendasi.
7. Tabel database `finance_packages`, `finance_targets`, `finance_scenarios`, dan `finance_scenario_items`.

### Langkah aktivasi

1. Salin `.env.example` menjadi `.env.local` dan isi kredensial Supabase milik project.
2. Pastikan `SUPABASE_SECRET_KEY` atau `SUPABASE_SERVICE_ROLE_KEY` tersedia hanya di server.
3. Jalankan `scripts/migration_finance_multi_role.sql` melalui Supabase SQL Editor.
4. Jalankan `npm ci`, `npx tsc --noEmit`, lalu `npm run build`.
5. Login sebagai Superadmin, buka menu Users, lalu tambahkan role Finance pada akun yang dituju.
6. Login sebagai Admin dan isi Master Paket. Finance akan membaca paket aktif secara otomatis.

### Hasil verifikasi pada lingkungan pengembangan

- `npx tsc --noEmit --incremental false` berhasil.
- Production build belum dapat diverifikasi di lingkungan ini karena paket native SWC untuk Linux tidak tersedia di arsip dependency dan proses build mencoba mengunduhnya dari npm registry. Jalankan build pada komputer/server project dengan dependency Next.js Linux yang lengkap.
- Migration SQL tetap harus dijalankan pada database Supabase sebelum fitur baru dipakai.
