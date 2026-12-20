import crypto from 'node:crypto'
import webpush from 'web-push'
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

function getVapidConfig() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim()
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim()
  const subject =
    process.env.VAPID_SUBJECT?.trim() || 'mailto:admin@bimbelcbs.my.id'

  if (!publicKey || !privateKey) return null
  return { publicKey, privateKey, subject }
}

/**
 * Menyimpan notifikasi ke tabel `notifications` dan mengirim push (Web Push + FCM)
 * ke semua perangkat terdaftar milik user terkait.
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

    const userIds = Array.from(new Set(validItems.map((item) => item.userId)))
    const { data: tokenRows, error: tokenError } = await supabase
      .from('push_tokens')
      .select('id, user_id, token, platform')
      .in('user_id', userIds)

    if (tokenError || !tokenRows || tokenRows.length === 0) return

    const webTokensByUser = new Map<string, Array<{ id: string; token: string }>>()
    const nativeTokensByUser = new Map<string, Array<{ id: string; token: string }>>()

    for (const row of tokenRows) {
      const targetMap = row.platform === 'web' ? webTokensByUser : nativeTokensByUser
      const list = targetMap.get(row.user_id) ?? []
      list.push({ id: row.id, token: row.token })
      targetMap.set(row.user_id, list)
    }

    const staleTokenIds: string[] = []

    // 1. Web Push (PWA)
    const vapid = getVapidConfig()
    if (vapid && webTokensByUser.size > 0) {
      webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey)
      await Promise.all(
        validItems.flatMap((item) => {
          const userTokens = webTokensByUser.get(item.userId) ?? []
          return userTokens.map(async ({ id, token }) => {
            try {
              const subscription = JSON.parse(token)
              await webpush.sendNotification(
                subscription,
                JSON.stringify({
                  title: item.title,
                  body: item.body,
                  link: item.link ?? '/ortu/dashboard',
                  tag: `cbs-${item.type ?? 'info'}`,
                })
              )
            } catch (err: any) {
              const statusCode = Number(err?.statusCode || 0)
              if (statusCode === 404 || statusCode === 410) {
                staleTokenIds.push(id)
              } else {
                console.error('[Notifications] Web Push send error:', err?.message || err)
              }
            }
          })
        })
      )
    }

    // 2. Native FCM (Capacitor Android/iOS)
    const creds = getFirebaseCredentials()
    if (creds && nativeTokensByUser.size > 0) {
      const accessToken = await getFirebaseAccessToken(creds)
      if (accessToken) {
        const fcmUrl = `https://fcm.googleapis.com/v1/projects/${creds.projectId}/messages:send`
        await Promise.all(
          validItems.flatMap((item) => {
            const userTokens = nativeTokensByUser.get(item.userId) ?? []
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
      }
    }

    if (staleTokenIds.length > 0) {
      await supabase.from('push_tokens').delete().in('id', staleTokenIds)
    }
  } catch (error) {
    console.error('[Notifications] Unexpected error:', error)
  }
}
