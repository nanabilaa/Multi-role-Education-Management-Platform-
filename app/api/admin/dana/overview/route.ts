import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleContext } from '@/lib/authz'

export async function GET() {
  const context = await getRoleContext()
  const isAuthorized =
    context &&
    ((context.roles.includes('admin') && context.activeRole === 'admin') ||
      context.activeRole === 'superadmin' ||
      (context.roles.includes('finance') && context.activeRole === 'finance'))

  if (!isAuthorized) {
    return NextResponse.json({ error: 'Akses khusus Admin.' }, { status: 403 })
  }

  const supabase = createAdminClient()

  const [sppRes, siswaRes, tentorRes, transaksiRes] = await Promise.all([
    supabase
      .from('spp')
      .select(
        `
        id,
        siswa_id,
        bulan,
        tahun,
        nominal,
        dibayar,
        status,
        tanggal_bayar,
        tanggal_jatuh_tempo,
        keterangan,
        invoice_no,
        family_invoice_id,
        created_at,
        siswa:siswa_id (
          id,
          nama,
          kelas,
          jenis_kelas,
          sekolah
        )
      `
      )
      .order('created_at', { ascending: false }),

    supabase
      .from('siswa')
      .select('id, nama, kelas, jenis_kelas, sekolah, ortu_id, nama_ortu')
      .eq('aktif', true)
      .order('nama', { ascending: true }),

    supabase
      .from('profiles')
      .select('id, full_name, role')
      .eq('role', 'tentor')
      .order('full_name', { ascending: true }),

    supabase
      .from('transaksi_dana')
      .select('id, jenis, kategori, sub_kategori, nominal, tanggal, deskripsi, created_at')
      .order('tanggal', { ascending: false }),
  ])

  const firstError =
    sppRes.error?.message ||
    siswaRes.error?.message ||
    tentorRes.error?.message ||
    transaksiRes.error?.message

  if (firstError) {
    return NextResponse.json({ error: firstError }, { status: 500 })
  }

  return NextResponse.json({
    sppList: sppRes.data ?? [],
    siswaList: siswaRes.data ?? [],
    tentorList: tentorRes.data ?? [],
    transaksiList: transaksiRes.data ?? [],
  })
}
