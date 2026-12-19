export type BeritaAcaraSiswa = {
  id: string
  siswa_id: string | null
  nama_siswa: string
  kelas: string
  sekolah: string
  materi: string
  kegiatan: string
  kelebihan: string
  kelemahan: string
  rekomendasi: string
}

export type BeritaAcaraItem = {
  sesi_id: string
  tanggal: string | null
  jam_mulai: string | null
  durasi: number | null
  status: string | null
  mapel: string
  tentor_id: string | null
  tentor_nama: string
  catatan_umum?: string | null
  foto_validasi_url?: string | null
  siswa_list: BeritaAcaraSiswa[]
}
