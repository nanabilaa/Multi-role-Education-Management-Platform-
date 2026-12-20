import { NextRequest, NextResponse } from 'next/server'
import { getAuthorizedClient } from '@/lib/authz'
import { sendNotifications, type NotificationType } from '@/lib/notifications'

const ALLOWED_TARGETS = ['ortu', 'tentor', 'all'] as const
const ALLOWED_TYPES: NotificationType[] = ['info', 'tagihan', 'jurnal', 'game']

export async function POST(req: NextRequest) {
  const auth = await getAuthorizedClient(['admin', 'superadmin'])
  if (!auth) {
    return NextResponse.json({ error: 'Akses khusus Admin.' }, { status: 403 })
  }

  try {
    const body = await req.json()
    const title = String(body?.title || '').trim()
    const message = String(body?.body || '').trim()
    const rawTarget = String(body?.targetRole || 'ortu').trim().toLowerCase()
    const rawType = String(body?.type || 'info').trim().toLowerCase() as NotificationType
    const customLink = String(body?.link || '').trim()

    if (!title || title.length > 120) {
      return NextResponse.json(
        { error: 'Perihal / judul wajib diisi (maksimal 120 karakter).' },
        { status: 400 }
      )
    }

    if (!message || message.length > 500) {
      return NextResponse.json(
        { error: 'Isi notifikasi wajib diisi (maksimal 500 karakter).' },
        { status: 400 }
      )
    }

    const targetRole = ALLOWED_TARGETS.includes(rawTarget as any)
      ? (rawTarget as (typeof ALLOWED_TARGETS)[number])
      : 'ortu'
    const type: NotificationType = ALLOWED_TYPES.includes(rawType) ? rawType : 'info'

    const { supabase } = auth
    const userIds = new Set<string>()

    if (targetRole === 'all') {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id')
        .neq('role', 'superadmin')

      for (const p of profiles ?? []) {
        if (p.id) userIds.add(String(p.id))
      }
    } else {
      const [{ data: profileRows }, { data: roleRows }] = await Promise.all([
        supabase.from('profiles').select('id').eq('role', targetRole),
        supabase.from('user_roles').select('user_id').eq('role', targetRole),
      ])

      for (const p of profileRows ?? []) {
        if (p.id) userIds.add(String(p.id))
      }
      for (const r of roleRows ?? []) {
        if (r.user_id) userIds.add(String(r.user_id))
      }
    }

    if (userIds.size === 0) {
      return NextResponse.json(
        { error: 'Tidak ada penerima yang sesuai target.' },
        { status: 404 }
      )
    }

    const defaultLink =
      targetRole === 'tentor'
        ? '/tentor'
        : type === 'tagihan'
          ? '/ortu/tagihan'
          : '/ortu/dashboard'

    const link = customLink.startsWith('/') ? customLink : defaultLink

    await sendNotifications(
      Array.from(userIds).map((userId) => ({
        userId,
        title,
        body: message,
        type,
        link,
      }))
    )

    return NextResponse.json({
      ok: true,
      sentCount: userIds.size,
    })
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : 'Gagal mengirim notifikasi.',
      },
      { status: 500 }
    )
  }
}
