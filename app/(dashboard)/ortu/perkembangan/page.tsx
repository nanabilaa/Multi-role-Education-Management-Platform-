'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  TrendingUp,
  BookOpen,
  CalendarDays,
  AlertCircle,
  RefreshCw,
  Users,
  ClipboardList,
  Printer,
  Download,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/hooks/useAuth'
import { downloadRaporPDF } from '@/lib/pdf/generateRapor'
import MonthlyProgressLineChart, { type MapelOption, type MonthlyTrendPoint } from '@/components/ortu/MonthlyProgressLineChart'
import SubjectRadarChart, { type RadarAxisPoint } from '@/components/ortu/SubjectRadarChart'

type Siswa = {
  id: string
  nama: string
}

type PerkembanganRow = {
  siswa_id: string
  bulan: number
  tahun: number
  mapel: string
  kode_indikator: string
  nama_indikator: string
  jumlah_observasi: number
  rata_rata_skor: number
  skor_minimum: number
  skor_maksimum: number
}

type SesiSiswaRow = {
  sesi_id: string | null
  mapel: string | null
}

type SesiRow = {
  id: string
  tanggal: string
  mapel: string
  status: string | null
}

const namaBulan = [
  'Januari', 'Februari', 'Maret', 'April',
  'Mei', 'Juni', 'Juli', 'Agustus',
  'September', 'Oktober', 'November', 'Desember',
]

const namaMapel: Record<string, string> = {
  ind: 'Bahasa Indonesia',
  indonesia: 'Bahasa Indonesia',
  matematika: 'Matematika',
  mat: 'Matematika',
  inggris: 'Bahasa Inggris',
  english: 'Bahasa Inggris',
  membaca: 'Membaca',
  ipa: 'Ilmu Pengetahuan Alam',
  ips: 'Ilmu Pengetahuan Sosial',
  arab: 'Bahasa Arab',
  calistung: 'Calistung',
  lainnya: 'Lainnya',
}

function formatMapel(mapel: string) {
  const key = mapel.trim().toLowerCase()
  return namaMapel[key] || mapel.trim().replace(/\b\w/g, (c) => c.toUpperCase())
}

function formatSkor(value: number) {
  return Number(value).toFixed(2)
}

function getDeskripsiSkor(skor: number) {
  if (skor >= 3.5) return 'Sangat Baik'
  if (skor >= 2.5) return 'Baik'
  if (skor >= 1.5) return 'Mulai Berkembang'
  return 'Perlu Pendampingan'
}

function getWarnaSkor(skor: number) {
  if (skor >= 3.5) return 'bg-emerald-100 text-emerald-800'
  if (skor >= 2.5) return 'bg-green-100 text-green-800'
  if (skor >= 1.5) return 'bg-amber-100 text-amber-800'
  return 'bg-orange-100 text-orange-800'
}

export default function PerkembanganPage() {
  const { profile } = useAuth()
  const now = new Date()

  const [siswaList, setSiswaList] = useState<Siswa[]>([])
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1)
  const [selectedYear, setSelectedYear] = useState(now.getFullYear())
  const [data, setData] = useState<PerkembanganRow[]>([])
  const [yearlyData, setYearlyData] = useState<PerkembanganRow[]>([])
  const [selectedTrendMapel, setSelectedTrendMapel] = useState('all')
  const [mapelPeriode, setMapelPeriode] = useState<string[]>([])
  const [loadingSiswa, setLoadingSiswa] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

    async function loadSiswa() {
      if (!profile?.id) {
        setLoadingSiswa(false)
        return
      }

      setLoadingSiswa(true)
      const supabase = createClient()
      const { data: siswa, error: siswaError } = await supabase
        .from('siswa')
        .select('id, nama')
        .eq('ortu_id', profile.id)
        .order('nama')

      if (cancelled) return

      if (siswaError) {
        console.error('Gagal mengambil siswa:', siswaError)
        setError(`Gagal mengambil data anak: ${siswaError.message}`)
        setSiswaList([])
        setLoadingSiswa(false)
        return
      }

      const rows = (siswa || []).map((item: any) => ({
        id: String(item.id),
        nama: item.nama || 'Siswa',
      }))
      setSiswaList(rows)
      setSelectedStudentId((previous) =>
        previous && rows.some((item) => item.id === previous)
          ? previous
          : rows[0]?.id || ''
      )
      setLoadingSiswa(false)
    }

    loadSiswa()
    return () => { cancelled = true }
  }, [profile?.id])

  useEffect(() => {
    let cancelled = false

    async function loadPerkembangan() {
      if (!selectedStudentId) {
        setData([])
        setYearlyData([])
        setMapelPeriode([])
        setLoading(false)
        return
      }

      setLoading(true)
      setError('')
      const supabase = createClient()

      // Data indikator yang sudah dinilai pada periode terpilih + tren tahun terpilih.
      const [{ data: perkembangan, error: queryError }, { data: yearlyRows }] = await Promise.all([
        supabase
          .from('v_perkembangan_bulanan_indikator')
          .select(`
            siswa_id, bulan, tahun, mapel, kode_indikator, nama_indikator,
            jumlah_observasi, rata_rata_skor, skor_minimum, skor_maksimum
          `)
          .eq('siswa_id', selectedStudentId)
          .eq('bulan', selectedMonth)
          .eq('tahun', selectedYear)
          .order('mapel')
          .order('kode_indikator'),
        supabase
          .from('v_perkembangan_bulanan_indikator')
          .select('bulan, mapel, rata_rata_skor, jumlah_observasi')
          .eq('siswa_id', selectedStudentId)
          .eq('tahun', selectedYear),
      ])

      if (cancelled) return
      setYearlyData((yearlyRows || []) as PerkembanganRow[])

      if (queryError) {
        console.error('Gagal mengambil perkembangan:', queryError)
        setError(`Gagal mengambil perkembangan: ${queryError.message}`)
        setData([])
        setMapelPeriode([])
        setLoading(false)
        return
      }

      // Ambil mata pelajaran dari sesi anak, bukan hanya dari view penilaian.
      // Dengan demikian mapel yang belum memiliki skor tetap ditampilkan.
      const { data: relasiSiswa, error: relasiError } = await supabase
        .from('sesi_siswa')
        .select('sesi_id, mapel')
        .eq('siswa_id', selectedStudentId)

      if (cancelled) return

      if (relasiError) {
        console.error('Gagal mengambil relasi sesi siswa:', relasiError)
        setError(`Data indikator terbaca, tetapi daftar mata pelajaran gagal dimuat: ${relasiError.message}`)
        setData((perkembangan || []) as PerkembanganRow[])
        setMapelPeriode([...new Set((perkembangan || []).map((row: any) => String(row.mapel)))])
        setLoading(false)
        return
      }

      const relasiRows = (relasiSiswa || []) as SesiSiswaRow[]
      const sesiIds = [...new Set(relasiRows.map((row) => row.sesi_id).filter(Boolean))] as string[]
      let mapelSet = new Set<string>()

      if (sesiIds.length > 0) {
        const { data: sesiRows, error: sesiError } = await supabase
          .from('sesi')
          .select('id, tanggal, mapel, status')
          .in('id', sesiIds)

        if (cancelled) return

        if (sesiError) {
          console.error('Gagal mengambil sesi:', sesiError)
          setError(`Data indikator terbaca, tetapi daftar sesi gagal dimuat: ${sesiError.message}`)
        } else {
          ;((sesiRows || []) as SesiRow[]).forEach((sesi) => {
            if (!sesi.tanggal || !sesi.mapel) return
            const date = new Date(`${sesi.tanggal}T00:00:00`)
            const month = date.getMonth() + 1
            const year = date.getFullYear()
            if (month === selectedMonth && year === selectedYear) {
              mapelSet.add(sesi.mapel.trim().toLowerCase())
            }
          })
        }
      }

      // Mapel dari view juga dipastikan masuk meskipun sesi tidak terbaca.
      ;((perkembangan || []) as PerkembanganRow[]).forEach((row) => {
        if (row.mapel) mapelSet.add(row.mapel.trim().toLowerCase())
      })

      setData((perkembangan || []) as PerkembanganRow[])
      setMapelPeriode([...mapelSet].sort((a, b) => formatMapel(a).localeCompare(formatMapel(b))))
      setLoading(false)
    }

    loadPerkembangan()
    return () => { cancelled = true }
  }, [selectedStudentId, selectedMonth, selectedYear])

  const groupedData = useMemo(() => {
    return data.reduce<Record<string, PerkembanganRow[]>>((groups, item) => {
      const key = item.mapel.trim().toLowerCase()
      if (!groups[key]) groups[key] = []
      groups[key].push(item)
      return groups
    }, {})
  }, [data])

  const totalObservasi = data.reduce(
    (total, item) => total + Number(item.jumlah_observasi || 0), 0
  )
  const totalSkor = data.reduce(
    (total, item) => total + Number(item.rata_rata_skor || 0) * Number(item.jumlah_observasi || 0), 0
  )
  const rataRataKeseluruhan = totalObservasi > 0 ? totalSkor / totalObservasi : 0
  const totalMapelDinilai = Object.keys(groupedData).length
  const selectedStudent = siswaList.find((item) => item.id === selectedStudentId)

  const trendMapelOptions = useMemo<MapelOption[]>(() => {
    const keys = new Set<string>()
    yearlyData.forEach((row) => {
      if (row.mapel) keys.add(row.mapel.trim().toLowerCase())
    })
    return [...keys]
      .sort((a, b) => formatMapel(a).localeCompare(formatMapel(b)))
      .map((value) => ({ value, label: formatMapel(value) }))
  }, [yearlyData])

  useEffect(() => {
    if (
      selectedTrendMapel !== 'all' &&
      !trendMapelOptions.some((opt) => opt.value === selectedTrendMapel)
    ) {
      setSelectedTrendMapel('all')
    }
  }, [selectedTrendMapel, trendMapelOptions])

  const monthlyTrendPoints = useMemo<MonthlyTrendPoint[]>(() => {
    const shortMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
    const byMonth = new Map<number, { weightedSum: number; obs: number }>()
    yearlyData.forEach((row) => {
      if (
        selectedTrendMapel !== 'all' &&
        (row.mapel || '').trim().toLowerCase() !== selectedTrendMapel
      ) {
        return
      }
      const m = Number(row.bulan)
      if (!m) return
      const obs = Math.max(1, Number(row.jumlah_observasi || 1))
      const cur = byMonth.get(m) ?? { weightedSum: 0, obs: 0 }
      cur.weightedSum += Number(row.rata_rata_skor || 0) * obs
      cur.obs += obs
      byMonth.set(m, cur)
    })
    return shortMonths.map((label, idx) => {
      const month = idx + 1
      const entry = byMonth.get(month)
      return {
        month,
        label,
        avgScore: entry && entry.obs > 0 ? entry.weightedSum / entry.obs : null,
        observationCount: entry?.obs ?? 0,
      }
    })
  }, [yearlyData, selectedTrendMapel])

  const radarConfig = useMemo<{
    title: string
    subtitle: string
    axes: RadarAxisPoint[]
  }>(() => {
    const mapelKeys = Object.keys(groupedData)
    if (mapelKeys.length >= 3) {
      const axes = mapelKeys
        .sort((a, b) => formatMapel(a).localeCompare(formatMapel(b)))
        .map((key) => {
          const rows = groupedData[key]
          const obs = rows.reduce((sum, r) => sum + Number(r.jumlah_observasi || 0), 0)
          const weighted = rows.reduce(
            (sum, r) => sum + Number(r.rata_rata_skor || 0) * Number(r.jumlah_observasi || 0),
            0
          )
          return {
            key,
            label: formatMapel(key),
            score: obs > 0 ? weighted / obs : 0,
          }
        })
      return {
        title: 'Profil Capaian per Mata Pelajaran',
        subtitle: `Perbandingan rata-rata skor tiap mata pelajaran pada ${namaBulan[selectedMonth - 1]} ${selectedYear} (skala 1–4).`,
        axes,
      }
    }

    const indicatorAxes: RadarAxisPoint[] = data.map((item) => ({
      key: `${item.mapel}-${item.kode_indikator}`,
      label: item.nama_indikator,
      score: Number(item.rata_rata_skor || 0),
    }))
    return {
      title: 'Profil Capaian Indikator',
      subtitle: `Sebaran skor indikator pada ${namaBulan[selectedMonth - 1]} ${selectedYear} (skala 1–4).`,
      axes: indicatorAxes,
    }
  }, [groupedData, data, selectedMonth, selectedYear])

  function handlePrint() {
    window.print()
  }

  function handleDownloadPDF() {
    if (!selectedStudent) return
    downloadRaporPDF({
      namaSiswa: selectedStudent.nama,
      bulan: selectedMonth,
      tahun: selectedYear,
      mapelPeriode,
      data,
    })
  }

  return (
    <div className="min-h-screen bg-[#F8FAF7] print:min-h-0 print:bg-white">
      <style jsx global>{`
        @page { size: A4; margin: 14mm; }
        @media print {
          body { background: #fff !important; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
          .no-print { display: none !important; }
          .print-report { max-width: none !important; padding: 0 !important; margin: 0 !important; }
          .print-card { break-inside: avoid; box-shadow: none !important; }
          .print-section { break-inside: avoid; }
          .print-only { display: block !important; }
        }
        .print-only { display: none; }
      `}</style>

      <div className="print-report mx-auto max-w-6xl px-4 py-6 md:px-6 md:py-8">
        <div className="no-print mb-7 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
              <TrendingUp size={25} />
            </div>
            <h1 className="text-2xl font-black text-emerald-950 md:text-3xl">Perkembangan Belajar</h1>
            <p className="mt-2 text-sm text-slate-500">
              Pantau perkembangan kemampuan belajar anak berdasarkan evaluasi setiap pertemuan bersama tentor.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handlePrint}
              disabled={!selectedStudentId || loading || loadingSiswa}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-700 shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Printer size={18} />
              Cetak
            </button>
            <button
              type="button"
              onClick={handleDownloadPDF}
              disabled={!selectedStudentId || loading || loadingSiswa}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download size={18} />
              Download Rapor PDF
            </button>
          </div>
        </div>

        <div className="no-print mb-6 rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <CalendarDays size={19} className="text-emerald-700" />
            <h2 className="font-bold text-slate-800">Pilih Periode Laporan</h2>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <label className="mb-2 block text-xs font-bold text-slate-500">ANAK</label>
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                disabled={loadingSiswa || siswaList.length === 0}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 outline-none focus:border-emerald-600"
              >
                {siswaList.length === 0 && <option value="">Belum ada anak</option>}
                {siswaList.map((siswa) => (
                  <option key={siswa.id} value={siswa.id}>{siswa.nama}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-2 block text-xs font-bold text-slate-500">BULAN</label>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 outline-none focus:border-emerald-600"
              >
                {namaBulan.map((bulan, index) => (
                  <option key={bulan} value={index + 1}>{bulan}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-2 block text-xs font-bold text-slate-500">TAHUN</label>
              <input
                type="number"
                min={2020}
                max={2100}
                value={selectedYear}
                onChange={(e) => {
                  const value = Number(e.target.value)
                  if (value >= 2020 && value <= 2100) setSelectedYear(value)
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 outline-none focus:border-emerald-600"
              />
            </div>
          </div>
        </div>

        {error && (
          <div className="no-print mb-6 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle size={20} className="mt-0.5 shrink-0" />
            <div><p className="font-bold">Terjadi Kesalahan</p><p className="mt-1">{error}</p></div>
          </div>
        )}

        {loadingSiswa && (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <RefreshCw className="mx-auto mb-3 animate-spin text-emerald-700" />
            <p className="text-sm text-slate-500">Memuat data anak...</p>
          </div>
        )}

        {!loadingSiswa && siswaList.length === 0 && !error && (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <Users size={35} className="mx-auto mb-3 text-slate-300" />
            <h3 className="font-bold text-slate-700">Data anak belum tersedia</h3>
            <p className="mt-2 text-sm text-slate-400">Belum ada siswa yang terhubung dengan akun orang tua ini.</p>
          </div>
        )}

        {!loadingSiswa && selectedStudentId && (
          <div className="space-y-5">
            <header className="border-b-2 border-emerald-800 pb-4">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">CBS · Learning Progress Report</p>
              <h2 className="mt-2 text-2xl font-black text-emerald-950">Laporan Perkembangan Belajar</h2>
              <p className="mt-1 text-sm text-slate-600">
                {selectedStudent?.nama || 'Siswa'} · {namaBulan[selectedMonth - 1]} {selectedYear}
              </p>
              <p className="print-only mt-1 text-xs text-slate-500">Laporan berdasarkan observasi tentor pada sesi pembelajaran dalam periode terpilih.</p>
            </header>

            {loading ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
                <RefreshCw className="mx-auto mb-3 animate-spin text-emerald-700" />
                <p className="text-sm text-slate-500">Memuat perkembangan belajar...</p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="print-card rounded-2xl bg-[#063D27] p-5 text-white">
                    <p className="text-sm text-emerald-100">Rata-rata skor observasi</p>
                    <p className="mt-2 text-3xl font-black">{totalObservasi ? formatSkor(rataRataKeseluruhan) : '—'} <span className="text-sm">/ 4</span></p>
                  </div>
                  <div className="print-card rounded-2xl border border-emerald-100 bg-white p-5">
                    <p className="text-sm font-semibold text-slate-500">Mapel memiliki penilaian</p>
                    <p className="mt-2 text-3xl font-black text-slate-800">{totalMapelDinilai}</p>
                  </div>
                  <div className="print-card rounded-2xl border border-emerald-100 bg-white p-5">
                    <p className="text-sm font-semibold text-slate-500">Total observasi indikator</p>
                    <p className="mt-2 text-3xl font-black text-slate-800">{totalObservasi}</p>
                  </div>
                </div>

                {mapelPeriode.length === 0 && data.length === 0 ? (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800">
                    Belum ada sesi atau penilaian untuk anak pada periode ini.
                  </div>
                ) : (
                  <section className="space-y-4">
                    <div>
                      <h3 className="text-lg font-black text-slate-900">Ringkasan seluruh mata pelajaran</h3>
                      <p className="text-xs text-slate-500">Mata pelajaran diambil dari sesi siswa pada bulan dan tahun terpilih.</p>
                    </div>

                    {mapelPeriode.map((mapel) => {
                      const indikator = groupedData[mapel] || []
                      const observasi = indikator.reduce((sum, item) => sum + Number(item.jumlah_observasi || 0), 0)
                      const skorTotal = indikator.reduce((sum, item) => sum + Number(item.rata_rata_skor || 0) * Number(item.jumlah_observasi || 0), 0)
                      const rata = observasi ? skorTotal / observasi : 0

                      return (
                        <section key={mapel} className="print-section print-card overflow-hidden rounded-2xl border border-emerald-100 bg-white shadow-sm">
                          <div className="flex flex-col gap-2 border-b border-emerald-100 bg-[#F3F8F1] p-4 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex items-center gap-3">
                              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-emerald-800"><BookOpen size={20} /></div>
                              <div>
                                <h4 className="font-black text-emerald-950">{formatMapel(mapel)}</h4>
                                <p className="text-xs text-slate-500">{indikator.length} indikator dinilai · {observasi} observasi</p>
                              </div>
                            </div>
                            {indikator.length > 0 ? (
                              <div className="text-left sm:text-right">
                                <p className="text-xs text-slate-500">Rata-rata mapel</p>
                                <p className="text-xl font-black text-emerald-800">{formatSkor(rata)} / 4</p>
                              </div>
                            ) : (
                              <span className="w-fit rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">Belum ada penilaian</span>
                            )}
                          </div>

                          {indikator.length === 0 ? (
                            <p className="p-4 text-sm text-slate-500">Belum ada indikator yang dinilai pada mata pelajaran ini dalam periode laporan.</p>
                          ) : (
                            <div className="divide-y divide-slate-100">
                              {indikator.map((item) => {
                                const skor = Number(item.rata_rata_skor || 0)
                                const progress = Math.min(100, Math.max(0, (skor / 4) * 100))
                                return (
                                  <div key={`${mapel}-${item.kode_indikator}`} className="p-4">
                                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                      <div>
                                        <h5 className="font-bold text-slate-800">{item.nama_indikator}</h5>
                                        <p className="text-xs text-slate-400">{item.jumlah_observasi} kali observasi · rentang skor {item.skor_minimum}–{item.skor_maksimum}</p>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <span className={`rounded-full px-3 py-1 text-xs font-bold ${getWarnaSkor(skor)}`}>{getDeskripsiSkor(skor)}</span>
                                        <strong className="min-w-[65px] text-right text-lg text-emerald-800">{formatSkor(skor)}/4</strong>
                                      </div>
                                    </div>
                                    <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100">
                                      <div className="h-full rounded-full bg-emerald-600" style={{ width: `${progress}%` }} />
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                          )}
                        </section>
                      )
                    })}
                  </section>
                )}

                <MonthlyProgressLineChart
                  year={selectedYear}
                  selectedMonth={selectedMonth}
                  points={monthlyTrendPoints}
                  mapelOptions={trendMapelOptions}
                  selectedMapel={selectedTrendMapel}
                  onMapelChange={setSelectedTrendMapel}
                />

                <SubjectRadarChart
                  title={radarConfig.title}
                  subtitle={radarConfig.subtitle}
                  axes={radarConfig.axes}
                />

                {data.length > 0 && (
                  <section className="print-section rounded-2xl border border-emerald-100 bg-white p-5">
                    <h3 className="mb-4 text-lg font-black text-slate-900">Grafik capaian indikator</h3>
                    <p className="mb-4 text-xs text-slate-500">Rata-rata skor setiap indikator pada periode terpilih, skala 1–4.</p>
                    <div className="space-y-4">
                      {data.map((item) => {
                        const score = Number(item.rata_rata_skor || 0)
                        return (
                          <div key={`chart-${item.mapel}-${item.kode_indikator}`}>
                            <div className="mb-1 flex justify-between gap-3 text-xs">
                              <span className="font-medium text-slate-700">{formatMapel(item.mapel)} · {item.nama_indikator}</span>
                              <strong className="text-emerald-800">{formatSkor(score)}/4</strong>
                            </div>
                            <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                              <div className="h-full rounded-full bg-emerald-600" style={{ width: `${Math.max(0, Math.min(100, score / 4 * 100))}%` }} />
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </section>
                )}

                <section className="print-section rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="flex items-start gap-3">
                    <div className="rounded-xl bg-emerald-50 p-2 text-emerald-700"><TrendingUp size={20} /></div>
                    <div>
                      <h3 className="font-bold text-slate-800">Panduan membaca penilaian</h3>
                      <p className="mt-2 text-sm leading-relaxed text-slate-500">
                        Penilaian menggunakan skala 1–4 berdasarkan indikator kemampuan yang dipilih tentor pada setiap pertemuan. Rata-rata dihitung dari observasi yang tercatat selama periode laporan. Mata pelajaran tanpa observasi ditandai belum ada penilaian.
                      </p>
                      <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                        <span className="rounded-lg bg-orange-50 px-2 py-2 font-semibold text-orange-700">1 – Perlu Pendampingan</span>
                        <span className="rounded-lg bg-amber-50 px-2 py-2 font-semibold text-amber-700">2 – Mulai Berkembang</span>
                        <span className="rounded-lg bg-green-50 px-2 py-2 font-semibold text-green-700">3 – Baik</span>
                        <span className="rounded-lg bg-emerald-50 px-2 py-2 font-semibold text-emerald-700">4 – Sangat Baik</span>
                      </div>
                    </div>
                  </div>
                </section>
                <footer className="border-t border-slate-200 pt-4 text-center text-xs text-slate-400">
                  CBS · Laporan perkembangan belajar · {selectedStudent?.nama || 'Siswa'} · {namaBulan[selectedMonth - 1]} {selectedYear}
                </footer>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
