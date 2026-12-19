import { NextRequest, NextResponse } from 'next/server'
import { getAuthorizedClient } from '@/lib/authz'

export const dynamic = 'force-dynamic'

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(request: NextRequest) {
  const auth = await getAuthorizedClient('tentor')
  if (!auth) {
    return NextResponse.json({ error: 'Akses khusus Tentor.' }, { status: 403 })
  }

  const { supabase } = auth
  const { searchParams } = new URL(request.url)
  const studentId = searchParams.get('siswaId')?.trim() || ''

  if (!studentId) {
    const { data, error } = await supabase
      .from('siswa')
      .select('id, kode_siswa, nama, kelas')
      .eq('aktif', true)
      .order('kode_siswa', { ascending: true, nullsFirst: false })
      .order('nama', { ascending: true })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ students: data ?? [] })
  }

  if (!UUID_RE.test(studentId)) {
    return NextResponse.json({ error: 'ID siswa tidak valid.' }, { status: 400 })
  }

  const month = Number(searchParams.get('bulan') || 0)
  const year = Number(searchParams.get('tahun') || 0)
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 2000) {
    return NextResponse.json({ error: 'Periode bulan/tahun tidak valid.' }, { status: 400 })
  }

  const { data: sessionData, error: sessionError } = await supabase
    .from('sesi_siswa')
    .select(`
      id,
      sesi_id,
      siswa_id,
      hadir,
      materi,
      deskripsi,
      kelebihan,
      kelemahan,
      rekomendasi,
      sesi:sesi (
        id,
        tanggal,
        mapel,
        status,
        tentor_id
      )
    `)
    .eq('siswa_id', studentId)

  if (sessionError) {
    return NextResponse.json({ error: sessionError.message }, { status: 500 })
  }

  const monthlySessions = (sessionData || []).filter((item: any) => {
    const sesi = Array.isArray(item.sesi) ? item.sesi[0] : item.sesi
    if (!sesi?.tanggal) return false
    const date = new Date(`${sesi.tanggal}T00:00:00`)
    return date.getMonth() + 1 === month && date.getFullYear() === year
  })

  const sessionIds = monthlySessions.map((item: any) => item.id)
  let journals: any[] = []

  if (sessionIds.length > 0) {
    const { data: journalData, error: journalError } = await supabase
      .from('jurnal_siswa')
      .select(`
        id,
        sesi_siswa_id,
        jurnal_id,
        catatan,
        soal_tugas_url,
        soal_tugas_path,
        jurnal:jurnal (
          id,
          materi,
          catatan,
          ringkasan,
          catatan_umum,
          submitted_at,
          foto_url,
          foto_validasi_path
        )
      `)
      .in('sesi_siswa_id', sessionIds)

    if (journalError) {
      return NextResponse.json({ error: journalError.message }, { status: 500 })
    }

    journals = await Promise.all(
      (journalData || []).map(async (row: any) => {
        const jurnal = Array.isArray(row.jurnal) ? row.jurnal[0] : row.jurnal
        const soalPath = typeof row.soal_tugas_path === 'string'
          ? row.soal_tugas_path.replace(/^soal-tugas-siswa\//, '')
          : null
        const validasiPath = typeof jurnal?.foto_validasi_path === 'string'
          ? jurnal.foto_validasi_path.replace(/^validasi-sesi\//, '')
          : null

        const [soalSigned, validasiSigned] = await Promise.all([
          soalPath
            ? supabase.storage.from('soal-tugas-siswa').createSignedUrl(soalPath, 3600)
            : Promise.resolve(null),
          validasiPath
            ? supabase.storage.from('validasi-sesi').createSignedUrl(validasiPath, 3600)
            : Promise.resolve(null),
        ])

        return {
          ...row,
          soal_tugas_url: soalSigned?.data?.signedUrl ?? row.soal_tugas_url ?? null,
          jurnal: jurnal
            ? {
                ...jurnal,
                foto_url: validasiSigned?.data?.signedUrl ?? jurnal.foto_url ?? null,
              }
            : null,
        }
      })
    )
  }

  const { data: scoreData, error: scoreError } = await supabase
    .from('v_perkembangan_bulanan_indikator')
    .select('*')
    .eq('siswa_id', studentId)
    .eq('bulan', month)
    .eq('tahun', year)
    .order('mapel')
    .order('kode_indikator')

  if (scoreError) {
    return NextResponse.json({ error: scoreError.message }, { status: 500 })
  }

  return NextResponse.json({
    sessions: monthlySessions,
    journals,
    scores: scoreData ?? [],
  })
}
