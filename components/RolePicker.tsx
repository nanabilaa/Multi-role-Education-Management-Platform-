
'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

const ROLE_DASHBOARDS: Record<string, string> = {
  superadmin: '/superadmin',
  admin: '/admin',
  finance: '/finance',
  tentor: '/tentor',
  ortu: '/ortu/dashboard',
  siswa: '/siswa',
}

const ROLE_LABELS: Record<string, string> = {
  superadmin: 'Superadmin',
  admin: 'Admin',
  finance: 'Finance',
  tentor: 'Tentor',
  ortu: 'Orang Tua',
  siswa: 'Siswa',
}

export default function RolePicker({
  roles,
}: {
  roles: string[]
}) {
  const router = useRouter()

  const [selected, setSelected] = useState(roles[0] ?? '')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleConfirm = async () => {
    if (loading || !ROLE_DASHBOARDS[selected]) return

    setLoading(true)
    setError('')

    try {
      const result = await fetch('/api/auth/set-active-role', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'same-origin',
        body: JSON.stringify({
          role: selected,
        }),
      })

      const data = await result.json().catch(() => null)

      if (!result.ok) {
        throw new Error(
          data?.error || 'Gagal menyimpan role aktif.'
        )
      }

      // Gunakan replace agar tidak menambah riwayat
      // navigasi ke halaman role picker.
      router.replace(ROLE_DASHBOARDS[selected])
      router.refresh()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan.'
      )
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#063D27] p-6">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-2xl">
        <h2 className="text-2xl font-black text-slate-900">
          Pilih Peran
        </h2>

        <p className="mt-2 text-sm text-slate-500">
          Akun ini memiliki beberapa peran.
          Silakan pilih peran yang ingin digunakan.
        </p>

        <div className="mt-6 space-y-3">
          {roles.map((role) => (
            <button
              key={role}
              type="button"
              disabled={loading}
              onClick={() => setSelected(role)}
              className={`w-full rounded-xl border-2 px-4 py-3 text-sm font-bold transition ${
                selected === role
                  ? 'border-[#063D27] bg-[#063D27]/5 text-[#063D27]'
                  : 'border-slate-200 text-slate-600 hover:border-slate-300'
              }`}
            >
              {ROLE_LABELS[role] ?? role}
            </button>
          ))}
        </div>

        {error && (
          <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={handleConfirm}
          disabled={loading || !selected}
          className="mt-6 w-full rounded-xl bg-[#063D27] py-3 text-sm font-bold text-white hover:bg-[#0B5738] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading
            ? 'Menyimpan pilihan...'
            : `Masuk sebagai ${ROLE_LABELS[selected] ?? selected}`}
        </button>
      </div>
    </div>
  )
}
