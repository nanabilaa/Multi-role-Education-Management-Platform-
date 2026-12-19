'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Bell, BookOpenCheck, CheckCheck, Gamepad2, Info, WalletCards } from 'lucide-react'

type NotificationItem = {
  id: string
  title: string
  body: string
  type: 'tagihan' | 'jurnal' | 'game' | 'info'
  link: string | null
  is_read: boolean
  created_at: string
}

type CapacitorPushPlugin = {
  requestPermissions: () => Promise<{ receive: string }>
  register: () => Promise<void>
  addListener: (
    eventName: string,
    listenerFunc: (event: any) => void
  ) => Promise<{ remove: () => Promise<void> }>
}

type CapacitorGlobal = {
  isNativePlatform?: () => boolean
  getPlatform?: () => string
  Plugins?: {
    PushNotifications?: CapacitorPushPlugin
  }
}

export default function OrtuNotificationCenter() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const loadNotifications = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' })
      if (!res.ok) return
      const data = await res.json()
      setNotifications(Array.isArray(data?.notifications) ? data.notifications : [])
      setUnreadCount(Number(data?.unreadCount || 0))
    } catch {
      // Abaikan error jaringan sementara saat memuat notifikasi.
    }
  }, [])

  useEffect(() => {
    void loadNotifications()
  }, [loadNotifications])

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [])

  useEffect(() => {
    const cap = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor
    const push = cap?.Plugins?.PushNotifications
    if (!cap?.isNativePlatform?.() || !push) return

    let active = true
    const listeners: Array<{ remove: () => Promise<void> }> = []

    async function setupPush() {
      if (!push) return
      try {
        const perm = await push.requestPermissions()
        if (perm.receive !== 'granted' || !active) return

        const regListener = await push.addListener('registration', async (tokenData: { value?: string }) => {
          if (!tokenData?.value) return
          await fetch('/api/notifications/register-token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              token: tokenData.value,
              platform: cap?.getPlatform?.() || 'android',
            }),
          }).catch(() => undefined)
        })
        listeners.push(regListener)

        const receivedListener = await push.addListener('pushNotificationReceived', () => {
          void loadNotifications()
        })
        listeners.push(receivedListener)

        const actionListener = await push.addListener(
          'pushNotificationActionPerformed',
          (event: { notification?: { data?: { link?: string } } }) => {
            const targetLink = event?.notification?.data?.link
            if (targetLink) {
              router.push(targetLink)
            }
          }
        )
        listeners.push(actionListener)

        await push.register()
      } catch {
        // Abaikan jika perangkat tidak mendukung push notification.
      }
    }

    void setupPush()

    return () => {
      active = false
      listeners.forEach((listener) => {
        void listener.remove()
      })
    }
  }, [loadNotifications, router])

  async function markAllAsRead() {
    setLoading(true)
    try {
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      setNotifications((prev) => prev.map((item) => ({ ...item, is_read: true })))
      setUnreadCount(0)
    } finally {
      setLoading(false)
    }
  }

  async function handleOpenItem(item: NotificationItem) {
    if (!item.is_read) {
      void fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id }),
      })
      setNotifications((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, is_read: true } : row))
      )
      setUnreadCount((prev) => Math.max(prev - 1, 0))
    }

    setOpen(false)
    if (item.link) {
      router.push(item.link)
    }
  }

  function renderIcon(type: NotificationItem['type']) {
    if (type === 'tagihan') return <WalletCards className="h-4 w-4 text-amber-700" />
    if (type === 'jurnal') return <BookOpenCheck className="h-4 w-4 text-emerald-700" />
    if (type === 'game') return <Gamepad2 className="h-4 w-4 text-indigo-700" />
    return <Info className="h-4 w-4 text-slate-600" />
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open
          setOpen(next)
          if (next) void loadNotifications()
        }}
        aria-label="Notifikasi"
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#DDE9DB] bg-white text-[#063D27] shadow-sm transition hover:bg-[#F3F8F1]"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-black text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-80 overflow-hidden rounded-3xl border border-[#DDE9DB] bg-white shadow-xl sm:w-96">
          <div className="flex items-center justify-between border-b border-[#EEF3EC] bg-[#F8FAF7] px-4 py-3">
            <div>
              <p className="text-sm font-black text-[#063D27]">Notifikasi</p>
              <p className="text-[11px] font-semibold text-slate-500">
                Info tagihan &amp; aktivitas belajar anak
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={loading}
                onClick={() => void markAllAsRead()}
                className="inline-flex items-center gap-1 rounded-full bg-[#EAF3E8] px-2.5 py-1 text-[11px] font-black text-[#063D27] hover:bg-[#DDE9DB]"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Tandai dibaca
              </button>
            )}
          </div>

          <div className="max-h-80 divide-y divide-[#EEF3EC] overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs font-semibold text-slate-400">
                Belum ada notifikasi.
              </div>
            ) : (
              notifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleOpenItem(item)}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-[#F8FAF7] ${
                    item.is_read ? 'bg-white' : 'bg-[#F3F8F1]/70'
                  }`}
                >
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F3F8F1]">
                    {renderIcon(item.type)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-black text-slate-800">{item.title}</p>
                      {!item.is_read && (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-600" />
                      )}
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{item.body}</p>
                    <p className="mt-1 text-[10px] font-semibold text-slate-400">
                      {new Date(item.created_at).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
