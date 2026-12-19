'use client'

import { useCallback, useEffect, useState } from 'react'
import { Archive, Edit3, Loader2, Package, Plus, RefreshCw, Save, X } from 'lucide-react'

type PackageRow = {
  id: string
  name: string
  description: string | null
  duration: string | null
  price: number
  is_active: boolean
}

type PackageForm = {
  name: string
  description: string
  duration: string
  price: string
}

const emptyForm: PackageForm = { name: '', description: '', duration: '', price: '' }

function rupiah(value: number) {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value || 0)
}

export default function AdminPackagesPage() {
  const [packages, setPackages] = useState<PackageRow[]>([])
  const [form, setForm] = useState<PackageForm>(emptyForm)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const loadPackages = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/admin/packages', { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok) throw new Error(data?.error || 'Gagal mengambil data paket.')
      setPackages(data.packages ?? [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengambil data paket.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void loadPackages() }, [loadPackages])

  function resetForm() {
    setForm(emptyForm)
    setEditingId(null)
  }

  function startEdit(item: PackageRow) {
    setEditingId(item.id)
    setForm({
      name: item.name,
      description: item.description ?? '',
      duration: item.duration ?? '',
      price: String(item.price),
    })
    setSuccess('')
    setError('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function savePackage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const payload = {
        ...form,
        price: Number(form.price),
        id: editingId ?? undefined,
        is_active: true,
      }
      const response = await fetch('/api/admin/packages', {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error || 'Paket gagal disimpan.')
      setSuccess(editingId ? 'Paket berhasil diperbarui.' : 'Paket baru berhasil ditambahkan.')
      resetForm()
      await loadPackages()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Paket gagal disimpan.')
    } finally {
      setSaving(false)
    }
  }

  async function deactivatePackage(item: PackageRow) {
    if (!window.confirm(`Nonaktifkan paket ${item.name}? Paket tetap tersimpan untuk histori.`)) return
    setError('')
    setSuccess('')
    try {
      const response = await fetch('/api/admin/packages', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error || 'Paket gagal dinonaktifkan.')
      setSuccess('Paket berhasil dinonaktifkan.')
      await loadPackages()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Paket gagal dinonaktifkan.')
    }
  }

  return (
    <div className="min-h-screen bg-[#F8FAF7] px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <section className="rounded-3xl bg-[#063D27] p-6 text-white sm:p-8">
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-white/10 p-3"><Package className="h-6 w-6" /></div>
            <div>
              <h1 className="text-2xl font-black">Master Paket</h1>
              <p className="mt-1 text-sm text-white/70">Kelola katalog paket dan harga resmi yang digunakan sebagai acuan Finance.</p>
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-[#E4EBE2] bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">{editingId ? 'Ubah paket' : 'Tambah paket baru'}</h2>
              <p className="mt-1 text-xs text-slate-500">Harga di sini adalah harga master, bukan harga simulasi Finance.</p>
            </div>
            {editingId && <button type="button" onClick={resetForm} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Batal edit"><X className="h-4 w-4" /></button>}
          </div>
          <form onSubmit={savePackage} className="grid gap-4 md:grid-cols-2">
            <Field label="Nama paket" value={form.name} onChange={(value) => setForm((old) => ({ ...old, name: value }))} placeholder="Contoh: Paket UTBK" required />
            <Field label="Harga resmi (Rp)" value={form.price} onChange={(value) => setForm((old) => ({ ...old, price: value }))} placeholder="1500000" type="number" required />
            <Field label="Durasi paket" value={form.duration} onChange={(value) => setForm((old) => ({ ...old, duration: value }))} placeholder="Contoh: 12 pertemuan" />
            <Field label="Deskripsi" value={form.description} onChange={(value) => setForm((old) => ({ ...old, description: value }))} placeholder="Keterangan singkat paket" />
            <div className="md:col-span-2">
              <button type="submit" disabled={saving} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#063D27] px-5 text-sm font-bold text-white hover:bg-[#0B5738] disabled:opacity-50">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : editingId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                {saving ? 'Menyimpan...' : editingId ? 'Simpan perubahan' : 'Tambah paket'}
              </button>
            </div>
          </form>
        </section>

        {(error || success) && <div className={`rounded-xl p-3 text-sm font-semibold ${error ? 'border border-red-200 bg-red-50 text-red-700' : 'border border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{error || success}</div>}

        <section className="overflow-hidden rounded-3xl border border-[#E4EBE2] bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">Daftar paket</h2>
              <p className="mt-1 text-xs text-slate-500">{packages.length} paket tercatat</p>
            </div>
            <button type="button" onClick={() => void loadPackages()} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"><RefreshCw className="h-4 w-4" /> Muat ulang</button>
          </div>
          {loading ? (
            <div className="flex items-center justify-center gap-2 p-10 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Memuat paket...</div>
          ) : packages.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">Belum ada paket. Tambahkan paket pertama melalui formulir di atas.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr><th className="px-5 py-4">Paket</th><th className="px-5 py-4">Durasi</th><th className="px-5 py-4">Harga</th><th className="px-5 py-4">Status</th><th className="px-5 py-4 text-right">Aksi</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {packages.map((item) => (
                    <tr key={item.id} className="align-middle">
                      <td className="px-5 py-4"><p className="font-bold text-slate-900">{item.name}</p><p className="mt-1 text-xs text-slate-500">{item.description || 'Tanpa deskripsi'}</p></td>
                      <td className="px-5 py-4 text-slate-600">{item.duration || '-'}</td>
                      <td className="px-5 py-4 font-bold text-slate-900">{rupiah(Number(item.price))}</td>
                      <td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${item.is_active ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}>{item.is_active ? 'Aktif' : 'Nonaktif'}</span></td>
                      <td className="px-5 py-4"><div className="flex justify-end gap-2">
                        <button type="button" onClick={() => startEdit(item)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"><Edit3 className="h-3.5 w-3.5" /> Edit</button>
                        {item.is_active && <button type="button" onClick={() => void deactivatePackage(item)} className="inline-flex items-center gap-1 rounded-lg border border-amber-200 px-3 py-2 text-xs font-bold text-amber-800 hover:bg-amber-50"><Archive className="h-3.5 w-3.5" /> Nonaktifkan</button>}
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

function Field({
  label, value, onChange, placeholder, type = 'text', required = false,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  type?: string
  required?: boolean
}) {
  return (
    <label className="block text-xs font-bold text-slate-600">
      {label}
      <input type={type} min={type === 'number' ? 0 : undefined} required={required} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-900 outline-none focus:border-emerald-600" />
    </label>
  )
}
