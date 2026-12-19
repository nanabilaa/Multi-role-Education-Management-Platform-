
export type UserRole = 'admin' | 'superadmin' | 'tentor' | 'ortu' | 'siswa'

export interface Profile {
  id: string
  full_name: string
  role: UserRole
  phone?: string
  avatar_url?: string
  created_at: string
}

export interface Siswa {
  id: string
  kode_siswa?: string | null
  nama: string
  kelas: string
  sekolah?: string
  tanggal_lahir?: string
  tanggal_bergabung?: string | null
  biaya_bimbel_awal?: number | null
  jenis_kelas?: 'Reguler' | 'UTBK' | 'Intensif' | null
  keterangan?: string | null
  alamat?: string
  ortu_id?: string
  aktif: boolean
  created_at: string
  ortu?: Profile
}

export interface Sesi {
  id: string
  tentor_id: string
  tanggal: string
  jam_mulai: string
  durasi: 60 | 70 | 90
  mapel: string
  status: 'terjadwal' | 'berlangsung' | 'selesai' | 'dibatalkan'
  created_at: string
  tentor?: Profile
  sesi_siswa?: SesiSiswa[]
  jurnal?: Jurnal
}

export interface SesiSiswa {
  id: string
  sesi_id: string
  siswa_id: string
  hadir: boolean | null
  siswa?: Siswa
}

export interface Jurnal {
  id: string
  sesi_id: string
  materi: string
  catatan?: string
  foto_url?: string
  foto_validasi_url?: string
  foto_validasi_path?: string
  submitted_at: string
}

export interface JurnalSiswa {
  id: string
  sesi_siswa_id: string
  jurnal_id: string
  soal_tugas_url?: string
  soal_tugas_path?: string
  catatan?: string
  created_at: string
  updated_at: string
  sesi_siswa?: SesiSiswa
}

export interface PerkembanganPenilaian {
  id: string
  siswa_id: string
  tentor_id: string
  mapel: string | null
  periode_mulai: string
  periode_selesai: string
  catatan_umum: string | null
  kekuatan: string | null
  perlu_ditingkatkan: string | null
  rekomendasi: string | null
  status: 'draft' | 'published'
  submitted_at: string | null
  published_at: string | null
  created_at: string
  updated_at: string
}

export interface PerkembanganIndikator {
  id: string
  penilaian_id: string
  kode_indikator: string
  nama_indikator: string
  skor: 1 | 2 | 3 | 4
  catatan: string | null
  created_at: string
}

export interface Spp {
  id: string
  siswa_id: string
  bulan: number
  tahun: number
  nominal: number
  status: 'lunas' | 'belum'
  tanggal_bayar?: string
  keterangan?: string
  created_at: string
  siswa?: Siswa
}

export interface DashboardStats {
  total_siswa: number
  sesi_hari_ini: number
  spp_lunas: number
  spp_belum: number
  jurnal_hari_ini: number
  jurnal_pending: number
}

export interface Tentor {
  id: string
  full_name: string
}

export interface Transaksi {
  id?: string
  jenis: 'pemasukan' | 'pengeluaran'
  kategori: string
  nominal: number
  tanggal: string
  deskripsi?: string
  siswa_id?: string
  tentor_id?: string
  siswa?: Siswa
  tentor?: Tentor
}

export interface DanaForm {
  jenis: 'pemasukan' | 'pengeluaran' | ''
  kategori: string
  nominal: number
  siswa_id: string
  tentor_id: string
  deskripsi: string
  tanggal: string
}
