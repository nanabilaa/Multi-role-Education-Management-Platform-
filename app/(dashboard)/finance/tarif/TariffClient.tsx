'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, CheckCircle2, ClipboardList, Download, Loader2, Save, Search, Sparkles } from 'lucide-react'

type Student = { id: string; kode_siswa: string | null; nama: string; kelas: string; jenis_kelas: string | null; biaya_bimbel_awal: number | null; aktif: boolean | null; tanggal_bergabung: string | null; created_at: string | null }
type Tariff = { id: string; siswa_id: string; nominal: number; catatan: string | null }
type Bill = { id: string; siswa_id: string; nominal: number; dibayar: number | null; jumlah_bayar: number | null; status: string | null }
type Row = Student & { nominal: string; catatan: string; bill: Bill | null }
const MONTHS = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember']
const money = (value: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value || 0)

export default function TariffClient({ initialMonth, initialYear }: { initialMonth: number; initialYear: number }) {
  const [month, setMonth] = useState(initialMonth)
  const [year, setYear] = useState(initialYear)
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [search, setSearch] = useState('')
  const [onlyActive, setOnlyActive] = useState(true)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true); setError(''); setNotice('')
    try {
      const response = await fetch(`/api/finance/tariffs?month=${month}&year=${year}`, { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok) throw new Error(data?.error || 'Data tarif gagal dimuat.')
      const tariffMap = new Map<string, Tariff>((data.tariffs ?? []).map((item: Tariff) => [item.siswa_id, item]))
      const billMap = new Map<string, Bill>((data.bills ?? []).map((item: Bill) => [item.siswa_id, item]))
      setRows((data.students ?? []).map((student: Student) => {
        const tariff = tariffMap.get(student.id)
        return { ...student, nominal: tariff ? String(tariff.nominal) : '', catatan: tariff?.catatan ?? '', bill: billMap.get(student.id) ?? null }
      }))
    } catch (err) { setError(err instanceof Error ? err.message : 'Data tarif gagal dimuat.') }
    finally { setLoading(false) }
  }, [month, year])

  useEffect(() => { void load() }, [load])

  const visibleRows = useMemo(() => rows.filter((row) =>
    (!onlyActive || row.aktif !== false) && `${row.kode_siswa ?? ''} ${row.nama} ${row.kelas} ${row.jenis_kelas ?? ''}`.toLowerCase().includes(search.toLowerCase())
  ), [rows, onlyActive, search])
  const configured = rows.filter((row) => row.nominal !== '').length
  const totalTariff = rows.filter((row) => row.aktif !== false).reduce((sum, row) => sum + (Number(row.nominal) || 0), 0)
  const billed = rows.filter((row) => row.bill).length

  function updateRow(id: string, patch: Partial<Row>) {
    setRows((current) => current.map((row) => row.id === id ? { ...row, ...patch } : row))
  }

  async function saveTariffs() {
    setSaving(true); setError(''); setNotice('')
    try {
      const payload = rows.map((row) => ({ siswa_id: row.id, nominal: row.nominal === '' ? null : Number(row.nominal), catatan: row.catatan }))
      if (payload.some((row) => row.nominal !== null && (!Number.isSafeInteger(row.nominal) || row.nominal < 0 || row.nominal > 2147483647))) throw new Error('Pastikan semua nominal tarif berupa angka bulat dan tidak negatif.')
      const response = await fetch('/api/finance/tariffs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ month, year, rows: payload }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data?.error || 'Tarif gagal disimpan.')
      setNotice(`${data.saved} tarif berhasil disimpan untuk ${MONTHS[month - 1]} ${year}.`)
      await load()
    } catch (err) { setError(err instanceof Error ? err.message : 'Tarif gagal disimpan.') }
    finally { setSaving(false) }
  }

  async function generateBills() {
    if (!window.confirm(`Generate tagihan ${MONTHS[month - 1]} ${year} untuk seluruh siswa aktif yang sudah memiliki tarif? Tagihan yang sudah ada tidak akan dibuat ulang.`)) return
    setGenerating(true); setError(''); setNotice('')
    try {
      const response = await fetch('/api/finance/generate-bills', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ month, year }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data?.error || 'Generate tagihan gagal.')
      const result = data.result ?? {}
      setNotice(`Generate selesai: ${result.created_count ?? 0} tagihan baru, ${result.skipped_count ?? 0} sudah tersedia/dilewati, ${result.no_tariff_count ?? 0} siswa aktif belum memiliki tarif.`)
      await load()
    } catch (err) { setError(err instanceof Error ? err.message : 'Generate tagihan gagal.') }
    finally { setGenerating(false) }
  }

  function downloadCsv() {
    const header = ['ID Siswa','Nama Siswa','Kelas','Status','Periode','Tarif','Status Tagihan','Sudah Dibayar','Sisa Tagihan']
    const csvRows = [header, ...visibleRows.map((row) => {
      const paid = Math.max(Number(row.bill?.dibayar ?? 0), Number(row.bill?.jumlah_bayar ?? 0))
      const amount = Number(row.bill?.nominal ?? row.nominal ?? 0)
      return [row.id, row.nama, row.kelas, row.aktif === false ? 'Nonaktif' : 'Aktif', `${MONTHS[month - 1]} ${year}`, row.nominal, row.bill ? (paid >= amount ? 'LUNAS' : paid > 0 ? 'BELUM LUNAS' : 'BELUM BAYAR') : 'BELUM DIGENERATE', paid, Math.max(amount - paid, 0)]
    })]
    const content = '\ufeff' + csvRows.map((line) => line.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n')
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' }); const url = URL.createObjectURL(blob)
    const link = document.createElement('a'); link.href = url; link.download = `tarif-${year}-${String(month).padStart(2, '0')}.csv`; link.click(); URL.revokeObjectURL(url)
  }

  return <div className="space-y-6">
    <section className="rounded-[28px] bg-gradient-to-r from-[#063D27] to-[#0B5738] p-6 text-white shadow-lg sm:p-8">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/65">Master tarif dan tagihan</p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-3xl font-black tracking-tight">Tarif Siswa per Periode</h1><p className="mt-2 text-sm text-white/70">Atur nominal setiap siswa untuk setiap bulan tanpa mengubah periode sebelumnya.</p></div><div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3"><p className="text-xs text-white/65">Periode aktif</p><p className="mt-1 text-xl font-black">{MONTHS[month - 1]} {year}</p></div></div>
    </section>
    {notice && <div className="flex gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"><CheckCircle2 className="h-5 w-5 shrink-0"/>{notice}</div>}
    {error && <div className="flex gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"><AlertCircle className="h-5 w-5 shrink-0"/>{error}</div>}
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Summary label="Jumlah siswa" value={rows.length.toLocaleString('id-ID')}/><Summary label="Tarif terisi" value={`${configured} / ${rows.length}`}/><Summary label="Total tarif siswa aktif" value={money(totalTariff)}/><Summary label="Tagihan sudah dibuat" value={`${billed} siswa`}/>
    </section>
    <section className="rounded-3xl border border-[#E4EBE2] bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><h2 className="text-lg font-extrabold text-slate-900">Pengaturan periode</h2><p className="mt-1 text-xs text-slate-500">Tarif disimpan per siswa dan periode.</p></div><div className="grid grid-cols-2 gap-2"><label className="text-xs font-bold text-slate-600">Bulan<select value={month} onChange={(e) => setMonth(Number(e.target.value))} className="mt-1 block h-10 rounded-xl border border-slate-200 px-3 text-sm">{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></label><label className="text-xs font-bold text-slate-600">Tahun<input type="number" min="2000" max="2100" value={year} onChange={(e) => setYear(Number(e.target.value))} className="mt-1 block h-10 w-28 rounded-xl border border-slate-200 px-3 text-sm"/></label></div></div>
      <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_auto_auto]"><div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400"/><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama atau kelas siswa..." className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm"/></div><label className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600"><input type="checkbox" checked={onlyActive} onChange={(e) => setOnlyActive(e.target.checked)}/>Siswa aktif saja</label><button onClick={downloadCsv} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"><Download className="h-4 w-4"/>Export CSV</button></div>
      <div className="mt-4 flex flex-wrap gap-2"><button onClick={saveTariffs} disabled={saving || loading} className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#063D27] px-4 text-sm font-bold text-white hover:bg-[#0B5738] disabled:opacity-50"><Save className="h-4 w-4"/>{saving ? 'Menyimpan...' : 'Simpan tarif'}</button><button onClick={generateBills} disabled={generating || loading} className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"><Sparkles className="h-4 w-4"/>{generating ? 'Membuat tagihan...' : 'Generate tagihan periode'}</button></div>
      <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200"><table className="w-full min-w-[920px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">ID / Siswa</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Tanggal bergabung</th><th className="px-4 py-3">Tarif periode (Rp)</th><th className="px-4 py-3">Status tagihan</th><th className="px-4 py-3">Sudah dibayar</th><th className="px-4 py-3">Sisa</th></tr></thead><tbody className="divide-y divide-slate-100">{loading ? <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-500"><Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin"/>Memuat data siswa...</td></tr> : visibleRows.length === 0 ? <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-500">Tidak ada siswa yang cocok.</td></tr> : visibleRows.map((row) => { const paid = Math.max(Number(row.bill?.dibayar ?? 0), Number(row.bill?.jumlah_bayar ?? 0)); const amount = Number(row.bill?.nominal ?? row.nominal ?? 0); const remaining = Math.max(amount - paid, 0); const status = !row.bill ? 'Belum digenerate' : paid >= amount ? 'Lunas' : paid > 0 ? 'Belum lunas' : 'Belum bayar'; return <tr key={row.id} className="hover:bg-slate-50/70"><td className="px-4 py-3"><p className="font-bold text-slate-900">{row.nama}</p><p className="text-xs text-slate-500">{row.kode_siswa ?? row.id.slice(0, 8)} · {row.kelas}{row.jenis_kelas ? ` · ${row.jenis_kelas}` : ''}</p></td><td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${row.aktif === false ? 'bg-slate-100 text-slate-600' : 'bg-emerald-50 text-emerald-700'}`}>{row.aktif === false ? 'Nonaktif' : 'Aktif'}</span></td><td className="px-4 py-3 text-xs text-slate-600">{row.tanggal_bergabung ?? row.created_at?.slice(0, 10) ?? '—'}</td><td className="px-4 py-3"><input aria-label={`Tarif ${row.nama}`} type="number" min="0" step="1000" value={row.nominal} onChange={(e) => updateRow(row.id, { nominal: e.target.value })} placeholder="Belum diatur" className="h-9 w-36 rounded-lg border border-slate-200 px-3 text-right font-semibold"/></td><td className="px-4 py-3"><span className={`text-xs font-bold ${status === 'Lunas' ? 'text-emerald-700' : status === 'Belum lunas' ? 'text-amber-700' : 'text-slate-500'}`}>{status}</span></td><td className="px-4 py-3 text-xs font-semibold text-slate-700">{row.bill ? money(paid) : '—'}</td><td className="px-4 py-3 text-xs font-bold text-slate-900">{row.bill ? money(remaining) : '—'}</td></tr> })}</tbody></table></div>
      <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-slate-500"><ClipboardList className="mt-0.5 h-4 w-4 shrink-0"/>Kosong berarti belum ada tarif yang ditetapkan. Tarif nol tidak membuat tagihan. Mengosongkan tarif akan menghapus pengaturan tarif jika tagihan periode tersebut belum dibuat; tarif yang sudah memiliki tagihan tidak dapat dikosongkan. Generate hanya membuat tagihan bagi siswa aktif yang sudah bergabung pada akhir periode dan sudah memiliki tarif lebih dari nol. Tagihan yang sudah ada tidak akan diduplikasi.</p>
    </section>
  </div>
}

function Summary({ label, value }: { label: string; value: string }) { return <div className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-xs font-semibold text-slate-500">{label}</p><p className="mt-2 text-xl font-black text-slate-900">{value}</p></div> }
