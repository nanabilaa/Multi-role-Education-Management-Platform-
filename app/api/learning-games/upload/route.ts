import { hasActiveRole } from '@/lib/authz'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export const runtime = 'nodejs'

const MAX_HTML_BYTES = 2 * 1024 * 1024

export async function POST(request: NextRequest) {
  try {
    if (!(await hasActiveRole('tentor'))) {
      return NextResponse.json({ error: 'Akses hanya untuk tentor.' }, { status: 403 })
    }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Silakan login kembali.' }, { status: 401 })
    }

    const form = await request.formData()
    const requestedTitle = String(form.get('title') || '').trim()
    const description = String(form.get('description') || '').trim()
    const subject = String(form.get('subject') || '').trim()
    const classLevel = String(form.get('classLevel') || '').trim()
    const file = form.get('file')

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Pilih satu file HTML terlebih dahulu.' }, { status: 400 })
    }

    if (!file.name.toLowerCase().endsWith('.html') && !file.name.toLowerCase().endsWith('.htm')) {
      return NextResponse.json({ error: 'Format file harus .html atau .htm.' }, { status: 400 })
    }

    if (file.size <= 0 || file.size > MAX_HTML_BYTES) {
      return NextResponse.json({ error: 'Ukuran file harus lebih dari 0 dan maksimal 2 MB.' }, { status: 400 })
    }

    const title = requestedTitle || file.name.replace(/\.(html?)$/i, '').replace(/[-_]+/g, ' ').trim()
    if (title.length < 2 || title.length > 120) {
      return NextResponse.json({ error: 'Nama game dari file harus 2 sampai 120 karakter.' }, { status: 400 })
    }
    if (description.length > 500 || subject.length > 80 || classLevel.length > 80) {
      return NextResponse.json({ error: 'Deskripsi maksimal 500 karakter. Mapel dan kelas maksimal 80 karakter.' }, { status: 400 })
    }

    const html = await file.text()
    if (!/<html[\s>]/i.test(html) || !/<\/html\s*>/i.test(html)) {
      return NextResponse.json({ error: 'File harus berisi dokumen HTML lengkap.' }, { status: 400 })
    }

    // Game dijalankan pada iframe sandbox. Tolak elemen yang dapat membuat
    // konteks browsing tambahan atau menyematkan konten aktif lain.
    if (/<\s*(iframe|object|embed|base)\b/i.test(html)) {
      return NextResponse.json({
        error: 'File HTML tidak boleh memuat iframe, object, embed, atau base.',
      }, { status: 400 })
    }

    const admin = createAdminClient()
    const gameId = crypto.randomUUID()
    const storagePath = `${user.id}/${gameId}.html`

    const { error: uploadError } = await admin.storage
      .from('learning-games')
      .upload(storagePath, Buffer.from(html, 'utf-8'), {
        contentType: 'text/html',
        cacheControl: '0',
        upsert: false,
      })

    if (uploadError) {
      return NextResponse.json({
        error: `Upload gagal. Pastikan migrasi learning games sudah dijalankan. ${uploadError.message}`,
      }, { status: 400 })
    }

    const { data, error: insertError } = await admin
      .from('learning_games')
      .insert({
        id: gameId,
        title,
        description: description || null,
        subject: subject || null,
        class_level: classLevel || null,
        storage_path: storagePath,
        uploaded_by: user.id,
        is_published: true,
      })
      .select('id, title, description, subject, class_level, is_published, created_at')
      .single()

    if (insertError) {
      await admin.storage.from('learning-games').remove([storagePath])
      return NextResponse.json({ error: insertError.message }, { status: 400 })
    }

    return NextResponse.json({ success: true, game: data })
  } catch (error) {
    console.error('[LearningGamesUpload]', error)
    return NextResponse.json({ error: 'Terjadi kesalahan saat mengunggah game.' }, { status: 500 })
  }
}
