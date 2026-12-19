
'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  GraduationCap,
  TrendingUp,
  UserRound,
  AlertCircle,
  ChevronDown,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/hooks/useAuth'

type Student = {
  id: string
  nama: string
  kelas: string
}

type Score = {
  kode_indikator: string
  nama_indikator: string
  mapel: string
  jumlah_observasi: number
  rata_rata_skor: number
  skor_minimum: number
  skor_maksimum: number
}

type Session = {
  id: string
  sesi_id: string
  siswa_id: string
  hadir: boolean | null
  materi: string | null
  deskripsi: string | null
  kelebihan: string | null
  kelemahan: string | null
  rekomendasi: string | null
  sesi: {
    id: string
    tanggal: string
    mapel: string
    status: string | null
    tentor_id: string | null
  } | null
}

type JournalStudent = {
  id: string
  sesi_siswa_id: string
  jurnal_id: string
  catatan: string | null
  soal_tugas_url: string | null
  soal_tugas_path: string | null
  jurnal: {
    id: string
    materi: string | null
    catatan: string | null
    ringkasan: string | null
    catatan_umum: string | null
    submitted_at: string | null
    foto_url: string | null
    foto_validasi_path: string | null
  } | null
}

const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April',
  'Mei', 'Juni', 'Juli', 'Agustus',
  'September', 'Oktober', 'November', 'Desember',
]

function formatDate(value: string) {
  return new Date(value + 'T00:00:00').toLocaleDateString(
    'id-ID',
    {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }
  )
}

function scoreLabel(score: number) {
  if (score >= 3.5) return 'Sangat Baik'
  if (score >= 2.5) return 'Baik'
  if (score >= 1.5) return 'Mulai Berkembang'
  return 'Perlu Pendampingan'
}

function scoreColor(score: number) {
  if (score >= 3.5) return 'bg-emerald-500'
  if (score >= 2.5) return 'bg-green-500'
  if (score >= 1.5) return 'bg-amber-500'
  return 'bg-orange-500'
}

export default function PerkembanganPage() {
  const { profile } = useAuth()

  const [students, setStudents] = useState<Student[]>([])
  const [selectedStudentId, setSelectedStudentId] = useState('')

  const now = new Date()

  const [selectedMonth, setSelectedMonth] = useState(
    now.getMonth() + 1
  )

  const [selectedYear, setSelectedYear] = useState(
    now.getFullYear()
  )

  const [sessions, setSessions] = useState<Session[]>([])
  const [journals, setJournals] = useState<JournalStudent[]>([])
  const [scores, setScores] = useState<Score[]>([])

  const [loadingStudents, setLoadingStudents] = useState(true)
  const [loadingData, setLoadingData] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  // Memuat seluruh anak milik akun orang tua.
  useEffect(() => {
    let active = true

    async function loadStudents() {
      if (!profile?.id) return

      setLoadingStudents(true)
      setErrorMessage('')

      const supabase = createClient()

      const { data, error } = await supabase
        .from('siswa')
        .select('id, nama, kelas')
        .eq('ortu_id', profile.id)
        .eq('aktif', true)
        .order('nama')

      if (!active) return

      if (error) {
        setErrorMessage(error.message)
        setStudents([])
        setLoadingStudents(false)
        return
      }

      const list = (data || []) as Student[]

      setStudents(list)

      setSelectedStudentId((previous) => {
        if (list.some((student) => student.id === previous)) {
          return previous
        }

        return list[0]?.id || ''
      })

      setLoadingStudents(false)
    }

    loadStudents()

    return () => {
      active = false
    }
  }, [profile?.id])

  // Memuat data perkembangan anak dan periode terpilih.
  useEffect(() => {
    let active = true

    async function loadDevelopment() {
      if (!selectedStudentId) {
        setSessions([])
        setJournals([])
        setScores([])
        return
      }

      setLoadingData(true)
      setErrorMessage('')

      const supabase = createClient()

      try {
        // 1. Mengambil sesi siswa beserta data sesi.
        const { data: sessionData, error: sessionError } =
          await supabase
            .from('sesi_siswa')
            .select(`
              id,
              sesi_id,
              siswa_id,
              hadir,
              materi,
              deskripsi,
              kelebihan,
              kelemahan,
              rekomendasi,
              sesi:sesi (
                id,
                tanggal,
                mapel,
                status,
                tentor_id
              )
            `)
            .eq('siswa_id', selectedStudentId)

        if (sessionError) throw sessionError

        const allSessions = (sessionData || []) as unknown as Session[]

        // Filter sesi berdasarkan bulan dan tahun terpilih.
        const monthlySessions = allSessions.filter((item) => {
          if (!item.sesi?.tanggal) return false

          const date = new Date(
            item.sesi.tanggal + 'T00:00:00'
          )

          return (
            date.getMonth() + 1 === selectedMonth &&
            date.getFullYear() === selectedYear
          )
        })

        const sessionIds = monthlySessions.map(
          (item) => item.id
        )

        // 2. Mengambil jurnal per siswa.
        let journalData: JournalStudent[] = []

        if (sessionIds.length > 0) {
          const { data, error } = await supabase
            .from('jurnal_siswa')
            .select(`
              id,
              sesi_siswa_id,
              jurnal_id,
              catatan,
              soal_tugas_url,
              jurnal:jurnal (
                id,
                materi,
                catatan,
                ringkasan,
                catatan_umum,
                submitted_at,
                foto_url, 
                foto_validasi_path
              )
            `)
            .in('sesi_siswa_id', sessionIds)

          if (error) throw error

          journalData = (data || []) as unknown as JournalStudent[]

journalData = await Promise.all(
  journalData.map(async (row) => {
    const soalPath = row.soal_tugas_path?.replace(
      /^soal-tugas-siswa\//,
      ''
    )

    const validasiPath = row.jurnal?.foto_validasi_path?.replace(
      /^validasi-sesi\//,
      ''
    )

    const [soalSigned, validasiSigned] = await Promise.all([
      soalPath
        ? supabase.storage
            .from('soal-tugas-siswa')
            .createSignedUrl(soalPath, 3600)
        : Promise.resolve(null),

      validasiPath
        ? supabase.storage
            .from('validasi-sesi')
            .createSignedUrl(validasiPath, 3600)
        : Promise.resolve(null),
    ])

    if (soalSigned?.error) {
      console.error('[SIGNED SOAL ERROR]', soalSigned.error)
    }

    if (validasiSigned?.error) {
      console.error('[SIGNED VALIDASI ERROR]', validasiSigned.error)
    }

    return {
      ...row,
      soal_tugas_url: soalSigned?.data?.signedUrl ?? null,
      jurnal: row.jurnal
        ? {
            ...row.jurnal,
            foto_url: validasiSigned?.data?.signedUrl ?? null,
          }
        : null,
    }
  })
)

        }

        // 3. Mengambil rekap indikator bulanan.
        const { data: scoreData, error: scoreError } =
          await supabase
            .from('v_perkembangan_bulanan_indikator')
            .select('*')
            .eq('siswa_id', selectedStudentId)
            .eq('bulan', selectedMonth)
            .eq('tahun', selectedYear)
            .order('mapel')
            .order('kode_indikator')

        if (scoreError) throw scoreError

        if (!active) return

        setSessions(monthlySessions)
        setJournals(journalData)
        setScores((scoreData || []) as Score[])

      } catch (error: any) {
        console.error(
          '[Perkembangan Anak] Error:',
          error
        )

        if (active) {
          setErrorMessage(
            error.message || 'Gagal mengambil data perkembangan.'
          )

          setSessions([])
          setJournals([])
          setScores([])
        }
      } finally {
        if (active) setLoadingData(false)
      }
    }

    loadDevelopment()

    return () => {
      active = false
    }
  }, [selectedStudentId, selectedMonth, selectedYear])

  const selectedStudent = students.find(
    (student) => student.id === selectedStudentId
  )

  // Sesi yang benar-benar selesai dan dihadiri.
  const attendedSessions = useMemo(
    () =>
      sessions.filter(
        (item) =>
          item.hadir === true &&
          item.sesi?.status?.toLowerCase() === 'selesai'
      ),
    [sessions]
  )

  const completedSessions = sessions.filter(
    (item) =>
      item.sesi?.status?.toLowerCase() === 'selesai'
  )

  const totalTutors = new Set(
    attendedSessions
      .map((item) => item.sesi?.tentor_id)
      .filter(Boolean)
  ).size

  // Mengelompokkan penilaian berdasarkan mapel.
  const subjects = useMemo(() => {
    const grouped: Record<string, Score[]> = {}

    scores.forEach((score) => {
      if (!grouped[score.mapel]) {
        grouped[score.mapel] = []
      }

      grouped[score.mapel].push(score)
    })

    return Object.entries(grouped).map(([mapel, items]) => {
      const total = items.reduce(
        (sum, item) => sum + Number(item.rata_rata_skor),
        0
      )

      return {
        mapel,
        items,
        average: items.length ? total / items.length : 0,
      }
    })
  }, [scores])

  const journalsBySession = useMemo(() => {
    const map: Record<string, JournalStudent> = {}

    journals.forEach((journal) => {
      map[journal.sesi_siswa_id] = journal
    })

    return map
  }, [journals])

  const yearOptions = Array.from(
    { length: 5 },
    (_, index) => now.getFullYear() - index
  )

  return (
    <div className="min-h-screen bg-[#F8FAF7]">
      <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6 lg:px-8">

        {/* HEADER */}
        <div className="mb-7">
          <div className="mb-2 flex items-center gap-2 text-sm font-bold text-emerald-700">
            <TrendingUp className="h-4 w-4" />
            PORTAL ORANG TUA CBS
          </div>

          <h1 className="text-2xl font-black text-[#063D27] sm:text-3xl">
            Perkembangan Anak
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Pantau aktivitas belajar, jurnal, dan perkembangan
            kemampuan anak setiap bulan.
          </p>
        </div>

        {/* FILTER */}
        <div className="mb-7 grid gap-4 rounded-3xl border border-[#DDE9DB] bg-white p-5 shadow-sm sm:grid-cols-3">

          <div>
            <label className="mb-2 block text-xs font-bold text-slate-500">
              PILIH ANAK
            </label>

            <div className="relative">
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                disabled={loadingStudents || students.length === 0}
                className="w-full appearance-none rounded-xl border border-slate-200 bg-white px-4 py-3 pr-10 text-sm font-bold text-slate-700 outline-none focus:border-emerald-500"
              >
                {students.length === 0 && (
                  <option value="">Belum ada anak terdaftar</option>
                )}

                {students.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.nama} - {student.kelas}
                  </option>
                ))}
              </select>

              <ChevronDown className="pointer-events-none absolute right-3 top-3.5 h-4 w-4 text-slate-400" />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-bold text-slate-500">
              BULAN
            </label>

            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 outline-none focus:border-emerald-500"
            >
              {MONTHS.map((month, index) => (
                <option key={month} value={index + 1}>
                  {month}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-xs font-bold text-slate-500">
              TAHUN
            </label>

            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 outline-none focus:border-emerald-500"
            >
              {yearOptions.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>
        </div>

        {errorMessage && (
          <div className="mb-6 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-bold">Gagal memuat perkembangan</p>
              <p className="mt-1">{errorMessage}</p>
            </div>
          </div>
        )}

        {loadingStudents ? (
          <div className="rounded-3xl bg-white p-12 text-center text-slate-500">
            Memuat data anak...
          </div>
        ) : students.length === 0 ? (
          <div className="rounded-3xl border border-[#DDE9DB] bg-white p-12 text-center">
            <GraduationCap className="mx-auto mb-4 h-12 w-12 text-slate-300" />
            <h2 className="font-bold text-slate-700">
              Belum ada data anak
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              Hubungi admin CBS untuk menghubungkan akun dengan data siswa.
            </p>
          </div>
        ) : (
          <>
            {/* STUDENT PROFILE */}
            <div className="mb-6 flex items-center gap-4 rounded-3xl bg-[#063D27] p-5 text-white shadow-lg">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15">
                <GraduationCap className="h-7 w-7" />
              </div>

              <div>
                <p className="text-xs font-semibold text-emerald-200">
                  PERKEMBANGAN SISWA
                </p>
                <h2 className="mt-1 text-xl font-black">
                  {selectedStudent?.nama}
                </h2>
                <p className="mt-1 text-sm text-emerald-100">
                  Kelas {selectedStudent?.kelas}
                </p>
              </div>
            </div>

            {loadingData ? (
              <div className="rounded-3xl bg-white p-12 text-center">
                <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-4 border-emerald-100 border-t-emerald-700" />
                <p className="text-sm text-slate-500">
                  Memuat perkembangan belajar...
                </p>
              </div>
            ) : (
              <>
                {/* SUMMARY */}
                <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">

                  <StatCard
                    icon={<CalendarDays />}
                    label="Sesi Selesai"
                    value={completedSessions.length}
                    description="Sesi berstatus selesai"
                  />

                  <StatCard
                    icon={<CheckCircle2 />}
                    label="Kehadiran"
                    value={attendedSessions.length}
                    description="Sesi yang dihadiri"
                  />

                  <StatCard
                    icon={<UserRound />}
                    label="Jumlah Tentor"
                    value={totalTutors}
                    description="Tentor berbeda"
                  />

                  <StatCard
                    icon={<BookOpen />}
                    label="Jurnal"
                    value={journals.length}
                    description="Catatan jurnal tersedia"
                  />
                </div>

                {/* SUBJECT DEVELOPMENT */}
                <section className="mb-8">
                  <div className="mb-4">
                    <h2 className="text-xl font-black text-[#063D27]">
                      Perkembangan per Mata Pelajaran
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Rata-rata penilaian indikator berdasarkan sesi
                      pembelajaran bulan {MONTHS[selectedMonth - 1]}.
                    </p>
                  </div>

                  {subjects.length === 0 ? (
                    <EmptyState text="Belum ada penilaian indikator untuk periode ini." />
                  ) : (
                    <div className="grid gap-4 lg:grid-cols-2">
                      {subjects.map((subject) => (
                        <div
                          key={subject.mapel}
                          className="rounded-3xl border border-[#DDE9DB] bg-white p-5 shadow-sm"
                        >
                          <div className="mb-4 flex items-center justify-between">
                            <h3 className="text-lg font-black text-slate-800">
                              {subject.mapel}
                            </h3>

                            <span className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-black text-emerald-700">
                              {subject.average.toFixed(2)} / 4
                            </span>
                          </div>

                          <p className="mb-4 text-xs font-semibold text-slate-500">
                            {scoreLabel(subject.average)}
                          </p>

                          <div className="mb-5 h-2 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${scoreColor(subject.average)}`}
                              style={{
                                width: `${Math.min(subject.average / 4 * 100, 100)}%`,
                              }}
                            />
                          </div>

                          <div className="space-y-4">
                            {subject.items.map((item) => (
                              <div key={item.kode_indikator}>
                                <div className="mb-1 flex items-center justify-between gap-2">
                                  <span className="text-sm font-semibold text-slate-700">
                                    {item.nama_indikator}
                                  </span>

                                  <span className="shrink-0 text-sm font-black text-emerald-700">
                                    {Number(item.rata_rata_skor).toFixed(2)}
                                  </span>
                                </div>

                                <div className="flex items-center justify-between text-xs text-slate-400">
                                  <span>
                                    {item.jumlah_observasi} observasi
                                  </span>
                                  <span>
                                    Skor {item.skor_minimum}–{item.skor_maksimum}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* JOURNAL HISTORY */}
                <section>
                  <div className="mb-4">
                    <h2 className="text-xl font-black text-[#063D27]">
                      Riwayat Jurnal Pembelajaran
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Catatan kegiatan belajar dan evaluasi tentor.
                    </p>
                  </div>

                  {sessions.length === 0 ? (
                    <EmptyState text="Belum ada sesi pembelajaran pada bulan ini." />
                  ) : (
                    <div className="space-y-4">
                      {sessions
                        .slice()
                        .sort((a, b) =>
                          (b.sesi?.tanggal || '').localeCompare(
                            a.sesi?.tanggal || ''
                          )
                        )
                        .map((item) => {
                          const journal = journalsBySession[item.id]

                          const sessionScoreCount = scores.reduce(
                            (total, score) => total + Number(score.jumlah_observasi),
                            0
                          )

                          return (
                            <div
                              key={item.id}
                              className="overflow-hidden rounded-3xl border border-[#DDE9DB] bg-white shadow-sm"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
                                <div>
                                  <p className="text-xs font-semibold text-slate-400">
                                    {item.sesi?.tanggal
                                      ? formatDate(item.sesi.tanggal)
                                      : '-'}
                                  </p>

                                  <h3 className="mt-1 font-black text-slate-800">
                                    {item.sesi?.mapel || 'Pembelajaran'}
                                  </h3>
                                </div>

                                <span
                                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                                    item.hadir === true
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : item.hadir === false
                                        ? 'bg-red-50 text-red-600'
                                        : 'bg-amber-50 text-amber-700'
                                  }`}
                                >
                                  {item.hadir === true
                                    ? 'Hadir'
                                    : item.hadir === false
                                      ? 'Tidak hadir'
                                      : 'Belum tercatat'}
                                </span>
                              </div>

                              <div className="space-y-4 p-5">
                                <div>
                                  <p className="mb-1 text-xs font-bold uppercase text-slate-400">
                                    Materi Pembelajaran
                                  </p>
                                  <p className="text-sm text-slate-700">
                                    {journal?.jurnal?.materi ||
                                      item.materi ||
                                      '-'}
                                  </p>
                                </div>

                                {(journal?.jurnal?.ringkasan ||
                                  journal?.jurnal?.catatan ||
                                  journal?.catatan ||
                                  item.deskripsi) && (
                                  <div>
                                    <p className="mb-1 text-xs font-bold uppercase text-slate-400">
                                      Catatan Pembelajaran
                                    </p>
                                    <p className="whitespace-pre-line text-sm leading-relaxed text-slate-600">
                                      {journal?.jurnal?.ringkasan ||
                                        journal?.jurnal?.catatan ||
                                        journal?.catatan ||
                                        item.deskripsi}
                                    </p>
                                  </div>
                                )}

                                {item.kelebihan && (
                                  <div className="rounded-xl bg-emerald-50 p-3">
                                    <p className="mb-1 text-xs font-bold text-emerald-800">
                                      Kelebihan Anak
                                    </p>
                                    <p className="whitespace-pre-line text-sm text-emerald-900">
                                      {item.kelebihan}
                                    </p>
                                  </div>
                                )}

                                {item.kelemahan && (
                                  <div className="rounded-xl bg-amber-50 p-3">
                                    <p className="mb-1 text-xs font-bold text-amber-800">
                                      Perlu Ditingkatkan
                                    </p>
                                    <p className="whitespace-pre-line text-sm text-amber-900">
                                      {item.kelemahan}
                                    </p>
                                  </div>
                                )}

                                {item.rekomendasi && (
                                  <div className="rounded-xl bg-blue-50 p-3">
                                    <p className="mb-1 text-xs font-bold text-blue-800">
                                      Rekomendasi Tentor
                                    </p>
                                    <p className="whitespace-pre-line text-sm text-blue-900">
                                      {item.rekomendasi}
                                    </p>
                                  </div>
                                )}

                                {journal?.jurnal?.catatan_umum && (
                                  <div>
                                    <p className="mb-1 text-xs font-bold uppercase text-slate-400">
                                      Catatan Umum Tentor
                                    </p>
                                    <p className="whitespace-pre-line text-sm text-slate-600">
                                      {journal.jurnal.catatan_umum}
                                    </p>
                                  </div>
                                )}

                                {journal?.soal_tugas_url && (
                                  <a
                                    href={journal.soal_tugas_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-2 text-sm font-bold text-emerald-700 hover:underline"
                                  >
                                    <BookOpen className="h-4 w-4" />
                                    Lihat Tugas
                                  </a>
                                )}

                                {journal?.jurnal?.foto_url && (
                                  <a
                                    href={journal.jurnal.foto_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="block"
                                  >
                                    <img
                                      src={journal.jurnal.foto_url}
                                      alt="Dokumentasi pembelajaran"
                                      className="max-h-64 rounded-xl object-cover"
                                    />
                                  </a>
                                )}

                                {!journal &&
                                  !item.materi &&
                                  !item.deskripsi &&
                                  !item.kelebihan &&
                                  !item.kelemahan &&
                                  !item.rekomendasi && (
                                    <p className="text-sm italic text-slate-400">
                                      Jurnal sesi ini belum tersedia.
                                    </p>
                                  )}
                              </div>
                            </div>
                          )
                        })}
                    </div>
                  )}
                </section>

                {/* FOOTER NOTE */}
                <div className="mt-7 rounded-2xl border border-blue-100 bg-blue-50 p-4">
                  <div className="flex items-start gap-3">
                    <Clock className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
                    <p className="text-xs leading-relaxed text-blue-800">
                      Laporan ini diperbarui otomatis berdasarkan jurnal
                      dan penilaian tentor yang tersimpan. Nilai rata-rata
                      dihitung dari observasi indikator yang tersedia.
                      Indikator yang belum dinilai tidak dianggap bernilai nol.
                    </p>
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}

function StatCard({
  icon,
  label,
  value,
  description,
}: {
  icon: React.ReactNode
  label: string
  value: number
  description: string
}) {
  return (
    <div className="rounded-3xl border border-[#DDE9DB] bg-white p-4 shadow-sm">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
        {icon}
      </div>

      <p className="text-2xl font-black text-[#063D27]">
        {value}
      </p>

      <p className="mt-1 text-sm font-bold text-slate-700">
        {label}
      </p>

      <p className="mt-1 text-xs text-slate-400">
        {description}
      </p>
    </div>
  )
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-9 text-center">
      <BookOpen className="mx-auto mb-3 h-9 w-9 text-slate-300" />
      <p className="text-sm text-slate-500">{text}</p>
    </div>
  )
}
