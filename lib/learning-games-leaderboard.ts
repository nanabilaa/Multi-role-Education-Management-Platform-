import type { SupabaseClient } from '@supabase/supabase-js'

export type LeaderboardRow = {
  student_id: string
  student_name: string
  class_name: string
  game_id: string | null
  game_title: string
  score: number
  duration_seconds: number
  wrong_count: number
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
      'student_id, game_id, score, duration_seconds, wrong_count, total_questions, finished_at, student:siswa(nama, kelas), game:learning_games(title)'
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

      rows.push({
        student_id: best.student_id,
        student_name: String(student.nama),
        class_name: String(student.kelas || '-'),
        game_id: best.game_id,
        game_title: String(game?.title || 'Quiz & TO'),
        score: Number(best.score ?? 0),
        duration_seconds: Math.max(0, Number(best.duration_seconds ?? 0)),
        wrong_count: Math.max(0, Number(best.wrong_count ?? 0)),
        total_questions: Math.max(0, Number(best.total_questions ?? 0)),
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
      const wrong = Math.max(0, Number(best.wrong_count ?? 0))
      const total = Math.max(0, Number(best.total_questions ?? 0))

      if (!existing) {
        byStudent.set(best.student_id, {
          student_id: best.student_id,
          student_name: String(student.nama),
          class_name: String(student.kelas || '-'),
          game_id: null,
          game_title: 'Semua Quiz & TO',
          score,
          duration_seconds: duration,
          wrong_count: wrong,
          total_questions: total,
          finished_at: best.finished_at,
        })
      } else {
        existing.score += score
        existing.duration_seconds += duration
        existing.wrong_count += wrong
        existing.total_questions += total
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
