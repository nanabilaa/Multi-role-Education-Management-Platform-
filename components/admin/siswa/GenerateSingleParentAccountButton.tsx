'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { KeyRound, Loader2 } from 'lucide-react'

export default function GenerateSingleParentAccountButton({
  siswaId,
  namaSiswa,
}: {
  siswaId: string
  namaSiswa: string
}) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  async function handleGenerate() {
    if (loading) return
    if (!window.confirm(`Buat akun orang tua untuk ${namaSiswa}?`)) return

    setLoading(true)
    try {
      const response = await fetch('/api/admin/siswa/generate-parent-accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ siswaId }),
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data?.error || 'Gagal membuat akun orang tua.')
      }

      const first = Array.isArray(data.results) ? data.results[0] : null
      if (first?.status === 'gagal') {
        throw new Error(first.error || 'Gagal membuat akun orang tua.')
      }

      if (first) {
        window.alert(
          `Akun orang tua berhasil dibuat!\n\nSiswa: ${first.nama_siswa}\nID Login: ${first.login_code}\nPassword: ${first.password}`
        )
      } else {
        window.alert(data.message || 'Selesai.')
      }

      router.refresh()
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Terjadi kesalahan.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <button
      type="button"
      onClick={handleGenerate}
      disabled={loading}
      title="Buat akun orang tua untuk siswa ini"
      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 text-xs font-black text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
    >
      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
      {loading ? 'Membuat...' : 'Akun Ortu'}
    </button>
  )
}
