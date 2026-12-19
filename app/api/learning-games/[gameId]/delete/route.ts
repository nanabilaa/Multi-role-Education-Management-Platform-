import { hasActiveRole } from '@/lib/authz'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { gameId: string } }
) {
  try {
    if (!(await hasActiveRole('tentor'))) {
      return NextResponse.json({ error: 'Akses hanya untuk tentor.' }, { status: 403 })
    }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const admin = createAdminClient()

    const { data: game, error: readError } = await admin
      .from('learning_games')
      .select('id, storage_path')
      .eq('id', params.gameId)
      .eq('uploaded_by', user.id)
      .maybeSingle()

    if (readError || !game) {
      return NextResponse.json({ error: 'Game tidak ditemukan atau bukan milik Anda.' }, { status: 404 })
    }

    const { error: removeError } = await admin.storage
      .from('learning-games')
      .remove([game.storage_path])

    if (removeError) {
      return NextResponse.json({ error: removeError.message }, { status: 400 })
    }

    const { error: deleteError } = await admin
      .from('learning_games')
      .delete()
      .eq('id', game.id)
      .eq('uploaded_by', user.id)

    if (deleteError) {
      return NextResponse.json({ error: deleteError.message }, { status: 400 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[LearningGamesDelete]', error)
    return NextResponse.json({ error: 'Terjadi kesalahan saat menghapus game.' }, { status: 500 })
  }
}
