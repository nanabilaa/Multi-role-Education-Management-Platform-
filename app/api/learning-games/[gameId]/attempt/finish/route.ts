import { hasActiveRole } from '@/lib/authz'
import { createClient } from '@/lib/supabase/server'
import { sendNotifications } from '@/lib/notifications'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(
  request: NextRequest,
  { params }: { params: { gameId: string } }
) {
  try {
    if (!(await hasActiveRole('ortu'))) {
      return NextResponse.json({ error: 'Akses siswa tidak tersedia.' }, { status: 403 })
    }

    const body = await request.json()
    const attemptId = String(body?.attemptId || '').trim()
    const studentId = String(body?.studentId || '').trim()
    const requiresReview = Boolean(body?.requiresReview)
    const rawScore = body?.score
    const preliminaryScore =
      rawScore !== undefined && rawScore !== null && Number.isInteger(Number(rawScore)) && Number(rawScore) >= 0 && Number(rawScore) <= 100000
        ? Number(rawScore)
        : null
    const rawEssayAnswers = Array.isArray(body?.essayAnswers)
      ? body.essayAnswers.slice(0, 100).map((item: any, idx: number) => ({
          number: Number.isInteger(Number(item?.number)) ? Number(item.number) : idx + 1,
          question: String(item?.question ?? '').slice(0, 1000),
          answer: String(item?.answer ?? '').slice(0, 4000),
        }))
      : null
    const essayAnswers =
      requiresReview && rawEssayAnswers && preliminaryScore !== null
        ? [
            {
              number: 0,
              question: 'Skor Pilihan Ganda (Otomatis)',
              answer: String(preliminaryScore),
              pgScore: preliminaryScore,
            },
            ...rawEssayAnswers,
          ]
        : rawEssayAnswers
    const score = requiresReview
      ? null
      : Number(rawScore)
    const durationSeconds = Number(body?.durationSeconds)
    const rawTotal = body?.totalQuestions
    const rawWrong = body?.wrongCount
    const totalQuestions =
      rawTotal !== undefined && rawTotal !== null && Number.isInteger(Number(rawTotal)) && Number(rawTotal) >= 0
        ? Number(rawTotal)
        : null
    const wrongCount =
      rawWrong !== undefined && rawWrong !== null && Number.isInteger(Number(rawWrong)) && Number(rawWrong) >= 0
        ? Number(rawWrong)
        : null
    const rawAnswers = Array.isArray(body?.answers)
      ? body.answers.slice(0, 200).map((item: any, idx: number) => {
          const selected = String(item?.selected_answer ?? item?.selectedAnswer ?? '').slice(0, 300)
          const correct = String(item?.correct_answer ?? item?.correctAnswer ?? '').slice(0, 300)
          const isCorrect =
            typeof item?.is_correct === 'boolean'
              ? item.is_correct
              : typeof item?.isCorrect === 'boolean'
                ? item.isCorrect
                : Boolean(selected && correct && selected === correct)
          return {
            number: Number.isInteger(Number(item?.number)) ? Number(item.number) : idx + 1,
            question: String(item?.question ?? '').slice(0, 500),
            selected_answer: selected,
            correct_answer: correct,
            is_correct: isCorrect,
          }
        })
      : null

    const rawMistakes = Array.isArray(body?.mistakes)
      ? body.mistakes.slice(0, 200).map((item: any, idx: number) => ({
          number: Number.isInteger(Number(item?.number)) ? Number(item.number) : idx + 1,
          question: String(item?.question ?? '').slice(0, 500),
          selected_answer: String(item?.selected_answer ?? item?.selectedAnswer ?? '').slice(0, 300),
          correct_answer: String(item?.correct_answer ?? item?.correctAnswer ?? '').slice(0, 300),
          is_correct: false,
        }))
      : null

    // Simpan seluruh rincian soal (benar & salah) jika tersedia; jika tidak, simpan mistakes saja.
    const mistakes =
      rawAnswers && rawAnswers.length > 0
        ? rawAnswers
        : rawMistakes

    if (!attemptId || !studentId) {
      return NextResponse.json({ error: 'Data sesi tidak lengkap.' }, { status: 400 })
    }
    if (!requiresReview && (score === null || !Number.isInteger(score) || score < 0 || score > 100000)) {
      return NextResponse.json({ error: 'Data skor tidak valid.' }, { status: 400 })
    }
    if (requiresReview && (!essayAnswers || essayAnswers.length === 0)) {
      return NextResponse.json({ error: 'Jawaban uraian tidak boleh kosong.' }, { status: 400 })
    }
    if (!Number.isInteger(durationSeconds) || durationSeconds < 0 || durationSeconds > 43200) {
      return NextResponse.json({ error: 'Durasi permainan tidak valid.' }, { status: 400 })
    }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { data: attempt, error: attemptError } = await supabase
      .from('learning_game_attempts')
      .select('id, status')
      .eq('id', attemptId)
      .eq('game_id', params.gameId)
      .eq('account_id', user.id)
      .eq('student_id', studentId)
      .eq('status', 'started')
      .maybeSingle()

    if (attemptError || !attempt) {
      return NextResponse.json({ error: 'Sesi permainan tidak ditemukan atau sudah selesai.' }, { status: 404 })
    }

    const { data: updated, error } = await supabase
      .from('learning_game_attempts')
      .update({
        score,
        duration_seconds: durationSeconds,
        total_questions: totalQuestions ?? (rawEssayAnswers ? rawEssayAnswers.length : null),
        wrong_count: wrongCount ?? (mistakes ? mistakes.length : null),
        mistakes,
        essay_answers: essayAnswers,
        status: requiresReview ? 'pending_review' : 'completed',
        finished_at: new Date().toISOString(),
      })
      .eq('id', attempt.id)
      .eq('account_id', user.id)
      .eq('status', 'started')
      .select('id, score, status, duration_seconds, total_questions, wrong_count, mistakes, finished_at')
      .single()

    if (error || !updated) {
      return NextResponse.json({ error: error?.message || 'Skor gagal disimpan.' }, { status: 400 })
    }

    const [{ data: student }, { data: game }] = await Promise.all([
      supabase.from('siswa').select('nama').eq('id', studentId).maybeSingle(),
      supabase.from('learning_games').select('title').eq('id', params.gameId).maybeSingle(),
    ])

    await sendNotifications([
      {
        userId: user.id,
        title: requiresReview ? 'Jawaban Uraian Terkirim' : 'Kuis Selesai Dikerjakan',
        body: requiresReview
          ? `${student?.nama ?? 'Ananda'} telah mengirim jawaban uraian untuk ${game?.title ?? 'Quiz & TO'}. Menunggu koreksi tentor.`
          : `${student?.nama ?? 'Ananda'} baru saja menyelesaikan ${game?.title ?? 'Quiz & TO'} dengan skor ${updated.score}.`,
        type: 'game',
        link: '/ortu/games/leaderboard',
      },
    ])

    return NextResponse.json({ success: true, result: updated })
  } catch (error) {
    console.error('[LearningGameAttemptFinish]', error)
    return NextResponse.json({ error: 'Terjadi kesalahan saat menyimpan skor.' }, { status: 500 })
  }
}
