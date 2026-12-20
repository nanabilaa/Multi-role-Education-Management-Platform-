import { hasActiveRole } from '@/lib/authz'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function DELETE(
  _request: Request,
  { params }: { params: { moduleId: string } }
) {
  try {
    if (!(await hasActiveRole('tentor'))) {
      return NextResponse.json({ error: 'Akses hanya untuk tentor.' }, { status: 403 })
    }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Silakan login kembali.' }, { status: 401 })
    }

    const admin = createAdminClient()

    const { data: mod, error: fetchError } = await admin
      .from('learning_modules')
      .select('id, storage_path, uploaded_by')
      .eq('id', params.moduleId)
      .maybeSingle()

    if (fetchError || !mod) {
      return NextResponse.json({ error: 'Modul tidak ditemukan.' }, { status: 404 })
    }

    if (mod.uploaded_by !== user.id) {
      return NextResponse.json({ error: 'Anda hanya dapat menghapus modul yang Anda unggah.' }, { status: 403 })
    }

    const { error: deleteError } = await admin
      .from('learning_modules')
      .delete()
      .eq('id', mod.id)

    if (deleteError) {
      return NextResponse.json({ error: deleteError.message }, { status: 400 })
    }

    if (mod.storage_path) {
      await admin.storage.from('learning-games').remove([mod.storage_path])
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[LearningModulesDelete]', error)
    return NextResponse.json({ error: 'Terjadi kesalahan saat menghapus modul.' }, { status: 500 })
  }
}
