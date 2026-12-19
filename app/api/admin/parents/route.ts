import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { hasActiveRole } from '@/lib/authz'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const EMAIL_DOMAIN = 'bimbelcbs.my.id'
const LOGIN_CODE_RE = /^[a-z0-9._-]{4,50}$/
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

async function requireAdminActor() {
  const sessionClient = await createClient()
  const {
    data: { user },
    error: authError,
  } = await sessionClient.auth.getUser()

  if (authError || !user) {
    return {
      error: NextResponse.json(
        { error: 'Sesi tidak valid. Silakan login kembali.' },
        { status: 401 }
      ),
    }
  }

  const isAdmin = await hasActiveRole('admin')
  const isSuperadmin = await hasActiveRole('superadmin')
  if (!isAdmin && !isSuperadmin) {
    return {
      error: NextResponse.json(
        { error: 'Akses ditolak. Hanya admin CBS yang dapat mengelola akun orang tua.' },
        { status: 403 }
      ),
    }
  }

  return { user }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminActor()
    if ('error' in auth) return auth.error

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Body JSON tidak valid.' }, { status: 400 })
    }

    const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : ''
    const rawLoginCode = typeof body.login_code === 'string' ? body.login_code.trim().toLowerCase() : ''
    const phone = typeof body.phone === 'string' && body.phone.trim() ? body.phone.trim() : null
    const password =
      typeof body.password === 'string' && body.password.trim().length >= 6
        ? body.password.trim()
        : 'ortucbs123'
    const studentIds = Array.isArray(body.studentIds)
      ? body.studentIds.filter((id: unknown): id is string => typeof id === 'string' && UUID_RE.test(id))
      : []

    if (!fullName) {
      return NextResponse.json({ error: 'Nama orang tua wajib diisi.' }, { status: 400 })
    }

    if (!LOGIN_CODE_RE.test(rawLoginCode)) {
      return NextResponse.json(
        {
          error:
            'ID Login harus 4-50 karakter dan hanya boleh berisi huruf kecil, angka, titik (.), garis bawah (_), atau strip (-).',
        },
        { status: 400 }
      )
    }

    const email = `${rawLoginCode}@${EMAIL_DOMAIN}`
    const adminClient = createAdminClient()

    const { data: existingProfile, error: existingError } = await adminClient
      .from('profiles')
      .select('id, login_code, email')
      .or(`login_code.eq.${rawLoginCode},email.eq.${email}`)
      .maybeSingle()

    if (existingError) {
      return NextResponse.json(
        { error: `Gagal memeriksa ID Login: ${existingError.message}` },
        { status: 500 }
      )
    }

    if (existingProfile) {
      return NextResponse.json(
        { error: `ID Login "${rawLoginCode}" sudah digunakan oleh akun lain.` },
        { status: 409 }
      )
    }

    const { data: rpcResult, error: rpcError } = await adminClient.rpc(
      'create_cbs_auth_user',
      {
        user_email: email,
        user_password: password,
        user_full_name: fullName,
        user_role: 'ortu',
        user_phone: phone,
      }
    )

    if (rpcError || !rpcResult) {
      return NextResponse.json(
        { error: rpcError?.message || 'Gagal membuat akun auth orang tua.' },
        { status: 500 }
      )
    }

    const parentUserId = String(rpcResult)

    const [{ error: profileUpdateError }, { error: roleUpsertError }] = await Promise.all([
      adminClient
        .from('profiles')
        .update({
          login_code: rawLoginCode,
          email,
          full_name: fullName,
          phone,
          updated_at: new Date().toISOString(),
        })
        .eq('id', parentUserId),
      adminClient
        .from('user_roles')
        .upsert({ user_id: parentUserId, role: 'ortu' }, { onConflict: 'user_id,role' }),
    ])

    if (profileUpdateError || roleUpsertError) {
      return NextResponse.json(
        {
          error:
            profileUpdateError?.message ||
            roleUpsertError?.message ||
            'Akun dibuat tetapi gagal menyimpan profil/role.',
        },
        { status: 500 }
      )
    }

    if (studentIds.length > 0) {
      const { error: linkError } = await adminClient
        .from('siswa')
        .update({ ortu_id: parentUserId })
        .in('id', studentIds)

      if (linkError) {
        return NextResponse.json(
          { error: `Akun dibuat, tetapi gagal menautkan siswa: ${linkError.message}` },
          { status: 500 }
        )
      }
    }

    revalidatePath('/admin/akun-orang-tua')
    revalidatePath('/admin/siswa')

    return NextResponse.json(
      {
        ok: true,
        account: {
          id: parentUserId,
          full_name: fullName,
          login_code: rawLoginCode,
          email,
          phone,
        },
        password,
      },
      { status: 201 }
    )
  } catch (err) {
    console.error('[POST /api/admin/parents] Unexpected error:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Terjadi kesalahan server.' },
      { status: 500 }
    )
  }
}
