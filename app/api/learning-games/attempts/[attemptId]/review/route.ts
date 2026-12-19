import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleContext } from '@/lib/authz'
import { sendNotifications } from '@/lib/notifications'

export async function POST(
  req: NextRequest,
  { params }: { params: { attemptId: string } }
) {
  try {
    const context = await getRoleContext()
    const isAuthorized =
      context &&
      ((context.roles.includes('tentor') && context.activeRole === 'tentor') ||
        (context.roles.includes('admin') && context.activeRole === 'admin') ||
        context.activeRole === 'superadmin')

    if (!isAuthorized) {
      return NextResponse.json({ error: 'Akses khusus Tentor/Admin.' }, { status: 403 })
    }

    const body = await req.json()
    const score = Number(body?.score)
    const rawWrong = body?.wrongCount
    const wrongCount =
      rawWrong !== undefined && rawWrong !== null && rawWrong !== '' && Number.isInteger(Number(rawWrong)) && Number(rawWrong) >= 0
        ? Number(rawWrong)
        : null
    const reviewNotes =
      typeof body?.reviewNotes === 'string' ? body.reviewNotes.trim().slice(0, 1000) || null : null

    if (!Number.isInteger(score) || score < 0 || score > 100000) {
      return NextResponse.json({ error: 'Skor harus berupa bilangan bulat 0 - 100.000.' }, { status: 400 })
    }

    const admin = createAdminClient()

    const { data: existing, error: fetchError } = await admin
      .from('learning_game_attempts')
      .select('id, account_id, student_id, game_id, status')
      .eq('id', params.attemptId)
      .maybeSingle()

    if (fetchError || !existing) {
      return NextResponse.json({ error: 'Data pengerjaan tidak ditemukan.' }, { status: 404 })
    }

    const { data: updated, error: updateError } = await admin
      .from('learning_game_attempts')
      .update({
        score,
        wrong_count: wrongCount,
        review_notes: reviewNotes,
        reviewed_by: context.userId,
        reviewed_at: new Date().toISOString(),
        status: 'completed',
      })
      .eq('id', existing.id)
      .select('id, score, wrong_count, review_notes, reviewed_at, status')
      .single()

    if (updateError || !updated) {
      return NextResponse.json(
        { error: updateError?.message || 'Gagal menyimpan nilai koreksi.' },
        { status: 500 }
      )
    }

    const [{ data: student }, { data: game }] = await Promise.all([
      admin.from('siswa').select('nama').eq('id', existing.student_id).maybeSingle(),
      admin.from('learning_games').select('title').eq('id', existing.game_id).maybeSingle(),
    ])

    if (existing.account_id) {
      await sendNotifications([
        {
          userId: existing.account_id,
          title: 'Nilai Uraian Sudah Keluar',
          body: `Jawaban uraian ${student?.nama ?? 'Ananda'} pada ${game?.title ?? 'Quiz & TO'} telah dikoreksi. Skor: ${updated.score}.`,
          type: 'game',
          link: '/ortu/games/leaderboard',
        },
      ])
    }

    return NextResponse.json({ success: true, result: updated })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Gagal memproses koreksi.' },
      { status: 500 }
    )
  }
}
