import { hasActiveRole } from '@/lib/authz'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(
  request: NextRequest,
  { params }: { params: { gameId: string } }
) {
  try {
    if (!(await hasActiveRole('ortu'))) {
      return NextResponse.json({ error: 'Akses siswa tidak tersedia.' }, { status: 403 })
    }

    const body = await request.json()
    const studentId = String(body?.studentId || '').trim()
    if (!studentId) {
      return NextResponse.json({ error: 'Pilih profil siswa terlebih dahulu.' }, { status: 400 })
    }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const admin = createAdminClient()

    const [{ data: student }, { data: game }] = await Promise.all([
      admin
        .from('siswa')
        .select('id, nama')
        .eq('id', studentId)
        .eq('ortu_id', user.id)
        .or('aktif.eq.true,aktif.is.null')
        .maybeSingle(),
      admin
        .from('learning_games')
        .select('id, is_published')
        .eq('id', params.gameId)
        .eq('is_published', true)
        .maybeSingle(),
    ])

    if (!student) {
      return NextResponse.json({ error: 'Profil siswa tidak terhubung ke akun ini.' }, { status: 403 })
    }
    if (!game) {
      return NextResponse.json({ error: 'Game tidak ditemukan atau belum tersedia.' }, { status: 404 })
    }

    const { data: attempt, error } = await admin
      .from('learning_game_attempts')
      .insert({
        game_id: game.id,
        account_id: user.id,
        student_id: student.id,
        status: 'started',
      })
      .select('id')
      .single()

    if (error || !attempt) {
      return NextResponse.json({ error: error?.message || 'Gagal memulai permainan.' }, { status: 400 })
    }

    return NextResponse.json({ success: true, attemptId: attempt.id, studentName: student.nama })
  } catch (error) {
    console.error('[LearningGameAttemptStart]', error)
    return NextResponse.json({ error: 'Terjadi kesalahan saat memulai game.' }, { status: 500 })
  }
}
