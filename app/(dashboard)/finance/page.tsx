import { redirect } from 'next/navigation'
import { getRoleContext } from '@/lib/authz'
import { createAdminClient } from '@/lib/supabase/admin'
import FinanceClient, { type FinancePackage, type FinanceTarget } from './FinanceClient'

export default async function FinancePage() {
  const context = await getRoleContext()
  if (!context) redirect('/login')
  if (!context.roles.includes('finance') || context.activeRole !== 'finance') {
    redirect('/unauthorized')
  }

  const jakartaParts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date())
  const month = Number(jakartaParts.find((part) => part.type === 'month')?.value)
  const year = Number(jakartaParts.find((part) => part.type === 'year')?.value)
  const startDate = `${year}-${String(month).padStart(2, '0')}-01`
  const nextMonth = new Date(year, month, 1)
  const endDate = `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, '0')}-01`

  const supabase = createAdminClient()
  const [transactionsRes, packagesRes, targetRes, studentsRes] = await Promise.all([
    supabase
      .from('transaksi_dana')
      .select('id, jenis, nominal, tanggal, deskripsi, status_transaksi')
      .neq('status_transaksi', 'void')
      .gte('tanggal', startDate)
      .lt('tanggal', endDate),
    supabase
      .from('finance_packages')
      .select('id, name, description, duration, price, is_active')
      .eq('is_active', true)
      .order('name'),
    supabase
      .from('finance_targets')
      .select('id, month, year, revenue_target, profit_target, notes')
      .eq('month', month)
      .eq('year', year)
      .maybeSingle(),
    supabase
      .from('siswa')
      .select('id', { count: 'exact', head: true })
      .eq('aktif', true),
  ])

  const transactions = transactionsRes.data ?? []
  const income = transactions
    .filter((row) => row.jenis === 'pemasukan')
    .reduce((sum, row) => sum + Number(row.nominal || 0), 0)
  const expenses = transactions
    .filter((row) => row.jenis === 'pengeluaran')
    .reduce((sum, row) => sum + Number(row.nominal || 0), 0)

  const packages = (packagesRes.data ?? []) as FinancePackage[]
  const target = (targetRes.data ?? null) as FinanceTarget | null
  const setupWarnings = [
    packagesRes.error ? 'Master paket belum tersedia. Jalankan migration_finance_multi_role.sql.' : '',
    targetRes.error ? 'Tabel target Finance belum tersedia. Jalankan migration_finance_multi_role.sql.' : '',
  ].filter(Boolean)

  return (
    <FinanceClient
      month={month}
      year={year}
      income={income}
      expenses={expenses}
      activeStudents={studentsRes.count ?? 0}
      packages={packages}
      target={target}
      setupWarning={setupWarnings.join(' ')}
    />
  )
}
