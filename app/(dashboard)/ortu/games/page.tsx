import { redirect } from 'next/navigation'
import { Gamepad2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import GamesCatalog from './GamesCatalog'

export const dynamic = 'force-dynamic'

export default async function OrtuGamesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [{ data: students, error: studentsError }, { data: games, error: gamesError }] =
    await Promise.all([
      supabase
        .from('siswa')
        .select('id, nama, kelas')
        .eq('ortu_id', user.id)
        .or('aktif.eq.true,aktif.is.null')
        .order('nama', { ascending: true }),
      supabase
        .from('learning_games')
        .select('id, title, description, subject, class_level, created_at')
        .eq('is_published', true)
        .order('created_at', { ascending: false }),
    ])

  return (
    <main className="min-h-screen bg-[#F5F7FA] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <section className="rounded-3xl bg-[#0B513B] p-6 text-white sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10">
              <Gamepad2 className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-white/70">Belajar Interaktif</p>
              <h1 className="text-2xl font-black sm:text-3xl">Quiz &amp; TO CBS</h1>
            </div>
          </div>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-white/80">
            Belajar melalui Quiz &amp; TO yang diunggah tentor. Pilih profil siswa sebelum mengerjakan agar skor tercatat pada siswa yang benar.
          </p>
        </section>

        {(studentsError || gamesError) && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            Sebagian data Quiz &amp; TO belum dapat dimuat. Pastikan migrasi database sudah dijalankan.
          </div>
        )}

        <GamesCatalog students={students ?? []} games={games ?? []} />
      </div>
    </main>
  )
}
