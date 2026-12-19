import { NextRequest, NextResponse } from 'next/server'
import { getRoleContext } from '@/lib/authz'
import { createAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const context = await getRoleContext()
  if (!context || !context.roles.includes('finance') || context.activeRole !== 'finance') {
    return NextResponse.json({ error: 'Akses khusus Finance.' }, { status: 403 })
  }
  try {
    const body = await req.json()
    const students = body?.students
    const tariffs = body?.tariffs
    if (!Array.isArray(students) || students.length !== 135) {
      return NextResponse.json({ error: 'File harus memuat tepat 135 siswa.' }, { status: 400 })
    }
    if (!Array.isArray(tariffs) || tariffs.length > 10000) {
      return NextResponse.json({ error: 'Data tarif tidak valid.' }, { status: 400 })
    }
    const codes = students.map((row: any) => String(row?.kode_siswa ?? '').trim().toUpperCase())
    if (codes.some((code: string) => !/^S\d{3}$/.test(code)) || new Set(codes).size !== 135) {
      return NextResponse.json({ error: 'ID siswa harus unik dan berformat S001 sampai S999.' }, { status: 400 })
    }
    const normalizedStudents = students.map((row: any) => ({
      kode_siswa: String(row.kode_siswa).trim().toUpperCase(),
      nama: String(row.nama ?? '').trim(),
      kelas: String(row.kelas ?? '').trim(),
      aktif: row.aktif === true || String(row.aktif).toLowerCase() === 'true' || String(row.aktif).toLowerCase() === 'aktif',
      jenis_kelas: String(row.jenis_kelas ?? '').trim() || null,
      biaya_bimbel_awal: row.biaya_bimbel_awal === '' || row.biaya_bimbel_awal == null ? null : Number(row.biaya_bimbel_awal),
      tanggal_bergabung: row.tanggal_bergabung || null,
      keterangan: String(row.keterangan ?? '').trim() || null,
    }))
    if (normalizedStudents.some((row: any) => !row.nama || !row.kelas || (row.jenis_kelas !== null && !['Reguler', 'UTBK', 'Intensif'].includes(row.jenis_kelas)) || (row.biaya_bimbel_awal !== null && (!Number.isSafeInteger(row.biaya_bimbel_awal) || row.biaya_bimbel_awal < 0)))) {
      return NextResponse.json({ error: 'Nama, kelas, jenis kelas, atau biaya referensi tidak valid.' }, { status: 400 })
    }
    const normalizedTariffs = tariffs.map((row: any) => ({
      kode_siswa: String(row?.kode_siswa ?? '').trim().toUpperCase(),
      bulan: Number(row?.bulan), tahun: Number(row?.tahun), nominal: Number(row?.nominal),
    }))
    if (normalizedTariffs.some((row: any) => !codes.includes(row.kode_siswa) || !Number.isInteger(row.bulan) || row.bulan < 1 || row.bulan > 12 || !Number.isInteger(row.tahun) || row.tahun < 2000 || row.tahun > 2200 || !Number.isSafeInteger(row.nominal) || row.nominal < 0)) {
      return NextResponse.json({ error: 'Terdapat tarif yang tidak valid atau ID siswa tidak cocok.' }, { status: 400 })
    }
    const tariffKeys = normalizedTariffs.map((row: any) => `${row.kode_siswa}-${row.tahun}-${row.bulan}`)
    if (new Set(tariffKeys).size !== tariffKeys.length) {
      return NextResponse.json({ error: 'Ada tarif ganda untuk siswa dan periode yang sama.' }, { status: 400 })
    }
    const supabase = createAdminClient()
    const { data, error } = await supabase.rpc('finance_import_student_master', {
      p_students: normalizedStudents,
      p_tariffs: normalizedTariffs,
      p_actor: context.userId,
    })
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    return NextResponse.json({ success: true, result: data })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Import gagal diproses.' }, { status: 400 })
  }
}
