import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleContext } from '@/lib/authz'

const ASSIGNABLE_ROLES = ['admin', 'tentor', 'ortu', 'siswa', 'finance']

async function requireSuperadmin() {
  const context = await getRoleContext()
  return context?.profileRole === 'superadmin' ? context : null
}

export async function GET(req: Request) {
  const actor = await requireSuperadmin()
  if (!actor) return NextResponse.json({ error: 'Akses khusus Superadmin.' }, { status: 403 })

  const userId = new URL(req.url).searchParams.get('userId')
  if (!userId) return NextResponse.json({ error: 'userId wajib diisi.' }, { status: 400 })

  const supabase = createAdminClient()
  const [{ data: profile, error: profileError }, { data, error }] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', userId).maybeSingle(),
    supabase.from('user_roles').select('role').eq('user_id', userId),
  ])

  if (profileError || error) {
    return NextResponse.json({ error: 'Gagal membaca role pengguna.' }, { status: 500 })
  }

  const profileRole = typeof profile?.role === 'string' ? profile.role.toLowerCase() : ''
  const roles = Array.from(new Set((data ?? [])
    .map((row) => String(row.role).toLowerCase())
    .filter((role) => role !== 'superadmin')))
  if (profileRole === 'superadmin') {
    return NextResponse.json({ roles: ['superadmin'], exclusive: true })
  }

  if (profileRole && profileRole !== 'superadmin' && ASSIGNABLE_ROLES.includes(profileRole) && !roles.includes(profileRole)) {
    roles.push(profileRole)
  }
  return NextResponse.json({ roles: roles.filter((role) => role !== 'superadmin' && ASSIGNABLE_ROLES.includes(role)), exclusive: false })
}

export async function POST(req: Request) {
  const actor = await requireSuperadmin()
  if (!actor) return NextResponse.json({ error: 'Akses khusus Superadmin.' }, { status: 403 })

  try {
    const body = await req.json()
    const userId = typeof body.userId === 'string' ? body.userId : ''
    const requestedRoles = Array.isArray(body.roles) ? body.roles : null

    if (!userId || !requestedRoles || requestedRoles.some((role: unknown) => typeof role !== 'string')) {
      return NextResponse.json({ error: 'Data pengguna atau daftar role tidak valid.' }, { status: 400 })
    }

    const roles = Array.from(new Set(requestedRoles as string[]))
    if (roles.length === 0 || roles.some((role) => !ASSIGNABLE_ROLES.includes(role))) {
      return NextResponse.json({ error: 'Pilih minimal satu role non-Superadmin yang valid.' }, { status: 400 })
    }

    const supabase = createAdminClient()
    const { data: target, error: targetError } = await supabase
      .from('profiles')
      .select('id, role')
      .eq('id', userId)
      .maybeSingle()

    if (targetError || !target) {
      return NextResponse.json({ error: 'Pengguna tidak ditemukan.' }, { status: 404 })
    }

    const { data: previousRows } = await supabase.from('user_roles').select('role').eq('user_id', userId)
    const previousRoles = (previousRows ?? []).map((row) => row.role)

    if (target.role === 'superadmin') {
      return NextResponse.json({ error: 'Role Superadmin bersifat eksklusif dan tidak dapat digabung.' }, { status: 409 })
    }

    if (typeof target.role === 'string' && !roles.includes(target.role.toLowerCase())) {
      return NextResponse.json({
        error: 'Role utama profil harus tetap dipilih. Ubah role utama profil terlebih dahulu jika ingin menggantinya.',
      }, { status: 400 })
    }

    const { error: deleteError } = await supabase.from('user_roles').delete().eq('user_id', userId)
    if (deleteError) {
      return NextResponse.json({ error: deleteError.message }, { status: 500 })
    }

    const { error: insertError } = await supabase
      .from('user_roles')
      .insert(roles.map((role) => ({ user_id: userId, role })))

    if (insertError) {
      if (previousRoles.length) {
        await supabase.from('user_roles').insert(previousRoles.map((role) => ({ user_id: userId, role })))
      }
      return NextResponse.json({ error: insertError.message }, { status: 500 })
    }

    return NextResponse.json({ success: true, roles })
  } catch (error) {
    console.error('[superadmin/user-roles]', error)
    return NextResponse.json({ error: 'Gagal menyimpan role pengguna.' }, { status: 500 })
  }
}
