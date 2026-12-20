import Link from 'next/link'
import { redirect, notFound } from 'next/navigation'
import { ArrowLeft, Gamepad2, Trophy } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getLearningGameLeaderboard } from '@/lib/learning-games-leaderboard'
import GamePlayer from '../GamePlayer'

export const dynamic = 'force-dynamic'

function formatDuration(value: number | null) {
  const seconds = Math.max(0, Number(value || 0))
  const minutes = Math.floor(seconds / 60)
  const remainder = seconds % 60
  return `${minutes}:${String(remainder).padStart(2, '0')}`
}

export default async function PlayLearningGamePage({
  params,
  searchParams,
}: {
  params: { gameId: string }
  searchParams: { studentId?: string }
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [{ data: game }, { data: students }] = await Promise.all([
    supabase
      .from('learning_games')
      .select('id, title, description, subject, class_level')
      .eq('id', params.gameId)
      .eq('is_published', true)
      .maybeSingle(),
    supabase
      .from('siswa')
      .select('id, nama, kelas')
      .eq('ortu_id', user.id)
      .or('aktif.eq.true,aktif.is.null')
      .order('nama', { ascending: true }),
  ])

  if (!game) notFound()

  const studentList = students ?? []
  const selectedStudent =
    studentList.find((student) => student.id === searchParams.studentId) ??
    (studentList.length === 1 ? studentList[0] : null)

  if (!selectedStudent) redirect('/ortu/games')

  const { data: leaderboard } = await getLearningGameLeaderboard(createAdminClient(), game.id)

  return (
    <main className="min-h-screen bg-[#F5F7FA] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <Link href="/ortu/games" className="inline-flex items-center gap-2 text-sm font-bold text-emerald-800 hover:underline">
          <ArrowLeft className="h-4 w-4" /> Semua Quiz &amp; TO
        </Link>

        <section className="rounded-3xl border border-[#DDE7E2] bg-white p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-800">
              <Gamepad2 className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-black text-slate-900">{game.title}</h1>
              <p className="mt-1 text-sm text-slate-500">
                {[game.subject, game.class_level].filter(Boolean).join(' · ') || 'Quiz & TO'}
              </p>
            </div>
          </div>
          {game.description && <p className="mt-4 text-sm leading-6 text-slate-600">{game.description}</p>}
        </section>

        <GamePlayer
          gameId={game.id}
          studentId={selectedStudent.id}
          studentName={selectedStudent.nama}
        />

        <section className="rounded-3xl border border-amber-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-4 flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-600" />
            <h2 className="text-lg font-black text-slate-900">Leaderboard Quiz &amp; TO ini</h2>
          </div>
          {!leaderboard || leaderboard.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Belum ada skor. Jadilah pemain pertama!</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-left text-sm">
                <thead className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                  <tr><th className="px-3 py-3">#</th><th className="px-3 py-3">Nama siswa</th><th className="px-3 py-3">Kelas</th><th className="px-3 py-3 text-right">Skor</th><th className="px-3 py-3 text-right">Benar</th><th className="px-3 py-3 text-right">Salah</th><th className="px-3 py-3 text-right">Tidak diisi</th><th className="px-3 py-3 text-right">Waktu</th></tr>
                </thead>
                <tbody>
                  {(leaderboard as any[]).slice(0, 10).map((row, index) => {
                    const hasTotal = row.total_questions != null && Number(row.total_questions) > 0
                    return (
                    <tr key={`${row.student_id}-${index}`} className={`border-b border-slate-50 last:border-0 ${row.student_id === selectedStudent.id ? 'bg-emerald-50/60' : ''}`}>
                      <td className="px-3 py-3 font-black text-slate-500">{index + 1}</td>
                      <td className="px-3 py-3 font-bold text-slate-800">
                        {row.student_name}
                        {row.student_id === selectedStudent.id && (
                          <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">Anak Anda</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-slate-500">{row.class_name}</td>
                      <td className="px-3 py-3 text-right font-black text-emerald-800">{row.score}</td>
                      <td className="px-3 py-3 text-right font-semibold text-emerald-700">
                        {hasTotal ? `${row.correct_count ?? 0}/${row.total_questions}` : '-'}
                      </td>
                      <td className="px-3 py-3 text-right text-slate-600">
                        {hasTotal ? `${row.wrong_count ?? 0}/${row.total_questions}` : '-'}
                      </td>
                      <td className="px-3 py-3 text-right text-amber-700">
                        {hasTotal ? `${row.blank_count ?? 0}/${row.total_questions}` : '-'}
                      </td>
                      <td className="px-3 py-3 text-right text-slate-500">{formatDuration(row.duration_seconds)}</td>
                    </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
