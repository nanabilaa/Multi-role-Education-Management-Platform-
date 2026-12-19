import { NextRequest, NextResponse } from 'next/server'
import { getRoleContext } from '@/lib/authz'
import { createAdminClient } from '@/lib/supabase/admin'

export async function GET(req: NextRequest) {
  const context = await getRoleContext()
  if (!context || !context.roles.includes('finance') || context.activeRole !== 'finance') {
    return NextResponse.json({ error: 'Akses khusus Finance.' }, { status: 403 })
  }
  const year = Number(req.nextUrl.searchParams.get('year'))
  const month = Number(req.nextUrl.searchParams.get('month') ?? 0)
  if (!Number.isInteger(year) || year < 2000 || year > 2200 || !Number.isInteger(month) || month < 0 || month > 12) {
    return NextResponse.json({ error: 'Periode laporan tidak valid.' }, { status: 400 })
  }
  const start = month ? `${year}-${String(month).padStart(2, '0')}-01` : `${year}-01-01`
  const endDate = month ? new Date(Date.UTC(year, month, 1)) : new Date(Date.UTC(year + 1, 0, 1))
  const end = `${endDate.getUTCFullYear()}-${String(endDate.getUTCMonth() + 1).padStart(2, '0')}-01`
  const supabase = createAdminClient()
  const { data, error } = await supabase.from('transaksi_dana')
    .select('id,jenis,kategori,sub_kategori,nominal,tanggal,deskripsi,metode_pembayaran,bank_tujuan,status_transaksi')
    .eq('status_transaksi', 'posted').gte('tanggal', start).lt('tanggal', end)
    .order('tanggal', { ascending: true }).limit(10000)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const rows = data ?? []
  const monthly = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, income: 0, expenses: 0 }))
  const categories = new Map<string, number>()
  const methods = new Map<string, number>()
  const banks = new Map<string, number>()
  let income = 0, expenses = 0
  for (const row of rows) {
    const amount = Number(row.nominal || 0)
    const isIncome = row.jenis === 'pemasukan'
    if (isIncome) income += amount; else if (row.jenis === 'pengeluaran') expenses += amount
    const m = Number(String(row.tanggal).slice(5, 7))
    if (m >= 1 && m <= 12) monthly[m - 1][isIncome ? 'income' : 'expenses'] += amount
    const category = String(row.sub_kategori || row.kategori || 'Lain-lain')
    if (!isIncome) categories.set(category, (categories.get(category) ?? 0) + amount)
    const method = String(row.metode_pembayaran || 'Tidak ditentukan')
    methods.set(method, (methods.get(method) ?? 0) + amount)
    if (isIncome && row.bank_tujuan) banks.set(String(row.bank_tujuan), (banks.get(String(row.bank_tujuan)) ?? 0) + amount)
  }
  return NextResponse.json({
    year, month, income, expenses, net: income - expenses, transactionCount: rows.length,
    truncated: rows.length === 10000, monthly,
    categories: [...categories.entries()].map(([name, amount]) => ({ name, amount })).sort((a,b) => b.amount-a.amount),
    methods: [...methods.entries()].map(([name, amount]) => ({ name, amount })).sort((a,b) => b.amount-a.amount),
    banks: [...banks.entries()].map(([name, amount]) => ({ name, amount })).sort((a,b) => b.amount-a.amount),
    rows,
  })
}
