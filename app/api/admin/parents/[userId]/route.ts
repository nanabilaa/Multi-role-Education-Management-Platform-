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

export async function PATCH(
  request: NextRequest,
  context: { params: { userId: string } }
) {
  try {
    const auth = await requireAdminActor()
    if ('error' in auth) return auth.error

    const targetUserId = context.params.userId
    if (!targetUserId || !UUID_RE.test(targetUserId)) {
      return NextResponse.json({ error: 'ID akun tidak valid.' }, { status: 400 })
    }

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Body JSON tidak valid.' }, { status: 400 })
    }

    const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : ''
    const rawLoginCode = typeof body.login_code === 'string' ? body.login_code.trim().toLowerCase() : ''
    const phone = typeof body.phone === 'string' && body.phone.trim() ? body.phone.trim() : null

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

    const adminClient = createAdminClient()

    const [{ data: targetProfile, error: profileErr }, { data: ortuRoleRow }] = await Promise.all([
      adminClient
        .from('profiles')
        .select('id, role, login_code, email')
        .eq('id', targetUserId)
        .maybeSingle(),
      adminClient
        .from('user_roles')
        .select('role')
        .eq('user_id', targetUserId)
        .eq('role', 'ortu')
        .maybeSingle(),
    ])

    if (profileErr) {
      return NextResponse.json({ error: 'Gagal memeriksa akun.' }, { status: 500 })
    }

    const isOrtu =
      targetProfile &&
      (String(targetProfile.role || '').trim().toLowerCase() === 'ortu' || Boolean(ortuRoleRow))

    if (!isOrtu) {
      return NextResponse.json(
        { error: 'Akun tidak ditemukan atau bukan akun orang tua.' },
        { status: 404 }
      )
    }

    const newEmail = `${rawLoginCode}@${EMAIL_DOMAIN}`
    const loginChanged =
      rawLoginCode !== (targetProfile.login_code || '').toLowerCase()

    if (loginChanged) {
      const { data: conflict } = await adminClient
        .from('profiles')
        .select('id')
        .neq('id', targetUserId)
        .or(`login_code.eq.${rawLoginCode},email.eq.${newEmail}`)
        .maybeSingle()

      if (conflict) {
        return NextResponse.json(
          { error: `ID Login "${rawLoginCode}" sudah digunakan oleh akun lain.` },
          { status: 409 }
        )
      }

      const { error: authUpdateErr } = await adminClient.auth.admin.updateUserById(
        targetUserId,
        { email: newEmail }
      )
      if (authUpdateErr) {
        return NextResponse.json(
          { error: `Gagal memperbarui email login: ${authUpdateErr.message}` },
          { status: 502 }
        )
      }
    }

    const { error: updateErr } = await adminClient
      .from('profiles')
      .update({
        full_name: fullName,
        login_code: rawLoginCode,
        email: loginChanged ? newEmail : targetProfile.email || newEmail,
        phone,
        updated_at: new Date().toISOString(),
      })
      .eq('id', targetUserId)

    if (updateErr) {
      return NextResponse.json(
        { error: `Gagal memperbarui profil: ${updateErr.message}` },
        { status: 500 }
      )
    }

    revalidatePath('/admin/akun-orang-tua')
    revalidatePath('/admin/siswa')

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[PATCH /api/admin/parents/[userId]] Unexpected error:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Terjadi kesalahan server.' },
      { status: 500 }
    )
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: { userId: string } }
) {
  try {
    const auth = await requireAdminActor()
    if ('error' in auth) return auth.error

    const targetUserId = context.params.userId
    if (!targetUserId || !UUID_RE.test(targetUserId)) {
      return NextResponse.json({ error: 'ID akun tidak valid.' }, { status: 400 })
    }

    const adminClient = createAdminClient()

    const [{ data: targetProfile, error: profileErr }, { data: roleRows }] = await Promise.all([
      adminClient
        .from('profiles')
        .select('id, role')
        .eq('id', targetUserId)
        .maybeSingle(),
      adminClient
        .from('user_roles')
        .select('role')
        .eq('user_id', targetUserId),
    ])

    if (profileErr) {
      return NextResponse.json({ error: 'Gagal memeriksa akun.' }, { status: 500 })
    }

    if (!targetProfile) {
      return NextResponse.json({ error: 'Akun orang tua tidak ditemukan.' }, { status: 404 })
    }

    const allRoles = new Set(
      [
        String(targetProfile.role || '').trim().toLowerCase(),
        ...(roleRows ?? []).map((r) => String(r.role || '').trim().toLowerCase()),
      ].filter(Boolean)
    )

    if (!allRoles.has('ortu')) {
      return NextResponse.json(
        { error: 'Akun ini bukan akun orang tua.' },
        { status: 400 }
      )
    }

    const primaryRole = String(targetProfile.role || '').trim().toLowerCase()
    const otherRoles = Array.from(allRoles).filter((r) => r !== 'ortu')

    if (otherRoles.length > 0) {
      if (primaryRole !== 'ortu') {
        // Staf (admin/tentor/finance) yang juga punya role ortu:
        // cukup lepas tautan anak & cabut role 'ortu' tanpa menghapus akun staf.
        const { error: unlinkSiswaErr } = await adminClient
          .from('siswa')
          .update({ ortu_id: null })
          .eq('ortu_id', targetUserId)

        if (unlinkSiswaErr) {
          return NextResponse.json(
            { error: `Gagal melepas tautan siswa: ${unlinkSiswaErr.message}` },
            { status: 500 }
          )
        }

        await adminClient
          .from('family_invoices')
          .update({ ortu_id: null })
          .eq('ortu_id', targetUserId)

        const { error: revokeRoleErr } = await adminClient
          .from('user_roles')
          .delete()
          .eq('user_id', targetUserId)
          .eq('role', 'ortu')

        if (revokeRoleErr) {
          return NextResponse.json(
            { error: `Gagal mencabut role ortu: ${revokeRoleErr.message}` },
            { status: 500 }
          )
        }

        revalidatePath('/admin/akun-orang-tua')
        revalidatePath('/admin/siswa')

        return NextResponse.json({
          ok: true,
          mode: 'role_removed',
          message: `Akses orang tua dicabut (akun ${primaryRole} tetap dipertahankan).`,
        })
      }

      return NextResponse.json(
        {
          error: `Akun ini juga memiliki role (${otherRoles.join(', ')}). Cabut role tersebut melalui Superadmin jika ingin menghapus akunnya.`,
        },
        { status: 409 }
      )
    }

    // Unlink from siswa & family_invoices
    const [{ error: unlinkSiswaErr }, { error: unlinkInvErr }] = await Promise.all([
      adminClient
        .from('siswa')
        .update({ ortu_id: null })
        .eq('ortu_id', targetUserId),
      adminClient
        .from('family_invoices')
        .update({ ortu_id: null })
        .eq('ortu_id', targetUserId),
    ])

    if (unlinkSiswaErr) {
      return NextResponse.json(
        { error: `Gagal melepas tautan siswa: ${unlinkSiswaErr.message}` },
        { status: 500 }
      )
    }
    if (unlinkInvErr) {
      console.warn('[DELETE parent] unlink family_invoices warning:', unlinkInvErr.message)
    }

    await adminClient.from('user_roles').delete().eq('user_id', targetUserId)

    const { error: deleteProfileErr } = await adminClient
      .from('profiles')
      .delete()
      .eq('id', targetUserId)

    if (deleteProfileErr) {
      return NextResponse.json(
        { error: `Gagal menghapus profil: ${deleteProfileErr.message}` },
        { status: 500 }
      )
    }

    const { error: deleteAuthErr } = await adminClient.auth.admin.deleteUser(targetUserId)
    if (deleteAuthErr) {
      return NextResponse.json(
        { error: `Profil dihapus, namun gagal menghapus akun Auth: ${deleteAuthErr.message}` },
        { status: 502 }
      )
    }

    revalidatePath('/admin/akun-orang-tua')
    revalidatePath('/admin/siswa')

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[DELETE /api/admin/parents/[userId]] Unexpected error:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Terjadi kesalahan server.' },
      { status: 500 }
    )
  }
}
