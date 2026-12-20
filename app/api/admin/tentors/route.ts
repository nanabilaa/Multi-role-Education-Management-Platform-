import { NextResponse } from 'next/server'
import { getAuthorizedClient } from '@/lib/authz'
import { createAdminClient } from '@/lib/supabase/admin'
import { getSyncedTentorAccounts } from '@/lib/tentors'

export const dynamic = 'force-dynamic'

export async function GET() {
  const auth = await getAuthorizedClient(['admin', 'superadmin'])
  if (!auth) {
    return NextResponse.json({ error: 'Akses hanya untuk Admin atau Superadmin.' }, { status: 403 })
  }

  try {
    const admin = createAdminClient()

    const [{ data: accounts, error: accError }, { data: existingMembers, error: memberError }] =
      await Promise.all([
        getSyncedTentorAccounts(admin),
        admin
          .from('tentor_members')
          .select('id, nama, phone, email, mapel, aktif, catatan, created_at, updated_at')
          .order('created_at', { ascending: false }),
      ])

    if (accError) {
      return NextResponse.json({ error: accError }, { status: 500 })
    }
    if (memberError) {
      return NextResponse.json({ error: memberError.message }, { status: 500 })
    }

    const members = existingMembers ?? []
    const existingEmails = new Set(
      members
        .map((m: any) => String(m.email || '').trim().toLowerCase())
        .filter(Boolean)
    )
    const existingNames = new Set(
      members
        .map((m: any) => String(m.nama || '').trim().toLowerCase())
        .filter(Boolean)
    )

    const toInsert = accounts
      .filter((acc) => {
        const email = String(acc.email || '').trim().toLowerCase()
        const name = String(acc.full_name || '').trim().toLowerCase()
        if (email && existingEmails.has(email)) return false
        if (name && existingNames.has(name)) return false
        return Boolean(name || email)
      })
      .map((acc) => ({
        nama: String(acc.full_name || acc.email || 'Tentor').trim(),
        email: acc.email ? String(acc.email).trim() : null,
        phone: acc.phone ? String(acc.phone).trim() : null,
        aktif: true,
        catatan: 'Tersinkron otomatis dari akun tentor',
      }))

    if (toInsert.length > 0) {
      await admin.from('tentor_members').insert(toInsert)
      const { data: refreshed, error: refreshError } = await admin
        .from('tentor_members')
        .select('id, nama, phone, email, mapel, aktif, catatan, created_at, updated_at')
        .order('created_at', { ascending: false })

      if (!refreshError && refreshed) {
        return NextResponse.json({ tentors: refreshed })
      }
    }

    return NextResponse.json({ tentors: members })
  } catch (error) {
    console.error('[AdminTentorsGET]', error)
    return NextResponse.json({ error: 'Gagal menyinkronkan daftar tentor.' }, { status: 500 })
  }
}
