import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Gamepad2, Trophy } from 'lucide-react'
import { getAuthorizedClient } from '@/lib/authz'
import GamesManager from './GamesManager'

export const dynamic = 'force-dynamic'

export default async function TentorGamesPage() {
  const auth = await getAuthorizedClient('tentor')
  if (!auth) redirect('/unauthorized')
  const { context, supabase } = auth

  const { data: games, error } = await supabase
    .from('learning_games')
    .select('id, title, description, subject, class_level, is_published, created_at, uploaded_by')
    .order('created_at', { ascending: false })

  const uploaderIds = Array.from(
    new Set((games ?? []).map((g: any) => g.uploaded_by).filter(Boolean))
  ) as string[]

  const uploaderMap = new Map<string, string>()
  if (uploaderIds.length > 0) {
    const { data: uploaders } = await supabase
      .from('profiles')
      .select('id, full_name')
      .in('id', uploaderIds)
    for (const u of uploaders ?? []) {
      if (u.id) uploaderMap.set(String(u.id), u.full_name || 'Tentor')
    }
  }

  const enrichedGames = (games ?? []).map((g: any) => ({
    ...g,
    uploader_name: g.uploaded_by ? uploaderMap.get(String(g.uploaded_by)) ?? 'Tentor' : 'Tentor',
  }))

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

        <GamesManager initialGames={enrichedGames} currentUserId={context.userId} />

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
