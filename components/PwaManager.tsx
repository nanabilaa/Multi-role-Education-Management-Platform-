'use client'

import { useEffect, useState } from 'react'
import { Bell, Download, Share, X } from 'lucide-react'

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

async function subscribeWebPush(registration: ServiceWorkerRegistration) {
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim()
  if (!vapidPublicKey || !('PushManager' in window)) return

  let subscription = await registration.pushManager.getSubscription()
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    })
  }

  await fetch('/api/notifications/register-token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      token: JSON.stringify(subscription),
      platform: 'web',
    }),
  }).catch(() => undefined)
}

export default function PwaManager() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null)
  const [isIosPrompt, setIsIosPrompt] = useState(false)
  const [showIosGuide, setShowIosGuide] = useState(false)
  const [showPushPrompt, setShowPushPrompt] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [swRegistration, setSwRegistration] =
    useState<ServiceWorkerRegistration | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (localStorage.getItem('cbs_pwa_dismissed') === '1') {
      setDismissed(true)
    }

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true

    const ua = window.navigator.userAgent.toLowerCase()
    const isIos = /iphone|ipad|ipod/.test(ua) && !(window as any).MSStream

    if (isIos && !isStandalone) {
      setIsIosPrompt(true)
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js')
        .then(async (reg) => {
          setSwRegistration(reg)
          const hasVapid = Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim())
          if (hasVapid && 'Notification' in window) {
            if (Notification.permission === 'granted') {
              await subscribeWebPush(reg).catch(() => undefined)
            } else if (Notification.permission === 'default') {
              setShowPushPrompt(true)
            }
          }
        })
        .catch(() => undefined)
    }

    function onBeforeInstallPrompt(e: Event) {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
    }

    function onAppInstalled() {
      setDeferredPrompt(null)
      setIsIosPrompt(false)
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)
    window.addEventListener('appinstalled', onAppInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt)
      window.removeEventListener('appinstalled', onAppInstalled)
    }
  }, [])

  async function handleInstallClick() {
    if (deferredPrompt) {
      await deferredPrompt.prompt()
      const choice = await deferredPrompt.userChoice
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null)
      }
      return
    }
    if (isIosPrompt) {
      setShowIosGuide((prev) => !prev)
    }
  }

  async function handleEnablePush() {
    if (!swRegistration || !('Notification' in window)) return
    const permission = await Notification.requestPermission()
    if (permission === 'granted') {
      await subscribeWebPush(swRegistration).catch(() => undefined)
      setShowPushPrompt(false)
    } else if (permission === 'denied') {
      setShowPushPrompt(false)
    }
  }

  function handleDismiss() {
    setDismissed(true)
    localStorage.setItem('cbs_pwa_dismissed', '1')
  }

  const showInstall = !dismissed && (Boolean(deferredPrompt) || isIosPrompt)
  const showAny = showInstall || (!dismissed && showPushPrompt)

  if (!showAny) return null

  return (
    <div className="no-print fixed bottom-4 right-4 z-50 flex max-w-sm flex-col gap-2">
      {showIosGuide && (
        <div className="rounded-2xl border border-emerald-200 bg-white p-4 text-xs text-slate-700 shadow-xl">
          <p className="font-bold text-emerald-950">Cara Tambahkan ke Layar Utama (iPhone/iPad):</p>
          <ol className="mt-1.5 list-decimal space-y-1 pl-4">
            <li>
              Ketuk ikon <Share className="inline h-3.5 w-3.5 text-emerald-700" /> <strong>Bagikan (Share)</strong> di Safari.
            </li>
            <li>
              Pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.
            </li>
          </ol>
        </div>
      )}

      <div className="flex items-center gap-2.5 rounded-2xl border border-[#DDE9DB] bg-white px-3.5 py-2.5 shadow-lg">
        <img
          src="/images/logo.png"
          alt="CBS"
          className="h-8 w-8 rounded-xl object-contain"
        />
        <div className="flex flex-wrap items-center gap-2">
          {showInstall && (
            <button
              type="button"
              onClick={handleInstallClick}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#063D27] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#085235]"
            >
              <Download className="h-3.5 w-3.5" />
              Tambahkan ke HP
            </button>
          )}
          {showPushPrompt && (
            <button
              type="button"
              onClick={handleEnablePush}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-200"
            >
              <Bell className="h-3.5 w-3.5" />
              Aktifkan Notif HP
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Tutup"
          className="ml-1 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
