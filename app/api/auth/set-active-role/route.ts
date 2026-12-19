import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { setActiveRole } from '@/lib/role-session'

export async function POST(req: Request) {
  try {
    const { role } = await req.json()
    if (typeof role !== 'string' || !role.trim()) {
      return NextResponse.json({ error: 'Role wajib dipilih.' }, { status: 400 })
    }

    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Sesi login tidak ditemukan.' }, { status: 401 })
    }

    const [{ data: profile }, { data: roleRows, error: rolesError }] = await Promise.all([
      supabase.from('profiles').select('role').eq('id', user.id).maybeSingle(),
      supabase.from('user_roles').select('role').eq('user_id', user.id),
    ])

    if (rolesError) {
      return NextResponse.json({ error: 'Gagal memverifikasi role.' }, { status: 500 })
    }

    const profileRole = typeof profile?.role === 'string' ? profile.role.toLowerCase() : ''
    const roles = Array.from(new Set((roleRows ?? [])
      .map((row) => String(row.role).toLowerCase())
      .filter((assignedRole) => assignedRole !== 'superadmin')))
    if (roles.length === 0 && profileRole && profileRole !== 'superadmin') roles.push(profileRole)

    // Superadmin tidak boleh berganti ke role lain.
    const allowedRoles = profileRole === 'superadmin'
      ? ['superadmin']
      : roles.filter((assignedRole) => assignedRole !== 'superadmin')

    if (!allowedRoles.includes(role)) {
      return NextResponse.json({ error: 'Akun ini tidak memiliki role tersebut.' }, { status: 403 })
    }

    setActiveRole(role)
    return NextResponse.json({ success: true, role })
  } catch (error) {
    console.error('[set-active-role]', error)
    return NextResponse.json({ error: 'Gagal mengubah role aktif.' }, { status: 500 })
  }
}
