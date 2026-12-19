'use client'

import { useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Save, Target, TrendingUp, Wallet } from 'lucide-react'

export type FinancePackage = {
  id: string
  name: string
  description: string | null
  duration: string | null
  price: number
  is_active: boolean
}

export type FinanceTarget = {
  id: string
  month: number
  year: number
  revenue_target: number
  profit_target: number | null
  notes: string | null
}

type ScenarioItem = {
  package_id: string
  package_name: string
  simulated_price: number
  target_students: number
}

const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

function currency(value: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value || 0)
}

export default function FinanceClient({
  month,
  year,
  income,
  expenses,
  activeStudents,
  packages,
  target,
  setupWarning,
}: {
  month: number
  year: number
  income: number
  expenses: number
  activeStudents: number
  packages: FinancePackage[]
  target: FinanceTarget | null
  setupWarning: string
}) {
  const [targetRevenue, setTargetRevenue] = useState(String(target?.revenue_target ?? 0))
  const [profitTarget, setProfitTarget] = useState(String(target?.profit_target ?? ''))
  const [targetNotes, setTargetNotes] = useState(target?.notes ?? '')
  const [scenarioName, setScenarioName] = useState('Strategi pendapatan bulanan')
  const [scenarioNotes, setScenarioNotes] = useState('')
  const [items, setItems] = useState<ScenarioItem[]>(
    packages.map((item) => ({
      package_id: item.id,
      package_name: item.name,
      simulated_price: Number(item.price),
      target_students: 0,
    }))
  )
  const [savingTarget, setSavingTarget] = useState(false)
  const [savingScenario, setSavingScenario] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const targetValue = Math.max(0, Number(targetRevenue) || 0)
  const gap = Math.max(0, targetValue - income)
  const projected = useMemo(
    () => items.reduce((sum, item) => sum + item.simulated_price * item.target_students, 0),
    [items]
  )
  const totalProjection = income + projected
  const progress = targetValue > 0 ? Math.min(100, (income / targetValue) * 100) : 0
  const netCashFlow = income - expenses
  const selectedItems = items.filter((item) => item.target_students > 0)

  function updateItem(index: number, patch: Partial<ScenarioItem>) {
    setItems((previous) => previous.map((item, itemIndex) =>
      itemIndex === index ? { ...item, ...patch } : item
    ))
  }

  async function saveTarget() {
    setSavingTarget(true)
    setMessage('')
    setError('')
    try {
      const response = await fetch('/api/finance/targets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          month,
          year,
          revenue_target: targetValue,
          profit_target: profitTarget === '' ? null : Number(profitTarget),
          notes: targetNotes,
        }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error || 'Target gagal disimpan.')
      setMessage('Target bulanan berhasil disimpan.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Target gagal disimpan.')
    } finally {
      setSavingTarget(false)
    }
  }

  async function saveScenario() {
    setSavingScenario(true)
    setMessage('')
    setError('')
    try {
      if (selectedItems.length === 0) {
        throw new Error('Tentukan jumlah target siswa pada minimal satu paket.')
      }
      const response = await fetch('/api/finance/scenarios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: scenarioName,
          month,
          year,
          notes: scenarioNotes,
          items: selectedItems,
        }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error || 'Skenario gagal disimpan.')
      setMessage('Skenario strategi berhasil disimpan sebagai rekomendasi.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Skenario gagal disimpan.')
    } finally {
      setSavingScenario(false)
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-[28px] bg-gradient-to-r from-[#063D27] to-[#0B5738] p-6 text-white shadow-lg sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/65">Perencanaan keuangan</p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Finance Dashboard</h1>
            <p className="mt-2 text-sm text-white/70">{MONTHS[month - 1]} {year} · Data aktual terhubung dengan pencatatan Admin</p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3">
            <p className="text-xs text-white/65">Siswa aktif</p>
            <p className="mt-1 text-2xl font-black">{activeStudents.toLocaleString('id-ID')}</p>
          </div>
        </div>
      </section>

      {setupWarning && (
        <div className="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <p>{setupWarning}</p>
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={<TrendingUp className="h-5 w-5" />} label="Pendapatan aktual" value={currency(income)} />
        <Metric icon={<Wallet className="h-5 w-5" />} label="Pengeluaran aktual" value={currency(expenses)} />
        <Metric icon={<Wallet className="h-5 w-5" />} label="Arus kas bersih" value={currency(netCashFlow)} />
        <Metric icon={<Target className="h-5 w-5" />} label="Kekurangan target" value={currency(gap)} />
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
        <div className="rounded-3xl border border-[#E4EBE2] bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-emerald-50 p-3 text-emerald-800"><Target className="h-5 w-5" /></div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">Target bulanan</h2>
              <p className="text-xs text-slate-500">{MONTHS[month - 1]} {year}</p>
            </div>
          </div>
          <label className="mt-5 block text-xs font-bold text-slate-600">Target pendapatan (Rp)</label>
          <input type="number" min="0" value={targetRevenue} onChange={(event) => setTargetRevenue(event.target.value)} className="mt-2 h-12 w-full rounded-xl border border-slate-200 px-4 text-lg font-bold outline-none focus:border-emerald-600" />
          <label className="mt-4 block text-xs font-bold text-slate-600">Target laba bersih (opsional, Rp)</label>
          <input type="number" min="0" value={profitTarget} onChange={(event) => setProfitTarget(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-4 outline-none focus:border-emerald-600" />
          <label className="mt-4 block text-xs font-bold text-slate-600">Catatan perencanaan</label>
          <textarea value={targetNotes} onChange={(event) => setTargetNotes(event.target.value)} rows={3} className="mt-2 w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-emerald-600" placeholder="Contoh: fokus penambahan siswa paket UTBK." />
          <button onClick={saveTarget} disabled={savingTarget} className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#063D27] px-4 text-sm font-bold text-white hover:bg-[#0B5738] disabled:opacity-50">
            <Save className="h-4 w-4" />{savingTarget ? 'Menyimpan...' : 'Simpan target'}
          </button>
          <div className="mt-5">
            <div className="flex justify-between text-xs font-bold text-slate-600">
              <span>Realisasi pendapatan</span><span>{progress.toFixed(1)}%</span>
            </div>
            <div className="mt-2 h-3 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${progress}%` }} />
            </div>
            <p className="mt-2 text-xs text-slate-500">{currency(income)} dari target {currency(targetValue)}</p>
          </div>
        </div>

        <div className="rounded-3xl border border-[#E4EBE2] bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">Simulasi strategi paket</h2>
              <p className="mt-1 text-xs text-slate-500">Harga dan jumlah siswa di sini hanya mengubah simulasi, bukan harga aktual.</p>
            </div>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">Simulasi</span>
          </div>

          {packages.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
              Belum ada paket aktif. Admin perlu menambahkan paket pada menu Master Paket.
            </div>
          ) : (
            <div className="mt-5 space-y-3">
              {items.map((item, index) => (
                <div key={item.package_id} className="rounded-2xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900">{item.package_name}</p>
                      <p className="text-xs text-slate-500">Harga master: {currency(Number(packages[index]?.price ?? 0))}</p>
                    </div>
                    <p className="text-sm font-extrabold text-emerald-800">{currency(item.simulated_price * item.target_students)}</p>
                  </div>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <label className="text-xs font-bold text-slate-600">Harga simulasi (Rp)
                      <input type="number" min="0" placeholder="0" value={item.simulated_price || ''} onChange={(event) => updateItem(index, { simulated_price: Math.max(0, Number(event.target.value) || 0) })} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-900" />
                    </label>
                    <label className="text-xs font-bold text-slate-600">Target siswa baru
                      <input type="number" min="0" placeholder="0" value={item.target_students || ''} onChange={(event) => updateItem(index, { target_students: Math.max(0, Math.floor(Number(event.target.value) || 0)) })} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-900" />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          )}

          {gap > 0 && items.some((item) => item.simulated_price > 0) && (
            <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <p className="text-sm font-extrabold text-amber-950">Alternatif kebutuhan siswa</p>
              <p className="mt-1 text-xs leading-5 text-amber-900">Jika kekurangan target ditutup hanya melalui satu jenis paket, berikut estimasi minimal siswa baru berdasarkan harga simulasi.</p>
              <div className="mt-3 space-y-2">
                {items.filter((item) => item.simulated_price > 0).map((item) => (
                  <div key={item.package_id} className="flex items-center justify-between gap-3 text-xs">
                    <span className="font-semibold text-amber-950">{item.package_name}</span>
                    <strong className="whitespace-nowrap text-amber-950">{Math.ceil(gap / item.simulated_price)} siswa</strong>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-5 rounded-2xl bg-slate-50 p-4">
            <div className="flex justify-between text-sm"><span className="text-slate-600">Tambahan dari strategi</span><strong>{currency(projected)}</strong></div>
            <div className="mt-2 flex justify-between text-sm"><span className="text-slate-600">Total proyeksi pendapatan</span><strong>{currency(totalProjection)}</strong></div>
            <div className="mt-3 flex items-center gap-2 text-sm font-bold">
              {totalProjection >= targetValue && targetValue > 0
                ? <><CheckCircle2 className="h-4 w-4 text-emerald-700" /><span className="text-emerald-800">Target tercapai dalam simulasi</span></>
                : <><AlertTriangle className="h-4 w-4 text-amber-700" /><span className="text-amber-800">Sisa target {currency(Math.max(0, targetValue - totalProjection))}</span></>}
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-bold text-slate-600">Nama skenario
              <input value={scenarioName} onChange={(event) => setScenarioName(event.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-900" />
            </label>
            <label className="text-xs font-bold text-slate-600">Catatan rekomendasi
              <input value={scenarioNotes} onChange={(event) => setScenarioNotes(event.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-900" placeholder="Strategi promosi atau akuisisi siswa" />
            </label>
          </div>
          <button onClick={saveScenario} disabled={savingScenario || selectedItems.length === 0} className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#0B5738] px-4 text-sm font-bold text-[#063D27] hover:bg-emerald-50 disabled:opacity-50">
            <Save className="h-4 w-4" />{savingScenario ? 'Menyimpan...' : 'Simpan skenario rekomendasi'}
          </button>
        </div>
      </section>

      {message && <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{message}</p>}
      {error && <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
      <p className="text-xs leading-5 text-slate-500">Catatan: angka pendapatan dan pengeluaran berasal dari transaksi aktual Admin pada bulan berjalan. Proyeksi paket merupakan estimasi omzet, belum dikurangi biaya operasional atau diskon.</p>
    </div>
  )
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-[#E4EBE2] bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2 text-emerald-800">{icon}<span className="text-xs font-bold text-slate-500">{label}</span></div>
      <p className="mt-3 text-xl font-black tracking-tight text-slate-900">{value}</p>
    </div>
  )
}
