'use client'

import { useState } from 'react'
import { Bell, CheckCircle2, Send, Smartphone } from 'lucide-react'

const TARGET_OPTIONS = [
  { value: 'ortu', label: 'Semua Orang Tua' },
  { value: 'tentor', label: 'Semua Tentor' },
  { value: 'all', label: 'Semua Pengguna (Ortu & Tentor)' },
] as const

const TYPE_OPTIONS = [
  { value: 'info', label: 'Informasi Umum' },
  { value: 'tagihan', label: 'Tagihan / Pembayaran' },
  { value: 'jurnal', label: 'Jurnal / Pembelajaran' },
  { value: 'game', label: 'Quiz & TO' },
] as const

export default function AdminBroadcastClient() {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [targetRole, setTargetRole] = useState<'ortu' | 'tentor' | 'all'>('ortu')
  const [type, setType] = useState<'info' | 'tagihan' | 'jurnal' | 'game'>('info')
  const [link, setLink] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setSuccess('')
    setSubmitting(true)

    try {
      const res = await fetch('/api/admin/notifications/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          body,
          targetRole,
          type,
          link: link.trim() || undefined,
        }),
      })

      const json = await res.json()
      if (!res.ok) {
        throw new Error(json.error || 'Gagal mengirim notifikasi.')
      }

      setSuccess(
        `Notifikasi berhasil dikirim ke ${json.sentCount} akun (inbox aplikasi & push HP yang aktif).`
      )
      setTitle('')
      setBody('')
      setLink('')
    } catch (err: any) {
      setError(err?.message || 'Gagal mengirim notifikasi.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-3xl border border-[#DDE9DB] bg-white p-6 shadow-sm lg:col-span-2"
      >
        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">
            Perihal / Judul Notifikasi
          </label>
          <input
            type="text"
            required
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Contoh: Tagihan SPP Desember Telah Terbit"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-700 focus:bg-white"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">
            Isi Pesan
          </label>
          <textarea
            required
            rows={4}
            maxLength={500}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Contoh: Tagihan SPP bulan Desember sudah dapat dilihat di menu Tagihan. Terima kasih."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none focus:border-emerald-700 focus:bg-white"
          />
          <p className="mt-1 text-right text-xs text-slate-400">
            {body.length}/500 karakter
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">
              Target Penerima
            </label>
            <select
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value as any)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-700 focus:bg-white"
            >
              {TARGET_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">
              Kategori
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as any)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-700 focus:bg-white"
            >
              {TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">
            Link Halaman Tujuan (Opsional)
          </label>
          <input
            type="text"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="Contoh: /ortu/tagihan atau /ortu/jadwal"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none focus:border-emerald-700 focus:bg-white"
          />
          <p className="mt-1 text-xs text-slate-400">
            Jika dikosongkan, otomatis mengarah ke dashboard atau menu tagihan penerima.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
            {error}
          </div>
        )}

        {success && (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-xl bg-[#063D27] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#085235] disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          {submitting ? 'Mengirim...' : 'Kirim Notifikasi Sekarang'}
        </button>
      </form>

      <div className="space-y-4">
        <div className="rounded-3xl border border-[#DDE9DB] bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
            <Smartphone className="h-4 w-4 text-emerald-700" />
            Pratinjau Notifikasi HP
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-900 p-4 text-white shadow-md">
            <div className="flex items-center justify-between text-[11px] text-slate-300">
              <span className="flex items-center gap-1.5 font-bold text-emerald-300">
                <Bell className="h-3.5 w-3.5" />
                CBS Bimbel
              </span>
              <span>baru saja</span>
            </div>
            <p className="mt-2 text-sm font-bold text-white">
              {title.trim() || 'Perihal Notifikasi'}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              {body.trim() ||
                'Isi pesan notifikasi akan tampil langsung di layar kunci / bar notifikasi HP pengguna yang sudah mengaktifkan notifikasi.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
