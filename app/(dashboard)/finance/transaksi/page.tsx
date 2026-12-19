import { redirect } from 'next/navigation'
import { getRoleContext } from '@/lib/authz'
import { createAdminClient } from '@/lib/supabase/admin'
import FinanceTransactionsClient, { type FinanceTransaction } from './FinanceTransactionsClient'

export default async function FinanceTransactionsPage() {
  const context = await getRoleContext()
  if (!context) redirect('/login')
  if (!context.roles.includes('finance') || context.activeRole !== 'finance') redirect('/unauthorized')

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('transaksi_dana')
    .select('id, jenis, kategori, sub_kategori, nominal, tanggal, deskripsi, metode_pembayaran, bank_tujuan, penerima, reference_no, status_transaksi, created_at')
    .order('tanggal', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(500)

  const transactions = (data ?? []) as FinanceTransaction[]
  return <FinanceTransactionsClient transactions={transactions} loadError={error?.message ?? ''} />
}
