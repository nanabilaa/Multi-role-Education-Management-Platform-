import crypto from 'node:crypto'
import { createAdminClient } from '@/lib/supabase/admin'

export type NotificationType = 'tagihan' | 'jurnal' | 'game' | 'info'

export type NotifyPayload = {
  userId: string
  title: string
  body: string
  type?: NotificationType
  link?: string | null
}

type FirebaseServiceAccount = {
  projectId: string
  clientEmail: string
  privateKey: string
}

function getFirebaseCredentials(): FirebaseServiceAccount | null {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson)
      if (parsed.project_id && parsed.client_email && parsed.private_key) {
        return {
          projectId: String(parsed.project_id),
          clientEmail: String(parsed.client_email),
          privateKey: String(parsed.private_key).replace(/\\n/g, '\n'),
        }
      }
    } catch {
      return null
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID?.trim()
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim()
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n').trim()

  if (!projectId || !clientEmail || !privateKey) {
    return null
  }

  return { projectId, clientEmail, privateKey }
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

async function getFirebaseAccessToken(creds: FirebaseServiceAccount): Promise<string | null> {
  const now = Math.floor(Date.now() / 1000)
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: creds.clientEmail,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })
  )

  const signingInput = `${header}.${claim}`
  const signer = crypto.createSign('RSA-SHA256')
  signer.update(signingInput)
  signer.end()
  const signature = base64UrlEncode(signer.sign(creds.privateKey))
  const assertion = `${signingInput}.${signature}`

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  })

  if (!res.ok) return null
  const data = await res.json().catch(() => null)
  return typeof data?.access_token === 'string' ? data.access_token : null
}

/**
 * Menyimpan notifikasi ke tabel `notifications` dan mengirim push FCM ke semua
 * perangkat terdaftar milik user terkait (jika kredensial Firebase sudah dikonfigurasi).
 */
export async function sendNotifications(items: NotifyPayload[]): Promise<void> {
  const validItems = items.filter((item) => item.userId && item.title && item.body)
  if (validItems.length === 0) return

  try {
    const supabase = createAdminClient()

    const { error: insertError } = await supabase.from('notifications').insert(
      validItems.map((item) => ({
        user_id: item.userId,
        title: item.title,
        body: item.body,
        type: item.type ?? 'info',
        link: item.link ?? null,
      }))
    )

    if (insertError) {
      console.error('[Notifications] DB insert error:', insertError.message)
    }

    const creds = getFirebaseCredentials()
    if (!creds) return

    const userIds = Array.from(new Set(validItems.map((item) => item.userId)))
    const { data: tokenRows, error: tokenError } = await supabase
      .from('push_tokens')
      .select('id, user_id, token')
      .in('user_id', userIds)

    if (tokenError || !tokenRows || tokenRows.length === 0) return

    const accessToken = await getFirebaseAccessToken(creds)
    if (!accessToken) return

    const tokensByUser = new Map<string, Array<{ id: string; token: string }>>()
    for (const row of tokenRows) {
      const list = tokensByUser.get(row.user_id) ?? []
      list.push({ id: row.id, token: row.token })
      tokensByUser.set(row.user_id, list)
    }

    const staleTokenIds: string[] = []
    const fcmUrl = `https://fcm.googleapis.com/v1/projects/${creds.projectId}/messages:send`

    await Promise.all(
      validItems.flatMap((item) => {
        const userTokens = tokensByUser.get(item.userId) ?? []
        return userTokens.map(async ({ id, token }) => {
          try {
            const res = await fetch(fcmUrl, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                message: {
                  token,
                  notification: {
                    title: item.title,
                    body: item.body,
                  },
                  data: {
                    type: item.type ?? 'info',
                    link: item.link ?? '/ortu/dashboard',
                  },
                  android: {
                    priority: 'HIGH',
                    notification: {
                      channel_id: 'cbs_default',
                      click_action: 'FCM_PLUGIN_ACTIVITY',
                    },
                  },
                },
              }),
            })

            if (!res.ok) {
              const errBody = await res.json().catch(() => null)
              const errCode = errBody?.error?.details?.[0]?.errorCode || errBody?.error?.status
              if (errCode === 'UNREGISTERED' || errCode === 'INVALID_ARGUMENT' || res.status === 404) {
                staleTokenIds.push(id)
              }
            }
          } catch (err) {
            console.error('[Notifications] FCM send error:', err)
          }
        })
      })
    )

    if (staleTokenIds.length > 0) {
      await supabase.from('push_tokens').delete().in('id', staleTokenIds)
    }
  } catch (error) {
    console.error('[Notifications] Unexpected error:', error)
  }
}
