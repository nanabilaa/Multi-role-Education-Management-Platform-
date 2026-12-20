import type { SupabaseClient } from '@supabase/supabase-js'

export type LeaderboardRow = {
  student_id: string
  student_name: string
  class_name: string
  game_id: string | null
  game_title: string
  score: number
  duration_seconds: number
  correct_count: number
  wrong_count: number
  blank_count: number
  total_questions: number
  finished_at: string | null
}

type RawAttemptRow = {
  student_id: string
  game_id: string
  score: number | null
  duration_seconds: number | null
  wrong_count: number | null
  total_questions: number | null
  mistakes?: unknown
  finished_at: string | null
  student:
    | { nama?: string | null; kelas?: string | null }
    | { nama?: string | null; kelas?: string | null }[]
    | null
  game:
    | { title?: string | null }
    | { title?: string | null }[]
    | null
}

function isBlankAnswerValue(value: unknown): boolean {
  const normalized = String(value ?? '').trim().toLowerCase()
  return !normalized || normalized === '-' || normalized === 'tidak diisi' || normalized === 'kosong'
}

/**
 * Menghitung jumlah soal Benar, Salah, dan Tidak Diisi secara akurat
 * dari data `mistakes`/`answers`, `total_questions`, `wrong_count`, dan `score`.
 */
export function computeAttemptBreakdown(params: {
  score: number | null
  totalQuestions: number | null
  wrongCount: number | null
  mistakes?: unknown
}): { correctCount: number; wrongCount: number; blankCount: number; totalQuestions: number } {
  const totalQ = Math.max(0, Number(params.totalQuestions ?? 0))
  const items = Array.isArray(params.mistakes) ? params.mistakes : []
  const hasExplicitCorrect = items.some((m: any) => m?.is_correct === true)

  if (hasExplicitCorrect) {
    let correctCount = 0
    let wrongCount = 0
    let explicitBlank = 0

    for (const item of items) {
      if (item?.is_correct === true) {
        correctCount += 1
      } else if (isBlankAnswerValue(item?.selected_answer)) {
        explicitBlank += 1
      } else {
        wrongCount += 1
      }
    }

    const effectiveTotal = totalQ > 0 ? totalQ : correctCount + wrongCount + explicitBlank
    const blankCount = Math.max(explicitBlank, effectiveTotal - correctCount - wrongCount)
    return {
      correctCount,
      wrongCount,
      blankCount: Math.max(0, blankCount),
      totalQuestions: effectiveTotal,
    }
  }

  const wrongCount = Math.max(0, Number(params.wrongCount ?? items.length ?? 0))
  if (totalQ <= 0) {
    return { correctCount: 0, wrongCount, blankCount: 0, totalQuestions: 0 }
  }

  const maxPossibleCorrect = Math.max(0, totalQ - wrongCount)
  const score = params.score !== null && params.score !== undefined ? Number(params.score) : null

  if (score !== null && Number.isFinite(score) && score >= 0) {
    // Kasus 1: skor skala 0–100 (persentase bulat dari jumlah benar / total soal)
    if (score <= 100) {
      const candidates: number[] = []
      for (let c = 0; c <= maxPossibleCorrect; c += 1) {
        if (Math.round((c / totalQ) * 100) === score) {
          candidates.push(c)
        }
      }
      if (candidates.length === 1) {
        const correctCount = candidates[0]
        return {
          correctCount,
          wrongCount,
          blankCount: Math.max(0, totalQ - wrongCount - correctCount),
          totalQuestions: totalQ,
        }
      }
      if (candidates.length > 1) {
        const correctCount = candidates[candidates.length - 1]
        return {
          correctCount,
          wrongCount,
          blankCount: Math.max(0, totalQ - wrongCount - correctCount),
          totalQuestions: totalQ,
        }
      }
    }

    // Kasus 2: skor kelipatan 10 per soal (template CBS)
    if (score % 10 === 0) {
      const byTen = score / 10
      if (byTen >= 0 && byTen <= maxPossibleCorrect) {
        return {
          correctCount: byTen,
          wrongCount,
          blankCount: Math.max(0, totalQ - wrongCount - byTen),
          totalQuestions: totalQ,
        }
      }
    }
  }

  return {
    correctCount: maxPossibleCorrect,
    wrongCount,
    blankCount: 0,
    totalQuestions: totalQ,
  }
}

function isBetterAttempt(candidate: RawAttemptRow, currentBest: RawAttemptRow): boolean {
  const candScore = Number(candidate.score ?? 0)
  const bestScore = Number(currentBest.score ?? 0)
  if (candScore !== bestScore) return candScore > bestScore

  const candDuration = Number(candidate.duration_seconds ?? 0)
  const bestDuration = Number(currentBest.duration_seconds ?? 0)
  if (candDuration !== bestDuration) return candDuration < bestDuration

  const candTime = candidate.finished_at ? Date.parse(candidate.finished_at) : Number.MAX_SAFE_INTEGER
  const bestTime = currentBest.finished_at ? Date.parse(currentBest.finished_at) : Number.MAX_SAFE_INTEGER
  return candTime < bestTime
}

/**
 * Menghitung leaderboard Quiz & TO langsung dari `learning_game_attempts`
 * agar selalu sinkron dengan filter `gameId` (per mapel/quiz) maupun keseluruhan.
 */
export async function getLearningGameLeaderboard(
  admin: SupabaseClient,
  gameId: string | null = null
): Promise<{ data: LeaderboardRow[]; error: { message: string } | null }> {
  let query = admin
    .from('learning_game_attempts')
    .select(
      'student_id, game_id, score, duration_seconds, wrong_count, total_questions, mistakes, finished_at, student:siswa(nama, kelas), game:learning_games(title)'
    )
    .eq('status', 'completed')
    .not('score', 'is', null)

  if (gameId) {
    query = query.eq('game_id', gameId)
  }

  const { data, error } = await query

  if (error) {
    return { data: [], error: { message: error.message } }
  }

  const bestByStudentGame = new Map<string, RawAttemptRow>()
  for (const row of (data as RawAttemptRow[]) ?? []) {
    if (!row.student_id || !row.game_id || row.score === null) continue
    const key = `${row.student_id}:${row.game_id}`
    const existing = bestByStudentGame.get(key)
    if (!existing || isBetterAttempt(row, existing)) {
      bestByStudentGame.set(key, row)
    }
  }

  const rows: LeaderboardRow[] = []

  if (gameId) {
    for (const best of Array.from(bestByStudentGame.values())) {
      const student = Array.isArray(best.student) ? best.student[0] : best.student
      const game = Array.isArray(best.game) ? best.game[0] : best.game
      if (!student?.nama) continue

      const breakdown = computeAttemptBreakdown({
        score: best.score,
        totalQuestions: best.total_questions,
        wrongCount: best.wrong_count,
        mistakes: best.mistakes,
      })

      rows.push({
        student_id: best.student_id,
        student_name: String(student.nama),
        class_name: String(student.kelas || '-'),
        game_id: best.game_id,
        game_title: String(game?.title || 'Quiz & TO'),
        score: Number(best.score ?? 0),
        duration_seconds: Math.max(0, Number(best.duration_seconds ?? 0)),
        correct_count: breakdown.correctCount,
        wrong_count: breakdown.wrongCount,
        blank_count: breakdown.blankCount,
        total_questions: breakdown.totalQuestions,
        finished_at: best.finished_at,
      })
    }
  } else {
    const byStudent = new Map<string, LeaderboardRow>()
    for (const best of Array.from(bestByStudentGame.values())) {
      const student = Array.isArray(best.student) ? best.student[0] : best.student
      if (!student?.nama) continue

      const existing = byStudent.get(best.student_id)
      const score = Number(best.score ?? 0)
      const duration = Math.max(0, Number(best.duration_seconds ?? 0))
      const breakdown = computeAttemptBreakdown({
        score: best.score,
        totalQuestions: best.total_questions,
        wrongCount: best.wrong_count,
        mistakes: best.mistakes,
      })

      if (!existing) {
        byStudent.set(best.student_id, {
          student_id: best.student_id,
          student_name: String(student.nama),
          class_name: String(student.kelas || '-'),
          game_id: null,
          game_title: 'Semua Quiz & TO',
          score,
          duration_seconds: duration,
          correct_count: breakdown.correctCount,
          wrong_count: breakdown.wrongCount,
          blank_count: breakdown.blankCount,
          total_questions: breakdown.totalQuestions,
          finished_at: best.finished_at,
        })
      } else {
        existing.score += score
        existing.duration_seconds += duration
        existing.correct_count += breakdown.correctCount
        existing.wrong_count += breakdown.wrongCount
        existing.blank_count += breakdown.blankCount
        existing.total_questions += breakdown.totalQuestions
        if (
          best.finished_at &&
          (!existing.finished_at || Date.parse(best.finished_at) > Date.parse(existing.finished_at))
        ) {
          existing.finished_at = best.finished_at
        }
      }
    }
    rows.push(...Array.from(byStudent.values()))
  }

  rows.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    if (a.duration_seconds !== b.duration_seconds) return a.duration_seconds - b.duration_seconds
    return a.student_name.localeCompare(b.student_name, 'id')
  })

  return { data: rows.slice(0, 100), error: null }
}
