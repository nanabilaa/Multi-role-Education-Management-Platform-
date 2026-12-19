'use client'

import { useMemo, useState, type FormEvent } from 'react'
import { Ban, CheckCircle2, CircleDollarSign, Clock3, CreditCard, Search, Wallet } from 'lucide-react'
import ExportDocumentButtons from '@/components/ui/ExportDocumentButtons'

export type SppBill = {
  id: string; siswa_id: string | null; bulan: number; tahun: number; nominal: number; dibayar: number | null
  jumlah_bayar: number | null; status: string | null; tanggal_bayar: string | null; tanggal_jatuh_tempo: string | null
  keterangan: string | null; siswa: { id: string; kode_siswa: string | null; nama: string; kelas: string; jenis_kelas: string | null } | null
}
export type SppPayment = {
  id: string; spp_id: string | null; siswa_id: string | null; nominal: number; tanggal: string
  metode_pembayaran: 'Cash' | 'Transfer' | null; bank_tujuan: string | null; reference_no: string | null
  deskripsi: string | null; status_transaksi: 'posted' | 'void'; created_at: string
}

type Draft = { nominal: string; tanggal: string; metode_pembayaran: 'Cash' | 'Transfer'; bank_tujuan: string; reference_no: string; catatan: string }
const MONTHS = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember']
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }
const money = (n: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(n || 0))
const period = (b: SppBill) => `${MONTHS[b.bulan - 1] ?? b.bulan} ${b.tahun}`
const paidOf = (b: SppBill) => Math.max(Number(b.dibayar ?? 0), Number(b.jumlah_bayar ?? 0))

export default function FinancePaymentsClient({ bills, payments, loadError }: { bills: SppBill[]; payments: SppPayment[]; loadError: string }) {
  const years = useMemo(() => Array.from(new Set([...bills.map(b => b.tahun), new Date().getFullYear()])).sort((a,b) => b-a), [bills])
  const [month, setMonth] = useState(String(new Date().getMonth() + 1))
  const [year, setYear] = useState(String(new Date().getFullYear()))
  const [status, setStatus] = useState('semua')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<SppBill | null>(null)
  const [draft, setDraft] = useState<Draft>({ nominal: '', tanggal: today(), metode_pembayaran: 'Cash', bank_tujuan: '', reference_no: '', catatan: '' })
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{type:'success'|'error';text:string}|null>(null)
  const [localVoids, setLocalVoids] = useState<string[]>([])

  const visibleBills = useMemo(() => bills.filter(b => {
    if (b.bulan !== Number(month) || b.tahun !== Number(year)) return false
    const paid = paidOf(b), due = Math.max(Number(b.nominal)-paid,0)
    const state = paid > Number(b.nominal) ? 'lebih' : due === 0 ? 'lunas' : paid > 0 ? 'cicil' : 'belum'
    const text = `${b.siswa?.kode_siswa ?? ''} ${b.siswa?.nama ?? ''} ${b.siswa?.kelas ?? ''} ${b.siswa?.jenis_kelas ?? ''} ${b.keterangan ?? ''}`.toLowerCase()
    return (status === 'semua' || status === state) && (!query || text.includes(query.toLowerCase()))
  }), [bills, month, year, status, query])

  const summary = useMemo(() => visibleBills.reduce((a,b) => {
    const paid = paidOf(b), due = Math.max(Number(b.nominal)-paid,0)
    a.tagihan += Number(b.nominal); a.dibayar += paid; a.sisa += due
    if (paid > Number(b.nominal)) a.lebih++
    else if (due === 0) a.lunas++
    else if (paid > 0) a.cicil++
    else a.belum++
    return a
  }, {tagihan:0,dibayar:0,sisa:0,lunas:0,cicil:0,belum:0,lebih:0}), [visibleBills])

  const filteredPayments = useMemo(() => payments.filter(p => {
    const isVoid = p.status_transaksi === 'void' || localVoids.includes(p.id)
    const text = `${p.deskripsi ?? ''} ${p.reference_no ?? ''} ${p.bank_tujuan ?? ''}`.toLowerCase()
    return p.spp_id && (!query || text.includes(query.toLowerCase())) && (Number(p.tanggal.slice(5,7)) === Number(month)) && (Number(p.tanggal.slice(0,4)) === Number(year))
  }), [payments, query, month, year, localVoids])

  function openPayment(bill: SppBill) {
    setSelected(bill)
    setDraft({ nominal: String(Math.max(Number(bill.nominal)-paidOf(bill),0)), tanggal: today(), metode_pembayaran: 'Cash', bank_tujuan: '', reference_no: '', catatan: '' })
    setNotice(null)
  }

  async function submitPayment(event: FormEvent) {
    event.preventDefault(); if (!selected) return
    setBusy(true); setNotice(null)
    const response = await fetch('/api/finance/spp-payments', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ spp_id:selected.id, nominal:Number(draft.nominal), tanggal:draft.tanggal, metode_pembayaran:draft.metode_pembayaran, bank_tujuan:draft.bank_tujuan, reference_no:draft.reference_no, catatan:draft.catatan }) })
    const result = await response.json()
    setBusy(false)
    if (!response.ok) { setNotice({type:'error',text:result.error ?? 'Pembayaran gagal disimpan.'}); return }
    setNotice({type:'success',text:'Pembayaran berhasil dicatat secara atomik. Muat ulang halaman untuk melihat saldo terbaru.'})
    setSelected(null)
    window.location.reload()
  }

  async function voidPayment(payment: SppPayment) {
    const reason = window.prompt('Alasan pembatalan pembayaran ini:')
    if (reason === null) return
    if (!window.confirm(`Batalkan transaksi ${money(Number(payment.nominal))}? Saldo tagihan akan dihitung ulang.`)) return
    setBusy(true); setNotice(null)
    const response = await fetch('/api/finance/spp-payments', { method:'PATCH', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ transaction_id:payment.id, reason }) })
    const result = await response.json(); setBusy(false)
    if (!response.ok) { setNotice({type:'error',text:result.error ?? 'Pembatalan gagal.'}); return }
    setLocalVoids(previous => [...previous,payment.id])
    setNotice({type:'success',text:'Pembayaran dibatalkan dan saldo tagihan dihitung ulang.'})
    window.location.reload()
  }

  return <div className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-emerald-700">Finance / SPP</p><h1 className="mt-1 text-2xl font-black text-slate-900">Pembayaran & Tagihan</h1><p className="mt-1 text-sm text-slate-500">Monitoring kewajiban siswa, pembayaran bertahap, dan riwayat transaksi SPP.</p></div><ExportDocumentButtons compact title={`Rekap Tagihan & Pembayaran SPP — ${MONTHS[Number(month) - 1] ?? month} ${year}`} subtitle={`Total tagihan tampil: ${visibleBills.length}`} filename={`tagihan-spp-${year}-${String(month).padStart(2, '0')}`} summary={[{ label: 'Total Tagihan', value: money(summary.tagihan) }, { label: 'Sudah Dibayar', value: money(summary.dibayar) }, { label: 'Sisa Tagihan', value: money(summary.sisa) }]} columns={[{ header: 'Kode', key: 'kode' }, { header: 'Nama Siswa', key: 'nama' }, { header: 'Kelas', key: 'kelas' }, { header: 'Tagihan', key: 'tagihan', align: 'right' }, { header: 'Dibayar', key: 'dibayar', align: 'right' }, { header: 'Sisa', key: 'sisa', align: 'right' }, { header: 'Status', key: 'status' }]} rows={visibleBills.map((b) => { const paid = paidOf(b); const due = Math.max(Number(b.nominal) - paid, 0); const state = paid > Number(b.nominal) ? 'Lebih bayar' : due === 0 ? 'Lunas' : paid > 0 ? 'Cicilan' : 'Belum bayar'; return { kode: b.siswa?.kode_siswa || '-', nama: b.siswa?.nama || '-', kelas: b.siswa?.kelas || '-', tagihan: money(Number(b.nominal)), dibayar: money(paid), sisa: money(due), status: state } })} /></div>

    {loadError && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Sebagian data belum dapat dimuat: {loadError}</div>}
    {notice && <div className={`rounded-xl border p-3 text-sm ${notice.type==='error'?'border-rose-200 bg-rose-50 text-rose-800':'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{notice.text}</div>}

    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Metric label="Total tagihan" value={money(summary.tagihan)} icon={<Wallet/>}/><Metric label="Sudah dibayar" value={money(summary.dibayar)} icon={<CircleDollarSign/>}/><Metric label="Sisa tagihan" value={money(summary.sisa)} icon={<Clock3/>}/><Metric label="Lunas / Cicilan / Belum" value={`${summary.lunas} / ${summary.cicil} / ${summary.belum}`} icon={<CheckCircle2/>}/>
    </div>

    <section className="rounded-2xl border border-[#E4EBE2] bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-end gap-3"><label className="text-xs font-bold text-slate-600">Bulan<select value={month} onChange={e=>setMonth(e.target.value)} className="mt-1 block h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm">{MONTHS.map((m,i)=><option key={m} value={i+1}>{m}</option>)}</select></label><label className="text-xs font-bold text-slate-600">Tahun<select value={year} onChange={e=>setYear(e.target.value)} className="mt-1 block h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm">{years.map(y=><option key={y}>{y}</option>)}</select></label><label className="text-xs font-bold text-slate-600">Status<select value={status} onChange={e=>setStatus(e.target.value)} className="mt-1 block h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm"><option value="semua">Semua status</option><option value="lunas">Lunas</option><option value="cicil">Cicilan</option><option value="belum">Belum bayar</option><option value="lebih">Lebih bayar</option></select></label><label className="relative min-w-[220px] flex-1 text-xs font-bold text-slate-600">Cari siswa / transaksi<div className="relative mt-1"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Nama, kelas, referensi..." className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm font-normal"/></div></label></div>
      <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="px-3 py-3">Siswa</th><th className="px-3 py-3">Periode</th><th className="px-3 py-3 text-right">Tagihan</th><th className="px-3 py-3 text-right">Dibayar</th><th className="px-3 py-3 text-right">Sisa</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">Jatuh tempo</th><th className="px-3 py-3">Aksi</th></tr></thead><tbody className="divide-y divide-slate-100">{visibleBills.map(b=>{const paid=paidOf(b),due=Math.max(Number(b.nominal)-paid,0),state=paid>Number(b.nominal)?'Lebih bayar':due===0?'Lunas':paid>0?'Cicilan':'Belum bayar';return <tr key={b.id}><td className="px-3 py-3"><p className="font-bold text-slate-900">{b.siswa?.nama??'Siswa tidak ditemukan'}</p><p className="text-xs text-slate-500">{b.siswa?.kode_siswa ?? b.siswa_id?.slice(0,8) ?? '-'} · {b.siswa?.kelas??'-'}{b.siswa?.jenis_kelas ? ` · ${b.siswa.jenis_kelas}` : ''}</p></td><td className="px-3 py-3">{period(b)}</td><td className="px-3 py-3 text-right">{money(Number(b.nominal))}</td><td className="px-3 py-3 text-right font-semibold text-emerald-700">{money(paid)}</td><td className="px-3 py-3 text-right font-semibold">{money(due)}</td><td className="px-3 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${state==='Lunas'?'bg-emerald-50 text-emerald-800':state==='Cicilan'?'bg-amber-50 text-amber-800':state==='Lebih bayar'?'bg-violet-50 text-violet-800':'bg-rose-50 text-rose-800'}`}>{state}</span></td><td className="px-3 py-3 text-xs text-slate-600">{b.tanggal_jatuh_tempo?new Date(`${b.tanggal_jatuh_tempo}T00:00:00`).toLocaleDateString('id-ID'):'-'}</td><td className="px-3 py-3">{due>0&&<button onClick={()=>openPayment(b)} className="inline-flex items-center gap-1.5 rounded-lg bg-[#063D27] px-3 py-2 text-xs font-bold text-white"><CreditCard className="h-3.5 w-3.5"/> Catat bayar</button>}</td></tr>})}{visibleBills.length===0&&<tr><td colSpan={8} className="px-3 py-12 text-center text-slate-500">Tidak ada tagihan pada periode dan filter ini.</td></tr>}</tbody></table></div>
    </section>

    <section className="overflow-hidden rounded-2xl border border-[#E4EBE2] bg-white shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5"><div><h2 className="font-extrabold text-slate-900">Riwayat transaksi SPP</h2><p className="text-xs text-slate-500">Setiap cicilan tersimpan sebagai transaksi terpisah. Pembatalan tidak menghapus jejak.</p></div><span className="text-xs font-semibold text-slate-500">{filteredPayments.length} transaksi pada periode</span></div><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Tanggal</th><th className="px-4 py-3">Keterangan</th><th className="px-4 py-3">Metode / rekening</th><th className="px-4 py-3">Referensi</th><th className="px-4 py-3 text-right">Nominal</th><th className="px-4 py-3">Status / aksi</th></tr></thead><tbody className="divide-y divide-slate-100">{filteredPayments.map(p=>{const voided=p.status_transaksi==='void'||localVoids.includes(p.id);return <tr key={p.id} className={voided?'bg-slate-50 text-slate-400':''}><td className="whitespace-nowrap px-4 py-3">{new Date(`${p.tanggal}T00:00:00`).toLocaleDateString('id-ID')}</td><td className="max-w-[300px] px-4 py-3"><p className="truncate font-semibold">{p.deskripsi??'Pembayaran SPP'}</p></td><td className="px-4 py-3">{p.metode_pembayaran??'-'}{p.bank_tujuan?` · ${p.bank_tujuan}`:''}</td><td className="px-4 py-3">{p.reference_no??'-'}</td><td className="whitespace-nowrap px-4 py-3 text-right font-bold">{money(Number(p.nominal))}</td><td className="px-4 py-3">{voided?<span className="rounded-full bg-slate-200 px-2 py-1 text-xs font-bold">Dibatalkan</span>:<button disabled={busy} onClick={()=>voidPayment(p)} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"><Ban className="h-3.5 w-3.5"/> Batalkan</button>}</td></tr>})}{filteredPayments.length===0&&<tr><td colSpan={6} className="px-4 py-10 text-center text-slate-500">Belum ada transaksi SPP pada periode ini.</td></tr>}</tbody></table></div></section>

    {selected&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4"><form onSubmit={submitPayment} className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-2xl"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-emerald-700">Pembayaran SPP</p><h2 className="mt-1 text-xl font-black text-slate-900">{selected.siswa?.nama}</h2><p className="text-sm text-slate-500">{period(selected)} · Tagihan {money(Number(selected.nominal))}</p></div><button type="button" onClick={()=>setSelected(null)} className="rounded-lg border px-3 py-1.5 text-sm">Tutup</button></div><div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-sm"><div><p className="text-xs text-slate-500">Sudah dibayar</p><strong>{money(paidOf(selected))}</strong></div><div><p className="text-xs text-slate-500">Sisa tagihan</p><strong className="text-emerald-700">{money(Math.max(Number(selected.nominal)-paidOf(selected),0))}</strong></div></div><div className="mt-4 grid gap-3 sm:grid-cols-2"><Field label="Nominal pembayaran"><input required type="number" min="1" max={Math.max(Number(selected.nominal)-paidOf(selected),0)} step="1" value={draft.nominal} onChange={e=>setDraft({...draft,nominal:e.target.value})} className="input"/></Field><Field label="Tanggal pembayaran"><input required type="date" value={draft.tanggal} onChange={e=>setDraft({...draft,tanggal:e.target.value})} className="input"/></Field><Field label="Metode"><select value={draft.metode_pembayaran} onChange={e=>setDraft({...draft,metode_pembayaran:e.target.value as Draft['metode_pembayaran']})} className="input"><option>Cash</option><option>Transfer</option></select></Field>{draft.metode_pembayaran==='Transfer'&&<Field label="Bank tujuan"><input required value={draft.bank_tujuan} onChange={e=>setDraft({...draft,bank_tujuan:e.target.value})} placeholder="BRI / Mandiri / Bank Jateng" className="input"/></Field>}<Field label="Nomor referensi"><input value={draft.reference_no} onChange={e=>setDraft({...draft,reference_no:e.target.value})} className="input"/></Field><Field label="Catatan"><input value={draft.catatan} onChange={e=>setDraft({...draft,catatan:e.target.value})} className="input"/></Field></div><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={()=>setSelected(null)} className="rounded-xl border px-4 py-2.5 text-sm font-bold">Batal</button><button disabled={busy} className="rounded-xl bg-[#063D27] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy?'Menyimpan...':'Simpan pembayaran'}</button></div></form></div>}
    <style jsx>{`.input{margin-top:6px;height:42px;width:100%;border:1px solid #e2e8f0;border-radius:10px;padding:0 11px;font-size:13px;color:#0f172a;background:white}`}</style>
  </div>
}
function Metric({label,value,icon}:{label:string;value:string;icon:React.ReactNode}){return <div className="rounded-2xl border border-[#E4EBE2] bg-white p-4 shadow-sm"><div className="flex items-center gap-2 text-emerald-800">{icon}<span className="text-xs font-bold text-slate-500">{label}</span></div><p className="mt-3 text-lg font-black text-slate-900">{value}</p></div>}
function Field({label,children}:{label:string;children:React.ReactNode}){return <label className="block text-xs font-bold text-slate-600">{label}{children}</label>}
