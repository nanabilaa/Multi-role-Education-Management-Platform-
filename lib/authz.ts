import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getActiveRole } from '@/lib/role-session'

export type RoleContext = {
  userId: string
  profileRole: string | null
  roles: string[]
  activeRole: string | null
}

export async function getRoleContext(): Promise<RoleContext | null> {
  const supabase = createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) return null

  const [{ data: profile, error: profileError }, { data: roleRows, error: rolesError }] =
    await Promise.all([
      supabase.from('profiles').select('role').eq('id', user.id).maybeSingle(),
      supabase.from('user_roles').select('role').eq('user_id', user.id),
    ])

  if (profileError || rolesError) {
    throw new Error('Gagal memverifikasi role pengguna.')
  }

  const profileRole =
    typeof profile?.role === 'string'
      ? profile.role.trim().toLowerCase()
      : null

  const roles = Array.from(
    new Set(
      (roleRows ?? [])
        .map((row) => typeof row.role === 'string' ? row.role.trim().toLowerCase() : '')
        .filter(Boolean)
    )
  )

  // Hanya profiles.role yang menetapkan akun Superadmin.
  // Baris user_roles superadmin tidak boleh menaikkan hak akses akun biasa.
  if (profileRole === 'superadmin') {
    return {
      userId: user.id,
      profileRole,
      roles: ['superadmin'],
      activeRole: 'superadmin',
    }
  }

  const nonSuperadminRoles = roles.filter((role) => role !== 'superadmin')
  roles.splice(0, roles.length, ...nonSuperadminRoles)
  if (roles.length === 0 && profileRole && profileRole !== 'superadmin') roles.push(profileRole)

  const cookieRole = getActiveRole()
  const activeRole =
    roles.length === 1
      ? roles[0]
      : cookieRole && roles.includes(cookieRole)
        ? cookieRole
        : null

  return { userId: user.id, profileRole, roles, activeRole }
}

export async function hasActiveRole(requiredRole: string): Promise<boolean> {
  const context = await getRoleContext()
  return Boolean(
    context &&
    context.roles.includes(requiredRole) &&
    context.activeRole === requiredRole
  )
}

/**
 * Memverifikasi role aktif pengguna dan mengembalikan admin Supabase client
 * agar query lintas tabel (misalnya siswa/sesi pada akun multi-role) tetap konsisten.
 */
export async function getAuthorizedClient(allowedRoles: string | string[]) {
  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles]
  const context = await getRoleContext()
  if (
    !context ||
    !context.activeRole ||
    !roles.includes(context.activeRole) ||
    !context.roles.includes(context.activeRole)
  ) {
    return null
  }

  return {
    context,
    supabase: createAdminClient(),
  }
}
