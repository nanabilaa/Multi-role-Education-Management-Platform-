'use client'

import { useEffect, useState } from 'react'

const ASSIGNABLE_ROLES = ['admin', 'finance', 'tentor', 'ortu', 'siswa']

export default function RoleManager({
  userId,
  currentRoles,
  exclusive = false,
}: {
  userId: string
  currentRoles: string[]
  exclusive?: boolean
}) {
  const [roles, setRoles] = useState<string[]>(currentRoles)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    fetch(`/api/superadmin/user-roles?userId=${encodeURIComponent(userId)}`)
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data?.error || 'Gagal memuat role.')
        return data
      })
      .then((data) => {
        if (!active) return
        if (data.exclusive) {
          setRoles(['superadmin'])
        } else if (Array.isArray(data.roles)) {
          setRoles(data.roles)
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Gagal memuat role.')
      })
    return () => { active = false }
  }, [userId])

  const toggle = (role: string) => {
    setSaved(false)
    setError('')
    setRoles((previous) =>
      previous.includes(role)
        ? previous.filter((item) => item !== role)
        : [...previous, role]
    )
  }

  const save = async () => {
    setSaving(true)
    setSaved(false)
    setError('')
    try {
      const response = await fetch('/api/superadmin/user-roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, roles }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error || 'Gagal menyimpan role.')
      setSaved(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan role.')
    } finally {
      setSaving(false)
    }
  }

  if (exclusive || roles.includes('superadmin')) {
    return (
      <div className="mt-4 rounded-2xl border border-red-100 bg-red-50 p-4">
        <h3 className="font-bold text-red-800">Role Superadmin</h3>
        <p className="mt-1 text-xs leading-5 text-red-700">
          Superadmin merupakan role khusus. Akun ini tidak dapat digabung dengan role lain.
        </p>
      </div>
    )
  }

  return (
    <div className="mt-4 rounded-2xl border bg-white p-5 shadow-sm">
      <h3 className="font-bold text-slate-900">Atur Role Akun</h3>
      <p className="mt-1 text-xs text-slate-500">Satu akun dapat memiliki beberapa role. Superadmin tidak tersedia pada daftar ini.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {ASSIGNABLE_ROLES.map((role) => (
          <button
            key={role}
            type="button"
            onClick={() => toggle(role)}
            className={`rounded-full px-3 py-1.5 text-xs font-bold capitalize ${roles.includes(role) ? 'bg-[#4ADE80] text-slate-900' : 'bg-slate-100 text-slate-600'}`}
          >
            {role === 'ortu' ? 'Orang Tua' : role}
          </button>
        ))}
      </div>
      {error && <p className="mt-3 text-xs font-semibold text-red-600">{error}</p>}
      <div className="mt-4 flex items-center gap-3">
        <button type="button" onClick={save} disabled={saving || roles.length === 0} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
          {saving ? 'Menyimpan...' : 'Simpan role'}
        </button>
        {saved && <span className="text-xs font-bold text-emerald-600">Tersimpan</span>}
      </div>
    </div>
  )
}
