'use client'

import { FormEvent, useState } from 'react'
import Link from 'next/link'
import { Gamepad2, Loader2, Plus, Trash2, Trophy, UploadCloud } from 'lucide-react'

type Game = {
  id: string
  title: string
  description: string | null
  subject: string | null
  class_level: string | null
  is_published: boolean
  created_at: string
  uploaded_by?: string | null
  uploader_name?: string | null
}

export default function GamesManager({
  initialGames,
  currentUserId,
}: {
  initialGames: Game[]
  currentUserId: string
}) {
  const [games, setGames] = useState(initialGames)
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    setError('')

    const form = event.currentTarget
    const data = new FormData(form)

    try {
      const response = await fetch('/api/learning-games/upload', {
        method: 'POST',
        body: data,
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Upload gagal.')

      setGames((current) => [
        { ...result.game, uploaded_by: currentUserId, uploader_name: 'Anda' },
        ...current,
      ])
      form.reset()
      setMessage('Quiz & TO berhasil diunggah dan langsung tersedia untuk siswa.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan saat upload.')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(gameId: string) {
    if (!window.confirm('Hapus Quiz & TO ini? Riwayat pengerjaan juga akan terhapus.')) return
    setDeleting(gameId)
    setError('')
    setMessage('')

    try {
      const response = await fetch(`/api/learning-games/${gameId}/delete`, { method: 'DELETE' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Quiz & TO gagal dihapus.')
      setGames((current) => current.filter((game) => game.id !== gameId))
      setMessage('Quiz & TO berhasil dihapus.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan.')
    } finally {
      setDeleting(null)
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-[#DDE9DB] bg-white p-5 shadow-sm sm:p-7">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-800">
            <UploadCloud className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-lg font-black text-slate-900">Upload Quiz &amp; TO HTML</h2>
            <p className="text-sm text-slate-500">Unggah Quiz &amp; TO interaktif yang sudah siap dikerjakan.</p>
            <div className="mt-1 flex flex-wrap gap-3">
              <a href="/game-template/cbs-quiz-template.html" download className="inline-block text-xs font-bold text-emerald-800 hover:underline">
                Unduh template Pilihan Ganda
              </a>
              <a href="/game-template/cbs-essay-template.html" download className="inline-block text-xs font-bold text-amber-800 hover:underline">
                Unduh template Soal Uraian
              </a>
            </div>
          </div>
        </div>

        <form onSubmit={handleUpload} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-sm font-bold text-slate-700">Nama Quiz &amp; TO (opsional)</span>
              <input
                name="title"
                maxLength={120}
                placeholder="Contoh: Math Challenge"
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-bold text-slate-700">Mata pelajaran</span>
              <input
                name="subject"
                maxLength={80}
                placeholder="Contoh: Matematika"
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-bold text-slate-700">Kelas</span>
              <input
                name="classLevel"
                maxLength={80}
                placeholder="Contoh: Kelas 9"
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-bold text-slate-700">File HTML *</span>
              <input
                name="file"
                type="file"
                accept=".html,.htm,text/html"
                required
                className="block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-2 file:text-xs file:font-bold file:text-emerald-800"
              />
              <span className="mt-1 block text-xs text-slate-400">Maksimal 2 MB. Gunakan HTML mandiri.</span>
            </label>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-sm font-bold text-slate-700">Deskripsi</span>
            <textarea
              name="description"
              rows={2}
              maxLength={500}
              placeholder="Jelaskan singkat cara atau tujuan permainan."
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
            />
          </label>

          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
            Quiz &amp; TO harus berupa satu file HTML mandiri. File dijalankan dalam iframe terisolasi. Akses internet, form, dan pemuatan iframe lain diblokir demi keamanan.
          </div>

          {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
          {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{message}</p>}

          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#0B513B] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#08432F] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            {busy ? 'Mengunggah...' : 'Upload dan publikasikan'}
          </button>
        </form>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-black text-slate-900">Quiz &amp; TO yang diunggah</h2>
          <div className="flex items-center gap-2">
            <a href="/tentor/games/leaderboard" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100">
              Lihat leaderboard
            </a>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">{games.length} Quiz &amp; TO</span>
          </div>
        </div>

        {games.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <Gamepad2 className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-3 font-bold text-slate-700">Belum ada Quiz &amp; TO</p>
            <p className="mt-1 text-sm text-slate-500">Quiz &amp; TO yang diunggah akan muncul di sini.</p>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {games.map((game) => (
              <article key={game.id} className="rounded-2xl border border-[#DDE9DB] bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
                      <Gamepad2 className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-black text-slate-900">{game.title}</h3>
                      <p className="mt-1 text-xs text-slate-500">
                        {[game.subject, game.class_level].filter(Boolean).join(' · ') || 'Quiz & TO'}
                      </p>
                    </div>
                  </div>
                  {(!game.uploaded_by || game.uploaded_by === currentUserId) && (
                    <button
                      type="button"
                      onClick={() => handleDelete(game.id)}
                      disabled={deleting === game.id}
                      aria-label={`Hapus ${game.title}`}
                      className="rounded-lg p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                    >
                      {deleting === game.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                    </button>
                  )}
                </div>
                {game.description && <p className="mt-3 text-sm leading-6 text-slate-600">{game.description}</p>}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                      {game.is_published ? 'Dipublikasikan' : 'Draft'}
                    </span>
                    <span className="text-[11px] font-medium text-slate-500">
                      Oleh {game.uploaded_by === currentUserId ? 'Anda' : game.uploader_name || 'Tentor'}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Link
                      href={`/tentor/games/leaderboard?gameId=${game.id}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800 transition hover:bg-amber-100"
                    >
                      <Trophy className="h-3.5 w-3.5" />
                      Leaderboard
                    </Link>
                    <span className="text-xs text-slate-400">
                      {new Date(game.created_at).toLocaleDateString('id-ID')}
                    </span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
