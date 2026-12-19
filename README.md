

````bash
cat <<'EOF' > README.md
# Multi-role Education Management Platform

This is a [Next.js](https://nextjs.org) project for a multi-role education management platform. This application is built to support tutoring management, including student data, tutoring sessions, learning journals, SPP/payment records, financial transactions, tutor honor, and role-based dashboards.

## Getting Started

First, install the dependencies:

```bash
npm install
````

Create `.env.local` file in the root project:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
```

Then, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Tech Stack

This project uses:

* Next.js 14 App Router
* TypeScript
* Tailwind CSS
* Supabase Auth
* Supabase Database
* Supabase Storage

## Main Features

* Multi-role login system
* Admin dashboard
* Tutor dashboard
* Parent dashboard
* Superadmin dashboard
* Student management
* Tutoring session management
* Learning journal management
* SPP/payment management
* Financial transaction records
* Tutor honor management
* Journal validation photo upload
* Backup and reset planning for operational data

## User Roles

### Superadmin

Superadmin manages admins, users, audit logs, and operational backup/reset features.

### Admin

Admin manages students, tutoring sessions, learning journals, SPP payments, financial transactions, and tutor honor data.

### Tutor

Tutor can create tutoring sessions, view schedules, submit learning journals, upload validation photos, and check honor data.

### Parent

Parent can view student schedules, learning journals, SPP bills, and profile information.

## Project Structure

```bash
app/
components/
lib/
public/
```

## Environment Variables

This project uses Supabase, so the following environment variables are required:

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
```

Do not upload `.env.local` or `.env` to GitHub.

## Git Ignore

Make sure these files and folders are included in `.gitignore`:

```bash
.env.local
.env
node_modules
.next
```

## Development Notes

You can start editing the project by modifying files inside the `app/` directory. The page auto-updates as you edit the file.

This project uses the Next.js App Router structure and separates dashboard pages by user role.

## Deploy on Vercel

The easiest way to deploy this Next.js app is using the [Vercel Platform](https://vercel.com).

Before deploying, add the required Supabase environment variables in your Vercel project settings.

## Status

This project is currently in MVP development.
EOF

````

```bash
git add README.md
git commit -m "Update README documentation"
git push
````


## Pengembangan Finance dan Multi-role

CBS kini menyiapkan role Finance dengan aturan berikut:

- Superadmin tetap eksklusif dan tidak dapat digabung dengan role lain.
- Akun non-Superadmin dapat memiliki beberapa role melalui menu Superadmin > Users.
- Pengguna dapat berpindah dashboard melalui Role Switcher.
- Admin mengelola katalog paket dan harga master melalui menu Admin > Master Paket.
- Form faktur Admin dapat mengambil nama dan harga dari Master Paket. Harga yang tersimpan pada faktur tetap menjadi snapshot transaksi.
- Finance membaca transaksi aktual, menetapkan target pendapatan, mengubah harga hanya pada simulasi, menghitung target siswa, dan menyimpan skenario rekomendasi.

### Migrasi database

Sebelum menggunakan fitur baru, jalankan file `scripts/migration_finance_multi_role.sql` melalui Supabase SQL Editor. File ini memperluas role `user_roles`, menjaga eksklusivitas Superadmin, dan membuat tabel master paket, target, serta skenario Finance.

Finance dan Admin menggunakan endpoint server yang memverifikasi sesi serta role aktif. Pastikan variabel server `SUPABASE_SECRET_KEY` atau `SUPABASE_SERVICE_ROLE_KEY` tersedia. Jangan menambahkan prefix `NEXT_PUBLIC_` pada secret tersebut.


Untuk akun dengan kombinasi Admin dan Finance, pertahankan `Admin` sebagai Role utama profil, lalu tambahkan `Finance` melalui pengaturan role akun. Role utama tetap menjadi dasar kompatibilitas untuk sejumlah kebijakan akses lama. Sistem akan menyertakan role utama tersebut saat menyimpan daftar multi-role.


## Interactive Learning Games

Fitur upload game HTML untuk tentor, portal permainan untuk akun siswa, dan leaderboard tersedia setelah menjalankan `scripts/migration_learning_games.sql`. Panduan integrasi HTML ada di `docs/LEARNING-GAMES-INTEGRATION.md`.

## Finance Milestone 3 — Tarif per Siswa & Generate Tagihan

Setelah Finance Milestone 2, jalankan `scripts/migration_finance_student_tariffs.sql` di Supabase SQL Editor setelah backup database. Migrasi menambah tarif per siswa/per bulan/tahun dan fungsi generate SPP yang idempotent. Jika migrasi berhenti karena duplikasi SPP untuk siswa/periode, audit duplikasi terlebih dahulu; migrasi tidak menghapus data. Setelah migration sukses, buka **Finance → Tarif & Generate Tagihan**.
