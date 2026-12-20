'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { BookOpen, Eye, Filter, Loader2, Search, Trash2, Upload, X } from 'lucide-react'

export type LearningModuleItem = {
  id: string
  title: string
  description: string | null
  subject: string | null
  class_level: string | null
  uploaded_by: string
  is_published: boolean
  created_at: string
}

const CLASS_OPTIONS = [
  'Kelas 1',
  'Kelas 2',
  'Kelas 3',
  'Kelas 4',
  'Kelas 5',
  'Kelas 6',
  'Kelas 7',
  'Kelas 8',
  'Kelas 9',
  'Kelas 10',
  'Kelas 11',
  'Kelas 12',
  'SD',
  'SMP',
  'SMA',
  'UTBK / Umum',
]

export default function ModulesManager({
  initialModules,
  currentUserId,
  migrationMissing,
}: {
  initialModules: LearningModuleItem[]
  currentUserId: string
  migrationMissing: boolean
}) {
  const [modules, setModules] = useState<LearningModuleItem[]>(initialModules)
  const [title, setTitle] = useState('')
  const [subject, setSubject] = useState('')
  const [classLevel, setClassLevel] = useState('')
  const [description, setDescription] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [filterClass, setFilterClass] = useState('')
  const [filterSubject, setFilterSubject] = useState('')

  const availableClasses = useMemo(() => {
    const set = new Set<string>(CLASS_OPTIONS)
    for (const m of modules) {
      if (m.class_level) set.add(m.class_level)
    }
    return Array.from(set)
  }, [modules])

  const filteredModules = useMemo(() => {
    const subjectQuery = filterSubject.trim().toLowerCase()
    return modules.filter((m) => {
      if (filterClass && (m.class_level || '').toLowerCase() !== filterClass.toLowerCase()) {
        return false
      }
      if (subjectQuery) {
        const modSubject = (m.subject || '').toLowerCase()
        if (!modSubject.includes(subjectQuery)) return false
      }
      return true
    })
  }, [modules, filterClass, filterSubject])

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setSuccess('')

    if (!file) {
      setError('Pilih file HTML terlebih dahulu.')
      return
    }

    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('title', title)
      formData.append('subject', subject)
      formData.append('classLevel', classLevel)
      formData.append('description', description)
      formData.append('file', file)

      const res = await fetch('/api/learning-modules/upload', {
        method: 'POST',
        body: formData,
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Gagal mengunggah modul.')

      setModules((prev) => [data.module, ...prev])
      setTitle('')
      setSubject('')
      setClassLevel('')
      setDescription('')
      setFile(null)
      const fileInput = document.getElementById('module-html-file') as HTMLInputElement | null
      if (fileInput) fileInput.value = ''
      setSuccess(`Modul "${data.module.title}" berhasil diunggah.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah modul.')
    } finally {
      setUploading(false)
    }
  }

  async function handleDelete(mod: LearningModuleItem) {
    if (!confirm(`Hapus modul "${mod.title}"?`)) return
    setDeletingId(mod.id)
    setError('')
    setSuccess('')
    try {
      const res = await fetch(`/api/learning-modules/${mod.id}/delete`, {
        method: 'DELETE',
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Gagal menghapus modul.')
      setModules((prev) => prev.filter((item) => item.id !== mod.id))
      setSuccess(`Modul "${mod.title}" berhasil dihapus.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus modul.')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="space-y-6">
      {migrationMissing && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Tabel modul belum tersedia. Jalankan{' '}
          <code className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-bold">
            scripts/migration_learning_modules.sql
          </code>{' '}
          melalui Supabase SQL Editor terlebih dahulu.
        </div>
      )}

      <section className="rounded-3xl border border-[#DDE9DB] bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-800">
            <Upload className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-black text-slate-900">Unggah Modul HTML Baru</h2>
            <p className="text-xs text-slate-500">
              Unggah file materi interaktif (.html / .htm, maksimal 2 MB) beserta kelas dan mata pelajaran.
            </p>
          </div>
        </div>

        <form onSubmit={handleUpload} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">
                Judul Modul
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Misal: Teks Eksposisi"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">
                Materi Kelas
              </label>
              <select
                value={classLevel}
                onChange={(e) => setClassLevel(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600"
              >
                <option value="">Pilih kelas...</option>
                {CLASS_OPTIONS.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">
                Mata Pelajaran (Mapel)
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Misal: Bahasa Indonesia"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">
                Deskripsi Singkat (Opsional)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ringkasan materi modul..."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">
                File Modul (.html / .htm)
              </label>
              <input
                id="module-html-file"
                type="file"
                accept=".html,.htm,text/html"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-800 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-white"
              />
            </div>
          </div>

          {error && (
            <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">{error}</p>
          )}
          {success && (
            <p className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">{success}</p>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={uploading || migrationMissing}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0B513B] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-900 disabled:opacity-50"
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {uploading ? 'Mengunggah...' : 'Simpan Modul HTML'}
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-3xl border border-[#DDE9DB] bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-emerald-800" />
            <h2 className="text-lg font-black text-slate-900">Daftar Modul HTML</h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
              {filteredModules.length} / {modules.length}
            </span>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
            <select
              value={filterClass}
              onChange={(e) => setFilterClass(e.target.value)}
              aria-label="Filter materi kelas"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-600"
            >
              <option value="">Semua Kelas</option>
              {availableClasses.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>

            <div className="relative flex-1 sm:w-56 sm:flex-none">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={filterSubject}
                onChange={(e) => setFilterSubject(e.target.value)}
                placeholder="Filter mapel (misal: indo)..."
                aria-label="Filter mata pelajaran"
                className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-7 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-600"
              />
              {filterSubject && (
                <button
                  type="button"
                  onClick={() => setFilterSubject('')}
                  aria-label="Hapus filter mapel"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {filteredModules.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center">
            <BookOpen className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 font-bold text-slate-700">
              {modules.length === 0 ? 'Belum ada modul HTML' : 'Tidak ada modul yang sesuai filter'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {modules.length === 0
                ? 'Unggah file HTML pertama Anda melalui formulir di atas.'
                : 'Coba ubah pilihan kelas atau kata kunci mapel.'}
            </p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {filteredModules.map((mod) => (
              <div
                key={mod.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/50 p-4 transition hover:border-emerald-200 hover:bg-white"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {mod.class_level && (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                        {mod.class_level}
                      </span>
                    )}
                    {mod.subject && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                        {mod.subject}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-2 font-black text-slate-900">{mod.title}</h3>
                  {mod.description && (
                    <p className="mt-1 text-xs leading-5 text-slate-600">{mod.description}</p>
                  )}
                  <p className="mt-2 text-[11px] text-slate-400">
                    Diunggah {new Date(mod.created_at).toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </p>
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3">
                  <Link
                    href={`/tentor/modul/${mod.id}`}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0B513B] px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-900"
                  >
                    <Eye className="h-3.5 w-3.5" /> Buka Modul
                  </Link>
                  {mod.uploaded_by === currentUserId && (
                    <button
                      type="button"
                      onClick={() => handleDelete(mod)}
                      disabled={deletingId === mod.id}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                    >
                      {deletingId === mod.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      Hapus
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
