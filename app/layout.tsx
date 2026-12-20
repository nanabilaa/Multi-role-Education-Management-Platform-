// app/layout.tsx
import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import PwaManager from '@/components/PwaManager'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'CBS System — Manajemen Bimbel',
  description: 'Sistem manajemen bimbingan belajar',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'CBS Bimbel',
  },
  icons: {
    icon: '/images/logo.png',
    apple: '/images/logo.png',
  },
}

export const viewport: Viewport = {
  themeColor: '#063D27',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="id">
      <body className={inter.className}>
        {children}
        <PwaManager />
      </body>
    </html>
  )
}