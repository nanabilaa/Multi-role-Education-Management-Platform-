self.addEventListener('install', (event) => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('push', (event) => {
  if (!event.data) return

  let payload = {
    title: 'CBS Bimbel',
    body: 'Ada pemberitahuan baru dari CBS.',
    link: '/',
    tag: 'cbs-notification',
  }

  try {
    const parsed = event.data.json()
    payload = {
      title: parsed.title || payload.title,
      body: parsed.body || payload.body,
      link: parsed.link || payload.link,
      tag: parsed.tag || payload.tag,
    }
  } catch {
    payload.body = event.data.text() || payload.body
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/images/logo.png',
      badge: '/images/logo.png',
      tag: payload.tag,
      renotify: true,
      data: { link: payload.link },
    })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const targetUrl = event.notification?.data?.link || '/'

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.focus()
          if ('navigate' in client && targetUrl) {
            return client.navigate(targetUrl)
          }
          return client
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl)
      }
    })
  )
})
