'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleContext } from '@/lib/authz'

const paketOptions = [
  { value: 'reguler', label: 'Reguler' },
  { value: 'intensif', label: 'Intensif' },
  { value: 'utbk', label: 'UTBK' },
] as const

type PaketSiswa = (typeof paketOptions)[number]['value']

export async function handleSubmit(formData: FormData) {
  const context = await getRoleContext()
  const isAuthorized =
    context &&
    ((context.roles.includes('admin') && context.activeRole === 'admin') ||
      context.activeRole === 'superadmin')

  if (!isAuthorized) {
    throw new Error('Akses khusus Admin.')
  }

  const supabase = createAdminClient()

  const kodeSiswa = String(formData.get('kode_siswa') || '').trim().toUpperCase()
  const nama = String(formData.get('nama') || '').trim()
  const kelas = String(formData.get('kelas') || '').trim()
  const sekolah = String(formData.get('sekolah') || '').trim()
  const paket = String(formData.get('paket') || '')
    .trim()
    .toLowerCase()
  const jenisKelas = String(formData.get('jenis_kelas') || '').trim()
  const tanggalBergabung = String(formData.get('tanggal_bergabung') || '').trim()
  const biayaBimbelRaw = String(formData.get('biaya_bimbel_awal') || '').trim()
  const keterangan = String(formData.get('keterangan') || '').trim()
  const tanggalLahir = String(
    formData.get('tanggal_lahir') || '',
  ).trim()
  const alamat = String(formData.get('alamat') || '').trim()
  const namaOrtu = String(
    formData.get('nama_ortu') || '',
  ).trim()
  const pekerjaanOrtu = String(
    formData.get('pekerjaan_ortu') || '',
  ).trim()

  if (!nama || !kelas || !namaOrtu) {
    throw new Error(
      'Nama siswa, kelas, dan nama orang tua wajib diisi.',
    )
  }

  const biayaBimbelAwal = biayaBimbelRaw === '' ? null : Number(biayaBimbelRaw)
  if (biayaBimbelAwal !== null && (!Number.isSafeInteger(biayaBimbelAwal) || biayaBimbelAwal < 0)) {
    throw new Error('Biaya bimbel awal tidak valid.')
  }

  const paketValid = !paket || paketOptions.some(
    (item) => item.value === paket,
  )

  if (!paketValid) {
    throw new Error('Paket yang dipilih tidak valid.')
  }

  const payload: {
    kode_siswa: string | null
    nama: string
    kelas: string
    sekolah: string | null
    paket: PaketSiswa | null
    jenis_kelas: string | null
    tanggal_bergabung: string | null
    biaya_bimbel_awal: number | null
    keterangan: string | null
    nama_ortu: string
    pekerjaan_ortu: string | null
    alamat: string | null
    aktif: boolean
    tanggal_lahir: string | null
  } = {
    kode_siswa: kodeSiswa || null,
    nama,
    kelas,
    sekolah: sekolah || null,
    paket: (paket || (jenisKelas ? jenisKelas.toLowerCase() : 'reguler')) as PaketSiswa,
    jenis_kelas: jenisKelas || 'Reguler',
    tanggal_bergabung: tanggalBergabung || null,
    biaya_bimbel_awal: biayaBimbelAwal,
    keterangan: keterangan || null,
    nama_ortu: namaOrtu,
    pekerjaan_ortu: pekerjaanOrtu || null,
    alamat: alamat || null,
    aktif: true,
    tanggal_lahir: tanggalLahir || null,
  }

  const { error } = await supabase
    .from('siswa')
    .insert(payload)

  if (error) {
    throw new Error(
      `Gagal menambahkan siswa: ${error.message}`,
    )
  }

  revalidatePath('/admin/siswa')
  revalidatePath('/admin/dana')
  revalidatePath('/tentor/sesi/tambah')

  redirect('/admin/siswa')
}
