import { hasActiveRole } from '@/lib/authz'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export const runtime = 'nodejs'

export async function GET(
  _request: Request,
  { params }: { params: { gameId: string } }
) {
  try {
    const canPlay = await hasActiveRole('ortu')
    const canPreview = await hasActiveRole('tentor')
    if (!canPlay && !canPreview) {
      return new NextResponse('Forbidden', { status: 403 })
    }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return new NextResponse('Unauthorized', { status: 401 })

    const admin = createAdminClient()

    const { data: game, error: gameError } = await admin
      .from('learning_games')
      .select('id, storage_path, is_published, uploaded_by')
      .eq('id', params.gameId)
      .maybeSingle()

    if (gameError || !game) return new NextResponse('Game tidak ditemukan', { status: 404 })
    if (!game.is_published && !(canPreview && game.uploaded_by === user.id)) {
      return new NextResponse('Game belum dipublikasikan', { status: 404 })
    }

    const { data: file, error: fileError } = await admin.storage
      .from('learning-games')
      .download(game.storage_path)

    if (fileError || !file) {
      return new NextResponse('File game tidak dapat dibuka', { status: 404 })
    }

    const html = await file.text()
    return new NextResponse(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store, max-age=0',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        // File HTML adalah konten tidak tepercaya. Hanya skrip dan gaya inline
        // yang diizinkan; akses jaringan, form, frame, dan plugin diblokir.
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
    console.error('[LearningGameContent]', error)
    return new NextResponse('Terjadi kesalahan saat membuka game', { status: 500 })
  }
}
