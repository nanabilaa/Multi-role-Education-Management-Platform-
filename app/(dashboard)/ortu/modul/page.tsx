import { redirect } from 'next/navigation'
import { BookOpen } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import OrtuModulesCatalog, { type OrtuModuleItem } from './OrtuModulesCatalog'

export const dynamic = 'force-dynamic'

export default async function OrtuModulesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = createAdminClient()
  const { data: modules, error } = await admin
    .from('learning_modules')
    .select('id, title, description, subject, class_level, created_at')
    .eq('is_published', true)
    .order('created_at', { ascending: false })

  return (
    <main className="min-h-screen bg-[#F5F7FA] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <section className="rounded-3xl bg-[#0B513B] p-6 text-white sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10">
              <BookOpen className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-white/70">Materi Belajar</p>
              <h1 className="text-2xl font-black sm:text-3xl">Modul</h1>
            </div>
          </div>
          <p className="mt-3 text-sm leading-6 text-white/80">
            Pelajari materi interaktif dari tentor CBS. Filter berdasarkan kelas dan mata pelajaran yang diinginkan.
          </p>
        </section>

        <OrtuModulesCatalog
          modules={(modules ?? []) as OrtuModuleItem[]}
          migrationMissing={Boolean(error)}
        />
      </div>
    </main>
  )
}
