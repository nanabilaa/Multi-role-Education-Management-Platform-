import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import Sidebar from '@/components/admin/Sidebar'
import { getActiveRole } from '@/lib/role-session'

const SUPPORTED_ROLES = [
  'superadmin',
  'admin',
  'finance',
  'tentor',
  'ortu',
  'siswa',
] as const

type SupportedRole = (typeof SUPPORTED_ROLES)[number]

function isSupportedRole(role: string): role is SupportedRole {
  return SUPPORTED_ROLES.includes(role as SupportedRole)
}

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const [
    { data: profile, error: profileError },
    { data: rolesData, error: rolesError },
  ] = await Promise.all([
    supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle(),
    supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id),
  ])

  if (profileError || rolesError) {
    console.error('[AdminLayout] Role verification failed', {
      profileError: profileError?.message,
      rolesError: rolesError?.message,
    })
    throw new Error('Gagal memverifikasi hak akses admin.')
  }

  const roles = Array.from(
    new Set(
      (rolesData ?? [])
        .map((item) =>
          typeof item.role === 'string'
            ? item.role.trim().toLowerCase()
            : ''
        )
        .filter(isSupportedRole)
    )
  )

  // Match middleware behavior: profiles.role is a fallback only
  // when user_roles has no supported role.
  if (roles.length === 0) {
    const profileRole =
      typeof profile?.role === 'string'
        ? profile.role.trim().toLowerCase()
        : ''

    if (isSupportedRole(profileRole)) {
      roles.push(profileRole)
    }
  }

  if (!roles.includes('admin')) {
    redirect('/unauthorized')
  }

  return (
    <div className="min-h-screen bg-[#F8FAF7]">
      <Sidebar roles={roles} activeRole={getActiveRole() ?? (roles.length === 1 ? roles[0] : 'admin')} />
      <main className="min-h-screen lg:pl-[290px]">
        {children}
      </main>
    </div>
  )
}
