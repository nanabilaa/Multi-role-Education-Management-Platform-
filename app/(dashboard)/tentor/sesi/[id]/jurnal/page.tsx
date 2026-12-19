import Link from 'next/link'
import { revalidatePath } from 'next/cache'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { getAuthorizedClient } from '@/lib/authz'
import SubmitButton from './SubmitButton'

export const dynamic = 'force-dynamic'

type PageProps = {
  params: {
    id: string
  }
  searchParams?: {
    error?: string
    success?: string
  }
}

type SesiRow = {
  id: string
  tentor_id: string | null
  tanggal: string | null
  jam_mulai: string | null
  durasi: number | null
  status: string | null
  mapel: string | null
}

type RelasiRow = {
  id: string
  siswa_id: string | null
  materi: string | null
  deskripsi: string | null
  kelebihan?: string | null
  kelemahan?: string | null
  rekomendasi?: string | null
}

type SiswaRow = {
  id: string
  nama: string | null
  kelas: string | null
  sekolah: string | null
}

type JurnalRow = {
  id: string
  catatan_umum: string | null
  foto_validasi_url: string | null
  foto_validasi_path: string | null
}

type IndikatorMapelRow = {
  id: string
  mapel: string
  kode_indikator: string
  nama_indikator: string
  deskripsi: string | null
  urutan: number | null
}

type PenilaianRow = {
  id: string
  sesi_siswa_id: string
  kode_indikator: string
  nama_indikator: string
  skor: number
  catatan: string | null
}

function formatTanggal(value: string | null) {
  if (!value) return '-'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }

  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(date)
}

function redirectJurnalError(sesiId: string, message: string): never {
  redirect(`/tentor/sesi/${sesiId}/jurnal?error=${encodeURIComponent(message)}`)
}

function normalizeMapel(value: string | null | undefined): string {
  const key = (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
  const aliases: Record<string, string> = {
    'bahasa indonesia': 'ind',
    indonesia: 'ind',
    'bahasa inggris': 'inggris',
    english: 'inggris',
    'bahasa arab': 'arab',
  }
  return aliases[key] ?? key
}

export default async function JurnalSesiPage({
  params,
  searchParams,
}: PageProps) {
  const sesiId = params.id
  const auth = await getAuthorizedClient('tentor')
  if (!auth) {
    redirect('/unauthorized')
  }
  const { context, supabase } = auth

  const sesiRes = await supabase
    .from('sesi')
    .select('id, tentor_id, tanggal, jam_mulai, durasi, status, mapel')
    .eq('id', sesiId)
    .maybeSingle()

  if (sesiRes.error) {
    return (
      <div className="p-6">
        <h1 className="text-xl font-semibold text-red-500">
          Gagal mengambil sesi
        </h1>
        <p className="mt-2 text-sm text-slate-600">{sesiRes.error.message}</p>
      </div>
    )
  }

  const sesiRaw = sesiRes.data
  if (!sesiRaw || typeof sesiRaw.id !== 'string') {
    notFound()
  }

  const sesi: SesiRow = {
    id: sesiRaw.id,
    tentor_id: typeof sesiRaw.tentor_id === 'string' ? sesiRaw.tentor_id : null,
    tanggal: typeof sesiRaw.tanggal === 'string' ? sesiRaw.tanggal : null,
    jam_mulai: typeof sesiRaw.jam_mulai === 'string' ? sesiRaw.jam_mulai : null,
    durasi: typeof sesiRaw.durasi === 'number' ? sesiRaw.durasi : null,
    status: typeof sesiRaw.status === 'string' ? sesiRaw.status : null,
    mapel: typeof sesiRaw.mapel === 'string' ? sesiRaw.mapel : null,
  }

  const isSelesai = ['selesai', 'dibatalkan'].includes(
  (sesi.status ?? '').toLowerCase()
)

  if (sesi.tentor_id !== context.userId) {
    redirect('/tentor/sesi')
  }

  const relasiRes = await supabase
    .from('sesi_siswa')
.select(`
  id,
  siswa_id,
  materi,
  deskripsi,
  kelebihan,
  kelemahan,
  rekomendasi
`)    .eq('sesi_id', sesiId)

  if (relasiRes.error) {
    return (
      <div className="p-6">
        <h1 className="text-xl font-semibold text-red-500">
          Gagal mengambil murid sesi
        </h1>
        <p className="mt-2 text-sm text-slate-600">{relasiRes.error.message}</p>
      </div>
    )
  }

  const relasiRows: RelasiRow[] = []
  for (const raw of relasiRes.data ?? []) {
    if (!raw || typeof raw.id !== 'string') continue
    relasiRows.push({
      id: raw.id,
      siswa_id: typeof raw.siswa_id === 'string' ? raw.siswa_id : null,
      materi: typeof raw.materi === 'string' ? raw.materi : null,
      deskripsi: typeof raw.deskripsi === 'string' ? raw.deskripsi : null,
      kelebihan: typeof raw.kelebihan === 'string' ? raw.kelebihan : null,
      kelemahan: typeof raw.kelemahan === 'string' ? raw.kelemahan : null,
      rekomendasi: typeof raw.rekomendasi === 'string' ? raw.rekomendasi : null,
    })
  }

  // Master indikator sesuai mapel sesi
  const mapelKey = normalizeMapel(sesi.mapel)
  const indikatorRes = await supabase
    .from('perkembangan_indikator_mapel')
    .select('id, mapel, kode_indikator, nama_indikator, deskripsi, urutan')
    .eq('mapel', mapelKey)
    .eq('aktif', true)
    .order('urutan', { ascending: true })

  if (indikatorRes.error) {
    return (
      <div className="p-6">
        <p className="text-sm text-red-600">
          Gagal mengambil indikator: {indikatorRes.error.message}
        </p>
      </div>
    )
  }

  const indikatorList: IndikatorMapelRow[] = (indikatorRes.data ?? []).map(
    (row) => ({
      id: String(row.id),
      mapel: String(row.mapel),
      kode_indikator: String(row.kode_indikator),
      nama_indikator: String(row.nama_indikator),
      deskripsi: typeof row.deskripsi === 'string' ? row.deskripsi : null,
      urutan: typeof row.urutan === 'number' ? row.urutan : null,
    })
  )

  const siswaIds: string[] = []
  for (const row of relasiRows) {
    if (row.siswa_id) {
      siswaIds.push(row.siswa_id)
    }
  }

  const siswaRows: SiswaRow[] = []
  if (siswaIds.length > 0) {
    const siswaRes = await supabase
      .from('siswa')
      .select('id, nama, kelas, sekolah')
      .in('id', siswaIds)

    if (siswaRes.error) {
      return (
        <div className="p-6">
          <h1 className="text-xl font-semibold text-red-500">
            Gagal mengambil data siswa
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {siswaRes.error.message}
          </p>
        </div>
      )
    }

    for (const raw of siswaRes.data ?? []) {
      if (!raw || typeof raw.id !== 'string') continue
      siswaRows.push({
        id: raw.id,
        nama: typeof raw.nama === 'string' ? raw.nama : null,
        kelas: typeof raw.kelas === 'string' ? raw.kelas : null,
        sekolah: typeof raw.sekolah === 'string' ? raw.sekolah : null,
      })
    }
  }

  const siswaMap = new Map<string, SiswaRow>()
  for (const row of siswaRows) {
    siswaMap.set(row.id, row)
  }

  const jurnalRes = await supabase
    .from('jurnal')
    .select('id, catatan_umum, foto_validasi_url, foto_validasi_path')
    .eq('sesi_id', sesiId)
    .maybeSingle()

  if (jurnalRes.error) {
    return (
      <div className="p-6">
        <h1 className="text-xl font-semibold text-red-500">
          Gagal mengambil jurnal
        </h1>
        <p className="mt-2 text-sm text-slate-600">{jurnalRes.error.message}</p>
      </div>
    )
  }

  // Fetch jurnal_siswa for existing jurnal
  const jurnalSiswaMap = new Map<
    string,
    {
      soal_tugas_url: string | null
      soal_tugas_path: string | null
      catatan: string | null
    }
  >()

  if (jurnalRes.data?.id && relasiRows.length > 0) {
    const relasiIds = relasiRows.map((r) => r.id)
    const jurnalSiswaRes = await supabase
      .from('jurnal_siswa')
      .select('sesi_siswa_id, soal_tugas_url, soal_tugas_path, catatan')
      .eq('jurnal_id', jurnalRes.data.id)
      .in('sesi_siswa_id', relasiIds)

    if (jurnalSiswaRes.error) {
      console.error('[LOAD JURNAL_SISWA ERROR]', jurnalSiswaRes.error)
    } else {
      for (const row of jurnalSiswaRes.data ?? []) {
        if (typeof row.sesi_siswa_id === 'string') {
          jurnalSiswaMap.set(row.sesi_siswa_id, {
            soal_tugas_url:
              typeof row.soal_tugas_url === 'string'
                ? row.soal_tugas_url
                : null,
            soal_tugas_path:
              typeof row.soal_tugas_path === 'string'
                ? row.soal_tugas_path
                : null,
            catatan: typeof row.catatan === 'string' ? row.catatan : null,
          })
        }
      }
    }
  }

  // Existing indicator scores for editing
  const penilaianMap = new Map<string, PenilaianRow>()
  if (relasiRows.length > 0) {
    const penilaianRes = await supabase
      .from('jurnal_penilaian_indikator')
      .select(
        'id, sesi_siswa_id, kode_indikator, nama_indikator, skor, catatan'
      )
      .in('sesi_siswa_id', relasiRows.map((row) => row.id))

    if (penilaianRes.error) {
      console.error('[LOAD PENILAIAN INDIKATOR ERROR]', penilaianRes.error)
    } else {
      for (const row of penilaianRes.data ?? []) {
        const saved: PenilaianRow = {
          id: String(row.id),
          sesi_siswa_id: String(row.sesi_siswa_id),
          kode_indikator: String(row.kode_indikator),
          nama_indikator: String(row.nama_indikator),
          skor: Number(row.skor),
          catatan: typeof row.catatan === 'string' ? row.catatan : null,
        }
        penilaianMap.set(
          `${saved.sesi_siswa_id}::${saved.kode_indikator}`,
          saved
        )
      }
    }
  }

  // Signed URL untuk foto soal/tugas siswa
  const signedSoalTugasMap = new Map<string, string>()

  await Promise.all(
    Array.from(jurnalSiswaMap.entries()).map(async ([relasiId, data]) => {
      if (!data.soal_tugas_path) return

      const path = data.soal_tugas_path.replace(
        /^soal-tugas-siswa\//,
        ''
      )

      const { data: signedData, error } = await supabase.storage
        .from('soal-tugas-siswa')
        .createSignedUrl(path, 3600)

      if (error) {
        console.error('[SIGNED SOAL TUGAS ERROR]', error)
        return
      }

      if (signedData?.signedUrl) {
        signedSoalTugasMap.set(relasiId, signedData.signedUrl)
      }
    })
  )


  const muridList = relasiRows.map((row, index) => {
    const existing = jurnalSiswaMap.get(row.id)
    return {
      key: row.id || `murid-${index}`,
      relasiId: row.id,
      materi: row.materi ?? '',
      deskripsi: row.deskripsi ?? '',
      kelebihan: row.kelebihan ?? '',
      kelemahan: row.kelemahan ?? '',
      rekomendasi: row.rekomendasi ?? '',
      siswa: row.siswa_id ? siswaMap.get(row.siswa_id) ?? null : null,
    existingSoalTugasUrl:
  signedSoalTugasMap.get(row.id) ?? null,
      existingSoalTugasPath: existing?.soal_tugas_path ?? null,
      existingSoalCatatan: existing?.catatan ?? '',
    }
  })

  const jurnalRaw = jurnalRes.data

  // Buat signed URL untuk foto validasi yang tersimpan
  const fotoValidasiPath = jurnalRaw?.foto_validasi_path

  const signedFotoValidasi = fotoValidasiPath
    ? await supabase.storage
        .from('validasi-sesi')
        .createSignedUrl(
          fotoValidasiPath.replace(/^validasi-sesi\//, ''),
          3600
        )
    : null

  if (signedFotoValidasi?.error) {
    console.error(
      '[SIGNED FOTO VALIDASI ERROR]',
      signedFotoValidasi.error
    )
  }

  const jurnal: JurnalRow | null =
    jurnalRaw && typeof jurnalRaw.id === 'string'
      ? {
          id: jurnalRaw.id,
          catatan_umum:
            typeof jurnalRaw.catatan_umum === 'string'
              ? jurnalRaw.catatan_umum
              : null,
          
foto_validasi_url:
  signedFotoValidasi?.data?.signedUrl ?? null,

          foto_validasi_path:
            typeof jurnalRaw.foto_validasi_path === 'string'
              ? jurnalRaw.foto_validasi_path
              : null,
        }
      : null

  async function saveJurnalAction(formData: FormData) {
    'use server'

    const actionAuth = await getAuthorizedClient('tentor')
    if (!actionAuth) {
      redirect('/unauthorized')
    }
    const { context: actionContext, supabase } = actionAuth

    
const targetSesiId = sesiId
const intent = String(formData.get('intent') ?? 'save')

if (intent !== 'save' && intent !== 'close') {
  redirectJurnalError(
    targetSesiId,
    'Aksi penyimpanan tidak valid'
  )
}

    const catatanUmum = String(formData.get('catatan_umum') || '').trim()

   const fotoLamaUrl = ''
  const fotoLamaPath = ''
    const foto = formData.get('foto_validasi')
    // Validasi foto sebelum proses penyimpanan dimulai
const allowedImageTypes = [
  'image/jpeg',
  'image/png',
  'image/webp',
]

const validateImage = (file: FormDataEntryValue | null) => {
  if (!(file instanceof File) || file.size === 0) return

  if (!allowedImageTypes.includes(file.type)) {
    redirectJurnalError(
      targetSesiId,
      'Foto harus berformat JPG, PNG, atau WebP.'
    )
  }

  if (file.size > 5 * 1024 * 1024) {
    redirectJurnalError(
      targetSesiId,
      'Ukuran foto maksimal 5 MB.'
    )
  }
}

validateImage(foto)

for (const [key, value] of formData.entries()) {
  if (key.startsWith('soal_foto_')) {
    validateImage(value)
  }
}

    if (!targetSesiId) {
      redirect('/tentor/sesi?error=Sesi tidak ditemukan')
    }

    const userId = actionContext.userId

    const sesiCheckRes = await supabase
      .from('sesi')
      .select('id, tentor_id, status')
      .eq('id', targetSesiId)
      .eq('tentor_id', userId)
      .maybeSingle()

    if (sesiCheckRes.error) {
      redirectJurnalError(targetSesiId, sesiCheckRes.error.message)
    }

    if (!sesiCheckRes.data) {
      redirectJurnalError(
        targetSesiId,
        'Sesi tidak ditemukan atau kamu tidak punya akses'
      )
    }

    const statusSesi = String(sesiCheckRes.data.status || '').toLowerCase()

    if (statusSesi === 'selesai' || statusSesi === 'dibatalkan') {
      redirectJurnalError(
        targetSesiId,
        'Sesi sudah selesai atau dibatalkan. Jurnal tidak bisa diedit.'
      )
    }

    if (intent === 'close' && statusSesi !== 'berlangsung' && statusSesi !== 'terjadwal') {
      redirectJurnalError(
        targetSesiId,
        'Hanya sesi terjadwal atau yang sedang berlangsung yang dapat ditutup.'
      )
    }

   const relasiCheckRes = await supabase
  .from('sesi_siswa')
  .select('id, hadir')
  .eq('sesi_id', targetSesiId)

    if (relasiCheckRes.error) {
      redirectJurnalError(targetSesiId, relasiCheckRes.error.message)
    }

    const validRows: Array<{
  id: string
  hadir: boolean | null
}> = []

for (const raw of relasiCheckRes.data ?? []) {
  if (!raw || typeof raw.id !== 'string') continue

  validRows.push({
    id: raw.id,
    hadir: raw.hadir === true ? true : raw.hadir === false ? false : null,
  })
}
    

    if (validRows.length === 0) {
      redirectJurnalError(targetSesiId, 'Belum ada murid pada sesi ini')
    }

    // Validate and save indicator scores for each student
    const sesiMapelRes = await supabase
      .from('sesi')
      .select('mapel')
      .eq('id', targetSesiId)
      .single()

    if (sesiMapelRes.error) {
      redirectJurnalError(targetSesiId, sesiMapelRes.error.message)
    }

    const mapelForSave = normalizeMapel(sesiMapelRes.data?.mapel)
    const masterRes = await supabase
      .from('perkembangan_indikator_mapel')
      .select('kode_indikator, nama_indikator')
      .eq('mapel', mapelForSave)
      .eq('aktif', true)

    if (masterRes.error) {
      redirectJurnalError(targetSesiId, masterRes.error.message)
    }

    for (const row of validRows) {
      if (row.hadir === null) {
  // Kehadiran belum dikonfirmasi.
  // Jangan menghapus atau mengubah penilaian.
  continue
}

if (row.hadir === false) {
        const { error: bersihkanError } = await supabase.rpc(
          'bersihkan_penilaian_siswa_absen',
          {
            p_sesi_siswa_id: row.id,
          }
        )

        if (bersihkanError) {
          console.error(
            '[BERSIHKAN PENILAIAN ABSEN ERROR]',
            bersihkanError
          )

          redirectJurnalError(
            targetSesiId,
            'Gagal memperbarui penilaian siswa yang tidak hadir.'
          )
        }

        continue
      }

      const payload: Array<{
        sesi_siswa_id: string
        kode_indikator: string
        nama_indikator: string
        skor: number
        catatan: string | null
      }> = []

      for (const indikator of masterRes.data ?? []) {
        const kode = String(indikator.kode_indikator)
        const rawSkor = String(
          formData.get(`indikator_skor_${row.id}_${kode}`) ?? ''
        ).trim()
        if (!rawSkor) continue

        const skor = Number(rawSkor)
        if (!Number.isInteger(skor) || skor < 1 || skor > 4) {
          redirectJurnalError(
            targetSesiId,
            `Skor ${indikator.nama_indikator} harus 1 sampai 4`
          )
        }

        const catatan = String(
          formData.get(`indikator_catatan_${row.id}_${kode}`) ?? ''
        ).trim()

        payload.push({
          sesi_siswa_id: row.id,
          kode_indikator: kode,
          nama_indikator: String(indikator.nama_indikator),
          skor,
          catatan: catatan || null,
        })
      }

      if (mapelForSave === 'lainnya') {
        const nama = String(
          formData.get(`indikator_custom_nama_${row.id}`) ?? ''
        ).trim()
        const skorRaw = String(
          formData.get(`indikator_custom_skor_${row.id}`) ?? ''
        ).trim()
        const catatan = String(
          formData.get(`indikator_custom_catatan_${row.id}`) ?? ''
        ).trim()

        if (nama && skorRaw) {
          const skor = Number(skorRaw)
          if (!Number.isInteger(skor) || skor < 1 || skor > 4) {
            redirectJurnalError(
              targetSesiId,
              'Skor indikator custom harus 1 sampai 4'
            )
          }

          const slug =
            nama
              .toUpperCase()
              .normalize('NFKD')
              .replace(/[^A-Z0-9]+/g, '-')
              .replace(/^-|-$/g, '')
              .slice(0, 32) || 'CUSTOM'

          payload.push({
            sesi_siswa_id: row.id,
            kode_indikator: `OTH-CUSTOM-${slug}`,
            nama_indikator: nama,
            skor,
            catatan: catatan || null,
          })
        } else if (nama || skorRaw) {
          redirectJurnalError(
            targetSesiId,
            'Isi nama dan skor indikator custom sekaligus'
          )
        }
      }



    // Simpan semua indikator siswa secara atomik melalui RPC
    const { error: penilaianError } = await supabase.rpc(
      'simpan_penilaian_jurnal',
      {
        p_sesi_siswa_id: row.id,
        p_penilaian: payload,
      }
    )

    if (penilaianError) {
      console.error(
        '[SIMPAN PENILAIAN ERROR]',
        penilaianError
      )

      redirectJurnalError(
        targetSesiId,
        'Gagal menyimpan penilaian siswa. Data perlu diperiksa.'
      )
    }


    }

    // Find or create jurnal entry
    let jurnalUuid: string | null = null
    const jurnalCheck = await supabase
      .from('jurnal')
      .select('id')
      .eq('sesi_id', targetSesiId)
      .maybeSingle()


if (jurnalCheck.error) {
  redirectJurnalError(
    targetSesiId,
    `Gagal memeriksa jurnal: ${jurnalCheck.error.message}`
  )
}


    if (jurnalCheck?.data) {
      jurnalUuid = jurnalCheck.data.id
    } else {
      const { data: newJurnal, error: jurnalError } = await supabase
        .from('jurnal')
        .insert({
          sesi_id: targetSesiId,
          tentor_id: userId,
          materi: '-',
        })
        .select('id')
        .single()

      if (jurnalError || !newJurnal) {
        redirectJurnalError(targetSesiId, 'Gagal membuat jurnal')
      }
      jurnalUuid = newJurnal.id
    }

    for (const row of validRows) {
      const materi = String(formData.get(`materi_${row.id}`) || '').trim()
      const deskripsi = String(formData.get(`deskripsi_${row.id}`) || '').trim()
      const kelebihan = String(formData.get(`kelebihan_${row.id}`) || '').trim()
      const kelemahan = String(formData.get(`kelemahan_${row.id}`) || '').trim()
      const rekomendasi = String(formData.get(`rekomendasi_${row.id}`) || '').trim()
      const soalCatatan = String(
        formData.get(`soal_catatan_${row.id}`) || ''
      ).trim()

      const updateRes = await supabase
        .from('sesi_siswa')
        .update({
          materi: materi || null,
          deskripsi: deskripsi || null,
          kelebihan: kelebihan || null,
          kelemahan: kelemahan || null,
          rekomendasi: rekomendasi || null,
        })
        .eq('id', row.id)

      if (updateRes.error) {
        redirectJurnalError(targetSesiId, updateRes.error.message)
      }

      // Handle soal_foto per student - preserve existing if not re-uploaded
      const existingSoalRes = await supabase
  .from('jurnal_siswa')
  .select('soal_tugas_url, soal_tugas_path')
  .eq('jurnal_id', jurnalUuid)
  .eq('sesi_siswa_id', row.id)
  .maybeSingle()

if (existingSoalRes.error) {
  redirectJurnalError(
    targetSesiId,
    `Gagal membaca foto tugas: ${existingSoalRes.error.message}`
  )
}

let soalFotoUrl: string | null =
  existingSoalRes.data?.soal_tugas_url ?? null

let soalFotoPath: string | null =
  existingSoalRes.data?.soal_tugas_path ?? null

      const soalFoto = formData.get(`soal_foto_${row.id}`)

      if (soalFoto instanceof File && soalFoto.size > 0) {
        if (!soalFoto.type.startsWith('image/')) {
          redirectJurnalError(
            targetSesiId,
            'File soal foto harus berupa gambar'
          )
        }

        if (soalFoto.size > 5 * 1024 * 1024) {
          redirectJurnalError(targetSesiId, 'Ukuran foto soal maksimal 5MB')
        }

        const ext = soalFoto.name.split('.').pop() || 'jpg'
        const path = `${userId}/${targetSesiId}/${row.id}/${Date.now()}.${ext}`
        const fileBuffer = await soalFoto.arrayBuffer()

        const uploadRes = await supabase.storage
          .from('soal-tugas-siswa')
          .upload(path, fileBuffer, {
            contentType: soalFoto.type,
            upsert: true,
          })

        if (uploadRes.error) {
          redirectJurnalError(
            targetSesiId,
            `Upload foto soal gagal: ${uploadRes.error.message}`
          )
        }

        const { data: publicUrlData } = supabase.storage
          .from('soal-tugas-siswa')
          .getPublicUrl(path)

        soalFotoUrl = publicUrlData.publicUrl
        soalFotoPath = path
      }

      // Upsert jurnal_siswa for every student
      const { error: jurnalSiswaError } = await supabase
        .from('jurnal_siswa')
        .upsert(
          {
            sesi_siswa_id: row.id,
            jurnal_id: jurnalUuid,
            soal_tugas_url: soalFotoUrl,
            soal_tugas_path: soalFotoPath,
            catatan: soalCatatan || null,
          },
          { onConflict: 'sesi_siswa_id,jurnal_id' }
        )

      if (jurnalSiswaError) {
        console.error('[JURNAL_SISWA UPSERT ERROR]', jurnalSiswaError)
        redirectJurnalError(targetSesiId, 'Gagal menyimpan soal/tugas murid')
      }
    }

    const fotoTersimpan = await supabase
  .from('jurnal')
  .select('foto_validasi_url, foto_validasi_path')
  .eq('sesi_id', targetSesiId)
  .eq('tentor_id', userId)
  .maybeSingle()

if (fotoTersimpan.error) {
  redirectJurnalError(targetSesiId, fotoTersimpan.error.message)
}

let fotoUrl = fotoTersimpan.data?.foto_validasi_url ?? null
let fotoPath = fotoTersimpan.data?.foto_validasi_path ?? null

    if (foto instanceof File && foto.size > 0) {
      if (!foto.type.startsWith('image/')) {
        redirectJurnalError(targetSesiId, 'File validasi harus berupa gambar')
      }

      if (foto.size > 5 * 1024 * 1024) {
        redirectJurnalError(targetSesiId, 'Ukuran foto maksimal 5MB')
      }

      const ext = foto.name.split('.').pop() || 'jpg'
      const path = `${userId}/${targetSesiId}-${Date.now()}.${ext}`
      const fileBuffer = await foto.arrayBuffer()

      const uploadRes = await supabase.storage
        .from('validasi-sesi')
        .upload(path, fileBuffer, {
          contentType: foto.type,
          upsert: true,
        })

      if (uploadRes.error) {
        redirectJurnalError(
          targetSesiId,
          `Upload foto gagal: ${uploadRes.error.message}`
        )
      }

      const publicUrlRes = supabase.storage
        .from('validasi-sesi')
        .getPublicUrl(path)

      fotoUrl = publicUrlRes.data.publicUrl
      fotoPath = path
    }

    const upsertRes = await supabase
      .from('jurnal')
      .upsert(
        [
          {
            sesi_id: targetSesiId,
            tentor_id: userId,
            materi: catatanUmum || '-',
            catatan_umum: catatanUmum || null,
            foto_validasi_url: fotoUrl,
            foto_validasi_path: fotoPath,
          },
        ],
        { onConflict: 'sesi_id' }
      )

    if (upsertRes.error) {
      redirectJurnalError(targetSesiId, upsertRes.error.message)
    }

    if (intent === 'close') {
     
const closeRes = await supabase
  .from('sesi')
  .update({ status: 'selesai' })
  .eq('id', targetSesiId)
  .eq('tentor_id', userId)
  .in('status', ['terjadwal', 'berlangsung'])
  .select('id, status')
  .maybeSingle()

      if (closeRes.error) {
        redirectJurnalError(targetSesiId, closeRes.error.message)
      }

      if (!closeRes.data || closeRes.data.status !== 'selesai') {
        redirectJurnalError(targetSesiId, 'Sesi gagal berubah menjadi selesai')
      }

      revalidatePath('/tentor/jadwal')
      revalidatePath('/tentor/sesi')
      revalidatePath(`/tentor/sesi/${targetSesiId}`)
      revalidatePath(`/tentor/sesi/${targetSesiId}/masuk`)
      revalidatePath(`/tentor/sesi/${targetSesiId}/jurnal`)

      redirect('/tentor/jadwal?success=Sesi berhasil ditutup')
    }

    revalidatePath('/tentor/jadwal')
    revalidatePath('/tentor/sesi')
    revalidatePath(`/tentor/sesi/${targetSesiId}`)
    revalidatePath(`/tentor/sesi/${targetSesiId}/masuk`)
    revalidatePath(`/tentor/sesi/${targetSesiId}/jurnal`)

    redirect(
      `/tentor/sesi/${targetSesiId}/jurnal?success=${encodeURIComponent(
        'Draft berhasil disimpan'
      )}`
    )
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <Link
            href="/tentor/sesi"
            className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft size={16} />
            Kembali ke Sesi
          </Link>

          <h1 className="text-2xl font-bold text-slate-900">Jurnal Sesi</h1>
          <p className="mt-1 text-sm text-slate-500">
            {sesi.mapel ?? '-'} • {formatTanggal(sesi.tanggal)}
          </p>
        </div>

        <div className="flex gap-3">
          <Link
            href={`/tentor/sesi/${sesiId}`}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Detail
          </Link>

          <Link
            href={`/tentor/sesi/${sesiId}/masuk`}
            className="rounded-xl bg-[#063D27] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B5738]"
          >
            Masuk Sesi
          </Link>
        </div>
      </div>

      {searchParams?.error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {searchParams.error}
        </div>
      ) : null}

      {searchParams?.success ? (
        <div className="rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-700">
          {searchParams.success}
        </div>
      ) : null}

      {isSelesai ? (
        <div className="rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-700">
          Sesi sudah ditutup. Jurnal hanya bisa dilihat dan tidak bisa diedit lagi.
        </div>
      ) : null}

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="grid gap-3 text-sm text-slate-600 md:grid-cols-2">
          <p>
            <span className="font-semibold text-slate-900">Tanggal:</span>{' '}
            {formatTanggal(sesi.tanggal)}
          </p>
          <p>
            <span className="font-semibold text-slate-900">Jam Mulai:</span>{' '}
            {sesi.jam_mulai?.slice(0, 5) || '-'}
          </p>
          <p>
            <span className="font-semibold text-slate-900">Durasi:</span>{' '}
            {sesi.durasi ?? 0} menit
          </p>
          <p>
            <span className="font-semibold text-slate-900">Status:</span>{' '}
            {sesi.status ?? '-'}
          </p>
        </div>
      </div>

      <form
        id="jurnal-form"
        action={saveJurnalAction}
        className="space-y-6"
        encType="multipart/form-data"
      >
        <input type="hidden" name="sesi_id" value={sesiId} />
        <input
          type="hidden"
          name="foto_validasi_lama_url"
          value={jurnal?.foto_validasi_url ?? ''}
        />
        <input
          type="hidden"
          name="foto_validasi_lama_path"
          value={jurnal?.foto_validasi_path ?? ''}
        />

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">
            Isi Progres per Murid
          </h2>

          <div className="mt-4 space-y-5">
            {muridList.length > 0 ? (
              muridList.map((item, index) => (
                <div
                  key={item.key}
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-5"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {item.siswa?.nama ?? `Murid ${index + 1}`}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {item.siswa?.kelas ?? '-'} • {item.siswa?.sekolah ?? '-'}
                    </p>
                  </div>

                  <div className="mt-4 grid gap-4">
                    <div>
                      <label
                        htmlFor={`materi_${item.relasiId}`}
                        className="mb-2 block text-sm font-semibold text-slate-700"
                      >
                        Materi Anak Ini
                      </label>
                      <input
                        id={`materi_${item.relasiId}`}
                        name={`materi_${item.relasiId}`}
                        type="text"
                        defaultValue={item.materi}
                        disabled={isSelesai}
                        className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-[#063D27] focus:ring-2 focus:ring-[#063D27]/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                        placeholder="Contoh: Pecahan desimal"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`deskripsi_${item.relasiId}`}
                        className="mb-2 block text-sm font-semibold text-slate-700"
                      >
                        Sudah Ngerjain Apa / Deskripsi
                      </label>
                      <textarea
                        id={`deskripsi_${item.relasiId}`}
                        name={`deskripsi_${item.relasiId}`}
                        defaultValue={item.deskripsi}
                        disabled={isSelesai}
                        className="min-h-[110px] w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-[#063D27] focus:ring-2 focus:ring-[#063D27]/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                        placeholder="Contoh: Sudah mengerjakan latihan 1-10, masih perlu dibimbing di soal cerita"
                      />
                    </div>

                    <div className="grid gap-4 md:grid-cols-3">
                      <div>
                        <label
                          htmlFor={`kelebihan_${item.relasiId}`}
                          className="mb-2 block text-xs font-semibold text-slate-700"
                        >
                          Kelebihan / Kekuatan (Opsional)
                        </label>
                        <input
                          id={`kelebihan_${item.relasiId}`}
                          name={`kelebihan_${item.relasiId}`}
                          type="text"
                          defaultValue={item.kelebihan}
                          disabled={isSelesai}
                          className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-[#063D27] focus:ring-2 focus:ring-[#063D27]/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                          placeholder="Contoh: Cepat memahami rumus"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`kelemahan_${item.relasiId}`}
                          className="mb-2 block text-xs font-semibold text-slate-700"
                        >
                          Kelemahan / Perlu Latihan (Opsional)
                        </label>
                        <input
                          id={`kelemahan_${item.relasiId}`}
                          name={`kelemahan_${item.relasiId}`}
                          type="text"
                          defaultValue={item.kelemahan}
                          disabled={isSelesai}
                          className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-[#063D27] focus:ring-2 focus:ring-[#063D27]/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                          placeholder="Contoh: Kurang teliti dalam hitungan"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`rekomendasi_${item.relasiId}`}
                          className="mb-2 block text-xs font-semibold text-slate-700"
                        >
                          Rekomendasi (Opsional)
                        </label>
                        <input
                          id={`rekomendasi_${item.relasiId}`}
                          name={`rekomendasi_${item.relasiId}`}
                          type="text"
                          defaultValue={item.rekomendasi}
                          disabled={isSelesai}
                          className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-[#063D27] focus:ring-2 focus:ring-[#063D27]/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                          placeholder="Contoh: Perbanyak latihan soal cerita"
                        />
                      </div>
                    </div>

                    {/* Penilaian Indikator Pembelajaran */}
                    <div className="border-t border-slate-200 pt-4">
                      <p className="mb-1 text-sm font-semibold text-slate-800">
                        Penilaian Indikator Pembelajaran
                      </p>
                      <p className="mb-3 text-xs text-slate-500">
                        Isi skor hanya untuk indikator yang diamati. Kosongkan jika tidak dinilai.
                      </p>

                      {indikatorList.length ? (
                        indikatorList.map((indikator) => {
                          const saved = penilaianMap.get(
                            `${item.relasiId}::${indikator.kode_indikator}`
                          )
                          return (
                            <div
                              key={indikator.id}
                              className="mb-3 grid gap-3 rounded-xl border border-slate-200 bg-white p-3 md:grid-cols-[1fr_170px]"
                            >
                              <div>
                                <p className="text-sm font-semibold text-slate-800">
                                  {indikator.nama_indikator}
                                </p>
                                {indikator.deskripsi ? (
                                  <p className="mt-1 text-xs text-slate-500">
                                    {indikator.deskripsi}
                                  </p>
                                ) : null}
                                <input
                                  name={`indikator_catatan_${item.relasiId}_${indikator.kode_indikator}`}
                                  defaultValue={saved?.catatan ?? ''}
                                  disabled={isSelesai}
                                  className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-100"
                                  placeholder="Catatan indikator (opsional)"
                                />
                              </div>
                              <div>
                                <label
                                  htmlFor={`indikator_skor_${item.relasiId}_${indikator.kode_indikator}`}
                                  className="mb-1 block text-xs font-medium text-slate-600"
                                >
                                  Skor (1–4)
                                </label>
                                <select
                                  id={`indikator_skor_${item.relasiId}_${indikator.kode_indikator}`}
                                  name={`indikator_skor_${item.relasiId}_${indikator.kode_indikator}`}
                                  defaultValue={saved ? String(saved.skor) : ''}
                                  disabled={isSelesai}
                                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                                >
                                  <option value="">Belum dinilai</option>
                                  <option value="1">1 - Perlu bimbingan</option>
                                  <option value="2">2 - Mulai berkembang</option>
                                  <option value="3">3 - Berkembang baik</option>
                                  <option value="4">4 - Sangat baik</option>
                                </select>
                              </div>
                            </div>
                          )
                        })
                      ) : (
                        <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
                          Belum ada indikator aktif untuk mapel ini.
                        </p>
                      )}

                      {mapelKey === 'lainnya' ? (
                        (() => {
                          const custom = Array.from(penilaianMap.values()).find(
                            (v) =>
                              v.sesi_siswa_id === item.relasiId &&
                              v.kode_indikator.startsWith('OTH-CUSTOM-')
                          )
                          return (
                            <div className="mt-3 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 p-3">
                              <p className="mb-2 text-xs font-semibold text-emerald-900">
                                Indikator custom (opsional)
                              </p>
                              <input
                                name={`indikator_custom_nama_${item.relasiId}`}
                                defaultValue={custom?.nama_indikator ?? ''}
                                disabled={isSelesai}
                                className="mb-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                                placeholder="Nama indikator sesuai kebutuhan"
                              />
                              <div className="grid gap-2 md:grid-cols-2">
                                <select
                                  name={`indikator_custom_skor_${item.relasiId}`}
                                  defaultValue={
                                    custom ? String(custom.skor) : ''
                                  }
                                  disabled={isSelesai}
                                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                                >
                                  <option value="">Pilih skor (1–4)</option>
                                  <option value="1">1 - Perlu bimbingan</option>
                                  <option value="2">2 - Mulai berkembang</option>
                                  <option value="3">3 - Berkembang baik</option>
                                  <option value="4">4 - Sangat baik</option>
                                </select>
                                <input
                                  name={`indikator_custom_catatan_${item.relasiId}`}
                                  defaultValue={custom?.catatan ?? ''}
                                  disabled={isSelesai}
                                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                                  placeholder="Catatan custom (opsional)"
                                />
                              </div>
                            </div>
                          )
                        })()
                      ) : null}
                    </div>

                    {/* Soal/Tugas Section */}
                    <div className="border-t border-slate-200 pt-4">
                      <p className="mb-3 text-sm font-semibold text-slate-700">
                        📷 Soal/Tugas yang Dikerjakan
                      </p>

                      <div className="grid gap-4 lg:grid-cols-2">
                        <div>
                          <label
                            htmlFor={`soal_catatan_${item.relasiId}`}
                            className="mb-2 block text-xs font-medium text-slate-500"
                          >
                            Catatan Soal/Tugas
                          </label>
                          <input
                            id={`soal_catatan_${item.relasiId}`}
                            name={`soal_catatan_${item.relasiId}`}
                            type="text"
                            defaultValue={item.existingSoalCatatan}
                            disabled={isSelesai}
                            className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-[#063D27] focus:ring-2 focus:ring-[#063D27]/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                            placeholder="Contoh: Hal 45-46, 5 soal"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`soal_foto_${item.relasiId}`}
                            className="mb-2 block text-xs font-medium text-slate-500"
                          >
                            Foto Soal/Tugas
                          </label>
                          <input
                            id={`soal_foto_${item.relasiId}`}
                            name={`soal_foto_${item.relasiId}`}
                            type="file"
                            accept="image/*"
                            capture="environment"
                            disabled={isSelesai}
                            className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-[#063D27] focus:ring-2 focus:ring-[#063D27]/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-200"
                          />
                          <p className="mt-1 text-xs text-slate-400">
                            Format: JPG, PNG. Maksimal 5MB.
                          </p>

                          {item.existingSoalTugasUrl ? (
                            <div className="mt-2">
                              <p className="text-xs font-medium text-slate-500">
                                Foto tersimpan:
                              </p>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={item.existingSoalTugasUrl}
                                alt="Foto soal tersimpan"
                                className="mt-1 max-h-32 rounded-lg border border-slate-200 object-cover"
                              />
                            </div>
                          ) : null}

                          <input
                            type="hidden"
                            name={`soal_tugas_lama_url_${item.relasiId}`}
                            value={item.existingSoalTugasUrl ?? ''}
                          />
                          <input
                            type="hidden"
                            name={`soal_tugas_lama_path_${item.relasiId}`}
                            value={item.existingSoalTugasPath ?? ''}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-500">
                Belum ada murid di sesi ini.
              </div>
            )}
          </div>
        </div>

        {/* Validasi Kelas */}
        <div className="relative z-50 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">
            Validasi Kelas
          </h2>

          <div className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="catatan_umum"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Catatan Umum
              </label>
              <textarea
                id="catatan_umum"
                name="catatan_umum"
                defaultValue={jurnal?.catatan_umum ?? ''}
                disabled={isSelesai}
                className="min-h-[120px] w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-[#063D27] focus:ring-2 focus:ring-[#063D27]/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                placeholder="Catatan umum untuk sesi hari ini"
              />
            </div>

            <div>
              <label
                htmlFor="foto_validasi"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Foto Validasi (Opsional)
              </label>
              <input
                id="foto_validasi"
                name="foto_validasi"
                type="file"
                accept="image/*"
                disabled={isSelesai}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-[#063D27] focus:ring-2 focus:ring-[#063D27]/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
              />
              <p className="mt-1 text-xs text-slate-500">
                Opsional. Anda dapat langsung menyimpan atau menutup sesi tanpa mengunggah foto.
              </p>

              {jurnal?.foto_validasi_url ? (
                <div className="mt-3">
                  <p className="mb-2 text-sm font-medium text-slate-700">
                    Foto saat ini
                  </p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={jurnal.foto_validasi_url}
                    alt="Foto validasi"
                    className="max-h-64 rounded-xl border border-slate-200 object-cover"
                  />
                </div>
              ) : null}
            </div>
          </div>

          {isSelesai ? (
            <div className="mt-6 rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-700">
              Sesi sudah ditutup. Tombol simpan dinonaktifkan.
            </div>
          ) : (
            <div className="mt-6 flex justify-end gap-3">
              <SubmitButton
                label="Simpan Draft"
                loadingLabel="Menyimpan..."
                variant="secondary"
                name="intent"
                value="save"
              />
              <SubmitButton
                label="Simpan & Tutup Sesi"
                loadingLabel="Menutup Sesi..."
                variant="primary"
                name="intent"
                value="close"
              />
            </div>
          )}
        </div>
      </form>
    </div>
  )
}
