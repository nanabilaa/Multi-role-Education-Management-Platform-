
import { getRoleContext } from '@/lib/authz'
import { NextRequest, NextResponse } from 'next/server'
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

    stage = 'EXECUTE_MAPPING_RPC'

    const { data, error } = await supabase.rpc(
      'admin_set_student_parent',
      {
        p_student_id: studentId,
        p_parent_id: parentId,
        p_reason: reason,
      }
    )

    if (error) {
      console.error('[FAMILY MAPPING] RPC ERROR:', {
        message: error.message,
        code: error.code,
        details: error.details,
        hint: error.hint,
      })

      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
          details: error.details,
          stage,
        },
        { status: 400 }
      )
    }

    console.log('[FAMILY MAPPING] SUCCESS:', data)

    return NextResponse.json({
      success: true,
      result: data,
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
