
import { getRoleContext } from '@/lib/authz'
import { syncParentDisplayName } from '@/lib/parent-sync'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function POST(request: NextRequest) {
  let stage = 'START'

  try {
    console.log('[FAMILY MAPPING] Request received')

    stage = 'CREATE_SUPABASE_CLIENT'
    const supabase = await createClient()

    stage = 'VERIFY_AUTH'
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Sesi tidak valid.', stage },
        { status: 401 }
      )
    }

    stage = 'READ_REQUEST_BODY'
    const body = await request.json()

    const studentId = String(body.studentId ?? '').trim()
    const parentId =
      body.parentId === null
        ? null
        : String(body.parentId ?? '').trim()

    const reason =
      body.reason == null
        ? null
        : String(body.reason).trim().slice(0, 500)

    console.log('[FAMILY MAPPING] Input:', {
      studentId,
      parentId,
      studentIdValid: UUID_RE.test(studentId),
      parentIdValid:
        parentId === null || UUID_RE.test(parentId),
      actorId: user.id,
    })

    stage = 'VALIDATE_UUID'

    if (
      !UUID_RE.test(studentId) ||
      (parentId !== null && !UUID_RE.test(parentId))
    ) {
      return NextResponse.json(
        {
          error: 'Format UUID tidak valid.',
          stage,
        },
        { status: 400 }
      )
    }

    stage = 'VERIFY_ADMIN'

    const roleContext = await getRoleContext()
    const isSuperadmin = roleContext?.profileRole === 'superadmin'
    const isActiveAdmin = Boolean(
      roleContext?.roles.includes('admin') && roleContext.activeRole === 'admin'
    )

    if (!isSuperadmin && !isActiveAdmin) {
      return NextResponse.json(
        { error: 'Akses hanya untuk Admin atau Superadmin.', stage },
        { status: 403 }
      )
    }

    stage = 'EXECUTE_MAPPING_UPDATE'

    const adminClient = createAdminClient()
    const { data: beforeStudent, error: studentFetchErr } = await adminClient
      .from('siswa')
      .select('id, nama, ortu_id')
      .eq('id', studentId)
      .maybeSingle()

    if (studentFetchErr) {
      return NextResponse.json(
        { error: studentFetchErr.message, stage },
        { status: 500 }
      )
    }

    if (!beforeStudent) {
      return NextResponse.json(
        { error: 'Data siswa tidak ditemukan.', stage },
        { status: 404 }
      )
    }

    const oldParentId = beforeStudent.ortu_id ?? null

    if (parentId !== null) {
      const [{ data: targetParent }, { data: ortuRoleRow }] = await Promise.all([
        adminClient
          .from('profiles')
          .select('id, role')
          .eq('id', parentId)
          .maybeSingle(),
        adminClient
          .from('user_roles')
          .select('role')
          .eq('user_id', parentId)
          .eq('role', 'ortu')
          .maybeSingle(),
      ])

      const isOrtu =
        targetParent &&
        (String(targetParent.role || '').trim().toLowerCase() === 'ortu' ||
          Boolean(ortuRoleRow))

      if (!isOrtu) {
        return NextResponse.json(
          { error: 'Akun orang tua tujuan tidak ditemukan.', stage },
          { status: 404 }
        )
      }
    }

    const { data: updatedStudent, error: updateErr } = await adminClient
      .from('siswa')
      .update({ ortu_id: parentId })
      .eq('id', studentId)
      .select('id, nama, ortu_id')
      .single()

    if (updateErr) {
      return NextResponse.json(
        { error: updateErr.message, code: updateErr.code, stage },
        { status: 400 }
      )
    }

    // Best-effort audit log
    await adminClient.from('cbs_audit_logs').insert({
      actor_id: user.id,
      action: parentId ? 'family_mapping_link' : 'family_mapping_unlink',
      target_table: 'siswa',
      target_id: studentId,
      detail: `Siswa ${beforeStudent.nama} (${studentId}) dipetakan dari ${oldParentId || 'kosong'} ke ${parentId || 'kosong'}${reason ? `. Alasan: ${reason}` : ''}`,
    })

    const data = updatedStudent

    console.log('[FAMILY MAPPING] SUCCESS:', data)

    const affectedParentIds = Array.from(
      new Set([oldParentId, parentId].filter((id): id is string => Boolean(id)))
    )
    const syncedNames: Record<string, string | null> = {}
    for (const pid of affectedParentIds) {
      syncedNames[pid] = await syncParentDisplayName(adminClient, pid)
    }

    revalidatePath('/admin/akun-orang-tua')
    revalidatePath('/admin/siswa')
    revalidatePath('/ortu/dashboard')
    revalidatePath('/ortu/profil')

    return NextResponse.json({
      success: true,
      result: data,
      syncedNames,
      stage: 'COMPLETED',
    })
  } catch (error) {
    console.error('[FAMILY MAPPING] FAILED:', {
      stage,
      error,
    })

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : String(error),
        stage,
      },
      { status: 500 }
    )
  }
}
