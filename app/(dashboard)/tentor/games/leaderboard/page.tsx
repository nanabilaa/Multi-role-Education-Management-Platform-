import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AlertCircle, ArrowLeft, ChevronDown, Trophy } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import ExportDocumentButtons from '@/components/ui/ExportDocumentButtons'
import EssayReviewQueue, { type PendingEssayAttempt } from '@/components/tentor/EssayReviewQueue'

export const dynamic = 'force-dynamic'

function formatDuration(value: number | null) {
  const seconds = Math.max(0, Number(value || 0))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export default async function TentorLearningGamesLeaderboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = createAdminClient()
  const [{ data, error }, { data: recentAttempts, error: recentError }, { data: pendingEssays, error: pendingError }] = await Promise.all([
    supabase.rpc('get_learning_game_leaderboard', { p_game_id: null }),
    admin
      .from('learning_game_attempts')
      .select('id, score, total_questions, wrong_count, mistakes, finished_at, game:learning_games(title), student:siswa(kode_siswa, nama, kelas)')
      .eq('status', 'completed')
      .order('finished_at', { ascending: false })
      .limit(20),
    admin
      .from('learning_game_attempts')
      .select('id, finished_at, total_questions, wrong_count, essay_answers, game:learning_games(title), student:siswa(kode_siswa, nama, kelas)')
      .eq('status', 'pending_review')
      .order('finished_at', { ascending: false })
      .limit(30),
  ])

  return (
    <main className="min-h-screen bg-[#F8FAF7] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-5">
        <Link href="/tentor/games" className="inline-flex items-center gap-2 text-sm font-bold text-emerald-800 hover:underline">
          <ArrowLeft className="h-4 w-4" /> Kembali ke Quiz &amp; TO
        </Link>
        <section className="rounded-3xl bg-[#0B513B] p-6 text-white sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Trophy className="h-8 w-8" />
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-white/70">Tentor Portal</p>
                <h1 className="text-2xl font-black sm:text-3xl">Leaderboard Siswa</h1>
              </div>
            </div>
            <ExportDocumentButtons
              compact
              title="Leaderboard Quiz & TO Siswa CBS"
              subtitle={`Total peserta: ${(data ?? []).length} siswa`}
              filename="leaderboard-quiz-to-cbs"
              columns={[
                { header: 'Peringkat', key: 'peringkat', align: 'center' },
                { header: 'Nama Siswa', key: 'nama' },
                { header: 'Kelas', key: 'kelas' },
                { header: 'Total Skor', key: 'skor', align: 'right' },
                { header: 'Salah', key: 'salah', align: 'right' },
                { header: 'Waktu', key: 'waktu', align: 'right' },
              ]}
              rows={((data as any[]) ?? []).map((row, idx) => ({
                peringkat: idx + 1,
                nama: row.student_name,
                kelas: row.class_name,
                skor: row.score,
                salah: row.total_questions != null && Number(row.total_questions) > 0 ? `${row.wrong_count ?? 0}/${row.total_questions}` : '-',
                waktu: formatDuration(row.duration_seconds),
              }))}
            />
          </div>
          <p className="mt-3 text-sm text-white/80">Pantau akumulasi skor terbaik siswa dari seluruh Quiz &amp; TO CBS.</p>
        </section>

        <EssayReviewQueue
          initialAttempts={(pendingEssays ?? []) as PendingEssayAttempt[]}
          migrationMissing={Boolean(pendingError)}
        />

        <section className="overflow-hidden rounded-3xl border border-[#DDE9DB] bg-white shadow-sm">
          {error ? (
            <p className="p-6 text-sm text-amber-800">Leaderboard belum tersedia. Jalankan scripts/migration_learning_games.sql.</p>
          ) : !data || data.length === 0 ? (
            <div className="p-10 text-center">
              <Trophy className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 font-bold text-slate-700">Belum ada skor siswa</p>
              <p className="mt-1 text-sm text-slate-500">Peringkat akan muncul setelah siswa menyelesaikan Quiz &amp; TO.</p>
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
                    <th className="px-5 py-4 text-right">Salah</th>
                    <th className="px-5 py-4 text-right">Total waktu</th>
                  </tr>
                </thead>
                <tbody>
                  {(data as any[]).map((row, index) => (
                    <tr key={row.student_id} className="border-t border-slate-100">
                      <td className="px-5 py-4 font-black text-slate-500">{index + 1}</td>
                      <td className="px-5 py-4 font-bold text-slate-800">{row.student_name}</td>
                      <td className="px-5 py-4 text-slate-500">{row.class_name}</td>
                      <td className="px-5 py-4 text-right font-black text-emerald-800">{row.score}</td>
                      <td className="px-5 py-4 text-right text-slate-600">
                        {row.total_questions != null && Number(row.total_questions) > 0
                          ? `${row.wrong_count ?? 0}/${row.total_questions}`
                          : '-'}
                      </td>
                      <td className="px-5 py-4 text-right text-slate-500">{formatDuration(row.duration_seconds)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <EssayReviewQueue
          initialAttempts={(pendingEssays ?? []) as PendingEssayAttempt[]}
          migrationMissing={Boolean(pendingError)}
        />

        <section className="overflow-hidden rounded-3xl border border-[#DDE9DB] bg-white shadow-sm">
          <div className="flex items-center gap-2 border-b border-slate-100 p-5">
            <AlertCircle className="h-5 w-5 text-rose-600" />
            <div>
              <h2 className="font-black text-slate-900">Evaluasi Kesalahan Siswa Terbaru</h2>
              <p className="text-xs text-slate-500">Pantau soal yang paling sering salah dijawab oleh siswa.</p>
            </div>
          </div>
          {recentError ? (
            <p className="p-6 text-sm text-amber-800">
              Data evaluasi kesalahan belum tersedia ({recentError.message}). Jalankan ulang scripts/migration_learning_games.sql di Supabase SQL Editor.
            </p>
          ) : !recentAttempts || recentAttempts.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">Belum ada riwayat pengerjaan siswa.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {(recentAttempts as any[]).map((attempt) => {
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
                        {mistakes.map((m: any, i: number) => (
                          <div key={i} className="rounded-xl border border-rose-100 bg-white p-3">
                            <p className="font-bold text-slate-800">{m.number ? `No. ${m.number}: ` : ''}{m.question || 'Soal'}</p>
                            <p className="mt-1 text-rose-700">Jawaban siswa: <span className="font-semibold">{m.selected_answer || '-'}</span></p>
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
      </div>
    </main>
  )
}
