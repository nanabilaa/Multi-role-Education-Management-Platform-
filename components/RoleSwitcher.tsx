'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, Repeat2 } from 'lucide-react'

const ROLE_DASHBOARDS: Record<string, string> = {
  admin: '/admin',
  finance: '/finance',
  tentor: '/tentor',
  ortu: '/ortu/dashboard',
  siswa: '/siswa',
}

const ROLE_LABELS: Record<string, string> = {
  admin: 'Admin',
  finance: 'Finance',
  tentor: 'Tentor',
  ortu: 'Orang Tua',
  siswa: 'Siswa',
}

export default function RoleSwitcher({
  roles,
  activeRole,
  variant = 'dark',
  align = 'right',
}: {
  roles: string[]
  activeRole: string
  variant?: 'dark' | 'light'
  align?: 'left' | 'right'
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [loadingRole, setLoadingRole] = useState('')

  const availableRoles = roles.filter((role) => role !== 'superadmin' && ROLE_DASHBOARDS[role])
  if (availableRoles.length < 2) return null

  const switchRole = async (role: string) => {
    if (role === activeRole || loadingRole) return
    setLoadingRole(role)
    try {
      const response = await fetch('/api/auth/set-active-role', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ role }),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(result?.error || 'Gagal mengganti role.')
      setOpen(false)
      router.replace(ROLE_DASHBOARDS[role])
      router.refresh()
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Gagal mengganti role.')
    } finally {
      setLoadingRole('')
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
          variant === 'dark'
            ? 'border-white/15 bg-white/10 text-white hover:bg-white/15'
            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
        }`}
        aria-expanded={open}
      >
        <Repeat2 className="h-4 w-4" />
        {ROLE_LABELS[activeRole] ?? activeRole}
        <ChevronDown className="h-3.5 w-3.5" />
      </button>
      {open && (
        <div
          className={`absolute top-full z-50 mt-2 min-w-44 overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-xl ${
            align === 'left' ? 'left-0' : 'right-0'
          }`}
        >
          {availableRoles.map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => switchRole(role)}
              disabled={Boolean(loadingRole)}
              className={`block w-full rounded-lg px-3 py-2 text-left text-sm font-semibold transition hover:bg-slate-100 disabled:opacity-50 ${role === activeRole ? 'text-emerald-700' : 'text-slate-700'}`}
            >
              {loadingRole === role ? 'Mengganti...' : ROLE_LABELS[role] ?? role}
              {role === activeRole ? ' (aktif)' : ''}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
