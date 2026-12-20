import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AlertCircle, ArrowLeft, ChevronDown, Trophy } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import ExportDocumentButtons from '@/components/ui/ExportDocumentButtons'
import EssayReviewQueue, { type PendingEssayAttempt } from '@/components/tentor/EssayReviewQueue'
import { extractQuestionsFromHtml, type ParsedQuizQuestion } from '@/lib/learning-games-questions'
import { computeAttemptBreakdown, getLearningGameLeaderboard } from '@/lib/learning-games-leaderboard'

export const dynamic = 'force-dynamic'

function formatDuration(value: number | null) {
  const seconds = Math.max(0, Number(value || 0))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function normalizeQuestionText(value: unknown): string {
  return String(value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function TentorLearningGamesLeaderboardPage({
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

  let recentQuery = admin
    .from('learning_game_attempts')
    .select('id, game_id, score, total_questions, wrong_count, mistakes, essay_answers, finished_at, game:learning_games(id, title, storage_path), student:siswa(kode_siswa, nama, kelas)')
    .eq('status', 'completed')
    .order('finished_at', { ascending: false })
    .limit(50)

  let pendingQuery = admin
    .from('learning_game_attempts')
    .select('id, finished_at, total_questions, wrong_count, essay_answers, game:learning_games(title), student:siswa(kode_siswa, nama, kelas)')
    .eq('status', 'pending_review')
    .order('finished_at', { ascending: false })
    .limit(30)

  if (selectedGameId) {
    recentQuery = recentQuery.eq('game_id', selectedGameId)
    pendingQuery = pendingQuery.eq('game_id', selectedGameId)
  }

  const [
    { data: gamesList },
    { data, error },
    { data: recentAttempts, error: recentError },
    { data: pendingEssays, error: pendingError },
  ] = await Promise.all([
    admin
      .from('learning_games')
      .select('id, title, subject, class_level')
      .order('created_at', { ascending: false }),
    getLearningGameLeaderboard(admin, selectedGameId),
    recentQuery,
    pendingQuery,
  ])

  const selectedGame = (gamesList ?? []).find((g: any) => g.id === selectedGameId) ?? null

  // Muat daftar pertanyaan dari HTML kuis untuk melengkapi soal yang dijawab benar
  // pada pengerjaan yang hanya menyimpan daftar `mistakes`.
  const parsedQuestionsByGame = new Map<string, ParsedQuizQuestion[]>()
  const storagePathsToFetch = new Map<string, string>()
  for (const attempt of (recentAttempts as any[]) ?? []) {
    const game = Array.isArray(attempt.game) ? attempt.game[0] : attempt.game
    const rawMistakes = Array.isArray(attempt.mistakes) ? attempt.mistakes : []
    const hasExplicitCorrect = rawMistakes.some((m: any) => m.is_correct === true)
    if (!hasExplicitCorrect && game?.id && game?.storage_path && !storagePathsToFetch.has(game.id)) {
      storagePathsToFetch.set(String(game.id), String(game.storage_path))
    }
  }

  await Promise.all(
    Array.from(storagePathsToFetch.entries()).map(async ([gameId, storagePath]) => {
      try {
        const { data: file } = await admin.storage.from('learning-games').download(storagePath)
        if (!file) return
        const html = await file.text()
        const parsed = extractQuestionsFromHtml(html)
        if (parsed.length > 0) {
          parsedQuestionsByGame.set(gameId, parsed)
        }
      } catch {
        // Abaikan jika file HTML tidak bisa diunduh/diurai.
      }
    })
  )

  const resolvedAttempts = ((recentAttempts as any[]) ?? []).map((attempt) => {
    const game = Array.isArray(attempt.game) ? attempt.game[0] : attempt.game
    const rawMistakes = Array.isArray(attempt.mistakes) ? attempt.mistakes : []
    const hasExplicitCorrect = rawMistakes.some((m: any) => m.is_correct === true)
    const parsedQuestions = game?.id ? parsedQuestionsByGame.get(String(game.id)) : undefined
    const breakdown = computeAttemptBreakdown({
      score: attempt.score,
      totalQuestions: attempt.total_questions,
      wrongCount: attempt.wrong_count,
      mistakes: rawMistakes,
    })

    if (!hasExplicitCorrect && parsedQuestions && parsedQuestions.length > 0) {
      const wrongByQuestion = new Map<string, any>()
      const wrongByNumber = new Map<number, any>()
      for (const m of rawMistakes) {
        const qKey = normalizeQuestionText(m?.question)
        if (qKey && !wrongByQuestion.has(qKey)) {
          wrongByQuestion.set(qKey, m)
        }
        const num = Number(m?.number)
        if (Number.isInteger(num) && num > 0 && !wrongByNumber.has(num)) {
          wrongByNumber.set(num, m)
        }
      }

      const allBlankRemaining = breakdown.correctCount === 0 && breakdown.blankCount > 0

      const fullItems = parsedQuestions.map((q) => {
        const qKey = normalizeQuestionText(q.question)
        const wrong = (qKey ? wrongByQuestion.get(qKey) : undefined) ?? wrongByNumber.get(q.number)
        if (wrong) {
          return {
            number: q.number,
            question: wrong.question || q.question,
            selected_answer: wrong.selected_answer || '-',
            correct_answer: wrong.correct_answer || q.correctAnswer || '-',
            is_correct: false,
            is_blank: false,
          }
        }
        if (allBlankRemaining) {
          return {
            number: q.number,
            question: q.question,
            selected_answer: 'Tidak diisi',
            correct_answer: q.correctAnswer || '-',
            is_correct: false,
            is_blank: true,
          }
        }
        return {
          number: q.number,
          question: q.question,
          selected_answer: q.correctAnswer || '-',
          correct_answer: q.correctAnswer || '-',
          is_correct: true,
          is_blank: false,
        }
      })

      return { ...attempt, resolvedItems: fullItems, breakdown }
    }

    const sorted = [...rawMistakes].sort(
      (a: any, b: any) => Number(a?.number ?? 0) - Number(b?.number ?? 0)
    )
    return { ...attempt, resolvedItems: sorted, breakdown }
  })

  const detailQuestionRows: Record<string, string | number>[] = []
  for (const attempt of resolvedAttempts) {
    const student = Array.isArray(attempt.student) ? attempt.student[0] : attempt.student
    const game = Array.isArray(attempt.game) ? attempt.game[0] : attempt.game
    const siswaLabel = `${student?.kode_siswa ? `${student.kode_siswa} · ` : ''}${student?.nama ?? 'Siswa'}`
    const kelasLabel = student?.kelas ?? '-'
    const quizTitle = game?.title ?? 'Quiz & TO'
    const skorLabel = attempt.score ?? '-'

    const items = Array.isArray(attempt.resolvedItems) ? attempt.resolvedItems : []
    const essays = Array.isArray(attempt.essay_answers) ? attempt.essay_answers : []
    const hasExplicitCorrect = items.some((m: any) => m.is_correct === true)
    const { correctCount, wrongCount, blankCount, totalQuestions } = attempt.breakdown

    for (const m of items) {
      const isCorrect = m.is_correct === true
      const isBlank =
        m.is_blank === true ||
        (!isCorrect && (!m.selected_answer || m.selected_answer === '-' || String(m.selected_answer).toLowerCase() === 'tidak diisi'))
      detailQuestionRows.push({
        siswa: siswaLabel,
        kelas: kelasLabel,
        quiz: quizTitle,
        skor: skorLabel,
        status: isCorrect ? 'Benar' : isBlank ? 'Tidak Diisi' : 'Salah',
        nomor: m.number ?? '-',
        pertanyaan: m.question || '-',
        jawaban: isBlank ? 'Tidak diisi' : m.selected_answer || '-',
        kunci: m.correct_answer || '-',
      })
    }

    if (blankCount > 0 && !items.some((m: any) => m.is_blank === true)) {
      detailQuestionRows.push({
        siswa: siswaLabel,
        kelas: kelasLabel,
        quiz: quizTitle,
        skor: skorLabel,
        status: `Tidak Diisi (${blankCount} soal)`,
        nomor: '-',
        pertanyaan: `${blankCount} dari ${totalQuestions} soal tidak diisi oleh siswa`,
        jawaban: 'Tidak diisi',
        kunci: '-',
      })
    }

    if (!hasExplicitCorrect && totalQuestions > 0 && correctCount > 0 && items.length <= wrongCount) {
      detailQuestionRows.push({
        siswa: siswaLabel,
        kelas: kelasLabel,
        quiz: quizTitle,
        skor: skorLabel,
        status: `Benar (${correctCount} soal)`,
        nomor: '-',
        pertanyaan: `${correctCount} dari ${totalQuestions} soal dijawab benar oleh siswa`,
        jawaban: 'Sesuai kunci jawaban',
        kunci: '-',
      })
    }

    for (const e of essays) {
      if (Number(e.number) === 0) continue
      detailQuestionRows.push({
        siswa: siswaLabel,
        kelas: kelasLabel,
        quiz: quizTitle,
        skor: skorLabel,
        status: 'Uraian',
        nomor: e.number ?? '-',
        pertanyaan: e.question || '-',
        jawaban: e.answer || '-',
        kunci: '-',
      })
    }

    if (items.length === 0 && essays.length === 0) {
      const totalQ = attempt.total_questions != null ? Number(attempt.total_questions) : null
      const wrongQ = attempt.wrong_count != null ? Number(attempt.wrong_count) : 0
      detailQuestionRows.push({
        siswa: siswaLabel,
        kelas: kelasLabel,
        quiz: quizTitle,
        skor: skorLabel,
        status: wrongQ === 0 ? 'Benar Semua' : `Salah ${wrongQ}`,
        nomor: '-',
        pertanyaan: totalQ != null && wrongQ === 0 ? `Semua ${totalQ} soal dijawab benar` : 'Detail per soal tidak tersedia',
        jawaban: '-',
        kunci: '-',
      })
    }
  }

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
                <h1 className="text-2xl font-black sm:text-3xl">
                  {selectedGame ? `Leaderboard: ${selectedGame.title}` : 'Leaderboard Siswa'}
                </h1>
              </div>
            </div>
            <ExportDocumentButtons
              compact
              title={
                selectedGame
                  ? `Leaderboard ${selectedGame.title} — CBS`
                  : 'Leaderboard Quiz & TO Siswa CBS'
              }
              subtitle={`Total peserta: ${(data ?? []).length} siswa`}
              filename={
                selectedGame
                  ? `leaderboard-${String(selectedGame.title || 'quiz')
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/^-|-$/g, '')}`
                  : 'leaderboard-quiz-to-cbs'
              }
              columns={[
                { header: 'Peringkat', key: 'peringkat', align: 'center' },
                { header: 'Nama Siswa', key: 'nama' },
                { header: 'Kelas', key: 'kelas' },
                { header: 'Total Skor', key: 'skor', align: 'right' },
                { header: 'Benar', key: 'benar', align: 'right' },
                { header: 'Salah', key: 'salah', align: 'right' },
                { header: 'Tidak Diisi', key: 'kosong', align: 'right' },
                { header: 'Waktu', key: 'waktu', align: 'right' },
              ]}
              rows={((data as any[]) ?? []).map((row, idx) => {
                const hasTotal = row.total_questions != null && Number(row.total_questions) > 0
                const totalQ = Number(row.total_questions ?? 0)
                const correctQ = Number(row.correct_count ?? 0)
                const wrongQ = Number(row.wrong_count ?? 0)
                const blankQ = Number(row.blank_count ?? 0)
                return {
                  peringkat: idx + 1,
                  nama: row.student_name,
                  kelas: row.class_name,
                  skor: row.score,
                  benar: hasTotal ? `${correctQ}/${totalQ}` : '-',
                  salah: hasTotal ? `${wrongQ}/${totalQ}` : '-',
                  kosong: hasTotal ? `${blankQ}/${totalQ}` : '-',
                  waktu: formatDuration(row.duration_seconds),
                }
              })}
              extraSections={
                detailQuestionRows.length > 0
                  ? [
                      {
                        title: 'Detail Soal Salah, Benar & Uraian Siswa',
                        subtitle: 'Rincian soal dari pengerjaan Quiz & TO terbaru.',
                        columns: [
                          { header: 'Siswa', key: 'siswa' },
                          { header: 'Kelas', key: 'kelas', align: 'center' },
                          { header: 'Quiz & TO', key: 'quiz' },
                          { header: 'Skor', key: 'skor', align: 'right' },
                          { header: 'Status', key: 'status', align: 'center' },
                          { header: 'No', key: 'nomor', align: 'center' },
                          { header: 'Pertanyaan', key: 'pertanyaan' },
                          { header: 'Jawaban Siswa', key: 'jawaban' },
                          { header: 'Kunci Jawaban', key: 'kunci' },
                        ],
                        rows: detailQuestionRows,
                      },
                    ]
                  : undefined
              }
            />
          </div>
          <p className="mt-3 text-sm text-white/80">
            {selectedGame
              ? 'Menampilkan peringkat dan rincian jawaban siswa khusus untuk Quiz & TO ini.'
              : 'Pantau akumulasi skor terbaik siswa dari seluruh Quiz & TO CBS.'}
          </p>
        </section>

        {(gamesList ?? []).length > 0 && (
          <section className="rounded-3xl border border-[#DDE9DB] bg-white p-4 shadow-sm">
            <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-400">
              Pilih Leaderboard per Quiz &amp; TO
            </p>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/tentor/games/leaderboard"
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
                  href={`/tentor/games/leaderboard?gameId=${g.id}`}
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
                    <th className="px-5 py-4 text-right">Benar</th>
                    <th className="px-5 py-4 text-right">Salah</th>
                    <th className="px-5 py-4 text-right">Tidak diisi</th>
                    <th className="px-5 py-4 text-right">Total waktu</th>
                  </tr>
                </thead>
                <tbody>
                  {(data as any[]).map((row, index) => {
                    const hasTotal = row.total_questions != null && Number(row.total_questions) > 0
                    const totalQ = Number(row.total_questions ?? 0)
                    const correctQ = Number(row.correct_count ?? 0)
                    const wrongQ = Number(row.wrong_count ?? 0)
                    const blankQ = Number(row.blank_count ?? 0)
                    return (
                    <tr key={row.student_id} className="border-t border-slate-100">
                      <td className="px-5 py-4 font-black text-slate-500">{index + 1}</td>
                      <td className="px-5 py-4 font-bold text-slate-800">{row.student_name}</td>
                      <td className="px-5 py-4 text-slate-500">{row.class_name}</td>
                      <td className="px-5 py-4 text-right font-black text-emerald-800">{row.score}</td>
                      <td className="px-5 py-4 text-right font-semibold text-emerald-700">
                        {hasTotal ? `${correctQ}/${totalQ}` : '-'}
                      </td>
                      <td className="px-5 py-4 text-right text-slate-600">
                        {hasTotal ? `${wrongQ}/${totalQ}` : '-'}
                      </td>
                      <td className="px-5 py-4 text-right text-amber-700">
                        {hasTotal ? `${blankQ}/${totalQ}` : '-'}
                      </td>
                      <td className="px-5 py-4 text-right text-slate-500">{formatDuration(row.duration_seconds)}</td>
                    </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="overflow-hidden rounded-3xl border border-[#DDE9DB] bg-white shadow-sm">
          <div className="flex items-center gap-2 border-b border-slate-100 p-5">
            <AlertCircle className="h-5 w-5 text-rose-600" />
            <div>
              <h2 className="font-black text-slate-900">Evaluasi Jawaban Siswa Terbaru</h2>
              <p className="text-xs text-slate-500">Pantau rincian soal yang dijawab benar maupun salah oleh siswa.</p>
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
              {resolvedAttempts.map((attempt) => {
                const student = Array.isArray(attempt.student) ? attempt.student[0] : attempt.student
                const game = Array.isArray(attempt.game) ? attempt.game[0] : attempt.game
                const mistakes = Array.isArray(attempt.resolvedItems) ? attempt.resolvedItems : []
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
                      <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                        <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-800">Skor: {attempt.score}</span>
                        {attempt.breakdown.totalQuestions > 0 && (
                          <>
                            <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-700">
                              Benar: {attempt.breakdown.correctCount} / {attempt.breakdown.totalQuestions}
                            </span>
                            <span className="rounded-full bg-rose-50 px-3 py-1 text-rose-700">
                              Salah: {attempt.breakdown.wrongCount} / {attempt.breakdown.totalQuestions}
                            </span>
                            <span className="rounded-full bg-amber-50 px-3 py-1 text-amber-800">
                              Tidak diisi: {attempt.breakdown.blankCount} / {attempt.breakdown.totalQuestions}
                            </span>
                          </>
                        )}
                        <ChevronDown className="h-4 w-4 text-slate-400 transition-transform group-open:rotate-180" />
                      </div>
                    </summary>
                    {mistakes.length > 0 ? (
                      <div className="mt-3 space-y-2 rounded-2xl bg-slate-50 p-3.5 text-xs">
                        {mistakes.map((m: any, i: number) => {
                          const isCorrect = m.is_correct === true
                          const isBlank = m.is_blank === true
                          return (
                            <div
                              key={i}
                              className={`rounded-xl border bg-white p-3 ${
                                isCorrect
                                  ? 'border-emerald-200'
                                  : isBlank
                                    ? 'border-amber-200'
                                    : 'border-rose-100'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="font-bold text-slate-800">
                                  {m.number ? `No. ${m.number}: ` : ''}{m.question || 'Soal'}
                                </p>
                                <span
                                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                    isCorrect
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : isBlank
                                        ? 'bg-amber-100 text-amber-800'
                                        : 'bg-rose-100 text-rose-700'
                                  }`}
                                >
                                  {isCorrect ? 'Benar' : isBlank ? 'Tidak diisi' : 'Salah'}
                                </span>
                              </div>
                              <p className={`mt-1 ${isCorrect ? 'text-emerald-700' : isBlank ? 'text-amber-700' : 'text-rose-700'}`}>
                                Jawaban siswa: <span className="font-semibold">{isBlank ? 'Tidak diisi' : m.selected_answer || '-'}</span>
                              </p>
                              {!isCorrect && (
                                <p className="text-emerald-700">
                                  Jawaban benar: <span className="font-semibold">{m.correct_answer || '-'}</span>
                                </p>
                              )}
                            </div>
                          )
                        })}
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
