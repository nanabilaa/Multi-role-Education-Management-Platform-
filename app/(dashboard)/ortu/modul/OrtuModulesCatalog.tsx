'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { BookOpen, Eye, Filter, Search, X } from 'lucide-react'

export type OrtuModuleItem = {
  id: string
  title: string
  description: string | null
  subject: string | null
  class_level: string | null
  created_at: string
}

const DEFAULT_CLASSES = [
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

export default function OrtuModulesCatalog({
  modules,
  migrationMissing,
}: {
  modules: OrtuModuleItem[]
  migrationMissing: boolean
}) {
  const [filterClass, setFilterClass] = useState('')
  const [filterSubject, setFilterSubject] = useState('')

  const availableClasses = useMemo(() => {
    const set = new Set<string>(DEFAULT_CLASSES)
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

  if (migrationMissing) {
    return (
      <div className="rounded-3xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        Modul belajar belum tersedia saat ini.
      </div>
    )
  }

  return (
    <section className="rounded-3xl border border-[#DDE7E2] bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-emerald-800" />
          <h2 className="text-lg font-black text-slate-900">Daftar Modul</h2>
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
        <div className="rounded-2xl border border-dashed border-slate-200 p-10 text-center">
          <BookOpen className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 font-bold text-slate-700">
            {modules.length === 0 ? 'Belum ada modul tersedia' : 'Tidak ada modul yang sesuai filter'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {modules.length === 0
              ? 'Modul akan muncul setelah tentor mengunggah materi.'
              : 'Coba ubah pilihan kelas atau kata kunci mapel.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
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
                <h3 className="mt-2.5 font-black text-slate-900">{mod.title}</h3>
                {mod.description && (
                  <p className="mt-1 text-xs leading-5 text-slate-600">{mod.description}</p>
                )}
              </div>

              <div className="mt-4 border-t border-slate-100 pt-3">
                <Link
                  href={`/ortu/modul/${mod.id}`}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0B513B] px-3 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-900"
                >
                  <Eye className="h-3.5 w-3.5" /> Buka Modul
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
