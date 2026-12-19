import { hasActiveRole } from '@/lib/authz'
import { createClient } from '@/lib/supabase/server'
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
    const score = Number(body?.score)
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
    const mistakes = Array.isArray(body?.mistakes)
      ? body.mistakes.slice(0, 200).map((item: any, idx: number) => ({
          number: Number.isInteger(Number(item?.number)) ? Number(item.number) : idx + 1,
          question: String(item?.question ?? '').slice(0, 500),
          selected_answer: String(item?.selected_answer ?? item?.selectedAnswer ?? '').slice(0, 300),
          correct_answer: String(item?.correct_answer ?? item?.correctAnswer ?? '').slice(0, 300),
        }))
      : null

    if (!attemptId || !studentId || !Number.isInteger(score) || score < 0 || score > 100000) {
      return NextResponse.json({ error: 'Data skor tidak valid.' }, { status: 400 })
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
        total_questions: totalQuestions,
        wrong_count: wrongCount ?? (mistakes ? mistakes.length : null),
        mistakes,
        status: 'completed',
        finished_at: new Date().toISOString(),
      })
      .eq('id', attempt.id)
      .eq('account_id', user.id)
      .eq('status', 'started')
      .select('id, score, duration_seconds, total_questions, wrong_count, mistakes, finished_at')
      .single()

    if (error || !updated) {
      return NextResponse.json({ error: error?.message || 'Skor gagal disimpan.' }, { status: 400 })
    }

    return NextResponse.json({ success: true, result: updated })
  } catch (error) {
    console.error('[LearningGameAttemptFinish]', error)
    return NextResponse.json({ error: 'Terjadi kesalahan saat menyimpan skor.' }, { status: 500 })
  }
}
