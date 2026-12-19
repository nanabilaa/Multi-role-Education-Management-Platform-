import { randomBytes } from 'node:crypto'
import { hasActiveRole } from '@/lib/authz'
import { NextResponse, type NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const SUPPORTED_ROLES = [
  'superadmin',
  'admin',
  'tentor',
  'ortu',
  'siswa',
] as const

type SupportedRole = (typeof SUPPORTED_ROLES)[number]

function isSupportedRole(role: string): role is SupportedRole {
  return SUPPORTED_ROLES.includes(role as SupportedRole)
}

function createTemporaryPassword(): string {
  // Random base64url material plus mixed-case, numeric and special characters.
  return `CBS-${randomBytes(18).toString('base64url')}aA7!`
}

export async function POST(
  _request: NextRequest,
  context: { params: { userId: string } }
) {
  try {
    const sessionClient = await createClient()
    const {
      data: { user },
      error: authError,
    } = await sessionClient.auth.getUser()

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Sesi tidak valid. Silakan login kembali.' },
        { status: 401 }
      )
    }

    const [
      { data: actorProfile, error: actorProfileError },
      { data: actorRoles, error: actorRolesError },
    ] = await Promise.all([
      sessionClient
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .maybeSingle(),
      sessionClient
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id),
    ])

    if (actorProfileError || actorRolesError) {
      return NextResponse.json(
        { error: 'Tidak dapat memverifikasi hak akses admin.' },
        { status: 503 }
      )
    }

    const roles = Array.from(
      new Set(
        (actorRoles ?? [])
          .map((item) =>
            typeof item.role === 'string'
              ? item.role.trim().toLowerCase()
              : ''
          )
          .filter(isSupportedRole)
      )
    )

    if (roles.length === 0) {
      const profileRole =
        typeof actorProfile?.role === 'string'
          ? actorProfile.role.trim().toLowerCase()
          : ''

      if (isSupportedRole(profileRole)) roles.push(profileRole)
    }

    if (!roles.includes('admin') || !(await hasActiveRole('admin'))) {
      return NextResponse.json(
        { error: 'Akses ditolak. Hanya admin CBS yang dapat mereset password.' },
        { status: 403 }
      )
    }

    const targetUserId = context.params.userId
    if (
      !targetUserId ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetUserId)
    ) {
      return NextResponse.json(
        { error: 'ID akun tidak valid.' },
        { status: 400 }
      )
    }

    const adminClient = createAdminClient()

    const [{ data: targetProfile, error: targetProfileError }, { data: targetRoleRow }] =
      await Promise.all([
        adminClient
          .from('profiles')
          .select('id, role')
          .eq('id', targetUserId)
          .maybeSingle(),
        adminClient
          .from('user_roles')
          .select('role')
          .eq('user_id', targetUserId)
          .eq('role', 'ortu')
          .maybeSingle(),
      ])

    if (targetProfileError) {
      return NextResponse.json(
        { error: 'Gagal memeriksa akun tujuan.' },
        { status: 500 }
      )
    }

    const isOrtuAccount =
      targetProfile &&
      (String(targetProfile.role).trim().toLowerCase() === 'ortu' || Boolean(targetRoleRow))

    if (!isOrtuAccount) {
      return NextResponse.json(
        { error: 'Akun tujuan tidak ditemukan atau bukan akun orang tua.' },
        { status: 404 }
      )
    }

    let mode: 'random' | 'default' = 'random'
    try {
      const body = (await _request.json()) as { mode?: unknown }
      if (body?.mode === 'default') mode = 'default'
    } catch {
      // Empty body defaults to random password.
    }

    const password = mode === 'default' ? 'ortucbs123' : createTemporaryPassword()
    const { error: updateError } = await adminClient.auth.admin.updateUserById(
      targetUserId,
      { password }
    )

    if (updateError) {
      console.error('[ParentPasswordReset] Supabase update failed:', updateError.message)
      return NextResponse.json(
        { error: 'Supabase gagal memperbarui password akun.' },
        { status: 502 }
      )
    }

    console.info('[ParentPasswordReset] Password reset completed', {
      actorUserId: user.id,
      targetUserId,
      at: new Date().toISOString(),
    })

    // Password is returned once to the authenticated admin and is not persisted.
    return NextResponse.json({ password }, { status: 200 })
  } catch (error) {
    console.error('[ParentPasswordReset] Unexpected error:', error)
    return NextResponse.json(
      { error: 'Terjadi kesalahan server. Periksa konfigurasi Supabase Admin.' },
      { status: 500 }
    )
  }
}
