import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft, BookOpen } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

export default async function TentorModuleViewerPage({
  params,
}: {
  params: { moduleId: string }
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = createAdminClient()
  const { data: mod } = await admin
    .from('learning_modules')
    .select('id, title, description, subject, class_level, is_published, uploaded_by')
    .eq('id', params.moduleId)
    .maybeSingle()

  if (!mod || (!mod.is_published && mod.uploaded_by !== user.id)) {
    notFound()
  }

  return (
    <main className="min-h-screen bg-[#F8FAF7] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <Link
          href="/tentor/modul"
          className="inline-flex items-center gap-2 text-sm font-bold text-emerald-800 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" /> Kembali ke Daftar Modul HTML
        </Link>

        <section className="rounded-3xl border border-[#DDE9DB] bg-white p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-800">
              <BookOpen className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-black text-slate-900">{mod.title}</h1>
              <p className="mt-1 text-sm text-slate-500">
                {[mod.class_level, mod.subject].filter(Boolean).join(' · ') || 'Modul HTML'}
              </p>
            </div>
          </div>
          {mod.description && <p className="mt-3 text-sm leading-6 text-slate-600">{mod.description}</p>}
        </section>

        <section className="overflow-hidden rounded-3xl border border-[#DDE9DB] bg-white shadow-sm">
          <iframe
            title={mod.title}
            src={`/api/learning-modules/${mod.id}/content`}
            sandbox="allow-scripts"
            className="h-[78vh] w-full border-0 bg-white"
          />
        </section>
      </div>
    </main>
  )
}
