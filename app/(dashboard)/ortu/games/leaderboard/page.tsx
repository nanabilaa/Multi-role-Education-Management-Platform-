import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AlertCircle, ArrowLeft, ChevronDown, Medal, Trophy } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getLearningGameLeaderboard } from '@/lib/learning-games-leaderboard'

export const dynamic = 'force-dynamic'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function formatDuration(value: number | null) {
  const seconds = Math.max(0, Number(value || 0))
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`
}

export default async function LearningGamesLeaderboardPage({
  searchParams,
}: {
  searchParams?: { gameId?: string }
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const rawGameId = String(searchParams?.gameId || '').trim()
  const selectedGameId = UUID_RE.test(rawGameId) ? rawGameId : null

  const admin = createAdminClient()

  let attemptsQuery = admin
    .from('learning_game_attempts')
    .select('id, game_id, student_id, score, duration_seconds, total_questions, wrong_count, mistakes, finished_at, game:learning_games(title), student:siswa(kode_siswa, nama, kelas)')
    .eq('account_id', user.id)
    .eq('status', 'completed')
    .order('finished_at', { ascending: false })
    .limit(20)

  if (selectedGameId) {
    attemptsQuery = attemptsQuery.eq('game_id', selectedGameId)
  }

  const [{ data: gamesList }, { data, error }, { data: myStudents }, { data: myAttempts }] = await Promise.all([
    admin
      .from('learning_games')
      .select('id, title, subject, class_level')
      .eq('is_published', true)
      .order('created_at', { ascending: false }),
    getLearningGameLeaderboard(admin, selectedGameId),
    admin
      .from('siswa')
      .select('id, kode_siswa, nama, kelas')
      .eq('ortu_id', user.id)
      .order('nama', { ascending: true }),
    attemptsQuery,
  ])

  const selectedGame = (gamesList ?? []).find((g: any) => g.id === selectedGameId) ?? null

  const myStudentIds = new Set((myStudents ?? []).map((s) => s.id))

  return (
    <main className="min-h-screen bg-[#F5F7FA] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-5">
        <Link href="/ortu/games" className="inline-flex items-center gap-2 text-sm font-bold text-emerald-800 hover:underline">
          <ArrowLeft className="h-4 w-4" /> Kembali ke Quiz &amp; TO
        </Link>

        <section className="rounded-3xl bg-[#0B513B] p-6 text-white sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10">
              <Trophy className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-white/70">Papan Peringkat</p>
              <h1 className="text-2xl font-black sm:text-3xl">
                {selectedGame ? `Leaderboard: ${selectedGame.title}` : 'Leaderboard CBS'}
              </h1>
            </div>
          </div>
          <p className="mt-3 text-sm leading-6 text-white/80">
            {selectedGame
              ? 'Peringkat dihitung dari skor terbaik setiap siswa khusus untuk Quiz & TO ini.'
              : 'Peringkat dihitung dari akumulasi skor terbaik setiap siswa pada setiap Quiz & TO.'}
          </p>
        </section>

        {(gamesList ?? []).length > 0 && (
          <section className="rounded-3xl border border-[#DDE7E2] bg-white p-4 shadow-sm">
            <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-400">
              Pilih Leaderboard per Quiz &amp; TO
            </p>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/ortu/games/leaderboard"
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  !selectedGameId
                    ? 'bg-[#0B513B] text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                Semua Quiz &amp; TO
              </Link>
              {(gamesList ?? []).map((g: any) => (
                <Link
                  key={g.id}
                  href={`/ortu/games/leaderboard?gameId=${g.id}`}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    selectedGameId === g.id
                      ? 'bg-[#0B513B] text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {g.title}{g.subject ? ` · ${g.subject}` : ''}
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="overflow-hidden rounded-3xl border border-[#DDE7E2] bg-white shadow-sm">
          <div className="flex items-center gap-2 border-b border-slate-100 p-5">
            <Medal className="h-5 w-5 text-amber-600" />
            <h2 className="font-black text-slate-900">
              {selectedGame ? `Peringkat ${selectedGame.title}` : 'Peringkat keseluruhan'}
            </h2>
          </div>

          {error ? (
            <div className="p-6 text-sm leading-6 text-amber-800">
              Leaderboard belum tersedia. Jalankan scripts/migration_learning_games.sql melalui Supabase SQL Editor.
            </div>
          ) : !data || data.length === 0 ? (
            <div className="p-10 text-center">
              <Trophy className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 font-bold text-slate-700">Belum ada skor</p>
              <p className="mt-1 text-sm text-slate-500">Skor akan muncul setelah siswa menyelesaikan Quiz &amp; TO.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="px-5 py-4">Peringkat</th>
                    <th className="px-5 py-4">Nama siswa</th>
                    <th className="px-5 py-4">Kelas</th>
                    <th className="px-5 py-4 text-right">Total skor</th>
                    <th className="px-5 py-4 text-right">Benar</th>
                    <th className="px-5 py-4 text-right">Salah</th>
                    <th className="px-5 py-4 text-right">Tidak diisi</th>
                    <th className="px-5 py-4 text-right">Total waktu</th>
                  </tr>
                </thead>
                <tbody>
                  {(data as any[]).map((row, index) => {
                    const isMine = myStudentIds.has(row.student_id)
                    const hasTotal = row.total_questions != null && Number(row.total_questions) > 0
                    return (
                    <tr key={row.student_id} className={`border-t border-slate-100 ${isMine ? 'bg-emerald-50/60' : ''}`}>
                      <td className="px-5 py-4">
                        <span className={`inline-flex h-8 min-w-8 items-center justify-center rounded-full px-2 font-black ${
                          index === 0 ? 'bg-amber-100 text-amber-800' :
                          index === 1 ? 'bg-slate-200 text-slate-700' :
                          index === 2 ? 'bg-orange-100 text-orange-800' :
                          'bg-slate-50 text-slate-500'
                        }`}>{index + 1}</span>
                      </td>
                      <td className="px-5 py-4 font-bold text-slate-800">
                        {row.student_name}
                        {isMine && (
                          <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                            Anak Anda
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-slate-500">{row.class_name}</td>
                      <td className="px-5 py-4 text-right font-black text-emerald-800">{row.score}</td>
                      <td className="px-5 py-4 text-right font-semibold text-emerald-700">
                        {hasTotal ? `${row.correct_count ?? 0}/${row.total_questions}` : '-'}
                      </td>
                      <td className="px-5 py-4 text-right text-slate-600">
                        {hasTotal ? `${row.wrong_count ?? 0}/${row.total_questions}` : '-'}
                      </td>
                      <td className="px-5 py-4 text-right text-amber-700">
                        {hasTotal ? `${row.blank_count ?? 0}/${row.total_questions}` : '-'}
                      </td>
                      <td className="px-5 py-4 text-right text-slate-500">{formatDuration(row.duration_seconds)}</td>
                    </tr>
                  )})}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="overflow-hidden rounded-3xl border border-[#DDE7E2] bg-white shadow-sm">
          <div className="flex items-center gap-2 border-b border-slate-100 p-5">
            <AlertCircle className="h-5 w-5 text-rose-600" />
            <div>
              <h2 className="font-black text-slate-900">Riwayat &amp; Evaluasi Kesalahan Anak</h2>
              <p className="text-xs text-slate-500">Menampilkan hasil pengerjaan anak yang terhubung ke akun ini beserta soal yang salah.</p>
            </div>
          </div>

          {!myAttempts || myAttempts.length === 0 ? (
            <div className="p-6 text-sm text-slate-500">
              Belum ada riwayat pengerjaan Quiz &amp; TO untuk anak Anda.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {(myAttempts as any[]).map((attempt) => {
                const student = Array.isArray(attempt.student) ? attempt.student[0] : attempt.student
                const game = Array.isArray(attempt.game) ? attempt.game[0] : attempt.game
                const mistakes = Array.isArray(attempt.mistakes) ? attempt.mistakes : []
                return (
                  <details key={attempt.id} className="group p-5">
                    <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-black text-slate-900">
                          {student?.kode_siswa ? `${student.kode_siswa} · ` : ''}
                          {student?.nama ?? 'Siswa'} ({student?.kelas ?? '-'})
                        </p>
                        <p className="text-xs font-semibold text-slate-500">
                          {game?.title ?? 'Quiz & TO'} · {attempt.finished_at ? new Date(attempt.finished_at).toLocaleString('id-ID') : '-'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 text-xs font-bold">
                        <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-800">Skor: {attempt.score}</span>
                        {attempt.total_questions != null && (
                          <span className="rounded-full bg-rose-50 px-3 py-1 text-rose-700">
                            Salah: {attempt.wrong_count ?? mistakes.length} / {attempt.total_questions}
                          </span>
                        )}
                        <ChevronDown className="h-4 w-4 text-slate-400 transition-transform group-open:rotate-180" />
                      </div>
                    </summary>

                    {mistakes.length > 0 ? (
                      <div className="mt-3 space-y-2 rounded-2xl bg-rose-50/60 p-3.5 text-xs">
                        <p className="font-bold text-rose-900">Soal yang salah:</p>
                        {mistakes.map((m: any, i: number) => (
                          <div key={i} className="rounded-xl border border-rose-100 bg-white p-3">
                            <p className="font-bold text-slate-800">
                              {m.number ? `No. ${m.number}: ` : ''}{m.question || 'Soal'}
                            </p>
                            <p className="mt-1 text-rose-700">Jawaban anak: <span className="font-semibold">{m.selected_answer || '-'}</span></p>
                            <p className="text-emerald-700">Jawaban benar: <span className="font-semibold">{m.correct_answer || '-'}</span></p>
                          </div>
                        ))}
                      </div>
                    ) : attempt.total_questions != null && (attempt.wrong_count ?? 0) === 0 ? (
                      <p className="mt-3 text-xs font-semibold text-emerald-700">Semua soal dijawab benar.</p>
                    ) : (
                      <p className="mt-3 text-xs text-slate-400">Detail per soal belum tersedia pada format Quiz &amp; TO ini.</p>
                    )}
                  </details>
                )
              })}
            </div>
          )}
        </section>

        <p className="text-xs leading-5 text-slate-400">
          Leaderboard ini menggunakan skor terbaik tiap siswa pada setiap Quiz &amp; TO. Hasilnya ditujukan untuk motivasi belajar, bukan sebagai nilai ujian resmi.
        </p>
      </div>
    </main>
  )
}
