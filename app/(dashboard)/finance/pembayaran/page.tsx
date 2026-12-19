import { redirect } from 'next/navigation'
import { getRoleContext } from '@/lib/authz'
import { createAdminClient } from '@/lib/supabase/admin'
import FinancePaymentsClient, { type SppBill, type SppPayment } from './FinancePaymentsClient'

export default async function FinancePaymentsPage() {
  const context = await getRoleContext()
  if (!context) redirect('/login')
  if (!context.roles.includes('finance') || context.activeRole !== 'finance') redirect('/unauthorized')

  const supabase = createAdminClient()
  const [{ data: bills, error: billsError }, { data: payments, error: paymentsError }] = await Promise.all([
    supabase
      .from('spp')
      .select('id, siswa_id, bulan, tahun, nominal, dibayar, jumlah_bayar, status, tanggal_bayar, tanggal_jatuh_tempo, keterangan, siswa:siswa(id,kode_siswa,nama,kelas,jenis_kelas)')
      .order('tahun', { ascending: false })
      .order('bulan', { ascending: false })
      .limit(1500),
    supabase
      .from('transaksi_dana')
      .select('id, spp_id, siswa_id, nominal, tanggal, metode_pembayaran, bank_tujuan, reference_no, deskripsi, status_transaksi, created_at')
      .eq('kategori', 'spp')
      .eq('jenis', 'pemasukan')
      .order('tanggal', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(2000),
  ])

  return (
    <FinancePaymentsClient
      bills={(bills ?? []) as unknown as SppBill[]}
      payments={(payments ?? []) as SppPayment[]}
      loadError={[billsError?.message, paymentsError?.message].filter(Boolean).join(' | ')}
    />
  )
}
