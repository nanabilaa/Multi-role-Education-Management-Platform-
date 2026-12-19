'use client'

import { useMemo, useState } from 'react'
import * as XLSX from 'xlsx'
import { AlertCircle, CheckCircle2, FileSpreadsheet, Upload, Users } from 'lucide-react'

type Student = { kode_siswa: string; nama: string; kelas: string; aktif: boolean; biaya_bimbel_awal: number | null; tanggal_bergabung: string | null; jenis_kelas: string; keterangan: string }
type Tariff = { kode_siswa: string; bulan: number; tahun: number; nominal: number }
const MONTHS: Record<string, number> = { Januari:1, Februari:2, Maret:3, April:4, Mei:5, Juni:6, Juli:7, Agustus:8, September:9, Oktober:10, November:11, Desember:12 }

function parseCsv(file: File): Promise<any[]> {
  return file.arrayBuffer().then((buffer) => {
    const workbook = XLSX.read(buffer, { type: 'array', cellDates: true })
    const sheet = workbook.Sheets[workbook.SheetNames[0]]
    return XLSX.utils.sheet_to_json(sheet, { defval: '', raw: true }) as any[]
  })
}
function cleanDate(value: any) {
  if (!value) return null
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10)
  const text = String(value).trim()
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null
}
const money = (value: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value || 0)

export default function ImportStudentsClient() {
  const [students, setStudents] = useState<Student[]>([])
  const [tariffs, setTariffs] = useState<Tariff[]>([])
  const [kind, setKind] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [studentFileName, setStudentFileName] = useState('')
  const [tariffFileName, setTariffFileName] = useState('')
  const [studentFile, setStudentFile] = useState<File | null>(null)
  const [tariffFile, setTariffFile] = useState<File | null>(null)

  async function readFiles(nextStudentFile: File | null, nextTariffFile: File | null) {
    setError(''); setNotice(''); setLoading(true)
    try {
      const selectedStudentFile = nextStudentFile ?? studentFile
      const selectedTariffFile = nextTariffFile ?? tariffFile
      if (!selectedStudentFile || !selectedTariffFile) { setLoading(false); return }
      const [studentRows, tariffRows] = await Promise.all([parseCsv(selectedStudentFile), parseCsv(selectedTariffFile)])
      const normalizedStudents = studentRows.map((r: any) => ({
        kode_siswa: String(r.kode_siswa ?? r['ID Siswa'] ?? '').trim().toUpperCase(),
        nama: String(r.nama ?? r['Nama Siswa'] ?? '').trim(),
        kelas: String(r.kelas ?? r['Kelas/Program'] ?? '').trim(),
        aktif: r.aktif === true || ['true','aktif','1'].includes(String(r.aktif ?? r['Status Siswa'] ?? '').trim().toLowerCase()),
        biaya_bimbel_awal: r.biaya_bimbel_awal === '' || r.biaya_bimbel_awal == null ? null : Number(r.biaya_bimbel_awal ?? r['Biaya Bimbel Awal (Referensi)']),
        tanggal_bergabung: cleanDate(r.tanggal_bergabung ?? r['Tanggal Bergabung']),
        jenis_kelas: String(r.jenis_kelas ?? '').trim() || kind,
        keterangan: String(r.keterangan ?? '').trim(),
      }))
      const normalizedTariffs = tariffRows.map((r: any) => ({
        kode_siswa: String(r.kode_siswa ?? r['ID Siswa'] ?? '').trim().toUpperCase(),
        bulan: Number(r.bulan ?? r['Bulan']), tahun: Number(r.tahun ?? r['Tahun']), nominal: Number(r.nominal ?? r['Nominal']),
      }))
      if (normalizedStudents.length !== 135) throw new Error(`File siswa berisi ${normalizedStudents.length} baris; wajib tepat 135.`)
      if (normalizedStudents.some((r: Student) => !r.kode_siswa || !r.nama || !r.kelas)) throw new Error('Ada data siswa tanpa ID, nama, atau kelas.')
      if (new Set(normalizedStudents.map((r: Student) => r.kode_siswa)).size !== 135) throw new Error('Ditemukan ID siswa duplikat.')
      if (normalizedTariffs.some((r: Tariff) => !r.kode_siswa || !r.bulan || !r.tahun || !Number.isFinite(r.nominal))) throw new Error('Format data tarif tidak valid.')
      setStudents(normalizedStudents); setTariffs(normalizedTariffs)
      setStudentFile(selectedStudentFile); setTariffFile(selectedTariffFile)
      setStudentFileName(selectedStudentFile.name); setTariffFileName(selectedTariffFile.name)
    } catch (e) { setStudents([]); setTariffs([]); setError(e instanceof Error ? e.message : 'File tidak dapat dibaca.') }
    finally { setLoading(false) }
  }

  const active = useMemo(() => students.filter((s) => s.aktif).length, [students])
  const inactive = students.length - active
  function updateStudentKind(code: string, value: string) {
    setStudents((rows) => rows.map((row) => row.kode_siswa === code ? { ...row, jenis_kelas: value } : row))
  }

  async function submit() {
    if (students.length !== 135 || students.some((row) => row.jenis_kelas !== '' && !['Reguler', 'UTBK', 'Intensif'].includes(row.jenis_kelas))) { setError('Pastikan 135 siswa sudah dipreview dan jenis kelas valid.'); return }
    if (!window.confirm(`Import ${students.length} siswa (aktif ${active}, nonaktif ${inactive}) dan ${tariffs.length} tarif per periode? Data yang cocok berdasarkan kode siswa akan diperbarui tanpa mengganti UUID internal atau relasi orang tua.`)) return
    setSaving(true); setError(''); setNotice('')
    try {
      const response = await fetch('/api/finance/import-students', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ students, tariffs }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data?.error || 'Import gagal.')
      setNotice(`Import selesai. ${data.result?.students_processed ?? 0} siswa diproses dan ${data.result?.tariffs_processed ?? 0} tarif per periode diproses.`)
    } catch (e) { setError(e instanceof Error ? e.message : 'Import gagal.') }
    finally { setSaving(false) }
  }

  return <div className="space-y-6">
    <section className="rounded-[28px] bg-gradient-to-r from-[#063D27] to-[#0B5738] p-6 text-white shadow-lg sm:p-8">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/65">Migrasi buku induk</p>
      <h1 className="mt-2 text-3xl font-black">Import 135 Siswa CBS</h1>
      <p className="mt-2 max-w-3xl text-sm text-white/75">Mempertahankan kode S001–S135, status aktif/nonaktif, biaya referensi, dan tarif historis Januari 2026–Desember 2030.</p>
    </section>
    {notice && <div className="flex gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"><CheckCircle2 className="h-5 w-5 shrink-0"/>{notice}</div>}
    {error && <div className="flex gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"><AlertCircle className="h-5 w-5 shrink-0"/>{error}</div>}
    <section className="grid gap-4 lg:grid-cols-2">
      <FileCard title="1. Data siswa" detail="135 baris: ID, nama, kelas, status aktif/nonaktif, biaya referensi." filename={studentFileName} onChange={(f) => { setStudentFile(f); void readFiles(f, null) }} />
      <FileCard title="2. Tarif per periode" detail="8.032 baris tarif untuk 60 periode Januari 2026–Desember 2030." filename={tariffFileName} onChange={(f) => { setTariffFile(f); void readFiles(null, f) }} />
    </section>
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <label className="block text-sm font-bold text-slate-800">Jenis kelas default untuk 135 siswa (opsional)</label>
      <p className="mt-1 text-xs text-slate-500">Workbook hanya memiliki kolom Kelas/Program (TK, 1, 2, dst.), dan kolom jenis_kelas boleh kosong. Anda bisa membiarkannya kosong atau memilih kategori default sebelum import.</p>
      <select value={kind} onChange={(e) => { setKind(e.target.value); setStudents((rows) => rows.map((r) => ({...r, jenis_kelas:e.target.value}))) }} className="mt-3 h-11 w-full max-w-sm rounded-xl border border-slate-200 px-3 text-sm">
        <option value="">Kosongkan (sesuai CSV)</option><option value="Reguler">Reguler</option><option value="UTBK">UTBK</option><option value="Intensif">Intensif</option>
      </select>
    </section>
    <section className="grid gap-3 sm:grid-cols-3"><Summary label="Total siswa" value={students.length}/><Summary label="Aktif" value={active}/><Summary label="Nonaktif" value={inactive}/></section>
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-extrabold">Preview data siswa</h2><p className="text-xs text-slate-500">Tidak ada data yang dikirim sebelum tombol Import ditekan.</p></div><button disabled={saving || loading || students.length !== 135 || students.some((row) => row.jenis_kelas !== '' && !['Reguler', 'UTBK', 'Intensif'].includes(row.jenis_kelas))} onClick={submit} className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#063D27] px-4 text-sm font-bold text-white disabled:opacity-40"><Upload className="h-4 w-4"/>{saving ? 'Mengimpor...' : 'Import 135 siswa & tarif'}</button></div>
      <div className="mt-4 max-h-[520px] overflow-auto rounded-xl border border-slate-200"><table className="w-full min-w-[880px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-3">ID</th><th className="px-3 py-3">Nama</th><th className="px-3 py-3">Kelas</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">Biaya referensi</th><th className="px-3 py-3">Jenis kelas</th><th className="px-3 py-3">Keterangan</th></tr></thead><tbody className="divide-y divide-slate-100">{students.map((s) => <tr key={s.kode_siswa}><td className="px-3 py-2 font-bold">{s.kode_siswa}</td><td className="px-3 py-2">{s.nama}</td><td className="px-3 py-2">{s.kelas}</td><td className="px-3 py-2"><span className={s.aktif ? 'text-emerald-700' : 'text-slate-500'}>{s.aktif ? 'Aktif' : 'Nonaktif'}</span></td><td className="px-3 py-2">{s.biaya_bimbel_awal == null ? '—' : money(s.biaya_bimbel_awal)}</td><td className="px-3 py-2"><select aria-label={`Jenis kelas ${s.kode_siswa}`} value={s.jenis_kelas} onChange={(e) => updateStudentKind(s.kode_siswa,e.target.value)} className="h-8 rounded-lg border border-slate-200 px-2 text-xs"><option value="">Kosong</option><option value="Reguler">Reguler</option><option value="UTBK">UTBK</option><option value="Intensif">Intensif</option></select></td><td className="px-3 py-2 text-xs text-slate-500">{s.keterangan || '—'}</td></tr>)}{students.length === 0 && <tr><td colSpan={7} className="px-3 py-10 text-center text-slate-500">Pilih kedua file CSV untuk melihat preview.</td></tr>}</tbody></table></div>
      {students.length > 0 && <p className="mt-2 text-xs text-slate-500">Menampilkan seluruh {students.length} siswa. Periksa dan sesuaikan jenis kelas masing-masing sebelum import.</p>}
      <p className="mt-3 text-xs text-slate-500">Tarif ditemukan: {tariffs.length.toLocaleString('id-ID')} baris. Siswa nonaktif dan tarifnya tetap diimpor, tetapi tidak otomatis dibuatkan tagihan. UUID internal dan tautan akun orang tua yang sudah ada tidak diubah saat import ulang.</p>
    </section>
  </div>
}
function FileCard({ title, detail, filename, onChange }: { title:string; detail:string; filename:string; onChange:(file:File)=>void }) { return <label className="flex cursor-pointer flex-col gap-3 rounded-3xl border border-dashed border-emerald-300 bg-white p-5 hover:bg-emerald-50/30"><span className="flex items-center gap-2 font-extrabold text-slate-900"><FileSpreadsheet className="h-5 w-5 text-emerald-700"/>{title}</span><span className="text-xs text-slate-500">{detail}</span><span className="text-xs font-semibold text-emerald-800">{filename || 'Pilih file CSV'}</span><input type="file" accept=".csv,text/csv" className="text-sm" onChange={(e) => { const f=e.target.files?.[0]; if(f) onChange(f) }}/></label> }
function Summary({label,value}:{label:string;value:number}) { return <div className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-xs font-semibold text-slate-500">{label}</p><p className="mt-1 text-2xl font-black text-slate-900">{value.toLocaleString('id-ID')}</p></div> }
