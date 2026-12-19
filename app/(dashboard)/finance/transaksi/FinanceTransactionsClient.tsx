'use client'

import { useMemo, useState, type FormEvent } from 'react'
import { ArrowDownLeft, ArrowUpRight, Ban, Check, CirclePlus, Pencil, RefreshCw, Search, Wallet } from 'lucide-react'
import { BANK_OPTIONS, EXPENSE_CATEGORIES, INCOME_CATEGORIES, ROUTINE_EXPENSE_CATEGORIES } from '@/lib/finance-categories'
import ExportDocumentButtons from '@/components/ui/ExportDocumentButtons'

export type FinanceTransaction = {
  id: string
  jenis: 'pemasukan' | 'pengeluaran'
  kategori: string
  sub_kategori: string | null
  nominal: number
  tanggal: string
  deskripsi: string | null
  metode_pembayaran: 'Cash' | 'Transfer' | null
  bank_tujuan: string | null
  penerima: string | null
  reference_no: string | null
  status_transaksi: 'posted' | 'void'
  created_at: string
}

type Draft = Omit<FinanceTransaction, 'id' | 'created_at' | 'status_transaksi'>

const today = () => {
  const date = new Date()
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
const emptyDraft = (): Draft => ({
  jenis: 'pemasukan', kategori: 'custom', sub_kategori: '', nominal: 0,
  tanggal: today(), deskripsi: '', metode_pembayaran: 'Cash', bank_tujuan: '',
  penerima: '', reference_no: '',
})
const money = (value: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value || 0))

export default function FinanceTransactionsClient({ transactions, loadError }: { transactions: FinanceTransaction[]; loadError: string }) {
  const [rows, setRows] = useState(transactions)
  const [draft, setDraft] = useState<Draft>(emptyDraft())
  const [editingId, setEditingId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('semua')
  const [status, setStatus] = useState('posted')
  const [busy, setBusy] = useState(false)
  const [customCategory, setCustomCategory] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(loadError)

  const filtered = useMemo(() => rows.filter((row) => {
    const text = `${row.sub_kategori ?? ''} ${row.deskripsi ?? ''} ${row.penerima ?? ''} ${row.reference_no ?? ''}`.toLowerCase()
    return (kind === 'semua' || row.jenis === kind) && (status === 'semua' || row.status_transaksi === status) && (!query || text.includes(query.toLowerCase()))
  }), [rows, kind, status, query])
  const activeRows = rows.filter((row) => row.status_transaksi === 'posted')
  const totalIncome = activeRows.filter((row) => row.jenis === 'pemasukan').reduce((sum, row) => sum + Number(row.nominal), 0)
  const totalExpense = activeRows.filter((row) => row.jenis === 'pengeluaran').reduce((sum, row) => sum + Number(row.nominal), 0)

  function resetForm() { setDraft(emptyDraft()); setEditingId(null); setCustomCategory(false) }
  function editRow(row: FinanceTransaction) {
    const list = row.jenis === 'pemasukan' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES
    const isStandard = Boolean(row.sub_kategori && (list as readonly string[]).includes(row.sub_kategori))
    setEditingId(row.id)
    setCustomCategory(Boolean(row.sub_kategori && !isStandard))
    setDraft({
      jenis: row.jenis, kategori: row.kategori, sub_kategori: row.sub_kategori ?? '',
      nominal: Number(row.nominal), tanggal: row.tanggal, deskripsi: row.deskripsi ?? '',
      metode_pembayaran: row.metode_pembayaran, bank_tujuan: row.bank_tujuan ?? '',
      penerima: row.penerima ?? '', reference_no: row.reference_no ?? '',
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('')
    try {
      const response = await fetch('/api/finance/transactions', {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, id: editingId }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Transaksi gagal disimpan.')
      setMessage(editingId ? 'Transaksi berhasil diperbarui.' : 'Transaksi berhasil dicatat.')
      window.location.reload()
    } catch (err) { setError(err instanceof Error ? err.message : 'Terjadi kesalahan.') }
    finally { setBusy(false) }
  }

  async function voidRow(row: FinanceTransaction) {
    if (!window.confirm(`Batalkan transaksi ${money(row.nominal)}? Riwayat akan tetap disimpan.`)) return
    setBusy(true); setError(''); setMessage('')
    try {
      const response = await fetch('/api/finance/transactions', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: row.id }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Transaksi gagal dibatalkan.')
      setRows((previous) => previous.map((item) => item.id === row.id ? { ...item, status_transaksi: 'void' } : item))
      setMessage('Transaksi dibatalkan. Jejak audit tetap tersimpan.')
    } catch (err) { setError(err instanceof Error ? err.message : 'Terjadi kesalahan.') }
    finally { setBusy(false) }
  }

  return <div className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-xs font-bold uppercase tracking-[.16em] text-emerald-800">Finance · Buku transaksi</p><h1 className="mt-1 text-3xl font-black text-slate-900">Pemasukan & Pengeluaran</h1><p className="mt-2 text-sm text-slate-500">Satu catatan untuk setiap transaksi kas atau transfer. Pembatalan mempertahankan riwayat.</p></div>
      <div className="flex flex-wrap items-center gap-2">
        <ExportDocumentButtons
          compact
          title="Laporan Pemasukan & Pengeluaran CBS"
          subtitle={`Menampilkan ${filtered.length} transaksi`}
          filename="transaksi-keuangan-cbs"
          summary={[
            { label: 'Pemasukan', value: money(totalIncome) },
            { label: 'Pengeluaran', value: money(totalExpense) },
            { label: 'Saldo Bersih', value: money(totalIncome - totalExpense) },
          ]}
          columns={[
            { header: 'Tanggal', key: 'tanggal' },
            { header: 'Jenis', key: 'jenis' },
            { header: 'Kategori', key: 'kategori' },
            { header: 'Metode / Bank', key: 'metode' },
            { header: 'Nominal', key: 'nominal', align: 'right' },
            { header: 'Penerima / Sumber', key: 'penerima' },
            { header: 'Keterangan', key: 'deskripsi' },
          ]}
          rows={filtered.map((r) => ({
            tanggal: r.tanggal,
            jenis: r.jenis === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran',
            kategori: r.sub_kategori || r.kategori || '-',
            metode: `${r.metode_pembayaran || '-'}${r.bank_tujuan ? ` · ${r.bank_tujuan}` : ''}`,
            nominal: money(Number(r.nominal)),
            penerima: r.penerima || '-',
            deskripsi: r.deskripsi || '-',
          }))}
        />
        <button onClick={() => window.location.reload()} className="inline-flex h-9 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700"><RefreshCw className="h-4 w-4"/>Muat ulang</button>
      </div>
    </div>

    <section className="grid gap-3 sm:grid-cols-3">
      <Metric title="Pemasukan tercatat" value={money(totalIncome)} icon={<ArrowDownLeft className="h-5 w-5"/>}/>
      <Metric title="Pengeluaran tercatat" value={money(totalExpense)} icon={<ArrowUpRight className="h-5 w-5"/>}/>
      <Metric title="Saldo bersih" value={money(totalIncome - totalExpense)} icon={<Wallet className="h-5 w-5"/>}/>
    </section>

    <form onSubmit={submit} className="rounded-3xl border border-[#E4EBE2] bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5 flex items-center justify-between gap-3"><div><h2 className="text-lg font-extrabold text-slate-900">{editingId ? 'Ubah transaksi' : 'Catat transaksi baru'}</h2><p className="text-xs text-slate-500">Kolom bertanda * wajib diisi.</p></div>{editingId && <button type="button" onClick={resetForm} className="text-sm font-bold text-slate-500">Batal edit</button>}</div>
      {draft.jenis === 'pengeluaran' && (
        <div className="mb-4 rounded-2xl border border-emerald-100 bg-emerald-50/50 p-3">
          <p className="mb-2 text-xs font-bold text-emerald-900">Pilih cepat pengeluaran rutin:</p>
          <div className="flex flex-wrap gap-1.5">
            {ROUTINE_EXPENSE_CATEGORIES.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => { setCustomCategory(false); setDraft({ ...draft, sub_kategori: item }) }}
                className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                  draft.sub_kategori === item
                    ? 'border-[#063D27] bg-[#063D27] text-white'
                    : 'border-emerald-200 bg-white text-emerald-800 hover:bg-emerald-100'
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Jenis transaksi *"><select value={draft.jenis} onChange={(e) => { const nextKind = e.target.value as Draft['jenis']; setCustomCategory(false); setDraft({ ...draft, jenis: nextKind, sub_kategori: '' }) }} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-emerald-600"><option value="pemasukan">Pemasukan</option><option value="pengeluaran">Pengeluaran</option></select></Field>
        <Field label="Kategori *">
          {customCategory ? (
            <div className="mt-1.5 flex gap-2">
              <input required maxLength={100} value={draft.sub_kategori ?? ''} onChange={(e) => setDraft({ ...draft, sub_kategori: e.target.value })} placeholder="Tulis kategori..." className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-emerald-600"/>
              <button type="button" onClick={() => { setCustomCategory(false); setDraft({ ...draft, sub_kategori: '' }) }} className="shrink-0 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-600">Daftar</button>
            </div>
          ) : (
            <select required value={draft.sub_kategori ?? ''} onChange={(e) => { if (e.target.value === '__custom__') { setCustomCategory(true); setDraft({ ...draft, sub_kategori: '' }) } else { setDraft({ ...draft, sub_kategori: e.target.value }) } }} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-emerald-600">
              <option value="">Pilih kategori</option>
              {(draft.jenis === 'pemasukan' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((category) => (
                <option key={category} value={category}>{category}</option>
              ))}
              <option value="__custom__">+ Tulis kategori lain...</option>
            </select>
          )}
        </Field>
        <Field label="Tanggal transaksi *"><input required type="date" value={draft.tanggal} onChange={(e) => setDraft({ ...draft, tanggal: e.target.value })} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-emerald-600"/></Field>
        <Field label="Nominal (Rp) *"><input required min="1" step="1" type="number" value={draft.nominal || ''} onChange={(e) => setDraft({ ...draft, nominal: Number(e.target.value) })} placeholder="0" className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-emerald-600"/></Field>
        <Field label="Metode pembayaran"><select value={draft.metode_pembayaran ?? 'Cash'} onChange={(e) => setDraft({ ...draft, metode_pembayaran: e.target.value as Draft['metode_pembayaran'], bank_tujuan: e.target.value === 'Cash' ? '' : draft.bank_tujuan })} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-emerald-600"><option value="Cash">Cash / Tunai</option><option value="Transfer">Transfer</option></select></Field>
        {draft.metode_pembayaran === 'Transfer' && <Field label="Bank tujuan *"><input required list="finance-bank-options" value={draft.bank_tujuan ?? ''} onChange={(e) => setDraft({ ...draft, bank_tujuan: e.target.value })} placeholder="BRI / Mandiri / BankJateng" className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-emerald-600"/><datalist id="finance-bank-options">{BANK_OPTIONS.map((bank) => <option key={bank} value={bank} />)}</datalist></Field>}
        <Field label="Penerima / sumber dana"><input value={draft.penerima ?? ''} onChange={(e) => setDraft({ ...draft, penerima: e.target.value })} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-emerald-600" placeholder="Nama penerima atau penyetor"/></Field>
        <Field label="Nomor referensi"><input value={draft.reference_no ?? ''} onChange={(e) => setDraft({ ...draft, reference_no: e.target.value })} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-emerald-600" placeholder="Nomor bukti / referensi bank"/></Field>
        <Field label="Keterangan"><input value={draft.deskripsi ?? ''} onChange={(e) => setDraft({ ...draft, deskripsi: e.target.value })} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-emerald-600" placeholder="Keterangan tambahan"/></Field>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3"><button disabled={busy} className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#063D27] px-5 text-sm font-bold text-white disabled:opacity-50"><CirclePlus className="h-4 w-4"/>{busy ? 'Menyimpan...' : editingId ? 'Simpan perubahan' : 'Simpan transaksi'}</button><span className="text-xs text-slate-500">Data masuk ke buku transaksi Finance.</span></div>
    </form>

    {(message || error) && <div className={`rounded-xl border p-3 text-sm ${error ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{error || message}</div>}
    {loadError && <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Gagal membaca data transaksi: {loadError}. Pastikan migration_finance_full_access.sql sudah dijalankan.</div>}

    <section className="overflow-hidden rounded-3xl border border-[#E4EBE2] bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5"><div><h2 className="text-lg font-extrabold text-slate-900">Riwayat transaksi</h2><p className="text-xs text-slate-500">Menampilkan maksimal 500 transaksi terbaru.</p></div><div className="flex flex-wrap gap-2"><label className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari transaksi" className="h-10 w-48 rounded-xl border border-slate-200 pl-9 pr-3 text-sm"/></label><select value={kind} onChange={(e) => setKind(e.target.value)} className="h-10 rounded-xl border border-slate-200 px-3 text-sm"><option value="semua">Semua jenis</option><option value="pemasukan">Pemasukan</option><option value="pengeluaran">Pengeluaran</option></select><select value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 rounded-xl border border-slate-200 px-3 text-sm"><option value="posted">Aktif</option><option value="void">Dibatalkan</option><option value="semua">Semua status</option></select></div></div>
      <div className="overflow-x-auto"><table className="min-w-[1000px] w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Tanggal</th><th className="px-4 py-3">Jenis / kategori</th><th className="px-4 py-3">Keterangan</th><th className="px-4 py-3">Metode</th><th className="px-4 py-3 text-right">Nominal</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Aksi</th></tr></thead><tbody className="divide-y divide-slate-100">{filtered.map((row) => <tr key={row.id} className={row.status_transaksi === 'void' ? 'bg-slate-50 text-slate-400' : ''}><td className="whitespace-nowrap px-4 py-3">{new Date(`${row.tanggal}T00:00:00`).toLocaleDateString('id-ID')}</td><td className="px-4 py-3"><span className={`font-bold ${row.jenis === 'pemasukan' ? 'text-emerald-700' : 'text-rose-700'}`}>{row.jenis === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran'}</span><p className="mt-0.5 text-xs text-slate-500">{row.sub_kategori || row.kategori}</p></td><td className="max-w-[280px] px-4 py-3"><p className="truncate font-medium text-slate-800">{row.deskripsi || '-'}</p><p className="text-xs text-slate-500">{row.penerima || row.reference_no || ''}</p></td><td className="px-4 py-3">{row.metode_pembayaran || '-'}{row.bank_tujuan ? ` · ${row.bank_tujuan}` : ''}</td><td className="whitespace-nowrap px-4 py-3 text-right font-bold">{money(Number(row.nominal))}</td><td className="px-4 py-3">{row.status_transaksi === 'void' ? <span className="rounded-full bg-slate-200 px-2 py-1 text-xs font-bold">Dibatalkan</span> : <span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-800">Aktif</span>}</td><td className="px-4 py-3"><div className="flex gap-2">{row.status_transaksi === 'posted' && <><button title="Ubah" onClick={() => editRow(row)} className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"><Pencil className="h-4 w-4"/></button><button title="Batalkan" disabled={busy} onClick={() => voidRow(row)} className="rounded-lg border border-rose-200 p-2 text-rose-700 hover:bg-rose-50"><Ban className="h-4 w-4"/></button></>}</div></td></tr>)}{filtered.length === 0 && <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-500">Tidak ada transaksi yang sesuai filter.</td></tr>}</tbody></table></div>
    </section>
  </div>
}

function Metric({ title, value, icon }: { title: string; value: string; icon: React.ReactNode }) {
  return <div className="rounded-2xl border border-[#E4EBE2] bg-white p-5"><div className="flex items-center gap-2 text-emerald-800">{icon}<span className="text-xs font-bold text-slate-500">{title}</span></div><p className="mt-3 text-xl font-black text-slate-900">{value}</p></div>
}
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="block text-xs font-bold text-slate-600">{label}{children}</label> }
