'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { AlertCircle, CheckCircle2, Gamepad2, Loader2, Trophy } from 'lucide-react'

type Props = {
  gameId: string
  studentId: string
  studentName: string
}

export default function GamePlayer({ gameId, studentId, studentName }: Props) {
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const startedAtRef = useRef<number>(Date.now())
  const startedRef = useRef(false)
  const finishedRef = useRef(false)
  const [attemptId, setAttemptId] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [result, setResult] = useState<number | null>(null)
  const [pendingReview, setPendingReview] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true

    async function startAttempt() {
      try {
        const response = await fetch(`/api/learning-games/${gameId}/attempt`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ studentId }),
        })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Tidak dapat memulai permainan.')
        startedAtRef.current = Date.now()
        setAttemptId(data.attemptId)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Tidak dapat memulai permainan.')
        setLoading(false)
      }
    }

    startAttempt()
  }, [gameId, studentId])

  const handleGameMessage = useCallback(async (event: MessageEvent) => {
    if (event.source !== iframeRef.current?.contentWindow) return
    if (!event.data || event.data.type !== 'CBS_GAME_FINISHED') return
    if (finishedRef.current || !attemptId) return

    const requiresReview = Boolean(event.data.requiresReview)
    const rawScore = Number(event.data.score ?? 0)
    if (!requiresReview && (!Number.isFinite(rawScore) || rawScore < 0 || rawScore > 100000)) {
      setError('Quiz & TO mengirim skor yang tidak valid.')
      return
    }

    finishedRef.current = true
    setSaving(true)
    setError('')

    try {
      const durationSeconds = Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000))
      const response = await fetch(`/api/learning-games/${gameId}/attempt/finish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          attemptId,
          studentId,
          requiresReview,
          score: Number.isFinite(rawScore) && rawScore >= 0 ? Math.round(rawScore) : null,
          durationSeconds,
          totalQuestions: event.data.totalQuestions ?? null,
          wrongCount: event.data.wrongCount ?? null,
          mistakes: Array.isArray(event.data.mistakes) ? event.data.mistakes : null,
          answers: Array.isArray(event.data.answers)
            ? event.data.answers
            : Array.isArray(event.data.questionResults)
              ? event.data.questionResults
              : Array.isArray(event.data.allAnswers)
                ? event.data.allAnswers
                : null,
          essayAnswers: Array.isArray(event.data.essayAnswers) ? event.data.essayAnswers : null,
        }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Skor gagal disimpan.')
      if (data.result?.status === 'pending_review') {
        setPendingReview(true)
      } else {
        setResult(Number(data.result.score))
      }
    } catch (err) {
      finishedRef.current = false
      setError(err instanceof Error ? err.message : 'Skor gagal disimpan.')
    } finally {
      setSaving(false)
    }
  }, [attemptId, gameId, studentId])

  useEffect(() => {
    window.addEventListener('message', handleGameMessage)
    return () => window.removeEventListener('message', handleGameMessage)
  }, [handleGameMessage])

  function handleFrameLoad() {
    setLoading(false)
    iframeRef.current?.contentWindow?.postMessage({
      type: 'CBS_GAME_INIT',
      studentName,
    }, '*')
  }

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-3xl border border-[#DDE9DB] bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-700">
            <Gamepad2 className="h-4 w-4 text-emerald-700" />
            Pemain: {studentName}
          </div>
          <Link href="/ortu/games" className="text-xs font-bold text-emerald-800 hover:underline">
            Kembali ke daftar Quiz &amp; TO
          </Link>
        </div>

        <div className="relative min-h-[420px] bg-slate-50">
          {loading && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-slate-50">
              <Loader2 className="h-8 w-8 animate-spin text-emerald-700" />
              <p className="text-sm font-semibold text-slate-500">Menyiapkan permainan...</p>
            </div>
          )}

          {attemptId && !error && (
            <iframe
              ref={iframeRef}
              title="Quiz & TO CBS"
              src={`/api/learning-games/${gameId}/content`}
              sandbox="allow-scripts"
              referrerPolicy="no-referrer"
              onLoad={handleFrameLoad}
              className="h-[min(75vh,760px)] min-h-[420px] w-full border-0 bg-white"
            />
          )}

          {error && (
            <div className="flex min-h-[420px] flex-col items-center justify-center px-6 text-center">
              <AlertCircle className="h-9 w-9 text-red-500" />
              <p className="mt-3 max-w-lg text-sm font-semibold text-red-700">{error}</p>
              <Link href="/ortu/games" className="mt-4 rounded-xl bg-emerald-800 px-4 py-2 text-sm font-bold text-white">
                Kembali
              </Link>
            </div>
          )}
        </div>
      </div>

      {saving && (
        <div className="flex items-center gap-2 rounded-2xl border border-blue-100 bg-blue-50 p-4 text-sm font-semibold text-blue-800">
          <Loader2 className="h-4 w-4 animate-spin" /> Menyimpan skor...
        </div>
      )}

      {pendingReview && (
        <div className="rounded-3xl border border-amber-200 bg-amber-50 p-5">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-7 w-7 text-amber-700" />
            <div>
              <h2 className="font-black text-amber-950">Jawaban Uraian Terkirim!</h2>
              <p className="text-sm text-amber-800">
                Jawaban {studentName} sedang menunggu koreksi dari tentor. Notifikasi akan dikirim setelah nilai keluar.
              </p>
            </div>
          </div>
        </div>
      )}

      {result !== null && (
        <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-5">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-7 w-7 text-emerald-700" />
            <div>
              <h2 className="font-black text-emerald-950">Skor berhasil dicatat!</h2>
              <p className="text-sm text-emerald-800">Hasil permainan {studentName} sudah masuk ke leaderboard.</p>
            </div>
          </div>
          <div className="mt-4 flex items-end justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-emerald-700">Skor akhir</p>
              <p className="text-4xl font-black text-emerald-950">{result}</p>
            </div>
            <Link href="/ortu/games/leaderboard" className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-4 py-3 text-sm font-bold text-white">
              <Trophy className="h-4 w-4" /> Lihat leaderboard
            </Link>
          </div>
        </div>
      )}

      <p className="text-xs leading-5 text-slate-400">
        Skor akan tercatat setelah Quiz &amp; TO mengirimkan sinyal penyelesaian ke CBS. Gunakan leaderboard untuk aktivitas belajar dan motivasi, bukan penilaian ujian resmi.
      </p>
    </div>
  )
}
