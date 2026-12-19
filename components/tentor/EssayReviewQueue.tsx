'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, ClipboardCheck, Loader2 } from 'lucide-react'

type EssayAnswerItem = {
  number?: number
  question?: string
  answer?: string
  pgScore?: number
}

export type PendingEssayAttempt = {
  id: string
  finished_at: string | null
  total_questions: number | null
  wrong_count?: number | null
  essay_answers: EssayAnswerItem[] | null
  game?: { title?: string | null } | Array<{ title?: string | null }> | null
  student?:
    | { kode_siswa?: string | null; nama?: string | null; kelas?: string | null }
    | Array<{ kode_siswa?: string | null; nama?: string | null; kelas?: string | null }>
    | null
}

function unwrap<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null
  return Array.isArray(val) ? (val[0] ?? null) : val
}

export default function EssayReviewQueue({
  initialAttempts,
  migrationMissing = false,
}: {
  initialAttempts: PendingEssayAttempt[]
  migrationMissing?: boolean
}) {
  const router = useRouter()
  const [attempts, setAttempts] = useState(initialAttempts)
  const [scores, setScores] = useState<Record<string, string>>({})
  const [wrongs, setWrongs] = useState<Record<string, string>>({})
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [savingId, setSavingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  async function handleSubmitReview(attemptId: string, pgScore: number | null) {
    const scoreRaw = scores[attemptId] ?? ''
    if (!scoreRaw.trim()) {
      setError('Isi skor terlebih dahulu sebelum menyimpan.')
      return
    }
    const inputScore = Number(scoreRaw)
    const finalScore = pgScore !== null ? pgScore + inputScore : inputScore

    setSavingId(attemptId)
    setError('')
    setSuccessMessage('')

    try {
      const res = await fetch(`/api/learning-games/attempts/${attemptId}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          score: finalScore,
          wrongCount: wrongs[attemptId] ?? '',
          reviewNotes: notes[attemptId] ?? '',
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        throw new Error(data?.error || 'Gagal menyimpan nilai koreksi.')
      }

      setAttempts((prev) => prev.filter((item) => item.id !== attemptId))
      setSuccessMessage('Nilai koreksi berhasil disimpan dan dikirim ke orang tua.')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan nilai koreksi.')
    } finally {
      setSavingId(null)
    }
  }

  return (
    <section className="rounded-3xl border border-amber-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
            <ClipboardCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-black text-slate-900">
              Antrian Koreksi Uraian ({attempts.length})
            </h2>
            <p className="text-xs font-medium text-slate-500">
              Baca jawaban uraian siswa, lalu isi skor agar masuk ke leaderboard &amp; notifikasi orang tua.
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
          {error}
        </div>
      )}

      {successMessage && (
        <div className="mb-4 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {successMessage}
        </div>
      )}

      <div className="space-y-4">
        {migrationMissing ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
            Kolom koreksi uraian belum tersedia di database. Jalankan{' '}
            <code>scripts/migration_learning_games_essay_review.sql</code> di Supabase SQL Editor.
          </div>
        ) : attempts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DDE9DB] bg-[#F8FAF7] px-4 py-6 text-center text-sm font-semibold text-slate-500">
            Belum ada jawaban soal uraian yang menunggu koreksi.
          </div>
        ) : null}
        {attempts.map((attempt) => {
          const game = unwrap(attempt.game)
          const student = unwrap(attempt.student)
          const rawAnswers = Array.isArray(attempt.essay_answers) ? attempt.essay_answers : []
          const pgSummary = rawAnswers.find(
            (item) => typeof item.pgScore === 'number' || item.number === 0
          )
          const pgScore =
            pgSummary && typeof pgSummary.pgScore === 'number'
              ? pgSummary.pgScore
              : pgSummary && pgSummary.number === 0 && Number.isFinite(Number(pgSummary.answer))
                ? Number(pgSummary.answer)
                : null
          const answers = rawAnswers.filter((item) => item !== pgSummary)
          const isSaving = savingId === attempt.id
          const enteredValue = scores[attempt.id] ?? ''
          const previewTotal =
            pgScore !== null && enteredValue.trim() !== '' && Number.isFinite(Number(enteredValue))
              ? pgScore + Number(enteredValue)
              : null

          return (
            <div
              key={attempt.id}
              className="rounded-2xl border border-[#DDE9DB] bg-[#F8FAF7] p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7EFE6] pb-3">
                <div>
                  <p className="text-sm font-black text-[#063D27]">
                    {student?.nama ?? 'Siswa'}{' '}
                    <span className="font-semibold text-slate-500">
                      ({student?.kelas ?? '-'}{student?.kode_siswa ? ` · ${student.kode_siswa}` : ''})
                    </span>
                  </p>
                  <p className="text-xs font-semibold text-slate-500">
                    {game?.title ?? 'Quiz Uraian'}
                    {attempt.finished_at
                      ? ` · Dikirim ${new Date(attempt.finished_at).toLocaleString('id-ID')}`
                      : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {pgScore !== null && (
                    <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-800">
                      Skor PG (Otomatis): {pgScore}
                      {attempt.wrong_count != null ? ` · Salah PG: ${attempt.wrong_count}` : ''}
                    </span>
                  )}
                  <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-black text-amber-800">
                    Menunggu Koreksi
                  </span>
                </div>
              </div>

              <div className="mt-3 space-y-2.5">
                {answers.length === 0 ? (
                  <p className="text-xs text-slate-500">Tidak ada rincian jawaban uraian.</p>
                ) : (
                  answers.map((ans, idx) => (
                    <div
                      key={`${attempt.id}-${idx}`}
                      className="rounded-xl border border-[#E7EFE6] bg-white p-3"
                    >
                      <p className="text-xs font-black text-slate-700">
                        Soal {ans.number ?? idx + 1}: {ans.question || '-'}
                      </p>
                      <p className="mt-1.5 whitespace-pre-wrap rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-800">
                        {ans.answer || '(kosong)'}
                      </p>
                    </div>
                  ))
                )}
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-[140px_140px_1fr_auto]">
                <input
                  type="number"
                  min={0}
                  max={100000}
                  placeholder={pgScore !== null ? 'Nilai Uraian' : 'Skor (0-100)'}
                  value={scores[attempt.id] ?? ''}
                  onChange={(e) =>
                    setScores((prev) => ({ ...prev, [attempt.id]: e.target.value }))
                  }
                  className="rounded-xl border border-[#DDE9DB] bg-white px-3 py-2.5 text-sm font-bold text-slate-800 outline-none focus:border-[#063D27]"
                />
                <input
                  type="number"
                  min={0}
                  placeholder={attempt.wrong_count != null ? `Total salah (PG: ${attempt.wrong_count})` : 'Jml Salah (opsional)'}
                  value={wrongs[attempt.id] ?? (attempt.wrong_count != null ? String(attempt.wrong_count) : '')}
                  onChange={(e) =>
                    setWrongs((prev) => ({ ...prev, [attempt.id]: e.target.value }))
                  }
                  className="rounded-xl border border-[#DDE9DB] bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 outline-none focus:border-[#063D27]"
                />
                <input
                  type="text"
                  placeholder="Catatan koreksi untuk siswa/ortu (opsional)"
                  value={notes[attempt.id] ?? ''}
                  onChange={(e) =>
                    setNotes((prev) => ({ ...prev, [attempt.id]: e.target.value }))
                  }
                  className="rounded-xl border border-[#DDE9DB] bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 outline-none focus:border-[#063D27]"
                />
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void handleSubmitReview(attempt.id, pgScore)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#063D27] px-4 py-2.5 text-sm font-black text-white transition hover:bg-[#0B5738] disabled:opacity-50"
                >
                  {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {previewTotal !== null ? `Simpan Total (${previewTotal})` : 'Simpan Nilai'}
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
