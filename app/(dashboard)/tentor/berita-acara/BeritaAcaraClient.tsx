'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  CalendarDays,
  Clock3,
  FileSpreadsheet,
  FileText,
  Info,
  Loader2,
  Search,
  Users,
} from 'lucide-react'
import { BeritaAcaraItem } from '@/components/berita-acara/types'
import { exportBatchBeritaAcaraPDF } from '@/components/berita-acara/exportPdf'
import { exportTableToExcel } from '@/lib/export-document'

function formatPeriodLabel(ym: string) {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym
  const [yearStr, monthStr] = ym.split('-')
  const date = new Date(Number(yearStr), Number(monthStr) - 1, 1)
  return new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(date)
}

function formatTanggalShort(value: string | null) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export default function BeritaAcaraClient({
  items,
  tentorName,
  unjournaledDates,
}: {
  items: BeritaAcaraItem[]
  tentorName: string
  unjournaledDates: string[]
}) {
  const defaultPeriod = useMemo(() => {
    const now = new Date()
    const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    const hasCurrent = items.some((item) => item.tanggal?.startsWith(currentYm))
    if (hasCurrent || items.length === 0) return currentYm
    const latest = [...items]
      .map((i) => i.tanggal)
      .filter((t): t is string => Boolean(t))
      .sort()
      .pop()
    return latest ? latest.slice(0, 7) : currentYm
  }, [items])

  const [period, setPeriod] = useState(defaultPeriod)
  const [mapelFilter, setMapelFilter] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [busy, setBusy] = useState<'pdf' | 'excel' | null>(null)

  const periodItems = useMemo(() => {
    return items.filter((item) => (item.tanggal ? item.tanggal.startsWith(period) : false))
  }, [items, period])

  const availableMapels = useMemo(() => {
    const set = new Set<string>()
    for (const item of periodItems) {
      if (item.mapel) set.add(item.mapel)
    }
    return Array.from(set).sort()
  }, [periodItems])

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return periodItems
      .filter((item) => (mapelFilter === 'all' ? true : item.mapel === mapelFilter))
      .map((item) => {
        if (!q) return item
        const mapelMatch = item.mapel.toLowerCase().includes(q)
        const catatanMatch = (item.catatan_umum || '').toLowerCase().includes(q)
        if (mapelMatch || catatanMatch) return item

        const matchingSiswa = item.siswa_list.filter(
          (s) =>
            s.nama_siswa.toLowerCase().includes(q) ||
            s.materi.toLowerCase().includes(q) ||
            s.kegiatan.toLowerCase().includes(q) ||
            s.kelebihan.toLowerCase().includes(q) ||
            s.kelemahan.toLowerCase().includes(q) ||
            s.rekomendasi.toLowerCase().includes(q)
        )
        return { ...item, siswa_list: matchingSiswa }
      })
      .filter((item) => {
        if (!q) return true
        const mapelMatch = item.mapel.toLowerCase().includes(q)
        const catatanMatch = (item.catatan_umum || '').toLowerCase().includes(q)
        return mapelMatch || catatanMatch || item.siswa_list.length > 0
      })
  }, [periodItems, mapelFilter, searchQuery])

  const flatPreviewRows = useMemo(() => {
    const rows: {
      key: string
      tanggal: string
      jam: string
      mapel: string
      namaSiswa: string
      kelas: string
      materi: string
      evaluasi: string
      kelebihan: string
      kelemahan: string
      rekomendasi: string
      catatanUmum: string
    }[] = []

    for (const item of filteredItems) {
      const tgl = formatTanggalShort(item.tanggal)
      const jam = item.jam_mulai ? item.jam_mulai.slice(0, 5) : '-'

      if (item.siswa_list.length === 0) {
        rows.push({
          key: item.sesi_id,
          tanggal: tgl,
          jam,
          mapel: item.mapel,
          namaSiswa: '-',
          kelas: '-',
          materi: '-',
          evaluasi: item.catatan_umum || '-',
          kelebihan: '-',
          kelemahan: '-',
          rekomendasi: '-',
          catatanUmum: item.catatan_umum || '-',
        })
      } else {
        for (const s of item.siswa_list) {
          rows.push({
            key: `${item.sesi_id}-${s.id}`,
            tanggal: tgl,
            jam,
            mapel: item.mapel,
            namaSiswa: s.nama_siswa,
            kelas: s.kelas,
            materi: s.materi,
            evaluasi: s.kegiatan,
            kelebihan: s.kelebihan,
            kelemahan: s.kelemahan,
            rekomendasi: s.rekomendasi,
            catatanUmum: item.catatan_umum || '-',
          })
        }
      }
    }

    return rows
  }, [filteredItems])

  const totalDurasiMenit = useMemo(() => {
    return filteredItems.reduce((acc, item) => acc + Number(item.durasi || 0), 0)
  }, [filteredItems])

  const unjournaledInPeriod = useMemo(() => {
    return unjournaledDates.filter((d) => d.startsWith(period)).length
  }, [unjournaledDates, period])

  const periodLabel = formatPeriodLabel(period)

  async function handleGeneratePdf() {
    if (busy || filteredItems.length === 0) return
    setBusy('pdf')
    try {
      const safeTentor = tentorName.toLowerCase().replace(/[^a-z0-9]+/g, '_')
      const subtitle = `Periode: ${periodLabel} | Tentor: ${tentorName}${
        mapelFilter !== 'all' ? ` | Mapel: ${mapelFilter}` : ''
      }`
      exportBatchBeritaAcaraPDF(filteredItems, subtitle, {
        filename: `Berita_Acara_${period}_${safeTentor}.pdf`,
        tentorName,
      })
    } finally {
      setBusy(null)
    }
  }

  async function handleGenerateExcel() {
    if (busy || flatPreviewRows.length === 0) return
    setBusy('excel')
    try {
      const safeTentor = tentorName.toLowerCase().replace(/[^a-z0-9]+/g, '_')
      await exportTableToExcel({
        title: `Berita Acara Pembelajaran — ${periodLabel}`,
        subtitle: `Tentor: ${tentorName}${mapelFilter !== 'all' ? ` · Mapel: ${mapelFilter}` : ''}`,
        filename: `Berita_Acara_${period}_${safeTentor}`,
        summary: [
          { label: 'Periode', value: periodLabel },
          { label: 'Total Sesi', value: String(filteredItems.length) },
          { label: 'Total Entri Siswa', value: String(flatPreviewRows.length) },
          { label: 'Total Durasi', value: `${totalDurasiMenit} menit` },
        ],
        columns: [
          { header: 'Tanggal', key: 'tanggal' },
          { header: 'Jam', key: 'jam', align: 'center' },
          { header: 'Mapel', key: 'mapel' },
          { header: 'Nama Siswa', key: 'namaSiswa' },
          { header: 'Kelas', key: 'kelas', align: 'center' },
          { header: 'Materi', key: 'materi' },
          { header: 'Evaluasi / Kegiatan', key: 'evaluasi' },
          { header: 'Kelebihan', key: 'kelebihan' },
          { header: 'Kelemahan', key: 'kelemahan' },
          { header: 'Rekomendasi', key: 'rekomendasi' },
          { header: 'Catatan Umum', key: 'catatanUmum' },
        ],
        rows: flatPreviewRows,
      })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-5">
      {/* Filter & Generator Bar */}
      <section className="rounded-[28px] border border-[#DDE9DB] bg-white p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="periode-bulan"
                className="block text-[11px] font-black uppercase tracking-[0.14em] text-slate-400"
              >
                Periode Bulan
              </label>
              <input
                id="periode-bulan"
                type="month"
                value={period}
                onChange={(e) => {
                  setPeriod(e.target.value)
                  setMapelFilter('all')
                }}
                className="mt-1.5 h-11 w-full rounded-2xl border border-[#DDE9DB] bg-[#F8FAF7] px-3.5 text-sm font-bold text-[#063D27] outline-none focus:border-[#063D27]"
              />
            </div>

            <div>
              <label
                htmlFor="filter-mapel"
                className="block text-[11px] font-black uppercase tracking-[0.14em] text-slate-400"
              >
                Mata Pelajaran
              </label>
              <select
                id="filter-mapel"
                value={mapelFilter}
                onChange={(e) => setMapelFilter(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-2xl border border-[#DDE9DB] bg-[#F8FAF7] px-3.5 text-sm font-bold text-[#063D27] outline-none focus:border-[#063D27]"
              >
                <option value="all">Semua Mapel</option>
                {availableMapels.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="cari-jurnal"
                className="block text-[11px] font-black uppercase tracking-[0.14em] text-slate-400"
              >
                Cari Siswa / Materi
              </label>
              <div className="relative mt-1.5">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="cari-jurnal"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Nama siswa, materi..."
                  className="h-11 w-full rounded-2xl border border-[#DDE9DB] bg-[#F8FAF7] pl-10 pr-3.5 text-sm font-semibold text-slate-700 outline-none focus:border-[#063D27]"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleGeneratePdf}
              disabled={Boolean(busy) || filteredItems.length === 0}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#063D27] px-5 text-xs font-black text-white transition hover:bg-[#0B5738] disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm"
            >
              {busy === 'pdf' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileText className="h-4 w-4" />
              )}
              {busy === 'pdf' ? 'Membuat PDF...' : 'Generate Berita Acara (PDF)'}
            </button>

            <button
              type="button"
              onClick={handleGenerateExcel}
              disabled={Boolean(busy) || flatPreviewRows.length === 0}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-[#DDE9DB] bg-white px-4 text-xs font-black text-[#063D27] transition hover:bg-[#F3F8F1] disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm"
            >
              {busy === 'excel' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-4 w-4" />
              )}
              {busy === 'excel' ? 'Membuat Excel...' : 'Download Excel'}
            </button>
          </div>
        </div>

        {unjournaledInPeriod > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800">
            <div className="flex items-center gap-2">
              <Info className="h-4 w-4 shrink-0" />
              <span>
                Ada {unjournaledInPeriod} sesi pada periode {periodLabel} yang belum memiliki jurnal dan belum masuk ke Berita Acara.
              </span>
            </div>
            <Link href="/tentor/sesi" className="font-black underline">
              Lengkapi Jurnal →
            </Link>
          </div>
        )}
      </section>

      {/* Summary Cards */}
      <section className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-[24px] border border-[#DDE9DB] bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-black uppercase tracking-[0.16em] text-slate-400">
              Sesi Terjurnal
            </p>
            <CalendarDays className="h-4 w-4 text-[#063D27]" />
          </div>
          <p className="mt-2 text-2xl font-black text-[#063D27]">{filteredItems.length}</p>
          <p className="mt-1 text-xs font-semibold text-slate-500">Periode {periodLabel}</p>
        </div>

        <div className="rounded-[24px] border border-[#DDE9DB] bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-black uppercase tracking-[0.16em] text-slate-400">
              Catatan Siswa
            </p>
            <Users className="h-4 w-4 text-[#063D27]" />
          </div>
          <p className="mt-2 text-2xl font-black text-[#063D27]">{flatPreviewRows.length}</p>
          <p className="mt-1 text-xs font-semibold text-slate-500">Baris laporan masuk PDF</p>
        </div>

        <div className="rounded-[24px] border border-[#DDE9DB] bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-black uppercase tracking-[0.16em] text-slate-400">
              Total Durasi
            </p>
            <Clock3 className="h-4 w-4 text-[#063D27]" />
          </div>
          <p className="mt-2 text-2xl font-black text-[#063D27]">{totalDurasiMenit} mnt</p>
          <p className="mt-1 text-xs font-semibold text-slate-500">
            {(totalDurasiMenit / 60).toFixed(1)} jam mengajar
          </p>
        </div>
      </section>

      {/* Preview Table */}
      <section className="overflow-hidden rounded-[28px] border border-[#DDE9DB] bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-lg font-black text-[#063D27]">
            Pratinjau Berita Acara — {periodLabel}
          </h2>
          <p className="mt-0.5 text-xs font-semibold text-slate-500">
            Data diambil otomatis dari jurnal sesi yang telah dibuat.
          </p>
        </div>

        {flatPreviewRows.length === 0 ? (
          <div className="p-10 text-center">
            <FileText className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 font-bold text-slate-700">
              Belum ada jurnal pada periode {periodLabel}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Pilih bulan lain atau isi jurnal pada menu Sesi Mengajar terlebih dahulu.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3.5">Tanggal</th>
                  <th className="px-4 py-3.5">Mapel</th>
                  <th className="px-4 py-3.5">Nama Siswa</th>
                  <th className="px-4 py-3.5">Materi</th>
                  <th className="px-4 py-3.5">Evaluasi &amp; Kegiatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {flatPreviewRows.map((row) => (
                  <tr key={row.key} className="align-top hover:bg-[#F8FAF7]">
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <p className="font-bold text-slate-800">{row.tanggal}</p>
                      <p className="text-xs text-slate-400">{row.jam}</p>
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-[#063D27]">{row.mapel}</td>
                    <td className="px-4 py-3.5">
                      <p className="font-bold text-slate-800">{row.namaSiswa}</p>
                      <p className="text-xs text-slate-500">Kelas {row.kelas}</p>
                    </td>
                    <td className="max-w-[220px] whitespace-pre-wrap px-4 py-3.5 text-slate-700">
                      {row.materi}
                    </td>
                    <td className="max-w-[320px] space-y-1 px-4 py-3.5 text-xs text-slate-600">
                      <p className="whitespace-pre-wrap text-sm text-slate-700">{row.evaluasi}</p>
                      {row.kelebihan !== '-' && (
                        <p>
                          <span className="font-bold text-emerald-700">Kelebihan:</span>{' '}
                          {row.kelebihan}
                        </p>
                      )}
                      {row.kelemahan !== '-' && (
                        <p>
                          <span className="font-bold text-amber-700">Kelemahan:</span>{' '}
                          {row.kelemahan}
                        </p>
                      )}
                      {row.rekomendasi !== '-' && (
                        <p>
                          <span className="font-bold text-slate-700">Rekomendasi:</span>{' '}
                          {row.rekomendasi}
                        </p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
