import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleContext } from '@/lib/authz'

async function financeContext() {
  const context = await getRoleContext()
  if (!context || !context.roles.includes('finance') || context.activeRole !== 'finance') return null
  return context
}

export async function GET(req: NextRequest) {
  const context = await financeContext()
  if (!context) return NextResponse.json({ error: 'Akses khusus Finance.' }, { status: 403 })
  const month = Number(req.nextUrl.searchParams.get('month'))
  const year = Number(req.nextUrl.searchParams.get('year'))
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 2000 || year > 2100) {
    return NextResponse.json({ error: 'Periode tidak valid.' }, { status: 400 })
  }
  const supabase = createAdminClient()
  const [studentsRes, tariffsRes, billsRes] = await Promise.all([
    supabase.from('siswa').select('id,kode_siswa,nama,kelas,jenis_kelas,biaya_bimbel_awal,aktif,tanggal_bergabung,created_at').order('kode_siswa', { ascending: true, nullsFirst: false }).order('nama'),
    supabase.from('finance_student_tariffs').select('id,siswa_id,bulan,tahun,nominal,catatan').eq('bulan', month).eq('tahun', year),
    supabase.from('spp').select('id,siswa_id,nominal,dibayar,jumlah_bayar,status').eq('bulan', month).eq('tahun', year),
  ])
  const failure = studentsRes.error || tariffsRes.error || billsRes.error
  if (failure) return NextResponse.json({ error: failure.message }, { status: 500 })
  return NextResponse.json({ students: studentsRes.data ?? [], tariffs: tariffsRes.data ?? [], bills: billsRes.data ?? [] })
}

export async function POST(req: NextRequest) {
  const context = await financeContext()
  if (!context) return NextResponse.json({ error: 'Akses khusus Finance.' }, { status: 403 })
  try {
    const body = await req.json()
    const month = Number(body?.month)
    const year = Number(body?.year)
    const rows = body?.rows
    if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 2000 || year > 2100) {
      return NextResponse.json({ error: 'Periode tidak valid.' }, { status: 400 })
    }
    if (!Array.isArray(rows) || rows.length > 1000) return NextResponse.json({ error: 'Daftar tarif tidak valid.' }, { status: 400 })
    const normalized = rows.map((row: any) => ({
      siswa_id: String(row?.siswa_id ?? ''),
      nominal: row?.nominal === null || row?.nominal === '' || row?.nominal === undefined ? null : Number(row.nominal),
      catatan: String(row?.catatan ?? '').trim().slice(0, 500) || null,
    }))
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    if (normalized.some((row: any) => !uuid.test(row.siswa_id) || (row.nominal !== null && (!Number.isSafeInteger(row.nominal) || row.nominal < 0 || row.nominal > 2147483647)))) {
      return NextResponse.json({ error: 'Setiap ID siswa harus valid dan tarif harus kosong atau bilangan bulat 0 sampai 2.147.483.647.' }, { status: 400 })
    }
    if (new Set(normalized.map((row: any) => row.siswa_id)).size !== normalized.length) {
      return NextResponse.json({ error: 'Ada siswa yang tercantum lebih dari sekali.' }, { status: 400 })
    }
    const supabase = createAdminClient()
    const { data, error } = await supabase.rpc('finance_save_student_tariffs', {
      p_bulan: month, p_tahun: year, p_rows: normalized, p_actor: context.userId,
    })
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    await supabase.from('cbs_audit_logs').insert({
      actor_id: context.userId,
      action: 'finance.student_tariffs.saved',
      target_table: 'finance_student_tariffs',
      target_id: `${year}-${String(month).padStart(2, '0')}`,
      detail: `${Number(data ?? 0)} baris tarif diproses untuk periode ${month}/${year}.`,
    })
    return NextResponse.json({ success: true, saved: Number(data ?? 0) })
  } catch {
    return NextResponse.json({ error: 'Permintaan penyimpanan tarif tidak valid.' }, { status: 400 })
  }
}
