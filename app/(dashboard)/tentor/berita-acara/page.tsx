import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft, FileText } from 'lucide-react'
import { getAuthorizedClient } from '@/lib/authz'
import { BeritaAcaraItem } from '@/components/berita-acara/types'
import BeritaAcaraClient from './BeritaAcaraClient'

export const dynamic = 'force-dynamic'

export default async function TentorBeritaAcaraPage() {
  const auth = await getAuthorizedClient('tentor')
  if (!auth) {
    redirect('/unauthorized')
  }
  const { context, supabase } = auth
  const user = { id: context.userId }

  const [{ data: profile }, { data: sesiRows, error: sesiError }] = await Promise.all([
    supabase
      .from('profiles')
      .select('full_name')
      .eq('id', user.id)
      .maybeSingle(),
    supabase
      .from('sesi')
      .select(`
        id,
        tanggal,
        jam_mulai,
        durasi,
        status,
        mapel,
        jurnal (
          id,
          catatan_umum,
          foto_validasi_url
        ),
        sesi_siswa (
          id,
          siswa_id,
          materi,
          deskripsi,
          kelebihan,
          kelemahan,
          rekomendasi,
          siswa:siswa (
            id,
            nama,
            kelas,
            sekolah
          )
        )
      `)
      .eq('tentor_id', user.id)
      .order('tanggal', { ascending: true })
      .order('jam_mulai', { ascending: true }),
  ])

  const tentorName = profile?.full_name || 'Tentor CBS'

  // Collect sesi_siswa IDs to fetch any extra catatan from jurnal_siswa
  const sesiSiswaIds: string[] = []
  for (const sesi of sesiRows ?? []) {
    for (const rel of (sesi as any).sesi_siswa ?? []) {
      if (rel?.id) sesiSiswaIds.push(rel.id)
    }
  }

  const jurnalSiswaMap = new Map<string, string>()
  if (sesiSiswaIds.length > 0) {
    const { data: jsRows } = await supabase
      .from('jurnal_siswa')
      .select('sesi_siswa_id, catatan')
      .in('sesi_siswa_id', sesiSiswaIds)

    for (const row of jsRows ?? []) {
      if (row.sesi_siswa_id && row.catatan) {
        jurnalSiswaMap.set(row.sesi_siswa_id, row.catatan)
      }
    }
  }

  const items: BeritaAcaraItem[] = []
  const unjournaledDates: string[] = []

  for (const raw of (sesiRows as any[]) ?? []) {
    const jurnalList = Array.isArray(raw.jurnal)
      ? raw.jurnal
      : raw.jurnal
        ? [raw.jurnal]
        : []

    if (jurnalList.length === 0) {
      if (raw.tanggal) unjournaledDates.push(raw.tanggal)
      continue
    }

    const jurnal = jurnalList[0]
    const relList = Array.isArray(raw.sesi_siswa) ? raw.sesi_siswa : []

    const siswaList = relList.map((rel: any) => {
      const siswa = Array.isArray(rel.siswa) ? rel.siswa[0] : rel.siswa
      const extraCatatan = jurnalSiswaMap.get(rel.id) || ''
      const kegiatanParts = [rel.deskripsi, extraCatatan].filter(Boolean)

      return {
        id: rel.id,
        siswa_id: rel.siswa_id ?? null,
        nama_siswa: siswa?.nama || 'Siswa',
        kelas: siswa?.kelas || '-',
        sekolah: siswa?.sekolah || '-',
        materi: rel.materi || '-',
        kegiatan: kegiatanParts.join(' | ') || jurnal?.catatan_umum || '-',
        kelebihan: rel.kelebihan || '-',
        kelemahan: rel.kelemahan || '-',
        rekomendasi: rel.rekomendasi || '-',
      }
    })

    items.push({
      sesi_id: raw.id,
      tanggal: raw.tanggal ?? null,
      jam_mulai: raw.jam_mulai ?? null,
      durasi: raw.durasi ?? null,
      status: raw.status ?? null,
      mapel: raw.mapel || 'Bimbingan',
      tentor_id: user.id,
      tentor_nama: tentorName,
      catatan_umum: jurnal?.catatan_umum ?? null,
      foto_validasi_url: jurnal?.foto_validasi_url ?? null,
      siswa_list: siswaList,
    })
  }

  return (
    <main className="min-h-screen bg-[#F8FAF7] px-4 py-5 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <Link
          href="/tentor/sesi"
          className="inline-flex items-center gap-2 text-sm font-bold text-[#063D27] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Sesi Mengajar
        </Link>

        <section className="rounded-[32px] border border-[#DDE9DB] bg-white p-6 sm:p-7">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#F3F8F1] px-4 py-2 text-xs font-bold text-[#063D27]">
            <FileText className="h-4 w-4" />
            Portal Tentor
          </div>

          <h1 className="mt-4 text-3xl font-black tracking-tight text-[#063D27] sm:text-4xl">
            Generate Berita Acara Bulanan
          </h1>

          <p className="mt-2 max-w-2xl text-sm font-medium leading-7 text-slate-500">
            Gabungkan seluruh jurnal pembelajaran (tanggal, nama siswa, materi, dan evaluasi) dalam satu periode bulan menjadi satu dokumen Berita Acara siap cetak.
          </p>
        </section>

        {sesiError ? (
          <div className="rounded-[28px] border border-red-100 bg-red-50 p-6 text-sm font-semibold text-red-700">
            Gagal memuat data jurnal: {sesiError.message}
          </div>
        ) : (
          <BeritaAcaraClient
            items={items}
            tentorName={tentorName}
            unjournaledDates={unjournaledDates}
          />
        )}
      </div>
    </main>
  )
}
