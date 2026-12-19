import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Gamepad2, Trophy } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import GamesManager from './GamesManager'

export const dynamic = 'force-dynamic'

export default async function TentorGamesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: games, error } = await supabase
    .from('learning_games')
    .select('id, title, description, subject, class_level, is_published, created_at')
    .eq('uploaded_by', user.id)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('[TentorGamesPage]', error.message)
  }

  return (
    <main className="min-h-screen bg-[#F8FAF7] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <section className="rounded-3xl bg-[#0B513B] p-6 text-white sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10">
                <Gamepad2 className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-white/70">Tentor Portal</p>
                <h1 className="text-2xl font-black sm:text-3xl">Quiz &amp; TO</h1>
              </div>
            </div>
            <Link
              href="/tentor/games/leaderboard"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-black text-[#0B513B] transition hover:bg-emerald-50"
            >
              <Trophy className="h-4 w-4 text-amber-600" />
              Leaderboard &amp; Evaluasi Salah
            </Link>
          </div>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-white/80">
            Unggah satu file HTML berisi Quiz &amp; TO interaktif. Setelah berhasil diunggah, Quiz &amp; TO langsung muncul di portal siswa.
          </p>
        </section>

        {error && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            Data Quiz &amp; TO belum dapat dimuat. Pastikan migrasi database sudah dijalankan.
          </div>
        )}

        <GamesManager initialGames={games ?? []} />

        <section className="rounded-3xl border border-blue-100 bg-blue-50 p-5">
          <h2 className="font-black text-blue-950">Cara mengirim skor ke CBS</h2>
          <p className="mt-2 text-sm leading-6 text-blue-900">
            Agar skor masuk leaderboard, Quiz &amp; TO harus mengirim pesan CBS_GAME_FINISHED saat selesai. Dokumentasi dan contoh kodenya ada di file docs/LEARNING-GAMES-INTEGRATION.md pada source code.
          </p>
        </section>
      </div>
    </main>
  )
}
