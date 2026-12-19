import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import RolePicker from '@/components/RolePicker'

const ROLE_DASHBOARDS: Record<string, string> = {
  superadmin: '/superadmin',
  admin: '/admin',
  finance: '/finance',
  tentor: '/tentor',
  ortu: '/ortu/dashboard',
  siswa: '/siswa',
}

export default async function RolePickerPage() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [{ data: profile }, { data: rolesData, error }] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', user.id).maybeSingle(),
    supabase.from('user_roles').select('role').eq('user_id', user.id),
  ])

  if (error) throw new Error('Gagal mengambil data role pengguna.')

  const profileRole = typeof profile?.role === 'string' ? profile.role.toLowerCase() : ''
  const roles = Array.from(new Set((rolesData ?? [])
    .map((item) => typeof item.role === 'string' ? item.role.toLowerCase() : '')
    .filter((role) => Boolean(ROLE_DASHBOARDS[role]) && role !== 'superadmin')))

  if (profileRole === 'superadmin') {
    redirect('/superadmin')
  }

  if (roles.length === 0 && profileRole && ROLE_DASHBOARDS[profileRole]) {
    roles.push(profileRole)
  }

  if (roles.length === 0) redirect('/unauthorized')
  if (roles.length === 1) redirect(ROLE_DASHBOARDS[roles[0]])

  return <RolePicker roles={roles} />
}
