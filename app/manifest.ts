import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'CBS System — Manajemen Bimbel',
    short_name: 'CBS Bimbel',
    description: 'Portal belajar, jadwal, jurnal, dan tagihan Bimbel CBS',
    start_url: '/',
    display: 'standalone',
    background_color: '#F8FAF7',
    theme_color: '#063D27',
    orientation: 'portrait',
    icons: [
      {
        src: '/images/logo.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/images/logo.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  }
}
