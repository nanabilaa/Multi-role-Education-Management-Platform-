import { hasActiveRole } from '@/lib/authz'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export const runtime = 'nodejs'

export async function GET(
  _request: Request,
  { params }: { params: { moduleId: string } }
) {
  try {
    const canView =
      (await hasActiveRole('tentor')) ||
      (await hasActiveRole('ortu')) ||
      (await hasActiveRole('admin')) ||
      (await hasActiveRole('superadmin'))

    if (!canView) {
      return new NextResponse('Forbidden', { status: 403 })
    }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return new NextResponse('Unauthorized', { status: 401 })

    const admin = createAdminClient()

    const { data: mod, error: modError } = await admin
      .from('learning_modules')
      .select('id, storage_path, is_published, uploaded_by')
      .eq('id', params.moduleId)
      .maybeSingle()

    if (modError || !mod) return new NextResponse('Modul tidak ditemukan', { status: 404 })
    if (!mod.is_published && mod.uploaded_by !== user.id) {
      return new NextResponse('Modul belum dipublikasikan', { status: 404 })
    }

    const { data: file, error: fileError } = await admin.storage
      .from('learning-games')
      .download(mod.storage_path)

    if (fileError || !file) {
      return new NextResponse('File modul tidak dapat dibuka', { status: 404 })
    }

    const html = await file.text()
    return new NextResponse(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store, max-age=0',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy': [
          "default-src 'none'",
          "script-src 'unsafe-inline'",
          "style-src 'unsafe-inline'",
          "img-src data: blob:",
          "font-src data:",
          "media-src data: blob:",
          "connect-src 'none'",
          "form-action 'none'",
          "base-uri 'none'",
          "object-src 'none'",
          "frame-ancestors 'self'",
        ].join('; '),
      },
    })
  } catch (error) {
    console.error('[LearningModulesContent]', error)
    return new NextResponse('Terjadi kesalahan saat memuat modul', { status: 500 })
  }
}
